// Assemble the combined static Vercel deployment from the React app.
//
//   /            -> LandingPage route (VITE_PUBLIC_SITE=1)
//   /docs, /docs/* -> Documentation routes
//   /demo, /s/*  -> mock Session routes (VITE_KAIRO_MODE=mock)
//   /assets/...  -> hashed JS/CSS/image bundles
//
// The live agent server is NOT part of this deployment. Users install and run
// that locally; this build is deliberately mock-only and makes no /api calls.

import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const webDir = join(root, "kairo", "web");
const webDist = join(webDir, "dist");
const outDir = join(root, "dist");

function fail(message) {
  console.error(`build-vercel: ${message}`);
  process.exit(1);
}

function copyTree(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name);
    const to = join(dest, entry.name);
    if (entry.isDirectory()) copyTree(from, to);
    else if (entry.isFile()) copyFileSync(from, to);
  }
}

if (!existsSync(join(webDir, "node_modules"))) {
  fail(
    "browser dependencies are missing. Run `npm ci --prefix kairo/web` before building.",
  );
}

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const build = spawnSync(npm, ["run", "build"], {
  cwd: webDir,
  env: {
    ...process.env,
    // Public deployment is always the scripted mock; never live HTTP mode.
    VITE_KAIRO_MODE: "mock",
    // Render the React landing page at / in the combined public build.
    VITE_PUBLIC_SITE: "1",
    // Root deployment: landing at /, mock app at /demo and /s/*.
    VITE_BASE_PATH: "/",
    // "About Kairo" in the simulated banner returns to the landing page.
    VITE_PROJECT_URL: "/",
  },
  stdio: "inherit",
});

if (build.error) fail(build.error.message);
if (build.status !== 0) process.exit(build.status ?? 1);

if (!existsSync(join(webDist, "index.html"))) {
  fail("kairo/web build did not produce dist/index.html");
}
if (!existsSync(join(webDist, "assets"))) {
  fail("kairo/web build did not produce dist/assets/");
}

rmSync(outDir, { recursive: true, force: true });
copyTree(webDist, outDir);

const indexHtml = readFileSync(join(outDir, "index.html"), "utf8");
if (indexHtml.includes("/kairo/")) {
  fail("index.html still references the old /kairo/ base path");
}

const refs = [...indexHtml.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(
  (match) => match[1],
);
if (refs.length === 0) {
  fail("app shell does not reference a root /assets/ bundle");
}
for (const ref of refs) {
  if (!existsSync(join(outDir, ref.slice(1)))) {
    fail(`missing referenced asset in assembled output: ${ref}`);
  }
}

const assets = existsSync(join(outDir, "assets"))
  ? readdirSync(join(outDir, "assets"))
  : [];
if (!assets.some((name) => /^demo-.*\.jpg$/.test(name))) {
  fail("missing hashed landing-page screenshot in dist/assets/");
}
if (!existsSync(join(outDir, "robots.txt"))) {
  fail("missing robots.txt in dist/");
}

const jsAssets = assets.filter((name) => /\.js$/.test(name));
const bundle = jsAssets
  .map((name) => readFileSync(join(outDir, "assets", name), "utf8"))
  .join("\n");
if (
  !bundle.includes("A coding agent") ||
  !bundle.includes("A small loop, with you in it.")
) {
  fail("React landing page content is missing from the built bundle");
}
if (
  !bundle.includes("Kairo documentation") ||
  !bundle.includes("Security and data boundaries")
) {
  fail("React docs content is missing from the built bundle");
}

console.log(
  "build-vercel: assembled React landing page at /, docs routes, and mock demo routes in dist/",
);
