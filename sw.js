// Uygulama kabuğu önbellekten, veri dosyaları her zaman önce ağdan gelir.
const CACHE = "akademik-gundem-v3";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./aed-sayac.js?v=2", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-512.png", "./icons/apple-touch-icon.png", "./icons/favicon-32.png"];
// Dosyalar tek tek eklenir: biri eksik olsa da kurulum bozulmaz.
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(CORE.map((f) => c.add(new Request(f, { cache: "reload" })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const sakla = (anahtar, r) => { const k = r.clone(); caches.open(CACHE).then((c) => c.put(anahtar, k)).catch(() => {}); };
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.includes("/data/")) {
    const anahtar = url.origin + url.pathname;
    e.respondWith(
      fetch(req).then((r) => {
        if (r.ok) sakla(anahtar, r);
        return r;
      }).catch(() => caches.match(anahtar).then((r) => r || Response.error()))
    );
    return;
  }
  if (req.mode === "navigate") {
    // Yalnızca başarılı yanıt saklanır: 404 sayfası ana sayfanın yerine geçmez.
    e.respondWith(fetch(req).then((r) => { if (r.ok && r.type === "basic") sakla("./index.html", r); return r; }).catch(() => caches.match("./index.html").then((r) => r || caches.match("./"))));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
    if (r && r.ok) sakla(req, r);
    return r;
  })));
});
