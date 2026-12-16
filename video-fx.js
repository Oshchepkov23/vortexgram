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
};

let mpPromise = null;
async function loadSegmenter() {
  if (!mpPromise) mpPromise = (async () => {
    const mp = await import("./vendor/mp/vision_bundle.mjs");
    const files = await mp.FilesetResolver.forVisionTasks(new URL("./vendor/mp", import.meta.url).href);
    const make = (delegate) => mp.ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetPath: new URL("./vendor/mp/selfie_segmenter.tflite", import.meta.url).href, delegate },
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
    this.fps = opts.fps || 24;
    this.seg = null; this.ready = false; this.failed = false;
    this.t0 = performance.now(); this.lastTs = -1; this.personSeen = 0;
  }
  set(bg, effect) { if (bg) this.bg = bg; if (effect) this.effect = effect; }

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

  frame() {
    if (!this.video || this.video.readyState < 2) return;
    const t = (performance.now() - this.t0) / 1000, { o, W, H } = this;
    const hasPerson = this.updateMask();
    o.globalCompositeOperation = "source-over"; o.globalAlpha = 1; o.filter = "none";
    if (this.bg === "none" && this.effect === "none") { o.drawImage(this.video, 0, 0, W, H); return; }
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
  }
}
