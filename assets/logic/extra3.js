// לוגיקה: אזורי זמן, פורמטי תאריך, curl→fetch, ניקוי CSV, דלק, מגבלות רשתות

export const ZONES = [
  ["Asia/Jerusalem", "ישראל"],
  ["UTC", "UTC"],
  ["America/New_York", "ניו יורק"],
  ["America/Los_Angeles", "לוס אנג'לס"],
  ["Europe/London", "לונדון"],
  ["Europe/Berlin", "ברלין"],
  ["Asia/Tokyo", "טוקיו"],
  ["Asia/Shanghai", "שנגחאי"],
  ["Australia/Sydney", "סידני"],
];

export function convertZones(date, zones = ZONES) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) throw new Error("תאריך לא תקין");
  return zones.map(([tz, label]) => ({
    tz,
    label,
    time: new Intl.DateTimeFormat("he-IL", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(d),
    date: new Intl.DateTimeFormat("he-IL", { timeZone: tz, dateStyle: "short" }).format(d),
    offset: new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" }).formatToParts(d).find((p) => p.type === "timeZoneName")?.value || "",
    weekday: new Intl.DateTimeFormat("he-IL", { timeZone: tz, weekday: "long" }).format(d),
  }));
}

export function formatDateVariants(input) {
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) throw new Error("תאריך לא תקין");
  const pad = (n) => String(n).padStart(2, "0");
  const local = new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "full" }).format(d);
  return {
    iso: d.toISOString(),
    dateISO: d.toISOString().slice(0, 10),
    dmy: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`,
    mdy: `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`,
    ymd: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    local,
    unix: Math.floor(d.getTime() / 1000),
    rfc: d.toUTCString(),
  };
}

export function curlToFetch(curl) {
  const text = String(curl).replace(/\\\r?\n/g, " ").trim();
  const urlDirect = text.match(/https?:\/\/[^\s'"]+/);
  const urlFallback = text.match(/curl\s+(?:'([^']+)'|"([^"]+)"|((?!-)\S+))/);
  const url = urlDirect ? urlDirect[0] : urlFallback && (urlFallback[1] || urlFallback[2] || urlFallback[3]);
  if (!url) throw new Error("לא נמצאה כתובת בפקודת curl");
  const methodMatch = text.match(/-X\s*(?:'([A-Za-z]+)'|"([A-Za-z]+)"|([A-Za-z]+))/);
  let method = (methodMatch && (methodMatch[1] || methodMatch[2] || methodMatch[3])) || "";
  const headers = {};
  const headerRe = /-H\s*(?:'([^']*)'|"([^"]*)")/g;
  let m;
  while ((m = headerRe.exec(text)) !== null) {
    const raw = m[1] ?? m[2];
    const idx = raw.indexOf(":");
    if (idx > 0) headers[raw.slice(0, idx).trim()] = raw.slice(idx + 1).trim();
  }
  const dataMatch = text.match(/(?:--data-raw|--data|-d)\s*(?:'([^']*)'|"([^"]*)")/);
  const body = dataMatch ? (dataMatch[1] ?? dataMatch[2]) : "";
  if (!method) method = body ? "POST" : "GET";
  const parts = [`const res = await fetch(${JSON.stringify(url)}, {`, `  method: ${JSON.stringify(method)},`];
  if (Object.keys(headers).length) {
    parts.push("  headers: {");
    for (const [k, v] of Object.entries(headers)) parts.push(`    ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
    parts.push("  },");
  }
  if (body) parts.push(`  body: ${JSON.stringify(body)},`);
  parts.push("});", "const data = await res.json();", "console.log(data);");
  return { code: parts.join("\n"), method, url, headers, body };
}

export function cleanCsv(text, { delimiter = ",", dedupe = true, trim = true, dropEmptyColumns = true } = {}) {
  const rows = parseCsvSimple(String(text), delimiter);
  if (!rows.length) return { text: "", rows: 0, columns: 0, removed: 0 };
  let out = rows.map((r) => (trim ? r.map((c) => c.trim()) : r));
  out = out.filter((r, i) => i === 0 || r.some((c) => c !== "")); // הסרת שורות ריקות לגמרי
  const before = out.length;
  if (dedupe) {
    const seen = new Set();
    out = out.filter((r, i) => {
      if (i === 0) return true; // שורת כותרת
      const key = r.join("\u0001");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  const width = Math.max(...out.map((r) => r.length));
  out = out.map((r) => [...r, ...Array(width - r.length).fill("")]);
  if (dropEmptyColumns) {
    const keep = [];
    for (let c = 0; c < width; c++) {
      const filled = out.some((r, i) => i > 0 && r[c] !== "");
      if (filled || out[0][c] !== "") keep.push(c);
    }
    out = out.map((r) => keep.map((c) => r[c]));
  }
  const esc = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return {
    text: out.map((r) => r.map(esc).join(delimiter)).join("\n"),
    rows: out.length - 1,
    columns: out[0]?.length || 0,
    removed: before - out.length,
  };
}
function parseCsvSimple(text, delimiter) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === delimiter) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}

export function fuelCost({ distanceKm, kmPerLiter, pricePerLiter, roundTrip = false, passengers = 1 }) {
  const d = Number(distanceKm) * (roundTrip ? 2 : 1);
  const eff = Number(kmPerLiter), price = Number(pricePerLiter);
  if (!(d > 0) || !(eff > 0) || !(price > 0)) throw new Error("צריך מרחק, צריכה ומחיר לליטר");
  const liters = d / eff;
  const cost = liters * price;
  const people = Math.max(1, Math.floor(Number(passengers) || 1));
  return { distance: d, liters, cost, perPerson: cost / people, perKm: cost / d };
}

export const SOCIAL_LIMITS = [
  { id: "x", name: "X / טוויטר", limit: 280 },
  { id: "linkedin", name: "LinkedIn (פוסט)", limit: 3000 },
  { id: "instagram", name: "Instagram (כיתוב)", limit: 2200 },
  { id: "facebook", name: "Facebook (פוסט)", limit: 63206 },
  { id: "tiktok", name: "TikTok (כיתוב)", limit: 2200 },
  { id: "youtube-title", name: "YouTube (כותרת)", limit: 100 },
  { id: "youtube-desc", name: "YouTube (תיאור)", limit: 5000 },
  { id: "meta-desc", name: "Meta description", limit: 160 },
  { id: "title-tag", name: "Title tag (SEO)", limit: 60 },
];

export function socialCheck(text) {
  const len = Array.from(String(text)).length;
  return SOCIAL_LIMITS.map((s) => ({ ...s, length: len, left: s.limit - len, ok: len <= s.limit }));
}
