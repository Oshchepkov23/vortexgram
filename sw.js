// Кэш оболочки приложения, чтобы VortexGram открывался быстро и после обновлений.
const V = "vg-5.54.0";
const SHELL = ["./", "index.html", "app.js?v=5.54.0", "voice.js?v=5.54.0", "privacy.js?v=5.54.0", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable-192.png", "icon-maskable-512.png", "vendor/telegram.js?v=5.54.0", "vendor/calls.js?v=5.54.0", "voice-worklet.js?v=5.54.0", "video-fx.js?v=5.54.0", "themes.js?v=5.54.0", "mesh.js?v=5.54.0", "holidays.js?v=5.54.0", "tree.js?v=5.54.0", "wish.js?v=5.54.0", "quill.js?v=5.54.0", "scenes.js?v=5.54.0", "fonts/lora-italic.woff", "fonts/lora-regular.woff", "qrscan.js?v=5.54.0"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k !== "vg-badge").map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.origin === location.origin) {
    // сначала сеть (свежая версия), без сети — из кэша
    e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(V).then((c) => c.put(e.request, cp)); return r; }).catch(async () => (await caches.match(e.request)) || (e.request.mode === "navigate" ? (await caches.match("index.html")) || (await caches.match("./")) : await caches.match(e.request, { ignoreSearch: true }))));
  } else if (u.hostname === "esm.sh") {
    // библиотеки не меняются — из кэша
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { const cp = r.clone(); caches.open(V).then((c) => c.put(e.request, cp)); return r; })));
  }
});

// ================= уведомления, когда приложение закрыто =================
// Telegram сам присылает их сюда (account.registerDevice, тип 10 — web push).
const SERVICE_KEYS = new Set(["READ_HISTORY", "READ_REACTION", "READ_STORIES", "MESSAGE_DELETED", "STORY_DELETED", "SESSION_REVOKE", "MESSAGE_MUTED", "MESSAGE_ANNOUNCEMENT_HIDDEN", "GEO_LIVE_PENDING"]);
const BADGE = "vg-badge";
async function badge(delta) {
  const c = await caches.open(BADGE), r = await c.match("n");
  let n = r ? parseInt(await r.text()) || 0 : 0;
  n = delta === null ? 0 : Math.max(0, n + delta);
  await c.put("n", new Response(String(n)));
  try { if ("setAppBadge" in self.navigator) { if (n) await self.navigator.setAppBadge(n); else await self.navigator.clearAppBadge(); } } catch { /* */ }
  return n;
}
function pushTarget(custom = {}) {
  if (custom.channel_id) return "-100" + custom.channel_id;
  if (custom.chat_id) return "-" + custom.chat_id;
  if (custom.from_id) return String(custom.from_id);
  return "";
}
const IS_SAFARI = /Safari/.test(self.navigator.userAgent) && !/Chrome|Chromium|Android/.test(self.navigator.userAgent);
async function blink(title = "VortexGram", body = "", chat = "") {
  await self.registration.showNotification(title, { body, tag: "vg-silent", silent: true, data: { chat } });
  await new Promise((r) => setTimeout(r, 800));
  (await self.registration.getNotifications({ tag: "vg-silent" })).forEach((n) => n.close());
}
// Safari иногда сам меняет подписку — запоминаю, приложение перерегистрирует её в Telegram при следующем открытии
self.addEventListener("pushsubscriptionchange", (e) => {
  e.waitUntil((async () => { const c = await caches.open("vg-badge"); await c.put("/__resub", new Response("1")); })());
});
// текст уведомления как в Telegram: «Дима» / «🎤 Голосовое сообщение»; в группе — «Группа» / «Дима: …»
const KIND = { TEXT: "", NOTEXT: "Сообщение", PHOTO: "🖼 Фото", VIDEO: "📹 Видео", ROUND: "⏺ Видеосообщение", AUDIO: "🎤 Голосовое сообщение",
  VOICE: "🎤 Голосовое сообщение", DOC: "📎 Файл", STICKER: "Стикер", GIF: "GIF", CONTACT: "👤 Контакт", GEO: "📍 Геопозиция", GEOLIVE: "📍 Геопозиция в реальном времени",
  POLL: "📊 Опрос", QUIZ: "📊 Викторина", GAME: "🎮 Игра", INVOICE: "💳 Счёт", PHOTOS: "🖼 Фото", VIDEOS: "📹 Видео", DOCS: "📎 Файлы", PLAYLIST: "🎵 Музыка",
  FWDS: "↪️ Пересланные сообщения", MUSIC: "🎵 Музыка", STORY: "📸 История", PHOTO_SECRET: "🖼 Секретное фото", VIDEO_SECRET: "📹 Секретное видео" };
function pushText(d) {
  const k = String(d.loc_key || ""), a = d.loc_args || [];
  if (k.startsWith("PHONE_CALL")) return { title: a[0] || "VortexGram", body: k.includes("VIDEO") ? "📹 Видеозвонок" : "📞 Звонок" };
  const m = k.match(/^(CHAT_|CHANNEL_|PINNED_)?MESSAGE_([A-Z_]+)$/);
  if (m) {
    const kind = m[2], group = m[1] === "CHAT_", channel = m[1] === "CHANNEL_";
    const text = kind === "TEXT" ? (group ? a[2] : a[1]) : kind === "STICKER" ? "Стикер " + ((group ? a[2] : a[1]) || "") : (KIND[kind] || d.message || "Сообщение");
    if (group) return { title: a[1] || "Группа", body: `${a[0] || ""}: ${text || ""}` };
    if (channel) return { title: a[0] || "Канал", body: text || "" };
    return { title: a[0] || d.title || "VortexGram", body: text || d.message || "" };
  }
  return { title: d.title || a[0] || "VortexGram", body: d.message || d.description || "Новое сообщение" };
}
self.addEventListener("push", (e) => {
  e.waitUntil((async () => {
    let p = {};
    try { p = e.data ? e.data.json() : {}; } catch { p = { message: e.data?.text() }; }
    // от своего push-сервера VortexGram: { vg:1, title, body, chat }
    if (p.vg) {
      const clientsList = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const onScreen = Date.now() - lastVisible < 7000 && clientsList.some((c) => c.visibilityState === "visible");
      if (onScreen && !p.test && !p.call) { await blink(p.title, p.body, p.chat); return; }
      await self.registration.showNotification(p.title || "VortexGram", { body: String(p.body || "").slice(0, 220), icon: "icon-192.png", badge: "icon-192.png",
        tag: p.test ? "vg-test" : p.call ? "call-" + p.call.id : "chat-" + p.chat + "-" + (p.id || Date.now()), data: { chat: p.chat || "", call: p.call || null }, silent: !!p.silent, requireInteraction: !!p.call, timestamp: Date.now() });
      if (!p.test) await badge(1);
      return;
    }
    const d = p.data && typeof p.data === "object" ? p.data : p;
    const custom = d.custom || {}, chat = pushTarget(custom);
    if (SERVICE_KEYS.has(d.loc_key)) {
      // прочитано на другом устройстве — убираю уведомления этого чата
      const list = (await self.registration.getNotifications()).filter((n) => n.data?.chat === chat);
      list.forEach((n) => n.close());
      await badge(-list.length);
      // ВАЖНО для iPhone/iPad: Safari ОТЗЫВАЕТ подписку на push, если на push не показать уведомление
      // (после нескольких «тихих» push уведомления перестают приходить совсем). Показываю и сразу убираю.
      if (IS_SAFARI) await blink();
      return;
    }
    // приложение действительно на экране? На iPad «visible» у уснувшего приложения бывает устаревшим,
    // поэтому верю только свежему сигналу от самого приложения (оно шлёт его каждые 3 с, пока открыто)
    const clientsList = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const focused = Date.now() - lastVisible < 7000 && clientsList.some((c) => c.visibilityState === "visible");
    const { title, body } = pushText(d);
    // приложение открыто — оно само проиграет звук. Safari требует показывать уведомление на каждый push, поэтому там показываю и сразу убираю.
    if (focused) {
      if (!IS_SAFARI) return;
      await blink(title, body, chat);
      return;
    }
    await self.registration.showNotification(title, {
      body: body.slice(0, 200), icon: "icon-192.png", badge: "icon-192.png", tag: "chat-" + chat + "-" + (custom.msg_id || Date.now()),
      data: { chat }, silent: custom.silent === "1" || d.mute === "1" || d.mute === true, timestamp: Date.now(),
    });
    await badge(1);
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const chat = e.notification.data?.chat || "", call = e.notification.data?.call || null;
  e.waitUntil((async () => {
    await badge(null);
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const w = all[0];
    // уведомление о звонке: открываю приложение сразу с входящим звонком — можно ответить
    if (w) { await w.focus().catch(() => {}); w.postMessage(call ? { type: "incall", call } : { type: "open-chat", chat }); return; }
    await self.clients.openWindow("./" + (call ? "#incall=" + encodeURIComponent(JSON.stringify(call)) : chat ? "#chat=" + chat : ""));
  })());
});
let lastVisible = 0;
self.addEventListener("message", (e) => {
  if (e.data?.type === "clear-badge") e.waitUntil(badge(null));
  if (e.data?.type === "vis") lastVisible = e.data.visible ? Date.now() : 0;
});
