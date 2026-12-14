// Проверка в настоящем браузере: собранная библиотека грузится и реально соединяется с Telegram.
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const srv = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": p.endsWith(".js") ? "text/javascript" : "text/html" });
  fs.createReadStream(p).pipe(res);
}).listen(8099);

const b = await chromium.launch();
const pg = await b.newPage();
pg.on("console", (m) => console.log("[page]", m.text()));
await pg.goto("http://localhost:8099/build/blank.html");
const out = await pg.evaluate(async () => {
  const TG = await import("/vendor/telegram.js");
  const q = TG.qrcode(0, "M"); q.addData("tg://login?token=test"); q.make();
  const client = new TG.TelegramClient(new TG.sessions.StringSession(""), 12345, "0123456789abcdef0123456789abcdef",
    { connectionRetries: 1, useWSS: true, networkSocket: TG.extensions.PromisedWebSockets });
  await client.connect();
  let reply = "";
  try { await client.invoke(new TG.Api.help.GetNearestDc()); reply = "ok"; } catch (e) { reply = String(e.errorMessage || e.message); }
  const f = new TG.CustomFile("a.txt", 3, "", TG.Buffer.from([1, 2, 3]));
  const ev = new TG.events.NewMessage({}) && new TG.events.Raw({}) ? "ok" : "no";
  const r = { qr: q.getModuleCount(), connected: client.connected, reply, events: ev, file: f.size === 3 && TG.Buffer.isBuffer(f.buffer) };
  await client.disconnect();
  return r;
});
console.log("RESULT", JSON.stringify(out));
await b.close(); srv.close();
// API_ID_INVALID = запрос дошёл до Telegram и вернулся ответ (ключи тестовые) — значит всё работает
if (!out.connected || out.events !== "ok" || !out.file || !(out.reply === "ok" || /API_ID/.test(out.reply))) { console.error("TEST FAILED"); process.exit(1); }
console.log("TEST PASSED");
