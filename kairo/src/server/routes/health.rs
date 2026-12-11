//! `GET /api/health`.

use std::sync::Arc;

use axum::extract::State;
use axum::Json;
use serde::Serialize;

use crate::server::app::AppState;

/// Wire shape for the health probe. `protocol` bumps on breaking API changes.
#[derive(Debug, Serialize)]
pub struct HealthResponse {
    pub ok: bool,
    pub version: String,
    pub protocol: u32,
    pub model: String,
    pub workspace: String,
}

pub async fn health(State(state): State<Arc<AppState>>) -> Json<HealthResponse> {
    Json(HealthResponse {
        ok: true,
        version: state.version.to_string(),
        protocol: 1,
        model: state.model.clone(),
        workspace: state.workspace.display().to_string(),
    })
}
