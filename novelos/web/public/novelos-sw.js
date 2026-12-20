const CACHE_PREFIX = "novelos-shell-";
const CACHE_NAME = `${CACHE_PREFIX}v2`;
const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/icons/novelos-mark.png",
];

function isSafeShellRequest(request) {
  const url = new URL(request.url);
  if (request.method !== "GET" || request.destination === "" || url.search !== "") return false;
  return url.origin === self.location.origin;
}

async function cacheResponse(request, response) {
  if (!response || !response.ok) return response;
  const cache = await caches.open(CACHE_NAME);
  await cache.put(request, response.clone());
  return response;
}

async function networkFirst(request, fallback) {
  try {
    return await cacheResponse(request, await fetch(request));
  } catch {
    const cache = await caches.open(CACHE_NAME);
    return (await cache.match(request)) ?? (await fallback) ?? Response.error();
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(async (names) => {
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    }),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (!isSafeShellRequest(request)) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, caches.open(CACHE_NAME).then((cache) => cache.match("/"))));
    return;
  }

  event.respondWith(networkFirst(request, undefined));
});
