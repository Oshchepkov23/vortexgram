// VortexGram push-сервер.
// Отдельная сессия Telegram (создаётся в VortexGram через «🚀 Свой push-сервер») слушает новые сообщения
// и сразу шлёт Web Push на iPad/iPhone со своим VAPID-ключом. Telegram и официальные приложения работают как обычно.
// Настройки (подписка iPad, скрытые чаты) лежат в «Избранном» сообщением #vgpushcfg — зашифрованы AES-GCM.
// ВАЖНО: логи GitHub Actions публичные — здесь НЕ печатаются имена, тексты, номера и ключи.
const { TelegramClient, Api } = require("telegram");
const { StringSession } = require("telegram/sessions");
const { NewMessage, Raw } = require("telegram/events");
const webpush = require("web-push");
const { webcrypto: wc } = require("crypto");

const RAW = (process.env.VG_PUSH || "").trim();
if (!RAW.startsWith("VGPUSH1.")) { console.log("Секрет VG_PUSH не задан — push-сервер ещё не настроен. Выход."); process.exit(0); }
const C = JSON.parse(Buffer.from(RAW.slice(8), "base64url").toString("utf8"));
const RUN_MS = (Number(process.env.RUN_SECONDS) || 20400) * 1000;
const DC_IP = { 1: "149.154.175.53", 2: "149.154.167.51", 3: "149.154.175.100", 4: "149.154.167.91", 5: "91.108.56.130" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

webpush.setVapidDetails("https://oshchepkov23.github.io/vortexgram/", C.vapidPub, C.vapidPriv);

// сессия сделана в браузере (адрес WebSocket) — здесь подключаюсь к тому же дата-центру напрямую
const session = new StringSession(C.session);
session.setDC(session.dcId, DC_IP[session.dcId] || DC_IP[2], 443);
const client = new TelegramClient(session, Number(C.apiId), C.apiHash, {
  connectionRetries: 1e9, retryDelay: 3000, autoReconnect: true,
  deviceModel: "VortexGram Push-сервер", systemVersion: "Linux", appVersion: "1.0", langCode: "ru", systemLangCode: "ru",
});
client.setLogLevel("error");

let cfg = null, me = null, sent = 0, tick = 0, lastReset = 0;
async function loadCfg() {
  const [m] = await client.getMessages("me", { search: "#vgpushcfg", limit: 1 });
  if (!m?.message) { cfg = null; log("в «Избранном» нет настроек #vgpushcfg — открой VortexGram и включи уведомления"); return; }
  const b = Buffer.from(m.message.trim().split("\n").pop().trim(), "base64url");
  const key = await wc.subtle.importKey("raw", Buffer.from(C.key, "base64url"), "AES-GCM", false, ["decrypt"]);
  const pt = await wc.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12) }, key, b.subarray(12));
  cfg = JSON.parse(Buffer.from(pt).toString("utf8"));
  log("настройки загружены, подписка:", new URL(cfg.sub.endpoint).host, "скрытых чатов:", (cfg.hidden || []).length);
}

async function push(payload) {
  if (!cfg?.sub) return;
  try {
    await webpush.sendNotification(cfg.sub, JSON.stringify(payload), { TTL: 86400, urgency: "high" });
    sent++; log("push отправлен (#" + sent + ")");
  } catch (e) {
    log("push не принят:", e.statusCode || "", String(e.body || e.message || "").slice(0, 120));
    if (e.statusCode === 404 || e.statusCode === 410) { log("подписка iPad устарела — VortexGram обновит её при следующем открытии"); cfg = null; }
  }
}

// ---------- текст как в Telegram ----------
function kind(m) {
  const md = m.media; if (!md) return "";
  const c = md.className;
  if (c === "MessageMediaPhoto") return "🖼 Фото";
  if (c === "MessageMediaDocument" && md.document) {
    const at = md.document.attributes || [];
    if (at.some((a) => a.className === "DocumentAttributeAudio" && a.voice)) return "🎤 Голосовое сообщение";
    if (at.some((a) => a.className === "DocumentAttributeVideo" && a.roundMessage)) return "⏺ Видеосообщение";
    const st = at.find((a) => a.className === "DocumentAttributeSticker"); if (st) return ("Стикер " + (st.alt || "")).trim();
    if (at.some((a) => a.className === "DocumentAttributeAnimated")) return "GIF";
    if (at.some((a) => a.className === "DocumentAttributeVideo")) return "📹 Видео";
    if (at.some((a) => a.className === "DocumentAttributeAudio")) return "🎵 Музыка";
    return "📎 Файл";
  }
  if (/Geo|Venue/.test(c)) return "📍 Геопозиция";
  if (c === "MessageMediaContact") return "👤 Контакт";
  if (c === "MessageMediaPoll") return "📊 Опрос";
  if (c === "MessageMediaDice") return md.emoticon || "🎲";
  if (c === "MessageMediaStory") return "📸 История";
  return m.message ? "" : "Сообщение";
}
const nameOf = (e) => !e ? "" : e.title || [e.firstName, e.lastName].filter(Boolean).join(" ") || (e.username ? "@" + e.username : "");

const muteCache = new Map();
async function muted(m) {
  const k = String(m.chatId), c = muteCache.get(k);
  if (c && Date.now() - c.t < 10 * 60e3) return c.v;
  let v = false;
  try {
    const peer = await client.getInputEntity(m.peerId);
    const s = await client.invoke(new Api.account.GetNotifySettings({ peer: new Api.InputNotifyPeer({ peer }) }));
    v = (s.muteUntil || 0) > Date.now() / 1000;
  } catch { /* */ }
  muteCache.set(k, { v, t: Date.now() });
  return v;
}

async function onMessage(m, catchUp = false) {
  if (!m) return;
  const chat = String(m.chatId), text = m.message || "";
  if (me && chat === String(me.id)) { // «Избранное» — служебные команды от VortexGram
    if (!catchUp && text.startsWith("#vgpushcfg")) await loadCfg().catch((e) => log("ошибка настроек:", e.message));
    if (!catchUp && text.startsWith("#vgpushtest")) {
      await push({ vg: 1, test: 1, title: "✅ Push-сервер работает", body: "Уведомления VortexGram приходят — даже когда приложение закрыто", chat: "" });
      await client.deleteMessages("me", [m.id], { revoke: true }).catch(() => {});
    }
    return;
  }
  if (m.out || !cfg || cfg.notify === false || (cfg.hidden || []).includes(chat)) return;
  if (await muted(m)) return;
  const sender = await m.getSender().catch(() => null), ch = await m.getChat().catch(() => null);
  const what = text || kind(m) || "Сообщение";
  let title, body;
  if (m.isPrivate) { title = nameOf(sender); body = what; }
  else if (m.isChannel && !m.isGroup) { title = nameOf(ch); body = what; }
  else { title = nameOf(ch); body = (nameOf(sender) ? nameOf(sender) + ": " : "") + what; }
  await push({ vg: 1, title: title || "VortexGram", body: body.slice(0, 220), chat, id: m.id, silent: !!m.silent });
}

client.addEventHandler((ev) => onMessage(ev.message).catch((e) => log("ошибка:", e.message)), new NewMessage({}));
client.addEventHandler(async (u) => {
  try {
    if (u instanceof Api.UpdateNotifySettings) muteCache.clear();
    // 🛡 сторож входов (24/7): новый вход в аккаунт. В логи (они публичные!) — без устройства и места.
    if (Api.UpdateNewAuthorization && u instanceof Api.UpdateNewAuthorization) {
      const where = [u.device, u.location].filter(Boolean).join(" · ") || "неизвестное устройство";
      const g = cfg?.guard || {}, allowed = (g.allowUntil || 0) > Date.now();
      if (g.strict && u.unconfirmed && !allowed) {
        try { await client.invoke(new Api.account.ResetAuthorization({ hash: u.hash })); log("сторож: чужой вход выкинут");
          if (cfg) await push({ vg: 1, title: "🛡 Чужой вход выкинут", body: where + " — если это был не ты, смени облачный пароль", chat: "777000" }); return; }
        catch (e) { log("сторож: выкинуть не удалось:", e.errorMessage || e.message); }
      }
      log("сторож: новый вход");
      if (cfg) await push({ vg: 1, title: "⚠️ Новый вход в твой Telegram", body: where + " — это ты? Открой VortexGram", chat: "777000" });
    }
    if (u instanceof Api.UpdatePhoneCall && u.phoneCall instanceof Api.PhoneCallRequested && cfg) {
      const who = await client.getEntity(u.phoneCall.adminId).catch(() => null);
      const pc = u.phoneCall; // всё, что нужно, чтобы ответить прямо из уведомления (push зашифрован ключами устройства)
      await push({ vg: 1, title: nameOf(who) || "VortexGram", body: pc.video ? "📹 Видеозвонок — нажми, чтобы ответить" : "📞 Звонок — нажми, чтобы ответить", chat: String(pc.adminId),
        call: { id: String(pc.id), accessHash: String(pc.accessHash), adminId: String(pc.adminId), gAHash: Buffer.from(pc.gAHash).toString("base64url"), video: !!pc.video, date: pc.date || Math.floor(Date.now() / 1000) } });
    }
  } catch (e) { log("ошибка:", e.message); }
}, new Raw({}));

(async () => {
  await client.connect();
  me = await client.getMe();
  log("подключено к Telegram");
  await loadCfg().catch((e) => log("ошибка настроек:", e.message));
  // сообщения, пришедшие в паузе между запусками (последние 3 минуты)
  try {
    const since = Date.now() / 1000 - 180;
    for (const d of await client.getDialogs({ limit: 40 })) {
      const m = d.message;
      if (d.unreadCount > 0 && m && !m.out && m.date > since) await onMessage(m, true);
    }
  } catch (e) { log("догоняю пропущенное: ошибка", e.message); }
  log("слушаю новые сообщения");
  const end = Date.now() + RUN_MS;
  while (Date.now() < end) {
    await sleep(60e3);
    // раз в минуту дёргаю сервер: Telegram продолжает слать обновления только «живым» сессиям
    try { await client.invoke(new Api.updates.GetState()); } catch (e) { log("проверка связи:", e.message); }
    // 🛡 раз в 5 минут: не запросил ли кто-то сброс облачного пароля (7 дней ожидания)
    if (++tick % 5 === 0) try {
      const pw = await client.invoke(new Api.account.GetPassword());
      if (pw.pendingResetDate && pw.pendingResetDate !== lastReset) {
        lastReset = pw.pendingResetDate;
        if (cfg?.guard?.strict) { await client.invoke(new Api.account.DeclinePasswordReset()); log("сторож: сброс пароля отменён"); if (cfg) await push({ vg: 1, title: "🛡 Сброс пароля отменён", body: "Кто-то запросил сброс облачного пароля Telegram — строгий режим отменил", chat: "777000" }); }
        else { log("сторож: запрошен сброс пароля"); if (cfg) await push({ vg: 1, title: "⚠️ Запрошен сброс облачного пароля", body: "Если это не ты — открой VortexGram → 🛡 Защита аккаунта", chat: "777000" }); }
      }
    } catch (e) { /* нет облачного пароля или нет связи */ }
  }
  log("плановый перезапуск, отправлено push:", sent);
  await client.disconnect().catch(() => {});
  process.exit(0);
})().catch((e) => { log("сбой:", e.message); process.exit(1); });
