# Kairo

**A local coding agent that asks before editing.**

Kairo reads a repository, proposes a scoped change, waits for your approval,
then edits and reports what it verified. The terminal UI and local browser UI
share one Rust runtime.

[Project page](https://YOUR_VERCEL_DOMAIN/) ·
[Interactive demo](https://YOUR_VERCEL_DOMAIN/demo/) ·
[Releases](https://github.com/chistym17/kairo/releases) ·
[Source](https://github.com/chistym17/kairo)

![Kairo browser interface showing a simulated approval and verification flow](kairo/web/docs/screens/wideResult.jpg)

*The hosted browser demo replays a scripted scenario. It does not edit files or
call a model.*

## Try the demo

Open the [simulated browser demo](https://YOUR_VERCEL_DOMAIN/demo/) to see
read, propose, approve, diff, verify, and result. It needs no installation,
account, or API key. Because it is a scripted simulation, it does not show live
model reliability.

The web frontend and project page are deployed together as a static Vercel
site. The agent runtime is **not** hosted there: install Kairo locally using the
steps below to run it against your own repository.

## Install and first run

**Prebuilt binaries:** Linux x86_64, macOS Apple Silicon, and macOS Intel.
You do not need Rust or Node to install a release binary.

**You need:** a supported model-provider API key. DeepSeek
(`deepseek-v4-flash`) is recommended; Groq and AgentRouter are also supported.
Provider usage may cost money.

Kairo runs tools and stores sessions locally. Model requests send relevant code
and conversation context to your selected provider.

```bash
# 1. Install to ~/.local/bin (the installer prints a PATH line if needed)
curl -fsSL https://github.com/chistym17/kairo/releases/latest/download/install.sh | sh

# If the installer says kairo is not on PATH, run its export line first.

# 2. Configure provider, model, and API key
kairo config

# 3. Ask a read-only question in a small, trusted repository
cd /path/to/a/small-trusted-repo
kairo health
kairo ask "Give a short overview of this repo and identify its test command."
```

Start an interactive session in the same repository:

```bash
kairo          # full-screen terminal UI
kairo serve    # local browser UI on 127.0.0.1; opens a tokenized URL
```

`kairo serve` stays bound to loopback. Stop it with **Ctrl-C**. Settings are
stored in `~/.config/kairo/config.toml`; `kairo config` edits them later.

### If something does not work

- **`kairo: command not found`** — run the `export PATH="$HOME/.local/bin:$PATH"`
  line printed by the installer, or add it to your shell profile.
- **Missing or invalid API key** — run `kairo config`, or set
  `LLM_PROVIDER=deepseek` and `DEEPSEEK_API_KEY`.
- **Provider/model error** — confirm the selected model is available to your
  provider account, then run `kairo config`.
- **Verification says blocked/unverified** — install the repository's own test
  or lint tooling; Kairo will not claim a check passed when it could not run.
- **Web port already in use** — run `kairo serve --port 0`.

### Build from source

Requires Rust and Node.js 22+. Build the browser UI before the binary so it is
embedded:

```bash
git clone https://github.com/chistym17/kairo.git
cd kairo
(cd kairo/web && npm ci && VITE_KAIRO_MODE=http npm run build)
cargo build --release -p kairo --bin kairo
./target/release/kairo --help
```

## Modes and approval

| Mode | Behavior |
|---|---|
| `kairo ask` | Read-only repository Q&A; no edits |
| `kairo` / `kairo agent` | Explore, propose, edit, verify; confirms before the first edit |
| `--edit-policy auto` | Applies edits without prompts; use only in trusted repos or CI |

Approvals in the terminal: **Enter**/`t` for the task, `a` once, `r` reject.
In the web UI use the approval buttons or `a`/`t`/`r`.

## What is implemented

- **Shared runtime** — typed sessions, event streams, approvals, and persisted
  history in [`kairo/src/api/`](kairo/src/api/).
- **Approval and policy** — tool-effect classification and read-only/confirm/auto
  enforcement in [`kairo/src/authorization/`](kairo/src/authorization/) and
  [`kairo/src/governance/`](kairo/src/governance/).
- **Repository context** — symbol extraction, search, ranking, and bounded
  snippets in [`kairo/src/repo_intel/`](kairo/src/repo_intel/).
- **Interfaces** — full-screen Ratatui terminal UI in
  [`kairo/src/tui/`](kairo/src/tui/), local Axum server with embedded React UI
  in [`kairo/src/server/`](kairo/src/server/) and
  [`kairo/web/`](kairo/web/).

See [Architecture](docs/ARCHITECTURE.md) for the main components and tradeoffs.

## Safety and boundaries

- **Approval policies are not an OS sandbox.** They control tool dispatch before
  execution. Running a repository's tests, installs, or build scripts executes
  that project's code with your user permissions.
- **“Local” does not mean offline.** Tools, workspace access, and session state
  stay on your machine; selected code and context go to your model provider.
- **Scoped work is the target.** Ask mode and small bugfixes are the strongest
  paths. Multi-file changes, provider failures, or missing project tooling can
  stop a run.

Read [Known limitations](docs/KNOWN_LIMITATIONS.md) and the
[security audit status](docs/SECURITY_AUDIT_STATUS.md). Do not point Kairo at
secrets-only directories or untrusted checkouts without review.

## Development

```bash
cargo test -p kairo --lib
cargo test -p kairo --test server_http
cd kairo/web && npm ci && npm run lint && npm test
```

Frontend development, live vs mock mode, and route details are in
[`kairo/web/README.md`](kairo/web/README.md). Release steps are in
[`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md).

## License

[MIT](LICENSE)
