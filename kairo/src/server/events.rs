//! Event envelopes, replay buffer helpers, and SSE streaming.

use std::convert::Infallible;
use std::sync::Arc;
use std::time::Duration;

use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::{IntoResponse, Response};
use serde::Serialize;
use tokio::sync::broadcast;
use tokio_stream::wrappers::ReceiverStream;

use crate::api::AgentEvent;

use super::sessions::SessionHandle;

/// Ring buffer size per session. Older events fall back to the snapshot.
pub const BUFFER_CAPACITY: usize = 2000;
/// Per-client outgoing queue. Slow clients are disconnected rather than
/// blocking the pump.
const CLIENT_QUEUE: usize = 256;
const HEARTBEAT: Duration = Duration::from_secs(15);

/// One sequenced agent event. `seq` is monotonic per session.
#[derive(Debug, Clone, Serialize)]
pub struct EventEnvelope {
    pub seq: u64,
    pub ts: String,
    pub event: AgentEvent,
}

/// RFC 3339 with milliseconds, UTC.
pub fn timestamp() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

/// Buffered events newer than `since`, plus whether older history was dropped.
pub fn collect_replay(
    buffer: &std::collections::VecDeque<EventEnvelope>,
    since: u64,
) -> (Vec<EventEnvelope>, bool) {
    let oldest = buffer.front().map(|envelope| envelope.seq);
    let truncated = oldest.map(|oldest| since + 1 < oldest).unwrap_or(false);
    let events = buffer
        .iter()
        .filter(|envelope| envelope.seq > since)
        .cloned()
        .collect();
    (events, truncated)
}

/// Build the SSE response for one client.
///
/// Subscribes to the broadcast before reading the replay buffer so no event can
/// slip between replay and live tail; duplicates are filtered by `seq`.
pub fn sse_response(handle: Arc<SessionHandle>, since: u64) -> Response {
    let mut live = handle.tx.subscribe();

    let (buffered, truncated) = {
        let buffer = handle.buffer.lock().expect("event buffer mutex poisoned");
        collect_replay(&buffer, since)
    };

    let (out_tx, out_rx) = tokio::sync::mpsc::channel::<Result<Event, Infallible>>(CLIENT_QUEUE);

    tokio::spawn(async move {
        if truncated {
            let data = serde_json::json!({ "since": since });
            let event = Event::default()
                .event("replay_truncated")
                .json_data(data)
                .unwrap_or_else(|_| Event::default().event("replay_truncated"));
            if out_tx.send(Ok(event)).await.is_err() {
                return;
            }
        }

        let mut last_sent = since;
        for envelope in buffered {
            last_sent = envelope.seq;
            if out_tx.send(Ok(envelope_event(&envelope))).await.is_err() {
                return;
            }
        }

        let mut heartbeat = tokio::time::interval(HEARTBEAT);
        heartbeat.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        heartbeat.tick().await; // consume the immediate first tick

        loop {
            tokio::select! {
                received = live.recv() => match received {
                    Ok(envelope) => {
                        if envelope.seq <= last_sent {
                            continue;
                        }
                        last_sent = envelope.seq;
                        if out_tx.send(Ok(envelope_event(&envelope))).await.is_err() {
                            break;
                        }
                    }
                    Err(broadcast::error::RecvError::Lagged(skipped)) => {
                        let data = serde_json::json!({ "skipped": skipped });
                        let event = Event::default()
                            .event("replay_truncated")
                            .json_data(data)
                            .unwrap_or_else(|_| Event::default().event("replay_truncated"));
                        if out_tx.send(Ok(event)).await.is_err() {
                            break;
                        }
                    }
                    Err(broadcast::error::RecvError::Closed) => {
                        let _ = out_tx
                            .send(Ok(Event::default().event("end").data("{}")))
                            .await;
                        break;
                    }
                },
                _ = heartbeat.tick() => {
                    if out_tx
                        .send(Ok(Event::default().event("heartbeat").data("{}")))
                        .await
                        .is_err()
                    {
                        break;
                    }
                }
            }
        }
    });

    Sse::new(ReceiverStream::new(out_rx))
        .keep_alive(KeepAlive::default())
        .into_response()
}

fn envelope_event(envelope: &EventEnvelope) -> Event {
    Event::default()
        .id(envelope.seq.to_string())
        .event("agent")
        .json_data(envelope)
        .unwrap_or_else(|_| {
            Event::default()
                .event("error")
                .data("failed to encode event")
        })
}

#[cfg(test)]
mod tests {
    use std::collections::VecDeque;

    use super::*;

    fn envelope(seq: u64) -> EventEnvelope {
        EventEnvelope {
            seq,
            ts: "2026-01-01T00:00:00.000Z".to_string(),
            event: AgentEvent::TextDelta {
                content: format!("chunk {seq}"),
            },
        }
    }

    #[test]
    fn envelope_serializes_with_seq_and_ts() {
        let json = serde_json::to_value(envelope(7)).unwrap();
        assert_eq!(json["seq"], 7);
        assert_eq!(json["ts"], "2026-01-01T00:00:00.000Z");
        assert_eq!(json["event"]["type"], "text_delta");
        assert_eq!(json["event"]["content"], "chunk 7");
    }

    #[test]
    fn replay_returns_events_after_since() {
        let buffer: VecDeque<_> = (1..=5).map(envelope).collect();
        let (events, truncated) = collect_replay(&buffer, 2);
        assert!(!truncated);
        assert_eq!(
            events.iter().map(|e| e.seq).collect::<Vec<_>>(),
            vec![3, 4, 5]
        );
    }

    #[test]
    fn replay_reports_truncation_when_since_is_too_old() {
        let buffer: VecDeque<_> = (10..=12).map(envelope).collect();
        let (events, truncated) = collect_replay(&buffer, 3);
        assert!(truncated);
        assert_eq!(events.len(), 3);
    }

    #[test]
    fn replay_of_empty_buffer_is_not_truncated() {
        let (events, truncated) = collect_replay(&VecDeque::new(), 0);
        assert!(!truncated);
        assert!(events.is_empty());
    }

    #[test]
    fn replay_at_head_is_empty_and_not_truncated() {
        let buffer: VecDeque<_> = (1..=3).map(envelope).collect();
        let (events, truncated) = collect_replay(&buffer, 3);
        assert!(!truncated);
        assert!(events.is_empty());
    }
}
