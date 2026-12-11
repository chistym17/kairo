//! End-to-end HTTP tests for `kairo serve` with a scripted LLM (no network).

use std::net::SocketAddr;
use std::path::PathBuf;
use std::process::Command;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

use async_trait::async_trait;
use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

use kairo::api::{AgentConfig, AgentSession};
use kairo::context::LlmRequest;
use kairo::llm::{AgentResponse, LlmClient, LlmError, LlmToolCall, LlmTurn, ModelUsage};
use kairo::server::{
    build_router_for_tests, OpenError, OpenedSession, ServeOptions, SessionBackend, SessionSpec,
};
use kairo::state::step::Action;

const TOKEN: &str = "test-token-0123456789abcdef";

// ---------------------------------------------------------------------------
// Scripted backend
// ---------------------------------------------------------------------------

struct ScriptedLlm {
    turns: Mutex<Vec<Action>>,
}

impl ScriptedLlm {
    fn boxed(actions: Vec<Action>) -> Box<dyn LlmClient> {
        Box::new(Self {
            turns: Mutex::new(actions),
        })
    }
}

#[async_trait]
impl LlmClient for ScriptedLlm {
    async fn respond(&self, _request: &LlmRequest) -> Result<LlmTurn, LlmError> {
        let action = {
            let mut turns = self.turns.lock().unwrap();
            if turns.is_empty() {
                Action::Finish {
                    summary: "done".to_string(),
                }
            } else {
                turns.remove(0)
            }
        };
        Ok(LlmTurn {
            response: AgentResponse::ToolCalls(vec![LlmToolCall {
                tool_call_id: format!("call_{}", uuid::Uuid::new_v4()),
                action,
            }]),
            usage: ModelUsage::default(),
        })
    }

    fn model_id(&self) -> &str {
        "scripted"
    }
}

struct MockBackend {
    actions: Vec<Action>,
    approval_timeout: Option<Duration>,
}

impl MockBackend {
    fn new(actions: Vec<Action>) -> Self {
        Self {
            actions,
            approval_timeout: None,
        }
    }

    fn with_timeout(actions: Vec<Action>, timeout: Duration) -> Self {
        Self {
            actions,
            approval_timeout: Some(timeout),
        }
    }
}

impl SessionBackend for MockBackend {
    fn open(&self, spec: &SessionSpec) -> Result<OpenedSession, OpenError> {
        let config = AgentConfig::builder()
            .workspace(&spec.workspace)
            .mode(spec.mode)
            .edit_policy(spec.edit_policy)
            .provider("deepseek")
            .api_key("test-key")
            .model("scripted")
            .session(spec.source.clone())
            .approval_timeout(
                self.approval_timeout
                    .or(spec.approval_timeout)
                    .unwrap_or(Duration::from_secs(30)),
            )
            .build()
            .map_err(|error| OpenError::InvalidConfig(format!("{error:#}")))?;

        let session =
            AgentSession::open_with_client(config, ScriptedLlm::boxed(self.actions.clone()))
                .map_err(|error| OpenError::Internal(format!("{error:#}")))?;
        Ok(OpenedSession {
            session,
            model: "scripted".to_string(),
        })
    }
}

// ---------------------------------------------------------------------------
// Server harness
// ---------------------------------------------------------------------------

fn sessions_root() -> PathBuf {
    static ROOT: OnceLock<PathBuf> = OnceLock::new();
    ROOT.get_or_init(|| {
        let path = tempfile::tempdir().unwrap().keep();
        std::env::set_var("KAIRO_SESSION_DIR", &path);
        path
    })
    .clone()
}

struct TestServer {
    base: String,
    addr: SocketAddr,
    client: reqwest::Client,
    handle: tokio::task::JoinHandle<()>,
}

impl TestServer {
    async fn start(backend: Arc<dyn SessionBackend>, workspace: &std::path::Path) -> Self {
        let root = sessions_root();
        let options = ServeOptions {
            workspace: workspace.to_path_buf(),
            port: 0,
            open: false,
        };
        let router = build_router_for_tests(&options, TOKEN.to_string(), backend, root);
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let addr = listener.local_addr().unwrap();
        let handle = tokio::spawn(async move {
            axum::serve(listener, router).await.unwrap();
        });

        Self {
            base: format!("http://{addr}"),
            addr,
            client: reqwest::Client::new(),
            handle,
        }
    }

    fn url(&self, path: &str) -> String {
        format!("{}{}", self.base, path)
    }

    async fn get(&self, path: &str) -> reqwest::Response {
        self.client
            .get(self.url(path))
            .header("X-Kairo-Token", TOKEN)
            .send()
            .await
            .unwrap()
    }

    async fn get_json(&self, path: &str) -> Value {
        self.get(path).await.json().await.unwrap()
    }

    async fn post(&self, path: &str, body: Value) -> reqwest::Response {
        self.client
            .post(self.url(path))
            .header("X-Kairo-Token", TOKEN)
            .json(&body)
            .send()
            .await
            .unwrap()
    }

    async fn post_empty(&self, path: &str) -> reqwest::Response {
        self.client
            .post(self.url(path))
            .header("X-Kairo-Token", TOKEN)
            .send()
            .await
            .unwrap()
    }

    async fn create(&self, body: Value) -> String {
        let response = self.post("/api/sessions", body).await;
        assert_eq!(response.status(), 201);
        let session: Value = response.json().await.unwrap();
        session["session"]["id"].as_str().unwrap().to_string()
    }

    async fn snapshot(&self, id: &str) -> Value {
        self.get_json(&format!("/api/sessions/{id}")).await
    }

    async fn wait_for<F>(&self, id: &str, predicate: F) -> Value
    where
        F: Fn(&Value) -> bool,
    {
        let mut last = Value::Null;
        for _ in 0..400 {
            last = self.snapshot(id).await;
            if predicate(&last) {
                return last;
            }
            tokio::time::sleep(Duration::from_millis(25)).await;
        }
        panic!("condition not met; last snapshot: {last}");
    }

    async fn wait_idle(&self, id: &str) -> Value {
        self.wait_for(id, |snapshot| snapshot["running"] == json!(false))
            .await
    }

    async fn wait_approval(&self, id: &str) -> String {
        let snapshot = self
            .wait_for(id, |snapshot| !snapshot["pending_approval"].is_null())
            .await;
        snapshot["pending_approval"]["id"]
            .as_str()
            .unwrap()
            .to_string()
    }
}

impl Drop for TestServer {
    fn drop(&mut self) {
        self.handle.abort();
    }
}

fn git_workspace() -> tempfile::TempDir {
    let dir = tempfile::tempdir().unwrap();
    let run = |args: &[&str]| {
        let status = Command::new("git")
            .arg("-C")
            .arg(dir.path())
            .args(args)
            .status()
            .unwrap();
        assert!(status.success(), "git {args:?} failed");
    };
    run(&["init", "-q"]);
    run(&["config", "user.email", "test@example.com"]);
    run(&["config", "user.name", "Test"]);
    std::fs::write(dir.path().join("hello.txt"), "hello\n").unwrap();
    run(&["add", "hello.txt"]);
    run(&["commit", "-qm", "init"]);
    dir
}

fn plain_workspace() -> tempfile::TempDir {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(dir.path().join("hello.txt"), "hello\n").unwrap();
    dir
}

fn write_action(path: &str, content: &str) -> Action {
    Action::WriteFile {
        path: PathBuf::from(path),
        content: content.to_string(),
    }
}

// ---------------------------------------------------------------------------
// SSE reader (raw HTTP; reqwest stream feature is not enabled)
// ---------------------------------------------------------------------------

async fn read_sse_until_finished(addr: SocketAddr, path: String) -> Vec<Value> {
    let mut stream = TcpStream::connect(addr).await.unwrap();
    let request =
        format!("GET {path} HTTP/1.1\r\nHost: {addr}\r\nAccept: text/event-stream\r\n\r\n");
    stream.write_all(request.as_bytes()).await.unwrap();

    let mut buffer = [0u8; 8192];
    let mut pending = String::new();
    let mut events = Vec::new();

    loop {
        let read = tokio::time::timeout(Duration::from_secs(20), stream.read(&mut buffer))
            .await
            .expect("SSE read timed out")
            .unwrap();
        if read == 0 {
            break;
        }
        pending.push_str(&String::from_utf8_lossy(&buffer[..read]));

        while let Some(index) = pending.find('\n') {
            let line: String = pending.drain(..=index).collect();
            let line = line.trim_end_matches(['\r', '\n']);
            if let Some(data) = line.strip_prefix("data: ") {
                if let Ok(event) = serde_json::from_str::<Value>(data) {
                    let finished = event["event"]["type"] == json!("finished");
                    events.push(event);
                    if finished {
                        return events;
                    }
                }
            }
        }
    }

    events
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[tokio::test]
async fn health_requires_token_and_rejects_foreign_origin() {
    let workspace = plain_workspace();
    let server = TestServer::start(Arc::new(MockBackend::new(vec![])), workspace.path()).await;

    let response = server
        .client
        .get(server.url("/api/health"))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), 401);

    let response = server
        .client
        .get(server.url("/api/health"))
        .header("Origin", "http://evil.example")
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), 403);

    let health = server.get_json("/api/health").await;
    assert_eq!(health["ok"], json!(true));
    assert_eq!(health["protocol"], json!(1));
    assert_eq!(
        health["workspace"],
        json!(workspace.path().canonicalize().unwrap())
    );

    let index = server.get("/").await;
    assert_eq!(index.status(), 200);
    assert!(index
        .headers()
        .get("content-type")
        .unwrap()
        .to_str()
        .unwrap()
        .contains("text/html"));
}

#[tokio::test]
async fn create_send_approve_changes_and_diff() {
    let workspace = git_workspace();
    let backend = Arc::new(MockBackend::new(vec![write_action(
        "hello.txt",
        "hello\ngoodbye\n",
    )]));
    let server = TestServer::start(backend, workspace.path()).await;

    let id = server
        .create(json!({
            "workspace": workspace.path(),
            "mode": "agent",
            "edit_policy": "confirm"
        }))
        .await;

    let response = server
        .post(
            &format!("/api/sessions/{id}/messages"),
            json!({ "content": "append goodbye" }),
        )
        .await;
    assert_eq!(response.status(), 202);

    let approval = server.wait_approval(&id).await;
    let before = server.snapshot(&id).await;
    assert_eq!(before["running"], json!(true));

    let response = server
        .post(
            &format!("/api/sessions/{id}/approvals/{approval}"),
            json!({ "decision": "once" }),
        )
        .await;
    assert_eq!(response.status(), 200);

    server.wait_idle(&id).await;

    let changes = server
        .get_json(&format!("/api/sessions/{id}/changes"))
        .await;
    assert_eq!(changes["changes"][0]["path"], json!("hello.txt"));
    assert_eq!(changes["changes"][0]["stats"], json!("+1 -0"));

    let diff = server
        .get_json(&format!("/api/sessions/{id}/diff?path=hello.txt"))
        .await;
    assert!(diff["diff"].as_str().unwrap().contains("+goodbye"));

    assert_eq!(
        std::fs::read_to_string(workspace.path().join("hello.txt")).unwrap(),
        "hello\ngoodbye\n"
    );

    // Second decision is stale.
    let response = server
        .post(
            &format!("/api/sessions/{id}/approvals/{approval}"),
            json!({ "decision": "once" }),
        )
        .await;
    assert_eq!(response.status(), 409);

    // Path escape is rejected.
    let response = server
        .get(&format!("/api/sessions/{id}/diff?path=../../etc/passwd"))
        .await;
    assert_eq!(response.status(), 400);
}

#[tokio::test]
async fn reject_leaves_the_workspace_untouched() {
    let workspace = plain_workspace();
    let backend = Arc::new(MockBackend::new(vec![write_action(
        "hello.txt",
        "broken\n",
    )]));
    let server = TestServer::start(backend, workspace.path()).await;

    let id = server
        .create(json!({ "workspace": workspace.path(), "mode": "agent", "edit_policy": "confirm" }))
        .await;
    server
        .post(
            &format!("/api/sessions/{id}/messages"),
            json!({ "content": "overwrite hello.txt" }),
        )
        .await;

    let approval = server.wait_approval(&id).await;

    // Unknown approval id is 404 while one is pending.
    let response = server
        .post(
            &format!("/api/sessions/{id}/approvals/not-a-real-id"),
            json!({ "decision": "once" }),
        )
        .await;
    assert_eq!(response.status(), 404);

    let response = server
        .post(
            &format!("/api/sessions/{id}/approvals/{approval}"),
            json!({ "decision": "reject" }),
        )
        .await;
    assert_eq!(response.status(), 200);
    server.wait_idle(&id).await;

    assert_eq!(
        std::fs::read_to_string(workspace.path().join("hello.txt")).unwrap(),
        "hello\n"
    );
    let changes = server
        .get_json(&format!("/api/sessions/{id}/changes"))
        .await;
    assert_eq!(changes["changes"], json!([]));
}

#[tokio::test]
async fn approve_for_task_decision_applies_the_edit() {
    let workspace = plain_workspace();
    let backend = Arc::new(MockBackend::new(vec![write_action("a.txt", "a\n")]));
    let server = TestServer::start(backend, workspace.path()).await;

    let id = server
        .create(json!({ "workspace": workspace.path(), "mode": "agent", "edit_policy": "confirm" }))
        .await;
    server
        .post(
            &format!("/api/sessions/{id}/messages"),
            json!({ "content": "write a file" }),
        )
        .await;

    let approval = server.wait_approval(&id).await;
    let response = server
        .post(
            &format!("/api/sessions/{id}/approvals/{approval}"),
            json!({ "decision": "task" }),
        )
        .await;
    assert_eq!(response.status(), 200);
    server.wait_idle(&id).await;

    assert!(workspace.path().join("a.txt").exists());
}

#[tokio::test]
async fn concurrent_approvals_first_wins() {
    let workspace = plain_workspace();
    let backend = Arc::new(MockBackend::new(vec![write_action(
        "hello.txt",
        "approved\n",
    )]));
    let server = TestServer::start(backend, workspace.path()).await;

    let id = server
        .create(json!({ "workspace": workspace.path(), "mode": "agent", "edit_policy": "confirm" }))
        .await;
    server
        .post(
            &format!("/api/sessions/{id}/messages"),
            json!({ "content": "edit hello.txt" }),
        )
        .await;
    let approval = server.wait_approval(&id).await;

    let path = format!("/api/sessions/{id}/approvals/{approval}");
    let (first, second) = tokio::join!(
        server.post(&path, json!({ "decision": "once" })),
        server.post(&path, json!({ "decision": "once" })),
    );
    let mut statuses = [first.status().as_u16(), second.status().as_u16()];
    statuses.sort_unstable();
    assert_eq!(statuses, [200, 409]);

    server.wait_idle(&id).await;
    assert_eq!(
        std::fs::read_to_string(workspace.path().join("hello.txt")).unwrap(),
        "approved\n"
    );
}

#[tokio::test]
async fn approval_timeout_auto_rejects() {
    let workspace = plain_workspace();
    let backend = Arc::new(MockBackend::with_timeout(
        vec![write_action("hello.txt", "late\n")],
        Duration::from_millis(250),
    ));
    let server = TestServer::start(backend, workspace.path()).await;

    let id = server
        .create(json!({ "workspace": workspace.path(), "mode": "agent", "edit_policy": "confirm" }))
        .await;
    server
        .post(
            &format!("/api/sessions/{id}/messages"),
            json!({ "content": "edit hello.txt" }),
        )
        .await;

    let snapshot = server.wait_idle(&id).await;
    assert!(
        snapshot["last_error"]
            .as_str()
            .unwrap_or_default()
            .contains("timed out"),
        "expected a timeout error, got {snapshot}"
    );
    assert_eq!(
        std::fs::read_to_string(workspace.path().join("hello.txt")).unwrap(),
        "hello\n"
    );
}

#[tokio::test]
async fn sse_streams_and_replays() {
    let workspace = plain_workspace();
    let backend = Arc::new(MockBackend::new(vec![write_action(
        "hello.txt",
        "streamed\n",
    )]));
    let server = TestServer::start(backend, workspace.path()).await;

    let id = server
        .create(json!({ "workspace": workspace.path(), "mode": "agent", "edit_policy": "confirm" }))
        .await;

    let addr = server.addr;
    let path = format!("/api/sessions/{id}/events?token={TOKEN}");
    let reader = tokio::spawn(async move { read_sse_until_finished(addr, path).await });

    tokio::time::sleep(Duration::from_millis(150)).await;
    server
        .post(
            &format!("/api/sessions/{id}/messages"),
            json!({ "content": "stream an edit" }),
        )
        .await;
    let approval = server.wait_approval(&id).await;
    server
        .post(
            &format!("/api/sessions/{id}/approvals/{approval}"),
            json!({ "decision": "once" }),
        )
        .await;

    let events = reader.await.unwrap();
    let kinds: Vec<&str> = events
        .iter()
        .map(|event| event["event"]["type"].as_str().unwrap())
        .collect();
    assert_eq!(kinds.first(), Some(&"started"));
    assert!(kinds.contains(&"approval_required"));
    assert_eq!(kinds.last(), Some(&"finished"));

    let seqs: Vec<u64> = events
        .iter()
        .map(|event| event["seq"].as_u64().unwrap())
        .collect();
    assert!(seqs.windows(2).all(|pair| pair[0] < pair[1]), "{seqs:?}");

    server.wait_idle(&id).await;
    let snapshot = server.snapshot(&id).await;
    let last_seq = snapshot["last_seq"].as_u64().unwrap();

    // Replay only the finished event.
    let replay = read_sse_until_finished(
        server.addr,
        format!(
            "/api/sessions/{id}/events?since={}&token={TOKEN}",
            last_seq - 1
        ),
    )
    .await;
    assert_eq!(replay.len(), 1);
    assert_eq!(replay[0]["event"]["type"], json!("finished"));
}

#[tokio::test]
async fn mode_stop_errors_and_shutdown_resume() {
    let workspace = plain_workspace();
    let backend = Arc::new(MockBackend::new(vec![]));
    let server = TestServer::start(backend, workspace.path()).await;

    let id = server
        .create(json!({ "workspace": workspace.path(), "mode": "ask" }))
        .await;

    let mode = server
        .post(
            &format!("/api/sessions/{id}/mode"),
            json!({ "mode": "agent" }),
        )
        .await;
    assert_eq!(mode.status(), 200);
    let mode: Value = mode.json().await.unwrap();
    assert_eq!(mode["mode"], json!("agent"));
    assert_eq!(mode["edit_policy"], json!("confirm"));

    let bad = server
        .post(
            &format!("/api/sessions/{id}/mode"),
            json!({ "mode": "plan" }),
        )
        .await;
    assert_eq!(bad.status(), 400);

    let stop = server.post_empty(&format!("/api/sessions/{id}/stop")).await;
    assert_eq!(stop.status(), 200);

    let empty = server
        .post(
            &format!("/api/sessions/{id}/messages"),
            json!({ "content": "   " }),
        )
        .await;
    assert_eq!(empty.status(), 400);

    assert_eq!(server.get("/api/sessions/nope").await.status(), 404);

    let list = server
        .get_json(&format!(
            "/api/sessions?workspace={}",
            workspace.path().display()
        ))
        .await;
    assert!(list["sessions"]
        .as_array()
        .unwrap()
        .iter()
        .any(|entry| entry["id"] == json!(id)));

    let shutdown = server
        .post_empty(&format!("/api/sessions/{id}/shutdown"))
        .await;
    assert_eq!(shutdown.status(), 200);
    assert_eq!(
        server.get(&format!("/api/sessions/{id}")).await.status(),
        404
    );

    // Resume from disk; messages hydrate and the id is preserved.
    let resumed = server
        .create(json!({ "session_id": id, "mode": "ask" }))
        .await;
    assert_eq!(resumed, id);
    let snapshot = server.snapshot(&id).await;
    assert_eq!(snapshot["mode"], json!("ask"));
    assert_eq!(snapshot["running"], json!(false));

    server
        .post_empty(&format!("/api/sessions/{id}/shutdown"))
        .await;
}
