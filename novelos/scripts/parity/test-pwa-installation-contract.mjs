import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const novelOsRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const webRoot = path.join(novelOsRoot, "web");

function read(relativePath) {
  const filePath = path.join(novelOsRoot, relativePath);
  assert.equal(existsSync(filePath), true, `Missing ${relativePath}`);
  return readFileSync(filePath, "utf8");
}

test("PWA manifest is installable and carries both required icon sizes", () => {
  const manifest = JSON.parse(read("web/public/manifest.webmanifest"));

  assert.equal(manifest.name, "NovelOS");
  assert.equal(manifest.short_name, "NovelOS");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.display, "standalone");
  assert.equal(typeof manifest.theme_color, "string");
  assert.equal(typeof manifest.background_color, "string");
  assert.equal(manifest.icons.some((icon) => icon.sizes === "192x192"), true);
  assert.equal(manifest.icons.some((icon) => icon.sizes === "512x512"), true);

  for (const icon of manifest.icons) {
    assert.equal(existsSync(path.join(webRoot, "public", icon.src.replace(/^\//, ""))), true);
  }
});

test("service worker caches only shell/static assets and updates only on request", () => {
  const worker = read("web/public/novelos-sw.js");

  assert.match(worker, /const CACHE_PREFIX = "novelos-shell-"/);
  assert.match(worker, /request\.destination === ""/);
  assert.match(worker, /url\.search !== ""/);
  assert.match(worker, /event\.data\?\.type === "SKIP_WAITING"/);
  assert.match(worker, /self\.skipWaiting\(\)/);
  assert.doesNotMatch(worker, /self\.skipWaiting\(\);\s*\}\);/);
});

test("root metadata and hydrated controller expose installation safely", () => {
  const rootRoute = read("web/src/routes/__root.tsx");
  const rootApplication = read("web/src/modules/auth/presentation/components/RootApplication.tsx");
  const controller = read("web/src/modules/pwa/presentation/PwaApplicationController.tsx");
  const controllerHook = read("web/src/modules/pwa/presentation/hooks/usePwaApplicationController.ts");

  assert.match(rootRoute, /rel: "manifest", href: "\/manifest\.webmanifest"/);
  assert.match(rootRoute, /name: "theme-color"/);
  assert.match(rootRoute, /rel: "apple-touch-icon"/);
  assert.match(rootApplication, /PwaApplicationController/);
  assert.match(controller, /usePwaApplicationController/);
  assert.doesNotMatch(controller, /useState/);
  assert.match(controllerHook, /beforeinstallprompt/);
  assert.match(controllerHook, /navigator\.serviceWorker\.register\("\/novelos-sw\.js"\)/);
  assert.match(controllerHook, /SKIP_WAITING/);
  assert.match(controller, /useUiLanguage/);
});

test("installation guide records the offline boundary and manual browser routes", () => {
  const guide = read("docs/operations/PWA_INSTALLATION.md");

  assert.match(guide, /iPhone and iPad \(Safari\)/);
  assert.match(guide, /Desktop Chrome, Edge/);
  assert.match(guide, /\*\*not\*\* cache/i);
  assert.match(guide, /Safe update policy/);
  assert.match(guide, /check:pwa-installation/);
});
