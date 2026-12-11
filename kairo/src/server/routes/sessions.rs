//! Session routes: create/resume, snapshots, commands, approvals, diff, SSE.

use std::path::PathBuf;
use std::sync::Arc;

use axum::extract::{Path as AxumPath, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::json;

use crate::api::{AgentConfig, AgentMode, EditPolicy, SessionSource};
use crate::authorization::ApprovalDecision;
use crate::session::SessionManager;

use crate::server::app::AppState;
use crate::server::auth::error_response;
use crate::server::events;
use crate::server::sessions::{ApprovalError, SessionHandle, SessionSeed};
use crate::server::workspace;

#[derive(Debug, Default, Deserialize)]
pub struct CreateSessionBody {
    /// Absolute path; defaults to the server workspace (or the stored
    /// workspace when resuming).
    #[serde(default)]
    pub workspace: Option<PathBuf>,
    /// `ask` | `agent` (default `agent`).
    #[serde(default)]
    pub mode: Option<String>,
    /// `readonly` | `confirm` | `auto`. Ignored for `ask`.
    #[serde(default)]
    pub edit_policy: Option<String>,
    /// Overrides the configured model for this session.
    #[serde(default)]
    pub model: Option<String>,
    /// Resume a persisted session id instead of creating a new one.
    #[serde(default)]
    pub session_id: Option<String>,
}

/// `POST /api/sessions`
pub async fn create(
    State(state): State<Arc<AppState>>,
    Json(body): Json<CreateSessionBody>,
) -> Response {
    let CreateSessionBody {
        workspace,
        mode,
        edit_policy,
        model,
        session_id,
    } = body;

    let resume_id = session_id
        .as_deref()
        .map(str::trim)
        .filter(|id| !id.is_empty())
        .map(str::to_string);

    let (workspace, session_source, seed) = if let Some(id) = resume_id {
        if state.sessions.get(&id).is_some() {
            return error_response(
                StatusCode::CONFLICT,
                "session_running",
                format!("session is already live: {id}"),
            );
        }
        let manager = SessionManager::with_default_dir();
        let stored = match manager.load(&id) {
            Ok(session) => session,
            Err(error) => {
                return error_response(
                    StatusCode::NOT_FOUND,
                    "session_not_found",
                    format!("could not load session {id}: {error:#}"),
                )
            }
        };
        let workspace = workspace.unwrap_or_else(|| stored.workspace_root.clone());
        let seed = SessionSeed::from_session(&stored);
        (workspace, SessionSource::Resume(id), seed)
    } else {
        let workspace = workspace.unwrap_or_else(|| state.workspace.clone());
        (workspace, SessionSource::Persistent, SessionSeed::default())
    };

    if !workspace.exists() {
        return error_response(
            StatusCode::BAD_REQUEST,
            "invalid_workspace",
            format!("workspace does not exist: {}", workspace.display()),
        );
    }
    if !workspace.is_dir() {
        return error_response(
            StatusCode::BAD_REQUEST,
            "invalid_workspace",
            format!("workspace is not a directory: {}", workspace.display()),
        );
    }
    let workspace = workspace.canonicalize().unwrap_or(workspace);

    let mode = match mode.as_deref() {
        None => AgentMode::Agent,
        Some(raw) => match AgentMode::parse(raw) {
            Some(mode) => mode,
            None => {
                return error_response(
                    StatusCode::BAD_REQUEST,
                    "invalid_mode",
                    "mode must be ask or agent",
                )
            }
        },
    };

    let edit_policy = match mode {
        AgentMode::Ask => EditPolicy::ReadOnly,
        AgentMode::Agent => match edit_policy.as_deref() {
            None => mode.default_edit_policy(),
            Some(raw) => match EditPolicy::parse(raw) {
                Some(policy) => policy,
                None => {
                    return error_response(
                        StatusCode::BAD_REQUEST,
                        "invalid_edit_policy",
                        "edit_policy must be readonly, confirm, or auto",
                    )
                }
            },
        },
    };

    let mut builder = AgentConfig::builder()
        .workspace(&workspace)
        .mode(mode)
        .edit_policy(edit_policy)
        .session(session_source);
    if let Some(model) = model {
        builder = builder.model(model);
    }

    let config = match builder.build() {
        Ok(config) => config,
        Err(error) => {
            return error_response(
                StatusCode::BAD_REQUEST,
                "invalid_config",
                format!("{error:#}"),
            )
        }
    };
    let model = config.model().to_string();

    let session = match crate::api::AgentSession::open(config) {
        Ok(session) => session,
        Err(error) => {
            return error_response(
                StatusCode::INTERNAL_SERVER_ERROR,
                "session_open_failed",
                format!("{error:#}"),
            )
        }
    };

    let handle = match SessionHandle::start(session, workspace, mode, edit_policy, model, seed) {
        Ok(handle) => handle,
        Err(error) => {
            return error_response(
                StatusCode::INTERNAL_SERVER_ERROR,
                "session_open_failed",
                format!("{error:#}"),
            )
        }
    };

    let snapshot = handle.snapshot();
    state.sessions.insert(handle);

    (StatusCode::CREATED, Json(json!({ "session": snapshot }))).into_response()
}

#[derive(Debug, Default, Deserialize)]
pub struct ListQuery {
    #[serde(default)]
    pub workspace: Option<PathBuf>,
}

/// `GET /api/sessions?workspace=`
pub async fn list(State(_state): State<Arc<AppState>>, Query(query): Query<ListQuery>) -> Response {
    let manager = SessionManager::with_default_dir();
    let summaries = match manager.list() {
        Ok(summaries) => summaries,
        Err(error) => {
            return error_response(
                StatusCode::INTERNAL_SERVER_ERROR,
                "list_failed",
                format!("{error:#}"),
            )
        }
    };

    let filter = query.workspace.and_then(|path| path.canonicalize().ok());

    let sessions: Vec<_> = summaries
        .into_iter()
        .filter(|summary| {
            filter.as_ref().map_or(true, |wanted| {
                summary
                    .workspace_root
                    .canonicalize()
                    .map(|path| path == *wanted)
                    .unwrap_or(false)
            })
        })
        .map(|summary| {
            json!({
                "id": summary.id,
                "title": summary.title,
                "workspace": summary.workspace_root,
                "created_at": summary.created_at,
                "updated_at": summary.updated_at,
                "status": summary.status,
                "file_count": summary.file_count,
                "model": summary.model_id,
            })
        })
        .collect();

    Json(json!({ "sessions": sessions })).into_response()
}

/// `GET /api/sessions/:id`
pub async fn show(State(state): State<Arc<AppState>>, AxumPath(id): AxumPath<String>) -> Response {
    match state.sessions.get(&id) {
        Some(handle) => Json(handle.snapshot()).into_response(),
        None => not_found(&id),
    }
}

#[derive(Debug, Deserialize)]
pub struct SendMessageBody {
    pub content: String,
}

/// `POST /api/sessions/:id/messages`
pub async fn send_message(
    State(state): State<Arc<AppState>>,
    AxumPath(id): AxumPath<String>,
    Json(body): Json<SendMessageBody>,
) -> Response {
    let Some(handle) = state.sessions.get(&id) else {
        return not_found(&id);
    };

    let content = body.content.trim().to_string();
    if content.is_empty() {
        return error_response(
            StatusCode::BAD_REQUEST,
            "empty_message",
            "content must not be empty",
        );
    }

    if !handle.begin_turn(content.clone()) {
        return error_response(
            StatusCode::CONFLICT,
            "turn_running",
            "a turn is already running for this session",
        );
    }

    match handle.send(content) {
        Ok(()) => {
            let turn_id = uuid::Uuid::new_v4().to_string();
            (
                StatusCode::ACCEPTED,
                Json(json!({ "accepted": true, "turn_id": turn_id })),
            )
                .into_response()
        }
        Err(error) => {
            handle.cancel_turn();
            error_response(
                StatusCode::INTERNAL_SERVER_ERROR,
                "send_failed",
                format!("{error:#}"),
            )
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct ModeBody {
    pub mode: String,
}

/// `POST /api/sessions/:id/mode`
pub async fn update_mode(
    State(state): State<Arc<AppState>>,
    AxumPath(id): AxumPath<String>,
    Json(body): Json<ModeBody>,
) -> Response {
    let Some(handle) = state.sessions.get(&id) else {
        return not_found(&id);
    };

    let Some(mode) = AgentMode::parse(&body.mode) else {
        return error_response(
            StatusCode::BAD_REQUEST,
            "invalid_mode",
            "mode must be ask or agent",
        );
    };

    match handle.set_mode(mode) {
        Ok(edit_policy) => Json(json!({
            "mode": mode.as_str(),
            "edit_policy": edit_policy.as_str(),
        }))
        .into_response(),
        Err(error) => error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            "mode_failed",
            format!("{error:#}"),
        ),
    }
}

/// `POST /api/sessions/:id/stop`
pub async fn stop(State(state): State<Arc<AppState>>, AxumPath(id): AxumPath<String>) -> Response {
    let Some(handle) = state.sessions.get(&id) else {
        return not_found(&id);
    };

    match handle.request_stop() {
        Ok(()) => Json(json!({ "ok": true })).into_response(),
        Err(error) => error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            "stop_failed",
            format!("{error:#}"),
        ),
    }
}

#[derive(Debug, Deserialize)]
pub struct ApprovalBody {
    /// `once` | `task` | `reject`
    pub decision: String,
}

/// `POST /api/sessions/:id/approvals/:aid`
pub async fn decide_approval(
    State(state): State<Arc<AppState>>,
    AxumPath((id, approval_id)): AxumPath<(String, String)>,
    Json(body): Json<ApprovalBody>,
) -> Response {
    let Some(handle) = state.sessions.get(&id) else {
        return not_found(&id);
    };

    let decision = match body.decision.trim().to_ascii_lowercase().as_str() {
        "once" | "approve" | "approve_once" => ApprovalDecision::ApproveOnce,
        "task" | "approve_for_task" | "approve-task" => ApprovalDecision::ApproveForTask,
        "reject" | "deny" => ApprovalDecision::Reject,
        other => {
            return error_response(
                StatusCode::BAD_REQUEST,
                "invalid_decision",
                format!("unknown decision '{other}' (use once|task|reject)"),
            )
        }
    };

    match handle.resolve_approval(&approval_id, decision) {
        Ok(()) => Json(json!({ "ok": true, "approval_id": approval_id })).into_response(),
        Err(ApprovalError::Stale) => error_response(
            StatusCode::CONFLICT,
            "approval_stale",
            "approval is no longer pending",
        ),
        Err(ApprovalError::Unknown) => error_response(
            StatusCode::NOT_FOUND,
            "approval_not_found",
            format!("approval not found: {approval_id}"),
        ),
        Err(ApprovalError::Internal(error)) => {
            error_response(StatusCode::INTERNAL_SERVER_ERROR, "approval_failed", error)
        }
    }
}

/// `GET /api/sessions/:id/changes`
pub async fn changes(
    State(state): State<Arc<AppState>>,
    AxumPath(id): AxumPath<String>,
) -> Response {
    let Some(handle) = state.sessions.get(&id) else {
        return not_found(&id);
    };

    let snapshot = handle.snapshot();
    let workspace = PathBuf::from(&snapshot.workspace);

    let changes: Vec<_> = snapshot
        .changes
        .iter()
        .map(|change| {
            let stats = workspace::resolve(&workspace, &change.path)
                .and_then(|_| workspace::stats(&workspace, &change.path))
                .unwrap_or_else(|| change.stats.clone());
            json!({ "path": change.path, "stats": stats })
        })
        .collect();

    Json(json!({ "changes": changes })).into_response()
}

#[derive(Debug, Deserialize)]
pub struct DiffQuery {
    pub path: String,
}

/// `GET /api/sessions/:id/diff?path=`
pub async fn diff(
    State(state): State<Arc<AppState>>,
    AxumPath(id): AxumPath<String>,
    Query(query): Query<DiffQuery>,
) -> Response {
    let Some(handle) = state.sessions.get(&id) else {
        return not_found(&id);
    };

    let snapshot = handle.snapshot();
    let workspace = PathBuf::from(&snapshot.workspace);
    let path = query.path.trim();

    if workspace::resolve(&workspace, path).is_none() {
        return error_response(
            StatusCode::BAD_REQUEST,
            "path_escape",
            "path must stay inside the session workspace",
        );
    }

    let diff = workspace::diff(&workspace, path).unwrap_or_default();
    Json(json!({ "path": path, "diff": diff })).into_response()
}

/// `POST /api/sessions/:id/shutdown`
pub async fn shutdown(
    State(state): State<Arc<AppState>>,
    AxumPath(id): AxumPath<String>,
) -> Response {
    let Some(handle) = state.sessions.remove(&id) else {
        return not_found(&id);
    };

    let session = handle.session_arc();
    let result = tokio::task::spawn_blocking(move || {
        let guard = session
            .lock()
            .map_err(|_| "agent session mutex poisoned".to_string())?;
        guard.shutdown().map_err(|error| format!("{error:#}"))
    })
    .await;

    match result {
        Ok(Ok(())) => Json(json!({ "ok": true })).into_response(),
        Ok(Err(error)) => {
            error_response(StatusCode::INTERNAL_SERVER_ERROR, "shutdown_failed", error)
        }
        Err(error) => error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            "shutdown_failed",
            format!("shutdown task failed: {error}"),
        ),
    }
}

#[derive(Debug, Default, Deserialize)]
pub struct EventsQuery {
    /// Last sequence the client has. Missing → replay the whole buffer.
    #[serde(default)]
    pub since: Option<u64>,
}

/// `GET /api/sessions/:id/events?since=`
pub async fn events(
    State(state): State<Arc<AppState>>,
    AxumPath(id): AxumPath<String>,
    Query(query): Query<EventsQuery>,
    headers: HeaderMap,
) -> Response {
    let Some(handle) = state.sessions.get(&id) else {
        return not_found(&id);
    };

    let since = query.since.or_else(|| last_event_id(&headers)).unwrap_or(0);

    events::sse_response(handle, since)
}

fn last_event_id(headers: &HeaderMap) -> Option<u64> {
    headers
        .get("last-event-id")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.trim().parse().ok())
}

fn not_found(id: &str) -> Response {
    error_response(
        StatusCode::NOT_FOUND,
        "not_found",
        format!("session not found: {id}"),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::header;

    #[test]
    fn last_event_id_is_parsed() {
        let mut headers = HeaderMap::new();
        headers.insert(
            header::HeaderName::from_static("last-event-id"),
            "42".parse().unwrap(),
        );
        assert_eq!(last_event_id(&headers), Some(42));
        assert_eq!(last_event_id(&HeaderMap::new()), None);
    }
}
