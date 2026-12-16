# Kairo: final revision and portfolio launch handoff

## Mission

Ship the existing project so a hiring manager can understand it in 30 seconds, see it work in 90 seconds, and optionally install it without asking the author for help.

**This is a packaging, presentation, onboarding, and release pass—not a feature sprint.** Keep the current terminal and web designs. Fix only defects that block the advertised experience, remove distracting public-facing complexity, publish, and stop.

Use **Kairo** consistently (the name in the codebase), not Cairo.

## Recommended launch shape

1. **One public project page:** what it does, a short real recording, demo link, install instructions, GitHub link, and a compact engineering explanation.
2. **One no-install browser demo:** deploy the existing scripted mock frontend; clearly label it as a simulation. No account or API key.
3. **One real local product:** GitHub Release binary with terminal UI and embedded browser UI; user supplies their own provider API key.
4. **One README:** explains the same story and gives a tested quickstart.

**Do not deploy the real agent server publicly.** `kairo serve` is intentionally loopback-only and can execute tools against a local workspace. Public presentation should be static; real execution remains on the user's machine. No hosted backend, auth system, database, cloud workspace, or shared provider key is needed.

## Review findings: fix these first

Review performed against this checkout and public URLs on 2026-12-17. These are inspection findings, not a completed runtime/security audit. Builds, installation, and live-provider runs were not executed during this planning pass.

| Priority | Finding / evidence | Required action |
|---|---|---|
| P0 | `https://kairo.so` returned an unrelated local-business content-engine site. `https://kairo.so/install.sh` returned HTTP 404. Both READMEs and `install.sh` advertise this domain. | Confirm ownership/deployment. Do not send reviewers there or ask them to execute a script from it until fixed. If unavailable, use an owned static-host URL and a version-pinned script URL in this GitHub repository. Update every public reference, including crate homepage. No rebrand required. |
| P0 | `.github/workflows/release.yml` builds Rust directly, without Node or a frontend build. `kairo/build.rs` only embeds `web/dist` if it already exists. `kairo/web/dist` is ignored and not tracked. | Build the **HTTP-mode** frontend before compiling release binaries. Fail the release if `web/dist/index.html` is missing. Prove the downloaded binary serves its UI outside the source checkout. |
| P0 | `kairo serve` branches before `ensure_configured()` in `kairo/src/cli/run.rs`; terminal/TUI setup paths do call it. | Use explicit `kairo config` before either UI in the quickstart. Test missing-credential behavior for `serve`; provide a direct, actionable setup error if needed. Do not build browser-based provider onboarding. |
| P0 | Installer ends with `kairo health` and says first run prompts, but `kairo/src/cli/health.rs` does not run setup. Missing credentials cause a failed health report. | End installer instructions with setup, then health, then a first task. Keep setup order consistent across installer/site/READMEs. |
| P1 | `kairo/web/README.md` says backend wiring, real sessions, and SSE do not exist. They are implemented in `src/lib/kairoClient.ts`, `useLiveSession.ts`, live routes, and Rust server modules. | Replace obsolete claims and remove its stale future-feature checklist. Distinguish live local mode from mock demo mode. |
| P1 | Existing `/demo` route uses `DemoSession`; frontend defaults to HTTP unless `VITE_KAIRO_MODE=mock`. Demo navigation can leave `/demo`. | Build the **public demo** with `VITE_KAIRO_MODE=mock` so navigation does not call an absent backend. Keep release builds HTTP-mode. Test all visible navigation. |
| P1 | Root `README.md` has no screenshot, recording, direct demo URL, architecture summary, or concise explanation of original engineering work. | Add the presentation material below without making the README long. |
| P1 | Root `sessions/.../session.json` files are tracked. `.gitignore` ignores `kairo/sessions/`, not root `sessions/`. | Inspect privately for sensitive/user data; remove generated session data from tracking and ignore root runtime output. Do not publish screenshots or logs containing private paths, keys, or source. |
| Check | `docs/RELEASE_CHECKLIST.md` says the website lives in a separate `kairo-site` repository. That site is not present in this checkout. | Locate the owned site repository or deploy a minimal static project page. Do not assume this checkout can update the current domain. |
| Check | GitHub latest-release API returned 403 during inspection. | Verify public repository visibility and actual release downloads directly. This does **not** prove releases are missing. |
| Check | `Security_Correctness_Audit_Formatted.md` contains earlier critical/high findings, but at least one is already changed: `run_command.rs` now calls `resolve_workspace_cwd`. | Triage against current code/tests; do not treat the old report as either fully open or fully resolved. Fix reproducible approval/read-only bypasses before recommending live use. Do not expand into a sandbox redesign. |

## Execution order and time budget

Target **one focused working day (roughly 6–10 hours)**, assuming credentials and deployment access are available and no substantive safety regression is reproduced. This is a timebox, not a guarantee. If blocked, report the exact blocker; cut optional polish, not truthfulness or release checks.

### 1. Repair the real distribution path — first 1–2 hours

Files: `.github/workflows/release.yml`, `install.sh`, `kairo/build.rs` if needed, `docs/RELEASE_CHECKLIST.md`.

- [ ] Resolve the canonical public URL first. An owned hosting-provider URL is acceptable for this launch; custom DNS is not a requirement.
- [ ] In release CI, install a supported Node version, run `npm ci` in `kairo/web`, then build with `VITE_KAIRO_MODE=http` before `cargo build --release`.
- [ ] Assert the frontend output exists before packaging. Preserve the current release asset names and three-target matrix: Linux x86_64, macOS Apple Silicon, macOS Intel.
- [ ] Keep Node/Rust out of the **binary user's** setup requirements. They are build-time tools only.
- [ ] Smoke-test UI embedding with the binary copied into a temporary directory outside the checkout, no `KAIRO_WEB_DIST`, and no source-tree frontend assets available to it.
- [ ] Fix installer next steps and clearly show an immediately usable PATH command when `~/.local/bin` is absent from PATH. Do not modify shell startup files silently.
- [ ] Prefer the existing GitHub Release route as the primary installation method. Keep crates.io secondary only if its advertised behavior is verified.
- [ ] Check `cargo package -p kairo --list` for UI assets and unwanted files. `web/dist` is ignored; do not assume a crates.io install includes it. If maintaining that path delays launch, stop advertising it as equivalent to the full web-enabled binary until corrected.
- [ ] The workflow already publishes SHA-256 sidecars. If adding verification to the installer is straightforward, use them; otherwise document manual verification. Do not imply the installer currently verifies them.

**Acceptance:** a clean machine can download the actual release, run the binary, and load its embedded UI without cloning the repository or installing Node.

### 2. Make the first run explicit — next 45–60 minutes

Files: `README.md`, `kairo/README.md`, `install.sh`; minimal changes to credential error handling only if needed.

Choose one recommended provider—the currently documented DeepSeek default—**after confirming the configured model works with a real API call**. Do not assume model availability from strings in the source. Keep alternatives in secondary documentation rather than deleting working integrations.

Canonical sequence after a verified install:

```bash
# If needed, apply the PATH instruction printed by the installer first.
kairo config
cd /path/to/a/small-trusted-repo
kairo health
kairo ask "Give a short overview of this repo and identify its test command."
```

Then offer just two choices:

```bash
kairo          # terminal UI
kairo serve    # local browser UI; opens its tokenized URL
```

- [ ] State before installation: Linux x86_64 / macOS Intel / macOS Apple Silicon prebuilt binaries; own supported provider API key; provider usage may cost money; project tooling is needed to run that project's tests.
- [ ] Say **local execution, cloud model API**. Do not equate “local-first” with “offline” or claim code never leaves the machine. Relevant code/context is sent to the selected provider.
- [ ] Explain config location and how to change credentials with `kairo config`.
- [ ] Add short troubleshooting for command-not-found, missing/invalid key, unavailable model, missing test tools, and an occupied web port.
- [ ] Mention `127.0.0.1`, printed token URL, and Ctrl-C to stop; move cookie/header/environment internals to developer docs.
- [ ] Verify that errors explain the recovery action without dumping secrets.

**Acceptance:** a new user follows these instructions verbatim and gets a real read-only answer without help from the author. Aim for under five minutes once a valid API key is available; do not publish that timing as measured until tested.

### 3. Publish the no-install demo — next 45–90 minutes

Reuse `kairo/web`; no new demo engine.

Build separately from the release assets:

```bash
cd kairo/web
npm ci
VITE_KAIRO_MODE=mock npm run build
```

Deploy the output to an owned static host, ideally at the root of a dedicated demo hostname. Configure SPA fallback so `/demo`, `/s/demo`, `/sessions`, and `/settings` survive direct visits and refreshes. A dedicated hostname avoids subpath router/asset configuration work.

- [ ] Link visitors directly to `/demo` so they see the scripted task immediately.
- [ ] Show a persistent, readable label: **“Interactive demo · simulated run · no files or API calls.”** The existing demo passes `connected` into a header that says “connected”; ensure this does not suggest a live provider/backend connection.
- [ ] Make it obvious where to approve/reject and inspect the diff. Explain briefly that this demonstrates the workflow, not arbitrary live coding.
- [ ] Confirm replay works by refresh or an existing reset action. Only add a tiny replay control if the current path is genuinely broken/confusing.
- [ ] Keep Settings/Sessions in mock mode or hide those links on the public demo if they distract. Do not remove them from the real app.
- [ ] Check phone and desktop, keyboard approval, rejection, diff, completion, refresh, and links back to project/install/GitHub.
- [ ] Ensure browser network requests never contact `/api` or any model provider in the public demo. No tokens or API keys in frontend build variables.

**Acceptance:** an incognito visitor sees the workflow, approves a change, inspects a diff, and reaches a result without installation, credentials, or backend errors.

### 4. Produce proof and a concise project story — next 1–2 hours

#### Real recording: 60–90 seconds

Use a small trusted disposable repository and a narrowly scoped bug with a fast test. Run the existing agent; do not build a new benchmark system.

Recording outline:

1. Show the task and failing test/incorrect behavior.
2. Submit the scoped fix in the local web UI.
3. Show exploration, proposed edit, and approval.
4. Approve; show the actual diff and actual verification output.
5. End on the result and a brief terminal UI shot.

- [ ] Caption what is happening; recording must work without sound.
- [ ] Remove keys, auth token URLs, private repo names, and unrelated personal paths.
- [ ] Label edited/speed-adjusted footage if used. Never present mock verification as a real test run.
- [ ] Export a web-friendly video and one still image/poster. Reuse suitable screenshots already in `kairo/web/docs/screens/` if they reflect current behavior and contain no sensitive data.
- [ ] If a real run fails, fix the narrow blocker or show an honest constrained result. Do not fabricate success.

#### README and project page structure

Use the current visual direction; no redesign sprint. Prefer updating the owned existing site. If that site is unavailable, a short static project page or strong README plus demo URL is enough to ship.

Recommended order:

1. **Kairo — a local coding agent that asks before editing.**
2. Two sentences: reads a repo, proposes scoped changes, requests approval, edits, and reports verification; terminal and browser interfaces use the same Rust runtime.
3. **Watch real run**, **Try simulated demo**, **Install**, **Source** links.
4. One real screenshot / recording poster.
5. Three engineering highlights with links to actual code.
6. Short quickstart and prerequisites.
7. Honest limits and safety/privacy note.
8. Developer docs links.

Suggested engineering highlights, grounded in this checkout:

- Shared Rust agent/session runtime exposed through terminal and browser interfaces: `kairo/src/api/`, `kairo/src/agent/`, `kairo/src/tui/`, `kairo/src/server/`.
- Approval and edit-policy enforcement: `kairo/src/authorization/`, `kairo/src/governance/`.
- Repository context/retrieval and verification: `kairo/src/repo_intel/`, `kairo/src/verification/`.
- Browser event streaming and session state: `kairo/src/server/events.rs`, `kairo/web/src/lib/useLiveSession.ts`.

Explain what **you built**, why these parts matter, and one tradeoff. Avoid a wall of module names on the main page. Put a compact architecture diagram and links in `docs/ARCHITECTURE.md` if useful; keep it to roughly one page.

Do not lead with unsupported “production-ready,” “secure sandbox,” “autonomous engineer,” token-savings, or benchmark-superiority claims. Existing approximate eval numbers are not marketing evidence without task counts, method, model, date, and reproducible artifacts. Leave them off the landing page unless substantiated.

**Acceptance:** an unfamiliar reader can answer what it does, what is real vs simulated, what the author engineered, and how to try it in under one minute.

### 5. Final checks, release, and freeze — remaining 1–2 hours

#### Clean public artifacts

- [ ] Inspect tracked files and crate package contents for credentials, private transcripts, generated output, local paths, and fixture-only data. Never print secret values into reports.
- [ ] Remove only confirmed generated/publicly inappropriate files from tracking; preserve useful tests, fixtures, benchmarks, and user work. Root session JSON needs review before removal.
- [ ] If an actual credential was ever published, rotate/revoke it; deleting the file alone is insufficient. Coordinate history cleanup rather than force-pushing casually.
- [ ] Update `kairo/web/README.md`, root README, crate README, release checklist, and canonical URLs consistently. Root and crate README use different relative documentation links: preserve correct destinations.
- [ ] Triage the old security audit using current regression tests. Record resolved/open/not-applicable status. “Workspace-scoped” is not an OS sandbox; provider calls and project scripts are real external execution/data boundaries.
- [ ] State current limitations: scoped work is the target; model/provider failures happen; project tests may be unavailable; approval policies are not protection against arbitrary untrusted build scripts.

#### Test gates

Run from a clean checkout/staging environment, not only a working tree with pre-existing `dist` or configuration:

```bash
cargo test -p kairo --lib
cargo test -p kairo --test server_http
```

In `kairo/web`:

```bash
npm ci
npm run lint
npm test
VITE_KAIRO_MODE=http npm run build
```

Also run applicable existing offline integration tests. Separate provider-dependent tests from credential-free checks; do not treat a skipped live test as proof the provider works. Ensure live tests only target a disposable workspace.

Manual release smoke matrix:

| Check | Required result |
|---|---|
| Public install URL | Returns the intended reviewed script, not a redirect to an unrelated product or 404 |
| Release version/assets | Intended version and expected three archives; actual download works |
| Fresh config | Setup path works; no author credentials/config needed |
| Read-only task | Real answer; repository working tree unchanged |
| Scoped agent task | Approval before the write, correct diff, honest verification status |
| Reject / stop | No unauthorized pending edit; UI remains usable |
| Local browser | UI loads from downloaded binary outside checkout; live events and approval work |
| Missing/invalid credentials | Actionable recovery; no secret disclosure |
| Public demo | Clearly simulated; no `/api`/provider requests; refresh and navigation work |
| Mobile presentation | Main page and demo readable, primary actions reachable |
| Release platforms | Actual fresh-install smoke on Linux and macOS when available; mark untested targets honestly |
| Source install, if advertised | Package contains needed UI assets and works without source-tree dependencies |

- [ ] Choose the next appropriate version, update `kairo/Cargo.toml`/lockfile/changelog, and test the candidate before tagging. Do not overwrite an existing release tag to conceal a broken build.
- [ ] Publish GitHub Release; publish crates.io only if that path is validated and intended for this launch.
- [ ] Verify final public URLs and the **published** artifact, not just local builds. Remember the separate website installer copy if that deployment is retained.
- [ ] Keep a known-good previous release and a way to roll back the static deployment. Do not declare completion while the primary installer or demo is broken.

## Simplification rules

**Remove from the first-time visitor path:**

- Frontend dev setup, SSE/cookie details, environment-variable tables, benchmark commands, legacy provider choices, and internal phase/design plans.
- Duplicate install methods competing for attention.
- Broken placeholder actions, stale “not wired yet” claims, and roadmap promises.
- Generated session/log output from public artifacts after review.

**Keep available in secondary docs/code:**

- Existing provider integrations, advanced flags, benchmark harness, regression tests, developer setup, known limitations, and current safety controls.

Do not spend this pass deleting substantial working code just to reduce visible complexity. Hide advanced options in documentation first. Do not introduce telemetry, onboarding accounts, Docker as a requirement, a plugin system, new providers, retrieval upgrades, animation polish, or a new design system.

## Portfolio / resume handoff

Deliver these final assets in a short launch note:

- Canonical project URL and GitHub URL.
- No-install simulated demo URL.
- Real recording URL and poster/screenshot.
- Tested installation command and supported platforms.
- Released version/tag and verification results, including anything untested.
- A brief list of remaining known limitations, not a new roadmap.

Suggested resume wording, to adjust to verified implementation:

> Built Kairo, a Rust coding-agent harness with terminal and React web interfaces, repository-context retrieval, approval-gated edits, streamed execution events, and test-verification reporting; distributed as standalone Linux/macOS binaries.

Do not add numerical impact or success rates unless measured and documented.

## Definition of done / stop rule

The launch is done when:

1. One shareable URL explains the project and links to proof, demo, source, and install.
2. The public demo works without setup and is clearly identified as simulated.
3. A real recorded run proves the product operates beyond the mock UI.
4. A fresh user can install, configure, ask a question, and open the real local web UI from a release binary.
5. No known reproducible critical approval/read-only bypass is left silently shipped; residual boundaries and limitations are stated honestly.
6. Public docs and installer agree with the shipped artifact, with no broken primary links or leaked private data.
7. The worker supplies a short verification report and stops. **Do not start another feature or redesign cycle.**

If time runs short, cut custom-domain work, extra screenshots, a separate long case study, and additional visual polish. Keep the working release, truthful demo, real proof, concise README, and tested setup.
