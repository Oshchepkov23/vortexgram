// 🎉 Праздники мира: сам знает даты (в т.ч. плавающие), сам включает тему, каждый год — немного другая.
// Частицы рисуются на одном лёгком холсте поверх приложения (клики проходят сквозь него), звуки синтезируются WebAudio — без файлов.
// Ничего не меняет в выбранной теме: только акцентный цвет на время праздника, потом возвращает как было.

const DAY = 864e5;
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const at = (y, m, d) => new Date(y, m - 1, d); // местная полночь
const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// ---------- плавающие даты ----------
function easterWestern(y) { // григорианская пасхалия (алгоритм Мееуса)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return at(y, mo, da);
}
function easterOrthodox(y) { // юлианская пасхалия + разница календарей
  const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7;
  const mo = Math.floor((d + e + 114) / 31), da = ((d + e + 114) % 31) + 1, shift = Math.floor(y / 100) - Math.floor(y / 400) - 2;
  return add(at(y, mo, da), shift);
}
// Китайский, исламский, еврейский календари уже есть в браузере (Intl) — даты считаются на любой год
const memo = new Map();
function findIntl(y, cal, tz, test) {
  const key = y + cal + test; if (memo.has(key)) return memo.get(key);
  let res = null;
  try {
    const fm = new Intl.DateTimeFormat("en-u-ca-" + cal, { timeZone: tz, month: cal === "hebrew" ? "long" : "numeric", day: "numeric" });
    for (let t = Date.UTC(y, 0, 1, 12); t < Date.UTC(y + 1, 0, 1, 12); t += DAY) {
      const p = Object.fromEntries(fm.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
      if (test(p)) { const g = new Date(t); res = at(g.getUTCFullYear(), g.getUTCMonth() + 1, g.getUTCDate()); break; }
    }
  } catch { /* старый браузер — таблица ниже */ }
  memo.set(key, res); return res;
}
const TABLE = { // запасные даты, если браузер не умеет нужный календарь; Дивали и Холи (индуистский календарь в Intl нет)
  diwali: { 2025: "10-20", 2026: "11-08", 2027: "10-29", 2028: "10-17", 2029: "11-05", 2030: "10-26", 2031: "11-14", 2032: "11-02", 2033: "10-22", 2034: "11-10", 2035: "10-30", 2036: "10-19" },
  holi: { 2025: "03-14", 2026: "03-04", 2027: "03-22", 2028: "03-11", 2029: "03-01", 2030: "03-20", 2031: "03-09", 2032: "03-27", 2033: "03-16", 2034: "03-05", 2035: "03-24", 2036: "03-12" },
  lny: { 2025: "01-29", 2026: "02-17", 2027: "02-06", 2028: "01-26", 2029: "02-13", 2030: "02-03", 2031: "01-23", 2032: "02-11", 2033: "01-31", 2034: "02-19", 2035: "02-08", 2036: "01-28" },
};
const fromTable = (k, y) => { const v = TABLE[k][y]; return v ? at(y, +v.slice(0, 2), +v.slice(3)) : null; };
const lunarNY = (y) => fromTable("lny", y) || findIntl(y, "chinese", "Asia/Shanghai", (p) => p.month === "1" && p.day === "1");
const eidFitr = (y) => findIntl(y, "islamic-umalqura", "Asia/Riyadh", (p) => p.month === "10" && p.day === "1");
const eidAdha = (y) => findIntl(y, "islamic-umalqura", "Asia/Riyadh", (p) => p.month === "12" && p.day === "10");
const hanukkah = (y) => findIntl(y, "hebrew", "Asia/Jerusalem", (p) => /^Kislev$/.test(p.month) && p.day === "25");

const ZODIAC = [["🐀", "Крысы", 1], ["🐂", "Быка", 0], ["🐅", "Тигра", 0], ["🐇", "Кролика", 0], ["🐉", "Дракона", 0], ["🐍", "Змеи", 1], ["🐎", "Лошади", 1], ["🐐", "Козы", 1], ["🐒", "Обезьяны", 1], ["🐓", "Петуха", 0], ["🐕", "Собаки", 1], ["🐖", "Свиньи", 1]];
const ELEMENT = ["Металлическ", "Металлическ", "Водян", "Водян", "Деревянн", "Деревянн", "Огненн", "Огненн", "Землян", "Землян"]; // основа + окончание по роду
const zodiac = (y) => { const z = ZODIAC[(((y - 4) % 12) + 12) % 12], st = ELEMENT[y % 10]; return { e: z[0], name: z[1], el: st + (z[2] ? (st.endsWith("к") ? "ой" : "ой") : "ого") }; };

// ---------- праздники ----------
// win: [дней до, дней после]; fx — частицы; snd — звук; acc — акцентный цвет; pal — палитра
const H = [
  { id: "newyear", name: "Новый год", date: (y) => at(y, 12, 31), win: [7, 2], fx: "fireworks", snd: "fireworks", acc: "#ffcc4d", pal: ["#ffd76a", "#ff6b9a", "#6ae4ff", "#b08cff", "#7dff9b"],
    greet: (y, d) => d.getMonth() === 0 ? `С Новым ${d.getFullYear()} годом! 🎆` : `Скоро ${y + 1}! 🎄`, sub: "Пусть год будет добрым, тёплым и мирным" },
  { id: "christmas", name: "Рождество", date: (y) => at(y, 12, 25), win: [1, 1], fx: "snow", snd: "bells", acc: "#e0464f", pal: ["#ffffff", "#e0464f", "#3fbf6e", "#ffd76a"], greet: () => "С Рождеством! 🎄", sub: "Тепла, света и чуда в доме" },
  { id: "christmas7", name: "Рождество (7 января)", date: (y) => at(y, 1, 7), win: [1, 0], fx: "snow", snd: "bells", acc: "#e0464f", pal: ["#ffffff", "#e0464f", "#3fbf6e", "#ffd76a"], greet: () => "С Рождеством! 🎄", sub: "Для всех, кто празднует 7 января" },
  { id: "lunar", name: "Лунный Новый год", date: lunarNY, win: [1, 3], fx: "lanterns", snd: "gong", acc: "#e8483f", pal: ["#ff4b3a", "#ffcf3a", "#ff8a3a"],
    greet: (y) => { const z = zodiac(y); return `С Лунным Новым годом! ${z.e}`; }, sub: (y) => { const z = zodiac(y); return `Наступает год ${z.el} ${z.name}`; } },
  { id: "valentine", name: "День святого Валентина", date: (y) => at(y, 2, 14), win: [0, 0], fx: "hearts", snd: "chime", acc: "#ff4f8b", pal: ["#ff4f8b", "#ff8fb5", "#ffc2d6", "#ff2d55"], greet: () => "С Днём влюблённых! 💘", sub: "Скажи тем, кто дорог, что они дороги" },
  { id: "holi", name: "Холи — праздник красок", date: (y) => fromTable("holi", y), win: [0, 0], fx: "colors", snd: "drums", acc: "#ff5fd2", pal: ["#ff3fa4", "#ffd23f", "#3fd8ff", "#7dff5f", "#a35fff", "#ff8a3f"], greet: () => "Счастливого Холи! 🎨", sub: "Праздник весны и красок" },
  { id: "women", name: "Международный женский день", date: (y) => at(y, 3, 8), win: [0, 0], fx: "petals", snd: "chime", acc: "#ff7aa8", pal: ["#ff7aa8", "#ffd1e0", "#ffb3c7", "#ffffff"], greet: () => "С 8 Марта! 🌷", sub: "Весны, улыбок и сил" },
  { id: "patrick", name: "День святого Патрика", date: (y) => at(y, 3, 17), win: [0, 0], fx: "clover", snd: "chime", acc: "#2fbf5e", pal: ["#2fbf5e", "#7be08f", "#ffd76a"], greet: () => "С Днём святого Патрика! 🍀", sub: "Удачи на весь год" },
  { id: "fools", name: "День смеха", date: (y) => at(y, 4, 1), win: [0, 0], fx: "smiles", snd: "boing", acc: "#ffb52e", pal: ["#ffb52e", "#5fd0ff", "#ff6f6f"], greet: () => "С Днём смеха! 😄", sub: "Сегодня можно всё, кроме скуки" },
  { id: "easter", name: "Пасха", date: easterWestern, win: [0, 1], fx: "spring", snd: "bells", acc: "#9b7bff", pal: ["#ffd6e8", "#d6f0ff", "#fff3b0", "#d9ffd6", "#e5d6ff"], greet: () => "Христос Воскрес! 🌸", sub: (y) => +easterWestern(y) === +easterOrthodox(y) ? "В этом году — в один день для всех" : "Светлой Пасхи!" },
  { id: "easterO", name: "Пасха (православная)", date: easterOrthodox, win: [0, 1], fx: "spring", snd: "bells", acc: "#9b7bff", pal: ["#ffd6e8", "#d6f0ff", "#fff3b0", "#d9ffd6", "#e5d6ff"], greet: () => "Христос Воскрес! 🌸", sub: "Светлой Пасхи!", skip: (y) => +easterWestern(y) === +easterOrthodox(y) },
  { id: "earth", name: "День Земли", date: (y) => at(y, 4, 22), win: [0, 0], fx: "leaves", snd: "chime", acc: "#38b26a", pal: ["#38b26a", "#7fd36b", "#3fa7ff"], greet: () => "С Днём Земли! 🌍", sub: "Береги то, что нас всех держит" },
  { id: "fitr", name: "Ид аль-Фитр (Рамадан-байрам)", date: eidFitr, win: [0, 2], fx: "crescent", snd: "chime", acc: "#2fb39a", pal: ["#ffd76a", "#2fb39a", "#ffffff"], greet: () => "Ид мубарак! 🌙", sub: "Светлого праздника завершения Рамадана" },
  { id: "adha", name: "Ид аль-Адха (Курбан-байрам)", date: eidAdha, win: [0, 2], fx: "crescent", snd: "chime", acc: "#2fb39a", pal: ["#ffd76a", "#2fb39a", "#ffffff"], greet: () => "Ид мубарак! 🌙", sub: "Мира и благополучия вашему дому" },
  { id: "ukraine", name: "День Независимости Украины", date: (y) => at(y, 8, 24), win: [1, 0], fx: "ukraine", snd: "chime", acc: "#2f7de1", pal: ["#2f7de1", "#ffd500", "#ffffff"], greet: () => "З Днем Незалежності! 💙💛", sub: (y) => `${y - 1991} років незалежності` },
  { id: "defenders", name: "День захисників і захисниць", date: (y) => at(y, 10, 1), win: [0, 0], fx: "ukraine", snd: "chime", acc: "#2f7de1", pal: ["#2f7de1", "#ffd500", "#ffffff"], greet: () => "З Днем захисників і захисниць! 💙💛", sub: "Дякуємо тим, хто захищає" },
  { id: "halloween", name: "Хэллоуин", date: (y) => at(y, 10, 31), win: [1, 0], fx: "spooky", snd: "spooky", acc: "#ff7b1c", pal: ["#ff7b1c", "#8a3fff", "#7dff5f"], greet: () => "Счастливого Хэллоуина! 🎃", sub: "Сладость или гадость?" },
  { id: "muertos", name: "День мёртвых (Диа де лос Муэртос)", date: (y) => at(y, 11, 2), win: [1, 0], fx: "marigold", snd: "chime", acc: "#ff9a1f", pal: ["#ff9a1f", "#ff4f8b", "#7b3fff", "#3fd8ff"], greet: () => "Día de los Muertos 🌼", sub: "Память, свечи и бархатцы" },
  { id: "diwali", name: "Дивали — праздник огней", date: (y) => fromTable("diwali", y), win: [1, 1], fx: "diwali", snd: "chime", acc: "#ffb02e", pal: ["#ffb02e", "#ff5f3f", "#ffe36b", "#ff3fa4"], greet: () => "Счастливого Дивали! 🪔", sub: "Пусть свет побеждает тьму" },
  { id: "hanukkah", name: "Ханука", date: hanukkah, win: [0, 7], fx: "hanukkah", snd: "chime", acc: "#3f8cff", pal: ["#3f8cff", "#ffffff", "#ffd76a"], greet: () => "Хаг Ханука самеах! 🕎", sub: (y, d, h) => `${Math.min(8, Math.floor((d - h.day) / DAY) + 1)}-я свеча из восьми` },
];

// все праздники, попадающие на дату d (окно вокруг дня праздника)
export function holidaysOn(d) {
  const out = [];
  for (const y of [d.getFullYear() - 1, d.getFullYear(), d.getFullYear() + 1]) for (const h of H) {
    if (h.skip?.(y)) continue;
    const day = h.date(y); if (!day) continue;
    const s = add(day, -h.win[0]), e = add(day, h.win[1] + 1);
    if (d >= s && d < e) out.push({ ...h, year: y, day });
  }
  // ближе к самому дню — важнее; Новый год важнее Рождества в последние дни декабря
  return out.sort((a, b) => Math.abs(d - a.day) - Math.abs(d - b.day) || (a.id === "newyear" ? -1 : 1));
}
export function upcoming(from, n = 8) {
  const list = [];
  for (const y of [from.getFullYear(), from.getFullYear() + 1]) for (const h of H) {
    if (h.skip?.(y)) continue; const day = h.date(y);
    if (day && add(day, h.win[1] + 1) > from) list.push({ ...h, year: y, day });
  }
  return list.sort((a, b) => a.day - b.day).slice(0, n);
}
export const ALL = H;

// ---------- уникальность года: из года — своё «зерно» (оттенки, плотность, форма частиц) ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hashStr = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
function shiftHue(hex, deg) {
  const n = parseInt(hex.slice(1), 16); let r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2;
  if (mx !== mn) { const dd = mx - mn; s = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn); h = mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h /= 6; }
  return `hsl(${Math.round(h * 360 + deg)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
}

// ---------- звуки (синтез, без файлов) ----------
let AC = null;
const ac = () => { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); } catch { /* */ } return AC; };
function tone(f, t0, dur, type = "sine", vol = 0.15, out) { const a = AC, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur); o.connect(g).connect(out || a.destination); o.start(t0); o.stop(t0 + dur + 0.05); return o; }
function noise(t0, dur, vol, freq = 1800, q = 0.7) { const a = AC, len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2); const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol; s.connect(f).connect(g).connect(a.destination); s.start(t0); }
const SOUNDS = {
  bells(r) { const t = AC.currentTime, notes = [659, 784, 880, 1047, 880, 784, 1175, 1047].map((n) => n * (0.96 + r() * 0.08)); notes.forEach((n, i) => { [1, 2.76, 5.4].forEach((k, j) => tone(n * k, t + i * 0.22, 1.6 - j * 0.4, "sine", 0.09 / (j + 1))); }); },
  fireworks(r) { const t = AC.currentTime; for (let i = 0; i < 5; i++) { const s = t + i * 0.45 + r() * 0.2; const o = tone(300, s, 0.5, "sine", 0.04); o.frequency.exponentialRampToValueAtTime(1400, s + 0.45); noise(s + 0.5, 0.9, 0.5, 900 + r() * 1500, 0.5); for (let k = 0; k < 8; k++) noise(s + 0.7 + r() * 0.6, 0.06, 0.25, 3000 + r() * 3000, 2); } },
  chime(r) { const t = AC.currentTime, base = 523 * (0.94 + r() * 0.12); [1, 1.26, 1.5, 2, 2.52].forEach((k, i) => tone(base * k, t + i * 0.13, 1.3, "triangle", 0.11)); },
  gong(r) { const t = AC.currentTime; [1, 1.48, 2.03, 2.7, 3.4].forEach((k, i) => tone(98 * k * (0.98 + r() * 0.04), t, 3.2 - i * 0.4, "sine", 0.16 / (i + 1))); for (let i = 0; i < 14; i++) noise(t + 0.9 + i * 0.07 + r() * 0.05, 0.05, 0.35, 2500, 1.5); },
  drums(r) { const t = AC.currentTime; for (let i = 0; i < 8; i++) { const s = t + i * 0.18; const o = tone(i % 2 ? 180 : 110, s, 0.25, "sine", 0.3); o.frequency.exponentialRampToValueAtTime(60, s + 0.2); if (i % 2) noise(s, 0.08, 0.2, 4000); } SOUNDS.chime(r); },
  spooky(r) { const t = AC.currentTime, o = tone(440, t, 2.6, "sine", 0.12); o.frequency.setValueAtTime(330, t); o.frequency.linearRampToValueAtTime(660, t + 0.8); o.frequency.linearRampToValueAtTime(300, t + 1.8); o.frequency.linearRampToValueAtTime(520, t + 2.5); tone(55, t, 2.6, "sawtooth", 0.04); },
  boing(r) { const t = AC.currentTime; for (let i = 0; i < 3; i++) { const o = tone(200, t + i * 0.25, 0.3, "square", 0.06); o.frequency.exponentialRampToValueAtTime(700 + r() * 300, t + i * 0.25 + 0.25); } },
};
export function playSound(kind, year = new Date().getFullYear()) { if (!ac()) return; try { (SOUNDS[kind] || SOUNDS.chime)(rng(hashStr(kind + year))); } catch { /* */ } }

// ---------- частицы ----------
const SPR = new Map(); // эмодзи → картинка (рисуется один раз)
function sprite(e, px) { const k = e + px; if (SPR.has(k)) return SPR.get(k); const c = document.createElement("canvas"); c.width = c.height = Math.ceil(px * 1.3); const x = c.getContext("2d"); x.font = `${px}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(e, c.width / 2, c.height / 2 + px * 0.05); SPR.set(k, c); return c; }
const FXDEF = {
  snow: { n: 70, emo: null, make: (p, r, W, H) => Object.assign(p, { x: r() * W, y: r() * H - H, vx: (r() - 0.5) * 0.3, vy: 0.4 + r() * 1.1, s: 1.5 + r() * 3.5, w: r() * 6 }) },
  hearts: { n: 26, emo: ["💖", "💕", "❤️", "💗"], rise: true },
  petals: { n: 30, emo: ["🌷", "🌸", "💐", "🌺"] },
  clover: { n: 24, emo: ["🍀", "☘️", "🌟"] },
  smiles: { n: 22, emo: ["😄", "🤪", "🎈", "😂", "🎉"], bounce: true },
  spring: { n: 28, emo: ["🌸", "🥚", "🌼", "🐣", "🌷"] },
  leaves: { n: 26, emo: ["🍃", "🌱", "🌍", "🌿"] },
  crescent: { n: 34, emo: ["✨", "⭐", "🌙", "🏮"], twinkle: true },
  ukraine: { n: 26, emo: ["💙", "💛", "🌻", "🌾"] },
  spooky: { n: 22, emo: ["🦇", "🎃", "👻", "🕸️", "🍬"], bat: true },
  marigold: { n: 30, emo: ["🌼", "🏵️", "🕯️", "💀"] },
  lanterns: { n: 18, emo: ["🏮", "🧧", "✨", "🧨"], rise: true },
  diwali: { n: 36, emo: ["🪔", "✨", "🌟", "💫"], twinkle: true, rise: true },
  hanukkah: { n: 24, emo: ["✨", "⭐", "🔵", "🍩"], twinkle: true },
  colors: { n: 14, cloud: true },
  fireworks: { n: 0, fireworks: true },
};
export class Overlay {
  constructor(h, opts = {}) {
    this.h = h; this.intensity = opts.intensity ?? 1; this.year = h.year;
    const r = rng(hashStr(h.id + h.year)); this.r = r;
    this.hue = Math.round((r() - 0.5) * 40); // свой оттенок каждый год
    this.pal = h.pal.map((c) => shiftHue(c, this.hue));
    this.c = Object.assign(document.createElement("canvas"), { id: "vg-holiday" });
    this.c.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:30;";
    document.body.appendChild(this.c); this.x = this.c.getContext("2d");
    this.def = FXDEF[h.fx] || FXDEF.snow; this.parts = []; this.bursts = []; this.t0 = performance.now(); this.last = 0;
    const reduce = matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.n = Math.round(this.def.n * this.intensity * (reduce ? 0.35 : 1) * (0.85 + r() * 0.3));
    this.emo = this.def.emo ? this.def.emo.slice().sort(() => r() - 0.5).slice(0, Math.max(2, this.def.emo.length - Math.floor(r() * 2))) : null; // набор значков тоже свой каждый год
    this.resize(); this.onR = () => this.resize(); addEventListener("resize", this.onR);
    this.lights = Array.from({ length: 40 }, (_, i) => ({ c: this.pal[i % this.pal.length], ph: r() * 6, sp: 1.5 + r() * 2.5 })); // гирлянда в цветах праздника
    for (let i = 0; i < this.n; i++) this.parts.push(this.spawn({}, true));
    this.loop = this.loop.bind(this); this.raf = requestAnimationFrame(this.loop);
  }
  resize() { const d = Math.min(2, devicePixelRatio || 1); this.W = innerWidth; this.H = innerHeight; this.c.width = this.W * d; this.c.height = this.H * d; this.x.setTransform(d, 0, 0, d, 0, 0); }
  spawn(p, first) {
    const { r, W, H, def } = this;
    if (def.make) return def.make(p, r, W, H);
    if (def.cloud) return Object.assign(p, { x: r() * W, y: r() * H, rad: 60 + r() * 140, col: this.pal[Math.floor(r() * this.pal.length)], life: 0, max: 4 + r() * 5, vx: (r() - 0.5) * 0.3, vy: (r() - 0.5) * 0.3 });
    const s = (def.bat ? 22 : 18) + r() * 16;
    const rise = def.rise;
    return Object.assign(p, { e: this.emo[Math.floor(r() * this.emo.length)], s, x: r() * W, y: first ? r() * H : rise ? H + s : -s, vx: (r() - 0.5) * (def.bat ? 1.6 : 0.5), vy: (rise ? -1 : 1) * (0.35 + r() * 0.8), rot: r() * 6, vr: (r() - 0.5) * 0.02, w: r() * 6, tw: r() * 6 });
  }
  firework(x, y, big) {
    const { r } = this, n = big ? 120 : 50 + Math.floor(r() * 40), col = this.pal[Math.floor(r() * this.pal.length)], col2 = this.pal[Math.floor(r() * this.pal.length)];
    const shape = Math.floor(r() * 3); // круг / кольцо / «ива» — меняется от года к году и от залпа к залпу
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, sp = (shape === 1 ? 2.6 : 1 + r() * 2.6) * (big ? 1.6 : 1); this.bursts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 60 + r() * 40, col: i % 3 ? col : col2, g: shape === 2 ? 0.035 : 0.02 }); }
  }
  // большие цифры года из искр — для полуночи Нового года
  yearText(text) {
    const c = document.createElement("canvas"), W = 360, H = 120; c.width = W; c.height = H; const x = c.getContext("2d");
    x.font = "bold 100px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, W / 2, H / 2);
    const d = x.getImageData(0, 0, W, H).data, sc = Math.min(this.W / W, 2.2) * 0.85, ox = this.W / 2 - (W * sc) / 2, oy = this.H * 0.6 - (H * sc) / 2; /* ниже открытки */
    for (let yy = 0; yy < H; yy += 4) for (let xx = 0; xx < W; xx += 4) if (d[(yy * W + xx) * 4 + 3] > 128) {
      const tx = ox + xx * sc, ty = oy + yy * sc;
      this.bursts.push({ x: this.W / 2, y: this.H, tx, ty, vx: 0, vy: 0, life: 0, max: 600, col: this.pal[(xx >> 4) % this.pal.length], g: 0, home: true });
    }
  }
  loop(now) {
    this.raf = requestAnimationFrame(this.loop);
    if (document.hidden || this.paused) return;
    if (now - this.last < 30) return; // ~30 кадров/с хватает и бережёт батарею
    const dt = Math.min(3, (now - (this.last || now)) / 16.7); this.last = now;
    const { x, W, H, def } = this, t = (now - this.t0) / 1000;
    if (def.fireworks) { x.globalCompositeOperation = "destination-out"; x.fillStyle = "rgba(0,0,0,0.28)"; x.fillRect(0, 0, W, H); x.globalCompositeOperation = "source-over"; } // светящиеся хвосты салюта
    else x.clearRect(0, 0, W, H);
    if (def.fireworks && this.r() < 0.06 * this.intensity * dt) this.firework(W * (0.15 + this.r() * 0.7), H * (0.12 + this.r() * 0.35));
    if (def.cloud) {
      x.globalCompositeOperation = "lighter";
      for (const p of this.parts) { p.life += dt / 30; p.x += p.vx * dt; p.y += p.vy * dt; const k = Math.sin(Math.min(1, p.life / p.max) * Math.PI); if (p.life > p.max) this.spawn(p); const g = x.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.rad); g.addColorStop(0, p.col); g.addColorStop(1, "transparent"); x.globalAlpha = 0.26 * k; x.fillStyle = g; x.fillRect(p.x - p.rad, p.y - p.rad, p.rad * 2, p.rad * 2); }
      x.globalCompositeOperation = "source-over"; x.globalAlpha = 1;
    } else if (def.make) { // снег
      x.fillStyle = "#fff";
      for (const p of this.parts) { p.y += p.vy * dt; p.x += (p.vx + Math.sin(t + p.w) * 0.35) * dt; if (p.y > H + 5) { this.spawn(p); p.y = -5; } x.globalAlpha = 0.55 + 0.35 * Math.sin(p.w + t); x.beginPath(); x.arc(p.x, p.y, p.s, 0, 7); x.fill(); }
      x.globalAlpha = 1;
    } else if (this.emo) {
      for (const p of this.parts) {
        p.y += p.vy * dt; p.x += (p.vx + Math.sin(t * (def.bat ? 3 : 0.8) + p.w) * (def.bat ? 1.2 : 0.4)) * dt; p.rot += p.vr * dt;
        if (def.bounce && (p.y > H - p.s || p.y < 0)) p.vy *= -1;
        if (p.y > H + 40 || p.y < -60 || p.x < -60 || p.x > W + 60) { this.spawn(p); }
        const sp = sprite(p.e, Math.round(p.s)); x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.globalAlpha = def.twinkle ? 0.45 + 0.45 * Math.abs(Math.sin(t * 2 + p.tw)) : 0.8; x.drawImage(sp, -sp.width / 2, -sp.height / 2); x.restore();
      }
    }
    if (this.bursts.length) {
      x.globalCompositeOperation = "lighter";
      for (let i = this.bursts.length - 1; i >= 0; i--) {
        const b = this.bursts[i]; b.life += dt;
        if (b.home) { const k = Math.min(1, b.life / 70); b.x += (b.tx - b.x) * 0.08 * dt; b.y += (b.ty - b.y) * 0.08 * dt; x.globalAlpha = b.life > b.max - 120 ? (b.max - b.life) / 120 : k; }
        else { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += b.g * dt; b.vx *= 0.985; b.vy *= 0.985; x.globalAlpha = Math.max(0, 1 - b.life / b.max); }
        x.fillStyle = b.col; x.beginPath(); x.arc(b.x, b.y, b.home ? 2.6 : 2.3, 0, 7); x.fill();
        if (b.life > b.max) this.bursts.splice(i, 1);
      }
      x.globalCompositeOperation = "source-over"; x.globalAlpha = 1;
    }
    if (this.h.fx === "hanukkah") this.menorah(x, W, H, t);
    this.garland(x, W, t);
  }
  garland(x, W, t) { // провисающий провод с огоньками вверху экрана
    const n = Math.max(12, Math.round(W / 46)), sag = 14, top = 3;
    x.save(); x.strokeStyle = "rgba(40,50,40,0.55)"; x.lineWidth = 1.5; x.beginPath();
    for (let i = 0; i <= n; i++) { const px = (i / n) * W, py = top + Math.sin((i / n) * Math.PI * 6) ** 2 * sag; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke();
    x.globalCompositeOperation = "lighter";
    for (let i = 0; i < n; i++) { const L = this.lights[i % this.lights.length], px = ((i + 0.5) / n) * W, py = top + Math.sin(((i + 0.5) / n) * Math.PI * 6) ** 2 * sag + 6, on = 0.35 + 0.65 * Math.max(0, Math.sin(t * L.sp + L.ph));
      const g = x.createRadialGradient(px, py, 0, px, py, 11); g.addColorStop(0, L.c); g.addColorStop(1, "transparent"); x.globalAlpha = on * 0.9; x.fillStyle = g; x.fillRect(px - 11, py - 11, 22, 22); x.globalAlpha = Math.min(1, on + 0.2); x.fillStyle = L.c; x.beginPath(); x.ellipse(px, py, 3, 4.5, 0, 0, 7); x.fill(); }
    x.restore();
  }
  menorah(x, W, H, t) { // ханукия в углу: горит столько свечей, какой сейчас вечер праздника
    const lit = Math.max(1, Math.min(8, Math.floor((Date.now() - this.h.day) / DAY) + 1)), s = Math.min(W, 420) / 420, bx = W - 230 * s - 12, by = H - 90 * s - 12;
    x.save(); x.globalAlpha = 0.85; x.fillStyle = "#c9a54a";
    x.fillRect(bx, by + 70 * s, 220 * s, 5 * s); x.fillRect(bx + 105 * s, by + 40 * s, 10 * s, 35 * s);
    for (let i = 0; i < 9; i++) { const cx = bx + (i * 26 + 6) * s, hh = i === 4 ? 46 : 34; x.fillStyle = "#e8eefc"; x.fillRect(cx, by + (70 - hh) * s, 8 * s, hh * s); const on = i === 4 || [8, 7, 6, 5, 3, 2, 1, 0].indexOf(i) < lit; /* шамаш горит всегда, свечи — справа налево */ if (on) { x.fillStyle = `hsl(${40 + Math.sin(t * 9 + i) * 8} 100% 60%)`; x.beginPath(); x.ellipse(cx + 4 * s, by + (66 - hh) * s, 4 * s, (8 + Math.sin(t * 11 + i)) * s, 0, 0, 7); x.fill(); } }
    x.restore();
  }
  stop() { cancelAnimationFrame(this.raf); removeEventListener("resize", this.onR); this.c.remove(); }
}

// ---------- карточка поздравления ----------
export function greetCard(h, now, api, { preview = false } = {}) {
  document.querySelector("#vg-hcard")?.remove();
  const sub = typeof h.sub === "function" ? h.sub(h.year, now, h) : h.sub;
  const d = document.createElement("div"); d.id = "vg-hcard";
  const pal = h.pal;
  d.style.cssText = `position:fixed;left:50%;top:14%;transform:translateX(-50%) scale(.9);opacity:0;z-index:60;min-width:min(88vw,420px);max-width:92vw;padding:1.2em 1.4em;border-radius:1.4em;text-align:center;color:#fff;
    background:linear-gradient(135deg,${pal[0]}cc,${(pal[1] || pal[0])}cc 55%,${(pal[2] || pal[0])}cc);box-shadow:0 20px 60px #0008, inset 0 0 0 1px #fff4;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);transition:transform .45s cubic-bezier(.2,1.4,.4,1),opacity .35s;text-shadow:0 2px 8px #0006`;
  d.innerHTML = `<div style="font-size:1.6em;font-weight:800;line-height:1.2">${h.greet(h.year, now)}</div><div style="margin-top:.4em;font-size:1.05em;opacity:.95">${sub || ""}</div>
    <div style="display:flex;gap:.6em;justify-content:center;margin-top:1em"><button data-a="snd" style="border:0;border-radius:2em;padding:.6em 1.1em;font:inherit;font-weight:700;background:#fff3;color:#fff;cursor:pointer">🔊 Праздничный звук</button><button data-a="ok" style="border:0;border-radius:2em;padding:.6em 1.2em;font:inherit;font-weight:700;background:#fff;color:#222;cursor:pointer">${preview ? "Закрыть" : "Спасибо!"}</button></div>`;
  document.body.appendChild(d); requestAnimationFrame(() => { d.style.opacity = "1"; d.style.transform = "translateX(-50%) scale(1)"; });
  const close = () => { d.style.opacity = "0"; d.style.transform = "translateX(-50%) scale(.9)"; setTimeout(() => d.remove(), 400); };
  d.querySelector("[data-a=snd]").onclick = () => playSound(h.snd, h.year);
  d.querySelector("[data-a=ok]").onclick = close;
  setTimeout(close, preview ? 12000 : 20000);
  return d;
}

// ---------- запуск ----------
// api: { S, save, toast, busy() — идёт звонок, now() — текущее время (для проверки) }
export function startHolidays(api) {
  const S = api.S, now = () => (api.now ? api.now() : new Date());
  let ov = null, cur = null, chip = null, timer = null, oldAcc = null, midnightDone = false;
  addEventListener("pointerdown", () => { if (S.holSound !== false) ac(); }, { once: true, passive: true }); // iOS: звук разрешён только после касания
  const setAcc = (c) => { const r = document.documentElement; if (c) { if (oldAcc === null) oldAcc = r.style.getPropertyValue("--acc"); r.style.setProperty("--acc", c); } else if (oldAcc !== null) { oldAcc ? r.style.setProperty("--acc", oldAcc) : r.style.removeProperty("--acc"); oldAcc = null; } };
  const countdown = (h) => {
    const n = now(), mid = new Date(n.getFullYear() + 1, 0, 1), left = mid - n;
    if (h.id !== "newyear" || n.getMonth() !== 11 || n.getDate() !== 31) { chip?.remove(); chip = null; return; }
    if (!chip) { chip = document.createElement("div"); chip.id = "vg-hchip"; chip.style.cssText = "position:fixed;top:calc(env(safe-area-inset-top) + 6px);left:50%;transform:translateX(-50%);z-index:55;padding:.3em .9em;border-radius:2em;background:#0008;color:#ffd76a;font-weight:800;font-variant-numeric:tabular-nums;pointer-events:auto;cursor:pointer;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)"; chip.onclick = () => greetCard(h, n, api); document.body.appendChild(chip); }
    const s = Math.max(0, Math.floor(left / 1000));
    chip.textContent = `🎆 До ${n.getFullYear() + 1}: ${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    if (s <= 10 && s > 0) chip.style.transform = `translateX(-50%) scale(${1.2 + (10 - s) * 0.05})`;
  };
  const tick = () => {
    if (S.holidays === false) { ov?.stop(); ov = null; cur = null; setAcc(null); chip?.remove(); chip = null; return; }
    const n = now(), list = holidaysOn(n), h = list[0] || null;
    const key = h ? h.id + h.year : null;
    if (key !== cur) {
      ov?.stop(); ov = null; setAcc(null); cur = key;
      if (h) {
        ov = new Overlay(h, { intensity: S.holIntensity ?? 1 }); setAcc(h.acc);
        const seen = S.holSeen || (S.holSeen = {});
        const dayKey = key + ":" + ymd(n);
        if (!seen[key] || (h.id === "hanukkah" && !seen[dayKey])) { seen[key] = 1; seen[dayKey] = 1; api.save?.(); setTimeout(() => greetCard(h, n, api), 1800); }
      }
    }
    if (ov) ov.paused = !!api.busy?.();
    if (h) countdown(h); else { chip?.remove(); chip = null; }
    // полночь Нового года: большой салют с цифрами года
    if (h?.id === "newyear" && n.getMonth() === 0 && n.getDate() === 1 && n.getHours() === 0 && n.getMinutes() < 2 && !midnightDone && ov) {
      midnightDone = true; ov.yearText(String(n.getFullYear())); for (let i = 0; i < 6; i++) setTimeout(() => ov?.firework(innerWidth * (0.2 + Math.random() * 0.6), innerHeight * (0.15 + Math.random() * 0.3), true), i * 450);
      if (S.holSound !== false) playSound("fireworks", n.getFullYear());
      greetCard({ ...h, greet: () => `С Новым ${n.getFullYear()} годом! 🎆` }, n, api);
    }
  };
  tick(); timer = setInterval(tick, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  return {
    tick,
    restart() { ov?.stop(); ov = null; cur = null; setAcc(null); tick(); }, // после смены настроек
    preview(id, year) { // посмотреть любую тему (на 12 секунд)
      const h0 = H.find((x) => x.id === id); if (!h0) return;
      const y = year || now().getFullYear(), h = { ...h0, year: y, day: h0.date(y) || now() };
      const p = new Overlay(h, { intensity: S.holIntensity ?? 1 }); if (ov) ov.paused = true;
      if (h.fx === "fireworks") { p.yearText(String(y + 1)); for (let i = 0; i < 4; i++) setTimeout(() => p.firework(innerWidth * (0.2 + Math.random() * 0.6), innerHeight * 0.25, true), i * 500); }
      greetCard(h, now(), api, { preview: true }); if (S.holSound !== false) playSound(h.snd, y);
      setTimeout(() => { p.stop(); if (ov) ov.paused = false; }, 12000);
    },
    current: () => holidaysOn(now())[0] || null,
  };
}
