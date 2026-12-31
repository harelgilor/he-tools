// קריאה והסרה של EXIF מקובץ JPEG — בלי תלויות
// מבנה: FFD8, ואז סגמנטים 0xFFxx עם אורך. סגמנט APP1 (0xE1) שמתחיל ב-"Exif" מכיל את נתוני ה-EXIF.

const TAG_NAMES = {
  0x010f: "Make",
  0x0110: "Model",
  0x0112: "Orientation",
  0x011a: "XResolution",
  0x011b: "YResolution",
  0x0132: "DateTime",
  0x829a: "ExposureTime",
  0x829d: "FNumber",
  0x8827: "ISO",
  0x9003: "DateTimeOriginal",
  0x920a: "FocalLength",
  0x9291: "SubSecTimeOriginal",
  0xa002: "PixelXDimension",
  0xa003: "PixelYDimension",
  0x9209: "Flash",
  0xa434: "LensModel",
};

const GPS_NAMES = {
  0x0000: "GPSVersionID",
  0x0001: "GPSLatitudeRef",
  0x0002: "GPSLatitude",
  0x0003: "GPSLongitudeRef",
  0x0004: "GPSLongitude",
  0x0005: "GPSAltitudeRef",
  0x0006: "GPSAltitude",
  0x0007: "GPSTimeStamp",
  0x001d: "GPSDateStamp",
};

const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };

const u16 = (b, o, le) => (le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]);
const u32 = (b, o, le) =>
  le
    ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0
    : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

function readAscii(b, start, count) {
  let s = "";
  for (let i = 0; i < count; i++) {
    const c = b[start + i];
    if (!c) break;
    s += String.fromCharCode(c);
  }
  return s.trim();
}

function readValue(b, tiff, entry, le) {
  const { type, count, valueOffset } = entry;
  const size = TYPE_SIZE[type] || 1;
  const total = size * count;
  const at = total <= 4 ? entry.entryOffset + 8 : tiff + valueOffset;
  if (at + total > b.length) return null;
  if (type === 2) return readAscii(b, at, count);
  if (type === 3) return count === 1 ? u16(b, at, le) : Array.from({ length: count }, (_, i) => u16(b, at + i * 2, le));
  if (type === 4) return count === 1 ? u32(b, at, le) : Array.from({ length: count }, (_, i) => u32(b, at + i * 4, le));
  if (type === 5 || type === 10) {
    const rational = (o) => {
      const num = type === 5 ? u32(b, o, le) : (u32(b, o, le) | 0);
      const den = type === 5 ? u32(b, o + 4, le) : (u32(b, o + 4, le) | 0);
      return den ? num / den : 0;
    };
    return count === 1 ? rational(at) : Array.from({ length: count }, (_, i) => rational(at + i * 8));
  }
  if (type === 1 || type === 7) return Array.from({ length: Math.min(count, 16) }, (_, i) => b[at + i]);
  return null;
}

function readIfd(b, tiff, offset, le) {
  const out = {};
  const at = tiff + offset;
  if (at + 2 > b.length) return out;
  const count = u16(b, at, le);
  for (let i = 0; i < count; i++) {
    const entryOffset = at + 2 + i * 12;
    if (entryOffset + 12 > b.length) break;
    const tag = u16(b, entryOffset, le);
    const type = u16(b, entryOffset + 2, le);
    const n = u32(b, entryOffset + 4, le);
    const valueOffset = u32(b, entryOffset + 8, le);
    out[tag] = { tag, type, count: n, valueOffset, entryOffset };
  }
  return out;
}

// מחזיר {start, end, tiff} של סגמנט ה-EXIF, או null
export function findExifSegment(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let o = 2;
  while (o + 4 <= bytes.length) {
    if (bytes[o] !== 0xff) return null;
    const marker = bytes[o + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { o += 2; continue; }
    if (marker === 0xda) return null; // התחלת נתוני התמונה — אין יותר סגמנטים
    const len = (bytes[o + 2] << 8) | bytes[o + 3];
    const payload = o + 4;
    const end = o + 2 + len;
    if (marker === 0xe1 && len >= 8) {
      const sig = String.fromCharCode(bytes[payload], bytes[payload + 1], bytes[payload + 2], bytes[payload + 3]);
      if (sig === "Exif") return { start: o, end, tiff: payload + 6 };
    }
    o = end;
  }
  return null;
}

// מחזיר אובייקט תגיות קריא (מפתחות באנגלית, כמו שנהוג ב-EXIF)
export function parseExif(bytes) {
  const seg = findExifSegment(bytes);
  if (!seg) return null;
  const b = bytes, tiff = seg.tiff;
  if (tiff + 8 > b.length) return null;
  const le = b[tiff] === 0x49 && b[tiff + 1] === 0x49;
  const be = b[tiff] === 0x4d && b[tiff + 1] === 0x4d;
  if (!le && !be) return null;
  const ifd0Offset = u32(b, tiff + 4, le);
  const ifd0 = readIfd(b, tiff, ifd0Offset, le);
  const tags = {};
  for (const [tagStr, entry] of Object.entries(ifd0)) {
    const tag = Number(tagStr);
    const name = TAG_NAMES[tag];
    if (name) {
      const v = readValue(b, tiff, entry, le);
      if (v !== null && v !== "") tags[name] = v;
    }
  }
  // EXIF sub-IFD
  if (ifd0[0x8769]) {
    const sub = readIfd(b, tiff, readValue(b, tiff, ifd0[0x8769], le), le);
    for (const [tagStr, entry] of Object.entries(sub)) {
      const tag = Number(tagStr);
      const name = TAG_NAMES[tag];
      if (name) {
        const v = readValue(b, tiff, entry, le);
        if (v !== null && v !== "") tags[name] = v;
      }
    }
  }
  // GPS IFD
  if (ifd0[0x8825]) {
    const gps = readIfd(b, tiff, readValue(b, tiff, ifd0[0x8825], le), le);
    const g = {};
    for (const [tagStr, entry] of Object.entries(gps)) {
      const tag = Number(tagStr);
      const name = GPS_NAMES[tag];
      if (!name) continue;
      const v = readValue(b, tiff, entry, le);
      if (v !== null && v !== "") g[name] = v;
    }
    if (Object.keys(g).length) tags.GPS = g;
  }
  return tags;
}

// ממיר מעלות/דקות/שניות לקואורדינטה עשרונית
export function gpsToDecimal(dms, ref) {
  if (!Array.isArray(dms) || dms.length < 3) return null;
  const [d, m, s] = dms;
  let dec = Math.abs(d) + Math.abs(m) / 60 + Math.abs(s) / 3600;
  if (ref === "S" || ref === "W") dec = -dec;
  return Math.round(dec * 1e6) / 1e6;
}

// מחזיר {lat, lon} אם יש GPS, אחרת null
export function exifGps(tags) {
  const g = tags && tags.GPS;
  if (!g || !Array.isArray(g.GPSLatitude) || !Array.isArray(g.GPSLongitude)) return null;
  const lat = gpsToDecimal(g.GPSLatitude, g.GPSLatitudeRef);
  const lon = gpsToDecimal(g.GPSLongitude, g.GPSLongitudeRef);
  if (lat === null || lon === null) return null;
  return { lat, lon };
}

// מסיר סגמנט EXIF (וגם XMP) ומחזיר Uint8Array חדש; שאר הנתונים נשמרים כמו שהם
export function stripExif(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return { bytes, removed: 0 };
  }
  const out = [bytes[0], bytes[1]];
  let o = 2, removed = 0;
  while (o + 4 <= bytes.length) {
    if (bytes[o] !== 0xff) break;
    const marker = bytes[o + 1];
    if (marker === 0xda) {
      for (let i = o; i < bytes.length; i++) out.push(bytes[i]);
      return { bytes: new Uint8Array(out), removed };
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(bytes[o], bytes[o + 1]);
      o += 2;
      continue;
    }
    const len = (bytes[o + 2] << 8) | bytes[o + 3];
    const end = o + 2 + len;
    const payload = o + 4;
    let drop = false;
    if (marker === 0xe1 && len >= 8) {
      const sig = String.fromCharCode(bytes[payload], bytes[payload + 1], bytes[payload + 2], bytes[payload + 3]);
      const xmp = String.fromCharCode(bytes[payload], bytes[payload + 1], bytes[payload + 2]);
      if (sig === "Exif" || xmp === "htt") drop = true; // EXIF או XMP
    }
    if (drop) removed++;
    else for (let i = o; i < end; i++) out.push(bytes[i]);
    o = end;
  }
  for (let i = o; i < bytes.length; i++) out.push(bytes[i]);
  return { bytes: new Uint8Array(out), removed };
}

export function formatExifValue(key, value) {
  if (value === null || value === undefined) return "";
  if (key === "ExposureTime" && typeof value === "number") {
    return value >= 1 ? `${value} שנ׳` : `1/${Math.round(1 / value)} שנ׳`;
  }
  if (key === "FNumber" && typeof value === "number") return `f/${Math.round(value * 10) / 10}`;
  if (key === "FocalLength" && typeof value === "number") return `${Math.round(value)} מ״מ`;
  if (key === "Orientation") {
    const map = { 1: "רגיל", 2: "מראה אופקית", 3: "מסובב 180°", 4: "מראה אנכית", 5: "מסובב 90° ומראה", 6: "מסובב 90° ימינה", 7: "מסובב 270° ומראה", 8: "מסובב 90° שמאלה" };
    return map[value] || String(value);
  }
  if (Array.isArray(value)) return value.map((v) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v)).join(", ");
  return String(value);
}
