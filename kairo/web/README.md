# Kairo Web (frontend)

The browser frontend for Kairo. This is the **mock-data implementation** of the
design in [`../../kairo-minimal.html`](../../kairo-minimal.html); the real
`kairo serve` API is not wired yet.

## Run

```bash
cd kairo/web
npm install
npm run dev
# http://127.0.0.1:5173
```

Build and checks:

```bash
npm run build
npm test
npm run lint
```

## Routes

| Route | Screen |
|---|---|
| `/` | Welcome, workspace, mode, recent workspaces |
| `/s/:id` | Session workbench |
| `/demo` | Auto-playing demo session |
| `/sessions` | Session browser |
| `/settings` | Provider/model/server summary |

`/s/demo?mode=ask` starts the ask-mode demo.

## What works

- Welcome → session → exploring → plan → approval → diff → verify → result.
- Ask mode, reject, stop, and error states.
- Diff drawer, command palette (`⌘K` / `Ctrl+K`), session drawer.
- Keyboard: `Enter` send, `Shift+Enter` newline, `Esc` close/stop, `a/t/r`
  approval actions, `d` diff.
- Responsive at 1440, 1024, and 390 widths.
- One token set in `src/styles.css`; no layered prototype CSS.

## Structure

```
src/
  components/   AppHeader, StepStrip, Transcript, Approval, ResultCard,
                ActivityRow, Markdown, Composer, Rails, DiffDrawer,
                CommandPalette
  lib/          types, mock scenario, reducer/hook, formatters, tests
  routes/       Welcome, Session, Sessions, Settings
  styles.css    design tokens + component styles
  App.tsx       router
```

## Mock behavior

- `src/lib/session.ts` schedules the scripted run with `setTimeout`.
- `src/lib/mock.ts` holds the scenario, diff, plan, sessions, and results.
- State is in memory. A reload resets the session.
- No API or backend calls. Fonts load from Google Fonts.

## Design reference

- Visual reference: `../../kairo-minimal.html` (read-only; do not edit).
- Tokens: `--bg`, `--panel`, `--border`, `--text`, `--muted`, `--signature`,
  `--mint`, `--success`, `--danger`.
- Fonts: Geist, Geist Mono, Instrument Serif (Google Fonts for now).

## Screenshots

| Screen | File |
|---|---|
| Welcome, 1440 | `docs/screens/welcome.jpg` |
| Approval, 1440 | `docs/screens/wide.jpg` |
| Approval, 1024 | `docs/screens/medium.jpg` |
| Approval, 390 | `docs/screens/narrow.jpg` |
| Result, 1440 | `docs/screens/wideResult.jpg` |
| Result, 390 | `docs/screens/narrowResult.jpg` |
| Welcome, 390 | `docs/screens/welcomeNarrow.jpg` |

## Known limitations

- Mock only: no `kairo serve`, SSE, real sessions, or persistence.
- Reload resets to the welcome screen.
- Code blocks are styled but not syntax-highlighted (Shiki is not wired yet).
- The approval diff scrolls horizontally on narrow screens.
- Fonts load from Google Fonts; self-host before shipping offline.
- Rail and sessions drawers focus the first control, but do not trap focus.

## Next

1. Add the typed `KairoClient` adapter for `kairo serve` + SSE.
2. Persist session snapshots and reconnect with `since=`.
3. Self-host fonts.
4. Add Shiki highlighting.
5. Add Playwright coverage for the demo flow.
