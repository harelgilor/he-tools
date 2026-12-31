// פונקציות מפתחים טהורות — בלי DOM

export function jsonFormat(text = "", indent = 2) {
  const parsed = JSON.parse(text);
  return JSON.stringify(parsed, null, indent);
}
export function jsonMinify(text = "") {
  return JSON.stringify(JSON.parse(text));
}
export function jsonStats(value) {
  let keys = 0, depth = 0;
  const walk = (v, d) => {
    depth = Math.max(depth, d);
    if (Array.isArray(v)) v.forEach((x) => walk(x, d + 1));
    else if (v && typeof v === "object") {
      for (const k of Object.keys(v)) { keys++; walk(v[k], d + 1); }
    }
  };
  walk(value, 1);
  return { keys, depth };
}

/* ---------- Base64 (UTF-8 safe) ---------- */
export function base64Encode(text = "") {
  const bytes = new TextEncoder().encode(String(text));
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin);
}
export function base64Decode(b64 = "") {
  const clean = String(b64).replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = clean.length % 4 ? "=".repeat(4 - (clean.length % 4)) : "";
  const bin = atob(clean + pad);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function urlEncode(text = "", component = true) {
  return component ? encodeURIComponent(text) : encodeURI(text);
}
export function urlDecode(text = "", component = true) {
  return component ? decodeURIComponent(text) : decodeURI(text);
}

export function parseQuery(qs = "") {
  const q = qs.startsWith("?") ? qs.slice(1) : qs;
  const out = {};
  new URLSearchParams(q).forEach((v, k) => { out[k] = v; });
  return out;
}

/* ---------- JWT ---------- */
export function jwtDecode(token = "") {
  const parts = String(token).trim().split(".");
  if (parts.length < 2) throw new Error("טוקן לא תקין — צריך להיות במבנה header.payload.signature");
  const dec = (s) => JSON.parse(base64Decode(s.replace(/-/g, "+").replace(/_/g, "/")));
  const header = dec(parts[0]);
  const payload = dec(parts[1]);
  const now = Math.floor(Date.now() / 1000);
  let expiry = null;
  if (typeof payload.exp === "number") {
    expiry = { date: new Date(payload.exp * 1000).toISOString(), expired: payload.exp < now, secondsLeft: payload.exp - now };
  }
  return { header, payload, signature: parts[2] || "", expiry };
}

/* ---------- Hash ---------- */
export async function hashText(text = "", algo = "SHA-256") {
  const data = new TextEncoder().encode(String(text));
  const buf = await crypto.subtle.digest(algo, data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function uuidV4() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b).map((x) => x.toString(16).padStart(2, "0"));
  return `${h.slice(0, 4).join("")}-${h.slice(4, 6).join("")}-${h.slice(6, 8).join("")}-${h.slice(8, 10).join("")}-${h.slice(10).join("")}`;
}

/* ---------- Regex ---------- */
export function regexMatches(pattern, flags, text) {
  const re = new RegExp(pattern, flags.includes("g") ? flags : flags + "g");
  const matches = [];
  let m;
  let guard = 0;
  while ((m = re.exec(String(text))) !== null) {
    matches.push({ match: m[0], index: m.index, groups: m.slice(1) });
    if (m[0] === "") re.lastIndex++;
    if (++guard > 5000) break;
  }
  return matches;
}

/* ---------- HTML entities ---------- */
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export function htmlEncode(text = "") {
  return String(text).replace(/[&<>"']/g, (c) => ENTITIES[c]);
}
export function htmlDecode(text = "") {
  return String(text)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, n) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00A0" }[n]));
}

/* ---------- זמן ---------- */
export function unixToDate(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s)) throw new Error("ערך לא מספרי");
  const ms = String(Math.trunc(s)).length <= 10 ? s * 1000 : s;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) throw new Error("טווח לא תקין");
  return {
    iso: d.toISOString(),
    local: d.toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "full", timeStyle: "medium" }),
    utc: d.toUTCString(),
    unixSeconds: Math.floor(d.getTime() / 1000),
    unixMillis: d.getTime(),
  };
}
export function dateToUnix(input) {
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) throw new Error("תאריך לא תקין");
  return { unixSeconds: Math.floor(d.getTime() / 1000), unixMillis: d.getTime(), iso: d.toISOString() };
}

/* ---------- CSV / JSON ---------- */
export function csvToJson(csv = "", delimiter = ",") {
  const rows = parseCsv(String(csv), delimiter);
  if (!rows.length) return [];
  const headers = rows[0].map((h, i) => (h.trim() === "" ? `עמודה${i + 1}` : h.trim()));
  return rows.slice(1).filter((r) => r.some((c) => c.trim() !== "")).map((r) => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = r[i] ?? ""; });
    return obj;
  });
}
function parseCsv(text, delimiter) {
  const rows = [];
  let row = [], cell = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else inQuotes = false;
      } else cell += c;
    } else if (c === '"') inQuotes = true;
    else if (c === delimiter) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c === "\r") { /* skip */ }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}
export function jsonToCsv(data, delimiter = ",") {
  const arr = Array.isArray(data) ? data : [data];
  if (!arr.length) return "";
  const headers = Array.from(new Set(arr.flatMap((o) => (o && typeof o === "object" ? Object.keys(o) : ["value"]))));
  const esc = (v) => {
    const s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(esc).join(delimiter)];
  for (const o of arr) {
    const src = o && typeof o === "object" ? o : { value: o };
    lines.push(headers.map((h) => esc(src[h])).join(delimiter));
  }
  return lines.join("\n");
}

/* ---------- Markdown (תת-קבוצה בטוחה) ---------- */
export function markdownToHtml(md = "") {
  const esc = htmlEncode(String(md));
  const lines = esc.split(/\r?\n/);
  const out = [];
  let inList = false, inCode = false, codeBuf = [];
  const inline = (s) => s
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/~~([^~]+)~~/g, "<del>$1</del>");
  for (const line of lines) {
    if (/^```/.test(line)) {
      if (inCode) { out.push(`<pre><code>${codeBuf.join("\n")}</code></pre>`); codeBuf = []; inCode = false; }
      else inCode = true;
      continue;
    }
    if (inCode) { codeBuf.push(line); continue; }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) { out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); continue; }
    if (/^\s*[-*+]\s+/.test(line)) {
      if (!inList) { out.push("<ul>"); inList = true; }
      out.push(`<li>${inline(line.replace(/^\s*[-*+]\s+/, ""))}</li>`);
      continue;
    }
    if (inList) { out.push("</ul>"); inList = false; }
    if (/^\s*&gt;\s?/.test(line)) { out.push(`<blockquote>${inline(line.replace(/^\s*&gt;\s?/, ""))}</blockquote>`); continue; }
    if (/^\s*(---|\*\*\*)\s*$/.test(line)) { out.push("<hr>"); continue; }
    if (line.trim() === "") { out.push(""); continue; }
    out.push(`<p>${inline(line)}</p>`);
  }
  if (inCode) out.push(`<pre><code>${codeBuf.join("\n")}</code></pre>`);
  if (inList) out.push("</ul>");
  return out.join("\n");
}

/* ---------- צבעים ---------- */
export function hexToRgb(hex = "") {
  let h = String(hex).trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error("ערך HEX לא תקין");
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}
export function rgbToHex({ r, g, b }) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return "#" + c(r) + c(g) + c(b);
}
export function rgbToHsl({ r, g, b }) {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case R: h = ((G - B) / d + (G < B ? 6 : 0)); break;
      case G: h = (B - R) / d + 2; break;
      default: h = (R - G) / d + 4;
    }
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}
export function hslToRgb({ h, s, l }) {
  const H = ((h % 360) + 360) % 360 / 360, S = s / 100, L = l / 100;
  if (S === 0) { const v = Math.round(L * 255); return { r: v, g: v, b: v }; }
  const q = L < 0.5 ? L * (1 + S) : L + S - L * S;
  const p = 2 * L - q;
  const hue = (t) => {
    let T = t;
    if (T < 0) T += 1;
    if (T > 1) T -= 1;
    if (T < 1 / 6) return p + (q - p) * 6 * T;
    if (T < 1 / 2) return q;
    if (T < 2 / 3) return p + (q - p) * (2 / 3 - T) * 6;
    return p;
  };
  return { r: Math.round(hue(H + 1 / 3) * 255), g: Math.round(hue(H) * 255), b: Math.round(hue(H - 1 / 3) * 255) };
}
export function luminance({ r, g, b }) {
  const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contrastRatio(c1, c2) {
  const a = luminance(c1), b = luminance(c2);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

/* ---------- סיסמאות ---------- */
export function generatePassword({ length = 16, lower = true, upper = true, digits = true, symbols = true, avoidAmbiguous = false } = {}) {
  let pool = "";
  if (lower) pool += "abcdefghijkmnopqrstuvwxyz" + (avoidAmbiguous ? "" : "l");
  if (upper) pool += "ABCDEFGHJKLMNPQRSTUVWXYZ" + (avoidAmbiguous ? "" : "IO");
  if (digits) pool += "23456789" + (avoidAmbiguous ? "" : "01");
  if (symbols) pool += "!@#$%^&*()-_=+[]{};:,.?";
  if (!pool) throw new Error("צריך לבחור לפחות סוג תווים אחד");
  const out = [];
  const rnd = () => {
    const b = new Uint32Array(1);
    crypto.getRandomValues(b);
    return b[0] / 2 ** 32;
  };
  for (let i = 0; i < length; i++) out.push(pool[Math.floor(rnd() * pool.length)]);
  return out.join("");
}
export function passwordStrength(pw = "") {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (pw.length >= 16) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const levels = ["חלשה מאוד", "חלשה", "בינונית", "טובה", "חזקה", "חזקה מאוד", "מצוינת"];
  return { score, label: levels[Math.min(score, 6)] };
}

/* ---------- בסיסי ספירה ---------- */
export function convertBase(value = "", from = 10, to = 10) {
  const clean = String(value).trim().replace(/^0[bxo]/i, "");
  const n = parseInt(clean, Number(from));
  if (!Number.isFinite(n)) throw new Error("המספר לא תקין עבור הבסיס שנבחר");
  return n.toString(Number(to));
}
export function textToBinary(text = "", sep = " ") {
  return Array.from(new TextEncoder().encode(String(text))).map((b) => b.toString(2).padStart(8, "0")).join(sep);
}
export function binaryToText(bin = "") {
  const bits = String(bin).replace(/[^01]/g, "");
  if (bits.length % 8 !== 0) throw new Error("מספר הביטים לא מתחלק ב-8");
  const bytes = [];
  for (let i = 0; i < bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return new TextDecoder().decode(Uint8Array.from(bytes));
}
