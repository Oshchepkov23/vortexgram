// VortexGram — «Расслабиться»: бинауральные ритмы, изохронные тоны, мягкий фильтр.
// Всё генерируется прямо в браузере через Web Audio API — никаких файлов и сервера.

const MODES = {
  // --- 1. только наушники: бинауральные ритмы (разная частота в левом и правом ухе) ---
  alpha: { group: "bin", icon: "🌊", name: "Альфа 10 Гц", hint: "стресс, тревога", L: 200, R: 210, bg: "pink", amb: 432, color: ["#38bdf8", "#6366f1"] },
  theta: { group: "bin", icon: "🌙", name: "Тета 6 Гц", hint: "сильное напряжение", L: 150, R: 156, bg: "brown", amb: 528, color: ["#a78bfa", "#7c3aed"] },
  delta: { group: "bin", icon: "😴", name: "Дельта 2 Гц", hint: "сон", L: 100, R: 102, bg: "brown", amb: 0, color: ["#1e3a8a", "#0f172a"] },
  // --- 2. динамик и наушники: изохронные тоны и мягкий фильтр ---
  isoA: { group: "iso", icon: "💧", name: "Изохронный Альфа 10 Гц", hint: "стресс, тревога", tone: 432, lfo: 10, bg: "pinkband", color: ["#22d3ee", "#0ea5e9"] },
  isoT: { group: "iso", icon: "🌫", name: "Изохронный Тета 6 Гц", hint: "сильное напряжение", tone: 432, lfo: 6, bg: "amb528", color: ["#c084fc", "#6d28d9"] },
  soft: { group: "iso", icon: "🎼", name: "Мягкая мелодия 432 Гц", hint: "фильтр 250–2000 Гц, акцент 800–1200 Гц", melody: true, color: ["#34d399", "#0d9488"] },
};

const FADE = 4; // плавный старт и стоп, сек
const MIX = { tone: 0.25, bg: 0.75 }; // баланс громкости

function noiseBuffer(ctx, kind, sec = 8) {
  const n = ctx.sampleRate * sec, buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    if (kind === "pink") { // розовый шум (Пол Келлет)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      }
    } else { // коричневый шум
      let last = 0;
      for (let i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    }
    // мягкая склейка конца с началом — без щелчка на повторе
    const f = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < f; i++) { const k = i / f; d[n - f + i] = d[n - f + i] * (1 - k) + d[i] * k; }
  }
  return buf;
}

// эмбиент: тихий «пэд» на основной частоте, квинте и октаве, с медленным дыханием
function ambient(ctx, out, f0) {
  const nodes = [], g = ctx.createGain(); g.gain.value = 0.22;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400;
  g.connect(lp).connect(out);
  [[f0 / 2, 0.5, "sine"], [f0, 0.35, "sine"], [f0 * 1.5, 0.18, "triangle"], [f0 * 2, 0.1, "sine"]].forEach(([f, a, t], i) => {
    const o = ctx.createOscillator(); o.type = t; o.frequency.value = f; o.detune.value = (i - 1.5) * 3;
    const v = ctx.createGain(); v.gain.value = a;
    const l = ctx.createOscillator(); l.frequency.value = 0.05 + i * 0.03; const la = ctx.createGain(); la.gain.value = a * 0.35;
    l.connect(la).connect(v.gain); o.connect(v).connect(g); o.start(); l.start(); nodes.push(o, l);
  });
  return nodes;
}

// мягкая мелодия в строе A=432: пентатоника, «колокольчики», случайная плавная прогулка по нотам
function melody(ctx, out) {
  const A = 432, scale = [-9, -7, -5, -2, 0, 3, 5, 7, 10, 12].map((s) => A * 2 ** (s / 12) / 2);
  let idx = 4, stop = false, t = ctx.currentTime + 0.3;
  const note = (f, when, len, vol) => {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o2.type = "triangle"; o.frequency.value = f; o2.frequency.value = f * 2; o2.detune.value = 4;
    const g2 = ctx.createGain(); g2.gain.value = 0.18;
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vol, when + 0.08); g.gain.exponentialRampToValueAtTime(0.0008, when + len);
    o.connect(g); o2.connect(g2).connect(g); g.connect(out);
    o.start(when); o2.start(when); o.stop(when + len + 0.1); o2.stop(when + len + 0.1);
  };
  const tick = () => {
    if (stop) return;
    while (t < ctx.currentTime + 2) {
      idx = Math.max(0, Math.min(scale.length - 1, idx + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
      const len = [1.2, 1.8, 2.4][Math.floor(Math.random() * 3)];
      note(scale[idx], t, len * 1.8, 0.32);
      if (Math.random() < 0.35) note(scale[Math.max(0, idx - 4)], t, len * 2.2, 0.18); // нижний голос
      t += len;
    }
    setTimeout(tick, 400);
  };
  tick();
  // тихий бурдон (основа) — чтобы мелодия не «висела в пустоте»
  const pad = ambient(ctx, out, A / 2);
  return { stop: () => { stop = true; pad.forEach((n) => { try { n.stop(); } catch {} }); } };
}

export class Relax {
  constructor() { this.ctx = null; this.nodes = []; this.mode = null; this.timer = null; }

  async start(key, volume = 0.6) {
    await this.stop(true);
    const m = MODES[key]; if (!m) return;
    const ctx = this.ctx || (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    if (ctx.state === "suspended") await ctx.resume();
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
    const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    const vol = ctx.createGain(); vol.gain.value = volume; vol.connect(master);
    const toneBus = ctx.createGain(); toneBus.gain.value = MIX.tone; toneBus.connect(vol);
    const bgBus = ctx.createGain(); bgBus.gain.value = MIX.bg; bgBus.connect(vol);
    const nodes = [];
    const noise = (kind, dest) => { const s = ctx.createBufferSource(); s.buffer = noiseBuffer(ctx, kind); s.loop = true; s.connect(dest); s.start(); nodes.push(s); };

    if (m.group === "bin") {
      const merger = ctx.createChannelMerger(2); merger.connect(toneBus);
      [[m.L, 0], [m.R, 1]].forEach(([f, ch]) => { const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = f; o.connect(merger, 0, ch); o.start(); nodes.push(o); });
      noise(m.bg, bgBus);
      if (m.amb) { const ag = ctx.createGain(); ag.gain.value = 0.45; ag.connect(bgBus); nodes.push(...ambient(ctx, ag, m.amb)); }
    } else if (m.melody) {
      // мягкий фильтр: срез ниже 250 и выше 2000 Гц, акцент 800–1200 Гц
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 250; hp.Q.value = 0.7;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2000; lp.Q.value = 0.7;
      const pk = ctx.createBiquadFilter(); pk.type = "peaking"; pk.frequency.value = 1000; pk.Q.value = 1.6; pk.gain.value = 7;
      const mg = ctx.createGain(); mg.gain.value = 1.4;
      mg.connect(hp).connect(pk).connect(lp).connect(vol);
      this.mel = melody(ctx, mg);
    } else { // изохронный тон: моно-синус с амплитудной модуляцией (глубина 60%)
      const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = m.tone;
      const am = ctx.createGain(); am.gain.value = 0.7; // 0.4…1.0 = глубина 60%
      const lfo = ctx.createOscillator(); lfo.type = "sine"; lfo.frequency.value = m.lfo;
      const depth = ctx.createGain(); depth.gain.value = 0.3; lfo.connect(depth).connect(am.gain);
      o.connect(am).connect(toneBus); o.start(); lfo.start(); nodes.push(o, lfo);
      if (m.bg === "pinkband") {
        const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 200;
        const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1500;
        const ng = ctx.createGain(); ng.gain.value = 1.6; hp.connect(lp).connect(ng).connect(bgBus);
        noise("pink", hp);
      } else { const ag = ctx.createGain(); ag.gain.value = 0.9; ag.connect(bgBus); nodes.push(...ambient(ctx, ag, 528)); }
    }
    const now = ctx.currentTime;
    master.gain.setValueAtTime(0, now); master.gain.linearRampToValueAtTime(1, now + FADE);
    Object.assign(this, { nodes, master, vol, mode: key, started: Date.now() });
  }

  setVolume(v) { if (this.vol && this.ctx) this.vol.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1); }

  async stop(quick = false) {
    clearTimeout(this.timer); this.timer = null;
    if (!this.master || !this.ctx) { this.mode = null; return; }
    const { master, nodes, mel, ctx } = this; const f = quick ? 0.3 : FADE;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0, ctx.currentTime + f);
    this.master = null; this.mode = null; this.mel = null;
    await new Promise((r) => setTimeout(r, f * 1000 + 50));
    nodes.forEach((n) => { try { n.stop(); } catch {} }); mel?.stop();
    try { master.disconnect(); } catch {}
  }

  sleepAfter(min, onEnd) { clearTimeout(this.timer); if (min > 0) this.timer = setTimeout(async () => { await this.stop(); onEnd?.(); }, min * 60000); }
}
export { MODES };
