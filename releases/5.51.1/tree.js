// 🎄 Объёмная новогодняя ёлка: рисуется самим приложением (3D-точки + свет), без картинок из интернета.
// Ярусы из тысяч иголок, блестящие шары, мерцающие гирлянды со свечением, мишура, звезда, подарки. Медленно вращается.

function rng(seed) { let s = seed >>> 0 || 7; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const TAU = Math.PI * 2;

function sprite(size, draw) { const c = document.createElement("canvas"); c.width = c.height = size; draw(c.getContext("2d"), size); return c; }
const glowSprite = (col) => sprite(64, (x, s) => { const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, "#fff"); g.addColorStop(0.12, col); g.addColorStop(0.35, col + "66"); g.addColorStop(1, col + "00"); x.fillStyle = g; x.fillRect(0, 0, s, s); });
const ballSprite = (col) => sprite(64, (x, s) => {
  const g = x.createRadialGradient(s * 0.36, s * 0.32, s * 0.02, s / 2, s / 2, s / 2);
  g.addColorStop(0, "#ffffff"); g.addColorStop(0.12, col); g.addColorStop(0.7, shade(col, -0.45)); g.addColorStop(1, shade(col, -0.75));
  x.fillStyle = g; x.beginPath(); x.arc(s / 2, s / 2, s / 2 - 1, 0, TAU); x.fill();
  x.globalAlpha = 0.35; x.strokeStyle = "#fff"; x.lineWidth = 1.2; x.beginPath(); x.arc(s / 2, s / 2, s * 0.36, 3.6, 4.6); x.stroke(); // блик
  x.globalAlpha = 1; x.fillStyle = "#c9a54a"; x.fillRect(s * 0.44, 0, s * 0.12, s * 0.1); // «колпачок»
});
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; const f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); return "#" + ((1 << 24) | (f(r) << 16) | (f(g) << 8) | f(b)).toString(16).slice(1); }

export class Tree3D {
  constructor(canvas, opts = {}) {
    this.c = canvas; this.x = canvas.getContext("2d"); this.seed = opts.seed ?? 2027; this.gifts = opts.gifts ?? 3; this.letters = opts.letters ?? 0;
    this.speed = opts.speed ?? 0.16; this.build(); this.t0 = performance.now(); this.loop = this.loop.bind(this); this.on = true;
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas); this.resize();
    this.raf = requestAnimationFrame(this.loop);
    this.rot = 0; this.vel = 0; this.parts = []; this.hits = []; this.swing = new Map(); this.lmode = 0; this.starT = -9; this.giftT = []; this.sound = opts.sound || (() => {}); this.onMode = opts.onMode || (() => {});
    if (opts.interactive) this.input();
  }
  /* 👆 живая ёлка: крутить пальцем (с инерцией), шарики качаются и звенят, звезда искрит, гирлянда меняет режим, подарки прыгают, ветки осыпают снег */
  input() {
    const c = this.c; c.style.pointerEvents = "auto"; c.style.touchAction = "none"; c.style.cursor = "grab"; c.style.webkitUserSelect = "none"; c.style.webkitTouchCallout = "none";
    let down = null, lastX = 0, lastT = 0;
    const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener("pointerdown", (e) => { e.preventDefault(); c.setPointerCapture?.(e.pointerId); const [x, y] = pos(e); down = { x, y, t: performance.now(), drag: false }; lastX = x; lastT = down.t; this.vel *= 0.3; c.style.cursor = "grabbing"; });
    c.addEventListener("pointermove", (e) => { if (!down) return; const [x, y] = pos(e), now = performance.now();
      if (!down.drag && Math.hypot(x - down.x, y - down.y) > 7) down.drag = true;
      if (down.drag) { const k = 1 / (this.Sz || 200) * 2.4, d = (x - lastX) * k; this.rot += d; const dt = Math.max(8, now - lastT) / 1000; this.vel = this.vel * 0.4 + (d / dt) * 0.6; this.wake(); if (Math.abs(d) > 0.05) this.rustle(); }
      lastX = x; lastT = now; });
    const up = (e) => { if (!down) return; c.style.cursor = "grab"; const [x, y] = pos(e); if (!down.drag && performance.now() - down.t < 450) this.tap(x, y); else if (performance.now() - lastT > 90) this.vel = 0; down = null; };
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", () => { down = null; });
  }
  wake() { this.last = 0; }
  rustle() { const n = performance.now(); if (n - (this.rT || 0) > 260) { this.rT = n; this.sound("rustle"); } }
  tap(x, y) {
    const S = this.Sz || 200, d2 = (h) => Math.hypot(x - h.x, y - h.y), now = this.t || 0;
    const star = this.hits.find((h) => h.k === "star" && d2(h) < h.r);
    if (star) { this.starT = now; this.sound("star"); for (let i = 0; i < 46; i++) { const a = Math.random() * Math.PI * 2, v = S * (0.25 + Math.random() * 0.6); this.parts.push({ k: "spark", x: star.x, y: star.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - S * 0.2, life: 1, c: Math.floor(Math.random() * 6) }); } return; }
    const gift = this.hits.filter((h) => h.k === "gift" && x > h.x - h.r && x < h.x + h.r && y > h.y - h.r * 2 && y < h.y + 4)[0];
    if (gift) { this.giftT[gift.i] = now; this.sound("gift"); const cols = ["#ff5a5a", "#ffd76a", "#6ad1ff", "#7dff8a", "#ffb0ff", "#ffffff"]; for (let i = 0; i < 40; i++) this.parts.push({ k: "conf", x: gift.x, y: gift.y - gift.r * 2, vx: (Math.random() - 0.5) * S * 0.9, vy: -S * (0.5 + Math.random() * 0.7), life: 1, c: cols[i % 6], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14 }); return; }
    const ball = this.hits.filter((h) => h.k === "ball" && d2(h) < Math.max(h.r * 1.5, 14)).sort((a, b) => b.z - a.z)[0];
    if (ball) { this.swing.set(ball.i, now); this.sound("ball", ball.y / (this.H || 400)); for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28; this.parts.push({ k: "spark", x: ball.x, y: ball.y, vx: Math.cos(a) * S * 0.15, vy: Math.sin(a) * S * 0.15, life: 0.6, c: 5 }); } return; }
    const light = this.hits.filter((h) => h.k === "light" && d2(h) < Math.max(h.r, 12))[0];
    if (light) { this.lmode = (this.lmode + 1) % 5; this.sound("lights", this.lmode); this.onMode(["✨ Мерцание", "🕯 Тёплое золото", "🏃 Бегущие огни", "🌈 Радуга", "❄️ Снежные вспышки"][this.lmode]); return; }
    const top = this.topY ?? 0, cx = (this.W || 0) / 2, yy = (y - top) / (S * 1.18);
    if (yy > 0 && yy < 1 && Math.abs(x - cx) < this.rmax(yy) * S * 1.05) { // ветки: снег осыпается
      this.sound("snow"); this.rot += (x < cx ? -1 : 1) * 0.04; for (let i = 0; i < 34; i++) this.parts.push({ k: "snow", x: x + (Math.random() - 0.5) * S * 0.25, y: y + (Math.random() - 0.5) * S * 0.08, vx: (Math.random() - 0.5) * S * 0.06, vy: S * (0.05 + Math.random() * 0.12), life: 1, sz: (1.2 + Math.random() * 2.4) * Math.max(1, S / 170), ph: Math.random() * 6 });
    }
  }
  resize() { const d = Math.min(2, devicePixelRatio || 1), r = this.c.getBoundingClientRect(); if (!r.width || !r.height) return; this.W = Math.max(60, r.width); this.H = Math.max(80, r.height); this.c.width = this.W * d; this.c.height = this.H * d; this.x.setTransform(d, 0, 0, d, 0, 0); }
  rmax(y) { // радиус ёлки на высоте y (0 — макушка, 1 — низ); ярусы «юбочками»
    const tiers = 8, ti = Math.min(tiers - 1, Math.floor(y * tiers)), local = y * tiers - ti;
    return 0.43 * Math.pow(y, 0.92) * (0.62 + 0.38 * Math.pow(local, 0.7)) + 0.015;
  }
  build() {
    const r = rng(this.seed); this.items = [];
    // иголки
    for (let i = 0; i < 5200; i++) {
      const y = 0.04 + Math.pow(r(), 0.8) * 0.92, th = r() * TAU, rr = this.rmax(y) * (0.7 + 0.3 * Math.sqrt(r()));
      const hue = 128 + r() * 22, sat = 42 + r() * 20, lit = 13 + r() * 15;
      const cols = Array.from({ length: 8 }, (_, k) => `hsl(${hue} ${sat}% ${lit * (0.35 + k * 0.2)}%)`);
      this.items.push({ k: 0, y, th, r: rr, len: 0.012 + r() * 0.016, droop: 0.25 + r() * 0.45, cols, snow: r() < 0.018 && rr > this.rmax(y) * 0.95 });
    }
    // шары
    const palette = ["#d8a93a", "#c8243a", "#cfd6e0", "#d8a93a", "#b01c30", "#e8e0c8"]; // классика: золото, красный, серебро
    this.balls = palette.map(ballSprite);
    for (let i = 0; i < 70; i++) { const y = 0.12 + Math.pow(r(), 0.8) * 0.82; this.items.push({ k: 1, i, y, th: r() * TAU, r: this.rmax(y) * 0.99, s: 0.014 + r() * 0.012 + y * 0.006, b: Math.floor(r() * palette.length), tw: r() * TAU }); }
    // гирлянды — три спирали
    const lcols = ["#ffd27a", "#ff5a5a", "#6ad1ff", "#7dff8a", "#ffb0ff", "#fff3c4"];
    this.glows = lcols.map(glowSprite);
    for (let s = 0; s < 3; s++) for (let i = 0; i < 62; i++) { const y = 0.08 + (i / 62) * 0.86, th = y * 4.6 * TAU / 2 + s * (TAU / 3); this.items.push({ k: 2, n: i, y, th, r: this.rmax(y) * 1.01, c: (i + s * 2) % lcols.length, ph: r() * TAU, sp: 1.5 + r() * 2.5 }); }
    // мишура
    for (let i = 0; i < 260; i++) { const y = 0.12 + (i / 260) * 0.82, th = -y * 3.2 * TAU / 2 + 1.3; this.items.push({ k: 3, y, th, r: this.rmax(y) * 1.02 }); }
    this.star = sprite(128, (x, s) => {
      const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, "#fff8d0cc"); g.addColorStop(0.3, "#ffd76a55"); g.addColorStop(1, "#ffd76a00"); x.fillStyle = g; x.fillRect(0, 0, s, s);
      x.translate(s / 2, s / 2); const gg = x.createLinearGradient(-20, -20, 20, 20); gg.addColorStop(0, "#fff6c0"); gg.addColorStop(0.5, "#ffcf3a"); gg.addColorStop(1, "#c98a10"); x.fillStyle = gg; x.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 9 : 22; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.closePath(); x.fill(); x.strokeStyle = "#fff8"; x.lineWidth = 1; x.stroke();
    });
  }
  loop(now) {
    if (!this.on) return; this.raf = requestAnimationFrame(this.loop);
    if (document.hidden || !this.c.isConnected || this.c.offsetParent === null) return; // скрыта (экран пароля закрыт, чат открыт) — не рисую, батарею не трачу
    if (now - (this.last || 0) < 33) return; const dt = Math.min(0.1, (now - (this.last || now)) / 1000); this.last = now;
    if (this.vel) { this.rot += this.vel * dt; this.vel *= Math.pow(0.12, dt); if (Math.abs(this.vel) < 0.02) this.vel = 0; } // инерция
    this.dt = dt || 0.033;
    this.draw((now - this.t0) / 1000);
  }
  draw(t) {
    const { x, W, H } = this; x.clearRect(0, 0, W, H);
    const S = Math.min(W / 1.12, H / 1.48), cx = W / 2, top = H * 0.08, ang = t * this.speed + (this.rot || 0), f = 2.6; this.Sz = S; this.topY = top; this.t = t; const hits = [];
    const P = (y, th, r) => { const a = th + ang, X = Math.cos(a) * r, Z = Math.sin(a) * r, sc = f / (f - Z); return [cx + X * S * sc, top + y * S * 1.18 * sc + (sc - 1) * S * 0.05, Z, X]; };
    // свечение под ёлкой
    x.save(); x.translate(cx, top + S * 1.17); x.scale(1, 0.22); const fl = x.createRadialGradient(0, 0, 0, 0, 0, S * 0.5); fl.addColorStop(0, "rgba(255,214,140,.35)"); fl.addColorStop(1, "rgba(255,214,140,0)"); x.fillStyle = fl; x.beginPath(); x.arc(0, 0, S * 0.5, 0, TAU); x.fill(); x.restore();
    // ствол
    x.fillStyle = "#3a2414"; x.fillRect(cx - S * 0.04, top + S * 1.05, S * 0.08, S * 0.12);
    // плотный силуэт ёлки ярусами — чтобы она была пышной, а не «прозрачной»
    const tiers = 8;
    for (let ti = 0; ti < tiers; ti++) {
      const y0 = Math.max(0.02, ti / tiers - 0.035), y1 = (ti + 1) / tiers + 0.01, steps = 26;
      const g = x.createLinearGradient(cx - S * 0.45, 0, cx + S * 0.45, 0); g.addColorStop(0, "#1f5a2e"); g.addColorStop(0.45, "#16452a"); g.addColorStop(1, "#0a2414");
      x.fillStyle = g; x.beginPath(); x.moveTo(cx, top + y0 * S * 1.18);
      const rb = this.rmax(Math.min(0.999, y1 - 0.0005)) * S;
      for (let k = 0; k <= steps; k++) { const u = k / steps, a = Math.PI * u; const wob = Math.sin(u * TAU * 5 + ti + ang * 2) * S * 0.012; x.lineTo(cx - Math.cos(a) * rb * 1.02, top + y1 * S * 1.18 + Math.sin(a) * rb * 0.16 + wob); }
      x.closePath(); x.fill();
    }
    // всё дерево — по глубине, дальнее сначала
    const L = []; for (const it of this.items) { const p = P(it.y, it.th, it.r); L.push([p[2], it, p]); } L.sort((a, b) => a[0] - b[0]);
    for (const [z, it, p] of L) {
      const front = (z / 0.45 + 1) / 2; // 0 — сзади, 1 — спереди
      if (it.k === 0) { // иголки: светлее с той стороны, где свет (слева-спереди)
        const light = Math.max(0, Math.min(1, 0.25 + front * 0.55 + (-p[3] / 0.45) * 0.2)), lv = Math.min(7, Math.floor(light * 8));
        const out = it.len * S, dx = Math.cos(it.th + ang) * out * 0.8, dy = out * it.droop;
        x.strokeStyle = it.snow && front > 0.55 ? `rgba(235,245,255,${0.35 + front * 0.35})` : it.cols[lv]; x.lineWidth = Math.max(1.2, S * 0.0085); x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(p[0] + dx, p[1] + dy); x.stroke();
      } else if (it.k === 1) { const sz = it.s * S * (0.85 + front * 0.3), t0 = this.swing.get(it.i); let ox = 0, oy = 0;
        if (t0 != null) { const e = t - t0; if (e > 3) this.swing.delete(it.i); else { const a = Math.sin(e * 9) * Math.exp(-e * 1.6) * 0.5; ox = Math.sin(a) * sz * 2.2; oy = (1 - Math.cos(a)) * sz * 2.2; } }
        p[0] += ox; p[1] += oy; x.globalAlpha = 0.55 + front * 0.45; x.drawImage(this.balls[it.b], p[0] - sz, p[1] - sz * 0.6, sz * 2, sz * 2); x.globalAlpha = 1;
        if (front > 0.45) hits.push({ k: "ball", i: it.i, x: p[0], y: p[1] + sz * 0.4, r: sz, z: front });
        if (front > 0.75 && Math.sin(t * 2.3 + it.tw) > 0.985) { x.globalCompositeOperation = "lighter"; x.drawImage(this.glows[5], p[0] - sz * 1.4, p[1] - sz * 1.2, sz * 2.4, sz * 2.4); x.globalCompositeOperation = "source-over"; } // искорка на шаре
      } else if (it.k === 2) { const m = this.lmode || 0;
        const on = m === 1 ? 0.75 + 0.2 * Math.sin(t * 0.8 + it.y * 3) : m === 2 ? Math.max(0.08, Math.sin(t * 7 - it.n * 0.55)) ** 3 : m === 4 ? (Math.sin(t * 13 + it.ph * 7) > 0.8 ? 1 : 0.15) : 0.45 + 0.55 * Math.max(0, Math.sin(t * it.sp + it.ph));
        const ci = m === 1 ? 0 : m === 3 ? Math.floor(it.y * 9 + t * 3) % this.glows.length : m === 4 ? 5 : it.c, sz = S * 0.095 * (0.6 + on * 0.6) * (0.55 + front * 0.6);
        x.globalCompositeOperation = "lighter"; x.globalAlpha = Math.min(1, (0.4 + front * 0.7) * (0.55 + on * 0.5)); x.drawImage(this.glows[ci], p[0] - sz / 2, p[1] - sz / 2, sz, sz); x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
        if (front > 0.6 && it.n % 3 === 0) hits.push({ k: "light", x: p[0], y: p[1], r: sz * 0.45 });
      } else { if (front < 0.35) continue; x.fillStyle = `rgba(255,214,110,${0.2 + front * 0.7})`; const q = Math.max(1.8, S * 0.009); x.beginPath(); x.arc(p[0], p[1], q / 2, 0, TAU); x.fill(); } // мишура видна спереди
    }
    // звезда с лучами
    const se = t - (this.starT ?? -9), boost = se < 2 ? Math.exp(-se * 1.5) : 0;
    const sp = P(0.0, 0, 0), ss = S * 0.28 * (1 + Math.sin(t * 2) * 0.05 + boost * 0.6); hits.push({ k: "star", x: sp[0], y: sp[1] - S * 0.02, r: Math.max(ss * 0.45, 22) });
    x.save(); x.globalCompositeOperation = "lighter"; x.translate(sp[0], sp[1] - S * 0.02); x.rotate(t * 0.1 + boost * se * 6); x.globalAlpha = 0.3 + boost * 0.5; x.globalAlpha = 0.3;
    for (let i = 0; i < 12; i++) { x.rotate(TAU / 12); const l = ss * (i % 2 ? 0.55 : 0.85); const g = x.createLinearGradient(0, 0, 0, -l); g.addColorStop(0, "#fff3b0"); g.addColorStop(1, "#fff3b000"); x.fillStyle = g; x.beginPath(); x.moveTo(-2.5, 0); x.lineTo(0, -l); x.lineTo(2.5, 0); x.fill(); }
    x.restore(); x.drawImage(this.star, sp[0] - ss / 2, sp[1] - S * 0.02 - ss / 2, ss, ss);
    // подарки и письма под ёлкой
    const gy = top + S * 1.16, gifts = [["#c8243a", "#ffd76a", -0.3, 0.13], ["#2f63d0", "#ffffff", 0.22, 0.11], ["#2f9e5a", "#ff5a5a", -0.05, 0.09], ["#8a3fd0", "#ffd76a", 0.36, 0.08]].slice(0, this.gifts);
    gifts.forEach(([c1, c2, dx, s], i) => { const e = t - (this.giftT[i] ?? -9), jump = e < 1.2 ? Math.abs(Math.sin(e * 7)) * Math.exp(-e * 3) * S * 0.12 : 0;
      this.gift(cx + dx * S, gy - jump, s * S, c1, c2); hits.push({ k: "gift", i, x: cx + dx * S + s * S * 0.06, y: gy, r: s * S * 0.6 }); });
    for (let i = 0; i < Math.min(6, this.letters); i++) this.envelope(cx - S * 0.12 + i * S * 0.07, gy + S * 0.02 - (i % 2) * S * 0.015, S * 0.09, (i % 3 - 1) * 0.12);
    this.hits = hits;
    if (this.parts.length) { const dt = this.dt || 0.033, out = [];
      for (const q of this.parts) {
        q.life -= dt * (q.k === "snow" ? 0.35 : q.k === "conf" ? 0.55 : 0.9); if (q.life <= 0 || q.y > H + 10) continue; out.push(q);
        if (q.k === "snow") { q.ph += dt * 3; q.x += (q.vx + Math.sin(q.ph) * S * 0.03) * dt; q.y += q.vy * dt; x.fillStyle = `rgba(255,255,255,${Math.min(1, q.life * 1.4)})`; x.beginPath(); x.arc(q.x, q.y, q.sz, 0, TAU); x.fill(); }
        else if (q.k === "spark") { q.vy += S * 0.6 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.98; const sz = S * 0.06 * q.life; x.globalCompositeOperation = "lighter"; x.globalAlpha = Math.min(1, q.life * 1.5); x.drawImage(this.glows[q.c], q.x - sz / 2, q.y - sz / 2, sz, sz); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; }
        else { q.vy += S * 1.4 * dt; q.vx *= 0.985; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt; x.save(); x.translate(q.x, q.y); x.rotate(q.rot); x.globalAlpha = Math.min(1, q.life * 2); x.fillStyle = q.c; x.fillRect(-S * 0.012, -S * 0.006, S * 0.024, S * 0.012); x.restore(); }
      }
      this.parts = out.slice(-400); }
  }
  gift(gx, gy, s, c1, c2) { const x = this.x; x.fillStyle = shade(c1, -0.35); x.fillRect(gx - s / 2 + s * 0.12, gy - s + s * 0.08, s, s); x.fillStyle = c1; x.fillRect(gx - s / 2, gy - s, s, s); x.fillStyle = c2; x.fillRect(gx - s * 0.07, gy - s, s * 0.14, s); x.fillRect(gx - s / 2, gy - s * 0.57, s, s * 0.14);
    x.strokeStyle = c2; x.lineWidth = Math.max(1.5, s * 0.08); x.beginPath(); x.ellipse(gx - s * 0.16, gy - s * 1.06, s * 0.17, s * 0.09, -0.4, 0, TAU); x.ellipse(gx + s * 0.16, gy - s * 1.06, s * 0.17, s * 0.09, 0.4, 0, TAU); x.stroke(); }
  envelope(ex, ey, w, rot) { const x = this.x, h = w * 0.62; x.save(); x.translate(ex, ey); x.rotate(rot); x.fillStyle = "#f3d27a"; x.fillRect(-w / 2, -h, w, h); x.strokeStyle = "#c99b3a"; x.lineWidth = 1; x.strokeRect(-w / 2, -h, w, h); x.beginPath(); x.moveTo(-w / 2, -h); x.lineTo(0, -h * 0.42); x.lineTo(w / 2, -h); x.stroke(); x.fillStyle = "#c8243a"; x.beginPath(); x.arc(0, -h * 0.45, w * 0.08, 0, TAU); x.fill(); x.restore(); }
  setLetters(n) { this.letters = n; }
  stop() { this.on = false; cancelAnimationFrame(this.raf); this.ro.disconnect(); }
}
