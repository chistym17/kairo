//! Local web UI (`kairo serve`).
//!
//! Axum on `127.0.0.1` only. The browser authenticates with a one-time token in
//! the URL; the server exchanges it for an `HttpOnly` cookie. Everything under
//! `/api/` requires that cookie or an `X-Kairo-Token` header, and every request
//! must carry a loopback `Host` (DNS-rebinding guard).
//!
//! Phase 1 serves the static SPA from `kairo/web/dist` and exposes
//! `GET /api/health`. Session routes arrive in later phases.

mod app;
mod auth;
mod backend;
mod events;
mod routes;
mod sessions;
mod static_files;
mod workspace;

pub use backend::{LiveBackend, OpenError, OpenedSession, SessionBackend, SessionSpec};

use std::net::SocketAddr;
use std::path::PathBuf;
use std::process::{Command, Stdio};

use anyhow::{Context, Result};

/// Options for the local web server.
#[derive(Debug, Clone)]
pub struct ServeOptions {
    /// Repository the agent may read and (in agent mode) edit.
    pub workspace: PathBuf,
    /// Port on `127.0.0.1`. `0` lets the OS pick an ephemeral port.
    pub port: u16,
    /// Open the printed URL in the default browser.
    pub open: bool,
}

/// Bind `127.0.0.1` only and serve the UI until Ctrl-C.
pub async fn serve(options: ServeOptions) -> Result<()> {
    crate::logging::set_quiet(true);

    let token = auth::generate_token();

    let addr = SocketAddr::from(([127, 0, 0, 1], options.port));
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .with_context(|| format!("failed to bind {addr}"))?;
    let bound = listener
        .local_addr()
        .context("failed to read the bound address")?;

    let app = app::build_router(&options, token.clone());

    let url = format!("http://127.0.0.1:{}/?token={token}", bound.port());
    eprintln!(
        "[kairo] serve · workspace {} · http://127.0.0.1:{}",
        options.workspace.display(),
        bound.port()
    );
    eprintln!("[kairo] open: {url}");
    eprintln!("[kairo] localhost only — Ctrl-C to stop");

    if options.open {
        open_browser(&url);
    }

    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
            eprintln!("[kairo] shutting down");
        })
        .await
        .context("server error")?;

    Ok(())
}

/// Best-effort browser launch. A missing opener is not fatal: the URL is
/// already printed.
fn open_browser(url: &str) {
    let (program, args): (&str, &[&str]) = if cfg!(target_os = "macos") {
        ("open", &[url])
    } else if cfg!(target_os = "windows") {
        ("cmd", &["/C", "start", "", url])
    } else {
        ("xdg-open", &[url])
    };

    match Command::new(program)
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
    {
        Ok(_) => {}
        Err(e) => eprintln!("[kairo] could not open a browser ({program}): {e}"),
    }
}

/// Test-only router constructor; not part of the stable surface.
#[doc(hidden)]
pub fn build_router_for_tests(
    options: &ServeOptions,
    token: String,
    backend: std::sync::Arc<dyn SessionBackend>,
    sessions_dir: std::path::PathBuf,
) -> axum::Router {
    app::build_router_with(options, token, backend, sessions_dir)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serve_options_keep_ephemeral_ports() {
        let options = ServeOptions {
            workspace: PathBuf::from("."),
            port: 0,
            open: false,
        };
        assert_eq!(options.port, 0);
        assert!(!options.open);
    }
}
