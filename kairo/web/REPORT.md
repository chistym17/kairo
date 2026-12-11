# Frontend implementation report

## 1. Summary

Built the Kairo web frontend as a Vite + React + TypeScript app in `kairo/web/`.
It reproduces the `kairo-minimal.html` visual language and runs the complete
mock flow: welcome → session → explore → plan → approval → diff → verify →
result.

- Mock data only; no backend, SSE, auth, or provider calls.
- One clean token set; no prototype CSS layering.
- Responsive at 1440, 1024, and 390.
- Welcome and session screens, ask/agent modes, reject, stop, diff drawer,
  command palette, sessions drawer, settings.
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
| 6 API adapter | not started | Intentionally deferred; mock remains default |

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
      session.ts
      session.test.ts
      types.ts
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
npm run dev      # http://127.0.0.1:5173
npm run build
npm test
npm run lint
```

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

## 6. Test results

| Check | Result |
|---|---|
| `npm run build` | pass |
| `npm run lint` (`tsc --noEmit`) | pass |
| `npm test` | 6 tests pass |
| Lighthouse (welcome) | Accessibility 100, Best Practices 100, SEO 100 |
| Console errors | none in the tested flows |

Manual flows tested in the browser:
- Welcome → Open → demo run.
- Approval → Approve once → verify → result.
- Approval → Reject → rejected result.
- Running → Esc → stopped result.
- `d` at approval → diff drawer → Esc close.
- `⌘K` command palette.
- Menu → sessions drawer.
- `/sessions`, `/settings`, `/s/example` empty state.
- Ask mode: no approval, answer only.
- 1440, 1024, 390 layouts.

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

- Mock only: no `kairo serve`, SSE, real sessions, or persistence.
- Reload resets the session to the welcome screen.
- Code blocks have no syntax highlighting.
- Approval diff scrolls horizontally on 390.
- Fonts load from Google Fonts; self-host for offline/local-first use.
- Rail and sessions drawers focus the first control but do not trap focus.
- No Playwright test yet; only reducer unit tests and manual browser checks.
- No real token streaming; the mock reveals text in steps.

## 9. What remains before the real backend

1. Implement `KairoClient` and `useSessionEvents` against `kairo serve` SSE.
2. Persist/rehydrate session snapshots and reconnect with `since=`.
3. Map real `AgentEvent`s into the existing reducer.
4. Add auth token handling and workspace validation.
5. Self-host fonts.
6. Add Shiki and Playwright coverage.
7. Embed `web/dist` in the Rust binary (server work).

## 10. Compliance

- Only `kairo/web/` was created/modified.
- `kairo-minimal.html` was not modified (read-only reference).
- No changes to `kairo/src/`, Rust, CLI, or root files.
- No backend or API calls; Google Fonts loads at runtime. No secrets or telemetry.
- No commits were made.
