// בניית קובץ ICO מקטעי PNG (כל קטע נשמר כמו שהוא, כפי ש-Windows ו-DOS תומכים)
export function buildIco(pngs, sizes) {
  if (!pngs.length) throw new Error("אין תמונות לבנייה");
  if (pngs.length !== sizes.length) throw new Error("מספר הגדלים לא תואם");
  const header = new Uint8Array(6);
  const dv = new DataView(header.buffer);
  dv.setUint16(0, 0, true);
  dv.setUint16(2, 1, true);
  dv.setUint16(4, pngs.length, true);
  const entries = new Uint8Array(16 * pngs.length);
  let offset = 6 + entries.length;
  pngs.forEach((png, i) => {
    const e = new DataView(entries.buffer, i * 16, 16);
    const s = sizes[i] >= 256 ? 0 : sizes[i];
    e.setUint8(0, s);
    e.setUint8(1, s);
    e.setUint8(2, 0);
    e.setUint8(3, 0);
    e.setUint16(4, 1, true);
    e.setUint16(6, 32, true);
    e.setUint32(8, png.length, true);
    e.setUint32(12, offset, true);
    offset += png.length;
  });
  const out = new Uint8Array(offset);
  out.set(header, 0);
  out.set(entries, 6);
  let pos = 6 + entries.length;
  for (const png of pngs) { out.set(png, pos); pos += png.length; }
  return out;
}
