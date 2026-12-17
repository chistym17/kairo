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

Open `/demo` (or `/s/demo?mode=ask`).

## Public combined deployment (Vercel)

The repository root contains `vercel.json` and `scripts/build-vercel.mjs`. The
landing page, workflow tabs, cards, installation panel, and demo are all React
components under this package. The Vercel build installs this package and
builds it with:

```bash
VITE_KAIRO_MODE=mock VITE_PUBLIC_SITE=1 VITE_BASE_PATH=/ VITE_PROJECT_URL=/
```

and publishes a single static SPA output:

- `/` → React `LandingPage` route
- `/docs`, `/docs/architecture`, `/docs/install`, `/docs/usage`,
  `/docs/security`, `/docs/scope` → React documentation routes
- `/demo`, `/s/demo?mode=ask`, `/sessions`, `/settings` → mock app routes
- `/assets/` → hashed JS/CSS plus the landing-page screenshot
- `/docs`, `/docs/`, `/docs/*`, `/demo`, `/demo/`, `/s/*`, `/sessions`,
  `/settings` → rewritten to `/index.html` by `vercel.json` for direct
  refreshes

The live agent server is not deployed to Vercel; it remains local on
`127.0.0.1` when users run `kairo serve`. Verify the public build locally from
the repository root:

```bash
npm ci --prefix kairo/web
node scripts/build-vercel.mjs
npx vercel dev
```

To preview the React landing route in Vite dev mode instead:

```bash
cd kairo/web
VITE_KAIRO_MODE=mock VITE_PUBLIC_SITE=1 npm run dev
```

## Routes

| Route | Screen |
|---|---|
| `/` | React landing page when `VITE_PUBLIC_SITE=1`; otherwise Welcome (workspace, mode, recent workspaces) |
| `/docs` | Documentation overview and quickstart |
| `/docs/architecture` | Architecture, runtime parts, and event flow |
| `/docs/install` | Installation, provider setup, and local browser UI |
| `/docs/usage` | Modes, approvals, verification states, and sessions |
| `/docs/security` | Security and data boundaries |
| `/docs/scope` | V1 scope, limitations, and non-goals |
| `/docs/*` | Clean not-found state linking back to documentation overview |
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
  landing/      LandingPage + header, hero, workflow tabs, install,
                footer, landing.css, links, tests
  docs/         Docs layout, sidebar, TOC, mobile drawer, navigation metadata,
                docs.css, shared primitives, and typed React doc pages
  components/   AppHeader (demo banner), StepStrip, Transcript, Approval,
                ResultCard, ActivityRow, Markdown, Composer, Rails,
                DiffDrawer, CommandPalette
  components/ui shadcn-style Button, Badge, and Card primitives
  assets/       bundled landing screenshot
  lib/          types, mock scenario, reducer/hook, live client/hook, tests
  routes/       Docs, DocsNotFound, Welcome, Session, Sessions, Settings
  styles.css    app design tokens + component styles
  App.tsx       router (respects base path and VITE_PUBLIC_SITE)
```

## Known limitations

- The mock demo is scripted; it is not evidence of live model performance.
- Mock state is in memory; reload resets the session (or replays `/demo`).
- Code blocks are styled but not syntax-highlighted.
- Diff views scroll horizontally on narrow screens.
- Rail/sessions drawers focus their first control but do not trap focus.
- The local server is loopback-only; do not deploy live mode publicly.
