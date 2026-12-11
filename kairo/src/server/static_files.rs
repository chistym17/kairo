//! Static SPA serving.
//!
//! Release builds prefer assets embedded at compile time; debug builds serve
//! `kairo/web/dist` from disk so a frontend rebuild is visible immediately.
//! `KAIRO_WEB_DIST` forces a disk directory and disables the embedded copy.

use std::path::{Component, Path, PathBuf};
use std::sync::Arc;

use axum::extract::{Path as AxumPath, Query, State};
use axum::http::{header, StatusCode};
use axum::response::{Html, IntoResponse, Redirect, Response};
use serde::Deserialize;

use super::app::AppState;
use super::auth;

include!(concat!(env!("OUT_DIR"), "/embedded_web.rs"));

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

/// `GET /assets/*` — hashed Vite bundles.
pub async fn asset(
    State(state): State<Arc<AppState>>,
    AxumPath(path): AxumPath<String>,
) -> Response {
    let path = path.trim_start_matches('/');
    if !safe_relative(path) {
        return StatusCode::NOT_FOUND.into_response();
    }

    match read_asset(&state.dist, &format!("assets/{path}")).await {
        Some(bytes) => (
            [
                (header::CONTENT_TYPE, content_type(path)),
                (header::CACHE_CONTROL, "public, max-age=31536000, immutable"),
            ],
            bytes,
        )
            .into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

/// `GET /robots.txt`
pub async fn robots(State(state): State<Arc<AppState>>) -> Response {
    match read_asset(&state.dist, "robots.txt").await {
        Some(bytes) => {
            ([(header::CONTENT_TYPE, "text/plain; charset=utf-8")], bytes).into_response()
        }
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

async fn serve_index(dist: &Path) -> Response {
    match read_asset(dist, "index.html").await {
        Some(bytes) => match String::from_utf8(bytes) {
            Ok(html) => ([(header::CACHE_CONTROL, "no-cache")], Html(html)).into_response(),
            Err(_) => (
                StatusCode::INTERNAL_SERVER_ERROR,
                Html("<p>index.html is not valid UTF-8.</p>".to_string()),
            )
                .into_response(),
        },
        None => (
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

/// Whether the app shell can be served (embedded or on disk).
pub fn has_index(dist: &Path) -> bool {
    embedded_enabled() || dist.join("index.html").is_file()
}

async fn read_asset(dist: &Path, relative: &str) -> Option<Vec<u8>> {
    let embedded = embedded_enabled();

    // Release prefers the embedded copy; debug prefers disk.
    if embedded && !cfg!(debug_assertions) {
        if let Some(bytes) = embedded_bytes(relative) {
            return Some(bytes);
        }
    }

    if let Ok(bytes) = tokio::fs::read(dist.join(relative)).await {
        return Some(bytes);
    }

    if embedded {
        embedded_bytes(relative)
    } else {
        None
    }
}

fn embedded_enabled() -> bool {
    std::env::var_os("KAIRO_WEB_DIST").is_none() && embedded_web_dir().is_some()
}

fn embedded_bytes(relative: &str) -> Option<Vec<u8>> {
    let dir = embedded_web_dir()?;
    dir.get_file(relative).map(|file| file.contents().to_vec())
}

fn safe_relative(path: &str) -> bool {
    !path.is_empty()
        && !path.contains('\0')
        && Path::new(path)
            .components()
            .all(|component| matches!(component, Component::Normal(_) | Component::CurDir))
}

fn content_type(path: &str) -> &'static str {
    match Path::new(path)
        .extension()
        .and_then(|extension| extension.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase()
        .as_str()
    {
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "html" => "text/html; charset=utf-8",
        "json" | "map" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "txt" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn asset_paths_reject_traversal() {
        assert!(safe_relative("index-abc.js"));
        assert!(safe_relative("nested/file.css"));
        assert!(!safe_relative("../secret"));
        assert!(!safe_relative("/etc/passwd"));
        assert!(!safe_relative(""));
    }

    #[test]
    fn mime_types_cover_bundles() {
        assert!(content_type("index.js").starts_with("text/javascript"));
        assert!(content_type("index.css").starts_with("text/css"));
        assert_eq!(content_type("font.woff2"), "font/woff2");
        assert_eq!(content_type("unknown.bin"), "application/octet-stream");
    }
}
