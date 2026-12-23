// VortexGram — «🎙 Голосовой профиль»: ядро анализа голоса (чистый JS, без зависимостей, работает офлайн).
// Методы — те же, что в фонетике и фониатрии (Praat / MDVP / Hillenbrand / de Jong & Wempe):
//   • основной тон F0 — YIN (de Cheveigné & Kawahara 2002) через FFT + коррекция октавных ошибок;
//   • jitter / shimmer — по отдельным периодам (поиск циклов корреляцией волны, субсэмпловая точность);
//   • HNR — автокорреляционный метод Boersma (1993) с поправкой на окно;
//   • CPPS — сглаженная выраженность кепстрального пика (Hillenbrand 1996);
//   • форманты F1–F4 — LPC методом Burg, корни полинома (Durand–Kerner), как в Praat;
//   • длина речевого тракта — по формантной дисперсии (Fitch 1997);
//   • LTAS, наклон спектра, alpha ratio, индекс Hammarberg, певческая форманта, H1–H2;
//   • вибрато, темп речи (слоговые ядра), паузы, громкость, регистр, тип голоса.

const TAU = Math.PI * 2;
const NOTES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
export const note = (f) => { if (!(f > 0)) return "—"; const m = Math.round(69 + 12 * Math.log2(f / 440)); return NOTES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); };
export const semis = (a, b) => 12 * Math.log2(b / a);
const db = (p) => 10 * Math.log10(p + 1e-20);
const sq = (x) => x * x;

// ---------- статистика ----------
function sorted(a) { return Float64Array.from(a).sort(); }
export function q(a, p) { if (!a.length) return NaN; const s = sorted(a), i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); }
const med = (a) => q(a, 0.5);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => sq(x - m)))); };
function linfit(xs, ys) { const n = xs.length, mx = mean(xs), my = mean(ys); let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += sq(xs[i] - mx); } const k = sxx ? sxy / sxx : 0; return { k, b: my - k * mx }; }

// ---------- FFT (радикс-2, на месте) ----------
const fftCache = new Map();
function fft(re, im, inverse = false) {
  const n = re.length;
  let tw = fftCache.get(n);
  if (!tw) { tw = { c: new Float64Array(n / 2), s: new Float64Array(n / 2), rev: new Uint32Array(n) }; for (let i = 0; i < n / 2; i++) { tw.c[i] = Math.cos(TAU * i / n); tw.s[i] = Math.sin(TAU * i / n); } const bits = Math.log2(n); for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); tw.rev[i] = r; } fftCache.set(n, tw); }
  for (let i = 0; i < n; i++) { const j = tw.rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  const sg = inverse ? 1 : -1;
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = n / size;
    for (let st = 0; st < n; st += size) for (let k = 0; k < half; k++) {
      const c = tw.c[k * step], s = sg * tw.s[k * step], a = st + k, b = a + half;
      const xr = re[b] * c - im[b] * s, xi = re[b] * s + im[b] * c;
      re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
const pow2 = (n) => 1 << Math.ceil(Math.log2(n));
const hann = (n) => { const w = new Float64Array(n); for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos(TAU * (i + 0.5) / n); return w; };
function powerSpec(x, start, len, win, nfft) {
  const re = new Float64Array(nfft), im = new Float64Array(nfft);
  for (let i = 0; i < len; i++) re[i] = (x[start + i] || 0) * win[i];
  fft(re, im);
  const p = new Float64Array(nfft / 2 + 1);
  for (let i = 0; i <= nfft / 2; i++) p[i] = re[i] * re[i] + im[i] * im[i];
  return p;
}

// ---------- передискретизация (фильтр-окно Кайзера-подобный sinc) ----------
export function resample(x, fsIn, fsOut) {
  if (fsIn === fsOut) return Float32Array.from(x);
  const ratio = fsOut / fsIn, cut = Math.min(1, ratio) * 0.94, half = 24, n = Math.floor(x.length * ratio), y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / ratio, c = Math.floor(t); let acc = 0, wsum = 0;
    for (let k = c - half + 1; k <= c + half; k++) {
      if (k < 0 || k >= x.length) continue;
      const d = t - k, a = Math.PI * d * cut, s = d === 0 ? 1 : Math.sin(a) / a, w = 0.5 + 0.5 * Math.cos(Math.PI * d / half);
      acc += x[k] * s * w; wsum += s * w;
    }
    y[i] = wsum ? acc / wsum : 0;
  }
  return y;
}

// ---------- F0: YIN ----------
export function yinTrack(x, fs, { fmin = 55, fmax = 1100, hop = 0.01, thr = 0.12 } = {}) {
  const maxLag = Math.ceil(fs / fmin), minLag = Math.floor(fs / fmax), W = maxLag, N = pow2(W * 2 + maxLag);
  const H = Math.round(hop * fs), frames = [];
  const re = new Float64Array(N), im = new Float64Array(N), d = new Float64Array(maxLag + 2);
  for (let st = 0; st + W + maxLag < x.length; st += H) {
    re.fill(0); im.fill(0);
    let e = 0; for (let i = 0; i < W + maxLag; i++) { re[i] = x[st + i]; }
    for (let i = 0; i < W; i++) e += sq(x[st + i]);
    // кросс-корреляция окна [st, st+W) со сдвигами через FFT
    const a = new Float64Array(N), ai = new Float64Array(N); for (let i = 0; i < W; i++) a[i] = x[st + i];
    fft(re, im); fft(a, ai);
    for (let i = 0; i < N; i++) { const r = re[i] * a[i] + im[i] * ai[i], m = im[i] * a[i] - re[i] * ai[i]; re[i] = r; im[i] = m; }
    fft(re, im, true);
    // энергия сдвинутого окна (скользящая сумма)
    let eTau = e; d[0] = 0;
    for (let tau = 1; tau <= maxLag; tau++) { eTau += sq(x[st + W + tau - 1]) - sq(x[st + tau - 1]); d[tau] = e + eTau - 2 * re[tau]; }
    let run = 0, best = -1, bestV = 1e9; const cm = new Float64Array(maxLag + 1); cm[0] = 1;
    for (let tau = 1; tau <= maxLag; tau++) { run += d[tau]; cm[tau] = run > 0 ? d[tau] * tau / run : 1; }
    for (let tau = minLag; tau < maxLag; tau++) {
      if (cm[tau] < thr) { while (tau + 1 < maxLag && cm[tau + 1] < cm[tau]) tau++; best = tau; bestV = cm[tau]; break; }
      if (cm[tau] < bestV) { bestV = cm[tau]; best = tau; }
    }
    // защита от октавной ошибки вверх: если на двойном периоде провал намного глубже — это и есть настоящий период
    // (бывает, когда 2-я гармоника совпадает с формантой F1 и волна «выглядит» вдвое чаще)
    if (best > 0) for (const mul of [2, 3]) {
      const c = best * mul; if (c + 2 > maxLag) break;
      let m = c; for (let k = c - 2; k <= c + 2; k++) if (cm[k] < cm[m]) m = k;
      if (bestV > 0.045 && cm[m] < bestV * 0.4) { best = m; bestV = cm[m]; break; }
    }
    const rms = Math.sqrt(e / W);
    let f0 = 0;
    if (best > 0 && bestV < 0.35) { const y0 = cm[best - 1], y1 = cm[best], y2 = cm[best + 1] ?? y1, den = y0 - 2 * y1 + y2, off = den ? 0.5 * (y0 - y2) / den : 0; f0 = fs / (best + Math.max(-0.5, Math.min(0.5, off))); }
    frames.push({ t: (st + W / 2) / fs, f0, ap: bestV, rms });
  }
  return frames;
}
// чистка: энергия, октавные ошибки, одиночные выбросы
function cleanF0(frames, noiseRms) {
  const gate = Math.max(noiseRms * 3.2, 1e-4), gateClean = Math.max(noiseRms * 1.8, 1e-4);
  // очень периодичный кадр (ap < 0.12) принимаю и при тихом голосе — так не теряются низкие ноты
  const f = frames.map((fr) => (fr.f0 && ((fr.rms > gate && fr.ap < 0.3) || (fr.rms > gateClean && fr.ap < 0.12)) ? fr.f0 : 0));
  const voiced = f.filter(Boolean); if (!voiced.length) return f;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < f.length; i++) {
    if (!f[i]) continue;
    const nb = []; for (let j = Math.max(0, i - 15); j <= Math.min(f.length - 1, i + 15); j++) if (j !== i && f[j]) nb.push(f[j]);
    if (nb.length < 4) continue;
    const m = med(nb), r = f[i] / m;
    if (Math.abs(r - 2) < 0.18) f[i] /= 2; else if (Math.abs(r - 0.5) < 0.09) f[i] *= 2; else if (Math.abs(r - 3) < 0.25) f[i] /= 3;
  }
  for (let pass = 0; pass < 2; pass++) for (let i = 1; i < f.length - 1; i++) { // скачок на октаву относительно ближайших соседей
    if (!f[i]) continue;
    let a = 0, b = 0; for (let j = i - 1; j >= Math.max(0, i - 4) && !a; j--) a = f[j]; for (let j = i + 1; j <= Math.min(f.length - 1, i + 4) && !b; j++) b = f[j];
    const ref = a && b ? Math.sqrt(a * b) : a || b; if (!ref) continue;
    const r = f[i] / ref; if (r > 1.75 && r < 2.3) f[i] /= 2; else if (r > 0.43 && r < 0.57) f[i] *= 2;
  }
  for (let i = 0; i < f.length; i++) { // одиночные точки без соседей — шум
    if (f[i] && !(f[i - 1] || f[i + 1])) f[i] = 0;
  }
  const out = f.slice(); for (let i = 2; i < f.length - 2; i++) if (f[i]) { const w = [f[i - 2], f[i - 1], f[i], f[i + 1], f[i + 2]].filter(Boolean); if (w.length >= 3) out[i] = med(w); }
  return out;
}
function voicedRuns(f0, hop, minDur = 0.12) {
  const runs = []; let s = -1;
  for (let i = 0; i <= f0.length; i++) { if (i < f0.length && f0[i]) { if (s < 0) s = i; } else if (s >= 0) { if ((i - s) * hop >= minDur) runs.push([s, i]); s = -1; } }
  return runs;
}

// ---------- периоды: jitter / shimmer ----------
function cycles(x, fs, f0, hop, runs) {
  const T = [], A = [], seg = [];
  for (const [a, b] of runs) {
    const t0 = a * hop, t1 = b * hop, s0 = Math.floor(t0 * fs), s1 = Math.min(x.length - 1, Math.floor(t1 * fs));
    const per = [], amp = [];
    let p = s0, guess = fs / f0[a];
    // старт — на максимуме первого периода
    { let mi = p, mv = -1e9; for (let i = p; i < p + guess && i < s1; i++) if (x[i] > mv) { mv = x[i]; mi = i; } p = mi; }
    while (p + 2.4 * guess < s1) {
      const fi = Math.min(f0.length - 1, Math.round((p / fs) / hop)); if (f0[fi]) guess = fs / f0[fi];
      const L = Math.round(guess), lo = Math.floor(guess * 0.8), hi = Math.ceil(guess * 1.25);
      let best = -2, bl = L; const cc = [];
      for (let lag = lo; lag <= hi; lag++) {
        let sxy = 0, sxx = 0, syy = 0;
        for (let i = 0; i < L; i++) { const u = x[p + i], v = x[p + lag + i]; sxy += u * v; sxx += u * u; syy += v * v; }
        const c = sxy / Math.sqrt(sxx * syy + 1e-20); cc.push(c); if (c > best) { best = c; bl = lag; }
      }
      if (best < 0.55) { p += L; per.push(NaN); continue; } // не периодично — разрыв
      // момент следующего цикла уточняю по пику волны (как точки периодов в Praat), с субсэмпловой интерполяцией
      let np = p + bl; { const r = Math.round(guess * 0.12); let mi = np, mv = -1e9; for (let i = np - r; i <= np + r; i++) if (x[i] > mv) { mv = x[i]; mi = i; } np = mi; }
      const fr = (i) => { const y0 = x[i - 1], y1 = x[i], y2 = x[i + 1], den = y0 - 2 * y1 + y2; return den ? Math.max(-0.5, Math.min(0.5, 0.5 * (y0 - y2) / den)) : 0; };
      const Tc = np + fr(np) - (p + fr(p));
      let mx = -1e9, mn = 1e9; for (let i = p; i < np; i++) { const v = x[i]; if (v > mx) mx = v; if (v < mn) mn = v; }
      per.push(Tc / fs); amp.push(mx - mn); p = np;
    }
    // разбиваю на непрерывные куски без NaN
    let cur = [], cura = [], ai = 0;
    for (const v of per) { if (Number.isNaN(v)) { if (cur.length > 3) seg.push([cur, cura]); cur = []; cura = []; } else { cur.push(v); cura.push(amp[ai++]); } }
    if (cur.length > 3) seg.push([cur, cura]);
  }
  for (const [p, a] of seg) { T.push(...p); A.push(...a); }
  // метрики как в Praat: соседние периоды, отношение не больше 1.3
  let jl = 0, jn = 0, rap = 0, rn = 0, ppq = 0, pn = 0, sl = 0, sdb = 0, sn = 0, apq3 = 0, a3n = 0, apq5 = 0, a5n = 0;
  for (const [p, a] of seg) {
    for (let i = 1; i < p.length; i++) { const r = p[i] / p[i - 1]; if (r < 1.3 && r > 1 / 1.3) { jl += Math.abs(p[i] - p[i - 1]); jn++; } }
    for (let i = 1; i < p.length - 1; i++) { rap += Math.abs(p[i] - (p[i - 1] + p[i] + p[i + 1]) / 3); rn++; }
    for (let i = 2; i < p.length - 2; i++) { ppq += Math.abs(p[i] - (p[i - 2] + p[i - 1] + p[i] + p[i + 1] + p[i + 2]) / 5); pn++; }
    for (let i = 1; i < a.length; i++) { sl += Math.abs(a[i] - a[i - 1]); sdb += Math.abs(20 * Math.log10(a[i] / a[i - 1])); sn++; }
    for (let i = 1; i < a.length - 1; i++) { apq3 += Math.abs(a[i] - (a[i - 1] + a[i] + a[i + 1]) / 3); a3n++; }
    for (let i = 2; i < a.length - 2; i++) { apq5 += Math.abs(a[i] - (a[i - 2] + a[i - 1] + a[i] + a[i + 1] + a[i + 2]) / 5); a5n++; }
  }
  const mT = mean(T), mA = mean(A);
  return {
    n: T.length,
    jitterLocal: jn ? (jl / jn) / mT * 100 : NaN, jitterAbsUs: jn ? jl / jn * 1e6 : NaN,
    jitterRap: rn ? (rap / rn) / mT * 100 : NaN, jitterPpq5: pn ? (ppq / pn) / mT * 100 : NaN,
    shimmerLocal: sn ? (sl / sn) / mA * 100 : NaN, shimmerDb: sn ? sdb / sn : NaN,
    shimmerApq3: a3n ? (apq3 / a3n) / mA * 100 : NaN, shimmerApq5: a5n ? (apq5 / a5n) / mA * 100 : NaN,
  };
}

// ---------- HNR (Boersma) ----------
function hnrTrack(x, fs, f0, hop) {
  const out = [];
  for (let i = 0; i < f0.length; i++) {
    if (!f0[i]) continue;
    const T = fs / f0[i], L = Math.max(Math.round(4.5 * T), Math.round(0.04 * fs)), c = Math.round(i * hop * fs + 0.02 * fs), st = c - (L >> 1);
    if (st < 0 || st + L >= x.length) continue;
    const w = hann(L), N = pow2(2 * L);
    const re = new Float64Array(N), im = new Float64Array(N);
    let m = 0; for (let k = 0; k < L; k++) m += x[st + k]; m /= L;
    for (let k = 0; k < L; k++) re[k] = (x[st + k] - m) * w[k];
    fft(re, im); for (let k = 0; k < N; k++) { re[k] = re[k] * re[k] + im[k] * im[k]; im[k] = 0; } fft(re, im, true);
    const wr = new Float64Array(N), wi = new Float64Array(N); for (let k = 0; k < L; k++) wr[k] = w[k];
    fft(wr, wi); for (let k = 0; k < N; k++) { wr[k] = wr[k] * wr[k] + wi[k] * wi[k]; wi[k] = 0; } fft(wr, wi, true);
    const r = (lag) => (re[lag] / re[0]) / (wr[lag] / wr[0]);
    const lo = Math.floor(T * 0.85), hi = Math.ceil(T * 1.15); let bl = lo, bv = -1;
    for (let lag = lo; lag <= hi && lag < L; lag++) { const v = r(lag); if (v > bv) { bv = v; bl = lag; } }
    const y0 = r(bl - 1), y1 = bv, y2 = r(bl + 1), den = y0 - 2 * y1 + y2, peak = den < 0 ? y1 - sq(y0 - y2) / (8 * den) : y1;
    const rr = Math.min(0.99999, Math.max(1e-5, peak));
    out.push(10 * Math.log10(rr / (1 - rr)));
  }
  return out;
}

// ---------- CPPS (Hillenbrand) ----------
function cppTrack(x, fs, f0, hop) {
  const L = Math.round(0.04 * fs), N = pow2(L * 2), w = hann(L), qlo = Math.floor(fs / 700), qhi = Math.min(N / 2 - 1, Math.ceil(fs / 55)), out = [];
  for (let i = 0; i < f0.length; i++) {
    if (!f0[i]) continue;
    const st = Math.round(i * hop * fs); if (st + L >= x.length) continue;
    const p = powerSpec(x, st, L, w, N);
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let k = 0; k <= N / 2; k++) { re[k] = db(p[k]); if (k && k < N / 2) re[N - k] = re[k]; }
    fft(re, im, true);
    const c = new Float64Array(qhi + 1); for (let k = 0; k <= qhi; k++) c[k] = db(re[k] * re[k] + im[k] * im[k]);
    let pk = qlo; for (let k = qlo; k <= qhi; k++) if (c[k] > c[pk]) pk = k;
    const xs = [], ys = []; for (let k = Math.floor(fs * 0.001); k <= qhi; k++) { xs.push(k); ys.push(c[k]); }
    const { k: a, b } = linfit(xs, ys);
    out.push(c[pk] - (a * pk + b));
  }
  // сглаживание по времени (CPPS)
  const sm = out.map((_, i) => mean(out.slice(Math.max(0, i - 3), i + 4)));
  return sm;
}

// ---------- LPC (Burg) + форманты ----------
function burg(x, order) {
  const n = x.length, f = Float64Array.from(x), b = Float64Array.from(x), a = new Float64Array(order + 1); a[0] = 1;
  for (let m = 0; m < order; m++) {
    let num = 0, den = 0;
    for (let i = m + 1; i < n; i++) { num += f[i] * b[i - 1]; den += f[i] * f[i] + b[i - 1] * b[i - 1]; }
    const k = den ? -2 * num / den : 0;
    const prev = Float64Array.from(a);
    for (let i = 1; i <= m + 1; i++) a[i] = prev[i] + k * prev[m + 1 - i];
    for (let i = n - 1; i > m; i--) { const fi = f[i]; f[i] = fi + k * b[i - 1]; b[i] = b[i - 1] + k * fi; }
  }
  return a;
}
function roots(a) { // Durand–Kerner для z^p + a1 z^(p-1) + ... + ap
  const p = a.length - 1, re = new Float64Array(p), im = new Float64Array(p);
  for (let i = 0; i < p; i++) { const r = 0.9, t = TAU * i / p + 0.4; re[i] = r * Math.cos(t); im[i] = r * Math.sin(t); }
  for (let it = 0; it < 500; it++) {
    let delta = 0;
    for (let i = 0; i < p; i++) {
      let vr = 1, vi = 0; // значение полинома (Горнер)
      for (let k = 1; k <= p; k++) { const nr = vr * re[i] - vi * im[i] + a[k], ni = vr * im[i] + vi * re[i]; vr = nr; vi = ni; }
      let dr = 1, di = 0;
      for (let j = 0; j < p; j++) if (j !== i) { const xr = re[i] - re[j], xi = im[i] - im[j], nr = dr * xr - di * xi, ni = dr * xi + di * xr; dr = nr; di = ni; }
      const dd = dr * dr + di * di || 1e-30, qr = (vr * dr + vi * di) / dd, qi = (vi * dr - vr * di) / dd;
      re[i] -= qr; im[i] -= qi; delta += Math.abs(qr) + Math.abs(qi);
    }
    if (delta < 1e-12) break;
  }
  return { re, im };
}
function formantTrack(x16, fs16, f0, hop, ceiling) {
  const fsF = Math.round(ceiling * 2), y = resample(x16, fs16, fsF), a = Math.exp(-TAU * 50 / fsF);
  for (let i = y.length - 1; i > 0; i--) y[i] -= a * y[i - 1];
  const L = Math.round(0.025 * fsF), g = new Float64Array(L);
  for (let i = 0; i < L; i++) { const t = (i - (L - 1) / 2) / ((L - 1) / 2); g[i] = (Math.exp(-12 * t * t) - Math.exp(-12)) / (1 - Math.exp(-12)); }
  const out = [];
  for (let i = 0; i < f0.length; i++) {
    if (!f0[i]) continue;
    const st = Math.round((i * hop + 0.02) * fsF) - (L >> 1); if (st < 0 || st + L >= y.length) continue;
    const fr = new Float64Array(L); let e = 0; for (let k = 0; k < L; k++) { fr[k] = y[st + k] * g[k]; e += fr[k] * fr[k]; }
    if (e < 1e-10) continue;
    const r = roots(burg(fr, 10)), fm = [];
    for (let k = 0; k < r.re.length; k++) {
      if (r.im[k] <= 0) continue;
      const fq = Math.atan2(r.im[k], r.re[k]) * fsF / TAU, mag = Math.hypot(r.re[k], r.im[k]), bw = -Math.log(Math.min(mag, 0.99999)) * fsF / Math.PI;
      if (fq > 90 && fq < ceiling - 50 && bw < 1200) fm.push([fq, bw]);
    }
    fm.sort((u, v) => u[0] - v[0]);
    if (fm.length >= 3) out.push({ t: i * hop, f: fm.slice(0, 4).map((z) => z[0]), b: fm.slice(0, 4).map((z) => z[1]) });
  }
  return out;
}

// ---------- спектр: LTAS, наклон, полосы, H1–H2 ----------
function spectral(x, fs, f0, hop, unvoicedIdx) {
  const N = 4096, L = Math.min(N, Math.round(0.06 * fs)), w = hann(L), acc = new Float64Array(N / 2 + 1), accU = new Float64Array(N / 2 + 1);
  let n = 0, nu = 0; const h12 = [], cent = [];
  const binHz = fs / N;
  for (let i = 0; i < f0.length; i++) {
    if (!f0[i]) continue;
    const st = Math.round(i * hop * fs); if (st + L >= x.length) continue;
    const p = powerSpec(x, st, L, w, N); for (let k = 0; k < p.length; k++) acc[k] += p[k]; n++;
    const pk = (f) => { let m = 0; for (let k = Math.floor(f * 0.9 / binHz); k <= Math.ceil(f * 1.1 / binHz); k++) m = Math.max(m, p[k] || 0); return db(m); };
    if (f0[i] * 2 < fs / 2 - 200) h12.push(pk(f0[i]) - pk(2 * f0[i]));
    let sw = 0, s = 0; for (let k = Math.round(80 / binHz); k < p.length; k++) { s += p[k] * k * binHz; sw += p[k]; } cent.push(s / (sw || 1));
  }
  for (const i of unvoicedIdx) { const st = Math.round(i * hop * fs); if (st + L >= x.length) continue; const p = powerSpec(x, st, L, w, N); for (let k = 0; k < p.length; k++) accU[k] += p[k]; nu++; }
  const ltas = Array.from(acc, (v) => db(v / Math.max(1, n))), ltasU = Array.from(accU, (v) => db(v / Math.max(1, nu)));
  const band = (lo, hi, arr = acc) => { let s = 0; for (let k = Math.ceil(lo / binHz); k <= Math.min(arr.length - 1, Math.floor(hi / binHz)); k++) s += arr[k]; return s; };
  const nyq = fs / 2;
  // 1/3-октавные полосы
  const third = []; for (let fc = 63; fc <= Math.min(16000, nyq / 1.13); fc *= 2 ** (1 / 3)) third.push({ f: Math.round(fc), db: db(band(fc / 2 ** (1 / 6), fc * 2 ** (1 / 6)) / Math.max(1, n)) });
  const refTot = band(60, Math.min(nyq, 16000));
  const rel = (lo, hi) => (hi > nyq ? null : +(db(band(lo, hi)) - db(refTot)).toFixed(1));
  const tf = third.filter((t) => t.f >= 125 && t.f <= 8000);
  const slope = linfit(tf.map((t) => Math.log2(t.f)), tf.map((t) => t.db)).k;
  const maxIn = (lo, hi, arr) => { let m = -1e9, mf = 0; for (let k = Math.ceil(lo / binHz); k <= Math.min(arr.length - 1, Math.floor(hi / binHz)); k++) if (arr[k] > m) { m = arr[k]; mf = k * binHz; } return { db: m, f: mf }; };
  const sib = nu > 5 ? maxIn(3500, Math.min(11000, nyq - 100), ltasU) : null;
  return {
    frames: n, binHz, third,
    centroidHz: Math.round(med(cent)),
    tiltDbOct: +slope.toFixed(1),
    alphaRatioDb: +(db(band(1000, 5000)) - db(band(50, 1000))).toFixed(1),
    hammarbergDb: +(maxIn(0, 2000, ltas).db - maxIn(2000, 5000, ltas).db).toFixed(1),
    singerFormantDb: +(db(band(2000, 4000)) - db(band(0, 2000))).toFixed(1),
    h1h2Db: +med(h12).toFixed(1),
    bands: { "суббас 60–150": rel(60, 150), "тело 150–300": rel(150, 300), "теплота 300–600": rel(300, 600), "середина 600–1200": rel(600, 1200), "нос 1200–2000": rel(1200, 2000), "присутствие 2–4 к": rel(2000, 4000), "ясность 4–6 к": rel(4000, 6000), "сибилянты 6–9 к": rel(6000, 9000), "воздух 9–16 к": rel(9000, 16000) },
    bodyPeakHz: Math.round(maxIn(90, 400, ltas).f), harshPeakHz: Math.round(maxIn(2000, 5500, ltas).f),
    sibilancePeakHz: sib ? Math.round(sib.f) : null,
  };
}

// ---------- громкость, слоги, паузы ----------
function intensity(x, fs, hop) {
  const L = Math.round(0.032 * fs), H = Math.round(hop * fs), out = [];
  for (let st = 0; st + L < x.length; st += H) { let e = 0; for (let i = 0; i < L; i++) e += sq(x[st + i]); out.push(db(e / L)); }
  return out;
}
function syllables(I, f0, hop) {
  const mx = q(I, 0.99), thr = Math.max(q(I, 0.5), mx - 25), peaks = [];
  let lastPeak = -1e9, lastIdx = -1;
  for (let i = 2; i < I.length - 2; i++) {
    if (I[i] < thr || !(I[i] >= I[i - 1] && I[i] > I[i + 1])) continue;
    if (!f0[i] && !f0[i - 1] && !f0[i + 1]) continue;
    if (lastIdx >= 0) { let dip = 1e9; for (let k = lastIdx; k <= i; k++) dip = Math.min(dip, I[k]); if (Math.min(lastPeak, I[i]) - dip < 2) { if (I[i] > lastPeak) { peaks[peaks.length - 1] = i; lastPeak = I[i]; lastIdx = i; } continue; } }
    peaks.push(i); lastPeak = I[i]; lastIdx = i;
  }
  // паузы: тишина ≥ 0.25 с
  const silent = I.map((v) => v < mx - 28); const pauses = []; let s = -1;
  for (let i = 0; i <= I.length; i++) { if (i < I.length && silent[i]) { if (s < 0) s = i; } else if (s >= 0) { if ((i - s) * hop >= 0.25 && s > 0 && i < I.length) pauses.push((i - s) * hop); s = -1; } }
  return { peaks, pauses };
}

// ---------- вибрато ----------
function vibrato(f0, hop, runs) {
  let best = null;
  for (const [a, b] of runs) if ((b - a) * hop >= 1.0 && (!best || b - a > best[1] - best[0])) best = [a, b];
  if (!best) return null;
  const c = []; for (let i = best[0]; i < best[1]; i++) c.push(1200 * Math.log2(f0[i] / f0[best[0]]));
  const k = Math.round(0.35 / hop), tr = c.map((_, i) => mean(c.slice(Math.max(0, i - k), i + k + 1))), r = c.map((v, i) => v - tr[i]);
  const ac = (lag) => { let s = 0, e = 0; for (let i = 0; i + lag < r.length; i++) { s += r[i] * r[i + lag]; e += r[i] * r[i]; } return e ? s / e : 0; };
  let bl = 0, bv = 0; for (let lag = Math.round(1 / 9 / hop); lag <= Math.round(1 / 3.5 / hop); lag++) { const v = ac(lag); if (v > bv) { bv = v; bl = lag; } }
  const extent = 2 * Math.SQRT2 * sd(r);
  return { present: bv > 0.35 && extent > 15, rateHz: bl ? +(1 / (bl * hop)).toFixed(1) : null, extentCents: Math.round(extent), strength: +bv.toFixed(2), stabilityCents: Math.round(sd(tr)) };
}

// ---------- главная функция ----------
export function analyzeVoice(raw, fs, { noise = null } = {}) {
  const hop = 0.01, t0 = performance.now();
  // уровень шума: из записанной «тишины» или из самых тихих 10% кадров
  const x16 = resample(raw, fs, 16000);
  const Iall = intensity(raw, fs, hop);
  const noiseDb = noise != null ? noise : q(Iall, 0.08);
  const noiseRms = Math.sqrt(10 ** (noiseDb / 10));
  let peak = 0, clip = 0; for (let i = 0; i < raw.length; i++) { const v = Math.abs(raw[i]); if (v > peak) peak = v; if (v > 0.985) clip++; }
  const yin = yinTrack(x16, 16000, { hop });
  const f0 = cleanF0(yin, noiseRms);
  const nF = Math.min(f0.length, Iall.length);
  const voicedF = f0.filter(Boolean);
  const res = { version: 1, durationSec: +(raw.length / fs).toFixed(2), sampleRate: fs, analysisMs: 0, quality: {}, pitch: {}, stability: {}, clarity: {}, formants: null, spectrum: null, dynamics: {}, speech: {}, vibrato: null, register: null, voiceType: null, contour: [] };
  const sigDb = q(Iall.filter((v, i) => f0[i]), 0.5);
  res.quality = { snrDb: Number.isFinite(sigDb) ? +(sigDb - noiseDb).toFixed(1) : null, noiseFloorDbFS: +noiseDb.toFixed(1), peakDbFS: +(20 * Math.log10(peak + 1e-9)).toFixed(1), clippedSamples: clip, voicedSec: +(voicedF.length * hop).toFixed(2), voicedFraction: +(voicedF.length / Math.max(1, nF)).toFixed(2) };
  if (voicedF.length < 25) { res.error = "Почти нет голоса в записи — говори громче и ближе к микрофону."; res.analysisMs = Math.round(performance.now() - t0); return res; }
  const st = voicedF.map((f) => 12 * Math.log2(f / 440) + 69);
  res.pitch = {
    meanHz: +mean(voicedF).toFixed(1), medianHz: +med(voicedF).toFixed(1), medianNote: note(med(voicedF)),
    minHz: +q(voicedF, 0.02).toFixed(1), maxHz: +q(voicedF, 0.98).toFixed(1), minNote: note(q(voicedF, 0.02)), maxNote: note(q(voicedF, 0.98)),
    rangeSemitones: +semis(q(voicedF, 0.02), q(voicedF, 0.98)).toFixed(1), rangeOctaves: +(semis(q(voicedF, 0.02), q(voicedF, 0.98)) / 12).toFixed(2),
    intonationSdSemitones: +sd(st).toFixed(2), p10Hz: +q(voicedF, 0.1).toFixed(1), p90Hz: +q(voicedF, 0.9).toFixed(1),
  };
  const runs = voicedRuns(f0, hop);
  res.stability = cycles(raw, fs, f0, hop, runs);
  for (const k in res.stability) if (typeof res.stability[k] === "number" && k !== "n") res.stability[k] = +res.stability[k].toFixed(k === "jitterAbsUs" ? 1 : 3);
  const hnr = hnrTrack(x16, 16000, f0, hop), cpp = cppTrack(x16, 16000, f0, hop);
  res.clarity = { hnrDb: +med(hnr).toFixed(1), hnrP90Db: +q(hnr, 0.9).toFixed(1), cppsDb: +med(cpp).toFixed(2) };
  // форманты: потолок как в Praat — 5000 Гц для низких голосов, 5500 для высоких
  const ceiling = med(voicedF) > 165 ? 5500 : 5000;
  const ft = formantTrack(x16, 16000, f0, hop, ceiling);
  if (ft.length > 10) {
    const F = [0, 1, 2, 3].map((k) => ft.map((z) => z.f[k]).filter((v) => v > 0)), B = [0, 1, 2, 3].map((k) => ft.map((z) => z.b[k]).filter((v) => v > 0));
    const Fm = F.map((a) => (a.length > 8 ? med(a) : NaN)), Bm = B.map((a) => (a.length > 8 ? med(a) : NaN));
    // самый длинный ровный участок — тянутая гласная («а-а-а»)
    let sus = null; for (const [a, b] of runs) { const seg = f0.slice(a, b); if ((b - a) * hop >= 0.8 && sd(seg.map((f) => 12 * Math.log2(f))) < 0.6 && (!sus || b - a > sus[1] - sus[0])) sus = [a, b]; }
    let susF = null; if (sus) { const z = ft.filter((r) => r.t >= sus[0] * hop && r.t <= sus[1] * hop); if (z.length > 10) susF = [0, 1, 2, 3].map((k) => Math.round(med(z.map((r) => r.f[k]).filter((v) => v > 0)))); }
    const nf = Fm.filter((v) => Number.isFinite(v)), disp = nf.length >= 3 ? (nf[nf.length - 1] - nf[0]) / (nf.length - 1) : NaN;
    res.formants = { ceilingHz: ceiling, F1: Math.round(Fm[0]), F2: Math.round(Fm[1]), F3: Math.round(Fm[2]), F4: Number.isFinite(Fm[3]) ? Math.round(Fm[3]) : null, B1: Math.round(Bm[0]), B2: Math.round(Bm[1]), B3: Math.round(Bm[2]), dispersionHz: Math.round(disp), vocalTractCm: Number.isFinite(disp) ? +(35000 / (2 * disp)).toFixed(1) : null, sustainedVowel: susF ? { F1: susF[0], F2: susF[1], F3: susF[2], F4: susF[3] || null, sec: +((sus[1] - sus[0]) * hop).toFixed(1) } : null };
  }
  const unv = []; for (let i = 0; i < nF; i++) if (!f0[i] && Iall[i] > noiseDb + 12) unv.push(i);
  res.spectrum = spectral(raw, fs, f0, hop, unv);
  const vI = Iall.filter((v, i) => f0[i]);
  res.dynamics = { levelDbFS: +med(vI).toFixed(1), dynamicRangeDb: +(q(vI, 0.95) - q(vI, 0.05)).toFixed(1), loudnessSdDb: +sd(vI).toFixed(1) };
  const { peaks, pauses } = syllables(Iall.slice(0, nF), f0, hop);
  const speakSec = Iall.filter((v) => v > noiseDb + 10).length * hop;
  res.speech = { syllables: peaks.length, rateSylPerSec: +(peaks.length / res.durationSec).toFixed(2), articulationSylPerSec: +(peaks.length / Math.max(0.5, speakSec)).toFixed(2), pauses: pauses.length, meanPauseSec: pauses.length ? +mean(pauses).toFixed(2) : 0, phonationSec: +speakSec.toFixed(1) };
  res.vibrato = vibrato(f0, hop, runs);
  res.register = registerGuess(res);
  res.voiceType = voiceType(res);
  res.timbre = timbre(res);
  // контур для графика (до 1500 точек)
  const stepC = Math.max(1, Math.ceil(f0.length / 1500)); for (let i = 0; i < f0.length; i += stepC) res.contour.push([+(i * hop).toFixed(2), f0[i] ? +f0[i].toFixed(1) : 0]);
  res.analysisMs = Math.round(performance.now() - t0);
  return res;
}

// ---------- интерпретация ----------
function registerGuess(r) {
  const f = r.pitch.medianHz, h = r.spectrum.h1h2Db, hnr = r.clarity.hnrDb, cpp = r.clarity.cppsDb, j = r.stability.jitterLocal, tilt = r.spectrum.tiltDbOct, vf = r.quality.voicedFraction;
  const sc = { "шёпот": 0, "с придыханием": 0, "штробас (фрай)": 0, "грудной": 0, "микст": 0, "головной": 0, "фальцет": 0 };
  if (vf < 0.15) sc["шёпот"] += 3;
  if (hnr < 9) sc["с придыханием"] += 1.5; if (h > 8) sc["с придыханием"] += 1; if (cpp < 12) sc["с придыханием"] += 1;
  if (f < 80 && j > 1.5) sc["штробас (фрай)"] += 3;
  if (h < 3) sc["грудной"] += 2; if (tilt > -10) sc["грудной"] += 1; if (f < 220) sc["грудной"] += 1;
  if (h >= 2 && h <= 7) sc["микст"] += 1.5; if (f > 200 && f < 450) sc["микст"] += 0.5;
  if (h > 5 && h < 11 && f > 250) sc["головной"] += 1.5;
  if (h >= 10) sc["фальцет"] += 2; if (tilt < -15) sc["фальцет"] += 1; if (f > 300) sc["фальцет"] += 0.5;
  const tot = Object.values(sc).reduce((a, b) => a + Math.max(0, b), 0) || 1;
  const list = Object.entries(sc).map(([k, v]) => [k, Math.round(Math.max(0, v) / tot * 100)]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  return { main: list[0]?.[0] || "—", probabilities: Object.fromEntries(list) };
}
function voiceType(r) {
  const f = r.pitch.medianHz, lo = r.pitch.minHz, hi = r.pitch.maxHz;
  const t = [["бас", 85, 82], ["баритон", 110, 98], ["тенор", 135, 130], ["контральто", 175, 165], ["меццо-сопрано", 200, 196], ["сопрано", 230, 247]];
  let best = t[0], bd = 1e9; for (const z of t) { const d = Math.abs(semis(z[1], f)) + 0.35 * Math.abs(semis(z[2], lo)); if (d < bd) { bd = d; best = z; } }
  return { guess: best[0], basis: `речь ~${note(f)}, нижняя нота ~${note(lo)}, верхняя ~${note(hi)}`, note: "ориентировочно: точнее определяется по распеванию всего диапазона" };
}
function timbre(r) {
  const s = r.spectrum, b = s.bands, clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
  const warm = (b["тело 150–300"] ?? -20) + (b["теплота 300–600"] ?? -20) - (b["присутствие 2–4 к"] ?? -30) - (b["ясность 4–6 к"] ?? -35);
  const warmth = clamp(50 + warm * 1.6);
  const brightness = clamp((s.centroidHz - 500) / 25);
  const breathiness = clamp(50 + (s.h1h2Db - 4) * 5 - (r.clarity.hnrDb - 15) * 3 - (r.clarity.cppsDb - 14) * 2);
  const roughness = clamp((r.stability.jitterLocal || 0) * 25 + (r.stability.shimmerLocal || 0) * 6);
  const sib = clamp(60 + ((b["сибилянты 6–9 к"] ?? -40) + 25) * 3);
  const resonance = clamp(50 + s.singerFormantDb * 2.5 + 20);
  const velvet = clamp(0.45 * warmth + 0.2 * (100 - brightness) + 0.15 * (100 - roughness) + 0.1 * (100 - sib) + 0.1 * (100 - Math.abs(breathiness - 35) * 1.5));
  const words = [];
  words.push(warmth > 62 ? "тёплый" : warmth < 38 ? "холодный/тонкий" : "сбалансированный по теплу");
  words.push(brightness > 60 ? "яркий" : brightness < 30 ? "тёмный" : "умеренно светлый");
  if (breathiness > 60) words.push("с придыханием"); else if (breathiness < 30) words.push("плотный");
  if (roughness > 45) words.push("с хрипотцой/шероховатый"); else words.push("ровный");
  if (sib > 70) words.push("резкие «с/ш»");
  if (resonance > 65) words.push("звонкий, «летящий»");
  return { warmth, brightness, breathiness, roughness, sibilance: sib, resonance, velvet, words, scale: "0–100, условная шкала VortexGram по измерениям выше" };
}

// ---------- рекомендации: как получить нужный голос ----------
export const TARGETS = {
  velvet: "Бархатный", deep: "Глубже и ниже", radio: "Радио/диктор", bright: "Звонче и ярче", soft: "Мягкий, интимный", clear: "Чётче и разборчивее",
  toFemale: "Женский (из мужского)", toMale: "Мужской (из женского)", younger: "Моложе", older: "Старше",
};
export function recommend(r, target) {
  const s = r.spectrum, f = r.pitch.medianHz, out = { target: TARGETS[target], pitchSemitones: 0, formantShift: 1, eq: [], compressor: null, deesser: null, other: [] };
  const body = Math.max(110, Math.min(300, s.bodyPeakHz || 180)), harsh = s.harshPeakHz || 3200, sib = s.sibilancePeakHz || 7000;
  const deess = (dbv) => ({ freqHz: sib, reductionDb: dbv });
  switch (target) {
    case "velvet":
      out.pitchSemitones = f > 150 ? -1 : 0; out.formantShift = 0.97;
      out.eq = [["high-pass", 70, 0, "убрать гул"], ["bell", body, r.timbre?.warmth < 50 ? 4 : 2.5, "тело голоса"], ["bell", 450, -1.5, "убрать «бубнение»"], ["bell", harsh, -3, "убрать резкость (твой пик)"], ["high-shelf", 9000, -2, "мягкий верх"]];
      out.compressor = { ratio: "3:1", attackMs: 15, releaseMs: 120, gainReductionDb: "3–6" }; out.deesser = deess(r.timbre.sibilance > 60 ? 6 : 4);
      out.other = ["лёгкая сатурация (tape/tube) 5–10%", "короткая реверберация plate, 0.8–1.2 с, 8–12% wet", "говорить на 20–30% медленнее, ближе к микрофону (эффект близости добавит низа)"];
      break;
    case "deep":
      out.pitchSemitones = -Math.min(4, Math.max(2, Math.round(semis(95, f) / 2))); out.formantShift = 0.92;
      out.eq = [["bell", Math.round(body * 0.8), 4, "больше низа"], ["bell", harsh, -2, "убрать резкость"], ["high-shelf", 8000, -2, ""]];
      out.compressor = { ratio: "3:1", attackMs: 20, releaseMs: 150, gainReductionDb: "4–6" }; out.deesser = deess(4); break;
    case "radio":
      out.eq = [["high-pass", 80, 0, ""], ["bell", body, 3, "тело"], ["bell", 300, -2, "грязь"], ["bell", 3000, 3, "разборчивость"], ["high-shelf", 10000, 2, "воздух"]];
      out.compressor = { ratio: "4:1", attackMs: 5, releaseMs: 80, gainReductionDb: "6–8" }; out.deesser = deess(5);
      out.other = ["лимитер −1 dBTP", "громкость −16 LUFS (подкаст) / −14 LUFS (видео)"]; break;
    case "bright":
      out.pitchSemitones = 1; out.formantShift = 1.03;
      out.eq = [["high-pass", 100, 0, ""], ["bell", 250, -2, "меньше гула"], ["bell", 3200, 3, "звонкость"], ["high-shelf", 8000, 3, "блеск"]];
      out.compressor = { ratio: "2.5:1", attackMs: 10, releaseMs: 100, gainReductionDb: "3–4" }; out.deesser = deess(5); break;
    case "soft":
      out.eq = [["bell", body, 2, ""], ["bell", harsh, -4, "мягкость"], ["high-shelf", 7000, -3, ""]];
      out.compressor = { ratio: "2:1", attackMs: 25, releaseMs: 200, gainReductionDb: "2–4" }; out.deesser = deess(6);
      out.other = ["говорить тише и с лёгким придыханием", "ближе к микрофону"]; break;
    case "clear":
      out.eq = [["high-pass", 90, 0, ""], ["bell", 350, -3, "убрать муть"], ["bell", 2500, 3, "согласные"], ["bell", 5000, 1.5, ""]];
      out.compressor = { ratio: "3:1", attackMs: 8, releaseMs: 90, gainReductionDb: "4–6" }; out.other = ["шумоподавление 6–10 дБ (без «подводного» звука)"]; break;
    case "toFemale":
      out.pitchSemitones = Math.round(semis(f, 205)); out.formantShift = +(1.12 + Math.max(0, ((r.formants?.vocalTractCm || 17) - 17) * 0.02)).toFixed(2);
      out.eq = [["high-pass", 140, 0, "убрать мужской низ"], ["bell", 220, -3, ""], ["bell", 3500, 2, "светлее"]]; out.other = ["держать интонацию подвижнее (женская речь: разброс 3–5 полутонов)"]; break;
    case "toMale":
      out.pitchSemitones = Math.round(semis(f, 115)); out.formantShift = +(0.88 - Math.max(0, (14.5 - (r.formants?.vocalTractCm || 14.5)) * 0.02)).toFixed(2);
      out.eq = [["bell", 150, 4, "мужской низ"], ["bell", 3000, -2, ""]]; out.other = ["интонация ровнее (мужская речь: разброс 2–3 полутона)"]; break;
    case "younger": out.pitchSemitones = 2; out.formantShift = 1.08; out.eq = [["bell", 3000, 2, ""], ["bell", 200, -2, ""]]; break;
    case "older": out.pitchSemitones = -1; out.formantShift = 0.96; out.eq = [["bell", 4500, -3, ""]]; out.other = ["лёгкая хрипотца/дрожание (tremolo 5 Гц, 2–3%)"]; break;
  }
  out.resultHz = Math.round(f * 2 ** (out.pitchSemitones / 12));
  return out;
}

// ---------- текст для ИИ ----------
const fmt = (v, u = "") => (v == null || Number.isNaN(v) ? "—" : v + u);
export function aiPrompt(takes, goal, target) {
  const L = [];
  L.push("Я измерил свой голос программой VortexGram («Голосовой профиль»: YIN, Burg LPC, HNR Boersma, CPPS, jitter/shimmer по периодам, LTAS). Микрофон устройства, не студийный — абсолютные уровни условные, соотношения точные.");
  if (goal) L.push(`ЦЕЛЬ: ${goal}`);
  for (const t of takes) {
    const r = t.r, p = r.pitch, s = r.spectrum, f = r.formants, st = r.stability;
    L.push(`\n=== Голос «${t.name}» (${r.durationSec} с, качество записи: SNR ${fmt(r.quality.snrDb, " дБ")}) ===`);
    L.push(`Основной тон: медиана ${p.medianHz} Гц (${p.medianNote}), среднее ${p.meanHz} Гц, диапазон ${p.minHz}–${p.maxHz} Гц (${p.minNote}–${p.maxNote}, ${p.rangeSemitones} полутонов), разброс интонации ${p.intonationSdSemitones} полутона.`);
    L.push(`Стабильность: jitter local ${fmt(st.jitterLocal, "%")}, RAP ${fmt(st.jitterRap, "%")}, PPQ5 ${fmt(st.jitterPpq5, "%")}; shimmer local ${fmt(st.shimmerLocal, "%")} (${fmt(st.shimmerDb, " дБ")}), APQ3 ${fmt(st.shimmerApq3, "%")}, APQ5 ${fmt(st.shimmerApq5, "%")}; периодов ${st.n}.`);
    L.push(`Чистота: HNR ${r.clarity.hnrDb} дБ, CPPS ${r.clarity.cppsDb} дБ, H1–H2 ${s.h1h2Db} дБ.`);
    if (f) L.push(`Форманты (медиана): F1 ${f.F1}, F2 ${f.F2}, F3 ${f.F3}${f.F4 ? ", F4 " + f.F4 : ""} Гц; полосы B1 ${f.B1}, B2 ${f.B2}, B3 ${f.B3} Гц; дисперсия ${f.dispersionHz} Гц → длина речевого тракта ≈ ${f.vocalTractCm} см.${f.sustainedVowel ? ` На тянутой гласной: F1 ${f.sustainedVowel.F1}, F2 ${f.sustainedVowel.F2}, F3 ${f.sustainedVowel.F3} Гц.` : ""}`);
    L.push(`Спектр: центроид ${s.centroidHz} Гц, наклон ${s.tiltDbOct} дБ/окт, alpha ratio ${s.alphaRatioDb} дБ, Hammarberg ${s.hammarbergDb} дБ, энергия 2–4 кГц относительно 0–2 кГц ${s.singerFormantDb} дБ. Пик «тела» ${s.bodyPeakHz} Гц, пик резкости ${s.harshPeakHz} Гц${s.sibilancePeakHz ? ", пик сибилянтов " + s.sibilancePeakHz + " Гц" : ""}.`);
    L.push("Полосы (дБ к общей энергии): " + Object.entries(s.bands).filter(([, v]) => v != null).map(([k, v]) => `${k} Гц: ${v}`).join("; ") + ".");
    L.push(`Громкость: ${r.dynamics.levelDbFS} dBFS, динамика ${r.dynamics.dynamicRangeDb} дБ. Речь: ${r.speech.rateSylPerSec} слог/с (артикуляция ${r.speech.articulationSylPerSec}), пауз ${r.speech.pauses}, средняя ${r.speech.meanPauseSec} с.`);
    if (r.vibrato) L.push(`Вибрато: ${r.vibrato.present ? `есть, ${r.vibrato.rateHz} Гц, ±${Math.round(r.vibrato.extentCents / 2)} центов` : "нет"}; стабильность тянутой ноты ${r.vibrato.stabilityCents} центов.`);
    L.push(`Регистр (оценка): ${r.register.main} — ${Object.entries(r.register.probabilities).map(([k, v]) => `${k} ${v}%`).join(", ")}. Тип голоса: ${r.voiceType.guess} (${r.voiceType.basis}).`);
    L.push(`Тембр (0–100): тепло ${r.timbre.warmth}, яркость ${r.timbre.brightness}, придыхание ${r.timbre.breathiness}, шероховатость ${r.timbre.roughness}, сибилянты ${r.timbre.sibilance}, звонкость ${r.timbre.resonance}, «бархатность» ${r.timbre.velvet}. Описание: ${r.timbre.words.join(", ")}.`);
    if (target) { const rc = recommend(r, target); L.push(`Расчёт VortexGram для «${rc.target}»: pitch ${rc.pitchSemitones >= 0 ? "+" : ""}${rc.pitchSemitones} полутонов (→ ~${rc.resultHz} Гц), formant ×${rc.formantShift}; EQ: ${rc.eq.map((e) => `${e[0]} ${e[1]} Гц ${e[2] ? (e[2] > 0 ? "+" : "") + e[2] + " дБ" : ""}`).join(", ")}${rc.compressor ? `; компрессор ${rc.compressor.ratio}, атака ${rc.compressor.attackMs} мс, восстановление ${rc.compressor.releaseMs} мс` : ""}${rc.deesser ? `; де-эссер ${rc.deesser.freqHz} Гц −${rc.deesser.reductionDb} дБ` : ""}.`); }
  }
  L.push("\nЗАДАЧА ДЛЯ ТЕБЯ: на основе этих точных цифр подбери настройки под мою цель: (1) для программы изменения голоса в реальном времени (pitch в полутонах, formant, EQ по частотам в Гц и дБ, компрессор, де-эссер, реверберация); (2) для синтеза/клонирования голоса (ElevenLabs, RVC и т.п. — какие параметры и описание голоса задать); (3) упражнения, чтобы естественно приблизить мой голос к цели. Учитывай мои пики резкости и сибилянтов, а не средние значения.");
  return L.join("\n");
}
