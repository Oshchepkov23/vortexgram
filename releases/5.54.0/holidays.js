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


// ---------- музыка: у каждого праздника своя мелодия (всё — давно общественное достояние) ----------
// запись: НОТА[октава][:доли] через пробел, r — пауза. Темп — долей в минуту.
const TUNES = {
  jingle: { bpm: 210, ins: "bell", key: "C", n: "E5 E5 E5:2 E5 E5 E5:2 E5 G5 C5:1.5 D5:0.5 E5:4 F5 F5 F5:1.5 F5:0.5 F5 E5 E5 E5:0.5 E5:0.5 E5 D5 D5 E5 D5:2 G5:2 E5 E5 E5:2 E5 E5 E5:2 E5 G5 C5:1.5 D5:0.5 E5:4 F5 F5 F5:1.5 F5:0.5 F5 E5 E5 E5:0.5 E5:0.5 G5 G5 F5 D5 C5:4" }, // Jingle Bells, 1857
  auld: { bpm: 96, ins: "box", key: "F", n: "C5 F5:1.5 F5:0.5 F5 A5 G5:1.5 F5:0.5 G5 A5:0.5 G5:0.5 F5:1.5 F5:0.5 A5 C6 D6:3 D6 C6:1.5 A5:0.5 A5 F5 G5:1.5 F5:0.5 G5 A5:0.5 G5:0.5 F5:1.5 D5:0.5 D5 C5 F5:3" }, // Auld Lang Syne, XVIII в.
  shchedryk: { bpm: 200, ins: "box", key: "G", n: "Bb5 A5:0.5 Bb5:0.5 G5 Bb5 A5:0.5 Bb5:0.5 G5 Bb5 A5:0.5 Bb5:0.5 G5 Bb5 A5:0.5 Bb5:0.5 G5 D6 C6:0.5 Bb5:0.5 A5 D6 C6:0.5 Bb5:0.5 A5 Bb5 A5:0.5 Bb5:0.5 G5 Bb5 A5:0.5 Bb5:0.5 G5:3" }, // «Щедрик», Леонтович 1916
  ode: { bpm: 150, ins: "box", key: "C", n: "E5 E5 F5 G5 G5 F5 E5 D5 C5 C5 D5 E5 E5:1.5 D5:0.5 D5:2 E5 E5 F5 G5 G5 F5 E5 D5 C5 C5 D5 E5 D5:1.5 C5:0.5 C5:2" }, // «Ода к радости», Бетховен
  toccata: { bpm: 72, ins: "organ", key: "D", n: "A5:0.25 G5:0.25 A5:2.5 r:0.5 G5:0.25 F5:0.25 E5:0.25 D5:0.25 C#5:1 D5:2.5 r:1 A4:0.25 G4:0.25 A4:2.5 r:0.5 E4:0.5 F4:0.5 C#4:0.5 D4:3" }, // Токката ре минор, Бах
  morning: { bpm: 126, ins: "flute", key: "E", n: "G5 E5 D5 C5 D5 E5 G5 E5 D5 C5 D5:0.5 E5:0.5 D5:0.5 E5:0.5 G5 E5 G5 A5 E5 A5 G5 E5 D5 C5:3" }, // «Утро», Григ
  canon: { bpm: 84, ins: "strings", key: "D", n: "F#5:2 E5:2 D5:2 C#5:2 B4:2 A4:2 B4:2 C#5:2 D5 C#5 B4 C#5 D5 C#5 B4 A4 G4 F#4 G4 A4 B4 A4 G4 F#4:2" }, // Канон, Пахельбель
  spring: { bpm: 140, ins: "strings", key: "E", n: "E5 G#5 G#5 G#5 F#5:0.5 E5:0.5 B5:3 B5:0.5 A5:0.5 G#5 G#5 G#5 F#5:0.5 E5:0.5 B5:3 B5:0.5 A5:0.5 G#5 A5 B5 A5 G#5 F#5:2" }, // «Весна», Вивальди
  jig: { bpm: 150, ins: "pluck", key: "C", n: "G5:0.5 F#5:0.5 E5:0.5 C5:0.5 C5:0.5 G4:0.5 C5:0.5 C5:0.5 E5:0.5 C5:0.5 E5:0.5 G5:0.5 F#5:0.5 E5:0.5 F5:0.5 D5:0.5 D5:0.5 B4:0.5 D5:0.5 D5:0.5 F5:0.5 D5:0.5 F5:0.5 A5:0.5 G5:0.5 F5:0.5 E5:0.5 C5:0.5 C5:0.5 G4:0.5 C5:0.5 C5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 C5:1.5" }, // ирландская джига
  circus: { bpm: 170, ins: "brass", key: "C", n: "C6:0.5 B5:0.5 Bb5:0.5 A5:0.5 Ab5:0.5 G5:0.5 F#5:0.5 G5:0.5 r:0.5 E5:0.5 F5:0.5 F#5:0.5 G5 C6 B5:0.5 Bb5:0.5 A5:0.5 Ab5:0.5 G5:0.5 F#5:0.5 G5:0.5 r:0.5 E5:0.5 D5:0.5 C5:2" }, // цирковой марш
  jasmine: { bpm: 96, ins: "pluck", key: "G", n: "E5 E5:0.5 G5:0.5 A5:0.5 C6:0.5 C6:0.5 A5:0.5 G5 G5:0.5 A5:0.5 G5:2 E5 E5:0.5 G5:0.5 A5:0.5 C6:0.5 C6:0.5 A5:0.5 G5 G5:0.5 A5:0.5 G5:2 G5 G5 G5 E5:0.5 G5:0.5 A5 A5 G5:2" }, // «Жасмин», китайская народная
  hijaz: { bpm: 120, ins: "pluck", key: "D", n: "D5:0.5 Eb5:0.5 F#5:0.5 G5:0.5 A5 Bb5:0.5 A5:0.5 G5 F#5:0.5 Eb5:0.5 D5:2 A5:0.5 Bb5:0.5 C6:0.5 Bb5:0.5 A5 G5:0.5 F#5:0.5 G5 Eb5:0.5 F#5:0.5 D5:3" }, // восточный лад хиджаз
  yaman: { bpm: 104, ins: "sitar", key: "C", n: "C5:0.5 D5:0.5 E5:0.5 F#5:0.5 G5:1.5 A5:0.5 G5 F#5:0.5 E5:0.5 D5 C5:2 E5:0.5 G5:0.5 A5:0.5 B5:0.5 C6:2 B5:0.5 A5:0.5 G5 E5:0.5 D5:0.5 C5:3" }, // индийская рага Яман
  freygish: { bpm: 120, ins: "box", key: "E", n: "E5 F5 G#5 A5 B5:2 A5 G#5 F5 G#5 E5:2 E5:0.5 F5:0.5 G#5:0.5 A5:0.5 B5 C6 B5 A5 G#5 F5 E5:3" }, // еврейский лад фрейгиш
  waltz: { bpm: 150, ins: "pluck", key: "A", n: "A4 C5 E5 A5:2 G5 E5 F5:2 E5 D5 C5 B4 A4:3 E5 A5 C6 E6:2 D6 C6 B5:2 A5 G#5 A5:3" }, // мексиканский вальс
  wewish: { bpm: 168, ins: "bell", key: "G", n: "D5 G5 G5:0.5 A5:0.5 G5:0.5 F#5:0.5 E5 E5 E5 A5 A5:0.5 B5:0.5 A5:0.5 G5:0.5 F#5 D5 D5 B5 B5:0.5 C6:0.5 B5:0.5 A5:0.5 G5 E5 D5:0.5 D5:0.5 E5 A5 F#5 G5:3" }, // We Wish You a Merry Christmas, народная
  deck: { bpm: 150, ins: "box", key: "C", n: "G5:1.5 F5:0.5 E5 D5 C5 D5 E5 C5 D5:0.5 E5:0.5 F5:0.5 D5:0.5 E5:1.5 D5:0.5 C5 B4 C5:2 G5:1.5 F5:0.5 E5 D5 C5 D5 E5 C5 D5:0.5 E5:0.5 F5:0.5 D5:0.5 E5:1.5 D5:0.5 C5 B4 C5:2" }, // Deck the Halls, валлийская народная
  mountain: { bpm: 150, ins: "pluck", key: "A", n: "A4:0.5 B4:0.5 C5:0.5 D5:0.5 E5:0.5 C5:0.5 E5 D#5:0.5 B4:0.5 D#5 D5:0.5 Bb4:0.5 D5 A4:0.5 B4:0.5 C5:0.5 D5:0.5 E5:0.5 C5:0.5 E5:0.5 A5:0.5 G5:0.5 E5:0.5 C5:0.5 E5:0.5 G5:2" }, // «В пещере горного короля», Григ
  elise: { bpm: 120, ins: "box", key: "A", n: "E5:0.5 D#5:0.5 E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 A4 r:0.5 C4:0.5 E4:0.5 A4:0.5 B4 r:0.5 E4:0.5 G#4:0.5 B4:0.5 C5 r:0.5 E4:0.5 E5:0.5 D#5:0.5 E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 A4 r:0.5 C4:0.5 E4:0.5 A4:0.5 B4 r:0.5 E4:0.5 C5:0.5 B4:0.5 A4:2" }, // «К Элизе», Бетховен
  holi: { bpm: 132, ins: "pluck", key: "C", n: "C5:0.5 D5:0.5 E5:0.5 G5:0.5 A5 G5:0.5 E5:0.5 D5 C5:0.5 D5:0.5 E5:2 G5:0.5 A5:0.5 C6:0.5 A5:0.5 G5 E5:0.5 D5:0.5 C5:3" }, // пентатоника
};
const TUNE_OF = { newyear: "auld", christmas: "jingle", christmas7: "jingle", lunar: "jasmine", valentine: "canon", holi: "holi", women: "spring", patrick: "jig", fools: "circus", easter: "ode", easterO: "ode", earth: "morning", fitr: "hijaz", adha: "hijaz", ukraine: "shchedryk", defenders: "shchedryk", halloween: "toccata", muertos: "waltz", diwali: "yaman", hanukkah: "freygish" };
const NOTE = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const freq = (nm) => { const m = /^([A-G][#b]?)(\d)$/.exec(nm); return m ? 440 * Math.pow(2, (NOTE[m[1]] + (+m[2] + 1) * 12 - 69) / 12) : 0; };
let BUS = null;
function bus() { // общий выход: громкость + лёгкое эхо зала
  if (BUS && BUS.ctx === AC) return BUS;
  const g = AC.createGain(); g.gain.value = 1.5;
  const conv = AC.createConvolver(), len = AC.sampleRate * 1.8, ir = AC.createBuffer(2, len, AC.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  conv.buffer = ir; const wet = AC.createGain(); wet.gain.value = 0.28;
  g.connect(AC.destination); g.connect(conv).connect(wet).connect(AC.destination);
  return (BUS = { ctx: AC, in: g });
}
function voice(ins, f, t, dur, out, vol = 1) {
  const a = AC, g = a.createGain(); g.connect(out);
  const osc = (type, mul, v) => { const o = a.createOscillator(); o.type = type; o.frequency.value = f * mul; const og = a.createGain(); og.gain.value = v; o.connect(og).connect(g); o.start(t); o.stop(t + dur + 1.6); return o; };
  const env = (atk, peak, rel) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak * vol, t + atk); g.gain.exponentialRampToValueAtTime(0.0005, t + rel); };
  if (ins === "bell") { osc("sine", 1, 0.6); osc("sine", 2.76, 0.18); osc("sine", 5.4, 0.08); osc("sine", 0.5, 0.15); env(0.005, 0.22, dur + 1.2); }
  else if (ins === "box") { osc("sine", 1, 0.7); osc("sine", 3, 0.12); osc("triangle", 2, 0.1); env(0.004, 0.2, dur + 0.9); }
  else if (ins === "organ") { const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600; g.disconnect(); g.connect(lp).connect(out); for (const [m, v] of [[0.5, 0.35], [1, 0.4], [2, 0.25], [3, 0.12], [4, 0.08]]) osc("sawtooth", m, v * 0.35); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16 * vol, t + 0.03); g.gain.setValueAtTime(0.16 * vol, t + dur * 0.95); g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 0.35); }
  else if (ins === "flute") { const o = osc("sine", 1, 0.8); osc("sine", 2, 0.06); const lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = 5; lg.gain.value = f * 0.006; lfo.connect(lg).connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 1); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.17 * vol, t + 0.06); g.gain.setValueAtTime(0.15 * vol, t + dur * 0.9); g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 0.25); }
  else if (ins === "strings") { const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800; g.disconnect(); g.connect(lp).connect(out); osc("sawtooth", 1, 0.3); osc("sawtooth", 1.004, 0.3); osc("sawtooth", 0.996, 0.25); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.11 * vol, t + 0.12); g.gain.setValueAtTime(0.1 * vol, t + dur * 0.9); g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 0.5); }
  else if (ins === "brass") { const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(600, t); lp.frequency.linearRampToValueAtTime(2400, t + 0.06); g.disconnect(); g.connect(lp).connect(out); osc("sawtooth", 1, 0.5); osc("square", 0.5, 0.15); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.13 * vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 0.2); }
  else if (ins === "sitar") { osc("sawtooth", 1, 0.25); osc("triangle", 2, 0.2); osc("sine", 1.5, 0.08); const o = g; env(0.003, 0.2, dur + 0.8); }
  else { osc("triangle", 1, 0.7); osc("sine", 2, 0.15); env(0.003, 0.22, dur + 0.6); } // pluck
}
let PLAYING = null;
export function stopMusic() { if (PLAYING) { try { PLAYING.g.gain.setTargetAtTime(0, AC.currentTime, 0.15); } catch { /* */ } clearTimeout(PLAYING.t); PLAYING = null; } }
export function playMusic(id, year = new Date().getFullYear()) {
  if (!ac()) return false; stopMusic();
  const tn = TUNES[TUNE_OF[id] || "ode"], r = rng(hashStr(id + year));
  const out = AC.createGain(); out.gain.value = { organ: 3, strings: 2, brass: 2.5, sitar: 2.4, flute: 1.2 }[tn.ins] || 1; out.connect(bus().in); // разные инструменты — одна громкость
  const beat = 60 / (tn.bpm * (0.95 + r() * 0.1)); // темп каждый год чуть другой
  let t = AC.currentTime + 0.12;
  const transpose = [0, 0, 2, -2, 5][Math.floor(r() * 5)]; // и тональность
  const notes = tn.n.split(/\s+/);
  for (const tok of notes) {
    const [nm, d] = tok.split(":"), dur = (d ? +d : 1) * beat;
    if (nm !== "r") { const f = freq(nm) * Math.pow(2, transpose / 12); if (f) voice(tn.ins, f, t, dur, out); }
    t += dur;
  }
  // тихий бас на тонику — объём звучания
  const root = freq(tn.key + "3") * Math.pow(2, transpose / 12); for (let tt = AC.currentTime + 0.12; tt < t - beat; tt += beat * 4) voice("strings", root, tt, beat * 3.6, out, 0.5);
  PLAYING = { g: out, t: setTimeout(() => (PLAYING = null), (t - AC.currentTime) * 1000 + 1500) };
  return true;
}
export const musicPlaying = () => !!PLAYING;
// ---------- фон праздника: музыка по кругу + живой звуковой фон, тихо и не мешая ----------
const PLAYLIST = {
  newyear: ["auld", "shchedryk", "jingle", "wewish"], christmas: ["jingle", "wewish", "deck", "shchedryk"], christmas7: ["shchedryk", "jingle", "deck"],
  halloween: ["toccata", "mountain"], valentine: ["canon", "elise"], easter: ["ode", "morning"], easterO: ["ode", "morning"], earth: ["morning", "ode"], women: ["spring", "elise"],
  ukraine: ["shchedryk", "ode"], defenders: ["shchedryk"],
};
const ALT_INS = { box: ["box", "bell", "pluck", "flute"], bell: ["bell", "box", "pluck"], pluck: ["pluck", "box", "flute"], organ: ["organ", "strings"], strings: ["strings", "flute", "box"], flute: ["flute", "box", "strings"], brass: ["brass", "pluck"], sitar: ["sitar", "pluck"] };
const AMB = { newyear: ["sleigh", "sparkle"], christmas: ["fire", "sleigh"], christmas7: ["fire", "sleigh"], halloween: ["wind", "owl"], easter: ["birds"], easterO: ["birds"], women: ["birds"], earth: ["birds", "stream"], diwali: ["tanpura"], fitr: ["tanpura"], adha: ["tanpura"], lunar: ["crackers"], ukraine: ["wind_soft", "birds"], defenders: ["wind_soft"], hanukkah: ["fire"], holi: ["drums"], valentine: ["fire"], muertos: ["fire"], patrick: ["drums"], fools: [] };
const INS_GAIN = { organ: 3, strings: 2, brass: 2.5, sitar: 2.4, flute: 1.2 };
function scheduleTune(tn, ins, out, r, t0) { // ставит в очередь всю мелодию, возвращает время конца
  const g = AC.createGain(); g.gain.value = INS_GAIN[ins] || 1; g.connect(out);
  const beat = 60 / (tn.bpm * (0.93 + r() * 0.12)), transpose = [0, 0, 2, -2, 5, -3][Math.floor(r() * 6)];
  let t = t0;
  for (const tok of tn.n.split(/\s+/)) { const [nm, d] = tok.split(":"), dur = (d ? +d : 1) * beat; if (nm !== "r") { const f = freq(nm) * Math.pow(2, transpose / 12); if (f) voice(ins, f, t, dur, g); } t += dur; }
  const root = freq(tn.key + "3") * Math.pow(2, transpose / 12); for (let tt = t0; tt < t - beat; tt += beat * 4) voice("strings", root, tt, beat * 3.6, g, 0.45);
  return t;
}
let NOISE = null;
const noiseBuf = () => { if (NOISE && NOISE.sampleRate === AC.sampleRate) return NOISE; const len = AC.sampleRate * 2, b = AC.createBuffer(1, len, AC.sampleRate), d = b.getChannelData(0); let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } return (NOISE = b); }; // «коричневый» шум
const white = (dur) => { const len = Math.max(1, Math.floor(AC.sampleRate * dur)), b = AC.createBuffer(1, len, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len); return b; };
class Ambience {
  constructor(kinds, out) { this.out = out; this.timers = []; this.nodes = []; for (const k of kinds) this[k]?.(); }
  every(min, max, fn) { const go = () => { fn(); this.timers.push(setTimeout(go, min + Math.random() * (max - min))); }; this.timers.push(setTimeout(go, Math.random() * min)); }
  loopNoise(type, f, q, vol, lfo) { const s = AC.createBufferSource(); s.buffer = noiseBuf(); s.loop = true; const fl = AC.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = AC.createGain(); g.gain.value = vol; s.connect(fl).connect(g).connect(this.out); s.start(); this.nodes.push(s);
    if (lfo) { const o = AC.createOscillator(), og = AC.createGain(); o.frequency.value = lfo[0]; og.gain.value = lfo[1]; o.connect(og).connect(fl.frequency); o.start(); this.nodes.push(o); const o2 = AC.createOscillator(), og2 = AC.createGain(); o2.frequency.value = lfo[0] * 0.7; og2.gain.value = vol * 0.6; o2.connect(og2).connect(g.gain); o2.start(); this.nodes.push(o2); } }
  burst(dur, type, f, vol, at = 0) { const s = AC.createBufferSource(); s.buffer = white(dur); const fl = AC.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = AC.createGain(); g.gain.value = vol; s.connect(fl).connect(g).connect(this.out); s.start(AC.currentTime + at); }
  ping(f, dur, vol, at = 0, type = "sine", glide) { const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0003, t + dur); o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.05); }
  fire() { this.loopNoise("lowpass", 420, 0.5, 0.22); this.every(70, 320, () => this.burst(0.015 + Math.random() * 0.03, "highpass", 1800 + Math.random() * 2500, 0.08 + Math.random() * 0.25)); } // камин
  wind() { this.loopNoise("bandpass", 520, 1.3, 0.5, [0.07, 320]); } // вой ветра
  wind_soft() { this.loopNoise("bandpass", 700, 0.8, 0.16, [0.05, 250]); } // ветер в поле
  stream() { this.loopNoise("highpass", 1400, 0.4, 0.05, [0.3, 400]); } // ручей
  birds() { this.every(900, 3800, () => { const n = 2 + Math.floor(Math.random() * 5), f = 2400 + Math.random() * 2400; for (let i = 0; i < n; i++) this.ping(f * (0.9 + Math.random() * 0.25), 0.07 + Math.random() * 0.06, 0.035, i * 0.11, "sine", f * (1.15 + Math.random() * 0.3)); }); } // птицы
  owl() { this.every(14000, 26000, () => { this.ping(390, 0.38, 0.09, 0, "sine", 360); this.ping(380, 0.55, 0.09, 0.55, "sine", 340); }); } // сова
  sleigh() { this.every(5000, 11000, () => { const n = 8 + Math.floor(Math.random() * 10); for (let i = 0; i < n; i++) { const f = 4800 + Math.random() * 2800; this.ping(f, 0.18, 0.018, i * 0.05 + Math.random() * 0.02); this.ping(f * 2.3, 0.1, 0.008, i * 0.05); } }); } // бубенцы саней
  sparkle() { this.every(8000, 19000, () => { this.burst(0.7, "lowpass", 260, 0.45); for (let i = 0; i < 10; i++) this.burst(0.03, "highpass", 3000, 0.08, 0.3 + Math.random() * 0.6); }); } // далёкий салют
  crackers() { this.every(12000, 24000, () => { const n = 8 + Math.floor(Math.random() * 14); for (let i = 0; i < n; i++) this.burst(0.04, "bandpass", 1500 + Math.random() * 2000, 0.25, i * (0.05 + Math.random() * 0.06)); }); } // хлопушки
  tanpura() { const play = () => { const t = [196, 261.6, 261.6, 130.8]; t.forEach((f, i) => { const o = AC.createOscillator(), lp = AC.createBiquadFilter(), g = AC.createGain(), at = AC.currentTime + i * 1.05; o.type = "sawtooth"; o.frequency.value = f; lp.type = "lowpass"; lp.frequency.value = 1400; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.03, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0003, at + 3.6); o.connect(lp).connect(g).connect(this.out); o.start(at); o.stop(at + 3.7); }); }; play(); this.timers.push(setInterval(play, 4200)); } // танпура
  drums() { let k = 0; this.timers.push(setInterval(() => { const st = k++ % 8; if (st === 0 || st === 3 || st === 6) this.ping(95, 0.22, 0.12, 0, "sine", 55); if (st === 2 || st === 5) this.burst(0.05, "bandpass", 2600, 0.07); }, 230)); } // барабанный ритм
  stop() { this.timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); for (const n of this.nodes) { try { n.stop(); } catch { /* */ } } }
}
export class Background {
  constructor(h) { this.h = h; this.r = rng(hashStr(h.id + h.year + Date.now())); this.master = AC.createGain(); this.master.gain.value = 0; this.master.connect(bus().in); this.mus = AC.createGain(); this.mus.connect(this.master); this.amb = AC.createGain(); this.amb.gain.value = 0.5; this.amb.connect(this.master); this.i = Math.floor(this.r() * 10); this.loop = 0; this.on = true; }
  start(vol) { this.ambience = new Ambience(AMB[this.h.id] || [], this.amb); this.setVol(vol, 2.5); this.next(); return this; }
  setVol(v, sec = 0.6) { try { this.master.gain.setTargetAtTime(v, AC.currentTime, sec / 3); } catch { /* */ } }
  next() {
    if (!this.on) return;
    const list = PLAYLIST[this.h.id] || [TUNE_OF[this.h.id] || "ode"], tid = list[this.i % list.length], tn = TUNES[tid];
    const alts = ALT_INS[tn.ins] || [tn.ins], ins = alts[(this.loop + Math.floor(this.i / list.length)) % alts.length]; // каждый круг — другой инструмент
    const end = scheduleTune(tn, ins, this.mus, this.r, AC.currentTime + 0.15);
    this.i++; this.loop++;
    this.timer = setTimeout(() => this.next(), (end - AC.currentTime) * 1000 + 2500 + this.r() * 3500); // небольшая тишина между мелодиями
  }
  stop() { this.on = false; clearTimeout(this.timer); this.ambience?.stop(); try { this.master.gain.setTargetAtTime(0, AC.currentTime, 0.25); } catch { /* */ } const m = this.master; setTimeout(() => { try { m.disconnect(); } catch { /* */ } }, 1500); }
}
// играет ли сейчас что-то своё (голосовое, видео, музыка в чате) — тогда фон затихает
const MEDIA = new Set();
try {
  const op = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) { MEDIA.add(this); const del = () => MEDIA.delete(this); this.addEventListener("pause", del, { once: true }); this.addEventListener("ended", del, { once: true }); return op.apply(this, a); };
} catch { /* */ }
export const mediaPlaying = () => { for (const m of MEDIA) { if (!m.isConnected && m.paused) { MEDIA.delete(m); continue; } if (!m.paused && !m.muted && m.volume > 0) return true; } return false; };

// 🎅 голоса гостей — синтез прямо в приложении (тот же звук, что и музыка), без «читалки» системы
function vowel(t, f0, dur, pan, F, vol, glide = 0.85) { // гласный звук: голосовые связки (пила) + резонансы рта (форманты)
  const o = AC.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * glide, t + dur);
  const vib = AC.createOscillator(), vg = AC.createGain(); vib.frequency.value = 5.5; vg.gain.value = f0 * 0.025; vib.connect(vg).connect(o.frequency);
  const env = AC.createGain(); env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(vol, t + 0.05); env.gain.setValueAtTime(vol, t + dur * 0.55); env.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  const mix = AC.createGain(), pn = AC.createStereoPanner ? AC.createStereoPanner() : null; if (pn) pn.pan.value = pan;
  for (const [f, q, g] of F) { const bp = AC.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = q; const gg = AC.createGain(); gg.gain.value = g; o.connect(bp).connect(gg).connect(mix); }
  mix.connect(env); (pn ? env.connect(pn) : env).connect(bus().in);
  // придых «х» перед гласным
  const n = AC.createBufferSource(); n.buffer = white(0.09); const nb = AC.createBiquadFilter(); nb.type = "bandpass"; nb.frequency.value = 1300; nb.Q.value = 0.8; const ng = AC.createGain(); ng.gain.value = vol * 0.6; n.connect(nb).connect(ng); (pn ? ng.connect(pn) : ng.connect(bus().in)); n.start(Math.max(AC.currentTime, t - 0.06));
  o.start(t); vib.start(t); o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
}
const O_FORM = [[480, 7, 1.6], [820, 9, 0.8], [2600, 12, 0.12]], A_FORM = [[760, 7, 1.4], [1250, 9, 0.8], [2700, 12, 0.12]], U_FORM = [[330, 8, 1.6], [700, 10, 0.5]];
/* 🎙 свой голос Деда Мороза: человек записывает себя, приложение делает голос ниже, басовитее и «больше» */
const SV_KEY = "vgSantaVoice"; let svBuf = null, svLoaded = false;
export const hasSantaVoice = () => { try { return !!localStorage.getItem(SV_KEY); } catch { return false; } };
export function clearSantaVoice() { try { localStorage.removeItem(SV_KEY); } catch { /* */ } svBuf = null; svLoaded = false; }
function pitchShift(x, r) { /* сдвиг высоты вниз без замедления: зёрна по 46 мс, каждое играется медленнее */
  const N = 2048, H = 512, out = new Float32Array(x.length), wsum = new Float32Array(x.length), w = new Float32Array(N);
  for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  for (let p = 0; p + N < x.length; p += H) for (let i = 0; i < N; i++) { const q = p + i * r, j = q | 0, f = q - j; out[p + i] += w[i] * (x[j] * (1 - f) + x[j + 1] * f); wsum[p + i] += w[i]; }
  for (let i = 0; i < out.length; i++) if (wsum[i] > 1e-3) out[i] /= wsum[i];
  return out;
}
export async function makeSantaVoice(blob) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)(), raw = await ctx.decodeAudioData(await blob.arrayBuffer()); ctx.close?.();
  const sr = raw.sampleRate; let x = new Float32Array(raw.length); for (let c = 0; c < raw.numberOfChannels; c++) { const d = raw.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] += d[i] / raw.numberOfChannels; }
  let a = 0, b = x.length - 1; const th = 0.02; while (a < b && Math.abs(x[a]) < th) a++; while (b > a && Math.abs(x[b]) < th) b--; /* срезаем тишину по краям */
  x = x.slice(Math.max(0, a - sr * 0.05), Math.min(x.length, b + sr * 0.15)); if (x.length < sr * 0.3) throw new Error("Слишком тихо — скажи громче");
  if (x.length > sr * 8) x = x.slice(0, sr * 8);
  const lo = pitchShift(x, 0.74), lo2 = lo;
  const off = new OfflineAudioContext(1, x.length + sr * 0.2, sr), buf = off.createBuffer(2, x.length, sr); buf.copyToChannel(lo, 0); buf.copyToChannel(lo2, 1);
  const src = off.createBufferSource(); src.buffer = buf; const split = off.createChannelSplitter(2), g1 = off.createGain(), g2 = off.createGain(), dl = off.createDelay(); g2.gain.value = 0.35; dl.delayTime.value = 0.018;
  const sum = off.createGain(), ls = off.createBiquadFilter(), hs = off.createBiquadFilter(), mid = off.createBiquadFilter(), comp = off.createDynamicsCompressor();
  ls.type = "lowshelf"; ls.frequency.value = 220; ls.gain.value = 6; mid.type = "peaking"; mid.frequency.value = 2500; mid.Q.value = 1; mid.gain.value = -3; hs.type = "highshelf"; hs.frequency.value = 6500; hs.gain.value = -6;
  comp.threshold.value = -22; comp.ratio.value = 4; src.connect(split); split.connect(g1, 0); split.connect(dl, 1); dl.connect(g2); g1.connect(sum); g2.connect(sum); sum.connect(ls).connect(mid).connect(hs).connect(comp).connect(off.destination); src.start();
  const res = await off.startRendering(), y = res.getChannelData(0); let pk = 0; for (const v of y) pk = Math.max(pk, Math.abs(v)); const k = pk > 0 ? 0.9 / pk : 1;
  const sr2 = 22050, n = Math.floor((y.length * sr2) / sr), pcm = new Int16Array(n); for (let i = 0; i < n; i++) pcm[i] = Math.max(-1, Math.min(1, y[Math.floor((i * sr) / sr2)] * k)) * 32767;
  const hdr = new DataView(new ArrayBuffer(44)), str = (o, t) => { for (let i = 0; i < 4; i++) hdr.setUint8(o + i, t.charCodeAt(i)); };
  str(0, "RIFF"); hdr.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt "); hdr.setUint32(16, 16, true); hdr.setUint16(20, 1, true); hdr.setUint16(22, 1, true); hdr.setUint32(24, sr2, true); hdr.setUint32(28, sr2 * 2, true); hdr.setUint16(32, 2, true); hdr.setUint16(34, 16, true); str(36, "data"); hdr.setUint32(40, n * 2, true);
  const bytes = new Uint8Array(44 + n * 2); bytes.set(new Uint8Array(hdr.buffer), 0); bytes.set(new Uint8Array(pcm.buffer), 44);
  let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  try { localStorage.setItem(SV_KEY, btoa(bin)); } catch { throw new Error("Не хватило места — запиши покороче"); }
  svBuf = null; svLoaded = false; return true;
}
async function santaBuf() {
  if (svLoaded) return svBuf; svLoaded = true;
  try { const b64 = localStorage.getItem(SV_KEY); if (!b64 || !ac()) return null; const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); svBuf = await AC.decodeAudioData(u.buffer); } catch { svBuf = null; }
  return svBuf;
}
export async function playSantaVoice(dir = 1) {
  const b = await santaBuf(); if (!b || !ac()) return false;
  const s = AC.createBufferSource(), g = AC.createGain(), pn = AC.createStereoPanner ? AC.createStereoPanner() : null; s.buffer = b; g.gain.value = 1.6;
  if (pn) { pn.pan.setValueAtTime(-0.5 * dir, AC.currentTime); pn.pan.linearRampToValueAtTime(0.5 * dir, AC.currentTime + b.duration); }
  s.connect(g); (pn ? g.connect(pn) : g).connect(bus().in); s.start(); return true;
}
function bells(t, dir) { /* бубенцы саней по всему пролёту */
    for (let i = 0; i < 40; i++) { const tt = t + i * 0.14 + Math.random() * 0.05, f = 4800 + Math.random() * 2600, o = AC.createOscillator(), g = AC.createGain(), pn = AC.createStereoPanner ? AC.createStereoPanner() : null;
      o.frequency.value = f; g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(0.03, tt + 0.005); g.gain.exponentialRampToValueAtTime(0.0003, tt + 0.2); if (pn) pn.pan.value = Math.max(-1, Math.min(1, -dir + (2 * dir * i) / 40));
      o.connect(g); (pn ? g.connect(pn) : g).connect(bus().in); o.start(tt); o.stop(tt + 0.25); } 
}
export function voiceFx(kind, dir = 1) {
  if (!ac()) return; const t = AC.currentTime + 0.12, pan = -0.6 * dir;
  if (kind === "santa") { if (hasSantaVoice()) { playSantaVoice(dir); bells(t, dir); return; } // Хо-хо-хо! — низкий добрый смех, сани едут слева направо (или наоборот)
    [0, 0.42, 0.84].forEach((d, i) => vowel(t + d, 118 - i * 9, 0.34, pan + dir * i * 0.35, O_FORM, 0.55));
    bells(t, dir);
  } else if (kind === "laugh") { [0, 0.2, 0.4, 0.6].forEach((d, i) => vowel(t + d, 210 - i * 12, 0.16, pan, A_FORM, 0.4, 0.92)); }
  else if (kind === "ghost") { vowel(t, 260, 1.8, pan, U_FORM, 0.5, 1.6); vowel(t + 1.9, 180, 0.35, -pan, U_FORM, 0.6, 0.7); }
  else sceneSound(kind, 1, t);
}
/* звуки сцен и гостей: колядка, гонг, хлопушки, сердцебиение, арфа… */
const SHCH = [466.16, 440, 466.16, 392]; // «Щедрик» (Леонтович, 1916) — знаменитые 4 ноты
export function sceneSound(kind, v = 1, t0) {
  if (!ac()) return; const t = t0 ?? AC.currentTime + 0.02;
  try {
    switch (kind) {
      case "bell": { const f = v >= 1 ? 1046.5 : 784; [1, 2.76, 5.4].forEach((k, i) => tone(f * k, t, 1.8 - i * 0.5, i ? "sine" : "triangle", 0.1 / (i + 1))); break; }
      case "carol": for (let r = 0; r < 3; r++) SHCH.forEach((f, i) => { const tt = t + (r * 4 + i) * 0.2; tone(f, tt, 0.5, "triangle", 0.12); tone(f * 2, tt, 0.3, "sine", 0.03); tone(f * 2.76, tt, 0.6, "sine", 0.02); }); break;
      case "chime": [1, 1.25, 1.5, 2].forEach((k, i) => tone(880 * k, t + i * 0.08, 1.2, "triangle", 0.06)); break;
      case "snow": noise(t, 0.6, 0.04, 5200, 0.6); tone(2637, t + 0.1, 0.5, "sine", 0.015); break;
      case "gong": { [1, 1.51, 2.32, 3.1].forEach((k, i) => tone(98 * k, t, 3.5 - i * 0.6, "sine", 0.16 / (i + 1))); noise(t, 1.2, 0.03, 900, 0.8); break; }
      case "coins": for (let i = 0; i < 9; i++) tone(2400 + Math.random() * 1800, t + i * 0.06 + Math.random() * 0.03, 0.25, "square", 0.02); break;
      case "pop": { noise(t, 0.08, 0.22, 1400, 0.9); const o = tone(160, t, 0.12, "sine", 0.2); o.frequency.exponentialRampToValueAtTime(60, t + 0.1); break; }
      case "thump": for (const [d, f] of [[0, 62], [0.16, 55]]) { const o = tone(f, t + d, 0.22, "sine", 0.5); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + d + 0.2); } break;
      case "pluck": { const P = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]; tone(P[Math.abs(v | 0) % 6], t, 0.7, "triangle", 0.09); break; }
      case "harp": [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5].forEach((f, i) => tone(f, t + i * 0.055, 1.1, "triangle", 0.06)); break;
      case "whoosh": { const a = AC, len = Math.floor(a.sampleRate * 0.5), b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
        const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; f.type = "bandpass"; f.Q.value = 2; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(3200, t + 0.45); g.gain.value = 0.18; s.connect(f).connect(g).connect(bus().in); s.start(t); break; }
      case "dragon": for (let i = 0; i < 12; i++) { const tt = t + i * 0.25; const o = tone(i % 4 === 3 ? 90 : 70, tt, 0.35, "sine", 0.35); o.frequency.exponentialRampToValueAtTime(40, tt + 0.3); noise(tt, 0.12, 0.08, 300, 0.8); if (i % 2) noise(tt + 0.12, 0.5, 0.05, 6000, 0.7); } break; // барабаны и тарелки
      case "cupid": sceneSound("harp", 1, t); [1318.5, 1568, 2093].forEach((f, i) => tone(f, t + 0.5 + i * 0.1, 1.2, "sine", 0.04)); break;
    }
  } catch { /* */ }
}
export function say(text) { // «Хо-хо-хо!» — голосом устройства
  try { const u = new SpeechSynthesisUtterance(text); u.lang = "ru-RU"; u.pitch = 0.3; u.rate = 0.85; u.volume = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* */ }
}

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
const VISITORS = { // кто пролетает в какой праздник и что говорит
  christmas: { seq: ["🦌", "🦌", "🦌", "🛷"], fx: "santa", say: "С Рождеством!", trail: "✨", faceLeft: true },
  christmas7: { seq: ["🌟", "🧒", "👧", "🧑"], fx: "carol", say: "Христос рождается!", trail: "✨", faceLeft: true }, // колядники со звездой
  newyear: { seq: ["🦌", "🦌", "🛷", "🎅"], fx: "santa", say: "С Новым годом!", trail: "❄️", faceLeft: true },
  lunar: { seq: ["🐲", "🐉", "🐉", "🐉", "🥁"], fx: "dragon", trail: "🧨", faceLeft: true }, // танец дракона
  valentine: { seq: ["👼", "💘"], fx: "cupid", trail: "💗", y: 0.3 },
  women: { seq: ["💐"], trail: "🌸", y: 0.3 },
  patrick: { seq: ["🌈", "🍀"], trail: "🪙", y: 0.12 },
  fools: { seq: ["🤡", "🎈", "🎈"], fx: "laugh", trail: "🎉" },
  easter: { seq: ["🐰"], hop: true, trail: "🌸", faceLeft: true },
  easterO: { seq: ["🐰"], hop: true, trail: "🌸", faceLeft: true },
  earth: { seq: ["🦋", "🦋"], trail: "🌱", y: 0.35 },
  fitr: { seq: ["🌙"], trail: "⭐", y: 0.1 },
  adha: { seq: ["🌙"], trail: "⭐", y: 0.1 },
  ukraine: { seq: ["🕊️"], trail: "💛", y: 0.2 },
  defenders: { seq: ["🕊️"], trail: "💙", y: 0.2 },
  halloween: { seq: ["🧙", "🧹"], fx: "ghost", trail: "🦇", faceLeft: true },
  muertos: { seq: ["💀", "🎸"], trail: "🌼" },
  diwali: { seq: ["🪔", "✨"], trail: "💫", y: 0.25 },
  hanukkah: { seq: ["🕎"], trail: "✨", y: 0.2 },
  holi: { seq: ["🎨", "💦"], trail: "🌈", y: 0.25 },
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
    this.def = FXDEF[h.fx] || FXDEF.snow; this.parts = []; this.bursts = []; this.pops = []; this.guest = null; this.t0 = performance.now(); this.last = 0;
    const reduce = matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.n = Math.round(this.def.n * this.intensity * (reduce ? 0.35 : 1) * (0.85 + r() * 0.3));
    this.emo = this.def.emo ? this.def.emo.slice().sort(() => r() - 0.5).slice(0, Math.max(2, this.def.emo.length - Math.floor(r() * 2))) : null; // набор значков тоже свой каждый год
    this.resize(); this.onR = () => this.resize(); addEventListener("resize", this.onR);
    this.lights = Array.from({ length: 40 }, (_, i) => ({ c: this.pal[i % this.pal.length], ph: r() * 6, sp: 1.5 + r() * 2.5 })); // гирлянда в цветах праздника
    for (let i = 0; i < this.n; i++) this.parts.push(this.spawn({}, true));
    this.loop = this.loop.bind(this); this.raf = requestAnimationFrame(this.loop);
  }
  // 🛷 «гости»: время от времени через экран пролетает герой праздника
  visit() {
    const V = VISITORS[this.h.id] || VISITORS[this.h.fx]; if (!V) return null;
    const dir = this.r() < 0.5 ? 1 : -1;
    this.guest = { V, dir, t0: performance.now(), dur: V.dur || 7000, y: this.H * (V.y ?? 0.16) };
    return V;
  }
  drawGuest(x, now) {
    const g = this.guest; if (!g) return;
    const k = (now - g.t0) / g.dur; if (k > 1) { this.guest = null; return; }
    const W = this.W, sz = Math.round(Math.min(W, 700) / 11), span = g.V.seq.length * sz * 0.85;
    const px = g.dir > 0 ? -span + k * (W + span * 2) : W + span - k * (W + span * 2);
    for (let i = 0; i < g.V.seq.length; i++) {
      const e = g.V.seq[i], off = (g.dir > 0 ? -i : i) * sz * 0.85, bob = g.V.hop ? -Math.abs(Math.sin(k * 30 + i)) * sz * 0.6 : Math.sin(k * 12 + i * 0.7) * sz * 0.12;
      const py = (g.V.hop ? this.H - sz * 0.9 : g.y + Math.sin(k * Math.PI * 2) * sz * 0.5) + bob;
      const sp = sprite(e, sz); x.save(); x.translate(px + off, py); if ((g.dir < 0) !== !!g.V.faceLeft) x.scale(-1, 1); x.drawImage(sp, -sp.width / 2, -sp.height / 2); x.restore();
      if (i === 0 && this.r() < 0.6) this.pops.push({ x: px + off - g.dir * sz * 0.4, y: py, vx: -g.dir * (0.5 + this.r()), vy: this.r() - 0.2, life: 0, max: 40, e: g.V.trail || "✨", s: 14 });
    }
  }
  celebrate() { // слово-праздник в сообщении — экран отвечает
    if (this.def.fireworks) { for (let i = 0; i < 5; i++) setTimeout(() => this.firework(this.W * (0.2 + this.r() * 0.6), this.H * (0.2 + this.r() * 0.3), i === 2), i * 260); return; }
    const set = this.emo || ["✨", "🎉"];
    for (let i = 0; i < 34; i++) { const a = -Math.PI / 2 + (this.r() - 0.5) * 1.6, v = 6 + this.r() * 9; this.pops.push({ x: this.W / 2 + (this.r() - 0.5) * this.W * 0.3, y: this.H - 60, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.18, life: 0, max: 80 + this.r() * 40, e: set[Math.floor(this.r() * set.length)], s: 24 + this.r() * 18 }); }
  }
  tap(px, py) { // касание — щепотка праздничных значков разлетается из пальца
    const set = this.emo || ["✨", "🎉", "⭐"];
    for (let i = 0; i < 7; i++) { const a = this.r() * Math.PI * 2, v = 2 + this.r() * 4; this.pops.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, g: 0.15, life: 0, max: 45 + this.r() * 20, e: set[Math.floor(this.r() * set.length)], s: 18 + this.r() * 10 }); }
    if (this.def.fireworks) this.firework(px, py, false);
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
    this.drawGuest(x, now);
    for (let i = this.pops.length - 1; i >= 0; i--) { const p = this.pops[i]; p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; const sp = sprite(p.e, Math.round(p.s)); x.globalAlpha = Math.max(0, 1 - p.life / p.max); x.drawImage(sp, p.x - sp.width / 2, p.y - sp.height / 2); if (p.life > p.max) this.pops.splice(i, 1); }
    x.globalAlpha = 1;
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


// ---------- праздничный интерфейс: каждый праздник украшает само приложение ----------
// badge — значок на аватарках; hang — что висит под шапками; corner — «сцена» в углу чата; wall — узор фона чата;
// cap — снежные шапки; flags — флажки-гирлянда; web — паутина; splash — пятна красок; ph — подсказка в поле ввода;
// words — слова в сообщении, на которые экран отвечает салютом/сердечками и т.п.
const DECOR = {
  newyear: { badge: "❄️", cap: true, hang: ["⭐", "🎄", "🔔", "❄️", "🎁", "🔔"], corner: ["🎄", "🎁", "🎁"], wall: ["❄️", "✨", "🎄"], ph: (d) => d.getMonth() === 0 ? "С Новым годом! Напиши что-нибудь…" : "С наступающим! Напиши что-нибудь…", empty: ["🎄", (d) => d.getMonth() === 0 ? `С Новым ${d.getFullYear()} годом!` : `Скоро ${d.getFullYear() + 1}!`], words: /с\s*нов(ым|ым\s*год)|нов(ым|ий|ого)\s*(год|рок)|наступающ|happy\s*new\s*year|з\s*новим/i },
  christmas: { badge: "🎄", cap: true, hang: ["🔔", "⭐", "🕯️", "🔔"], corner: ["🎄", "⛄", "🎁"], wall: ["❄️", "⭐"], ph: () => "С Рождеством! Напиши что-нибудь…", empty: ["⛄", () => "С Рождеством!"], words: /рождеств|різдв|merry\s*christmas/i },
  christmas7: { badge: "🎄", cap: true, hang: ["🔔", "⭐", "🔔"], corner: ["🎄", "⛄"], wall: ["❄️", "⭐"], ph: () => "С Рождеством! Напиши что-нибудь…", empty: ["⛄", () => "С Рождеством!"], words: /рождеств|різдв/i },
  lunar: { badge: "🧧", hang: ["🏮", "🏮", "🧧", "🏮", "🏮"], long: true, corner: ["🐉", "🧧", "🍊"], wall: ["🏮", "✨"], ph: () => "Счастливого Лунного Нового года!", empty: ["🏮", () => "С Лунным Новым годом!"], words: /лунн|китайск.*год|lunar|新年|春节/i },
  valentine: { badge: "❤️", hang: ["💖", "💘", "💖", "💗"], corner: ["💝", "🌹"], wall: ["💗", "💕"], ph: () => "Напиши что-нибудь тёплое 💌", empty: ["💘", () => "С Днём влюблённых!"], words: /люблю|кохаю|love|❤|💕|💖|валентин/i },
  holi: { badge: "🎨", splash: true, corner: ["🎨", "💦"], wall: ["🎨", "🌈"], ph: () => "Счастливого Холи! 🎨", empty: ["🎨", () => "Счастливого Холи!"], words: /холи|holi|краск/i },
  women: { badge: "🌷", hang: ["🌷", "🌸", "🌷"], corner: ["💐", "🌷"], wall: ["🌸", "🌷"], ph: () => "С 8 Марта! Напиши что-нибудь…", empty: ["💐", () => "С 8 Марта!"], words: /8\s*марта|с\s*праздник|весн|з\s*8/i },
  patrick: { badge: "🍀", hang: ["🍀", "🎩", "🍀"], corner: ["🌈", "🪙", "🍀"], wall: ["🍀", "☘️"], ph: () => "Удачи! 🍀", empty: ["🍀", () => "С Днём святого Патрика!"], words: /удач|luck|патрик/i },
  fools: { badge: "🤡", hang: ["🎈", "🎉", "🎈"], corner: ["🤡", "🎈"], wall: ["😂", "🎈"], ph: () => "Пошути что-нибудь 😄", empty: ["🤡", () => "С Днём смеха!"], words: /ха(ха)+|лол|😂|🤣|шутк|прикол/i, wobble: true },
  easter: { badge: "🐣", hang: ["🥚", "🌸", "🥚", "🌸"], corner: ["🧺", "🥚", "🐰"], wall: ["🌸", "🥚"], ph: () => "Христос Воскрес! Напиши что-нибудь…", empty: ["🧺", () => "Светлой Пасхи!"], words: /христос\s*воскрес|воистину|пасх|великд/i },
  easterO: { badge: "🐣", hang: ["🥚", "🌸", "🥚", "🌸"], corner: ["🧺", "🥚", "🐰"], wall: ["🌸", "🥚"], ph: () => "Христос Воскрес! Напиши что-нибудь…", empty: ["🧺", () => "Светлой Пасхи!"], words: /христос\s*воскрес|воистину|пасх|великд/i },
  earth: { badge: "🌱", hang: ["🍃", "🌍", "🍃"], corner: ["🌳", "🌻"], wall: ["🍃", "🌱"], ph: () => "Береги Землю 🌍", empty: ["🌍", () => "С Днём Земли!"], words: /земл|природ|планет/i },
  fitr: { badge: "🌙", hang: ["🏮", "🌙", "🏮"], long: true, corner: ["🕌", "🌙"], wall: ["⭐", "🌙"], ph: () => "Ид мубарак! 🌙", empty: ["🌙", () => "Ид мубарак!"], words: /ид\s*мубарак|eid|байрам/i },
  adha: { badge: "🌙", hang: ["🏮", "🌙", "🏮"], long: true, corner: ["🕌", "🌙"], wall: ["⭐", "🌙"], ph: () => "Ид мубарак! 🌙", empty: ["🌙", () => "Ид мубарак!"], words: /ид\s*мубарак|eid|байрам/i },
  ukraine: { badge: "💛", flags: ["#0057b7", "#ffd700"], corner: ["🌻", "🌾", "🇺🇦"], wall: ["💙", "💛"], ph: () => "Слава Україні! 💙💛", empty: ["🇺🇦", () => "З Днем Незалежності!"], words: /слава\s*україн|героям\s*слава|незалежн|україн/i },
  defenders: { badge: "💙", flags: ["#0057b7", "#ffd700"], corner: ["🌻", "🛡️", "🇺🇦"], wall: ["💙", "💛"], ph: () => "Дякуємо захисникам 💙💛", empty: ["🛡️", () => "З Днем захисників і захисниць!"], words: /слава\s*україн|героям\s*слава|захисник|дякую/i },
  halloween: { badge: "🎃", web: true, hang: ["🦇", "🕷️", "🦇"], long: true, corner: ["🎃", "🕯️", "👻"], wall: ["🦇", "🎃"], ph: () => "Сладость или гадость? 🎃", empty: ["🎃", () => "Счастливого Хэллоуина!"], words: /бу+!|страш|хэллоуин|хеловін|halloween|тыкв|гарбуз/i, dark: true },
  muertos: { badge: "🌼", flags: ["#ff4f8b", "#ff9a1f", "#7b3fff", "#3fd8ff", "#7dff5f"], corner: ["💀", "🌼", "🕯️"], wall: ["🌼", "💀"], ph: () => "Día de los Muertos 🌼", empty: ["💀", () => "Día de los Muertos"], words: /muertos|мёртв|мертв/i },
  diwali: { badge: "🪔", hang: ["🪔", "✨", "🪔", "✨"], corner: ["🪔", "🪔", "🌺"], wall: ["✨", "🪔"], ph: () => "Счастливого Дивали! 🪔", empty: ["🪔", () => "Счастливого Дивали!"], words: /дивали|diwali|свет/i },
  hanukkah: { badge: "🕎", hang: ["✨", "⭐", "✨"], corner: ["🍩", "🪙"], wall: ["⭐", "✨"], ph: () => "Хаг Ханука самеах! 🕎", empty: ["🕎", () => "Хаг Ханука самеах!"], words: /ханук|hanukkah|chanukah/i },
};
/* 🎨 Весь интерфейс под праздник: цвета приложения, меню ☰, окна, кнопки, шапки, пузыри, поля, прокрутка.
   [фон, панели, наведение, выбор, текст, тусклый, акцент, акцент-2, входящие, свои, рамки, узор-строка, радиус, заголовки курсивом] */
const UI = {
  newyear:   ["#0b1426", "#0f1e38", "#16294b", "#1e3a6b", "#f4f8ff", "#9fb3d1", "#ffd76a", "#ff5a6e", "#12233f", "#1f3f73", "#203a62", "❄️ ✨ 🎄 ✨ ❄️", 18, 1],
  christmas: ["#0f1a12", "#142619", "#1c3322", "#7a1c24", "#fff6ee", "#b8c9b5", "#e8434f", "#3fbf6a", "#17301e", "#5c1920", "#24402b", "🎄 🔔 ⭐ 🔔 🎄", 16, 1],
  christmas7:["#12130f", "#1b1d14", "#26291c", "#5d4a1c", "#fff8e8", "#cfc6a8", "#f2b84b", "#d23a3a", "#1f2216", "#4d3c16", "#34361f", "⭐ 🕯️ 🎄 🕯️ ⭐", 16, 1],
  lunar:     ["#1a0707", "#2a0b0b", "#3a1010", "#8a1414", "#fff4e0", "#e0b8a0", "#ffcc33", "#ff3b2f", "#331010", "#7a1212", "#4a1616", "🏮 🧧 🐉 🧧 🏮", 6, 0],
  valentine: ["#1a0a12", "#2a0f1d", "#3a1528", "#8c1f4d", "#fff0f6", "#e3a9c2", "#ff4f8b", "#ff9ec0", "#32122a", "#7a1f49", "#4a1a33", "💖 💘 🌹 💘 💖", 24, 1],
  holi:      ["#150b24", "#211236", "#2e1a4a", "#6a2fb0", "#ffffff", "#c9b6e8", "#ff3fa4", "#ffd23f", "#26163f", "#1f4a7a", "#3a2560", "🎨 💦 🌈 💦 🎨", 20, 0],
  women:     ["#1c0f16", "#2a1621", "#3a1f2e", "#a0406a", "#fff5f8", "#e8bccd", "#ff7aa8", "#ffd1e0", "#331b28", "#7e3556", "#4a2a3b", "🌷 🌸 💐 🌸 🌷", 22, 1],
  patrick:   ["#07170d", "#0c2415", "#12331e", "#1e6b3a", "#f0fff4", "#a8d4b4", "#2fbf5e", "#ffd76a", "#0f2c19", "#1d5c33", "#18402a", "🍀 🌈 🪙 🌈 🍀", 14, 0],
  fools:     ["#14121f", "#1f1b33", "#2b2547", "#5a3fb0", "#ffffff", "#c2b9e0", "#ffb52e", "#5fd0ff", "#241f3d", "#6a3a9a", "#342c55", "🤡 🎈 😂 🎈 🤡", 26, 0],
  easter:    ["#171628", "#211f38", "#2c2a4a", "#6b55c9", "#ffffff", "#c9c2ea", "#b79bff", "#ffd6e8", "#26243f", "#5a4aa8", "#36335a", "🐣 🌸 🥚 🌸 🐣", 22, 1],
  easterO:   ["#161a28", "#1f2538", "#2a314a", "#8a5ac9", "#ffffff", "#c6cbe8", "#ffb3d1", "#ffe38a", "#242a3f", "#6a4aa8", "#343a5a", "🕊️ 🌸 🥚 🌸 🕊️", 22, 1],
  earth:     ["#081510", "#0d2219", "#133024", "#1f6b4a", "#f0fff7", "#a6d1bd", "#38b26a", "#3fa7ff", "#0f2b20", "#1c5a44", "#1a3d2f", "🌍 🍃 🌱 🍃 🌍", 18, 0],
  fitr:      ["#061a17", "#0a2622", "#10342f", "#157a68", "#f2fffb", "#a8d6cc", "#ffd76a", "#2fb39a", "#0e2f2a", "#136b5c", "#174a42", "🌙 ⭐ 🕌 ⭐ 🌙", 14, 0],
  adha:      ["#07181a", "#0b2428", "#113238", "#1a6f7a", "#f2fdff", "#a8d2d6", "#ffd76a", "#35b5c2", "#0e2c30", "#16606b", "#18464d", "🌙 ✨ 🕌 ✨ 🌙", 14, 0],
  ukraine:   ["#0a1424", "#0f1f38", "#152a4d", "#0057b7", "#ffffff", "#a9bcd8", "#ffd500", "#2f7de1", "#12233f", "#0b4a99", "#1d355c", "💙 🌻 🇺🇦 🌻 💛", 14, 0],
  defenders: ["#0b1220", "#111b2e", "#182640", "#0057b7", "#ffffff", "#a7b6cf", "#ffd500", "#4f7a3a", "#142036", "#1a4a7a", "#22324e", "🛡️ 💙 🇺🇦 💛 🛡️", 10, 0],
  halloween: ["#0d0a12", "#17111f", "#22182e", "#5a2a8a", "#f6eeff", "#b9a7cf", "#ff7b1c", "#8a3fff", "#1d1528", "#6b3310", "#2e2240", "🦇 🎃 🕷️ 🎃 🦇", 6, 0],
  muertos:   ["#140b18", "#211226", "#2e1a36", "#a0346a", "#fff5ea", "#dcb9cf", "#ff9a1f", "#ff4f8b", "#26152d", "#7a2a55", "#3d2247", "💀 🌼 🕯️ 🌼 💀", 16, 0],
  diwali:    ["#170d05", "#26150a", "#351f10", "#a0521a", "#fff7e8", "#e3c7a2", "#ffb02e", "#ff5f3f", "#2d1a0d", "#7a3a12", "#4a2c14", "🪔 ✨ 🌺 ✨ 🪔", 16, 1],
  hanukkah:  ["#08122a", "#0d1b3d", "#142552", "#1f4fa8", "#f4f8ff", "#a9bde3", "#7fb0ff", "#ffd76a", "#112043", "#1b3f88", "#1c3262", "🕎 ⭐ ✨ ⭐ 🕎", 14, 0],
};
const lum = (hex) => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
/* узорные ленты вместо строки эмодзи: вышиванка, китайский «меандр», кружево с сердечками */
const STRIP = {
  christmas7: () => { let g = ""; const cell = (cx, cy, c) => { g += `<rect x='${cx}' y='${cy}' width='2' height='2' fill='${c}'/>`; };
    for (let k = 0; k < 2; k++) { const ox = k * 24; for (let i = 0; i < 6; i++) { cell(ox + 12 - i * 2, 2 + i * 2, "%23c8102e"); cell(ox + 12 + i * 2, 2 + i * 2, "%23c8102e"); cell(ox + 12 - i * 2, 22 - i * 2, "%23c8102e"); cell(ox + 12 + i * 2, 22 - i * 2, "%23c8102e"); }
      cell(ox + 12, 12, "%23111"); cell(ox + 10, 12, "%23111"); cell(ox + 14, 12, "%23111"); cell(ox + 12, 10, "%23111"); cell(ox + 12, 14, "%23111"); cell(ox + 2, 12, "%23111"); cell(ox + 22, 12, "%23111"); }
    return [`<svg xmlns='http://www.w3.org/2000/svg' width='48' height='26'>${g}</svg>`, 48, 26]; },
  lunar: () => [`<svg xmlns='http://www.w3.org/2000/svg' width='28' height='16'><path d='M1 15V1h12v10H5V5h4v2' fill='none' stroke='%23ffcc33' stroke-width='2'/><path d='M27 1v14H15V5h8v6h-4V9' fill='none' stroke='%23ffcc33' stroke-width='2'/></svg>`, 28, 16],
  valentine: () => [`<svg xmlns='http://www.w3.org/2000/svg' width='30' height='16'><path d='M0 2Q7.5 16 15 2T30 2' fill='none' stroke='%23ffc2d6' stroke-width='1.5'/><circle cx='7.5' cy='9' r='1.3' fill='%23ffc2d6'/><circle cx='22.5' cy='9' r='1.3' fill='%23ffc2d6'/><path d='M15 12c-2-1.6-3.4-2.8-3.4-4a1.7 1.7 0 0 1 3.4-.6a1.7 1.7 0 0 1 3.4 .6c0 1.2-1.4 2.4-3.4 4z' fill='%23ff4f8b'/></svg>`, 30, 16],
};
function uiCss(id) {
  const u = UI[id]; if (!u) return "";
  const [bg, side, hover, sel, fg, dim, acc, acc2, inn, out, border, orn, rad, it] = u, onAcc = lum(acc) > 0.45 ? "#1a1208" : "#ffffff", B = `body.hol-${id}`;
  const head = it ? `font-family:VGHandUI,Georgia,serif;font-style:italic;letter-spacing:.01em` : id === "halloween" || id === "lunar" ? "letter-spacing:.06em;text-transform:uppercase" : "";
  return `
@font-face{font-family:VGHandUI;src:url(${new URL("./fonts/lora-italic.woff", import.meta.url)}) format("woff");font-display:swap}
html ${B}{--bg:${bg};--side:${side};--hover:${hover};--sel:${sel};--fg:${fg};--dim:${dim};--acc:${acc};--acc2:${acc2};--in:${inn};--out:${out};--border:${border};--hrad:${rad}px}
html ${B}.contrast{--bg:#000;--side:#000;--hover:#1c1c1c;--sel:color-mix(in srgb,${acc} 55%,#000);--fg:#fff;--dim:#e6e6e6;--acc:${acc};--acc2:${acc2};--in:#161616;--out:color-mix(in srgb,${acc2} 45%,#000);--border:${acc}}
${B} #sidehead,${B} #chathead{background:linear-gradient(100deg,color-mix(in srgb,${acc} 16%,var(--side)),var(--side) 45%,color-mix(in srgb,${acc2} 14%,var(--side)))}
${B} #side{background:linear-gradient(180deg,var(--side),color-mix(in srgb,${acc} 6%,var(--side)))}
${B} #inputbar{background:linear-gradient(0deg,color-mix(in srgb,${acc} 10%,var(--side)),var(--side))}
${B} .menu{border:1.5px solid color-mix(in srgb,${acc} 60%,transparent);border-radius:var(--hrad);box-shadow:0 14px 44px #000a,0 0 0 1px color-mix(in srgb,${acc2} 25%,transparent),0 0 26px color-mix(in srgb,${acc} 22%,transparent);background:linear-gradient(170deg,color-mix(in srgb,${acc} 12%,var(--side)),var(--side) 40%,color-mix(in srgb,${acc2} 10%,var(--side)))}
${B} .menu::before{content:"${orn}";display:block;text-align:center;font-size:.85em;letter-spacing:.25em;padding:.15em 0 .35em;opacity:.95;pointer-events:none}
${B} .menu div{border-radius:calc(var(--hrad) * .6)}
${B} .menu div:hover,${B} .menu div:active{background:linear-gradient(90deg,color-mix(in srgb,${acc} 38%,transparent),color-mix(in srgb,${acc2} 14%,transparent));color:var(--fg)}
${B} .box{border:1.5px solid color-mix(in srgb,${acc} 55%,transparent);border-radius:calc(var(--hrad) + 4px);box-shadow:0 22px 70px #000b,0 0 34px color-mix(in srgb,${acc} 20%,transparent),inset 0 1px 0 color-mix(in srgb,${acc} 30%,transparent);background:radial-gradient(120% 60% at 50% 0%,color-mix(in srgb,${acc} 14%,var(--side)),var(--side) 60%)}
${B} .box::before{content:"${orn}";display:block;text-align:center;font-size:.9em;letter-spacing:.3em;margin:-.2em 0 .3em;opacity:.95}
${STRIP[id] ? (() => { const [svg, w, h] = STRIP[id](); const u = `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/#/g, "%23").replace(/</g, "%3C").replace(/>/g, "%3E")}")`;
  return `${B} .menu::before,${B} .box::before{content:"";height:${h}px;margin:-.1em -.2em .45em;background:${u} repeat-x center/${w}px ${h}px;opacity:1;letter-spacing:0}`; })() : ""}
${B} .box h2{color:${acc};text-shadow:0 0 14px color-mix(in srgb,${acc} 45%,transparent);${head}}
${B} button{border-color:color-mix(in srgb,${acc} 70%,transparent);border-radius:calc(var(--hrad) * .7)}
${B} button.main{background:linear-gradient(135deg,${acc},${acc2});color:${onAcc};box-shadow:0 6px 18px color-mix(in srgb,${acc} 35%,transparent)}
${B}.contrast button.main{color:${onAcc}}
${B} .badge{background:linear-gradient(135deg,${acc},${acc2});color:${onAcc}}
${B} input:focus,${B} textarea:focus,${B} select:focus{outline:none;border-color:${acc};box-shadow:0 0 0 3px color-mix(in srgb,${acc} 30%,transparent)}
${B} input[type=checkbox],${B} input[type=radio],${B} input[type=range],${B} progress{accent-color:${acc}}
${B} ::selection{background:color-mix(in srgb,${acc} 55%,transparent);color:#fff}
${B} ::-webkit-scrollbar{width:10px;height:10px} ${B} ::-webkit-scrollbar-thumb{background:color-mix(in srgb,${acc} 55%,transparent);border-radius:10px} ${B} ::-webkit-scrollbar-track{background:transparent}
${B} *{scrollbar-color:color-mix(in srgb,${acc} 55%,transparent) transparent}
${B} .chat.sel,${B} .chat.active{background:linear-gradient(90deg,color-mix(in srgb,${acc} 30%,var(--sel)),var(--sel))}
${B} .row.in .bub{border:1px solid color-mix(in srgb,${acc2} 18%,transparent)}
${B} .row.out .bub{background-color:var(--out);border:1px solid color-mix(in srgb,${acc} 25%,transparent)}
${B} #search{box-shadow:inset 0 0 0 1px color-mix(in srgb,${acc} 30%,transparent)}
${B} #emptychat h2,${B} #emptychat b{color:${acc};${head}}
${B} #lock{background:radial-gradient(120% 80% at 50% 10%,color-mix(in srgb,${acc} 18%,var(--bg)),var(--bg) 70%)}
`;
}
const svgUrl = (inner, w = 120, h = 120) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>${inner}</svg>`)}")`;
export function applyDecor(h, pal, now) {
  removeDecor();
  const D = DECOR[h.id]; if (!D) return;
  const css = [], els = [];
  const add = (parent, html, cls) => { const p = document.querySelector(parent); if (!p) return; const e = document.createElement("div"); e.className = "hdeco " + (cls || ""); e.innerHTML = html; p.appendChild(e); els.push(e); return e; };
  css.push(uiCss(h.id)); // весь интерфейс в цветах праздника
  { const m = document.querySelector('meta[name="theme-color"]'); if (m && UI[h.id]) { m.dataset.hold ??= m.content; m.content = UI[h.id][1]; } }
  css.push(`#lock.peek .hdeco{opacity:.4;filter:saturate(.6)} body:has(#lock:not(.hidden)) #vg-holiday{opacity:.3}`); // на экране пароля частицы тише — клавиши видно
  css.push(`#sidehead,#chathead,#inputbar,#main{position:relative} .hdeco{position:absolute;pointer-events:none;z-index:6} @media (prefers-reduced-motion:reduce){.hdeco *{animation:none!important}}`);
  // значок на аватарках
  css.push(`.chat .ava,#chathead .ava,#cava{position:relative} .chat .ava::after,#cava::after{content:"${D.badge}";position:absolute;right:-.25em;top:-.3em;font-size:.62em;filter:drop-shadow(0 1px 2px #0008);animation:hbob 3s ease-in-out infinite}`);
  css.push(`@keyframes hbob{0%,100%{transform:translateY(0) rotate(-6deg)}50%{transform:translateY(-2px) rotate(8deg)}} @keyframes hswing{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(7deg)}} @keyframes hglow{0%,100%{filter:drop-shadow(0 0 2px ${pal[0]})}50%{filter:drop-shadow(0 0 10px ${pal[0]})}}`);
  // украшения висят на ниточках под шапками
  if (D.hang) for (const where of ["#chathead"]) { // только под шапкой чата — список чатов не закрываю
    const n = D.hang.length; let html = "";
    D.hang.forEach((e, i) => { const len = (D.long ? 18 : 8) + ((i * 37) % 3) * (D.long ? 10 : 6); html += `<span style="position:absolute;left:${((i + 0.5) / n) * 100}%;top:0;transform-origin:top center;animation:hswing ${2.6 + (i % 3) * 0.7}s ease-in-out ${i * 0.3}s infinite"><i style="display:block;width:1px;height:${len}px;margin:0 auto;background:#fff6"></i><b style="display:block;font-size:.85em;margin-left:-.5em;opacity:.9;animation:hglow 2.5s ease-in-out ${i * 0.4}s infinite">${e}</b></span>`; });
    add(where, html, "hhang").style.cssText = "left:30%;right:22%;top:100%;height:0";
  }
  // флажки-гирлянда
  if (D.flags) for (const where of ["#chathead"]) {
    let html = ""; const n = 16;
    for (let i = 0; i < n; i++) html += `<i style="position:absolute;left:${(i / n) * 100}%;top:${Math.sin((i / (n - 1)) * Math.PI) * 6}px;width:0;height:0;border-left:.55em solid transparent;border-right:.55em solid transparent;border-top:.9em solid ${D.flags[i % D.flags.length]};transform-origin:top;animation:hswing ${2 + (i % 4) * 0.4}s ease-in-out ${i * 0.15}s infinite;opacity:.9"></i>`;
    add(where, html, "hflags").style.cssText = "left:2%;right:2%;top:100%;height:1em";
  }
  // снежные шапки на шапках и строке ввода
  if (D.cap) {
    const snow = svgUrl(`<path d='M0 0H120V6C110 14 104 4 94 9S80 16 70 8 52 12 44 7 26 15 16 8 4 12 0 7Z' fill='white' opacity='.92'/>`, 120, 16);
    css.push(`#sidehead::before,#chathead::before,#inputbar::before{content:"";position:absolute;left:0;right:0;top:-2px;height:14px;background:${snow} repeat-x;background-size:120px 14px;pointer-events:none;z-index:5;filter:drop-shadow(0 2px 2px #0003)}`);
  }
  // паутина в углах
  if (D.web) {
    const web = svgUrl(`<g stroke='%23ffffff' stroke-opacity='.35' fill='none' stroke-width='1'>${[0, 15, 30, 45, 60, 75, 90].map((a) => `<line x1='0' y1='0' x2='${120 * Math.cos((a * Math.PI) / 180)}' y2='${120 * Math.sin((a * Math.PI) / 180)}'/>`).join("")}${[25, 50, 75, 100].map((r) => `<path d='M${r} 0 Q${r * 0.75} ${r * 0.3} ${r * 0.7} ${r * 0.7} Q${r * 0.3} ${r * 0.75} 0 ${r}'/>`).join("")}</g>`).replace(/%23/g, "#");
    css.push(`#main::after{content:"";position:absolute;right:0;top:3.4em;width:110px;height:110px;background:${web};transform:scaleX(-1);pointer-events:none;z-index:4} #side{position:relative} #side::after{content:"";position:absolute;left:0;bottom:0;width:110px;height:110px;background:${web};transform:scaleY(-1);pointer-events:none;z-index:4}`);
  }
  // пятна красок (Холи)
  if (D.splash) css.push(`#main::before{content:"";position:absolute;inset:0;pointer-events:none;z-index:0;background:${pal.slice(0, 4).map((c, i) => `radial-gradient(circle at ${[8, 92, 85, 12][i]}% ${[12, 18, 88, 80][i]}%, ${c}55 0, transparent 22%)`).join(",")}}`);
  // узор фона чата
  if (D.wall) {
    const w = svgUrl(D.wall.map((e, i) => `<text x='${20 + i * 55}' y='${40 + (i % 2) * 50}' font-size='26' opacity='.09' transform='rotate(${i % 2 ? 14 : -12} ${20 + i * 55} ${40 + (i % 2) * 50})'>${e}</text>`).join(""), 130, 120);
    css.push(`#msgs{background-image:${w}!important;background-repeat:repeat!important}`);
  }
  // «сцена» в углу чата
  if (D.corner) {
    const html = D.corner.map((e, i) => `<span style="display:inline-block;font-size:${i ? 1.5 : 2.6}em;margin-left:-.15em;vertical-align:bottom;animation:hbob ${3 + i}s ease-in-out ${i * 0.5}s infinite">${e}</span>`).join("");
    const c = add("#main", html, "hcorner"); if (c) c.style.cssText = "right:.4em;bottom:4.2em;filter:drop-shadow(0 4px 8px #0006)";
    css.push(`.hcorner{opacity:.9} @media (max-width:700px){.hcorner{font-size:.6em;opacity:.55}}`); // на телефоне — маленькая и прозрачная, сообщения не закрывает
  }
  // свои сообщения — с праздничным переливом
  css.push(`.row.out .bub{background-image:linear-gradient(135deg,transparent 40%,${pal[0]}26 100%)}`);
  if (D.dark) css.push(`#msgs{box-shadow:inset 0 0 120px #000a}`);
  if (D.wobble) css.push(`#ctitle{display:inline-block;animation:hbob 2.4s ease-in-out infinite}`);
  // экран «выбери чат» и подсказка в поле ввода
  const ec = document.querySelector("#emptychat");
  const SCN = ["christmas7", "lunar", "valentine"].includes(h.id); // у этих праздников — своя живая сцена
  const winter = !SCN && ["newyear", "christmas"].includes(h.id);
  if (ec && D.empty) { ec.dataset.hold = ec.dataset.hold || ec.innerHTML;
    ec.innerHTML = `<div>${SCN ? `<canvas class="hscene" style="width:min(86vw,520px);height:min(50vh,420px);display:block;margin:0 auto;border-radius:22px;box-shadow:0 18px 50px #0009"></canvas>` : winter ? `<canvas class="htree" style="width:min(70vw,300px);height:min(46vh,400px);display:block;margin:0 auto"></canvas>` : `<div style="font-size:4.5em;animation:hbob 3s ease-in-out infinite">${D.empty[0]}</div>`}<div style="font-size:1.4em;font-weight:800;color:${pal[0]};margin-top:.2em">${D.empty[1](now)}</div>${winter && API?.wish ? `<button class="main hwish" style="margin-top:.7em;pointer-events:auto">✉️ Написать новогоднее пожелание</button>` : ""}<div style="margin-top:.6em;font-size:.85em">Выбери чат слева · ☰ — все функции</div></div>`;
    ec.querySelector(".hwish")?.addEventListener("click", () => API.wish());
    const sc = ec.querySelector(".hscene"); if (sc) mountSceneLater(sc, h);
    const cv = ec.querySelector(".htree"); if (cv) { mountTree(cv, h, true); cv.insertAdjacentHTML("afterend", `<div class="htreehint" style="font-size:.8em;opacity:.7;margin:.1em 0 .4em">👆 Покрути ёлку пальцем · нажми на шарик, звезду, гирлянду или подарок</div>`); } }
  // экран пароля: ёлка/праздник и поздравление
  const lk = document.querySelector("#lock");
  if (lk) { const g = document.createElement("div"); g.className = "hdeco hlock"; g.style.cssText = "position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom) + .5em);text-align:center;font-weight:800;font-size:1em;color:" + pal[0] + ";text-shadow:0 2px 10px #000a;z-index:2;pointer-events:none"; g.textContent = (D.empty?.[1](now) || h.name); lk.appendChild(g); els.push(g);
    if (winter) { const cv = document.createElement("canvas"); cv.className = "hdeco"; cv.style.cssText = "position:absolute;right:max(.6em,3vw);bottom:max(2.2em,4vh);width:min(22vw,170px);height:min(30vh,230px);z-index:1;opacity:.85;pointer-events:none"; lk.appendChild(cv); els.push(cv); mountTree(cv, h); }
    else { const e = document.createElement("div"); e.className = "hdeco"; e.style.cssText = "position:absolute;right:1em;bottom:1em;font-size:3.2em;z-index:1;animation:hbob 3s ease-in-out infinite"; e.textContent = D.corner?.[0] || ""; lk.appendChild(e); els.push(e); } }
  const inp = document.querySelector("#input");
  if (inp && D.ph) { inp.dataset.hold = inp.dataset.hold ?? inp.placeholder; inp.placeholder = D.ph(now); }
  const st = document.createElement("style"); st.id = "vg-hdecor"; st.textContent = css.join("\n"); document.head.appendChild(st);
  document.body.classList.add("hol-" + h.id);
  DEC = { els, id: h.id, words: D.words };
}
let DEC = null, API = null, TREES = [];
const Q = new URL(import.meta.url).search;
/* звуки живой ёлки */
function treeSound(kind, v) {
  const S = API?.S || {}; if (S.holSound === false || S.holMuted || API?.busy?.() || mediaPlaying() || !ac()) return; const t = AC.currentTime;
  try {
    if (kind === "ball") { const f = 1500 - (v || 0.5) * 800; [1, 2.76, 5.4].forEach((k, i) => tone(f * k, t, 1.6 - i * 0.4, i ? "sine" : "triangle", 0.09 / (i + 1))); }
    else if (kind === "star") [1, 1.25, 1.5, 2, 2.5, 3].forEach((k, i) => { tone(880 * k, t + i * 0.07, 1.4, "triangle", 0.06); tone(880 * k * 2.76, t + i * 0.07, 0.6, "sine", 0.015); });
    else if (kind === "gift") { const o = tone(240, t, 0.35, "sine", 0.18); o.frequency.exponentialRampToValueAtTime(720, t + 0.25); [1318, 1568, 2093].forEach((f, i) => tone(f, t + 0.18 + i * 0.08, 0.7, "triangle", 0.05)); }
    else if (kind === "snow") { noise(t, 0.9, 0.05, 5200, 0.6); [2637, 3136, 3520].forEach((f, i) => tone(f, t + 0.1 + i * 0.12, 0.5, "sine", 0.015)); }
    else if (kind === "rustle") noise(t, 0.25, 0.025, 3800, 0.5);
    else if (kind === "lights") { noise(t, 0.04, 0.08, 2400, 2); tone(660 + (v || 0) * 110, t + 0.02, 0.3, "triangle", 0.06); }
  } catch { /* */ }
}
async function mountSceneLater(cv, h) { try { const M = await import("./scenes.js" + Q); if (!cv.isConnected) return; const sc = M.mountScene(h.id, cv, { year: h.year, toast: (m) => API?.toast?.(m), sound: (k, v) => { const S = API?.S || {}; if (S.holSound === false || S.holMuted || API?.busy?.() || mediaPlaying()) return; sceneSound(k, v); } });
  if (sc) { TREES.push(sc); cv.insertAdjacentHTML("afterend", `<div class="htreehint" style="font-size:.8em;opacity:.75;margin:.5em 0 .2em">${M.SCENES[h.id].hint}</div>`); } } catch (e) { console.warn("scene", e); } }
async function mountTree(cv, h, interactive) { try { const M = await import("./tree.js" + Q); if (!cv.isConnected) return; TREES.push(new M.Tree3D(cv, { seed: h.year, interactive, sound: treeSound, onMode: (m) => API?.toast?.("Гирлянда: " + m), letters: (API?.S?.wishes || []).filter((w) => w.when && new Date(w.when).getFullYear() === h.year + 1).length })); } catch (e) { console.warn("tree", e); } }
export function removeDecor() {
  TREES.forEach((t) => t.stop()); TREES = [];
  document.querySelector("#vg-hdecor")?.remove();
  { const m = document.querySelector('meta[name="theme-color"]'); if (m?.dataset.hold !== undefined) { m.content = m.dataset.hold; delete m.dataset.hold; } }
  document.querySelectorAll(".hdeco").forEach((e) => e.remove());
  [...document.body.classList].filter((c) => c.startsWith("hol-")).forEach((c) => document.body.classList.remove(c));
  const ec = document.querySelector("#emptychat"); if (ec?.dataset.hold) { ec.innerHTML = ec.dataset.hold; delete ec.dataset.hold; }
  const inp = document.querySelector("#input"); if (inp && inp.dataset.hold !== undefined) { inp.placeholder = inp.dataset.hold; delete inp.dataset.hold; }
  DEC = null;
}
// шапки и строка ввода перерисовываются приложением — украшения вешаю заново, если пропали
export function keepDecor(h, pal, now) { if (DEC && DEC.id === h.id) { for (const sel of ["#chathead"]) { const p = document.querySelector(sel); if (p && !p.querySelector(".hdeco") && (DECOR[h.id].hang || DECOR[h.id].flags)) return applyDecor(h, pal, now); } } }
export const decorWords = () => DEC?.words || null;

// ---------- карточка поздравления ----------
export function greetCard(h, now, api, { preview = false } = {}) {
  document.querySelector("#vg-hcard")?.remove();
  const sub = typeof h.sub === "function" ? h.sub(h.year, now, h) : h.sub;
  const d = document.createElement("div"); d.id = "vg-hcard";
  const pal = h.pal;
  d.style.cssText = `position:fixed;left:50%;top:14%;transform:translateX(-50%) scale(.9);opacity:0;z-index:60;min-width:min(88vw,420px);max-width:92vw;padding:1.2em 1.4em;border-radius:1.4em;text-align:center;color:#fff;
    background:linear-gradient(135deg,${pal[0]}cc,${(pal[1] || pal[0])}cc 55%,${(pal[2] || pal[0])}cc);box-shadow:0 20px 60px #0008, inset 0 0 0 1px #fff4;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);transition:transform .45s cubic-bezier(.2,1.4,.4,1),opacity .35s;text-shadow:0 2px 8px #0006`;
  d.innerHTML = `<div style="font-size:1.6em;font-weight:800;line-height:1.2">${h.greet(h.year, now)}</div><div style="margin-top:.4em;font-size:1.05em;opacity:.95">${sub || ""}</div>
    <div style="display:flex;gap:.6em;justify-content:center;margin-top:1em"><button data-a="snd" style="border:0;border-radius:2em;padding:.6em 1.1em;font:inherit;font-weight:700;background:#fff3;color:#fff;cursor:pointer">${api.S?.holMuted ? "🎵 Включить музыку" : "🔇 Тише"}</button><button data-a="ok" style="border:0;border-radius:2em;padding:.6em 1.2em;font:inherit;font-weight:700;background:#fff;color:#222;cursor:pointer">${preview ? "Закрыть" : "Спасибо!"}</button></div>`;
  document.body.appendChild(d); requestAnimationFrame(() => { d.style.opacity = "1"; d.style.transform = "translateX(-50%) scale(1)"; });
  const close = () => { d.style.opacity = "0"; d.style.transform = "translateX(-50%) scale(.9)"; setTimeout(() => d.remove(), 400); };
  d.querySelector("[data-a=snd]").onclick = (e) => { ac(); if (api.S) { api.S.holMuted = !api.S.holMuted; api.save?.(); } e.target.textContent = api.S?.holMuted ? "🎵 Включить музыку" : "🔇 Тише"; if (!api.S?.holMuted) playSound(h.snd, h.year); api.tick?.(); };
  d.querySelector("[data-a=ok]").onclick = close;
  setTimeout(close, preview ? 12000 : 20000);
  return d;
}

// ---------- запуск ----------
// api: { S, save, toast, busy() — идёт звонок, now() — текущее время (для проверки) }
let speechPrimed = false;
export function startHolidays(api) {
  API = api;
  const S = api.S, realNow = () => (api.now ? api.now() : new Date());
  let force = null; // 👁 примерка темы разработчиком: виртуальное время внутри выбранного праздника
  const now = () => (force ? new Date(force.base + (Date.now() - force.t0)) : realNow());
  let ov = null, cur = null, chip = null, timer = null, oldAcc = null, midnightDone = false, pending = null, nextGuest = 0, lastTap = 0;
  const soundOn = () => S.holSound !== false && !api.busy?.() && !mediaPlaying(); /* слушаешь голосовое или записываешь — праздничные звуки молчат */
  const unlocked = () => AC && AC.state === "running";
  let bg = null;
  const vol = () => Math.max(0.05, Math.min(1, S.holVol ?? 0.4));
  const wantBg = (h) => !!h && S.holidays !== false && S.holMusic !== false && S.holSound !== false && !S.holMuted && !document.hidden && !api.busy?.() && !mediaPlaying() && unlocked() && !musicPlaying();
  const bgSync = (h) => { // фон играет всегда, пока идёт праздник; звонок/голосовое/свернул — затихает и сам возвращается
    if (bg && (!h || bg.h.id !== h.id || bg.h.year !== h.year)) { bg.stop(); bg = null; }
    const want = wantBg(h);
    if (want && !bg) bg = new Background(h).start(vol());
    else if (!want && bg) { bg.stop(); bg = null; }
    musicBtn(h);
  };
  const musicBtn = (h) => { // 🎵 / 🔇 в шапке — выключить одним касанием
    let b = document.querySelector("#holmbtn");
    if (!h || S.holidays === false || S.holMusic === false || S.holSound === false) { b?.remove(); return; }
    const sh = document.querySelector("#sidehead"); if (!sh) return;
    if (!b) { b = document.createElement("button"); b.id = "holmbtn"; b.className = "flat"; b.title = "Праздничная музыка"; b.onclick = (e) => { e.stopPropagation(); ac(); S.holMuted = !S.holMuted; api.save?.(); api.toast?.(S.holMuted ? "🔇 Праздничная музыка выключена" : "🎵 Праздничная музыка включена"); tick(); }; sh.insertBefore(b, sh.querySelector("#ghostbtn")); }
    const t = S.holMuted ? "🔇" : "🎵"; if (b.textContent !== t) b.textContent = t;
  };
  const startMusic = () => {};
  // iPhone/iPad и браузеры дают звук только после первого касания — музыка начнётся с ним, сама
  addEventListener("pointerdown", (e) => {
    if (S.holSound !== false) { ac(); if (!speechPrimed) { speechPrimed = true; try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); } catch { /* */ } } }
    setTimeout(tick, 80); // звук разблокирован — фон праздника начинает играть
    const n = performance.now(); if (ov && S.holTaps !== false && n - lastTap > 250 && !e.target.closest?.("input,textarea,select,.modal,#vg-hcard")) { lastTap = n; ov.tap(e.clientX, e.clientY); }
  }, { passive: true, capture: true });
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
    if (S.holidays === false) { ov?.stop(); ov = null; cur = null; setAcc(null); removeDecor(); chip?.remove(); chip = null; bgSync(null); return; }
    const n = now(), list = holidaysOn(n), h = (force ? list.find((x) => x.id === force.id) : null) || list[0] || null;
    const key = h ? h.id + h.year : null;
    if (key !== cur) {
      ov?.stop(); ov = null; setAcc(null); cur = key; removeDecor();
      if (h) {
        ov = new Overlay(h, { intensity: S.holIntensity ?? 1 }); setAcc(h.acc);
        if (S.holDecor !== false) applyDecor(h, ov.pal, n);
        const seen = S.holSeen || (S.holSeen = {});
        const dayKey = key + ":" + ymd(n);
        if (force) setTimeout(() => greetCard(h, n, api, { preview: true }), 900);
        else if (!seen[key] || (h.id === "hanukkah" && !seen[dayKey])) { seen[key] = 1; seen[dayKey] = 1; api.save?.(); setTimeout(() => greetCard(h, n, api), 1800); }
        nextGuest = performance.now() + 5000;
      }
    }
    if (ov) ov.paused = !!(api.inCall ? api.inCall() : false); /* всё движется всегда; замирает только во время звонка */
    if (ov && h && S.holDecor !== false) keepDecor(h, ov.pal, n);
    if (api.busy?.() && musicPlaying()) stopMusic(); // начался звонок — музыка замолкает
    bgSync(h);
    if (ov && h && !ov.paused && !document.hidden && performance.now() > nextGuest) { // гость праздника
      const V = ov.visit(); nextGuest = performance.now() + 45000 + Math.random() * 45000;
      if (V && soundOn() && unlocked() && S.holVoice !== false) { const dir = ov.guest?.dir || 1; if (V.fx) setTimeout(() => voiceFx(V.fx, dir), 700); if (V.say && !(V.fx === "santa" && hasSantaVoice())) setTimeout(() => say(V.say), 2300); }
    }
    if (h) countdown(h); else { chip?.remove(); chip = null; }
    // полночь Нового года: большой салют с цифрами года
    if (h?.id === "newyear" && n.getMonth() === 0 && n.getDate() === 1 && n.getHours() === 0 && n.getMinutes() < 2 && !midnightDone && ov) {
      midnightDone = true; ov.yearText(String(n.getFullYear())); for (let i = 0; i < 6; i++) setTimeout(() => ov?.firework(innerWidth * (0.2 + Math.random() * 0.6), innerHeight * (0.15 + Math.random() * 0.3), true), i * 450);
      if (S.holSound !== false) playSound("fireworks", n.getFullYear());
      greetCard({ ...h, greet: () => `С Новым ${n.getFullYear()} годом! 🎆` }, n, api);
    }
  };
  api.tick = () => tick();
  const order = () => H.filter((x) => !x.skip?.(force?.year || realNow().getFullYear())).map((x) => x.id);
  const tryBar = () => { // плашка примерки: ◀ ▶ другой праздник, год, полночь, ✕ выйти
    let b = document.querySelector("#vg-tryon");
    if (!b) { b = document.createElement("div"); b.id = "vg-tryon"; b.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + 46px);z-index:39;display:flex;gap:.35em;align-items:center;padding:.35em .45em;border-radius:2em;background:#000c;color:#fff;box-shadow:0 8px 30px #000a;font-size:.9em;max-width:96vw;flex-wrap:wrap;justify-content:center"; document.body.append(b); }
    const h = H.find((x) => x.id === force.id), btn = (t, fn, title) => { const e = document.createElement("button"); e.textContent = t; e.title = title || ""; e.style.cssText = "border:0;border-radius:2em;padding:.45em .8em;background:#ffffff22;color:#fff;font:inherit;cursor:pointer"; e.onclick = (ev) => { ev.stopPropagation(); fn(); }; return e; };
    b.textContent = ""; const lab = document.createElement("span"); lab.style.cssText = "padding:0 .5em;font-weight:700"; lab.textContent = `👁 ${h?.name || force.id} · ${force.year}`;
    const step = (d) => { const o = order(), i = o.indexOf(force.id); ctl.tryOn(o[(i + d + o.length) % o.length]); };
    b.append(btn("◀", () => step(-1), "Предыдущий праздник"), lab, btn("▶", () => step(1), "Следующий праздник"), btn("📅 +год", () => ctl.tryOn(force.id, { year: force.year + 1 }), "Как тема выглядит в следующем году"));
    if (force.id === "newyear") b.append(btn("🎆 Полночь", () => ctl.tryOn("newyear", { year: force.year, midnight: true }), "Салют ровно в полночь"));
    const x = btn("✕ Выйти", () => ctl.tryOff()); x.style.background = "#e0304a"; b.append(x);
  };
  tick(); timer = setInterval(tick, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  const ctl = {
    tick,
    restart() { ov?.stop(); ov = null; cur = null; setAcc(null); removeDecor(); if (S.holMusic === false || S.holSound === false) stopMusic(); bg?.stop(); bg = null; tick(); }, // после смены настроек
    setVolume(v) { S.holVol = v; bg?.setVol(vol()); },
    preview(id, year) { // посмотреть любую тему (на 12 секунд)
      const h0 = H.find((x) => x.id === id); if (!h0) return;
      const y = year || now().getFullYear(), h = { ...h0, year: y, day: h0.date(y) || now() };
      const p = new Overlay(h, { intensity: S.holIntensity ?? 1 }); if (ov) ov.paused = true;
      applyDecor(h, p.pal, now());
      if (h.fx === "fireworks") { p.yearText(String(y + 1)); for (let i = 0; i < 4; i++) setTimeout(() => p.firework(innerWidth * (0.2 + Math.random() * 0.6), innerHeight * 0.25, true), i * 500); }
      greetCard(h, now(), api, { preview: true }); if (S.holSound !== false) { playSound(h.snd, y); if (S.holMusic !== false) playMusic(h.id, y); }
      setTimeout(() => { const V = p.visit(); if (V && S.holSound !== false && S.holVoice !== false) { if (V.fx) setTimeout(() => voiceFx(V.fx, p.guest?.dir || 1), 700); if (V.say && !(V.fx === "santa" && hasSantaVoice())) setTimeout(() => say(V.say), 2300); } }, 1500);
      const onTap = (e) => p.tap(e.clientX, e.clientY); addEventListener("pointerdown", onTap, { passive: true });
      setTimeout(() => { p.stop(); removeEventListener("pointerdown", onTap); if (ov) ov.paused = false; removeDecor(); const c = holidaysOn(now())[0]; if (c && ov && S.holDecor !== false) applyDecor(c, ov.pal, now()); }, 14000);
    },
    current: () => holidaysOn(now())[0] || null,
    /* 👁 примерка (только для разработчика): тема включается целиком — фон, украшения, музыка, гости, ёлка, экран пароля.
       ✕ — и сразу возвращается тема по сегодняшнему дню (или обычная, если праздника нет). */
    tryOn(id, { year, midnight } = {}) {
      const h0 = H.find((x) => x.id === id); if (!h0) return false;
      const y = year || (upcoming(realNow(), 40).find((x) => x.id === id)?.year) || realNow().getFullYear(), day = h0.date(y); if (!day) return false;
      const base = midnight && id === "newyear" ? new Date(y + 1, 0, 0, 23, 59, 45) : new Date(day.getFullYear(), day.getMonth(), day.getDate(), 19, 0, 0);
      force = { id, year: y, base: +base, t0: Date.now() }; midnightDone = false; cur = null; tick(); tryBar(); return true;
    },
    tryOff() { force = null; cur = null; midnightDone = false; document.querySelector("#vg-tryon")?.remove(); tick(); },
    trying: () => force,
    celebrate() { ov?.celebrate(); },
    onText(t) { const re = decorWords(); if (ov && re && re.test(t || "")) { ov.celebrate(); if (S.holSound !== false && AC?.state === "running") playSound(holidaysOn(now())[0]?.snd || "chime"); } }, // слово-праздник в сообщении
  };
  return ctl;
}
