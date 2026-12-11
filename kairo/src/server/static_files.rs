//! Static SPA serving.
//!
//! Phase 1 serves the built UI from disk (`kairo/web/dist`). Release builds
//! will embed the assets in Phase 6.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use axum::extract::{Query, State};
use axum::http::{header, StatusCode};
use axum::response::{Html, IntoResponse, Redirect, Response};
use serde::Deserialize;
use tower_http::services::{ServeDir, ServeFile};

use super::app::AppState;
use super::auth;

/// `GET /?token=…`
#[derive(Debug, Deserialize)]
pub struct TokenQuery {
    #[serde(default)]
    pub token: Option<String>,
}

/// Resolve the directory that holds `index.html` and `assets/`.
///
/// Order: `KAIRO_WEB_DIST` env override → the crate's `web/dist` (works for
/// debug builds and in-repo release builds) → `web/dist` next to the binary.
pub fn dist_dir() -> PathBuf {
    if let Some(path) = std::env::var_os("KAIRO_WEB_DIST") {
        return PathBuf::from(path);
    }

    let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("web")
        .join("dist");
    if manifest.join("index.html").exists() || cfg!(debug_assertions) {
        return manifest;
    }

    std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(|dir| dir.join("web").join("dist")))
        .unwrap_or(manifest)
}

/// Hashed Vite assets under `/assets`.
pub fn asset_service(dist: &Path) -> ServeDir {
    ServeDir::new(dist.join("assets"))
}

/// Root-level files copied from `public/` (currently just `robots.txt`).
pub fn robots_service(dist: &Path) -> ServeFile {
    ServeFile::new(dist.join("robots.txt"))
}

/// `GET /` — exchange `?token=` for a cookie, otherwise serve the app shell.
pub async fn index(
    State(state): State<Arc<AppState>>,
    Query(query): Query<TokenQuery>,
) -> Response {
    if let Some(token) = query.token.as_deref() {
        if auth::token_matches(&state.token, token) {
            let cookie = auth::cookie_header(&state.token);
            return ([(header::SET_COOKIE, cookie)], Redirect::to("/")).into_response();
        }
        return (
            StatusCode::UNAUTHORIZED,
            Html(
                "<!doctype html><meta charset=\"utf-8\"><title>Kairo</title>\
                 <p>Invalid or missing token. Re-run <code>kairo serve</code> and open \
                 the printed URL.</p>"
                    .to_string(),
            ),
        )
            .into_response();
    }

    serve_index(&state.dist).await
}

/// Client-side routes (`/s/<id>`, `/demo`, …) get the app shell with a 200.
pub async fn spa_fallback(State(state): State<Arc<AppState>>) -> Response {
    serve_index(&state.dist).await
}

async fn serve_index(dist: &Path) -> Response {
    match tokio::fs::read_to_string(dist.join("index.html")).await {
        Ok(html) => Html(html).into_response(),
        Err(_) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Html(format!(
                "<!doctype html><meta charset=\"utf-8\"><title>Kairo</title>\
                 <p>The web UI is not built.</p>\
                 <p>Run <code>npm install &amp;&amp; npm run build</code> in \
                 <code>{}</code>.</p>",
                dist.display()
            )),
        )
            .into_response(),
    }
}
