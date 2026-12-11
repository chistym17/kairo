//! Router and shared state for `kairo serve`.

use std::path::PathBuf;
use std::sync::Arc;

use axum::routing::{get, post};
use axum::{middleware, Router};

use super::auth;
use super::backend::{LiveBackend, SessionBackend};
use super::routes;
use super::sessions::SessionRegistry;
use super::static_files;
use super::ServeOptions;

/// State shared by every route and middleware.
pub struct AppState {
    /// Token accepted in `X-Kairo-Token` and stored in the cookie.
    pub token: String,
    /// Canonical workspace path reported by `/api/health`.
    pub workspace: PathBuf,
    /// Configured model name (no secrets).
    pub model: String,
    /// Directory holding the built SPA.
    pub dist: PathBuf,
    /// Crate version, exposed by `/api/health`.
    pub version: &'static str,
    /// Live agent sessions.
    pub sessions: SessionRegistry,
    /// Opens agent sessions (real provider or a test mock).
    pub backend: Arc<dyn SessionBackend>,
    /// Persisted session store.
    pub sessions_dir: PathBuf,
}

/// Build the full application: SPA, `/api/*`, auth/host middleware.
pub fn build_router(options: &ServeOptions, token: String) -> Router {
    build_router_with(
        options,
        token,
        Arc::new(LiveBackend),
        crate::session::storage::default_sessions_dir(),
    )
}

/// Router constructor with injectable backend/store (tests).
pub fn build_router_with(
    options: &ServeOptions,
    token: String,
    backend: Arc<dyn SessionBackend>,
    sessions_dir: PathBuf,
) -> Router {
    let workspace = options
        .workspace
        .canonicalize()
        .unwrap_or_else(|_| options.workspace.clone());

    let provider = crate::user_config::resolve_provider(None);
    let model = crate::user_config::resolve_model(None, &provider);
    let dist = static_files::dist_dir();

    if !dist.join("index.html").exists() {
        eprintln!(
            "[kairo] warning: web UI not found at {} — run `npm run build` in kairo/web",
            dist.display()
        );
    }

    let state = Arc::new(AppState {
        token,
        workspace,
        model,
        dist: dist.clone(),
        version: env!("CARGO_PKG_VERSION"),
        sessions: SessionRegistry::new(),
        backend,
        sessions_dir,
    });

    let api: Router<Arc<AppState>> = Router::new()
        .route("/health", get(routes::health::health))
        .route(
            "/sessions",
            get(routes::sessions::list).post(routes::sessions::create),
        )
        .route("/sessions/{id}", get(routes::sessions::show))
        .route(
            "/sessions/{id}/messages",
            post(routes::sessions::send_message),
        )
        .route("/sessions/{id}/mode", post(routes::sessions::update_mode))
        .route("/sessions/{id}/stop", post(routes::sessions::stop))
        .route(
            "/sessions/{id}/approvals/{aid}",
            post(routes::sessions::decide_approval),
        )
        .route("/sessions/{id}/changes", get(routes::sessions::changes))
        .route("/sessions/{id}/diff", get(routes::sessions::diff))
        .route("/sessions/{id}/shutdown", post(routes::sessions::shutdown))
        .route("/sessions/{id}/events", get(routes::sessions::events))
        .route_layer(middleware::from_fn_with_state(
            Arc::clone(&state),
            auth::require_api_auth,
        ));

    Router::new()
        .route("/", get(static_files::index))
        .nest("/api", api)
        .nest_service("/assets", static_files::asset_service(&dist))
        .nest_service("/robots.txt", static_files::robots_service(&dist))
        .fallback(static_files::spa_fallback)
        .layer(middleware::from_fn_with_state(
            Arc::clone(&state),
            auth::host_guard,
        ))
        .with_state(state)
}
