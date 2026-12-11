//! Localhost token auth, cookie bootstrap, and origin/host checks.
//!
//! The threat model is a browser on the same machine (or a DNS-rebound host
//! pointing at loopback). We therefore:
//! - generate 32 random bytes per server start,
//! - require the token on every `/api/*` request (cookie or header),
//! - reject foreign `Host` headers,
//! - reject cross-site `Origin` headers.

use std::sync::Arc;

use axum::extract::{Request, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use serde_json::json;

use super::app::AppState;

/// Cookie set after visiting `/?token=…`.
pub const COOKIE_NAME: &str = "kairo_token";
/// Header a script or `curl` can use instead of the cookie.
pub const TOKEN_HEADER: &str = "x-kairo-token";
/// Cookie lifetime: one day is plenty for a local dev session.
const COOKIE_MAX_AGE_SECS: u64 = 86_400;

/// Generate a 32-byte token, hex-encoded (64 ASCII characters).
pub fn generate_token() -> String {
    let mut bytes = [0u8; 32];
    getrandom::getrandom(&mut bytes).expect("failed to read random bytes from the OS");
    to_hex(&bytes)
}

fn to_hex(bytes: &[u8]) -> String {
    use std::fmt::Write as _;
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        // Writing to a String cannot fail.
        let _ = write!(out, "{byte:02x}");
    }
    out
}

/// Constant-time-ish comparison so token guesses cannot be timed.
pub fn token_matches(expected: &str, presented: &str) -> bool {
    let a = expected.as_bytes();
    let b = presented.as_bytes();
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

/// `Set-Cookie` value that stores the token for `/api/*` requests.
pub fn cookie_header(token: &str) -> String {
    format!(
        "{COOKIE_NAME}={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={COOKIE_MAX_AGE_SECS}"
    )
}

/// Standard error shape: `{ "error": { "code", "message" } }`.
pub fn error_response(status: StatusCode, code: &str, message: impl Into<String>) -> Response {
    let body = json!({ "error": { "code": code, "message": message.into() } });
    (status, axum::Json(body)).into_response()
}

/// First token found in `X-Kairo-Token` or the cookie jar.
pub fn token_from_headers(headers: &HeaderMap) -> Option<String> {
    if let Some(value) = headers.get(TOKEN_HEADER).and_then(|v| v.to_str().ok()) {
        let value = value.trim();
        if !value.is_empty() {
            return Some(value.to_string());
        }
    }

    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(';'))
        .find_map(|pair| {
            let pair = pair.trim();
            let value = pair.strip_prefix(COOKIE_NAME)?.strip_prefix('=')?;
            if value.is_empty() {
                None
            } else {
                Some(value.to_string())
            }
        })
}

/// Token from a `?token=…` query string (SSE bootstrap only).
pub fn token_from_query(query: Option<&str>) -> Option<String> {
    query?
        .split('&')
        .find_map(|pair| pair.strip_prefix("token="))
        .map(|value| value.to_string())
        .filter(|value| !value.is_empty())
}

/// Extract the host portion of a `Host` header or an `Origin` URL.
///
/// Returns `None` for anything that is not a plain loopback authority, which
/// also rejects userinfo tricks (`http://127.0.0.1@evil.com`).
fn authority_host(value: &str) -> Option<&str> {
    let value = value.trim();
    let authority = if let Some(rest) = value.strip_prefix("http://") {
        rest
    } else if let Some(rest) = value.strip_prefix("https://") {
        rest
    } else {
        value
    };
    let authority = authority.split(['/', '?', '#']).next().unwrap_or(authority);
    if authority.is_empty() || authority.contains('@') {
        return None;
    }

    if authority.starts_with('[') {
        // IPv6 literal: `[::1]` or `[::1]:4317`.
        let close = authority.find(']')?;
        Some(&authority[..=close])
    } else {
        Some(authority.split(':').next().unwrap_or(authority))
    }
}

fn is_loopback_host(host: &str) -> bool {
    matches!(
        host.to_ascii_lowercase().as_str(),
        "127.0.0.1" | "localhost" | "[::1]" | "::1"
    )
}

/// Reject non-loopback `Host` headers (DNS rebinding) on every request.
pub async fn host_guard(
    State(_state): State<Arc<AppState>>,
    request: Request,
    next: Next,
) -> Response {
    let Some(host) = request
        .headers()
        .get(header::HOST)
        .and_then(|value| value.to_str().ok())
    else {
        return error_response(StatusCode::FORBIDDEN, "bad_host", "missing Host header");
    };

    match authority_host(host) {
        Some(host) if is_loopback_host(host) => next.run(request).await,
        _ => error_response(StatusCode::FORBIDDEN, "bad_host", "invalid Host header"),
    }
}

/// Guard for `/api/*`: origin check first (so a foreign page always gets 403),
/// then token check (401).
pub async fn require_api_auth(
    State(state): State<Arc<AppState>>,
    request: Request,
    next: Next,
) -> Response {
    if let Some(origin) = request
        .headers()
        .get(header::ORIGIN)
        .and_then(|value| value.to_str().ok())
    {
        match authority_host(origin) {
            Some(host) if is_loopback_host(host) => {}
            _ => {
                return error_response(
                    StatusCode::FORBIDDEN,
                    "bad_origin",
                    "origin is not this localhost server",
                );
            }
        }
    }

    let authorized = token_from_headers(request.headers())
        .map(|presented| token_matches(&state.token, &presented))
        .unwrap_or(false);

    // EventSource cannot set headers; allow `?token=` on the SSE route only.
    let authorized = authorized
        || (request.uri().path().ends_with("/events")
            && token_from_query(request.uri().query())
                .map(|presented| token_matches(&state.token, &presented))
                .unwrap_or(false));

    if !authorized {
        return error_response(
            StatusCode::UNAUTHORIZED,
            "unauthorized",
            "missing or invalid token",
        );
    }

    next.run(request).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokens_are_64_hex_characters() {
        let token = generate_token();
        assert_eq!(token.len(), 64);
        assert!(token.bytes().all(|b| b.is_ascii_hexdigit()));
        assert_ne!(token, generate_token());
    }

    #[test]
    fn token_comparison_is_exact() {
        assert!(token_matches("abc123", "abc123"));
        assert!(!token_matches("abc123", "abc124"));
        assert!(!token_matches("abc123", "abc1234"));
        assert!(!token_matches("", "abc"));
    }

    #[test]
    fn cookie_is_http_only_and_strict() {
        let cookie = cookie_header("tok");
        assert!(cookie.contains("HttpOnly"));
        assert!(cookie.contains("SameSite=Strict"));
        assert!(cookie.starts_with("kairo_token=tok;"));
    }

    #[test]
    fn cookie_header_is_parsed() {
        let mut headers = HeaderMap::new();
        headers.insert(
            header::COOKIE,
            "a=1; kairo_token=secret; b=2".parse().unwrap(),
        );
        assert_eq!(token_from_headers(&headers).as_deref(), Some("secret"));
    }

    #[test]
    fn token_header_wins() {
        let mut headers = HeaderMap::new();
        headers.insert(header::COOKIE, "kairo_token=cookie".parse().unwrap());
        headers.insert(TOKEN_HEADER, "header".parse().unwrap());
        assert_eq!(token_from_headers(&headers).as_deref(), Some("header"));
    }

    #[test]
    fn lookalike_cookie_names_are_ignored() {
        let mut headers = HeaderMap::new();
        headers.insert(
            header::COOKIE,
            "kairo_token_extra=nope; other=1".parse().unwrap(),
        );
        assert!(token_from_headers(&headers).is_none());
    }

    #[test]
    fn query_token_is_parsed() {
        assert_eq!(
            token_from_query(Some("since=1&token=abc")).as_deref(),
            Some("abc")
        );
        assert!(token_from_query(Some("since=1")).is_none());
        assert!(token_from_query(Some("token=")).is_none());
        assert!(token_from_query(None).is_none());
    }

    #[test]
    fn host_and_origin_parsing() {
        assert_eq!(authority_host("127.0.0.1:4317"), Some("127.0.0.1"));
        assert_eq!(authority_host("http://localhost:5173"), Some("localhost"));
        assert_eq!(authority_host("http://[::1]:4317/path"), Some("[::1]"));
        assert_eq!(authority_host("https://evil.com/x"), Some("evil.com"));
        assert_eq!(authority_host("http://127.0.0.1@evil.com"), None);
        assert_eq!(authority_host(""), None);
    }

    #[test]
    fn loopback_detection() {
        assert!(is_loopback_host("127.0.0.1"));
        assert!(is_loopback_host("LOCALHOST"));
        assert!(is_loopback_host("[::1]"));
        assert!(!is_loopback_host("evil.com"));
        assert!(!is_loopback_host("127.0.0.1.evil.com"));
    }
}
