/*
 * Service worker: makes the site installable and keeps it usable on a weak connection.
 *
 *   - /_next/static/*   (scripts, styles, fonts: their file names change when the content does)   cache first
 *   - page loads        network only; when the network fails, a short "you are offline" page
 *   - everything else   (API calls to Supabase, images, form posts...)                            never touched: the browser does it
 *
 * Pages are deliberately NOT saved. They hold one person's answers, notes and progress, and a copy kept on a shared
 * computer would outlive signing out. An exam that is already open keeps working through a dropped connection by itself
 * (it queues the answers and retries); only reloading the page needs the network.
 * To change what is cached, change VERSION: old caches are deleted when the new worker starts.
 */
const VERSION = "v1";
const STATIC = `ccp-static-${VERSION}`;

const OFFLINE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title>
<style>body{font:16px/1.6 system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;padding:1.5rem;background:#fff;color:#0f172a}
@media(prefers-color-scheme:dark){body{background:#0f1420;color:#f1f5f9}}main{max-width:28rem}h1{font-size:1.5rem;margin:0 0 .5rem}button{font:inherit;margin-top:.5rem;padding:.55rem 1rem;border-radius:.6rem;border:1px solid currentColor;background:none;color:inherit;cursor:pointer}</style></head>
<body><main><h1>You are offline</h1><p>CloudCert Prep needs a connection to load this page. Nothing is lost: answers you already gave are saved, and an exam that is still open on another screen sends the rest when the connection is back.</p><button onclick="location.reload()">Try again</button></main></body></html>`;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("ccp-") && name !== STATIC) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

async function staticResponse(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const live = await fetch(request);
  if (live.ok) await cache.put(request, live.clone());
  return live;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(staticResponse(request));
    return;
  }
  // Whole-page loads only (Next's background requests for page data carry _rsc and are left alone).
  if (request.mode === "navigate" && !url.searchParams.has("_rsc")) {
    event.respondWith(
      fetch(request).catch(() => new Response(OFFLINE_PAGE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } })),
    );
  }
});
