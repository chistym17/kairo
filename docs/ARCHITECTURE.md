# Kairo architecture

Kairo is a local coding-agent runtime with two interfaces. The terminal UI and
the browser UI drive the same agent/session API; neither contains its own model
loop.

```
Terminal UI (Ratatui)        Browser UI (React)
        │                           │ HTTP + SSE
        │                    Local Axum server
        └──────────────┬────────────┘
                       │ AgentSession / typed events
                 Agent runtime
             ┌─────────┼──────────┐
     context + repo   authorization   LLM provider API
       intelligence    + governance       (cloud)
             │              │
             │          tool dispatch
             │       (read/search/shell/edit)
             │              │
             └──── workspace + verification
```

## Main pieces

| Area | Responsibility | Code |
|---|---|---|
| Public runtime API | Agent config, session lifecycle, event subscription, approval decisions | `kairo/src/api/` |
| Agent loop | Context construction, model turns, tool dispatch, budgets, recovery, completion | `kairo/src/agent/`, `kairo/src/loop_engine.rs`, `kairo/src/state/` |
| Repository context | Symbol extraction, path/content search, BM25, reciprocal-rank fusion, snippets | `kairo/src/repo_intel/` |
| Authorization | Tool-effect classification, read-only/confirm/auto policy, task-scoped grants | `kairo/src/authorization/` |
| Governance | Pre-edit readiness, repeated-action fingerprints, verification families | `kairo/src/governance/` |
| Tools | File read/edit/patch, code search, bounded shell commands, git inspection | `kairo/src/tools/` |
| Verification | Project check discovery, command selection/execution, honest outcome labels | `kairo/src/verification/` |
| Persistence | Session JSON under `$KAIRO_SESSION_DIR` or `./sessions` | `kairo/src/session/` |
| Terminal interface | Full-screen Ratatui app and event projection | `kairo/src/tui/` |
| Local server | Loopback-only Axum server, token-to-cookie auth, SSE replay, live backend | `kairo/src/server/` |
| Browser interface | React/Vite client, live and simulated modes, diff/approval UI | `kairo/web/src/` |

## Request and event flow

1. The CLI or local server opens an `AgentSession` with a workspace, mode, and
   edit policy. Config resolution prefers explicit overrides, then environment,
   then `~/.config/kairo/config.toml`.
2. A user turn enters the agent loop. The loop builds context from the prompt,
   project instructions, recent history, and repo-search tools.
3. The provider returns either final text or tool calls. Tool calls are
   classified before dispatch. Mutations or external effects can require
   approval; read-only mode denies them.
4. The loop emits typed events (`tool started`, deltas, approvals, verification,
   finished). The CLI renders them directly. The server records a session
   snapshot for refresh and broadcasts an SSE event stream.
5. After an edit, verification selects relevant project commands when possible
   and reports passed, failed, unverified, or environment-blocked. It does not
   convert an unavailable check into a pass.

## Local browser server

`kairo serve` is deliberately a local tool, not a hosted service:

- Binds to `127.0.0.1` only.
- Requires a loopback `Host` header and checks browser origin on state-changing
  requests.
- Exchanges the one-time URL token for an `HttpOnly`, `SameSite=Strict` cookie.
  API requests accept the cookie or `X-Kairo-Token`.
- Serves a per-session SSE stream with sequence IDs and snapshot replay on
  reconnect.
- Release binaries embed `kairo/web/dist` at compile time, so users do not need
  Node. The release workflow builds the frontend in HTTP mode before Rust.

## Deliberate boundaries

**Approval is policy, not isolation.** Classification and approval happen in the
application before tool execution. Build/test commands, interpreters, or
malicious project scripts can still perform arbitrary actions with the user's
permissions. Stronger isolation would require OS/container sandboxing and is
outside the current implementation.

**Local-first is not offline.** Workspace reads, tool execution, and sessions
stay on the machine. Relevant source and prompt context are sent to the chosen
model provider.

**The hosted demo is a separate mock build.** `VITE_KAIRO_MODE=mock` schedules a
fixed UI scenario with no backend calls. The public Vercel deployment serves a
React landing page at `/` and this static mock app at `/demo`; it contains no
agent server or provider credentials. Live mode is the default for local builds
and release binaries. Keeping these builds separate avoids exposing the agent
server publicly and lets reviewers inspect the interaction model without
credentials.

**One runtime, two shells.** The browser UI maps public events into the same
concept of a session as the TUI. This adds an event/snapshot mapping layer, but
avoids two divergent agent implementations and gives the server a useful
automation surface.
