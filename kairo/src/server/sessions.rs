//! Session registry, event pump, and snapshots.
//!
//! `AgentSession::subscribe()` is single-consumer, so the server owns the one
//! `EventStream` and fans out via a per-session broadcast channel. All locks on
//! `AgentSession` are brief and never held across `.await`.

use std::collections::{HashMap, VecDeque};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, RwLock};

use anyhow::{anyhow, Context, Result};
use serde::Serialize;
use tokio::sync::broadcast;

use crate::api::{
    AgentEvent, AgentMode, AgentSession, ApprovalRequest, EditPolicy, EventStream, PlanStep,
};
use crate::authorization::ApprovalDecision;
use crate::session::{Message as SessionMessage, Session};

use super::events::{self, EventEnvelope, BUFFER_CAPACITY};

const BROADCAST_CAPACITY: usize = 512;

/// `id → live session`. Locked only for map operations.
#[derive(Default)]
pub struct SessionRegistry {
    inner: Mutex<HashMap<String, Arc<SessionHandle>>>,
}

impl SessionRegistry {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn insert(&self, handle: Arc<SessionHandle>) {
        self.inner
            .lock()
            .expect("session registry mutex poisoned")
            .insert(handle.id.clone(), handle);
    }

    pub fn get(&self, id: &str) -> Option<Arc<SessionHandle>> {
        self.inner
            .lock()
            .expect("session registry mutex poisoned")
            .get(id)
            .cloned()
    }

    pub fn remove(&self, id: &str) -> Option<Arc<SessionHandle>> {
        self.inner
            .lock()
            .expect("session registry mutex poisoned")
            .remove(id)
    }
}

/// Snapshot state restored from a persisted session on resume.
#[derive(Debug, Default)]
pub struct SessionSeed {
    pub messages: Vec<Message>,
    pub plan: Option<PlanSnapshot>,
    pub changes: Vec<ChangeEntry>,
    pub verification: Vec<VerificationEntry>,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
}

impl SessionSeed {
    pub fn from_session(session: &Session) -> Self {
        let messages = session
            .messages
            .iter()
            .filter_map(|message| match message {
                SessionMessage::User { content } => Some(Message {
                    role: "user".to_string(),
                    content: content.clone(),
                    ts: session.updated_at.clone(),
                }),
                SessionMessage::Assistant { content } => {
                    // Runtime bookkeeping ("Session update: Authorization…")
                    // is model context, not conversation.
                    if content.starts_with("Session update:") {
                        return None;
                    }
                    Some(Message {
                        role: "assistant".to_string(),
                        content: content.clone(),
                        ts: session.updated_at.clone(),
                    })
                }
                SessionMessage::Summary { content } => Some(Message {
                    role: "assistant".to_string(),
                    content: content.clone(),
                    ts: session.updated_at.clone(),
                }),
                SessionMessage::Tool { .. } => None,
            })
            .collect();

        let plan = session.task.plan.as_ref().map(|plan| PlanSnapshot {
            objective: plan.objective.clone(),
            steps: plan
                .steps
                .iter()
                .map(|step| PlanStep {
                    text: step.text.clone(),
                    done: step.done,
                })
                .collect(),
        });

        let changes = session
            .task
            .modified_files
            .iter()
            .map(|path| ChangeEntry {
                path: path.display().to_string(),
                stats: String::new(),
            })
            .collect();

        let verification = session
            .task
            .verification
            .iter()
            .map(|entry| VerificationEntry {
                command: format!("{:?}", entry.kind),
                success: matches!(
                    entry.status,
                    crate::verification::VerificationStatus::Passed
                ),
                summary: entry.summary.clone(),
            })
            .collect();

        Self {
            messages,
            plan,
            changes,
            verification,
            created_at: Some(session.created_at.clone()),
            updated_at: Some(session.updated_at.clone()),
        }
    }
}

/// Why an approval decision could not be applied.
#[derive(Debug)]
pub enum ApprovalError {
    /// No approval is pending, or another client already decided.
    Stale,
    /// The id does not match the pending approval.
    Unknown,
    Internal(String),
}

/// One live agent session plus its fan-out state.
pub struct SessionHandle {
    pub id: String,
    pub session: Arc<Mutex<AgentSession>>,
    pub view: Arc<RwLock<SessionSnapshot>>,
    pub seq: AtomicU64,
    pub buffer: Mutex<VecDeque<EventEnvelope>>,
    pub tx: broadcast::Sender<EventEnvelope>,
}

impl SessionHandle {
    /// Take the single event stream, seed the snapshot, and start the pump.
    pub fn start(
        session: AgentSession,
        workspace: PathBuf,
        mode: AgentMode,
        edit_policy: EditPolicy,
        model: String,
        seed: SessionSeed,
    ) -> Result<Arc<Self>> {
        let id = session.session_id().to_string();
        let stream = session
            .subscribe()
            .context("failed to subscribe to the agent session")?;

        let now = events::timestamp();
        let created_at = seed.created_at.clone().unwrap_or_else(|| now.clone());
        let updated_at = seed.updated_at.clone().unwrap_or_else(|| now.clone());
        let snapshot = SessionSnapshot {
            id: id.clone(),
            workspace: workspace.display().to_string(),
            mode: mode.as_str().to_string(),
            edit_policy: edit_policy.as_str().to_string(),
            model: model.clone(),
            running: false,
            pending_approval: None,
            messages: seed.messages,
            plan: seed.plan,
            changes: seed.changes,
            verification: seed.verification,
            usage: UsageSnapshot::default(),
            last_error: None,
            last_seq: 0,
            created_at,
            updated_at,
            assistant_open: false,
        };

        let (tx, _) = broadcast::channel(BROADCAST_CAPACITY);
        let handle = Arc::new(Self {
            id,
            session: Arc::new(Mutex::new(session)),
            view: Arc::new(RwLock::new(snapshot)),
            seq: AtomicU64::new(0),
            buffer: Mutex::new(VecDeque::with_capacity(BUFFER_CAPACITY)),
            tx,
        });

        spawn_pump(Arc::clone(&handle), stream);
        Ok(handle)
    }

    pub fn snapshot(&self) -> SessionSnapshot {
        self.view
            .read()
            .expect("session view lock poisoned")
            .clone()
    }

    /// Mark a turn as running and record the user message. Returns `false` if a
    /// turn is already running (the caller returns `409`).
    pub fn begin_turn(&self, content: String) -> bool {
        let now = events::timestamp();
        let mut view = self.view.write().expect("session view lock poisoned");
        if view.running {
            return false;
        }
        view.running = true;
        view.last_error = None;
        view.assistant_open = false;
        view.messages.push(Message {
            role: "user".to_string(),
            content,
            ts: now.clone(),
        });
        view.updated_at = now;
        true
    }

    /// Undo [`SessionHandle::begin_turn`] when the command cannot be queued.
    pub fn cancel_turn(&self) {
        let mut view = self.view.write().expect("session view lock poisoned");
        view.running = false;
        view.updated_at = events::timestamp();
    }

    /// Queue a message on the agent session without awaiting.
    ///
    /// `AgentSession::send` is an `async fn` but never yields: it only pushes to
    /// an unbounded channel. Polling once keeps the session lock off the await
    /// path, which the server contract forbids holding.
    pub fn send(&self, content: String) -> Result<()> {
        let guard = self
            .session
            .lock()
            .map_err(|_| anyhow!("agent session mutex poisoned"))?;
        match poll_once(guard.send(content)) {
            Some(result) => result,
            None => Err(anyhow!("agent session command queue is unexpectedly full")),
        }
    }

    /// Switch Ask ↔ Agent without restarting the session.
    pub fn set_mode(&self, mode: AgentMode) -> Result<EditPolicy> {
        let edit_policy = {
            let guard = self
                .session
                .lock()
                .map_err(|_| anyhow!("agent session mutex poisoned"))?;
            guard.set_mode(mode)?;
            guard.edit_policy()
        };

        let mut view = self.view.write().expect("session view lock poisoned");
        view.mode = mode.as_str().to_string();
        view.edit_policy = edit_policy.as_str().to_string();
        view.updated_at = events::timestamp();
        Ok(edit_policy)
    }

    /// Ask the current turn to stop after the current step.
    pub fn request_stop(&self) -> Result<()> {
        let guard = self
            .session
            .lock()
            .map_err(|_| anyhow!("agent session mutex poisoned"))?;
        guard.request_stop();
        Ok(())
    }

    /// Apply a decision to the pending approval. First writer wins.
    pub fn resolve_approval(
        &self,
        approval_id: &str,
        decision: ApprovalDecision,
    ) -> std::result::Result<(), ApprovalError> {
        {
            let mut view = self.view.write().expect("session view lock poisoned");
            match view.pending_approval.as_ref() {
                None => return Err(ApprovalError::Stale),
                Some(pending) if pending.id != approval_id => return Err(ApprovalError::Unknown),
                Some(_) => {
                    view.pending_approval = None;
                    view.updated_at = events::timestamp();
                }
            }
        }

        let guard = self
            .session
            .lock()
            .map_err(|_| ApprovalError::Internal("agent session mutex poisoned".into()))?;
        let result = match decision {
            ApprovalDecision::ApproveOnce => poll_once(guard.approve(approval_id)),
            ApprovalDecision::ApproveForTask => poll_once(guard.approve_for_task(approval_id)),
            ApprovalDecision::Reject => poll_once(guard.reject(approval_id)),
        };
        match result {
            Some(Ok(())) => Ok(()),
            Some(Err(error)) => Err(ApprovalError::Internal(format!("{error:#}"))),
            None => Err(ApprovalError::Internal(
                "approval queue is unexpectedly full".into(),
            )),
        }
    }

    /// Shared handle for blocking shutdown off the async runtime.
    pub fn session_arc(&self) -> Arc<Mutex<AgentSession>> {
        Arc::clone(&self.session)
    }

    fn record(&self, event: AgentEvent) {
        let seq = self.seq.fetch_add(1, Ordering::SeqCst) + 1;
        let ts = events::timestamp();

        {
            let mut view = self.view.write().expect("session view lock poisoned");
            apply_event(&mut view, &event, &ts);
            view.last_seq = seq;
            view.updated_at = ts.clone();
        }

        let envelope = EventEnvelope { seq, ts, event };

        {
            let mut buffer = self.buffer.lock().expect("event buffer mutex poisoned");
            if buffer.len() >= BUFFER_CAPACITY {
                buffer.pop_front();
            }
            buffer.push_back(envelope.clone());
        }

        // No receivers is normal (no browser attached yet).
        let _ = self.tx.send(envelope);
    }
}

fn spawn_pump(handle: Arc<SessionHandle>, mut stream: EventStream) {
    tokio::spawn(async move {
        while let Some(event) = stream.recv().await {
            handle.record(event);
        }
        // The agent worker stopped; make the snapshot consistent.
        let mut view = handle.view.write().expect("session view lock poisoned");
        view.running = false;
        view.pending_approval = None;
        view.updated_at = events::timestamp();
    });
}

/// Poll a future once without blocking or yielding.
fn poll_once<F: std::future::Future>(future: F) -> Option<F::Output> {
    let waker = std::task::Waker::noop();
    let mut context = std::task::Context::from_waker(waker);
    let mut future = std::pin::pin!(future);
    match future.as_mut().poll(&mut context) {
        std::task::Poll::Ready(output) => Some(output),
        std::task::Poll::Pending => None,
    }
}

/// Update the snapshot for one event. Pure so it is easy to unit-test.
fn apply_event(view: &mut SessionSnapshot, event: &AgentEvent, ts: &str) {
    match event {
        AgentEvent::Started { model, .. } => {
            view.running = true;
            view.last_error = None;
            view.model = model.clone();
            view.assistant_open = false;
        }
        AgentEvent::TextDelta { content } => {
            let open = view.assistant_open
                && view
                    .messages
                    .last()
                    .map(|message| message.role == "assistant")
                    .unwrap_or(false);
            if open {
                if let Some(message) = view.messages.last_mut() {
                    message.content.push_str(content);
                }
            } else {
                view.messages.push(Message {
                    role: "assistant".to_string(),
                    content: content.clone(),
                    ts: ts.to_string(),
                });
                view.assistant_open = true;
            }
        }
        AgentEvent::PlanUpdated {
            objective, steps, ..
        } => {
            view.plan = Some(PlanSnapshot {
                objective: objective.clone(),
                steps: steps.clone(),
            });
        }
        AgentEvent::ToolStarted { .. } | AgentEvent::ToolCompleted { .. } => {
            // Activity rows are derived from the live SSE stream, not the
            // snapshot contract.
        }
        AgentEvent::FileChanged { path } => {
            let path = path.display().to_string();
            if !view.changes.iter().any(|change| change.path == path) {
                view.changes.push(ChangeEntry {
                    path,
                    stats: String::new(),
                });
            }
        }
        AgentEvent::VerificationCompleted {
            command,
            success,
            summary,
        } => {
            view.verification.push(VerificationEntry {
                command: command.clone(),
                success: *success,
                summary: summary.clone(),
            });
        }
        AgentEvent::ApprovalRequired { request } => {
            view.pending_approval = Some(request.clone());
            view.assistant_open = false;
        }
        AgentEvent::Error { message } => {
            // Keep the first error of a turn: later recovery chatter often
            // masks the root cause (for example an approval timeout).
            if view.last_error.is_none() {
                view.last_error = Some(message.clone());
            }
        }
        AgentEvent::Finished { result } => {
            view.running = false;
            view.pending_approval = None;
            view.assistant_open = false;
            view.usage = UsageSnapshot {
                input_tokens: result.usage.input_tokens,
                output_tokens: result.usage.output_tokens,
                elapsed_ms: result.duration_ms,
            };
        }
    }
}

/// Wire shape of `GET /api/sessions/:id`.
#[derive(Debug, Clone, Serialize)]
pub struct SessionSnapshot {
    pub id: String,
    pub workspace: String,
    pub mode: String,
    pub edit_policy: String,
    pub model: String,
    pub running: bool,
    pub pending_approval: Option<ApprovalRequest>,
    pub messages: Vec<Message>,
    pub plan: Option<PlanSnapshot>,
    pub changes: Vec<ChangeEntry>,
    pub verification: Vec<VerificationEntry>,
    pub usage: UsageSnapshot,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_error: Option<String>,
    pub last_seq: u64,
    pub created_at: String,
    pub updated_at: String,
    /// Internal accumulator flag; never sent over the wire.
    #[serde(skip)]
    assistant_open: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct Message {
    pub role: String,
    pub content: String,
    pub ts: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct PlanSnapshot {
    pub objective: String,
    pub steps: Vec<PlanStep>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ChangeEntry {
    pub path: String,
    pub stats: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct VerificationEntry {
    pub command: String,
    pub success: bool,
    pub summary: String,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct UsageSnapshot {
    pub input_tokens: u64,
    pub output_tokens: u64,
    pub elapsed_ms: u64,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::events::{PlanStep as ApiPlanStep, RunResult, RunStatus, RunUsage};

    fn snapshot() -> SessionSnapshot {
        SessionSnapshot {
            id: "s1".into(),
            workspace: "/tmp".into(),
            mode: "agent".into(),
            edit_policy: "confirm".into(),
            model: "m".into(),
            running: false,
            pending_approval: None,
            messages: Vec::new(),
            plan: None,
            changes: Vec::new(),
            verification: Vec::new(),
            usage: UsageSnapshot::default(),
            last_error: None,
            last_seq: 0,
            created_at: "t0".into(),
            updated_at: "t0".into(),
            assistant_open: false,
        }
    }

    #[test]
    fn text_deltas_merge_into_one_assistant_message() {
        let mut view = snapshot();
        apply_event(
            &mut view,
            &AgentEvent::TextDelta {
                content: "hello ".into(),
            },
            "t1",
        );
        apply_event(
            &mut view,
            &AgentEvent::TextDelta {
                content: "world".into(),
            },
            "t2",
        );

        assert_eq!(view.messages.len(), 1);
        assert_eq!(view.messages[0].role, "assistant");
        assert_eq!(view.messages[0].content, "hello world");
    }

    #[test]
    fn a_new_turn_opens_a_new_assistant_message() {
        let mut view = snapshot();
        apply_event(
            &mut view,
            &AgentEvent::TextDelta {
                content: "first".into(),
            },
            "t1",
        );
        apply_event(
            &mut view,
            &AgentEvent::Started {
                run_id: "r2".into(),
                mode: "ask".into(),
                workspace: PathBuf::from("/tmp"),
                model: "m".into(),
            },
            "t2",
        );
        apply_event(
            &mut view,
            &AgentEvent::TextDelta {
                content: "second".into(),
            },
            "t3",
        );

        assert_eq!(view.messages.len(), 2);
        assert_eq!(view.messages[0].content, "first");
        assert_eq!(view.messages[1].content, "second");
    }

    #[test]
    fn plan_changes_and_verification_are_recorded() {
        let mut view = snapshot();
        apply_event(
            &mut view,
            &AgentEvent::PlanUpdated {
                version: 2,
                objective: "fix tests".into(),
                steps: vec![ApiPlanStep {
                    text: "patch".into(),
                    done: true,
                }],
            },
            "t1",
        );
        apply_event(
            &mut view,
            &AgentEvent::FileChanged {
                path: PathBuf::from("src/lib.rs"),
            },
            "t2",
        );
        apply_event(
            &mut view,
            &AgentEvent::FileChanged {
                path: PathBuf::from("src/lib.rs"),
            },
            "t3",
        );
        apply_event(
            &mut view,
            &AgentEvent::VerificationCompleted {
                command: "cargo test".into(),
                success: true,
                summary: "ok".into(),
            },
            "t4",
        );

        assert_eq!(view.plan.as_ref().unwrap().objective, "fix tests");
        assert_eq!(view.plan.as_ref().unwrap().steps.len(), 1);
        assert_eq!(view.changes.len(), 1);
        assert_eq!(view.verification.len(), 1);
    }

    #[test]
    fn finished_clears_running_and_records_usage() {
        let mut view = snapshot();
        view.running = true;
        view.pending_approval = Some(ApprovalRequest {
            id: "a".into(),
            kind: crate::api::ApprovalKind::FileEdit,
            summary: "edit".into(),
            reason: "needed".into(),
            paths: Vec::new(),
            preview: None,
        });
        apply_event(
            &mut view,
            &AgentEvent::FileChanged {
                path: PathBuf::from("a.txt"),
            },
            "t1",
        );
        apply_event(
            &mut view,
            &AgentEvent::Finished {
                result: RunResult {
                    run_id: "r".into(),
                    status: RunStatus::Completed,
                    success: true,
                    summary: Some("done".into()),
                    changed_files: vec![PathBuf::from("a.txt")],
                    steps: 2,
                    model_turns: 3,
                    duration_ms: 1500,
                    stop_reason: "TaskComplete".into(),
                    log_path: PathBuf::from("log"),
                    usage: RunUsage {
                        model_calls: 3,
                        input_tokens: 100,
                        output_tokens: 20,
                        cached_input_tokens: None,
                        estimated_cost_usd: None,
                    },
                },
            },
            "t1",
        );

        assert!(!view.running);
        assert!(view.pending_approval.is_none());
        assert_eq!(view.usage.input_tokens, 100);
        assert_eq!(view.usage.output_tokens, 20);
        assert_eq!(view.usage.elapsed_ms, 1500);
        assert_eq!(view.changes.len(), 1);
    }

    #[test]
    fn errors_are_stored_for_refresh() {
        let mut view = snapshot();
        apply_event(
            &mut view,
            &AgentEvent::Error {
                message: "boom".into(),
            },
            "t1",
        );
        apply_event(
            &mut view,
            &AgentEvent::Error {
                message: "recovery chatter".into(),
            },
            "t2",
        );
        assert_eq!(view.last_error.as_deref(), Some("boom"));
    }

    #[test]
    fn poll_once_resolves_immediately_ready_futures() {
        assert_eq!(poll_once(std::future::ready(7)), Some(7));
    }

    #[test]
    fn seed_hydrates_messages_plan_and_changes() {
        use crate::session::{Message as StoredMessage, Session, SessionSettings};
        use crate::state::plan::{AgentPlan, PlanStep as StoredStep};

        let mut session = Session::new(
            "/tmp",
            SessionSettings {
                model_id: "m".into(),
                max_steps: 5,
                edit_policy: crate::authorization::EditPolicy::ConfirmBeforeFirstEdit,
            },
        );
        session.messages.push(StoredMessage::user("fix the tests"));
        session.messages.push(StoredMessage::assistant("on it"));
        session
            .messages
            .push(StoredMessage::tool("read_file", "ok"));
        session.messages.push(StoredMessage::assistant(
            "Session update: Authorization changed.",
        ));
        session.task.plan = Some(AgentPlan {
            id: "plan".into(),
            version: 2,
            objective: "fix tests".into(),
            steps: vec![StoredStep {
                text: "patch".into(),
                done: true,
            }],
            status: Default::default(),
            constraints: Vec::new(),
        });
        session
            .task
            .modified_files
            .push(PathBuf::from("src/lib.rs"));

        let seed = SessionSeed::from_session(&session);
        assert_eq!(seed.messages.len(), 2);
        assert_eq!(seed.messages[0].role, "user");
        assert_eq!(seed.messages[1].role, "assistant");
        let plan = seed.plan.expect("plan hydrated");
        assert_eq!(plan.objective, "fix tests");
        assert_eq!(plan.steps[0].text, "patch");
        assert_eq!(seed.changes.len(), 1);
        assert_eq!(seed.changes[0].path, "src/lib.rs");
    }
}
