// ✉️ Новогоднее пожелание: жёлтое письмо, текст проявляется «почерком», письмо складывается в конверт
// и улетает под ёлку. В полночь его доставляет сам Telegram (отложенное сообщение) — даже если VortexGram закрыт,
// а у получателя обычный Telegram. Получатель видит красивую открытку-картинку и текст.
const Q = new URL(import.meta.url).search; // та же версия для ёлки
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
let fontReady = null;
const loadFont = () => (fontReady ||= (async () => { try { const f = new FontFace("VGHand", `url(${new URL("./fonts/lora-italic.woff", import.meta.url)})`, { style: "normal", weight: "400 700" }); await f.load(); document.fonts.add(f); } catch { /* будет запасной курсив */ } })());
const MAX = 700;

function nextMidnight(now = new Date()) { return new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0); }
const CSS = `
#wishov{position:fixed;inset:0;z-index:75;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 30%,#2a1c12 0,#120c08 70%);color:#f6ead0;overflow:hidden;font-size:var(--fs,18px)}
#wishov .wtree{position:absolute;right:-4%;bottom:2%;width:min(46vw,380px);height:min(62vh,520px);opacity:.55;pointer-events:none;transition:all 1.6s cubic-bezier(.4,0,.2,1)}
#wishov .wtop{position:absolute;top:calc(env(safe-area-inset-top) + .6em);left:.6em;right:.6em;display:flex;justify-content:space-between;align-items:center;z-index:3}
#wishov .wtop button{background:#ffffff18;border:0;color:#fff;border-radius:2em;padding:.5em 1em;font:inherit}
#wishov .wpick{width:min(92vw,460px);max-height:70vh;display:flex;flex-direction:column;gap:.5em;z-index:2}
#wishov .wpick input{font:inherit;padding:.7em 1em;border-radius:1em;border:1px solid #f3d27a66;background:#00000055;color:#fff}
#wishov .wlist{overflow:auto;display:flex;flex-direction:column;gap:.35em}
#wishov .wlist button{display:flex;align-items:center;gap:.7em;text-align:left;background:#ffffff10;border:1px solid #ffffff14;color:#fff;border-radius:1em;padding:.55em .8em;font:inherit}
#wishov .wlist i{width:2.2em;height:2.2em;border-radius:50%;display:grid;place-items:center;background:#c8243a;font-style:normal;font-weight:700;flex:none}
#wishov .paper{position:relative;z-index:2;width:min(92vw,520px);min-height:min(62vh,560px);max-height:72vh;overflow:auto;padding:1.6em 1.5em 1.2em;border-radius:6px;color:#4a2c12;
  background:linear-gradient(180deg,#fff6d6,#f7e2a4 55%,#f0d488);box-shadow:0 30px 80px #000c,inset 0 0 60px #c9952f44;transform-origin:50% 100%;font-family:VGHand,"Lora","Georgia",serif;font-style:italic;cursor:text}
#wishov .paper::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(180deg,transparent 0 1.9em,#b8863a22 1.9em calc(1.9em + 1px));pointer-events:none;border-radius:6px}
#wishov .paper .hd{font-size:1.25em;font-weight:700;margin-bottom:.4em;color:#7a2a10}
#wishov .paper .bd{font-size:1.2em;line-height:1.6;white-space:pre-wrap;word-break:break-word;min-height:6em}
#wishov .paper .bd span{animation:ink .7s ease-out both;display:inline}
@keyframes ink{0%{opacity:0;filter:blur(3px);color:#c9953a}100%{opacity:1;filter:blur(0);color:#4a2c12}}
#wishov .paper .car{display:inline-block;width:2px;height:1.1em;background:#7a2a10;vertical-align:-.15em;animation:blink 1s steps(1) infinite;margin-left:1px}
@keyframes blink{50%{opacity:0}}
#wishov .paper .sg{margin-top:1em;text-align:right;font-size:1.1em;color:#7a2a10}
#wishov .paper .holly{position:absolute;font-size:1.6em;opacity:.9;pointer-events:none}
#wishov textarea.hid{position:absolute;left:0;top:0;width:100%;height:100%;opacity:0;font-size:16px;resize:none;border:0;background:transparent;color:transparent;caret-color:transparent;z-index:1}
#wishov .wbar{z-index:2;display:flex;flex-wrap:wrap;gap:.5em;justify-content:center;margin-top:.9em;width:min(92vw,520px)}
#wishov .wbar button{font:inherit;border:0;border-radius:2em;padding:.75em 1.2em;font-weight:700;cursor:pointer}
#wishov .wbar .go{background:linear-gradient(135deg,#ffd76a,#e0a030);color:#3a2408;box-shadow:0 6px 20px #e0a03055}
#wishov .wbar .chip{background:#ffffff18;color:#fff;font-weight:600}
#wishov .env{position:absolute;z-index:4;width:min(70vw,340px);aspect-ratio:1.6;left:50%;top:50%;transform:translate(-50%,-50%) scale(.2);opacity:0;transition:all .7s cubic-bezier(.3,1.3,.5,1);perspective:800px}
#wishov .env .b{position:absolute;inset:0;background:linear-gradient(135deg,#f8db86,#e9bf55);border-radius:6px;box-shadow:0 20px 50px #000a}
#wishov .env .fl{position:absolute;left:0;right:0;top:0;height:62%;background:linear-gradient(180deg,#f3cf6a,#e4b44a);clip-path:polygon(0 0,100% 0,50% 100%);transform-origin:top;transform:rotateX(180deg);transition:transform .6s ease-in;filter:drop-shadow(0 3px 3px #0004)}
#wishov .env .sides{position:absolute;inset:0;background:linear-gradient(135deg,#f0c860,#e2b048);clip-path:polygon(0 0,50% 58%,100% 0,100% 100%,0 100%);border-radius:6px}
#wishov .env .seal{position:absolute;left:50%;top:56%;width:22%;aspect-ratio:1;transform:translate(-50%,-50%) scale(0);border-radius:50%;background:radial-gradient(circle at 35% 35%,#e8505f,#9e1424);display:grid;place-items:center;font-size:1.4em;transition:transform .35s cubic-bezier(.3,1.8,.5,1) .55s;box-shadow:0 3px 8px #0007}
#wishov .msg{position:absolute;left:0;right:0;top:calc(env(safe-area-inset-top) + 4.2em);z-index:5;text-align:center;font-size:1.15em;opacity:0;transition:opacity .8s;padding:0 1em;text-shadow:0 2px 10px #000}
#wishov .wbar.fin{position:absolute;top:calc(env(safe-area-inset-top) + 9.5em);left:50%;transform:translateX(-50%);margin:0}
`;

export async function wishComposer(api) {
  await loadFont();
  document.querySelector("#wishov")?.remove();
  if (!document.querySelector("#wishcss")) { const st = document.createElement("style"); st.id = "wishcss"; st.textContent = CSS; document.head.append(st); }
  const ov = document.createElement("div"); ov.id = "wishov"; document.body.append(ov);
  const treeBox = document.createElement("canvas"); treeBox.className = "wtree"; ov.append(treeBox);
  let tree = null; try { const M = await import("./tree.js" + Q); tree = new M.Tree3D(treeBox, { letters: (api.S.wishes || []).length, gifts: 3 }); } catch { /* */ }
  const close = () => { tree?.stop(); ov.remove(); };
  const top = document.createElement("div"); top.className = "wtop"; top.innerHTML = `<button data-x>✕ Закрыть</button><b>✉️ Новогоднее пожелание</b><span></span>`; ov.append(top);
  top.querySelector("[data-x]").onclick = close;

  // 1) кому
  const chat = await new Promise((res) => {
    const w = document.createElement("div"); w.className = "wpick";
    w.innerHTML = `<div style="text-align:center;font-size:1.1em;margin-bottom:.3em">Кому написать пожелание?</div><input placeholder="🔎 Найти человека…" autocomplete="off"><div class="wlist"></div>`;
    ov.append(w);
    const all = api.chats();
    const draw = () => { const q = w.querySelector("input").value.trim().toLowerCase(), l = w.querySelector(".wlist"); l.innerHTML = "";
      for (const c of all.filter((c) => !q || c.title.toLowerCase().includes(q)).slice(0, 60)) { const b = document.createElement("button"); b.innerHTML = `<i>${esc((c.title || "?").trim()[0] || "?")}</i><span>${esc(c.title)}</span>`; b.onclick = () => { w.remove(); res(c); }; l.append(b); } };
    w.querySelector("input").oninput = draw; draw();
    top.querySelector("[data-x]").onclick = () => { close(); res(null); };
  });
  if (!chat) return;
  top.querySelector("[data-x]").onclick = close;

  // 2) письмо: текст «проявляется» почерком
  const now = api.now ? api.now() : new Date(), mid = nextMidnight(now);
  const beforeNY = now.getMonth() === 11 && mid - now > 90 * 1000;
  let atMidnight = beforeNY;
  const first = (chat.title || "").split(/\s+/)[0];
  const paper = document.createElement("div"); paper.className = "paper";
  paper.innerHTML = `<span class="holly" style="left:.3em;top:.2em">🎄</span><span class="holly" style="right:.3em;top:.2em">❄️</span>
    <div class="hd" style="text-align:center">Для ${esc(first)} ✨</div><div class="bd"><span class="car"></span></div>
    <div class="sg">С Новым ${mid.getFullYear()} годом!<br>${esc(api.me || "")}</div><textarea class="hid" maxlength="${MAX}" aria-label="Текст пожелания"></textarea>`;
  ov.append(paper);
  const bar = document.createElement("div"); bar.className = "wbar";
  bar.innerHTML = `${beforeNY ? `<button class="chip" data-when>🕛 Доставить ровно в полночь</button>` : ""}<button class="go" data-seal>✉️ Запечатать${beforeNY ? " и положить под ёлку" : " и отправить"}</button>`;
  ov.append(bar);
  const bd = paper.querySelector(".bd"), ta = paper.querySelector("textarea"), car = bd.querySelector(".car");
  let shown = "";
  const sync = () => { // сравниваю с тем, что уже на бумаге: новые буквы проявляются, стёртые исчезают
    const v = ta.value; let i = 0; while (i < shown.length && i < v.length && shown[i] === v[i]) i++;
    const spans = [...bd.querySelectorAll("span:not(.car)")]; spans.slice(i).forEach((s) => s.remove());
    const add = v.slice(i); [...add].forEach((ch, k) => { const s = document.createElement("span"); s.textContent = ch; s.style.animationDelay = Math.min(k * 35, 1200) + "ms"; bd.insertBefore(s, car); });
    shown = v; car.scrollIntoView?.({ block: "nearest" });
  };
  ta.addEventListener("input", sync);
  paper.addEventListener("click", () => ta.focus());
  setTimeout(() => ta.focus(), 300);
  const wb = bar.querySelector("[data-when]");
  if (wb) wb.onclick = () => { atMidnight = !atMidnight; wb.textContent = atMidnight ? "🕛 Доставить ровно в полночь" : "⚡ Отправить сразу"; bar.querySelector("[data-seal]").textContent = atMidnight ? "✉️ Запечатать и положить под ёлку" : "✉️ Запечатать и отправить"; };
  const text = await new Promise((res) => { bar.querySelector("[data-seal]").onclick = () => { const t = ta.value.trim(); if (!t) { api.toast("Напиши хотя бы пару слов ✍️"); ta.focus(); return; } res(t); }; });
  ta.blur();

  // картинка-открытка для получателя (её увидят и в обычном Telegram)
  const blob = await renderCard({ to: first, text, me: api.me || "", year: mid.getFullYear() });

  // 3) анимация: письмо складывается в конверт и улетает под ёлку
  bar.remove();
  const env = document.createElement("div"); env.className = "env"; env.innerHTML = `<div class="b"></div><div class="sides"></div><div class="fl"></div><div class="seal">❄️</div>`; ov.append(env);
  const msg = document.createElement("div"); msg.className = "msg"; ov.append(msg);
  paper.style.transition = "transform .8s cubic-bezier(.5,0,.3,1), opacity .5s .55s"; paper.style.overflow = "hidden";
  await frame(); paper.style.transform = "perspective(900px) rotateX(75deg) scale(.45) translateY(-20%)"; paper.style.opacity = "0";
  await sleep(250); env.style.opacity = "1"; env.style.transform = "translate(-50%,-50%) scale(1)";
  await sleep(700); env.querySelector(".fl").style.transform = "rotateX(0deg)"; env.querySelector(".seal").style.transform = "translate(-50%,-50%) scale(1)";
  await sleep(1100);
  // «от первого лица»: подходим к ёлке, конверт ложится под неё
  treeBox.style.right = "50%"; treeBox.style.transform = "translateX(50%) scale(1.15)"; treeBox.style.opacity = "1"; treeBox.style.bottom = "3%";
  env.style.transition = "all 1.6s cubic-bezier(.4,0,.2,1)"; env.style.top = "86%"; env.style.transform = "translate(-50%,-50%) scale(.22) rotate(-8deg)";
  await sleep(1650); env.style.opacity = "0"; tree?.setLetters((api.S.wishes || []).length + 1);

  // 4) отправка: отложенная — до полуночи, иначе сразу
  const when = atMidnight ? mid : null;
  try {
    await api.send(chat, blob, `✉️ Новогоднее пожелание\n\n${text}\n\n— ${api.me || ""}`.slice(0, 1020), when);
    (api.S.wishes ||= []).push({ to: chat.title, at: Date.now(), when: when ? +when : null }); api.save();
    msg.innerHTML = when ? `✨ Пожелание лежит под ёлкой<br><span style="font-size:.85em;opacity:.85">${esc(chat.title)} получит его ровно в 00:00 — даже если VortexGram будет закрыт</span>` : `✨ Пожелание отправлено<br><span style="font-size:.85em;opacity:.85">${esc(chat.title)} уже может его прочитать</span>`;
    api.celebrate?.();
  } catch (e) { msg.innerHTML = `😔 Не получилось отправить<br><span style="font-size:.8em">${esc(e?.message || e)}</span>`; }
  msg.style.opacity = "1";
  const done = document.createElement("div"); done.className = "wbar fin"; done.innerHTML = `<button class="chip" data-more>✍️ Ещё одно пожелание</button><button class="go" data-ok>Готово</button>`; ov.append(done);
  done.querySelector("[data-ok]").onclick = close; done.querySelector("[data-more]").onclick = () => { close(); wishComposer(api); };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

// открытка 1080×1350: бумага, узоры, текст тем же почерком
export async function renderCard({ to, text, me, year }) {
  await loadFont();
  const W = 1080, H = 1350, c = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = c.getContext("2d");
  const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#fff6d6"); bg.addColorStop(0.55, "#f7e2a4"); bg.addColorStop(1, "#efd083"); x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const vg = x.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75); vg.addColorStop(0, "#00000000"); vg.addColorStop(1, "#8a5a1a40"); x.fillStyle = vg; x.fillRect(0, 0, W, H);
  x.strokeStyle = "#b8863a"; x.lineWidth = 6; x.strokeRect(36, 36, W - 72, H - 72); x.lineWidth = 2; x.strokeRect(52, 52, W - 104, H - 104);
  x.font = "84px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText("🎄", 130, 140); x.fillText("❄️", W - 130, 140); x.font = "64px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif"; x.fillText("✨", 120, H - 120); x.fillText("🎁", W - 120, H - 120);
  const F = (sz, w = 400) => `italic ${w} ${sz}px VGHand, Lora, Georgia, serif`;
  x.fillStyle = "#7a2a10"; x.font = F(62, 700); x.fillText(`Для ${to} ✨`.slice(0, 40), W / 2, 250);
  x.fillStyle = "#4a2c12"; x.textAlign = "left"; x.textBaseline = "alphabetic";
  let size = 54; const maxW = W - 220;
  const wrap = (sz) => { x.font = F(sz); const lines = []; for (const para of text.split(/\n/)) { let line = ""; for (const w of para.split(/\s+/)) { const t = line ? line + " " + w : w; if (x.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; } lines.push(line); } return lines; };
  let lines = wrap(size); while (lines.length * size * 1.45 > H - 760 && size > 30) { size -= 2; lines = wrap(size); }
  let y = 360 + size; for (const l of lines) { x.fillText(l, 110, y); y += size * 1.45; }
  x.textAlign = "right"; x.fillStyle = "#7a2a10"; x.font = F(56, 600); x.fillText(`С Новым ${year} годом!`, W - 110, H - 330); x.font = F(46); x.fillText(me.slice(0, 40), W - 110, H - 262);
  x.textAlign = "center"; x.font = "28px sans-serif"; x.fillStyle = "#8a6a3a99"; x.fillText("отправлено из VortexGram ✉️", W / 2, H - 80);
  return await new Promise((r) => c.toBlob(r, "image/png"));
}
