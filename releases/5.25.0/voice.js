// VortexVoice для браузера: эффекты голоса + упаковка в OGG/Opus (формат голосовых Telegram).
export const SR = 48000;
const BLOCK = 960;

export const DEFAULT = { pitch: 0, robot: 0, ring: 0, dist: 0, echo: 0, reverb: 0, vibrato: 0, wobble: 0, band: "нет", gain: 100, gate: true };
export const BANDS = ["нет", "телефон", "рация", "мегафон", "под водой", "радио 50-х"];
export const PRESETS = {
  "Мой голос (без эффекта)": {},
  "Бурундук": { pitch: 8 }, "Ребёнок": { pitch: 5 }, "Высокий голос": { pitch: 3 }, "Низкий голос": { pitch: -3 },
  "Гигант": { pitch: -7, reverb: 25 }, "Демон": { pitch: -9, dist: 35, reverb: 40, gain: 65 },
  "Злодей из фильма": { pitch: -4, dist: 15, reverb: 30, gain: 75 }, "Робот": { robot: 80, ring: 30 },
  "Дроид": { pitch: 3, robot: 70, ring: 50 }, "Инопланетянин": { pitch: 5, ring: 60, vibrato: 40 },
  "Призрак": { pitch: -2, vibrato: 35, reverb: 60, echo: 20 }, "Рация": { band: "рация", dist: 30 },
  "Телефон": { band: "телефон", dist: 10 }, "Мегафон": { band: "мегафон", dist: 45, gain: 90 },
  "Старое радио": { band: "радио 50-х", dist: 20 }, "Под водой": { band: "под водой", vibrato: 50, wobble: 15 },
  "Пещера": { reverb: 75, echo: 25 }, "Собор": { reverb: 90 }, "Эхо в горах": { echo: 60 },
  "Дрожащий голос": { vibrato: 70 }, "Пьяный": { wobble: 60, vibrato: 20 }, "Хрипун": { pitch: -2, dist: 60, gain: 65 },
  "Мультяшка": { pitch: 10, vibrato: 15 },
};
const BAND_DEF = { "телефон": [["hp", 300], ["lp", 3400]], "рация": [["hp", 500], ["lp", 2800]], "мегафон": [["hp", 600], ["lp", 4000]],
  "под водой": [["lp", 600]], "радио 50-х": [["hp", 400], ["lp", 2500]] };

class Biquad {
  constructor(kind, f, q = 0.707) {
    const w0 = 2 * Math.PI * f / SR, a = Math.sin(w0) / (2 * q), c = Math.cos(w0);
    let b0, b1, b2;
    if (kind === "lp") { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; } else { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
    const a0 = 1 + a;
    this.k = [b0 / a0, b1 / a0, b2 / a0, -2 * c / a0, (1 - a) / a0];
    this.z = [0, 0, 0, 0];
  }
  run(x) {
    const [b0, b1, b2, a1, a2] = this.k; let [x1, x2, y1, y2] = this.z;
    for (let i = 0; i < x.length; i++) { const v = x[i]; const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
    this.z = [x1, x2, y1, y2];
  }
}

// Обработка всей записи сразу (голосовые сообщения).
export function processVoice(input, params) {
  const p = { ...DEFAULT, ...params };
  const n = input.length;
  let x = new Float32Array(input);
  // шумоподавление
  if (p.gate) {
    let g = 1;
    for (let s = 0; s < n; s += BLOCK) {
      const e = Math.min(n, s + BLOCK); let sum = 0;
      for (let i = s; i < e; i++) sum += x[i] * x[i];
      const target = Math.sqrt(sum / (e - s)) > 0.008 ? 1 : 0.05;
      for (let i = s; i < e; i++) { g += (target - g) * 0.01; x[i] *= g; }
    }
  }
  // высота / дрожание / покачивание: линия задержки с двумя головками
  if (p.pitch || p.vibrato || p.wobble) {
    const W = 2048, y = new Float32Array(n); let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const semis = p.pitch + (p.wobble / 100) * 2.5 * Math.sin(2 * Math.PI * 0.6 * t);
      ph = (ph + (1 - Math.pow(2, semis / 12)) / W) % 1; if (ph < 0) ph += 1;
      const vib = (p.vibrato / 100) * 0.004 * SR * (1 + Math.sin(2 * Math.PI * 5.5 * t)) / 2;
      let acc = 0;
      for (const off of [0, 0.5]) {
        const pp = (ph + off) % 1, pos = i - (pp * W + vib + 2);
        const i0 = Math.floor(pos), fr = pos - i0;
        const s0 = i0 >= 0 ? x[i0] : 0, s1 = i0 + 1 >= 0 && i0 + 1 < n ? x[i0 + 1] : 0;
        const w = Math.sin(Math.PI * pp); acc += (s0 * (1 - fr) + s1 * fr) * w * w;
      }
      y[i] = acc;
    }
    x = y;
  }
  if (p.ring) { const r = p.ring / 100; for (let i = 0; i < n; i++) x[i] = x[i] * (1 - r) + x[i] * Math.sin(2 * Math.PI * 90 * i / SR) * r * 1.6; }
  if (p.robot) {
    const r = p.robot / 100, src = new Float32Array(x);
    for (let i = 0; i < n; i++) { const c = src[i] + 0.75 * (i >= 480 ? src[i - 480] : 0) + 0.5 * (i >= 960 ? src[i - 960] : 0); x[i] = src[i] * (1 - r) + c * r * 0.6; }
  }
  if (p.dist) { const d = 1 + p.dist / 8, k = Math.tanh(d); for (let i = 0; i < n; i++) x[i] = Math.tanh(x[i] * d) / k; }
  for (const [k, f] of BAND_DEF[p.band] || []) new Biquad(k, f).run(x);
  if (p.echo) { const e = p.echo / 100, D = Math.floor(0.28 * SR); for (let i = D; i < n; i++) x[i] += x[i - D] * 0.55 * e; }
  if (p.reverb) {
    const r = p.reverb / 100, wet = new Float32Array(n);
    for (const D of [1690, 1760, 1620, 1550]) { const h = new Float32Array(n); for (let i = 0; i < n; i++) { h[i] = x[i] + (i >= D ? 0.78 * r * h[i - D] : 0); wet[i] += h[i]; } }
    for (let i = 0; i < n; i++) x[i] = x[i] * (1 - r * 0.5) + wet[i] * 0.25 * r;
  }
  const g = p.gain / 100;
  for (let i = 0; i < n; i++) x[i] = Math.max(-1, Math.min(1, x[i] * g));
  return x;
}

// Любая запись (m4a/webm/...) → моно Float32 48 кГц
export async function decodeToMono(blob) {
  const buf = await blob.arrayBuffer();
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  const audio = await new Promise((ok, bad) => ctx.decodeAudioData(buf, ok, bad));
  ctx.close();
  const off = new OfflineAudioContext(1, Math.ceil(audio.duration * SR), SR);
  const src = off.createBufferSource(); src.buffer = audio; src.connect(off.destination); src.start();
  const out = await off.startRendering();
  return out.getChannelData(0);
}

// ---------- OGG/Opus ----------
const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let r = i << 24; for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; t[i] = r >>> 0; } return t; })();
function crc(bytes) { let c = 0; for (const b of bytes) c = ((c << 8) ^ CRC[((c >>> 24) ^ b) & 0xff]) >>> 0; return c; }
function oggPage(packets, granule, serial, seq, flags) {
  const segs = [];
  for (const p of packets) { let l = p.length; while (l >= 255) { segs.push(255); l -= 255; } segs.push(l); }
  const body = packets.reduce((a, p) => a + p.length, 0);
  const page = new Uint8Array(27 + segs.length + body), v = new DataView(page.buffer);
  page.set([79, 103, 103, 83], 0); page[4] = 0; page[5] = flags;
  v.setUint32(6, Number(BigInt.asUintN(32, BigInt(granule))), true); v.setUint32(10, Number(BigInt(granule) >> 32n), true);
  v.setUint32(14, serial, true); v.setUint32(18, seq, true); page[26] = segs.length; page.set(segs, 27);
  let o = 27 + segs.length; for (const p of packets) { page.set(p, o); o += p.length; }
  v.setUint32(22, crc(page), true);
  return page;
}

export function canOpus() { return typeof AudioEncoder !== "undefined"; }

export async function encodeOggOpus(samples) {
  if (!canOpus()) throw new Error("no AudioEncoder");
  const cfg = { codec: "opus", sampleRate: SR, numberOfChannels: 1, bitrate: 48000 };
  const sup = await AudioEncoder.isConfigSupported(cfg);
  if (!sup.supported) throw new Error("opus not supported");
  const packets = [];
  const enc = new AudioEncoder({ output: (ch) => { const b = new Uint8Array(ch.byteLength); ch.copyTo(b); packets.push(b); }, error: (e) => { throw e; } });
  enc.configure(cfg);
  for (let s = 0, ts = 0; s < samples.length; s += BLOCK) {
    const part = samples.subarray(s, Math.min(samples.length, s + BLOCK));
    enc.encode(new AudioData({ format: "f32", sampleRate: SR, numberOfFrames: part.length, numberOfChannels: 1, timestamp: ts, data: part }));
    ts += Math.round(part.length / SR * 1e6);
  }
  await enc.flush(); enc.close();
  return muxOgg(packets);
}

export function muxOgg(packets) {
  const serial = (Math.random() * 2 ** 31) | 0, pre = 312;
  const head = new Uint8Array(19), hv = new DataView(head.buffer);
  head.set([79, 112, 117, 115, 72, 101, 97, 100], 0); head[8] = 1; head[9] = 1; hv.setUint16(10, pre, true); hv.setUint32(12, SR, true);
  const vendor = new TextEncoder().encode("VortexGram");
  const tags = new Uint8Array(8 + 4 + vendor.length + 4), tv = new DataView(tags.buffer);
  tags.set([79, 112, 117, 115, 84, 97, 103, 115], 0); tv.setUint32(8, vendor.length, true); tags.set(vendor, 12);
  const pages = [oggPage([head], 0, serial, 0, 2), oggPage([tags], 0, serial, 1, 0)];
  let seq = 2, gran = pre;
  for (let i = 0; i < packets.length; i += 50) {
    const chunk = packets.slice(i, i + 50); gran += chunk.length * BLOCK;
    pages.push(oggPage(chunk, gran, serial, seq++, i + 50 >= packets.length ? 4 : 0));
  }
  return new Blob(pages, { type: "audio/ogg" });
}

export function encodeWav(samples) {
  const b = new ArrayBuffer(44 + samples.length * 2), v = new DataView(b);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Blob([b], { type: "audio/wav" });
}

export function waveform(samples, bars = 63) {
  const step = Math.max(1, Math.floor(samples.length / bars)), out = [];
  for (let i = 0; i < bars; i++) { let m = 0; for (let j = i * step; j < Math.min(samples.length, (i + 1) * step); j++) m = Math.max(m, Math.abs(samples[j])); out.push(Math.min(31, Math.round(m * 31))); }
  return out;
}
