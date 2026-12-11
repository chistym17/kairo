//! Session routes: create, snapshot, send, and the SSE stream.

use std::path::PathBuf;
use std::sync::Arc;

use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::json;

use crate::api::{AgentConfig, AgentMode, EditPolicy, SessionSource};

use crate::server::app::AppState;
use crate::server::auth::error_response;
use crate::server::events;
use crate::server::sessions::SessionHandle;

#[derive(Debug, Default, Deserialize)]
pub struct CreateSessionBody {
    /// Absolute path; defaults to the server workspace.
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
}

/// `POST /api/sessions`
pub async fn create(
    State(state): State<Arc<AppState>>,
    Json(body): Json<CreateSessionBody>,
) -> Response {
    let workspace = body.workspace.unwrap_or_else(|| state.workspace.clone());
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

    let mode = match body.mode.as_deref() {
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
        AgentMode::Agent => match body.edit_policy.as_deref() {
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
        .session(SessionSource::Ephemeral);
    if let Some(model) = body.model {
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

    let handle = match SessionHandle::start(session, workspace, mode, edit_policy, model) {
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

/// `GET /api/sessions/:id`
pub async fn show(State(state): State<Arc<AppState>>, Path(id): Path<String>) -> Response {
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
    Path(id): Path<String>,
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

#[derive(Debug, Default, Deserialize)]
pub struct EventsQuery {
    /// Last sequence the client has. Missing → replay the whole buffer.
    #[serde(default)]
    pub since: Option<u64>,
}

/// `GET /api/sessions/:id/events?since=`
pub async fn events(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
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
