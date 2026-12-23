// VortexGram — читатель QR-кодов с камеры, полностью офлайн (без библиотек и интернета).
// Нужен для «📡 Рядом»: устройства обмениваются данными соединения, показывая друг другу QR.
// Алгоритм как в ZXing: адаптивная бинаризация → поиск трёх «глазков» (1:1:3:1:1) → выравнивающий узор →
// перспективное преобразование → формат/версия (BCH) → снятие маски → блоки → Рида–Соломона → режимы данных.
// Поддерживаются версии 1–20 (до ~850 байт) — этого с запасом хватает.
const RS=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16]];
const ALIGN=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94]];

// ---------- GF(256) и Рида–Соломон ----------
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
{ let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; }
const gmul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
const gdiv = (a, b) => (a ? EXP[(LOG[a] + 255 - LOG[b]) % 255] : 0);
const peval = (p, x) => { let y = 0; for (let i = p.length - 1; i >= 0; i--) y = gmul(y, x) ^ p[i]; return y; }; // p — младшие степени первыми
export function rsCorrect(cw, ec) {
  const n = cw.length, S = [];
  let bad = false;
  for (let i = 0; i < ec; i++) { let s = 0; for (let k = 0; k < n; k++) s = gmul(s, EXP[i]) ^ cw[k]; S.push(s); if (s) bad = true; }
  if (!bad) return 0;
  let C = [1], B = [1], L = 0, m = 1, b = 1;
  for (let r = 0; r < ec; r++) {
    let d = S[r]; for (let i = 1; i <= L; i++) d ^= gmul(C[i] || 0, S[r - i]);
    if (!d) { m++; continue; }
    const coef = gdiv(d, b), T = C.slice(), need = B.length + m;
    while (C.length < need) C.push(0);
    for (let i = 0; i < B.length; i++) C[i + m] ^= gmul(coef, B[i]);
    if (2 * L <= r) { L = r + 1 - L; B = T; b = d; m = 1; } else m++;
  }
  while (C.length > 1 && !C[C.length - 1]) C.pop();
  if (C.length - 1 !== L || 2 * L > ec) return -1;
  const om = new Array(ec).fill(0);
  for (let i = 0; i < ec; i++) for (let j = 0; j < C.length && i + j < ec; j++) om[i + j] ^= gmul(S[i], C[j]);
  const dC = C.map((v, i) => (i % 2 === 1 ? v : 0)).slice(1); // формальная производная
  let found = 0;
  for (let p = 0; p < n; p++) {
    const xinv = EXP[(255 - p) % 255];
    if (peval(C, xinv)) continue;
    const X = EXP[p], den = peval(dC, xinv); if (!den) return -1;
    cw[n - 1 - p] ^= gmul(X, gdiv(peval(om, xinv), den)); found++;
  }
  return found === L ? found : -1;
}

// ---------- BCH: формат и версия ----------
const bchDigit = (d) => { let n = 0; while (d) { n++; d >>>= 1; } return n; };
const bch = (data, g, shift) => { let d = data << shift; const gd = bchDigit(g); while (bchDigit(d) - gd >= 0) d ^= g << (bchDigit(d) - gd); return (data << shift) | d; };
const FORMATS = Array.from({ length: 32 }, (_, d) => [bch(d, 0x537, 10) ^ 0x5412, d]);
const VERSIONS = Array.from({ length: 34 }, (_, i) => [bch(i + 7, 0x1f25, 12), i + 7]);
const ham = (a, b) => { let x = a ^ b, n = 0; while (x) { n += x & 1; x >>>= 1; } return n; };
const best = (tab, ...vals) => { let r = null, bd = 99; for (const v of vals) for (const [c, d] of tab) { const h = ham(c, v); if (h < bd) { bd = h; r = d; } } return bd <= 3 ? r : null; };

// ---------- бинаризация (локальное среднее по интегральному изображению) ----------
function binarize(gray, w, h) {
  const I = new Uint32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += gray[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
  const r = Math.max(8, Math.round(Math.min(w, h) / 16)), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const s = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0];
      const mean = s / ((x1 - x0) * (y1 - y0));
      out[y * w + x] = gray[y * w + x] < mean * 0.92 - 2 ? 1 : 0;
    }
  }
  return out;
}

// ---------- поиск «глазков» ----------
function ratioOk(c, tol = 0.55) {
  const tot = c[0] + c[1] + c[2] + c[3] + c[4]; if (tot < 7) return false;
  const m = tot / 7, v = m * tol;
  return Math.abs(c[0] - m) < v && Math.abs(c[1] - m) < v && Math.abs(c[2] - 3 * m) < 3 * v && Math.abs(c[3] - m) < v && Math.abs(c[4] - m) < v;
}
function crossCheck(B, w, h, cx, cy, dx, dy, maxCount) {
  const at = (k) => { const x = Math.round(cx + dx * k), y = Math.round(cy + dy * k); return x < 0 || y < 0 || x >= w || y >= h ? -1 : B[y * w + x]; };
  const c = [0, 0, 0, 0, 0]; let k = 0;
  while (at(k) === 1) { c[2]++; k--; } if (at(k) === -1) return null;
  while (at(k) === 0 && c[1] <= maxCount) { c[1]++; k--; } if (at(k) !== 1 || c[1] > maxCount) return null;
  while (at(k) === 1 && c[0] <= maxCount) { c[0]++; k--; } if (c[0] > maxCount) return null;
  k = 1;
  while (at(k) === 1) { c[2]++; k++; } if (at(k) === -1) return null;
  while (at(k) === 0 && c[3] <= maxCount) { c[3]++; k++; } if (at(k) !== 1 || c[3] > maxCount) return null;
  while (at(k) === 1 && c[4] <= maxCount) { c[4]++; k++; } if (c[4] > maxCount) return null;
  if (!ratioOk(c, 0.7)) return null;
  return { off: k - c[4] - c[3] - c[2] / 2, tot: c.reduce((a, b) => a + b, 0) };
}
function findFinders(B, w, h) {
  const cands = [];
  const runs = new Int32Array(w + 2), cols = new Uint8Array(w + 2), starts = new Int32Array(w + 2);
  for (let y = 0; y < h; y++) {
    let n = 0, prev = -1;
    for (let x = 0; x < w; x++) { const v = B[y * w + x]; if (v !== prev) { cols[n] = v; starts[n] = x; runs[n] = 1; n++; prev = v; } else runs[n - 1]++; }
    for (let i = 0; i + 4 < n; i++) {
      if (cols[i] !== 1) continue;
      const c = [runs[i], runs[i + 1], runs[i + 2], runs[i + 3], runs[i + 4]];
      if (!ratioOk(c)) continue;
      const tot = c[0] + c[1] + c[2] + c[3] + c[4], cx = starts[i + 2] + c[2] / 2;
      const vchk = crossCheck(B, w, h, cx, y, 0, 1, c[2] * 2);
      if (!vchk || Math.abs(vchk.tot - tot) > tot * 0.5) continue;
      const cy = y + vchk.off, hchk = crossCheck(B, w, h, cx, cy, 1, 0, c[2] * 2);
      if (!hchk) continue;
      const fx = cx + hchk.off, size = (hchk.tot + vchk.tot) / 14;
      const near = cands.find((p) => Math.hypot(p.x - fx, p.y - cy) < size * 2.5 && Math.abs(p.size - size) < size * 0.6);
      if (near) { near.x = (near.x * near.n + fx) / (near.n + 1); near.y = (near.y * near.n + cy) / (near.n + 1); near.size = (near.size * near.n + size) / (near.n + 1); near.n++; }
      else cands.push({ x: fx, y: cy, size, n: 1 });
    }
  }
  const maxN = Math.max(0, ...cands.map((c) => c.n));
  const pool = cands.filter((c) => c.n >= Math.max(2, maxN * 0.25)).sort((a, b) => b.n - a.n).slice(0, 12);
  let bestT = null, bs = 1e9;
  for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) for (let k = j + 1; k < pool.length; k++) {
    const p = [pool[i], pool[j], pool[k]], sz = p.map((q) => q.size), ms = Math.max(...sz) / Math.min(...sz);
    if (ms > 1.6) continue;
    const d = [Math.hypot(p[1].x - p[2].x, p[1].y - p[2].y), Math.hypot(p[0].x - p[2].x, p[0].y - p[2].y), Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)];
    const hi = d.indexOf(Math.max(...d)), legs = d.filter((_, q) => q !== hi);
    const hyp = d[hi], pyth = Math.abs(hyp * hyp - legs[0] * legs[0] - legs[1] * legs[1]) / (hyp * hyp), iso = Math.abs(legs[0] - legs[1]) / Math.max(...legs);
    if (pyth > 0.35 || iso > 0.4 || legs[0] < 8 * sz[0]) continue;
    const score = pyth + iso + 2 * (ms - 1) - 0.5 * Math.min(p[0].n, p[1].n, p[2].n) / Math.max(1, maxN);
    if (score < bs) { bs = score; bestT = { p, hi }; }
  }
  if (!bestT) return null;
  const { p, hi } = bestT, tl = p[hi], o = p.filter((_, q) => q !== hi);
  let [tr, bl] = o; if ((tr.x - tl.x) * (bl.y - tl.y) - (tr.y - tl.y) * (bl.x - tl.x) < 0) [tr, bl] = [bl, tr];
  return { tl, tr, bl };
}
function findAlign(B, w, h, ex, ey, mod, U, V) {
  for (const k of [4, 8, 12, 16]) { const r = findAlignR(B, w, h, ex, ey, mod, U, V, k); if (r) return r; } // зону поиска расширяю постепенно
  return null;
}
function findAlignR(B, w, h, ex, ey, mod, U, V, k) {
  const R = Math.round(mod * k), cands = [];
  for (let y = Math.max(0, Math.round(ey - R)); y < Math.min(h, ey + R); y++) {
    for (let x = Math.max(1, Math.round(ex - R)); x < Math.min(w - 1, ex + R); x++) {
      if (B[y * w + x] !== 1 || B[y * w + x - 1] !== 0) continue;
      let a = 0; while (x + a < w && B[y * w + x + a] === 1) a++;
      if (Math.abs(a - mod) > mod * 0.6) continue;
      let wl = 0; while (x - 1 - wl >= 0 && B[y * w + x - 1 - wl] === 0) wl++;
      let wr = 0; while (x + a + wr < w && B[y * w + x + a + wr] === 0) wr++;
      if (Math.abs(wl - mod) > mod * 0.6 || Math.abs(wr - mod) > mod * 0.6) continue;
      const cx = x + a / 2, v = crossCheckAlign(B, w, h, cx, y, mod);
      if (v != null && ringOk(B, w, h, cx, v, U, V)) cands.push({ x: cx, y: v, d: Math.hypot(cx - ex, v - ey) });
    }
  }
  cands.sort((a, b) => a.d - b.d); return cands[0] || null;
}
// проверка всего узора 5×5: центр чёрный, кольцо на 1 модуль — белое, кольцо на 2 — чёрное (по осям кода)
function ringOk(B, w, h, cx, cy, U, V) {
  const px = (a, b) => { const x = Math.round(cx + U[0] * a + V[0] * b), y = Math.round(cy + U[1] * a + V[1] * b); return x < 0 || y < 0 || x >= w || y >= h ? -1 : B[y * w + x]; };
  let bad = 0;
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (px(a, b) !== 0) bad++;
  for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [2, -2], [-2, 2], [2, 1], [1, 2], [-2, -1], [-1, -2]]) if (px(a, b) !== 1) bad++;
  return bad <= 3 && px(0, 0) === 1;
}
function crossCheckAlign(B, w, h, cx, y, mod) {
  const x = Math.round(cx), at = (yy) => (yy < 0 || yy >= h ? -1 : B[yy * w + x]);
  let up = 0; while (at(y - up) === 1) up++; let dn = 1; while (at(y + dn) === 1) dn++;
  const blk = up + dn - 1; if (Math.abs(blk - mod) > mod * 0.6) return null;
  let wu = 0; while (at(y - up - wu) === 0) wu++; let wd = 0; while (at(y + dn + wd) === 0) wd++;
  if (Math.abs(wu - mod) > mod * 0.7 || Math.abs(wd - mod) > mod * 0.7) return null;
  return y - up + blk / 2;
}

// ---------- перспектива ----------
function homography(src, dst) { // 4 и больше точек: метод наименьших квадратов (нормальные уравнения 8×8)
  const A = [], bb = [];
  if (src.length > 4) {
    const R = [];
    for (let i = 0; i < src.length; i++) { const [x, y] = src[i], [u, v] = dst[i]; R.push([[x, y, 1, 0, 0, 0, -u * x, -u * y], u], [[0, 0, 0, x, y, 1, -v * x, -v * y], v]); }
    for (let i = 0; i < 8; i++) { const row = new Array(8).fill(0); let rhs = 0; for (const [r, t] of R) { for (let j = 0; j < 8; j++) row[j] += r[i] * r[j]; rhs += r[i] * t; } A.push(row); bb.push(rhs); }
    return solve8(A, bb);
  }
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); bb.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); bb.push(v);
  }
  return solve8(A, bb);
}
function solve8(A, bb) {
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [bb[c], bb[p]] = [bb[p], bb[c]];
    if (Math.abs(A[c][c]) < 1e-12) return null;
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; bb[r] -= f * bb[c]; }
  }
  const hh = bb.map((v, i) => v / A[i][i]);
  return (x, y) => { const d = hh[6] * x + hh[7] * y + 1; return [(hh[0] * x + hh[1] * y + hh[2]) / d, (hh[3] * x + hh[4] * y + hh[5]) / d]; };
}

// ---------- чтение матрицы ----------
function funcMask(dim, ver) {
  const F = new Uint8Array(dim * dim), set = (x, y, ww, hh) => { for (let j = y; j < y + hh; j++) for (let i = x; i < x + ww; i++) if (i >= 0 && j >= 0 && i < dim && j < dim) F[j * dim + i] = 1; };
  set(0, 0, 9, 9); set(dim - 8, 0, 8, 9); set(0, dim - 8, 9, 8);
  const al = ALIGN[ver - 1] || [], mx = al.length;
  for (let x = 0; x < mx; x++) for (let y = 0; y < mx; y++) { if ((x === 0 && (y === 0 || y === mx - 1)) || (x === mx - 1 && y === 0)) continue; set(al[y] - 2, al[x] - 2, 5, 5); }
  set(6, 9, 1, dim - 17); set(9, 6, dim - 17, 1);
  if (ver > 6) { set(dim - 11, 0, 3, 6); set(0, dim - 11, 6, 3); }
  return F;
}
const MASKS = [(i, j) => (i + j) % 2 === 0, (i) => i % 2 === 0, (i, j) => j % 3 === 0, (i, j) => (i + j) % 3 === 0, (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0, (i, j) => ((i * j) % 2) + ((i * j) % 3) === 0, (i, j) => (((i * j) % 2) + ((i * j) % 3)) % 2 === 0, (i, j) => (((i + j) % 2) + ((i * j) % 3)) % 2 === 0];
function decodeMatrix(M, dim) {
  const g = (x, y) => M[y * dim + x];
  let f1 = 0, f2 = 0;
  for (let i = 0; i < 6; i++) f1 = (f1 << 1) | g(i, 8);
  f1 = (f1 << 1) | g(7, 8); f1 = (f1 << 1) | g(8, 8); f1 = (f1 << 1) | g(8, 7);
  for (let j = 5; j >= 0; j--) f1 = (f1 << 1) | g(8, j);
  for (let j = dim - 1; j >= dim - 7; j--) f2 = (f2 << 1) | g(8, j);
  for (let i = dim - 8; i < dim; i++) f2 = (f2 << 1) | g(i, 8);
  const fmt = best(FORMATS, f1, f2); if (fmt == null) return null;
  const ecl = [1, 0, 3, 2][fmt >> 3], mask = fmt & 7; // биты EC: 01=L 00=M 11=Q 10=H → индекс таблицы L,M,Q,H
  let ver = (dim - 17) / 4;
  if (ver >= 7) {
    let v1 = 0, v2 = 0;
    for (let j = 5; j >= 0; j--) for (let i = dim - 9; i >= dim - 11; i--) v1 = (v1 << 1) | g(i, j);
    for (let i = 5; i >= 0; i--) for (let j = dim - 9; j >= dim - 11; j--) v2 = (v2 << 1) | g(i, j);
    const vv = best(VERSIONS, v1, v2); if (vv != null && vv !== ver) return null; // размер и версия не сходятся
  }
  if (ver < 1 || ver > 20) return null;
  const F = funcMask(dim, ver), mf = MASKS[mask], raw = [];
  let up = true, cur = 0, nb = 0;
  for (let j = dim - 1; j > 0; j -= 2) {
    if (j === 6) j--;
    for (let c = 0; c < dim; c++) {
      const i = up ? dim - 1 - c : c;
      for (let col = 0; col < 2; col++) {
        const x = j - col; if (F[i * dim + x]) continue;
        cur = (cur << 1) | (g(x, i) ^ (mf(i, x) ? 1 : 0)); if (++nb === 8) { raw.push(cur); cur = 0; nb = 0; }
      }
    }
    up = !up;
  }
  const t = RS[(ver - 1) * 4 + ecl], blocks = [];
  for (let q = 0; q < t.length; q += 3) for (let n = 0; n < t[q]; n++) blocks.push({ total: t[q + 1], data: t[q + 2], cw: [] });
  const maxD = Math.max(...blocks.map((b) => b.data)), ecN = blocks[0].total - blocks[0].data;
  let off = 0;
  for (let i = 0; i < maxD; i++) for (const b of blocks) if (i < b.data) b.cw.push(raw[off++]);
  for (let i = 0; i < ecN; i++) for (const b of blocks) b.cw.push(raw[off++]);
  const data = [];
  for (const b of blocks) { if (b.cw.some((v) => v === undefined)) return null; if (rsCorrect(b.cw, ecN) < 0) return null; data.push(...b.cw.slice(0, b.data)); }
  return parseData(data, ver);
}
function parseData(bytes, ver) {
  let pos = 0; const bits = (n) => { let v = 0; for (let i = 0; i < n; i++) { const by = bytes[(pos >> 3)]; if (by === undefined) throw new Error("eof"); v = (v << 1) | ((by >> (7 - (pos & 7))) & 1); pos++; } return v; };
  const sz = ver < 10 ? 0 : ver < 27 ? 1 : 2, out = [];
  const AL = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
  try {
    while (pos + 4 <= bytes.length * 8) {
      const mode = bits(4);
      if (mode === 0) break;
      if (mode === 4) { const n = bits([8, 16, 16][sz]); for (let i = 0; i < n; i++) out.push(bits(8)); }
      else if (mode === 1) { let n = bits([10, 12, 14][sz]); while (n >= 3) { const v = bits(10); out.push(...String(v).padStart(3, "0").split("").map((ch) => ch.charCodeAt(0))); n -= 3; } if (n === 2) out.push(...String(bits(7)).padStart(2, "0").split("").map((ch) => ch.charCodeAt(0))); else if (n === 1) out.push(String(bits(4)).charCodeAt(0)); }
      else if (mode === 2) { let n = bits([9, 11, 13][sz]); while (n >= 2) { const v = bits(11); out.push(AL.charCodeAt(Math.floor(v / 45)), AL.charCodeAt(v % 45)); n -= 2; } if (n) out.push(AL.charCodeAt(bits(6))); }
      else if (mode === 7) { bits(8); }
      else break;
    }
  } catch { if (!out.length) return null; }
  return new TextDecoder().decode(new Uint8Array(out));
}

// ---------- главное ----------
export function decodeQR(img) {
  let { data, width: w, height: h } = img;
  const gray = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) gray[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
  for (const inv of [false, true]) {
    if (inv) for (let i = 0; i < gray.length; i++) gray[i] = 255 - gray[i]; // светлый код на тёмном фоне
    const B = binarize(gray, w, h), f = findFinders(B, w, h); if (!f) continue;
    const { tl, tr, bl } = f;
    // размер модуля меряю вдоль осей самого кода (код может быть повёрнут)
    const dTR = Math.hypot(tr.x - tl.x, tr.y - tl.y), dBL = Math.hypot(bl.x - tl.x, bl.y - tl.y);
    const ux = (tr.x - tl.x) / dTR, uy = (tr.y - tl.y) / dTR, vx = (bl.x - tl.x) / dBL, vy = (bl.y - tl.y) / dBL;
    const along = (p, dx, dy) => crossCheck(B, w, h, p.x, p.y, dx, dy, p.size * 6)?.tot;
    const mU = [along(tl, ux, uy), along(tr, ux, uy)].filter(Boolean), mV = [along(tl, vx, vy), along(bl, vx, vy)].filter(Boolean);
    const modU = mU.length ? mU.reduce((a, b) => a + b) / mU.length / 7 : tl.size, modV = mV.length ? mV.reduce((a, b) => a + b) / mV.length / 7 : tl.size;
    const mod = (modU + modV) / 2;
    const est = Math.round((dTR / modU + dBL / modV) / 2) + 7;
    const tries = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8, -8].map((d) => est + d).filter((d) => (d - 17) % 4 === 0);
    for (const dim0 of tries) {
      if (dim0 < 21 || dim0 > 97) continue;
      const dim = dim0, ver = (dim - 17) / 4;
      const src = [[3.5, 3.5], [dim - 3.5, 3.5], [3.5, dim - 3.5]], dst = [[tl.x, tl.y], [tr.x, tr.y], [bl.x, bl.y]];
      let H;
      if (ver >= 2) {
        const u = (dim - 10) / (dim - 7), ex = tl.x + (tr.x - tl.x) * u + (bl.x - tl.x) * u, ey = tl.y + (tr.y - tl.y) * u + (bl.y - tl.y) * u;
        const U = [(tr.x - tl.x) / (dim - 7), (tr.y - tl.y) / (dim - 7)], V = [(bl.x - tl.x) / (dim - 7), (bl.y - tl.y) / (dim - 7)];
        const al = findAlign(B, w, h, ex, ey, mod, U, V);
        H = homography([...src, [dim - 6.5, dim - 6.5]], [...dst, al ? [al.x, al.y] : [ex, ey]]);
      } else H = homography([...src, [dim - 3.5, dim - 3.5]], [...dst, [tr.x + bl.x - tl.x, tr.y + bl.y - tl.y]]);
      if (!H) continue;
      // уточнение: нахожу ВСЕ выравнивающие узоры по предсказанию и пересчитываю перспективу по всем точкам
      if (ver >= 2) {
        const al = ALIGN[ver - 1], S2 = [[3.5, 3.5], [dim - 3.5, 3.5], [3.5, dim - 3.5]], D2 = [[tl.x, tl.y], [tr.x, tr.y], [bl.x, bl.y]];
        for (let a = 0; a < al.length; a++) for (let b = 0; b < al.length; b++) {
          if ((a === 0 && (b === 0 || b === al.length - 1)) || (a === al.length - 1 && b === 0)) continue;
          const mx = al[a] + 0.5, my = al[b] + 0.5, [px, py] = H(mx, my), [qx, qy] = H(mx + 1, my), [rx, ry] = H(mx, my + 1);
          const U2 = [qx - px, qy - py], V2 = [rx - px, ry - py], m2 = Math.hypot(...U2);
          let bestP = null, bd = 1e9;
          for (let dy = -Math.round(m2 * 2); dy <= m2 * 2; dy++) for (let dx = -Math.round(m2 * 2); dx <= m2 * 2; dx++) {
            const x = Math.round(px + dx), y = Math.round(py + dy); if (x < 0 || y < 0 || x >= w || y >= h || B[y * w + x] !== 1) continue;
            if (!ringOk(B, w, h, x, y, U2, V2)) continue;
            const d = dx * dx + dy * dy; if (d < bd) { bd = d; bestP = [x, y]; }
          }
          if (bestP) { // центр чёрного квадратика: середина по обеим осям
            let [x, y] = bestP, l = 0, r = 0, u = 0, d = 0;
            while (B[y * w + x - l - 1] === 1) l++; while (B[y * w + x + r + 1] === 1) r++; while (B[(y - u - 1) * w + x] === 1) u++; while (B[(y + d + 1) * w + x] === 1) d++;
            S2.push([mx, my]); D2.push([x + (r - l) / 2, y + (d - u) / 2]);
          }
        }
        if (S2.length >= 5) { const H2 = homography(S2, D2); if (H2) H = H2; }
      }
      const M = new Uint8Array(dim * dim);
      for (let y = 0; y < dim; y++) for (let x = 0; x < dim; x++) {
        const [px, py] = H(x + 0.5, y + 0.5), ix = Math.round(px), iy = Math.round(py);
        M[y * dim + x] = ix < 0 || iy < 0 || ix >= w || iy >= h ? 0 : B[iy * w + ix];
      }
      const r = decodeMatrix(M, dim); if (r != null) return r;
    }
  }
  return null;
}
