// Изменение голоса в реальном времени (для голосовых чатов). Те же эффекты, что и в voice.js, но по кусочкам.
const BAND_DEF = { "телефон": [["hp", 300], ["lp", 3400]], "рация": [["hp", 500], ["lp", 2800]], "мегафон": [["hp", 600], ["lp", 4000]],
  "под водой": [["lp", 600]], "радио 50-х": [["hp", 400], ["lp", 2500]] };
const N = 1 << 15, M = N - 1; // кольцевые буферы (~0.68 с при 48 кГц)

class Biq {
  constructor(kind, f, sr) {
    const w0 = 2 * Math.PI * f / sr, a = Math.sin(w0) / (2 * 0.707), c = Math.cos(w0);
    let b0, b1, b2;
    if (kind === "lp") { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; } else { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
    const a0 = 1 + a;
    this.k = [b0 / a0, b1 / a0, b2 / a0, -2 * c / a0, (1 - a) / a0]; this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }
  step(v) { const [b0, b1, b2, a1, a2] = this.k; const y = b0 * v + b1 * this.x1 + b2 * this.x2 - a1 * this.y1 - a2 * this.y2; this.x2 = this.x1; this.x1 = v; this.y2 = this.y1; this.y1 = y; return y; }
}

class VoiceFx extends AudioWorkletProcessor {
  constructor() {
    super();
    this.p = { pitch: 0, robot: 0, ring: 0, dist: 0, echo: 0, reverb: 0, vibrato: 0, wobble: 0, band: "нет", gain: 100, gate: true };
    this.G = new Float32Array(N); this.R = new Float32Array(N); this.E = new Float32Array(N);
    this.C = [1690, 1760, 1620, 1550].map((d) => ({ d: Math.round(d * sampleRate / 48000), h: new Float32Array(N) }));
    this.i = 0; this.g = 1; this.env = 0; this.ph = 0; this.bq = [];
    this.port.onmessage = (e) => this.set(e.data);
  }
  set(params) {
    this.p = Object.assign({ pitch: 0, robot: 0, ring: 0, dist: 0, echo: 0, reverb: 0, vibrato: 0, wobble: 0, band: "нет", gain: 100, gate: true }, params || {});
    this.bq = (BAND_DEF[this.p.band] || []).map(([k, f]) => new Biq(k, f, sampleRate));
  }
  process(inputs, outputs) {
    const inp = inputs[0] && inputs[0][0], out = outputs[0];
    if (!out || !out[0]) return true;
    const o = out[0], p = this.p, sr = sampleRate, n = o.length;
    const W = Math.round(2048 * sr / 48000), D480 = Math.round(480 * sr / 48000), D960 = 2 * D480, DE = Math.floor(0.28 * sr);
    const dk = 1 + p.dist / 8, tk = Math.tanh(dk), r = p.ring / 100, rb = p.robot / 100, ec = p.echo / 100, rv = p.reverb / 100, gain = p.gain / 100;
    const pitchy = p.pitch || p.vibrato || p.wobble;
    for (let j = 0; j < n; j++) {
      let x = inp ? inp[j] : 0;
      const i = this.i++, t = i / sr;
      if (p.gate) { this.env += (x * x - this.env) * 0.002; const target = Math.sqrt(this.env) > 0.008 ? 1 : 0.05; this.g += (target - this.g) * 0.01; x *= this.g; }
      this.G[i & M] = x;
      if (pitchy) {
        const semis = p.pitch + (p.wobble / 100) * 2.5 * Math.sin(2 * Math.PI * 0.6 * t);
        this.ph = (this.ph + (1 - Math.pow(2, semis / 12)) / W) % 1; if (this.ph < 0) this.ph += 1;
        const vib = (p.vibrato / 100) * 0.004 * sr * (1 + Math.sin(2 * Math.PI * 5.5 * t)) / 2;
        let acc = 0;
        for (let h = 0; h < 2; h++) {
          const pp = (this.ph + h * 0.5) % 1, pos = i - (pp * W + vib + 2);
          const i0 = Math.floor(pos), fr = pos - i0, w = Math.sin(Math.PI * pp);
          acc += (this.G[i0 & M] * (1 - fr) + this.G[(i0 + 1) & M] * fr) * w * w;
        }
        x = acc;
      }
      if (r) x = x * (1 - r) + x * Math.sin(2 * Math.PI * 90 * t) * r * 1.6;
      this.R[i & M] = x;
      if (rb) x = x * (1 - rb) + (x + 0.75 * this.R[(i - D480) & M] + 0.5 * this.R[(i - D960) & M]) * rb * 0.6;
      if (p.dist) x = Math.tanh(x * dk) / tk;
      for (const b of this.bq) x = b.step(x);
      if (ec) { x += this.E[(i - DE) & M] * 0.55 * ec; }
      this.E[i & M] = x;
      if (rv) {
        let wet = 0;
        for (const c of this.C) { const v = x + 0.78 * rv * c.h[(i - c.d) & M]; c.h[i & M] = v; wet += v; }
        x = x * (1 - rv * 0.5) + wet * 0.25 * rv;
      }
      x *= gain; o[j] = x > 1 ? 1 : x < -1 ? -1 : x;
    }
    for (let c = 1; c < out.length; c++) out[c].set(o);
    return true;
  }
}
registerProcessor("voice-fx", VoiceFx);
