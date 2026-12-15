// Кэш оболочки приложения, чтобы VortexGram открывался быстро и после обновлений.
const V = "vg-3.6.0";
const SHELL = ["./", "index.html", "app.js?v=3.6.0", "voice.js?v=3.6.0", "privacy.js?v=3.6.0", "manifest.webmanifest", "icon-192.png", "icon-512.png", "vendor/telegram.js?v=3.6.0", "vendor/calls.js?v=3.6.0", "voice-worklet.js?v=3.6.0"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.origin === location.origin) {
    // сначала сеть (свежая версия), без сети — из кэша
    e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(V).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
  } else if (u.hostname === "esm.sh") {
    // библиотеки не меняются — из кэша
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { const cp = r.clone(); caches.open(V).then((c) => c.put(e.request, cp)); return r; })));
  }
});
