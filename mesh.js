// VortexGram — «📡 Рядом»: переписка БЕЗ интернета (своя mesh-сеть поверх локального Wi-Fi).
//
// Как устроено:
//  • Связь: WebRTC DataChannel (DTLS 1.2+, SCTP) напрямую между устройствами в одной Wi-Fi сети или на точке
//    доступа с телефона — роутеру интернет не нужен, серверов нет (iceServers пустые, только локальные адреса).
//  • Знакомство: устройства показывают друг другу QR (или код текстом). В QR — отпечаток DTLS-сертификата, поэтому
//    подменить связь посередине нельзя: кого отсканировал, с тем и соединился.
//  • Сеть: каждое сообщение пересылается дальше по цепочке (до 7 прыжков), с защитой от повторов и «штормов».
//    Телефон, который был «в другой комнате», получит пропущенное при следующем подключении (хранение 24 ч).
//  • Подлинность: каждый пакет подписан ECDSA P-256 ключом отправителя, ID = хеш ключа — подделать автора нельзя.
//  • Личные сообщения: сквозное шифрование ECDH P-256 (одноразовый ключ) + HKDF + AES-256-GCM.
//    Промежуточные устройства пересылают, но прочитать не могут.
//  • Анти-спам: лимит сообщений с одного ключа в минуту, проверка времени, размера и подписи до пересылки.
//  • Хранение: история на устройстве в IndexedDB, зашифрована ключом сейфа, если стоит пароль VortexGram.
import { decodeQR } from "./qrscan.js?v=5.39.2";

const te = new TextEncoder(), td = new TextDecoder();
const b64u = (b) => { const u = b instanceof Uint8Array ? b : new Uint8Array(b); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const rid = (n = 12) => b64u(crypto.getRandomValues(new Uint8Array(n)));
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const now = () => Date.now();
const TTL = 7, MAX_TEXT = 2000, MAX_PACKET = 24000, KEEP_MS = 24 * 3600e3;
const LIMITS = { pub: 6, dm: 30, ann: 6, ack: 60 }; // пакетов в минуту с одного ключа

let API = null, ME = null, DB = null;
const LINKS = new Set();            // открытые соединения {pc, dc, peer, open}
const PEERS = new Map();            // id → {id, name, sp, ep, last, hops}
const SEEN = new Map();             // mid → время (защита от повторов)
const STORE = new Map();            // mid → пакет (храню 24 ч для тех, кто подключится позже)
const RATE = new Map();             // from|type → [время…]
const KEYCACHE = new Map();         // sp → CryptoKey
let MSGS = [];                      // мои сообщения: {mid, conv, from, name, text, ts, out, st}
let VIEW = "home", CONV = "pub", annTimer = 0;

// ---------- хранилище ----------
function db() { return DB || (DB = new Promise((ok, no) => { const q = indexedDB.open("vg-mesh", 1); q.onupgradeneeded = () => { const d = q.result; d.createObjectStore("kv"); d.createObjectStore("msg", { keyPath: "mid" }); d.createObjectStore("pk", { keyPath: "mid" }); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); })); }
async function tx(store, mode, fn) { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(store, mode), r = fn(t.objectStore(store)); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); }); }
const kvGet = (k) => tx("kv", "readonly", (s) => s.get(k));
const kvPut = (k, v) => tx("kv", "readwrite", (s) => s.put(v, k));

async function identity() {
  let me = await kvGet("me");
  if (!me) {
    const sk = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
    const ek = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
    const sp = b64u(await crypto.subtle.exportKey("raw", sk.publicKey)), ep = b64u(await crypto.subtle.exportKey("raw", ek.publicKey));
    me = { sk: sk.privateKey, ek: ek.privateKey, sp, ep, id: await idOf(sp), name: (API.myName || "Я").slice(0, 32) };
    await kvPut("me", me);
  }
  return me;
}
async function idOf(sp) { return b64u(await crypto.subtle.digest("SHA-256", unb64u(sp))).slice(0, 16); }
const safety = (sp) => crypto.subtle.digest("SHA-256", te.encode("vgmesh-safety|" + sp)).then((h) => Array.from(new Uint8Array(h).slice(0, 6), (b) => String(b % 100).padStart(2, "0")).join(" "));

async function loadAll() {
  const rows = (await tx("msg", "readonly", (s) => s.getAll()).catch(() => [])) || [];
  MSGS = [];
  for (const r of rows) { const v = await API.open(r).catch(() => null); if (v) MSGS.push(v); }
  MSGS.sort((a, b) => a.ts - b.ts);
  const pks = (await tx("pk", "readonly", (s) => s.getAll()).catch(() => [])) || [];
  for (const p of pks) { if (now() - p.ts < KEEP_MS) { STORE.set(p.mid, p); SEEN.set(p.mid, p.ts); if (p.t === "ann") notePeer(p, TTL - p.ttl + 1); } else tx("pk", "readwrite", (s) => s.delete(p.mid)).catch(() => {}); }
  const ps = (await kvGet("peers")) || [];
  for (const p of ps) if (!PEERS.has(p.id)) PEERS.set(p.id, p);
}
async function saveMsg(m) { MSGS.push(m); const rec = await API.seal(m); await tx("msg", "readwrite", (s) => s.put(rec)).catch(() => {}); }
async function updMsg(m) { const rec = await API.seal(m); await tx("msg", "readwrite", (s) => s.put(rec)).catch(() => {}); }
let peersSaveT = 0;
function savePeersSoon() { clearTimeout(peersSaveT); peersSaveT = setTimeout(() => kvPut("peers", [...PEERS.values()].map(({ id, name, sp, ep, last }) => ({ id, name, sp, ep, last }))).catch(() => {}), 1500); }

// ---------- подписи и шифрование ----------
function canon(p) { const o = {}; for (const k of Object.keys(p).sort()) if (k !== "ttl" && k !== "sig") o[k] = p[k]; return te.encode(JSON.stringify(o)); }
async function sign(p) { p.sig = b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, ME.sk, canon(p))); return p; }
async function verify(p) {
  try {
    if ((await idOf(p.sp)) !== p.from) return false;
    let k = KEYCACHE.get(p.sp);
    if (!k) { k = await crypto.subtle.importKey("raw", unb64u(p.sp), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]); if (KEYCACHE.size > 500) KEYCACHE.clear(); KEYCACHE.set(p.sp, k); }
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, unb64u(p.sig), canon(p));
  } catch { return false; }
}
async function dmKey(bits, mid) {
  const base = await crypto.subtle.importKey("raw", bits, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: te.encode(mid), info: te.encode("vgmesh-dm-v1") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function sealDm(peer, mid, obj) {
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const rpub = await crypto.subtle.importKey("raw", unb64u(peer.ep), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const key = await dmKey(await crypto.subtle.deriveBits({ name: "ECDH", public: rpub }, eph.privateKey, 256), mid);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: te.encode(mid + "|" + peer.id) }, key, te.encode(JSON.stringify(obj)));
  return { eph: b64u(await crypto.subtle.exportKey("raw", eph.publicKey)), iv: b64u(iv), ct: b64u(ct) };
}
async function openDm(p) {
  const epub = await crypto.subtle.importKey("raw", unb64u(p.eph), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const key = await dmKey(await crypto.subtle.deriveBits({ name: "ECDH", public: epub }, ME.ek, 256), p.mid);
  return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(p.iv), additionalData: te.encode(p.mid + "|" + ME.id) }, key, unb64u(p.ct))));
}

// ---------- пакеты: проверка, обработка, пересылка ----------
function rateOk(p) {
  const k = p.from + "|" + p.t, arr = (RATE.get(k) || []).filter((t) => now() - t < 60e3);
  if (arr.length >= (LIMITS[p.t] || 10)) return false;
  arr.push(now()); RATE.set(k, arr); return true;
}
function sane(p) {
  if (!p || typeof p !== "object") return false;
  const types = { ann: 1, pub: 1, dm: 1, ack: 1 };
  if (!types[p.t] || typeof p.mid !== "string" || p.mid.length > 32 || typeof p.from !== "string" || typeof p.sp !== "string" || typeof p.sig !== "string") return false;
  if (!Number.isInteger(p.ttl) || p.ttl < 1 || p.ttl > TTL || !Number.isFinite(p.ts)) return false;
  if (p.ts > now() + 5 * 60e3 || p.ts < now() - KEEP_MS) return false;
  if (p.t === "pub" && (typeof p.text !== "string" || p.text.length > MAX_TEXT)) return false;
  if ((p.t === "ann" || p.t === "pub") && typeof p.name !== "string") return false;
  if (p.t === "dm" && (typeof p.to !== "string" || typeof p.ct !== "string" || p.ct.length > MAX_TEXT * 3)) return false;
  return true;
}
function notePeer(p, hops) {
  if (p.from === ME?.id) return;
  const old = PEERS.get(p.from);
  if (old && old.sp !== p.sp) return; // ключ не совпал с известным — игнорирую (подмена)
  PEERS.set(p.from, { id: p.from, name: String(p.name || old?.name || "?").slice(0, 32), sp: p.sp, ep: p.ep || old?.ep, last: Math.max(p.ts, old?.last || 0), hops: Math.min(hops, old?.hops ?? 99) });
  savePeersSoon();
}
async function onPacket(p, link) {
  if (!sane(p) || SEEN.has(p.mid)) return;
  if (!(await verify(p))) { if (link) { link.bad = (link.bad || 0) + 1; if (link.bad > 20) closeLink(link); } return; }
  if (!rateOk(p)) return;
  SEEN.set(p.mid, now());
  if (SEEN.size > 8000) { const old = [...SEEN.keys()].slice(0, 2000); old.forEach((k) => SEEN.delete(k)); }
  if (p.t !== "ack") { STORE.set(p.mid, p); tx("pk", "readwrite", (s) => s.put(p)).catch(() => {}); }
  const hops = TTL - p.ttl + 1;
  if (link && !link.peer && hops === 1 && p.t === "ann") { link.peer = p.from; } // кто на том конце провода
  if (p.t === "ann") notePeer(p, hops);
  if (p.t === "pub") { notePeer(p, hops); await saveMsg({ mid: p.mid, conv: "pub", from: p.from, name: p.name, text: p.text, ts: p.ts, out: false, hops }); render(); ping(); }
  if (p.t === "dm" && p.to === ME.id) {
    try {
      const body = await openDm(p);
      await saveMsg({ mid: p.mid, conv: p.from, from: p.from, name: PEERS.get(p.from)?.name || body.name || "?", text: String(body.text || "").slice(0, MAX_TEXT), ts: p.ts, out: false, hops });
      send(await sign({ t: "ack", mid: rid(), from: ME.id, sp: ME.sp, to: p.from, ref: p.mid, ts: now(), ttl: TTL }));
      render(); ping();
    } catch { /* не мне или испорчено */ }
    return; // адресовано мне — дальше не пересылаю
  }
  if (p.t === "ack" && p.to === ME.id) { const m = MSGS.find((x) => x.mid === p.ref); if (m && m.st !== "ok") { m.st = "ok"; updMsg(m); render(); } return; }
  if (p.ttl > 1) relay({ ...p, ttl: p.ttl - 1 }, link);
}
function relay(p, except) { const s = JSON.stringify(p); for (const l of LINKS) if (l !== except && l.open) try { l.dc.send(s); } catch { /* */ } }
function send(p) { SEEN.set(p.mid, now()); if (p.t !== "ack") { STORE.set(p.mid, p); tx("pk", "readwrite", (s) => s.put(p)).catch(() => {}); } relay(p, null); }
async function announce() { if (!ME) return; send(await sign({ t: "ann", mid: rid(), from: ME.id, sp: ME.sp, ep: ME.ep, name: ME.name, ts: now(), ttl: TTL })); }

// ---------- соединения ----------
function attach(link) {
  const dc = link.dc;
  dc.onopen = async () => {
    link.open = true; LINKS.add(link); API.toast("📡 Устройство подключено", 2500);
    for (const m of MSGS) if (m.out && m.st === "wait") { m.st = "net"; updMsg(m); } // ждавшие связи — уходят через синхронизацию
    await announce();
    // синхронизация: говорю, что у меня есть — пусть попросит недостающее
    try { dc.send(JSON.stringify({ c: "inv", mids: [...STORE.keys()].slice(-400) })); } catch { /* */ }
    render();
  };
  dc.onmessage = async (e) => {
    if (typeof e.data !== "string" || e.data.length > MAX_PACKET) return;
    let p; try { p = JSON.parse(e.data); } catch { return; }
    if (p.c === "inv" && Array.isArray(p.mids)) { const want = [...STORE.keys()].filter((m) => !p.mids.includes(m)); for (const m of want.slice(-400)) { const q = STORE.get(m); if (q && q.ttl > 1) try { dc.send(JSON.stringify({ ...q, ttl: Math.max(1, q.ttl - 1) })); } catch { /* */ } } return; }
    if (p.c === "ping") return;
    if (p.c) return;
    onPacket(p, link);
  };
  dc.onclose = () => closeLink(link);
  link.pc.onconnectionstatechange = () => { if (["failed", "closed"].includes(link.pc.connectionState)) closeLink(link); };
  link.keep = setInterval(() => { try { if (dc.readyState === "open") dc.send('{"c":"ping"}'); } catch { /* */ } }, 15000);
}
function closeLink(link) {
  if (link.closed) return; link.closed = true; clearInterval(link.keep);
  try { link.dc.close(); } catch { /* */ } try { link.pc.close(); } catch { /* */ }
  if (LINKS.delete(link)) { API.toast("📡 Устройство отключилось", 2500); render(); }
}
const newPC = () => new RTCPeerConnection({ iceServers: [] }); // только локальная сеть, никаких внешних серверов
// Браузеры прячут адрес устройства в сети под временным именем «xxx.local», пока у страницы нет доступа к камере
// или микрофону. На точке доступа с телефона и во многих Wi-Fi такие имена НЕ находятся — устройства не видят друг друга.
// Поэтому пока узнаю свой адрес, держу камеру (она нужна для QR) или, если её нет, на пару секунд беру микрофон.
async function unlockAddr(have) {
  if (have && have.getTracks().some((t) => t.readyState === "live")) return { stream: have, own: false };
  for (const c of [{ video: { facingMode: "environment" } }, { audio: true }]) {
    try { const st = await navigator.mediaDevices?.getUserMedia(c); if (st) return { stream: st, own: true }; } catch { /* нет доступа — пробую дальше */ }
  }
  return { stream: null, own: false };
}
const hidden = (code) => (code.split("|")[6] || "").split(",").every((c) => /\.local\b/i.test(c));
const HIDDEN_TXT = "Браузер не дал узнать адрес устройства в сети (нет доступа к камере и микрофону). На некоторых сетях из-за этого устройства не найдут друг друга.\n\nЕсли не подключится: разреши камеру или микрофон для VortexGram (Настройки → Safari/Chrome → Камера/Микрофон) и попробуй ещё раз.";
function waitIce(pc) {
  return new Promise((r) => {
    if (pc.iceGatheringState === "complete") return r();
    const t = setTimeout(r, 4000);
    pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); r(); } });
  });
}
// компактная запись соединения для QR: VGM1|роль|mid|ufrag|pwd|отпечаток|адреса|id
function compact(sdp, role) {
  const g = (re) => (sdp.match(re) || [])[1];
  const fp = g(/a=fingerprint:sha-256 ([0-9A-F:]+)/i), u = g(/a=ice-ufrag:(\S+)/), pw = g(/a=ice-pwd:(\S+)/), mid = g(/a=mid:(\S+)/) || "0";
  if (!fp || !u || !pw) throw new Error("нет данных соединения");
  const cands = [...sdp.matchAll(/a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gi)].map((m) => m[1] + " " + m[2]);
  const uniq = [...new Set(cands)].slice(0, 6);
  if (!uniq.length) throw new Error("нет локального адреса — подключитесь к Wi-Fi или точке доступа");
  return ["VGM1", role, mid, u, pw, b64u(Uint8Array.from(fp.split(":"), (h) => parseInt(h, 16))), uniq.join(","), ME.id].join("|");
}
function expand(code, setup) {
  const [tag, role, mid, u, pw, fpb, cands, id] = code.trim().split("|");
  if (tag !== "VGM1" || !u || !pw || !fpb || !cands) throw new Error("это не код VortexGram «Рядом»");
  const fp = Array.from(unb64u(fpb), (b) => b.toString(16).padStart(2, "0").toUpperCase()).join(":");
  const lines = ["v=0", "o=- " + Math.floor(Math.random() * 1e15) + " 2 IN IP4 127.0.0.1", "s=-", "t=0 0", "a=group:BUNDLE " + mid, "a=msid-semantic: WMS",
    "m=application 9 UDP/DTLS/SCTP webrtc-datachannel", "c=IN IP4 0.0.0.0", "a=ice-ufrag:" + u, "a=ice-pwd:" + pw, "a=ice-options:trickle",
    "a=fingerprint:sha-256 " + fp, "a=setup:" + setup, "a=mid:" + mid, "a=sctp-port:5000", "a=max-message-size:262144"];
  cands.split(",").forEach((c, i) => { const [addr, port] = c.split(" "); lines.push(`a=candidate:${i + 1} 1 udp ${2122260223 - i} ${addr} ${port} typ host generation 0`); });
  lines.push("a=end-of-candidates");
  return { sdp: lines.join("\r\n") + "\r\n", role, peerId: id };
}
function waitOpen(link, ms = 30000) {
  return new Promise((ok, no) => {
    if (link.open) return ok();
    const t = setTimeout(() => no(new Error("не соединилось за 30 с")), ms);
    const iv = setInterval(() => { if (link.open) { clearTimeout(t); clearInterval(iv); ok(); } if (link.closed) { clearTimeout(t); clearInterval(iv); no(new Error("соединение закрылось")); } }, 200);
  });
}
// A: показываю свой QR, потом сканирую ответ
async function pairShow() {
  const un = await unlockAddr(null); let cam = un.stream && un.stream.getVideoTracks().length ? un.stream : null;
  const pc = newPC(), link = { pc, dc: pc.createDataChannel("vgmesh", { ordered: true }), open: false };
  attach(link);
  await pc.setLocalDescription(await pc.createOffer()); await waitIce(pc);
  let code; try { code = compact(pc.localDescription.sdp, "o"); } catch (e) { un.stream?.getTracks().forEach((t) => t.stop()); pc.close(); return API.info("📡 Рядом", e.message); }
  if (!cam) un.stream?.getTracks().forEach((t) => t.stop()); // микрофон был нужен только чтобы узнать адрес
  window.__vgHidden = hidden(code);
  if (window.__vgHidden) API.toast("⚠️ Адрес устройства скрыт браузером — может не подключиться (разреши камеру или микрофон)", 6000);
  const ans = await showCode("1/2 · Покажи этот QR второму устройству", "На втором: «📡 Рядом» → «➕ Подключить» → «📷 Сканировать». Потом нажми «Дальше» и отсканируй его ответ.", code, true);
  if (!ans) { cam?.getTracks().forEach((t) => t.stop()); return closeLink(link); }
  const answer = ans === "scan" ? await scan("2/2 · Наведи камеру на QR второго устройства", cam) : ans;
  cam?.getTracks().forEach((t) => t.stop());
  if (!answer) return closeLink(link);
  try { const ex = expand(answer, "active"); if (ex.role !== "a") throw new Error("это QR-приглашение, а нужен ответ второго устройства"); await pc.setRemoteDescription({ type: "answer", sdp: ex.sdp }); API.toast("Соединяю…", 4000); await waitOpen(link); }
  catch (e) { closeLink(link); return API.info("📡 Не подключилось", e.message + "\n\nОба устройства должны быть в одной Wi-Fi сети (интернет не нужен) или одно раздаёт точку доступа, а второе к ней подключено." + (window.__vgHidden ? "\n\n" + HIDDEN_TXT : "")); }
}
// B: сканирую приглашение и показываю ответ
async function pairScan(pre) {
  let cam = null;
  if (!pre) { try { cam = await navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } } }); } catch { /* сканер сам скажет */ } }
  const offer = pre || (await scan("Наведи камеру на QR первого устройства", cam));
  const stopAll = (u) => { cam?.getTracks().forEach((t) => t.stop()); u?.own && u.stream?.getTracks().forEach((t) => t.stop()); };
  if (!offer) return stopAll();
  const un = await unlockAddr(cam);
  const pc = newPC(), link = { pc, dc: null, open: false };
  pc.ondatachannel = (e) => { link.dc = e.channel; attach(link); };
  try {
    const ex = expand(offer, "actpass"); if (ex.role !== "o") throw new Error("это ответ, а нужно QR-приглашение с первого устройства");
    await pc.setRemoteDescription({ type: "offer", sdp: ex.sdp });
    await pc.setLocalDescription(await pc.createAnswer()); await waitIce(pc);
    const code = compact(pc.localDescription.sdp, "a");
    stopAll(un); // адрес уже в ответе — камера/микрофон больше не нужны
    window.__vgHidden = hidden(code);
    if (window.__vgHidden) API.toast("⚠️ Адрес устройства скрыт браузером — может не подключиться (разреши камеру или микрофон)", 6000);
    showCode("2/2 · Покажи этот QR первому устройству", "Пусть первое устройство отсканирует его. Соединение произойдёт само.", code, false);
    await waitOpen(link, 120000);
    document.querySelector("#meshcode")?.remove();
  } catch (e) { stopAll(un); pc.close(); document.querySelector("#meshcode")?.remove(); API.info("📡 Не подключилось", e.message + "\n\nОба устройства должны быть в одной Wi-Fi сети (интернет не нужен) или одно раздаёт точку доступа, а второе к ней подключено." + (window.__vgHidden ? "\n\n" + HIDDEN_TXT : "")); }
}
// окно с QR и кодом текстом
function showCode(title, hint, code, needAnswer) {
  return new Promise((done) => {
    document.querySelector("#meshcode")?.remove();
    const o = document.createElement("div"); o.id = "meshcode"; o.className = "mesh-over";
    o.innerHTML = `<div class="mesh-card"><b>${esc(title)}</b><div class="mesh-qr"></div><p class="mesh-dim">${esc(hint)}</p>
      <div class="mesh-row"><button id="mcopy">📋 Код текстом</button>${needAnswer ? '<button class="mesh-main" id="mnext">📷 Дальше: сканировать ответ</button><button id="mpaste">⌨️ Вставить ответ кодом</button>' : ""}<button id="mclose">Закрыть</button></div></div>`;
    document.body.append(o);
    o.querySelector(".mesh-qr").append(API.qr(code));
    o.querySelector("#mcopy").onclick = async (e) => { try { await navigator.clipboard.writeText(code); e.target.textContent = "✅ Скопировано"; } catch { await API.ask("Код", "Скопируй:", code); } };
    o.querySelector("#mclose").onclick = () => { o.remove(); done(null); };
    o.querySelector("#mnext")?.addEventListener("click", () => { o.remove(); done("scan"); });
    o.querySelector("#mpaste")?.addEventListener("click", async () => { const v = await API.ask("Ответ", "Вставь код второго устройства (начинается с VGM1|a|):"); if (v) { o.remove(); done(v.trim()); } });
  });
}
// сканер QR (камера → кадры → qrscan.js)
function scan(title, stream0 = null) {
  return new Promise(async (done) => {
    const o = document.createElement("div"); o.className = "mesh-over"; o.id = "meshscan";
    o.innerHTML = `<div class="mesh-card"><b>${esc(title)}</b><video playsinline muted autoplay class="mesh-video"></video><p class="mesh-dim" id="msst">Ищу QR…</p>
      <div class="mesh-row"><button id="mstxt">⌨️ Ввести код текстом</button><button id="msx">Отмена</button></div></div>`;
    document.body.append(o);
    let stream = stream0, stop = false;
    const fin = (v) => { stop = true; if (!stream0) stream?.getTracks().forEach((t) => t.stop()); o.remove(); done(v); };
    o.querySelector("#msx").onclick = () => fin(null);
    o.querySelector("#mstxt").onclick = async () => { const v = await API.ask("Код", "Вставь код (начинается с VGM1|):"); if (v) fin(v.trim()); };
    try { stream = stream || (await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } } })); }
    catch { o.querySelector("#msst").textContent = "Камера недоступна — введи код текстом."; return; }
    const v = o.querySelector("video"); v.srcObject = stream; await v.play().catch(() => {});
    const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
    const tick = () => {
      if (stop) return;
      if (v.videoWidth) {
        const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight)); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        g.drawImage(v, 0, 0, c.width, c.height);
        let r = null; try { r = decodeQR(g.getImageData(0, 0, c.width, c.height)); } catch { /* следующий кадр */ }
        if (r && r.startsWith("VGM1|")) { navigator.vibrate?.(60); return fin(r); }
      }
      setTimeout(tick, 120);
    };
    tick();
  });
}

// ---------- отправка ----------
async function sendPub(text) {
  text = text.trim().slice(0, MAX_TEXT); if (!text) return;
  const p = await sign({ t: "pub", mid: rid(), from: ME.id, sp: ME.sp, name: ME.name, text, ts: now(), ttl: TTL });
  if (!rateOk(p)) return API.toast("Не чаще 6 сообщений в минуту в «Эфир»");
  send(p); await saveMsg({ mid: p.mid, conv: "pub", from: ME.id, name: ME.name, text, ts: p.ts, out: true, st: LINKS.size ? "net" : "wait" }); render();
}
async function sendDm(peer, text) {
  text = text.trim().slice(0, MAX_TEXT); if (!text) return;
  if (!peer.ep) return API.toast("Нет ключа этого человека — дождись, пока он появится в сети");
  const mid = rid(), env = await sealDm(peer, mid, { text, name: ME.name });
  const p = await sign({ t: "dm", mid, from: ME.id, sp: ME.sp, to: peer.id, ts: now(), ttl: TTL, ...env });
  send(p); await saveMsg({ mid, conv: peer.id, from: ME.id, name: ME.name, text, ts: p.ts, out: true, st: LINKS.size ? "net" : "wait" }); render();
}
// неотправленные (не было связи) — уходят при первом подключении через синхронизацию inv

// ---------- интерфейс ----------
const CSS = `
#mesh{position:fixed;inset:0;z-index:38;overflow-y:auto;background:var(--bg);color:var(--fg);padding:max(.8em,env(safe-area-inset-top)) max(1em,env(safe-area-inset-left)) 1em;display:flex;flex-direction:column}
body:has(#lock:not(.hidden)) #mesh, body:has(#lock:not(.hidden)) .mesh-over{display:none}
#mesh .mtop{display:flex;align-items:center;justify-content:space-between;gap:.5em}
#mesh .mtop b{font-size:1.25em}
#mesh .mtabs{display:flex;gap:.4em;margin:.6em 0;flex-wrap:wrap}
#mesh .mtabs button,.mesh-row button{background:#ffffff12;border-radius:12px;padding:.55em .9em}
#mesh .mtabs button.on,.mesh-main{background:var(--acc)!important;color:#fff}
#mesh .mstat{font-size:.85em;color:var(--dim)}
#mesh .mlist{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:.35em;padding:.4em 0;min-height:30vh}
#mesh .mmsg{max-width:80%;padding:.5em .8em;border-radius:16px;background:var(--in, #ffffff14);align-self:flex-start;word-wrap:break-word}
#mesh .mmsg.out{align-self:flex-end;background:var(--out, var(--acc));color:#fff}
#mesh .mmsg small{display:block;opacity:.7;font-size:.72em;margin-top:.15em}
#mesh .mmsg .who{font-weight:700;font-size:.8em;opacity:.85}
#mesh .mbar{display:flex;gap:.4em;padding-bottom:env(safe-area-inset-bottom)}
#mesh .mbar textarea{flex:1;min-height:2.6em;max-height:8em;border-radius:14px;background:var(--side);color:var(--fg);border:1px solid var(--border);padding:.6em;font:inherit;resize:none}
#mesh .mbar button{background:var(--acc);color:#fff;border-radius:50%;width:2.8em;height:2.8em}
#mesh .mpeer{display:flex;justify-content:space-between;align-items:center;padding:.7em .8em;border-radius:14px;background:var(--side);border:1px solid var(--border)}
#mesh .mcard{background:var(--side);border:1px solid var(--border);border-radius:16px;padding:.8em 1em;margin:.4em 0}
.mesh-over{position:fixed;inset:0;z-index:39;background:#000c;display:grid;place-items:center;padding:1em}
.mesh-card{background:var(--side);color:var(--fg);border-radius:18px;padding:1em;max-width:30em;width:100%;text-align:center}
.mesh-qr canvas{width:min(78vw,360px);height:auto;image-rendering:pixelated;background:#fff;padding:10px;border-radius:12px;margin:.6em auto;display:block}
.mesh-video{width:100%;max-height:55vh;border-radius:12px;background:#000;margin:.6em 0;object-fit:cover}
.mesh-dim{color:var(--dim);font-size:.9em}
.mesh-row{display:flex;gap:.4em;flex-wrap:wrap;justify-content:center;margin-top:.5em}
`;
let pingT = 0;
function ping() { clearTimeout(pingT); pingT = setTimeout(() => navigator.vibrate?.(30), 50); }
export async function openMesh(api) {
  API = api;
  if (!document.getElementById("meshcss")) { const s = document.createElement("style"); s.id = "meshcss"; s.textContent = CSS; document.head.append(s); }
  if (!ME) { ME = await identity(); await loadAll(); }
  document.getElementById("mesh")?.remove();
  const o = document.createElement("div"); o.id = "mesh"; document.body.append(o);
  clearInterval(annTimer); annTimer = setInterval(() => { if (LINKS.size) announce(); }, 60e3);
  VIEW = "home"; render();
}
function statLine() { const online = [...PEERS.values()].filter((p) => now() - p.last < 3 * 60e3); return (LINKS.size ? `🔵 Напрямую: ${LINKS.size} · в сети видно: ${online.length}` : "⚪️ Ни с кем не соединено — нажми «➕ Подключить»") + " · без интернета, со сквозным шифрованием"; }
function fmtT(ts) { const d = new Date(ts); return d.toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" }); }
function msgHtml(m) { return `<div class="mmsg${m.out ? " out" : ""}">${!m.out && CONV === "pub" ? `<div class="who">${esc(m.name)}</div>` : ""}${esc(m.text).replace(/\n/g, "<br>")}<small>${fmtT(m.ts)}${m.out ? (m.st === "ok" ? " · ✓✓ доставлено" : m.st === "wait" ? " · 🕓 ждёт связи" : " · ✓ в сети") : m.hops > 1 ? ` · через ${m.hops - 1}` : ""}</small></div>`; }
function render() {
  const o = document.getElementById("mesh"); if (!o) return;
  const l0 = o.querySelector("#mlist");
  if (VIEW === "chat" && l0 && l0.dataset.conv === CONV && document.activeElement === o.querySelector("#mtxt")) { // идёт набор — обновляю только ленту
    const list = MSGS.filter((m) => m.conv === CONV).slice(-300), stick = l0.scrollHeight - l0.scrollTop - l0.clientHeight < 80;
    l0.innerHTML = list.map(msgHtml).join("") || '<p class="mesh-dim">Сообщений пока нет.</p>'; if (stick) l0.scrollTop = l0.scrollHeight;
    const st = o.querySelector(".mstat"); if (st) st.textContent = statLine(); return;
  }
  const head = `<div class="mtop"><b>📡 Рядом</b><button id="mx" class="mesh-row" style="background:#ffffff12;border-radius:50%;width:2.2em;height:2.2em">✕</button></div>
    <div class="mstat">${statLine()}</div>
    <div class="mtabs"><button data-v="home" class="${VIEW === "home" ? "on" : ""}">🏠 Главная</button><button data-v="pub" class="${VIEW === "chat" && CONV === "pub" ? "on" : ""}">📢 Эфир</button><button data-v="people" class="${VIEW === "people" ? "on" : ""}">👥 Люди (${PEERS.size})</button><button id="madd" class="mesh-main">➕ Подключить</button></div>`;
  let body = "";
  if (VIEW === "home") {
    body = `<div class="mcard"><b>Как это работает</b><p class="mesh-dim">Переписка без интернета: устройства соединяются напрямую через общую Wi-Fi сеть (роутеру интернет не нужен) или точку доступа с телефона. Сообщения передаются по цепочке — до 7 устройств подряд, и доходят даже тем, кто подключится позже (в течение суток).</p>
      <p class="mesh-dim">🔐 Личные сообщения зашифрованы так, что передающие телефоны не могут их прочитать. Каждое сообщение подписано — подделать автора нельзя.</p></div>
      <div class="mcard"><b>1. Подключить устройство</b><p class="mesh-dim">На одном: «➕ Подключить» → «Показать QR». На другом: «➕ Подключить» → «Сканировать». Потом первое сканирует ответ — готово.</p></div>
      <div class="mcard"><b>Я в сети</b><p class="mesh-dim">Имя: <b>${esc(ME.name)}</b> <button id="mname" style="background:#ffffff12;border-radius:10px;padding:.2em .6em">✏️</button><br>Код безопасности: <b id="msafe">…</b><br><small>Сверь его лично с собеседником — если совпадает, никто не подменил ключ.</small></p></div>
      <div class="mcard mesh-dim">⚠️ Пока VortexGram открыт — связь есть. Если свернуть приложение надолго, iPhone/iPad разрывает соединение — тогда подключитесь ещё раз (сообщения не пропадут).</div>`;
  } else if (VIEW === "people") {
    const list = [...PEERS.values()].sort((a, b) => b.last - a.last);
    body = list.length ? list.map((p) => `<div class="mpeer" data-p="${esc(p.id)}"><div><b>${esc(p.name)}</b><br><small class="mesh-dim">${now() - p.last < 3 * 60e3 ? "🟢 в сети" : "был " + fmtT(p.last)}${p.hops === 1 ? " · напрямую" : p.hops < 99 ? ` · через ${p.hops - 1}` : ""}</small></div><span>💬</span></div>`).join("") : `<p class="mesh-dim">Пока никого. Подключи хотя бы одно устройство.</p>`;
  } else {
    const peer = CONV === "pub" ? null : PEERS.get(CONV);
    const list = MSGS.filter((m) => m.conv === CONV).slice(-300);
    body = `<div class="mesh-dim" style="margin-bottom:.3em">${peer ? `🔐 Личный чат с <b>${esc(peer.name)}</b> — сквозное шифрование. <button id="mpsafe" style="background:#ffffff12;border-radius:10px;padding:.15em .5em">код безопасности</button>` : "📢 Эфир — видят все в сети «Рядом» (подписано, но не зашифровано)"}</div>
      <div class="mlist" id="mlist" data-conv="${esc(CONV)}">${list.map(msgHtml).join("") || '<p class="mesh-dim">Сообщений пока нет.</p>'}</div>
      <div class="mbar"><textarea id="mtxt" placeholder="${peer ? "Личное сообщение…" : "Сообщение в эфир…"}" maxlength="${MAX_TEXT}"></textarea><button id="msend" aria-label="Отправить">➤</button></div>`;
  }
  const keep = o.querySelector("#mtxt")?.value || "";
  o.innerHTML = head + body;
  const $ = (s) => o.querySelector(s);
  $("#mx").onclick = () => { o.remove(); API.onClose?.(); };
  o.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { if (b.dataset.v === "pub") { VIEW = "chat"; CONV = "pub"; } else VIEW = b.dataset.v; render(); }));
  $("#madd").onclick = async () => { const r = await API.modal("➕ Подключить устройство", "Кто начинает — нажимает «Показать QR», второй — «Сканировать».", [["Отмена", null], ["📷 Сканировать", "scan"], ["🔳 Показать QR", "show"]]); if (r === "show") pairShow(); if (r === "scan") pairScan(); };
  if (VIEW === "home") {
    safety(ME.sp).then((s) => { const e = $("#msafe"); if (e) e.textContent = s; });
    $("#mname").onclick = async () => { const n = (await API.ask("Имя в сети «Рядом»", "Как тебя увидят другие:", ME.name))?.trim(); if (n) { ME.name = n.slice(0, 32); await kvPut("me", ME); announce(); render(); } };
  }
  o.querySelectorAll("[data-p]").forEach((d) => (d.onclick = () => { VIEW = "chat"; CONV = d.dataset.p; render(); }));
  if (VIEW === "chat") {
    const t = $("#mtxt"); t.value = keep;
    const go = async () => { const v = t.value; t.value = ""; if (CONV === "pub") await sendPub(v); else { const p = PEERS.get(CONV); if (p) await sendDm(p, v); } };
    $("#msend").onclick = go;
    t.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !matchMedia("(pointer:coarse)").matches) { e.preventDefault(); go(); } };
    const l = $("#mlist"); l.scrollTop = l.scrollHeight;
    $("#mpsafe")?.addEventListener("click", async () => { const p = PEERS.get(CONV); API.info("🔐 Код безопасности", `${p.name}: ${await safety(p.sp)}\nТы: ${await safety(ME.sp)}\n\nПопроси собеседника открыть этот экран у себя: если коды совпадают — переписку никто не подменил.`); });
  }
}
// для тестов
export const _t = { compact, expand, LINKS, PEERS, MSGS: () => MSGS, sendPub, sendDm, pairScan, attach, newPC, waitIce, get ME() { return ME; } };
