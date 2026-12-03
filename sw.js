// Service worker: permite instalar la app y abrir lo ya visitado aunque falle la red.
// Nunca guarda datos de Firebase ni de la función del asistente.
const CACHE = "ehs-v16";
const PAGE = new URL("./index.html", self.location).href;
const SHELL = [PAGE, new URL("./manifest.webmanifest", self.location).href, new URL("./icons/icon-192.png", self.location).href, new URL("./icons/icon-512.png", self.location).href, new URL("./icons/cargill-logo.png", self.location).href];
const CDN = ["cdn.tailwindcss.com", "cdn.jsdelivr.net", "unpkg.com", "fonts.googleapis.com", "fonts.gstatic.com", "www.gstatic.com"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(SHELL.map((u) => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  if (sameOrigin && url.pathname.startsWith("/.netlify/")) return;
  if (!sameOrigin && !CDN.includes(url.hostname)) return;

  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(PAGE, copy)); return res; })
      .catch(() => caches.match(PAGE)));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req).then((res) => { if (res && (res.ok || res.type === "opaque")) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; }).catch(() => hit);
    return hit || net;
  }));
});
