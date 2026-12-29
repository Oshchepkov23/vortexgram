// VortexGram — 100 тем оформления (цвета + обои чата), как в Telegram.
// Тема = набор CSS-переменных + обои для окна переписки. Всё рисуется кодом (градиенты и SVG-узоры), без картинок.

const svg = (body, size = 60) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'>${body}</svg>`)}")`;
const PATTERNS = {
  none: () => "",
  dots: (c) => svg(`<circle cx='15' cy='15' r='1.6' fill='${c}'/><circle cx='45' cy='45' r='1.6' fill='${c}'/>`),
  grid: (c) => svg(`<path d='M60 0H0V60' fill='none' stroke='${c}' stroke-width='1'/>`),
  diag: (c) => svg(`<path d='M-15 15L15 -15M0 60L60 0M45 75L75 45' stroke='${c}' stroke-width='1.2'/>`),
  waves: (c) => svg(`<path d='M0 30 Q15 18 30 30 T60 30' fill='none' stroke='${c}' stroke-width='1.4'/>`, 60),
  stars: (c) => svg(`<path d='M14 10l1.5 3.5 3.5 1.5-3.5 1.5L14 20l-1.5-3.5L9 15l3.5-1.5z' fill='${c}'/><circle cx='44' cy='40' r='1.2' fill='${c}'/><circle cx='30' cy='52' r='.9' fill='${c}'/>`),
  hearts: (c) => svg(`<path d='M30 40s-9-6-9-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-9 12-9 12z' fill='none' stroke='${c}' stroke-width='1.3'/>`),
  hex: (c) => svg(`<path d='M15 0l15 8.7v17.3L15 34.6 0 26V8.7z' fill='none' stroke='${c}' stroke-width='1'/>`, 30),
  circuit: (c) => svg(`<path d='M0 20h20v20h20V10h20M30 60V45' fill='none' stroke='${c}' stroke-width='1.2'/><circle cx='20' cy='20' r='2' fill='${c}'/><circle cx='40' cy='40' r='2' fill='${c}'/>`),
  bubbles: (c) => svg(`<circle cx='18' cy='20' r='8' fill='none' stroke='${c}'/><circle cx='44' cy='44' r='5' fill='none' stroke='${c}'/><circle cx='48' cy='14' r='2.5' fill='${c}'/>`),
  leaves: (c) => svg(`<path d='M20 40C20 25 32 16 44 16 44 30 34 40 20 40zM20 40l12-12' fill='none' stroke='${c}' stroke-width='1.2'/>`),
  snow: (c) => svg(`<path d='M30 18v24M18 30h24M21.5 21.5l17 17M38.5 21.5l-17 17' stroke='${c}' stroke-width='1.1'/>`),
  paws: (c) => svg(`<circle cx='30' cy='36' r='5' fill='${c}'/><circle cx='22' cy='27' r='2.5' fill='${c}'/><circle cx='30' cy='24' r='2.5' fill='${c}'/><circle cx='38' cy='27' r='2.5' fill='${c}'/>`),
  music: (c) => svg(`<path d='M24 40V18l16-4v22' fill='none' stroke='${c}' stroke-width='1.3'/><circle cx='21' cy='40' r='3.5' fill='${c}'/><circle cx='37' cy='36' r='3.5' fill='${c}'/>`),
  zigzag: (c) => svg(`<path d='M0 30l10-10 10 10 10-10 10 10 10-10 10 10' fill='none' stroke='${c}' stroke-width='1.2'/>`),
};

const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = (r, g, b) => "#" + [r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(...A.map((x, i) => x + (B[i] - x) * t)); };
const hsl = (h, s, l) => { s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return rgb2hex(f(0) * 255, f(8) * 255, f(4) * 255); };

// из 3 цветов (фон, акцент, тип) собираю полную тему
function build(id, name, emoji, bg, acc, { light = false, pattern = "none", grad = null, out = null, inB = null, fg = null } = {}) {
  const side = light ? mix(bg, "#ffffff", 0.55) : mix(bg, "#ffffff", 0.06);
  const v = {
    bg, side,
    hover: light ? mix(side, "#000000", 0.05) : mix(side, "#ffffff", 0.05),
    sel: light ? mix(acc, "#ffffff", 0.72) : mix(acc, bg, 0.45),
    fg: fg || (light ? "#111827" : "#f3f4f6"),
    dim: light ? "#5b6472" : mix("#9aa8b8", acc, 0.15),
    acc,
    in: inB || (light ? "#ffffff" : mix(bg, "#ffffff", 0.09)),
    out: out || (light ? mix(acc, "#ffffff", 0.78) : mix(acc, bg, 0.42)),
    border: light ? mix(bg, "#000000", 0.1) : mix(bg, "#ffffff", 0.1),
  };
  const pc = light ? "rgba(0,0,0,.07)" : "rgba(255,255,255,.06)";
  const pat = PATTERNS[pattern](pc);
  const g = grad || (light ? `linear-gradient(160deg, ${mix(bg, acc, 0.12)}, ${bg})` : `linear-gradient(160deg, ${mix(bg, acc, 0.16)}, ${bg} 70%)`);
  return { id, name, emoji, light, v, wall: (pat ? pat + ", " : "") + g };
}

const T = [];
const add = (...a) => T.push(build(...a));

// ---- 1. авторские темы (40) ----
add("classic", "Классика", "💬", "#0e1621", "#5288c1", { out: "#2b5278", inB: "#182533", grad: "#0e1621" });
add("night", "Ночная", "🌙", "#101a24", "#6ab2f2", { pattern: "stars" });
add("amoled", "AMOLED чёрная", "⚫", "#000000", "#3d8bfd", { grad: "#000000" });
add("tinted", "Тёмно-синяя", "🌌", "#0b1630", "#4f8cff", { pattern: "dots" });
add("arctic", "Арктика", "🧊", "#eaf2fb", "#2f7de1", { light: true, pattern: "snow" });
add("day", "Дневная", "☀️", "#f1f4f8", "#3390ec", { light: true, pattern: "dots" });
add("mint", "Мята", "🌿", "#0d1f1b", "#2dd4bf", { pattern: "leaves" });
add("sunset", "Закат", "🌇", "#1d1020", "#fb7185", { grad: "linear-gradient(170deg, #3b1530, #1d1020 45%, #0f0a1a)" });
add("neon", "Неон", "💜", "#0b0718", "#d946ef", { pattern: "grid", grad: "linear-gradient(180deg, #1a0b33, #0b0718)" });
add("matrix", "Матрица", "🟩", "#020a04", "#22c55e", { pattern: "circuit", fg: "#c8facc" });
add("cyber", "Киберпанк", "🤖", "#0a0a14", "#facc15", { pattern: "circuit", grad: "linear-gradient(135deg, #1a1030, #0a0a14 55%, #002b36)" });
add("ocean", "Океан", "🌊", "#05202e", "#38bdf8", { pattern: "waves" });
add("lavender", "Лаванда", "💐", "#1b1529", "#a78bfa", { pattern: "leaves" });
add("sakura", "Сакура", "🌸", "#fdf2f6", "#ec4899", { light: true, pattern: "hearts" });
add("coffee", "Кофе", "☕", "#1c140f", "#d6a06a", { pattern: "dots" });
add("forest", "Лес", "🌲", "#0e1a12", "#4ade80", { pattern: "leaves" });
add("sand", "Песок", "🏖", "#f6efe3", "#c2873a", { light: true, pattern: "waves" });
add("cherry", "Вишня", "🍒", "#1d0b10", "#f43f5e", { pattern: "hearts" });
add("graphite", "Графит", "🪨", "#16181c", "#9ca3af", { pattern: "hex" });
add("dawn", "Рассвет", "🌅", "#fff4ec", "#f97316", { light: true, grad: "linear-gradient(170deg, #ffe4d1, #fff4ec 50%, #fdf2f8)" });
add("aurora", "Северное сияние", "🌈", "#061316", "#34d399", { grad: "linear-gradient(160deg, #0b3a3a, #061316 40%, #1b0f33)" , pattern: "stars" });
add("space", "Космос", "🪐", "#05030f", "#818cf8", { pattern: "stars", grad: "radial-gradient(circle at 30% 20%, #1e1b4b, #05030f 60%)" });
add("retro", "Ретро", "📼", "#21123b", "#f59e0b", { pattern: "zigzag" });
add("vapor", "Вейпорвейв", "🌴", "#1a0f2e", "#f472b6", { grad: "linear-gradient(180deg, #3b0f4f, #1a0f2e 55%, #0f2a4a)", pattern: "grid" });
add("gold", "Золото", "👑", "#14110a", "#eab308", { pattern: "hex" });
add("bordeaux", "Бордо", "🍷", "#1a0a0e", "#be123c", { pattern: "diag" });
add("emerald", "Изумруд", "💚", "#04170f", "#10b981", { pattern: "hex" });
add("sapphire", "Сапфир", "💎", "#06122b", "#3b82f6", { pattern: "hex" });
add("ruby", "Рубин", "❤️", "#1a0508", "#ef4444", { pattern: "dots" });
add("honey", "Мёд", "🍯", "#fff8e6", "#d97706", { light: true, pattern: "hex" });
add("paper", "Бумага", "📄", "#f7f5ef", "#4b5563", { light: true, pattern: "grid" });
add("ukraine", "Жовто-блакитна", "🇺🇦", "#0a1a33", "#ffd500", { grad: "linear-gradient(180deg, #0b3a7a 0%, #0a1a33 55%, #2b2400)", out: "#0057b7" });
add("kyiv", "Київ вночі", "🌃", "#0b1020", "#60a5fa", { pattern: "stars", grad: "linear-gradient(180deg, #111a3a, #0b1020)" });
add("cats", "Котики", "🐾", "#fbf6ff", "#8b5cf6", { light: true, pattern: "paws" });
add("music", "Музыка", "🎧", "#100f1a", "#06b6d4", { pattern: "music" });
add("snowfall", "Снегопад", "❄️", "#0c1726", "#93c5fd", { pattern: "snow" });
add("candy", "Конфета", "🍭", "#fff0f7", "#db2777", { light: true, pattern: "bubbles" });
add("lagoon", "Лагуна", "🏝", "#e8fbfb", "#0891b2", { light: true, pattern: "waves" });
add("volcano", "Вулкан", "🌋", "#160806", "#f97316", { grad: "radial-gradient(circle at 50% 110%, #7c2d12, #160806 60%)" });
add("lowvision", "Для зрения (жёлтая)", "◐", "#000000", "#ffd400", { grad: "#000000", fg: "#ffffff", out: "#003a70", inB: "#1a1a1a" });

// ---- 2. по цветовому кругу: 20 оттенков × (ночь + день) = 40 ----
const HUES = [["Красный", "🔴", 0], ["Коралл", "🪸", 12], ["Оранжевый", "🟠", 28], ["Янтарь", "🟡", 42], ["Лимон", "🍋", 56], ["Лайм", "🥝", 80],
  ["Зелёный", "🟢", 120], ["Нефрит", "🪴", 150], ["Бирюза", "🦚", 172], ["Циан", "💧", 188], ["Небо", "☁️", 200], ["Синий", "🔵", 215],
  ["Кобальт", "🧿", 228], ["Индиго", "🌀", 240], ["Фиалка", "🪻", 258], ["Пурпур", "🟣", 275], ["Орхидея", "🌺", 292], ["Фуксия", "💗", 310],
  ["Роза", "🌹", 330], ["Малина", "🫐", 345]];
const PATS = ["dots", "grid", "diag", "waves", "hex", "bubbles", "zigzag", "stars", "leaves", "circuit"];
HUES.forEach(([n, e, h], i) => {
  add(`h${h}n`, `${n} · ночь`, e, hsl(h, 35, 7), hsl(h, 80, 62), { pattern: PATS[i % PATS.length] });
  add(`h${h}d`, `${n} · день`, e, hsl(h, 45, 95), hsl(h, 70, 45), { light: true, pattern: PATS[(i + 3) % PATS.length] });
});

// ---- 3. градиентные «живые» обои (20) ----
const GR = [["Персик", "🍑", "#ff9a8b", "#ff6a88"], ["Морской бриз", "🌬", "#4facfe", "#00f2fe"], ["Фиолетовый туман", "🔮", "#667eea", "#764ba2"], ["Лето", "🌻", "#f6d365", "#fda085"],
  ["Ментол", "🧪", "#43e97b", "#38f9d7"], ["Пламя", "🔥", "#f83600", "#f9d423"], ["Глубина", "🐋", "#1e3c72", "#2a5298"], ["Ягоды", "🍓", "#ee0979", "#ff6a00"],
  ["Полярная ночь", "🌠", "#0f2027", "#2c5364"], ["Сумерки", "🌆", "#41295a", "#2f0743"], ["Шёлк", "🎀", "#cc2b5e", "#753a88"], ["Изморозь", "🥶", "#000428", "#004e92"],
  ["Джунгли", "🦜", "#134e5e", "#71b280"], ["Карамель", "🍮", "#c79081", "#dfa579"], ["Галактика", "🌌", "#2b5876", "#4e4376"], ["Розовый рассвет", "🌷", "#ffecd2", "#fcb69f"],
  ["Лёд", "🧊", "#e0eafc", "#cfdef3"], ["Нежность", "🕊", "#fdfbfb", "#ebedee"], ["Облака", "⛅", "#89f7fe", "#66a6ff"], ["Мох", "🍀", "#d4fc79", "#96e6a1"]];
GR.forEach(([n, e, a, b], i) => {
  const light = i >= 15;
  const bg = light ? mix(a, "#ffffff", 0.55) : mix(a, "#05070c", 0.8);
  add(`g${i}`, n, e, bg, light ? mix(b, "#000000", 0.35) : mix(b, "#ffffff", 0.15),
    { light, grad: light ? `linear-gradient(150deg, ${a}, ${b})` : `linear-gradient(150deg, ${mix(a, "#000", 0.55)}, ${mix(b, "#000", 0.7)})`, pattern: i % 3 === 0 ? "dots" : "none" });
});

export const THEMES = T; // 40 + 40 + 20 = 100
export function applyTheme(id) {
  const t = T.find((x) => x.id === id) || T[0];
  const r = document.documentElement.style;
  for (const [k, val] of Object.entries(t.v)) r.setProperty("--" + k, val);
  r.setProperty("--wall", t.wall);
  document.body.classList.toggle("lighttheme", t.light);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t.v.side);
  return t;
}
