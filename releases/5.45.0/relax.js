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
    try { if (navigator.audioSession?.type === "playback") navigator.audioSession.type = "auto"; } catch {}
  }

  sleepAfter(min, onEnd) { clearTimeout(this.timer); if (min > 0) this.timer = setTimeout(async () => { await this.stop(); onEnd?.(); }, min * 60000); }
}
export { MODES };

// ================= 🌙 Погружение в сон — 45 минут =================
// Ритм: 10→6 Гц (0–10 мин), 4.5 Гц (10–25), 4.5→1.5 Гц (25–40), затихание 300 сек (40–45), стоп.
// Микс: 50% коричневый шум · 30% эмбиент-дрон 432 Гц (пульсация 48 BPM) · 20% генератор.
// Три профиля звучат одновременно, слышен только выбранный — переключение кроссфейдом за 2 сек.
export const SLEEP_LEN = 45 * 60;
export const SLEEP_STAGES = [
  [0, 600, "Спуск 10 → 6 Гц"], [600, 1500, "Удержание 4.5 Гц"], [1500, 2400, "Спуск 4.5 → 1.5 Гц"], [2400, 2700, "Затихание"],
];
export const PROFILES = {
  premium: { name: "AirPods / флагманские наушники", icon: "🎧✨" },
  phones: { name: "Обычные наушники", icon: "🎧" },
  speaker: { name: "Динамик", icon: "🔊" },
};
export function beatAt(t) { // частота ритма в момент t (сек)
  if (t < 600) return 10 - 4 * (t / 600);
  if (t < 1500) return 4.5;
  if (t < 2400) return 4.5 - 3 * ((t - 1500) / 900);
  return 1.5;
}
// угадать, что сейчас подключено (по названию устройства; работает, если VortexGram уже разрешали микрофон)
export async function detectProfile() {
  try {
    const ds = await navigator.mediaDevices.enumerateDevices();
    const names = ds.filter((d) => d.kind === "audiooutput" || d.kind === "audioinput").map((d) => d.label).join(" | ");
    if (/airpods|beats|sony|wh-1000|wf-1000|bose|sennheiser|momentum/i.test(names)) return "premium";
    if (/headphone|headset|наушник|навушник|earpods|buds|bluetooth|usb-c|lightning|wired/i.test(names)) return "phones";
  } catch {}
  return "speaker";
}

export class SleepJourney {
  constructor() { this.ctx = null; this.on = false; }

  async start(profile, volume = 0.6) {
    const ctx = this.ctx || (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    if (ctx.state === "suspended") await ctx.resume();
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
    const T0 = ctx.currentTime + 0.1, END = T0 + SLEEP_LEN, nodes = [];
    const osc = (f, type = "sine") => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(T0); o.stop(END + 1); nodes.push(o); return o; };
    const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const filt = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    // расписание частоты ритма: для бинаурального (R = база + ритм) и для изохронного (LFO)
    const schedule = (param, base) => {
      param.setValueAtTime(base + 10, T0);
      param.linearRampToValueAtTime(base + 6, T0 + 600);
      param.linearRampToValueAtTime(base + 4.5, T0 + 615);
      param.setValueAtTime(base + 4.5, T0 + 1500);
      param.linearRampToValueAtTime(base + 1.5, T0 + 2400);
    };

    // общий выход: громкость → лимитер −3 dBFS → огибающая (fade-in 5 сек, fade-out 300 сек)
    const env = gain(0), vol = gain(volume);
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.15;
    // потолок −3 dBFS (0.708): запас по громкости + мягкий «кирпич», чтобы пики точно не превышали предел
    const pre = gain(0.75), ceil = ctx.createWaveShaper(), C = 0.708, N = 2048, cv = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = i / (N - 1) * 2 - 1; cv[i] = C * Math.tanh(x / C); }
    ceil.curve = cv; ceil.oversample = "2x";
    vol.connect(pre).connect(lim).connect(ceil).connect(env).connect(ctx.destination);
    env.gain.setValueAtTime(0, T0); env.gain.linearRampToValueAtTime(1, T0 + 5);
    env.gain.setValueAtTime(1, T0 + 2400); env.gain.linearRampToValueAtTime(0, T0 + 2700);

    // общие источники: коричневый шум и эмбиент-дрон 432 Гц с мягкой пульсацией 48 BPM (0.8 Гц)
    const noise = ctx.createBufferSource(); noise.buffer = noiseBuffer(ctx, "brown", 10); noise.loop = true; noise.start(T0); noise.stop(END + 1); nodes.push(noise);
    const drone = gain(1), pulse = gain(0.8);
    const lfo48 = osc(0.8); const lfoD = gain(0.2); lfo48.connect(lfoD).connect(pulse.gain); // 0.6…1.0 — дыхание без ударных
    drone.connect(pulse);
    [[216, 0.45, "sine"], [324, 0.25, "sine"], [432, 0.3, "triangle"], [648, 0.08, "sine"]].forEach(([f, a, t], i) => {
      const o = osc(f, t); o.detune.value = (i - 1.5) * 4; const g = gain(a); o.connect(g).connect(drone);
    });
    const droneLP = filt("lowpass", 1600); pulse.connect(droneLP);

    const buses = {};
    const bus = (k) => { const g = gain(k === profile ? 1 : 0); g.connect(vol); buses[k] = g; return g; };

    // ---- 1. AirPods / флагманские: бинаурал 80 Гц + субгармоника 40 Гц (−12 dB), HRTF-сцена ±45°, шум LPF 350
    { const out = bus("premium");
      const n = filt("lowpass", 350); const ng = gain(0.5 * 2.2); noise.connect(n).connect(ng).connect(out);
      [-45, 45].forEach((az) => { const p = ctx.createPanner(); p.panningModel = "HRTF"; p.distanceModel = "inverse"; p.refDistance = 1;
        const r = az * Math.PI / 180; p.positionX.value = Math.sin(r); p.positionZ.value = -Math.cos(r); p.positionY.value = 0;
        const g = gain(0.3 * 0.75); droneLP.connect(g).connect(p).connect(out); });
      const m = ctx.createChannelMerger(2), gen = gain(0.2); m.connect(gen).connect(out);
      osc(80).connect(m, 0, 0); const R = osc(80); schedule(R.frequency, 80); R.connect(m, 0, 1);
      const sub = osc(40), sg = gain(0.2 * 0.25); sub.connect(sg).connect(out); } // −12 dB

    // ---- 2. обычные наушники: бинаурал 110 Гц + субгармоника 55 Гц (−15 dB), автопанорама мелодии 12 сек, шум LPF 400
    { const out = bus("phones");
      const n = filt("lowpass", 400); const ng = gain(0.5 * 2.2); noise.connect(n).connect(ng).connect(out);
      const pan = ctx.createStereoPanner(); const pl = osc(1 / 12); const pd = gain(0.7); pl.connect(pd).connect(pan.pan);
      const g = gain(0.3 * 1.1); droneLP.connect(g).connect(pan).connect(out);
      const m = ctx.createChannelMerger(2), gen = gain(0.2); m.connect(gen).connect(out);
      osc(110).connect(m, 0, 0); const R = osc(110); schedule(R.frequency, 110); R.connect(m, 0, 1);
      const sub = osc(55), sg = gain(0.2 * 0.178); sub.connect(sg).connect(out); } // −15 dB

    // ---- 3. динамик: изохронный моно-синус 220 Гц, модуляция по частоте этапа (глубина 70%), HP 150 / LP 1200
    { const out = bus("speaker");
      const hp = filt("highpass", 150), lp = filt("lowpass", 1200); hp.connect(lp).connect(out);
      const ng = gain(0.5 * 1.8); noise.connect(ng).connect(hp);
      const g = gain(0.3 * 1.1); droneLP.connect(g).connect(hp);
      const tone = osc(220), am = gain(0.65); // 0.3…1.0 = глубина 70%
      const lfo = osc(10); schedule(lfo.frequency, 0); const d = gain(0.35); lfo.connect(d).connect(am.gain);
      const gen = gain(0.2 * 1.4); tone.connect(am).connect(gen).connect(hp); }

    Object.assign(this, { nodes, buses, vol, env, T0, END, profile, on: true });
    clearTimeout(this.endT); this.endT = setTimeout(() => this.stop(true), (SLEEP_LEN + 1) * 1000);
  }

  // Hot-Swap: наушники отключили — не пауза, а кроссфейд за 2 сек на другой профиль
  switchTo(profile) {
    if (!this.on || profile === this.profile) return;
    const t = this.ctx.currentTime;
    for (const [k, g] of Object.entries(this.buses)) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(k === profile ? 1 : 0, t + 2); }
    this.profile = profile;
  }
  setVolume(v) { if (this.vol) this.vol.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1); }
  elapsed() { return this.on ? Math.max(0, this.ctx.currentTime - this.T0) : 0; }

  async stop(quiet = false) {
    clearTimeout(this.endT);
    if (!this.on) return;
    this.on = false;
    const { ctx, env, nodes } = this, t = ctx.currentTime, f = quiet ? 0.2 : 3;
    env.gain.cancelScheduledValues(t); env.gain.setValueAtTime(env.gain.value, t); env.gain.linearRampToValueAtTime(0, t + f);
    await new Promise((r) => setTimeout(r, f * 1000 + 50));
    nodes.forEach((n) => { try { n.stop(); } catch {} });
    try { env.disconnect(); } catch {}
    try { if (navigator.audioSession?.type === "playback") navigator.audioSession.type = "auto"; } catch {}
    this.onEnd?.();
  }
}
