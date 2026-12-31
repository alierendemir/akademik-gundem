// Uygulama kabuğu önbellekten, veri dosyaları her zaman önce ağdan gelir.
const CACHE = "akademik-gundem-v2";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./aed-sayac.js?v=1", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png", "./icons/favicon-32.png"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.includes("/data/")) {
    const anahtar = url.origin + url.pathname;
    e.respondWith(
      fetch(req).then((r) => {
        if (r.ok) { const k = r.clone(); caches.open(CACHE).then((c) => c.put(anahtar, k)); }
        return r;
      }).catch(() => caches.match(anahtar))
    );
    return;
  }
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((r) => { const k = r.clone(); caches.open(CACHE).then((c) => c.put("./index.html", k)); return r; }).catch(() => caches.match("./index.html")));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
    if (r && r.ok) { const k = r.clone(); caches.open(CACHE).then((c) => c.put(req, k)); }
    return r;
  })));
});
