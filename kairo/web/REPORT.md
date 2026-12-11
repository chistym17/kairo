# Frontend implementation report

## 1. Summary

Built the Kairo web frontend as a Vite + React + TypeScript app in `kairo/web/`
and wired it to the real `kairo serve` backend.

- Live mode is the default: REST commands plus an SSE event stream.
- `/demo` and `VITE_KAIRO_MODE=mock` keep the complete mock flow
  (welcome → session → explore → plan → approval → diff → verify → result).
- Real sessions support create/resume, approvals, changes, git diffs, stop,
  mode switching, refresh hydration, and reconnect.
- One clean token set; no prototype CSS layering.
- Responsive at 1440, 1024, and 390.
- Build, lint, unit tests, and Lighthouse pass.

## 2. Phase status

| Phase | Status | Notes |
|---|---|---|
| 0 Scaffold and tokens | done | Vite, React 19, TS strict, routes, tokens |
| 1 Welcome/Sessions/Settings | done | Real copy, realistic names, responsive |
| 2 Session shell | done | Header, steps, transcript, rails, composer |
| 3 Interactions | done | Mock engine, approval, reject, stop, ask, palette |
| 4 Responsive/a11y | done | 1440/1024/390, mobile drawers, focus, reduced motion |
| 5 Visual QA/report | done | Screenshots, README, this report |
| 6 API client + SSE | done | `kairoClient`, `events`, `useLiveSession`, reconnect |
| 7 Backend integration | done | create/resume, approvals, diff, changes, shutdown |
| 8 Hardening | done | auth/path/race/timeout tests, embedded release assets |

## 3. File tree

```
kairo/web/
  package.json
  vite.config.ts
  tsconfig.json
  tsconfig.node.json
  index.html
  README.md
  REPORT.md
  public/robots.txt
  docs/screens/
    welcome.jpg, welcomeNarrow.jpg
    wide.jpg, medium.jpg, narrow.jpg
    wideResult.jpg, narrowResult.jpg
  src/
    App.tsx
    main.tsx
    styles.css
    components/
      ActivityRow.tsx
      AppHeader.tsx
      Approval.tsx
      CommandPalette.tsx
      Composer.tsx
      DiffDrawer.tsx
      Markdown.tsx
      Rails.tsx
      ResultCard.tsx
      StepStrip.tsx
      Transcript.tsx
    lib/
      format.ts
      mock.ts
      kairoClient.ts
      events.ts
      useLiveSession.ts
      summaries.ts
      session.ts
      session.test.ts
      events.test.ts
      types.ts
    vite-env.d.ts
    routes/
      Session.tsx
      Sessions.tsx
      Settings.tsx
      Welcome.tsx
```

## 4. How to run

```bash
cd kairo/web
npm install
npm run dev      # http://127.0.0.1:5173 (visit :4317 once for the cookie)
npm run build
npm test
npm run lint
```

Real backend:

```bash
cd kairo
cargo run --bin kairo -- serve --workspace .. --port 4317 --no-open
# open the printed token URL
```

`VITE_KAIRO_MODE=mock npm run build` forces the mock engine; `/demo` always
uses it.

## 5. Screenshots

| State | File |
|---|---|
| Welcome, 1440 | `docs/screens/welcome.jpg` |
| Approval, 1440 | `docs/screens/wide.jpg` |
| Approval, 1024 | `docs/screens/medium.jpg` |
| Approval, 390 | `docs/screens/narrow.jpg` |
| Result, 1440 | `docs/screens/wideResult.jpg` |
| Result, 390 | `docs/screens/narrowResult.jpg` |
| Welcome, 390 | `docs/screens/welcomeNarrow.jpg` |
| Live server, welcome | `docs/screens/serve-welcome.jpg` |
| Live server, resumed session | `docs/screens/serve-session.jpg` |

## 6. Test results

| Check | Result |
|---|---|
| `npm run build` | pass |
| `npm run lint` (`tsc --noEmit`) | pass |
| `npm test` | 14 tests pass (reducer + event mapping) |
| `cargo test -p kairo` | 479 lib + 8 HTTP integration + runtime suites pass |
| Lighthouse (welcome + live session) | Accessibility 100, Best Practices 100, SEO 100 |
| Bundle | 473.9 kB JS (147.4 kB gzip), 16.6 kB CSS |
| Console errors | none in normal live flows |

Manual flows tested in the browser (live server):
- Welcome → health workspace → Open → real session.
- Ask flow (`pong` answer, result card).
- Reload restores messages/usage from the snapshot.
- Agent flow: approval → preview diff → approve once → tools → result.
- Changes tab (`+1 −0`) and live git diff drawer.
- Shutdown → offline banner → resume from Recent Sessions.
- Reconnect through a restartable proxy: “Reconnecting…” → “connected” → new
  live turn.
- Sessions and Settings pages against real data.
- 1440, 1024, 390 layouts.
- `/demo` still runs the mock flow.

## 7. Design decisions and deviations

- **Plain CSS tokens instead of Tailwind.** The reference is already CSS; this
  preserved fidelity and avoided a second styling system. Tailwind can be added
  later if the team prefers.
- **No Shiki yet.** Code blocks are styled and readable, but not
  syntax-highlighted. This avoids a large lazy-loaded dependency in the first
  pass.
- **Approval diff collapses after resolution.** The card keeps the audit trail
  but hides the long diff; “View diff” opens the drawer.
- **No 150px bottom rail.** Below 1100, the right rail becomes a compact plan
  strip plus a drawer. This fixes the reference prototype’s clipped plan.
- **Step strip hidden below 700.** The approval banner and compact plan carry
  the state; the strip was too wide for 390.
- **Fake version removed.** Welcome shows `v0.2.1`, the real crate version.
- **Realistic names only.** No lorem ipsum; files/functions match the
  `wildlife-api` scenario.
- **Added Settings route** and header link; not present in the prototype.

## 8. Known issues

- Code blocks have no syntax highlighting (Shiki deferred).
- Approval diff scrolls horizontally on 390.
- Fonts load from Google Fonts; self-host for fully offline/local-first use.
- Rail and sessions drawers focus the first control but do not trap focus.
- No Playwright test yet; reducer/event tests plus manual browser checks.
- No true token streaming; assistant text arrives per model turn.
- Rejection shows a session error banner because the runtime emits an
  authorization error; this is kept so approval timeouts stay visible.
- The header branch is “—” because the API does not expose the git branch.

## 9. Backend wiring (implemented)

Client: `src/lib/kairoClient.ts` wraps `/api/*` with the HttpOnly cookie (or
`VITE_KAIRO_TOKEN`), including create/resume, snapshot, send, mode, stop,
approvals, changes, diff, list, shutdown, and health.

Live session: `src/lib/useLiveSession.ts` loads the snapshot, hydrates the
reducer, opens `EventSource` with `since=last_seq`, ignores duplicate `seq`,
refetches on `replay_truncated`/errors, and marks offline on `end`.
`src/lib/events.ts` maps events and parses diff previews; `src/lib/session.ts`
adds `hydrate`, `assistant_delta`, and `change` actions.

Screens:
- Welcome: health workspace, create or resume, recent sessions.
- Session: live approvals/commands, pending preview diff, live git diff drawer,
  live sessions drawer.
- Sessions: persisted list + resume.
- Settings: live model/workspace/protocol.

Auth/runtime: token URL → HttpOnly SameSite=Strict cookie; `/api/*` requires the
cookie or `X-Kairo-Token`; loopback host/origin checks; release binaries serve
embedded assets, no Node at runtime.

## 10. Audit (Phase 7)

Run against the release binary serving embedded assets on
`http://127.0.0.1:4317`:

- Lighthouse welcome: Accessibility 100, Best Practices 100, SEO 100.
- Lighthouse resumed live session: Accessibility 100, Best Practices 100,
  SEO 100 (after fixing `--dim` contrast and the missing `<main>` landmark).
- Console errors: none in the normal flow.
- Network: only local API/SSE plus Google Fonts (external by design).
- Bundle: 473.9 kB JS / 147.4 kB gzip; 16.6 kB CSS.
- No console errors during Ask, resume, reconnect, approvals, or diff.
- Release binary with `web/dist` removed still serves the full UI and assets.

## 11. What remains

1. Playwright coverage for live and demo flows.
2. Self-host fonts.
3. Shiki for code blocks.
4. Focus trapping in drawers/palette.
5. Optional true token streaming.
6. Screenshot refresh after future design changes.

## 12. Compliance

- Frontend lives in `kairo/web/`; server work in `kairo/src/server/` and the CLI.
- `kairo-minimal.html` was not modified (read-only reference).
- `/demo` and `VITE_KAIRO_MODE=mock` work without a backend.
- No secrets or telemetry; Google Fonts still load at runtime.
