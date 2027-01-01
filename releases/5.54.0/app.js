// VortexGram Web — свой Telegram-клиент для iPad, телефона и любого браузера.
import * as V from "./voice.js?v=5.54.0";
import * as P from "./privacy.js?v=5.54.0";
import { THEMES, applyTheme } from "./themes.js?v=5.54.0";

const TG_URL = "../../vendor/telegram.js?v=5.54.0";
// ---------- версии и каналы обновлений ----------
const APP_VERSION = "5.54.0";
// корень сайта: у копий для ПК (releases/<версия>/) он на две папки выше
const ROOT = new URL(document.querySelector('meta[name="vg-root"]')?.content || "./", location.href).href;
const CHANNEL = /VortexGramDesktop/.test(navigator.userAgent) ? "desktop" : "mobile"; // ПК/ноутбук (программа) или планшет/телефон
// связь с программой для ПК: «vgapp:команда» перехватывает сама программа (версии 2.12+)
const PC_SHELL = (navigator.userAgent.match(/VortexGramDesktop\/(\d+)\.(\d+)/) || []).slice(1).map(Number);
const pcShellAtLeast = (a, b) => PC_SHELL.length === 2 && (PC_SHELL[0] > a || (PC_SHELL[0] === a && PC_SHELL[1] >= b));
function pcCmd(cmd) { if (!pcShellAtLeast(2, 12)) return false; try { window.open("vgapp:" + cmd, "_blank"); } catch {} return true; }
// Встроенные данные приложения (api_id/api_hash владельца). Заполнены — друзьям ничего вводить не надо.
const BUILTIN_API = { id: "", hash: "" };
let TG = null; // модуль GramJS
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ================= настройки =================
const DEF = {
  apiId: "", apiHash: "", session: "", fontSize: 20, contrast: false,
  ghost: false, noRead: false, noTyping: false, saveDeleted: true, notifyDeleted: true, notifyNew: true, notifSound: "Стекло", push: false, videoBg: "blur", videoFx: "none", videoMask: "none",
  silent: false, noPreview: false, stripMeta: true, geoWarn: true, torWatch: true, pinHash: "", pinSalt: "", autolockMin: 0, pinLen: 0, pinDigits: true, bioId: "", antiPeek: true, spyDetect: false, shield: true, lockSound: true,
  voicePreset: "Мой голос (без эффекта)", voiceCustom: { ...V.DEFAULT }, userVoices: {},
  rules: [], aiKey: "", aiModel: "claude-haiku-5-5", hidden: [],
};
const S = Object.assign({}, DEF, { accounts: [], curAcc: "" }, JSON.parse(localStorage.getItem("vg") || "{}"));
// ссылка-приглашение: …/vortexgram/#api=123456.abcdef… — данные приложения подставляются сами
{ const mm = location.hash.match(/api=(\d{3,12})\.([0-9a-f]{32})/i); if (mm) { S.apiId = mm[1]; S.apiHash = mm[2]; localStorage.setItem("vg", JSON.stringify(S)); } }
if (!S.apiId && BUILTIN_API.id) { S.apiId = BUILTIN_API.id; S.apiHash = BUILTIN_API.hash; }
var WIPED = false;
const save = () => { if (WIPED) return; localStorage.setItem("vg", JSON.stringify(typeof plainCopy === "function" ? plainCopy() : S)); if (typeof VK !== "undefined" && VK) saveSecrets(); };
// ПК: средний размер по умолчанию (программа для Fedora сама увеличивает страницу в 1,2 раза — компенсирую)
const DESK_SIZES = [13, 14, 15, 16, 17, 18, 20, 22];
if (CHANNEL === "desktop" && S.deskSizeV !== 2) { S.deskSizeV = 2; S.fontSize = 16; try { localStorage.setItem("vg", JSON.stringify(S)); } catch {} }
if (CHANNEL === "desktop") document.body.classList.add("desk");
function applyLook() {
  document.documentElement.style.setProperty("--fs", S.fontSize + "px");
  document.body.classList.toggle("contrast", !!S.contrast);
  applyTheme(S.theme || "classic");
  $("#ghostbtn").style.opacity = S.ghost ? 1 : 0.35;
}

// ================= мелочи интерфейса =================
let toastT;
function toast(t, ms = 2600) { const el = $("#toast"); el.textContent = t; el.classList.remove("hidden"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.add("hidden"), ms); }

function modal(title, body, buttons = [["OK", true]], { sticky = false } = {}) {
  return new Promise((done) => {
    const m = document.createElement("div"); m.className = "modal";
    const box = document.createElement("div"); box.className = "box";
    box.innerHTML = `<h2>${esc(title)}</h2>`;
    if (typeof body === "string") { const d = document.createElement("div"); d.style.whiteSpace = "pre-wrap"; d.textContent = body; box.append(d); } else if (body) box.append(body);
    const bt = document.createElement("div"); bt.className = "btns";
    buttons.forEach(([label, val, main]) => { const b = document.createElement("button"); b.textContent = label; if (main || val === true) b.className = "main"; b.onclick = () => { m.remove(); done(val); }; bt.append(b); });
    box.append(bt); m.append(box);
    m.onclick = (e) => { if (e.target === m && !sticky) { m.remove(); done(null); } }; // sticky: случайное касание мимо окна не закрывает его
    document.body.append(m);
    const inp = box.querySelector("input,textarea"); if (inp) setTimeout(() => inp.focus(), 50);
  });
}
const info = (title, text) => modal(title, text);
// ---------- 🔐 облачный пароль Telegram (двухэтапная проверка): помощь при входе ----------
// автозаполнение из «Паролей» iPhone/iPad, показать/скрыть, вставить, предупреждение о русской раскладке,
// Caps Lock и пробелах, перевод раскладки одним касанием, восстановление через почту («Забыл пароль»).
const RU2EN = Object.fromEntries([..."йцукенгшщзхъфывапролджэячсмитьбю.ё"].map((ch, i) => [ch, "qwertyuiop[]asdfghjkl;'zxcvbnm,./`"[i]]));
const toEnLayout = (s) => [...s].map((ch) => { const l = ch.toLowerCase(), e = RU2EN[l]; return e ? (ch === l ? e : e.toUpperCase()) : ch; }).join("");
let pwRecovered = false;
let pwLastTried = "", pwInfo = null;
const INVIS = /[\u200B-\u200D\u2060\uFEFF\u00A0\r\n\t]/g;
const pwFixed = (v) => toEnLayout(v.replace(INVIS, "").trim());
async function pwStatus(cl) { // почта восстановления: есть / не подтверждена / нет (account.getPassword)
  if (!cl) return null;
  try { const p = await cl.invoke(new TG.Api.account.GetPassword()); return (pwInfo = { has: !!p.hasRecovery, unconfirmed: p.emailUnconfirmedPattern || "" }); } catch { return pwInfo; }
}
async function cloudPassword(hint, cl = null) {
  const st = await pwStatus(cl);
  const d = document.createElement("div");
  d.innerHTML = `<form onsubmit="return false" autocomplete="on">
    <input type="text" name="username" autocomplete="username" value="Telegram" style="position:absolute;opacity:0;width:1px;height:1px;pointer-events:none" tabindex="-1" aria-hidden="true">
    <div class="hint" style="margin-bottom:.5em">У тебя в Telegram включена двухэтапная проверка — нужен её пароль (не код из SMS).${hint ? `<br>💡 Подсказка: <b>${esc(hint)}</b>` : ""}</div>
    <div style="display:flex;gap:.4em"><input id="cpw" type="password" name="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" style="flex:1" placeholder="Облачный пароль">
    <button type="button" id="cpeye" class="flat" aria-label="Показать пароль">👁</button></div>
    ${pwLastTried && pwFixed(pwLastTried) !== pwLastTried ? `<div id="cpretry" class="hint" style="background:#eab30822;border:1px solid #eab30866;border-radius:10px;padding:.5em;margin:.4em 0">Прошлый пароль не подошёл — в нём были русские буквы или пробелы/невидимые символы.<br><button type="button" id="cpfix" style="margin-top:.3em">✅ Попробовать исправленный вариант</button></div>` : ""}
    ${st ? `<div class="hint" style="margin:.3em 0">📧 Почта восстановления: ${st.has ? "<b>есть</b> — если забыл пароль, код придёт на неё" : st.unconfirmed ? `указана, но <b>не подтверждена</b> (${esc(st.unconfirmed)}) — найди там письмо от Telegram` : "<b>не привязана</b> — «Забыл пароль» покажет, что делать"}</div>` : ""}
    <div id="cppic" class="hidden" style="margin:.4em 0"></div>
    <div id="cpchars" class="hidden" style="display:flex;flex-wrap:wrap;gap:.3em;margin:.4em 0"></div>
    <div id="cpwarn" class="hint" style="color:var(--red);min-height:1.2em;margin-top:.3em"></div>
    <div style="display:flex;gap:.4em;flex-wrap:wrap;margin-top:.3em"><button type="button" id="cppaste">📋 Вставить</button><button type="button" id="cppaper">📄 Пароль на листочке</button><button type="button" id="cpcmp">🔍 Сверить по буквам</button><button type="button" id="cpen" class="hidden">🔤 В английскую раскладку</button><button type="button" id="cptrim" class="hidden">✂️ Убрать пробелы и невидимые символы</button>${cl ? '<button type="button" id="cpforgot">❓ Забыл пароль</button>' : ""}</div>
    <div class="hint" style="margin-top:.5em">🔑 На iPad/iPhone можно подставить пароль из «Паролей»: нажми в поле → «Пароли» над клавиатурой. Регистр букв важен.</div></form>`;
  const inp = d.querySelector("#cpw"), warn = d.querySelector("#cpwarn"), en = d.querySelector("#cpen"), tr = d.querySelector("#cptrim");
  let caps = false;
  const check = () => {
    const v = inp.value, w = [];
    if (/[а-яё]/i.test(v)) w.push("в пароле русские буквы — может, включена русская раскладка?");
    if (v !== v.trim()) w.push("в начале или конце пробел");
    if (/[\u200B-\u200D\u2060\uFEFF\u00A0\r\n\t]/.test(v)) w.push("есть невидимые символы (обычно после вставки)");
    if (caps) w.push("включён Caps Lock");
    warn.textContent = w.length ? "⚠️ " + w.join(" · ") : "";
    en.classList.toggle("hidden", !/[а-яё]/i.test(v)); tr.classList.toggle("hidden", v === v.trim() && !/[\u200B-\u200D\u2060\uFEFF\u00A0\r\n\t]/.test(v));
  };
  inp.addEventListener("input", () => { check(); if (!chars.classList.contains("hidden")) showChars(); });
  // 📄 пароль записан на бумаге: фото листочка прямо над полем (только в памяти, никуда не сохраняется) + сверка по буквам
  const pic = d.querySelector("#cppic"), chars = d.querySelector("#cpchars"); let picUrl = "";
  d.querySelector("#cppaper").onclick = () => {
    const f = document.createElement("input"); f.type = "file"; f.accept = "image/*"; f.capture = "environment";
    f.onchange = () => {
      const file = f.files?.[0]; if (!file) return;
      if (picUrl) URL.revokeObjectURL(picUrl);
      const url = (picUrl = URL.createObjectURL(file)); let contrast = true;
      pic.classList.remove("hidden");
      pic.innerHTML = `<div style="overflow:auto;max-height:38vh;border-radius:12px;background:#000"><img src="${url}" style="width:100%;display:block;filter:grayscale(1) contrast(1.8) brightness(1.1)"></div>
        <div class="hint">Коснись фото — увеличить. 🌓 — обычный/контрастный вид. Фото не сохраняется.<br>💡 На iPhone/iPad можно и так: открыть фото листочка в «Фото» → значок текста → выделить пароль → «Скопировать» → здесь «📋 Вставить».</div>
        <button type="button" id="cpcon">🌓 Контраст</button> <button type="button" id="cpdel">🗑 Убрать фото</button>`;
      const img = pic.querySelector("img");
      const zr = document.createElement("input"); zr.type = "range"; zr.min = 100; zr.max = 400; zr.value = 100; zr.style.width = "100%"; zr.setAttribute("aria-label", "Увеличение");
      zr.oninput = () => { img.style.width = zr.value + "%"; }; pic.querySelector("div").after(zr);
      img.onclick = () => { zr.value = +zr.value > 100 ? 100 : 250; zr.oninput(); };
      pic.querySelector("#cpcon").onclick = () => { contrast = !contrast; img.style.filter = contrast ? "grayscale(1) contrast(1.8) brightness(1.1)" : "none"; };
      pic.querySelector("#cpdel").onclick = () => { URL.revokeObjectURL(url); picUrl = ""; pic.innerHTML = ""; pic.classList.add("hidden"); };
      inp.focus();
    };
    f.click();
  };
  const charName = (ch) => {
    if (ch === " ") return "пробел"; if (/\d/.test(ch)) return "цифра";
    if (/[a-z]/.test(ch)) return "маленькая англ."; if (/[A-Z]/.test(ch)) return "БОЛЬШАЯ англ.";
    if (/[а-яё]/.test(ch)) return "маленькая РУС"; if (/[А-ЯЁ]/.test(ch)) return "БОЛЬШАЯ РУС";
    return "знак";
  };
  const TRICKY = { "0": "ноль", O: "буква O", o: "буква o", "1": "один", l: "эль", I: "ай", "|": "черта", "5": "пять", S: "эс", "8": "восемь", B: "бэ" };
  const showChars = () => {
    chars.innerHTML = [...inp.value].map((ch, i) => `<div style="text-align:center;min-width:2.6em;padding:.2em .3em;border-radius:10px;background:color-mix(in srgb,var(--fg) 10%,transparent)">
      <div style="font:700 1.9em ui-monospace,Menlo,monospace">${ch === " " ? "␣" : esc(ch)}</div><div style="font-size:.62em;color:var(--dim)">${i + 1} · ${charName(ch)}${TRICKY[ch] ? "<br>" + TRICKY[ch] : ""}</div></div>`).join("") || '<div class="hint">Набери пароль — здесь он покажется крупно по одной букве, чтобы сверить с листочком.</div>';
  };
  d.querySelector("#cpcmp").onclick = () => { chars.classList.toggle("hidden"); showChars(); };
  inp.addEventListener("keydown", (e) => { caps = !!e.getModifierState?.("CapsLock"); check(); if (e.key === "Enter") { e.preventDefault(); document.querySelector(".modal:last-child .btns .main")?.click(); } });
  d.querySelector("#cpeye").onclick = () => { inp.type = inp.type === "password" ? "text" : "password"; };
  d.querySelector("#cppaste").onclick = async () => { try { inp.value = (await navigator.clipboard.readText()).replace(/[\r\n]+$/, ""); check(); } catch { toast("Нажми в поле и выбери «Вставить»"); } };
  en.onclick = () => { inp.value = toEnLayout(inp.value); check(); };
  tr.onclick = () => { inp.value = inp.value.replace(INVIS, "").trim(); check(); };
  d.querySelector("#cpfix")?.addEventListener("click", () => { inp.value = pwFixed(pwLastTried); check(); document.querySelector(".modal:last-child .btns .main")?.click(); });
  let forgot = false;
  d.querySelector("#cpforgot")?.addEventListener("click", () => { forgot = true; document.querySelector(".modal:last-child .btns .main")?.click(); });
  const ok = await modal("🔐 Облачный пароль", d, [["Отмена", null], ["Войти", true]], { sticky: true });
  if (picUrl) { URL.revokeObjectURL(picUrl); picUrl = ""; } d.querySelector("#cppic").innerHTML = ""; // фото листочка — только в памяти и только пока открыто окно
  if (forgot && cl) { if (await recoverCloudPassword(cl)) throw new Error("VG_RECOVERED"); return cloudPassword(hint, cl); }
  if (!ok || !inp.value) {
    // не выкидываю сразу: чаще всего «Отмена» нажата, потому что пароль не помнят
    const r = await modal("Отменить вход?", "Без облачного пароля Telegram не пустит. Если не помнишь его — восстанови через почту.", [["← Назад к паролю", "back"], ["❓ Забыл пароль", "forgot"], ["Отменить вход", "cancel"]], { sticky: true });
    if (r === "forgot" && cl) { if (await recoverCloudPassword(cl)) throw new Error("VG_RECOVERED"); return cloudPassword(hint, cl); }
    if (r !== "cancel") return cloudPassword(hint, cl);
    throw new Error("AUTH_USER_CANCEL");
  }
  pwLastTried = inp.value;
  return inp.value;
}
// 📝 регистрация нового аккаунта Telegram: Telegram сам сообщает, что номера ещё нет, — спрашиваю имя
let cancelWhy = "";
// ---------- 📱 вход / регистрация по номеру: все способы доставки кода, которые сейчас использует Telegram ----------
// Telegram больше не всегда шлёт SMS: для новых номеров часто требует почту, шлёт код «пропущенным звонком»,
// словом в SMS, через Fragment или проверку Google. Обычный вход ждал SMS — и код «не приходил». Здесь — всё по типу.
function codeHow(t, phone) {
  const c = t?.className || "";
  if (/SentCodeTypeApp$/.test(c)) return { how: "📲 Код отправлен <b>в Telegram</b> на твоём другом устройстве — в чат «Telegram» (не SMS).", kind: "code" };
  if (/SentCodeTypeSms$/.test(c)) return { how: "💬 Код отправлен <b>по SMS</b> на " + esc(phone) + ".", kind: "code" };
  if (/SentCodeTypeSmsWord$/.test(c)) return { how: "💬 Придёт SMS со <b>словом</b>" + (t.beginning ? " (начинается на «" + esc(t.beginning) + "»)" : "") + " — впиши это слово.", kind: "word" };
  if (/SentCodeTypeSmsPhrase$/.test(c)) return { how: "💬 Придёт SMS с <b>фразой</b>" + (t.beginning ? " (начинается на «" + esc(t.beginning) + "»)" : "") + " — впиши фразу.", kind: "word" };
  if (/SentCodeTypeCall$/.test(c)) return { how: "📞 Тебе <b>позвонят</b> и продиктуют код.", kind: "code" };
  if (/SentCodeTypeFlashCall$/.test(c)) return { how: "📞 Будет <b>короткий звонок</b> — код это последние цифры номера, с которого звонили.", kind: "code" };
  if (/SentCodeTypeMissedCall$/.test(c)) return { how: "📞 Будет <b>пропущенный звонок</b> с номера " + esc(t.prefix || "") + "… — впиши последние " + (t.length ? plural(t.length, "цифру", "цифры", "цифр") : "цифры") + " этого номера. Брать трубку не надо.", kind: "code" };
  if (/SentCodeTypeEmailCode$/.test(c)) return { how: "📧 Код отправлен <b>на почту</b> " + esc(t.emailPattern || "") + ". Проверь и «Спам».", kind: "code", email: true };
  if (/SentCodeTypeFragmentSms$/.test(c)) return { how: "💎 Это номер Fragment: код придёт <b>на fragment.com</b>.", kind: "code", url: t.url };
  if (/SentCodeTypeFirebaseSms$/.test(c)) return { how: "🛡 Telegram хочет проверку Google, которая есть только в официальном приложении. Нажми <b>«📩 Прислать по-другому»</b> — Telegram предложит SMS или звонок.", kind: "code", firebase: true };
  return { how: "Код отправлен (" + esc(c.replace(/^.*SentCodeType/, "")) + ").", kind: "code" };
}
async function phoneLogin(signupFlow, stepOf) {
  const A = TG.Api, api = { apiId: Number(S.apiId), apiHash: S.apiHash };
  let phone = ((await ask(signupFlow ? "📝 Номер телефона" : "📱 Вход", "Номер телефона в формате +380…", { kind: "tel", ...stepOf(1) })) || "").replace(/[^\d+]/g, "");
  if (!phone) throw new Error("AUTH_USER_CANCEL");
  const call = async (req) => { // переход на «родной» дата-центр номера (PHONE_MIGRATE_N)
    for (let k = 0; ; k++) { try { return await client.invoke(req); } catch (e) { const m = /(?:PHONE|NETWORK|USER)_MIGRATE_(\d+)/.exec(String(e.errorMessage || e.message)); if (m && k < 2) { await client._switchDC(Number(m[1])); continue; } throw e; } }
  };
  const settings = () => new A.CodeSettings({ allowAppHash: true, allowMissedCall: true, allowFlashcall: false });
  let sent = await call(new A.auth.SendCode({ phoneNumber: phone, ...api, settings: settings() }));
  let hash = sent.phoneCodeHash;
  for (let guard = 0; guard < 30; guard++) {
    if (sent.className === "auth.SentCodeSuccess") return finishLogin(sent.authorization);
    hash = sent.phoneCodeHash || hash;
    // Telegram требует почту для входа (так сейчас регистрируют много новых номеров) — подключаю её здесь
    if (sent.type?.className === "auth.SentCodeTypeSetUpEmailRequired") {
      const purpose = new A.EmailVerifyPurposeLoginSetup({ phoneNumber: phone, phoneCodeHash: hash });
      const email = await pickEmail({}, { login: true });
      if (!email) throw new Error("AUTH_USER_CANCEL");
      try { await call(new A.account.SendVerifyEmailCode({ purpose, email })); } catch (e) { await info("📧 Почта", "Telegram не принял эту почту: " + (e.errorMessage || e.message) + "\n\nПопробуй другую (Gmail, Outlook, iCloud)."); continue; }
      const code = ((await ask("📧 Код с почты", `Telegram просит почту для входа — так он сейчас защищает новые номера.\nКод отправлен на ${email} (проверь «Спам»).`, { kind: "code" })) || "").replace(/\D/g, "");
      if (!code) throw new Error("AUTH_USER_CANCEL");
      try { const r = await call(new A.account.VerifyEmail({ purpose, verification: new A.EmailVerificationCode({ code }) })); if (r.sentCode) { sent = r.sentCode; continue; } }
      catch (e) { await info("📧 Код", /CODE_INVALID|EXPIRED/.test(String(e.errorMessage || e.message)) ? "Код с почты не подошёл — попробуем ещё раз." : String(e.errorMessage || e.message)); continue; }
      continue;
    }
    const h = codeHow(sent.type, phone);
    const nextName = sent.nextType ? ({ "auth.CodeTypeSms": "SMS", "auth.CodeTypeCall": "звонок", "auth.CodeTypeFlashCall": "короткий звонок", "auth.CodeTypeMissedCall": "пропущенный звонок", "auth.CodeTypeFragmentSms": "Fragment" }[sent.nextType.className] || "другой способ") : "";
    const d = document.createElement("div");
    d.innerHTML = (signupFlow ? '<div class="stepill">Шаг 2 из 3</div>' : "") + `<div class="hint">${h.how}</div>`
      + (h.url ? `<button id="cfrag" class="flat" style="margin:.4em 0">💎 Открыть fragment.com</button>` : "")
      + (h.firebase ? "" : `<input id="ccode" class="bigin${h.kind === "code" ? " code" : ""}" ${h.kind === "code" ? 'inputmode="numeric" autocomplete="one-time-code" placeholder="• • • • •"' : 'autocomplete="off" placeholder="слово из SMS"'} style="margin-top:.6em">`)
      + `<div class="hint" id="cnext" style="margin-top:.5em;color:var(--dim)">${sent.nextType ? "Не приходит? Можно прислать по-другому: " + nextName + (sent.timeout ? ` (через <span id="ctm">${sent.timeout}</span> с)` : "") : "Не приходит? Подожди минуту и проверь ещё раз."}</div>`
      + `<button id="chelp" type="button" class="flat lgsmall" style="margin-top:.4em">❓ Код не приходит — что делать</button>`;
    d.querySelector("#cfrag")?.addEventListener("click", () => window.open(h.url, "_blank"));
    d.querySelector("#chelp")?.addEventListener("click", () => codeHelp(signupFlow));
    let tmr = null; const tm = d.querySelector("#ctm"); if (tm) tmr = setInterval(() => { const v = +tm.textContent - 1; tm.textContent = Math.max(0, v); if (v <= 0) clearInterval(tmr); }, 1000);
    const r = await modal(h.firebase ? "🛡 Нужен другой способ" : "🔢 Код", d, [["Отмена", null], ...(sent.nextType || h.firebase ? [["📩 Прислать по-другому", "resend"]] : []), ...(h.firebase ? [] : [["Войти", "ok"]])], { sticky: true });
    clearInterval(tmr);
    if (!r) throw new Error("AUTH_USER_CANCEL");
    if (r === "resend") {
      try { sent = await call(new A.auth.ResendCode({ phoneNumber: phone, phoneCodeHash: hash })); toast("📩 Отправил по-другому", 3000); }
      catch (e) { const m = String(e.errorMessage || e.message); await info("📩 Прислать по-другому", /SEND_CODE_UNAVAILABLE/.test(m) ? "Других способов у Telegram для этого номера сейчас нет. Подожди несколько минут и начни вход заново." : /FLOOD/.test(m) ? "Слишком много попыток — Telegram просит подождать." : m); }
      continue;
    }
    const code = (d.querySelector("#ccode")?.value || "").trim();
    const phoneCode = h.kind === "code" ? code.replace(/\D/g, "") : code;
    if (!phoneCode) continue;
    let res;
    try {
      res = await call(h.email ? new A.auth.SignIn({ phoneNumber: phone, phoneCodeHash: hash, emailVerification: new A.EmailVerificationCode({ code: phoneCode }) }) : new A.auth.SignIn({ phoneNumber: phone, phoneCodeHash: hash, phoneCode }));
    } catch (e) {
      const m = String(e.errorMessage || e.message);
      if (/SESSION_PASSWORD_NEEDED/.test(m)) { await client.signInWithPassword(api, { password: (hint) => cloudPassword(hint, client), onError: async (er) => { const x = String(er.message || er); if (/VG_RECOVERED|AUTH_USER_CANCEL/.test(x)) return true; await info("Ошибка входа", pwErrText(x)); return false; } }); return; }
      if (/PHONE_CODE_INVALID|EMAIL_CODE_INVALID|CODE_INVALID/.test(m)) { await info("🔢 Код не подошёл", "Проверь и введи САМЫЙ ПОСЛЕДНИЙ код."); continue; }
      if (/PHONE_CODE_EXPIRED|CODE_EXPIRED/.test(m)) { await info("🔢 Код устарел", "Пришлю новый."); sent = await call(new A.auth.ResendCode({ phoneNumber: phone, phoneCodeHash: hash })).catch(() => sent); continue; }
      throw e;
    }
    if (res.className === "auth.AuthorizationSignUpRequired") {
      const [firstName, lastName] = await signUpDialog();
      const au = await call(new A.auth.SignUp({ phoneNumber: phone, phoneCodeHash: hash, firstName, lastName: lastName || "" }));
      if (res.termsOfService) await client.invoke(new A.help.AcceptTermsOfService({ id: res.termsOfService.id })).catch(() => {});
      return finishLogin(au);
    }
    return finishLogin(res);
  }
  throw new Error("Слишком много попыток входа — начни заново");
}
function finishLogin(au) { try { client._onLogin?.(au?.user); } catch { /* */ } return au; }
async function signUpDialog() {
  const d = document.createElement("div");
  d.innerHTML = `<div class="stepill">Шаг 3 из 3</div>
    <div class="suava"><div id="suav" aria-hidden="true">👤</div><div class="hint">Этого номера ещё нет в Telegram — создаю <b>новый аккаунт</b>.<br>Как тебя будут видеть другие:</div></div>
    <div class="field"><input id="sufn" class="bigin" placeholder="Имя (обязательно)" autocomplete="given-name" maxlength="64"></div>
    <div class="field"><input id="suln" class="bigin" placeholder="Фамилия (необязательно)" autocomplete="family-name" maxlength="64"></div>
    <div class="hint">Нажимая «Создать», ты принимаешь <a href="https://telegram.org/tos" target="_blank" rel="noopener">Условия использования Telegram</a>.</div>`;
  const av = d.querySelector("#suav"), upd = () => { const t = (d.querySelector("#sufn").value + " " + d.querySelector("#suln").value).trim(); if (t) avaEl(av, t, t); else { av.style.background = ""; av.textContent = "👤"; } };
  d.querySelector("#sufn").oninput = d.querySelector("#suln").oninput = upd;
  for (;;) {
    const ok = await modal("📝 Новый аккаунт Telegram", d, [["Отмена", false], ["Создать", true]], { sticky: true });
    if (!ok) { cancelWhy = "signup"; throw new Error("AUTH_USER_CANCEL"); }
    const f = d.querySelector("#sufn").value.trim(), l = d.querySelector("#suln").value.trim();
    if (f) { toast("Создаю аккаунт…", 3000); sessionStorage.removeItem("vgSignup"); return [f, l]; }
    toast("Впиши имя");
  }
}
function pwErrText(s) {
  if (/PASSWORD_HASH_INVALID/.test(s)) return "Неверный облачный пароль.\n\nПроверь раскладку (английская?), Caps Lock и пробелы — в окне пароля есть кнопки, которые это исправят. Не помнишь — нажми «❓ Забыл пароль».";
  if (/FLOOD/.test(s)) { const n = (s.match(/(\d+)/) || [])[1]; return "Слишком много попыток. Telegram просит подождать" + (n ? ` ${Math.ceil(n / 60)} мин.` : "."); }
  return s;
}
const NO_EMAIL_HELP = "К этому аккаунту не привязана почта восстановления — код прислать некуда.\n\nЧто можно сделать:\n• вспомнить пароль: Настройки iPad → «Пароли» → поиск «Telegram»; или листочек → «📄 Пароль на листочке»;\n• Telegram открыт на другом устройстве → там: Настройки → Конфиденциальность → Облачный пароль → «Забыли пароль?» → сброс. Через 7 дней пароль снимется, чаты останутся;\n• других устройств нет — остаётся только полный сброс аккаунта в официальном Telegram («Сбросить аккаунт»): чаты и контакты пропадут. Это крайний случай.";
async function recoverCloudPassword(cl) {
  const st = await pwStatus(cl);
  if (st && !st.has) { await info("Восстановление", st.unconfirmed ? `Почта ${st.unconfirmed} указана, но НЕ подтверждена — поэтому код на неё не придёт.\nНайди в ней письмо от Telegram и подтверди почту на том устройстве, где Telegram уже открыт.\n\n` + NO_EMAIL_HELP : NO_EMAIL_HELP); return false; }
  try {
    const r = await cl.invoke(new TG.Api.auth.RequestPasswordRecovery());
    const code = ((await ask("📧 Восстановление пароля", `Telegram отправил код на почту восстановления: ${r.emailPattern}\nВведи код из письма. После этого облачный пароль будет СНЯТ — потом поставь новый в Telegram.`)) || "").replace(/\s/g, "");
    if (!code) return false;
    await cl.invoke(new TG.Api.auth.RecoverPassword({ code }));
    pwRecovered = true; return true;
  } catch (e) {
    const msg = String(e.message || e);
    await info("Восстановление", /PASSWORD_RECOVERY_NA|EMAIL_UNCONFIRMED|PASSWORD_EMPTY/.test(msg)
      ? "К этому аккаунту не привязана почта восстановления.\n\nЧто можно сделать:\n• вспомнить пароль (посмотри «Пароли» в Настройках iPad, поищи «Telegram»);\n• в приложении Telegram на устройстве, где ты уже вошёл: Настройки → Конфиденциальность → Облачный пароль — там его можно сменить;\n• в официальном Telegram на экране пароля нажать «Забыли пароль?» → сброс аккаунта через 7 дней (крайний случай)."
      : /CODE_INVALID/.test(msg) ? "Код не подходит — проверь письмо и попробуй ещё раз." : /RECOVERY_EXPIRED|CODE_EXPIRED/.test(msg) ? "Код устарел — нажми «❓ Забыл пароль» ещё раз, придёт новый." : "Не получилось: " + msg);
    return false;
  }
}
function loginErrText(s) {
  // токен обычного бота не работает на тестовых серверах Telegram (это отдельная база) — частая ловушка режима разработчика
  if (/ACCESS_TOKEN_INVALID|ACCESS_TOKEN_EXPIRED|BOT_TOKEN/.test(s) && S.testEnv) return { title: "🧪 Включены тестовые серверы", text: "Сейчас VortexGram подключён к ТЕСТОВЫМ серверам Telegram (режим разработчика). Там своя отдельная база — обычные боты из @BotFather там не существуют, поэтому токен «не подходит».\n\nНажми «↩️ Обычный Telegram» — и войди как бот ещё раз с тем же токеном.", retry: "↩️ Обычный Telegram", real: true };
  if (/ACCESS_TOKEN_INVALID|ACCESS_TOKEN_EXPIRED|BOT_TOKEN/.test(s)) return { title: "🤖 Токен бота не подходит", text: "Telegram не принял этот токен.\n\nЧаще всего:\n• токен скопирован не целиком (нужно всё: цифры, двоеточие и буквы после него);\n• токен сменили в @BotFather (/revoke) — старый больше не работает;\n• это не токен бота, а что-то другое.\n\nОткрой @BotFather → /mybots → твой бот → «API Token», скопируй заново и вставь.", hash: "bot", retry: "🔑 Ввести токен заново" };
  if (/PHONE_NUMBER_INVALID/.test(s)) return { title: "📱 Номер не подходит", text: "Telegram не узнал номер. Впиши его полностью с кодом страны: +380…", hash: "phone" };
  if (/PHONE_NUMBER_BANNED/.test(s)) return { title: "⛔ Номер заблокирован", text: "Telegram заблокировал этот номер. Это решается только через поддержку Telegram (recover@telegram.org)." };
  if (/PHONE_CODE_EXPIRED|PHONE_CODE_INVALID/.test(s)) return { title: "🔢 Код не подошёл", text: "Код неверный или устарел. Попробуй ещё раз — и вводи САМЫЙ ПОСЛЕДНИЙ код из Telegram.", hash: "phone" };
  if (/API_ID_INVALID|API_ID_PUBLISHED_FLOOD/.test(s)) return { title: "⚙️ Неверный api_id / api_hash", text: "Проверь api_id и api_hash (my.telegram.org) — внизу экрана входа «Сменить api_id / api_hash»." };
  if (/FLOOD/.test(s)) { const n = (s.match(/(\d+)/) || [])[1]; return { title: "⏳ Слишком много попыток", text: "Telegram просит подождать" + (n ? ` ${Math.ceil(n / 60)} мин.` : ".") + " Потом попробуй снова." }; }
  return { title: "Не получилось войти", text: "Проверь интернет и попробуй ещё раз." };
}
async function ask(title, label, { password = false, value = "", multiline = false, kind = "", step = "" } = {}) {
  const d = document.createElement("div");
  d.innerHTML = (step ? `<div class="stepill">${esc(step)}</div>` : "") + `<div class="hint" style="white-space:pre-wrap;margin-bottom:.5em">${esc(label)}</div>`;
  const inp = document.createElement(multiline ? "textarea" : "input");
  if (multiline) inp.rows = 5; if (password) inp.type = "password"; inp.value = value; inp.autocomplete = "off";
  // крупное поле и нужная клавиатура: цифры для номера и кода, iOS сам подставит код из SMS
  if (kind === "tel") { inp.type = "tel"; inp.inputMode = "tel"; inp.autocomplete = "tel"; inp.placeholder = "+380 __ ___ __ __"; inp.className = "bigin"; }
  if (kind === "code") { inp.inputMode = "numeric"; inp.autocomplete = "one-time-code"; inp.placeholder = "• • • • •"; inp.maxLength = 8; inp.className = "bigin code"; }
  d.append(inp);
  let resolveEnter;
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && !multiline) { e.preventDefault(); resolveEnter?.(); } });
  const p = modal(title, d, [["Отмена", null], ["OK", true]]);
  resolveEnter = () => document.querySelector(".modal:last-child .btns .main")?.click();
  return (await p) ? inp.value : null;
}
function popMenu(x, y, items) {
  document.querySelectorAll(".menu").forEach((m) => m.remove());
  const m = document.createElement("div"); m.className = "menu";
  for (const [label, fn] of items) { if (!label) continue; const d = document.createElement("div"); d.textContent = label; d.onclick = () => { m.remove(); fn(); }; m.append(d); }
  document.body.append(m);
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(6, Math.min(x, innerWidth - r.width - 6)) + "px";
  m.style.top = Math.max(6, Math.min(y, innerHeight - r.height - 6)) + "px";
  setTimeout(() => document.addEventListener("click", function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener("click", off, true); } }, true), 0);
}
function onHold(el, fn) {
  let t;
  el.addEventListener("contextmenu", (e) => { e.preventDefault(); fn(e.clientX, e.clientY); });
  el.addEventListener("touchstart", (e) => { const tt = e.touches[0]; t = setTimeout(() => fn(tt.clientX, tt.clientY), 550); }, { passive: true });
  ["touchend", "touchmove", "touchcancel"].forEach((ev) => el.addEventListener(ev, () => clearTimeout(t), { passive: true }));
}
const COLORS = ["#e17076", "#7bc862", "#e5ca77", "#65aadd", "#a695e7", "#ee7aae", "#6ec9cb", "#faa774"];
function avaEl(el, title, key, url) {
  el.style.background = url ? `center/cover url(${url})` : COLORS[Math.abs(hash(key)) % COLORS.length];
  el.textContent = url ? "" : (title || "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}
function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }
const fmtTime = (ts) => new Date(ts * 1000).toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" });
function dayLabel(ts) {
  const d = new Date(ts * 1000), t = new Date(); const y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Сегодня"; if (d.toDateString() === y.toDateString()) return "Вчера";
  return d.toLocaleDateString("ru", { day: "numeric", month: "long", year: d.getFullYear() === t.getFullYear() ? undefined : "numeric" });
}
function linkify(t) { return esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'); }
const SUSPICIOUS = /(подарок|выиграл|бесплатн\w* (премиум|звезд)|перейди по ссылке|код из смс|код подтверждения|скинь код|данные карты|cvv|срочно переведи|nft за|airdrop)/i;


// ================= СЕЙФ: шифрование данных приложения =================
// Ключ сейфа K (AES-256-GCM, случайный) хранится только в зашифрованном виде:
//  • паролем (PBKDF2-SHA-256, число раундов подбирается под мощность устройства — на ПК больше);
//  • кодом восстановления (125 бит случайности);
//  • биометрией: через Secure Enclave / TPM (WebAuthn PRF), если устройство умеет.
// Без пароля, кода или биометрии данные не расшифровать: ни переустановка, ни сервисный центр, ни ИИ не помогут.
var VK = null; // ключ сейфа в памяти, пока приложение разблокировано
var VAULT_KEY = "vg-vault";
var SECRET_FIELDS = ["session", "apiHash", "anthropicKey", "aiKey", "pushKey", "realSession", "testSession", "recEmail"];
function vaultMeta() { try { return JSON.parse(localStorage.getItem("vg-vault") || "null"); } catch { return null; } }
function vaultSet(m) { localStorage.setItem("vg-vault", JSON.stringify(m)); }
const te = new TextEncoder(), td = new TextDecoder();
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
async function aesEnc(key, bytes) { const iv = rnd(12); const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes)); const o = new Uint8Array(12 + ct.length); o.set(iv); o.set(ct, 12); return b64u(o); }
async function aesDec(key, s) { const b = unb64u(s); return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, key, b.slice(12))); }
const importAes = (raw, extractable = false) => crypto.subtle.importKey("raw", raw, "AES-GCM", extractable, ["encrypt", "decrypt"]);
async function kdf(secret, salt, iters) {
  const base = await crypto.subtle.importKey("raw", te.encode(secret.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  return importAes(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: unb64u(salt), iterations: iters, hash: "SHA-256" }, base, 256));
}
async function calibrateIters() {
  // сколько раундов устройство делает за ~0.8 с; минимум — рекомендация OWASP (600 000), максимум 5 млн
  const t0 = performance.now(); await kdf("probe", b64u(rnd(16)), 100000); const ms = performance.now() - t0;
  return Math.max(600000, Math.min(5000000, Math.round(100000 * 800 / Math.max(ms, 1) / 50000) * 50000));
}
const RC_ALPH = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // без I, L, O, U — не перепутать
function newRecoveryCode() { const b = rnd(25); return [...b].map((x) => RC_ALPH[x & 31]).join("").match(/.{5}/g).join("-"); }
const normCode = (c) => c.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");

async function vaultCreate(password) {
  const raw = rnd(32), K = await importAes(raw, true), iters = await calibrateIters(), code = newRecoveryCode();
  const m = { v: 1, iters, saltPw: b64u(rnd(16)), saltRc: b64u(rnd(16)), fails: 0 };
  m.wrapPw = await aesEnc(await kdf(password, m.saltPw, iters), raw);
  m.wrapRc = await aesEnc(await kdf(normCode(code), m.saltRc, iters), raw);
  m.check = await aesEnc(K, te.encode("vortexgram-ok"));
  vaultSet(m); VK = K; raw.fill(0);
  saveSecrets();
  return code;
}
async function vaultOpenWith(kind, secret) {
  const m = vaultMeta(); if (!m) return false;
  try {
    const raw = kind === "pw" ? await aesDec(await kdf(secret, m.saltPw, m.iters), m.wrapPw)
      : kind === "rc" ? await aesDec(await kdf(normCode(secret), m.saltRc, m.iters), m.wrapRc)
      : await aesDec(secret, kind === "prf" ? m.wrapBio : m.wrapDev);
    const K = await importAes(raw, true); raw.fill(0);
    if (td.decode(await aesDec(K, m.check)) !== "vortexgram-ok") return false;
    VK = K; m.fails = 0; vaultSet(m);
    await loadSecrets();
    return true;
  } catch { return false; }
}
async function vaultChangePassword(password) {
  const m = vaultMeta(); if (!m || !VK) return;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", VK).catch(() => null) || []);
  if (!raw.length) return;
  m.wrapPw = await aesEnc(await kdf(password, m.saltPw, m.iters), raw); raw.fill(0); vaultSet(m);
}
// секреты (вход в Telegram и т. п.) лежат только внутри сейфа
async function saveSecrets() {
  if (!VK) return;
  const sec = { S: {}, acc: S.accounts.map((a) => a.session || "") };
  for (const f of SECRET_FIELDS) if (S[f]) sec.S[f] = S[f];
  const m = vaultMeta(); if (!m) return;
  m.data = await aesEnc(VK, te.encode(JSON.stringify(sec))); vaultSet(m);
}
async function loadSecrets() {
  const m = vaultMeta(); if (!m?.data || !VK) return;
  const sec = JSON.parse(td.decode(await aesDec(VK, m.data)));
  Object.assign(S, sec.S || {}); (sec.acc || []).forEach((x, i) => { if (S.accounts[i] && x) S.accounts[i].session = x; });
}
function plainCopy() { // то, что можно хранить открыто
  if (!vaultMeta()) return S;
  const SECRET_FIELDS = ["session", "apiHash", "anthropicKey", "aiKey", "pushKey", "realSession", "testSession", "recEmail"];
  const c = { ...S, accounts: S.accounts.map((a) => ({ ...a, session: "" })) };
  for (const f of SECRET_FIELDS) delete c[f];
  return c;
}
// биометрия, привязанная к сейфу
async function vaultBioEnroll() {
  const m = vaultMeta(); if (!m || !VK) throw new Error("сначала задай пароль");
  const prfSalt = rnd(32);
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: rnd(32), rp: { name: "VortexGram" }, user: { id: rnd(16), name: "VortexGram — сейф", displayName: "VortexGram" },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
    timeout: 60000, attestation: "none", extensions: { prf: { eval: { first: prfSalt } } } } });
  S.bioId = b64u(cred.rawId); m.prfSalt = b64u(prfSalt);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", VK));
  let prf = cred.getClientExtensionResults?.()?.prf;
  if (prf?.enabled && !prf.results?.first) { // некоторые устройства отдают ключ только при входе
    const a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), userVerification: "required", allowCredentials: [{ type: "public-key", id: cred.rawId }], extensions: { prf: { eval: { first: prfSalt } } } } });
    prf = a.getClientExtensionResults?.()?.prf;
  }
  if (prf?.results?.first) { m.wrapBio = await aesEnc(await importAes(new Uint8Array(prf.results.first)), raw); delete m.wrapDev; m.bioMode = "prf"; }
  else { // запасной путь: ключ устройства, который нельзя вынести из браузера
    const dk = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    await keyStore("put", dk); m.wrapDev = await aesEnc(dk, raw); delete m.wrapBio; m.bioMode = "device";
  }
  raw.fill(0); vaultSet(m); save();
}
async function vaultBioOpen() {
  const m = vaultMeta(); if (!m || !S.bioId) return false;
  const a = await navigator.credentials.get({ publicKey: {
    challenge: rnd(32), userVerification: "required", timeout: 60000,
    allowCredentials: [{ type: "public-key", id: unb64u(S.bioId), transports: ["internal", "hybrid"] }],
    ...(m.prfSalt ? { extensions: { prf: { eval: { first: unb64u(m.prfSalt) } } } } : {}) } });
  const ad = new Uint8Array(a?.response?.authenticatorData || []);
  if (!a || b64u(a.rawId) !== S.bioId || ad.length <= 32 || !(ad[32] & 0x04)) return false;
  const prf = a.getClientExtensionResults?.()?.prf?.results?.first;
  if (m.wrapBio && prf) return vaultOpenWith("prf", await importAes(new Uint8Array(prf)));
  if (m.wrapDev) { const dk = await keyStore("get"); return dk ? vaultOpenWith("dev", dk) : false; }
  return false;
}
function keyStore(op, key) {
  return new Promise((ok, bad) => {
    const r = indexedDB.open("vg-keys", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("k");
    r.onsuccess = () => { const t = r.result.transaction("k", op === "get" ? "readonly" : "readwrite").objectStore("k");
      const q = op === "get" ? t.get("dev") : op === "del" ? t.delete("dev") : t.put(key, "dev"); q.onsuccess = () => ok(q.result); q.onerror = () => bad(q.error); };
    r.onerror = () => bad(r.error);
  });
}
// полное стирание: всё, что VortexGram хранит на этом устройстве
async function wipeEverything() {
  WIPED = true; VK = null;
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* */ }
  try { for (const d of (await indexedDB.databases?.()) || [{ name: "vortexgram" }, { name: "vg-keys" }]) indexedDB.deleteDatabase(d.name); } catch { /* */ }
  try { for (const k of await caches.keys()) await caches.delete(k); } catch { /* */ }
  try { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch { /* */ }
}
// шифрование сохранённых сообщений (удалённые/изменённые)
const OPEN_FIELDS = ["k", "chat", "deleted", "date", "id"];
async function encRec(rec) {
  if (!VK || !vaultMeta()) return rec;
  const o = {}, hid = {}; for (const [k, v] of Object.entries(rec)) (OPEN_FIELDS.includes(k) ? o : hid)[k] = v;
  o.enc = await aesEnc(VK, te.encode(JSON.stringify(hid))); return o;
}
async function decRec(rec) {
  if (!rec?.enc) return rec;
  if (!VK) return { ...rec, text: "🔒" };
  try { const { enc, ...o } = rec; return { ...o, ...JSON.parse(td.decode(await aesDec(VK, enc))) }; } catch { return { ...rec, text: "🔒" }; }
}

// ================= хранилище сообщений (IndexedDB) =================
let DB;
function openDB(name = "vortexgram") {
  return new Promise((ok, bad) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => { const s = r.result.createObjectStore("msgs", { keyPath: "k" }); s.createIndex("chat", "chat"); s.createIndex("deleted", "deleted"); };
    r.onsuccess = () => { DB = r.result; ok(); }; r.onerror = () => bad(r.error);
  });
}
const tx = (mode) => DB.transaction("msgs", mode).objectStore("msgs");
const idb = (req) => new Promise((ok, bad) => { req.onsuccess = () => ok(req.result); req.onerror = () => bad(req.error); });
async function dbPut(rec) { const e = await encRec(rec); return idb(tx("readwrite").put(e)); }
async function dbGet(k) { return decRec(await idb(tx("readonly").get(k))); }
async function dbChat(chat) { return Promise.all((await idb(tx("readonly").index("chat").getAll(chat))).map(decRec)); }
async function dbDeleted() { return Promise.all((await idb(tx("readonly").index("deleted").getAll(1))).map(decRec)); }
async function dbClear() { return idb(tx("readwrite").clear()); }

// ================= Telegram =================
let client, me, ghostTimer, isBot = false;
const chats = new Map(); // key -> {key, title, entity, dialog, unread, last, date, isUser, ava}
let current = null, replyTo = null, editId = null, vgKbdFit = null;
const nameCache = new Map();

function msgKind(m) {
  const md = m.media; if (!md) return "";
  const c = md.className;
  if (c === "MessageMediaPhoto") return "photo";
  if (c === "MessageMediaDocument" && md.document) {
    const at = md.document.attributes || [];
    if (at.some((a) => a.className === "DocumentAttributeAudio" && a.voice)) return "voice";
    if (at.some((a) => a.className === "DocumentAttributeVideo" && a.roundMessage)) return "round";
    if (at.some((a) => a.className === "DocumentAttributeSticker")) return "sticker";
    if (at.some((a) => a.className === "DocumentAttributeAnimated")) return "gif";
    if (at.some((a) => a.className === "DocumentAttributeVideo")) return "video";
    if (at.some((a) => a.className === "DocumentAttributeAudio")) return "audio";
    return "file";
  }
  if (c === "MessageMediaGeo" || c === "MessageMediaGeoLive" || c === "MessageMediaVenue") return "geo";
  if (c === "MessageMediaContact") return "contact";
  if (c === "MessageMediaPoll") return "poll";
  if (c === "MessageMediaDice") return "dice";
  if (c === "MessageMediaGame") return "game";
  if (c === "MessageMediaInvoice") return "invoice";
  if (c === "MessageMediaStory") return "story";
  if (c === "MessageMediaGiveaway" || c === "MessageMediaGiveawayResults") return "giveaway";
  if (c === "MessageMediaWebPage") return md.webpage?.className === "WebPage" ? "webpage" : "";
  return "media";
}
const KIND_LABEL = { photo: "🖼 Фото", voice: "🎤 Голосовое", round: "⏺ Кружок", sticker: "🙂 Стикер", gif: "GIF", video: "🎬 Видео", audio: "🎵 Аудио", file: "📎 Файл", geo: "📍 Место", contact: "👤 Контакт", poll: "📊 Опрос", dice: "🎲 Кубик", game: "🎮 Игра", invoice: "💳 Счёт", story: "📸 История", giveaway: "🎁 Розыгрыш", webpage: "", media: "📎 Медиа" };
function fileName(m) { const a = m.media?.document?.attributes?.find((x) => x.className === "DocumentAttributeFilename"); return a?.fileName || ""; }
function storeKey(m) { const p = m.peerId; return p && p.className === "PeerChannel" ? `c:${p.channelId}:${m.id}` : `p:${m.id}`; }
const chatKeyOf = (m) => String(m.chatId);

async function senderName(m) {
  if (m.out) return "Я";
  const id = String(m.senderId ?? "");
  if (nameCache.has(id)) return nameCache.get(id);
  let n = "";
  try { const s = m.sender || (await m.getSender()); n = s ? (s.title || [s.firstName, s.lastName].filter(Boolean).join(" ") || s.username || "") : ""; } catch { /* ignore */ }
  nameCache.set(id, n); return n;
}

async function remember(m, chat) {
  if ((!S.saveDeleted && !isBot) || !m || m.className !== "Message") return;
  const k = storeKey(m), old = await dbGet(k);
  const rec = { k, chat: chat ?? chatKeyOf(m), id: m.id, text: m.message || "", out: !!m.out, date: m.date, kind: msgKind(m),
    fname: fileName(m), from: old?.from || (await senderName(m)), deleted: old?.deleted || 0, edits: old?.edits || [] };
  if (old && old.text !== rec.text && old.text) rec.edits = [...rec.edits, old.text].slice(-10);
  await dbPut(rec);
}

async function loadTG() {
  if (TG) return TG;
  toast("Загружаю модуль Telegram…", 8000);
  TG = await import(TG_URL);
  return TG;
}

function makeClient() {
  const { TelegramClient, sessions, extensions } = TG;
  const opts = { connectionRetries: 5, useWSS: true, deviceModel: "VortexGram Web", systemVersion: navigator.platform || "Web", appVersion: "3.0", langCode: "ru", systemLangCode: "ru" };
  if (extensions?.PromisedWebSockets) opts.networkSocket = extensions.PromisedWebSockets;
  const ss = new sessions.StringSession(S.session || "");
  if (S.testEnv) { // 🧪 официальные тестовые серверы Telegram (отдельная база, номера 99966XYYYY)
    opts.testServers = true; opts.deviceModel = "VortexGram Test";
    if (!S.session) ss.setDC?.(2, "venus.web.telegram.org", 443);
  }
  return new TelegramClient(ss, Number(S.apiId), S.apiHash, opts);
}

// ---------- вход ----------
function b64url(bytes) { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }

async function drawQR(el, text) {
  const q = TG.qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(), c = document.createElement("canvas"), px = 10; c.width = c.height = n * px;
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#000";
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect(k * px, r * px, px, px);
  c.style.width = c.style.height = "100%"; el.replaceChildren(c);
}

// вернулся из Telegram (подтвердил вход) — iPad мог «усыпить» соединение и не получить сигнал.
// Сразу спрашиваю Telegram сам; если вход уже подтверждён — сохраняю сессию и перезапускаюсь.
let qrQuickOn = false;
function qrQuickCheck() {
  if (qrQuickOn) return; qrQuickOn = true;
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden || !client || S.session) return;
    try {
      let r = await client.invoke(new TG.Api.auth.ExportLoginToken({ apiId: Number(S.apiId), apiHash: S.apiHash, exceptIds: [] }));
      // новый аккаунт часто живёт в другом дата-центре — Telegram отвечает «перейди туда» (LoginTokenMigrateTo)
      if (r.className === "auth.LoginTokenMigrateTo") { await client._switchDC(r.dcId); r = await client.invoke(new TG.Api.auth.ImportLoginToken({ token: r.token })); }
      if (r.className === "auth.LoginTokenSuccess" && (await client.checkAuthorization())) { S.session = client.session.save(); save(); toast("✅ Вход выполнен", 1500); setTimeout(() => location.reload(), 400); }
    } catch { /* нужен облачный пароль или другой дата-центр — это обработает основной вход */ }
  });
}
// ❓ код не приходит: понятные шаги (ничего не меняет во входе — только подсказка поверх окна кода)
async function codeHelp(signup) {
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint" style="line-height:1.5">${signup ? "<b>Новый аккаунт Telegram разрешает создавать только в своих официальных приложениях</b> (Telegram, Telegram X). Из VortexGram и других программ код для регистрации обычно не приходит.<br><br>" : ""}<b>Попробуй по порядку:</b><ol style="margin:.3em 0 0 1.1em;padding:0">
    <li>Код часто приходит <b>не в SMS, а в Telegram</b> на другом устройстве, где ты уже вошёл (чат «Telegram» с синей галочкой).</li>
    <li><b>Выключи VPN</b>, вставь в телефон сим-карту с этим номером.</li>
    <li>Нажми «📩 Прислать по-другому» — звонок вместо SMS.</li>
    <li>Если пробовал много раз — <b>подожди несколько часов</b>: Telegram временно перестаёт слать коды.</li>
    <li>Номер другого оператора (Kyivstar, Vodafone, lifecell).</li>
    <li>Поддержка Telegram: telegram.org/support</li></ol></div>
    ${signup ? '<button class="lgbtn main" data-h="guide" style="margin-top:.6em">📲<span>Создать в Telegram X / Telegram и войти сюда<small>Самый надёжный способ</small></span></button>' : ""}`;
  let go = false;
  const mp = modal("❓ Код не приходит", d, [["Понятно", null]]);
  d.querySelector("[data-h=guide]")?.addEventListener("click", () => { go = true; d.closest(".modal")?.querySelector(".btns button")?.click(); });
  await mp;
  if (go) signupGuide();
}
// 📝 Новый аккаунт. Telegram специально разрешает СОЗДАВАТЬ аккаунты только в своих официальных мобильных
// приложениях (Telegram и Telegram X); из сторонних клиентов, веба и ПК регистрация закрыта — SMS просто не приходит.
// Поэтому веду в официальное приложение, а потом обратно — вход по QR (это Telegram разрешает всем клиентам).
async function signupGuide() {
  const ua = navigator.userAgent, ios = /iPad|iPhone|iPod/.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua)), android = /Android/.test(ua), mobile = ios || android;
  const PLAY_X = "https://play.google.com/store/apps/details?id=org.thunderdog.challegram", PLAY_TG = "https://play.google.com/store/apps/details?id=org.telegram.messenger", APPSTORE = "https://apps.apple.com/app/telegram-messenger/id686449807";
  // Android: открыть установленное приложение, а если его нет — сразу Google Play
  const intent = (pkg, play, path = "") => `intent://${path}#Intent;scheme=tg;package=${pkg};S.browser_fallback_url=${encodeURIComponent(play)};end`;
  const tips = `<details style="margin-top:.7em"><summary style="cursor:pointer;font-weight:600">❓ Не приходит код при регистрации?</summary><ol style="margin:.4em 0 0 1.1em;padding:0;line-height:1.5">
    <li><b>Выключи VPN / прокси</b> на время регистрации: Telegram часто не шлёт SMS, если страна интернета не совпадает со страной сим-карты.</li>
    ${android ? "<li><b>Попробуй другое официальное приложение</b>: не прошло в Telegram — попробуй в Telegram X (и наоборот).</li>" : "<li><b>Попробуй с другого устройства</b>: телефон с Android и Telegram X или другой iPhone — аккаунт потом откроется везде.</li>"}
    <li><b>Дождись звонка</b>: если SMS нет 2 минуты, не закрывай окно в Telegram — он сам предложит входящий звонок или звонок-сброс (код — последние цифры номера).</li>
    <li>Много попыток подряд — подожди несколько часов; или номер другого оператора.</li></ol></details>`;
  const step = (txt) => `<ol style="margin:.4em 0 0 1.1em;padding:0;line-height:1.5">${txt}</ol>`;
  const d = document.createElement("div");
  if (mobile) {
    d.innerHTML = `<div class="hint" style="line-height:1.45">Новый аккаунт Telegram разрешает создавать <b>только в своих официальных приложениях</b> — поэтому сначала там, потом сюда.${step(`<li>Открой ${android ? "Telegram X или Telegram" : "Telegram"} (кнопка ниже) и создай аккаунт: номер → код → имя.</li><li>Вернись сюда и нажми <b>«Я создал аккаунт — войти»</b>, затем подтверди вход в Telegram.</li>`)}</div>
    <div style="display:flex;flex-direction:column;gap:.5em;margin-top:.7em">
      ${android ? `<a class="lgbtn main" href="${intent("org.thunderdog.challegram", PLAY_X)}" style="text-decoration:none">⚡<span>Открыть Telegram X — рекомендуется<small>Нет на телефоне — откроется Google Play</small></span></a>
      <a class="lgbtn" href="${intent("org.telegram.messenger", PLAY_TG)}" style="text-decoration:none">✈️<span>Открыть обычный Telegram<small>Нет на телефоне — откроется Google Play</small></span></a>`
      : `<button class="lgbtn main" data-g="ios">✈️<span>Открыть Telegram<small>Нет на устройстве — откроется App Store (бесплатно)</small></span></button>`}
      <button class="lgbtn main" data-g="back" style="margin-top:.4em;font-size:1.05em">✅<span><b>Я создал аккаунт — войти в VortexGram</b><small>${android ? "Подтвердишь вход в Telegram или Telegram X" : "Подтвердишь вход в Telegram"}</small></span></button>
      ${android ? '<div data-g="pick" style="display:none;gap:.5em"><button class="lgbtn" data-g="viax">⚡<span>Через Telegram X</span></button><button class="lgbtn" data-g="viatg">✈️<span>Через Telegram</span></button></div>' : ""}
    </div>${tips}
    <button class="lgbtn flat" data-g="try" style="margin-top:.6em">📝<span>Всё равно попробовать здесь<small>Обычно Telegram не пропускает</small></span></button>`;
  } else {
    d.innerHTML = `<div class="hint" style="line-height:1.45">На компьютере Telegram новые аккаунты <b>не создаёт</b> (так решил сам Telegram) — создай его на телефоне и войди сюда по QR-коду.${step(`<li>На телефоне установи официальный Telegram (на Android можно Telegram X) и создай аккаунт.</li><li>В Telegram на телефоне: <b>Настройки → Устройства → Подключить устройство</b>.</li><li>Наведи камеру телефона на QR-код на этом экране — вход выполнится сам.</li>`)}</div>
    <div style="display:flex;flex-direction:column;gap:.5em;margin-top:.7em">
      <button class="lgbtn main" data-g="qr">🔳<span><b>Показать QR-код для входа</b><small>Обновляется сам каждые ~30 секунд</small></span></button>
      <a class="lgbtn" href="${APPSTORE}" target="_blank" rel="noopener" style="text-decoration:none">⬇️<span>Telegram для iPhone / iPad</span></a>
      <a class="lgbtn" href="${PLAY_X}" target="_blank" rel="noopener" style="text-decoration:none">⬇️<span>Telegram X для Android</span></a>
    </div>${tips}
    <button class="lgbtn flat" data-g="try" style="margin-top:.6em">📝<span>Всё равно попробовать здесь<small>Обычно Telegram не пропускает</small></span></button>`;
  }
  let pick = null;
  const mp = modal("📝 Новый аккаунт Telegram", d, [["Закрыть", null]]);
  const close = () => d.closest(".modal")?.querySelector(".btns button")?.click();
  const goLogin = (pkg) => { // прямо в нажатии: iPad/Android пускают в другое приложение только сразу после касания
    const l = window.__vgLoginLink;
    if (!l) {
      if (!$("#qr") || $("#qr").classList.contains("hidden")) { sessionStorage.setItem("vgShowGuide", "1"); sessionStorage.removeItem("vgSignup"); history.replaceState(null, "", location.pathname); location.reload(); return; } // открыто из окна кода — перехожу к входу по QR
      toast("⏳ Готовлю вход — нажми ещё раз через пару секунд", 3000); return;
    }
    qrQuickCheck(); // вернёшься из Telegram — VortexGram сам заберёт вход (и сменит дата-центр, если нужно)
    if (pkg) location.href = `intent://${l.slice(5)}#Intent;scheme=tg;package=${pkg};S.browser_fallback_url=${encodeURIComponent(pkg.includes("thunderdog") ? PLAY_X : PLAY_TG)};end`;
    else location.href = l;
  };
  d.querySelectorAll("[data-g]").forEach((b) => (b.onclick = async () => {
    const g = b.dataset.g;
    if (g === "ios") { location.href = "tg://"; if (!(await leftApp(1800))) location.href = APPSTORE; return; } // Telegram не установлен — App Store
    if (g === "back") { if (android) { if (!window.__vgLoginLink) return goLogin(); const p = d.querySelector("[data-g=pick]"); p.style.display = "flex"; b.style.display = "none"; return; } return goLogin(); }
    if (g === "viax") return goLogin("org.thunderdog.challegram");
    if (g === "viatg") return goLogin("org.telegram.messenger");
    pick = g; close();
  }));
  await mp;
  if (pick === "qr") $("#qr")?.scrollIntoView({ block: "center", behavior: "smooth" });
  if (pick === "try") { sessionStorage.setItem("vgSignup", "1"); location.hash = "phone"; location.reload(); }
}
async function loginScreen() {
  const L = $("#login"); L.classList.remove("hidden");
  if (!S.apiId || !S.apiHash) {
    L.innerHTML = `<div class="card"><div class="logo">VortexGram</div>
      <div>Открой VortexGram по <b>ссылке-приглашению</b> от друга — тогда ничего вводить не надо.<br><br>Или впиши свои <b>api_id</b> и <b>api_hash</b> с сайта <b>my.telegram.org</b> → API development tools.</div>
      <input id="ainv" placeholder="или вставь сюда ссылку-приглашение" autocomplete="off">
      <input id="aid" inputmode="numeric" placeholder="api_id (цифры)"><input id="ahash" placeholder="api_hash (32 символа)" autocomplete="off">
      <button class="main" id="asave">Дальше</button>
      <button id="akey" class="flat">🔑 У меня есть резервный ключ входа</button>
      <button id="amesh" class="flat">📡 Рядом — переписка без интернета</button>
      <div class="hint" style="color:var(--dim);font-size:.8em">Они хранятся только на этом устройстве.</div></div>`;
    $("#akey").onclick = loginWithBackupKey;
    $("#amesh").onclick = () => meshOpen();
    await new Promise((ok) => ($("#asave").onclick = () => {
      const inv = ($("#ainv").value.match(/api=(\d{3,12})\.([0-9a-f]{32})/i) || []);
      const id = inv[1] || $("#aid").value.trim(), h = inv[2] || $("#ahash").value.trim();
      if (!/^\d{3,12}$/.test(id) || !/^[0-9a-f]{32}$/i.test(h)) return toast("Проверь: api_id — цифры, api_hash — 32 символа");
      S.apiId = id; S.apiHash = h; save(); ok();
    }));
  }
  const signupFlow = sessionStorage.getItem("vgSignup") === "1";
  L.innerHTML = `<div class="card lg">
    <div class="lghead"><div class="lgicon" aria-hidden="true"></div><div class="logo" id="lgo">VortexGram</div><div class="lgsub">Быстрый и защищённый клиент Telegram</div></div>
    ${S.testEnv ? `<div style="background:#ef444433;border:1px solid #ef4444;border-radius:12px;padding:.6em;margin:.4em 0">🧪 <b>Тестовые серверы Telegram</b> — отдельная база, реальные чаты здесь не видны.<br><button id="bytest" class="main" style="margin-top:.4em">🎲 Создать тестовый аккаунт (без SIM)</button> <button id="bytestnum">🔁 Войти в тестовый номер…</button> <button id="byreal" class="flat">↩️ Обычный Telegram</button></div>` : ""}
    <div id="lgmode" class="lgmode hidden"></div>
    <div class="lgqr"><div id="qr"></div><div class="lgsteps"><b>Вход по QR-коду</b><ol><li>Открой Telegram на телефоне</li><li><b>Настройки → Устройства → Подключить устройство</b></li><li>Наведи камеру на квадрат</li></ol><small>QR сам обновляется — не спеши.</small></div></div>
    <button id="bysame" class="hidden lgbtn">📲<span>Telegram на этом же iPhone/iPad<small>Войти без камеры</small></span></button>
    <button id="byphone" class="lgbtn main">📱<span>Войти по номеру телефона<small>Код придёт в Telegram или по SMS</small></span></button>
    <button id="bysignup" class="lgbtn lgnew">📝<span>Создать новый аккаунт Telegram<small>Для номера, которого ещё нет в Telegram</small></span></button>
    <div class="lgmore">
      <button id="bykey" class="lgbtn flat">🔑<span>Войти резервным ключом</span></button>
      <button id="bybot" class="lgbtn flat">🤖<span>Войти как бот<small>Токен от @BotFather</small></span></button>
      <button id="bymesh" class="lgbtn flat">📡<span>Рядом — без интернета<small>Переписка с теми, кто рядом, без входа в Telegram</small></span></button>
      ${S.accounts.length ? '<button id="backacc" class="lgbtn flat">←<span>Вернуться к своим аккаунтам</span></button>' : ""}
    </div>
    <button id="resetapi" class="flat lgsmall">Сменить api_id / api_hash</button></div>`;
  $("#resetapi").onclick = () => { S.apiId = S.apiHash = ""; save(); location.reload(); };
  $("#bymesh").onclick = () => meshOpen(); // работает и без интернета, и без входа
  if ($("#backacc")) $("#backacc").onclick = () => { const a = S.accounts[0]; S.session = a.session; S.curAcc = a.id; save(); location.reload(); };
  await loadTG();
  client = makeClient();
  await client.connect();
  let mode = "qr";
  $("#byphone").onclick = () => { sessionStorage.removeItem("vgSignup"); mode = "phone"; location.hash = "phone"; location.reload(); };
  $("#bykey").onclick = loginWithBackupKey;
  $("#bysignup").onclick = signupGuide;
  $("#bybot").onclick = () => { location.hash = "bot"; location.reload(); };
  devTapper($("#lgo"));
  if (S.testEnv) {
    $("#bytest").onclick = pickTestAccount;
    $("#bytestnum").onclick = async () => { const n = ((await ask("Тестовый номер", "Номер вида 999662XXXX:" + (S.testPhones?.length ? "\nТвои: " + S.testPhones.join(", ") : ""), S.testPhones?.[0] || "")) || "").replace(/\D/g, ""); if (/^999662\d{4}$/.test(n)) { S.testWant = n; save(); location.hash = "test"; location.reload(); } else if (n) toast("Нужен номер вида 999662XXXX"); };
    $("#byreal").onclick = () => setTestEnv(false);
  }
  if (location.hash === "#test" && S.testEnv) mode = "test";
  if (location.hash === "#phone") mode = "phone";
  if (location.hash === "#bot") mode = "bot";
  try {
  if (mode === "test") {
    history.replaceState(null, "", location.pathname);
    $("#qr").classList.add("hidden");
    // вход на тест-сервер напрямую через API: номер 999662XXXX (тот же дата-центр 2, к которому подключён VortexGram),
    // код «22222» (или «222222»). Номера общие для всех разработчиков мира: если на номере чужой пароль — беру другой.
    const want = S.testWant, nm = S.testName || null; delete S.testWant; save();
    const A = TG.Api, gen = () => "999662" + String(Math.floor(Math.random() * 10000)).padStart(4, "0");
    let done = null, lastErr = "";
    for (let attempt = 0; attempt < (want ? 1 : 6) && !done; attempt++) {
      const phone = want && attempt === 0 ? want : gen();
      toast("🧪 Вхожу: +" + phone + (attempt ? ` (попытка ${attempt + 1})` : ""), 4000);
      let sent;
      try { sent = await client.invoke(new A.auth.SendCode({ phoneNumber: phone, apiId: Number(S.apiId), apiHash: S.apiHash, settings: new A.CodeSettings({}) })); }
      catch (e) { lastErr = String(e.errorMessage || e.message); if (/FLOOD/.test(lastErr)) break; continue; }
      const dc = phone[5];
      for (const code of [dc.repeat(5), dc.repeat(6)]) {
        try {
          let r = await client.invoke(new A.auth.SignIn({ phoneNumber: phone, phoneCodeHash: sent.phoneCodeHash, phoneCode: code }));
          if (r.className === "auth.AuthorizationSignUpRequired") {
            const [f, l] = nm || ["Тест", phone.slice(-4)];
            r = await client.invoke(new A.auth.SignUp({ phoneNumber: phone, phoneCodeHash: sent.phoneCodeHash, firstName: f, lastName: l || "" }));
          }
          done = phone; break;
        } catch (e) {
          lastErr = String(e.errorMessage || e.message);
          if (/PHONE_CODE_INVALID/.test(lastErr)) { if (code.length === 6) attempt = 99; continue; } // оба кода не подошли — дело не в номере
          if (/SESSION_PASSWORD_NEEDED/.test(lastErr)) {
            if (want) { try { await client.signInWithPassword({ apiId: Number(S.apiId), apiHash: S.apiHash }, { password: (h) => cloudPassword(h, client), onError: async (er) => /AUTH_USER_CANCEL|VG_RECOVERED/.test(String(er.message)) }); done = phone; } catch { /* */ } }
            break; // на этом номере чужой облачный пароль — пробую другой номер
          }
          break;
        }
      }
    }
    if (!done) {
      const off = /PHONE_CODE_INVALID/.test(lastErr);
      const r = await modal("🧪 Тестовый вход не получился", off
        ? "Telegram отключил бесплатные тестовые номера 99966… — теперь на тестовых серверах любой код отклоняется (PHONE_CODE_INVALID). Это изменение на стороне Telegram, у всех приложений так же.\n\nЧто можно вместо этого:\n• «📡 Рядом» — переписка между своими устройствами без Telegram;\n• второй настоящий аккаунт (своя вторая SIM или номер родственника);\n• вход как бот (☰ на экране входа → «🤖 Войти как бот») — для проверки ботов.\n\nЕсли Telegram вернёт тестовые номера — эта кнопка снова заработает."
        : "Telegram ответил: " + (lastErr || "нет ответа"), [["↩️ Обычный Telegram", "real"], ["🔄 Попробовать ещё", "retry"]], { sticky: true });
      if (r === "real") return setTestEnv(false);
      location.hash = "test"; return location.reload();
    }
    const phone = done;
    S.testPhone = phone; S.testPhones = [...new Set([phone, ...(S.testPhones || [])])].slice(0, 20);
    const nmS = nm ? nm.join(" ") : "Тест " + phone.slice(-4); delete S.testName;
    S.testAccounts = [{ phone, name: nmS, session: "" }, ...(S.testAccounts || []).filter((x) => x.phone !== phone)].slice(0, 20);
  } else if (mode === "bot") {
    history.replaceState(null, "", location.pathname);
    ["#qr", "#byphone", "#bybot"].forEach((x) => $(x)?.classList.add("hidden"));
    await client.start({
      botAuthToken: async () => {
        const t = ((await ask("Вход как бот", "Токен бота из @BotFather.\nВыглядит так: 123456789:AAH…\nНикому его не показывай.", { password: true })) || "").trim();
        if (!/^\d{5,15}:[\w-]{30,}$/.test(t)) { await info("Не похоже на токен", "Токен выглядит как 123456789:AAH… — скопируй его целиком из @BotFather."); location.reload(); }
        return t;
      },
      onError: async () => true, // понятное объяснение покажет общий обработчик ниже (loginErrText)
    });
  } else if (mode === "phone") {
    history.replaceState(null, "", location.pathname);
    $("#qr").classList.add("hidden"); $("#byphone").classList.add("hidden"); $("#bysignup").classList.add("hidden");
    const lm = $("#lgmode"); lm.classList.remove("hidden");
    lm.innerHTML = signupFlow ? "📝<span><b>Регистрация нового аккаунта</b><small>Номер → код из SMS → имя</small></span>" : "📱<span><b>Вход по номеру телефона</b><small>Номер → код</small></span>";
    const stepOf = (n) => (signupFlow ? { step: `Шаг ${n} из 3` } : {});
    await phoneLogin(signupFlow, stepOf); // свой вход: понимает ВСЕ способы, которыми Telegram сейчас шлёт код
  } else {
    await client.signInUserWithQrCode({ apiId: Number(S.apiId), apiHash: S.apiHash }, {
      qrCode: async (code) => {
        const link = "tg://login?token=" + b64url(code.token); await drawQR($("#qr"), link);
        // Telegram на этом же устройстве: камера не нужна — открываю ссылку входа прямо в Telegram
        window.__vgLoginLink = link; // для мастера регистрации: «Я создал аккаунт — войти»
        if (sessionStorage.getItem("vgShowGuide")) { sessionStorage.removeItem("vgShowGuide"); setTimeout(signupGuide, 300); }
        const sb = $("#bysame"); if (sb) { sb.classList.remove("hidden"); sb.onclick = () => { location.href = link; }; }
        qrQuickCheck();
      },
      password: (hint) => cloudPassword(hint, client),
      onError: async (e) => { const s = String(e.message || e); if (/VG_RECOVERED|AUTH_USER_CANCEL/.test(s)) return true; await info("Ошибка входа", pwErrText(s)); return !/PASSWORD_HASH_INVALID/.test(s); },
    });
  }
  } catch (e) {
    // пароль восстановлен через почту — Telegram уже впустил, хоть процедура входа и прервалась
    if (!(pwRecovered && (await client.checkAuthorization().catch(() => false)))) throw e;
    await info("✅ Вход выполнен", "Облачный пароль снят через почту восстановления.\nПоставь новый: Telegram → Настройки → Конфиденциальность → Облачный пароль.");
  }
  S.session = client.session.save(); sessionStorage.removeItem("vgSignup");
  if (S.testEnv && S.testPhone) { const ta = (S.testAccounts || []).find((x) => x.phone === S.testPhone); if (ta) ta.session = S.session; }
  save();
  L.classList.add("hidden");
  if (!isBot && !S.testEnv) setTimeout(async () => { if (await modal("🔑 На будущее", "Вход выполнен! Сделать резервный ключ входа? Тогда в следующий раз (новый iPad, переустановка) войдёшь за 10 секунд — без кодов и облачного пароля.", [["Позже", false], ["Сделать ключ", true]])) backupKeyDialog(); }, 2500);
}

// ---------- запуск ----------
async function boot() {
  applyLook();
  try { navigator.storage?.persist?.(); } catch { /* */ } // просим iPad не чистить данные VortexGram
  if ("serviceWorker" in navigator) navigator.serviceWorker.register(ROOT + "sw.js", { scope: ROOT }).catch(() => {});
  if (vaultMeta() || S.pinHash) await lockScreen();
  try {
    if (!S.session || !S.apiId) await loginScreen();
    else {
      if (!navigator.onLine) { try { await loadTG(); } catch { /* */ } return offlineGate("Устройство не в сети."); }
      await loadTG(); client = makeClient();
      const conn = client.connect(), slow = new Promise((r) => setTimeout(() => r("slow"), 15000));
      if ((await Promise.race([conn, slow])) === "slow") { offlineGate("Telegram не отвечает 15 секунд — похоже, интернета нет (Wi-Fi без выхода в сеть?)."); await conn; document.querySelectorAll(".modal").forEach((m) => m.remove()); }
      if (!(await client.checkAuthorization())) { S.session = ""; save(); return location.reload(); }
    }
  } catch (e) {
    console.error(e);
    if (/AUTH_USER_CANCEL/.test(String(e.message || e)) && cancelWhy === "signup") {
      await modal("📝 Регистрация отменена", "Новый аккаунт не создан. Можно начать заново.", [["🔄 На экран входа", true]], { sticky: true });
      return location.reload();
    }
    if (/AUTH_USER_CANCEL/.test(String(e.message || e)) && !S.testEnv) {
      await modal("Вход не завершён", "Telegram просит облачный пароль (двухэтапная проверка).\n\nНе помнишь — в окне пароля нажми «❓ Забыл пароль»: код придёт на почту.\nПароль записан — «📄 Пароль на листочке» и «🔍 Сверить по буквам».", [["🔄 Войти снова", true]], { sticky: true });
      return location.reload();
    }
    if (!S.session) {
      // понятный текст вместо кода ошибки Telegram; «Попробовать снова» возвращает к тому же способу входа
      const raw = String(e.message || e), f = loginErrText(raw);
      const r = await modal(f.title, f.text + "\n\n(" + raw.slice(0, 120) + ")", [["← Экран входа", "home"], [f.retry || "🔄 Попробовать снова", true]], { sticky: true });
      if (r === true && f.real) { location.hash = "bot"; return setTestEnv(false); }
      if (r === true && f.hash) location.hash = f.hash; else history.replaceState(null, "", location.pathname);
      return location.reload();
    }
    return info("Не получилось подключиться", String(e.message || e) + "\n\nПроверь интернет и обнови страницу.");
  }
  me = await client.getMe();
  isBot = !!me.bot;
  setTimeout(() => outLoad().then(outFlush).catch(() => {}), 3000);
  if (S.testEnv) { const tb = document.createElement("div"); tb.id = "testpill"; tb.textContent = "🧪 ТЕСТ-СЕРВЕР"; tb.onclick = devDialog; document.body.append(tb); }
  setTimeout(() => import("./mesh.js?v=5.54.0").catch(() => {}), 9000); // заранее кладу «Рядом» в кэш — чтобы открылось и без интернета
  if (S.keyFresh) { delete S.keyFresh; save(); setTimeout(async () => { if (await modal("🔑 Новый ключ", "Вход по резервному ключу выполнен. Сделать свежий ключ (на всякий случай — старый мог где-то остаться)?", [["Позже", false], ["Сделать", true]])) backupKeyDialog(); }, 2500); }
  { // учёт аккаунтов (свой, ещё один, боты)
    const id = String(me.id), first = !S.accounts.length;
    const acc = S.accounts.find((a) => a.id === id) || (S.accounts.push({ id, db: first ? "vortexgram" : "vortexgram-" + id }), S.accounts[S.accounts.length - 1]);
    Object.assign(acc, { name: (isBot ? "🤖 " : "") + ([me.firstName, me.lastName].filter(Boolean).join(" ") || me.username || id), user: me.username || "", bot: isBot, session: S.session });
    S.curAcc = id; save();
    await openDB(acc.db);
  }
  if (isBot) { // бот сам себе не пишет в обновлениях — запоминаю то, что он отправил
    for (const fn of ["sendMessage", "sendFile"]) {
      const orig = client[fn].bind(client);
      client[fn] = async (...a) => { const r = await orig(...a); try { for (const m of [].concat(r || [])) await remember(m, chatKeyOf(m)); } catch { /* */ } return r; };
    }
  }
  $("#app").classList.remove("hidden");
  bindUI();
  client.addEventHandler(onNew, new TG.events.NewMessage({}));
  client.addEventHandler(onRaw, new TG.events.Raw({}));
  if (!isBot) { setTimeout(() => checkPasswordReset().catch(() => {}), 8000); setInterval(() => checkPasswordReset().catch(() => {}), 11 * 60e3); }
  if (!isBot) setGhost(S.ghost, true);
  await loadChats();
  clearBadge(); openChatFromHash();
  if (S.push && !S.testEnv) enablePush(false); // каждый запуск: подписка жива и Telegram знает адрес (Safari мог её сменить)
  if (isBot && !chats.size) info("🤖 Ты вошёл как бот", "Боты в Telegram не видят старые чаты и не могут писать первыми.\n\nЧаты появятся здесь, когда кто-то напишет твоему боту (или добавит его в группу). После этого ты сможешь отвечать от его имени.");
  toast(`✅ Вошёл как ${me.firstName || me.username || ""}`);
}

const botPeers = () => JSON.parse(localStorage.getItem("vg-bot-" + me.id) || "{}");
function rememberBotPeer(key, ent) {
  if (!isBot || !ent) return;
  const all = botPeers(), A = ent.className;
  all[key] = { t: ent.title || [ent.firstName, ent.lastName].filter(Boolean).join(" ") || ent.username || "Чат", k: A, id: String(ent.id), h: ent.accessHash != null ? String(ent.accessHash) : "", d: all[key]?.d || 0 };
  localStorage.setItem("vg-bot-" + me.id, JSON.stringify(all));
}
function botEntity(p) {
  const A = TG.Api;
  if (p.k === "User") return new A.InputPeerUser({ userId: p.id, accessHash: p.h || "0" });
  if (p.k === "Channel") return new A.InputPeerChannel({ channelId: p.id, accessHash: p.h || "0" });
  return new A.InputPeerChat({ chatId: p.id });
}
async function loadChats() {
  if (isBot) {
    for (const [key, p] of Object.entries(botPeers())) {
      if (chats.has(key)) continue;
      const recs = await dbChat(key); const last = recs.sort((a, b) => b.date - a.date)[0];
      chats.set(key, { key, title: p.t, entity: botEntity(p), unread: 0, pinned: false, last: last ? last.text || KIND_LABEL[last.kind] || "" : "", lastOut: last?.out, date: last?.date || 0, isUser: p.k === "User" });
    }
    renderChats(); return;
  }
  const dialogs = await client.getDialogs({ limit: 150 });
  for (const d of dialogs) {
    const key = String(d.id);
    const c = chats.get(key) || { key };
    Object.assign(c, { title: d.title || d.name || "Без имени", entity: d.entity, unread: d.unreadCount || 0, pinned: d.pinned,
      last: d.message ? (d.message.message || KIND_LABEL[msgKind(d.message)] || "") : "", lastOut: d.message?.out, date: d.date || d.message?.date || 0, isUser: d.isUser });
    chats.set(key, c);
  }
  renderChats();
  for (const c of chats.values()) { if (c.ava === undefined) { c.ava = null; loadAva(c); await sleep(40); } }
}
async function loadAva(c) {
  if (isBot && c.entity?.className?.startsWith("InputPeer")) return;
  try { const b = await client.downloadProfilePhoto(c.entity, { isBig: false }); if (b && b.length) { c.ava = URL.createObjectURL(new Blob([b], { type: "image/jpeg" })); renderChats(); if (current === c) avaEl($("#cava"), c.title, c.key, c.ava); } } catch { /* нет фото */ }
}

let renderQueued = false;
function renderChats() {
  if (renderQueued) return; renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    { let n = 0; for (const c of chats.values()) if (!S.hidden.includes(c.key)) n += c.unread || 0;
      const t = n ? `(${n > 99 ? "99+" : n}) VortexGram` : "VortexGram"; if (document.title !== t) document.title = t; } // ПК: число на значке в трее
    const q = $("#search").value.trim().toLowerCase();
    const list = [...chats.values()].filter((c) => !S.hidden.includes(c.key) || q === "#скрытые")
      .filter((c) => !q || q === "#скрытые" || c.title.toLowerCase().includes(q))
      .sort((a, b) => (b.pinned - a.pinned) || (b.date - a.date));
    const box = $("#chats"); box.replaceChildren();
    for (const c of list) {
      const d = document.createElement("div"); d.className = "chat" + (current === c ? " active" : "");
      d.dataset.key = c.key;
      d.innerHTML = `<div class="ava"></div><div class="mid"><div class="t">${c.pinned ? "📌 " : ""}${esc(c.title)}</div><div class="l">${c.lastOut ? "Вы: " : ""}${esc(c.last).slice(0, 80)}</div></div>
        <div class="r">${c.date ? fmtTime(c.date) : ""}${c.unread ? `<br><span class="badge">${c.unread}</span>` : ""}</div>`;
      avaEl(d.querySelector(".ava"), c.title, c.key, c.ava);
      d.onclick = () => openChat(c);
      onHold(d, (x, y) => popMenu(x, y, [
        [S.hidden.includes(c.key) ? "👁 Показать чат" : "🙈 Скрыть чат", () => { S.hidden = S.hidden.includes(c.key) ? S.hidden.filter((k) => k !== c.key) : [...S.hidden, c.key]; save(); renderChats(); toast("Скрытые чаты: напиши #скрытые в поиске"); }],
        ["✔ Прочитать (даже в режиме призрака)", () => markRead(c, true)],
      ]));
      box.append(d);
    }
  });
}

// ---------- чат ----------
async function openChat(c) {
  current = c; replyTo = null; editId = null; $("#replybar").classList.add("hidden");
  document.body.classList.add("inchat");
  ["#chathead", "#msgs", "#inputbar"].forEach((s) => $(s).classList.remove("hidden")); $("#emptychat").classList.add("hidden");
  $("#ctitle").textContent = c.title; $("#csub").textContent = "загрузка…"; avaEl($("#cava"), c.title, c.key, c.ava);
  renderChats();
  $("#msgs").innerHTML = "";
  let list = [];
  if (!isBot) { try { list = await client.getMessages(c.entity, { limit: 60 }); } catch (e) { $("#csub").textContent = isNetErr(e) ? "🟡 нет связи" : "ошибка: " + e.message; renderPending(c); return; } }
  if (current !== c) return;
  for (const m of list) await remember(m, c.key);
  await renderMessages(c, list);
  renderPending(c);
  $("#csub").textContent = isBot ? "🤖 ты пишешь от имени бота" : c.isUser ? (S.ghost ? "👻 ты невидимка" : "") : "";
  if (!S.noRead && !S.ghost) markRead(c);
}
async function markRead(c, force = false) {
  if (isBot) return;
  if (!force && (S.noRead || S.ghost)) return;
  try { await client.markAsRead(c.entity); c.unread = 0; renderChats(); if (force) toast("Прочитано"); } catch { /* ignore */ }
}

async function renderMessages(c, list) {
  const server = list.filter((m) => m.className === "Message").map((m) => ({ m, id: m.id, date: m.date }));
  // служебные: «начал голосовой чат», «приглашает в голосовой чат» — с кнопкой «Присоединиться», как в Telegram
  const svc = list.filter((m) => m.className === "MessageService" && /GroupCall/.test(m.action?.className || "")).map((m) => ({ s: m, id: m.id, date: m.date }));
  const ids = new Set(server.map((x) => x.id));
  let extra = [];
  if (isBot) extra = (await dbChat(c.key)).slice(-200).map((r) => ({ r: { ...r, deleted: 0 }, id: r.id, date: r.date, rr: r }));
  else if (S.saveDeleted) extra = (await dbChat(c.key)).filter((r) => r.deleted && !ids.has(r.id) && server.length && r.date >= server[server.length - 1].date).map((r) => ({ r, id: r.id, date: r.date }));
  const hid = new Set((S.hiddenMsgs || {})[c.key] || []);
  const all = [...server, ...extra, ...svc].filter((x) => !hid.has(x.id)).sort((a, b) => a.date - b.date || a.id - b.id);
  const box = $("#msgs"); box.replaceChildren();
  let lastDay = "";
  for (const it of all) {
    const dl = dayLabel(it.date); if (dl !== lastDay) { lastDay = dl; const d = document.createElement("div"); d.className = "day"; d.innerHTML = `<span>${esc(dl)}</span>`; box.append(d); }
    if (it.s) { box.append(await callSvc(c, it.s, it === all.filter((x) => x.s).pop())); continue; }
    box.append(await bubble(c, it.m, it.r || (it.m ? await dbGet(storeKey(it.m)) : null)));
  }
  box.scrollTop = box.scrollHeight;
}

async function callSvc(c, m, latest) {
  const a = m.action, who = m.out ? "Ты" : (await senderName(m)) || "Кто-то", el = document.createElement("div"); el.className = "day svc";
  let t = "", join = false;
  if (a.className === "MessageActionInviteToGroupCall") {
    const me1 = (a.users || []).some((u) => String(u) === String(me?.id));
    t = `🎙 ${who} ${m.out ? "пригласил(а)" : "приглашает"} ${me1 ? "тебя" : plural((a.users || []).length, "человека", "человек", "человек")} в голосовой чат`; join = latest;
  } else if (a.className === "MessageActionGroupCall") t = a.duration ? `🎙 Голосовой чат закончился (${fmtDur(a.duration)})` : (join = latest, `🎙 ${who} ${m.out ? "начал(а)" : "начинает"} голосовой чат`);
  else if (a.className === "MessageActionGroupCallScheduled") t = `🗓 Голосовой чат запланирован на ${new Date(a.scheduleDate * 1000).toLocaleString("ru", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}`;
  else t = "🎙 Голосовой чат";
  el.innerHTML = `<span>${esc(t)}</span>` + (join ? `<br><button class="svcjoin">🎙 Присоединиться</button>` : "");
  el.querySelector(".svcjoin")?.addEventListener("click", () => voiceChat(c));
  return el;
}
async function bubble(c, m, rec) {
  const out = m ? m.out : rec.out, text = m ? m.message || "" : rec.text, date = m ? m.date : rec.date, kind = m ? msgKind(m) : rec.kind;
  const row = document.createElement("div"); row.className = "row" + (out ? " out" : ""); row.dataset.id = m ? m.id : rec.id;
  const b = document.createElement("div"); b.className = "bub" + (rec?.deleted ? " deleted" : "");
  let html = "";
  if (!out && !c.isUser) html += `<div class="from"${m?.senderId ? ' role="button" tabindex="0" data-prof' : ""}>${esc(m ? await senderName(m) : rec.from)}</div>`;
  if (m?.replyTo?.replyToMsgId) { const q = await dbGet(m.peerId?.className === "PeerChannel" ? `c:${m.peerId.channelId}:${m.replyTo.replyToMsgId}` : `p:${m.replyTo.replyToMsgId}`); html += `<div class="quote">${esc(q ? (q.text || KIND_LABEL[q.kind] || "") : "ответ на сообщение").slice(0, 90)}</div>`; }
  for (const e of rec?.edits || []) html += `<div class="was">было: ${esc(e)}</div>`;
  const rich = m && RICH.has(kind);
  const vp = m && kind === "voice";
  if (vp) html += voiceHtml(m);
  else if (kind && kind !== "webpage" && !rich) html += `<div class="media" data-kind="${kind}"><span>${KIND_LABEL[kind] || ""}${rec?.fname || (m && fileName(m)) ? " " + esc(rec?.fname || fileName(m)) : ""}</span>${m ? `<button data-dl>${kind === "voice" || kind === "audio" ? "▶" : "Открыть"}</button>` : ""}</div>`;
  if (rich) html += `<div class="media rich" data-kind="${kind}"></div>`;
  if (text) html += `<div class="txt">${linkify(text)}</div>`;
  if (m && kind === "webpage") html += webCard(m.media.webpage);
  if (!out && SUSPICIOUS.test(text)) html += `<div style="color:var(--red);font-size:.8em">⚠ Похоже на мошенничество — не переходи по ссылкам и не давай коды!</div>`;
  const rx = (m?.reactions?.results || []).filter((r) => r.reaction?.emoticon).map((r) => `<span class="rx${r.chosenOrder != null ? " my" : ""}">${esc(r.reaction.emoticon)}${r.count > 1 ? " " + r.count : ""}</span>`).join("");
  if (rx) html += `<div class="rxs">${rx}</div>`;
  html += `<div class="meta">${m?.pinned ? "📌 · " : ""}${rec?.deleted ? "🗑 удалено · " : ""}${rec?.edits?.length || m?.editDate ? "изменено · " : ""}${fmtTime(date)}</div>`;
  b.innerHTML = html;
  const dl = b.querySelector("[data-dl]");
  if (dl) dl.onclick = () => openMedia(m, kind, b, dl);
  if (vp) bindVoice(c, m, b);
  if (rich) { if (kind === "sticker" || (kind === "dice" && !text)) { b.classList.add("stk"); row.classList.add("stkrow"); } renderRich(c, m, kind, b.querySelector(".media.rich"), b).catch((e) => console.warn("media", e)); }
  onHold(b, (x, y) => msgMenu(x, y, c, m, text, rec));
  swipeReply(row, b, m, text, !!m && !isBot && !rec?.deleted);
  const pf = b.querySelector("[data-prof]");
  if (pf) pf.onclick = (e) => { e.stopPropagation(); (async () => profileOpen(m.sender || (await m.getSender())))().catch((er) => toast("Не получилось открыть профиль: " + er.message)); };
  row.append(b); return row;
}

const mediaCache = new Map();
// ---------- 🎤 голосовые как в Telegram: волна, прогресс, скорость, «прослушано» ----------
// Волна — из самого сообщения (Telegram хранит её в 5-битном виде); точка — ещё не прослушано.
// Своё голосовое: «🎧 прослушано» / «не прослушано» — меняется сразу, когда собеседник послушал.
function voiceAttr(m) { return (m.media?.document?.attributes || []).find((x) => x.className === "DocumentAttributeAudio") || {}; }
function decodeWave(w) {
  const b = w ? Uint8Array.from(w) : new Uint8Array(0), n = Math.floor(b.length * 8 / 5), out = [];
  for (let i = 0; i < n; i++) { const bit = i * 5, k = bit >> 3, s = bit & 7; out.push((((b[k] | ((b[k + 1] || 0) << 8)) >> s) & 31) / 31); }
  return out;
}
function waveBars(m, count = 40) {
  let w = decodeWave(voiceAttr(m).waveform);
  if (!w.length) { let x = Number(m.id) || 1; w = Array.from({ length: count }, () => ((x = (x * 16807) % 2147483647) % 1000) / 1000 * 0.6 + 0.15); }
  const out = []; for (let i = 0; i < count; i++) { const a = Math.floor(i * w.length / count), z = Math.max(a + 1, Math.floor((i + 1) * w.length / count)); out.push(Math.max(...w.slice(a, z))); }
  return out;
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
function voiceHtml(m) {
  const dur = voiceAttr(m).duration || 0, unread = !!m.mediaUnread;
  return `<div class="vplay${unread ? " unread" : ""}"><button class="vpb" aria-label="Слушать">▶</button>
    <div class="vpw"><div class="vwave">${waveBars(m).map((h) => `<i style="height:${Math.round(12 + h * 88)}%"></i>`).join("")}</div>
    <div class="vpi"><span class="vtime">${mmss(dur)}</span>${unread && !m.out ? '<span class="vdot"></span>' : ""}<button class="vspd">${(S.voiceSpeed || 1)}×</button>
    ${m.out ? `<span class="vheard">${unread ? "🎧 не прослушано" : "🎧✓✓ прослушано"}</span>` : ""}</div></div></div>`;
}
let LIVE_VOICE = null;
function voiceHost() { let h = document.querySelector("#voicehost"); if (!h) { h = document.createElement("div"); h.id = "voicehost"; h.style.display = "none"; document.body.append(h); } return h; }
function bindVoice(c, m, b) {
  const box = b.querySelector(".vplay"), btn = box.querySelector(".vpb"), bars = [...box.querySelectorAll(".vwave i")], time = box.querySelector(".vtime"), spd = box.querySelector(".vspd");
  const dur = voiceAttr(m).duration || 0, vkey = storeKey(m);
  let au = null, loading = null;
  const ui = { btn, box, b, paint: () => paint() };
  const paint = () => { const d = au?.duration && isFinite(au.duration) ? au.duration : dur, f = d ? (au?.currentTime || 0) / d : 0; bars.forEach((x, i) => x.classList.toggle("on", i / bars.length < f)); time.textContent = au && (au.currentTime > 0 || !au.paused) ? mmss(au.currentTime) : mmss(d); };
  const load = () => loading || (loading = (async () => {
    let url = mediaCache.get(storeKey(m));
    if (!url) { btn.textContent = "…"; const buf = await client.downloadMedia(m, {}); url = URL.createObjectURL(new Blob([buf], { type: m.media?.document?.mimeType || "audio/ogg" })); mediaCache.set(storeKey(m), url); }
    au = document.createElement("audio"); au.src = url; au.preload = "auto"; au.style.display = "none"; voiceHost().append(au); au._ui = ui; au._key = vkey;
    au.playbackRate = S.voiceSpeed || 1;
    au.addEventListener("play", () => { const u = au._ui; u.btn.textContent = "❚❚"; u.box.classList.add("playing"); LIVE_VOICE = au; listened(); });
    au.addEventListener("pause", () => { const u = au._ui; u.btn.textContent = "▶"; u.box.classList.remove("playing"); });
    au.addEventListener("timeupdate", () => au._ui.paint());
    au.addEventListener("ended", () => { au.currentTime = 0; au._ui.paint(); if (LIVE_VOICE === au) LIVE_VOICE = null; playNextVoice(au._ui.b); });
    return au;
  })().catch((e) => { btn.textContent = "▶"; loading = null; toast("Не загрузилось: " + e.message); throw e; }));
  const listened = () => {
    if (!m.mediaUnread || m.out) return;
    m.mediaUnread = false; box.classList.remove("unread"); box.querySelector(".vdot")?.remove();
    if (S.noListenMark || S.ghost || isBot) return; // в настройках можно не сообщать «прослушано»
    const ch = m.peerId?.className === "PeerChannel";
    try { client.invoke(ch ? new TG.Api.channels.ReadMessageContents({ channel: c.entity, id: [m.id] }) : new TG.Api.messages.ReadMessageContents({ id: [m.id] })).catch(() => {}); } catch { /* */ }
  };
  if (LIVE_VOICE && LIVE_VOICE._key === vkey) { // это голосовое уже играет — подхватываю его в новый пузырь
    au = LIVE_VOICE; au._ui = ui; loading = Promise.resolve(au);
    if (!au.paused) { btn.textContent = "❚❚"; box.classList.add("playing"); } paint();
    if (m.mediaUnread && !m.out) listened();
  }
  btn.onclick = async () => { const a = await load(); if (a.paused) a.play().catch(() => {}); else a.pause(); };
  box.querySelector(".vwave").onclick = async (e) => {
    const r = e.currentTarget.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), a = await load();
    const go = () => { a.currentTime = f * (isFinite(a.duration) ? a.duration : dur); paint(); if (a.paused) a.play().catch(() => {}); };
    if (a.readyState >= 1) go(); else a.addEventListener("loadedmetadata", go, { once: true });
  };
  spd.onclick = () => { const v = { 1: 1.5, 1.5: 2, 2: 1 }[S.voiceSpeed || 1] || 1; S.voiceSpeed = v; save(); document.querySelectorAll(".vspd").forEach((x) => (x.textContent = v + "×")); document.querySelectorAll(".vplay audio").forEach((x) => (x.playbackRate = v)); };
  box._play = async () => (await load()).play().catch(() => {});
}
// как в Telegram: дослушал — сразу играет следующее непрослушанное голосовое ниже
function playNextVoice(b) {
  const all = [...document.querySelectorAll("#msgs .vplay")], i = all.indexOf(b.querySelector(".vplay"));
  const next = all.slice(i + 1).find((x) => x.classList.contains("unread") && !x.closest(".row.out"));
  next?._play?.();
}
// собеседник прослушал моё голосовое — обновляю отметку
function markHeard(ids) {
  for (const id of ids) { const v = document.querySelector(`#msgs .row.out[data-id="${id}"] .vplay`); if (!v) continue; v.classList.remove("unread"); const h = v.querySelector(".vheard"); if (h) h.textContent = "🎧✓✓ прослушано"; }
}
async function openMedia(m, kind, b, btn, auto = false) {
  try {
    if (btn) btn.textContent = "…";
    let url = mediaCache.get(storeKey(m));
    if (!url) {
      const size = Number(m.media?.document?.size ?? 0);
      if (auto && size > 3e6) { if (btn) btn.textContent = "Открыть"; return; }
      const buf = await client.downloadMedia(m, {});
      const mime = kind === "photo" ? "image/jpeg" : m.media?.document?.mimeType || "application/octet-stream";
      url = URL.createObjectURL(new Blob([buf], { type: mime })); mediaCache.set(storeKey(m), url);
    }
    if (kind === "photo") { const img = document.createElement("img"); img.src = url; img.onclick = () => window.open(url); b.querySelector(".media")?.replaceWith(img); }
    else if (kind === "voice" || kind === "audio") { const a = document.createElement("audio"); a.controls = true; a.src = url; a.style.width = "100%"; b.querySelector(".media")?.replaceWith(a); a.play().catch(() => {}); }
    else if (kind === "video" || kind === "round") { const v = document.createElement("video"); v.controls = true; v.playsInline = true; v.src = url; v.style.maxWidth = "100%"; if (kind === "round") v.style.borderRadius = "50%"; b.querySelector(".media")?.replaceWith(v); }
    else { const a = document.createElement("a"); a.href = url; a.download = fileName(m) || "file"; a.textContent = "💾 Сохранить " + (fileName(m) || "файл"); b.querySelector(".media")?.replaceWith(a); }
  } catch (e) { if (btn) btn.textContent = "Ошибка"; console.error(e); }
}

// ---------- 👤 страничка профиля, как в Telegram: нажми на имя или аватар ----------
function lastSeen(u) {
  const st = u?.status?.className || "";
  if (u?.bot) return "бот"; if (u?.id && String(u.id) === "777000") return "служебные уведомления";
  if (st === "UserStatusOnline") return "в сети";
  if (st === "UserStatusOffline" && u.status.wasOnline) { const d = new Date(u.status.wasOnline * 1000), now = new Date(); const t = d.toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" }); return "был(а) " + (d.toDateString() === now.toDateString() ? "сегодня в " + t : d.toLocaleDateString("ru", { day: "numeric", month: "long" }) + " в " + t); }
  if (st === "UserStatusRecently") return "был(а) недавно"; if (st === "UserStatusLastWeek") return "был(а) на этой неделе"; if (st === "UserStatusLastMonth") return "был(а) в этом месяце";
  return "был(а) давно";
}
const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return n + " " + (m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 10 || h >= 20) ? b : c); };
async function profileOpen(ent) {
  if (!ent) return; if (isBot) return info("👤 Профиль", "В режиме бота профиль недоступен.");
  document.querySelectorAll("#profile").forEach((e) => e.remove());
  const isU = ent.className === "User", isCh = ent.className === "Channel", group = !isU && !(isCh && !ent.megagroup) ? true : false;
  const title = isU ? ([ent.firstName, ent.lastName].filter(Boolean).join(" ") || ent.username || "Без имени") : ent.title || "Без названия";
  const uname = ent.username || ent.usernames?.find((x) => x.active)?.username || "";
  const P = document.createElement("div"); P.id = "profile"; P.setAttribute("role", "dialog"); P.setAttribute("aria-label", "Профиль " + title);
  P.innerHTML = `<div class="pfcard"><div class="pftop"><button class="flat" id="pfback" aria-label="Назад">←</button><span>${isU ? (ent.bot ? "Бот" : "Профиль") : group ? "Группа" : "Канал"}</span><span></span></div>
    <div class="pfhead"><div class="pfava" id="pfava"></div><div class="pfname">${esc(title)}${ent.verified ? " ☑️" : ""}${ent.premium ? " ⭐" : ""}</div><div class="pfst" id="pfst">${isU ? esc(lastSeen(ent)) : "загрузка…"}</div></div>
    <div class="pfacts" id="pfacts"></div><div class="pfrows" id="pfrows"><div class="hint" style="padding:1em">Загружаю…</div></div><div class="pfrows pfbottom" id="pfbot"></div></div>`;
  document.body.append(P);
  const close = () => P.remove();
  P.querySelector("#pfback").onclick = close; P.onclick = (e) => { if (e.target === P) close(); };
  addEventListener("keydown", function k(e) { if (e.key === "Escape") { close(); removeEventListener("keydown", k); } });
  const av = P.querySelector("#pfava"); avaEl(av, title, String(ent.id));
  client.downloadProfilePhoto(ent, { isBig: true }).then((b) => { if (b?.length) { const u = URL.createObjectURL(new Blob([b], { type: "image/jpeg" })); avaEl(av, title, String(ent.id), u); av.onclick = () => window.open(u, "_blank"); } }).catch(() => {});
  const chatOf = () => [...chats.values()].find((x) => x.entity && String(x.entity.id) === String(ent.id)) || { key: String(isU ? ent.id : isCh ? "-100" + ent.id : "-" + ent.id), title, entity: ent, isUser: isU, unread: 0 };
  // полная информация с сервера
  let full = null;
  try {
    if (isU) full = (await client.invoke(new TG.Api.users.GetFullUser({ id: ent }))).fullUser;
    else if (isCh) full = (await client.invoke(new TG.Api.channels.GetFullChannel({ channel: ent }))).fullChat;
    else full = (await client.invoke(new TG.Api.messages.GetFullChat({ chatId: ent.id }))).fullChat;
  } catch { /* нет доступа — покажу то, что есть */ }
  if (!document.body.contains(P)) return;
  const muted = (full?.notifySettings?.muteUntil || 0) > Date.now() / 1000;
  if (!isU) { const n = full?.participantsCount ?? ent.participantsCount ?? full?.participants?.participants?.length; P.querySelector("#pfst").textContent = n != null ? plural(n, group ? "участник" : "подписчик", group ? "участника" : "подписчика", group ? "участников" : "подписчиков") + (full?.onlineCount ? `, ${full.onlineCount} в сети` : "") : ""; }
  // кнопки, как в Telegram
  const acts = [
    ["💬", "Написать", () => { close(); openChat(chats.get(chatOf().key) || chatOf()); }],
    isU && !ent.bot && !ent.self && ["📞", "Звонок", () => { close(); phoneCall(chatOf()); }],
    isU && !ent.bot && !ent.self && ["📹", "Видео", () => { close(); phoneCall(chatOf(), true); }],
    !ent.self && ["🔕", muted ? "Включить звук" : "Без звука", async () => {
      await client.invoke(new TG.Api.account.UpdateNotifySettings({ peer: new TG.Api.InputNotifyPeer({ peer: ent }), settings: new TG.Api.InputPeerNotifySettings({ muteUntil: muted ? 0 : 2147483647 }) }));
      toast(muted ? "🔔 Звук включён" : "🔕 Без звука"); close(); profileOpen(ent); }],
    uname && ["🔗", "Поделиться", () => navigator.clipboard.writeText("https://t.me/" + uname).then(() => toast("Ссылка скопирована"))],
  ].filter(Boolean);
  const A = P.querySelector("#pfacts"); A.innerHTML = acts.map((a, i) => `<button data-a="${i}"><span>${a[0]}</span>${esc(a[1])}</button>`).join("");
  A.querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => Promise.resolve(acts[+b.dataset.a][2]()).catch((e) => toast("Не получилось: " + (e.errorMessage || e.message)))));
  // строки с информацией (нажми — скопируется)
  const bd = full?.birthday; const MON = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const rows = [
    isU && ent.phone && ["📱", "+" + ent.phone, "Телефон"],
    uname && ["👤", "@" + uname, "Имя пользователя"],
    full?.about && ["ℹ️", full.about, isU ? "О себе" : "Описание"],
    bd && ["🎂", bd.day + " " + MON[bd.month - 1] + (bd.year ? " " + bd.year : ""), "День рождения"],
    !isU && !uname && full?.exportedInvite?.link && ["🔗", full.exportedInvite.link, "Ссылка-приглашение"],
    isU && full?.commonChatsCount && ["👥", plural(full.commonChatsCount, "общая группа", "общие группы", "общих групп"), "С тобой"],
    ent.id != null && ["🆔", String(ent.id), "ID"],
  ].filter(Boolean);
  const R = P.querySelector("#pfrows"); // нажатие на строку — копирует
  R.innerHTML = rows.map((r, i) => `<button class="pfrow" data-r="${i}"><span>${r[0]}</span><div><div class="pfv">${esc(r[1])}</div><small>${esc(r[2])}</small></div></button>`).join("");
  R.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => navigator.clipboard.writeText(rows[+b.dataset.r][1]).then(() => toast("Скопировано"))));
  // опасное — отдельно, внизу
  const B = P.querySelector("#pfbot");
  if (isU && !ent.self) {
    const blocked = !!full?.blocked;
    B.innerHTML = `<button class="pfrow danger" id="pfblock"><span>${blocked ? "✅" : "🚫"}</span><div class="pfv">${blocked ? "Разблокировать" : "Заблокировать"}</div></button>`;
    B.querySelector("#pfblock").onclick = async () => {
      if (!blocked && !(await modal("🚫 Заблокировать?", `${title} не сможет писать тебе и звонить.`, [["Отмена", false], ["Заблокировать", true]]))) return;
      try { await client.invoke(blocked ? new TG.Api.contacts.Unblock({ id: ent }) : new TG.Api.contacts.Block({ id: ent })); toast(blocked ? "Разблокирован(а)" : "🚫 Заблокирован(а)"); close(); profileOpen(ent); }
      catch (e) { toast("Не получилось: " + (e.errorMessage || e.message)); }
    };
  } else B.remove();
}
// ↩️ ответ на сообщение (из меню и свайпом): поле ввода сразу видно над клавиатурой
function startReply(m, text) {
  editId = null; replyTo = m.id;
  $("#replytext").textContent = "↩️ Ответ: " + (text || "медиа").slice(0, 60);
  $("#replybar").classList.remove("hidden");
  const i = $("#input"); i.focus({ preventScroll: true });
  vgKbdFit?.(); try { navigator.vibrate?.(10); } catch { /* */ }
}
// свайп сообщения влево (или вправо) — ответить, как в Telegram
function swipeReply(row, b, m, text, live) {
  if (!live) return;
  let x0 = 0, y0 = 0, dx = 0, mode = 0, hit = false, ico = null;
  const reset = () => { b.style.transition = "transform .18s ease"; b.style.transform = ""; if (ico) { ico.style.transition = "opacity .18s"; ico.style.opacity = "0"; const k = ico; setTimeout(() => k.remove(), 200); ico = null; } setTimeout(() => (b.style.transition = ""), 200); };
  row.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0], el = e.target;
    mode = 0; dx = 0; hit = false; x0 = t.clientX; y0 = t.clientY;
    if (x0 < 22 || x0 > innerWidth - 22) mode = -1; // от самого края — это жест системы «Назад»
    if (el.closest?.("input[type=range],audio,video,canvas,[data-touch],.rring,.vplay")) mode = -1; // перемотка голосовых/видео
  }, { passive: true });
  row.addEventListener("touchmove", (e) => {
    if (mode < 0 || e.touches.length !== 1) return;
    const t = e.touches[0], ddx = t.clientX - x0, ddy = t.clientY - y0;
    if (!mode) { if (Math.abs(ddy) > 12 && Math.abs(ddy) > Math.abs(ddx)) { mode = -1; return; } if (Math.abs(ddx) > 14 && Math.abs(ddx) > Math.abs(ddy) * 1.4) { mode = 1; ico = document.createElement("div"); ico.className = "swrep" + (ddx < 0 ? " r" : " l"); ico.textContent = "↩️"; row.append(ico); } else return; }
    if (e.cancelable) e.preventDefault();
    dx = Math.max(-90, Math.min(90, ddx * 0.7));
    b.style.transform = `translateX(${dx}px)`;
    const p = Math.min(1, Math.abs(dx) / 60);
    if (ico) { ico.style.opacity = String(p); ico.style.transform = `translateY(-50%) scale(${0.6 + p * 0.5})`; }
    if (!hit && Math.abs(dx) >= 60) { hit = true; try { navigator.vibrate?.(12); } catch { /* */ } }
    else if (hit && Math.abs(dx) < 60) hit = false;
  }, { passive: false });
  const end = () => { if (mode === 1) { const go = hit; reset(); if (go) startReply(m, text); } mode = 0; };
  row.addEventListener("touchend", end, { passive: true }); row.addEventListener("touchcancel", () => { if (mode === 1) reset(); mode = 0; }, { passive: true });
}
// ---------- меню сообщения как в Telegram: зажать (или правая кнопка мыши) ----------
const QUICK_RX = ["👍", "❤️", "🔥", "😂", "😮", "😢", "🙏", "👎"];
function msgMenu(x, y, c, m, text, rec) {
  document.querySelectorAll(".msheet").forEach((e) => e.remove());
  try { navigator.vibrate?.(12); } catch { /* */ } // лёгкий отклик на Android
  const live = m && !isBot && !rec?.deleted;
  const ch = c.entity?.className === "Channel", uname = c.entity?.username;
  const canEdit = live && m.out && (text || m.media) && !m.fwdFrom && (c.key === "me" || Date.now() / 1000 - m.date < 48 * 3600);
  const items = [
    live && ["↩️", "Ответить", () => startReply(m, text)],
    canEdit && ["✏️", "Изменить", () => { replyTo = null; editId = m.id; $("#replytext").textContent = "✏️ Изменение сообщения"; $("#replybar").classList.remove("hidden"); const i = $("#input"); i.value = text; autosize(); i.focus(); }],
    live && ["📌", m.pinned ? "Открепить" : "Закрепить", () => pinMsg(c, m)],
    text && ["📋", "Копировать", () => navigator.clipboard.writeText(text).then(() => toast("Скопировано"))],
    live && ch && uname && ["🔗", "Копировать ссылку", () => navigator.clipboard.writeText(`https://t.me/${uname}/${m.id}`).then(() => toast("Ссылка скопирована"))],
    live && ["↪️", "Переслать", () => forwardMsg(c, m)],
    live && ["⭐", "В Избранное", () => client.forwardMessages("me", { messages: [m.id], fromPeer: c.entity }).then(() => toast("Сохранено в Избранное"))],
    m && ["🙈", "Скрыть у себя", () => hideMsg(c, m.id)],
    text && ["🔊", "Прочитать вслух", () => speak(text)],
    text && ["🌐", "Перевести (ИИ)", () => aiDo("Переведи на русский язык. Только перевод.", text, "Перевод")],
    text && !m?.out && ["🛡", "Проверить на мошенничество (ИИ)", () => aiDo("Это сообщение мошенническое? Ответь коротко: да/нет/возможно и почему, 2-3 предложения.", text, "Проверка")],
    live && ["🗑", "Удалить", () => deleteMsg(c, m), "danger"],
  ].filter(Boolean);
  const sh = document.createElement("div"); sh.className = "msheet";
  sh.innerHTML = `<div class="mscard" role="menu">${live && !ch || live && c.entity?.megagroup ? `<div class="msrx">${QUICK_RX.map((e) => `<button data-rx="${e}" aria-label="Реакция ${e}">${e}</button>`).join("")}</div>` : ""}
    ${text ? `<div class="msprev">${esc(text.slice(0, 160))}${text.length > 160 ? "…" : ""}</div>` : ""}
    <div class="msitems">${items.map((it, k) => `<button data-k="${k}" class="${it[3] || ""}"><span>${it[0]}</span>${esc(it[1])}</button>`).join("")}</div></div>`;
  const close = () => sh.remove();
  sh.onclick = (e) => { if (e.target === sh) close(); };
  sh.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => { close(); Promise.resolve(items[+b.dataset.k][2]()).catch((e) => toast("Не получилось: " + (e.errorMessage || e.message))); }));
  sh.querySelectorAll("[data-rx]").forEach((b) => (b.onclick = () => { close(); reactMsg(c, m, b.dataset.rx); }));
  document.body.append(sh);
  // на широком экране — рядом с сообщением, на телефоне — по центру снизу (под палец)
  const card = sh.querySelector(".mscard");
  if (innerWidth > 700 && x != null) { const r = card.getBoundingClientRect(); card.style.position = "absolute"; card.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + "px"; card.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + "px"; }
  addEventListener("keydown", function esc1(e) { if (e.key === "Escape") { close(); removeEventListener("keydown", esc1); } });
}
async function reactMsg(c, m, emo) {
  try {
    const my = (m.reactions?.results || []).some((r) => r.chosenOrder != null && r.reaction?.emoticon === emo);
    await client.invoke(new TG.Api.messages.SendReaction({ peer: c.entity, msgId: m.id, reaction: my ? [] : [new TG.Api.ReactionEmoji({ emoticon: emo })] }));
    toast(my ? "Реакция убрана" : emo); openChat(c);
  } catch (e) { toast(/REACTION_INVALID|REACTIONS_TOO_MANY/.test(e.errorMessage || e.message) ? "В этом чате такая реакция запрещена" : "Не получилось: " + (e.errorMessage || e.message)); }
}
async function pinMsg(c, m) {
  if (m.pinned) { await client.unpinMessage(c.entity, m.id); toast("📍 Откреплено"); return openChat(c); }
  const opts = c.isUser && c.key !== "me" ? [["Отмена", null], ["Только у меня", "me"], ["У меня и у собеседника", "all"]] : [["Отмена", null], ["Без уведомления", "quiet"], ["С уведомлением", "notify"]];
  const r = await modal("📌 Закрепить сообщение", c.isUser ? "Закрепить сообщение вверху чата?" : "Закрепить для всех участников?", opts);
  if (!r) return;
  await client.pinMessage(c.entity, m.id, { notify: r === "notify", pmOneSide: r === "me" });
  toast("📌 Закреплено"); openChat(c);
}
async function forwardMsg(c, m) {
  const d = document.createElement("div");
  d.innerHTML = `<input id="fwq" placeholder="🔎 Кому переслать…" autocomplete="off"><label style="display:flex;align-items:center;gap:.6em;margin:.6em 0;text-align:left;cursor:pointer"><input type="checkbox" id="fwanon" style="width:1.3em;height:1.3em;flex:none;margin:0"> Скрыть имя автора</label><div id="fwl" class="fwl"></div>`;
  const all = [...chats.values()].filter((x) => x.entity).sort((a, b) => (b.key === "me") - (a.key === "me") || (b.date || 0) - (a.date || 0));
  let pick = null;
  const draw = () => {
    const q = d.querySelector("#fwq").value.trim().toLowerCase();
    const l = d.querySelector("#fwl"); l.innerHTML = "";
    for (const x of all.filter((x) => !q || (x.title || "").toLowerCase().includes(q)).slice(0, 40)) {
      const b = document.createElement("button"); b.className = "fwi flat"; const a = document.createElement("span"); a.className = "ava"; avaEl(a, x.title, x.key, x.ava);
      b.append(a, document.createTextNode(x.key === "me" ? "⭐ Избранное" : x.title));
      b.onclick = () => { pick = x; d.closest(".modal")?.querySelector(".btns button:last-child")?.click(); };
      l.append(b);
    }
  };
  d.querySelector("#fwq").oninput = draw; draw();
  const ok = await modal("↪️ Переслать", d, [["Отмена", false], ["Переслать", true]]);
  if (!ok || !pick) return;
  await client.forwardMessages(pick.entity, { messages: [m.id], fromPeer: c.entity, dropAuthor: d.querySelector("#fwanon").checked, silent: S.silent });
  toast("↪️ Переслано: " + (pick.key === "me" ? "Избранное" : pick.title));
}
function hideMsg(c, id) {
  const h = (S.hiddenMsgs ||= {}); (h[c.key] ||= []).push(id); if (h[c.key].length > 2000) h[c.key] = h[c.key].slice(-2000); save();
  document.querySelector(`#msgs .row[data-id="${id}"]`)?.remove();
  toast("🙈 Скрыто только у тебя. Вернуть: ⋮ → «Показать скрытые»", 3500);
}
async function deleteMsg(c, m) {
  const priv = c.isUser && c.key !== "me", canAll = priv || m.out || c.entity?.adminRights || c.entity?.creator;
  const ch = c.entity?.className === "Channel";
  const opts = [["Отмена", null]];
  if (!ch) opts.push(["Удалить у меня", "me"]);
  if (canAll) opts.push([priv ? "Удалить у меня и у собеседника" : "Удалить у всех", "all"]);
  if (opts.length === 1) return info("🗑 Удалить", "В этом чате удалять чужие сообщения может только админ. Можно «🙈 Скрыть у себя».");
  const r = await modal("🗑 Удалить сообщение?", "Это действие нельзя отменить.", opts);
  if (!r) return;
  await client.deleteMessages(c.entity, [m.id], { revoke: r === "all" });
  document.querySelector(`#msgs .row[data-id="${m.id}"]`)?.remove(); toast("🗑 Удалено");
}

function speak(t) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = /[a-z]/i.test(t) && !/[а-яіїє]/i.test(t) ? "en-US" : "ru-RU"; speechSynthesis.speak(u); }

// ---------- отправка ----------
async function sendText() {
  const inp = $("#input"), t = inp.value.trim(); if (!t || !current) return;
  if (t.startsWith("/") && (await command(t))) { inp.value = ""; autosize(); return; }
  if (S.geoWarn && P.textLeaks(t) && !(await modal("📍 Осторожно", "В сообщении есть координаты или ссылка на карту — по ним видно место. Точно отправить?", [["Отмена", false], ["Отправить", true]]))) return;
  inp.value = ""; autosize();
  try { HOL?.onText(t); } catch { /* */ } // «С Новым годом!», «люблю» и т.п. — праздничный ответ экрана
  try {
    if (!navigator.onLine) throw new Error("offline");
    if (editId) { const id = editId; editId = null; await client.editMessage(current.entity, { message: id, text: t }); replyTo = null; $("#replybar").classList.add("hidden"); toast("✏️ Изменено"); return openChat(current); }
    await client.sendMessage(current.entity, { message: t, replyTo: replyTo || undefined, silent: S.silent, linkPreview: !S.noPreview });
    replyTo = null; $("#replybar").classList.add("hidden"); openChat(current);
  } catch (e) {
    if (!isNetErr(e)) { toast("Не отправилось: " + e.message); inp.value = t; return; }
    // нет связи — сообщение не теряется: в очередь, уйдёт само, как только появится интернет
    await outboxAdd({ key: current.key, title: current.title, text: t, replyTo: replyTo || 0, silent: !!S.silent, t: Date.now(), env: S.testEnv ? "test" : "prod" });
    replyTo = null; $("#replybar").classList.add("hidden");
    renderPending(current); toast("🟡 Нет связи — сообщение в очереди, уйдёт само", 3500);
  }
}
// ---------- 🟡 очередь сообщений без интернета ----------
// Текст хранится в IndexedDB (зашифрован ключом сейфа, если стоит пароль VortexGram) и отправляется
// по порядку, как только появляется связь: событие «online», возврат в приложение, проверка раз в 15 с.
const isNetErr = (e) => { const s = String(e?.message || e || ""); return !navigator.onLine || (!e?.errorMessage && /offline|network|timeout|timed out|disconnect|not connected|connection|socket|websocket|failed to fetch/i.test(s)); };
let OUTQ = [], outLoaded = false, outBusy = false;
function outDb() { return new Promise((ok, no) => { const q = indexedDB.open("vg-outbox", 1); q.onupgradeneeded = () => q.result.createObjectStore("q", { keyPath: "id" }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); }
async function outTx(mode, fn) { const d = await outDb(); return new Promise((ok, no) => { const t = d.transaction("q", mode), r = fn(t.objectStore("q")); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); }); }
async function outLoad() {
  if (outLoaded) return OUTQ; outLoaded = true;
  const rows = (await outTx("readonly", (s) => s.getAll()).catch(() => [])) || [];
  OUTQ = [];
  for (const r of rows) { try { OUTQ.push(r.enc ? { ...JSON.parse(td.decode(await aesDec(VK, r.enc))), id: r.id } : r); } catch { /* сейф закрыт или чужой ключ */ } }
  OUTQ.sort((x, y) => x.t - y.t); netBar(); return OUTQ;
}
async function outboxAdd(item) {
  await outLoad();
  item.id = "o" + Date.now() + Math.random().toString(36).slice(2, 6);
  const rec = VK ? { id: item.id, enc: await aesEnc(VK, te.encode(JSON.stringify(item))) } : item;
  await outTx("readwrite", (s) => s.put(rec)).catch(() => {});
  OUTQ.push(item); netBar(); setTimeout(outFlush, 1500);
}
async function outDel(id) { OUTQ = OUTQ.filter((x) => x.id !== id); await outTx("readwrite", (s) => s.delete(id)).catch(() => {}); netBar(); }
function renderPending(c) {
  const box = $("#msgs"); if (!box || current !== c) return;
  box.querySelectorAll(".row.pending").forEach((r) => r.remove());
  for (const it of OUTQ.filter((x) => x.key === c.key)) {
    const r = document.createElement("div"); r.className = "row out pending";
    r.innerHTML = `<div class="bub">${esc(it.text).replace(/\n/g, "<br>")}<div class="meta">🕓 в очереди · <button class="flat" data-del="${it.id}" style="font-size:1em;padding:0 .3em">✕</button></div></div>`;
    r.querySelector("[data-del]").onclick = async () => { if (await modal("Очередь", "Удалить это сообщение из очереди? Оно не будет отправлено.", [["Нет", false], ["Удалить", true]])) { await outDel(it.id); renderPending(c); } };
    box.append(r);
  }
  box.scrollTop = box.scrollHeight;
}
async function outFlush() {
  await outLoad();
  if (outBusy || !OUTQ.length || !client || !navigator.onLine) return netBar();
  outBusy = true; let sent = 0;
  try {
    for (const it of [...OUTQ]) {
      if ((it.env || "prod") !== (S.testEnv ? "test" : "prod")) continue; // сообщения тестовой среды — только туда, и наоборот
      const c = chats.get(it.key);
      try {
        const peer = c?.entity || (await client.getInputEntity(/^-?\d+$/.test(it.key) ? Number(it.key) : it.key));
        await client.sendMessage(peer, { message: it.text, replyTo: it.replyTo || undefined, silent: it.silent, linkPreview: !S.noPreview });
        await outDel(it.id); sent++;
      } catch (e) {
        if (isNetErr(e)) break; // связь снова пропала — попробую позже, порядок сохранится
        await outDel(it.id); toast(`Не отправилось в «${it.title}»: ${e.message}`, 6000);
      }
    }
  } finally { outBusy = false; netBar(); }
  if (sent) { toast(`🟢 Связь есть — отправлено из очереди: ${sent}`, 3000); if (current) openChat(current); }
}
function netBar() {
  let b = document.getElementById("netbar");
  if (!b) { b = document.createElement("div"); b.id = "netbar"; document.body.append(b); b.onclick = () => outFlush(); }
  const n = OUTQ.length, off = !navigator.onLine;
  b.className = off || n ? "" : "hidden";
  b.textContent = off ? `🟡 Нет интернета${n ? ` — в очереди: ${n}, уйдут сами` : ""}` : n ? `🕓 Отправляю из очереди: ${n}… (нажми, чтобы повторить)` : "";
}
window.addEventListener("online", () => { netBar(); setTimeout(outFlush, 1200); });
window.addEventListener("offline", netBar);
document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(outFlush, 1500); });
setInterval(() => { if (OUTQ.length) outFlush(); }, 15000);
async function command(t) {
  const [cmd, ...rest] = t.split(" "); const arg = rest.join(" ");
  if (cmd === "/help") { info("Команды", "/sum — ИИ-пересказ чата\n/tr текст — перевести\n/say текст — прочитать вслух\n/ghost — режим призрака вкл/выкл\n/lock — заблокировать\n/burn 30 текст — сообщение удалится через 30 сек"); return true; }
  if (cmd === "/sum") { summarize(); return true; }
  if (cmd === "/tr") { aiDo("Переведи. Если текст русский — на английский, иначе на русский. Только перевод.", arg, "Перевод"); return true; }
  if (cmd === "/say") { speak(arg); return true; }
  if (cmd === "/ghost") { setGhost(!S.ghost); return true; }
  if (cmd === "/lock") { lockNow(); return true; }
  if (cmd === "/burn") {
    const sec = parseInt(rest[0]) || 30, txt = rest.slice(1).join(" "); if (!txt) return true;
    const m = await client.sendMessage(current.entity, { message: txt }); const c = current;
    toast(`🔥 Удалится через ${sec} сек`); setTimeout(() => client.deleteMessages(c.entity, [m.id], { revoke: true }).then(() => current === c && openChat(c)), sec * 1000);
    openChat(c); return true;
  }
  return false;
}
async function tgFile(f) { return new TG.CustomFile(f.name, f.size, "", TG.Buffer.from(await f.arrayBuffer())); }
async function sendFiles(files, { caption = "", forceClean = false } = {}) {
  const c = current, removed = new Set(), clean = S.stripMeta || forceClean;
  let first = true;
  for (let f of files) {
    toast("🧹 Проверяю и отправляю " + f.name + "…", 15000);
    if (clean) { const r = await P.cleanFile(f); if (!r.untouched) { r.leaks.forEach((l) => removed.add(l)); removed.add("name"); } f = r.file; }
    try { await client.sendFile(c.entity, { file: await tgFile(f), caption: first ? caption : "", silent: S.silent, forceDocument: !/^image\/(jpeg|png|webp)$/.test(f.type) }); first = false; }
    catch (e) { toast("Ошибка: " + e.message); }
  }
  if (clean && removed.size) {
    removed.delete("hidden");
    const list = [...removed].map((k) => P.LEAK_LABEL[k]).filter(Boolean);
    toast("🧹 Вырезано перед отправкой: " + (list.length ? list.join(", ") : "скрытые данные"), 6000);
  }
  if (current === c) openChat(c);
}

// ---------- 📋 вставка скопированных фото (скриншоты, картинки) — на всех устройствах ----------
// Вставленные фото ВСЕГДА проходят анти-OSINT: картинка перерисовывается заново, поэтому GPS, модель телефона,
// время съёмки, программа, серийные номера, автор, XMP и имя файла не уходят — даже если анти-OSINT выключен.
function clipFiles(dt) {
  const out = [...(dt?.files || [])];
  if (!out.length) for (const it of dt?.items || []) if (it.kind === "file") { const f = it.getAsFile(); if (f) out.push(f); }
  return out.filter((f) => /^image\//.test(f.type));
}
async function pasteDialog(files) {
  if (!current || !files.length) return;
  const inp = $("#input"), d = document.createElement("div"), urls = files.map((f) => URL.createObjectURL(f));
  d.innerHTML = `<div style="display:flex;gap:.5em;flex-wrap:wrap;max-height:45vh;overflow:auto">${urls.map((u) => `<img src="${u}" style="max-width:${files.length > 1 ? "46%" : "100%"};max-height:40vh;border-radius:12px;object-fit:contain;background:#0003">`).join("")}</div>
    <div class="field"><input id="pcap" placeholder="Подпись (необязательно)" value="${esc(inp.value)}"></div>
    <div class="hint">🧹 Перед отправкой вырезается всё скрытое: GPS, модель телефона, дата и время, программа, серийный номер, автор, XMP и имя файла — фото перерисовывается заново.</div>`;
  const ok = await modal(`📋 Отправить ${files.length > 1 ? files.length + " фото" : "фото"} в «${current.title}»?`, d, [["Отмена", false], ["📤 Отправить", true]]);
  const caption = d.querySelector("#pcap").value.trim();
  urls.forEach((u) => URL.revokeObjectURL(u));
  if (!ok) return;
  if (caption && caption === inp.value.trim()) { inp.value = ""; inp.dispatchEvent(new Event("input")); }
  await sendFiles(files.map((f, i) => (f.name && f.name !== "image.png" ? f : new File([f], `photo${i + 1}.${(f.type.split("/")[1] || "png").replace("jpeg", "jpg")}`, { type: f.type }))), { caption, forceClean: true });
}
async function pasteFromClipboard() {
  if (!current) return;
  if (!navigator.clipboard?.read) return toast("Здесь нельзя прочитать буфер — нажми в поле сообщения и выбери «Вставить»");
  try {
    const files = [];
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => /^image\//.test(t)); if (!type) continue;
      const blob = await item.getType(type); files.push(new File([blob], "image." + (type.split("/")[1] || "png"), { type }));
    }
    if (!files.length) return toast("В буфере нет фото — сначала скопируй картинку или скриншот");
    pasteDialog(files);
  } catch (e) { toast(/denied|NotAllowed/i.test(String(e)) ? "Разреши вставку — iPad спросит «Вставить»" : "Не получилось прочитать буфер: " + (e.message || e)); }
}

// ---------- геолокация с маскировкой ----------
function myPosition() {
  return new Promise((ok, bad) => navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => ok([p.coords.latitude, p.coords.longitude]), bad, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 }) : bad(new Error("нет геолокации")));
}
async function locationDialog() {
  if (!current) return;
  const c = current;
  if (!S.geoSecret) { S.geoSecret = crypto.randomUUID(); save(); }
  const opts = [["exact", "📍 Точно (без маскировки)", 0], ["near", "🌫 Примерно — ~1–3 км от тебя", 2], ["district", "🏙 Район — ~3–8 км от тебя", 6],
    ["city", "🗺 Только город — ~8–28 км от тебя", 20], ["fake", "🎭 Другой город или страна", -1], ["custom", "📌 Своя точка (координаты)", -2]];
  const mode0 = S.geoMode || "near", country0 = S.geoCountry || "Польща";
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint">Точка «прилипает» к зоне и сдвигается одинаково для этого чата — поэтому настоящее место не вычислить, даже если отправлять много раз.</div>` +
    opts.map(([k, l]) => `<label class="ck"><input type="radio" name="geo" value="${k}" ${k === mode0 ? "checked" : ""}><span>${l}</span></label>`).join("") +
    `<div class="field" style="display:flex;gap:.5em;flex-wrap:wrap"><select id="gcountry" style="flex:1;min-width:10em">${Object.keys(P.PLACES).map((k) => `<option ${k === country0 ? "selected" : ""}>${k}</option>`).join("")}</select><select id="gcity" style="flex:1;min-width:10em"></select></div>
     <input id="gcustom" placeholder="Например: 48.8584, 2.2945 (можно вставить из Google Maps)">`;
  const radio = (k) => (d.querySelector(`input[value=${k}]`).checked = true);
  const fillCities = () => { const cs = Object.keys(P.PLACES[d.querySelector("#gcountry").value]); d.querySelector("#gcity").innerHTML = cs.map((x) => `<option ${x === S.geoCity ? "selected" : ""}>${x}</option>`).join(""); };
  fillCities();
  d.querySelector("#gcountry").onchange = () => { fillCities(); radio("fake"); };
  d.querySelector("#gcity").onchange = () => radio("fake");
  d.querySelector("#gcity").onfocus = () => radio("fake");
  d.querySelector("#gcountry").onfocus = () => radio("fake");
  d.querySelector("#gcustom").oninput = () => radio("custom");
  if (!(await modal("Отправить геолокацию", d, [["Отмена", null], ["Дальше", true]]))) return;
  const mode = d.querySelector("input[name=geo]:checked").value, km = opts.find((o) => o[0] === mode)[2];
  S.geoMode = mode; S.geoCountry = d.querySelector("#gcountry").value; S.geoCity = d.querySelector("#gcity").value; save();
  let real = null, point, label;
  try {
    if (mode === "custom") { point = P.parseCoords(d.querySelector("#gcustom").value); if (!point) return info("Геолокация", "Не понял координаты. Пример: 48.8584, 2.2945"); label = "своя точка"; }
    else if (mode !== "fake") {
      toast("Определяю место…", 15000);
      real = await myPosition();
      $("#toast").classList.add("hidden");
      point = km ? P.maskStable(real[0], real[1], km, S.geoSecret, c.key) : real;
      label = opts.find((o) => o[0] === mode)[1];
    }
    for (;;) {
      if (mode === "fake") { const pl = P.findPlace(S.geoCity); point = P.pointInCity(pl); label = `${pl.city}, ${pl.country}`; }
      const dist = real ? P.distanceKm(real, point) : null;
      const txt = `Будет отправлено: ${label}\nКоординаты: ${point[0]}, ${point[1]}` + (dist !== null && mode !== "exact" ? `\nОт настоящего места: ~${dist < 1 ? Math.round(dist * 1000) + " м" : dist.toFixed(1) + " км"}` : "");
      const btns = mode === "fake" ? [["Отмена", null], ["🔄 Другая точка", "again"], ["Отправить", true]] : [["Отмена", null], ["Отправить", true]];
      const ans = await modal("Проверка перед отправкой", txt, btns);
      if (ans === "again") continue;
      if (!ans) return;
      break;
    }
    await client.invoke(new TG.Api.messages.SendMedia({ peer: c.entity, message: "", silent: S.silent,
      media: new TG.Api.InputMediaGeoPoint({ geoPoint: new TG.Api.InputGeoPoint({ lat: point[0], long: point[1] }) }) }));
    toast(mode === "exact" ? "📍 Отправлено точное место" : "🎭 Отправлено замаскированное место");
    if (current === c) openChat(c);
  } catch (e) { info("Геолокация", "Не получилось: " + (e.message || e) + "\n\nЕсли iPad не дал доступ: Настройки → Конфиденциальность → Службы геолокации → Safari / VortexGram. Или выбери «Другой город»."); }
}

let typingAt = 0;
function onTyping() {
  autosize();
  if (S.noTyping || S.ghost || !current || Date.now() - typingAt < 5000) return;
  typingAt = Date.now();
  client.invoke(new TG.Api.messages.SetTyping({ peer: current.entity, action: new TG.Api.SendMessageTypingAction() })).catch(() => {});
}
function autosize() { const i = $("#input"); i.style.height = "auto"; i.style.height = Math.min(i.scrollHeight, 200) + "px"; }

// ---------- голосовые с эффектом ----------
let rec = null;
async function toggleRecord() {
  if (!current) return;
  if (rec) return stopRecord(true);
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch { return info("Микрофон", "Разреши доступ к микрофону: Настройки iPad → Safari → Микрофон → Разрешить (или нажми «Разрешить» в окне браузера)."); }
  const mr = new MediaRecorder(stream), chunks = [];
  mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec = { mr, chunks, stream, t0: Date.now(), chat: current }; window.vgMicBusy = true; try { HOL?.tick?.(); } catch { /* */ }
  rec.timer = setInterval(() => { const s = Math.floor((Date.now() - rec.t0) / 1000); $("#rectime").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }, 300);
  mr.start(250);
  $("#input").classList.add("hidden"); $("#recbar").classList.remove("hidden"); $("#recvoice").textContent = "голос: " + S.voicePreset; $("#mic").textContent = "➤"; $("#mic").title = "Отправить голосовое"; document.body.classList.add("recording");
}
async function stopRecord(send) {
  const r = rec; rec = null; clearInterval(r.timer); window.vgMicBusy = false; setTimeout(() => { try { HOL?.tick?.(); } catch { /* */ } }, 50);
  $("#input").classList.remove("hidden"); $("#recbar").classList.add("hidden"); $("#mic").textContent = "🎙"; $("#mic").title = "Голосовое с эффектом"; document.body.classList.remove("recording");
  const done = new Promise((ok) => (r.mr.onstop = ok)); r.mr.stop(); await done; r.stream.getTracks().forEach((t) => t.stop());
  if (!send) return toast("🗑 Голосовое удалено — не отправлено");
  const blob = new Blob(r.chunks, { type: r.mr.mimeType });
  toast("🎭 Накладываю эффект…", 10000);
  try {
    const raw = await V.decodeToMono(blob);
    if (raw.length < V.SR / 2) return toast("Слишком короткое");
    const out = V.processVoice(raw, voiceParams());
    const duration = Math.round(out.length / V.SR);
    let file, voiceNote = true;
    try { file = new File([await V.encodeOggOpus(out)], "voice.ogg", { type: "audio/ogg" }); }
    catch { file = new File([V.encodeWav(out)], "voice.wav", { type: "audio/wav" }); voiceNote = false; }
    const attributes = voiceNote ? [new TG.Api.DocumentAttributeAudio({ voice: true, duration })] : undefined;
    await client.sendFile(r.chat.entity, { file: await tgFile(file), voiceNote, attributes, silent: S.silent });
    toast(voiceNote ? "✅ Голосовое отправлено" : "✅ Отправлено как аудиофайл (браузер не умеет Opus)");
    if (current === r.chat) openChat(r.chat);
  } catch (e) { console.error(e); info("Не отправилось", String(e.message || e)); }
}
function voiceParams(name = S.voicePreset) {
  if (name === "⚙ Свои настройки") return { ...V.DEFAULT, ...S.voiceCustom };
  if (name.startsWith("★ ")) return { ...V.DEFAULT, ...(S.userVoices[name.slice(2)] || {}) };
  return { ...V.DEFAULT, ...(V.PRESETS[name] || {}) };
}

async function voiceDialog() {
  const d = document.createElement("div");
  const names = [...Object.keys(V.PRESETS), ...Object.keys(S.userVoices).map((k) => "★ " + k), "⚙ Свои настройки"];
  d.innerHTML = `<div class="hint">Голосовые из VortexGram (кнопка 🎙) уходят с этим голосом. Звонки в браузере менять нельзя — для звонков используй VortexVoice на Fedora.</div>
    <div class="list" id="vl" style="max-height:30vh;overflow:auto;margin:.6em 0;background:var(--bg);border-radius:12px;padding:.3em"></div>
    <div id="vs"></div>
    <div style="display:flex;gap:.5em;flex-wrap:wrap;margin-top:.6em"><button id="vtest">🎧 Проверить (запись 4 сек)</button><button id="vsave">💾 Сохранить как мой голос</button></div>`;
  const vl = d.querySelector("#vl"), vs = d.querySelector("#vs");
  const SL = [["pitch", "Высота (полутоны)", -12, 12], ["robot", "Робот", 0, 100], ["ring", "Металл", 0, 100], ["dist", "Хрип", 0, 100], ["echo", "Эхо", 0, 100], ["reverb", "Зал", 0, 100], ["vibrato", "Дрожание", 0, 100], ["wobble", "Покачивание", 0, 100], ["gain", "Громкость", 20, 200]];
  const drawList = () => { vl.replaceChildren(...names.map((n) => { const it = document.createElement("div"); it.className = "it" + (n === S.voicePreset ? " sel" : ""); it.textContent = n; it.onclick = () => { S.voicePreset = n; save(); drawList(); drawSliders(); }; return it; })); };
  const drawSliders = () => {
    const p = voiceParams(); vs.replaceChildren();
    for (const [k, label, lo, hi] of SL) {
      const w = document.createElement("div"); w.className = "field"; w.innerHTML = `<div>${label}: <b>${p[k]}</b></div><input type="range" min="${lo}" max="${hi}" value="${p[k]}">`;
      const r = w.querySelector("input"); r.oninput = () => { w.querySelector("b").textContent = r.value; S.voiceCustom = { ...voiceParams(), [k]: Number(r.value) }; if (S.voicePreset !== "⚙ Свои настройки") { S.voicePreset = "⚙ Свои настройки"; drawList(); } save(); };
      vs.append(w);
    }
    const sel = document.createElement("select"); sel.innerHTML = V.BANDS.map((b) => `<option ${b === p.band ? "selected" : ""}>${b}</option>`).join("");
    sel.onchange = () => { S.voiceCustom = { ...voiceParams(), band: sel.value }; S.voicePreset = "⚙ Свои настройки"; save(); drawList(); };
    const w = document.createElement("div"); w.className = "field"; w.append("Фильтр: ", sel); vs.append(w);
  };
  drawList(); drawSliders();
  d.querySelector("#vtest").onclick = async (ev) => {
    const btn = ev.target; let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return toast("Нет доступа к микрофону"); }
    const mr = new MediaRecorder(stream), ch = []; mr.ondataavailable = (e) => ch.push(e.data); mr.start();
    btn.textContent = "🔴 Говори…"; await sleep(4000);
    const stop = new Promise((ok) => (mr.onstop = ok)); mr.stop(); await stop; stream.getTracks().forEach((t) => t.stop());
    btn.textContent = "🎭 Обработка…";
    const out = V.processVoice(await V.decodeToMono(new Blob(ch, { type: mr.mimeType })), voiceParams());
    const a = new Audio(URL.createObjectURL(V.encodeWav(out))); a.play(); btn.textContent = "🎧 Проверить (запись 4 сек)";
  };
  d.querySelector("#vsave").onclick = async () => { const n = await ask("Мой голос", "Название:"); if (n) { S.userVoices[n] = voiceParams(); S.voicePreset = "★ " + n; names.splice(names.length - 1, 0, "★ " + n); save(); drawList(); toast("Сохранено"); } };
  await modal("🎭 Изменение голоса", d, [["Готово", true]]);
}

// ---------- события ----------
const lastAuto = new Map();
// «Бессмыслица»: набор букв, одна буква, «ыыыы», слова без гласных, «фывапр»/«asdf»
const OK_SHORT = new Set("а и я в с к у о не да нет ну ок ок, ага угу ты мы вы он она то так же ли бы хм ок ok no yes hi yo ну. ок. да. неа ой ай эй ау лол кек хах ха і й є так ні та на по до за от из ку го ща мб пж спс плз хай ыы".split(" "));
const ROWS = ["йцукенгшщзхъ", "фывапролджэ", "ячсмитьбю", "qwertyuiop", "asdfghjkl", "zxcvbnm", "йцукенгшщзхї", "фівапролджє"];
function isGibberish(text) {
  const t = text.toLowerCase().trim(); if (!t || /https?:/.test(t)) return false;
  if (/^[\d\s.,!?+\-*/=)(]+$/.test(t)) return true; // только цифры и знаки
  const words = t.match(/[a-zа-яёіїєґ]+/gi) || []; if (!words.length) return /^[^\w\s]{1,3}$/.test(t) === false && t.length <= 3;
  const bad = (w) => {
    if (OK_SHORT.has(w)) return false;
    if (w.length <= 2) return true;
    if (/(.)\1{3,}/.test(w)) return true;
    if (/ьы|ъы|ьь|ъъ|ьъ|ъь|ыь|йь|йъ|ыы|ьй|^[ьъы]/.test(w)) return true; // невозможные сочетания
    if (w.length >= 13) return true; // одно «слово» из 13+ букв — почти всегда набор букв
    const vow = (w.match(/[аеёиоуыэюяіїєaeiouy]/g) || []).length; if (w.length >= 5 && vow / w.length < 0.2) return true;
    if (w.length >= 4 && !/[аеёиоуыэюяіїєaeiouy]/.test(w)) return true;
    if (/[бвгджзйклмнпрстфхцчшщbcdfghjklmnpqrstvwxz]{5,}/.test(w)) return true;
    for (const row of ROWS) for (let i = 0; i + 4 <= row.length; i++) if (w.includes(row.slice(i, i + 4))) return true;
    return false;
  };
  return words.length <= 4 && words.every(bad);
}
async function onNew(ev) {
  const m = ev.message; if (!m) return;
  const key = chatKeyOf(m);
  await remember(m, key);
  let c = chats.get(key);
  if (isBot && !c) { try { const ent = await client.getEntity(m.peerId); rememberBotPeer(key, ent); c = { key, title: ent.title || [ent.firstName, ent.lastName].filter(Boolean).join(" ") || "Чат", entity: ent, unread: 0, isUser: ent.className === "User" }; chats.set(key, c); } catch { return; } }
  if (!c) { try { const ent = await client.getEntity(m.peerId); c = { key, title: ent.title || [ent.firstName, ent.lastName].filter(Boolean).join(" ") || "Чат", entity: ent, unread: 0, isUser: ent.className === "User" }; chats.set(key, c); loadAva(c); } catch { return; } }
  c.last = m.message || KIND_LABEL[msgKind(m)] || ""; c.lastOut = m.out; c.date = m.date;
  if (!m.out && current !== c) c.unread = (c.unread || 0) + 1;
  renderChats();
  if (current === c) {
    const box = $("#msgs"), near = box.scrollHeight - box.scrollTop - box.clientHeight < 200;
    if (!box.querySelector(`.row[data-id="${m.id}"]`)) { box.append(await bubble(c, m, await dbGet(storeKey(m)))); if (near || m.out) box.scrollTop = box.scrollHeight; }
    if (!m.out && !S.noRead && !S.ghost && !document.hidden) markRead(c);
  }
  if (!m.out) {
    if (S.notifyNew && !S.hidden.includes(key) && !c.muted) {
      if (!document.hidden) playNotif();
      if (!document.hidden && current !== c && S.island !== false) showIsland(c, (c.isUser ? "" : (m.sender?.firstName || m.sender?.title || "") + (m.sender ? ": " : "")) + (m.message || KIND_LABEL[msgKind(m)] || ""));
      if ((document.hidden || (IS_DESKTOP && !document.hasFocus())) && !S.push) notifyOS(c.title, m.message || KIND_LABEL[msgKind(m)] || "", key);
    }
    autoReply(c, m);
  }
}
// автоответ только тем, кого выбрали; «всем» — только если явно так выбрано
function ruleTargets(r, c) {
  if (r.chats?.length) return r.chats.includes(c.key);
  if (r.all) return !r.privateOnly || c.isUser;
  if (r.who) return c.isUser && c.title.trim().toLowerCase() === r.who.trim().toLowerCase();
  return false;
}
async function autoReply(c, m) {
  if (isBot || m.out || !m.message && !m.media) return;
  const text = (m.message || "").toLowerCase();
  for (const r of S.rules) {
    if (!r.on) continue;
    if (!ruleTargets(r, c)) continue;
    if (r.trigger === "#бред") { if (!isGibberish(m.message || "")) continue; }
    else if (r.trigger && !r.trigger.toLowerCase().split("|").some((t) => t.trim() && text.includes(t.trim()))) continue;
    const k = c.key + "|" + r.reply; if (Date.now() - (lastAuto.get(k) || 0) < (r.cooldown ?? 10) * 60000) continue;
    lastAuto.set(k, Date.now());
    await sleep(1500 + Math.random() * 2000);
    await client.sendMessage(c.entity, { message: r.reply, replyTo: m.id }).catch(() => {});
    toast(`🤖 Автоответ → ${c.title}`); break;
  }
}
async function onRaw(u) {
  const A = TG.Api;
  try {
    if (GC && (await onCallRaw(u))) return;
    if (!isBot && u.className === "UpdateNewAuthorization") { newLoginAlert(u); return; }
    if (!isBot && (u.className === "UpdatePhoneCall" || u.className === "UpdatePhoneCallSignalingData")) { await onPhoneUpdate(u); return; }
    if (u?.className === "UpdateReadMessagesContents" || u?.className === "UpdateChannelReadMessagesContents") { markHeard(u.messages || []); return; }
    if (u instanceof A.UpdateDeleteMessages || u instanceof A.UpdateDeleteChannelMessages) {
      const pref = u instanceof A.UpdateDeleteChannelMessages ? `c:${u.channelId}:` : "p:";
      for (const id of u.messages) {
        const r = await dbGet(pref + id); if (!r || r.deleted) continue;
        r.deleted = 1; await dbPut(r);
        const c = chats.get(r.chat);
        if (S.notifyDeleted && !r.out) toast(`🗑 ${c?.title || "Кто-то"} удалил: ${(r.text || KIND_LABEL[r.kind] || "").slice(0, 60)}`, 5000);
        if (current && current.key === r.chat) { const row = $(`#msgs .row[data-id="${id}"] .bub`); if (row) { row.classList.add("deleted"); const meta = row.querySelector(".meta"); if (meta) meta.textContent = "🗑 удалено · " + meta.textContent; } }
      }
    } else if (u instanceof A.UpdateEditMessage || u instanceof A.UpdateEditChannelMessage) {
      const m = u.message; if (!m || m.className !== "Message") return;
      const old = await dbGet(storeKey(m));
      await remember(m);
      if (old && old.text && old.text !== m.message && !m.out && S.notifyDeleted) toast(`✏️ Изменено: было «${old.text.slice(0, 40)}»`, 5000);
      if (current && current.key === chatKeyOf(m)) { const row = $(`#msgs .row[data-id="${m.id}"]`); if (row) row.replaceWith(await bubble(current, m, await dbGet(storeKey(m)))); }
    }
  } catch (e) { console.warn(e); }
}
const IS_DESKTOP = /VortexGramDesktop/.test(navigator.userAgent);
function notifyOS(title, body, chatKey = "") {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const opts = { body: body.slice(0, 120), icon: ROOT + "icon-192.png", badge: ROOT + "icon-192.png", silent: false,
    tag: chatKey ? "chat" + chatKey : undefined, renotify: !!chatKey, data: { chat: chatKey } }; // нажал — откроется этот чат
  if (IS_DESKTOP) { try { const n = new Notification(title, opts); n.onclick = () => { window.focus(); openChatKey(chatKey); }; } catch { /* */ } return; }
  // на iPhone/iPad уведомления показывает только service worker
  navigator.serviceWorker?.ready.then((r) => r.showNotification(title, opts)).catch(() => { try { new Notification(title, opts); } catch { /* */ } });
}

// ---------- звуки уведомлений (внутри приложения) ----------
const NOTIF_SOUNDS = {
  "Стекло": [[1568, 0, 0.09, "sine"], [2093, 0.08, 0.22, "sine"]],
  "Капля": [[1200, 0, 0.06, "sine", 600], [900, 0.07, 0.12, "sine", 450]],
  "Колокольчик": [[1318, 0, 0.5, "triangle"], [1976, 0, 0.35, "sine"], [2637, 0.02, 0.25, "sine"]],
  "Космос": [[523, 0, 0.18, "sawtooth", 1046], [784, 0.12, 0.3, "triangle", 1568]],
  "Аккорд": [[523, 0, 0.35, "triangle"], [659, 0.06, 0.35, "triangle"], [784, 0.12, 0.4, "triangle"]],
  "Пузырь": [[300, 0, 0.12, "sine", 900], [500, 0.13, 0.12, "sine", 1300]],
  "Пинг": [[1760, 0, 0.12, "square"], [1760, 0.16, 0.12, "square"]],
  "Ретро": [[988, 0, 0.08, "square"], [1319, 0.09, 0.08, "square"], [1976, 0.18, 0.14, "square"]],
  "Без звука": [],
};
function playNotif(name = S.notifSound) {
  const notes = NOTIF_SOUNDS[name]; if (!notes?.length) return;
  try {
    const a = toneAC();
    for (const [f, at, dur, type, to] of notes) {
      const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      const v = type === "square" || type === "sawtooth" ? 0.035 : 0.11;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 0.15);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.2);
    }
  } catch { /* */ }
}

// ---------- уведомления, когда приложение закрыто (через серверы Telegram, как в web.telegram.org) ----------
// публичный ключ серверов Telegram для web push (тот же, что у web.telegram.org — tweb .env VITE_PUSH_SERVER_KEY)
const TG_VAPID = "BB3JzmQIBTl8ZdTmLzhkZVnoYxoSvUmCe1CqqF53u2j0WbEFo2m--mOBagroDFdqMeESfz3ue1Z1e5PTIxMYH_g";
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
async function enablePush(fromTap = false) {
  if (isBot) return false;
  if (IS_DESKTOP) { if (fromTap) info("🔔 Уведомления на ПК", "В программе для Fedora уведомления приходят сами, пока VortexGram работает — даже если закрыть окно крестиком (он остаётся значком в верхней панели).\n\nПолностью выйти: правый клик по значку → «Выйти полностью»."); return false; }
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    if (fromTap) info("🔔 Уведомления", isIOS && !isStandalone() ? "На iPad уведомления работают, только если VortexGram открыт с экрана «Домой».\n\nОткрой сайт в Safari → «Поделиться» → «На экран Домой», запусти оттуда и включи снова." : "Этот браузер не умеет получать уведомления, когда сайт закрыт.");
    return false;
  }
  if (Notification.permission !== "granted") {
    if (!fromTap) return false;
    if ((await Notification.requestPermission()) !== "granted") { info("🔔 Уведомления", "Ты запретил уведомления. Разреши их в настройках: Настройки → Уведомления → VortexGram."); return false; }
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    const own = !!(S.pushPub && S.pushKey), VAPID = own ? S.pushPub : TG_VAPID;
    const key = unb64u(VAPID);
    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options?.applicationServerKey && b64u(sub.options.applicationServerKey) !== VAPID) { await sub.unsubscribe(); sub = null; }
    if (!sub && !fromTap && S.push && isIOS) { // iPad сбросил подписку — заново подписаться можно только по нажатию
      setTimeout(async () => { if (await modal("🔔 Уведомления отключились", "Уведомления нужно включить заново (в обновлении исправлена подписка). Нажми «Включить снова» — это одно касание.", [["Позже", null], ["🔔 Включить снова", true]])) enablePush(true); }, 2500);
      return false;
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const j = sub.toJSON();
    if (own) await pushCfgSync(sub); // свой push-сервер: передаю ему подписку iPad (зашифровано, через «Избранное»)
    else {
      const token = JSON.stringify({ endpoint: j.endpoint, keys: { p256dh: j.keys.p256dh, auth: j.keys.auth } });
      await client.invoke(new TG.Api.account.RegisterDevice({ tokenType: 10, token, appSandbox: false, secret: TG.Buffer.alloc(0), otherUids: [], noMuted: true }));
    }
    S.push = true; save();
    if (fromTap) toast("🔔 Уведомления включены — придут, даже когда VortexGram закрыт");
    return true;
  } catch (e) {
    console.warn("push", e);
    if (fromTap) info("🔔 Не получилось включить уведомления", String(e.message || e));
    return false;
  }
}
// ================= 🚀 Свой push-сервер =================
// Telegram не всегда доставляет web push сторонним приложениям на iPad. Поэтому — свой сервер:
// отдельная сессия Telegram слушает новые сообщения (GitHub Actions, бесплатно, круглосуточно)
// и сразу шлёт push на iPad своим VAPID-ключом. Подписка iPad и список скрытых чатов передаются ему
// через «Избранное» сообщением #vgpushcfg, зашифрованным AES-256-GCM (ключ знают только VortexGram и сервер).
const PUSH_REPO = "https://github.com/Oshchepkov23/vortexgram";
// у каждого человека — СВОЙ сервер в СВОЁМ GitHub (копия-fork). Так сессия Telegram никогда не попадает к чужому
// человеку (даже к автору VortexGram): секрет VG_PUSH видит только владелец своего репозитория.
const pushRepo = () => S.pushRepo || PUSH_REPO;
async function pushRepoWizard() {
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint" style="white-space:pre-wrap">Уведомления приходят через бесплатный сервер на GitHub. У каждого он <b>свой</b> — в его собственном GitHub, чтобы доступ к твоему Telegram не был ни у кого, даже у автора VortexGram.

Нет GitHub? Зарегистрируйся бесплатно на github.com (почта + пароль), потом вернись сюда.</div>
    <input id="ghu" placeholder="Твой логин на GitHub" autocomplete="username" autocapitalize="off" spellcheck="false" class="bigin" style="margin-top:.6em" value="${esc((S.pushRepo || "").split("/")[3] || "")}">`;
  if (!(await modal("🚀 Твой GitHub", d, [["Отмена", false], ["Дальше", true]]))) return false;
  const u = d.querySelector("#ghu").value.trim().replace(/^@/, "").replace(/^https?:\/\/github\.com\//i, "").split("/")[0];
  if (!/^[A-Za-z0-9-]{1,39}$/.test(u)) { await info("🚀 GitHub", "Логин GitHub — только латинские буквы, цифры и дефис."); return false; }
  if (u.toLowerCase() === "oshchepkov23") { S.pushRepo = PUSH_REPO; save(); return true; }
  const f = document.createElement("div");
  f.innerHTML = `<div class="hint" style="white-space:pre-wrap">Сделай свою копию сервера (один раз, 1 минута):

1) Нажми «🍴 Сделать копию» → войди в GitHub как <b>${esc(u)}</b> → зелёная кнопка <b>Create fork</b>.
2) В своей копии открой вкладку <b>Actions</b> и нажми зелёную кнопку <b>I understand my workflows, go ahead and enable them</b>.
3) Вернись сюда и нажми «Готово».</div>
    <button id="ghfork" style="margin-top:.6em">🍴 Сделать копию</button> <button id="ghact" class="flat">⚙️ Открыть Actions</button>`;
  f.querySelector("#ghfork").onclick = () => window.open(PUSH_REPO + "/fork", "_blank");
  f.querySelector("#ghact").onclick = () => window.open(`https://github.com/${u}/vortexgram/actions`, "_blank");
  if (!(await modal("🍴 Копия сервера", f, [["Отмена", false], ["Готово", true]]))) return false;
  S.pushRepo = `https://github.com/${u}/vortexgram`; save(); return true;
}
async function pushCfgSync(sub, force = false) {
  if (!S.pushKey || !client || isBot) return;
  const j = sub.toJSON();
  const cfg = { sub: { endpoint: j.endpoint, keys: { p256dh: j.keys.p256dh, auth: j.keys.auth } }, hidden: S.hidden || [], notify: S.notifyNew !== false, guard: { strict: !!S.guardStrict, allowUntil: S.guardAllowUntil || 0 } };
  const sig = b64u(await crypto.subtle.digest("SHA-256", te.encode(JSON.stringify(cfg) + S.pushPub)));
  if (!force && sig === S.pushCfgSig) return;
  const ct = await aesEnc(await importAes(unb64u(S.pushKey)), te.encode(JSON.stringify({ ...cfg, t: Date.now() })));
  const old = await client.getMessages("me", { search: "#vgpushcfg", limit: 10 }).catch(() => []);
  await client.sendMessage("me", { message: "#vgpushcfg 🔔 настройки уведомлений VortexGram (зашифровано, не удаляй)\n" + ct, silent: true, linkPreview: false });
  const ids = [...old].filter((m) => (m.message || "").startsWith("#vgpushcfg")).map((m) => m.id);
  if (ids.length) await client.deleteMessages("me", ids, { revoke: true }).catch(() => {});
  S.pushCfgSig = sig; save();
}
async function pushServerSetup() {
  if (IS_DESKTOP) return info("🚀 Push-сервер", "На компьютере он не нужен: программа сама показывает уведомления, пока работает.");
  if (isBot || !client) return;
  if (S.pushKey && !(await modal("🚀 Push-сервер уже настроен", "Настроить заново? Старый ключ перестанет работать — его нужно будет заменить в GitHub.", [["Нет", false], ["Настроить заново", true]]))) return;
  if (!(await modal("🚀 Свой push-сервер", "Уведомления будут приходить через твой бесплатный сервер на GitHub — надёжно, даже когда iPad заблокирован, параллельно с официальным Telegram.\n\nСейчас:\n1) создам отдельную сессию «VortexGram Push-сервер» (без кодов — подтвержу сам);\n2) дам ключ — его нужно один раз вставить в GitHub (покажу куда).\n\nСессию всегда можно отключить: Настройки Telegram → Устройства.", [["Отмена", false], ["Начать", true]]))) return;
  if (!(await pushRepoWizard())) return;
  toast("Создаю сессию для push-сервера…", 8000);
  const { TelegramClient, sessions, extensions, Api } = TG;
  const opts = { connectionRetries: 5, useWSS: true, deviceModel: "VortexGram Push-сервер", systemVersion: "Linux", appVersion: "1.0", langCode: "ru", systemLangCode: "ru" };
  if (extensions?.PromisedWebSockets) opts.networkSocket = extensions.PromisedWebSockets;
  const c2 = new TelegramClient(new sessions.StringSession(""), Number(S.apiId), S.apiHash, opts);
  let accepted = false, err = null;
  try {
    await c2.connect();
    await c2.signInUserWithQrCode({ apiId: Number(S.apiId), apiHash: S.apiHash }, {
      qrCode: async (code) => { if (accepted) return; try { await client.invoke(new Api.auth.AcceptLoginToken({ token: code.token })); accepted = true; } catch (e) { err = e; } },
      password: async (hint) => (await ask("Облачный пароль", "Новой сессии нужен пароль двухэтапной проверки" + (hint ? ` (подсказка: ${hint})` : "") + ".\nОн остаётся на этом устройстве.", { password: true })) || "",
      onError: async (e) => { err = e; return true; },
    });
  } catch (e) { err = err || e; }
  if (!(await c2.checkAuthorization().catch(() => false))) { try { await c2.disconnect(); } catch { /* */ } return info("🚀 Не получилось", "Telegram не подтвердил вход новой сессии: " + String(err?.message || err || "неизвестная ошибка")); }
  const session = c2.session.save();
  try { await c2.disconnect(); } catch { /* */ }
  // свой VAPID-ключ и ключ шифрования настроек
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const vapidPub = b64u(await crypto.subtle.exportKey("raw", kp.publicKey)), vapidPriv = (await crypto.subtle.exportKey("jwk", kp.privateKey)).d;
  const key = b64u(rnd(32));
  const blob = "VGPUSH1." + b64u(te.encode(JSON.stringify({ apiId: S.apiId, apiHash: S.apiHash, session, vapidPub, vapidPriv, key })));
  S.pushPub = vapidPub; S.pushKey = key; S.pushCfgSig = ""; save();
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint" style="white-space:pre-wrap">Осталось один раз вставить ключ в GitHub (в настройки репозитория VortexGram):

1) Нажми «📋 Скопировать ключ».
2) Нажми «🌐 Открыть GitHub» и войди в аккаунт <b>${esc(pushRepo().split("/")[3])}</b>.
3) В поле <b>Name</b> впиши: <b>VG_PUSH</b>
4) В поле <b>Secret</b> вставь ключ → «Add secret».
5) Открой «▶️ Запустить сервер» → <b>Run workflow</b> → зелёная <b>Run workflow</b> (первый запуск, дальше сам).
6) Вернись сюда и нажми «🔔 Подключить уведомления».

⚠️ Ключ = доступ к твоему Telegram. Никому его не отправляй и никуда, кроме этого поля GitHub, не вставляй.</div>
    <div style="display:flex;gap:.5em;flex-wrap:wrap;margin-top:.6em"><button id="pcopy">📋 Скопировать ключ</button><button id="pgh">🌐 Открыть GitHub</button><button id="prun">▶️ Запустить сервер</button></div>`;
  d.querySelector("#pcopy").onclick = async (e) => { try { await navigator.clipboard.writeText(blob); e.target.textContent = "✅ Скопировано"; } catch { await ask("Ключ", "Выдели и скопируй вручную:", { value: blob, multiline: true }); } };
  d.querySelector("#pgh").onclick = () => window.open(pushRepo() + "/settings/secrets/actions/new", "_blank");
  d.querySelector("#prun").onclick = () => window.open(pushRepo() + "/actions/workflows/push.yml", "_blank");
  await modal("🚀 Push-сервер: последний шаг", d, [["🔔 Подключить уведомления", true]]);
  const ok = await enablePush(true);
  if (ok) info("🚀 Готово", "Сервер запустится в течение 20 минут (GitHub запускает его по расписанию) и дальше работает сам, круглосуточно.\n\nПроверка: ☰ → Настройки → «🧪 Проверить уведомления» — придёт «✅ Push-сервер работает».");
}
async function disablePush() {
  try {
    const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    if (sub) {
      const j = sub.toJSON();
      await client.invoke(new TG.Api.account.UnregisterDevice({ tokenType: 10, token: JSON.stringify({ endpoint: j.endpoint, keys: j.keys }), otherUids: [] })).catch(() => {});
      await sub.unsubscribe();
    }
  } catch { /* */ }
  S.push = false; save(); toast("🔕 Уведомления при закрытом приложении выключены");
}
// приложение открыто — убираю красный счётчик и уже показанные уведомления
async function clearBadge() {
  try { navigator.clearAppBadge?.(); } catch { /* */ }
  try { navigator.serviceWorker?.controller?.postMessage({ type: "clear-badge" }); } catch { /* */ }
  try { const reg = await navigator.serviceWorker?.ready; (await reg.getNotifications()).forEach((n) => n.close()); } catch { /* */ }
}
function openChatFromHash() {
  try { const sv = sessionStorage.getItem("vgIncall"); if (sv && !PC && !GC && !/incall=/.test(location.hash)) { sessionStorage.removeItem("vgIncall"); incallFromPush(JSON.parse(sv)); } } catch { /* */ }
  const ic = location.hash.match(/incall=([^&]+)/); if (ic) { history.replaceState(null, "", location.pathname); return incallFromPush(ic[1]); }
  const m = location.hash.match(/chat=([-\d]+)/); if (!m) return;
  history.replaceState(null, "", location.pathname);
  openChatKey(m[1]);
}
// нажал на уведомление: открыть чат. Если ещё на экране замка или чаты не загрузились — открою сразу после
let pendingChat = "";
function openChatKey(key) {
  if (!key) return;
  const c = chats.get(String(key));
  if (c && $("#lock").classList.contains("hidden")) { pendingChat = ""; openChat(c); } else pendingChat = String(key);
}
setInterval(() => { if (pendingChat && $("#lock").classList.contains("hidden") && chats.get(pendingChat)) openChatKey(pendingChat); }, 700);
navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data?.type === "open-chat") openChatKey(e.data.chat); if (e.data?.type === "incall") incallFromPush(e.data.call); });


// ================= голосовые чаты (с изменением голоса) =================
// Движок звонков — vibecalls из Telegram Web A (GPL-3.0), собран в vendor/calls.js
let VC = null, GC = null; // GC — текущий голосовой чат
const peerIdStr = (p) => p?.className === "PeerUser" ? String(p.userId) : p?.className === "PeerChat" ? "-" + p.chatId : p?.className === "PeerChannel" ? "-100" + p.channelId : "";
function toParticipant(x) {
  const vid = (v) => v ? { endpoint: v.endpoint, isPaused: v.paused, audioSource: v.audioSource, sourceGroups: (v.sourceGroups || []).map((g) => ({ semantics: g.semantics, sources: g.sources })) } : undefined;
  return { isSelf: x.self, isMin: x.min, canSelfUnmute: x.canSelfUnmute, isLeft: x.left, isMuted: x.muted, isMutedByMe: x.mutedByYou, hasJustJoined: x.justJoined,
    isVolumeByAdmin: x.volumeByAdmin, isVersioned: x.versioned, isVideoJoined: x.videoJoined, source: x.source, volume: x.volume, date: new Date(x.date * 1000),
    isUser: x.peer?.className === "PeerUser", id: peerIdStr(x.peer), video: vid(x.video), presentation: vid(x.presentation) };
}
function gcQueue(fn) { GC.q = GC.q.catch(() => {}).then(fn).catch((e) => console.warn("gc", e)); return GC.q; }

// микрофон → эффект голоса → звонок
let realGUM = null, FX = null; // FX — изменение голоса для текущего звонка
function fxStart() {
  FX = { voice: S.voicePreset, raws: [] };
  if (!realGUM) { realGUM = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = (cn) => fxMicStream(cn); }
}
function fxStop() { if (!FX) return; FX.raws.forEach((r) => r.getTracks().forEach((t) => t.stop())); FX.vfx?.stop(); FX.ctx?.close().catch(() => {}); FX = null; }
const PLAIN_VOICE = "Мой голос (без эффекта)";
function fxSet(name) {
  if (!FX) return; FX.voice = name;
  if (FX.node) { FX.node.port.postMessage(voiceParams(name)); return; }
  if (name !== PLAIN_VOICE) remic("включаю эффект голоса"); // микрофон шёл напрямую — переподключаю через эффект
}
// заново взять микрофон (через fxMicStream) прямо во время звонка
async function remic(why) {
  const own = PC || GC; if (!own) return;
  const now = Date.now();
  if (own.remicBusy) return;
  if (own.remicAt && now - own.remicAt < 30000) { callLog("микрофон: переподключение пропущено (было недавно) — " + why); return; }
  if ((own.remics || 0) >= 3) { if (own.remics === 3) { own.remics++; toast("🎙 Микрофон не восстановился сам — выключи и включи микрофон кнопкой", 6000); } return; }
  own.remicAt = now; own.remics = (own.remics || 0) + 1; own.remicBusy = true;
  setTimeout(() => { own.remicBusy = false; }, 4000);
  callLog("микрофон: переподключаю — " + why);
  try {
    if (GC && !GC.muted) { await VC.toggleStream("audio", false); await sleep(150); await VC.toggleStream("audio", true); }
    else if (PC?.connected && !PC.muted) { await VC.toggleStreamP2p("audio", false); await sleep(150); await VC.toggleStreamP2p("audio", true); document.querySelectorAll("audio").forEach((a) => { if (a.srcObject) a.play().catch(() => {}); }); }
  } catch (e) { callLog("микрофон: не переподключился — " + (e?.message || e)); }
}
let VFXmod = null;
function camErr(e) {
  const n = e?.name || "";
  if (n === "NotAllowedError") return "нет разрешения на камеру: Настройки iPad → Safari (или VortexGram) → Камера → Разрешить";
  if (n === "NotReadableError" || n === "AbortError") return "камера занята другим приложением — закрой его и попробуй снова";
  if (n === "NotFoundError") return "камера не найдена";
  if (n === "OverconstrainedError") return "камера не поддерживает нужный режим";
  return String(e?.message || e);
}
async function fxCamera(raw) {
  // камера → ИИ прячет фон → в звонок уходит уже обработанное видео
  try {
    VFXmod = VFXmod || await import("./video-fx.js?v=5.54.0");
    const vf = new VFXmod.VideoFX({ bg: S.videoBg, effect: S.videoFx, mask: S.videoMask });
    const out = await vf.start(new MediaStream(raw.getVideoTracks()));
    const tr = out.getVideoTracks()[0], stop = tr.stop.bind(tr);
    tr.stop = () => { stop(); vf.stop(); if (FX?.vfx === vf) FX.vfx = null; };
    if (FX) { if (FX.vfx && FX.vfx !== vf) FX.vfx.stop(); FX.vfx = vf; }
    return tr;
  } catch (e) {
    console.warn("vfx", e); raw.getTracks().forEach((t) => t.stop()); if (FX) FX.lastErr = "эффекты: " + (e?.message || e); callLog("ошибка видео-эффектов: " + (e?.message || e));
    throw new Error("не удалось включить защиту фона — камера не включена");
  }
}
async function fxMicStream(constraints) {
  if (FX && constraints?.video) constraints = { ...constraints, video: { ...(typeof constraints.video === "object" ? constraints.video : {}), width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } } };
  let raw;
  try { raw = await realGUM(constraints); }
  catch (e) { if (FX) FX.lastErr = (constraints?.video ? "камера: " : "микрофон: ") + camErr(e); callLog("ошибка доступа: " + (FX?.lastErr || e)); throw e; }
  if (!FX) return raw;
  if (constraints?.video && !constraints?.audio) return new MediaStream([await fxCamera(raw)]);
  if (!constraints?.audio) return raw;
  // свой голос без эффекта — микрофон напрямую, без Web Audio: так надёжнее всего (особенно iPad/iPhone)
  if (!FX.voice || FX.voice === PLAIN_VOICE) {
    FX.raws.push(raw); FX.node = null; FX.direct = true; callLog("микрофон: напрямую (без эффекта)");
    const vids = raw.getVideoTracks().length ? [await fxCamera(new MediaStream(raw.getVideoTracks()))] : [];
    return new MediaStream([...raw.getAudioTracks(), ...vids]);
  }
  FX.direct = false;
  try {
    const ctx = FX.ctx || (FX.ctx = new AudioContext({ sampleRate: 48000 }));
    if (!FX.ready) FX.ready = ctx.audioWorklet.addModule("voice-worklet.js?v=5.54.0");
    await FX.ready; await ctx.resume().catch(() => {});
    const src = ctx.createMediaStreamSource(raw), node = new AudioWorkletNode(ctx, "voice-fx"), dst = ctx.createMediaStreamDestination();
    node.port.postMessage(voiceParams(FX.voice)); src.connect(node).connect(dst);
    FX.node = node; FX.raws.push(raw);
    const vids = raw.getVideoTracks().length ? [await fxCamera(new MediaStream(raw.getVideoTracks()))] : [];
    return new MediaStream([...dst.stream.getAudioTracks(), ...vids]);
  } catch (e) { console.warn("fx", e); toast("Смена голоса недоступна в этом браузере — идёт обычный голос"); return raw; }
}
async function loadVC() { if (!VC) VC = await import("../../vendor/calls.js?v=5.54.0"); return VC; }
function pickVoiceDialog(cur) {
  const names = ["Мой голос (без эффекта)", ...Object.keys(V.PRESETS).filter((n) => n !== "Мой голос (без эффекта)"), ...Object.keys(S.userVoices).map((n) => "★ " + n), "⚙ Свои настройки"];
  const d = document.createElement("div"); const sel = document.createElement("select");
  sel.innerHTML = names.map((n) => `<option ${n === cur ? "selected" : ""}>${esc(n)}</option>`).join(""); d.append(sel);
  const h = document.createElement("div"); h.className = "hint"; h.style.marginTop = ".5em"; h.textContent = "Меняется сразу, прямо во время разговора."; d.append(h);
  return modal("🎭 Голос в звонке", d, [["Отмена", null], ["Применить", true]]).then((ok) => ok ? sel.value : null);
}

// ---------- ➕ пригласить в голосовой чат, как в Telegram ----------
// 1) участникам группы — Telegram сам пишет в чат «… приглашает … в голосовой чат» и шлёт им уведомление;
// 2) ссылка-приглашение (для публичных групп/каналов) — скопировать или отправить в личку любому.
const INV_ERR = { USER_ALREADY_INVITED: "уже приглашён", USER_NOT_PARTICIPANT: "не состоит в группе", GROUPCALL_FORBIDDEN: "голосовой чат уже закончился", CHAT_ADMIN_REQUIRED: "нужны права админа", USER_PRIVACY_RESTRICTED: "запретил приглашения настройками приватности" };
const invErr = (e) => { const m = String(e?.errorMessage || e?.message || e); const k = Object.keys(INV_ERR).find((x) => m.includes(x)); return k ? INV_ERR[k] : m; };
async function inviteToCall() {
  if (!GC) return;
  const g = GC, c = g.chat;
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint">Отметь, кого позвать. Telegram сам напишет в группу «приглашает в голосовой чат» и пришлёт им уведомление.</div>
    <input id="ivq" placeholder="🔎 Поиск по имени" autocomplete="off" style="margin:.5em 0">
    <div id="ivl" class="fwl"><div class="hint">Загружаю участников…</div></div>
    <div style="display:flex;gap:.5em;flex-wrap:wrap;margin-top:.7em"><button id="ivlink" class="flat" style="flex:1">🔗 Ссылка-приглашение</button><button id="ivdm" class="flat" style="flex:1">📨 Отправить ссылку в личку</button></div>`;
  const pick = new Set(); let people = [];
  const draw = () => {
    const q = d.querySelector("#ivq").value.trim().toLowerCase(), l = d.querySelector("#ivl"); l.innerHTML = "";
    const inCall = new Set([...g.people.keys()]);
    const list = people.filter((u) => !q || u.n.toLowerCase().includes(q));
    if (!list.length) { l.innerHTML = `<div class="hint">${people.length ? "Никого не нашёл" : "Некого приглашать — все уже здесь или список скрыт админами. Используй ссылку."}</div>`; return; }
    for (const u of list.slice(0, 120)) {
      const here = inCall.has(String(u.e.id));
      const b = document.createElement("label"); b.className = "fwi flat ivi" + (here ? " here" : "");
      const a = document.createElement("span"); a.className = "ava"; avaEl(a, u.n, String(u.e.id));
      const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = pick.has(u); cb.disabled = here; cb.onchange = () => { cb.checked ? pick.add(u) : pick.delete(u); okBtn(); };
      const t = document.createElement("span"); t.className = "ivn"; t.textContent = u.n + (here ? " · уже в чате" : "");
      b.append(cb, a, t); l.append(b);
    }
  };
  const okBtn = () => { const bt = d.closest(".modal")?.querySelector(".btns button:last-child"); if (bt) bt.textContent = pick.size ? `Пригласить (${pick.size})` : "Пригласить"; };
  d.querySelector("#ivq").oninput = draw;
  d.querySelector("#ivlink").onclick = () => callInviteLink(g, false);
  d.querySelector("#ivdm").onclick = () => callInviteLink(g, true);
  const wait = modal("➕ Пригласить в голосовой чат", d, [["Закрыть", false], ["Пригласить", true]]);
  try {
    const ps = await client.getParticipants(c.entity, { limit: 300 });
    people = ps.filter((u) => u.className === "User" && !u.bot && !u.self && !u.deleted).map((u) => ({ e: u, n: [u.firstName, u.lastName].filter(Boolean).join(" ") || (u.username ? "@" + u.username : "Без имени") })).sort((a, b) => a.n.localeCompare(b.n, "ru"));
  } catch (e) { people = []; }
  draw();
  if (!(await wait) || !pick.size) return;
  if (!GC || GC !== g) return toast("Голосовой чат уже закрыт");
  const users = [...pick];
  try {
    for (let i = 0; i < users.length; i += 10) { // Telegram принимает до 10 человек за раз
      const part = users.slice(i, i + 10);
      const ins = await Promise.all(part.map((u) => client.getInputEntity(u.e)));
      await client.invoke(new TG.Api.phone.InviteToGroupCall({ call: g.call, users: ins }));
    }
    toast(`📨 Приглашено: ${users.length === 1 ? users[0].n : plural(users.length, "человек", "человека", "человек")}`, 3500);
  } catch (e) { info("➕ Пригласить", "Не получилось: " + invErr(e)); }
}
async function callInviteLink(g, toDm) {
  let link = "";
  try { link = (await client.invoke(new TG.Api.phone.ExportGroupCallInvite({ call: g.call, canSelfUnmute: true }))).link; }
  catch (e) {
    const u = g.chat.entity?.username;
    if (u) link = "https://t.me/" + u + "?voicechat";
    else return info("🔗 Ссылка", "Для закрытой группы Telegram не даёт ссылку на голосовой чат — пригласи участников галочками выше.\n\n(" + invErr(e) + ")");
  }
  if (!toDm) {
    const r = await modal("🔗 Ссылка на голосовой чат", `${link}\n\nКто откроет ссылку — сразу попадёт в голосовой чат «${g.chat.title}».`, [["Закрыть", null], ["📋 Копировать", "copy"], ...(navigator.share ? [["📤 Поделиться", "share"]] : [])]);
    if (r === "copy") navigator.clipboard.writeText(link).then(() => toast("Ссылка скопирована"));
    if (r === "share") navigator.share({ title: "Голосовой чат", text: `Заходи в голосовой чат «${g.chat.title}»`, url: link }).catch(() => {});
    return;
  }
  // отправить ссылку в личку — выбор из своих чатов
  const d = document.createElement("div");
  d.innerHTML = `<input id="dmq" placeholder="🔎 Кому отправить…" autocomplete="off"><div id="dml" class="fwl" style="margin-top:.5em"></div>`;
  const all = [...chats.values()].filter((x) => x.entity && x.isUser && x.key !== "me").sort((a, b) => (b.date || 0) - (a.date || 0));
  let to = null;
  const draw = () => {
    const q = d.querySelector("#dmq").value.trim().toLowerCase(), l = d.querySelector("#dml"); l.innerHTML = "";
    for (const x of all.filter((x) => !q || (x.title || "").toLowerCase().includes(q)).slice(0, 40)) {
      const b = document.createElement("button"); b.className = "fwi flat"; const a = document.createElement("span"); a.className = "ava"; avaEl(a, x.title, x.key, x.ava);
      b.append(a, document.createTextNode(x.title)); b.onclick = () => { to = x; d.closest(".modal")?.querySelector(".btns button:last-child")?.click(); }; l.append(b);
    }
  };
  d.querySelector("#dmq").oninput = draw; draw();
  if (!(await modal("📨 Отправить приглашение", d, [["Отмена", false], ["Отправить", true]])) || !to) return;
  await client.sendMessage(to.entity, { message: `🎙 Заходи в голосовой чат «${g.chat.title}»:\n${link}` });
  toast("📨 Приглашение отправлено: " + to.title);
}
async function findGroupCall(c) {
  const A = TG.Api, e = c.entity;
  const full = e.className === "Channel" ? await client.invoke(new A.channels.GetFullChannel({ channel: e }))
    : await client.invoke(new A.messages.GetFullChat({ chatId: e.id }));
  const call = full.fullChat.call || null;
  if (!call) return null;
  // звонок в карточке чата может быть уже завершённым — проверяю, живой ли он
  try {
    const g = await client.invoke(new A.phone.GetGroupCall({ call, limit: 1 }));
    if (g?.call?.className === "GroupCallDiscarded") return null;
  } catch (e) { if (/GROUPCALL_INVALID|GROUPCALL_ALREADY_DISCARDED/.test(String(e.errorMessage || e.message))) return null; }
  return call;
}

async function voiceChat(c = current, video = false) {
  if (isBot) return toast("Боты не могут заходить в голосовые чаты");
  if (!c || c.isUser) return info("🎙 Голосовой чат", "Голосовые чаты бывают только в группах и каналах.\n\nЗвонки один на один — следующий этап, пока их нет.");
  if (GC || PC) return toast("Ты уже в звонке — сначала заверши его");
  callAudioPrep();
  const A = TG.Api;
  let call;
  try { call = await findGroupCall(c); } catch (e) { return info("Ошибка", String(e.message || e)); }
  if (!call) {
    if (!(await modal("🎙 Голосовой чат", `В «${c.title}» сейчас нет голосового чата. Начать его? (нужны права админа)`, [["Нет", false], ["Начать", true]]))) return;
    try {
      const r = await client.invoke(new A.phone.CreateGroupCall({ peer: c.entity, randomId: Math.floor(Math.random() * 2 ** 31) }));
      call = (r.updates || []).find((u) => u.className === "UpdateGroupCall")?.call; call = call && new A.InputGroupCall({ id: call.id, accessHash: call.accessHash });
    } catch (e) { return info("Не получилось начать", String(e.message || e)); }
    if (!call) return toast("Не получилось начать голосовой чат");
  }
  try {
    await loadVC(); fxStart();
    const ctx = new AudioContext(); await ctx.resume().catch(() => {});
    const el = document.createElement("audio"); el.autoplay = true; el.playsInline = true; document.body.append(el);
    GC = { log: [], t0: Date.now(), chat: c, call, ctx, el, q: Promise.resolve(), people: new Map(), speaking: {}, muted: true, conn: false, wantCam: video, state: "подключаюсь…" };
    callBar();
    const myId = String(me.id);
    groupAudioTap(ctx);
    let params = await VC.joinGroupCall(myId, ctx, el, onCallUpdate);
    if (!params) throw new Error("браузер не смог подготовить звук");
    GC.ssrc = params.ssrc;
    // сервер голосовых чатов Telegram иногда отвечает 500 / Timeout — пробую ещё раз сам (до 4 попыток)
    let res;
    for (let tryN = 1; ; tryN++) {
      try {
        res = await client.invoke(new A.phone.JoinGroupCall({ call, joinAs: new A.InputPeerSelf(), muted: true, videoStopped: true, params: new A.DataJSON({ data: JSON.stringify(params) }) }));
        break;
      } catch (e) {
        const msg = String(e?.errorMessage || e?.message || e);
        const temp = /GROUPCALL_CREATE_FAILED|Timeout|INTERNAL|-503|500|FLOOD_WAIT_[1-5]\b|RPC_CALL_FAIL/i.test(msg) || e?.code === 500 || e?.code === -503;
        callLog(`вход: ошибка сервера (${msg}), попытка ${tryN}`);
        if (!temp || tryN >= 4 || !GC) throw e;
        GC.state = `сервер Telegram не ответил — пробую ещё раз (${tryN + 1}/4)…`; callBar();
        await new Promise((r) => setTimeout(r, 1500 * tryN));
        if (!GC) return;
        if (tryN >= 2) { // со 2-й неудачи — заново: свежий звонок и новые параметры соединения
          try { const fresh = await findGroupCall(c); if (fresh) { call = fresh; GC.call = call; } } catch {}
          try { VC.leaveGroupCall(); } catch {}
          const p2 = await VC.joinGroupCall(myId, ctx, el, onCallUpdate).catch(() => null);
          if (p2) { params = p2; GC.ssrc = p2.ssrc; callLog("новые параметры соединения, ssrc " + p2.ssrc); }
        }
      }
    }
    for (const u of res.updates || []) await onCallRaw(u);
    await loadCallPeople();
    GC.timer = setInterval(() => loadCallPeople().catch(() => {}), 15000);
  } catch (e) {
    console.error(e); const msg = String(e.message || e); await leaveVoiceChat(true);
    info("Не получилось войти", /GROUPCALL_CREATE_FAILED|Timeout|-503/.test(msg)
      ? "Сервер голосовых чатов Telegram сейчас не отвечает (пробовал 4 раза). Это сбой на стороне Telegram, не VortexGram — попробуй через 1–2 минуты.\n\n" + msg
      : msg + (/GROUPCALL_FORBIDDEN|CHAT_ADMIN/.test(msg) ? "\n\nВ этом чате голосовой чат недоступен." : ""));
  }
}
function onCallUpdate(u) {
  if (!GC) return;
  if (u["@type"] === "updateGroupCallConnectionState" && u.connectionState === "connected") callMediaSession(true);
  if (u["@type"] === "updateGroupCallConnectionState" && u.connectionState === "connected" && GC.muted && !GC.mutedHint) { GC.mutedHint = true; toast("🔇 Ты зашёл с выключенным микрофоном, как в Telegram. Нажми 🎤 «Микрофон», чтобы тебя слышали", 6000); }
  if (u["@type"] === "updateGroupCallConnectionState") { GC.state = { connecting: "подключаюсь…", connected: "в эфире", reconnecting: "переподключаюсь…", disconnected: "отключено" }[u.connectionState] || GC.state; if (u.connectionState) callLog("соединение: " + u.connectionState); if (u.connectionState === "connected" && !GC.conn) { GC.conn = true; keepAwake(true); if (GC.muted) setTimeout(() => GC?.muted && toast("🎙 Ты в голосовом чате с выключенным микрофоном — нажми 🎙, чтобы тебя слышали", 6000), 1200); if (GC.wantCam) setTimeout(() => GC && !GC.cam && toggleGroupCam(), 800); } if (u.connectionState === "connected") { clearTimeout(GC.lostT); GC.lostT = null; } if (u.connectionState === "disconnected" && !GC.lostT) GC.lostT = setTimeout(() => { if (GC && GC.state !== "в эфире") { leaveVoiceChat(true); info("🎙 Связь оборвалась", "Нет связи больше 20 секунд."); } }, 20000); }
  if (u["@type"] === "updateGroupCallStreams" && u.userId) GC.speaking[u.userId] = u.amplitude || 0;
  callBar();
}
async function onCallRaw(u) {
  if (!GC || !u) return false;
  if (u.className === "UpdateGroupCallConnection") {
    if (u.presentation || GC.gotConn) return true; GC.gotConn = true;
    const data = JSON.parse(u.params.data);
    if (data.stream) { await leaveVoiceChat(); info("🎙", "Это прямая трансляция, а не голосовой чат — такое пока не поддерживается."); return true; }
    await gcQueue(async () => { await VC.handleUpdateGroupCallConnection(data, false); if (GC?.people.size) await VC.handleUpdateGroupCallParticipants([...GC.people.values()].map((x) => x.p)); });
    return true;
  }
  if (u.className === "UpdateGroupCallParticipants" && String(u.call.id) === String(GC.call.id)) {
    const list = u.participants.map(toParticipant);
    for (const p of list) { if (p.isLeft) GC.people.delete(p.id); else GC.people.set(p.id, { p, name: GC.people.get(p.id)?.name || "" }); }
    if (GC.gotConn) gcQueue(() => VC.handleUpdateGroupCallParticipants(list));
    nameCallPeople(); callBar();
    return true;
  }
  if (u.className === "UpdateGroupCall" && u.call?.className === "GroupCallDiscarded" && String(u.call.id) === String(GC.call.id)) { await leaveVoiceChat(true); toast("Голосовой чат завершён"); return true; }
  return false;
}
async function loadCallPeople() {
  if (!GC) return;
  const r = await client.invoke(new TG.Api.phone.GetGroupParticipants({ call: GC.call, ids: [], sources: [], offset: "", limit: 100 }));
  const names = new Map();
  for (const x of [...(r.users || []), ...(r.chats || [])]) names.set(x.className === "User" ? String(x.id) : (x.className === "Channel" ? "-100" : "-") + x.id, x.title || [x.firstName, x.lastName].filter(Boolean).join(" ") || x.username || "?");
  const list = r.participants.map(toParticipant);
  GC.people = new Map(list.map((p) => [p.id, { p, name: names.get(p.id) || "" }]));
  if (GC.gotConn) await gcQueue(() => VC.handleUpdateGroupCallParticipants(list));
  callBar();
}
async function nameCallPeople() {
  for (const [id, x] of GC?.people || []) if (!x.name && /^\d+$/.test(id)) { try { const u = await client.getEntity(id); x.name = [u.firstName, u.lastName].filter(Boolean).join(" ") || u.username || "?"; } catch { x.name = "?"; } }
  callBar();
}
async function toggleCallMic() {
  if (!GC?.conn) return toast("Подожди, ещё подключаюсь…");
  const want = GC.muted;
  try {
    await VC.toggleStream("audio", want);
    await client.invoke(new TG.Api.phone.EditGroupCallParticipant({ call: GC.call, participant: new TG.Api.InputPeerSelf(), muted: !want }));
    GC.muted = !want; toast(want ? "🎤 Микрофон включён" + (FX?.voice !== "Мой голос (без эффекта)" ? " · голос: " + FX?.voice : "") : "🔇 Микрофон выключен");
  } catch (e) {
    toast("Микрофон: " + (/RAISE|MUTED|FORBIDDEN/i.test(e.message) ? "админ запретил говорить" : e.message));
  }
  callBar();
}
async function pickVideoFx(tgt) {
  const target = () => (tgt && typeof tgt.set === "function" ? tgt : FX?.vfx); // кружок передаёт свой обработчик; в звонке — FX.vfx
  VFXmod = VFXmod || await import("./video-fx.js?v=5.54.0");
  const d = document.createElement("div");
  const opt = (obj, cur) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === cur ? "selected" : ""}>${v}</option>`).join("");
  d.innerHTML = `<b>Фон</b><div class="hint">ИИ отделяет тебя от комнаты прямо на устройстве — по видео не понять, где ты.</div>
    <select id="vbg">${opt(VFXmod.BACKGROUNDS, S.videoBg)}</select>
    <div style="margin-top:.7em"><b>Эффект</b></div><select id="vfx">${opt(VFXmod.EFFECTS, S.videoFx)}</select>
    <div style="margin-top:.7em"><b>Маска на лицо</b> <span class="hint">(ИИ следит за лицом)</span></div><select id="vmask">${opt(VFXmod.MASKS, S.videoMask)}</select>
    <div class="hint" style="margin-top:.6em">Работает везде, где включается камера: обычные звонки, видео в голосовых чатах и кружки. Во время звонка меняется сразу.</div>`;
  const live = () => { S.videoBg = d.querySelector("#vbg").value; S.videoFx = d.querySelector("#vfx").value; S.videoMask = d.querySelector("#vmask").value; target()?.set(S.videoBg, S.videoFx, S.videoMask); };
  d.querySelector("#vbg").onchange = live; d.querySelector("#vfx").onchange = live; d.querySelector("#vmask").onchange = live;
  const old = [S.videoBg, S.videoFx, S.videoMask];
  if (!(await modal("✨ Видео-эффекты", d, [["Отмена", null], ["Готово", true]]))) { [S.videoBg, S.videoFx, S.videoMask] = old; target()?.set(...old); }
  if (S.videoBg === "none" && old[0] !== "none") toast("⚠️ Защита фона выключена — собеседник видит комнату", 4000);
  save();
}
async function pickCallVoice() {
  const v = await pickVoiceDialog(FX?.voice); if (!v) return;
  fxSet(v); toast("🎭 Голос: " + v); callBar(); phoneBar();
}
async function leaveVoiceChat(quiet = false) {
  if (!GC) return; if (CREC) await callRecStop(); const g = GC; GC = null; lastCallLog = g.log; keepAwake(false); callMediaSession(false);
  clearInterval(g.timer);
  try { VC?.leaveGroupCall(); } catch { /* */ }
  try { await client.invoke(new TG.Api.phone.LeaveGroupCall({ call: g.call, source: g.ssrc || 0 })); } catch { /* */ }
  fxStop(); g.ctx?.close().catch(() => {}); g.el?.remove();
  $("#callbar")?.remove();
  if (!quiet) toast("Ты вышел из голосового чата");
}
const short = (v) => v.length > 18 ? v.slice(0, 17) + "…" : v;
function callBar() {
  let b = $("#callbar");
  if (!GC) { b?.remove(); return; }
  if (!b) {
    b = document.createElement("div"); b.id = "callbar"; document.body.append(b);
    b.innerHTML = `<div class="cb-top"><b></b><span class="cb-st"></span></div><div class="cb-vids"></div><div class="cb-people"></div>
      <div class="cb-btns"><button id="cbmic"></button><button id="cbcam"></button><button id="cbvfx">✨</button><button id="cbvoice"></button><button id="cbrec">⏺ Запись</button><button id="cbinv">➕ Пригласить</button>
      <button id="cbleave" style="background:#c0392b;color:#fff">📞 Выйти</button></div>`;
    b.querySelector("#cbmic").onclick = toggleCallMic; b.querySelector("#cbcam").onclick = toggleGroupCam;
    b.querySelector("#cbvfx").onclick = pickVideoFx; b.querySelector("#cbvoice").onclick = pickCallVoice; b.querySelector("#cbrec").onclick = callRecToggle; b.querySelector("#cbinv").onclick = () => inviteToCall().catch((e) => toast("Не получилось: " + (e.errorMessage || e.message))); b.querySelector("#cbleave").onclick = () => leaveVoiceChat();
  }
  const people = [...GC.people.values()].sort((a, z) => (z.p.isSelf ? 1 : 0) - (a.p.isSelf ? 1 : 0));
  b.querySelector(".cb-top b").textContent = "🎙 " + GC.chat.title;
  b.querySelector(".cb-st").textContent = `${GC.state} · ${people.length} чел.`;
  b.querySelector(".cb-people").innerHTML = people.map(({ p, name }) => { const mu = p.isSelf ? GC.muted : p.isMuted; return `<span class="cb-p ${(GC.speaking[p.id] || 0) > 0.05 && !mu ? "talk" : ""}">${mu ? "🔇" : "🎤"} ${esc(p.isSelf ? "Я" : name || "…")}</span>`; }).join("");
  const mic = b.querySelector("#cbmic"); mic.className = GC.muted ? "" : "main"; mic.textContent = GC.muted ? "🎤 Говорить" : "🔇 Замолчать";
  b.querySelector("#cbcam").textContent = GC.cam ? "🚫 Камера" : "🎥 Камера";
  b.querySelector("#cbvoice").textContent = "🎭 " + short(FX?.voice || "");
  const cr = b.querySelector("#cbrec"); cr.classList.toggle("recon", !!CREC); cr.textContent = CREC ? "⏹ " + fmtDur(Math.round((Date.now() - CREC.t0) / 1000)) : "⏺ Запись";
  // плитки с видео: создаю/убираю, не пересоздавая каждый раз (иначе видео мигает)
  const box = b.querySelector(".cb-vids"), want = new Map();
  for (const { p, name } of people) {
    const st = VC?.getUserStreams?.(p.isSelf ? String(me.id) : p.id), v = p.isSelf && FX?.vfx?.stream?.active ? FX.vfx.stream : st?.video;
    const on = p.isSelf ? GC.cam && v : v && (p.video || p.presentation) && !p.video?.isPaused;
    if (on) want.set(p.isSelf ? "self" : p.id, { v, name: p.isSelf ? "Я" : name || "…" });
  }
  for (const el of [...box.children]) if (!want.has(el.dataset.id)) el.remove();
  for (const [id, { v, name }] of want) {
    let el = box.querySelector(`[data-id="${id}"]`);
    if (!el) { el = document.createElement("div"); el.className = "cb-tile"; el.dataset.id = id; el.innerHTML = `<video autoplay playsinline muted></video><span></span>`; box.append(el); }
    const vid = el.querySelector("video"); if (vid.srcObject !== v) { vid.srcObject = v; vid.play().catch(() => {}); }
    if (id === "self") vid.style.transform = "scaleX(-1)";
    el.querySelector("span").textContent = name;
  }
  b.classList.toggle("has-video", want.size > 0);
  box.dataset.n = Math.min(want.size, 4);
}
async function toggleGroupCam() {
  if (!GC?.conn) return toast("Подожди, ещё подключаюсь…");
  const on = !GC.cam;
  try {
    await VC.toggleStream("video", on); afterCam();
    if (on) {
      // движок звонка глотает ошибки молча — проверяю сам, включилась ли камера
      const tr = VC.getUserStreams(String(me.id))?.video?.getVideoTracks()[0];
      if (!tr || !tr.enabled || tr.readyState !== "live") {
        let why = "движок звонка не смог подключить камеру";
        try { (await realGUM({ video: true })).getTracks().forEach((t) => t.stop()); } catch (err) { why = camErr(err); }
        if (FX?.lastErr && !FX.lastErr.includes(why)) why = FX.lastErr;
        callLog("камера не включилась: " + why); throw new Error(why);
      }
    }
    await client.invoke(new TG.Api.phone.EditGroupCallParticipant({ call: GC.call, participant: new TG.Api.InputPeerSelf(), videoStopped: !on }));
    callLog("моя камера: " + (on ? "включена" : "выключена"));
    GC.cam = on; if (on) toast("🎥 Камера включена · фон скрыт");
  } catch (e) {
    GC.cam = false;
    const m = /VIDEO|PARTICIPANTS_TOO_MUCH/i.test(e.message) ? "в этом чате видео недоступно (лимит участников с камерой)" : e.message;
    info("🎥 Камера не включилась", m + "\n\nПодробности: ☰ → 📋 Журнал последнего звонка.");
  }
  callBar();
}
window.addEventListener("beforeunload", () => { if (GC) { try { client.invoke(new TG.Api.phone.LeaveGroupCall({ call: GC.call, source: GC.ssrc || 0 })); } catch { /* */ } } });

// ---------- экран не гаснет во время звонка (иначе iPad засыпает и звонок рвётся) ----------
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on) { if (!wakeLock && "wakeLock" in navigator && document.visibilityState === "visible") { wakeLock = await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release", () => { wakeLock = null; }); } }
    else { await wakeLock?.release(); wakeLock = null; }
  } catch { /* не поддерживается */ }
}
// звонок как «медиа» для системы: Android держит приложение живым (уведомление звонка), кнопки на экране блокировки
function callMediaSession(on) {
  try {
    const ms = navigator.mediaSession; if (!ms) return;
    if (!on) { ms.playbackState = "none"; ms.metadata = null; ["hangup", "togglemicrophone", "togglecamera"].forEach((a) => { try { ms.setActionHandler(a, null); } catch {} }); return; }
    const who = PC?.title || GC?.chat?.title || "Звонок";
    if (window.MediaMetadata) ms.metadata = new MediaMetadata({ title: (GC ? "🎙 " : "📞 ") + who, artist: "VortexGram — звонок идёт", artwork: [{ src: ROOT + "icon-512.png", sizes: "512x512", type: "image/png" }] });
    ms.playbackState = "playing";
    try { ms.setActionHandler("hangup", () => (PC ? hangUp() : leaveVoiceChat())); } catch {}
    try { ms.setActionHandler("togglemicrophone", () => (PC ? togglePhoneMic() : toggleCallMic())); } catch {}
  } catch { /* */ }
}
const IOS_PWA = /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent) && "ontouchend" in document && (navigator.standalone || matchMedia("(display-mode: standalone)").matches);
let bgAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && (PC || GC)) {
    keepAwake(true); callMediaSession(true);
    // вернулся после блокировки экрана: на iPhone/iPad приложение с экрана «Домой» в фоне не может держать микрофон
    if (bgAt && Date.now() - bgAt > 4000 && IOS_PWA && !S.bgMicHint) { S.bgMicHint = 1; save();
      info("🔒 Звонок с выключенным экраном", "Пока звонок идёт, экран сам не гаснет.\n\nЕсли заблокировать iPhone/iPad кнопкой, Apple выключает микрофон у приложений с экрана «Домой» — собеседник тебя не слышит, пока не вернёшься (тебя слышно сразу после возврата, VortexGram сам включает микрофон).\n\nЕсли нужно говорить с выключенным экраном — открой VortexGram в Safari (а не с иконки): там Apple микрофон в фоне не выключает."); }
    bgAt = 0;
  }
  if (document.visibilityState === "hidden" && (PC || GC)) { bgAt = Date.now(); callLog("приложение свёрнуто / экран заблокирован" + (IOS_PWA ? " — iOS выключает микрофон у приложений с экрана «Домой»" : "")); }
});
// журнал звонка: что происходило и почему оборвалось
let lastCallLog = [];
function callLog(msg) {
  const L = PC?.log || GC?.log; if (!L) return;
  const base = (PC || GC).t0 || Date.now();
  L.push(`${fmtDur(Math.round((Date.now() - base) / 1000))}  ${msg}`); if (L.length > 200) L.shift();
}
function showCallLog() {
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint">Сфоткай это и отправь — по журналу видно, почему звонок прервался.</div><pre style="white-space:pre-wrap;font-size:.8em;max-height:55vh;overflow:auto">${esc(lastCallLog.join("\n") || "Звонков пока не было")}</pre>`;
  modal("📋 Журнал последнего звонка", d, [["OK", true]]);
}

// ================= звонки один на один (со сменой голоса) =================
// Шифрование и сигналинг — как в официальных приложениях Telegram (phoneCallState из Telegram Web A, GPL-3.0)
let PC = null;
const CALL_LIB_VERSIONS = ["13.0.0"];
const callProtocol = () => new TG.Api.PhoneCallProtocol({ libraryVersions: CALL_LIB_VERSIONS, minLayer: 65, maxLayer: 92, udpReflector: true, udpP2p: true });
const inputCall = () => new TG.Api.InputPhoneCall({ id: PC.id, accessHash: PC.accessHash });
async function dhConfig() {
  const r = await client.invoke(new TG.Api.messages.GetDhConfig({ version: 0, randomLength: 256 }));
  if (!r.p) throw new Error("нет параметров шифрования");
  return { g: r.g, p: Array.from(r.p), random: Array.from(r.random) };
}
const fmtDur = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

// звонок не может звонить/соединяться бесконечно: Telegram ждёт, что приложение само положит трубку
function callTimer(ms, why) {
  if (!PC) return; clearTimeout(PC.limitT); const id = PC.id;
  PC.limitT = setTimeout(() => { if (PC && (!id || String(PC.id) === String(id)) && !PC.connected) why(); }, ms);
}
async function phoneCall(c = current, video = false) {
  if (isBot) return toast("Боты не могут звонить");
  if (!c?.isUser) return voiceChat(c);
  if (PC && !PC.out && PC.state === "ringing" && String(PC.user?.id ?? PC.peerId) === String(c.entity?.id)) { phoneBar(); return acceptIncoming(); } // он звонит тебе — отвечаю, а не звоню навстречу
  if (GC || PC) { if (PC) phoneBar(); return toast("Ты уже в звонке — сначала заверши его"); }
  if (String(c.entity?.id) === String(me.id)) return toast("Себе позвонить нельзя 🙂");
  callAudioPrep();
  try {
    await loadVC(); fxStart();
    PC = { log: [], t0: Date.now(), out: true, video, user: c.entity, title: c.title, state: "requesting", status: video ? "видеозвонок…" : "звоню…", muted: false, q: Promise.resolve(), sq: Promise.resolve() };
    phoneBar();
    // заранее спрашиваю доступ к микрофону, пока человек рядом
    try { (await realGUM({ audio: true, video })).getTracks().forEach((t) => t.stop()); } catch { throw new Error(video ? "нет доступа к камере или микрофону" : "нет доступа к микрофону"); }
    const dh = await dhConfig(); if (!PC) return;
    VC.createPhoneCallState({ isOutgoing: true, shouldUseSctp: true });
    const gAHash = await VC.requestPhoneCall(dh);
    const r = await client.invoke(new TG.Api.phone.RequestCall({ video, userId: c.entity, randomId: Math.floor(Math.random() * 2 ** 31), gAHash: TG.Buffer.from(gAHash), protocol: callProtocol() }));
    if (!PC) return;
    PC.id = r.phoneCall.id; PC.accessHash = r.phoneCall.accessHash; PC.state = "waiting"; tone("back");
    callTimer(45000, () => { callLog("собеседник не ответил за 45 с"); const p = PC; hangUp(true, false, "missed").then(() => { tone("busy"); toast("📞 " + p.title + " не отвечает", 4000); }); });
    phoneBar();
  } catch (e) {
    const m = String(e.message || e);
    await hangUp(true);
    info("Не получилось позвонить", /PRIVACY|USER_PRIVACY/.test(m) ? "Этот человек запретил звонки в настройках приватности." : /USER_IS_BLOCKED/.test(m) ? "Этот человек тебя заблокировал." : m);
  }
}

async function onPhoneUpdate(u) {
  const A = TG.Api;
  if (u.className === "UpdatePhoneCallSignalingData") {
    if (!PC || String(u.phoneCallId) !== String(PC.id)) return true;
    const data = Array.from(u.data);
    PC.q = PC.q.then(async () => {
      const m = await VC.decodePhoneCallData({ data });
      await sendDrained();
      if (Array.isArray(m)) { for (const x of m) await VC.processSignalingMessage(x); } else if (m) await VC.processSignalingMessage(m);
    }).catch((e) => console.warn("signal in", e));
    return true;
  }
  if (u.className !== "UpdatePhoneCall") return false;
  const call = u.phoneCall, cls = call.className;
  // входящий звонок
  if (cls === "PhoneCallRequested") {
    if (PC && String(PC.id) === String(call.id)) return true;
    if (PC || GC) { client.invoke(new A.phone.DiscardCall({ peer: new A.InputPhoneCall({ id: call.id, accessHash: call.accessHash }), duration: 0, reason: new A.PhoneCallDiscardReasonBusy(), connectionId: 0 })).catch(() => {}); return true; }
    return ringIncoming(call);
  }
  if (!PC || String(call.id) !== String(PC.id)) return true;
  if (cls === "PhoneCallDiscarded") {
    const why = call.reason?.className;
    const msg = why === "PhoneCallDiscardReasonBusy" ? "Занято" : why === "PhoneCallDiscardReasonMissed" ? (PC.out ? "Не ответил" : "Пропущенный звонок")
      : why === "PhoneCallDiscardReasonDisconnect" ? "Связь оборвалась (у собеседника или на сервере)" : "Собеседник завершил звонок";
    callLog("сервер Telegram: звонок завершён, причина: " + (why || "нет") + (call.duration ? ", длительность " + call.duration + " с" : ""));
    await hangUp(true, true); tone(why === "PhoneCallDiscardReasonBusy" ? "busy" : "end"); toast("📞 " + msg + (call.duration ? " · " + fmtDur(call.duration) : ""), 4000);
    return true;
  }
  if (!PC.out && PC.state === "ringing" && (cls === "PhoneCallAccepted" || cls === "PhoneCall")) {
    callLog("принят на другом устройстве"); await hangUp(true, true); toast("📞 Звонок принят на другом устройстве"); return true;
  }
  if (cls === "PhoneCallWaiting") { if (PC.out) { PC.status = call.receiveDate ? "звонит у собеседника…" : "звоню…"; phoneBar(); } return true; }
  if (cls === "PhoneCallAccepted" && PC.out && !PC.confirmed) {
    PC.confirmed = true; tone(null);
    callTimer(30000, () => failCall("Не удалось соединиться", "30 секунд без соединения — возможно, слабый интернет")); PC.status = "соединяю…"; phoneBar();
    try {
      const r = await VC.confirmPhoneCall({ gAOrB: Array.from(call.gB), emojiData: VC.EMOJI_DATA, emojiOffsets: VC.EMOJI_OFFSETS });
      PC.emojis = r.emojis;
      const res = await client.invoke(new A.phone.ConfirmCall({ peer: inputCall(), gA: TG.Buffer.from(r.gA), keyFingerprint: r.keyFingerprint, protocol: callProtocol() }));
      if (res?.phoneCall?.className === "PhoneCall") await startPhone(res.phoneCall);
    } catch (e) { failCall("Не удалось установить защищённое соединение", e); }
    return true;
  }
  if (cls === "PhoneCall") { await startPhone(call); return true; }
  return true;
}

async function ringIncoming(call) {
  const A = TG.Api;
  if (PC && String(PC.id) === String(call.id)) return true;
  let user; try { user = await client.getEntity(call.adminId); } catch { /* */ }
  const title = user ? [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || "Кто-то" : "Кто-то";
  PC = { log: [], t0: Date.now(), out: false, video: !!call.video, user, title, id: call.id, accessHash: call.accessHash, gAHash: Array.from(call.gAHash), state: "ringing", status: call.video ? "📹 входящий видеозвонок…" : "входящий звонок…", muted: false, q: Promise.resolve(), sq: Promise.resolve() };
  client.invoke(new A.phone.ReceivedCall({ peer: inputCall() })).catch((e) => { if (/CALL_ALREADY|CALL_PEER_INVALID|DISCARDED/.test(String(e.errorMessage || e.message)) && PC?.state === "ringing") { hangUp(true, true); toast("📞 Звонок уже закончился"); } });
  try { sessionStorage.setItem("vgIncall", JSON.stringify({ id: String(call.id), accessHash: String(call.accessHash), adminId: String(call.adminId), gAHash: b64u(new Uint8Array(call.gAHash)), video: !!call.video, date: call.date || Math.floor(Date.now() / 1000) })); } catch { /* */ }
  PC.peerId = String(call.adminId);
  notifyOS("📞 Звонок", title + " звонит тебе в VortexGram");
  ring(true); phoneBar();
  callTimer(45000, () => { if (PC?.state === "ringing") { callLog("не ответил за 45 с"); hangUp(true, true); toast("📞 Пропущенный звонок от " + title, 5000); } });
  return true;
}
// открыл приложение по уведомлению «📞 Звонок» (оно было закрыто) — сразу показываю входящий звонок, можно ответить
async function incallFromPush(raw) {
  try {
    const c = typeof raw === "string" ? JSON.parse(decodeURIComponent(raw)) : raw;
    if (!c?.id || Date.now() / 1000 - (c.date || 0) > 50) return toast("📞 Звонок уже закончился — перезвони", 4000);
    if (PC || GC || !client) return;
    await ringIncoming({ id: c.id, accessHash: c.accessHash, adminId: c.adminId, gAHash: unb64u(c.gAHash), video: !!c.video });
  } catch (e) { console.warn("incall", e); }
}
async function acceptIncoming() {
  if (!PC || PC.out || PC.state !== "ringing") return;
  try { sessionStorage.removeItem("vgIncall"); } catch { /* */ }
  ring(false); callAudioPrep(); PC.state = "accepting"; PC.status = "соединяю…"; phoneBar();
  callTimer(30000, () => failCall("Не удалось соединиться", "30 секунд без соединения — возможно, слабый интернет"));
  try {
    await loadVC(); fxStart();
    try { (await realGUM({ audio: true, video: !!PC.video })).getTracks().forEach((t) => t.stop()); } catch { if (PC.video) PC.video = false; else throw new Error("нет доступа к микрофону"); }
    const dh = await dhConfig();
    VC.createPhoneCallState({ isOutgoing: false, shouldUseSctp: true });
    const gB = await VC.acceptPhoneCall({ ...dh, gAHash: PC.gAHash });
    PC.keyOwner = true;
    const r = await client.invoke(new TG.Api.phone.AcceptCall({ peer: inputCall(), gB: TG.Buffer.from(gB), protocol: callProtocol() }));
    if (r?.phoneCall?.className === "PhoneCall") await startPhone(r.phoneCall);
  } catch (e) { failCall("Не получилось принять звонок", e); }
}

async function startPhone(call) {
  if (!PC || PC.started) return;
  if (!call.protocol?.libraryVersions?.some((v) => CALL_LIB_VERSIONS.includes(v))) return failCall("У собеседника слишком старая версия Telegram — обнови приложение", "protocol");
  PC.started = true;
  try {
    const fp = String(call.keyFingerprint);
    if (PC.out) VC.verifyPhoneCallKeyFingerprint({ expectedKeyFingerprint: fp });
    else {
      const r = await VC.confirmPhoneCall({ gAOrB: Array.from(call.gAOrB), emojiData: VC.EMOJI_DATA, emojiOffsets: VC.EMOJI_OFFSETS, expectedKeyFingerprint: fp });
      PC.emojis = r.emojis;
    }
    let sctp = true;
    try { const cp = call.customParameters?.data && JSON.parse(call.customParameters.data); if (cp && cp.shouldDisableSctp !== undefined) sctp = !cp.shouldDisableSctp; } catch { /* */ }
    VC.setPhoneCallSctpEnabled(sctp);
    const conns = (call.connections || []).filter((x) => x.className === "PhoneConnectionWebrtc")
      .map((x) => ({ username: x.username, password: x.password, isTurn: x.turn, isStun: x.stun, ip: x.ip, ipv6: x.ipv6, port: x.port }));
    PC.status = "соединяю…"; phoneBar();
    await VC.joinPhoneCall(conns, (msg) => sendSignal(msg), PC.out, !!PC.video, !!call.p2pAllowed, onPhoneMedia);
    if (PC?.video) PC.cam = true;
  } catch (e) { failCall("Звонок не запустился", e); }
}
function sendSignal(msg) {
  if (!PC) return;
  PC.q = PC.q.then(async () => {
    const d = await VC.encodePhoneCallData({ data: msg });
    if (d && PC) await client.invoke(new TG.Api.phone.SendSignalingData({ peer: inputCall(), data: TG.Buffer.from(d) }));
    await sendDrained();
  }).catch((e) => console.warn("signal out", e));
}
async function sendDrained() {
  for (const p of VC.drainPhoneCallSignalingData() || []) { if (PC) await client.invoke(new TG.Api.phone.SendSignalingData({ peer: inputCall(), data: TG.Buffer.from(p) })).catch(() => {}); }
}
// микрофон в звонке: включаю с повторами (раньше одна неудачная попытка = собеседник тебя не слышит весь звонок)
function micOnRetry(n) {
  setTimeout(async () => {
    if (!PC?.connected || PC.muted) return;
    try { await VC.toggleStreamP2p("audio", true); callLog("микрофон включён" + (n ? " (попытка " + (n + 1) + ")" : "")); phoneBar(); }
    catch (e) { callLog("микрофон не включился: " + (e?.message || e)); if (n < 4) micOnRetry(n + 1); else toast("🎙 Микрофон не включился — нажми кнопку микрофона", 5000); }
  }, n ? 1500 : 1200);
}
function onPhoneMedia(u) {
  if (!PC) return;
  if (u["@type"] === "updatePhoneCallConnectionState") {
    if (u.connectionState === "connected" && !PC.connected) {
      PC.connected = true; PC.since = Date.now(); PC.state = "active"; tone(null); audioMode("play-and-record"); tone("ok"); callMediaSession(true); setTimeout(watchLevel, 2500); keepAwake(true);
      micOnRetry(0);
      PC.tick = setInterval(phoneBar, 1000);
    }
    callLog("соединение: " + u.connectionState);
    if (u.connectionState === "connected") { clearTimeout(PC.lostT); PC.lostT = null; if (PC.reconnecting) { PC.reconnecting = false; toast("✅ Связь восстановлена"); } }
    if (u.connectionState === "disconnected" || u.connectionState === "failed") {
      // интернет мигнул — не бросаю трубку сразу, жду до 20 секунд
      PC.reconnecting = true; PC.status = "связь пропала, восстанавливаю…";
      if (!PC.lostT) PC.lostT = setTimeout(() => { if (PC?.reconnecting) failCall("Связь оборвалась", "нет связи больше 20 секунд — проверь интернет у обоих"); }, 20000);
    }
    if (u.connectionState === "closed") return failCall("Связь оборвалась", "соединение закрыто");
  }
  if (u["@type"] === "updatePhoneCallMediaState") {
    const rv = u.videoState === "active"; if (rv !== PC.remoteVideo) { callLog("видео собеседника: " + (rv ? "включено" : "выключено")); afterCam(); }
    PC.remoteMuted = u.isMuted; PC.remoteVideo = rv; if (u.isBatteryLow && !PC.batWarn) { PC.batWarn = true; toast("🔋 У собеседника садится батарея"); }
  }
  phoneBar();
}
function afterCam() { const own = PC || GC; if (own) own.camAt = Date.now(); setTimeout(() => healAudio("после камеры"), 2000); setTimeout(() => healAudio("после камеры"), 6000); setTimeout(() => healAudio("после камеры"), 13000); }
async function togglePhoneCam() {
  if (!PC?.connected) return toast("Подожди, ещё соединяю…");
  const on = !PC.cam;
  try { await VC.toggleStreamP2p("video", on); PC.cam = on; callLog("моя камера: " + (on ? "включена" : "выключена")); afterCam(); if (on) toast("🎥 Камера включена · фон скрыт: " + (S.videoBg === "none" ? "нет" : "да")); }
  catch (e) { toast("Камера: " + (e.message || e)); }
  phoneBar();
}
async function togglePhoneMic() {
  if (!PC?.connected) return;
  PC.muted = !PC.muted; await VC.toggleStreamP2p("audio", !PC.muted); phoneBar();
}
function failCall(text, e) { console.warn(text, e); callLog("ошибка: " + text + (e ? " — " + (e.message || e) : "")); hangUp().then(() => info("📞 " + text, e && e !== "protocol" ? String(e.message || e) : "")); }
async function hangUp(quiet = false, remote = false, why = "") {
  try { sessionStorage.removeItem("vgIncall"); } catch { /* */ }
  if (!PC) return; if (CREC) await callRecStop(); const p = PC; PC = null; caStop();
  p.log.push(`${fmtDur(Math.round((Date.now() - p.t0) / 1000))}  ${remote ? "завершил собеседник/сервер" : "звонок завершён на этом устройстве"}`); lastCallLog = p.log;
  clearTimeout(p.lostT); clearTimeout(p.limitT); keepAwake(false); callMediaSession(false); setTimeout(() => audioMode("auto"), 1500);
  tone(null); clearInterval(p.tick); clearInterval(lvlT);
  try { VC?.stopPhoneCall(); } catch { /* */ }
  try { VC?.destroyPhoneCallState(); } catch { /* */ }
  fxStop();
  if (!remote && p.id) {
    const dur = p.since ? Math.round((Date.now() - p.since) / 1000) : 0;
    try {
      const reason = why === "missed" ? new TG.Api.PhoneCallDiscardReasonMissed() : p.state === "ringing" && !p.out ? new TG.Api.PhoneCallDiscardReasonBusy() : new TG.Api.PhoneCallDiscardReasonHangup();
      client.invoke(new TG.Api.phone.DiscardCall({ peer: new TG.Api.InputPhoneCall({ id: p.id, accessHash: p.accessHash }), duration: dur, reason, connectionId: 0 })).catch(() => {});
    } catch (e) { console.warn("discard", e); }
  }
  $("#phonebar")?.remove(); document.querySelectorAll("audio[data-call-audio]").forEach((a) => { if (a === RING_EL) return; try { a.pause(); a.srcObject = null; } catch {} a.remove(); });
  if (!quiet) { tone("end"); toast("📞 Звонок завершён"); }
}
// ---------- звуки звонка: гудки, мелодия входящего, соединение, отбой ----------
let toneCtx = null, toneT = null, toneKind = null;
function toneAC() {
  if (!toneCtx || toneCtx.state === "closed") toneCtx = new AudioContext();
  if (toneCtx.state !== "running") toneCtx.resume().catch(() => {}); // iOS «усыпляет» звук — бужу
  return toneCtx;
}
// ---------- одно голосовое за раз ----------
// Включил другое голосовое / музыку / кружок / видео со звуком — предыдущее сразу останавливается.
// Не трогаю: звонки (srcObject), беззвучные GIF и стикеры, мелодию звонка.
document.addEventListener("play", (e) => {
  const el = e.target;
  if (!(el instanceof HTMLMediaElement) || el.srcObject || el.muted || el === RING_EL) return;
  document.querySelectorAll("audio, video").forEach((o) => { if (o !== el && !o.paused && !o.srcObject && !o.muted && o !== RING_EL) o.pause(); });
}, true);
// iPhone/iPad разрешают звук только после касания экрана. Разблокирую при первом же касании,
// чтобы потом мелодия звонка и звук уведомлений играли всегда, даже без нажатия.
let audioUnlocked = false;
function unlockAudio() {
  try {
    const a = toneAC(), b = a.createBuffer(1, 1, 22050), src = a.createBufferSource();
    src.buffer = b; src.connect(a.destination); src.start(0);
    // <audio> для мелодии звонка тоже «разблокирую», но НЕ самой мелодией (на iPad muted не всегда глушит —
    // при касании была слышна мелодия), а беззвучным кусочком; потом возвращаю мелодию на место
    const el = ringEl();
    if (!ringElReady && el.paused) {
      ringElReady = true; el.loop = false; el.src = silentUrl();
      el.play().then(() => { el.pause(); }).catch(() => { ringElReady = false; }).finally(() => { el.loop = true; el.src = RING_URL; el.load(); });
    }
    audioUnlocked = a.state === "running";
  } catch { /* */ }
}
["pointerdown", "touchend", "keydown"].forEach((ev) => document.addEventListener(ev, () => { if (!audioUnlocked || toneCtx?.state !== "running") unlockAudio(); }, { capture: true, passive: true }));
document.addEventListener("visibilitychange", () => { if (!document.hidden && toneCtx && toneCtx.state !== "running") toneCtx.resume().catch(() => {}); });
// звук играет даже при беззвучном режиме и поверх других звуков (Safari 16.4+)
function audioMode(kind) { try { if (navigator.audioSession) navigator.audioSession.type = kind; } catch { /* */ } }
// запасной путь для мелодии: обычный <audio> со сгенерированным файлом — на iOS он надёжнее
let RING_EL = null, RING_URL = "", SILENT_URL = "", ringElReady = false;
function silentUrl() {
  if (SILENT_URL) return SILENT_URL;
  const n = 2205, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 22050, true); v.setUint32(28, 44100, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
  return (SILENT_URL = URL.createObjectURL(new Blob([buf], { type: "audio/wav" })));
}
function ringEl() {
  if (RING_EL) return RING_EL;
  const sr = 22050, notes = [659, 784, 988, 784, 988, 1175], len = Math.round(sr * 2.4), d = new Int16Array(len);
  notes.forEach((f, k) => { const st = Math.round(k * 0.19 * sr), n = Math.round(0.17 * sr);
    for (let i = 0; i < n; i++) { const env = Math.min(1, i / 200, (n - i) / 400); d[st + i] += Math.round(Math.sin(2 * Math.PI * f * i / sr) * 0.28 * env * 32767 * (1 - 0.5 * ((2 * f * i / sr) % 1))); } });
  const buf = new ArrayBuffer(44 + len * 2), v = new DataView(buf), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + len * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, len * 2, true);
  new Int16Array(buf, 44).set(d);
  RING_URL = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  RING_EL = new Audio(RING_URL); RING_EL.loop = true; RING_EL.preload = "auto";
  return RING_EL;
}
// ---------- 🎵 мелодия входа ----------
// Колокольчики по аккорду Dmaj9 снизу вверх + мягкий пэд + лёгкое мерцание, всё в «зале» (реверберация).
// Звуки нажатий цифр нарочно НЕ делаю: по ним можно было бы посчитать длину пароля.
let chimeRev = null;
function chimeBus(a) {
  if (chimeRev?.ctx === a) return chimeRev;
  const comp = a.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 3; comp.connect(a.destination);
  const out = a.createGain(); out.gain.value = 2.2; out.connect(comp);
  const dry = a.createGain(); dry.gain.value = 0.85; dry.connect(out);
  const conv = a.createConvolver(), len = Math.round(a.sampleRate * 2.6), ir = a.createBuffer(2, len, a.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * (i < a.sampleRate * 0.012 ? i / (a.sampleRate * 0.012) : 1); }
  conv.buffer = ir; const wet = a.createGain(); wet.gain.value = 0.42; conv.connect(wet); wet.connect(out);
  const tone2 = a.createBiquadFilter(); tone2.type = "lowpass"; tone2.frequency.value = 6500; tone2.connect(dry); tone2.connect(conv);
  return (chimeRev = { ctx: a, in: tone2 });
}
function bell(a, bus, f, t, vol, pan, dec = 1.6) {
  const p = a.createStereoPanner ? a.createStereoPanner() : null; if (p) { p.pan.value = pan; p.connect(bus.in); }
  [[1, 1, dec], [2.0, 0.28, dec * 0.6], [3.0, 0.1, dec * 0.4], [4.16, 0.05, dec * 0.25]].forEach(([r, g0, d], k) => {
    for (const det of k ? [0] : [-4, 4]) { // основной тон — два слегка расстроенных голоса: «живой» звон
      const o = a.createOscillator(), g = a.createGain();
      o.type = "sine"; o.frequency.value = f * r; o.detune.value = det;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * g0 / (k ? 1 : 2), t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(p || bus.in); o.start(t); o.stop(t + d + 0.05);
    }
  });
}
function unlockChime(force = false) {
  if (!force && S.lockSound === false) return;
  try {
    const a = toneAC(); if (a.state !== "running") a.resume().catch(() => {});
    const bus = chimeBus(a), t = a.currentTime + 0.03;
    // пэд: D4 A4 F♯4 — мягкое «раскрытие»
    [293.66, 440, 369.99].forEach((f, i) => {
      const o = a.createOscillator(), g = a.createGain(), lp = a.createBiquadFilter();
      o.type = "triangle"; o.frequency.value = f; lp.type = "lowpass"; lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(1800, t + 0.6);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + 0.35 + i * 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
      o.connect(lp).connect(g).connect(bus.in); o.start(t); o.stop(t + 2.3);
    });
    // арпеджио колокольчиков: D5 F♯5 A5 C♯6 E6, слева направо
    [587.33, 739.99, 880, 1108.73, 1318.51].forEach((f, i) => bell(a, bus, f, t + 0.08 + i * 0.085, 0.11 - i * 0.008, -0.6 + i * 0.3));
    // финальное мерцание
    bell(a, bus, 2349.32, t + 0.62, 0.025, 0.2, 1.2); bell(a, bus, 1760, t + 0.7, 0.03, -0.2, 1.4);
  } catch { /* звук недоступен */ }
}
function wrongChime() {
  if (S.lockSound === false) return;
  try {
    const a = toneAC(), bus = chimeBus(a), t = a.currentTime + 0.02;
    [[220, 0], [174.61, 0.13]].forEach(([f, dt]) => {
      const o = a.createOscillator(), g = a.createGain(), lp = a.createBiquadFilter();
      o.type = "triangle"; o.frequency.value = f; lp.type = "lowpass"; lp.frequency.value = 900;
      g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(0.07, t + dt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.35);
      o.connect(lp).connect(g).connect(bus.in); o.start(t + dt); o.stop(t + dt + 0.4);
    });
  } catch { /* */ }
}
function beep(freq, dur, vol = 0.12, at = 0, type = "sine") {
  try {
    const a = toneAC(), t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.setValueAtTime(vol, t + dur - 0.04); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
  } catch { /* звук недоступен */ }
}
function tone(kind) {
  if (kind === toneKind) return;
  clearInterval(toneT); toneT = null; toneKind = kind;
  if (RING_EL && !RING_EL.paused) { RING_EL.pause(); RING_EL.currentTime = 0; }
  // гудки при исходящем — уже в режиме «звонок» (play-and-record), иначе iPhone/iPad глушит микрофон
  if (kind === "back") { const f = () => beep(425, 1.0, 0.1); f(); toneT = setInterval(f, 4000); } // гудки: 1 с звук, 3 с тишина
  else if (kind === "ring") {
    if (!GC) audioMode("playback"); // входящий: мелодия громко даже в беззвучном режиме
    const el = ringEl(); if (el.src !== RING_URL) { el.src = RING_URL; el.loop = true; } el.currentTime = 0;
    el.play().then(() => { toneT = setInterval(() => navigator.vibrate?.([300, 150, 300]), 2400); }).catch(() => {
      // <audio> не пустили — играю через Web Audio
      const f = () => { [659, 784, 988, 784, 988, 1175].forEach((n, i) => beep(n, 0.17, 0.12, i * 0.19, "triangle")); navigator.vibrate?.([300, 150, 300]); };
      f(); toneT = setInterval(f, 2400);
    });
  } else if (kind === "busy") { [0, 0.5, 1.0].forEach((d) => beep(425, 0.3, 0.1, d)); toneKind = null; }
  else if (kind === "ok") { beep(523, 0.12, 0.09, 0, "triangle"); beep(784, 0.18, 0.09, 0.13, "triangle"); toneKind = null; }
  else if (kind === "end") { beep(784, 0.12, 0.08, 0, "triangle"); beep(523, 0.2, 0.08, 0.13, "triangle"); toneKind = null; }
}
function ring(on) { tone(on ? "ring" : null); }

// уровень звука собеседника → «дыхание» аватарки
let lvlT = null, lvlAn = null;
function watchLevel() {
  clearInterval(lvlT); lvlT = null; lvlAn = null;
  if (!PC?.connected) return;
  lvlT = setInterval(() => {
    const b = $("#phonebar"); if (!b || !PC) return clearInterval(lvlT);
    try {
      if (!lvlAn) { const st = VC.getStreams()?.audio; if (!st) return; const a = toneAC(); lvlAn = a.createAnalyser(); lvlAn.fftSize = 256; a.createMediaStreamSource(st).connect(lvlAn); lvlAn.buf = new Uint8Array(lvlAn.fftSize); }
      lvlAn.getByteTimeDomainData(lvlAn.buf); let m = 0; for (const v of lvlAn.buf) m = Math.max(m, Math.abs(v - 128));
      b.style.setProperty("--lvl", Math.min(1, m / 50).toFixed(2));
    } catch { /* */ }
  }, 90);
}

// ---------- иконки кнопок звонка ----------
const IC = {
  phone: '<path d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.6a1 1 0 0 1-.25 1z"/>',
  hang: '<path transform="rotate(135 12 12)" d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.6a1 1 0 0 1-.25 1z"/>',
  mic: '<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 17.5V21M8.5 21h7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  micoff: '<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 17.5V21M8.5 21h7M4 3l16 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  cam: '<rect x="2.5" y="6" width="13" height="12" rx="3.2"/><path d="M17 10.2l3.6-2.4a.9.9 0 0 1 1.4.75v6.9a.9.9 0 0 1-1.4.75L17 13.8z"/>',
  camoff: '<rect x="2.5" y="6" width="13" height="12" rx="3.2"/><path d="M17 10.2l3.6-2.4a.9.9 0 0 1 1.4.75v6.9a.9.9 0 0 1-1.4.75L17 13.8z"/><path d="M3 3l18 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  fx: '<path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8zM19 14l.9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9zM5 15l.7 1.6 1.6.7-1.6.7L5 19.6l-.7-1.6L2.7 17.3l1.6-.7z"/>',
  voice: '<path d="M4 4h7v7.5c0 2.5-1.6 4.5-3.5 4.5S4 14 4 11.5zM13 8h7v7.5c0 2.5-1.6 4.5-3.5 4.5S13 18 13 15.5z" opacity=".95"/><circle cx="6" cy="8" r=".9" fill="#000"/><circle cx="9" cy="8" r=".9" fill="#000"/><circle cx="15" cy="12" r=".9" fill="#000"/><circle cx="18" cy="12" r=".9" fill="#000"/>',
  rec: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  bell: '<path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6zM10 19a2 2 0 0 0 4 0"/><path d="M3 3l18 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${IC[k]}</svg>`;
const rbtn = (id, icon, label, cls = "") => `<button id="${id}" class="rb ${cls}"><span class="ri">${svg(icon)}</span><span class="rl">${label}</span></button>`;
function setRb(b, sel, icon, label, off) { const e = b.querySelector(sel); if (!e) return; e.querySelector(".ri").innerHTML = svg(icon); e.querySelector(".rl").textContent = label; e.classList.toggle("on", !!off); }
function phoneBar() {
  let b = $("#phonebar");
  if (!PC) { b?.remove(); clearInterval(lvlT); return; }
  const incoming = PC.state === "ringing" && !PC.out, mode = incoming ? "in" : "call";
  if (!b) { b = document.createElement("div"); b.id = "phonebar"; document.body.append(b); }
  if (b.dataset.mode !== mode) { // разметка строится один раз — анимации не дёргаются
    b.dataset.mode = mode;
    b.innerHTML = `<div class="pb-vid"><video class="pb-remote" autoplay playsinline></video><video class="pb-self" autoplay playsinline muted></video></div><div class="pb-stage"><div class="pb-ring r1"></div><div class="pb-ring r2"></div><div class="pb-ring r3"></div><div class="pb-ava"></div></div>
      <div class="pb-name">${esc(PC.title)}</div><div class="pb-st"></div>
      <div class="pb-wave"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
      <div class="pb-emo"></div><div class="pb-hint">сверь эмодзи с собеседником — если одинаковые, звонок защищён</div>
      <div class="cb-btns">${incoming
        ? rbtn("pbno", "hang", "Отклонить", "red") + rbtn("pbsil", "bell", "Тише") + rbtn("pbyes", "phone", "Принять", "green")
        : rbtn("pbmic", "mic", "Микрофон") + rbtn("pbcam", "cam", "Камера") + rbtn("pbvfx", "fx", "Эффекты") + rbtn("pbvoice", "voice", "Голос") + rbtn("pbrec", "rec", "Запись") + rbtn("pbend", "hang", "Завершить", "red")}</div>`;
    const ch = chats.get(String(PC.user?.id || ""));
    avaEl(b.querySelector(".pb-ava"), PC.title, String(PC.user?.id || PC.title), ch?.ava);
    if (incoming) { b.querySelector("#pbno").onclick = () => hangUp(); b.querySelector("#pbyes").onclick = acceptIncoming; b.querySelector("#pbsil").onclick = (e) => { ring(false); e.currentTarget.disabled = true; }; }
    else { b.querySelector("#pbmic").onclick = togglePhoneMic; b.querySelector("#pbcam").onclick = togglePhoneCam; b.querySelector("#pbvfx").onclick = pickVideoFx; b.querySelector("#pbvoice").onclick = pickCallVoice; b.querySelector("#pbrec").onclick = callRecToggle; b.querySelector("#pbend").onclick = () => hangUp(); }
  }
  const vids = PC.connected ? VC?.getStreams?.() : null;
  const rv = PC.remoteVideo && vids?.video, sv = PC.cam && vids?.ownVideo;
  b.className = (PC.connected ? "live" : incoming ? "ringing" : "calling") + (rv || sv ? " video" : "");
  const setV = (el, st) => { if (!el) return; el.style.display = st ? "" : "none"; if (el.srcObject !== (st || null)) { el.srcObject = st || null; if (st) el.play?.().catch(() => {}); } };
  setV(b.querySelector(".pb-remote"), rv); setV(b.querySelector(".pb-self"), sv);
  const selfEl = b.querySelector(".pb-self"); if (selfEl && !selfEl.onclick) selfEl.onclick = () => b.classList.toggle("swap");
  const cam = b.querySelector("#pbcam"); if (cam) { cam.disabled = !PC.connected; setRb(b, "#pbcam", PC.cam ? "cam" : "camoff", PC.cam ? "Камера вкл" : "Камера", !PC.cam); }
  b.querySelector(".pb-st").textContent = PC.reconnecting ? "🟠 связь пропала, восстанавливаю…" : PC.connected ? "🟢 " + fmtDur(Math.round((Date.now() - PC.since) / 1000)) + (PC.remoteMuted ? " · у собеседника выключен микрофон" : "") : PC.status;
  b.querySelector(".pb-emo").textContent = PC.emojis || "";
  b.querySelector(".pb-hint").style.display = PC.emojis ? "" : "none";
  const rb = b.querySelector("#pbrec"); if (rb) { rb.disabled = !PC.connected; rb.classList.toggle("recon", !!CREC); setRb(b, "#pbrec", "rec", CREC ? "⏺ " + fmtDur(Math.round((Date.now() - CREC.t0) / 1000)) : "Запись", !CREC); }
  const mic = b.querySelector("#pbmic");
  if (mic) { mic.disabled = !PC.connected; setRb(b, "#pbmic", PC.muted ? "micoff" : "mic", PC.muted ? "Без звука" : "Микрофон", PC.muted); b.querySelector("#pbvoice .rl").textContent = short(FX?.voice || S.voicePreset).replace("Мой голос (без эф…", "Мой голос"); }
}
window.addEventListener("beforeunload", () => { if (PC?.id) try { client.invoke(new TG.Api.phone.DiscardCall({ peer: new TG.Api.InputPhoneCall({ id: PC.id, accessHash: PC.accessHash }), duration: 0, reason: new TG.Api.PhoneCallDiscardReasonHangup(), connectionId: 0 })); } catch { /* */ } });

// ---------- призрак ----------
function setGhost(on, quiet = false) {
  if (isBot) { if (!quiet) toast("У бота нет режима призрака"); return; }
  S.ghost = on; save(); applyLook(); clearInterval(ghostTimer);
  if (on) {
    const off = () => client.invoke(new TG.Api.account.UpdateStatus({ offline: true })).catch(() => {});
    off(); ghostTimer = setInterval(off, 20000);
  } else client.invoke(new TG.Api.account.UpdateStatus({ offline: false })).catch(() => {});
  if (!quiet) toast(on ? "👻 Призрак: ты офлайн, «прочитано» и «печатает» не отправляются" : "Призрак выключен");
}

// ---------- Tor (через бесплатный Orbot) ----------
let torState = { tor: null, ip: "" };
async function torCheck() {
  try {
    const ip = (await (await fetch("https://api.ipify.org?format=json", { cache: "no-store" })).json()).ip;
    const j = await (await fetch(`https://onionoo.torproject.org/details?search=${encodeURIComponent(ip)}&fields=exit_addresses,or_addresses`, { cache: "no-store" })).json();
    const tor = (j.relays || []).some((r) => (r.exit_addresses || []).includes(ip) || (r.or_addresses || []).some((a) => a.replace(/^\[|\]?:\d+$/g, "") === ip));
    torState = { tor, ip };
  } catch { torState = { tor: null, ip: "" }; }
  const b = $("#torbtn"); if (b) { b.style.opacity = torState.tor ? 1 : 0.35; b.title = torState.tor ? "Через Tor" : "Без Tor"; }
  return torState;
}
async function torDialog() {
  const d = document.createElement("div");
  const draw = () => {
    const st = torState.tor === null ? "❔ Не удалось проверить (нет интернета?)" : torState.tor ? `✅ Ты в сети Tor.\nTelegram и провайдер видят не твой IP, а адрес Tor: ${torState.ip}` : `❌ Tor выключен.\nTelegram и провайдер видят твой настоящий IP: ${torState.ip}`;
    d.innerHTML = `<div style="white-space:pre-wrap;font-weight:600;margin-bottom:.6em">${esc(st)}</div>
      <div class="hint">Tor на iPad работает через бесплатное официальное приложение <b>Orbot</b> (The Tor Project). Оно пропускает через Tor весь интернет iPad — и VortexGram тоже. Будет медленнее обычного.</div>
      <div style="display:flex;flex-direction:column;gap:.5em;margin-top:.8em">
        <button class="main" id="torstart">▶ Включить Tor (открыть Orbot)</button>
        <button id="torget">⬇ Установить Orbot из App Store (бесплатно)</button>
        <button id="torre">🔄 Проверить ещё раз</button></div>`;
    d.querySelector("#torstart").onclick = () => { location.href = "https://orbot.app/rc/start"; };
    d.querySelector("#torget").onclick = () => { location.href = "https://apps.apple.com/app/id1609461599"; };
    d.querySelector("#torre").onclick = async (e) => { e.target.textContent = "Проверяю…"; await torCheck(); draw(); };
  };
  d.textContent = "Проверяю…"; const p = modal("🧅 Tor", d, [["Готово", true]]);
  await torCheck(); draw(); return p;
}

// ---------- ИИ ----------
/* Любой ИИ: провайдер узнаётся по ключу, модель выбирается сама (берётся из списка моделей самого сервиса) */
const AIP = {
  anthropic: { name: "Claude (Anthropic)", re: /^sk-ant-/, kind: "anthropic", pref: [/haiku/, /sonnet/] },
  openrouter: { name: "OpenRouter (сотни моделей)", re: /^sk-or-/, base: "https://openrouter.ai/api/v1", pref: [/claude.*haiku/, /gpt.*mini/, /gemini.*flash/], def: "openrouter/auto" },
  gemini: { name: "Gemini (Google)", re: /^AIza|^AQ\./, kind: "gemini" },
  groq: { name: "Groq", re: /^gsk_/, base: "https://api.groq.com/openai/v1", pref: [/llama.*70b/, /llama/, /mixtral|gemma|qwen/] },
  xai: { name: "Grok (xAI)", re: /^xai-/, base: "https://api.x.ai/v1", pref: [/grok.*mini/, /grok/] },
  perplexity: { name: "Perplexity", re: /^pplx-/, base: "https://api.perplexity.ai", def: "sonar", nolist: true },
  openai: { name: "ChatGPT (OpenAI)", re: /^sk-/, base: "https://api.openai.com/v1", pref: [/^gpt-[\d.]+-mini$/, /^gpt-[\d.o]+-mini/, /^gpt-[\d.o]+$/], newtok: true },
  deepseek: { name: "DeepSeek", re: /^sk-[0-9a-f]{32}$/, base: "https://api.deepseek.com/v1", def: "deepseek-chat" },
  mistral: { name: "Mistral", re: /^[A-Za-z0-9]{32}$/, base: "https://api.mistral.ai/v1", pref: [/mistral-small-latest/, /mistral-medium-latest/, /mistral-large-latest/] },
  together: { name: "Together AI", re: /^tgp_|^[0-9a-f]{64}$/, base: "https://api.together.xyz/v1", pref: [/llama.*70b.*instruct/i, /instruct/i] },
  fireworks: { name: "Fireworks", re: /^fw_/, base: "https://api.fireworks.ai/inference/v1", pref: [/llama.*70b.*instruct/, /instruct/] },
  local: { name: "Свой ИИ на этом ПК (Ollama, LM Studio)", base: "http://localhost:11434/v1", def: null },
  custom: { name: "Другой (совместимый с OpenAI) — свой адрес" },
};
const aiGuess = (k) => { // ключ уходит только тому сервису, чей он — никаких «попробую у всех»
  if (S.aiProv && S.aiProv !== "auto") return [S.aiProv]; if (!k) return ["local"];
  if (/^sk-[0-9a-f]{32}$/.test(k)) return ["deepseek"];
  for (const [id, p] of Object.entries(AIP)) if (p.re?.test(k)) return [id];
  return [];
};
const looksKey = (v) => /^(AIza|AQ\.|sk-|xai-|gsk_|pplx-|fw_|tgp_)/.test(v) || (v.length > 30 && !/[-/.:]/.test(v.slice(0, 12)) && /\d/.test(v) && /[A-Z]/.test(v) && /[a-z]/.test(v) && !/gemini|gpt|claude|llama|mistral|grok|deepseek|qwen|sonar/i.test(v));
async function aiPickModel(id, key) {
  const p = AIP[id], M = (S.aiModels ||= {}); const okName = (m) => typeof m === "string" && /^[A-Za-z0-9][\w.\-\/:]{1,80}$/.test(m) && !looksKey(m) && m !== key;
  if (S.aiModelUser && okName(S.aiModelUser)) return S.aiModelUser; if (M[id] && okName(M[id])) return M[id]; delete M[id];
  const take = (list) => { if (p.def && list.includes(p.def)) return p.def; for (const re of p.pref || []) { const m = list.filter((x) => re.test(x) && !/vision|audio|realtime|tts|embed|image|search|transcribe|instruct-0|guard|whisper|moderation|preview-0/.test(x)).sort().reverse()[0]; if (m) return m; } return list[0]; };
  let m = p.def || null;
  try {
    if (p.kind === "anthropic") { const r = await fetch("https://api.anthropic.com/v1/models?limit=100", { headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" } }); if (r.ok) m = take((await r.json()).data.map((x) => x.id)) || m; }
    else if (p.kind === "gemini") { const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": key } }); if (r.ok) { const l = (await r.json()).models.filter((x) => x.supportedGenerationMethods?.includes("generateContent")).map((x) => x.name.replace("models/", "")).filter((x) => /gemini/.test(x) && !/image|tts|embed|live|audio|thinking|exp|vision|learnlm/.test(x)); S.aiGemList = l; m = l.filter((x) => /flash/.test(x) && !/lite/.test(x)).sort().reverse()[0] || l.sort().reverse()[0] || m; } }
    else if (!p.nolist) { const base = (id === "custom" || id === "local") && S.aiBase ? S.aiBase : p.base; const r = await fetch(base.replace(/\/$/, "") + "/models", { headers: { Authorization: "Bearer " + key } }); if (r.ok) { const j = await r.json(); const l = (j.data || j.models || []).map((x) => x.id || x.name).filter(Boolean); m = (id === "openrouter" ? m : take(l)) || m || l[0]; } }
  } catch { /* список не получили — беру модель по умолчанию */ }
  if (!m && p.kind === "anthropic") m = S.aiModel || "claude-haiku-5-5";
  if (p.kind === "gemini" && !okName(m)) m = "gemini-2.5-flash";
  if (m && okName(m)) M[id] = m; return okName(m) ? m : null;
}
async function aiCall(id, key, system, text) {
  const p = AIP[id], model = await aiPickModel(id, key); if (!model && id !== "custom") throw new Error("нет доступных моделей");
  if (p.kind === "anthropic") {
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({ model, max_tokens: 1200, system, messages: [{ role: "user", content: text }] }) });
    const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error?.message || r.status), { status: r.status }); return j.content.map((x) => x.text || "").join("");
  }
  if (p.kind === "gemini") { // у каждой модели свой бесплатный лимит — если одна упёрлась в лимит, беру следующую
    const ver = (x) => parseFloat((x.match(/(\d+(\.\d+)?)/) || [0, 0])[1]);
    const rest = [...new Set([...(S.aiGemList || []), "gemini-2.5-flash-lite", "gemini-flash-lite-latest", "gemini-2.5-flash", "gemini-flash-latest", "gemini-2.0-flash", "gemini-2.0-flash-lite"])]
      .filter((x) => x !== model && /flash/.test(x)).sort((a, b) => (/lite/.test(b) - /lite/.test(a)) || ver(b) - ver(a));
    let quota = false, lastErr = null;
    for (const m of [model, ...rest]) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: system || " " }] }, contents: [{ role: "user", parts: [{ text }] }], generationConfig: { maxOutputTokens: 1200 } }) });
        const j = await r.json().catch(() => ({})), msg = j.error?.message || String(r.status);
        if (r.ok) { if ((S.aiModels ||= {}).gemini !== m) { S.aiModels.gemini = m; save(); } return (j.candidates?.[0]?.content?.parts || []).map((x) => x.text || "").join(""); }
        if (r.status === 429 || /quota|RESOURCE_EXHAUSTED|rate/i.test(msg)) { // лимит: короткое ожидание — жду, иначе следующая модель
          quota = true; const wait = parseFloat((JSON.stringify(j).match(/"retryDelay":"(\d+(\.\d+)?)s"/) || [])[1] || "99");
          if (attempt === 0 && wait <= 8) { await new Promise((ok) => setTimeout(ok, wait * 1000 + 300)); continue; } lastErr = msg; break; }
        if (r.status === 404 || /model/i.test(msg)) { lastErr = msg; break; } // такой модели нет — следующая
        throw Object.assign(new Error(r.status === 400 && /API key/i.test(msg) || r.status === 401 || r.status === 403 ? "Google не принял ключ — проверь, что он скопирован целиком" : msg), { status: r.status });
      }
    }
    if (quota) throw Object.assign(new Error("Google исчерпал бесплатный лимит этого ключа на все модели Gemini. Лимит сам обновится (обычно через сутки). Чтобы без лимитов — включи оплату в aistudio.google.com или вставь ключ другого ИИ."), { status: 429, quota: true });
    throw new Error(lastErr || "Gemini не ответил");
  }
  const base = ((id === "custom" || id === "local") && S.aiBase ? S.aiBase : p.base || "").replace(/\/$/, ""); if (!base) throw new Error("впиши адрес сервиса в настройках");
  const send = async (tok) => { const body = { model: model || "default", messages: [...(system ? [{ role: "system", content: system }] : []), { role: "user", content: text }] }; body[tok] = 1200;
    const r = await fetch(base + "/chat/completions", { method: "POST", headers: { "content-type": "application/json", Authorization: "Bearer " + key, ...(id === "openrouter" ? { "X-Title": "VortexGram" } : {}) }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); return { r, j }; };
  let { r, j } = await send(p.newtok ? "max_completion_tokens" : "max_tokens");
  if (r.status === 400 && /max_tokens|max_completion_tokens/.test(JSON.stringify(j))) ({ r, j } = await send(p.newtok ? "max_tokens" : "max_completion_tokens"));
  if (!r.ok) throw Object.assign(new Error(j.error?.message || j.message || r.status), { status: r.status });
  const c = j.choices?.[0]?.message?.content; return Array.isArray(c) ? c.map((x) => x.text || "").join("") : c || "";
}
async function ai(system, text) {
  if (S.aiModelUser && looksKey(S.aiModelUser)) { if (!S.aiKey) S.aiKey = S.aiModelUser; S.aiModelUser = ""; S.aiModels = {}; save(); } // ключ попал в поле «Модель» — переношу
  if (!S.aiKey && S.aiProv !== "local") { await info("ИИ", "Впиши ключ любого ИИ: ☰ → Настройки → Ключ ИИ.\nПодходят Claude, ChatGPT, Gemini, Grok, DeepSeek, Mistral, Groq, OpenRouter, Perplexity и другие.\nБез ключа остальные функции работают."); return null; }
  const keys = (S.aiKey || "").split(/[\s,;]+/).filter(Boolean); if (!keys.length) keys.push(""); let last = null, key = keys[0];
  const start = Math.min(S.aiKeyIdx || 0, keys.length - 1);
  for (let n = 0; n < keys.length; n++) { // несколько ключей: у одного кончился лимит — беру следующий
    const ki = (start + n) % keys.length; key = keys[ki];
    const ids = S.aiOk && (S.aiProv || "auto") === "auto" && ki === (S.aiKeyIdx || 0) ? [S.aiOk] : aiGuess(key);
    for (const id of ids) {
      try { const out = await aiCall(id, key, system, text); if (S.aiOk !== id || (S.aiKeyIdx || 0) !== ki) { S.aiOk = id; S.aiKeyIdx = ki; save(); } return out; }
      catch (e) { last = e; if (S.aiModels?.[id] && /model|not.?found|does not exist|404/i.test(String(e.message)) && !S.aiModelUser) { delete S.aiModels[id]; try { const out = await aiCall(id, key, system, text); S.aiOk = id; S.aiKeyIdx = ki; save(); return out; } catch (e2) { last = e2; } } }
    }
    if (!(last?.status === 429 || last?.quota || /quota|лимит|rate limit|insufficient|billing|credit/i.test(String(last?.message)))) break;
  }
  for (const k of keys) if (k && last) last.message = String(last.message).split(k).join("•••");
  if (last) throw last;
  throw new Error("не понял, от какого сервиса этот ключ — выбери «Сервис» в ☰ → Настройки");
}
async function aiDo(system, text, title) {
  try { toast("🤖 Думаю…", 15000); const res = await ai(system, text); if (res) { $("#toast").classList.add("hidden"); const b = await modal(title, res, [["🔊 Вслух", "say"], ["OK", true]]); if (b === "say") speak(res); } }
  catch (e) { info("Ошибка ИИ", String(e.message || e)); }
}
async function summarize() {
  if (!current) return;
  const list = await client.getMessages(current.entity, { limit: 80 });
  const lines = []; for (const m of [...list].reverse()) if (m.message) lines.push(`${await senderName(m)}: ${m.message}`);
  aiDo("Кратко перескажи переписку по-русски: главное, договорённости, вопросы ко мне. Списком, просто и понятно.", lines.join("\n") || "(пусто)", "📰 Пересказ чата");
}

// ---------- диалоги меню ----------
function checks(defs) {
  const d = document.createElement("div");
  for (const [k, label, hint] of defs) { const l = document.createElement("label"); l.className = "ck"; l.innerHTML = `<input type="checkbox" ${S[k] ? "checked" : ""}><span>${label}${hint ? `<br><span class="hint">${hint}</span>` : ""}</span>`; l.querySelector("input").onchange = (e) => { S[k] = e.target.checked; save(); if (k === "ghost") setGhost(S.ghost); applyLook(); }; d.append(l); }
  return d;
}
function privacyDialog() {
  const d = checks([
    ["ghost", "👻 Призрак", "Ты всегда офлайн, не видно «печатает» и «прочитано»"],
    ["noRead", "🙈 Читать без отметки «прочитано»", "Собеседник не увидит две галочки"],
    ["noTyping", "⌨ Не показывать «печатает…»", ""],
    ["noListenMark", "🎧 Слушать голосовые без отметки «прослушано»", "Собеседник не увидит, что ты послушал его голосовое (точка у него не пропадёт)"],
    ["saveDeleted", "🗑 Сохранять удалённые и изменённые сообщения", "Пока VortexGram открыт или был открыт, когда они пришли"],
    ["notifyDeleted", "🔔 Сообщать, когда кто-то удалил или изменил сообщение", ""],
    ["notifyNew", "🔔 Уведомления о новых сообщениях", "На iPad — только если VortexGram добавлен на экран «Домой»"],
    ["stripMeta", "🧹 Анти-OSINT: вырезать из фото и видео GPS, модель телефона, время съёмки и имя файла", "Делается на твоём устройстве до отправки"],
    ["geoWarn", "📍 Предупреждать, если в тексте координаты или ссылка на карту", ""],
    ["torWatch", "🧅 Показывать, включён ли Tor (значок 🧅 вверху)", "Для проверки VortexGram спрашивает свой IP у ipify.org и список Tor у torproject.org"],
    ["silent", "🔕 Отправлять без звука", "У получателя не будет звука уведомления"],
    ["noPreview", "🔗 Без превью ссылок", ""],
  ]);
  const nt = document.createElement("div"); nt.className = "field";
  nt.innerHTML = `<b>🔔 Когда VortexGram закрыт или iPad заблокирован</b>
    <div class="hint">Уведомления приходят через серверы Telegram, как у настоящего приложения: на экране блокировки, баннером сверху и красным счётчиком на значке.${isIOS ? " На iPad — только если VortexGram открыт с экрана «Домой»." : ""}</div>
    <button id="pushbtn" style="margin-top:.4em">${S.push ? "🔕 Выключить" : "🔔 Включить"}</button> <button id="pushtest" style="margin-top:.4em">🧪 Проверить уведомления</button>${IS_DESKTOP ? "" : ` <button id="pushsrv" style="margin-top:.4em">🚀 ${S.pushKey ? "Push-сервер ✅" : "Свой push-сервер (надёжно)"}</button>`}
    <div style="margin-top:.7em"><b>🎵 Звук уведомления</b> <span class="hint">(звучит в открытом приложении; у закрытого iPad играет системный звук)</span></div>
    <select id="sndsel" style="margin-top:.3em">${Object.keys(NOTIF_SOUNDS).map((n) => `<option ${n === S.notifSound ? "selected" : ""}>${n}</option>`).join("")}</select>`;
  d.append(nt);
  nt.querySelector("#sndsel").onchange = (e) => { S.notifSound = e.target.value; save(); playNotif(S.notifSound); };
  nt.querySelector("#pushtest").onclick = () => pushCheck();
  nt.querySelector("#pushsrv")?.addEventListener("click", pushServerSetup);
  nt.querySelector("#pushbtn").onclick = async (e) => { e.target.disabled = true; if (S.push) await disablePush(); else await enablePush(true); e.target.disabled = false; e.target.textContent = S.push ? "🔕 Выключить" : "🔔 Включить"; };
  const pin = document.createElement("div"); pin.className = "field";
  pin.innerHTML = `<b>🔒 Замок приложения</b><input id="pinnew" type="password" autocomplete="new-password" placeholder="${vaultMeta() || S.pinHash ? "Пароль стоит — впиши новый или оставь пустым" : "Новый пароль (пусто — без замка)"}" style="margin:.4em 0"><div class="hint">Только цифры — на экране блокировки будут кнопки с защитой от подсматривания. Буквы — обычное поле.</div>
    <div>Автоблокировка через минут (0 — выкл): <input id="al" type="number" min="0" value="${S.autolockMin}" style="width:6em"></div>
    <label class="ck" style="margin-top:.5em"><input type="checkbox" id="antipeek" ${S.antiPeek ? "checked" : ""}><span>🙈 Защита от подсматривания<br><span class="hint">кнопки каждый раз перемешаны, не подсвечиваются, длина PIN не видна, тусклые цифры — со стороны не разобрать</span></span></label>
    <label class="ck" style="margin-top:.5em"><input type="checkbox" id="spydet" ${S.spyDetect ? "checked" : ""}><span>👀 Детектор подглядывающих<br><span class="hint">пока вводишь пароль, фронтальная камера смотрит, нет ли за тобой второго лица. Если есть — кнопки мгновенно гаснут. Всё на устройстве, видео никуда не уходит</span></span></label>
    <label class="ck" style="margin-top:.5em"><input type="checkbox" id="spylightchk" ${S.spyLight !== false ? "checked" : ""}><span>🌙 Ночной режим детектора — подсветка экраном<br><span class="hint">в темноте кадр для ИИ осветляется сам; если совсем темно — края экрана мягко светят, чтобы камера видела лица</span></span></label>
    <label class="ck" style="margin-top:.5em"><input type="checkbox" id="shieldchk" ${S.shield ? "checked" : ""}><span>🛡 Шторка для переписки<br><span class="hint">когда сворачиваешь приложение или переключаешься — чаты размыты, в списке приложений их не прочитать</span></span></label>
    <label class="ck" style="margin-top:.5em"><input type="checkbox" id="locksnd" ${S.lockSound !== false ? "checked" : ""}><span>🎵 Мелодия при входе<br><span class="hint">красивый звук, когда открываешь VortexGram паролем, Face ID или отпечатком (при беззвучном режиме не играет)</span></span></label>
    <button id="locksndt" style="margin-top:.3em">▶ Послушать мелодию входа</button>
    <div id="biobox"></div>
    <div style="margin-top:.6em">🧨 Стереть всё после неверных попыток: <select id="wipesel" style="width:auto">${[0, 5, 10, 15, 20].map((n) => `<option value="${n}" ${n === (S.wipeAfter ?? 10) ? "selected" : ""}>${n ? n + " попыток" : "никогда"}</option>`).join("")}</select></div>
    ${vaultMeta() ? '<button id="newrc" style="margin-top:.5em">🔑 Новый код восстановления</button>' : ""}
    <button id="zonesbtn" style="margin-top:.5em">📍 Места: дом, работа, чужие места</button>
    ${vaultMeta() || S.pinHash ? '<button id="pinoff" style="margin-top:.5em">Убрать пароль</button>' : ""}`;
  d.append(pin);
  pin.querySelector("#antipeek").onchange = (e) => { S.antiPeek = e.target.checked; save(); };
  pin.querySelector("#locksnd").onchange = (e) => { S.lockSound = e.target.checked; save(); if (e.target.checked) unlockChime(true); };
  pin.querySelector("#locksndt").onclick = () => unlockChime(true);
  pin.querySelector("#wipesel").onchange = (e) => { S.wipeAfter = +e.target.value; save(); };
  pin.querySelector("#zonesbtn").onclick = zonesDialog;
  pin.querySelector("#newrc")?.addEventListener("click", async () => {
    if (!VK) return; const m = vaultMeta(); const code = newRecoveryCode(); const raw = new Uint8Array(await crypto.subtle.exportKey("raw", VK));
    m.saltRc = b64u(rnd(16)); m.wrapRc = await aesEnc(await kdf(normCode(code), m.saltRc, m.iters), raw); raw.fill(0); vaultSet(m); showRecoveryCode(code);
  });
  pin.querySelector("#spylightchk").onchange = (e) => { S.spyLight = e.target.checked; save(); };
  pin.querySelector("#spydet").onchange = async (e) => {
    S.spyDetect = e.target.checked; save();
    if (S.spyDetect) { try { (await realGUMorNative({ video: { facingMode: "user" } })).getTracks().forEach((t) => t.stop()); toast("👀 Детектор включён"); } catch { S.spyDetect = false; e.target.checked = false; save(); toast("Нужно разрешить камеру"); } }
  };
  pin.querySelector("#shieldchk").onchange = (e) => { S.shield = e.target.checked; save(); };
  pin.querySelector("#pinoff")?.addEventListener("click", async () => {
    if (!(await modal("Убрать пароль?", "Сейф будет снят: данные снова будут храниться без шифрования.", [["Нет", false], ["Убрать", true]]))) return;
    localStorage.removeItem(VAULT_KEY); keyStore("del").catch(() => {}); VK = null; S.pinHash = ""; S.bioId = ""; S.pinLen = 0; save(); toast("Пароль и сейф убраны");
  });
  bioAvailable().then((okBio) => {
    const box = pin.querySelector("#biobox");
    if (!okBio && CHANNEL === "desktop") { box.innerHTML = ""; return; } // на ПК биометрии нет физически — пункт не показываю
    if (!okBio) { box.innerHTML = `<div class="hint" style="margin-top:.5em">Face ID / Touch ID на этом устройстве недоступны${isIOS && !isStandalone() ? " (на iPad — открой VortexGram с экрана «Домой»)" : ""}.</div>`; return; }
    box.innerHTML = `<label class="ck" style="margin-top:.5em"><input type="checkbox" id="biochk" ${S.bioId ? "checked" : ""} ${vaultMeta() || S.pinHash ? "" : "disabled"}><span>🔓 Разблокировка через ${bioName()}<br><span class="hint">${vaultMeta() || S.pinHash ? "пароль тоже остаётся — можно ввести его вместо" : "сначала задай пароль"}</span></span></label>`;
    box.querySelector("#biochk").onchange = async (e) => {
      if (e.target.checked) {
        try { if (vaultMeta()) await vaultBioEnroll(); else await bioEnroll(); toast("🔓 Вход через " + bioName() + " включён" + (vaultMeta()?.bioMode === "prf" ? " · ключ в Secure Enclave" : "")); }
        catch (err) { e.target.checked = false; toast(err?.name === "NotAllowedError" ? "Отменено" : "Не получилось: " + (err.message || err)); }
      } else { S.bioId = ""; const m = vaultMeta(); if (m) { delete m.wrapBio; delete m.wrapDev; delete m.prfSalt; vaultSet(m); keyStore("del").catch(() => {}); } save(); toast("Биометрия выключена — только пароль"); }
    };
  });
  return modal("Приватность и защита", d, [["Готово", true]]).then(async () => {
    const v = d.querySelector("#pinnew").value.trim(); S.autolockMin = Math.max(0, parseInt(d.querySelector("#al").value) || 0);
    if (v) {
      S.pinLen = /^\d+$/.test(v) ? v.length : 0; S.pinDigits = /^\d+$/.test(v); S.pinHash = "";
      if (vaultMeta() && VK) { toast("Меняю пароль…"); await vaultChangePassword(v); toast("🔒 Пароль изменён"); }
      else { toast("🔐 Создаю сейф — несколько секунд…"); const code = await vaultCreate(v); save(); showRecoveryCode(code); }
    }
    save();
    if (S.notifyNew && "Notification" in window && Notification.permission === "default") Notification.requestPermission();
  });
}
function rulesDialog() {
  S.rules.forEach((r) => { if (/смысл/i.test(r.trigger || "") && r.trigger.length > 20) r.trigger = "#бред"; }); save();
  const d = document.createElement("div");
  const draw = () => {
    d.innerHTML = `<div class="hint">Автоответ пишет <b>только тем, кого ты выбрал</b> в правиле. Остальным ничего не уходит. Работает, пока VortexGram открыт.</div>`;
    S.rules.forEach((r, i) => {
      const w = document.createElement("div"); w.className = "field"; w.style.cssText = "background:var(--bg);border-radius:12px;padding:.6em";
      const tgt = r.chats?.length ? r.chats.map((k) => chats.get(k)?.title || "чат").join(", ") : r.all ? "⚠ Всем в личке" : r.who ? r.who : "❗ никто не выбран — правило не работает";
      w.innerHTML = `<label class="ck"><input type="checkbox" ${r.on ? "checked" : ""}><span><b>${esc(tgt)}</b> · на ${r.trigger === "#бред" ? "бессмысленные сообщения" : "«" + esc(r.trigger || "любое") + "»"} → «${esc(r.reply)}»<br><span class="hint">${r.cooldown ? "не чаще раза в " + r.cooldown + " мин" : "на каждое сообщение"}</span></span></label><button>Удалить</button>`;
      w.querySelector("input").onchange = (e) => { r.on = e.target.checked; save(); };
      w.querySelector("button").onclick = () => { S.rules.splice(i, 1); save(); draw(); };
      d.append(w);
    });
    const add = document.createElement("button"); add.className = "main"; add.textContent = "+ Новое правило";
    add.onclick = async () => {
      const picked = await pickChats(); if (!picked) return;
      const trigger = await ask("На что отвечать", "Варианты:\n• пусто — на любое сообщение\n• слова через | — например: привет|ку|здарова\n• #бред — на бессмысленные сообщения (одна буква, «фывап», «ыыыы», набор букв)"); if (trigger === null) return;
      const reply = await ask("Ответ", "Текст автоответа:", { multiline: true }); if (!reply) return;
      const cd = await ask("Как часто", "Не чаще чем раз в сколько минут? (0 — отвечать на каждое сообщение)", { value: "10" }); if (cd === null) return;
      S.rules.push({ on: true, chats: picked === "all" ? [] : picked, all: picked === "all", trigger: trigger.trim(), reply, privateOnly: true, cooldown: Math.max(0, parseFloat(cd) || 0) }); save(); draw();
    };
    d.append(add);
  };
  draw();
  return modal("🤖 Автоответы", d, [["Готово", true]]);
}
// выбор, кому отвечать: галочки у конкретных людей
async function pickChats() {
  const d = document.createElement("div");
  d.innerHTML = `<input placeholder="🔎 Поиск" style="margin-bottom:.5em"><div class="pk" style="max-height:45vh;overflow:auto"></div>
    <label class="ck" style="margin-top:.6em"><input type="checkbox" id="pkall"><span>⚠ Всем в личных сообщениях</span></label>`;
  const box = d.querySelector(".pk"), sel = new Set();
  const draw = (q = "") => {
    box.innerHTML = "";
    [...chats.values()].filter((c) => c.isUser && c.title.toLowerCase().includes(q.toLowerCase())).slice(0, 80).forEach((c) => {
      const l = document.createElement("label"); l.className = "ck";
      l.innerHTML = `<input type="checkbox" ${sel.has(c.key) ? "checked" : ""}><span>${esc(c.title)}</span>`;
      l.querySelector("input").onchange = (e) => e.target.checked ? sel.add(c.key) : sel.delete(c.key);
      box.append(l);
    });
  };
  d.querySelector("input").oninput = (e) => draw(e.target.value); draw();
  if (!(await modal("Кому отвечать", d, [["Отмена", null], ["Дальше", true]]))) return null;
  if (d.querySelector("#pkall").checked) return "all";
  if (!sel.size) { toast("Никто не выбран"); return null; }
  return [...sel];
}
async function deletedDialog() {
  const list = (await dbDeleted()).sort((a, b) => b.date - a.date).slice(0, 200);
  const d = document.createElement("div");
  if (!list.length) d.textContent = "Пока ничего не удаляли. VortexGram запоминает сообщения, пока он открыт.";
  for (const r of list) { const w = document.createElement("div"); w.className = "field"; w.style.cssText = "background:var(--bg);border-radius:12px;padding:.5em .7em";
    w.innerHTML = `<div class="hint">${esc(chats.get(r.chat)?.title || "чат")} · ${esc(r.from)} · ${dayLabel(r.date)} ${fmtTime(r.date)}</div><div style="color:var(--red)">${esc(r.text || KIND_LABEL[r.kind] || "")}</div>`; d.append(w); }
  return modal("🗑 Удалённые сообщения", d, [["Очистить память", "clear"], ["OK", true]]).then(async (v) => { if (v === "clear" && (await modal("Очистить?", "Удалить из памяти VortexGram все сохранённые сообщения?", [["Нет", false], ["Да", true]]))) { await dbClear(); toast("Очищено"); } });
}
/* 👁 примерка праздничных тем (режим разработчика): включается всё как в сам праздник, ✕ — обратно к сегодняшнему */
async function tryHolidayDialog() {
  if (!HOLmod) { try { HOLmod = await import("./holidays.js?v=" + APP_VERSION); } catch { return toast("⚠️ Праздники не загрузились"); } }
  if (S.holidays === false) { S.holidays = true; save(); }
  if (!HOL) startHolidaysLater();
  const d = document.createElement("div"), now = new Date(), next = HOLmod.upcoming(now, 60);
  d.innerHTML = `<div class="hint">Тема включится целиком: фон, украшения, музыка, гости, ёлка, экран пароля. Снизу будет плашка: ◀ ▶ другой праздник, «📅 +год» (каждый год тема своя), «✕ Выйти» — и вернётся тема по сегодняшнему дню.</div><div id="trl" style="display:flex;flex-direction:column;gap:.35em;margin-top:.6em"></div>`;
  const l = d.querySelector("#trl");
  for (const h of HOLmod.ALL) { const n = next.find((x) => x.id === h.id), b = document.createElement("button");
    b.textContent = `${h.name}${n ? " · " + n.day.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) : ""}`;
    b.onclick = () => { document.querySelectorAll(".modal").forEach((m) => m.remove()); setTimeout(() => { if (!HOL?.tryOn?.(h.id)) toast("⚠️ Эту тему не получилось включить"); }, 200); }; l.append(b); }
  return modal("👁 Примерить тему", d, [["Закрыть", true]]);
}
function settingsDialog() {
  const d = document.createElement("div");
  d.innerHTML = `<div class="field">Размер текста: <b id="fsv">${S.fontSize}</b><input type="range" id="fs" min="12" max="34" value="${S.fontSize}"></div>` +
    (CHANNEL === "desktop" ? `<div class="field"><b>🖥 Размер всего окна</b> <span class="hint" id="dzv"></span><div style="display:flex;gap:.5em;margin-top:.4em">
      <button id="dzm">➖ Мельче</button><button id="dz0">Средне</button><button id="dzp">➕ Крупнее</button></div></div>` : "");
  d.append(checks([["contrast", "◐ Высокий контраст (жёлтый на чёрном)", "Для плохого зрения"]]));
  if (CHANNEL === "desktop") d.append(pcSettingsBlock());
  const aiBox = document.createElement("div"); aiBox.className = "field";
  if (S.aiModelUser && looksKey(S.aiModelUser)) { if (!S.aiKey) S.aiKey = S.aiModelUser; S.aiModelUser = ""; S.aiModels = {}; save(); }
  aiBox.innerHTML = `<b>🤖 Ключ ИИ</b><div class="hint">Вставь ключ любого ИИ — остальное приложение сделает само. Можно вставить несколько ключей через пробел: кончится лимит у одного — возьму следующий.</div>
    <input id="aik" type="text" name="vg-ai-key" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" style="-webkit-text-security:disc" placeholder="${S.aiKey ? "ключ сохранён ✅ — вставь новый, чтобы заменить" : "вставь ключ сюда"}" autocomplete="off">
    <div class="hint" id="aist" style="margin-top:.3em">${S.aiKey && S.aiOk ? "✅ " + esc(AIP[S.aiOk]?.name || S.aiOk) : ""}</div>
    <details style="margin-top:.3em"><summary class="hint">Дополнительно</summary>
    <div style="margin-top:.4em">Сервис: <select id="aip"><option value="auto">Узнать по ключу (авто)</option>${Object.entries(AIP).map(([id, p]) => `<option value="${id}">${esc(p.name)}</option>`).join("")}</select></div>
    <input id="aib" placeholder="Адрес сервиса: https://…/v1" style="margin-top:.4em;display:none" autocomplete="off" value="${esc(S.aiBase || "")}">
    <input id="aim" name="vg-ai-model" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" placeholder="Модель — пусто: выберу сам" style="margin-top:.4em" autocomplete="off" value="${esc(S.aiModelUser || "")}">
    <button id="aitest" style="margin-top:.4em">🧪 Проверить ещё раз</button></details>`;
  d.append(aiBox);
  const acc = document.createElement("div"); acc.className = "field";
  acc.innerHTML = `<b>Аккаунт:</b> ${isBot ? "🤖 " : ""}${esc([me?.firstName, me?.lastName].filter(Boolean).join(" "))} ${me?.username ? "@" + esc(me.username) : ""}<br><button id="logout" style="margin-top:.4em">🚪 Выйти из аккаунта на этом устройстве</button>`;
  d.append(acc);
  const accs = document.createElement("div"); accs.className = "field";
  accs.innerHTML = `<b>👥 Аккаунты и боты</b><div class="hint">Нажми, чтобы переключиться.</div>`;
  for (const a of S.accounts) {
    const b = document.createElement("button"); b.style.cssText = "display:block;width:100%;margin-top:.3em;text-align:left";
    b.textContent = (a.id === S.curAcc ? "✅ " : "") + a.name + (a.user ? " @" + a.user : "");
    b.onclick = () => { if (a.id === S.curAcc) return; S.session = a.session; S.curAcc = a.id; save(); location.reload(); };
    accs.append(b);
  }
  const add = document.createElement("button"); add.style.marginTop = ".5em"; add.textContent = "➕ Добавить аккаунт или 🤖 бота";
  add.onclick = () => { S.session = ""; save(); location.reload(); };
  accs.append(add); d.append(accs);
  if (CHANNEL === "desktop") {
    const show = () => { d.querySelector("#dzv").textContent = S.fontSize === 16 ? "(средний)" : S.fontSize < 16 ? "(мельче)" : "(крупнее)"; d.querySelector("#fsv").textContent = S.fontSize; d.querySelector("#fs").value = S.fontSize; };
    const step = (k) => { let i = DESK_SIZES.indexOf(S.fontSize); if (i < 0) i = 3; i = k === 0 ? 3 : Math.max(0, Math.min(DESK_SIZES.length - 1, i + k)); S.fontSize = DESK_SIZES[i]; save(); applyLook(); show(); };
    d.querySelector("#dzm").onclick = () => step(-1); d.querySelector("#dz0").onclick = () => step(0); d.querySelector("#dzp").onclick = () => step(1); show();
  }
  { const sel = d.querySelector("#aip"), base = d.querySelector("#aib"); sel.value = S.aiProv || "auto"; const sh = () => { base.style.display = sel.value === "custom" || sel.value === "local" ? "" : "none"; base.placeholder = sel.value === "local" ? "Адрес (по умолчанию http://localhost:11434/v1)" : "Адрес сервиса: https://…/v1"; }; sh();
    const apply = () => { const mm = d.querySelector("#aim"); if (looksKey(mm.value.trim())) { if (!d.querySelector("#aik").value.trim()) d.querySelector("#aik").value = mm.value.trim(); mm.value = ""; } if (S.aiModelUser && looksKey(S.aiModelUser)) S.aiModelUser = ""; const k = d.querySelector("#aik").value.trim(); if (k) { S.aiKey = k; S.aiOk = ""; S.aiModels = {}; S.aiKeyIdx = 0; } S.aiProv = sel.value; S.aiBase = base.value.trim(); const m = d.querySelector("#aim").value.trim(); if (m !== (S.aiModelUser || "")) S.aiModels = {}; S.aiModelUser = m; save(); };
    sel.onchange = () => { sh(); S.aiOk = ""; };
    d.querySelector("#aitest").onclick = async () => { apply(); d.querySelector("#aik").value = ""; d.querySelector("#aik").placeholder = "ключ сохранён ✅ — вставь новый, чтобы заменить"; const st = d.querySelector("#aist"); st.textContent = "⏳ Проверяю ключ…";
      try { const r = await ai("Ответь одним коротким словом по-русски.", "Скажи: работает"); st.textContent = r == null ? "" : `✅ Ключ работает: ${AIP[S.aiOk]?.name || S.aiOk}${S.aiModels?.[S.aiOk] || S.aiModelUser ? " · " + (S.aiModelUser || S.aiModels[S.aiOk]) : ""}`; }
      catch (e) { st.textContent = "❌ " + String(e.message || e).slice(0, 140); } };
    const key = d.querySelector("#aik"); let tm = 0; // вставил ключ — сразу сохраняю и проверяю
    key.addEventListener("input", () => { clearTimeout(tm); if (key.value.trim().length >= 12) tm = setTimeout(() => d.querySelector("#aitest").click(), 600); });
    d.__aiApply = apply; }
  d.querySelector("#fs").oninput = (e) => { S.fontSize = Number(e.target.value); d.querySelector("#fsv").textContent = S.fontSize; save(); applyLook(); };
  d.querySelector("#logout").onclick = async () => { if (await modal("Выйти?", "VortexGram выйдет из этого аккаунта на этом устройстве.", [["Нет", false], ["Выйти", true]])) { try { await client.invoke(new TG.Api.auth.LogOut()); } catch { /* */ } await dbClear(); S.accounts = S.accounts.filter((a) => a.id !== S.curAcc); const nx = S.accounts[0]; S.session = nx ? nx.session : ""; S.curAcc = nx ? nx.id : ""; save(); location.reload(); } };
  return modal("⚙ Настройки", d, [["Готово", true]]).then(() => { const k = d.querySelector("#aik").value.trim(); d.__aiApply?.(); if (k) toast("Ключ ИИ сохранён"); });
}
// ---------- 🛠 режим разработчика (скрыт от обычных пользователей) ----------
// Включается: 7 касаний по логотипу на экране входа или по заголовку окна «⬆️ Обновления».
// Даёт официальные тестовые серверы Telegram: аккаунты создаются без SIM (номера 99966XYYYY, код — цифра DC 5 раз).
function devTapper(el) {
  if (!el) return; let n = 0, t = 0;
  el.addEventListener("click", () => { if (Date.now() - t > 4000) n = 0; t = Date.now(); if (++n >= 7) { n = 0; devUnlock(); } });
}
// касания по окну «⬆️ Обновления» (по тексту или заголовку, не по кнопке) — 7 раз за 6 секунд
let devTaps = 0, devT0 = 0;
document.addEventListener("click", (e) => {
  const box = e.target.closest?.(".modal > div"); if (!box || e.target.closest("button")) return;
  if (!/Обновления/.test(box.querySelector("h2")?.textContent || "")) return;
  if (Date.now() - devT0 > 6000) devTaps = 0; devT0 = Date.now();
  if (++devTaps >= 7) { devTaps = 0; document.querySelectorAll(".modal").forEach((m) => m.remove()); devUnlock(); }
}, true);
// и по самому пункту меню «⬆️ Обновления»: 5 раз за 30 секунд
let devMenuN = 0, devMenuT = 0;
function devMenuTap() {
  if (Date.now() - devMenuT > 30000) devMenuN = 0; devMenuT = Date.now();
  if (++devMenuN >= 5) { devMenuN = 0; document.querySelectorAll(".modal").forEach((m) => m.remove()); devUnlock(); return true; }
  return false;
}
async function devUnlock() {
  if (S.dev) return devDialog();
  if (!(await modal("🛠 Режим разработчика", "Скрытые инструменты для разработчиков VortexGram: тестовые серверы Telegram, тестовые аккаунты без SIM-карт.\n\nОбычным пользователям это не нужно. Включить?", [["Нет", false], ["Включить", true]]))) return;
  S.dev = true; save(); toast("🛠 Режим разработчика включён — пункт «🛠 Разработчик» в меню ☰", 4000); devDialog();
}
async function setTestEnv(on) {
  if (on === !!S.testEnv) return;
  if (on) { S.realSession = S.session; S.session = S.testSession || ""; S.testEnv = true; }
  else { S.testSession = S.session; S.session = S.realSession || ""; S.realSession = ""; S.testEnv = false; }
  save(); location.hash = ""; location.reload();
}
// 🧪 тестовые «люди»: номер — только официальный тестовый (99966XYYYY, Telegram другие на тест-серверах не принимает),
// а имя и страна — любые, чтобы в переписке было видно, кто есть кто.
const TEST_PEOPLE = [["🇺🇦", "Олена", "Коваленко"], ["🇺🇸", "John", "Smith"], ["🇩🇪", "Lukas", "Müller"], ["🇵🇱", "Kasia", "Nowak"], ["🇬🇧", "Emily", "Clark"], ["🇫🇷", "Léa", "Martin"], ["🇯🇵", "Yuki", "Tanaka"], ["🇧🇷", "Ana", "Silva"], ["🇮🇹", "Marco", "Rossi"], ["🇪🇸", "Lucía", "García"], ["🇨🇦", "Noah", "Tremblay"], ["🇰🇷", "Min-jun", "Kim"]];
const DC_PLACE = { 1: "дата-центр 1 · Америка", 2: "дата-центр 2 · Европа", 3: "дата-центр 3 · Америка" };
async function pickTestAccount() {
  const used = new Set((S.testAccounts || []).map((x) => x.phone));
  const pool = TEST_PEOPLE.slice().sort(() => Math.random() - 0.5).slice(0, 8).map((p, i) => {
    let ph; do { ph = "999662" + String(Math.floor(Math.random() * 10000)).padStart(4, "0"); } while (used.has(ph)); return { p, ph };
  });
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint" style="margin-bottom:.5em">Выбери, кем будет новый тестовый аккаунт. Номер создастся на тестовом сервере Telegram, код подставится сам.</div>
    ${pool.map((x, i) => `<button data-i="${i}" style="display:flex;justify-content:space-between;width:100%;margin:.25em 0;text-align:left"><span>${x.p[0]} <b>${esc(x.p[1] + " " + x.p[2])}</b></span><span style="color:var(--dim)">+${x.ph.slice(0, 5)} ${x.ph[5]} ${x.ph.slice(6)}</span></button>`).join("")}
    <button id="tpown" class="flat" style="margin-top:.3em">✏️ Своё имя…</button>`;
  let chosen = null;
  d.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { chosen = pool[+b.dataset.i]; document.querySelector(".modal:last-child .btns button")?.click(); }));
  d.querySelector("#tpown").onclick = async () => { const n = (await ask("Имя тестового аккаунта", "Имя и фамилия:", "Тест"))?.trim(); if (n) { const [f, ...l] = n.split(" "); chosen = { p: ["", f, l.join(" ")], ph: pool[0].ph }; document.querySelector(".modal:last-child .btns button")?.click(); } };
  await modal("🎲 Новый тестовый аккаунт", d, [["Закрыть", null]]);
  if (!chosen) return;
  // текущий тестовый аккаунт сохраняю в список — к нему можно вернуться одним касанием
  if (S.testPhone && S.session) { const ta = (S.testAccounts || []).find((x) => x.phone === S.testPhone); if (ta) ta.session = S.session; }
  S.testWant = chosen.ph; S.testName = [chosen.p[1], (chosen.p[2] + " " + chosen.p[0]).trim()]; S.session = ""; S.testPhone = "";
  save(); location.hash = "test"; location.reload();
}
function switchTestAccount(phone) {
  const ta = (S.testAccounts || []).find((x) => x.phone === phone); if (!ta) return;
  if (S.testPhone && S.session) { const cur = S.testAccounts.find((x) => x.phone === S.testPhone); if (cur) cur.session = S.session; }
  S.session = ta.session || ""; S.testPhone = phone; if (!ta.session) S.testWant = phone;
  save(); location.hash = ta.session ? "" : "test"; location.reload();
}
async function devDialog() {
  const d = document.createElement("div"), t = !!S.testEnv;
  d.innerHTML = `<div class="hint">Сейчас: ${t ? "🧪 <b>тестовые серверы Telegram</b>" : "🟢 <b>обычный Telegram</b>"}</div>
    ${t ? `<div class="hint" style="margin:.5em 0">Мой тестовый номер: <b>${S.testPhone ? "+" + esc(S.testPhone) : "—"}</b>${S.testPhone ? ` (код входа: ${S.testPhone[5].repeat(5)})` : ""}</div>` : ""}
    <div style="display:flex;flex-direction:column;gap:.4em;margin-top:.5em">
      ${t ? `${(S.testAccounts || []).length ? `<div class="hint">👥 Мои тестовые аккаунты (касание — переключиться):</div>${S.testAccounts.map((x) => `<button data-acc="${esc(x.phone)}" style="text-align:left">${x.phone === S.testPhone ? "✅ " : ""}<b>${esc(x.name)}</b> · +${esc(x.phone)}</button>`).join("")}` : ""}
             <button id="dvwrite">➕ Написать тестовому номеру</button><button id="dvnew" class="main">🎲 Новый тестовый аккаунт (выбрать из списка)</button><button id="dvreal">↩️ Вернуться в обычный Telegram</button>`
          : `<button id="dvtest" class="main">🧪 Перейти на тестовые серверы</button>`}
      <button id="dvtry">👁 Примерить праздничную тему</button>
      <button id="dvhide" class="flat">🙈 Скрыть режим разработчика</button></div>
    <div class="hint" style="margin-top:.6em">🧪 Тестовая среда — официальная отдельная копия Telegram для разработчиков. Обычный аккаунт и чаты не затрагиваются, при возврате всё на месте. Тестовые аккаунты может открыть любой, кто знает номер, — ничего личного там не храни.</div>`;
  const p = modal("🛠 Разработчик", d, [["Закрыть", null]]);
  d.querySelector("#dvtest")?.addEventListener("click", () => setTestEnv(true));
  d.querySelector("#dvreal")?.addEventListener("click", () => setTestEnv(false));
  d.querySelector("#dvtry").onclick = () => tryHolidayDialog();
  d.querySelector("#dvhide").onclick = () => { S.dev = false; save(); document.querySelectorAll(".modal").forEach((m) => m.remove()); toast("Режим разработчика скрыт. Вернуть: 7 касаний по заголовку «⬆️ Обновления»", 4000); };
  d.querySelector("#dvnew")?.addEventListener("click", pickTestAccount);
  d.querySelectorAll("[data-acc]").forEach((b) => (b.onclick = () => { if (b.dataset.acc !== S.testPhone) switchTestAccount(b.dataset.acc); }));
  d.querySelector("#dvwrite")?.addEventListener("click", async () => {
    const n = ((await ask("Написать тестовому номеру", "Номер вида 99966XYYYY:")) || "").replace(/\D/g, ""); if (!n) return;
    try {
      const r = await client.invoke(new TG.Api.contacts.ImportContacts({ contacts: [new TG.Api.InputPhoneContact({ clientId: Math.floor(Math.random() * 2 ** 31), phone: n, firstName: "Тест", lastName: n.slice(-4) })] }));
      const u = r.users?.[0]; if (!u) return info("Не найден", "Такого тестового аккаунта нет — пусть он сначала зайдёт на тестовые серверы.");
      document.querySelectorAll(".modal").forEach((m) => m.remove());
      await loadChats?.(); const c = [...chats.values()].find((x) => String(x.entity?.id) === String(u.id));
      if (c) openChat(c); else toast("Контакт добавлен: «Тест " + n.slice(-4) + "» — напиши ему из списка чатов", 4000);
    } catch (e) { info("Ошибка", e.message); }
  });
  await p;
}
// ---------- 🔑 резервный ключ входа ----------
// Чтобы при новом входе не мучиться с кодами и облачным паролем: зашифрованная копия входа (сессии) в файле/тексте.
// Шифр: PBKDF2-SHA-256 (600 000 раундов) + AES-256-GCM. Без кодового слова ключ бесполезен.
async function keyFromPass(pass, salt) {
  const base = await crypto.subtle.importKey("raw", te.encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function backupKeyDialog() {
  if (isBot || !S.session) return info("🔑 Резервный ключ", "Сначала войди в свой аккаунт.");
  if (!(await modal("🔑 Резервный ключ входа", "Это зашифрованная копия твоего входа. Если VortexGram когда-нибудь «вылетит» из аккаунта, удалится или ты поставишь его на новый iPad — войдёшь этим ключом за 10 секунд: без кода из Telegram и без облачного пароля.\n\n⚠️ Ключ + кодовое слово = доступ к твоему Telegram. Храни ключ (файл) и кодовое слово ОТДЕЛЬНО, никому не давай.\n\n⚠️ Открывай ключ, только когда на старом устройстве VortexGram уже не работает (потерян, удалён, вылетел из аккаунта). Если один и тот же вход работает на двух устройствах сразу, Telegram может выкинуть оба.\n\nКлюч перестанет работать, если завершить сеанс «VortexGram Web» в Telegram → Устройства.", [["Отмена", false], ["Создать", true]]))) return;
  const p1 = await ask("Кодовое слово", "Придумай кодовое слово для ключа (минимум 10 символов, буквы и цифры). Его можно записать на листочек — но храни отдельно от ключа.", { password: true });
  if (!p1) return; const wk = codeWordWeak(p1); if (wk) return info("Кодовое слово", "Кодовое слово слабое: " + wk + ".\n\nПример сильного: «Кот-Барсик-2019-Киев». Без него ключ не открыть, поэтому оно должно быть надёжным.");
  const p2 = await ask("Ещё раз", "Повтори кодовое слово:", { password: true });
  if (p1 !== p2) return info("Кодовое слово", "Не совпало — попробуй ещё раз.");
  toast("Шифрую…", 3000);
  const me = await client.getMe().catch(() => null);
  const salt = rnd(16), key = await keyFromPass(p1, salt);
  const body = await aesEnc(key, te.encode(JSON.stringify({ v: 1, apiId: S.apiId, apiHash: S.apiHash, session: client.session.save() || S.session, name: me ? [me.firstName, me.lastName].filter(Boolean).join(" ") : "", created: Date.now() })));
  const text = "VGKEY1." + b64u(salt) + "." + body;
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint">Сохрани ключ одним из способов (лучше двумя):</div>
    <div style="display:flex;gap:.4em;flex-wrap:wrap;margin:.5em 0"><button id="bkfile">💾 Сохранить файлом</button><button id="bkcopy">📋 Скопировать текстом</button><button id="bkmail">📧 На резервную почту</button><button id="bksplit">🧩 Разделить на 3 части</button></div>
    <div class="hint">• Файл — в «Файлы» → iCloud Drive или на флешку.<br>• Текст — в «Заметки» с паролем или распечатать.<br>• Кодовое слово — отдельно (листочек, «Пароли»).</div>`;
  d.querySelector("#bkfile").onclick = async () => {
    const f = new File([text], "VortexGram-vhod.vgkey", { type: "text/plain" });
    if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: "Ключ входа VortexGram" }).catch(() => {});
    else { const l = document.createElement("a"); l.href = URL.createObjectURL(f); l.download = f.name; l.click(); }
  };
  d.querySelector("#bkcopy").onclick = async (e) => { try { await navigator.clipboard.writeText(text); e.target.textContent = "✅ Скопировано"; } catch { await ask("Ключ", "Выдели и скопируй:", { value: text, multiline: true }); } };
  d.querySelector("#bkmail").onclick = () => mailKey(text, p1);
  d.querySelector("#bksplit").onclick = () => splitKeyDialog(text);
  S.bkAt = Date.now(); save();
  await modal("🔑 Ключ создан", d, [["Готово", true]]);
}
// ---------- 🛡 защита аккаунта: облачный пароль + резервная почта + резервный ключ ----------
// Что уходит на почту: ТОЛЬКО зашифрованный ключ (без кодового слова он — случайные буквы) и коды Telegram для
// восстановления облачного пароля. Никогда: кодовое слово, облачный пароль, коды входа, сессия в открытом виде.
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
const maskEmail = (e) => { const [a, b] = String(e).split("@"); return b ? a.slice(0, 2) + "•••@" + b : ""; };
function codeWordWeak(w, email = "") { // сильное кодовое слово — главное, что защищает ключ, если почту взломают
  if (w.length < 10) return "минимум 10 символов";
  if (!/[a-zа-яёіїєґ]/i.test(w) || !/\d/.test(w)) return "нужны и буквы, и цифры";
  if (/^(.)\1+$/.test(w) || /0123|1234|2345|3456|4567|5678|6789|qwerty|йцукен|password|пароль/i.test(w)) return "слишком простое (подряд идущие цифры или буквы)";
  const loc = email.split("@")[0].toLowerCase(); if (loc.length > 3 && w.toLowerCase().includes(loc)) return "не используй в нём адрес почты";
  return "";
}
// 📧 отправка письма самому себе: Gmail / Outlook / «Поделиться» / Почта Apple; запоминает, что сработало
const MAIL_WAYS = {
  gmail: { t: "Gmail", app: (to, su, b) => `googlegmail:///co?to=${encodeURIComponent(to)}&subject=${encodeURIComponent(su)}&body=${encodeURIComponent(b)}`, web: (to, su, b) => `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(su)}&body=${encodeURIComponent(b)}` },
  outlook: { t: "Outlook", app: (to, su, b) => `ms-outlook://compose?to=${encodeURIComponent(to)}&subject=${encodeURIComponent(su)}&body=${encodeURIComponent(b)}`, web: (to, su, b) => `https://outlook.live.com/mail/0/deeplink/compose?to=${encodeURIComponent(to)}&subject=${encodeURIComponent(su)}&body=${encodeURIComponent(b)}` },
  share: { t: "Поделиться" },
  mail: { t: "Почта (системная)" },
};
const isTouchDev = () => /iPad|iPhone|iPod|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
function openUrlQuiet(url) { const a = document.createElement("a"); a.href = url; a.rel = "noopener"; if (/^https?:/.test(url)) a.target = "_blank"; document.body.appendChild(a); a.click(); a.remove(); }
// ушли ли мы в другое приложение за ms (страница спряталась) — значит, открылось
const leftApp = (ms) => new Promise((res) => { if (document.hidden) return res(true); let done = false; const on = () => { if (document.hidden && !done) { done = true; res(true); } }; document.addEventListener("visibilitychange", on); window.addEventListener("pagehide", on); setTimeout(() => { if (!done) { done = true; document.removeEventListener("visibilitychange", on); res(false); } }, ms); });
async function sendMailTo(to, subject, body, opts = {}) {
  const tryWay = async (w) => {
    if (w === "share") { if (!navigator.share) return false; try { await navigator.share({ title: subject, text: (to ? "Кому: " + to + "\n\n" : "") + body }); return true; } catch (e) { return e?.name === "AbortError" ? "cancel" : false; } }
    if (w === "mail") { openUrlQuiet("mailto:" + encodeURIComponent(to) + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body)); return isTouchDev() ? await leftApp(4000) : true; }
    const m = MAIL_WAYS[w]; if (!m) return false;
    if (!isTouchDev()) { openUrlQuiet(m.web(to, subject, body)); return true; } // ПК: веб-версия в новой вкладке
    openUrlQuiet(m.app(to, subject, body)); return await leftApp(4000);
  };
  // запомненный способ — сразу
  if (S.mailWay && !opts.choose) { const r = await tryWay(S.mailWay); if (r === true || r === "cancel") return r === true; toast("Не открылось через " + MAIL_WAYS[S.mailWay].t + " — выбери другой способ", 3500); }
  const dom = (to.split("@")[1] || "").toLowerCase();
  const order = /gmail|googlemail/.test(dom) ? ["gmail", "share", "outlook", "mail"] : /outlook|hotmail|live\.|msn/.test(dom) ? ["outlook", "share", "gmail", "mail"] : ["share", "gmail", "outlook", "mail"];
  const ico = { gmail: "📨", outlook: "📬", share: "📤", mail: "✉️" };
  const sub = { gmail: isTouchDev() ? "Откроет приложение Gmail" : "Откроет Gmail в браузере", outlook: isTouchDev() ? "Откроет приложение Outlook" : "Откроет Outlook в браузере", share: "Выбери любое приложение: Gmail, Почта, Заметки…", mail: "Встроенная почта устройства" };
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint">Через что отправить письмо${to ? " на <b>" + esc(to) + "</b>" : ""}? Запомню выбор — дальше одна кнопка.</div><div style="display:flex;flex-direction:column;gap:.5em;margin-top:.6em">`
    + order.filter((w) => w !== "share" || navigator.share).map((w, i) => `<button class="lgbtn" data-way="${w}">${ico[w]}<span>${MAIL_WAYS[w].t}${i === 0 ? " — советую" : ""}<small>${sub[w]}</small></span></button>`).join("")
    + `<button class="lgbtn" data-way="copy">📋<span>Скопировать текст<small>Вставишь в письмо сам</small></span></button></div>`;
  const copyIt = async () => { try { await navigator.clipboard.writeText((to ? "Кому: " + to + "\nТема: " + subject + "\n\n" : "") + body); toast("📋 Скопировано — открой почту, «Написать» и вставь", 4500); } catch { toast("Не удалось скопировать"); } return "cancel"; };
  let chosen = null;
  const mp = modal("📧 Отправить на почту", d, [["Отмена", null]]);
  // открываю прямо в нажатии: iPad пускает в «Поделиться» и в другие приложения только сразу после касания
  d.querySelectorAll("[data-way]").forEach((b) => (b.onclick = () => { const w = b.dataset.way; chosen = { w, p: w === "copy" ? copyIt() : tryWay(w) }; d.closest(".modal")?.querySelector(".btns button")?.click(); }));
  await mp;
  if (!chosen) return false;
  const pick = chosen.w, r = await chosen.p;
  if (r === true) { S.mailWay = pick; save(); toast("📧 Письмо открыто в " + MAIL_WAYS[pick].t + " — нажми «Отправить»", 4000); return true; }
  if (r === "cancel") return false;
  if (await modal("Не открылось", MAIL_WAYS[pick].t + (pick === "gmail" || pick === "outlook" ? " не установлен или не открылся." : " не сработала.") + "\n\nВыбрать другой способ?", [["Нет", false], ["Выбрать", true]])) return sendMailTo(to, subject, body, { choose: true });
  return false;
}
async function mailKey(text, word = "") {
  let to = S.recEmail || "";
  if (!to) { to = ((await ask("📧 Резервная почта", "На какую почту отправить зашифрованную копию ключа? Лучше — твоя личная почта с паролем и двухфакторной защитой.", { value: "" })) || "").trim(); if (!to) return; }
  if (!EMAIL_RE.test(to)) return info("📧 Почта", "Похоже, адрес с ошибкой. Пример: name@gmail.com");
  const weak = word ? codeWordWeak(word, to) : "";
  if (weak && !(await modal("⚠️ Кодовое слово слабое", "Ключ на почте защищает только кодовое слово, а оно " + weak + ".\n\nЕсли почту взломают, слабое слово могут подобрать. Лучше создай ключ заново с более сильным словом.", [["Отмена", false], ["Всё равно отправить", true]]))) return;
  S.recEmail = to; save();
  const body = "Резервная копия входа VortexGram (зашифрована).\n\nБез кодового слова она бесполезна: это не пароль и не код — открыть её можно только в VortexGram → «🔑 Войти резервным ключом» + кодовое слово.\n\n⚠️ НИКОГДА не пиши кодовое слово в письмах, сообщениях и заметках рядом с этим ключом.\n\n" + text + "\n";
  return sendMailTo(to, "VortexGram — резервная копия (зашифрована)", body);
  toast("📧 Откроется Почта — нажми «Отправить» самому себе", 5000);
}
// 📧 помощник выбора почты: Telegram не отдаёт адрес целиком (даже владельцу) — только маску вида v•••@gmail.com.
// Показываю эти маски, подсказки телефона (над клавиатурой) и сверяю введённый адрес с маской — всё на устройстве.
const maskRe = (p) => new RegExp("^" + String(p).split(/\*+|•+/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".+") + "$", "i");
async function pickEmail(pw, opt = {}) {
  const masks = [];
  if (pw?.loginEmailPattern) masks.push(["почта для входа в Telegram", pw.loginEmailPattern]);
  if (pw?.emailUnconfirmedPattern) masks.push(["почта, которую ты начинал подключать (не подтверждена)", pw.emailUnconfirmedPattern]);
  const known = S.recEmail && EMAIL_RE.test(S.recEmail) ? S.recEmail : "";
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint">${opt.login ? "Telegram просит <b>почту для входа</b> — так он сейчас защищает новые номера вместо SMS. На неё придёт код." : "Почта для восстановления облачного пароля Telegram. Telegram пришлёт на неё код подтверждения."}${pw?.hasRecovery ? "<br><b>В Telegram уже есть резервная почта</b> — новая её заменит." : ""}</div>
    ${known || masks.length ? `<div class="hint" style="margin:.6em 0 .3em">Подсказки:</div><div class="emsug">${known ? `<button class="flat emchip" data-em="${esc(known)}">📧 ${esc(known)}<small>уже подключал в VortexGram</small></button>` : ""}${masks.map((m) => `<button class="flat emchip" data-mask="${esc(m[1])}">🔎 ${esc(m[1])}<small>${esc(m[0])} — допиши адрес полностью</small></button>`).join("")}</div>` : ""}
    <input id="emin" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" class="bigin" placeholder="name@gmail.com" style="margin-top:.5em" value="${esc(known)}">
    <div id="emok" class="hint" style="min-height:1.3em;margin-top:.3em"></div>
    ${"contacts" in navigator && "ContactsManager" in window ? '<button id="emcont" class="flat" style="margin-top:.2em">📇 Взять из моих контактов</button>' : ""}
    <div class="hint" style="margin-top:.5em;color:var(--dim)">💡 На iPhone/iPad твои почты появляются над клавиатурой — просто нажми нужную. Адрес никуда не отправляется, кроме Telegram.</div>`;
  const inp = d.querySelector("#emin"), ok = d.querySelector("#emok");
  const check = () => {
    const v = inp.value.trim();
    if (!v) { ok.textContent = ""; return; }
    if (!EMAIL_RE.test(v)) { ok.textContent = "…допиши адрес полностью"; ok.style.color = "var(--dim)"; return; }
    const hit = masks.find((m) => maskRe(m[1]).test(v));
    ok.textContent = hit ? "✅ Совпадает с маской Telegram: " + hit[0] : masks.length ? "Адрес правильный, но не совпадает с маской Telegram — проверь, твоя ли это почта" : "✅ Адрес правильный";
    ok.style.color = hit || !masks.length ? "#22c55e" : "#f59e0b";
  };
  inp.oninput = check;
  d.querySelectorAll(".emchip").forEach((b) => (b.onclick = () => {
    if (b.dataset.em) inp.value = b.dataset.em;
    else { const m = b.dataset.mask; if (!maskRe(m).test(inp.value.trim())) inp.value = ""; inp.placeholder = m; ok.textContent = "Впиши адрес полностью по подсказке: " + m; ok.style.color = "var(--dim)"; }
    inp.focus(); if (b.dataset.em) check();
  }));
  d.querySelector("#emcont")?.addEventListener("click", async () => {
    try { const r = await navigator.contacts.select(["email"], { multiple: false }); const e = r?.[0]?.email?.[0]; if (e) { inp.value = e; check(); } } catch { toast("Контакты недоступны"); }
  });
  setTimeout(check, 0);
  if (!(await modal("📧 Резервная почта", d, [["Отмена", false], ["Дальше", true]]))) return "";
  const email = inp.value.trim().toLowerCase();
  if (email && !EMAIL_RE.test(email)) { await info("📧 Почта", "Похоже, адрес с ошибкой. Пример: name@gmail.com"); return ""; }
  return email;
}
async function setRecoveryEmail() {
  const pw = await client.invoke(new TG.Api.account.GetPassword());
  const email = await pickEmail(pw);
  if (!email) return; if (!EMAIL_RE.test(email)) return info("📧 Почта", "Похоже, адрес с ошибкой. Пример: name@gmail.com");
  let cur = "", hint = pw.hint || "";
  if (pw.hasPassword) {
    cur = pwFixed((await ask("🔐 Облачный пароль", "Подтверди, что это ты: введи облачный пароль Telegram (двухэтапная проверка)." + (hint ? "\n💡 Подсказка: " + hint : ""), { password: true })) || "");
    if (!cur) return;
    try { toast("Проверяю пароль…", 3000); await client.updateTwoFaSettings({ isCheckPassword: true, currentPassword: cur }); }
    catch (e) { return info("🔐 Пароль", /PASSWORD_HASH_INVALID/.test(e.message) ? "Пароль неверный. Проверь раскладку и большие/маленькие буквы." : pwErrText(String(e.message || e))); }
  } else {
    if (!(await modal("🔐 Сначала облачный пароль", "Резервная почта в Telegram работает вместе с облачным паролем (двухэтапной проверкой): даже если кто-то узнает код из SMS, без этого пароля в аккаунт не войти.\n\nПридумаем его сейчас?", [["Отмена", false], ["Придумать", true]]))) return;
    const a = (await ask("🔐 Новый облачный пароль", "Придумай пароль (минимум 8 символов). Его НЕ пришлют на почту — запомни или запиши на листочек.", { password: true })) || "";
    if (a.length < 8) return info("🔐 Пароль", "Нужно минимум 8 символов.");
    if (a !== ((await ask("🔐 Ещё раз", "Повтори пароль:", { password: true })) || "")) return info("🔐 Пароль", "Не совпало — попробуй ещё раз.");
    hint = ((await ask("💡 Подсказка", "Подсказка к паролю (видна при входе — не пиши сам пароль). Можно оставить пустой.")) || "").slice(0, 60);
    if (hint && a.toLowerCase().includes(hint.toLowerCase())) hint = "";
    cur = a;
  }
  try {
    toast("Сохраняю…", 4000);
    await client.updateTwoFaSettings({
      currentPassword: pw.hasPassword ? cur : undefined, newPassword: cur, hint, email,
      emailCodeCallback: async (len) => ((await ask("📧 Код с почты", `Telegram отправил код на ${email}.\nВведи его (${len || 6} цифр). Нет письма — проверь «Спам».`, { kind: "code" })) || "").replace(/\D/g, ""),
      onEmailCodeError: (e) => { if (/Code is empty/.test(e.message)) throw e; toast("Код не подошёл — попробуй ещё раз", 3000); },
    });
    S.recEmail = email; save();
    await info("✅ Резервная почта подключена", `Почта ${maskEmail(email)} подтверждена.\n\nЕсли забудешь облачный пароль — на неё придёт код восстановления.`);
  } catch (e) {
    if (/Code is empty/.test(e.message)) { S.recEmail = email; save(); return info("📧 Почта не подтверждена", "Код не введён. Telegram ждёт подтверждения — зайди сюда снова и нажми «Подключить почту»."); }
    info("Не получилось", pwErrText(String(e.message || e)));
  }
}
// ---------- 🛡 Сторож входов: новый вход в аккаунт — «Это ты?»; строгий режим выкидывает чужие входы сам ----------
// Работает в приложении и на твоём push-сервере (24/7). Telegram разрешает старому входу выкинуть новый, а наоборот — нет,
// поэтому даже если украдут почту + код из SMS, новый вход будет выкинут за секунды.
const guardAllowed = () => (S.guardAllowUntil || 0) > Date.now();
async function pushCfgRefresh() { try { const reg = await navigator.serviceWorker?.getRegistration(); const sub = await reg?.pushManager?.getSubscription(); if (sub) await pushCfgSync(sub, true); } catch { /* */ } }
async function newLoginAlert(u) {
  const where = [u.device, u.location].filter(Boolean).join(" · ") || "неизвестное устройство";
  if (S.guardStrict && u.unconfirmed && !guardAllowed()) {
    try { await client.invoke(new TG.Api.account.ResetAuthorization({ hash: u.hash })); notifyOS("🛡 Чужой вход выкинут", where); return info("🛡 Чужой вход выкинут", `Кто-то вошёл в твой Telegram: ${where}.\nСтрогий режим сразу его выкинул.\n\nЕсли это был не ты — смени облачный пароль (☰ → 🛡 Защита аккаунта).`); }
    catch (e) { /* не вышло — спрошу */ }
  }
  notifyOS("⚠️ Новый вход в Telegram", where);
  const r = await modal("⚠️ Новый вход в твой Telegram", `${where}\n${u.date ? new Date(u.date * 1000).toLocaleString("ru") : ""}\n\nЭто ты?`, [["✅ Это я", "me"], ["🚫 Нет — выкинуть", "kick"]], { sticky: true });
  try {
    if (r === "kick") { await client.invoke(new TG.Api.account.ResetAuthorization({ hash: u.hash })); await info("🛡 Выкинут", "Этот вход завершён. Советую сменить облачный пароль и включить строгий режим (☰ → 🛡 Защита аккаунта)."); }
    else if (u.unconfirmed) await client.invoke(new TG.Api.account.ChangeAuthorizationSettings({ hash: u.hash, confirmed: true }));
  } catch (e) { info("Не получилось", String(e.errorMessage || e.message) + (/FRESH_RESET/.test(String(e.errorMessage || e.message)) ? "\n\nЭтот вход VortexGram сделан меньше суток назад — Telegram пока не даёт ему выкидывать других. Выкини чужой вход из обычного Telegram." : "")); }
}
// кто-то запросил СБРОС облачного пароля (7 дней ожидания) — сам ты этого не делал, раз сидишь здесь
let resetChecked = 0;
async function checkPasswordReset() {
  if (isBot || !client || Date.now() - resetChecked < 10 * 60e3) return; resetChecked = Date.now();
  const pw = await (async () => client.invoke(new TG.Api.account.GetPassword()))().catch(() => null);
  if (!pw?.pendingResetDate) return;
  const when = new Date(pw.pendingResetDate * 1000).toLocaleString("ru");
  if (S.guardStrict) { await client.invoke(new TG.Api.account.DeclinePasswordReset()).catch(() => {}); return info("🛡 Сброс пароля отменён", `Кто-то запросил сброс твоего облачного пароля (сработал бы ${when}). Строгий режим его отменил.`); }
  if (await modal("⚠️ Запрошен сброс облачного пароля", `Кто-то запросил сброс облачного пароля Telegram. Он сработает ${when}.\n\nЕсли это не ты — отмени.`, [["Это я", false], ["🛡 Отменить сброс", true]], { sticky: true }))
    { await client.invoke(new TG.Api.account.DeclinePasswordReset()).catch((e) => toast("Не получилось: " + e.message)); toast("🛡 Сброс отменён"); }
}
async function sessionsDialog() {
  const res = await client.invoke(new TG.Api.account.GetAuthorizations()).catch((e) => { info("📱 Мои входы", "Не удалось получить список: " + e.message); return null; });
  if (!res) return;
  const list = res.authorizations || [];
  const d = document.createElement("div");
  const ago = (t) => t ? new Date(t * 1000).toLocaleString("ru", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  d.innerHTML = `<div class="hint">Все устройства, где открыт твой Telegram. Незнакомое — выкидывай.</div>` + list.map((a, i) => `<div class="secrow ${a.current ? "ok" : a.unconfirmed ? "bad" : ""}"><b>${a.current ? "📍 Это устройство: " : a.unconfirmed ? "⚠️ " : ""}${esc(a.appName || "")} ${esc(a.appVersion || "")}</b><small>${esc([a.deviceModel, a.platform, a.systemVersion].filter(Boolean).join(", "))}<br>${esc([a.country, a.region].filter(Boolean).join(", "))} · активен ${ago(a.dateActive)} · вход ${ago(a.dateCreated)}</small>${a.current ? "" : `<button class="flat" data-k="${i}" style="margin-top:.4em;color:#ef4444">🚫 Выкинуть</button>`}</div>`).join("")
    + (list.length > 1 ? '<button id="sskall" class="lgbtn" style="margin-top:.5em;color:#ef4444">🚫<span>Выкинуть всех, кроме этого устройства<small>Включая твои другие устройства — на них нужно будет войти заново</small></span></button>' : "");
  d.querySelectorAll("[data-k]").forEach((b) => (b.onclick = async () => { const a = list[+b.dataset.k]; try { await client.invoke(new TG.Api.account.ResetAuthorization({ hash: a.hash })); b.closest(".secrow").remove(); toast("🚫 Выкинут: " + (a.deviceModel || a.appName)); } catch (e) { toast(/FRESH_RESET/.test(String(e.errorMessage || e.message)) ? "Этот вход VortexGram новее суток — Telegram пока не даёт выкидывать" : "Не получилось: " + (e.errorMessage || e.message), 5000); } }));
  d.querySelector("#sskall")?.addEventListener("click", async () => { if (!(await modal("🚫 Выкинуть всех?", "Все устройства, кроме этого, выйдут из Telegram (и твой push-сервер тоже — его нужно будет настроить заново).", [["Отмена", false], ["Выкинуть", true]]))) return; try { await client.invoke(new TG.Api.auth.ResetAuthorizations()); toast("🚫 Все другие входы завершены"); document.querySelectorAll(".modal").forEach((m) => m.remove()); } catch (e) { toast("Не получилось: " + (e.errorMessage || e.message), 5000); } });
  await modal("📱 Мои входы (" + list.length + ")", d, [["Закрыть", null]]);
}
async function guardDialog() {
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint" style="white-space:pre-wrap">Строгий режим:
• новый вход в твой Telegram (не подтверждённый тобой) — выкидывается сразу, за секунды;
• запрос сброса облачного пароля — отменяется сам;
• работает и когда приложение закрыто — на твоём push-сервере.

Сам входишь на новом устройстве? Сначала нажми «🔓 Я вхожу на новом устройстве» — 10 минут новые входы не выкидываются.</div>`;
  const r = await modal("🛡 Сторож входов", d, [["Закрыть", null], ["🔓 Я вхожу на новом устройстве (10 мин)", "allow"], [S.guardStrict ? "Выключить строгий режим" : "✅ Включить строгий режим", "toggle"]]);
  if (r === "toggle") { S.guardStrict = !S.guardStrict; save(); toast(S.guardStrict ? "🛡 Строгий режим включён" : "Строгий режим выключен"); }
  if (r === "allow") { S.guardAllowUntil = Date.now() + 10 * 60e3; save(); toast("🔓 10 минут новые входы не выкидываются — входи на новом устройстве", 5000); }
  if (r) pushCfgRefresh();
}
// ---------- 🧩 ключ на 3 части (схема Шамира 2 из 3): любая одна часть — 0% информации, любые две — ключ ----------
// Части делаются из уже зашифрованного ключа, так что и с двумя частями нужно ещё кодовое слово.
const GF = (() => { const exp = new Uint8Array(512), log = new Uint8Array(256); let x = 1; for (let i = 0; i < 255; i++) { exp[i] = x; log[x] = i; x ^= x << 1; if (x & 256) x ^= 0x11b; } for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];
  return { mul: (a, b) => (a && b ? exp[log[a] + log[b]] : 0), div: (a, b) => (a ? exp[log[a] + 255 - log[b]] : 0) }; })();
function shamirSplit(bytes) { // 3 части, порог 2: f(x) = s + r·x
  const r = crypto.getRandomValues(new Uint8Array(bytes.length));
  return [1, 2, 3].map((x) => { const o = new Uint8Array(bytes.length); for (let i = 0; i < bytes.length; i++) o[i] = bytes[i] ^ GF.mul(r[i], x); return o; });
}
function shamirJoin(x1, y1, x2, y2) { // интерполяция Лагранжа в x=0
  const l1 = GF.div(x2, x1 ^ x2), l2 = GF.div(x1, x1 ^ x2), o = new Uint8Array(y1.length);
  for (let i = 0; i < o.length; i++) o[i] = GF.mul(y1[i], l1) ^ GF.mul(y2[i], l2); return o;
}
async function splitKeyDialog(text) {
  const id = b64u(crypto.getRandomValues(new Uint8Array(4)));
  const parts = shamirSplit(te.encode(text)).map((p, i) => `VGSH1.${id}.${i + 1}.${b64u(p)}`);
  const names = ["📧 На почту", "📱 На второе устройство / файл", "📄 На бумагу (QR) — в надёжное место"];
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint" style="white-space:pre-wrap">Ключ разделён на 3 части. Для входа нужны ЛЮБЫЕ ДВЕ + кодовое слово.
Одна часть сама по себе бесполезна: взломают почту — там только 1 часть, этого мало.
Храни части в разных местах. Сам ключ целиком после этого лучше удалить.</div>` + parts.map((p, i) => `<div class="secrow"><b>Часть ${i + 1} из 3 — ${names[i]}</b><small style="word-break:break-all">${esc(p.slice(0, 40))}…</small><div style="display:flex;gap:.4em;flex-wrap:wrap;margin-top:.4em"><button class="flat" data-copy="${i}">📋 Копировать</button><button class="flat" data-file="${i}">💾 Файл</button>${i === 0 ? '<button class="flat" data-mail="0">📧 Отправить на почту</button>' : ""}${i === 2 ? '<button class="flat" data-print="2">🖨 Распечатать</button>' : ""}</div></div>`).join("");
  d.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = () => navigator.clipboard.writeText(parts[+b.dataset.copy]).then(() => toast("Часть " + (+b.dataset.copy + 1) + " скопирована"))));
  d.querySelectorAll("[data-file]").forEach((b) => (b.onclick = () => { const i = +b.dataset.file, a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([parts[i] + "\n"], { type: "text/plain" })); a.download = `VortexGram-chast-${i + 1}-iz-3.vgshard`; a.click(); }));
  d.querySelector("[data-mail]")?.addEventListener("click", async () => { let to = S.recEmail || ""; if (!to) { to = ((await ask("📧 Почта", "На какую почту отправить часть 1?", { value: "" })) || "").trim(); if (!EMAIL_RE.test(to)) return; S.recEmail = to; save(); } sendMailTo(to, "VortexGram — часть 1 из 3 резервного ключа", "Часть 1 из 3 резервного ключа VortexGram. Одна часть бесполезна: для входа нужны две части и кодовое слово. Никогда не храни другие части и кодовое слово в этой почте.\n\n" + parts[0] + "\n"); });
  d.querySelector("[data-print]")?.addEventListener("click", () => { const w = window.open("", "_blank"); if (!w) return toast("Разреши всплывающие окна"); w.document.write(`<title>VortexGram — часть 3 из 3</title><body style="font:16px sans-serif;padding:2em"><h2>VortexGram — часть 3 из 3 резервного ключа</h2><p>Для входа нужны две любые части и кодовое слово. Храни этот лист отдельно от других частей.</p><p style="font:13px monospace;word-break:break-all;border:1px solid #000;padding:1em">${esc(parts[2])}</p><script>print()<\/script></body>`); w.document.close(); });
  await modal("🧩 Ключ на 3 части", d, [["Готово", true]]);
}
function joinShards(raw) { // текст с двумя-тремя частями → исходный ключ VGKEY1
  const sh = [...raw.matchAll(/VGSH1\.([\w-]+)\.([123])\.([\w-]+)/g)].map((m) => ({ id: m[1], x: +m[2], y: unb64u(m[3]) }));
  if (sh.length < 2) return null;
  const a = sh[0], b = sh.find((z) => z.id === a.id && z.x !== a.x);
  if (!b) throw new Error("Части от разных ключей или одна и та же часть дважды");
  return td.decode(shamirJoin(a.x, a.y, b.x, b.y));
}
// 🔍 проверить ключ, созданный раньше (до 5.27 отметка «ключ создан» не ставилась): только расшифровка здесь, без входа
async function verifyBackupKey() {
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint">Выбери файл ключа или вставь текст (начинается с VGKEY1.) и введи кодовое слово. Ключ только проверяется на этом устройстве — никуда не отправляется, вход не выполняется.</div>
    <button id="vkpick" style="margin:.4em 0">📂 Выбрать файл</button>
    <textarea id="vktext" rows="3" placeholder="VGKEY1.… — или две части VGSH1.… (каждую с новой строки)" style="width:100%"></textarea>
    <input id="vkpass" type="password" placeholder="Кодовое слово" autocomplete="current-password" style="margin-top:.4em">`;
  d.querySelector("#vkpick").onclick = () => { const f = document.createElement("input"); f.type = "file"; f.multiple = true; f.onchange = async () => { const t = []; for (const x of f.files || []) t.push((await x.text()).trim()); if (t.length) d.querySelector("#vktext").value = t.join("\n"); }; f.click(); };
  if (!(await modal("🔍 Проверить мой ключ", d, [["Отмена", false], ["Проверить", true]]))) return;
  let raw = d.querySelector("#vktext").value.trim(); const pass = d.querySelector("#vkpass").value;
  try { const j = joinShards(raw); if (j) raw = j; } catch (e) { return info("🧩 Части ключа", e.message); }
  const mm = raw.match(/VGKEY1\.([\w-]+)\.([\w-]+)/);
  if (!mm) return info("🔍 Ключ", "Это не ключ VortexGram — он начинается с VGKEY1.");
  let k; try { toast("Проверяю…", 4000); k = JSON.parse(td.decode(await aesDec(await keyFromPass(pass, unb64u(mm[1])), mm[2]))); }
  catch { return info("🔍 Ключ", "Кодовое слово не подходит к этому ключу. Проверь раскладку и большие/маленькие буквы."); }
  if (!k?.session) return info("🔍 Ключ", "Ключ повреждён.");
  const same = (a, b) => !!a && !!b && a.slice(-340) === b.slice(-340); // сравниваю сам ключ авторизации (конец строки сессии), адрес сервера может отличаться
  if (S.session && !same(k.session, S.session) && !same(k.session, client?.session?.save?.() || "")) { if (!(await modal("🔍 Ключ от другого входа", "Кодовое слово правильное ✅, но ключ сделан для другого входа (другого устройства или старой сессии). Возможно, он уже не работает.\n\nЛучше создай новый ключ для этого устройства.", [["Понятно", false], ["Всё равно отметить", true]]))) return; }
  S.bkAt = k.created || Date.now(); S.bkChecked = Date.now(); save();
  const weak = codeWordWeak(pass);
  const fromShards = !/VGKEY1\./.test(d.querySelector("#vktext").value);
  const r = await modal("✅ Ключ в порядке", "Кодовое слово подходит, ключ отмечен в «Защите аккаунта»." + (weak ? "\n\n⚠️ Но кодовое слово слабое (" + weak + "). Если будешь хранить ключ на почте — лучше создай новый с более сильным словом." : "") + (fromShards ? "" : "\n\n🧩 Можно разделить этот ключ на 3 части — тогда взлом почты ничего не даст."), [["Готово", false], ...(fromShards ? [] : [["📧 Отправить на почту", "mail"], ["🧩 Разделить на 3 части", true]])]);
  if (r === "mail") return mailKey(mm[0], pass);
  if (r) splitKeyDialog(mm[0]);
}
// 🔐 включить облачный пароль Telegram (двухэтапная проверка) — без почты
async function enableCloudPassword() {
  const a = (await ask("🔐 Облачный пароль Telegram", "Это пароль самого Telegram (двухэтапная проверка) — не кодовое слово ключа.\nПридумай пароль (минимум 8 символов). Запомни или запиши на листочек.", { password: true })) || "";
  if (!a) return; if (a.length < 8) return info("🔐 Пароль", "Нужно минимум 8 символов.");
  if (a !== ((await ask("🔐 Ещё раз", "Повтори пароль:", { password: true })) || "")) return info("🔐 Пароль", "Не совпало — попробуй ещё раз.");
  let hint = ((await ask("💡 Подсказка", "Подсказка к паролю (видна при входе — не пиши сам пароль). Можно оставить пустой.")) || "").slice(0, 60);
  if (hint && a.toLowerCase().includes(hint.toLowerCase())) hint = "";
  try { toast("Сохраняю…", 4000); await client.updateTwoFaSettings({ newPassword: a, hint }); await info("✅ Облачный пароль включён", "Теперь при входе в Telegram на новом устройстве после кода нужен и этот пароль.\n\nСовет: подключи резервную почту — если забудешь пароль, на неё придёт код."); }
  catch (e) { info("Не получилось", pwErrText(String(e.message || e))); }
}
async function securityCenter() {
  if (isBot || !client || S.testEnv) return info("🛡 Защита аккаунта", "Доступно только в своём обычном аккаунте.");
  toast("Проверяю защиту…", 2000);
  const pw = await (async () => client.invoke(new TG.Api.account.GetPassword()))().catch(() => null);
  const row = (ok, t, sub) => `<div class="secrow ${ok === true ? "ok" : ok === false ? "bad" : "wait"}"><b>${ok === true ? "✅" : ok === false ? "⚠️" : "⏳"} ${t}</b><small>${sub}</small></div>`;
  const d = document.createElement("div");
  d.innerHTML = (pw ? row(pw.hasPassword, "Облачный пароль Telegram", pw.hasPassword ? "Включён — без него в аккаунт не войти даже с кодом из SMS" : "Не включён. Это пароль самого Telegram, а не кодовое слово ключа — кто узнает код из SMS, тот войдёт")
    + row(pw.hasRecovery ? true : pw.emailUnconfirmedPattern ? null : false, "Резервная почта Telegram", pw.hasRecovery ? "Подключена" + (S.recEmail ? ": " + maskEmail(S.recEmail) : "") + " — восстановит забытый облачный пароль" : pw.emailUnconfirmedPattern ? "Ждёт кода подтверждения (" + esc(pw.emailUnconfirmedPattern) + ")" : "Нет — забудешь облачный пароль, восстановить будет нечем")
    : '<div class="hint">Не удалось получить данные от Telegram — проверь интернет.</div>')
    + row(S.guardStrict ? true : false, "Сторож входов", S.guardStrict ? "Строгий режим: чужие входы выкидываются за секунды, сброс пароля отменяется" + (S.pushKey ? " — и когда приложение закрыто" : " — пока приложение открыто (для 24/7 нужен свой push-сервер)") : "Выключен — о новом входе спрошу «Это ты?», но сам не выкину")
    + row(S.bkAt ? true : null, "Резервный ключ + кодовое слово", S.bkAt ? (S.bkChecked ? "Проверен " + new Date(S.bkChecked).toLocaleDateString("ru") : "Создан " + new Date(S.bkAt).toLocaleDateString("ru")) + " — вход без кодов и паролей" : "Неизвестно: ключ хранится только у тебя, а ключи до версии 5.27 не отмечались. Есть ключ — нажми «Проверить мой ключ»")
    + `<div style="display:flex;flex-direction:column;gap:.5em;margin-top:.8em">
      <button id="scmail" class="lgbtn">📧<span>${pw?.hasRecovery ? "Сменить" : "Подключить"} резервную почту<small>${pw?.hasPassword ? "Нужен облачный пароль" : "Заодно включим облачный пароль"}</small></span></button>
      ${pw && !pw.hasPassword ? '<button id="scpw" class="lgbtn">🔐<span>Включить облачный пароль Telegram<small>Двухэтапная проверка — самая важная защита</small></span></button>' : ""}
      <button id="scguard" class="lgbtn">🛡<span>Сторож входов<small>${S.guardStrict ? "Строгий режим включён" : "Включить строгий режим"}</small></span></button>
      <button id="scsess" class="lgbtn">📱<span>Мои входы<small>Все устройства с твоим Telegram — выкинуть чужие</small></span></button>
      <button id="sccheck" class="lgbtn">🔍<span>Проверить мой ключ<small>Проверка без входа — и отправка старого ключа на почту</small></span></button>
      <button id="sckey" class="lgbtn">🔑<span>${S.bkAt ? "Создать новый" : "Создать"} резервный ключ<small>Можно отправить себе на почту — зашифрованным</small></span></button>${S.mailWay ? `<button id="scway" class="lgbtn">📮<span>Письма отправляются через ${MAIL_WAYS[S.mailWay]?.t || S.mailWay}<small>Нажми, чтобы в следующий раз выбрать заново</small></span></button>` : ""}</div>
    <details style="margin-top:.8em"><summary>🔒 Почему это нельзя перехватить</summary><div class="hint" style="white-space:pre-wrap;margin-top:.4em">• На почту уходят только: зашифрованный ключ и коды Telegram для восстановления пароля.
• Кодовое слово, облачный пароль, коды входа и сам вход в открытом виде никуда не отправляются — ни на почту, ни на сервер, ни автору VortexGram.
• Ключ зашифрован AES-256 с 600 000 раундами защиты от подбора. Без кодового слова (10+ символов, буквы и цифры) его не открыть.
• Взломали почту? Там лежит только шифр — без кодового слова он бесполезен. А сбросить облачный пароль через почту можно только вместе с кодом входа, который приходит в Telegram/по SMS.
• Слабое место одно: почта + SIM-карта вместе. Поэтому поставь на почту свой пароль и двухфакторную защиту.</div></details>`;
  d.querySelector("#scmail").onclick = () => { document.querySelectorAll(".modal").forEach((m) => m.remove()); setRecoveryEmail().then(() => securityCenter()); };
  d.querySelector("#scguard").onclick = () => { document.querySelectorAll(".modal").forEach((m) => m.remove()); guardDialog().then(() => securityCenter()); };
  d.querySelector("#scsess").onclick = () => { document.querySelectorAll(".modal").forEach((m) => m.remove()); sessionsDialog(); };
  d.querySelector("#sccheck").onclick = () => { document.querySelectorAll(".modal").forEach((m) => m.remove()); verifyBackupKey().then(() => securityCenter()); };
  d.querySelector("#scpw")?.addEventListener("click", () => { document.querySelectorAll(".modal").forEach((m) => m.remove()); enableCloudPassword().then(() => securityCenter()); });
  d.querySelector("#scway")?.addEventListener("click", () => { S.mailWay = null; save(); document.querySelectorAll(".modal").forEach((m) => m.remove()); toast("📮 В следующий раз спрошу, через что отправить"); securityCenter(); });
  d.querySelector("#sckey").onclick = () => { document.querySelectorAll(".modal").forEach((m) => m.remove()); backupKeyDialog().then(() => securityCenter()); };
  await modal("🛡 Защита аккаунта", d, [["Закрыть", null]]);
}
async function loginWithBackupKey() {
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint">Выбери файл ключа (VortexGram-vhod.vgkey) или вставь текст ключа (начинается с VGKEY1.)</div>
    <div class="hint" style="color:var(--red);margin:.3em 0">⚠️ Только если на старом устройстве VortexGram больше не работает — иначе Telegram может выкинуть оба.</div>
    <button id="bkpick" style="margin:.4em 0">📂 Выбрать файл</button>
    <textarea id="bktext" rows="3" placeholder="VGKEY1.… — или две части VGSH1.… (каждую с новой строки)" style="width:100%"></textarea>
    <input id="bkpass" type="password" placeholder="Кодовое слово" autocomplete="current-password" style="margin-top:.4em">`;
  d.querySelector("#bkpick").onclick = () => { const f = document.createElement("input"); f.type = "file"; f.multiple = true; f.onchange = async () => { const t = []; for (const x of f.files || []) t.push((await x.text()).trim()); if (t.length) d.querySelector("#bktext").value = t.join("\n"); }; f.click(); };
  if (!(await modal("🔑 Войти резервным ключом", d, [["Отмена", false], ["Войти", true]]))) return;
  let raw = d.querySelector("#bktext").value.trim(); const pass = d.querySelector("#bkpass").value;
  try { const j = joinShards(raw); if (j) raw = j; } catch (e) { return info("🧩 Части ключа", e.message); }
  if (/VGSH1\./.test(raw) && !/VGKEY1\./.test(raw)) return info("🧩 Части ключа", "Нужны ДВЕ части из трёх — вставь их обе (каждую с новой строки).");
  const mm = raw.match(/VGKEY1\.([\w-]+)\.([\w-]+)/);
  if (!mm) return info("🔑 Ключ", "Это не ключ VortexGram — он начинается с VGKEY1.");
  let k;
  try { toast("Проверяю…", 4000); k = JSON.parse(td.decode(await aesDec(await keyFromPass(pass, unb64u(mm[1])), mm[2]))); }
  catch { return info("🔑 Ключ", "Кодовое слово не подходит. Проверь раскладку и большие/маленькие буквы."); }
  S.apiId = k.apiId; S.apiHash = k.apiHash; S.session = k.session;
  try { await loadTG(); const c = makeClient(); await c.connect(); if (!(await c.checkAuthorization())) throw new Error("сеанс завершён"); await c.disconnect().catch(() => {}); }
  catch { S.session = ""; save(); return info("🔑 Ключ устарел", "Этот вход завершили в Telegram (Настройки → Устройства), поэтому ключ больше не работает. Войди обычным способом и создай новый ключ."); }
  S.keyFresh = 1; save(); toast("✅ Вход по ключу" + (k.name ? ": " + k.name : ""), 3000); setTimeout(() => location.reload(), 600);
}
async function inviteDialog() {
  const link = ROOT + (BUILTIN_API.id ? "" : `#api=${S.apiId}.${S.apiHash}`);
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint" style="margin-bottom:.5em">Отправь эту ссылку другу. Он откроет её и сразу войдёт в свой Telegram по QR-коду или номеру — без api_id и прочего.</div>
    <input readonly value="${esc(link)}" style="font-size:.8em"><div class="hint" style="margin-top:.5em;color:var(--dim)">На iPhone: открыть ссылку в Safari → «Поделиться» → «На экран Домой».</div>`;
  const r = await modal("🔗 Ссылка для друга", d, [["Закрыть", null], ["📋 Скопировать", true]]);
  if (r) { try { await navigator.clipboard.writeText(link); toast("Ссылка скопирована"); } catch { toast("Выдели ссылку и скопируй вручную"); } }
}
function helpDialog() {
  return info("Как пользоваться", "☰ — все функции\n👻 — призрак (вкл/выкл)\nДолгое нажатие на сообщение — ответить, копировать, вслух, перевести, проверить, удалить\nДолгое нажатие на чат — скрыть / прочитать\n🎙 — голосовое с эффектом (☰ → Изменение голоса)\n/help — команды\n\nУстановить как приложение: в Safari кнопка «Поделиться» → «На экран Домой».");
}

// ---------- замок ----------
async function pinHash(pin, salt) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 200000, hash: "SHA-256" }, k, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// ---------- биометрия (Face ID / Touch ID / отпечаток / Windows Hello) через WebAuthn ----------
const bioName = () => /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? "Face ID / Touch ID" : /Android/.test(navigator.userAgent) ? "отпечаток / лицо" : /Windows/.test(navigator.userAgent) ? "Windows Hello" : "биометрию";
async function bioAvailable() {
  try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}
async function bioEnroll() {
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: "VortexGram" },
    user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "VortexGram — замок", displayName: "VortexGram" },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
    timeout: 60000, attestation: "none" } });
  S.bioId = b64u(cred.rawId); save();
}
async function bioCheck() {
  if (!S.bioId) return false;
  const a = await navigator.credentials.get({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)), userVerification: "required", timeout: 60000,
    allowCredentials: [{ type: "public-key", id: unb64u(S.bioId), transports: ["internal", "hybrid"] }] } });
  // устройство подтвердило именно владельца (флаг UV в ответе)
  const ad = new Uint8Array(a?.response?.authenticatorData || []);
  return !!a && b64u(a.rawId) === S.bioId && ad.length > 32 && (ad[32] & 0x04) !== 0;
}

// ---------- детектор подглядывающих: фронтальная камера считает лица, ИИ прямо на устройстве ----------
let spy = null;
async function spyStart(L) {
  spyStop();
  const me2 = spy = { on: true };
  try {
    const st = await realGUMorNative({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    if (!me2.on) return st.getTracks().forEach((t) => t.stop());
    // просим камеру саму подстраивать выдержку под темноту (если умеет)
    try { await st.getVideoTracks()[0].applyConstraints({ advanced: [{ exposureMode: "continuous" }, { whiteBalanceMode: "continuous" }] }); } catch {}
    const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.srcObject = st; await v.play();
    const M = VFXmod || (VFXmod = await import("./video-fx.js?v=5.54.0"));
    const fd = await M.loadFace();
    const cv = Object.assign(document.createElement("canvas"), { width: 320, height: 240 }), cx = cv.getContext("2d", { willReadFrequently: true });
    me2.st = st; let lastTs = 0, seen = 0, hits = 0;
    me2.t = setInterval(() => {
      if (v.readyState < 2) return;
      cv.height = Math.round(320 * (v.videoHeight || 240) / (v.videoWidth || 320));
      cx.drawImage(v, 0, 0, cv.width, cv.height);
      const ll = M.lowLight(cx, cv.width, cv.height); // ночной режим: кадр для ИИ осветляется
      const dark = ll.mean < 85;
      L.classList.toggle("spynight", dark);
      L.classList.toggle("spylight", ll.mean < 40 && S.spyLight !== false); // совсем темно — экран светит краями, как вспышка
      let ts = performance.now(); if (ts <= lastTs) ts = lastTs + 1; lastTs = ts;
      let n = 0; try { n = (fd.detectForVideo(cv, ts).detections || []).filter((d) => (d.categories?.[0]?.score ?? 1) > (dark ? 0.38 : 0.5)).length; } catch { return; }
      hits = n > 1 ? hits + 1 : 0;
      if (hits >= (dark ? 2 : 1)) seen = 4; else seen = Math.max(0, seen - 1); // в темноте нужно 2 кадра подряд — шум не даст ложных срабатываний
      L.classList.toggle("spy", seen > 0);
    }, 300);
  } catch (e) { console.warn("spy", e); }
}
function spyStop() { if (!spy) return; spy.on = false; clearInterval(spy.t); spy.st?.getTracks().forEach((t) => t.stop()); $("#lock")?.classList.remove("spy", "spynight", "spylight"); spy = null; }
const realGUMorNative = (c) => (realGUM || navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices))(c);

// ---------- шторка: в переключателе приложений и при уходе с экрана переписка размыта ----------
function shieldOn(on) { document.body.classList.toggle("shielded", !!(on && S.shield)); }
document.addEventListener("visibilitychange", () => shieldOn(document.hidden));
// свернул VortexGram → «не в сети», иначе Telegram думает, что ты сидишь в приложении, и НЕ присылает push
function presence(hidden) {
  try { navigator.serviceWorker?.controller?.postMessage({ type: "vis", visible: !hidden }); } catch { /* */ }
  if (!client || isBot) return;
  if (hidden || S.ghost) client.invoke(new TG.Api.account.UpdateStatus({ offline: true })).catch(() => {});
  if (hidden && S.push && S.pushKey) navigator.serviceWorker?.ready.then((r) => r.pushManager.getSubscription()).then((sub) => sub && pushCfgSync(sub)).catch(() => {});
  else client.invoke(new TG.Api.account.UpdateStatus({ offline: false })).catch(() => {});
}
document.addEventListener("visibilitychange", () => presence(document.hidden));
window.addEventListener("pagehide", () => presence(true));
setInterval(() => { if (!document.hidden) try { navigator.serviceWorker?.controller?.postMessage({ type: "vis", visible: true }); } catch { /* */ } }, 3000);
// на iPad/телефоне «потеря фокуса» = переключатель приложений; на компьютере — просто клик в другое окно, там не прячу
if (matchMedia("(pointer: coarse)").matches) { window.addEventListener("blur", () => { if (!PC && !GC) shieldOn(true); }); window.addEventListener("focus", () => shieldOn(false)); }
window.addEventListener("pagehide", () => shieldOn(true));
// ПК: шторка, когда окно VortexGram не активно (переключился в другую программу) — по желанию
if (CHANNEL === "desktop") { window.addEventListener("blur", () => { if (S.shieldDesk && !PC && !GC) shieldOn(true); }); window.addEventListener("focus", () => shieldOn(false)); }


// ---------- код восстановления ----------
function showRecoveryCode(code, migrated = false) {
  const d = document.createElement("div");
  d.innerHTML = `${migrated ? '<div class="hint" style="margin-bottom:.5em">Твой пароль теперь защищает зашифрованный сейф.</div>' : ""}
    <div>Это <b>код восстановления</b>. Только им можно открыть VortexGram, если забудешь пароль.</div>
    <div style="font:700 1.35em/1.6 ui-monospace,monospace;letter-spacing:.06em;text-align:center;margin:.7em 0;padding:.5em;border-radius:12px;background:#ffffff12;user-select:all">${esc(code)}</div>
    <div class="hint">• Запиши его <b>на бумаге</b> и спрячь дома. Не фотографируй и не отправляй никому, даже себе в «Избранное».<br>
    • Я его не храню: потеряешь и пароль, и код — данные VortexGram на этом устройстве не откроет <b>никто</b>, даже сервисный центр.<br>
    • Сам аккаунт Telegram не пропадёт: войдёшь заново по номеру или QR.</div>
    <label class="ck" style="margin-top:.6em"><input type="checkbox" id="rcok"><span>Я записал код</span></label>`;
  const btn = [["Готово", true]];
  const p = modal("🔑 Код восстановления", d, btn);
  const ok = d.closest(".modal")?.querySelector(".btns .main"); if (ok) { ok.disabled = true; d.querySelector("#rcok").onchange = (e) => { ok.disabled = !e.target.checked; }; }
  return p;
}

// ---------- места и уровни доверия ----------
const ZONE_LEVELS = {
  home: { name: "🏠 Дом", desc: "всё: пароль с любой клавиатуры, кнопки, биометрия" },
  work: { name: "💼 Работа / учёба", desc: "пароль только на защитной клавиатуре + биометрия" },
  trusted: { name: "🤝 Знакомое место", desc: "защитные кнопки (цифры) + биометрия" },
};
const distM = (a, b) => { const R = 6371000, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
function herePos(timeout = 6000) {
  return new Promise((ok) => {
    if (!navigator.geolocation) return ok(null);
    navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }), () => ok(null), { enableHighAccuracy: true, timeout, maximumAge: 30000 });
  });
}
// где я сейчас: дом/работа/знакомое место или «чужое место»
async function currentZone() {
  // ПК: компьютер обычно стоит на одном месте — уровень доверия задаётся для самого компьютера
  if (CHANNEL === "desktop" && S.deskZone && S.deskZone !== "geo") return { level: S.deskZone, name: S.deskZone === "public" ? "чужое место" : ZONE_LEVELS[S.deskZone]?.name || "" };
  if (!S.zones?.length) return { level: "home", name: "" }; // места не заданы — как раньше
  const p = await herePos(); if (!p) return { level: "public", name: "место не определено" };
  for (const z of S.zones) { const d = distM(p, z); if (d + Math.min(p.acc, 150) <= z.r) return { level: z.level, name: z.name }; }
  return { level: "public", name: "чужое место" };
}
async function zonesDialog() {
  const d = document.createElement("div");
  const draw = () => {
    d.innerHTML = `<button id="zadd" style="width:100%;font-size:1.25em;padding:.9em;margin-bottom:.6em;background:#2b7fff;color:#fff;border-radius:14px">📍 Отметить место, где я сейчас</button>
      <div style="margin-bottom:.4em">Какое это место: <select id="zlev" style="width:auto">${Object.entries(ZONE_LEVELS).map(([k, l]) => `<option value="${k}">${l.name}</option>`).join("")}</select></div>
      <div style="margin-bottom:.6em">Радиус: <select id="zr" style="width:auto"><option value="60">60 м — одна квартира/дом</option><option value="120" selected>120 м — дом и двор</option><option value="300">300 м — кампус, офис</option></select></div>
      <div><b>Мои места:</b></div><div id="zl" style="margin:.4em 0 .8em"></div>
      <div class="hint">Отметь места, где ты бываешь чаще всего. Чем «чужее» место, тем меньше способов войти:<br>
      ${Object.values(ZONE_LEVELS).map((l) => `<b>${l.name}</b> — ${l.desc}`).join("<br>")}<br><b>🌍 Все остальные места</b> — только Face ID / Touch ID (пароль вообще не показывается).</div>
`;
    const zl = d.querySelector("#zl");
    (S.zones || []).forEach((z, i) => { const r = document.createElement("div"); r.className = "row";
      r.innerHTML = `<span style="flex:1">${ZONE_LEVELS[z.level]?.name || z.level} · ${esc(z.name)} · ${z.r} м</span><button class="flat">🗑</button>`;
      r.querySelector("button").onclick = () => { S.zones.splice(i, 1); save(); draw(); }; zl.append(r); });
    if (!S.zones?.length) zl.innerHTML = '<div class="hint" style="color:#ff8a65">❗ Мест пока нет. Выбор «Дом» и «120 м» выше — это только настройка, место ещё НЕ отмечено. Нажми синюю кнопку 📍.</div>';
    d.querySelector("#zadd").onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = "Определяю место… (стой на месте)";
      const pts = []; for (let i = 0; i < 3; i++) { const p = await herePos(10000); if (p) pts.push(p); }
      if (!pts.length) { toast("iPad не дал геолокацию: Настройки → Конфиденциальность → Службы геолокации → Safari → «При использовании» + «Точная геопозиция»"); return draw(); }
      const best = pts.sort((a, b) => a.acc - b.acc)[0];
      const lvl = d.querySelector("#zlev").value, nm = (await ask("Название места", "Например: Дом, Универ", { value: ZONE_LEVELS[lvl].name.replace(/^\S+\s/, "") })) || "Место";
      S.zones = S.zones || []; S.zones.push({ level: lvl, name: nm.trim(), lat: best.lat, lon: best.lon, r: Math.max(+d.querySelector("#zr").value, Math.round(best.acc)) }); save();
      toast(`📍 «${nm}» отмечено (точность ${Math.round(best.acc)} м)`); draw();
    };
  };
  draw();
  if (S.zones?.length && !S.bioId) toast("Совет: включи Face ID / Touch ID — в чужих местах войти можно будет только им");
  if (CHANNEL === "desktop") {
    const pcz = document.createElement("div"); pcz.className = "field";
    pcz.style.cssText = "background:var(--bg);border-radius:14px;padding:.7em .9em;margin-bottom:.8em";
    pcz.innerHTML = `<b>🖥 Где стоит этот компьютер?</b><div class="hint">Компьютер обычно не переезжает, а в Fedora (особенно в виртуальной машине) геолокации часто нет — поэтому уровень доверия задаётся для самого компьютера.</div>
      <select id="pczone" style="margin-top:.4em">${[["home", "🏠 Дома"], ["work", "💼 На работе / учёбе"], ["trusted", "🤝 В знакомом месте"], ["public", "🌍 В чужом месте (ноутбук с собой)"], ["geo", "📍 Определять по геолокации (ноутбук)"]]
        .map(([k, n]) => `<option value="${k}" ${((S.deskZone || "home") === k) ? "selected" : ""}>${n}</option>`).join("")}</select>`;
    pcz.querySelector("#pczone").onchange = (e) => { S.deskZone = e.target.value; save(); toast("🖥 Сохранено"); };
    d.prepend(pcz);
  }
  return modal("📍 Места и доверие", d, [["Готово", true]]);
}

// ---------- экран блокировки с защитой от подсматривания ----------
let lockBusy = null, pinFails = 0, pinBlockUntil = 0;
function lockScreen() {
  if (lockBusy) return lockBusy;
  lockBusy = new Promise((ok) => {
    const L = $("#lock"); L.classList.remove("hidden");
    L.classList.toggle("peek", !!S.antiPeek);
    setTimeout(startHolidaysLater, 300); // праздник и на экране пароля (в режиме «от подсматривания» — приглушённо)
    let typed = "";
    const pad = $("#lockpad"), txt = $("#pin"), st = $("#lockst"), dots = $("#lockdots");
    const digits = S.pinLen > 0; // старый пароль неизвестного вида — обычное поле
    pad.classList.toggle("hidden", !digits);
    const done = () => { spyStop(); unlockChime(); L.classList.add("hidden"); typed = ""; lockBusy = null; ok(); };
    if (S.spyDetect) spyStart(L);
    const pulse = () => { // длину PIN не показываю — только «вспышка» на каждое нажатие
      dots.classList.remove("blink"); void dots.offsetWidth; dots.classList.add("blink");
      dots.textContent = typed ? "•".repeat(3 + Math.floor(Math.random() * 4)) : "";
    };
    const check = async (v) => {
      if (Date.now() < pinBlockUntil) { st.textContent = `Подожди ${Math.ceil((pinBlockUntil - Date.now()) / 1000)} с`; return; }
      st.textContent = "Проверяю…";
      if (vaultMeta() ? await vaultOpenWith("pw", v) : (await pinHash(v, S.pinSalt)) === S.pinHash) {
        pinFails = 0; st.textContent = "";
        if (!vaultMeta()) { const code = await vaultCreate(v); S.pinHash = ""; save(); setTimeout(() => showRecoveryCode(code, true), 800); } // переход старого PIN на сейф
        return done();
      }
      pinFails++; typed = ""; txt.value = ""; pulse(); navigator.vibrate?.([60, 40, 60]); wrongChime();
      { const m = vaultMeta(); if (m) { m.fails = (m.fails || 0) + 1; vaultSet(m);
        const left = (S.wipeAfter || 10) - m.fails;
        if (S.wipeAfter && left <= 0) { st.textContent = "Стираю данные…"; await wipeEverything(); alert("VortexGram: превышено число попыток. Все данные приложения на этом устройстве стёрты."); return location.reload(); }
        if (S.wipeAfter && left <= 3) st.dataset.warn = `⚠️ Осталось попыток до стирания: ${left}`; else delete st.dataset.warn; } }
      L.classList.remove("shake"); void L.offsetWidth; L.classList.add("shake");
      if (pinFails >= 5) { pinBlockUntil = Date.now() + 30000 * (pinFails - 4); st.textContent = "Много ошибок — подожди 30 с"; }
      else st.textContent = "Неверно" + (st.dataset.warn ? " · " + st.dataset.warn : "");
      if (digits) buildPad(); else if (!sysMode) buildKb();
    };
    const buildPad = () => {
      // кнопки каждый раз в новом порядке: по движению пальца не угадать цифры
      const nums = [..."0123456789"]; if (S.antiPeek) for (let i = nums.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [nums[i], nums[j]] = [nums[j], nums[i]]; }
      const order = S.antiPeek ? nums : [..."123456789", "0"];
      pad.innerHTML = "";
      order.forEach((n, i) => {
        if (i === 9) pad.append(mk("⌫", "fn", () => { typed = typed.slice(0, -1); pulse(); }));
        pad.append(mk(n, "", () => {
          typed += n; pulse(); navigator.vibrate?.(8);
          if (S.pinLen && typed.length >= S.pinLen) return check(typed);
          if (S.antiPeek) buildPad(); // после КАЖДОГО нажатия цифры меняются местами — по движению пальца ничего не понять
        }));
      });
      pad.append(mk("✓", "fn ok", () => typed && check(typed)));
    };
    const mk = (label, cls, fn) => { const b = document.createElement("button"); b.className = "kp " + cls; b.textContent = label; b.type = "button";
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); fn(); }); return b; };
    // пароль с буквами: своя защитная клавиатура (без всплывающих букв и подсветки) или системная — для автозаполнения из «Паролей»
    const kb = $("#lockkb"), sysBtn = $("#locksys");
    let lang = /[а-яё]/i.test(navigator.language) ? "ru" : "en", shift = false, sysMode = !S.antiPeek;
    const ROWS = { en: ["qwertyuiop", "asdfghjkl", "zxcvbnm"], ru: ["йцукенгшщзх", "фывапролджэ", "ячсмитьбю"], num: ["1234567890", "-_.@#$%&*!", "?+=/:;,'\""] };
    const buildKb = () => {
      kb.innerHTML = "";
      ROWS[lang].forEach((row, ri) => {
        const r = document.createElement("div"); r.className = "kbrow";
        if (ri === 2) r.append(mk(shift ? "⬆︎" : "⇧", "fn" + (shift ? " on" : ""), () => { shift = !shift; buildKb(); }));
        for (const ch of row) { const c = shift ? ch.toUpperCase() : ch; r.append(mk(c, "", () => { typed += c; if (shift) { shift = false; buildKb(); } pulse(); navigator.vibrate?.(8); })); }
        if (ri === 2) r.append(mk("⌫", "fn", () => { typed = typed.slice(0, -1); pulse(); }));
        kb.append(r);
      });
      const r = document.createElement("div"); r.className = "kbrow";
      r.append(mk(lang === "num" ? "abc" : "123", "fn", () => { lang = lang === "num" ? (/[а-яё]/i.test(navigator.language) ? "ru" : "en") : "num"; buildKb(); }));
      r.append(mk(lang === "ru" ? "EN" : "RU", "fn", () => { lang = lang === "ru" ? "en" : "ru"; buildKb(); }));
      r.append(mk("пробел", "fn wide", () => { typed += " "; pulse(); }));
      r.append(mk("✓", "fn ok", () => typed && check(typed)));
      kb.append(r);
    };
    let zone = (CHANNEL === "desktop" && S.deskZone && S.deskZone !== "geo") ? S.deskZone : S.zones?.length ? "wait" : "home"; // пока место не определено — только биометрия
    const applyMode = () => {
      const bioOnly = (zone === "public" || zone === "wait") && !!S.bioId;
      L.classList.toggle("bioonly", bioOnly);
      if (zone !== "home") sysMode = false; // обычная клавиатура и автозаполнение — только дома
      kb.classList.toggle("hidden", digits || sysMode); txt.classList.toggle("hidden", digits || !sysMode); $("#unlock").classList.toggle("hidden", digits || !sysMode);
      sysBtn.classList.toggle("hidden", digits || !S.antiPeek || zone !== "home");
      $("#lockforgot").classList.toggle("hidden", !vaultMeta() || !["home", "work"].includes(zone));
      L.classList.toggle("peek", !!S.antiPeek || zone !== "home");
      $("#lockzone").textContent = zone === "wait" ? "📍 Определяю, где ты…" : zone === "public" ? (S.bioId ? "🌍 Чужое место — вход только через " + bioName() : "🌍 Чужое место — будь осторожен с паролем") : zone === "home" && !S.zones?.length ? "" : "📍 " + (ZONE_LEVELS[zone]?.name || "");
      sysBtn.textContent = sysMode ? "🛡 Защитная клавиатура" : "⌨️ Обычная клавиатура / 🔑 автозаполнение";
      if (!digits && sysMode) { txt.value = ""; setTimeout(() => txt.focus(), 150); } else if (!digits) { buildKb(); txt.blur(); }
    };
    sysBtn.onclick = () => { sysMode = !sysMode; typed = ""; pulse(); applyMode(); };
    // ПК: пароль можно набирать обычной клавиатурой компьютера и в защитном режиме (на экране ничего не видно)
    if (!L.dataset.kbd) { L.dataset.kbd = 1; document.addEventListener("keydown", (e) => {
      if (L.classList.contains("hidden") || !L._keys || e.target === txt || document.querySelector(".modal")) return;
      L._keys(e);
    }, true); }
    L._keys = (e) => {
      if (L.classList.contains("bioonly") || L.classList.contains("spy")) return;
      if (!digits && sysMode) return;
      if (e.key === "Enter") { e.preventDefault(); if (typed) check(typed); return; }
      if (e.key === "Backspace") { e.preventDefault(); typed = typed.slice(0, -1); pulse(); return; }
      if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
      if (digits && !/\d/.test(e.key)) return;
      e.preventDefault(); typed += e.key; pulse();
      if (digits && S.pinLen && typed.length >= S.pinLen) check(typed); else if (digits && S.antiPeek) buildPad();
    };
    if (digits) buildPad();
    applyMode();
    txt.onkeydown = null;
    if (!txt.dataset.bound) { txt.dataset.bound = 1; txt.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("#unlock").click(); } }); }
    $("#unlock").onclick = () => check(txt.value);
    $("#peektog").onclick = () => L.classList.toggle("peek");
    const bio = $("#lockbio");
    bio.classList.toggle("hidden", !S.bioId);
    bio.textContent = "🔓 Войти через " + bioName();
    bio.onclick = async () => { spyStop(); try { if (vaultMeta() ? await vaultBioOpen() : await bioCheck()) done(); else st.textContent = "Не получилось — введи пароль"; } catch (e) { st.textContent = e?.name === "NotAllowedError" ? "Отменено — можно ввести пароль" : "Биометрия недоступна — введи пароль"; } };
    // на компьютерах и Android биометрию можно предложить сразу; на iPhone/iPad Apple требует нажатие кнопки
    if (S.bioId && !isIOS) setTimeout(() => bio.click(), 300);
    if (zone === "wait") currentZone().then((z) => { zone = z.level; applyMode(); });
    // забыл пароль: код восстановления (только дома или на работе — в чужом месте его не вводят)
    $("#lockforgot").onclick = async () => {
      spyStop();
      const code = await ask("🔑 Код восстановления", "Впиши код из 25 знаков, который ты записал (дефисы можно не ставить):");
      if (!code) return;
      st.textContent = "Проверяю код…";
      if (await vaultOpenWith("rc", code)) {
        const np = await ask("Новый пароль", "Придумай новый пароль для VortexGram:", { password: true });
        if (np) { await vaultChangePassword(np); S.pinLen = /^\d+$/.test(np) ? np.length : 0; S.pinDigits = /^\d+$/.test(np); save(); toast("🔒 Пароль изменён"); }
        return done();
      }
      const m = vaultMeta(); m.fails = (m.fails || 0) + 1; vaultSet(m);
      st.textContent = "Код не подошёл";
      if (S.wipeAfter && m.fails >= S.wipeAfter) { await wipeEverything(); alert("VortexGram: превышено число попыток. Все данные приложения на этом устройстве стёрты."); location.reload(); }
    };
    pulse(); st.textContent = "";
  });
  return lockBusy;
}
function lockNow() { if (!S.pinHash && !vaultMeta()) return toast("Сначала задай пароль: ☰ → Уведомления и звук → Замок"); lockScreen(); }
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) clearBadge();
  if (document.hidden) hiddenAt = Date.now();
  else if ((S.pinHash || vaultMeta()) && S.autolockMin && Date.now() - hiddenAt > S.autolockMin * 60000 && hiddenAt) lockScreen();
});

// ---------- привязка кнопок ----------
function bindUI() {
  $("#search").oninput = renderChats;
  $("#ghostbtn").onclick = () => setGhost(!S.ghost);
  $("#torbtn").onclick = torDialog;
  if (S.torWatch) { torCheck(); setInterval(() => { if (!document.hidden) torCheck(); }, 180000); document.addEventListener("visibilitychange", () => { if (!document.hidden) torCheck(); }); }
  $("#back").onclick = () => { document.body.classList.remove("inchat"); current = null; renderChats(); };
  $("#send").onclick = sendText;
  $("#input").addEventListener("input", onTyping);
  $("#input").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && matchMedia("(pointer:fine)").matches) { e.preventDefault(); sendText(); } });
  $("#attach").onclick = (e) => popMenu(e.clientX, e.clientY, [
    ["🖼 Фото, видео или файл" + (S.stripMeta ? " (без метаданных)" : ""), () => $("#filepick").click()],
    ["📋 Вставить скопированное фото / скриншот", pasteFromClipboard],
    ["📍 Геолокация с маскировкой", locationDialog],
    innerWidth <= 300 ? ["⭕ Кружок (видеосообщение)", () => $("#roundbtn").click()] : [null], // на очень узких экранах кнопка кружка спрятана сюда
  ]);
  $("#filepick").onchange = (e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length && current) sendFiles(f); };
  $("#input").addEventListener("paste", (e) => { const f = clipFiles(e.clipboardData); if (!f.length || !current) return; e.preventDefault(); pasteDialog(f); });
  $("#mic").onclick = toggleRecord;
  $("#reccancel").onclick = () => { if (rec) { try { navigator.vibrate?.(15); } catch { /* */ } stopRecord(false); } };
  addEventListener("keydown", (e) => { if (e.key === "Escape" && rec) { e.preventDefault(); stopRecord(false); } });
  $("#roundbtn").onclick = () => roundRecorder();
  // нажми на имя/аватар в шапке чата — страничка профиля
  for (const sel of ["#cava", "#chathead .mid"]) { const el = $(sel); el.style.cursor = "pointer"; el.setAttribute("role", "button"); el.title = "Профиль"; el.onclick = () => current && profileOpen(current.entity).catch((e) => toast("Не получилось открыть профиль: " + e.message)); }
  $("#msgs").addEventListener("click", (e) => {
    const a = e.target.closest("a[href]"); if (!a) return;
    const mt = /^https?:\/\/t\.me\/([A-Za-z0-9_]{4,})\?(voicechat|videochat|livestream)/i.exec(a.href); if (!mt) return;
    const ch = [...chats.values()].find((x) => (x.entity?.username || "").toLowerCase() === mt[1].toLowerCase());
    if (ch) { e.preventDefault(); openChat(ch).then(() => voiceChat(ch, /video/i.test(mt[2]))); }
  }, true);
  $("#replyx").onclick = () => { if (editId) $("#input").value = ""; replyTo = null; editId = null; $("#replybar").classList.add("hidden"); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && rec) stopRecord(false); });
  $("#callbtn").onclick = () => current?.isUser ? phoneCall(current) : voiceChat(current);
  $("#vcallbtn").onclick = () => current?.isUser ? phoneCall(current, true) : voiceChat(current, true);
  if (isBot) { $("#callbtn").classList.add("hidden"); $("#vcallbtn").classList.add("hidden"); }
  $("#chatmenu").onclick = (e) => popMenu(e.clientX, e.clientY, [
    current?.isUser ? ["📞 Позвонить (со сменой голоса)", () => phoneCall(current)] : ["🎙 Голосовой чат (со сменой голоса)", () => voiceChat(current)],
    current?.isUser ? ["📹 Видеозвонок (фон скрыт)", () => phoneCall(current, true)] : ["📹 Видеочат (фон скрыт)", () => voiceChat(current, true)],
    ["📰 ИИ-пересказ чата", summarize],
    ["🔊 Прочитать последнее сообщение", async () => { const [m] = await client.getMessages(current.entity, { limit: 1 }); if (m?.message) speak(m.message); }],
    ["✔ Прочитать (даже в призраке)", () => markRead(current, true)],
    ["🔄 Обновить", () => openChat(current)],
    (S.hiddenMsgs?.[current?.key] || []).length ? [`👁 Показать скрытые (${S.hiddenMsgs[current.key].length})`, () => { delete S.hiddenMsgs[current.key]; save(); openChat(current); toast("Скрытые сообщения снова видны"); }] : [null],
  ]);
  $("#menubtn").onclick = (e) => popMenu(e.clientX, e.clientY, [
    [(S.ghost ? "✅ " : "") + "👻 Призрак", () => setGhost(!S.ghost)],
    ["🧅 Tor — скрыть IP", torDialog],
    ["🔒 Приватность и защита", privacyDialog],
    ["🎭 Изменение голоса", voiceDialog],
    ...(CHANNEL === "mobile" ? [["🧘 Расслабиться — звуки и ритмы", relaxDialog]] : []),
    ["🎙 Голосовой профиль — анализ голоса", voiceLab],
    ["📡 Рядом — переписка без интернета", meshOpen],
    ["🤖 Автоответы", rulesDialog],
    ["🗑 Удалённые сообщения", deletedDialog],
    ["🙈 Скрытые чаты", () => { $("#search").value = "#скрытые"; renderChats(); }],
    ["🎉 Праздники мира", holidaysDialog],
    ["✉️ Новогоднее пожелание", () => openWish()],
    ["✍️ Письмо пером (указ, грамота, фирман…)", openLetter],
    ["🎨 Темы оформления (100)", themeDialog],
    ["✨ Видео-эффекты (фон, фигура, маски)", pickVideoFx],
    ["📼 Записи звонков", recordingsDialog],
    ["⚙ Настройки и размер текста", settingsDialog],
    ["🔔 Уведомления и звук", privacyDialog],
    ["📋 Журнал последнего звонка", showCallLog],
    ["👥 Аккаунты и боты", settingsDialog],
    ["🔗 Ссылка для друга", inviteDialog],
    ["🛡 Защита аккаунта", securityCenter],
    ["🔐 Заблокировать сейчас", lockNow],
    ["⬆️ Обновления", () => { if (!devMenuTap()) checkUpdates(true); }],
    ...(S.dev ? [["🛠 Разработчик", devDialog]] : []),
    ["❓ Помощь", helpDialog],
  ]);
  setInterval(() => { if (!document.hidden) loadChats().catch(() => {}); }, 120000);
  setTimeout(() => afterUpdate().finally(() => setTimeout(() => checkUpdates(false), 2000)), 1500);
  if (CHANNEL === "desktop") pcExtras();
  setInterval(() => { if (!document.hidden) checkUpdates(false); }, 30 * 60 * 1000);
  setTimeout(startHolidaysLater, 2500); // праздничная тема — после того, как всё загрузилось
}
// 🎉 праздники мира: сами по календарю; во время звонка частицы на паузе
let HOL = null, HOLmod = null;
async function startHolidaysLater() {
  if (HOL) return HOL.tick();
  try {
    HOLmod = HOLmod || (await import("./holidays.js?v=" + APP_VERSION));
    const fake = S.dev && localStorage.getItem("vgFakeDate"); // проверка любой даты — только в режиме разработчика
    const base = fake ? new Date(fake) : null, t0 = Date.now();
    HOL = HOLmod.startHolidays({ S, save, toast, inCall: () => !!callActive(), busy: () => callActive() || !!document.querySelector("#roundrec") || !!document.querySelector("#wishov") || window.vgMicBusy === true, now: base && !isNaN(base) ? () => new Date(+base + (Date.now() - t0)) : null, wish: () => openWish() });
  } catch (e) { console.warn("holidays", e); }
}
// ✉️ новогоднее пожелание: письмо-открытка, Telegram доставит его сам ровно в полночь
async function openLetter() { return openWish({ mode: "letter" }); }
async function openWish(opts = {}) {
  if (!client || isBot) return info("✍️ Письмо", "Нужен вход в свой аккаунт Telegram.");
  const W = await import("./wish.js?v=" + APP_VERSION);
  const fake = S.dev && localStorage.getItem("vgFakeDate"), base = fake ? new Date(fake) : null, t0 = Date.now();
  W.wishComposer({
    mode: opts?.mode === "letter" ? "letter" : "ny", S, save, toast, ai: (sys, t) => ai(sys, t), hasAI: () => !!S.aiKey || S.aiProv === "local", me: [me?.firstName, me?.lastName].filter(Boolean).join(" "),
    now: base && !isNaN(base) ? () => new Date(+base + (Date.now() - t0)) : null,
    chats: () => [...chats.values()].filter((c) => c.entity && c.key !== "me").sort((a, b) => (b.date || 0) - (a.date || 0)).map((c) => ({ key: c.key, title: c.title || "Без имени", entity: c.entity })),
    send: async (c, blob, caption, when, html) => {
      const f = new TG.CustomFile(opts?.mode === "letter" ? "pismo.png" : "pozhelanie.png", blob.size, "", TG.Buffer.from(await blob.arrayBuffer()));
      await client.sendFile(c.entity, { file: f, caption, parseMode: html ? "html" : undefined, scheduleDate: when ? Math.floor(+when / 1000) : undefined });
    },
    celebrate: () => HOL?.celebrate?.(),
  });
}
async function holidaysDialog() {
  HOLmod = HOLmod || (await import("./holidays.js?v=" + APP_VERSION));
  const now = new Date(), cur = HOL?.current();
  const fmt = (d) => d.toLocaleDateString("ru", { day: "numeric", month: "long" });
  const d = document.createElement("div");
  d.innerHTML = `<div class="hint">VortexGram сам следит за календарём всего мира и в нужный день включает праздничную тему: эффекты, цвет, поздравление и звук. Каждый год — немного по-своему.</div>
    ${cur ? `<div class="field" style="margin-top:.6em"><b>Сейчас:</b> ${esc(cur.name)}</div>` : ""}
    <label class="field" style="display:flex;gap:.9em;align-items:center;cursor:pointer"><input type="checkbox" id="holon" style="width:auto;min-width:0;flex:none;margin:0;transform:scale(1.4)" ${S.holidays !== false ? "checked" : ""}> 🎉 Праздничные темы автоматически</label>
    <label class="field" style="display:flex;gap:.9em;align-items:center;cursor:pointer"><input type="checkbox" id="holsnd" style="width:auto;min-width:0;flex:none;margin:0;transform:scale(1.4)" ${S.holSound !== false ? "checked" : ""}> 🔊 Праздничные звуки</label>
    <label class="field" style="display:flex;gap:.9em;align-items:center;cursor:pointer"><input type="checkbox" id="holdec" style="width:auto;min-width:0;flex:none;margin:0;transform:scale(1.4)" ${S.holDecor !== false ? "checked" : ""}> 🎄 Украшать интерфейс (ёлка, гирлянды, шапки снега…)</label>
    <label class="field" style="display:flex;gap:.9em;align-items:center;cursor:pointer"><input type="checkbox" id="holmus" style="width:auto;min-width:0;flex:none;margin:0;transform:scale(1.4)" ${S.holMusic !== false ? "checked" : ""}> 🎵 Музыка и звуки праздника фоном (играют всё время, тихо; при звонке и голосовых затихают)</label>
    <div class="field">Громкость фона: <input type="range" id="holvol" min="5" max="100" value="${Math.round((S.holVol ?? 0.4) * 100)}" style="width:100%"></div>
    <label class="field" style="display:flex;gap:.9em;align-items:center;cursor:pointer"><input type="checkbox" id="holvoice" style="width:auto;min-width:0;flex:none;margin:0;transform:scale(1.4)" ${S.holVoice !== false ? "checked" : ""}> 🎅 Гости говорят («Хо-хо-хо!»)</label>
    <div class="field" style="border:1px solid var(--line,#444);border-radius:12px;padding:.6em"><b>🎅 Голос Деда Мороза</b> <span id="svst" class="hint"></span>
      <div class="hint" style="margin:.3em 0">Скажи в микрофон «Хо-хо-хо! С Новым годом!» — приложение само сделает голос низким и басовитым, как у настоящего Деда Мороза. До 8 секунд.</div>
      <div style="display:flex;flex-wrap:wrap;gap:.4em"><button class="lgbtn" id="svrec" style="flex:1">🎙 Записать</button><button class="lgbtn" id="svfile" style="flex:1">📁 Из файла</button><button class="lgbtn" id="svplay" style="flex:1">▶️ Послушать</button><button class="lgbtn" id="svdef" style="flex:1">↩️ Обычный</button></div>
      <input type="file" id="svin" accept="audio/*" style="display:none"></div>
    <label class="field" style="display:flex;gap:.9em;align-items:center;cursor:pointer"><input type="checkbox" id="holtaps" style="width:auto;min-width:0;flex:none;margin:0;transform:scale(1.4)" ${S.holTaps !== false ? "checked" : ""}> ✨ Значки от касаний</label>
    <div class="field">Сколько эффектов: <select id="holint"><option value="0.5">Чуть-чуть</option><option value="1">Обычно</option><option value="1.6">Ярко!</option></select></div>
    <div style="margin-top:.6em"><b>Ближайшие праздники</b> <span class="hint">(нажми — посмотреть тему)</span></div>
    <div id="hollist" style="display:flex;flex-direction:column;gap:.35em;margin-top:.4em;max-height:40vh;overflow:auto"></div>`;
  d.querySelector("#holint").value = String(S.holIntensity ?? 1);
  { /* 🎙 свой голос Деда Мороза */
    const st = d.querySelector("#svst"), rec = d.querySelector("#svrec"), upd = () => { st.textContent = HOLmod.hasSantaVoice() ? "· сейчас твой голос ✅" : "· сейчас обычный"; };
    const use = async (blob) => { st.textContent = "· делаю голос…"; try { await HOLmod.makeSantaVoice(blob); upd(); toast("🎅 Готово! Теперь Дед Мороз говорит этим голосом"); HOLmod.playSantaVoice(); } catch (e) { upd(); toast("⚠️ " + (e.message || e)); } };
    let mr = null, tm = null; upd();
    rec.onclick = async () => {
      if (mr) { mr.stop(); return; }
      try {
        const ms = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }), parts = [];
        mr = new MediaRecorder(ms); mr.ondataavailable = (e) => e.data.size && parts.push(e.data);
        mr.onstop = () => { clearInterval(tm); window.vgMicBusy = false; ms.getTracks().forEach((t) => t.stop()); rec.textContent = "🎙 Записать"; const type = mr.mimeType; mr = null; use(new Blob(parts, { type })); };
        let left = 8; rec.textContent = "⏹ Стоп (" + left + ")"; window.vgMicBusy = true; mr.start();
        tm = setInterval(() => { left--; rec.textContent = "⏹ Стоп (" + left + ")"; if (left <= 0 && mr) mr.stop(); }, 1000);
      } catch { toast("⚠️ Нет доступа к микрофону"); mr = null; }
    };
    d.querySelector("#svfile").onclick = () => d.querySelector("#svin").click();
    d.querySelector("#svin").onchange = (e) => { const f = e.target.files?.[0]; if (f) use(f); };
    d.querySelector("#svplay").onclick = async () => { if (HOLmod.hasSantaVoice()) HOLmod.playSantaVoice(); else HOLmod.voiceFx("santa"); };
    d.querySelector("#svdef").onclick = () => { HOLmod.clearSantaVoice(); upd(); toast("Голос Деда Мороза — обычный"); };
  }
  d.querySelector("#holvol").oninput = (e) => { HOL?.setVolume(+e.target.value / 100); save(); }; // меняется сразу, на слух
  const list = d.querySelector("#hollist");
  for (const h of HOLmod.upcoming(now, 12)) {
    const b = document.createElement("button"); b.className = "lgbtn"; b.style.justifyContent = "flex-start";
    const days = Math.round((new Date(h.day.getFullYear(), h.day.getMonth(), h.day.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
    const live = HOLmod.holidaysOn(now).some((x) => x.id === h.id && x.year === h.year);
    b.innerHTML = `<span>${live ? "🎉 " : ""}${esc(h.name)}<small>${fmt(h.day)} ${h.day.getFullYear()} · ${live ? "идёт сейчас" : days <= 0 ? "сегодня" : days === 1 ? "завтра" : "через " + plural(days, "день", "дня", "дней")}</small></span>`;
    b.onclick = () => { document.querySelectorAll(".modal").forEach((m) => m.remove()); (HOL || HOLmod.startHolidays({ S, save, toast })).preview(h.id, h.year); };
    list.append(b);
  }
  const ok = await modal("🎉 Праздники мира", d, [["Закрыть", null], ["Сохранить", true]]);
  if (!ok) return;
  S.holidays = d.querySelector("#holon").checked; S.holSound = d.querySelector("#holsnd").checked; S.holMusic = d.querySelector("#holmus").checked; if (S.holMusic) S.holMuted = false; S.holDecor = d.querySelector("#holdec").checked; S.holVoice = d.querySelector("#holvoice").checked; S.holTaps = d.querySelector("#holtaps").checked; S.holIntensity = +d.querySelector("#holint").value; save();
  if (HOL) HOL.restart(); else startHolidaysLater();
  toast(S.holidays ? "🎉 Праздничные темы включены" : "Праздничные темы выключены");
}

boot().catch((e) => { console.error(e); info("Ошибка", String(e.message || e)); });


// ================= система обновлений =================
// versions.json в корне сайта: для каждого канала — своя версия и список нового.
// Планшеты/телефоны (mobile) получают обновление первыми; ПК/ноутбуки (desktop) — когда выпущено для них:
// программа на ПК открывает «замороженную» копию releases/<версия>/, и по кнопке «Обновить» переходит на новую.
const verNum = (v) => String(v || "0").split(".").map((x) => parseInt(x, 10) || 0);
const verNewer = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
let updShown = "";
async function fetchVersions() {
  const r = await fetch(ROOT + "versions.json?t=" + Date.now(), { cache: "no-store" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
async function checkUpdates(manual) {
  let V;
  try { V = await fetchVersions(); } catch (e) { if (manual) info("⬆️ Обновления", "Не удалось проверить обновления — нет интернета?\n\nТвоя версия: " + APP_VERSION); return; }
  const ch = V.channels?.[CHANNEL] || {};
  const newer = ch.version && verNewer(ch.version, APP_VERSION);
  if (!newer) {
    if (manual) {
      const other = V.channels?.[CHANNEL === "desktop" ? "mobile" : "desktop"];
      info("⬆️ Обновления", `✅ У тебя последняя версия: ${APP_VERSION}\nУстройство: ${CHANNEL === "desktop" ? "💻 ПК / ноутбук" : "📱 планшет / телефон"}` +
        (CHANNEL === "desktop" && other?.version && verNewer(other.version, APP_VERSION) ? `\n\nНа планшетах уже ${other.version} — для ПК обновление скоро выйдет.` : ""));
    }
    return;
  }
  if (!manual && updShown === ch.version) return;
  updShown = ch.version;
  if (!manual && (PC || GC)) { toast(`⬆️ Доступно обновление ${ch.version} — после звонка: ☰ → Обновления`, 5000); return; }
  const d = document.createElement("div");
  const notes = (ch.notes || []).map((n) => `<li>${esc(n)}</li>`).join("");
  d.innerHTML = `<div style="font-size:1.15em;margin-bottom:.4em">Новая версия <b>${esc(ch.version)}</b> <span class="hint">(у тебя ${APP_VERSION})</span></div>
    ${notes ? `<div><b>Что нового:</b></div><ul style="margin:.3em 0 .6em 1.1em;padding:0;line-height:1.5">${notes}</ul>` : ""}
    <div class="hint">Вход, чаты, пароль и настройки сохранятся. Обновление займёт пару секунд.</div>`;
  const go = await modal("⬆️ Доступно обновление", d, [["Позже", null], ["⬆️ Обновить", true]]);
  if (go) applyUpdate(ch.version);
}
// ---------- красивое обновление: полоска, этапы и человечек-грузчик ----------
function updScreen(title) {
  document.getElementById("updscr")?.remove();
  const o = document.createElement("div"); o.id = "updscr";
  o.innerHTML = `<div class="ubox">
    <svg class="uman" viewBox="0 0 200 150" aria-hidden="true">
      <ellipse cx="100" cy="140" rx="70" ry="6" fill="#0006"/>
      <g class="ubody">
        <rect x="62" y="56" width="76" height="62" rx="20" fill="#3b82f6"/>
        <rect x="70" y="20" width="60" height="44" rx="18" fill="#60a5fa"/>
        <rect x="80" y="34" width="40" height="16" rx="8" fill="#0b1220"/>
        <circle class="ueye" cx="91" cy="42" r="4" fill="#7dd3fc"/><circle class="ueye" cx="109" cy="42" r="4" fill="#7dd3fc"/>
        <line x1="100" y1="20" x2="100" y2="8" stroke="#93c5fd" stroke-width="4" stroke-linecap="round"/><circle class="ulamp" cx="100" cy="6" r="5" fill="#facc15"/>
        <g class="uarm"><rect x="128" y="62" width="34" height="12" rx="6" fill="#60a5fa"/>
          <g class="ubox2"><rect x="148" y="40" width="34" height="30" rx="5" fill="#f59e0b"/><path d="M148 52h34" stroke="#b45309" stroke-width="3"/><text x="165" y="66" font-size="11" text-anchor="middle" fill="#7c2d12" font-weight="700">v</text></g></g>
        <rect class="ulegl" x="76" y="114" width="14" height="22" rx="6" fill="#1d4ed8"/><rect class="ulegr" x="110" y="114" width="14" height="22" rx="6" fill="#1d4ed8"/>
      </g></svg>
    <div class="utitle">${esc(title)}</div>
    <div class="ustage">Готовлюсь…</div>
    <div class="ubar"><i></i></div>
    <div class="upct">0%</div>
    <div class="unote">Не закрывай VortexGram — вход, чаты и пароль сохранятся.</div></div>`;
  document.body.append(o);
  const set = (p, stage) => { o.querySelector(".ubar i").style.width = p + "%"; o.querySelector(".upct").textContent = Math.round(p) + "%"; if (stage) o.querySelector(".ustage").textContent = stage; };
  return { set, el: o };
}
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
async function animateTo(ui, from, to, ms, stage) { const n = Math.max(1, Math.round(ms / 40)); for (let i = 1; i <= n; i++) { ui.set(from + (to - from) * i / n, i === 1 ? stage : null); await tick(40); } }
async function applyUpdate(ver) {
  const ui = updScreen(`⬆️ Обновление VortexGram ${ver}`);
  const base = CHANNEL === "desktop" ? ROOT + "releases/" + encodeURIComponent(ver) + "/" : ROOT;
  const files = ["index.html", "app.js", "voice.js", "voice-worklet.js", "video-fx.js", "privacy.js", "themes.js", "holidays.js", "tree.js", "wish.js", "quill.js", "scenes.js"].map((f) => base + f + (f === "index.html" ? "" : "?v=" + ver));
  await animateTo(ui, 0, 4, 600, "🔎 Проверяю обновление…");
  // скачиваю по-настоящему, со счётом байтов
  let got = 0; const total = 1.6e6;
  for (const [i, u] of files.entries()) {
    ui.set(4 + Math.min(70, got / total * 70), `📥 Скачиваю: файл ${i + 1} из ${files.length}`);
    try {
      const r = await fetch(u, { cache: "reload" }); const rd = r.body?.getReader();
      if (rd) for (;;) { const { done, value } = await rd.read(); if (done) break; got += value.length; ui.set(4 + Math.min(70, got / total * 70)); }
    } catch {}
    await tick(150);
  }
  await animateTo(ui, Math.max(74, 4 + Math.min(70, got / total * 70)), 80, 700, "🧩 Проверяю файлы…");
  try { const reg = await navigator.serviceWorker?.getRegistration(ROOT); await reg?.update(); } catch {}
  await animateTo(ui, 80, 92, 1400, "⚙️ Устанавливаю…");
  try { const keys = await caches.keys(); await Promise.all(keys.filter((k) => k !== "vg-badge").map((k) => caches.delete(k))); } catch {}
  await animateTo(ui, 92, 100, 700, "🔄 Перезапускаю…");
  S.updFrom = APP_VERSION; save();
  await tick(300);
  if (CHANNEL === "desktop") location.href = base; // программа запомнит новую версию
  else location.reload();
}
// первый запуск после обновления: «установка завершена» и что нового
async function afterUpdate() {
  const from = S.updFrom || (S.seenVer && S.seenVer !== APP_VERSION ? S.seenVer : (!S.seenVer && CHANNEL === "desktop" && S.deskSizeV ? "5.54.0" : ""));
  if (!from || from === APP_VERSION) { if (S.seenVer !== APP_VERSION) { S.seenVer = APP_VERSION; save(); } return; }
  S.updFrom = ""; S.seenVer = APP_VERSION; save();
  const ui = updScreen(`✅ VortexGram ${APP_VERSION}`);
  await animateTo(ui, 0, 100, 1600, "⚙️ Завершаю установку…");
  ui.el.querySelector(".ustage").textContent = "🎉 Готово! Обновлено с " + from;
  ui.el.classList.add("udone"); await tick(1400); ui.el.remove();
  try { const V = await fetchVersions(); const notes = V.channels?.[CHANNEL]?.notes || []; if (notes.length) info("🎉 Что нового в " + APP_VERSION, notes.map((n) => "• " + n).join("\n")); } catch {}
}


// ================= ПК: то, что удобно на компьютере =================
function pcExtras() {
  // горячие клавиши
  document.addEventListener("keydown", (e) => {
    if (!$("#lock").classList.contains("hidden")) return;
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && (k === "k" || k === "f" || k === "л" || k === "а")) { e.preventDefault(); $("#search").focus(); $("#search").select(); return; }
    if (ctrl && (k === "l" || k === "д")) { e.preventDefault(); lockNow(); return; }
    if (ctrl && (k === "," || k === "б")) { e.preventDefault(); settingsDialog(); return; }
    if (e.key === "Escape") {
      const m = document.querySelectorAll(".modal"); if (m.length) return; // окно закрывается само
      if (document.querySelector(".menu")) { document.querySelectorAll(".menu").forEach((x) => x.remove()); return; }
      if (current) { e.preventDefault(); $("#back").click(); }
      return;
    }
    if (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      const list = [...document.querySelectorAll("#chats > [data-key]")]; if (!list.length) return;
      let i = list.findIndex((el) => el.dataset.key === current?.key);
      i = e.key === "ArrowDown" ? Math.min(list.length - 1, i + 1) : Math.max(0, i - 1);
      list[i]?.click();
    }
  });
  // перетащить файлы в окно — отправить в открытый чат
  let dz = null;
  document.addEventListener("dragover", (e) => {
    if (!current || !e.dataTransfer?.types?.includes("Files")) return;
    e.preventDefault();
    if (!dz) { dz = document.createElement("div"); dz.id = "dropzone"; dz.textContent = "📎 Отпусти — отправлю в «" + current.title + "»"; document.body.append(dz); }
  });
  document.addEventListener("dragleave", (e) => { if (dz && (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= innerWidth || e.clientY >= innerHeight)) { dz.remove(); dz = null; } });
  document.addEventListener("drop", (e) => {
    if (dz) { dz.remove(); dz = null; }
    const f = [...(e.dataTransfer?.files || [])]; if (!f.length || !current) return;
    e.preventDefault(); sendFiles(f);
  });
}
function pcSettingsBlock() {
  const w = document.createElement("div"); w.className = "field";
  const auto = S.pcAutostart !== false;
  w.innerHTML = `<b>🖥 Компьютер</b>
    <label class="ck" style="margin-top:.4em"><input type="checkbox" id="pcauto" ${auto ? "checked" : ""}><span>🚀 Запускать VortexGram вместе с Fedora (тихо, в трее)<br><span class="hint">уведомления и автоответы работают, даже если окно не открывал — вместо push-уведомлений телефона</span></span></label>
    <label class="ck"><input type="checkbox" id="pcshield" ${S.shieldDesk ? "checked" : ""}><span>🛡 Шторка, когда переключаешься в другую программу<br><span class="hint">переписка размывается, пока окно VortexGram не активно</span></span></label>
    <div class="hint" style="margin-top:.4em">⌨️ Клавиши: <b>Ctrl+K</b> — поиск · <b>Alt+↑/↓</b> — соседний чат · <b>Esc</b> — закрыть · <b>Ctrl+L</b> — заблокировать · <b>Ctrl+,</b> — настройки · <b>Ctrl+V</b> и перетаскивание — отправить файл</div>`;
  w.querySelector("#pcauto").onchange = (e) => { S.pcAutostart = e.target.checked; save(); if (!pcCmd("autostart=" + (e.target.checked ? 1 : 0))) toast("Сработает после обновления программы"); else toast(e.target.checked ? "🚀 Будет запускаться с Fedora" : "Автозапуск выключен"); };
  w.querySelector("#pcshield").onchange = (e) => { S.shieldDesk = e.target.checked; save(); };
  return w;
}


// ================= 🎙 Голосовой профиль (все устройства) =================
// Цифры голоса — биометрия: в базе храню зашифрованными ключом сейфа, если пароль VortexGram задан.
let VLmod = null;
// ================= 📡 Рядом — переписка без интернета (все устройства) =================
let MESHmod = null;
async function meshOpen(onClose) {
  try { await loadTG(); } catch { /* QR тогда только кодом */ }
  MESHmod = MESHmod || await import("./mesh.js?v=5.54.0");
  return MESHmod.openMesh({
    toast, info, modal, myName: me ? [me.firstName, me.lastName].filter(Boolean).join(" ") : "",
    ask: (title, label, value = "") => ask(title, label, { value }),
    seal: async (t) => (VK ? { mid: t.mid, enc: await aesEnc(VK, te.encode(JSON.stringify(t))) } : t),
    open: async (rec) => { if (!rec.enc) return rec; if (!VK) return null; try { return JSON.parse(td.decode(await aesDec(VK, rec.enc))); } catch { return null; } },
    qr: (text) => { const q = TG.qrcode(0, "L"); q.addData(text); q.make(); const n = q.getModuleCount(), c = document.createElement("canvas"), px = 8; c.width = c.height = (n + 8) * px; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#000"; for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + 4) * px, (r + 4) * px, px, px); return c; },
    onClose: typeof onClose === "function" ? onClose : null,
  });
}
// нет интернета при запуске — не застреваю на «подключении», а предлагаю «Рядом»
async function offlineGate(reason) {
  const r = await modal("🟡 Нет связи с Telegram", (reason ? reason + "\n\n" : "") + "Можно переписываться с теми, кто рядом, без интернета — через общую Wi-Fi сеть или точку доступа с телефона.", [["🔄 Повторить", "retry"], ["📡 Рядом — без интернета", "mesh"]], { sticky: true });
  if (r === "mesh") return meshOpen(() => offlineGate());
  location.reload();
}
async function voiceLab() {
  VLmod = VLmod || await import("./voicelab.js?v=5.54.0");
  VLmod.openVoiceLab({
    toast, prepMic: async () => { try { callAudioPrep(); } catch { /* */ } },
    ask: (title, label, value = "") => ask(title, label, { value }),
    confirm: (text) => modal("🎙 Голосовой профиль", text, [["Отмена", false], ["Да", true]]),
    seal: async (t) => (VK ? { id: t.id, enc: await aesEnc(VK, te.encode(JSON.stringify(t))) } : t),
    open: async (rec) => { if (!rec.enc) return rec; if (!VK) return null; try { return JSON.parse(td.decode(await aesDec(VK, rec.enc))); } catch { return null; } },
  });
}
// ================= 🧘 Расслабиться (планшеты и телефоны) =================
let RX = null, RXmod = null;
async function relaxDialog() {
  RXmod = RXmod || await import("./relax.js?v=5.54.0");
  RX = RX || new RXmod.Relax();
  const M = RXmod.MODES;
  document.getElementById("relax")?.remove();
  const o = document.createElement("div"); o.id = "relax";
  const card = (k) => `<button class="rxc" data-k="${k}"><span class="rxi">${M[k].icon}</span><span><b>${M[k].name}</b><br><small>${M[k].hint}</small></span></button>`;
  o.innerHTML = `<div class="rxtop"><b>🧘 Расслабиться</b><button id="rxclose" aria-label="Закрыть">✕</button></div>
    <div class="rxorb"><div class="rxring"></div><div class="rxball"></div><div class="rxtxt" id="rxtxt">Выбери звук</div></div>
    <div class="rxnow" id="rxnow">&nbsp;</div>
    <div class="rxsleep" id="rxsleep">
      <div class="rxsh"><span class="rxi">🌙</span><span><b>Погружение в сон — 45 минут</b><br><small>ритм плавно опускается 10 → 6 → 4.5 → 1.5 Гц · шум, дрон 432 Гц, генератор</small></span>
        <button id="slgo" class="main">▶ Начать</button></div>
      <div class="rxprof">Звук идёт в: ${[["auto", "🔎 Авто"], ["premium", "🎧✨ AirPods / флагманские"], ["phones", "🎧 Обычные наушники"], ["speaker", "🔊 Динамик"]]
        .map(([k, n]) => `<button class="rxp" data-p="${k}">${n}</button>`).join("")}</div>
      <div class="rxslinfo" id="slinfo"></div>
      <div class="ubar rxslbar"><i id="slbar"></i></div>
    </div>
    <div class="rxsec">🎧 Только в наушниках — бинауральные ритмы</div>
    <div class="rxgrid">${["alpha", "theta", "delta"].map(card).join("")}</div>
    <div class="rxsec">🔊 Динамик или наушники — изохронные тоны и мягкий фильтр</div>
    <div class="rxgrid">${["isoA", "isoT", "soft"].map(card).join("")}</div>
    <div class="rxctl">
      <label>🔈 Громкость <input type="range" id="rxvol" min="0" max="100" value="${Math.round((S.rxVol ?? 0.6) * 100)}"></label>
      <label>⏱ Таймер <select id="rxtime">${[[0, "без таймера"], [10, "10 мин"], [20, "20 мин"], [30, "30 мин"], [60, "1 час"]].map(([v, n]) => `<option value="${v}" ${(S.rxTime ?? 20) == v ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <button id="rxstop" class="main">⏹ Стоп</button>
    </div>
    <div class="hint rxnote">Звук плавно нарастает и затихает (4 сек). Пока играет, экран не гаснет — можно положить iPad рядом.<br>
      Это звуки для расслабления, а не лечение. Если тревога или паника сильные и не проходят — обратись к врачу или близкому человеку.</div>`;
  document.body.append(o);
  const setUI = () => {
    const k = RX.mode; o.querySelectorAll(".rxc").forEach((b) => b.classList.toggle("on", b.dataset.k === k));
    o.classList.toggle("playing", !!k);
    if (k) { const c = M[k].color; o.style.setProperty("--rx1", c[0]); o.style.setProperty("--rx2", c[1]); }
    $("#rxnow").textContent = k ? `▶ ${M[k].icon} ${M[k].name}` + (M[k].group === "bin" ? " · надень наушники 🎧" : "") : "\u00a0";
  };
  // дыхание: вдох 4 сек — выдох 6 сек (надпись в такт шару)
  let breath = 0; const bt = setInterval(() => { if (!document.body.contains(o)) return clearInterval(bt); if (!RX.mode && !SJ?.on) { $("#rxtxt").textContent = "Выбери звук"; return; } breath = (breath + 1) % 10; $("#rxtxt").textContent = breath < 4 ? "Вдох…" : "Выдох…"; }, 1000);
  o.querySelectorAll(".rxc").forEach((b) => b.onclick = async () => {
    const k = b.dataset.k;
    if (RX.mode === k) { await RX.stop(); keepAwake(false); setUI(); return; }
    if (M[k].group === "bin" && !S.rxPhonesOk) { S.rxPhonesOk = true; save(); toast("🎧 Бинауральные ритмы работают только в наушниках: в левое и правое ухо идут разные частоты"); }
    await RX.start(k, S.rxVol ?? 0.6); breath = -1; keepAwake(true); setUI();
    RX.sleepAfter(+$("#rxtime").value, () => { keepAwake(false); setUI(); toast("🌙 Таймер: звук плавно выключен"); });
  });
  $("#rxvol").oninput = (e) => { S.rxVol = e.target.value / 100; RX.setVolume(S.rxVol); };
  $("#rxvol").onchange = () => save();
  $("#rxtime").onchange = (e) => { S.rxTime = +e.target.value; save(); if (RX.mode) RX.sleepAfter(S.rxTime, () => { keepAwake(false); setUI(); }); };
  $("#rxstop").onclick = async () => { await RX.stop(); keepAwake(false); setUI(); };
  $("#rxclose").onclick = () => { o.remove(); if (RX.mode || SJ?.on) toast("🧘 Звук играет дальше — ☰ → Расслабиться, чтобы выключить"); };
  setUI();
  sleepUI(o);
}

// ---------- 🌙 Погружение в сон: 45 минут, 3 профиля вывода, Hot-Swap ----------
let SJ = null, SJtick = null, SJwatch = false;
async function sleepProfile() { return (S.slProf && S.slProf !== "auto") ? S.slProf : await RXmod.detectProfile(); }
function sleepUI(o) {
  const R = RXmod, info = o.querySelector("#slinfo"), bar = o.querySelector("#slbar"), go = o.querySelector("#slgo");
  SJ = SJ || new R.SleepJourney();
  const mark = () => o.querySelectorAll(".rxp").forEach((b) => b.classList.toggle("on", b.dataset.p === (S.slProf || "auto")));
  const draw = () => {
    if (!document.body.contains(o)) return clearInterval(SJtick);
    o.querySelector("#rxsleep").classList.toggle("playing", SJ.on);
    o.classList.toggle("playing", SJ.on || !!RX.mode); if (SJ.on) { o.style.setProperty("--rx1", "#818cf8"); o.style.setProperty("--rx2", "#312e81"); }
    go.textContent = SJ.on ? "⏹ Стоп" : "▶ Начать";
    if (!SJ.on) { info.textContent = "Лучше в наушниках. Можно просто лечь и закрыть глаза — в конце звук сам затихнет за 5 минут и выключится."; bar.style.width = "0"; return; }
    const t = SJ.elapsed(), st = R.SLEEP_STAGES.find(([a, b]) => t >= a && t < b) || R.SLEEP_STAGES[3];
    const left = Math.max(0, R.SLEEP_LEN - t), mm = Math.floor(left / 60), ss = String(Math.floor(left % 60)).padStart(2, "0");
    info.innerHTML = `<b>${st[2]}</b> · ритм <b>${R.beatAt(t).toFixed(1)} Гц</b> · осталось ${mm}:${ss} · ${R.PROFILES[SJ.profile].icon} ${R.PROFILES[SJ.profile].name}`;
    bar.style.width = (t / R.SLEEP_LEN * 100).toFixed(2) + "%";
  };
  o.querySelectorAll(".rxp").forEach((b) => b.onclick = async () => { S.slProf = b.dataset.p; save(); mark(); if (SJ.on) SJ.switchTo(await sleepProfile()); draw(); });
  go.onclick = async () => {
    if (SJ.on) { await SJ.stop(); keepAwake(false); draw(); return; }
    if (RX.mode) await RX.stop(true);
    await SJ.start(await sleepProfile(), S.rxVol ?? 0.6);
    SJ.onEnd = () => { keepAwake(false); toast("🌙 Сеанс окончен — спокойной ночи"); };
    keepAwake(true); setTimeout(() => o.classList.add("playing"), 0);
    // Hot-Swap: подключили/отключили наушники — без паузы, плавно (2 сек) на подходящий профиль
    if (!SJwatch && navigator.mediaDevices?.addEventListener) {
      SJwatch = true;
      navigator.mediaDevices.addEventListener("devicechange", async () => {
        if (!SJ?.on || (S.slProf && S.slProf !== "auto")) return;
        const p = await RXmod.detectProfile(); if (p !== SJ.profile) { SJ.switchTo(p); toast(p === "speaker" ? "🔊 Наушники отключены — продолжаю через динамик" : "🎧 Наушники подключены"); }
      });
    }
    draw();
  };
  // громкость панели действует и на сеанс сна
  o.querySelector("#rxvol").addEventListener("input", (e) => SJ.setVolume(e.target.value / 100));
  mark(); draw(); clearInterval(SJtick); SJtick = setInterval(draw, 1000);
}


// ================= надёжность звука в звонках =================
// 1) перед звонком: режим аудио «звонок» (микрофон + динамик), выключаю «Расслабиться»
function callAudioPrep() {
  audioMode("play-and-record");
  try { if (typeof RX !== "undefined" && RX?.mode) RX.stop(true); if (typeof SJ !== "undefined" && SJ?.on) SJ.stop(true); } catch {}
  unlockAudio?.();
  startCallWatch();
}
const LVL = new WeakMap();
function sendLevel() {
  try {
    const ctx = GC?.ctx || caCtx()?.ctx; if (!ctx) return 0;
    let best = 0;
    for (const pc of VG_PCS) { if (pc.connectionState === "closed") continue; for (const sn of pc.getSenders?.() || []) { const t = sn.track; if (!t || t.kind !== "audio" || t.readyState !== "live") continue;
      let an = LVL.get(t); if (!an) { an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(new MediaStream([t])).connect(an); LVL.set(t, an); }
      const a = new Float32Array(an.fftSize); an.getFloatTimeDomainData(a); let q = 0; for (const v of a) q += v * v; best = Math.max(best, Math.min(1, Math.sqrt(q / a.length) * 4)); } }
    return best;
  } catch { return 0; }
}
// ---------- 🎙 микрофон не должен «умирать» после включения камеры ----------
// iPhone/iPad, включая камеру, перестраивает звук: микрофон может стать «приглушённым» (track.muted), а звуковой
// процессор (смена голоса, звук собеседника) — «прерванным» (AudioContext interrupted). Сам он не возвращается.
const VG_ACS = new Set();
(() => {
  for (const k of ["AudioContext", "webkitAudioContext"]) {
    const A0 = window[k]; if (!A0 || A0.__vg) continue;
    const A1 = function (...a) { const ctx = new A0(...a); VG_ACS.add(ctx); ctx.addEventListener?.("statechange", () => { if (ctx.state === "closed") VG_ACS.delete(ctx); else if (ctx.state !== "running" && callActive()) ctx.resume().catch(() => {}); }); return ctx; };
    A1.prototype = A0.prototype; Object.setPrototypeOf(A1, A0); A1.__vg = true; window[k] = A1;
  }
})();
function callActive() { try { return !!(PC?.connected || GC?.conn); } catch { return false; } }
// Правило iPhone/iPad (WebKit): каждый НОВЫЙ запрос микрофона глушит предыдущий. Поэтому микрофон переподключаю
// только когда он точно отключён (ended) или «приглушён» системой дольше 10 с — и не чаще раза в 30 с, максимум 3 раза за звонок.
// (5.34 переподключала слишком часто → микрофоны глушили друг друга → тишина. Исправлено.)
const HEAL = { mutedSince: 0 };
const isRealMic = (t) => t && t.kind === "audio" && !!t.label && !/destination|MediaStreamAudio/i.test(t.label);
function healAudio(why) {
  if (!callActive()) return;
  for (const ctx of VG_ACS) if (ctx.state === "suspended" || ctx.state === "interrupted") { callLog("звук: возобновляю (" + ctx.state + ") — " + why); ctx.resume().catch(() => {}); }
  const iMuted = PC ? PC.muted : GC?.muted;
  if (iMuted) { HEAL.mutedSince = 0; return; }
  let ended = false, muted = false;
  for (const pc of VG_PCS) {
    if (pc.connectionState === "closed") continue;
    for (const snd of pc.getSenders?.() || []) { const t = snd.track; if (!isRealMic(t)) continue; if (t.readyState === "ended") ended = true; else if (t.muted) muted = true; }
  }
  const lastRaw = FX?.raws?.at?.(-1); // со сменой голоса в звонок идёт обработанный звук — смотрю и на сам микрофон
  if (lastRaw?.getAudioTracks().some((t) => t.readyState === "ended")) ended = true;
  if (ended) { HEAL.mutedSince = 0; return remic("микрофон отключился (" + why + ")"); }
  if (muted) { HEAL.mutedSince ||= Date.now(); if (Date.now() - HEAL.mutedSince > 10000) { HEAL.mutedSince = Date.now(); callLog("микрофон приглушён системой — жду, бужу звук (" + why + ")"); document.querySelectorAll("audio").forEach((a) => { if (a.srcObject) a.play().catch(() => {}); }); } }
  else HEAL.mutedSince = 0;
}
function syncCallUI() {
  if (document.visibilityState !== "visible") return;
  try {
    if ((PC || GC) && !document.querySelector(PC ? "#phonebar" : "#callbar")) { callLog("окно звонка пропало — показываю снова"); PC ? phoneBar() : callBar(); }
    if (PC && !PC.out && PC.state === "ringing") client?.invoke(new TG.Api.phone.ReceivedCall({ peer: inputCall() })).catch((e) => { if (/CALL_ALREADY|DISCARDED|CALL_PEER_INVALID/.test(String(e.errorMessage || e.message)) && PC?.state === "ringing") { hangUp(true, true); ring(false); toast("📞 Звонок уже закончился"); } });
  } catch { /* */ }
  setTimeout(() => healAudio("вернулся в приложение"), 800);
}
document.addEventListener("visibilitychange", syncCallUI); addEventListener("pageshow", syncCallUI);
// ---------- 🤖 кнопка/жест «Назад» на Android (и в браузере): закрывает верхнее окно, потом чат — а не всё приложение ----------
(() => {
  const CLOSE_TXT = /^(Отмена|Закрыть|Нет|Позже|Не сейчас|Назад|OK|ОК|Готово|Понятно)$/;
  const layer = () => {
    if (document.querySelector("#viewer")) return () => document.querySelector("#viewer").remove();
    if (document.querySelector(".msheet")) return () => document.querySelector(".msheet").remove();
    if (document.querySelector(".menu")) return () => document.querySelectorAll(".menu").forEach((m) => m.remove());
    const md = [...document.querySelectorAll(".modal")].pop();
    if (md) { const b = [...md.querySelectorAll(".btns button")].find((x) => CLOSE_TXT.test(x.textContent.trim().replace(/^[^\p{L}]+/u, ""))); return b ? () => b.click() : "stay"; }
    if (document.querySelector("#profile")) return () => document.querySelector("#profile").remove();
    if (document.body.classList.contains("inchat") && innerWidth <= 700) return () => $("#back")?.click();
    return null;
  };
  let armed = false;
  const arm = () => { if (!armed && layer()) { history.pushState({ vgBack: 1 }, ""); armed = true; } };
  addEventListener("popstate", () => {
    armed = false;
    const f = layer();
    if (f === "stay") { arm(); return; } // важное окно (например, ввод пароля) — «Назад» его не закрывает
    if (f) { f(); setTimeout(arm, 50); }
  });
  new MutationObserver(() => arm()).observe(document.body, { childList: true, attributes: true, attributeFilter: ["class"] });
})();
// ---------- 📐 адаптация под экран: клавиатура, «пустота» под полем ввода, поворот ----------
(() => {
  const vv = window.visualViewport, root = document.documentElement;
  const editing = () => { const a = document.activeElement; return !!a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && !/^(button|checkbox|radio|range|file|submit)$/.test(a.type)) || a.isContentEditable); };
  const fit = () => {
    // высоту «по клавиатуре» беру ТОЛЬКО когда реально что-то печатают. Иначе — весь экран:
    // iPad после возврата из другого приложения (Фото) или закрытия клавиатуры иногда не сообщает новую высоту,
    // и приложение оставалось «сжатым» в полоску сверху (5.32–5.37). Исправлено.
    const h = vv ? vv.height : innerHeight;
    const kb = editing() && vv && h > 150 && h < innerHeight - 80;
    if (kb) root.style.setProperty("--vvh", Math.round(h) + "px");
    else root.style.removeProperty("--vvh");
    // iPad при фокусе из меню («Ответить») сдвигает видимую область вниз, и поле ввода оказывалось под клавиатурой —
    // ставлю приложение ровно туда, где сейчас видимая часть экрана
    const off = kb && Math.abs((vv.scale || 1) - 1) < 0.01 ? Math.max(0, Math.round(vv.offsetTop)) : 0;
    if (off) root.style.setProperty("--vvt", off + "px"); else root.style.removeProperty("--vvt");
    root.classList.toggle("vvshift", !!off);
    // iPhone/iPad при открытой клавиатуре сдвигает всю страницу вверх — возвращаю её на место
    if (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) { window.scrollTo(0, 0); document.body.scrollTop = 0; }
    root.classList.toggle("kbd", !!vv && innerHeight - vv.height > 120);
  };
  vv?.addEventListener("resize", fit); vv?.addEventListener("scroll", fit); addEventListener("resize", fit); addEventListener("orientationchange", () => { setTimeout(fit, 300); setTimeout(fit, 900); });
  const later = () => { fit(); for (const t of [80, 300, 700, 1500]) setTimeout(fit, t); }; // iOS сообщает размеры с опозданием
  vgKbdFit = () => { later(); for (const t of [120, 450, 1000, 2000]) setTimeout(() => { fit(); const m = $("#msgs"); if (m && m.scrollHeight - m.scrollTop - m.clientHeight < 400) m.scrollTop = m.scrollHeight; }, t); };
  document.addEventListener("focusin", later); document.addEventListener("focusout", later);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") later(); });
  addEventListener("pageshow", later); addEventListener("focus", later);
  fit();
  // нельзя «тянуть» то, что не прокручивается (поле ввода, шапка, панели) — иначе видна пустота за приложением
  const canScroll = (el, dy) => {
    for (; el && el !== document.body; el = el.parentElement) {
      const cs = getComputedStyle(el), oy = cs.overflowY, ox = cs.overflowX;
      if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight + 1) {
        if (dy > 0 && el.scrollTop <= 0) return false; // уже в самом верху и тянут вниз — дальше только пустота
        if (dy < 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1) return false;
        return true;
      }
      if ((ox === "auto" || ox === "scroll") && el.scrollWidth > el.clientWidth + 1) return true;
      if (el.tagName === "TEXTAREA" && el.scrollHeight > el.clientHeight + 1) return true;
      if (el.tagName === "INPUT" && el.type === "range") return true;
      if (/^(VIDEO|AUDIO|CANVAS)$/.test(el.tagName) || el.dataset?.touch) return true; // перемотка видео, рисование и т.п.
    }
    return false;
  };
  let y0 = 0;
  document.addEventListener("touchstart", (e) => { y0 = e.touches[0]?.clientY || 0; }, { passive: true });
  document.addEventListener("touchmove", (e) => {
    if (e.touches.length > 1 || e.defaultPrevented) return;
    const dy = (e.touches[0]?.clientY || 0) - y0;
    if (!canScroll(e.target, dy) && e.cancelable) e.preventDefault();
  }, { passive: false });
})();
// звук собеседника звонка: библиотека звонков создаёт new Audio() вне страницы — iPhone/iPad такой плеер часто глушит
// (один из собеседников не слышит). Во время звонка кладу такие плееры на страницу (скрыто) и сам их будю.
(() => {
  const A0 = window.Audio; if (!A0 || A0.__vg) return;
  const A1 = function (...a) {
    const el = new A0(...a);
    let inCall = false; try { inCall = !!(PC || GC); } catch { /* модуль ещё загружается */ }
    if (inCall) { el.setAttribute("playsinline", ""); el.playsInline = true; el.dataset.callAudio = "1"; el.style.display = "none"; (document.body || document.documentElement).append(el); }
    return el;
  };
  A1.prototype = A0.prototype; Object.setPrototypeOf(A1, A0); A1.__vg = true; window.Audio = A1;
})();
// 2) слежу за всеми соединениями WebRTC звонка: что реально уходит и приходит
const VG_PCS = [];
(() => {
  const N = window.RTCPeerConnection; if (!N || N.__vg) return;
  const W = function (...a) {
    try { // запасной путь через TURN по TCP — там, где сеть режет UDP, звонок всё равно соединится
      const cfg = a[0]; if (cfg?.iceServers) cfg.iceServers = cfg.iceServers.map((sv) => { const u = [].concat(sv.urls || []); const tcp = u.filter((x) => /^turn:/.test(x) && !/transport=/.test(x)).map((x) => x + "?transport=tcp"); return tcp.length ? { ...sv, urls: [...u, ...tcp] } : sv; });
    } catch { /* */ }
    const pc = new N(...a); VG_PCS.push(pc);
    pc.addEventListener("iceconnectionstatechange", () => callLog("сеть (ICE): " + pc.iceConnectionState));
    pc.addEventListener("connectionstatechange", () => { callLog("соединение WebRTC: " + pc.connectionState);
      if (pc.connectionState === "failed") { try { pc.restartIce?.(); callLog("перезапускаю сеть (ICE restart)"); } catch {} } });
    pc.addEventListener("track", (e) => callLog("пришёл звук/видео: " + e.track.kind));
    return pc; };
  W.prototype = N.prototype; Object.setPrototypeOf(W, N); W.__vg = true;
  window.RTCPeerConnection = W;
})();
let callWatchT = null, lastStats = {}; const CW = {};
function startCallWatch() {
  clearInterval(callWatchT); lastStats = {}; CW.noSend = CW.noRecv = CW.deaf = 0;
  let n = 0;
  callWatchT = setInterval(async () => {
    n++;
    if (!PC && !GC) { if (n > 15) { clearInterval(callWatchT); callWatchT = null; VG_PCS.length = 0; } return; }
    // звук «уснул» после уведомления/сворачивания — бужу
    for (const c of [FX?.ctx, toneCtx, GC?.ctx]) if (c && c.state !== "running" && c.state !== "closed") { c.resume().catch(() => {}); if (n % 5 === 1) callLog("будил звук: " + c.state); }
    // эффект голоса «уснул» и не просыпается — переключаюсь на прямой микрофон, чтобы тебя слышали
    if (FX?.node && FX.ctx && FX.ctx.state !== "running") { FX.sleepy = (FX.sleepy || 0) + 1;
      if (FX.sleepy >= 3) { FX.sleepy = 0; FX.voice = PLAIN_VOICE; FX.node = null; toast("🎭 Эффект голоса отключён — без него тебя слышно", 5000); remic("эффект голоса не работает"); } }
    else if (FX) FX.sleepy = 0;
    document.querySelectorAll("audio").forEach((a) => { if (a.srcObject && a.paused) a.play().catch(() => {}); });
    try { if (PC?.connected) caBindP2p(); } catch (e) { if (n % 10 === 1) callLog("чистый звук: " + e.message); }
    // микрофон
    for (const r of FX?.raws || []) for (const t of r.getAudioTracks()) if (t.readyState === "ended" || t.muted) { if (n % 5 === 1) callLog("микрофон: " + (t.readyState === "ended" ? "отключился" : "заглушён системой")); }
    if (n % 3) return; // каждые ~6 сек — статистика
    let sent = 0, recv = 0, lvl = 0, lost = 0, cand = "", myLvl = 0;
    for (const pc of VG_PCS) {
      if (pc.connectionState === "closed") continue;
      try { (await pc.getStats()).forEach((r) => {
        if (r.type === "outbound-rtp" && r.kind === "audio") sent += r.bytesSent || 0;
        if (r.type === "media-source" && r.kind === "audio") myLvl = Math.max(myLvl, r.audioLevel || 0);
        if (r.type === "inbound-rtp" && r.kind === "audio") { recv += r.bytesReceived || 0; lost += r.packetsLost || 0; lvl = Math.max(lvl, r.audioLevel || 0); }
        if (r.type === "candidate-pair" && r.nominated && r.state === "succeeded") cand = r.remoteCandidateId;
      }); } catch {}
    }
    const ds = sent - (lastStats.sent || 0), dr = recv - (lastStats.recv || 0), dl = lost - (lastStats.lost || 0);
    lastStats = { sent, recv, lost };
    caAdapt(dl, dr); // плохая связь — сильнее вытягиваю речь
    const micOn = GC ? !GC.muted : !PC?.muted;
    if (!myLvl) myLvl = sendLevel(); // Safari часто не даёт уровень в статистике — меряю сам (только для журнала, без действий)
    callLog(`звук: мой микрофон ${micOn ? "вкл" : "выкл"}, громкость ${Math.round(myLvl * 100)}%, отправлено +${Math.round(ds / 1024)} КБ, получено +${Math.round(dr / 1024)} КБ, громкость собеседника ${Math.round(lvl * 100)}%` + (lost ? `, потеряно пакетов ${lost}` : ""));
    // самолечение: 2 проверки подряд (~12 с) мой звук не уходит — переподключаю микрофон; не приходит звук — бужу плеер и сеть
    const live = (PC?.connected && !PC.reconnecting) || GC?.conn;
    if (live) healAudio("проверка звонка");
    if (live && micOn && ds === 0) { CW.noSend = (CW.noSend || 0) + 1; if (CW.noSend === 3) callLog("мой звук не уходит ~18 с"); if (CW.noSend === 4) toast("🎙 Твой голос не уходит — проверь доступ к микрофону (☰ → 📋 Журнал звонка)", 5000); } else CW.noSend = 0;
    if (live && dr === 0 && !(PC?.remoteMuted)) { CW.noRecv = (CW.noRecv || 0) + 1;
      if (CW.noRecv === 2) { callLog("звук собеседника не приходит — бужу плееры и сеть"); document.querySelectorAll("audio").forEach((a) => { if (a.srcObject) { a.muted = false; a.play().catch(() => {}); } }); toneAC(); for (const pc of VG_PCS) if (pc.connectionState !== "closed") try { pc.restartIce?.(); } catch {} }
      if (CW.noRecv === 4) toast("🔇 От собеседника не приходит звук — у кого-то из вас слабая сеть. Попробуйте Wi-Fi", 5000);
    } else CW.noRecv = 0;
  }, 2000);
}


// ================= 🎨 Темы оформления =================
function themeTile(t) {
  const v = t.v;
  return `<button class="thm${(S.theme || "classic") === t.id ? " on" : ""}" data-id="${t.id}" title="${esc(t.name)}">
    <div class="thp" style="background:${t.wall.replace(/"/g, "&quot;")};background-color:${v.bg}">
      <i style="background:${v.in};color:${v.fg}">Привет!</i><i class="o" style="background:${v.out};color:${v.fg}">Как дела?</i>
      <b style="background:${v.acc}"></b></div>
    <span>${t.emoji} ${esc(t.name)}</span></button>`;
}
async function themeDialog() {
  const d = document.createElement("div");
  const old = S.theme || "classic", oldC = S.contrast;
  d.innerHTML = `<div class="thtabs"><button data-f="all" class="on">Все (${THEMES.length})</button><button data-f="dark">🌙 Тёмные</button><button data-f="light">☀️ Светлые</button><button data-f="rnd">🎲 Случайная</button></div>
    <div class="thgrid"></div><div class="hint">Нажми на тему — она сразу применится. Обои чата и цвета сообщений меняются вместе с темой.</div>`;
  const grid = d.querySelector(".thgrid");
  const draw = (f) => { grid.innerHTML = THEMES.filter((t) => f === "all" || (f === "light") === t.light).map(themeTile).join(""); };
  draw("all");
  d.querySelectorAll(".thtabs button").forEach((b) => b.onclick = () => {
    if (b.dataset.f === "rnd") { const t = THEMES[Math.floor(Math.random() * THEMES.length)]; pick(t.id); grid.querySelector(`[data-id="${t.id}"]`)?.scrollIntoView({ block: "center" }); return; }
    d.querySelectorAll(".thtabs button").forEach((x) => x.classList.toggle("on", x === b)); draw(b.dataset.f);
  });
  const pick = (id) => { S.theme = id; S.contrast = false; applyLook(); grid.querySelectorAll(".thm").forEach((x) => x.classList.toggle("on", x.dataset.id === id)); };
  grid.onclick = (e) => { const b = e.target.closest(".thm"); if (b) pick(b.dataset.id); };
  const ok = await modal("🎨 Темы оформления", d, [["Отмена", null], ["Готово", true]]);
  if (ok) { save(); toast("🎨 Тема: " + (THEMES.find((t) => t.id === S.theme)?.name || "")); }
  else { S.theme = old; S.contrast = oldC; applyLook(); }
}


// ================= всплывающее уведомление в стиле Dynamic Island =================
let islandT = null;
function showIsland(c, text) {
  document.documentElement.style.setProperty("--appicon", `url("${ROOT}icon-192.png")`);
  let el = document.getElementById("island");
  if (!el) { el = document.createElement("div"); el.id = "island"; document.body.append(el);
    let y0 = null;
    el.addEventListener("touchstart", (e) => { y0 = e.touches[0].clientY; }, { passive: true });
    el.addEventListener("touchmove", (e) => { if (y0 !== null && e.touches[0].clientY - y0 < -25) { hideIsland(); y0 = null; } }, { passive: true });
  }
  const ava = c.ava ? `<img src="${c.ava}" alt="">` : `<span>${esc((c.title || "?").trim()[0] || "?").toUpperCase()}</span>`;
  el.innerHTML = `<div class="iava">${ava}<i></i></div><div class="itxt"><b>${esc(c.title)}</b><em>сейчас</em><small>${esc(String(text).replace(/\s+/g, " ").slice(0, 120))}</small></div>`;
  el.onclick = () => { hideIsland(); openChat(c); };
  el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
  clearTimeout(islandT); islandT = setTimeout(hideIsland, 4500);
  navigator.vibrate?.(30);
}
function hideIsland() { document.getElementById("island")?.classList.remove("show"); }


// ================= 🧪 проверка уведомлений: по шагам, что работает, а что нет =================
async function pushCheck() {
  const rows = [], ok = (b, t, fix = "") => rows.push(`${b ? "✅" : "❌"} ${t}${!b && fix ? "\n     → " + fix : ""}`);
  if (IS_DESKTOP) return info("🧪 Уведомления на ПК", "На компьютере уведомления показывает сама программа, пока VortexGram запущен (он сидит в трее и стартует вместе с Fedora).");
  const standalone = isStandalone();
  if (isIOS) ok(standalone, "Открыт с экрана «Домой»", "Safari → «Поделиться» → «На экран Домой», и открывай VortexGram только с этой иконки");
  const hasApi = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  ok(hasApi, "Устройство умеет push-уведомления", isIOS ? "нужна iOS/iPadOS 16.4 или новее и запуск с экрана «Домой»" : "этот браузер не поддерживает push");
  if (!hasApi) return info("🧪 Проверка уведомлений", rows.join("\n"));
  let perm = Notification.permission;
  if (perm === "default") perm = await Notification.requestPermission();
  ok(perm === "granted", "Разрешение на уведомления", "Настройки iPad → Уведомления → VortexGram → «Допуск уведомлений»");
  let reg = null; try { reg = await navigator.serviceWorker.ready; } catch {}
  ok(!!reg?.active, "Фоновый помощник (Service Worker) работает", "закрой VortexGram полностью и открой снова");
  let sub = null; try { sub = await reg?.pushManager.getSubscription(); } catch {}
  if (!sub && perm === "granted") { await enablePush(true); try { sub = await reg?.pushManager.getSubscription(); } catch {} }
  ok(!!sub && b64u(sub.options?.applicationServerKey || new ArrayBuffer(0)) === TG_VAPID, "Подписка на push есть" + (sub ? " (" + new URL(sub.endpoint).host + ")" : ""), "нажми «🔔 Включить» выше");
  let tg = false, tgErr = "";
  if (sub) { try { tg = await enablePush(true); } catch (e) { tgErr = e.message; } }
  if (S.pushKey) {
    ok(tg, "Push-сервер получил подписку iPad (через «Избранное»)", tgErr || "нажми «🔔 Включить» выше, потом проверь снова");
    if (tg) { try { await client.sendMessage("me", { message: "#vgpushtest", silent: true }); rows.push("🚀 Отправил проверку на твой push-сервер: в течение 10 секунд придёт «✅ Push-сервер работает».\n     Не пришло → сервер ещё не запущен (до 20 минут после настройки) или ключ VG_PUSH не вставлен в GitHub."); } catch { /* */ } }
  } else {
    ok(tg, "Telegram знает, куда слать уведомления (устройство зарегистрировано)", tgErr || "нажми «🔔 Включить» выше, потом проверь снова");
    rows.push("💡 Если уведомления так и не приходят — нажми «🚀 Свой push-сервер (надёжно)» в настройках уведомлений.");
  }
  // локальное тестовое уведомление
  let shown = false;
  try { await reg.showNotification("VortexGram — проверка", { body: "Если ты видишь это уведомление — показ работает ✅", icon: ROOT + "icon-192.png", tag: "vg-test", data: { chat: current?.key || "" } }); shown = true; } catch (e) { tgErr = e.message; }
  ok(shown, "Тестовое уведомление отправлено (должно появиться сверху)", "проверь «Фокусирование»/«Не беспокоить» на iPad");
  rows.push("\nℹ️ Важно: Telegram НЕ присылает уведомление, пока ты в сети на другом устройстве (телефон, Telegram на этом же iPad, ПК) — он считает, что ты уже видишь сообщение.\nПроверка: закрой все Telegram-приложения, заблокируй iPad на 1–2 минуты и попроси друга написать тебе.");
  info("🧪 Проверка уведомлений", rows.join("\n"));
}


// ================= 🎧 «Чистый звук» и ⏺ запись разговора =================
// Голос собеседника проходит через фильтры речи: срезаю гул и шипение, выделяю разборчивость (2–4 кГц),
// выравниваю громкость компрессором. При плохой связи (потери пакетов) усиление речи становится сильнее.
// Пропавшие слова вернуть нельзя (их нет в пришедших данных), но тихие и «жёваные» станут разборчивее.
function clarity(ctx) {
  const f = (type, freq, q, g) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = freq; if (q) n.Q.value = q; if (g !== undefined) n.gain.value = g; return n; };
  const hp = f("highpass", 110, 0.7), lp = f("lowpass", 7800, 0.7), mud = f("peaking", 320, 1, -3), pres = f("peaking", 2800, 0.9, 4), air = f("highshelf", 5000, 0, 1.5);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -30; comp.knee.value = 12; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.2;
  const make = ctx.createGain(); make.gain.value = 1.5;
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.1;
  hp.connect(mud).connect(pres).connect(air).connect(lp).connect(comp).connect(make).connect(lim);
  return { input: hp, output: lim, pres, comp, make };
}
let CA = null; // звук звонка 1-на-1: { ctx, chain, src, stream, el }
function caCtx() { if (!CA) CA = { ctx: new (window.AudioContext || window.webkitAudioContext)() }; if (CA.ctx.state !== "running") CA.ctx.resume().catch(() => {}); return CA; }
function caBindP2p() {
  const el = VC?.getRemoteAudioP2p?.(); const st = el?.srcObject;
  if (!el || !st || !st.getAudioTracks().length) return;
  const on = S.clearVoice !== false;
  const ca = caCtx();
  if (ca.stream !== st) {
    try { ca.src?.disconnect(); } catch {}
    ca.chain = ca.chain || clarity(ca.ctx);
    ca.raw = ca.raw || ca.ctx.createGain(); // без фильтров — если «чистый звук» выключен
    ca.out = ca.out || ca.ctx.createGain();
    ca.src = ca.ctx.createMediaStreamSource(st); ca.stream = st;
    ca.src.connect(ca.chain.input); ca.src.connect(ca.raw);
    ca.chain.output.connect(ca.out); ca.out.connect(ca.ctx.destination);
    callLog("чистый звук: подключён к голосу собеседника");
  }
  // играет либо наш обработанный звук, либо обычный — не оба сразу
  try { ca.chain.output.disconnect(ca.out); } catch {} try { ca.raw.disconnect(ca.out); } catch {}
  (on ? ca.chain.output : ca.raw).connect(ca.out);
  el.muted = true; // элемент нужен, чтобы звук «шёл», но слышно его через наш обработчик
  ca.el = el;
}
function caStop() { if (!CA) return; try { if (CA.el) CA.el.muted = false; CA.src?.disconnect(); CA.ctx.close(); } catch {} CA = null; }
function caAdapt(lostDelta, recvDelta) {
  const ch = CA?.chain || GC?.chain; if (!ch) return;
  const bad = lostDelta > 25 || (recvDelta > 0 && recvDelta < 6000); // теряются пакеты или звук «тонкий»
  const t = (CA?.ctx || GC?.ctx).currentTime;
  ch.pres.gain.setTargetAtTime(bad ? 7 : 4, t, 0.5); ch.comp.threshold.setTargetAtTime(bad ? -38 : -30, t, 0.5); ch.make.gain.setTargetAtTime(bad ? 1.9 : 1.5, t, 0.5);
  if (bad !== !!CA?.bad && bad !== !!GC?.bad) { callLog(bad ? "связь слабая — усиливаю разборчивость речи" : "связь нормальная — обычная обработка"); }
  if (CA) CA.bad = bad; if (GC) GC.bad = bad;
}
// голосовой чат: всё, что движок отправляет в динамик, сначала идёт через наш вход (фильтры + запись)
const AN_CONNECT = AudioNode.prototype.connect;
if (!AudioNode.prototype.__vg) {
  AudioNode.prototype.connect = function (dest, ...rest) {
    if (dest instanceof AudioDestinationNode && dest.context.__vgIn && this !== dest.context.__vgOut) return AN_CONNECT.call(this, dest.context.__vgIn, ...rest);
    return AN_CONNECT.call(this, dest, ...rest);
  };
  AudioNode.prototype.__vg = true;
}
function groupAudioTap(ctx) {
  const input = ctx.createGain(), chain = clarity(ctx), raw = ctx.createGain(), out = ctx.createGain();
  input.connect(chain.input); input.connect(raw);
  ctx.__vgIn = input; ctx.__vgOut = out;
  AN_CONNECT.call(out, ctx.destination);
  const set = () => { try { chain.output.disconnect(out); } catch {} try { raw.disconnect(out); } catch {} AN_CONNECT.call(S.clearVoice !== false ? chain.output : raw, out); };
  set();
  Object.assign(GC || {}, { chain, tapOut: out, setClear: set });
  if (GC) GC.tapOut = out;
}

// ---------- ⏺ запись ----------
let CREC = null;
async function callRecToggle() { if (CREC) return callRecStop(); return callRecStart(); }
async function callRecStart() {
  if (!PC?.connected && !GC) return toast("Запись — во время звонка или голосового чата");
  if (!window.MediaRecorder) return info("⏺ Запись", "Это устройство не умеет записывать звук. Нужна iOS/iPadOS 14.5 или новее.");
  let ctx, dest, inputs = [];
  if (GC) { ctx = GC.ctx; dest = ctx.createMediaStreamDestination(); AN_CONNECT.call(GC.tapOut, dest); }
  else { const ca = caCtx(); caBindP2p(); ctx = ca.ctx; dest = ctx.createMediaStreamDestination(); AN_CONNECT.call(ca.out || ca.chain.output, dest); }
  // мой голос — то, что реально уходит собеседнику (с эффектом, если он включён)
  const mineNow = () => GC ? VC?.getUserStreams?.(String(me.id))?.audio : VC?.getStreams?.()?.ownAudio;
  const bindMine = () => { // раньше брал микрофон один раз в начале: если запись включили до микрофона — голос не писался
    const m = mineNow(), tr = m?.getAudioTracks?.()[0];
    if (!CREC || !tr || CREC.mineTrack === tr) return;
    try { CREC.mineNode?.disconnect(); } catch { /* */ }
    const s2 = ctx.createMediaStreamSource(new MediaStream([tr])), g = ctx.createGain(); g.gain.value = 0.9; s2.connect(g); AN_CONNECT.call(g, dest);
    CREC.mineNode = s2; CREC.mineTrack = tr; inputs.push(s2); callLog("запись: подключил мой микрофон");
  };
  const mime = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
  const rec = new MediaRecorder(dest.stream, mime ? { mimeType: mime, audioBitsPerSecond: 96000 } : undefined);
  const chunks = []; rec.ondataavailable = (e) => e.data?.size && chunks.push(e.data);
  rec.start(1000);
  const title = GC ? GC.chat.title : PC.title, chat = GC ? GC.chat : chats.get(String(PC.user?.id || ""));
  CREC = { rec, chunks, dest, inputs, mime: rec.mimeType || mime, t0: Date.now(), title, kind: GC ? "Голосовой чат" : PC.video ? "Видеозвонок" : "Звонок" };
  callLog("запись: началась (" + (CREC.mime || "стандарт") + ")");
  if (S.recNotify !== false && chat) { try { await client.sendMessage(chat.entity, { message: "🔴 Разговор записывается (VortexGram)" }); } catch {} }
  toast(S.recNotify !== false ? "⏺ Запись идёт — собеседник получил сообщение об этом" : "⏺ Запись идёт. По закону собеседника нужно предупредить", 5000);
  GC ? callBar() : phoneBar();
  bindMine(); ctx.resume?.().catch(() => {});
  CREC.tick = setInterval(() => { bindMine(); if (ctx.state !== "running") ctx.resume().catch(() => {}); GC ? callBar() : phoneBar(); }, 1000);
}
async function callRecStop() {
  const r = CREC; if (!r) return; CREC = null; clearInterval(r.tick);
  await new Promise((ok) => { r.rec.onstop = ok; try { r.rec.stop(); } catch { ok(); } });
  r.inputs.forEach((n) => { try { n.disconnect(); } catch {} });
  const blob = new Blob(r.chunks, { type: r.mime || "audio/webm" }), dur = Math.round((Date.now() - r.t0) / 1000);
  if (blob.size < 2000) { toast("⏺ Запись пустая — не сохранил"); return; }
  await recSave({ id: Date.now(), title: r.title, kind: r.kind, date: r.t0, dur, mime: blob.type }, blob);
  toast(`💾 Запись сохранена (${fmtDur(dur)}) — ☰ → 📼 Записи звонков`, 5000);
  if (PC) phoneBar(); if (GC) callBar();
}
// хранение: отдельная база; если стоит замок — запись шифруется ключом сейфа (AES-256-GCM)
function recDB() { return new Promise((ok, no) => { const q = indexedDB.open("vg-recs", 1); q.onupgradeneeded = () => q.result.createObjectStore("r", { keyPath: "id" }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); }
async function recSave(meta, blob) {
  let data = await blob.arrayBuffer(), enc = false;
  if (typeof VK !== "undefined" && VK) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, VK, data); data = new Blob([iv, ct]).arrayBuffer ? await new Blob([iv, ct]).arrayBuffer() : ct; enc = true; }
  const db = await recDB(); await new Promise((ok, no) => { const t = db.transaction("r", "readwrite"); t.objectStore("r").put({ ...meta, enc, data }); t.oncomplete = ok; t.onerror = () => no(t.error); });
}
async function recAll() { const db = await recDB(); return new Promise((ok) => { const q = db.transaction("r").objectStore("r").getAll(); q.onsuccess = () => ok(q.result.sort((a, b) => b.id - a.id)); q.onerror = () => ok([]); }); }
async function recBlob(r) {
  let d = r.data;
  if (r.enc) { if (typeof VK === "undefined" || !VK) throw new Error("сначала разблокируй VortexGram"); const b = new Uint8Array(d); d = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, VK, b.slice(12)); }
  return new Blob([d], { type: r.mime });
}
async function recDel(id) { const db = await recDB(); await new Promise((ok) => { const t = db.transaction("r", "readwrite"); t.objectStore("r").delete(id); t.oncomplete = ok; }); }
async function recordingsDialog() {
  const d = document.createElement("div");
  const draw = async () => {
    const list = await recAll();
    d.innerHTML = (list.length ? list.map((r) => `<div class="recrow" data-id="${r.id}">
        <div><b>${esc(r.kind === "Голосовой чат" ? "🎙" : r.kind === "Видеозвонок" ? "🎥" : "📞")} ${esc(r.title)}</b><br><small class="hint">${new Date(r.date).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · ${fmtDur(r.dur)}${r.enc ? " · 🔐" : ""}</small></div>
        <div class="recbtns"><button data-a="play">▶</button><button data-a="save">💾</button><button data-a="del">🗑</button></div>
        <audio controls preload="none" style="display:none;width:100%;margin-top:.4em"></audio></div>`).join("")
      : `<div class="hint">Записей пока нет. Во время звонка или голосового чата нажми <b>⏺ Запись</b>.</div>`) +
      `<label class="ck" style="margin-top:.8em"><input type="checkbox" id="recnot" ${S.recNotify !== false ? "checked" : ""}><span>Сообщать собеседнику, что идёт запись<br><span class="hint">VortexGram отправит в чат «🔴 Разговор записывается». Записывать без ведома собеседника во многих странах запрещено.</span></span></label>
      <label class="ck"><input type="checkbox" id="clrv" ${S.clearVoice !== false ? "checked" : ""}><span>🎧 Чистый звук в звонках<br><span class="hint">убирает гул и шипение, делает речь разборчивее и ровнее по громкости; при плохой связи вытягивает речь сильнее</span></span></label>`;
    d.querySelector("#recnot").onchange = (e) => { S.recNotify = e.target.checked; save(); };
    d.querySelector("#clrv").onchange = (e) => { S.clearVoice = e.target.checked; save(); try { if (PC?.connected) caBindP2p(); GC?.setClear?.(); } catch {} };
    d.querySelectorAll(".recrow").forEach((row) => row.querySelectorAll("button").forEach((b) => b.onclick = async () => {
      const r = list.find((x) => String(x.id) === row.dataset.id); if (!r) return;
      try {
        if (b.dataset.a === "del") { if (await modal("Удалить запись?", esc(r.title), [["Нет", null], ["🗑 Удалить", true]])) { await recDel(r.id); draw(); } return; }
        const blob = await recBlob(r), url = URL.createObjectURL(blob);
        if (b.dataset.a === "play") { const a = row.querySelector("audio"); a.style.display = ""; a.src = url; a.play().catch(() => {}); }
        else {
          const ext = /mp4/.test(r.mime) ? "m4a" : "webm", name = `VortexGram ${r.title} ${new Date(r.date).toISOString().slice(0, 16).replace("T", " ").replace(":", "-")}.${ext}`;
          const file = new File([blob], name, { type: r.mime });
          if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: name }).catch(() => {});
          else { const l = document.createElement("a"); l.href = url; l.download = name; l.click(); }
        }
      } catch (e) { toast("Не получилось: " + (e.message || e)); }
    }));
  };
  await draw();
  await modal("📼 Записи звонков", d, [["Закрыть", true]]);
}


// ================= медиа в сообщениях: стикеры, GIF, видео, кружки, опросы, места, контакты, ссылки =================
const RICH = new Set(["photo", "sticker", "gif", "video", "round", "file", "audio", "geo", "contact", "poll", "dice"]);
const fmtSize = (n) => n > 1e6 ? (n / 1e6).toFixed(1) + " МБ" : n > 1e3 ? Math.round(n / 1e3) + " КБ" : n + " Б";
// Telegram выдаёт «ссылку на файл» на время: если чат открыт давно, файл не скачивается (FILE_REFERENCE_EXPIRED).
// Тогда беру свежую копию сообщения и качаю снова; сетевой сбой — ещё одна попытка.
async function dlRetry(m, opt = {}, kind = "", onProg) {
  for (let i = 0; ; i++) {
    try { return await client.downloadMedia(m, { ...opt, progressCallback: onProg ? (d, t) => onProg(Number(d) / Math.max(1, Number(t))) : undefined }); }
    catch (e) {
      const msg = String(e?.errorMessage || e?.message || e);
      if (i >= 2) throw e;
      if (/FILE_REFERENCE/.test(msg) && m.peerId) { try { const [f] = await client.getMessages(m.peerId, { ids: [m.id] }); if (f?.media) { m.media = f.media; continue; } } catch { /* */ } }
      await sleep(800 * (i + 1));
    }
  }
}
async function mediaUrl(m, kind, thumb, onProg) {
  const k = storeKey(m) + (thumb ? ":t" : "");
  let url = mediaCache.get(k); if (url) return url;
  const doc = m.media?.document, mime = thumb ? "image/jpeg" : kind === "photo" ? "image/jpeg" : doc?.mimeType || "application/octet-stream";
  let buf;
  if (thumb) {
    const th = doc?.thumbs || m.media?.photo?.sizes || [];
    const idx = th.findIndex((t) => t.className === "PhotoSize" || t.className === "PhotoSizeProgressive");
    if (idx < 0) return null;
    buf = await client.downloadMedia(m, { thumb: th[idx] });
  } else buf = await dlRetry(m, {}, kind, onProg);
  if (!buf || !buf.length) return null;
  url = URL.createObjectURL(new Blob([buf], { type: thumb && doc?.mimeType === "image/webp" ? "image/webp" : mime })); mediaCache.set(k, url);
  return url;
}
let lottieP = null;
function loadLottie() { return lottieP || (lottieP = new Promise((ok, no) => { if (window.lottie) return ok(window.lottie); const sc = document.createElement("script"); sc.src = ROOT + "vendor/lottie.js?v=5.12.2"; sc.onload = () => ok(window.lottie); sc.onerror = no; document.head.append(sc); })); }
const stickerObs = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => { const a = e.target._anim; if (a) e.isIntersecting ? a.play() : a.pause(); const v = e.target.querySelector?.("video"); if (v) e.isIntersecting ? v.play().catch(() => {}) : v.pause(); })) : null;
// ⏺ кружок как в Telegram: нажал — играет со звуком, ещё раз — пауза; кольцо показывает прогресс.
// Большие кружки качаются с процентами; если не скачался — кнопка «Повторить», а не «тишина».
async function roundPlayer(m, box, size) {
  const dur = m.media?.document?.attributes?.find((a) => a.className === "DocumentAttributeVideo")?.duration || 0;
  const t = await mediaUrl(m, "round", true).catch(() => null);
  box.innerHTML = `<div class="rwrap"><div class="rcirc">${t ? `<img class="rnd" src="${t}">` : `<div class="rnd ph-wait">⏺</div>`}</div>
    <svg class="rring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48"/></svg>
    <button class="rbtn" aria-label="Воспроизвести кружок">▶</button><span class="rtime">${fmtDur(Math.round(dur))}</span></div>`;
  const w = box.querySelector(".rwrap"), btn = w.querySelector(".rbtn"), ring = w.querySelector(".rring circle"), tm = w.querySelector(".rtime");
  const C = 2 * Math.PI * 48; ring.style.strokeDasharray = C; ring.style.strokeDashoffset = C;
  let v = null, loading = null;
  const load = () => loading || (loading = (async () => {
    btn.textContent = "0%";
    const url = await mediaUrl(m, "round", false, (f) => { btn.textContent = Math.round(f * 100) + "%"; });
    if (!url) throw new Error("пустой файл");
    v = document.createElement("video"); v.className = "rnd"; v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("webkit-playsinline", ""); v.preload = "auto"; v.src = url;
    v.ontimeupdate = () => { const d = isFinite(v.duration) ? v.duration : dur || 1; ring.style.strokeDashoffset = C * (1 - v.currentTime / d); tm.textContent = fmtDur(Math.round(v.currentTime)) + " / " + fmtDur(Math.round(d)); };
    v.onplay = () => { btn.textContent = ""; w.classList.add("on"); };
    v.onpause = () => { btn.textContent = "▶"; w.classList.remove("on"); };
    v.onended = () => { ring.style.strokeDashoffset = C; v.currentTime = 0; tm.textContent = fmtDur(Math.round(dur)); };
    v.onerror = () => { btn.textContent = "⚠️"; toast("Этот кружок не открывается на этом устройстве (формат видео). Сохрани его: зажми → «В Избранное»", 5000); };
    w.querySelector(".rcirc").replaceChildren(v);
    return v;
  })().catch((e) => { loading = null; btn.textContent = "↻"; toast("Кружок не скачался — нажми ещё раз (" + (e.errorMessage || e.message) + ")", 4000); throw e; }));
  const toggle = async () => {
    // play() вызываю прямо в касании, если видео уже есть, — иначе iPhone/iPad запретит звук
    if (v) { if (v.paused) { v.muted = false; v.play().catch(() => { btn.textContent = "▶"; }); } else v.pause(); return; }
    const vv = await load().catch(() => null); if (!vv) return;
    vv.muted = false;
    vv.play().catch(() => { btn.textContent = "▶"; toast("Нажми ещё раз ▶ — iPhone/iPad просит касание для звука"); });
  };
  w.onclick = (e) => { e.stopPropagation(); toggle(); };
  if (size < 3e6) load().catch(() => {}); // маленькие — заранее, чтобы запускались мгновенно
}
// размеры фото/видео из Telegram — чтобы заранее занять правильное место (чат не «прыгает» при загрузке)
function mediaDims(m) {
  const md = m.media; if (!md) return null;
  if (md.photo?.sizes?.length) { const z = md.photo.sizes.filter((x) => x.w && x.h).pop(); return z ? { w: z.w, h: z.h } : null; }
  const a = md.document?.attributes?.find((x) => (x.className === "DocumentAttributeVideo" || x.className === "DocumentAttributeImageSize") && x.w && x.h);
  return a ? { w: a.w, h: a.h } : null;
}
async function renderRich(c, m, kind, box, b) {
  const md = m.media, doc = md.document, size = Number(doc?.size ?? 0);
  const btn = (label, fn) => { const x = document.createElement("button"); x.textContent = label; x.onclick = fn; return x; };
  const dim = mediaDims(m); if (dim && kind !== "sticker" && kind !== "round") box.style.setProperty("--ar", dim.w + " / " + dim.h);
  if (kind === "photo") {
    box.innerHTML = `<div class="ph-wait${dim ? " ar" : ""}">🖼</div>`;
    const url = await mediaUrl(m, kind); if (!url) return;
    const img = document.createElement("img"); img.src = url; img.className = "phimg"; img.decoding = "async"; img.onclick = () => viewer(url, "img"); box.replaceChildren(img);
  } else if (kind === "sticker") {
    const mime = doc?.mimeType || "", emo = doc?.attributes?.find((a) => a.className === "DocumentAttributeSticker")?.alt || "";
    box.innerHTML = `<div class="stk-wait">${esc(emo || "🙂")}</div>`;
    if (mime === "application/x-tgsticker") {
      try {
        const [L, buf] = await Promise.all([loadLottie(), dlRetry(m, {})]);
        const json = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
        const holder = document.createElement("div"); holder.className = "stk-anim"; box.replaceChildren(holder);
        holder._anim = L.loadAnimation({ container: holder, renderer: "canvas", loop: true, autoplay: true, animationData: json, rendererSettings: { clearCanvas: true } });
        stickerObs?.observe(holder);
      } catch { const t = await mediaUrl(m, kind, true).catch(() => null); if (t) box.innerHTML = `<img class="stk-img" src="${t}">`; }
    } else if (mime === "video/webm") {
      const url = await mediaUrl(m, kind); if (!url) return;
      const v = document.createElement("video"); Object.assign(v, { src: url, autoplay: true, loop: true, muted: true, playsInline: true }); v.className = "stk-img";
      v.onerror = async () => { const t = await mediaUrl(m, kind, true).catch(() => null); if (t) box.innerHTML = `<img class="stk-img" src="${t}">`; };
      box.replaceChildren(v); stickerObs?.observe(box);
    } else { const url = await mediaUrl(m, kind); if (url) box.innerHTML = `<img class="stk-img" src="${url}">`; }
  } else if (kind === "gif") {
    const t = await mediaUrl(m, kind, true).catch(() => null);
    box.innerHTML = t ? `<img src="${t}">` : `<div class="ph-wait">GIF</div>`;
    const url = await mediaUrl(m, kind).catch(() => null); if (!url) return;
    const v = document.createElement("video"); Object.assign(v, { src: url, loop: true, muted: true, playsInline: true, autoplay: true }); v.setAttribute("playsinline", "");
    box.replaceChildren(v); stickerObs?.observe(box);
  } else if (kind === "round") {
    roundPlayer(m, box, size).catch((e) => console.warn("round", e));
  } else if (kind === "video") {
    const t = await mediaUrl(m, kind, true).catch(() => null);
    const dur = doc?.attributes?.find((a) => a.className === "DocumentAttributeVideo")?.duration || 0;
    box.innerHTML = `<div class="vid-th">${t ? `<img src="${t}">` : `<div class="ph-wait">🎬</div>`}<span class="vid-play">▶</span><span class="vid-info">${fmtDur(Math.round(dur))} · ${fmtSize(size)}</span></div>`;
    box.querySelector(".vid-th").onclick = async () => { box.querySelector(".vid-play").textContent = "…"; const url = await mediaUrl(m, kind); if (!url) return; const v = document.createElement("video"); Object.assign(v, { src: url, controls: true, playsInline: true, autoplay: true }); v.style.maxWidth = "100%"; box.replaceChildren(v); };
  } else if (kind === "file" || kind === "audio") {
    const name = fileName(m) || (kind === "audio" ? doc?.attributes?.find((a) => a.className === "DocumentAttributeAudio")?.title || "Аудио" : "файл");
    const performer = doc?.attributes?.find((a) => a.className === "DocumentAttributeAudio")?.performer || "";
    box.innerHTML = `<div class="file"><span class="fic">${kind === "audio" ? "🎵" : /pdf/.test(doc?.mimeType) ? "📕" : /zip|rar|7z/.test(doc?.mimeType) ? "🗜" : /word|document/.test(doc?.mimeType) ? "📘" : "📄"}</span><span><b>${esc(name)}</b><br><small>${esc(performer ? performer + " · " : "")}${fmtSize(size)}</small></span></div>`;
    box.append(btn(kind === "audio" ? "▶ Слушать" : "💾 Открыть", async (e) => {
      e.target.textContent = "…"; const url = await mediaUrl(m, kind); if (!url) return;
      if (kind === "audio") { const a = document.createElement("audio"); a.controls = true; a.src = url; a.style.width = "100%"; e.target.replaceWith(a); a.play().catch(() => {}); }
      else { const l = document.createElement("a"); l.href = url; l.download = name; l.click(); e.target.textContent = "💾 Открыть"; }
    }));
  } else if (kind === "geo") {
    const g = md.geo, lat = g?.lat, lon = g?.long;
    box.innerHTML = `<div class="geo"><b>📍 ${esc(md.title || (md.className === "MessageMediaGeoLive" ? "Геопозиция в реальном времени" : "Место"))}</b>${md.address ? `<br><small>${esc(md.address)}</small>` : ""}<br><small>${lat?.toFixed(5)}, ${lon?.toFixed(5)}</small></div>`;
    box.append(btn("🗺 Открыть на карте", () => window.open(`https://maps.apple.com/?ll=${lat},${lon}&q=${encodeURIComponent(md.title || "Место")}`)));
  } else if (kind === "contact") {
    const name = [md.firstName, md.lastName].filter(Boolean).join(" ");
    box.innerHTML = `<div class="file"><span class="fic">👤</span><span><b>${esc(name || "Контакт")}</b><br><small>${esc(md.phoneNumber ? "+" + String(md.phoneNumber).replace(/^\+/, "") : "")}</small></span></div>`;
    if (md.phoneNumber) box.append(btn("📋 Номер", () => navigator.clipboard.writeText("+" + String(md.phoneNumber).replace(/^\+/, "")).then(() => toast("Номер скопирован"))));
  } else if (kind === "poll") renderPoll(c, m, box);
  else if (kind === "dice") {
    const emo = md.emoticon || "🎲", v = md.value;
    box.innerHTML = `<div class="dice"><span>${esc(emo)}</span><b>${v}</b></div>`;
  }
}
function renderPoll(c, m, box) {
  const p = m.media.poll, r = m.media.results, total = r?.totalVoters || 0;
  const res = new Map((r?.results || []).map((x) => [String(x.option), x]));
  const voted = [...res.values()].some((x) => x.chosen);
  const txt = (t) => typeof t === "string" ? t : t?.text || "";
  box.innerHTML = `<div class="poll"><b>📊 ${esc(txt(p.question))}</b><div class="hint">${p.quiz ? "Викторина" : p.publicVoters ? "Открытый опрос" : "Анонимный опрос"} · ${total} голос.</div>` +
    p.answers.map((a) => { const x = res.get(String(a.option)), n = x?.voters || 0, pc = total ? Math.round(n / total * 100) : 0;
      return `<button class="popt${x?.chosen ? " ch" : ""}${x?.correct ? " ok" : ""}" data-o="${btoa(String.fromCharCode(...a.option))}"><i style="width:${voted || p.closed ? pc : 0}%"></i><span>${esc(txt(a.text))}</span>${voted || p.closed ? `<em>${pc}%</em>` : ""}</button>`; }).join("") + `</div>`;
  if (voted || p.closed) return;
  box.querySelectorAll(".popt").forEach((bt) => bt.onclick = async () => {
    try {
      const opt = TG.Buffer.from(Uint8Array.from(atob(bt.dataset.o), (ch) => ch.charCodeAt(0)));
      const u = await client.invoke(new TG.Api.messages.SendVote({ peer: c.entity, msgId: m.id, options: [opt] }));
      const upd = (u.updates || []).find((x) => x.className === "UpdateMessagePoll");
      if (upd?.results) { m.media.results = upd.results; renderPoll(c, m, box); }
      toast("✅ Голос принят");
    } catch (e) { toast("Не получилось: " + (e.errorMessage || e.message)); }
  });
}
function webCard(w) {
  if (!w || w.className !== "WebPage") return "";
  return `<a class="webcard" href="${esc(w.url)}" target="_blank" rel="noopener"><b>${esc(w.siteName || "")}</b>${w.title ? `<span>${esc(w.title)}</span>` : ""}${w.description ? `<small>${esc(String(w.description).slice(0, 180))}</small>` : ""}</a>`;
}
function viewer(url, type) {
  const o = document.createElement("div"); o.id = "viewer";
  o.innerHTML = type === "img" ? `<img src="${url}">` : `<video src="${url}" controls autoplay playsinline></video>`;
  o.onclick = (e) => { if (e.target === o || e.target.tagName === "IMG") o.remove(); };
  document.body.append(o);
}


// ================= ⭕ кружки (видеосообщения), как в Telegram =================
// Фронтальная камера → квадрат 384×384 → MP4 (H.264) до 60 сек → отправка как «кружок» (roundMessage).
// Можно скрыть фон нейросетью (анти-OSINT) — как в видеозвонках.
async function roundRecorder() {
  if (!current) return;
  if (!window.MediaRecorder) return info("⭕ Кружок", "Это устройство не умеет записывать видео. Нужна iOS/iPadOS 14.5 или новее.");
  const c = current, MAX = 60, SZ = 384;
  const o = document.createElement("div"); o.id = "roundrec";
  o.innerHTML = `<div class="rr-wrap"><canvas class="rr-view" width="${SZ}" height="${SZ}"></canvas>
      <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="none" stroke="#ffffff22" stroke-width="2.5"/><circle class="rr-prog" cx="50" cy="50" r="48" fill="none" stroke="#ef4444" stroke-width="2.5" stroke-dasharray="301.6" stroke-dashoffset="301.6" stroke-linecap="round"/></svg></div>
    <div class="rr-time"><i></i><span>0:00</span> / 1:00</div>
    <div class="rr-btns"><button class="rr-cancel">✕ Отмена</button><button class="rr-flip">🔄 Камера</button><button class="rr-fx">✨ Эффекты</button><button class="rr-bg">🌫 Фон: ${S.roundBg ? "скрыт" : "как есть"}</button><button class="rr-send">➤ Отправить</button></div>`;
  document.body.append(o);
  const view = o.querySelector(".rr-view"), vctx = view.getContext("2d");
  let facing = "user", cam = null, mic = null, vfx = null, src = null, rec = null, chunks = [], t0 = 0, raf = 0, stopped = false;
  const vid = document.createElement("video"); vid.muted = true; vid.playsInline = true;
  async function openCam() {
    cam?.getTracks().forEach((t) => t.stop()); try { vfx?.stop(); } catch {} vfx = null;
    cam = await (realGUM || navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices))({ video: { facingMode: facing, width: { ideal: 720 }, height: { ideal: 720 } }, audio: false });
    src = cam;
    const fxOn = (S.videoFx && S.videoFx !== "none") || (S.videoMask && S.videoMask !== "none");
    if (S.roundBg || fxOn) { // фон, фигура, маски — те же эффекты, что в звонках
      try { const M = VFXmod || (VFXmod = await import("./video-fx.js?v=" + APP_VERSION)); vfx = new M.VideoFX({ bg: S.roundBg ? (S.videoBg && S.videoBg !== "none" ? S.videoBg : "blur") : "none", effect: S.videoFx || "none", mask: S.videoMask || "none" }); src = await vfx.start(cam); }
      catch (e) { if (/shape|ghost/.test(S.videoFx || "")) { cam.getTracks().forEach((t) => t.stop()); throw new Error("не удалось включить скрытие фигуры — кружок не записываю"); } toast("Эффекты не включились — пишу как есть"); }
    }
    vid.srcObject = src; await vid.play().catch(() => {});
    view.style.transform = facing === "user" ? "scaleX(-1)" : "none";
  }
  const draw = () => { // центр кадра → квадрат
    if (stopped) return;
    const w = vid.videoWidth, h = vid.videoHeight;
    if (w && h) { const s = Math.min(w, h); vctx.drawImage(vid, (w - s) / 2, (h - s) / 2, s, s, 0, 0, SZ, SZ); }
    if (rec) { const el = (performance.now() - t0) / 1000; o.querySelector(".rr-time span").textContent = fmtDur(Math.min(MAX, Math.floor(el)));
      o.querySelector(".rr-prog").style.strokeDashoffset = String(301.6 * (1 - Math.min(1, el / MAX))); if (el >= MAX) finish(true); }
    raf = requestAnimationFrame(draw);
  };
  const close = () => { stopped = true; cancelAnimationFrame(raf); try { rec?.state !== "inactive" && rec?.stop(); } catch {} cam?.getTracks().forEach((t) => t.stop()); mic?.getTracks().forEach((t) => t.stop()); try { vfx?.stop(); } catch {} o.remove(); };
  async function finish(send) {
    if (!rec || rec.__done) return; rec.__done = true;
    const dur = Math.max(1, Math.round((performance.now() - t0) / 1000));
    await new Promise((ok) => { rec.onstop = ok; rec.stop(); });
    const mime = rec.mimeType || "video/mp4"; close();
    if (!send) return;
    const blob = new Blob(chunks, { type: mime });
    if (blob.size < 3000) return toast("Кружок получился пустым");
    toast("⭕ Отправляю кружок…", 15000);
    try {
      const ext = /mp4/.test(mime) ? "mp4" : "webm";
      const f = new TG.CustomFile(`round.${ext}`, blob.size, "", TG.Buffer.from(await blob.arrayBuffer()));
      await client.sendFile(c.entity, { file: f, videoNote: true, silent: S.silent, supportsStreaming: true,
        attributes: [new TG.Api.DocumentAttributeVideo({ roundMessage: true, supportsStreaming: true, duration: dur, w: SZ, h: SZ })] });
      toast("⭕ Кружок отправлен"); if (current === c) openChat(c);
    } catch (e) { toast("Не отправилось: " + (e.errorMessage || e.message)); }
  }
  o.querySelector(".rr-cancel").onclick = () => { if (rec) finish(false); else close(); };
  o.querySelector(".rr-send").onclick = () => finish(true);
  o.querySelector(".rr-flip").onclick = async () => { facing = facing === "user" ? "environment" : "user"; await openCam().catch(() => {}); };
  o.querySelector(".rr-fx").onclick = async () => {
    const syncBg = () => { S.roundBg = !!S.videoBg && S.videoBg !== "none"; save(); const bb = o.querySelector(".rr-bg"); if (bb) bb.textContent = "🌫 Фон: " + (S.roundBg ? "скрыт" : "как есть"); };
    if (vfx) { await pickVideoFx(vfx); return syncBg(); } // эффекты уже работают — меняются сразу, даже во время записи
    if (rec) { await pickVideoFx({ set() {} }); return toast("✨ Включится со следующего кружка (эта запись уже идёт без эффектов)", 4500); }
    await pickVideoFx(); syncBg(); await openCam().catch((er) => toast(String(er.message || er), 4000));
  };
  o.querySelector(".rr-bg").onclick = async (e) => { S.roundBg = !S.roundBg; save(); e.target.textContent = "🌫 Фон: " + (S.roundBg ? "скрыт" : "как есть"); await openCam().catch(() => {}); };
  try {
    await openCam();
    mic = await (realGUM || navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices))({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
  } catch (e) { close(); return info("⭕ Кружок", "Нет доступа к камере или микрофону: " + (e.message || e)); }
  draw();
  const stream = new MediaStream([view.captureStream(30).getVideoTracks()[0], ...mic.getAudioTracks()]);
  const mime = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
  rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 1_000_000, audioBitsPerSecond: 64000 } : undefined);
  rec.ondataavailable = (e) => e.data?.size && chunks.push(e.data);
  rec.start(500); t0 = performance.now();
}
