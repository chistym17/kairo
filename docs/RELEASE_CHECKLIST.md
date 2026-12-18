# Kairo release checklist

Canonical public URLs for this release line:

- Project page: https://www.kairoagent.top/ (static Vercel deployment)
- Simulated demo: https://www.kairoagent.top/demo/ (same Vercel deployment)
- Installer: https://github.com/chistym17/kairo/releases/latest/download/install.sh
- Releases: https://github.com/chistym17/kairo/releases

The Vercel deployment is static-only: it hosts the project page and the
simulated browser demo. The real agent runtime is installed locally and is never
deployed as a public service. The connected public domain is
https://www.kairoagent.top/; update the public URLs if the domain changes.

The legacy `kairo.so` domain is not a Kairo project site and must not be used in
public install or documentation links.

## Preflight

- [ ] `kairo/Cargo.toml` version matches the intended release (e.g. `0.2.2`)
- [ ] `kairo/CHANGELOG.md` has a section for that version
- [ ] `README.md` and `kairo/README.md` agree on install, setup, demo, limits, and URLs
- [ ] `docs/KNOWN_LIMITATIONS.md`, `docs/ARCHITECTURE.md`, and `docs/SECURITY_AUDIT_STATUS.md` are current
- [ ] No secrets/private session data in tracked files: check `git ls-files` for `.env`, sessions, logs, local paths
- [ ] No generated `sessions/` or `logs/` directories are tracked

## Local checks

```bash
cargo test -p kairo --lib
cargo test -p kairo --test server_http

cd kairo/web
npm ci
npm run lint
npm test
VITE_KAIRO_MODE=http npm run build

cd ../..
node scripts/build-vercel.mjs
test -f dist/index.html
test -f dist/robots.txt
ls dist/assets/demo-*.jpg
```

## GitHub Release binaries and installer

Tagging triggers `.github/workflows/release.yml`. The workflow:

1. Builds the frontend in **HTTP** mode with `VITE_KAIRO_MODE=http`.
2. Fails if `kairo/web/dist/index.html` is missing.
3. Builds Linux x86_64, macOS Apple Silicon, and macOS Intel binaries with the UI embedded.
4. Publishes the archives, `.sha256` checksums, and root `install.sh` as release assets.

```bash
git tag v0.2.2
git push origin v0.2.2
# watch: https://github.com/chistym17/kairo/actions
```

Manual rebuild for an existing tag: Actions → Release → Run workflow → enter the tag.

## Vercel combined project page and simulated demo

Import the repository into Vercel with the repository root as the project root.
`vercel.json` configures the deployment:

1. Runs `npm ci --prefix kairo/web` to install frontend dependencies.
2. Runs `node scripts/build-vercel.mjs`, which builds `kairo/web` with
   `VITE_KAIRO_MODE=mock`, `VITE_PUBLIC_SITE=1`, `VITE_BASE_PATH=/`, and
   `VITE_PROJECT_URL=/`.
3. Publishes `dist/` as a single React SPA: landing page at `/`, mock demo
   routes at `/demo` and `/s/*`, and hashed assets under `/assets/`.
4. Rewrites `/demo`, `/demo/`, `/s/*`, `/sessions`, and `/settings` to
   `/index.html` so direct refreshes work.

No Vercel environment variables are required for the build; the script forces
mock mode and enables the React landing route. After connecting or changing the
custom domain in Vercel, update the public URLs in the READMEs and this
checklist. Verify the production site in an incognito browser: `/`, `/docs`,
`/demo/`, direct `/s/demo?mode=ask` refresh, workflow tabs, Replay, simulated
banner, and no `/api/` or model-provider requests. Confirm no live agent server
or provider key is configured on Vercel.

## Fresh-install smoke

```bash
# Public install path (reviewed release asset)
curl -fsSL https://github.com/chistym17/kairo/releases/latest/download/install.sh | sh

# Apply the PATH line printed by the installer if needed, then:
kairo --help >/dev/null
kairo config
cd /path/to/a/small-trusted-repo
kairo health
kairo ask "Give a short overview of this repo and identify its test command."
kairo serve --workspace . --port 0
```

For a scoped agent smoke test, use a disposable repository with a fast test and
review the diff before approving.

## Embedded-UI smoke outside the checkout

After building a release binary with `kairo/web/dist` present:

```bash
tmpdir="$(mktemp -d)"
cp target/release/kairo "$tmpdir/kairo"
cd /tmp
KAIRO_CONFIG=/path/to/test-config "$tmpdir/kairo" serve --workspace /tmp --port 0 --no-open
```

Confirm the printed tokenized URL serves the browser app with no
`KAIRO_WEB_DIST` override and no source-tree `web/dist` lookup.

## Publish gates

- [ ] Release workflow succeeded on all three targets
- [ ] Release includes `install.sh`, archives, and checksums
- [ ] Installer downloads and verifies the published checksum
- [ ] Downloaded binary embeds the UI outside the checkout
- [ ] `kairo serve` configures/errors clearly when credentials are missing
- [ ] Read-only `kairo ask` works against a real provider; workspace remains unchanged
- [ ] Scoped confirm-mode task shows approval, diff, and honest verification
- [ ] Reject/stop paths leave no unauthorized pending edit
- [ ] Vercel project page `/` and demo `/demo/` load, navigate, refresh, and replay in an incognito browser
- [ ] Direct refreshes on `/s/demo?mode=ask`, `/sessions`, and `/settings` work
- [ ] Public demo is mock-only and makes no `/api/` or model-provider requests
- [ ] Public URLs use the connected Vercel domain (`https://www.kairoagent.top/`)
- [ ] No live agent server is deployed publicly, and no provider credentials are present in Vercel
- [ ] `kairo.so` is not referenced in public docs or install commands
- [ ] Release notes match actual supported platforms and limitations
- [ ] Record a short real end-to-end demo video for the project page when capture tooling and a provider key are available; label simulated footage clearly
