// 🎭 Живые праздничные сцены на экране «Выбери чат»: у каждого праздника своя, с ней можно играть пальцем.
// Рисуются на canvas, звук — через sound(kind, value) из holidays.js. Когда сцену не видно — не рисуется (батарею не тратит).
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const emo = (x, e, px, y, size, a = 1) => { x.globalAlpha = a; x.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(e, px, y); x.globalAlpha = 1; };

class Scene {
  constructor(cv, { sound = () => {}, toast = () => {}, year = new Date().getFullYear() } = {}) {
    this.c = cv; this.x = cv.getContext("2d"); this.sound = sound; this.toast = toast; this.year = year; this.parts = []; this.t0 = performance.now(); this.stopped = false;
    this.init?.(); this.ro = new ResizeObserver(() => this.size()); this.ro.observe(cv); this.size();
    cv.style.touchAction = "none"; cv.style.cursor = "pointer"; cv.style.webkitUserSelect = "none";
    let down = null;
    cv.addEventListener("pointerdown", (e) => { e.preventDefault(); const p = this.pt(e); down = { ...p, t: performance.now() }; this.press?.(p.x, p.y); });
    cv.addEventListener("pointermove", (e) => { if (down) this.drag?.(down, this.pt(e)); });
    cv.addEventListener("pointerup", (e) => { if (!down) return; const p = this.pt(e); if (Math.hypot(p.x - down.x, p.y - down.y) < 10 && performance.now() - down.t < 500) this.tap(p.x, p.y); else this.release?.(down, p); down = null; });
    cv.addEventListener("pointercancel", () => { down = null; });
    const loop = (now) => { if (this.stopped) return; this.raf = requestAnimationFrame(loop); if (!this.c.offsetParent || now - (this.last || 0) < 33) return; const dt = Math.min(0.1, (now - (this.last || now)) / 1000) || 0.033; this.last = now; this.frame((now - this.t0) / 1000, dt); };
    this.raf = requestAnimationFrame(loop);
  }
  pt(e) { const r = this.c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  size() { const r = this.c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!r.width || !r.height) return; this.W = r.width; this.H = r.height; this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d); this.x.setTransform(d, 0, 0, d, 0, 0); this.layout?.(); }
  frame(t, dt) { if (!this.W) return; this.x.clearRect(0, 0, this.W, this.H); this.draw(t, dt); this.particles(dt); }
  particles(dt) {
    const x = this.x, out = [];
    for (const q of this.parts) {
      q.life -= dt * (q.fade || 0.8); if (q.life <= 0) continue; out.push(q);
      q.vy += (q.g ?? 0) * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.sway) q.x += Math.sin(q.life * 6 + q.ph) * q.sway * dt;
      if (q.e) emo(x, q.e, q.x, q.y, q.s, Math.min(1, q.life * 1.5));
      else { x.globalAlpha = Math.min(1, q.life * 1.5); x.fillStyle = q.c; x.beginPath(); x.arc(q.x, q.y, q.s, 0, TAU); x.fill(); x.globalAlpha = 1; }
    }
    this.parts = out.slice(-500);
  }
  burst(px, py, n, o) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(o.v0 ?? 40, o.v1 ?? 160); this.parts.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v + (o.up ?? 0), g: o.g ?? 120, life: 1, fade: o.fade ?? 0.9, s: o.s ?? rnd(1.5, 3.5), c: Array.isArray(o.c) ? o.c[i % o.c.length] : o.c, e: Array.isArray(o.e) ? o.e[i % o.e.length] : o.e }); } }
  stop() { this.stopped = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); }
}

/* ⭐ Рождество (7 января): Святой вечер в украинском селе — Вифлеемская звезда, хаты с окнами, звезда колядников, дидух */
class Christmas7 extends Scene {
  init() { this.stars = Array.from({ length: 70 }, () => [Math.random(), Math.random() * 0.55, rnd(0.5, 1.6), rnd(0, TAU)]); this.spin = 0; this.vspin = 0.6; this.flare = -9; this.huts = []; this.snow = Array.from({ length: 60 }, () => [Math.random(), Math.random(), rnd(0.6, 1.8), rnd(0, TAU)]); }
  layout() { const { W, H } = this; this.huts = [[0.13, 0.71, 0.9, 1], [0.34, 0.66, 0.72, 0], [0.68, 0.69, 0.82, 1]].map(([fx, fy, s, lit]) => ({ x: fx * W, y: fy * H, s: s * Math.min(W, H) * 0.19, lit, smoke: 0 })); this.star = { x: W * 0.22, y: H * 0.16, r: Math.min(W, H) * 0.07 }; this.pole = { x: W * 0.5, y: H * 0.45, r: Math.min(W, H) * 0.13 }; }
  draw(t, dt) {
    const { x, W, H } = this;
    const sky = x.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#050b24"); sky.addColorStop(0.6, "#13204a"); sky.addColorStop(1, "#24356a"); x.fillStyle = sky; x.fillRect(0, 0, W, H);
    for (const [sx, sy, r, ph] of this.stars) { x.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.3 + ph)); x.fillStyle = "#fff"; x.beginPath(); x.arc(sx * W, sy * H, r, 0, TAU); x.fill(); } x.globalAlpha = 1;
    // Вифлеемская звезда
    const S = this.star, fl = Math.max(0, 1 - (t - this.flare) / 2.5), R = S.r * (1 + 0.08 * Math.sin(t * 2) + fl * 0.6);
    const g = x.createRadialGradient(S.x, S.y, 0, S.x, S.y, R * 3.5); g.addColorStop(0, `rgba(255,240,190,${0.55 + fl * 0.4})`); g.addColorStop(1, "rgba(255,240,190,0)"); x.fillStyle = g; x.fillRect(S.x - R * 4, S.y - R * 4, R * 8, R * 8);
    x.save(); x.translate(S.x, S.y); x.fillStyle = "#fff6d0"; x.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU - Math.PI / 2, rr = i % 2 ? R * 0.22 : i % 4 ? R * 0.7 : R * (i === 8 ? 2.2 : 1.1); x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.fill(); x.restore();
    // холмы со снегом
    const hill = (y0, amp, c) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= 20; i++) x.lineTo((i / 20) * W, y0 + Math.sin(i * 0.9 + y0) * amp); x.lineTo(W, H); x.fill(); };
    hill(H * 0.62, H * 0.03, "#c9d6ee"); hill(H * 0.74, H * 0.025, "#e8eefa");
    // хаты
    for (const h of this.huts) {
      const s = h.s, bx = h.x - s / 2, by = h.y - s * 0.55;
      x.fillStyle = "#f4f1ea"; x.fillRect(bx, by, s, s * 0.55);
      x.fillStyle = "#5a3d22"; x.beginPath(); x.moveTo(bx - s * 0.12, by + s * 0.02); x.lineTo(h.x, by - s * 0.45); x.lineTo(bx + s * 1.12, by + s * 0.02); x.fill(); // соломенная крыша
      x.fillStyle = "#fff"; x.beginPath(); x.moveTo(bx - s * 0.12, by + s * 0.02); x.quadraticCurveTo(h.x, by - s * 0.5, bx + s * 1.12, by + s * 0.02); x.lineTo(bx + s * 1.0, by - s * 0.05); x.quadraticCurveTo(h.x, by - s * 0.38, bx, by - s * 0.05); x.fill(); // снег на крыше
      for (const wx of [0.22, 0.62]) { const lit = h.lit, wg = x.createRadialGradient(bx + s * (wx + 0.08), by + s * 0.25, 1, bx + s * (wx + 0.08), by + s * 0.25, s * 0.35);
        if (lit) { wg.addColorStop(0, "rgba(255,200,90,0.55)"); wg.addColorStop(1, "rgba(255,200,90,0)"); x.fillStyle = wg; x.fillRect(bx - s * 0.2, by - s * 0.1, s * 1.4, s * 0.8); }
        x.fillStyle = lit ? `rgb(255,${200 + Math.sin(t * 3 + wx * 9) * 15},90)` : "#2b3350"; x.fillRect(bx + s * wx, by + s * 0.14, s * 0.17, s * 0.2); x.strokeStyle = "#3b2a18"; x.lineWidth = 1.5; x.strokeRect(bx + s * wx, by + s * 0.14, s * 0.17, s * 0.2); }
      if (h.lit && Math.random() < 0.15) this.parts.push({ x: h.x + s * 0.3, y: by - s * 0.3, vx: rnd(-4, 4), vy: -rnd(10, 18), g: 0, life: 1, fade: 0.35, s: rnd(2, 4), c: "rgba(220,225,240,0.35)", sway: 8, ph: rnd(0, TAU) });
    }
    // звезда колядников на палке
    this.spin += this.vspin * dt; this.vspin += (0.6 - this.vspin) * dt * 0.6;
    const P = this.pole; x.strokeStyle = "#6b4a2a"; x.lineWidth = 5; x.beginPath(); x.moveTo(P.x, P.y); x.lineTo(P.x, H * 0.9); x.stroke();
    x.save(); x.translate(P.x, P.y); x.rotate(this.spin);
    for (let i = 0; i < 8; i++) { x.rotate(TAU / 8); x.fillStyle = i % 2 ? "#e8323c" : "#ffd24a"; x.beginPath(); x.moveTo(0, 0); x.lineTo(P.r * 0.28, -P.r * 0.3); x.lineTo(0, -P.r); x.lineTo(-P.r * 0.28, -P.r * 0.3); x.fill(); }
    x.fillStyle = "#1d5fd0"; x.beginPath(); x.arc(0, 0, P.r * 0.3, 0, TAU); x.fill(); x.rotate(-this.spin); emo(x, "👼", 0, 0, P.r * 0.38); x.restore();
    for (let i = 0; i < 4; i++) { x.strokeStyle = ["#e8323c", "#ffd24a", "#1d5fd0", "#2fbf5e"][i]; x.lineWidth = 3; x.beginPath(); x.moveTo(P.x, P.y + P.r * 0.3); x.quadraticCurveTo(P.x + Math.sin(t * 2 + i) * 14, P.y + P.r * 0.9, P.x + (i - 1.5) * 8 + Math.sin(t * 2.5 + i) * 10, P.y + P.r * 1.4); x.stroke(); }
    // дидух (сноп пшеницы) в углу
    const dx = W * 0.9, dy = H * 0.93, dh = Math.min(W, H) * 0.3; x.strokeStyle = "#d8a948"; x.lineWidth = 2;
    for (let i = -7; i <= 7; i++) { const a = i * 0.055 + Math.sin(t * 0.8) * 0.02; x.beginPath(); x.moveTo(dx, dy); x.quadraticCurveTo(dx + Math.sin(a) * dh * 0.5, dy - dh * 0.55, dx + Math.sin(a) * dh, dy - dh * Math.cos(a)); x.stroke(); x.fillStyle = "#e9c063"; x.beginPath(); x.ellipse(dx + Math.sin(a) * dh, dy - dh * Math.cos(a), 2.5, 7, a, 0, TAU); x.fill(); }
    x.fillStyle = "#b5322c"; x.fillRect(dx - 7, dy - dh * 0.35, 14, 5);
    // снег
    x.fillStyle = "#fff"; for (const f of this.snow) { f[1] += dt * 0.04 * f[2]; if (f[1] > 1) f[1] = 0; x.globalAlpha = 0.8; x.beginPath(); x.arc((f[0] + Math.sin(t + f[3]) * 0.01) * W, f[1] * H, f[2], 0, TAU); x.fill(); } x.globalAlpha = 1;
  }
  tap(px, py) {
    const S = this.star, P = this.pole, t = (performance.now() - this.t0) / 1000;
    if (Math.hypot(px - S.x, py - S.y) < S.r * 1.6) { this.flare = t; this.sound("chime"); this.burst(S.x, S.y, 30, { c: ["#fff6d0", "#ffe08a"], v1: 220, g: 60 }); this.parts.push({ x: S.x, y: S.y, vx: this.W * 0.5, vy: this.H * 0.15, g: 0, life: 1, fade: 1.4, s: 3, c: "#fff" }); return; }
    if (Math.hypot(px - P.x, py - P.y) < P.r * 1.2) { this.vspin = 9; this.sound("carol"); this.burst(P.x, P.y, 16, { e: ["✨", "⭐"], s: 14, v1: 140 }); return; }
    for (const h of this.huts) if (Math.abs(px - h.x) < h.s * 0.65 && py > h.y - h.s && py < h.y + h.s * 0.1) { h.lit = !h.lit; this.sound("bell", h.lit ? 1 : 0.5); if (h.lit) this.toast("✨ Христос рождается!"); return; }
    this.burst(px, py, 10, { c: "#fff", v1: 60, g: 30 }); this.sound("snow");
  }
}

/* 🏮 Лунный Новый год: небесные фонарики, хлопушки, ветка сливы, перевёрнутый «福» (счастье пришло) */
class Lunar extends Scene {
  init() { this.lamps = []; this.fuSpin = 0; this.vfu = 0; this.cracker = null; this.petals = []; }
  layout() { const { W, H } = this, s = Math.min(W, H); this.lamps = [0.16, 0.34, 0.5, 0.66, 0.84].map((fx, i) => ({ x: fx * W, y: H * (0.12 + (i % 2) * 0.06), s: s * 0.09, ph: i, fly: 0, vy: 0 })); this.fu = { x: W * 0.5, y: H * 0.56, r: s * 0.16 }; this.cr = { x: W * 0.1, y: H * 0.3, h: H * 0.45 }; }
  draw(t, dt) {
    const { x, W, H } = this;
    const bg = x.createRadialGradient(W / 2, H * 0.4, 10, W / 2, H / 2, Math.max(W, H)); bg.addColorStop(0, "#7a1010"); bg.addColorStop(1, "#1a0303"); x.fillStyle = bg; x.fillRect(0, 0, W, H);
    // золотые облака-завитки
    x.strokeStyle = "rgba(255,204,51,0.25)"; x.lineWidth = 2; for (let i = 0; i < 6; i++) { const cx = ((i * 0.19 + t * 0.01) % 1.2) * W - W * 0.1, cy = H * (0.2 + (i % 3) * 0.25); for (const r of [12, 20, 28]) { x.beginPath(); x.arc(cx, cy, r, Math.PI, TAU * 0.98); x.stroke(); } }
    // луна
    x.fillStyle = "#ffe7a8"; x.beginPath(); x.arc(W * 0.82, H * 0.2, Math.min(W, H) * 0.06, 0, TAU); x.fill();
    // ветка сливы
    x.strokeStyle = "#3a1a10"; x.lineWidth = 5; x.beginPath(); x.moveTo(W, H * 0.62); x.quadraticCurveTo(W * 0.82, H * 0.6, W * 0.72, H * 0.72); x.stroke(); x.lineWidth = 3; x.beginPath(); x.moveTo(W * 0.85, H * 0.61); x.quadraticCurveTo(W * 0.8, H * 0.5, W * 0.74, H * 0.46); x.stroke();
    for (const [fx, fy] of [[0.72, 0.72], [0.78, 0.66], [0.9, 0.62], [0.75, 0.47], [0.8, 0.52], [0.86, 0.6]]) emo(x, "🌸", fx * W, fy * H, Math.min(W, H) * 0.05);
    if (Math.random() < 0.05) this.parts.push({ e: "🌸", x: W * rnd(0.7, 0.95), y: H * rnd(0.45, 0.65), vx: -rnd(8, 20), vy: rnd(10, 25), g: 0, life: 1, fade: 0.25, s: 10, sway: 20, ph: rnd(0, TAU) });
    // фонарики на нити
    x.strokeStyle = "rgba(255,204,51,0.5)"; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, H * 0.05); x.quadraticCurveTo(W / 2, H * 0.14, W, H * 0.05); x.stroke();
    for (const L of this.lamps) {
      if (L.fly) { L.vy -= 8 * dt; L.y += L.vy * dt; L.x += Math.sin(t + L.ph) * 10 * dt; if (L.y < -L.s * 2) { L.fly = 0; L.vy = 0; L.y = this.H * (0.12 + (L.ph % 2) * 0.06); L.x = ((L.ph + 0.5) / 5.5) * this.W; } }
      const sw = L.fly ? 0 : Math.sin(t * 1.6 + L.ph) * 0.12; x.save(); x.translate(L.x, L.y); x.rotate(sw);
      if (!L.fly) { x.strokeStyle = "#ffcc33"; x.beginPath(); x.moveTo(0, -L.s * 1.1); x.lineTo(0, -L.s * 0.55); x.stroke(); }
      const g = x.createRadialGradient(0, 0, 2, 0, 0, L.s * 1.6); g.addColorStop(0, "rgba(255,170,60,0.5)"); g.addColorStop(1, "rgba(255,120,40,0)"); x.fillStyle = g; x.fillRect(-L.s * 2, -L.s * 2, L.s * 4, L.s * 4);
      x.fillStyle = "#e8231c"; x.beginPath(); x.ellipse(0, 0, L.s * 0.55, L.s * 0.5, 0, 0, TAU); x.fill();
      x.strokeStyle = "rgba(120,10,10,0.6)"; x.lineWidth = 1.5; for (const k of [-0.25, 0, 0.25]) { x.beginPath(); x.ellipse(0, 0, L.s * 0.55 * Math.abs(Math.cos(k * 3)), L.s * 0.5, 0, 0, TAU); x.stroke(); }
      x.fillStyle = "#ffcc33"; x.fillRect(-L.s * 0.3, -L.s * 0.55, L.s * 0.6, L.s * 0.1); x.fillRect(-L.s * 0.3, L.s * 0.45, L.s * 0.6, L.s * 0.1);
      x.strokeStyle = "#ffcc33"; x.beginPath(); x.moveTo(0, L.s * 0.55); x.lineTo(0, L.s * 0.95); x.stroke(); x.restore();
    }
    // хлопушки на нитке
    const C = this.cr; x.strokeStyle = "#ffcc33"; x.lineWidth = 2; x.beginPath(); x.moveTo(C.x, C.y); x.lineTo(C.x, C.y + C.h); x.stroke();
    const popped = this.cracker ? Math.floor((t - this.cracker) * 14) : -1;
    for (let i = 0; i < 14; i++) { if (popped > i) continue; const cy = C.y + C.h - (i / 14) * C.h; x.fillStyle = "#d8201a"; x.save(); x.translate(C.x + (i % 2 ? 7 : -7), cy); x.rotate(i % 2 ? 0.6 : -0.6); x.fillRect(-4, -10, 8, 20); x.fillStyle = "#ffcc33"; x.fillRect(-4, -2, 8, 3); x.restore(); }
    if (this.cracker) { if (popped >= 0 && popped < 14 && popped !== this.lastPop) { this.lastPop = popped; const cy = C.y + C.h - (popped / 14) * C.h; this.burst(C.x, cy, 10, { c: ["#ffcc33", "#ff5a2a", "#fff"], v1: 180, g: 200, s: 2 }); this.sound("pop"); } if (popped >= 20) { this.cracker = null; this.lastPop = -1; } }
    // перевёрнутый «福»
    this.fuSpin += this.vfu * dt; this.vfu *= Math.pow(0.2, dt); const F = this.fu;
    x.save(); x.translate(F.x, F.y); x.rotate(Math.PI / 4 + this.fuSpin); x.fillStyle = "#c8141a"; x.shadowColor = "#000a"; x.shadowBlur = 14; x.fillRect(-F.r, -F.r, F.r * 2, F.r * 2); x.shadowBlur = 0;
    x.strokeStyle = "#ffcc33"; x.lineWidth = 3; x.strokeRect(-F.r * 0.88, -F.r * 0.88, F.r * 1.76, F.r * 1.76); x.rotate(-Math.PI / 4 + Math.PI); x.fillStyle = "#ffd24a"; x.font = `700 ${F.r * 1.3}px serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("福", 0, F.r * 0.05); x.restore();
    emo(x, "🐐", W * 0.5, H * 0.88, Math.min(W, H) * 0.09);
  }
  tap(px, py) {
    for (const L of this.lamps) if (!L.fly && Math.hypot(px - L.x, py - L.y) < L.s * 1.1) { L.fly = 1; L.vy = -20; this.sound("gong"); this.toast("🏮 Загадай желание — фонарик унесёт его в небо"); return; }
    const F = this.fu; if (Math.hypot(px - F.x, py - F.y) < F.r * 1.3) { this.vfu = 14; this.sound("coins"); this.burst(F.x, F.y, 18, { e: ["🪙", "🧧", "✨"], s: 18, v1: 220, g: 260, up: -120 }); this.toast("福 — «счастье пришло»: его вешают вверх ногами"); return; }
    const C = this.cr; if (Math.abs(px - C.x) < 30 && py > C.y && py < C.y + C.h) { if (!this.cracker) this.cracker = (performance.now() - this.t0) / 1000; return; }
    this.burst(px, py, 8, { e: ["✨"], s: 12, v1: 80, g: 40 }); this.sound("chime");
  }
}

/* 💘 День Валентина: бьющееся сердце, пузырьки-сердечки, лепестки роз и стрела Купидона (проведи пальцем) */
class Valentine extends Scene {
  init() { this.beat = -9; this.hits = 0; this.arrow = null; this.aim = null; }
  layout() { const { W, H } = this; this.heart = { x: W / 2, y: H * 0.45, r: Math.min(W, H) * 0.2 }; }
  heartPath(x, cx, cy, r) { x.beginPath(); x.moveTo(cx, cy + r * 0.9); x.bezierCurveTo(cx - r * 1.6, cy - r * 0.1, cx - r * 0.9, cy - r * 1.35, cx, cy - r * 0.55); x.bezierCurveTo(cx + r * 0.9, cy - r * 1.35, cx + r * 1.6, cy - r * 0.1, cx, cy + r * 0.9); x.closePath(); }
  draw(t, dt) {
    const { x, W, H } = this, Hh = this.heart;
    const bg = x.createRadialGradient(W / 2, H * 0.45, 10, W / 2, H / 2, Math.max(W, H)); bg.addColorStop(0, "#4a0f2a"); bg.addColorStop(1, "#14040c"); x.fillStyle = bg; x.fillRect(0, 0, W, H);
    if (Math.random() < 0.08) this.parts.push({ e: Math.random() < 0.5 ? "💗" : "💕", x: rnd(0, W), y: H + 10, vx: rnd(-6, 6), vy: -rnd(25, 50), g: 0, life: 1, fade: 0.2, s: rnd(12, 22), sway: 14, ph: rnd(0, TAU), tapme: 1 });
    if (Math.random() < 0.05) this.parts.push({ e: "🌹", x: rnd(0, W), y: -10, vx: rnd(-10, 10), vy: rnd(18, 30), g: 0, life: 1, fade: 0.18, s: 11, sway: 22, ph: rnd(0, TAU) });
    const e = t - this.beat, strong = e < 0.6 ? Math.exp(-e * 6) : 0, pulse = Math.max(0, Math.sin(t * 7.5)) ** 8 * 0.06 + strong * 0.25, r = Hh.r * (1 + pulse);
    const gl = x.createRadialGradient(Hh.x, Hh.y, r * 0.2, Hh.x, Hh.y, r * 2.2); gl.addColorStop(0, `rgba(255,80,140,${0.35 + strong * 0.4})`); gl.addColorStop(1, "rgba(255,80,140,0)"); x.fillStyle = gl; x.fillRect(0, 0, W, H);
    const hg = x.createRadialGradient(Hh.x - r * 0.35, Hh.y - r * 0.45, r * 0.05, Hh.x, Hh.y, r * 1.4); hg.addColorStop(0, "#ff9cbf"); hg.addColorStop(0.45, "#ff2f6d"); hg.addColorStop(1, "#8e0c36");
    this.heartPath(x, Hh.x, Hh.y, r); x.fillStyle = hg; x.shadowColor = "#000a"; x.shadowBlur = 20; x.fill(); x.shadowBlur = 0;
    x.fillStyle = "rgba(255,255,255,0.35)"; x.beginPath(); x.ellipse(Hh.x - r * 0.5, Hh.y - r * 0.55, r * 0.18, r * 0.1, -0.6, 0, TAU); x.fill();
    if (this.hits) { x.fillStyle = "#fff"; x.font = `700 ${r * 0.28}px VGHandUI,Georgia,serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(this.hits > 1 ? `${this.hits} ❤` : "❤", Hh.x, Hh.y); }
    // стрела
    if (this.aim) { x.strokeStyle = "rgba(255,220,235,0.5)"; x.setLineDash([6, 6]); x.lineWidth = 2; x.beginPath(); x.moveTo(this.aim.a.x, this.aim.a.y); x.lineTo(this.aim.b.x, this.aim.b.y); x.stroke(); x.setLineDash([]); }
    if (this.arrow) { const A = this.arrow; A.x += A.vx * dt; A.y += A.vy * dt; const ang = Math.atan2(A.vy, A.vx);
      x.save(); x.translate(A.x, A.y); x.rotate(ang); x.strokeStyle = "#e9c97a"; x.lineWidth = 3; x.beginPath(); x.moveTo(-40, 0); x.lineTo(10, 0); x.stroke(); x.fillStyle = "#ff3b6e"; x.beginPath(); x.moveTo(18, 0); x.lineTo(6, -7); x.lineTo(6, 7); x.fill(); x.fillStyle = "#fff"; x.beginPath(); x.moveTo(-40, 0); x.lineTo(-50, -7); x.lineTo(-44, 0); x.lineTo(-50, 7); x.fill(); x.restore();
      if (Math.hypot(A.x - Hh.x, A.y - Hh.y) < Hh.r * 0.8) { this.arrow = null; this.hits++; this.beat = t; this.sound("harp"); this.burst(Hh.x, Hh.y, 26, { e: ["💖", "💘", "✨", "💕"], s: 20, v1: 260, g: 120 }); this.toast(this.hits === 1 ? "💘 Прямо в сердце!" : `💘 Попаданий: ${this.hits}`); }
      else if (A.x < -60 || A.x > W + 60 || A.y < -60 || A.y > H + 60) this.arrow = null; }
  }
  drag(a, b) { this.aim = { a, b }; }
  release(a, b) { this.aim = null; const d = Math.hypot(b.x - a.x, b.y - a.y); if (d < 20) return; const k = 900 / d; this.arrow = { x: a.x, y: a.y, vx: (b.x - a.x) * k, vy: (b.y - a.y) * k }; this.sound("whoosh"); }
  tap(px, py) {
    this.aim = null; const Hh = this.heart, t = (performance.now() - this.t0) / 1000;
    const bub = this.parts.find((q) => q.tapme && Math.hypot(q.x - px, q.y - py) < q.s); if (bub) { bub.life = 0; this.sound("pluck", Math.floor(Math.random() * 6)); this.burst(px, py, 8, { c: ["#ff9cbf", "#fff"], v1: 90, g: 40 }); return; }
    this.heartPath(this.x, Hh.x, Hh.y, Hh.r * 1.1); const inside = this.x.isPointInPath(px * (this.c.width / this.W), py * (this.c.height / this.H));
    if (inside || Math.hypot(px - Hh.x, py - Hh.y) < Hh.r) { this.beat = t; this.sound("thump"); this.burst(Hh.x, Hh.y, 14, { e: ["💗", "💕", "💖"], s: 16, v1: 200, g: 80 }); return; }
    this.burst(px, py, 6, { e: ["💗"], s: 12, v1: 60, g: 30 }); this.sound("pluck", 2);
  }
}

export const SCENES = {
  christmas7: { cls: Christmas7, hint: "👆 Зажги окна в хатах · покрути звезду колядников · коснись Вифлеемской звезды" },
  lunar: { cls: Lunar, hint: "👆 Отпусти фонарик в небо · подожги хлопушки слева · покрути «福»" },
  valentine: { cls: Valentine, hint: "👆 Коснись сердца · лови сердечки · проведи пальцем — выпусти стрелу Купидона" },
};
export function mountScene(id, cv, opts) { const S = SCENES[id]; return S ? new S.cls(cv, opts) : null; }
