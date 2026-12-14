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
// [широта, долгота, радиус города в км]
export const PLACES = {
  "Україна": { "Київ": [50.4501, 30.5234, 9], "Львів": [49.8397, 24.0297, 5], "Одеса": [46.4825, 30.7233, 6], "Дніпро": [48.4647, 35.0462, 7],
    "Харків": [49.9935, 36.2304, 8], "Запоріжжя": [47.8388, 35.1396, 7], "Вінниця": [49.2331, 28.4682, 4], "Полтава": [49.5883, 34.5514, 4],
    "Черкаси": [49.4444, 32.0598, 4], "Житомир": [50.2547, 28.6587, 4], "Хмельницький": [49.4229, 26.9871, 4], "Рівне": [50.6199, 26.2516, 4],
    "Луцьк": [50.7472, 25.3254, 4], "Тернопіль": [49.5535, 25.5948, 3], "Івано-Франківськ": [48.9226, 24.7111, 3], "Чернівці": [48.2915, 25.9403, 3],
    "Ужгород": [48.6208, 22.2879, 3], "Миколаїв": [46.975, 31.9946, 5], "Чернігів": [51.4982, 31.2893, 4], "Суми": [50.9077, 34.7981, 4], "Кропивницький": [48.5079, 32.2623, 4] },
  "Польща": { "Варшава": [52.2297, 21.0122, 9], "Краків": [50.0647, 19.945, 6], "Вроцлав": [51.1079, 17.0385, 6], "Гданськ": [54.352, 18.6466, 6], "Познань": [52.4064, 16.9252, 5] },
  "Чехія": { "Прага": [50.0755, 14.4378, 7], "Брно": [49.1951, 16.6068, 5] },
  "Словаччина": { "Братислава": [48.1486, 17.1077, 5] },
  "Угорщина": { "Будапешт": [47.4979, 19.0402, 7] },
  "Румунія": { "Бухарест": [44.4268, 26.1025, 7] },
  "Молдова": { "Кишинів": [47.0105, 28.8638, 5] },
  "Німеччина": { "Берлін": [52.52, 13.405, 10], "Мюнхен": [48.1351, 11.582, 7], "Гамбург": [53.5511, 9.9937, 8], "Франкфурт": [50.1109, 8.6821, 5] },
  "Австрія": { "Відень": [48.2082, 16.3738, 7] },
  "Швейцарія": { "Цюрих": [47.3769, 8.5417, 4], "Женева": [46.2044, 6.1432, 3] },
  "Нідерланди": { "Амстердам": [52.3676, 4.9041, 5] },
  "Бельгія": { "Брюссель": [50.8503, 4.3517, 5] },
  "Франція": { "Париж": [48.8566, 2.3522, 6], "Ніцца": [43.7102, 7.262, 4] },
  "Іспанія": { "Мадрид": [40.4168, -3.7038, 8], "Барселона": [41.3874, 2.1686, 6] },
  "Португалія": { "Лісабон": [38.7223, -9.1393, 5] },
  "Італія": { "Рим": [41.9028, 12.4964, 8], "Мілан": [45.4642, 9.19, 6] },
  "Велика Британія": { "Лондон": [51.5074, -0.1278, 12], "Манчестер": [53.4808, -2.2426, 5] },
  "Ірландія": { "Дублін": [53.3498, -6.2603, 5] },
  "Скандинавія": { "Стокгольм": [59.3293, 18.0686, 6], "Осло": [59.9139, 10.7522, 5], "Копенгаген": [55.6761, 12.5683, 5], "Гельсінкі": [60.1699, 24.9384, 5] },
  "Балтія": { "Вільнюс": [54.6872, 25.2797, 5], "Рига": [56.9496, 24.1052, 5], "Таллінн": [59.437, 24.7536, 4] },
  "Грузія": { "Тбілісі": [41.7151, 44.8271, 6], "Батумі": [41.6168, 41.6367, 3] },
  "Туреччина": { "Стамбул": [41.0082, 28.9784, 12], "Анталья": [36.8969, 30.7133, 6] },
  "ОАЕ": { "Дубай": [25.2048, 55.2708, 10] },
  "США": { "Нью-Йорк": [40.7128, -74.006, 10], "Лос-Анджелес": [34.0522, -118.2437, 12], "Маямі": [25.7617, -80.1918, 6], "Чикаго": [41.8781, -87.6298, 9] },
  "Канада": { "Торонто": [43.6532, -79.3832, 9], "Ванкувер": [49.2827, -123.1207, 6] },
  "Японія": { "Токіо": [35.6762, 139.6503, 12] },
  "Таїланд": { "Бангкок": [13.7563, 100.5018, 10] },
  "Австралія": { "Сідней": [-33.8688, 151.2093, 10] },
};
export function findPlace(name) { for (const [country, cities] of Object.entries(PLACES)) if (cities[name]) return { country, city: name, lat: cities[name][0], lon: cities[name][1], r: cities[name][2] }; return null; }

// детерминированный «шум»: одна и та же зона + один и тот же чат = одна и та же точка.
// Поэтому собеседник не вычислит тебя «усреднением», даже если ты отправишь место 100 раз.
function seeded(str) { let h = 2166136261 >>> 0; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const KM_LAT = 111.32;
function offset(lat, lon, dKm, ang) { return [lat + (dKm / KM_LAT) * Math.cos(ang), lon + (dKm / (KM_LAT * Math.cos(lat * Math.PI / 180))) * Math.sin(ang)]; }
export function distanceKm(a, b) { const R = 6371, t = Math.PI / 180, dLat = (b[0] - a[0]) * t, dLon = (b[1] - a[1]) * t;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * t) * Math.cos(b[0] * t) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }

// 1) настоящая точка «прилипает» к клетке сетки размером km — внутри клетки все места одинаковы;
// 2) от центра клетки — постоянный (для этого чата) сдвиг на 35–75% размера клетки.
export function maskStable(lat, lon, km, secret, chatKey) {
  const cellLat = km / KM_LAT, gy = Math.floor(lat / cellLat), cLat = (gy + 0.5) * cellLat;
  const cellLon = km / (KM_LAT * Math.cos(cLat * Math.PI / 180)), gx = Math.floor(lon / cellLon), cLon = (gx + 0.5) * cellLon;
  const rnd = seeded(`${secret}|${chatKey}|${km}|${gy}|${gx}`);
  // несколько заранее определённых для этой зоны кандидатов; берём первый, который не слишком близко к тебе
  let best = null;
  for (let i = 0; i < 6; i++) {
    const p = offset(cLat, cLon, km * (0.35 + rnd() * 0.4), rnd() * 2 * Math.PI);
    if (!best) best = p;
    if (distanceKm([lat, lon], p) >= km * 0.4) { best = p; break; }
  }
  return [+best[0].toFixed(5), +best[1].toFixed(5)];
}
// случайная правдоподобная точка внутри выбранного города (не в самом центре)
export function pointInCity(place) {
  const p = offset(place.lat, place.lon, place.r * (0.15 + Math.random() * 0.7), Math.random() * 2 * Math.PI);
  return [+p[0].toFixed(5), +p[1].toFixed(5)];
}
export function parseCoords(t) { const m = String(t).match(/(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)/); if (!m) return null; const a = +m[1], b = +m[2]; return Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : null; }

// ---------- текст: не выдаёт ли сообщение место ----------
const GEO_TEXT = /(-?\d{1,2}\.\d{4,})\s*[,;\s]\s*(-?\d{1,3}\.\d{4,})|maps\.(google|apple)\.|goo\.gl\/maps|maps\.app\.goo\.gl|openstreetmap\.org\/.*(#map=|mlat=)|[?&](ll|q|daddr|saddr)=-?\d+\.\d+,-?\d+\.\d+/i;
export function textLeaks(t) { return GEO_TEXT.test(t); }
