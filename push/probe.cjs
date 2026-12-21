// Проверка: шлёт ли САМ Telegram web-push на наш адрес (без своего сервера-слушателя).
// ЛОГИ ПУБЛИЧНЫЕ: печатаются только размеры, заголовки шифрования и НАЗВАНИЯ полей — никаких текстов и имён.
const http = require("http");
const { spawn } = require("child_process");
const crypto = require("crypto");
const ece = require("http_ece");
const { TelegramClient, Api } = require("telegram");
const { StringSession } = require("telegram/sessions");
const RAW = (process.env.VG_PUSH || "").trim();
const C = JSON.parse(Buffer.from(RAW.slice(8), "base64url").toString("utf8"));
const WAIT_MIN = Number(process.env.WAIT_MIN || 25);
const DC_IP = { 1: "149.154.175.53", 2: "149.154.167.51", 3: "149.154.175.100", 4: "149.154.167.91", 5: "91.108.56.130" };
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ecdh = crypto.createECDH("prime256v1"); ecdh.generateKeys();
const auth = crypto.randomBytes(16);
let got = 0;
http.createServer((req, res) => {
  const ch = []; req.on("data", (d) => ch.push(d)); req.on("end", () => {
    const body = Buffer.concat(ch); got++;
    const h = req.headers;
    log(`📨 ЗАПРОС #${got}: ${req.method} bytes=${body.length} enc=${h["content-encoding"] || "-"} ttl=${h["ttl"] || "-"} urg=${h["urgency"] || "-"} auth=${(h["authorization"] || "").split(" ")[0] || "-"} cryptoKey=${!!h["crypto-key"]} encryption=${!!h["encryption"]}`);
    try {
      const enc = (h["content-encoding"] || "aes128gcm").toLowerCase();
      const p = { version: enc, privateKey: ecdh, authSecret: auth.toString("base64url") };
      if (enc === "aesgcm") { p.dh = /dh=([^;,]+)/.exec(h["crypto-key"] || "")?.[1]; p.salt = /salt=([^;,]+)/.exec(h["encryption"] || "")?.[1]; }
      const pt = ece.decrypt(body, p).toString("utf8");
      let j = null; try { j = JSON.parse(pt); } catch { /* */ }
      log("   ✅ расшифровано:", j ? "JSON, поля: " + Object.keys(j).join(",") + (j.custom ? " | custom: " + Object.keys(j.custom).join(",") : "") + " | loc_key=" + (j.loc_key || "-") : "не JSON, длина " + pt.length);
    } catch (e) { log("   ⚠️ не расшифровалось:", String(e.message).slice(0, 80)); }
    res.writeHead(201); res.end();
  });
}).listen(8080);
(async () => {
  const cf = spawn("./cloudflared", ["tunnel", "--no-autoupdate", "--url", "http://localhost:8080"]);
  const url = await new Promise((ok, bad) => {
    const t = setTimeout(() => bad(new Error("туннель не поднялся")), 60000);
    const on = (d) => { const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(String(d)); if (m) { clearTimeout(t); ok(m[0]); } };
    cf.stdout.on("data", on); cf.stderr.on("data", on);
  });
  log("туннель готов"); await sleep(8000);
  // как в listener.cjs: каждый раз свежая сессия из секрета + адрес дата-центра (save() после setDC теряет ключ)
  const mk = () => { const s2 = new StringSession(C.session); s2.setDC(s2.dcId, DC_IP[s2.dcId] || DC_IP[2], 443); return new TelegramClient(s2, Number(C.apiId), C.apiHash, { connectionRetries: 5, deviceModel: "VortexGram Push-сервер", systemVersion: "Linux", appVersion: "1.0" }); };
  let c = mk(); c.setLogLevel("error"); await c.connect();
  const token = JSON.stringify({ endpoint: url + "/tg/probe", keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth: auth.toString("base64url") } });
  const r = await c.invoke(new Api.account.RegisterDevice({ tokenType: 10, token, appSandbox: false, secret: Buffer.alloc(0), otherUids: [], noMuted: false }));
  log("регистрация устройства в Telegram:", r === true || r?.className === "BoolTrue" ? "принята" : String(r));
  await c.invoke(new Api.account.UpdateStatus({ offline: true })).catch(() => {});
  await c.disconnect();
  log(`жду уведомления ${WAIT_MIN} мин…`);
  for (let i = 0; i < WAIT_MIN; i++) { await sleep(60000); if (i % 5 === 4) log(`прошло ${i + 1} мин, запросов от Telegram: ${got}`); }
  c = mk(); c.setLogLevel("error"); await c.connect();
  await c.invoke(new Api.account.UnregisterDevice({ tokenType: 10, token, otherUids: [] })).catch((e) => log("отмена регистрации:", e.message));
  await c.disconnect();
  log(`ИТОГ: запросов от Telegram — ${got}. ${got ? "✅ Telegram сам шлёт web-push на наш адрес" : "❌ Telegram ничего не прислал"}`);
  cf.kill(); process.exit(0);
})().catch((e) => { log("ошибка:", e.message); process.exit(1); });
