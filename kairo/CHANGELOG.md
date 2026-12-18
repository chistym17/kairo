# Changelog

All notable changes to the **Kairo** crate are documented here.

## [0.2.3] — 2026-12-18 — terminal and browser UI refresh

### Terminal UI

- Replaced the chat layout with a split command deck: centered conversation
  column, aligned composer, and a full-height collapsible inspector
- Inspector tabs are context-first (`context`, `plan`, `changes`); run activity
  moved into the inspector instead of cluttering the conversation
- Added `Ctrl+B` inspector collapse and updated help/status hints
- Redesigned the welcome screen into a composed card with workspace, model,
  mode switch, and clear key actions
- Applied a Kairo-aligned dark theme with violet/mint/red semantic accents
- Added a width-aware Markdown renderer supporting headings, ordered and
  unordered lists, nested indentation, tables, blockquotes, fenced code, and
  inline emphasis/links
- Deduplicated result summaries against streamed assistant text; context now
  shows real mode, policy, model, workspace, session, tokens, and elapsed

### Browser UI

- Grouped consecutive tool calls into a collapsible activity block with
  internal/harness-noise filtering and deduplicated labels
- Removed duplicated assistant/result summaries and added full Markdown layout
  for tables, lists, blockquotes, inline code, and fenced code
- Reported `completed_unverified` honestly as unverified
- Right rail now defaults to `context` and uses real session metadata instead
  of mock branch/model/context values
- Added collapsible right rail with persisted state
- Added regression tests for activity grouping, duplicate result suppression,
  and unverified status mapping

## [0.2.2] — 2026-12-18 — launch and distribution

### Packaging and onboarding

- Release workflow now builds the HTTP-mode browser UI before Rust and fails if
  the embeddable bundle is missing
- Release assets include the installer and checksum sidecars; installer verifies
  SHA-256 when available and prints a clear PATH/setup sequence
- `kairo serve` now runs provider setup/credential validation before starting
- Public project page and simulated demo deploy together as one React SPA on
  Vercel (`/` landing, `/demo` mock UI) via `vercel.json`; the agent runtime
  remains local and is never hosted publicly
- Added a componentized React landing page with local workflow tabs, compact
  install section, and responsive layout; removed the separate plain-HTML
  landing page
- Added the `/docs` section with overview, install, usage, architecture,
  security, and scope pages, plus responsive sidebar, TOC, mobile drawer, and
  copyable command blocks
- Bundled Geist, Geist Mono, and Instrument Serif locally via Fontsource so the
  public site makes no Google Fonts requests; cleaned up decorative dots, labels
  over the screenshot, and dash/middle-dot copy
- Public docs use the Vercel deployment and GitHub Release installer instead of
  the unrelated legacy domain
- Browser UI shows a persistent “simulated run” banner and replay control in mock
  builds; the public demo now keeps the session sidebar, live plan rail, and a
  disabled composer around a minimal paced run with loading indicators and
  shorter copy
- Demo routing supports a configured base path
- Added architecture notes and audit triage; removed tracked local session
  output and stale frontend documentation
- Refreshed frontend and Rust dependency lockfiles; upgraded Vitest to 5.1.2
  with a clean `npm audit`

### Fixes

- Removed a no-op branch in write preview formatting
- Reversed/zero sed read ranges no longer produce a one-line read intent

## [0.2.1] — 2026-09-28 — safety + ask/agent

### Security

- `run_command` cwd now uses the same workspace containment check as `run_shell` (blocks symlink escapes)
- Destructive / secret-probe shell gates classify every `;` / `&&` / `|` segment, not only the leading token
- `git push` / `fetch` / `pull` (and other non-read git subcommands) are no longer treated as read-only explore
- Verification classification no longer treats bare `"test"` / `"lint"` substrings as verify; network tools (`curl`/`wget`/…) never downgrade to read-only

### Product

- Ask / agent mode intent handling and safety guardrails from the `ask/agent-mode` line

## [0.2.0] — 2026-08-03 — Kairo v2 (architecture)

Product release of the Layer-4 runtime redesign. Same install path (`cargo install kairo`); this is the **v2** architecture line for real local use.

### Highlights

- Unified pre-dispatch evaluation and Layer-4 recovery (`Continue` / `Recover` / `Terminate` / `Complete`)
- Safer patch path: bare-hunk normalization when uniquely grounded; invalid syntax ≠ workspace FailedPatch
- Finish-phase auto-complete (no InvalidArguments thrash after the run is already complete)
- Richer verification outcome labels without fake `TaskComplete`
- Ask / agent UX unchanged in spirit: **confirm** remains the default edit policy
- Local web UI (`kairo serve`) removed — CLI only

### Positioning

Kairo v2 is a **local** coding agent: ask read-only questions, or plan/edit/verify in your repo with approvals. It is strong on **scoped, single-site bugfixes**. It is **not** an unattended production Autopilot — review diffs before you merge.

### Recommended model (eval-backed)

- **DeepSeek** `deepseek-v4-flash` — primary model used for the multi-repo blind evals that informed this release

### Docs added for this release

- `CHANGELOG.md` (this file)
- Root / package README: safety, limitations, verify honesty
- `docs/KNOWN_LIMITATIONS.md`
- `docs/RELEASE_CHECKLIST.md`

### Not in this release (deferred on purpose)

- Act-phase thrash redesign
- Stall-policy unified cutover
- 5G grounding-window redesign
- Broad AI-policy / recovery-budget retuning

## [0.1.1] — prior

Initial crates.io-oriented packaging of the interactive agent (ask / agent / serve, edit policies, config wizard).
