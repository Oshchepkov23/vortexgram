// Видео-эффекты для звонков: ИИ отделяет человека от фона прямо на устройстве (MediaPipe),
// фон размывается или заменяется — по видео нельзя понять, где ты находишься.
// Безопасность: пока ИИ не загрузился или не нашёл человека, уходит полностью размытая картинка, а не настоящая.

export const BACKGROUNDS = {
  blur: "🌫 Сильное размытие",
  frost: "❄️ Матовое стекло",
  space: "🌌 Космос",
  aurora: "🌈 Северное сияние",
  neon: "🌃 Неоновый город",
  sunset: "🌅 Закат",
  matrix: "💚 Матрица",
  fogpark: "🌫 Туманный парк (ночь, фонари)",
  black: "⬛ Чёрный",
  none: "⚠️ Без защиты (видно комнату)",
};
export const EFFECTS = {
  none: "Без эффекта",
  glow: "✨ Неоновое свечение",
  holo: "🔷 Голограмма",
  noir: "🎬 Нуар (ч/б кино)",
  night: "🟢 Ночное видение",
  retro: "👾 Пиксель-арт",
  thermal: "🔥 Тепловизор",
  vapor: "🌸 Вейпорвейв",
  shape: "🫥 Фигура скрыта (телосложение не узнать)",
  ghost: "👻 Силуэт-призрак (контур сглажен)",
  hood: "🧥 Тень в капюшоне (лица не видно)",
};
const BODY = new Set(["shape", "ghost", "hood"]); // эффекты, которые прячут всю фигуру

export const MASKS = {
  none: "Без маски",
  incognito: "🎭 Маска-инкогнито (лицо скрыто)",
  pixel: "🟪 Пиксели на лице",
  glasses: "🕶 Тёмные очки",
  cyber: "🤖 Кибер-визор",
  crown: "👑 Корона",
  cat: "🐱 Кошачьи ушки",
  devil: "😈 Рожки",
  halo: "😇 Нимб",
};

let mpPromise = null, facePromise = null;

// ---------- ночной режим для ИИ: в темноте вытягиваю яркость кадра, который смотрит нейросеть ----------
// авто-уровни по гистограмме (отсекаю 1% самых тёмных и 0.5% самых ярких) + гамма, чтобы средняя яркость стала ~45%.
// Меняется только картинка для ИИ — в звонок уходит обычное видео.
export function lowLight(ctx, w, h, force = false) {
  const img = ctx.getImageData(0, 0, w, h), d = img.data, hist = new Uint32Array(256);
  let n = 0, mean = 0;
  for (let i = 0; i < d.length; i += 16) { const y = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; hist[y]++; mean += y; n++; }
  mean /= n;
  if (mean >= 85 && !force) return { mean, boosted: false };
  let acc = 0, lo = 0, hi = 255;
  for (let k = 0; k < 256; k++) { acc += hist[k]; if (acc > n * 0.01) { lo = k; break; } }
  acc = 0; for (let k = 255; k >= 0; k--) { acc += hist[k]; if (acc > n * 0.005) { hi = k; break; } }
  if (hi - lo < 12) hi = Math.min(255, lo + 12);
  const m = Math.min(0.9, Math.max(0.02, (mean - lo) / (hi - lo)));
  const g = Math.max(0.28, Math.min(1, Math.log(0.45) / Math.log(m)));
  const L = new Uint8ClampedArray(256);
  for (let k = 0; k < 256; k++) { let x = (k - lo) / (hi - lo); x = x < 0 ? 0 : x > 1 ? 1 : x; L[k] = 255 * Math.pow(x, g); }
  for (let i = 0; i < d.length; i += 4) { d[i] = L[d[i]]; d[i + 1] = L[d[i + 1]]; d[i + 2] = L[d[i + 2]]; }
  ctx.putImageData(img, 0, 0);
  if (mean < 35) { // очень темно — шум сильный: лёгкое размытие (уменьшил-увеличил), нейросети так легче
    const t = lowLight.t || (lowLight.t = document.createElement("canvas")); t.width = w >> 1; t.height = h >> 1;
    t.getContext("2d").drawImage(ctx.canvas, 0, 0, t.width, t.height); ctx.drawImage(t, 0, 0, w, h);
  }
  return { mean, boosted: true, gamma: g };
}
export async function loadFace() {
  if (!facePromise) facePromise = (async () => {
    const mp = await import("../../vendor/mp/vision_bundle.mjs");
    const files = await mp.FilesetResolver.forVisionTasks(new URL("../../vendor/mp", import.meta.url).href);
    const make = (delegate) => mp.FaceDetector.createFromOptions(files, {
      baseOptions: { modelAssetPath: new URL("../../vendor/mp/face_detector.tflite", import.meta.url).href, delegate },
      runningMode: "VIDEO", minDetectionConfidence: 0.45,
    });
    try { return await make("GPU"); } catch { return await make("CPU"); }
  })();
  return facePromise;
}
async function loadSegmenter() {
  if (!mpPromise) mpPromise = (async () => {
    const mp = await import("../../vendor/mp/vision_bundle.mjs");
    const files = await mp.FilesetResolver.forVisionTasks(new URL("../../vendor/mp", import.meta.url).href);
    const make = (delegate) => mp.ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetPath: new URL("../../vendor/mp/selfie_segmenter.tflite", import.meta.url).href, delegate },
      runningMode: "VIDEO", outputCategoryMask: false, outputConfidenceMasks: true,
    });
    try { return await make("GPU"); } catch { return await make("CPU"); }
  })();
  return mpPromise;
}

export class VideoFX {
  constructor(opts = {}) {
    this.bg = opts.bg || "blur";
    this.effect = opts.effect || "none";
    this.mask = opts.mask || "none"; this.face = null; this.fd = null;
    this.fps = opts.fps || 24;
    this.seg = null; this.ready = false; this.failed = false;
    this.t0 = performance.now(); this.lastTs = -1; this.personSeen = 0;
  }
  set(bg, effect, mask) { if (bg) this.bg = bg; if (effect) this.effect = effect; if (mask) this.mask = mask; if (this.mask !== "none" || this.effect === "hood") this.loadFaceOnce(); }
  loadFaceOnce() { if (!this.fdP) this.fdP = loadFace().then((f) => { this.fd = f; }).catch((e) => console.warn("face", e)); }

  async start(raw) {
    this.raw = raw;
    const v = this.video = document.createElement("video");
    v.muted = true; v.playsInline = true; v.autoplay = true; v.srcObject = raw;
    await v.play().catch(() => {});
    const st = raw.getVideoTracks()[0]?.getSettings?.() || {};
    // обрабатываю не больше 640 px по ширине — на iPad так быстро и без рывков
    let W = st.width || v.videoWidth || 640, H = st.height || v.videoHeight || 480;
    const k = Math.min(1, 640 / Math.max(W, H)); W = this.W = Math.round(W * k / 2) * 2; H = this.H = Math.round(H * k / 2) * 2;
    this.out = Object.assign(document.createElement("canvas"), { width: W, height: H });
    this.o = this.out.getContext("2d");
    // маленькие холсты: для ИИ, маски, размытия
    const sw = 256, sh = Math.max(64, Math.round(256 * H / W));
    this.small = Object.assign(document.createElement("canvas"), { width: sw, height: sh }); this.s = this.small.getContext("2d", { willReadFrequently: true });
    this.maskC = Object.assign(document.createElement("canvas"), { width: sw, height: sh }); this.m = this.maskC.getContext("2d");
    this.maskData = this.m.createImageData(sw, sh); this.prev = new Float32Array(sw * sh);
    this.tiny = Object.assign(document.createElement("canvas"), { width: Math.max(8, Math.round(W / 48)), height: Math.max(6, Math.round(H / 48)) }); this.ti = this.tiny.getContext("2d");
    this.mid = Object.assign(document.createElement("canvas"), { width: Math.round(W / 10), height: Math.round(H / 10) }); this.mi = this.mid.getContext("2d");
    this.person = Object.assign(document.createElement("canvas"), { width: W, height: H }); this.p = this.person.getContext("2d");
    this.stars = Array.from({ length: 140 }, () => [Math.random(), Math.random(), Math.random() * 1.6 + 0.3, Math.random() * 6]);
    this.drops = Array.from({ length: Math.ceil(W / 16) }, () => Math.random() * H);
    if (this.mask !== "none" || this.effect === "hood") this.loadFaceOnce();
    loadSegmenter().then((s) => { this.seg = s; this.ready = true; }).catch((e) => { console.warn("segmenter", e); this.failed = true; });
    this.stream = this.out.captureStream(this.fps);
    this.timer = setInterval(() => this.frame(), 1000 / this.fps);
    return this.stream;
  }
  stop() {
    if (this.stopped) return; this.stopped = true;
    clearInterval(this.timer); this.timer = null;
    this.raw?.getTracks().forEach((t) => t.stop());
    this.stream?.getTracks().forEach((t) => t.stop());
  }

  // ---------- маска человека ----------
  updateMask() {
    const { small, s, seg } = this;
    if (!seg) { s.drawImage(this.video, 0, 0, small.width, small.height); return false; }
    // если устройство не успевает — ИИ смотрит через кадр, а картинка всё равно идёт плавно
    this.fc = (this.fc || 0) + 1;
    if (this.slow && this.fc % 2 && performance.now() - this.personSeen < 700) return true;
    s.drawImage(this.video, 0, 0, small.width, small.height);
    if (!(this.fc % 15) || this.dark) this.dark = lowLight(s, small.width, small.height).boosted; // ночью ИИ видит «осветлённый» кадр
    const t1 = performance.now();
    let ts = performance.now(); if (ts <= this.lastTs) ts = this.lastTs + 1; this.lastTs = ts;
    let ok = false;
    try {
      seg.segmentForVideo(small, ts, (res) => {
        const mk = res.confidenceMasks?.[0]; if (!mk) return;
        const f = mk.getAsFloat32Array(), d = this.maskData.data, pv = this.prev;
        let sum = 0;
        for (let i = 0; i < f.length; i++) {
          let a = pv[i] * 0.45 + f[i] * 0.55; pv[i] = a; // сглаживание по времени — меньше мерцания
          a = (a - 0.5) * 4; a = a < 0 ? 0 : a > 1 ? 1 : a; // чёткий, но мягкий край
          d[i * 4 + 3] = a * 255; sum += a;
        }
        this.dropIslands(); // убираю случайные кусочки фона, которые ИИ принял за человека
        ok = sum > f.length * 0.01; // человек занимает хотя бы 1% кадра
        mk.close?.();
      });
    } catch (e) { console.warn("seg", e); return false; }
    if (ok) { this.m.putImageData(this.maskData, 0, 0); this.personSeen = performance.now(); }
    const dt = performance.now() - t1; this.avg = (this.avg || dt) * 0.9 + dt * 0.1; this.slow = this.avg > 22;
    return ok || performance.now() - this.personSeen < 700;
  }

  dropIslands() {
    const w = this.small.width, h = this.small.height, d = this.maskData.data, n = w * h;
    const lab = this.lab || (this.lab = new Int32Array(n)), stack = this.stk || (this.stk = new Int32Array(n));
    lab.fill(0); const sizes = [0]; let id = 0;
    for (let i = 0; i < n; i++) {
      if (lab[i] || d[i * 4 + 3] < 128) continue;
      id++; let top = 0, size = 0; stack[top++] = i; lab[i] = id;
      while (top) {
        const j = stack[--top]; size++; const x = j % w, y = (j - x) / w;
        const nb = [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1];
        for (const k of nb) if (k >= 0 && !lab[k] && d[k * 4 + 3] >= 128) { lab[k] = id; stack[top++] = k; }
      }
      sizes.push(size);
    }
    if (id <= 1) return;
    const big = Math.max(...sizes), keep = sizes.map((z) => z >= big * 0.2);
    // мягкие края (alpha < 128) оставляю только рядом с оставленными кусками
    for (let i = 0; i < n; i++) {
      const L = lab[i];
      if (L && !keep[L]) d[i * 4 + 3] = 0;
    }
  }

  // ---------- фон ----------
  drawBackground(t) {
    const { o, W, H } = this;
    const heavyBlur = (passes = 1) => {
      this.ti.drawImage(this.video, 0, 0, this.tiny.width, this.tiny.height);
      this.mi.imageSmoothingEnabled = true; this.mi.drawImage(this.tiny, 0, 0, this.mid.width, this.mid.height);
      o.imageSmoothingEnabled = true; o.imageSmoothingQuality = "high"; o.drawImage(this.mid, 0, 0, W, H);
      if (passes > 1) { o.globalAlpha = 0.5; o.drawImage(this.tiny, 0, 0, W, H); o.globalAlpha = 1; }
    };
    switch (this.bg) {
      case "frost": heavyBlur(2); o.fillStyle = "rgba(220,235,255,0.55)"; o.fillRect(0, 0, W, H); this.grain(0.06); break;
      case "space": {
        const g = o.createRadialGradient(W * 0.7, H * 0.3, 10, W * 0.5, H * 0.5, W);
        g.addColorStop(0, "#2a1b5c"); g.addColorStop(0.5, "#0c0b2a"); g.addColorStop(1, "#02020a"); o.fillStyle = g; o.fillRect(0, 0, W, H);
        for (const [x, y, r, ph] of this.stars) { o.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + ph); o.fillStyle = "#fff"; o.beginPath(); o.arc(((x + t * 0.004 * r) % 1) * W, y * H, r, 0, 7); o.fill(); }
        o.globalAlpha = 1; break;
      }
      case "aurora": {
        o.fillStyle = "#040a1a"; o.fillRect(0, 0, W, H);
        o.globalCompositeOperation = "lighter";
        [["#19ffa3", 0], ["#3a7bff", 2], ["#c23bff", 4]].forEach(([c, ph]) => {
          const y = H * (0.3 + 0.12 * Math.sin(t * 0.5 + ph)), g = o.createLinearGradient(0, y - H * 0.25, 0, y + H * 0.25);
          g.addColorStop(0, "transparent"); g.addColorStop(0.5, c + "88"); g.addColorStop(1, "transparent"); o.fillStyle = g;
          o.beginPath(); o.moveTo(0, y); for (let x = 0; x <= W; x += W / 12) o.lineTo(x, y + Math.sin(x / W * 6 + t + ph) * H * 0.08); o.lineTo(W, H); o.lineTo(0, H); o.fill();
        });
        o.globalCompositeOperation = "source-over"; break;
      }
      case "neon": {
        const g = o.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#12002b"); g.addColorStop(1, "#3b0a5a"); o.fillStyle = g; o.fillRect(0, 0, W, H);
        for (let i = 0; i < 14; i++) { const bw = W / 14, bh = H * (0.25 + 0.45 * ((i * 7919) % 13) / 13); o.fillStyle = "#0b0016"; o.fillRect(i * bw, H - bh, bw - 3, bh);
          for (let y = H - bh + 8; y < H - 6; y += 14) for (let x = i * bw + 5; x < (i + 1) * bw - 8; x += 10) if (((x * 31 + y * 17 + i) % 7) < 2) { o.fillStyle = (x + y) % 3 ? "#ff3df0aa" : "#3df9ffaa"; o.fillRect(x, y, 4, 6); } }
        o.strokeStyle = `rgba(255,61,240,${0.55 + 0.3 * Math.sin(t * 3)})`; o.lineWidth = 3; o.beginPath(); o.moveTo(0, H * 0.82); o.lineTo(W, H * 0.82); o.stroke(); break;
      }
      case "sunset": {
        const g = o.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#2b1055"); g.addColorStop(0.55, "#d53a9d"); g.addColorStop(0.8, "#ff9a3c"); g.addColorStop(1, "#ffd36e"); o.fillStyle = g; o.fillRect(0, 0, W, H);
        o.fillStyle = "#ffe9a8"; o.beginPath(); o.arc(W * 0.5, H * (0.78 + 0.01 * Math.sin(t)), H * 0.16, 0, 7); o.fill();
        o.fillStyle = "#2b105588"; for (let y = H * 0.7; y < H * 0.95; y += 12) o.fillRect(0, y, W, 4); break;
      }
      case "matrix": {
        o.fillStyle = "#000"; o.fillRect(0, 0, W, H); o.font = "15px monospace"; o.fillStyle = "#19ff5a";
        this.drops.forEach((y, i) => { for (let k = 0; k < 12; k++) { o.globalAlpha = 1 - k / 12; o.fillText(String.fromCharCode(0x30a0 + ((i * 13 + k * 7 + Math.floor(t * 8)) % 90)), i * 16, (y - k * 16 + H) % H); } this.drops[i] = (y + 4 + (i % 5)) % H; });
        o.globalAlpha = 1; break;
      }
      case "fogpark": {
        if (!this.parkC || this.parkC.width !== W) this.parkC = fogPark(W, H);
        o.drawImage(this.parkC, 0, 0);
        o.globalCompositeOperation = "screen"; // плывущий туман
        for (let i = 0; i < 3; i++) { const x = ((t * (8 + i * 5) + i * W * 0.4) % (W * 1.6)) - W * 0.3, y = H * (0.55 + i * 0.12), g = o.createRadialGradient(x, y, 0, x, y, W * 0.45);
          g.addColorStop(0, "rgba(150,165,160,0.22)"); g.addColorStop(1, "rgba(150,165,160,0)"); o.fillStyle = g; o.fillRect(0, 0, W, H); }
        o.globalCompositeOperation = "source-over"; break;
      }
      case "black": o.fillStyle = "#000"; o.fillRect(0, 0, W, H); break;
      case "none": o.drawImage(this.video, 0, 0, W, H); break;
      default: heavyBlur(2); this.grain(0.04); // blur
    }
  }
  grain(a) { const { o, W, H } = this; o.fillStyle = `rgba(128,128,128,${a})`; for (let i = 0; i < 300; i++) o.fillRect(Math.random() * W, Math.random() * H, 2, 2); }

  // ---------- человек + эффект ----------
  drawPerson(t) {
    const { p, W, H } = this;
    p.globalCompositeOperation = "source-over"; p.clearRect(0, 0, W, H);
    if (this.effect === "retro") { p.imageSmoothingEnabled = false; this.mi.drawImage(this.video, 0, 0, this.mid.width, this.mid.height); p.drawImage(this.mid, 0, 0, W, H); p.imageSmoothingEnabled = true; }
    else p.drawImage(this.video, 0, 0, W, H);
    const tint = (color, op, alpha = 1) => { p.globalCompositeOperation = op; p.globalAlpha = alpha; p.fillStyle = color; p.fillRect(0, 0, W, H); p.globalAlpha = 1; };
    switch (this.effect) {
      case "holo": tint("#3df9ff", "color"); tint("#0af", "overlay", 0.35); p.globalCompositeOperation = "source-over"; p.fillStyle = "rgba(0,20,40,0.35)"; for (let y = (t * 40) % 4; y < H; y += 4) p.fillRect(0, y, W, 1.5); break;
      case "noir": tint("#888", "saturation"); tint("#000", "soft-light", 0.4); break;
      case "night": tint("#3cff5a", "color"); tint("#1a3", "screen", 0.25); break;
      case "thermal": tint("#ff3c00", "color"); tint("#ffd000", "overlay", 0.5); break;
      case "vapor": tint("#ff6ad5", "color", 0.6); tint("#36f1ff", "screen", 0.18); break;
    }
    // вырезаю человека по маске (мягкие края)
    p.globalCompositeOperation = "destination-in"; p.imageSmoothingEnabled = true; p.drawImage(this.maskC, 0, 0, W, H);
    p.globalCompositeOperation = "source-over";
  }

  // ---------- лицо: где глаза, нос, рот (для масок) ----------
  trackFace() {
    if (!this.fd || (this.mask === "none" && this.effect !== "hood")) return;
    this.ff = (this.ff || 0) + 1; if (this.ff % 2) return; // через кадр — хватает, движение сглаживаю
    let ts = performance.now(); if (ts <= this.lastTs) ts = this.lastTs + 1; this.lastTs = ts;
    let r; try { r = this.fd.detectForVideo(this.small, ts); } catch { return; }
    const d = r?.detections?.[0];
    if (!d) { if (this.face) this.face.miss = (this.face.miss || 0) + 1; if (this.face?.miss > 8) this.face = null; return; }
    const kx = this.W / this.small.width, ky = this.H / this.small.height, b = d.boundingBox, kp = d.keypoints || [];
    const P = (i) => kp[i] ? [kp[i].x * this.W, kp[i].y * this.H] : null;
    const nf = { x: b.originX * kx, y: b.originY * ky, w: b.width * kx, h: b.height * ky, re: P(0), le: P(1), nose: P(2), mouth: P(3), miss: 0 };
    if (!nf.re || !nf.le) { nf.re = [nf.x + nf.w * 0.3, nf.y + nf.h * 0.38]; nf.le = [nf.x + nf.w * 0.7, nf.y + nf.h * 0.38]; }
    const f = this.face, k = 0.45; // плавно, без дрожания
    if (f) for (const key of ["x", "y", "w", "h"]) nf[key] = f[key] + (nf[key] - f[key]) * k;
    if (f) for (const key of ["re", "le", "nose", "mouth"]) if (f[key] && nf[key]) nf[key] = [f[key][0] + (nf[key][0] - f[key][0]) * k, f[key][1] + (nf[key][1] - f[key][1]) * k];
    this.face = nf;
  }
  drawMask(t) {
    const f = this.face, o = this.o; if (!f || this.mask === "none") return;
    const [rx, ry] = f.re, [lx, ly] = f.le, ang = Math.atan2(ly - ry, lx - rx), eyeD = Math.hypot(lx - rx, ly - ry) || f.w * 0.4;
    const cx = (rx + lx) / 2, cy = (ry + ly) / 2, u = eyeD; // единица масштаба — расстояние между глазами
    o.save(); o.translate(cx, cy); o.rotate(ang);
    const rr = (x, y, w, h, r) => { o.beginPath(); o.roundRect ? o.roundRect(x, y, w, h, r) : o.rect(x, y, w, h); };
    switch (this.mask) {
      case "glasses": {
        const g = o.createLinearGradient(0, -u * 0.3, 0, u * 0.3); g.addColorStop(0, "#222"); g.addColorStop(1, "#000");
        o.fillStyle = g; o.strokeStyle = "#111"; o.lineWidth = u * 0.06;
        for (const sx of [-0.5, 0.5]) { rr(sx * u - u * 0.42, -u * 0.27, u * 0.84, u * 0.52, u * 0.2); o.fill(); o.stroke(); }
        o.beginPath(); o.moveTo(-u * 0.08, -u * 0.12); o.quadraticCurveTo(0, -u * 0.2, u * 0.08, -u * 0.12); o.stroke();
        o.fillStyle = "rgba(255,255,255,.35)"; for (const sx of [-0.5, 0.5]) { o.beginPath(); o.ellipse(sx * u - u * 0.18, -u * 0.12, u * 0.12, u * 0.05, -0.4, 0, 7); o.fill(); }
        break;
      }
      case "cyber": {
        o.shadowColor = "#00f6ff"; o.shadowBlur = u * 0.4; o.fillStyle = "rgba(0,240,255,.75)";
        rr(-u * 1.05, -u * 0.18, u * 2.1, u * 0.34, u * 0.17); o.fill();
        const sx = Math.sin(t * 3) * u * 0.85; o.fillStyle = "#fff"; o.shadowColor = "#f0f"; o.beginPath(); o.arc(sx, 0, u * 0.09, 0, 7); o.fill();
        break;
      }
      case "crown": {
        const top = -(f.h * 0.6), w = u * 1.6, h = u * 0.75;
        const g = o.createLinearGradient(0, top - h, 0, top); g.addColorStop(0, "#fff3a0"); g.addColorStop(0.5, "#ffc400"); g.addColorStop(1, "#c88a00");
        o.fillStyle = g; o.strokeStyle = "#8a5a00"; o.lineWidth = u * 0.04;
        o.beginPath(); o.moveTo(-w / 2, top); o.lineTo(-w / 2, top - h * 0.55); o.lineTo(-w / 4, top - h * 0.25); o.lineTo(0, top - h); o.lineTo(w / 4, top - h * 0.25); o.lineTo(w / 2, top - h * 0.55); o.lineTo(w / 2, top); o.closePath(); o.fill(); o.stroke();
        [["#e5484d", -w / 3], ["#3b82f6", 0], ["#22c55e", w / 3]].forEach(([c, x]) => { o.fillStyle = c; o.beginPath(); o.arc(x, top - h * 0.18, u * 0.08, 0, 7); o.fill(); });
        o.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(t * 4)})`; o.beginPath(); o.arc(0, top - h, u * 0.06, 0, 7); o.fill();
        break;
      }
      case "cat": case "devil": {
        const top = -(f.h * 0.62), devil = this.mask === "devil";
        for (const s of [-1, 1]) {
          o.fillStyle = devil ? "#d01f2a" : "#3a2a22"; o.beginPath();
          if (devil) { o.moveTo(s * u * 0.45, top); o.quadraticCurveTo(s * u * 0.95, top - u * 0.35, s * u * 0.75, top - u * 0.85); o.quadraticCurveTo(s * u * 0.7, top - u * 0.35, s * u * 0.2, top); }
          else { o.moveTo(s * u * 0.25, top); o.lineTo(s * u * 0.7, top - u * 0.85); o.lineTo(s * u * 1.0, top + u * 0.05); }
          o.closePath(); o.fill();
          if (!devil) { o.fillStyle = "#ff9fb4"; o.beginPath(); o.moveTo(s * u * 0.4, top - u * 0.05); o.lineTo(s * u * 0.68, top - u * 0.6); o.lineTo(s * u * 0.85, top - u * 0.02); o.closePath(); o.fill(); }
        }
        if (!devil && f.nose) { // усы
          o.strokeStyle = "rgba(40,30,30,.85)"; o.lineWidth = u * 0.035; const ny = u * 0.62;
          for (const s of [-1, 1]) for (const k of [-0.12, 0, 0.12]) { o.beginPath(); o.moveTo(s * u * 0.25, ny); o.lineTo(s * u * 0.95, ny + k * u * 1.5); o.stroke(); }
          o.fillStyle = "#ff7aa0"; o.beginPath(); o.ellipse(0, u * 0.5, u * 0.11, u * 0.08, 0, 0, 7); o.fill();
        }
        break;
      }
      case "halo": {
        const top = -(f.h * 0.85); o.strokeStyle = "#ffe066"; o.shadowColor = "#fff6b0"; o.shadowBlur = u * 0.5; o.lineWidth = u * 0.12;
        o.beginPath(); o.ellipse(0, top + Math.sin(t * 2) * u * 0.05, u * 0.75, u * 0.2, 0, 0, 7); o.stroke(); break;
      }
      case "incognito": case "pixel": break;
    }
    o.restore();
    if (this.mask === "pixel" || this.mask === "incognito") {
      // лицо закрыто полностью — даже по лицу не узнать
      const x = Math.max(0, f.x - f.w * 0.12), y = Math.max(0, f.y - f.h * 0.35), w = Math.min(this.W - x, f.w * 1.24), h = Math.min(this.H - y, f.h * 1.5);
      if (this.mask === "pixel") {
        const n = 9; this.ti.drawImage(this.video, x, y, w, h, 0, 0, n, Math.round(n * h / w));
        o.imageSmoothingEnabled = false; o.drawImage(this.tiny, 0, 0, n, Math.round(n * h / w), x, y, w, h); o.imageSmoothingEnabled = true;
      } else {
        o.save(); o.translate(x + w / 2, y + h * 0.55); o.rotate(ang);
        const g = o.createRadialGradient(-w * 0.12, -h * 0.15, w * 0.05, 0, 0, w * 0.6); g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#cfd6e4");
        o.fillStyle = g; o.beginPath(); o.ellipse(0, 0, w * 0.5, h * 0.52, 0, 0, 7); o.fill();
        o.fillStyle = "#1b1b24"; for (const s of [-1, 1]) { o.beginPath(); o.ellipse(s * w * 0.18, -h * 0.1, w * 0.11, h * 0.05, s * 0.25, 0, 7); o.fill(); }
        o.strokeStyle = "#1b1b24"; o.lineWidth = w * 0.025; o.beginPath(); o.arc(0, h * 0.12, w * 0.14, 0.2, Math.PI - 0.2); o.stroke();
        o.strokeStyle = `hsl(${(t * 50) % 360} 90% 60%)`; o.lineWidth = w * 0.02; o.beginPath(); o.moveTo(-w * 0.3, h * 0.3); o.lineTo(w * 0.3, h * 0.3); o.stroke();
        o.restore();
      }
    }
  }

  // ---------- фигура: чтобы по телосложению узнать было нельзя ----------
  // маска человека «раздувается» (руки/ноги/плечи сливаются) и сглаживается; для «капсулы» берётся только общий прямоугольник
  bodyMask() {
    const w = this.small.width, h = this.small.height, src = this.maskData.data, n = w * h;
    const a = this.ba || (this.ba = new Float32Array(n)), b = this.bb || (this.bb = new Float32Array(n));
    for (let i = 0; i < n; i++) a[i] = src[i * 4 + 3] / 255;
    const r = Math.max(4, Math.round(w * 0.06));
    // расширение (максимум по окну) — сначала по строкам, потом по столбцам
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, x - r), e = Math.min(w - 1, x + r); k <= e; k++) { const v = a[y * w + k]; if (v > m) m = v; } b[y * w + x] = m; }
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { let m = 0; for (let k = Math.max(0, y - r), e = Math.min(h - 1, y + r); k <= e; k++) { const v = b[k * w + x]; if (v > m) m = v; } a[y * w + x] = m; }
    // размытие края (два прохода коробкой) — получается «облако», а не контур тела
    const rb = Math.max(2, Math.round(r / 2));
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < h; y++) { let acc = 0; for (let k = -rb; k <= rb; k++) acc += a[y * w + Math.min(w - 1, Math.max(0, k))]; for (let x = 0; x < w; x++) { b[y * w + x] = acc / (2 * rb + 1); acc += a[y * w + Math.min(w - 1, x + rb + 1)] - a[y * w + Math.max(0, x - rb)]; } }
      for (let x = 0; x < w; x++) { let acc = 0; for (let k = -rb; k <= rb; k++) acc += b[Math.min(h - 1, Math.max(0, k)) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = acc / (2 * rb + 1); acc += b[Math.min(h - 1, y + rb + 1) * w + x] - b[Math.max(0, y - rb) * w + x]; } }
    }
    // рамка вокруг человека (для капсулы), сглаженная по времени — не дёргается и не выдаёт пропорции резкими скачками
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x] > 0.35) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 >= 0) {
      const nb = { x: x0 / w, y: y0 / h, w: (x1 - x0 + 1) / w, h: (y1 - y0 + 1) / h }, ob = this.bodyBox, k = 0.25;
      this.bodyBox = ob ? { x: ob.x + (nb.x - ob.x) * k, y: ob.y + (nb.y - ob.y) * k, w: ob.w + (nb.w - ob.w) * k, h: ob.h + (nb.h - ob.h) * k } : nb;
    }
    if (!this.blobC) { this.blobC = Object.assign(document.createElement("canvas"), { width: w, height: h }); this.bl = this.blobC.getContext("2d"); this.blobData = this.bl.createImageData(w, h); }
    const d = this.blobData.data;
    for (let i = 0; i < n; i++) { const v = Math.min(1, a[i] * 2.2); /* край облака заходит за край тела — тело не просвечивает */ d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = v * 255; }
    this.bl.putImageData(this.blobData, 0, 0);
  }
  drawBody(t) {
    const { o, W, H } = this;
    if (this.effect === "shape") {
      const b = this.bodyBox; if (!b) return;
      // капсула шире и выше человека, ширина не меньше 45% кадра — полноту/плечи/рост не прочитать
      const cw = Math.max(W * 0.45, b.w * W * 1.25), chh = Math.max(H * 0.6, b.h * H * 1.15);
      const cx = (b.x + b.w / 2) * W, top = Math.max(-H * 0.05, b.y * H - H * 0.06), x = cx - cw / 2, y = top;
      this.ti.drawImage(this.video, 0, 0, this.tiny.width, this.tiny.height); // очень мелкая копия кадра = сильное размытие
      o.save(); o.beginPath(); o.roundRect ? o.roundRect(x, y, cw, chh + H * 0.2, Math.min(cw, chh) * 0.45) : o.rect(x, y, cw, chh + H * 0.2); o.clip();
      o.imageSmoothingEnabled = true; o.imageSmoothingQuality = "high"; o.drawImage(this.tiny, 0, 0, W, H);
      const g = o.createLinearGradient(0, y, 0, y + chh); g.addColorStop(0, "rgba(225,235,250,0.82)"); g.addColorStop(1, "rgba(190,205,230,0.88)");
      o.fillStyle = g; o.fillRect(x, y, cw, chh + H * 0.2);
      o.fillStyle = "rgba(70,90,120,0.55)"; o.font = `${Math.round(Math.min(cw, chh) * 0.22)}px sans-serif`; o.textAlign = "center"; o.textBaseline = "middle";
      o.fillText("🫥", cx, y + chh * 0.42 + Math.sin(t * 1.5) * H * 0.008);
      o.restore(); this.grain(0.05); return;
    }
    if (this.effect === "hood") { this.drawHood(t); return; }
    // призрак: раздутый мягкий силуэт, залитый переливом цвета — ни лица, ни одежды, ни контура тела
    const p = this.p; p.globalCompositeOperation = "source-over"; p.clearRect(0, 0, W, H);
    const g = p.createLinearGradient(0, 0, W, H), hu = (t * 25) % 360;
    g.addColorStop(0, `hsla(${hu},80%,70%,0.95)`); g.addColorStop(1, `hsla(${(hu + 80) % 360},80%,60%,0.95)`);
    p.fillStyle = g; p.fillRect(0, 0, W, H);
    p.globalCompositeOperation = "destination-in"; p.imageSmoothingEnabled = true; p.drawImage(this.blobC, 0, 0, W, H);
    p.globalCompositeOperation = "source-over";
    o.save(); o.shadowColor = `hsl(${hu} 100% 70%)`; o.shadowBlur = 30; o.drawImage(this.person, 0, 0); o.restore();
  }

  /* 🧥 тень в капюшоне: тёмное пальто с капюшоном вместо фигуры, вместо лица — темнота; по краю — свет тумана */
  drawHood(t) {
    const { o, W, H } = this, p = this.p, b = this.bodyBox; if (!b) return;
    // голова: по лицу (если нашлось), иначе — верх фигуры
    const f = this.face; let hx, hy, hw;
    if (f) { hx = f.x + f.w / 2; hy = f.y + f.h * 0.45; hw = f.w; } else { hx = (b.x + b.w / 2) * W; hw = Math.min(b.w * W * 0.42, W * 0.22); hy = b.y * H + hw * 0.75; }
    const sm = this.hd || (this.hd = { x: hx, y: hy, w: hw }), k = 0.3; sm.x += (hx - sm.x) * k; sm.y += (hy - sm.y) * k; sm.w += (hw - sm.w) * k; hx = sm.x; hy = sm.y; hw = sm.w;
    // 1) пальто: раздутая фигура, почти чёрная, со слабыми складками ткани из самого кадра
    p.globalCompositeOperation = "source-over"; p.clearRect(0, 0, W, H);
    p.filter = "grayscale(1) contrast(1.4) brightness(0.32) blur(2px)"; p.drawImage(this.video, 0, 0, W, H); p.filter = "none";
    p.globalCompositeOperation = "multiply"; p.fillStyle = "#3a3d40"; p.fillRect(0, 0, W, H);
    if (p.filter === undefined || p.filter === "none" && !this.fOK) { this.fOK = p.filter !== undefined; p.fillStyle = "#5a5a5a"; p.fillRect(0, 0, W, H); } /* старый iPad без фильтров — ещё темнее */
    p.globalCompositeOperation = "destination-in"; p.imageSmoothingEnabled = true; p.drawImage(this.blobC, 0, 0, W, H);
    // 2) капюшон над головой — шире и выше головы, мягкая складка
    p.globalCompositeOperation = "source-over";
    const w2 = hw * 0.82, top = hy - hw * 1.02, sx = Math.max(hw * 1.25, b.w * W * 0.48), sy = hy + hw * 1.55, hood = new Path2D();
    hood.moveTo(hx - sx, sy); hood.bezierCurveTo(hx - sx * 0.8, hy + hw * 0.75, hx - w2 * 1.1, hy + hw * 0.45, hx - w2 * 1.02, hy - hw * 0.1); // плечо → бок капюшона
    hood.bezierCurveTo(hx - w2 * 0.98, top + hw * 0.25, hx - w2 * 0.45, top, hx + w2 * 0.05, top + hw * 0.02); // макушка, чуть смещённый «клюв»
    hood.bezierCurveTo(hx + w2 * 0.55, top + hw * 0.02, hx + w2 * 1.0, top + hw * 0.3, hx + w2 * 1.02, hy - hw * 0.1);
    hood.bezierCurveTo(hx + w2 * 1.1, hy + hw * 0.45, hx + sx * 0.8, hy + hw * 0.75, hx + sx, sy); hood.lineTo(hx + sx, sy + hw); hood.lineTo(hx - sx, sy + hw); hood.closePath();
    const hg = p.createLinearGradient(hx - w2, top, hx + w2, sy); hg.addColorStop(0, "#202225"); hg.addColorStop(0.45, "#0f1011"); hg.addColorStop(1, "#070707");
    p.fillStyle = hg; p.fill(hood);
    p.strokeStyle = "rgba(255,255,255,0.045)"; p.lineWidth = hw * 0.035; p.beginPath(); p.moveTo(hx - w2 * 0.1, top + hw * 0.12); p.quadraticCurveTo(hx - w2 * 0.6, hy - hw * 0.35, hx - w2 * 0.72, hy + hw * 0.55); p.stroke(); /* складка ткани */
    // 3) вместо лица — пустота: чёрный овал с мягкой тенью по краю
    const fg = p.createRadialGradient(hx, hy + hw * 0.08, hw * 0.1, hx, hy + hw * 0.08, hw * 0.72); fg.addColorStop(0, "#000"); fg.addColorStop(0.75, "#020202"); fg.addColorStop(1, "rgba(10,10,10,0)");
    p.fillStyle = fg; p.beginPath(); p.ellipse(hx, hy + hw * 0.12, hw * 0.55, hw * 0.74, 0, 0, 7); p.fill();
    // 4) свет тумана по контуру — как на обложке
    o.save(); o.shadowColor = "rgba(190,205,200,0.55)"; o.shadowBlur = Math.max(14, W * 0.025); o.drawImage(this.person, 0, 0); o.restore();
    o.drawImage(this.person, 0, 0);
    this.grain(0.04);
  }

  frame() {
    if (!this.video || this.video.readyState < 2) return;
    const t = (performance.now() - this.t0) / 1000, { o, W, H } = this;
    const hasPerson = this.updateMask();
    o.globalCompositeOperation = "source-over"; o.globalAlpha = 1; o.filter = "none";
    this.trackFace();
    if (this.bg === "none" && this.effect === "none") { o.drawImage(this.video, 0, 0, W, H); this.drawMask(t); return; }
    if (BODY.has(this.effect)) {
      // фигура должна быть скрыта всегда: человека не видно (ИИ ещё грузится) — уходит только сильно размытый кадр
      if (!hasPerson) {
        this.ti.drawImage(this.video, 0, 0, this.tiny.width, this.tiny.height); o.imageSmoothingEnabled = true; o.drawImage(this.tiny, 0, 0, W, H);
        o.fillStyle = "rgba(0,0,0,0.35)"; o.fillRect(0, 0, W, H); o.fillStyle = "#fff"; o.font = `${Math.round(H / 18)}px sans-serif`; o.textAlign = "center";
        o.fillText(this.failed ? "🫥 Фигура скрыта" : this.ready ? "🫥 Подвинься в кадр" : "🫥 Включаю защиту фигуры…", W / 2, H / 2); return;
      }
      this.drawBackground(t); this.bf = (this.bf || 0) + 1; if (!this.blobC || this.bf % 2) this.bodyMask(); this.drawBody(t); return; // маску фигуры пересчитываю через кадр — iPad не тормозит
    }
    if (!hasPerson) {
      // ИИ ещё не готов или человека не видно — ничего лишнего не показываю
      this.drawBackground(t);
      if (this.bg === "none") return;
      o.fillStyle = "rgba(0,0,0,0.35)"; o.fillRect(0, 0, W, H);
      o.fillStyle = "#fff"; o.font = `${Math.round(H / 18)}px sans-serif`; o.textAlign = "center";
      o.fillText(this.failed ? "🔒 Фон скрыт" : this.ready ? "🔒 Подвинься в кадр" : "🔒 Включаю защиту фона…", W / 2, H / 2);
      return;
    }
    this.drawBackground(t);
    this.drawPerson(t);
    if (this.effect === "glow") { o.save(); o.shadowColor = `hsl(${(t * 60) % 360} 100% 60%)`; o.shadowBlur = 28; o.drawImage(this.person, 0, 0); o.restore(); }
    o.drawImage(this.person, 0, 0);
    if (this.effect === "holo" && Math.random() < 0.06) { o.globalAlpha = 0.5; o.drawImage(this.person, (Math.random() - 0.5) * 14, 0); o.globalAlpha = 1; }
    this.drawMask(t);
  }
}

/* фон «Туманный парк»: деревья, фонари, аллея — рисуется один раз */
function fogPark(W, H) {
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = c.getContext("2d");
  let sd = 7; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const sky = x.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#9aa6a3"); sky.addColorStop(0.5, "#6c7774"); sky.addColorStop(1, "#2c3330"); x.fillStyle = sky; x.fillRect(0, 0, W, H);
  // аллея
  x.fillStyle = "#4a4a40"; x.beginPath(); x.moveTo(W * 0.42, H * 0.55); x.lineTo(W * 0.58, H * 0.55); x.lineTo(W * 0.95, H); x.lineTo(W * 0.05, H); x.fill();
  x.strokeStyle = "rgba(0,0,0,0.18)"; x.lineWidth = 1; for (let i = 0; i < 26; i++) { const y = H * 0.55 + (H * 0.45) * (i / 26) ** 1.6; x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
  // деревья: дальние светлее (туман), ближние темнее
  for (const [n, dark, sc] of [[18, 0.45, 0.5], [12, 0.7, 0.8], [7, 0.92, 1.2]]) for (let i = 0; i < n; i++) {
    const tx = r() * W, side = Math.abs(tx - W / 2) < W * 0.12 ? (tx < W / 2 ? -W * 0.15 : W * 0.15) : 0, bx = tx + side, h = H * (0.5 + r() * 0.5) * sc, w = W * 0.012 * sc;
    x.strokeStyle = x.fillStyle = `rgba(20,24,22,${dark})`; x.lineCap = "round";
    const branch = (px, py, len, ang, wd, d) => { if (d > 5 || len < 3) return; const ex = px + Math.cos(ang) * len, ey = py + Math.sin(ang) * len; x.lineWidth = wd; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
      branch(ex, ey, len * 0.72, ang - 0.35 - r() * 0.3, wd * 0.65, d + 1); branch(ex, ey, len * 0.72, ang + 0.35 + r() * 0.3, wd * 0.65, d + 1); };
    branch(bx, H * 0.6 + h * 0.4, h * 0.45, -Math.PI / 2 + (r() - 0.5) * 0.15, w * 2, 0);
  }
  // фонари
  for (const [lx, ly, s] of [[0.32, 0.36, 1], [0.44, 0.47, 0.5], [0.62, 0.48, 0.45]]) {
    x.fillStyle = "rgba(15,15,15,0.85)"; x.fillRect(W * lx - 2 * s, H * ly, 4 * s, H * (0.9 - ly) * s + 20);
    const g = x.createRadialGradient(W * lx, H * ly, 0, W * lx, H * ly, W * 0.08 * s); g.addColorStop(0, "rgba(255,220,150,0.95)"); g.addColorStop(0.2, "rgba(255,200,120,0.35)"); g.addColorStop(1, "rgba(255,200,120,0)");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  }
  // общая дымка
  const fog = x.createLinearGradient(0, H * 0.3, 0, H); fog.addColorStop(0, "rgba(160,170,168,0.35)"); fog.addColorStop(0.5, "rgba(140,150,148,0.18)"); fog.addColorStop(1, "rgba(20,24,22,0.35)"); x.fillStyle = fog; x.fillRect(0, 0, W, H);
  return c;
}
