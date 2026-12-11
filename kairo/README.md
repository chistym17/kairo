# Kairo

Local terminal coding agent — [kairo.so](https://kairo.so)

Ask questions about a repo, or let it plan/edit/verify with your approval.

**Good for:** scoped bugfixes, repo Q&A  
**Not for:** unattended autopilot  
**Model:** DeepSeek [`deepseek-v4-flash`](https://platform.deepseek.com) (recommended)

## Features

- **Ask** — read-only Q&A over the workspace
- **Agent** — explore → edit → verify (default: confirm before first edit)
- **Safety** — workspace-scoped tools, edit policies, approval prompts
- **TUI** — full-screen terminal UI for interactive sessions

## Install

```bash
curl -fsSL https://kairo.so/install.sh | sh
```

Puts `kairo` in `~/.local/bin` ([Releases](https://github.com/chistym17/kairo/releases)). No Rust needed.

```bash
cargo install kairo   # optional, if you already use Rust
```

## Setup

First run asks for provider + API key (saved to `~/.config/kairo/config.toml`).

Or set env:

| Provider | Env |
|----------|-----|
| DeepSeek | `LLM_PROVIDER=deepseek` + `DEEPSEEK_API_KEY` |
| Groq | `LLM_PROVIDER=groq` + `GROQ_API_KEY` |

## Use

```bash
cd your-repo
kairo                              # interactive agent
kairo ask "Where is auth handled?"
kairo agent --task "Fix failing tests"
kairo health
kairo config
```

| Mode | Edits |
|------|--------|
| `ask` | never |
| `agent` / `kairo` | confirm first edit (default) |
| `--edit-policy auto` | no prompts (trusted/CI only) |

Approvals: **Enter**/`t` = for task · `a` = once · `r` = reject

## Web UI

`kairo serve` hosts the browser UI on `127.0.0.1` with a one-time token:

```bash
cd your-repo
kairo serve --workspace . --port 4317
# open the printed http://127.0.0.1:4317/?token=… URL
```

- `--no-open` skips launching the browser (`--open` is the default).
- `--port 0` picks an ephemeral port.
- Everything under `/api/` needs the HttpOnly cookie set by the token URL (or
  `X-Kairo-Token`).
- Release binaries serve the embedded UI; **no Node is required at runtime**.

Environment:

| Variable | Meaning |
|---|---|
| `KAIRO_SESSION_DIR` | persisted session store (default `./sessions`) |
| `KAIRO_WEB_DIST` | serve a custom built UI directory (dev override) |
| `VITE_KAIRO_MODE` | frontend build: `http` (default) or `mock` |
| `VITE_KAIRO_TOKEN` | optional dev token instead of the cookie |

Frontend development:

```bash
cd kairo/web
npm install
npm run dev      # http://127.0.0.1:5173, proxies /api to :4317
```

Visit `http://127.0.0.1:4317/?token=…` once so the cookie is set, then use
`127.0.0.1:5173` (not `localhost`) or set `VITE_KAIRO_TOKEN`. `/demo` always
runs the mock engine.

## Docs

- [Changelog](CHANGELOG.md)
- [Limitations](https://github.com/chistym17/kairo/blob/main/docs/KNOWN_LIMITATIONS.md)
- [Source](https://github.com/chistym17/kairo)
