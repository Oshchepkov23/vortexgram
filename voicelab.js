// VortexGram — «🎙 Голосовой профиль»: запись разных голосов, глубокий анализ, отчёт, текст для ИИ, JSON.
// Все вычисления на устройстве (voicedsp.js). Звук не сохраняется — только цифры (зашифрованы, если есть пароль VortexGram).
import { analyzeVoice, note, TARGETS, recommend, aiPrompt, resample, yinTrack } from "./voicedsp.js?v=5.20.1";

const KINDS = [["normal", "🗣 Обычный"], ["chest", "🫁 Грудной"], ["head", "🙂 Головной"], ["falsetto", "🎶 Фальцет"], ["whisper", "🤫 Шёпот"], ["velvet", "🧸 Бархатный"], ["low", "⬇️ Низкий"], ["high", "⬆️ Высокий"], ["loud", "📢 Громкий / сцена"], ["fry", "🪵 Штробас (фрай)"], ["custom", "✏️ Свой…"]];
const PHASES = [
  { k: "noise", sec: 1.5, t: "🤫 Тишина — замри на секунду", s: "меряю шум комнаты" },
  { k: "phrase", sec: 8, t: "🗣 Скажи этим голосом:", s: "«Съешь же ещё этих мягких французских булок, да выпей чаю. Раз, два, три, четыре, пять.»" },
  { k: "vowel", sec: 5, t: "🅰️ Тяни ровно «а-а-а-а»", s: "одной нотой, как можно ровнее" },
  { k: "glide", sec: 7, t: "🎢 Скользни голосом от самого низа до самого верха и обратно", s: "«у-у-у» как сирена, без напряжения" },
];
const NORMS = { jitter: 1.04, shimmer: 3.81, hnr: 20 }; // ориентиры MDVP / Praat для здорового голоса

let API = null, DB = null;
function db() { return DB || (DB = new Promise((ok, no) => { const q = indexedDB.open("vg-voice", 1); q.onupgradeneeded = () => q.result.createObjectStore("t", { keyPath: "id" }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); })); }
async function tx(mode, fn) { const d = await db(); return new Promise((ok, no) => { const t = d.transaction("t", mode), st = t.objectStore("t"), r = fn(st); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); }); }
async function putTake(t) { const rec = await API.seal(t); await tx("readwrite", (s) => s.put(rec)); }
async function allTakes() { const rows = await tx("readonly", (s) => s.getAll()) || []; const out = []; for (const r of rows) { const v = await API.open(r); if (v) out.push(v); } return out.sort((a, b) => a.date - b.date); }
async function delTake(id) { await tx("readwrite", (s) => s.delete(id)); }

const CSS = `
#vlab{position:fixed;inset:0;z-index:38;overflow-y:auto;background:radial-gradient(1200px 600px at 70% -10%,#3b1d6e55,transparent),var(--bg);color:var(--fg);padding:1em max(1em,env(safe-area-inset-left)) 3em}
#vlab .vw{max-width:52em;margin:0 auto}
body:has(#lock:not(.hidden)) #vlab{display:none}
#vlab .vtop{display:flex;justify-content:space-between;align-items:center;font-size:1.3em;margin-bottom:.6em}
#vlab .vtop button{background:#ffffff14;border-radius:50%;width:2.2em;height:2.2em;font-size:.9em}
#vlab .vcard{background:var(--side);border:1px solid var(--border);border-radius:16px;padding:.9em 1em;margin:.6em 0}
#vlab .vrow{display:flex;gap:.5em;flex-wrap:wrap;align-items:center}
#vlab button.vb{background:var(--acc);color:#fff;border-radius:12px;padding:.6em 1em;font-weight:600}
#vlab button.vg{background:#ffffff14;border-radius:12px;padding:.55em .9em}
#vlab .vchip{background:#ffffff10;border:1px solid var(--border);border-radius:999px;padding:.5em .9em}
#vlab .vchip.on{background:var(--acc);color:#fff;border-color:transparent}
#vlab .vbig{font-size:2.6em;font-weight:800;letter-spacing:-.02em;text-align:center}
#vlab .vnote{text-align:center;color:var(--dim);font-size:1.1em}
#vlab .vphase{text-align:center;font-size:1.25em;font-weight:700;margin-top:.8em}
#vlab .vsub{text-align:center;color:var(--dim);margin:.3em 0 .8em;font-size:1.05em}
#vlab .vmeter{height:14px;border-radius:7px;background:#ffffff12;overflow:hidden}
#vlab .vmeter i{display:block;height:100%;width:0;background:linear-gradient(90deg,#22c55e,#eab308 75%,#ef4444);transition:width .08s}
#vlab .vprog{height:6px;border-radius:3px;background:#ffffff12;overflow:hidden;margin:.6em 0}
#vlab .vprog i{display:block;height:100%;width:0;background:var(--acc)}
#vlab table{width:100%;border-collapse:collapse;font-size:.98em}
#vlab td{padding:.35em .3em;border-bottom:1px solid var(--border);vertical-align:top}
#vlab td:first-child{color:var(--dim);width:46%}
#vlab td b{font-size:1.05em}
#vlab .vh{font-weight:700;font-size:1.1em;margin-bottom:.4em}
#vlab .vbar{height:10px;border-radius:5px;background:#ffffff12;overflow:hidden;margin-top:.25em}
#vlab .vbar i{display:block;height:100%;background:var(--acc)}
#vlab canvas{width:100%;height:190px;display:block;border-radius:12px;background:#00000030}
#vlab .vwarn{background:#eab30822;border:1px solid #eab30866;border-radius:12px;padding:.6em .8em;margin:.5em 0}
#vlab .vok{color:#22c55e}#vlab .vbad{color:#f59e0b}
#vlab .vtake{display:flex;gap:.6em;align-items:center;justify-content:space-between}
#vlab select,#vlab textarea{background:var(--bg);color:var(--fg);border:1px solid var(--border);border-radius:10px;padding:.5em;font:inherit}
#vlab textarea{width:100%;min-height:7em}
#vlab .vgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(14em,1fr));gap:.6em}
`;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const v = (x, u = "", d = null) => (x == null || Number.isNaN(x) ? "—" : (d != null ? (+x).toFixed(d) : x) + u);

export async function openVoiceLab(api) {
  API = api;
  if (!document.getElementById("vlabcss")) { const st = document.createElement("style"); st.id = "vlabcss"; st.textContent = CSS; document.head.appendChild(st); }
  document.getElementById("vlab")?.remove();
  const o = document.createElement("div"); o.id = "vlab"; document.body.appendChild(o);
  home();
}
function shell(title, inner, onBack) {
  const o = document.getElementById("vlab");
  o.innerHTML = `<div class="vw"><div class="vtop"><b>${title}</b><button id="vx" aria-label="Закрыть">✕</button></div>${inner}</div>`;
  o.querySelector("#vx").onclick = () => { stopRec(); onBack ? onBack() : o.remove(); };
  o.scrollTop = 0;
  return o;
}

// ---------- главный экран ----------
async function home() {
  const takes = await allTakes().catch(() => []);
  const o = shell("🎙 Голосовой профиль", `
    <div class="vcard"><div class="vh">Как это работает</div>
      Запиши каждый голос, которым умеешь говорить (обычный, грудной, фальцет, шёпот…). Для каждого — ~20 секунд: тишина, фраза, ровное «а-а-а» и «сирена» снизу вверх.
      Программа измерит высоту, тембр, форманты, чистоту, стабильность и даст цифры, расчёт настроек под цель и готовый текст для ИИ.<br><small style="color:var(--dim)">Всё считается на этом устройстве. Звук не сохраняется — только цифры.</small>
      <div class="vrow" style="margin-top:.7em"><button class="vb" id="vnew">➕ Записать голос</button>
      ${takes.length ? `<button class="vg" id="vai">🤖 Текст для ИИ (все голоса)</button><button class="vg" id="vjson">📄 JSON (все)</button>` : ""}
      ${takes.length > 1 ? `<button class="vg" id="vcmp">⚖️ Сравнить</button>` : ""}</div></div>
    <div class="vcard"><div class="vh">🎧 Для точности</div>Тихая комната · микрофон в 20–30 см · без наушников с микрофоном · не кричи в упор (если полоска краснеет — отодвинься).</div>
    ${takes.length ? `<div class="vh" style="margin-top:1em">Мои голоса (${takes.length})</div>` : ""}
    ${takes.slice().reverse().map((t) => `<div class="vcard vtake"><div><b>${esc(t.name)}</b><br><small style="color:var(--dim)">${new Date(t.date).toLocaleString("ru")}</small><br>
      ${t.r.error ? "⚠️ " + esc(t.r.error) : `${t.r.pitch.medianHz} Гц (${t.r.pitch.medianNote}) · ${t.r.register.main} · бархатность ${t.r.timbre.velvet}/100`}</div>
      <div class="vrow"><button class="vg" data-open="${t.id}">Открыть</button><button class="vg" data-del="${t.id}" aria-label="Удалить">🗑</button></div></div>`).join("")}`);
  o.querySelector("#vnew").onclick = pickKind;
  o.querySelector("#vai")?.addEventListener("click", () => aiDialog(takes));
  o.querySelector("#vjson")?.addEventListener("click", () => exportJson(takes));
  o.querySelector("#vcmp")?.addEventListener("click", () => compare(takes));
  o.querySelectorAll("[data-open]").forEach((b) => (b.onclick = () => report(takes.find((t) => t.id === b.dataset.open))));
  o.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => { if (await API.confirm("Удалить этот голос?")) { await delTake(b.dataset.del); home(); } }));
}

async function pickKind() {
  const o = shell("🎙 Какой голос записываем?", `<div class="vcard"><div class="vrow">${KINDS.map(([k, n]) => `<button class="vchip" data-k="${k}">${n}</button>`).join("")}</div>
    <p style="color:var(--dim)">Говори всё время <b>этим</b> голосом: и фразу, и «а-а-а», и сирену.</p></div>`, home);
  o.querySelectorAll("[data-k]").forEach((b) => (b.onclick = async () => {
    let name = KINDS.find((z) => z[0] === b.dataset.k)[1].replace(/^\S+\s/, "");
    if (b.dataset.k === "custom") { name = (await API.ask("Название голоса", "Например: «радио», «злодей», «мультяшный»"))?.trim(); if (!name) return; }
    record(name);
  }));
}

// ---------- запись ----------
let REC = null;
function stopRec() { if (!REC) return; try { REC.proc.disconnect(); REC.src.disconnect(); REC.stream.getTracks().forEach((t) => t.stop()); REC.ctx.close(); } catch { /* */ } clearInterval(REC.timer); REC = null; }
async function record(name) {
  let stream;
  try {
    await API.prepMic?.();
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
  } catch (e) { API.toast("Нет доступа к микрофону: " + (e.message || e)); return home(); }
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  await ctx.resume().catch(() => {});
  const src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1), mute = ctx.createGain(); mute.gain.value = 0;
  src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
  const chunks = []; let total = 0, peakNow = 0;
  proc.onaudioprocess = (e) => { const d = e.inputBuffer.getChannelData(0); chunks.push(new Float32Array(d)); total += d.length; let p = 0; for (let i = 0; i < d.length; i += 4) p = Math.max(p, Math.abs(d[i])); peakNow = p; };
  REC = { ctx, src, proc, stream, timer: 0 };
  const fs = ctx.sampleRate;
  const o = shell("🎙 Запись: " + esc(name), `
    <div class="vcard"><div class="vphase" id="vph"></div><div class="vsub" id="vps"></div>
      <div class="vbig" id="vhz">—</div><div class="vnote" id="vnt">&nbsp;</div>
      <div class="vmeter" style="margin-top:.8em"><i id="vlv"></i></div><div class="vprog"><i id="vpr"></i></div>
      <div class="vrow" style="justify-content:center;margin-top:.6em"><button class="vg" id="vnext">Дальше ▶</button><button class="vb" id="vdone">✓ Готово</button></div>
      <div id="vclip" class="vwarn" style="display:none">📢 Слишком громко — отодвинь iPad чуть дальше</div></div>`, () => { stopRec(); home(); });
  const $ = (s) => o.querySelector(s);
  let ph = 0, phStart = 0, noiseEnd = 0, done = false, clipT = 0;
  const startPhase = (i) => { ph = i; phStart = total; $("#vph").textContent = PHASES[i].t; $("#vps").textContent = PHASES[i].s; if (PHASES[i].k === "phrase" && !noiseEnd) noiseEnd = total; };
  startPhase(0);
  const finish = async () => {
    if (done) return; done = true;
    stopRec();
    if (!noiseEnd) noiseEnd = Math.min(total, Math.round(fs * 1.2));
    const all = new Float32Array(total); let off = 0; for (const c of chunks) { all.set(c, off); off += c.length; }
    // шум комнаты — из фазы тишины (без первых 0.3 с — щелчок включения)
    const n0 = Math.round(fs * 0.3), nz = all.subarray(n0, Math.max(n0 + 1, noiseEnd)); let e = 0; for (const x of nz) e += x * x;
    const noiseDb = nz.length > fs * 0.3 ? 10 * Math.log10(e / nz.length + 1e-20) : null;
    shell("🎙 Анализирую…", `<div class="vcard"><div class="vbig">⏳</div><div class="vnote">Считаю высоту, форманты, спектр и стабильность по каждому периоду…</div></div>`);
    await new Promise((r) => setTimeout(r, 60));
    let r;
    try { r = analyzeVoice(all.subarray(noiseEnd), fs, { noise: noiseDb }); } catch (err) { API.toast("Ошибка анализа: " + err.message); return home(); }
    const t = { id: "v" + Date.now(), name, date: Date.now(), r };
    await putTake(t).catch((err) => API.toast("Не сохранилось: " + err.message));
    report(t);
  };
  $("#vnext").onclick = () => { if (ph < PHASES.length - 1) startPhase(ph + 1); else finish(); };
  $("#vdone").onclick = () => { if (total < fs * 4) return API.toast("Запиши хотя бы фразу — ещё пару секунд"); finish(); };
  let lastLive = 0;
  REC.timer = setInterval(() => {
    if (!REC || done) return;
    const el = (total - phStart) / fs, P = PHASES[ph];
    $("#vlv").style.width = Math.min(100, Math.round(Math.max(0, (20 * Math.log10(peakNow + 1e-6) + 60) / 60) * 100)) + "%";
    if (peakNow > 0.98) clipT = Date.now(); $("#vclip").style.display = Date.now() - clipT < 2000 ? "" : "none";
    const done0 = PHASES.slice(0, ph).reduce((a, p) => a + p.sec, 0), all = PHASES.reduce((a, p) => a + p.sec, 0);
    $("#vpr").style.width = Math.min(100, ((done0 + Math.min(el, P.sec)) / all) * 100) + "%";
    if (el >= P.sec) { if (ph < PHASES.length - 1) startPhase(ph + 1); else { finish(); return; } }
    // живая высота голоса
    if (Date.now() - lastLive > 140 && chunks.length > 2) {
      lastLive = Date.now();
      const need = Math.round(fs * 0.08), buf = new Float32Array(need); let k = need, ci = chunks.length - 1, cj = chunks[ci].length;
      while (k > 0 && ci >= 0) { const c = chunks[ci]; const take = Math.min(k, cj); buf.set(c.subarray(cj - take, cj), k - take); k -= take; ci--; cj = chunks[ci]?.length || 0; }
      const y = resample(buf, fs, 16000), fr = yinTrack(y, 16000, { hop: 0.02 }).pop();
      if (fr && fr.f0 && fr.ap < 0.2 && fr.rms > 0.003) { $("#vhz").textContent = Math.round(fr.f0) + " Гц"; $("#vnt").textContent = note(fr.f0); }
      else if (P.k === "noise") { $("#vhz").textContent = "🤫"; $("#vnt").textContent = "тишина"; }
    }
  }, 50);
}

// ---------- графики ----------
function drawContour(c, r) {
  const g = c.getContext("2d"), W = (c.width = c.clientWidth * 2), H = (c.height = c.clientHeight * 2), pts = r.contour.filter((p) => p[1] > 0);
  if (!pts.length) return;
  const lo = Math.max(50, r.pitch.minHz / 1.15), hi = Math.min(1200, r.pitch.maxHz * 1.15), T = r.contour[r.contour.length - 1][0] || 1;
  const Y = (f) => H - 18 - (Math.log2(f / lo) / Math.log2(hi / lo)) * (H - 36), X = (t) => (t / T) * (W - 50) + 44;
  g.font = "20px system-ui"; g.fillStyle = "#9aa"; g.strokeStyle = "#ffffff18";
  for (let m = Math.ceil(12 * Math.log2(lo / 440) + 69); m <= 12 * Math.log2(hi / 440) + 69; m++) {
    if (m % 12 !== 0 && m % 12 !== 9) continue; const f = 440 * 2 ** ((m - 69) / 12), y = Y(f);
    g.beginPath(); g.moveTo(44, y); g.lineTo(W, y); g.stroke(); g.fillText(note(f), 2, y + 6);
  }
  const acc = getComputedStyle(document.body).getPropertyValue("--acc") || "#8b5cf6";
  g.strokeStyle = acc; g.lineWidth = 4; g.beginPath(); let prev = -1;
  for (const [t, f] of r.contour) { if (!f) { prev = -1; continue; } const x = X(t), y = Y(f); if (prev < 0 || t - prev > 0.05) g.moveTo(x, y); else g.lineTo(x, y); prev = t; }
  g.stroke();
}
function drawSpectrum(c, r) {
  const g = c.getContext("2d"), W = (c.width = c.clientWidth * 2), H = (c.height = c.clientHeight * 2), th = r.spectrum.third;
  const mx = Math.max(...th.map((t) => t.db)), mn = mx - 60, bw = (W - 20) / th.length;
  const acc = getComputedStyle(document.body).getPropertyValue("--acc") || "#8b5cf6";
  g.font = "18px system-ui";
  th.forEach((t, i) => {
    const h = Math.max(2, ((t.db - mn) / 60) * (H - 40)); g.fillStyle = acc; g.globalAlpha = 0.85; g.fillRect(10 + i * bw + 2, H - 22 - h, bw - 4, h); g.globalAlpha = 1;
    if (i % 3 === 0) { g.fillStyle = "#9aa"; g.fillText(t.f >= 1000 ? (t.f / 1000).toFixed(t.f < 10000 ? 1 : 0) + "к" : t.f, 10 + i * bw, H - 4); }
  });
}

// ---------- отчёт ----------
function row(k, val, hint = "") { return `<tr><td>${k}${hint ? `<br><small>${hint}</small>` : ""}</td><td><b>${val}</b></td></tr>`; }
const flag = (ok) => (ok ? `<span class="vok">✓</span>` : `<span class="vbad">●</span>`);
function bar(n, label) { return `<div style="margin:.35em 0">${label}: <b>${n}</b>/100<div class="vbar"><i style="width:${n}%"></i></div></div>`; }
function report(t) {
  const r = t.r;
  if (r.error) { shell("🎙 " + esc(t.name), `<div class="vwarn">⚠️ ${esc(r.error)}</div><button class="vb" id="vagain">Записать ещё раз</button>`, home).querySelector("#vagain").onclick = () => record(t.name); return; }
  const p = r.pitch, s = r.stability, cl = r.clarity, f = r.formants, sp = r.spectrum, tb = r.timbre, q = r.quality;
  const warns = [];
  if (q.snrDb != null && q.snrDb < 20) warns.push(`Шумно: сигнал/шум ${q.snrDb} дБ (лучше > 30). Цифры чистоты (HNR, CPPS, jitter) могут быть хуже настоящих.`);
  if (q.clippedSamples > 50) warns.push("Была перегрузка микрофона — отодвинься и запиши ещё раз для точного спектра.");
  if (q.voicedSec < 3) warns.push(`Голоса в записи мало (${q.voicedSec} с) — для точности нужно 5+ секунд.`);
  if (!f?.sustainedVowel) warns.push("Не нашёл ровного «а-а-а» ≥ 0.8 с — форманты посчитаны по всей речи (менее точно).");
  const o = shell("🎙 " + esc(t.name), `
    <div class="vcard"><div class="vbig">${p.medianHz} Гц</div><div class="vnote">${p.medianNote} · ${r.register.main} · ~${r.voiceType.guess} · бархатность ${tb.velvet}/100</div>
      <div style="text-align:center;margin-top:.4em">${tb.words.map(esc).join(" · ")}</div></div>
    ${warns.map((w) => `<div class="vwarn">⚠️ ${w}</div>`).join("")}
    <div class="vcard"><div class="vh">📈 Мелодия голоса</div><canvas id="vcc"></canvas></div>
    <div class="vgrid">
    <div class="vcard"><div class="vh">🎵 Высота (основной тон)</div><table>
      ${row("Медиана", `${p.medianHz} Гц (${p.medianNote})`)}${row("Среднее", p.meanHz + " Гц")}
      ${row("Нижняя — верхняя", `${p.minHz}–${p.maxHz} Гц<br>${p.minNote}–${p.maxNote}`)}${row("Диапазон", `${p.rangeSemitones} полутонов (${p.rangeOctaves} окт.)`)}
      ${row("Разброс интонации", p.intonationSdSemitones + " полут.", "живость речи: 2–4 — норма, <1.5 — монотонно")}</table></div>
    <div class="vcard"><div class="vh">📏 Стабильность (по ${s.n} периодам)</div><table>
      ${row("Jitter (частота)", `${flag(s.jitterLocal < NORMS.jitter)} ${v(s.jitterLocal, "%")}`, `дрожание высоты, ориентир < ${NORMS.jitter}%`)}
      ${row("Jitter RAP / PPQ5", `${v(s.jitterRap, "%")} / ${v(s.jitterPpq5, "%")}`)}${row("Jitter абсолютный", v(s.jitterAbsUs, " мкс"))}
      ${row("Shimmer (громкость)", `${flag(s.shimmerLocal < NORMS.shimmer)} ${v(s.shimmerLocal, "%")} (${v(s.shimmerDb, " дБ")})`, `дрожание громкости, ориентир < ${NORMS.shimmer}%`)}
      ${row("Shimmer APQ3 / APQ5", `${v(s.shimmerApq3, "%")} / ${v(s.shimmerApq5, "%")}`)}</table></div>
    <div class="vcard"><div class="vh">✨ Чистота</div><table>
      ${row("HNR", `${flag(cl.hnrDb > NORMS.hnr)} ${cl.hnrDb} дБ`, "гармоники / шум: чем больше, тем звонче; < 12 — хрип или воздух")}
      ${row("CPPS", cl.cppsDb + " дБ", "выраженность голоса: меньше — больше придыхания")}${row("H1–H2", sp.h1h2Db + " дБ", "< 2 плотное смыкание (грудь), > 8 воздушно (фальцет, придыхание)")}</table></div>
    <div class="vcard"><div class="vh">🗣 Форманты (резонансы)</div>${f ? `<table>
      ${row("F1 / F2", `${f.F1} / ${f.F2} Гц`, "F1 — открытость рта, F2 — положение языка")}${row("F3 / F4", `${f.F3} / ${v(f.F4)} Гц`, "F4 — ориентировочно")}
      ${f.sustainedVowel ? row("На «а-а-а»", `F1 ${f.sustainedVowel.F1} · F2 ${f.sustainedVowel.F2} · F3 ${f.sustainedVowel.F3} Гц`) : ""}
      ${row("Ширина B1 / B2 / B3", `${f.B1} / ${f.B2} / ${f.B3} Гц`)}${row("Длина речевого тракта", v(f.vocalTractCm, " см"), "≈ 17 см — типично для мужчин, ≈ 14–15 — для женщин")}</table>` : "мало данных"}</div>
    </div>
    <div class="vcard"><div class="vh">🌈 Спектр (1/3 октавы)</div><canvas id="vsc"></canvas><table style="margin-top:.5em">
      ${row("Центроид (яркость)", sp.centroidHz + " Гц")}${row("Наклон спектра", sp.tiltDbOct + " дБ/окт", "круче (меньше) — мягче и темнее")}
      ${row("Alpha ratio / Hammarberg", `${sp.alphaRatioDb} / ${sp.hammarbergDb} дБ`)}${row("Энергия 2–4 кГц", sp.singerFormantDb + " дБ", "«звонкость», полётность голоса")}
      ${row("Пик «тела»", sp.bodyPeakHz + " Гц")}${row("Пик резкости", sp.harshPeakHz + " Гц")}${row("Пик «с/ш»", v(sp.sibilancePeakHz, " Гц"))}
      ${Object.entries(sp.bands).filter(([, x]) => x != null).map(([k, x]) => row(k + " Гц", x + " дБ")).join("")}</table></div>
    <div class="vgrid">
    <div class="vcard"><div class="vh">🎨 Тембр</div>${bar(tb.velvet, "🧸 Бархатность")}${bar(tb.warmth, "Тепло")}${bar(tb.brightness, "Яркость")}${bar(tb.breathiness, "Придыхание")}${bar(tb.roughness, "Шероховатость")}${bar(tb.sibilance, "Резкость «с/ш»")}${bar(tb.resonance, "Звонкость")}</div>
    <div class="vcard"><div class="vh">🎚 Регистр и тип</div>${Object.entries(r.register.probabilities).map(([k, n]) => bar(n, k)).join("")}
      <p>Тип голоса: <b>${r.voiceType.guess}</b><br><small style="color:var(--dim)">${r.voiceType.basis}; ${r.voiceType.note}</small></p></div>
    <div class="vcard"><div class="vh">⏱ Речь и динамика</div><table>
      ${row("Темп", `${r.speech.rateSylPerSec} слог/с`, "спокойно ~3.5–4.5, быстро > 5.5")}${row("Артикуляция", r.speech.articulationSylPerSec + " слог/с")}
      ${row("Паузы", `${r.speech.pauses} · ср. ${r.speech.meanPauseSec} с`)}${row("Громкость", r.dynamics.levelDbFS + " dBFS")}${row("Динамика", r.dynamics.dynamicRangeDb + " дБ")}
      ${r.vibrato ? row("Вибрато", r.vibrato.present ? `${r.vibrato.rateHz} Гц, ±${Math.round(r.vibrato.extentCents / 2)} центов` : "нет", `ровность ноты: ${r.vibrato.stabilityCents} центов`) : ""}</table></div>
    <div class="vcard"><div class="vh">🎙 Качество записи</div><table>
      ${row("Сигнал / шум", v(q.snrDb, " дБ"))}${row("Шум комнаты", q.noiseFloorDbFS + " dBFS")}${row("Пик", q.peakDbFS + " dBFS")}${row("Голос звучал", q.voicedSec + " с")}${row("Анализ", `${r.analysisMs} мс · ${r.sampleRate} Гц`)}</table></div>
    </div>
    <div class="vcard"><div class="vh">💡 Хочу такой голос</div><div class="vrow"><select id="vtg">${Object.entries(TARGETS).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select></div><div id="vrec"></div></div>
    <div class="vcard vrow"><button class="vb" id="vai1">🤖 Текст для ИИ</button><button class="vg" id="vjs1">📄 JSON</button><button class="vg" id="vren">✏️ Переименовать</button><button class="vg" id="vre">🔁 Записать заново</button></div>`, home);
  drawContour(o.querySelector("#vcc"), r); drawSpectrum(o.querySelector("#vsc"), r);
  const showRec = () => {
    const rc = recommend(r, o.querySelector("#vtg").value);
    o.querySelector("#vrec").innerHTML = `<table>${row("Высота (pitch)", `${rc.pitchSemitones > 0 ? "+" : ""}${rc.pitchSemitones} полутонов → ~${rc.resultHz} Гц`)}${row("Форманты (formant)", "×" + rc.formantShift)}
      ${rc.eq.map((e) => row("EQ " + e[0], `${e[1]} Гц ${e[2] ? (e[2] > 0 ? "+" : "") + e[2] + " дБ" : ""}`, e[3])).join("")}
      ${rc.compressor ? row("Компрессор", `${rc.compressor.ratio}, атака ${rc.compressor.attackMs} мс, отпуск ${rc.compressor.releaseMs} мс, −${rc.compressor.gainReductionDb} дБ`) : ""}
      ${rc.deesser ? row("Де-эссер", `${rc.deesser.freqHz} Гц, −${rc.deesser.reductionDb} дБ`) : ""}${rc.other.map((x) => row("Ещё", esc(x))).join("")}</table>
      <small style="color:var(--dim)">Расчёт по твоим пикам (тело ${sp.bodyPeakHz} Гц, резкость ${sp.harshPeakHz} Гц${sp.sibilancePeakHz ? ", «с» " + sp.sibilancePeakHz + " Гц" : ""}). Подходит для Voicemod, Clownfish, OBS, любых эквалайзеров и DAW.</small>`;
  };
  o.querySelector("#vtg").onchange = showRec; showRec();
  o.querySelector("#vai1").onclick = () => aiDialog([t], o.querySelector("#vtg").value);
  o.querySelector("#vjs1").onclick = () => exportJson([t]);
  o.querySelector("#vre").onclick = () => record(t.name);
  o.querySelector("#vren").onclick = async () => { const n = (await API.ask("Новое название", "Как назвать этот голос?", t.name))?.trim(); if (n) { t.name = n; await putTake(t); report(t); } };
}

function compare(takes) {
  const ok = takes.filter((t) => !t.r.error);
  const R = (label, fn) => `<tr><td>${label}</td>${ok.map((t) => `<td><b>${fn(t.r)}</b></td>`).join("")}</tr>`;
  shell("⚖️ Сравнение голосов", `<div class="vcard" style="overflow-x:auto"><table><tr><td></td>${ok.map((t) => `<td><b>${esc(t.name)}</b></td>`).join("")}</tr>
    ${R("Высота", (r) => `${r.pitch.medianHz} Гц<br>${r.pitch.medianNote}`)}${R("Диапазон", (r) => `${r.pitch.minNote}–${r.pitch.maxNote}`)}${R("Регистр", (r) => r.register.main)}
    ${R("Jitter / Shimmer", (r) => `${v(r.stability.jitterLocal, "%")} / ${v(r.stability.shimmerLocal, "%")}`)}${R("HNR / CPPS", (r) => `${r.clarity.hnrDb} / ${r.clarity.cppsDb}`)}${R("H1–H2", (r) => r.spectrum.h1h2Db)}
    ${R("F1 / F2 / F3", (r) => (r.formants ? `${r.formants.F1}/${r.formants.F2}/${r.formants.F3}` : "—"))}${R("Центроид", (r) => r.spectrum.centroidHz + " Гц")}${R("Наклон", (r) => r.spectrum.tiltDbOct)}
    ${R("Бархатность", (r) => r.timbre.velvet)}${R("Тепло / Яркость", (r) => `${r.timbre.warmth} / ${r.timbre.brightness}`)}${R("Придыхание", (r) => r.timbre.breathiness)}${R("Темп", (r) => r.speech.rateSylPerSec)}</table></div>`, home);
}

async function aiDialog(takes, target) {
  const ok = takes.filter((t) => !t.r.error); if (!ok.length) return API.toast("Нет удачных записей");
  const goal = (await API.ask("Цель для ИИ", "Что хочешь получить? Например: «бархатный голос для подкаста», «настроить голос персонажа в игре», «озвучка TikTok»", ""))?.trim();
  const text = aiPrompt(ok, goal, target || "velvet");
  const o = shell("🤖 Текст для ИИ", `<div class="vcard"><p>Скопируй и вставь в любой ИИ (Claude, ChatGPT и т.п.). Там все точные цифры твоего голоса.</p><textarea id="vtx" readonly>${esc(text)}</textarea>
    <div class="vrow" style="margin-top:.5em"><button class="vb" id="vcp">📋 Скопировать</button><button class="vg" id="vsh">📤 Поделиться</button></div></div>`, home);
  o.querySelector("#vtx").style.minHeight = "22em";
  o.querySelector("#vcp").onclick = async (e) => { try { await navigator.clipboard.writeText(text); e.target.textContent = "✅ Скопировано"; } catch { o.querySelector("#vtx").select(); } };
  o.querySelector("#vsh").onclick = () => navigator.share?.({ title: "Мой голосовой профиль", text }).catch(() => {});
}
async function exportJson(takes) {
  const data = { app: "VortexGram", kind: "voice-profile", version: 1, exported: new Date().toISOString(), voices: takes.map((t) => ({ name: t.name, date: new Date(t.date).toISOString(), ...t.r, spectrum: { ...t.r.spectrum, ltas: undefined } })) };
  const file = new File([JSON.stringify(data, null, 2)], "voice-profile.json", { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file], title: "Голосовой профиль" }).catch(() => {});
  const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
