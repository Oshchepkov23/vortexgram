// Анти-OSINT: чистка метаданных из фото/видео перед отправкой и маскировка геолокации.

// ---------- что спрятано в JPEG (EXIF) ----------
export function exifReport(buf) {
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength), found = new Set();
  if (b[0] !== 0xff || b[1] !== 0xd8) return found;
  let o = 2;
  while (o + 4 < b.length && b[o] === 0xff) {
    const marker = b[o + 1], len = v.getUint16(o + 2);
    if (marker === 0xe1 && b[o + 4] === 0x45 && b[o + 5] === 0x78 && b[o + 6] === 0x69 && b[o + 7] === 0x66) parseTiff(o + 10);
    else if (marker === 0xe1) found.add("xmp");
    if (marker === 0xda) break;
    o += 2 + len;
  }
  return found;
  function parseTiff(t) {
    const le = b[t] === 0x49, u16 = (p) => v.getUint16(t + p, le), u32 = (p) => v.getUint32(t + p, le);
    const ifd = (p, depth = 0) => {
      if (depth > 3 || p <= 0 || t + p + 2 > b.length) return;
      const n = u16(p);
      for (let i = 0; i < n; i++) {
        const e = p + 2 + i * 12; if (t + e + 12 > b.length) return;
        const tag = u16(e);
        if (tag === 0x8825) found.add("gps");
        if (tag === 0x010f || tag === 0x0110) found.add("camera");
        if (tag === 0x0131) found.add("software");
        if (tag === 0x9003 || tag === 0x0132) found.add("time");
        if (tag === 0xa431 || tag === 0xa435) found.add("serial");
        if (tag === 0x013b || tag === 0x8298) found.add("author");
        if (tag === 0x8769) ifd(u32(e + 8), depth + 1);
      }
      const next = u32(p + 2 + n * 12); if (next && depth === 0) ifd(next, depth + 1);
    };
    ifd(u32(4));
  }
}
export const LEAK_LABEL = { gps: "📍 GPS-координаты", camera: "📱 модель телефона", time: "🕒 дата и время съёмки", software: "🧩 программа", serial: "🔢 серийный номер", author: "👤 автор", xmp: "📝 скрытые XMP-данные", name: "🏷 имя файла" };

// ---------- фото: перерисовать заново = все метаданные исчезают ----------
export async function cleanImage(file) {
  const leaks = file.type === "image/jpeg" ? exifReport(await file.arrayBuffer()) : new Set(["hidden"]);
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch { bmp = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = URL.createObjectURL(file); }); }
  const w = bmp.width, h = bmp.height, max = 4096, k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const png = file.type === "image/png" && file.size < 3e6;
  const blob = await new Promise((ok) => c.toBlob(ok, png ? "image/png" : "image/jpeg", 0.92));
  return { file: new File([blob], randomName(png ? "png" : "jpg"), { type: blob.type }), leaks };
}

// ---------- видео (MP4/MOV): затереть координаты внутри файла ----------
const ISO6709 = /[+-]\d{1,2}\.\d{2,}[+-]\d{1,3}\.\d{2,}(?:[+-]\d+(?:\.\d+)?)?(?:CRS[A-Za-z0-9_:]+)?\/?/g;
export async function cleanVideo(file) {
  const b = new Uint8Array(await file.arrayBuffer());
  const leaks = new Set(), moov = findBox(b, "moov");
  if (moov) {
    let s = ""; for (let i = moov[0]; i < moov[1]; i++) s += String.fromCharCode(b[i]);
    for (const m of s.matchAll(ISO6709)) { leaks.add("gps"); for (let i = 0; i < m[0].length; i++) { const ch = m[0][i]; if (ch >= "0" && ch <= "9") b[moov[0] + m.index + i] = 48; } }
    scrubKeys(b, moov, s, leaks);
    for (const tag of ["©mak", "©mod", "©swr"]) {
      let at = s.indexOf(tag);
      while (at >= 0) { leaks.add(tag === "©swr" ? "software" : "camera"); const end = Math.min(at + 4 + 64, moov[1] - moov[0]); for (let i = at + 8; i < end; i++) { const c = b[moov[0] + i]; if (c >= 32 && c < 127) b[moov[0] + i] = 32; else break; } at = s.indexOf(tag, at + 4); }
    }
  }
  const ext = (file.name.split(".").pop() || "mp4").toLowerCase();
  return { file: new File([b], randomName(ext), { type: file.type || "video/mp4" }), leaks };
}
// QuickTime метаданные: список ключей (keys) + значения (ilst). Затираем модель, программу, место, время.
function scrubKeys(b, moov, s, leaks) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), base = moov[0];
  const ki = s.indexOf("keys"), li = s.indexOf("ilst");
  if (ki < 4 || li < 4) return;
  const kStart = base + ki - 4, kSize = v.getUint32(kStart), names = [];
  let o = kStart + 16; const count = v.getUint32(kStart + 12);
  for (let i = 0; i < count && o + 8 <= kStart + kSize; i++) {
    const sz = v.getUint32(o); let n = ""; for (let j = o + 8; j < o + sz; j++) n += String.fromCharCode(b[j]);
    names.push(n); o += sz; if (sz < 8) break;
  }
  const lStart = base + li - 4, lEnd = lStart + v.getUint32(lStart);
  for (o = lStart + 8; o + 8 <= lEnd;) {
    const sz = v.getUint32(o), idx = v.getUint32(o + 4) - 1, name = (names[idx] || "").toLowerCase();
    if (sz < 8) break;
    let kind = /location|iso6709/.test(name) ? "gps" : /make|model/.test(name) ? "camera" : /software/.test(name) ? "software" : /creationdate|date/.test(name) ? "time" : "";
    if (kind) {
      const d = o + 8; // вложенный бокс 'data'
      if (d + 16 <= o + sz && String.fromCharCode(b[d + 4], b[d + 5], b[d + 6], b[d + 7]) === "data") {
        const vs = d + 16, ve = d + v.getUint32(d);
        for (let j = vs; j < ve && j < o + sz; j++) b[j] = kind === "time" || kind === "gps" ? (b[j] >= 48 && b[j] <= 57 ? 48 : b[j]) : 32;
        leaks.add(kind);
      }
    }
    o += sz;
  }
}

function findBox(b, name) { // верхний уровень MP4
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let o = 0;
  while (o + 8 <= b.length) {
    let size = v.getUint32(o); const t = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
    if (size === 1 && o + 16 <= b.length) size = Number(v.getBigUint64(o + 8)); else if (size === 0) size = b.length - o;
    if (size < 8) return null;
    if (t === name) return [o, Math.min(b.length, o + size)];
    o += size;
  }
  return null;
}
function randomName(ext) { return "file_" + Math.random().toString(36).slice(2, 10) + "." + ext; }

export async function cleanFile(file) {
  try {
    if (/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) return await cleanImage(file);
    if (/^video\//.test(file.type) || /\.(mp4|mov|m4v)$/i.test(file.name)) return await cleanVideo(file);
  } catch (e) { console.warn("clean failed", e); }
  return { file, leaks: new Set(), untouched: true };
}

// ---------- маскировка геолокации ----------
export const CITIES = { "Київ": [50.4501, 30.5234], "Львів": [49.8397, 24.0297], "Одеса": [46.4825, 30.7233], "Дніпро": [48.4647, 35.0462],
  "Харків": [49.9935, 36.2304], "Ужгород": [48.6208, 22.2879], "Варшава": [52.2297, 21.0122], "Краків": [50.0647, 19.945], "Берлін": [52.52, 13.405],
  "Прага": [50.0755, 14.4378], "Відень": [48.2082, 16.3738], "Лондон": [51.5074, -0.1278], "Нью-Йорк": [40.7128, -74.006], "Токіо": [35.6762, 139.6503] };

// случайная точка на расстоянии от r/2 до r км — чтобы точное место было не вычислить
export function maskPoint(lat, lon, km) {
  const ang = Math.random() * 2 * Math.PI, d = km * (0.5 + Math.random() * 0.5);
  const dLat = (d / 111.32) * Math.cos(ang), dLon = (d / (111.32 * Math.cos(lat * Math.PI / 180))) * Math.sin(ang);
  return [+(lat + dLat).toFixed(4), +(lon + dLon).toFixed(4)];
}

// ---------- текст: не выдаёт ли сообщение место ----------
const GEO_TEXT = /(-?\d{1,2}\.\d{4,})\s*[,;\s]\s*(-?\d{1,3}\.\d{4,})|maps\.(google|apple)\.|goo\.gl\/maps|maps\.app\.goo\.gl|openstreetmap\.org\/.*(#map=|mlat=)|[?&](ll|q|daddr|saddr)=-?\d+\.\d+,-?\d+\.\d+/i;
export function textLeaks(t) { return GEO_TEXT.test(t); }
