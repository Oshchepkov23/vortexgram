// ✍️ Письмо пером: новогоднее пожелание и старинные письма/указы/грамоты.
// Можно выбрать перо (гусиное XVIII в., калам Османской канцелярии, кисть, золотое перо…), чернила
// (железо-галловые темнеют, золото, киноварь, исчезающие…), шрифт и бумагу. Буквы пишет перо — по одной,
// оно макается в чернильницу. Получатель видит открытку-картинку и текст даже в обычном Telegram.
const Q = new URL(import.meta.url).search; // та же версия для ёлки
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
let fontReady = null;
const loadFont = () => (fontReady ||= (async () => {
  for (const [fam, file] of [["VGHand", "lora-italic.woff"], ["VGPrint", "lora-regular.woff"]]) {
    try { const f = new FontFace(fam, `url(${new URL("./fonts/" + file, import.meta.url)})`, { style: "normal", weight: "400 700" }); await f.load(); document.fonts.add(f); } catch { /* будет запасной шрифт */ }
  }
})());
const MAX = 700;
function nextMidnight(now = new Date()) { return new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0); }

/* ——— письменный набор ——— */
export const PENS = {
  quill: { name: "🪶 Гусиное перо императорского двора", era: "XVIII век · Россия и Европа", font: "hand", ink: "irongall", paper: "parch", dip: 30, speed: 62, svg: "quill", rot: -32, wax: "#9e1424" },
  swan: { name: "🪶 Лебединое перо королевской канцелярии", era: "XVII век · Франция и Англия", font: "hand", ink: "sepia", paper: "vellum", dip: 34, speed: 60, svg: "swan", rot: -30, wax: "#1d3f8f" },
  qalam: { name: "🖋 Тростниковый калам султанской канцелярии", era: "XVII век · Османская империя", font: "print", ink: "ottoman", paper: "ahar", dip: 20, speed: 72, svg: "reed", rot: -24, wax: "#0e5a43" },
  brush: { name: "🖌 Кисть императорской канцелярии", era: "Китай · династия Цин", font: "print", ink: "sumi", paper: "rice", dip: 14, speed: 88, svg: "brush", rot: -8, wax: "#b3261e", stamp: true },
  gold: { name: "💎 Золотое перо 18 карат с бриллиантом", era: "наши дни · ручная работа", font: "hand", ink: "royal", paper: "cotton", dip: 0, speed: 46, svg: "fountain", rot: -38, wax: "#2a2a2a" },
  steel: { name: "✒️ Стальное перо и хрустальная чернильница", era: "XIX век · канцелярия", font: "hand", ink: "irongall", paper: "cream", dip: 40, speed: 54, svg: "steel", rot: -34, wax: "#7a1020" },
};
export const INKS = {
  irongall: { name: "Железо-галловые", note: "пишут сине-чёрным и за секунды темнеют до коричневого — как настоящие старинные", c: "#1c2b4a", c1: "#3a2412" },
  sepia: { name: "Сепия", note: "коричневые чернила каракатицы", c: "#5e3b1c" },
  royal: { name: "Королевский синий", c: "#1c3f94" },
  cinnabar: { name: "Императорская киноварь", note: "красными чернилами подписывались только императоры", c: "#b3261e" },
  purple: { name: "Пурпур Византии", note: "чернила императоров Византии", c: "#5a1d63" },
  gold: { name: "Сусальное золото", note: "сияют на бумаге", gold: true, c: "#b8862a" },
  silver: { name: "Серебро", silver: true, c: "#8a8f98" },
  emerald: { name: "Изумрудные", c: "#0f5e48" },
  ottoman: { name: "Османские с золотой пылью", note: "чёрные с золотыми искрами (зер-эфшан)", c: "#16110e", dust: true },
  sumi: { name: "Тушь из сажи", c: "#121212" },
  vanish: { name: "🕯 Исчезающие", note: "буквы пишутся и тают. Проявить — кнопка «🕯». Получатель увидит текст скрытым, пока не нажмёт", c: "#7a5a2a", vanish: true },
};
export const PAPERS = {
  ny: { name: "Новогодняя жёлтая", bg: ["#fff6d6", "#f7e2a4", "#efd083"], edge: "#8a5a1a40", line: "#b8863a" },
  parch: { name: "Пергамент", bg: ["#f4e6c3", "#ead39f", "#d9b77a"], edge: "#6b3f1270", line: "#8a5a22" },
  vellum: { name: "Велень (телячья кожа)", bg: ["#f8f1e0", "#f1e6cc", "#e7d6b2"], edge: "#7a5a2a40", line: "#9a7a44" },
  ahar: { name: "Ахар с золотым эбру", bg: ["#f5ead0", "#efdfba", "#e6d0a0"], edge: "#6b4a1a40", line: "#b08a2e", ebru: true },
  rice: { name: "Рисовая бумага", bg: ["#fbfaf4", "#f6f3e8", "#efeadb"], edge: "#00000018", line: "#b3261e" },
  cotton: { name: "Хлопковая с золотым обрезом", bg: ["#fffdf6", "#fbf7ea", "#f4eed9"], edge: "#00000014", line: "#c9a24a" },
  cream: { name: "Кремовая почтовая", bg: ["#fbf3e2", "#f5e8cc", "#ecdbb5"], edge: "#5a3a1a30", line: "#9a7040" },
};
const FONTS = [
  { id: "hand", name: "Курсив пера", css: "VGHand", italic: false },
  { id: "print", name: "Старинная печать", css: "VGPrint", italic: false },
  { id: "gabriola", name: "Каллиграфия (Gabriola)", css: "Gabriola", dev: true },
  { id: "script", name: "Рукописный (Segoe Script)", css: "'Segoe Script'", dev: true },
  { id: "palatino", name: "Палатино", css: "Palatino,'Palatino Linotype'", dev: true, italic: true },
  { id: "bask", name: "Баскервиль", css: "Baskerville,'Baskerville Old Face'", dev: true, italic: true },
  { id: "didot", name: "Дидо (ампир)", css: "Didot", dev: true },
  { id: "georgia", name: "Джорджия курсив", css: "Georgia", dev: true, italic: true },
];
function fontOk(f) { // есть ли шрифт на устройстве и умеет ли он кириллицу
  if (!f.dev) return true;
  const c = document.createElement("canvas").getContext("2d"), s = "Жизнь щедра ЁЇЄ";
  return ["monospace", "serif"].every((fb) => { c.font = `40px ${fb}`; const a = c.measureText(s).width; c.font = `40px ${f.css},${fb}`; return Math.abs(c.measureText(s).width - a) > 0.5; });
}
const ff = (id) => FONTS.find((f) => f.id === id) || FONTS[0];
const famOf = (id) => `${ff(id).css},VGHand,Georgia,serif`;

/* Виды документов: подстановки {кому} {я} {город} {дата} {датаС} {год} заполняются сами */
export const DOCS = {
  ny: { name: "🎄 Новогоднее пожелание", title: "Для {кому1} ✨", open: "", close: "С Новым {год} годом!", sign: "{я}", place: "", seal: "❄️", emoji: true,
    chips: ["Желаю тебе", "счастья", "здоровья", "чтобы все мечты сбылись", "🎄", "✨", "❤️"] },
  letter: { name: "💌 Личное письмо", title: "", open: "{обр} {кому}!", close: "Засим остаюсь\nВашим покорнейшим слугою", sign: "{я}", place: "{город}, {дата}", top: true, seal: "✒️",
    chips: ["Милостивый государь", "Милостивая государыня", "Покорнейше прошу", "Честь имею", "Свидетельствую Вам моё совершенное почтение", "Ваш преданный друг"] },
  ukaz: { name: "📜 Императорский указ", title: "УКАЗ", open: "Божиею милостию Мы, {я}, объявляем {кому}:", close: "Быть по сему.", sign: "На подлинном собственною рукою подписано: {я}", place: "Дан в граде {город}, {датаС}", ini: true, seal: "👑",
    chips: ["Повелеваем:", "Всемилостивейше жалуем", "Объявляем всем и каждому", "Пункт ", "Быть по сему."] },
  manifest: { name: "👑 Королевский манифест", title: "МАНИФЕСТ", open: "Мы, {я}, всем верным подданным Нашим и особо {кому} объявляем:", close: "Дан в {город}, {датаС}.", sign: "{я}", place: "", ini: true, seal: "👑",
    chips: ["Объявляем", "Повелеваем", "Да будет известно", "Во исполнение сего"] },
  firman: { name: "🌙 Султанский фирман", title: "ВЫСОЧАЙШИЙ ФИРМАН", open: "Да будет ведомо достопочтенному {кому}, гордости равных себе, что", close: "Писано в богохранимом граде {город}, {датаС}.", sign: "{я}", place: "", ini: true, seal: "🌙", tughra: true,
    chips: ["Повелеваю", "да будет так", "по высочайшей воле", "сие повеление"] },
  gramota: { name: "🏅 Жалованная грамота", title: "ЖАЛОВАННАЯ ГРАМОТА", open: "Сим жалуется {кому}", close: "Во свидетельство чего сия грамота дана за подписью и приложением печати.", sign: "{я}", place: "{город}, {датаС}", ini: true, seal: "🏅",
    chips: ["за верную службу", "за доблесть", "за труды и усердие", "с правом", "навечно"] },
  receipt: { name: "📃 Расписка (по-старинному)", title: "РАСПИСКА", open: "Я, нижеподписавш{ийся}, {я}, дал{а} сию расписку {кому} в том, что", close: "В чём и подписуюсь.", sign: "{я}", place: "{город}, {датаС}", legal: true, seal: "📃",
    chips: ["получил{а}", "обязуюсь вернуть", "до ", "сумму", "прописью"] },
  dogovor: { name: "🤝 Договор (уговорная запись)", title: "ДОГОВОР", open: "Мы, нижеподписавшиеся, {я} с одной стороны и {кому} с другой, заключили сей договор о нижеследующем:\n1. ", close: "Договор сей составлен в двух экземплярах, по одному для каждой стороны.", sign: "{я}  ________        {кому}  ________", place: "{город}, {датаС}", legal: true, seal: "🤝",
    chips: ["\n2. ", "\n3. ", "обязуется", "в срок до ", "В случае неисполнения"] },
  invite: { name: "🎟 Приглашение на бал", title: "ПРИГЛАШЕНИЕ", open: "{я} имеет честь просить {кому} пожаловать", close: "Ответ покорнейше просят прислать.", sign: "{я}", place: "{город}, {дата}", seal: "🎟",
    chips: ["на бал", "на торжественный ужин", "в субботу", "в 7 часов пополудни", "дамы в вечерних платьях"] },
  thanks: { name: "🙏 Благодарственное письмо", title: "БЛАГОДАРСТВЕННОЕ ПИСЬМО", open: "{обр} {кому}!", close: "С глубочайшим почтением и благодарностью", sign: "{я}", place: "{город}, {дата}", seal: "🙏",
    chips: ["Примите мою сердечную благодарность", "за Вашу доброту", "за помощь", "Никогда не забуду"] },
};
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

const CSS = `
#wishov{position:fixed;inset:0;z-index:75;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding-top:calc(env(safe-area-inset-top) + 3.6em);background:radial-gradient(ellipse at 50% 30%,#2a1c12 0,#120c08 70%);color:#f6ead0;overflow:hidden;font-size:var(--fs,18px)}
#wishov.pick{justify-content:center;padding-top:0}
#wishov .wtree{position:absolute;right:-4%;bottom:2%;width:min(46vw,380px);height:min(62vh,520px);opacity:.55;pointer-events:none;transition:all 1.6s cubic-bezier(.4,0,.2,1)}
#wishov .wtop{position:absolute;top:calc(env(safe-area-inset-top) + .6em);left:.6em;right:.6em;display:flex;justify-content:space-between;align-items:center;z-index:7;gap:.5em}
#wishov .wtop button{background:#ffffff18;border:0;color:#fff;border-radius:2em;padding:.5em 1em;font:inherit}
#wishov .wpick{width:min(92vw,460px);max-height:70vh;display:flex;flex-direction:column;gap:.5em;z-index:2}
#wishov .wpick input{font:inherit;padding:.7em 1em;border-radius:1em;border:1px solid #f3d27a66;background:#00000055;color:#fff}
#wishov .wlist{overflow:auto;display:flex;flex-direction:column;gap:.35em}
#wishov .wlist button{display:flex;align-items:center;gap:.7em;text-align:left;background:#ffffff10;border:1px solid #ffffff14;color:#fff;border-radius:1em;padding:.55em .8em;font:inherit}
#wishov .wlist i{width:2.2em;height:2.2em;border-radius:50%;display:grid;place-items:center;background:#c8243a;font-style:normal;font-weight:700;flex:none}
#wishov .tools{z-index:3;display:flex;gap:.4em;overflow-x:auto;width:min(96vw,620px);padding:.2em .2em .5em;scrollbar-width:none}
#wishov .tools::-webkit-scrollbar{display:none}
#wishov .tools button,#wishov .chips button{flex:none;font:inherit;font-size:.85em;border:1px solid #f3d27a44;background:#00000055;color:#f6ead0;border-radius:2em;padding:.45em .9em;white-space:nowrap;cursor:pointer}
#wishov .tools button.on{background:#f3d27a;color:#3a2408}
#wishov .paper{position:relative;z-index:2;width:min(94vw,560px);flex:1 1 auto;min-height:40vh;max-height:calc(100vh - 15em);overflow:auto;padding:1.5em 1.4em 1.2em;border-radius:6px;--ink:#4a2c12;--ink1:#4a2c12;--head:#7a2a10;
  box-shadow:0 30px 80px #000c,inset 0 0 70px var(--edge,#c9952f44);transform-origin:50% 100%;font-family:VGHand,Georgia,serif;cursor:text;color:var(--ink)}
#wishov .paper.lined::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(180deg,transparent 0 1.9em,#b8863a22 1.9em calc(1.9em + 1px));pointer-events:none}
#wishov .paper.ebru{border:12px solid transparent;border-image:repeating-linear-gradient(45deg,#1e4f7a 0 6px,#d9b44a 6px 10px,#8c2a2a 10px 14px,#f1e4c4 14px 18px) 12}
#wishov .paper.rice::after{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(97deg,transparent 0 23px,#0000000a 23px 24px),repeating-linear-gradient(13deg,transparent 0 41px,#00000008 41px 42px)}
#wishov .paper.cotton{outline:2px solid #c9a24a;outline-offset:-8px}
#wishov .paper .top{text-align:right;font-size:.95em;opacity:.9;margin-bottom:.4em;min-height:1em}
#wishov .paper .hd{font-size:1.35em;font-weight:700;margin:.1em 0 .5em;color:var(--head);text-align:center;letter-spacing:.08em}
#wishov .paper .tg{display:block;margin:0 auto .2em;width:5.5em;height:3.4em}
#wishov .paper .bd{font-size:1.18em;line-height:1.6;white-space:pre-wrap;word-break:break-word;min-height:5em}
#wishov .paper .tail{white-space:pre-wrap;margin-top:1em;text-align:right;font-size:1.05em;color:var(--head)}
#wishov .paper .tail .pl{display:block;text-align:left;font-size:.9em;margin-top:.6em;color:var(--ink)}
#wishov .paper span.c{display:inline;position:relative}
#wishov .paper span.w{opacity:0}
#wishov .paper span.on{animation:stroke .38s ease-out both}
@keyframes stroke{0%{opacity:0;clip-path:inset(0 100% 0 0);filter:blur(1.5px)}35%{opacity:1}100%{opacity:var(--a,1);clip-path:inset(0 0 0 0);filter:blur(0)}}
#wishov .paper span.ox{transition:color 5s ease-in;color:var(--ink1)!important}
#wishov .paper.gold span.c,#wishov .paper.silver span.c{background:linear-gradient(100deg,var(--g1),var(--g2) 40%,var(--g3) 55%,var(--g1));background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:shine 4s linear infinite}
#wishov .paper.gold span.w,#wishov .paper.silver span.w{animation:none}
#wishov .paper.gold{--g1:#6a470c;--g2:#b8862a;--g3:#f2d47e}
#wishov .paper.gold span.c,#wishov .paper.silver span.c{filter:drop-shadow(0 0 .6px #3a2a0888)}
#wishov .paper.silver{--g1:#4a515a;--g2:#9aa1ab;--g3:#e6e9ee}
@keyframes shine{to{background-position:-300% 0}}
#wishov .paper.dust span.on::after{content:"";position:absolute;left:30%;top:-10%;width:3px;height:3px;border-radius:50%;background:#e9c564;box-shadow:6px 9px 0 -1px #e9c564,-3px 14px 0 -1px #f3d27a;opacity:.85}
#wishov .paper.vanish span.on{animation:none;opacity:1}
#wishov .paper.vanish span.gone{opacity:.05;transition:opacity 2.6s ease-in}
#wishov .paper.vanish.warm span.c{opacity:1!important;color:#6b3a10!important;transition:opacity .5s,color .5s;text-shadow:0 0 6px #ffb04a66}
#wishov .paper.vanish.warm{box-shadow:0 30px 80px #000c,inset 0 0 90px #ff9a3a66}
#wishov .paper span.ini{font-size:2.6em;line-height:.8;float:left;margin:.08em .12em 0 0;color:#b3261e;font-weight:700}
#wishov .paper.gold span.ini,#wishov .paper.silver span.ini{color:transparent}
#wishov .paper .holly{position:absolute;font-size:1.6em;opacity:.9;pointer-events:none}
#wishov .paper .wseal{position:absolute;right:1.2em;bottom:1em;width:4.2em;height:4.2em;border-radius:50%;display:grid;place-items:center;font-size:1.3em;transform:scale(0) rotate(-20deg);transition:transform .35s cubic-bezier(.3,1.8,.5,1);box-shadow:0 3px 8px #0007,inset 0 0 0 4px #ffffff22}
#wishov .paper .wseal.st{border-radius:8px;font-family:serif;color:#fff;font-weight:700;font-size:1.6em}
#wishov textarea.hid{position:absolute;left:0;top:0;width:100%;height:100%;opacity:0;font-size:16px;resize:none;border:0;background:transparent;color:transparent;caret-color:transparent;z-index:1}
#wishov .chips{z-index:3;display:flex;gap:.35em;overflow-x:auto;width:min(96vw,620px);padding:.5em .2em 0;scrollbar-width:none}
#wishov .wbar{z-index:3;display:flex;flex-wrap:wrap;gap:.5em;justify-content:center;margin:.6em 0 calc(env(safe-area-inset-bottom) + .6em);width:min(94vw,560px)}
#wishov .wbar button{font:inherit;border:0;border-radius:2em;padding:.75em 1.2em;font-weight:700;cursor:pointer}
#wishov .wbar .go{background:linear-gradient(135deg,#ffd76a,#e0a030);color:#3a2408;box-shadow:0 6px 20px #e0a03055}
#wishov .wbar .chip{background:#ffffff18;color:#fff;font-weight:600}
#wishov .pen{position:fixed;z-index:6;width:3.2em;height:10em;left:0;top:0;pointer-events:none;transform-origin:50% 100%;transition:left .09s linear,top .09s linear;filter:drop-shadow(6px 10px 6px #0006)}
#wishov .pen.fly{transition:left .38s cubic-bezier(.4,0,.2,1),top .38s cubic-bezier(.4,0,.2,1)}
#wishov .pen svg{width:100%;height:100%;display:block;transform:rotate(var(--rot,-30deg));transform-origin:50% 100%;animation:scrib .22s ease-in-out infinite alternate paused}
#wishov .pen.go svg{animation-play-state:running}
#wishov .pen.dipping svg{animation:dip .5s ease-in-out}
@keyframes scrib{from{transform:rotate(var(--rot,-30deg)) translate(0,0)}to{transform:rotate(calc(var(--rot,-30deg) + 3deg)) translate(1px,-2px)}}
@keyframes dip{0%,100%{transform:rotate(var(--rot)) translateY(0)}45%{transform:rotate(var(--rot)) translateY(22%)}}
#wishov .well{position:fixed;z-index:5;width:3.6em;height:3.2em;pointer-events:none;filter:drop-shadow(0 8px 8px #0008)}
#wishov .sheet{position:fixed;left:0;right:0;bottom:0;z-index:9;max-height:72vh;overflow:auto;background:#1d140d;border-radius:18px 18px 0 0;padding:1em 1em calc(env(safe-area-inset-bottom) + 1em);box-shadow:0 -20px 60px #000c;animation:up .25s ease-out}
@keyframes up{from{transform:translateY(100%)}}
#wishov .sheet h3{margin:.1em 0 .6em;font-size:1.05em}
#wishov .sheet button.o{display:flex;width:100%;align-items:center;gap:.8em;text-align:left;background:#ffffff0c;border:1px solid #ffffff14;color:#f6ead0;border-radius:1em;padding:.6em .8em;margin-bottom:.4em;font:inherit;cursor:pointer}
#wishov .sheet button.o.on{border-color:#f3d27a;background:#f3d27a22}
#wishov .sheet small{display:block;opacity:.7;font-size:.8em}
#wishov .sheet .sw{width:2.4em;height:2.4em;border-radius:50%;flex:none;border:2px solid #ffffff33}
#wishov .sheet .fs{font-size:1.25em;flex:none;width:4.2em;text-align:center;color:#f3d27a}
#wishov .sheet input{width:100%;box-sizing:border-box;font:inherit;padding:.6em .8em;border-radius:.8em;border:1px solid #f3d27a55;background:#00000055;color:#fff;margin:.2em 0 .7em}
#wishov canvas.hand{position:absolute;left:0;top:0;z-index:2;pointer-events:none;touch-action:none}
#wishov .paper.handon{cursor:crosshair}
#wishov .paper.handon textarea.hid{pointer-events:none}
#wishov .pen.grab{pointer-events:auto;cursor:grab;transition:none;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#wishov .well.grab{pointer-events:auto;cursor:pointer;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#wishov .paper.handon{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#wishov .tbub{position:fixed;z-index:8;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + 6.6em);background:#1d140df2;border:1px solid #f3d27a66;border-radius:1.2em;padding:.6em .8em;display:flex;flex-wrap:wrap;gap:.4em;align-items:center;justify-content:center;max-width:94vw;box-shadow:0 10px 30px #000a;animation:up .25s ease-out}
#wishov .tbub button{font:inherit;font-size:.85em;border:0;border-radius:2em;padding:.45em .9em;background:#ffffff18;color:#fff;cursor:pointer}
#wishov .tbub button.y{background:#f3d27a;color:#3a2408;font-weight:700}
#wishov .sealrow{position:relative;z-index:3;display:flex;align-items:center;gap:.8em;margin-top:.8em;min-height:7em}
#wishov .sealrow canvas{width:6.6em;height:6.6em;flex:none}
#wishov .sealrow .spot{width:6.6em;height:6.6em;flex:none;border-radius:50%;border:3px dashed #c9a24a;display:grid;place-items:center;font-size:1em;animation:glow 1.2s ease-in-out infinite alternate;cursor:pointer;touch-action:none;background:conic-gradient(#c9a24a99 var(--p,0%),transparent 0)}
@keyframes glow{from{box-shadow:0 0 0 #f3d27a00}to{box-shadow:0 0 26px #f3d27aee}}
#wishov .sealrow .lbl{text-align:left;font-size:.85em;line-height:1.35;font-family:system-ui,sans-serif;font-style:normal;color:#6b4a1a}
#wishov .sealrow canvas.stamp{animation:thump .45s cubic-bezier(.3,1.6,.5,1)}
@keyframes thump{0%{transform:scale(1.8);opacity:0}60%{transform:scale(.92);opacity:1}100%{transform:scale(1)}}
#wishov .sheet input[type=search]{margin-bottom:.6em}
#wishov .env{position:absolute;z-index:4;width:min(70vw,340px);aspect-ratio:1.6;left:50%;top:50%;transform:translate(-50%,-50%) scale(.2);opacity:0;transition:all .7s cubic-bezier(.3,1.3,.5,1);perspective:800px}
#wishov .env .b{position:absolute;inset:0;background:linear-gradient(135deg,var(--e1,#f8db86),var(--e2,#e9bf55));border-radius:6px;box-shadow:0 20px 50px #000a}
#wishov .env .fl{position:absolute;left:0;right:0;top:0;height:62%;background:linear-gradient(180deg,var(--e1,#f3cf6a),var(--e2,#e4b44a));filter:brightness(.95) drop-shadow(0 3px 3px #0004);clip-path:polygon(0 0,100% 0,50% 100%);transform-origin:top;transform:rotateX(180deg);transition:transform .6s ease-in}
#wishov .env .sides{position:absolute;inset:0;background:linear-gradient(135deg,var(--e1,#f0c860),var(--e2,#e2b048));filter:brightness(.92);clip-path:polygon(0 0,50% 58%,100% 0,100% 100%,0 100%);border-radius:6px}
#wishov .env .seal{position:absolute;left:50%;top:56%;width:22%;aspect-ratio:1;transform:translate(-50%,-50%) scale(0);border-radius:50%;background:radial-gradient(circle at 35% 35%,#ffffff40,transparent 60%),var(--wax,#9e1424);display:grid;place-items:center;font-size:1.4em;transition:transform .35s cubic-bezier(.3,1.8,.5,1) .55s;box-shadow:0 3px 8px #0007}
#wishov .msg{position:absolute;left:0;right:0;top:calc(env(safe-area-inset-top) + 4.2em);z-index:5;text-align:center;font-size:1.15em;opacity:0;transition:opacity .8s;padding:0 1em;text-shadow:0 2px 10px #000}
#wishov .wbar.fin{position:absolute;top:calc(env(safe-area-inset-top) + 9.5em);left:50%;transform:translateX(-50%);margin:0}
`;

/* рисунки перьев (остриё — внизу по центру) */
const SVG = {
  quill: `<svg viewBox="0 0 40 200"><defs><linearGradient id="qv" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#e9e4da"/><stop offset="1" stop-color="#b9b1a2"/></linearGradient></defs><path d="M20 196 L19 120 C6 100 2 60 8 22 C10 10 16 2 22 0 C30 14 36 50 32 86 C30 104 25 116 21 122 Z" fill="url(#qv)" stroke="#8d8578" stroke-width=".8"/><path d="M20 190 Q21 90 22 2" stroke="#a89a84" stroke-width="1.2" fill="none"/><g stroke="#cfc6b6" stroke-width=".6">${Array.from({ length: 14 }, (_, i) => `<path d="M21 ${20 + i * 7} l-11 ${6 + i * .3}M22 ${18 + i * 7} l9 ${7}"/>`).join("")}</g><path d="M18.6 172 L20 199 L21.4 172 Z" fill="#2b2118"/></svg>`,
  swan: `<svg viewBox="0 0 40 200"><path d="M20 196 L19 118 C4 98 0 50 10 14 C14 4 20 0 24 2 C34 20 38 60 31 92 C28 106 24 116 21 120 Z" fill="#fbfbf8" stroke="#a9a69e" stroke-width=".8"/><path d="M20 190 Q21 90 23 4" stroke="#b8b2a6" stroke-width="1.2" fill="none"/><path d="M18.6 170 L20 199 L21.4 170 Z" fill="#3b2a1a"/><circle cx="20" cy="150" r="2" fill="#c9a24a"/></svg>`,
  reed: `<svg viewBox="0 0 40 200"><defs><linearGradient id="rd" x1="0" x2="1"><stop offset="0" stop-color="#8a5a2a"/><stop offset=".5" stop-color="#c89a5a"/><stop offset="1" stop-color="#7a4a1e"/></linearGradient></defs><rect x="15" y="4" width="10" height="160" rx="4" fill="url(#rd)"/><g stroke="#5a3a18" stroke-width="1.2"><path d="M15 52h10M15 110h10"/></g><path d="M15 164 L25 164 L22 199 L18 192 Z" fill="#c89a5a" stroke="#5a3a18" stroke-width=".8"/><path d="M18 192 L22 199" stroke="#111" stroke-width="2"/></svg>`,
  brush: `<svg viewBox="0 0 40 200"><defs><linearGradient id="bb" x1="0" x2="1"><stop offset="0" stop-color="#5c6b2a"/><stop offset=".5" stop-color="#b8b26a"/><stop offset="1" stop-color="#4c5a22"/></linearGradient></defs><rect x="15" y="2" width="10" height="140" rx="3" fill="url(#bb)"/><path d="M15 50h10M15 100h10" stroke="#3a4416" stroke-width="1.5"/><rect x="14" y="140" width="12" height="10" fill="#b3261e"/><path d="M14 150 C10 170 16 188 20 199 C24 188 30 170 26 150 Z" fill="#141414"/><circle cx="20" cy="8" r="3" fill="#b3261e"/></svg>`,
  fountain: `<svg viewBox="0 0 40 200"><defs><linearGradient id="fb" x1="0" x2="1"><stop offset="0" stop-color="#050505"/><stop offset=".45" stop-color="#3a3a3a"/><stop offset="1" stop-color="#050505"/></linearGradient><linearGradient id="fg" x1="0" x2="1"><stop offset="0" stop-color="#9a6c1a"/><stop offset=".5" stop-color="#ffe9a0"/><stop offset="1" stop-color="#9a6c1a"/></linearGradient></defs><rect x="12" y="6" width="16" height="132" rx="8" fill="url(#fb)"/><rect x="12" y="40" width="16" height="5" fill="url(#fg)"/><rect x="12" y="120" width="16" height="6" fill="url(#fg)"/><rect x="26" y="12" width="3" height="50" rx="1.5" fill="url(#fg)"/><path d="M13 138 L27 138 L25 152 L15 152 Z" fill="url(#fb)"/><path d="M14 152 C14 170 18 188 20 199 C22 188 26 170 26 152 Z" fill="url(#fg)"/><path d="M20 170 V197" stroke="#5a3a08" stroke-width=".8"/><circle cx="20" cy="166" r="1.6" fill="#5a3a08"/><path d="M20 10 l3 4 -3 4 -3 -4z" fill="#e8f6ff" stroke="#9ad" stroke-width=".4"/></svg>`,
  steel: `<svg viewBox="0 0 40 200"><defs><linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="#4a2a14"/><stop offset=".5" stop-color="#9a6438"/><stop offset="1" stop-color="#3a2010"/></linearGradient><linearGradient id="ss" x1="0" x2="1"><stop offset="0" stop-color="#6c737c"/><stop offset=".5" stop-color="#e6ebf0"/><stop offset="1" stop-color="#6c737c"/></linearGradient></defs><path d="M16 4 Q20 0 24 4 L23 150 L17 150 Z" fill="url(#sw)"/><rect x="15.5" y="146" width="9" height="14" fill="#b08a3a"/><path d="M15.5 160 L24.5 160 L21 199 L20 199 L19 199 Z" fill="url(#ss)"/><path d="M20 172 V198" stroke="#333" stroke-width=".6"/><circle cx="20" cy="170" r="1.4" fill="#333"/></svg>`,
};
const WELL = (ink) => `<svg viewBox="0 0 72 64"><defs><linearGradient id="wg" x1="0" x2="1"><stop offset="0" stop-color="#9fb4c8" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#7d93a8" stop-opacity=".55"/></linearGradient></defs><ellipse cx="36" cy="58" rx="32" ry="6" fill="#0006"/><path d="M8 26 Q8 58 36 58 Q64 58 64 26 Z" fill="url(#wg)" stroke="#c9d6e2" stroke-width="1"/><path d="M14 36 Q14 54 36 54 Q58 54 58 36 Z" fill="${ink}" opacity=".92"/><rect x="22" y="12" width="28" height="16" rx="3" fill="#b08a3a"/><ellipse cx="36" cy="12" rx="14" ry="4" fill="#d9b44a"/><ellipse cx="36" cy="12" rx="8" ry="2.4" fill="${ink}"/></svg>`;
const TUGHRA = `<svg class="tg" viewBox="0 0 120 70"><g fill="none" stroke="#b08a2e" stroke-width="2.2" stroke-linecap="round"><path d="M10 62 C30 40 40 30 34 12"/><path d="M28 62 C44 42 52 30 48 8"/><path d="M46 62 C58 44 64 30 62 6"/><ellipse cx="78" cy="44" rx="30" ry="14"/><ellipse cx="78" cy="44" rx="20" ry="8"/><path d="M10 62 H112"/></g><g fill="#1e4f7a" opacity=".6"><circle cx="78" cy="44" r="3"/><circle cx="34" cy="12" r="2"/><circle cx="48" cy="8" r="2"/><circle cx="62" cy="6" r="2"/></g></svg>`;

/* ——— выбор из списка (нижняя шторка) ——— */
function sheet(ov, title, items, cur) {
  return new Promise((res) => {
    const sh = document.createElement("div"); sh.className = "sheet"; sh.innerHTML = `<h3>${title}</h3>`;
    for (const it of items) { const b = document.createElement("button"); b.className = "o" + (it.id === cur ? " on" : ""); b.innerHTML = `${it.pre || ""}<span>${esc(it.name)}${it.sub ? `<small>${esc(it.sub)}</small>` : ""}</span>`; b.onclick = () => { sh.remove(); res(it.id); }; sh.append(b); }
    const x = document.createElement("button"); x.className = "o"; x.style.justifyContent = "center"; x.textContent = "Закрыть"; x.onclick = () => { sh.remove(); res(null); }; sh.append(x);
    ov.append(sh);
  });
}

export async function wishComposer(api) {
  await loadFont();
  const Qm = await import("./quill.js" + Q);
  document.querySelector("#wishov")?.remove();
  if (!document.querySelector("#wishcss")) { const st = document.createElement("style"); st.id = "wishcss"; st.textContent = CSS; document.head.append(st); }
  const S = api.S, now = api.now ? api.now() : new Date(), mid = nextMidnight(now);
  const NY = api.mode !== "letter";
  const ov = document.createElement("div"); ov.id = "wishov"; ov.className = "pick"; document.body.append(ov);
  const treeBox = document.createElement("canvas"); treeBox.className = "wtree"; if (NY) ov.append(treeBox);
  let tree = null; if (NY) try { const M = await import("./tree.js" + Q); tree = new M.Tree3D(treeBox, { letters: (S.wishes || []).length, gifts: 3 }); } catch { /* */ }
  let stopped = false; const close = () => { stopped = true; tree?.stop(); ov.remove(); };
  const top = document.createElement("div"); top.className = "wtop"; top.innerHTML = `<button data-x>✕ Закрыть</button><b>${NY ? "✉️ Новогоднее пожелание" : "✍️ Письмо пером"}</b><span></span>`; ov.append(top);
  top.querySelector("[data-x]").onclick = close;

  // 1) кому
  const chat = await new Promise((res) => {
    const w = document.createElement("div"); w.className = "wpick";
    w.innerHTML = `<div style="text-align:center;font-size:1.1em;margin-bottom:.3em">${NY ? "Кому написать пожелание?" : "Кому письмо?"}</div><input placeholder="🔎 Найти человека…" autocomplete="off"><div class="wlist"></div>`;
    ov.append(w);
    const all = api.chats();
    const draw = () => { const q = w.querySelector("input").value.trim().toLowerCase(), l = w.querySelector(".wlist"); l.innerHTML = "";
      for (const c of all.filter((c) => !q || c.title.toLowerCase().includes(q)).slice(0, 60)) { const b = document.createElement("button"); b.innerHTML = `<i>${esc((c.title || "?").trim()[0] || "?")}</i><span>${esc(c.title)}</span>`; b.onclick = () => { w.remove(); res(c); }; l.append(b); } };
    w.querySelector("input").oninput = draw; draw();
    top.querySelector("[data-x]").onclick = () => { close(); res(null); };
  });
  if (!chat) return;
  ov.classList.remove("pick");
  top.querySelector("[data-x]").onclick = close;

  // 2) набор: перо, чернила, шрифт, бумага, вид документа — запоминаются
  const L = (S.letter ||= {});
  const st = { doc: NY ? "ny" : (L.doc && L.doc !== "ny" ? L.doc : "letter"), pen: L.pen || (NY ? "steel" : "quill"), ink: L.ink, font: L.font, paper: L.paper,
    to: chat.title, city: L.city ?? (Intl.DateTimeFormat().resolvedOptions().timeZone === "Europe/Kyiv" ? "Киеве" : ""), obr: L.obr || "Милостивый государь", fem: !!L.fem };
  const P = () => PENS[st.pen] || PENS.quill;
  st.ink ||= NY ? "sepia" : P().ink; st.font ||= P().font; st.paper ||= NY ? "ny" : P().paper;
  const beforeNY = NY && now.getMonth() === 11 && mid - now > 90 * 1000;
  let atMidnight = beforeNY;
  const first = (chat.title || "").split(/\s+/)[0];
  const D = () => DOCS[st.doc] || DOCS.letter;
  const oldDate = (d) => `${MONTHS[d.getMonth()]} ${d.getDate()} дня ${d.getFullYear()} года`;
  const fill = (t) => (t || "").replace(/\{(\S+?)\}/g, (_, k) => ({ "кому": st.to, "кому1": first, "я": api.me || "", "город": st.city || "…", "дата": `${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()} г.`, "датаС": oldDate(now), "год": mid.getFullYear(), "обр": st.obr, "ийся": st.fem ? "аяся" : "ийся", "а": st.fem ? "а" : "" })[k] ?? "");

  const tools = document.createElement("div"); tools.className = "tools"; ov.append(tools);
  const paper = document.createElement("div"); paper.className = "paper"; ov.append(paper);
  paper.innerHTML = `<div class="top"></div><div class="hd"></div><div class="bd"></div><div class="tail"></div><div class="wseal"></div><textarea class="hid" maxlength="${MAX}" aria-label="Текст письма"></textarea>`;
  const chips = document.createElement("div"); chips.className = "chips"; ov.append(chips);
  const bar = document.createElement("div"); bar.className = "wbar"; ov.append(bar);
  const pen = document.createElement("div"); pen.className = "pen"; ov.append(pen);
  const well = document.createElement("div"); well.className = "well"; ov.append(well);
  const ta = paper.querySelector("textarea"), bd = paper.querySelector(".bd"), hd = paper.querySelector(".hd"), tail = paper.querySelector(".tail"), topL = paper.querySelector(".top");

  const mkSpans = (box, text, hold) => { box.textContent = ""; for (const ch of text) { const s = document.createElement("span"); s.className = "c w" + (hold ? " hold" : ""); s.textContent = ch; box.append(s); } };
  let tailWritten = false;
  const applyLook = () => {
    const ink = INKS[st.ink] || INKS.sepia, pp = PAPERS[st.paper] || PAPERS.cream, f = ff(st.font), pn = P(), d = D();
    paper.className = "paper " + st.paper + (st.paper === "ny" ? " lined" : "") + (pp.ebru ? " ebru" : "") + (ink.gold ? " gold" : "") + (ink.silver ? " silver" : "") + (ink.dust ? " dust" : "") + (ink.vanish ? " vanish" : "");
    paper.style.background = `radial-gradient(ellipse at 50% 40%,${pp.bg[0]},${pp.bg[1]} 60%,${pp.bg[2]})`;
    paper.style.setProperty("--edge", pp.edge); paper.style.setProperty("--ink", ink.c); paper.style.setProperty("--ink1", ink.c1 || ink.c);
    paper.style.setProperty("--head", d.ini || d.title && st.doc !== "ny" ? (ink.gold || ink.silver ? ink.c : "#8a1c14") : "#7a2a10");
    paper.style.fontFamily = famOf(st.font); paper.style.fontStyle = f.italic ? "italic" : "normal";
    pen.innerHTML = SVG[pn.svg] || SVG.quill; pen.style.setProperty("--rot", pn.rot + "deg");
    well.innerHTML = WELL(ink.gold ? "#c9a24a" : ink.silver ? "#aab" : ink.vanish ? "#e8dcb0" : ink.c); well.style.display = pn.dip ? "" : "none";
    paper.querySelectorAll(".holly").forEach((h) => h.remove());
    if (d.emoji) paper.insertAdjacentHTML("afterbegin", `<span class="holly" style="left:.3em;top:.2em">🎄</span><span class="holly" style="right:.3em;top:.2em">❄️</span>`);
    paper.querySelector(".tg")?.remove(); if (d.tughra) hd.insertAdjacentHTML("beforebegin", TUGHRA);
    const seal = paper.querySelector(".wseal"); seal.className = "wseal" + (pn.stamp ? " st" : ""); seal.style.background = pn.stamp ? "#b3261e" : `radial-gradient(circle at 35% 35%,#ffffff40,transparent 60%),${pn.wax}`; seal.textContent = pn.stamp ? "印" : d.seal;
    bd.querySelectorAll(".ini").forEach((s) => s.classList.remove("ini")); if (d.ini) bd.querySelector("span.c")?.classList.add("ini");
    for (const [k, b] of Object.entries(btn)) b.classList.toggle("on", k === "hand" && hand), b.title = k;
    btn.vanish.style.display = ink.vanish ? "" : "none"; btn.undo.style.display = hand ? "" : "none"; redraw?.();
    Object.assign(L, { doc: NY ? L.doc : st.doc, pen: st.pen, ink: st.ink, font: st.font, paper: st.paper, city: st.city, obr: st.obr, fem: st.fem }); api.save?.();
  };
  let prevOpen = "";
  const applyDoc = () => {
    const d = D();
    mkSpans(hd, fill(d.title)); mkSpans(topL, d.top ? fill(d.place) : "");
    tail.textContent = ""; const cl = document.createElement("div"); mkSpans(cl, [fill(d.close), fill(d.sign)].filter(Boolean).join("\n"), true); tail.append(cl);
    if (d.place && !d.top) { const pl = document.createElement("span"); pl.className = "pl"; mkSpans(pl, fill(d.place), true); tail.append(pl); }
    const op = fill(d.open), v = ta.value, sep = op && !op.endsWith(" ") && !op.endsWith("\n") ? (d.open.endsWith(":") || d.open.endsWith("!") ? "\n" : " ") : "";
    if (!v || v === prevOpen || v.startsWith(prevOpen) && prevOpen) ta.value = op + sep + (prevOpen && v.startsWith(prevOpen) ? v.slice(prevOpen.length) : "");
    prevOpen = op + sep; sync();
    chips.innerHTML = ""; for (const c of d.chips || []) { const b = document.createElement("button"); b.textContent = fill(c).replace(/\n/g, "↵ "); b.onclick = () => insert(fill(c) + (/\s$|^\n/.test(c) ? "" : " ")); chips.append(b); }
    if (d.legal) api.toast?.("📃 Старинное оформление — для красоты; юридическую силу даёт документ по современным правилам");
    applyLook();
  };
  const insert = (t) => { const a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a, v = ta.value; ta.value = (v.slice(0, a) + t + v.slice(b)).slice(0, MAX); ta.selectionStart = ta.selectionEnd = Math.min(MAX, a + t.length); sync(); ta.focus(); };

  // кнопки набора
  const btn = {};
  const addB = (k, label, fn) => { const b = document.createElement("button"); b.textContent = label; b.onclick = fn; tools.append(b); btn[k] = b; };
  if (!NY) addB("doc", "📜 Документ", async () => { const r = await sheet(ov, "Что пишем?", Object.entries(DOCS).filter(([k]) => k !== "ny").map(([id, d]) => ({ id, name: d.name, sub: d.legal ? "старинное оформление" : "" })), st.doc); if (r) { st.doc = r; applyDoc(); } });
  addB("pen", "🪶 Перо", async () => { const r = await sheet(ov, "Чем пишем?", Object.entries(PENS).map(([id, p]) => ({ id, name: p.name, sub: p.era, pre: `<span class="sw" style="background:${(INKS[p.ink] || {}).c}"></span>` })), st.pen); if (r) { st.pen = r; const p = P(); if (!NY) { st.ink = p.ink; st.paper = p.paper; } st.font = p.font; applyLook(); api.toast?.("Чернила, шрифт и бумага подобраны под перо — можно поменять"); } });
  addB("ink", "🫙 Чернила", async () => { const r = await sheet(ov, "Какие чернила?", Object.entries(INKS).map(([id, i]) => ({ id, name: i.name, sub: i.note || "", pre: `<span class="sw" style="background:${i.gold ? "linear-gradient(135deg,#8a6418,#ffe9a0,#8a6418)" : i.silver ? "linear-gradient(135deg,#5f6670,#fff,#5f6670)" : i.vanish ? "repeating-linear-gradient(45deg,#e8dcb0 0 4px,transparent 4px 8px)" : i.c}"></span>` })), st.ink); if (r) { st.ink = r; applyLook(); } });
  addB("font", "🔤 Шрифт", async () => { const r = await sheet(ov, "Каким почерком?", FONTS.filter(fontOk).map((f) => ({ id: f.id, name: f.name, pre: `<span class="fs" style="font-family:${famOf(f.id)};font-style:${f.italic ? "italic" : "normal"}">Жизнь</span>` })), st.font); if (r) { st.font = r; applyLook(); } });
  addB("paper", "📄 Бумага", async () => { const r = await sheet(ov, "На какой бумаге?", Object.entries(PAPERS).map(([id, p]) => ({ id, name: p.name, pre: `<span class="sw" style="border-radius:6px;background:linear-gradient(135deg,${p.bg.join(",")})"></span>` })), st.paper); if (r) { st.paper = r; applyLook(); } });
  if (!NY) addB("who", "🏷 Кому / город", () => {
    const sh = document.createElement("div"); sh.className = "sheet";
    sh.innerHTML = `<h3>Подстановки — впишутся сами</h3><small>Кому (как в письме: «Ивану Петровичу», «Его Сиятельству графу…»)</small><input data-to value="${esc(st.to)}"><small>Обращение</small><input data-obr value="${esc(st.obr)}"><small>Город (где «дано»: «Киеве», «Стамбуле»…)</small><input data-city value="${esc(st.city)}"><button class="o" data-fem>${st.fem ? "✅" : "⬜️"} Пишет женщина (нижеподписавшаяся, дала…)</button><button class="o" data-ok style="justify-content:center;background:#f3d27a;color:#3a2408;font-weight:700">Готово</button>`;
    sh.querySelector("[data-fem]").onclick = (e) => { st.fem = !st.fem; e.currentTarget.textContent = (st.fem ? "✅" : "⬜️") + " Пишет женщина (нижеподписавшаяся, дала…)"; };
    sh.querySelector("[data-ok]").onclick = () => { st.to = sh.querySelector("[data-to]").value.trim() || chat.title; st.obr = sh.querySelector("[data-obr]").value.trim(); st.city = sh.querySelector("[data-city]").value.trim(); sh.remove(); applyDoc(); };
    ov.append(sh);
  });
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) addB("mic", "🎤 Надиктовать", () => {
    try { const r = new SR(); r.lang = L.micLang || "ru-RU"; r.interimResults = false; btn.mic.textContent = "🎙 Говори…";
      r.onresult = async (e) => { let t = e.results[0][0].transcript; if (api.hasAI?.() && L.autoEmo !== false) { btn.mic.textContent = "🎭 Слушаю настроение…"; const em = await emotion(t, true); if (em) t = em; } insert(t + " "); btn.mic.textContent = "🎤 Надиктовать"; offerTranslate(); };
      r.onend = () => { if (btn.mic.textContent.startsWith("🎙")) btn.mic.textContent = "🎤 Надиктовать"; }; r.onerror = () => { btn.mic.textContent = "🎤 Надиктовать"; api.toast?.("⚠️ Не расслышал — попробуй ещё"); }; r.start(); } catch { api.toast?.("⚠️ Диктовка недоступна"); }
  });
  const MICL = [["ru-RU", "Русский"], ["uk-UA", "Українська"], ["en-US", "English"], ["pl-PL", "Polski"], ["de-DE", "Deutsch"], ["fr-FR", "Français"], ["es-ES", "Español"], ["it-IT", "Italiano"], ["pt-BR", "Português"], ["tr-TR", "Türkçe"], ["ar-SA", "العربية"], ["he-IL", "עברית"], ["hi-IN", "हिन्दी"], ["zh-CN", "中文"], ["ja-JP", "日本語"], ["ko-KR", "한국어"], ["ka-GE", "ქართული"], ["kk-KZ", "Қазақша"]];
  if (SR) addB("micl", "🗣 " + (L.micLang || "ru-RU").slice(0, 2).toUpperCase(), async () => { const r = await sheet(ov, "На каком языке будешь говорить?", MICL.map(([id, name]) => ({ id, name })), L.micLang || "ru-RU"); if (r) { L.micLang = r; btn.micl.textContent = "🗣 " + r.slice(0, 2).toUpperCase(); api.save?.(); } });
  addB("tr", "🌐 Перевод", () => translate());
  addB("emo", "🎭 Эмоция", async () => { const v = ta.value.trim(); if (!v) return api.toast?.("Сначала напиши или надиктуй ✍️"); btn.emo.textContent = "🎭 Чувствую…"; const r = await emotion(v); btn.emo.textContent = "🎭 Эмоция"; if (r) { ta.value = r.slice(0, MAX); sync(); } });
  addB("hand", "✋ Рукой", () => setHand(!hand));
  addB("undo", "↩️ Штрих", () => { strokes.pop(); redraw(); });
  addB("say", L.say ? "🔊 Вслух: вкл" : "🔈 Вслух", () => { L.say = !L.say; btn.say.textContent = L.say ? "🔊 Вслух: вкл" : "🔈 Вслух"; api.save?.(); if (!L.say) speechSynthesis?.cancel(); });
  addB("vanish", "🕯 Проявить", () => {});
  const warm = (on) => paper.classList.toggle("warm", on);
  btn.vanish.onpointerdown = () => warm(true); btn.vanish.onpointerup = btn.vanish.onpointerleave = () => warm(false);

  // 3) перо пишет: буквы появляются по одной, перо макается в чернильницу
  let shown = "", ink = 1, wordBuf = "", trLang = null, trStart = -1;
  const sayWord = (w) => { try { if (speechSynthesis.pending && speechSynthesis.speaking) return; const u = new SpeechSynthesisUtterance(w); u.rate = 1.05;
    u.lang = /[іїєґ]/i.test(w) ? "uk-UA" : /[\u0400-\u04FF]/.test(w) ? "ru-RU" : trLang || (/[a-z]/i.test(w) ? "en-US" : navigator.language); speechSynthesis.speak(u); } catch { /* */ } };

  /* 🌐 перевод и 🎭 эмоция — через ИИ (ключ из настроек) */
  const jsonOf = (t) => { try { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { return null; } };
  async function emotion(text, quiet) {
    try {
      const r = await api.ai?.(`Ты помогаешь человеку красиво оформить его письмо. Определи, с каким чувством он пишет (радость, нежность, грусть, тоска, гнев, обида, восторг, тревога, торжественность, шутка…). НЕ меняй слова, язык и смысл. Только расставь знаки препинания, многоточия, восклицательные и вопросительные знаки, тире, заглавные буквы и абзацы так, чтобы текст передавал это чувство, по правилам пунктуации этого языка. Если тон личный и неформальный — можно добавить 1–2 уместных эмодзи в конце фраз; в официальных документах эмодзи не добавляй. Ответь только JSON: {"mood":"чувство по-русски","emoji":"один эмодзи","text":"оформленный текст"}`, text);
      const j = r && jsonOf(r); if (!j?.text) return null; if (!quiet || j.mood) api.toast?.(`🎭 Настроение: ${j.mood || "—"} ${j.emoji || ""}`); return String(j.text);
    } catch (e) { api.toast?.("⚠️ ИИ: " + (e.message || e)); return null; }
  }
  let bub = null;
  const bubble = (html, acts) => { bub?.remove(); bub = document.createElement("div"); bub.className = "tbub"; bub.innerHTML = html; for (const [label, fn, y] of acts) { const b = document.createElement("button"); b.textContent = label; if (y) b.className = "y"; b.onclick = () => { bub?.remove(); bub = null; fn?.(); }; bub.append(b); } ov.append(bub); };
  const offerTranslate = () => { if (!ta.value.trim() || trStart >= 0) return; bubble("🌐 Перевести на другой язык?", [["Перевести", () => translate(), true], ["Нет", null]]); setTimeout(() => bub?.textContent.startsWith("🌐 Перевести") && (bub.remove(), bub = null), 9000); };
  async function translate() {
    if (!api.hasAI?.()) { api.ai?.("", ""); return; }
    const src = (trStart >= 0 ? ta.value.slice(0, trStart) : ta.value).trim(); if (!src) return api.toast?.("Сначала напиши или надиктуй ✍️");
    const lang = await new Promise((res) => { // список языков с поиском
      const sh = document.createElement("div"); sh.className = "sheet"; sh.innerHTML = `<h3>🌐 На какой язык? <small>${Qm.LANGS.length} языков</small></h3><input type="search" placeholder="🔎 Найти язык…">`; const box = document.createElement("div"); sh.append(box);
      const recent = L.trRecent || [];
      const draw = () => { const q = sh.querySelector("input").value.trim().toLowerCase(); box.innerHTML = ""; const list = Qm.LANGS.filter((l) => !q || (l.ru + " " + l.nat + " " + l.code).toLowerCase().includes(q)).sort((a, b) => (recent.includes(b.code) ? 1 : 0) - (recent.includes(a.code) ? 1 : 0));
        for (const l of list) { const b = document.createElement("button"); b.className = "o"; b.innerHTML = `<span>${esc(l.ru)}<small>${esc(l.nat)}</small></span>`; b.onclick = () => { sh.remove(); res(l); }; box.append(b); } };
      sh.querySelector("input").oninput = draw; draw(); const x = document.createElement("button"); x.className = "o"; x.style.justifyContent = "center"; x.textContent = "Закрыть"; x.onclick = () => { sh.remove(); res(null); }; sh.append(x); ov.append(sh);
    });
    if (!lang) return;
    L.trRecent = [lang.code, ...(L.trRecent || []).filter((c) => c !== lang.code)].slice(0, 5); api.save?.();
    btn.tr.textContent = "🌐 Перевожу…";
    try {
      const formal = DOCS[st.doc]?.ini || DOCS[st.doc]?.legal ? "Это старинный официальный документ — переведи торжественным официальным слогом, как такие документы звучат в традиции этого языка, но понятно современному читателю." : "";
      const r = await api.ai?.(`Ты лучший переводчик. Переведи текст на язык: ${lang.ru} (${lang.nat}, код ${lang.code}). Пиши так, как в 2026 году естественно пишут живые носители этого языка: современная лексика, естественный порядок слов и синтаксис, без кальки с оригинала. Соблюдай правила пунктуации и типографики именно этого языка (кавычки, пробелы перед знаками, ¿¡, 。、, направление письма и т. п.). Передай чувство автора (радость, нежность, грусть, гнев, шутку) средствами этого языка. Имена людей оставь узнаваемыми. ${formal} Ответь только переводом, без пояснений.`, src);
      if (!r) return;
      trLang = lang.code; const head = `\n\n— ${lang.nat} —\n`; ta.value = (src + head + r.trim()).slice(0, MAX); trStart = src.length; sync();
      bubble(`🌐 ${esc(lang.ru)}: на листе оригинал и перевод`, [["Оставить только перевод", keepTr, true], ["Оставить оба", null], ["Убрать перевод", () => { ta.value = src; trStart = -1; trLang = null; sync(); }]]);
    } catch (e) { api.toast?.("⚠️ Перевод: " + (e.message || e)); } finally { btn.tr.textContent = "🌐 Перевод"; }
  }
  function keepTr() { if (trStart < 0) return; const v = ta.value, i = v.indexOf("—\n", trStart); ta.value = i >= 0 ? v.slice(i + 2) : v.slice(trStart); trStart = -1; sync(); api.toast?.("Оставлен только перевод ✨"); }
  ta.addEventListener("click", () => { if (trStart >= 0 && (ta.selectionStart ?? 0) > trStart + 3 && !hand) bubble("Оставить только перевод?", [["Да", keepTr, true], ["Нет", null]]); });

  /* ✋ письмо рукой: взять перо, макнуть, писать пальцем или стилусом; система выравнивает строки и сглаживает */
  let hand = false, inHand = false, inkH = 1, lastEnd = 0, cur = null, idleT = 0; const strokes = [];
  const cv = document.createElement("canvas"); cv.className = "hand";
  const HW = { quill: [2.6, 1400], swan: [2.5, 1500], qalam: [4.2, 1000], brush: [6.5, 700], gold: [2.3, Infinity], steel: [2.1, 1700] };
  function redraw() {
    if (!cv.isConnected) return; const dpr = devicePixelRatio || 1, W = paper.scrollWidth, H = Math.max(paper.scrollHeight, paper.clientHeight);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + "px"; cv.style.height = H + "px"; }
    const x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    const ik = INKS[st.ink] || INKS.sepia, warmOn = paper.classList.contains("warm"), now2 = Date.now();
    let col = ik.c1 || ik.c; if (ik.gold || ik.silver) { const g = x.createLinearGradient(0, 0, W, H); const a = ik.gold ? ["#6a470c", "#b8862a", "#f2d47e"] : ["#4a515a", "#9aa1ab", "#dfe3e8"]; g.addColorStop(0, a[0]); g.addColorStop(0.45, a[1]); g.addColorStop(0.5, a[2]); g.addColorStop(0.55, a[1]); g.addColorStop(1, a[0]); col = g; }
    for (const s of strokes) { const a0 = s.a; if (ik.vanish && !warmOn && s !== cur) s.a = Math.max(0.05, a0 * Math.min(1, Math.max(0.05, 1 - (now2 - s.t - 1600) / 2600))); Qm.drawStroke(x, s, ik.vanish && warmOn ? "#6b3a10" : col); s.a = a0; }
    if (ik.vanish && strokes.some((s) => now2 - s.t < 4400)) requestAnimationFrame(redraw);
  }
  function setHand(on) {
    hand = on; paper.classList.toggle("handon", on); pen.classList.toggle("grab", on); well.classList.toggle("grab", on); btn.hand.classList.toggle("on", on); btn.undo.style.display = on ? "" : "none";
    if (on) { if (!cv.isConnected) paper.append(cv); cv.style.pointerEvents = "auto"; ta.blur(); redraw(); inHand = false; syncGrab(); inkH = P().dip ? inkH : 1;
      api.toast?.(P().dip ? "✋ Пиши пальцем или Apple Pencil прямо на листе. Чернила кончатся — коснись чернильницы" : "✋ Пиши пальцем или Apple Pencil прямо на листе"); }
    else { cv.style.pointerEvents = "none"; }
  }
  const rectHas = (r, e) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  let dragPen = false, atWell = false, wellTaps = 0;
  function syncGrab() { pen.classList.toggle("grab", hand && !inHand); } /* перо в руке — касания идут на лист, а не на перо */
  pen.addEventListener("pointerdown", (e) => { if (!hand) return; e.preventDefault(); dragPen = true; pen.setPointerCapture?.(e.pointerId); });
  pen.addEventListener("pointermove", (e) => { if (dragPen) place(e.clientX, e.clientY); });
  pen.addEventListener("pointerup", (e) => { if (!dragPen) return; dragPen = false;
    if (P().dip && rectHas(well.getBoundingClientRect(), e)) { atWell = true; inHand = false; syncGrab(); const r = well.getBoundingClientRect(); place(r.left + r.width / 2, r.top + r.height * 0.45); api.toast?.("Коснись чернильницы — перо обмакнётся"); }
    else if (rectHas(paper.getBoundingClientRect(), e)) { inHand = true; syncGrab(); atWell = false; api.toast?.(inkH > 0.05 ? "Пиши ✍️" : "Перо сухое — сначала обмакни его в чернильницу"); }
  });
  let lastTip = null, dipping = false;
  well.addEventListener("pointerdown", async (e) => { if (!hand || dipping || !P().dip) return; e.preventDefault(); dipping = true;
    const r = well.getBoundingClientRect(); pen.style.transition = ""; pen.classList.add("fly"); place(r.left + r.width / 2, r.top + r.height * 0.45); await sleep(400);
    pen.classList.add("dipping"); await sleep(520); pen.classList.remove("dipping"); inkH = 1; dry = false; atWell = false;
    if (lastTip) { place(...lastTip); await sleep(400); inHand = true; syncGrab(); api.toast?.("🖋 Перо в чернилах — пиши дальше"); } else api.toast?.("🖋 Перо в чернилах — коснись листа и пиши");
    pen.classList.remove("fly"); dipping = false; });
  const ptOf = (e) => { const r = cv.getBoundingClientRect(), pr = e.pressure && e.pointerType === "pen" ? 0.55 + e.pressure : 1; return { x: e.clientX - r.left, y: e.clientY - r.top, pr }; };
  let dry = false;
  cv.addEventListener("pointerdown", (e) => {
    if (!hand) return; e.preventDefault();
    if (dipping) return;
    if (!inHand) { inHand = true; syncGrab(); atWell = false; api.toast?.("✍️ Перо в руке — пиши"); }
    if (inkH <= 0.02) { if (!dry) api.toast?.("Чернила кончились — коснись чернильницы, перо обмакнётся"); dry = true; return; }
    dry = false; cv.setPointerCapture?.(e.pointerId); clearTimeout(idleT);
    const p = ptOf(e), [base] = HW[st.pen] || HW.quill, last = strokes[strokes.length - 1];
    const w = base * (0.6 + 0.4 * inkH) * p.pr;
    if (last && Date.now() - lastEnd < 280 && Math.hypot(last.pts.at(-1).x - p.x, last.pts.at(-1).y - p.y) < 10) { cur = last; cur.pts.push({ x: p.x, y: p.y, w }); } // сшиваю разрыв
    else { cur = { pts: [{ x: p.x, y: p.y, w }], a: 0.45 + 0.55 * inkH, t: Date.now() }; strokes.push(cur); }
    pen.style.transition = "none"; place(e.clientX, e.clientY); lastTip = [e.clientX, e.clientY]; pen.classList.add("go"); redraw();
  });
  cv.addEventListener("pointermove", (e) => {
    if (!cur) return; const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; const [base, len] = HW[st.pen] || HW.quill;
    for (const ev of evs) { const p = ptOf(ev), q = cur.pts.at(-1), d = Math.hypot(p.x - q.x, p.y - q.y); if (d < 0.8) continue;
      inkH -= d / len; if (inkH <= 0) { inkH = 0; break; }
      const sp = Math.min(1.35, Math.max(0.55, 1.35 - d * 0.06)); cur.pts.push({ x: p.x, y: p.y, w: base * sp * (0.6 + 0.4 * inkH) * p.pr }); }
    place(e.clientX, e.clientY); lastTip = [e.clientX, e.clientY]; redraw();
    if (inkH <= 0) { end(); api.toast?.("Чернила кончились — коснись чернильницы, перо обмакнётся"); }
  });
  const end = () => { if (!cur) return; cur.pts = Qm.smooth(cur.pts); cur.t = Date.now(); cur = null; lastEnd = Date.now(); pen.classList.remove("go"); pen.style.transition = "";
    redraw(); clearTimeout(idleT); idleT = setTimeout(() => { if (Qm.straighten(strokes)) redraw(); makeRoom(); }, 800); };
  const makeRoom = () => { // подпись и печать встают ниже рукописного текста, а не поверх
    let my = 0; for (const s of strokes) for (const p of s.pts) my = Math.max(my, p.y); if (!my) return;
    bd.style.minHeight = Math.max(0, my - bd.offsetTop + 24) + "px"; };
  cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
  btn.vanish.addEventListener("pointerdown", () => setTimeout(redraw, 0)); btn.vanish.addEventListener("pointerup", () => setTimeout(redraw, 0));
  function sync() { // сравниваю с тем, что на бумаге: стёртое исчезает, новое ждёт пера
    const v = ta.value; let i = 0; while (i < shown.length && i < v.length && shown[i] === v[i]) i++;
    const spans = [...bd.children]; spans.slice(i).forEach((s) => s.remove());
    for (const ch of v.slice(i)) { const s = document.createElement("span"); s.className = "c w"; s.textContent = ch; bd.append(s); }
    shown = v; if (D().ini) { bd.querySelectorAll(".ini").forEach((s) => s.classList.remove("ini")); bd.querySelector("span.c")?.classList.add("ini"); }
    kick();
  }
  const tipAt = (s) => { const r = s.getBoundingClientRect(); return [r.right, r.bottom - r.height * 0.28]; };
  const place = (x, y) => { const w = pen.offsetWidth, h = pen.offsetHeight; pen.style.left = x - w / 2 + "px"; pen.style.top = y - h + "px"; };
  const placeWell = () => { const r = paper.getBoundingClientRect(); well.style.left = r.left + 10 + "px"; well.style.top = r.bottom - well.offsetHeight - 10 + "px"; };
  let busy = false, idle = null;
  async function dip() {
    const r = well.getBoundingClientRect(); pen.classList.add("fly"); pen.classList.remove("go"); place(r.left + r.width / 2, r.top + r.height * 0.45); await sleep(400);
    pen.classList.add("dipping"); await sleep(520); pen.classList.remove("dipping"); ink = 1; await sleep(60);
  }
  async function writer() {
    if (busy) return; busy = true;
    while (!stopped) {
      const s = paper.querySelector("span.w:not(.hold)"); if (!s) break;
      const pn = P(), left = paper.querySelectorAll("span.w:not(.hold)").length;
      if (pn.dip && ink <= 0 && !/\s/.test(s.textContent)) { await dip(); pen.classList.add("fly"); }
      s.scrollIntoView?.({ block: "nearest" });
      const [x, y] = tipAt(s); place(x, y); pen.classList.add("go");
      if (pen.classList.contains("fly")) { await sleep(380); pen.classList.remove("fly"); }
      if (!s.isConnected) continue;
      const inkO = INKS[st.ink] || {};
      s.style.setProperty("--a", (0.74 + 0.26 * Math.max(0, ink)).toFixed(2)); s.style.top = (Math.random() - 0.5).toFixed(2) + "px";
      if (st.font === "hand" || st.font === "print") s.style.fontWeight = String(Math.round(400 + (st.pen === "brush" ? 260 : st.pen === "qalam" ? 160 : 60) * (0.5 + 0.5 * ink) + Math.random() * 40));
      if (L.say) { const ch = s.textContent; if (/[\p{L}\p{N}'’-]/u.test(ch)) wordBuf += ch; else if (wordBuf) { sayWord(wordBuf); wordBuf = ""; } }
      s.classList.remove("w"); s.classList.add("on"); if (inkO.c1) setTimeout(() => s.classList.add("ox"), 400); if (inkO.vanish) setTimeout(() => s.classList.add("gone"), 1600);
      if (!/\s/.test(s.textContent) && pn.dip) ink -= 1 / pn.dip;
      await sleep(/\s/.test(s.textContent) ? 20 : Math.max(10, pn.speed - left * 2.2));
    }
    pen.classList.remove("go"); busy = false;
    clearTimeout(idle); idle = setTimeout(() => { const l = [...paper.querySelectorAll("span.c:not(.w)")].pop(); if (l) { const [x, y] = tipAt(l); place(x + 14, y + 6); } }, 700);
  }
  const kick = () => { if (!busy) writer(); };
  ta.addEventListener("input", sync);
  paper.addEventListener("click", () => ta.focus());
  paper.addEventListener("scroll", () => { if (!busy) { const l = [...paper.querySelectorAll("span.c:not(.w)")].pop(); if (l) { const [x, y] = tipAt(l); place(x + 14, y + 6); } } });
  addEventListener("resize", placeWell);
  bar.innerHTML = `${beforeNY ? `<button class="chip" data-when>🕛 Доставить ровно в полночь</button>` : ""}<button class="go" data-seal>✉️ Запечатать${beforeNY ? " и положить под ёлку" : " и отправить"}</button>`;
  applyDoc(); await frame(); placeWell();
  { const r = paper.getBoundingClientRect(); place(r.left + 30, r.top + 60); }
  setTimeout(() => ta.focus(), 300);
  const wb = bar.querySelector("[data-when]");
  if (wb) wb.onclick = () => { atMidnight = !atMidnight; wb.textContent = atMidnight ? "🕛 Доставить ровно в полночь" : "⚡ Отправить сразу"; bar.querySelector("[data-seal]").textContent = atMidnight ? "✉️ Запечатать и положить под ёлку" : "✉️ Запечатать и отправить"; };
  const text = await new Promise((res) => { bar.querySelector("[data-seal]").onclick = () => { const t = ta.value.trim(); if ((!t || t === prevOpen.trim()) && !strokes.length) { api.toast("Напиши хотя бы пару слов ✍️"); ta.focus(); return; } res(t); }; });
  ta.blur(); tools.remove(); chips.remove(); bar.style.visibility = "hidden"; bub?.remove(); if (hand) setHand(false); makeRoom(); pen.classList.remove("grab"); well.classList.remove("grab"); ta.style.pointerEvents = "none";

  // подпись пишется пером, потом — печать
  paper.querySelectorAll("span.hold").forEach((s) => s.classList.remove("hold")); kick();
  while (paper.querySelector("span.w") && !stopped) await sleep(120);
  await sleep(250); pen.style.transition = "opacity .4s"; pen.style.opacity = "0"; well.style.opacity = "0";
  let sealC = "", sealStyle = "";
  if (st.doc === "ny") { paper.scrollTop = paper.scrollHeight; paper.querySelector(".wseal").style.transform = "scale(1) rotate(-12deg)"; await sleep(700); }
  else { // 👆 приложи палец — ставится твоя личная печать, как печать султана: значит, приказ именно твой
    const pnS = P(); sealStyle = pnS.stamp ? "stamp" : (st.pen === "qalam" || st.doc === "firman") ? "ottoman" : "wax";
    const row = document.createElement("div"); row.className = "sealrow"; row.innerHTML = `<div class="spot"><span style="font-size:2.2em">👆</span></div><div class="lbl"><b>Место для печати</b><br>Приложи палец и подержи —<br>поставится твоя личная печать</div>`;
    paper.querySelector(".tail").append(row); await frame(); row.scrollIntoView({ block: "end", behavior: "smooth" });
    const spot = row.querySelector(".spot");
    await new Promise((res) => { let t0 = 0, raf = 0;
      const tick = () => { const k = Math.min(1, (performance.now() - t0) / 600); spot.style.setProperty("--p", k * 100 + "%"); if (k >= 1) { spot.onpointerup = spot.onpointerleave = null; res(); } else raf = requestAnimationFrame(tick); };
      spot.onpointerdown = (e) => { e.preventDefault(); spot.setPointerCapture?.(e.pointerId); t0 = performance.now(); tick(); }; spot.onpointerup = spot.onpointerleave = () => { cancelAnimationFrame(raf); spot.style.setProperty("--p", "0%"); };
      ov.querySelector("[data-x]").addEventListener("click", res, { once: true }); });
    if (stopped) return;
    sealC = await Qm.sealCode(Qm.sealSeed(S), text + "|" + (api.me || "")); api.save?.();
    const c = document.createElement("canvas"), dpr = devicePixelRatio || 1; c.width = c.height = Math.round(110 * dpr); c.className = "stamp";
    Qm.drawSeal(c.getContext("2d"), 55 * dpr, 55 * dpr, 50 * dpr, { name: api.me || "", seed: Qm.sealSeed(S), style: sealStyle, color: pnS.stamp ? "#b3261e" : pnS.wax, code: sealC });
    spot.replaceWith(c); navigator.vibrate?.(35); row.querySelector(".lbl").innerHTML = `<b>Личная печать</b><br>${esc(api.me || "")}<br>№ ${sealC}`;
    await sleep(1300);
  }
  if (stopped) return;

  // открытка для получателя (её увидят и в обычном Telegram)
  const d = D(), ink0 = INKS[st.ink] || INKS.sepia;
  const card = { to: first, text, me: api.me || "", year: mid.getFullYear(), title: fill(d.title), tail: [fill(d.close), fill(d.sign)].filter(Boolean).join("\n"), place: fill(d.place), doc: st.doc, ink: st.ink, paper: st.paper, font: st.font, pen: st.pen,
    seal: sealStyle ? { style: sealStyle, code: sealC, seed: Qm.sealSeed(S) } : null, strokes: strokes.length ? strokes.map((s) => ({ pts: s.pts, a: s.a })) : null };
  const blob = await renderCard(card);

  // 4) письмо складывается в конверт: под ёлку или улетает к адресату
  bar.remove();
  const pp = PAPERS[st.paper] || PAPERS.cream, pn = P();
  const env = document.createElement("div"); env.className = "env"; env.style.setProperty("--e1", st.paper === "ny" ? "#f8db86" : pp.bg[1]); env.style.setProperty("--e2", st.paper === "ny" ? "#e9bf55" : pp.bg[2]); env.style.setProperty("--wax", pn.stamp ? "#b3261e" : pn.wax);
  env.innerHTML = `<div class="b"></div><div class="sides"></div><div class="fl"></div><div class="seal">${pn.stamp ? "印" : d.seal}</div>`; ov.append(env);
  const msg = document.createElement("div"); msg.className = "msg"; ov.append(msg);
  paper.style.transition = "transform .8s cubic-bezier(.5,0,.3,1), opacity .5s .55s"; paper.style.overflow = "hidden";
  await frame(); paper.style.transform = "perspective(900px) rotateX(75deg) scale(.45) translateY(-20%)"; paper.style.opacity = "0";
  await sleep(250); env.style.opacity = "1"; env.style.transform = "translate(-50%,-50%) scale(1)";
  await sleep(700); env.querySelector(".fl").style.transform = "rotateX(0deg)"; env.querySelector(".seal").style.transform = "translate(-50%,-50%) scale(1)";
  await sleep(1100);
  const when = atMidnight ? mid : null;
  if (NY && when) { // «от первого лица»: подходим к ёлке, конверт ложится под неё
    treeBox.style.right = "50%"; treeBox.style.transform = "translateX(50%) scale(1.15)"; treeBox.style.opacity = "1"; treeBox.style.bottom = "3%";
    env.style.transition = "all 1.6s cubic-bezier(.4,0,.2,1)"; env.style.top = "86%"; env.style.transform = "translate(-50%,-50%) scale(.22) rotate(-8deg)";
    await sleep(1650); env.style.opacity = "0"; tree?.setLetters((S.wishes || []).length + 1);
  } else { env.style.transition = "all 1.3s cubic-bezier(.5,0,.6,1)"; env.style.top = "-30%"; env.style.left = "120%"; env.style.transform = "translate(-50%,-50%) scale(.3) rotate(24deg)"; await sleep(1300); }

  // 5) отправка (отложенная — Telegram сам доставит в полночь)
  const h = (s) => esc(s);
  const lines = [card.title && d.title && st.doc !== "ny" ? card.title : NY ? "✉️ Новогоднее пожелание" : "", ink0.vanish ? `<spoiler>${h(text)}</spoiler>` : h(text), card.tail ? h(card.tail) : "", card.place ? h(card.place) : ""].filter(Boolean);
  if (strokes.length) lines.push("✍️ Часть письма написана от руки — смотри на картинке");
  if (sealC) lines.push(`🔏 Личная печать: ${h(api.me || "")}, № ${sealC}`);
  let caption = (ink0.vanish ? "🕯 Написано исчезающими чернилами — нажми на скрытый текст, чтобы проявить\n\n" : "") + lines.map((l, i) => (i === 0 && !l.startsWith("<") ? h(l) : l)).join("\n\n");
  if (caption.length > 1020) caption = ink0.vanish ? caption.slice(0, 1000) + "…</spoiler>" : caption.slice(0, 1020);
  try {
    await api.send(chat, blob, caption, when, true);
    (S.wishes ||= []).push({ to: chat.title, at: Date.now(), when: when ? +when : null, doc: st.doc }); api.save();
    msg.innerHTML = when ? `✨ Пожелание лежит под ёлкой<br><span style="font-size:.85em;opacity:.85">${esc(chat.title)} получит его ровно в 00:00 — даже если VortexGram будет закрыт</span>` : `✨ ${NY ? "Пожелание" : "Письмо"} отправлено<br><span style="font-size:.85em;opacity:.85">${esc(chat.title)} уже может его прочитать</span>`;
    if (NY) api.celebrate?.();
  } catch (e) { msg.innerHTML = `😔 Не получилось отправить<br><span style="font-size:.8em">${esc(e?.message || e)}</span>`; }
  msg.style.opacity = "1";
  const done = document.createElement("div"); done.className = "wbar fin"; done.innerHTML = `<button class="chip" data-more>✍️ Ещё ${NY ? "одно пожелание" : "письмо"}</button><button class="go" data-ok>Готово</button>`; ov.append(done);
  done.querySelector("[data-ok]").onclick = close; done.querySelector("[data-more]").onclick = () => { close(); wishComposer(api); };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

// открытка 1080×1350: бумага, узоры, текст тем же почерком и цветом чернил
export async function renderCard(o) {
  await loadFont();
  const { to, text, me, year } = o, doc = DOCS[o.doc || "ny"] || DOCS.ny, ink = INKS[o.ink || "sepia"] || INKS.sepia, pp = PAPERS[o.paper || "ny"] || PAPERS.ny, f = ff(o.font || "hand"), pn = PENS[o.pen] || PENS.steel;
  const W = 1080, H = 1350, c = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = c.getContext("2d");
  const bg = x.createRadialGradient(W / 2, H * 0.4, 50, W / 2, H / 2, H * 0.8); bg.addColorStop(0, pp.bg[0]); bg.addColorStop(0.6, pp.bg[1]); bg.addColorStop(1, pp.bg[2]); x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const vg = x.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.78); vg.addColorStop(0, "#00000000"); vg.addColorStop(1, pp.edge); x.fillStyle = vg; x.fillRect(0, 0, W, H);
  if (pp.ebru) { const cols = ["#1e4f7a", "#d9b44a", "#8c2a2a", "#f1e4c4"]; for (let i = 0; i < 160; i++) { x.fillStyle = cols[i % 4]; const t = i / 160 * 2 * (W + H); const [px, py] = t < W ? [t, 0] : t < W + H ? [W, t - W] : t < 2 * W + H ? [2 * W + H - t, H] : [0, 2 * (W + H) - t]; x.beginPath(); x.ellipse(px, py, 34, 26, i, 0, 7); x.fill(); } }
  if (o.paper === "rice") { x.strokeStyle = "#00000010"; x.lineWidth = 1; for (let i = 0; i < 90; i++) { x.beginPath(); const y0 = Math.random() * H; x.moveTo(0, y0); x.bezierCurveTo(W / 3, y0 + 40 * Math.random(), W * 2 / 3, y0 - 40 * Math.random(), W, y0 + 20); x.stroke(); } }
  x.strokeStyle = pp.line; x.lineWidth = 6; x.strokeRect(36, 36, W - 72, H - 72); x.lineWidth = 2; x.strokeRect(52, 52, W - 104, H - 104);
  const emo = "'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
  x.textAlign = "center"; x.textBaseline = "middle";
  if (doc.emoji) { x.font = `84px ${emo}`; x.fillText("🎄", 130, 140); x.fillText("❄️", W - 130, 140); x.font = `64px ${emo}`; x.fillText("✨", 120, H - 120); x.fillText("🎁", W - 120, H - 120); }
  const fam = famOf(o.font || "hand"), F = (sz, w = 400) => `${f.italic ? "italic " : ""}${w} ${sz}px ${fam}`;
  const inkFill = (y0, y1) => { if (ink.gold || ink.silver) { const g = x.createLinearGradient(0, y0, W, y1); const a = ink.gold ? ["#6a470c", "#b8862a", "#f2d47e"] : ["#4a515a", "#9aa1ab", "#dfe3e8"]; g.addColorStop(0, a[0]); g.addColorStop(0.4, a[1]); g.addColorStop(0.5, a[2]); g.addColorStop(0.6, a[1]); g.addColorStop(1, a[0]); return g; } return ink.c1 || ink.c; };
  const head = ink.gold || ink.silver ? inkFill(0, 300) : doc.title && o.doc !== "ny" ? "#8a1c14" : "#7a2a10";
  let y = 190;
  if (doc.tughra) { x.save(); x.translate(W / 2 - 150, 90); x.scale(2.5, 2.5); x.strokeStyle = "#b08a2e"; x.lineWidth = 2.2; x.lineCap = "round"; for (const p of ["M10 62 C30 40 40 30 34 12", "M28 62 C44 42 52 30 48 8", "M46 62 C58 44 64 30 62 6", "M10 62 H112"]) x.stroke(new Path2D(p)); x.beginPath(); x.ellipse(78, 44, 30, 14, 0, 0, 7); x.stroke(); x.beginPath(); x.ellipse(78, 44, 20, 8, 0, 0, 7); x.stroke(); x.restore(); y = 300; }
  if (doc.top && o.place) { x.textAlign = "right"; x.fillStyle = ink.c1 || ink.c; x.font = F(34); x.fillText(o.place.slice(0, 50), W - 110, y - 70); x.textAlign = "center"; }
  const title = o.title || (doc === DOCS.ny ? `Для ${to} ✨` : "");
  if (title) { x.fillStyle = head; x.font = F(o.doc === "ny" ? 62 : 58, 700); x.fillText(title.slice(0, 40), W / 2, y + 40); y += 120; }
  x.textAlign = "left"; x.textBaseline = "alphabetic";
  const sealed = o.doc && o.doc !== "ny", tailW = W - 220 - (sealed ? 230 : 0);
  const wrapT = (t, font) => { x.font = font; const out = []; let line = ""; for (const w of t.split(/\s+/)) { const tt = line ? line + " " + w : w; if (x.measureText(tt).width > tailW && line) { out.push(line); line = w; } else line = tt; } if (line) out.push(line); return out; };
  const tailRaw = (o.tail || (o.doc === "ny" || !o.doc ? `С Новым ${year} годом!\n${me}` : "")).split("\n");
  const tailLines = tailRaw.flatMap((t, i) => wrapT(t, F(i === 0 ? 46 : 42, i === 0 ? 600 : 400)).map((l) => [l, i]));
  const placeL = !doc.top && o.place ? o.place : "";
  const reserve = 150 + tailLines.length * 58 + (placeL ? 70 : 0);
  let size = 54; const maxW = W - 220;
  const wrap = (sz) => { x.font = F(sz); const lines = []; for (const para of text.split(/\n/)) { let line = ""; for (const w of para.split(/\s+/)) { const t = line ? line + " " + w : w; if (x.measureText(t).width > maxW - (doc.ini && !lines.length ? sz * 1.3 : 0) && line) { lines.push(line); line = w; } else line = t; } lines.push(line); } return lines; };
  let hb = null; if (o.strokes?.length) { let a = 1e9, b = -1e9, cc = 1e9, dd = -1e9; for (const s of o.strokes) for (const p of s.pts) { a = Math.min(a, p.x); b = Math.max(b, p.x); cc = Math.min(cc, p.y); dd = Math.max(dd, p.y); } hb = { a, b, cc, dd }; }
  const handH = hb ? Math.min(H * 0.42, (hb.dd - hb.cc) * Math.min(maxW / Math.max(1, hb.b - hb.a), 2.4)) : 0; // место под рукописное
  let lines = wrap(size); while (lines.length * size * 1.45 > H - y - reserve - 40 - handH && size > 24) { size -= 2; lines = wrap(size); }
  x.globalAlpha = ink.vanish ? 0.09 : 1; x.fillStyle = inkFill(y, H - reserve);
  let yy = y + size;
  lines.forEach((l, i) => {
    if (i === 0 && doc.ini && l) { const ch = [...l][0], rest = l.slice(ch.length); x.save(); x.fillStyle = ink.gold || ink.silver ? inkFill(yy - size, yy) : "#b3261e"; x.font = F(size * 2.4, 700); x.fillText(ch, 110, yy + size * 0.9); const wi = x.measureText(ch).width; x.restore(); x.font = F(size); x.fillText(rest, 110 + wi + 10, yy); }
    else x.fillText(l, 110 + (i === 1 && doc.ini ? 0 : 0), yy);
    if (ink.dust && Math.random() < 0.9) { x.save(); x.globalAlpha = 0.8; x.fillStyle = "#e0b850"; for (let k = 0; k < 6; k++) { x.beginPath(); x.arc(110 + Math.random() * Math.min(maxW, x.measureText(l).width), yy - Math.random() * size * 0.8, 1.5 + Math.random() * 2, 0, 7); x.fill(); } x.restore(); }
    yy += size * 1.45;
  });
  x.globalAlpha = 1;
  if (o.strokes?.length) { // от руки: весь рисунок вписывается в свободное место под текстом
    const { a, b, cc, dd } = hb;
    const top0 = text ? yy - size * 0.6 : y, avail = H - reserve - 30 - top0, k = Math.min(maxW / Math.max(1, b - a), avail / Math.max(1, dd - cc), 2.4);
    const Qm = await import("./quill.js" + Q); x.save(); x.translate(110 + (maxW - (b - a) * k) / 2, top0); x.scale(k, k); x.translate(-a, -cc);
    for (const s of o.strokes) Qm.drawStroke(x, { pts: s.pts, a: ink.vanish ? 0.09 : s.a }, ink.gold || ink.silver ? inkFill(0, H) : ink.c1 || ink.c); x.restore(); yy = top0 + (dd - cc) * k + size;
  }
  if (ink.vanish) { x.textAlign = "center"; x.fillStyle = "#8a6a3a"; x.font = F(38); x.fillText("🕯 Написано исчезающими чернилами", W / 2, yy + 30); x.font = F(30); x.fillText("проявить — нажми на скрытый текст под картинкой", W / 2, yy + 80); x.textAlign = "left"; }
  x.textAlign = "right"; x.fillStyle = head; let ty = H - 150 - (tailLines.length - 1) * 58 - (placeL ? 60 : 0); const tailTop = ty;
  tailLines.forEach(([t, i]) => { x.font = F(i === 0 ? 46 : 42, i === 0 ? 600 : 400); x.fillText(t, W - 110, ty); ty += 58; });
  if (placeL) { x.textAlign = sealed ? "right" : "left"; x.fillStyle = ink.c1 || ink.c; x.font = F(32); x.fillText(placeL.slice(0, 56), sealed ? W - 110 : 110, ty + 4); }
  if (sealed) { // печать — слева от подписи
    const sx = 190, sy = Math.min(H - 190, tailTop + 20); x.save();
    if (o.seal) { const Qm = await import("./quill.js" + Q); Qm.drawSeal(x, sx, sy, 78, { name: me, seed: o.seal.seed, style: o.seal.style, color: pn.stamp ? "#b3261e" : pn.wax, code: o.seal.code }); }
    else if (pn.stamp) { x.fillStyle = "#b3261e"; x.globalAlpha = 0.85; x.fillRect(sx - 60, sy - 60, 120, 120); x.globalAlpha = 1; x.fillStyle = "#fff"; x.font = "bold 78px serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("印", sx, sy + 4); }
    else { const g = x.createRadialGradient(sx - 20, sy - 20, 5, sx, sy, 72); g.addColorStop(0, "#ffffff55"); g.addColorStop(0.3, pn.wax); g.addColorStop(1, pn.wax); x.fillStyle = g; x.beginPath(); for (let a = 0; a < 6.3; a += 0.3) { const r = 66 + Math.sin(a * 5) * 4; x.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); } x.fill(); x.strokeStyle = "#ffffff30"; x.lineWidth = 4; x.beginPath(); x.arc(sx, sy, 46, 0, 7); x.stroke(); x.font = `56px ${emo}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(doc.seal, sx, sy + 2); }
    x.restore();
  }
  x.textAlign = "center"; x.textBaseline = "alphabetic"; x.font = "28px sans-serif"; x.fillStyle = "#8a6a3a99"; x.fillText("отправлено из VortexGram ✉️", W / 2, H - 70);
  return await new Promise((r) => c.toBlob(r, "image/png"));
}
