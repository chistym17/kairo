# Kairo Web

React/Vite frontend for Kairo. It has two modes sharing the same screens:

- **Live (`VITE_KAIRO_MODE=http`, default):** talks to the local `kairo serve`
  API over HTTP and SSE. This is what release binaries embed.
- **Mock (`VITE_KAIRO_MODE=mock`):** runs a fixed, scripted session in memory
  with no `/api` calls. This powers the public hosted demo.

The public demo is clearly labeled as simulated in the UI. It never edits files
or calls a model provider.

## Develop against the local server

Terminal 1:

```bash
cd /path/to/kairo
cargo run -p kairo -- serve --workspace /path/to/repo --port 4317 --no-open
```

Terminal 2:

```bash
cd kairo/web
npm ci
npm run dev
```

Open the tokenized `http://127.0.0.1:4317/?token=…` URL once so the browser
receives the `HttpOnly` cookie, then open `http://127.0.0.1:5173`. Use
`127.0.0.1` rather than `localhost` unless `VITE_KAIRO_TOKEN` is set.

## Mock demo locally

```bash
cd kairo/web
npm ci
VITE_KAIRO_MODE=mock npm run build
npm run preview
```

Open `/demo` (or `/s/demo?mode=ask`). The public build additionally sets
`VITE_BASE_PATH=/kairo/` and `VITE_PROJECT_URL=https://chistym17.github.io/kairo/`;
the Pages workflow assembles and deploys it with `site/`.

## Routes

| Route | Screen |
|---|---|
| `/` | Welcome: workspace, mode, recent workspaces |
| `/s/:id` | Session workbench (live or mock depending on build mode) |
| `/demo` | Auto-playing simulated session |
| `/s/demo?mode=ask` | Simulated ask-mode session |
| `/sessions` | Session browser (mock data in demo build) |
| `/settings` | Provider/model/server summary |

## Scripts and checks

```bash
npm ci
npm run lint
npm test
VITE_KAIRO_MODE=http npm run build
```

`npm run build` type-checks and writes `dist/`. Cargo's `build.rs` embeds
`dist/` into release binaries when present; the release workflow builds it
before Rust and fails if `dist/index.html` is missing.

## Structure

```
src/
  components/   AppHeader (demo banner), StepStrip, Transcript, Approval,
                ResultCard, ActivityRow, Markdown, Composer, Rails,
                DiffDrawer, CommandPalette
  lib/          types, mock scenario, reducer/hook, live client/hook, tests
  routes/       Welcome, Session, Sessions, Settings
  styles.css    design tokens + component styles
  App.tsx       router (respects Vite base path)
```

## Known limitations

- The mock demo is scripted; it is not evidence of live model performance.
- Mock state is in memory; reload resets the session (or replays `/demo`).
- Code blocks are styled but not syntax-highlighted.
- Diff views scroll horizontally on narrow screens.
- Fonts load from Google Fonts.
- Rail/sessions drawers focus their first control but do not trap focus.
- The local server is loopback-only; do not deploy live mode publicly.
