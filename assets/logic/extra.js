// לוגיקה נוספת: תדירות מילים, ניקוי HTML, .env, טיפ, פלטת צבעים

const STOPWORDS_HE = new Set(["של", "את", "על", "עם", "כל", "לא", "זה", "זו", "הוא", "היא", "הם", "הן", "אני", "אתה", "אבל", "או", "גם", "כי", "אם", "מה", "יש", "אין", "כמו", "יותר", "אחרי", "לפני", "בין", "עד", "כאשר", "אשר", "היה", "היתה", "יהיה", "אל", "מן", "אך", "רק", "כבר", "עוד", "שם", "פה", "כאן"]);

export function wordFrequency(text, { minLength = 2, ignoreStopwords = false, top = 30 } = {}) {
  const words = String(text)
    .toLowerCase()
    .replace(/[.,;:!?"'()\[\]{}<>\/\\|@#$%^&*_+=~`׳״…—–]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= minLength);
  const counts = new Map();
  for (const w of words) {
    if (ignoreStopwords && STOPWORDS_HE.has(w)) continue;
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  const total = words.length || 1;
  return [...counts.entries()]
    .map(([word, count]) => ({ word, count, share: (count / total) * 100 }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, "he"))
    .slice(0, top);
}

export function stripHtml(html, { keepLinks = false } = {}) {
  let s = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  if (keepLinks) s = s.replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)");
  s = s.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n");
  s = s.replace(/<[^>]+>/g, "");
  const entities = { "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
  s = s.replace(/&[a-z]+;|&#\d+;/gi, (m) => entities[m] ?? m);
  return s.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

export function parseEnv(text) {
  const rows = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const idx = line.indexOf("=");
    if (idx < 0) { rows.push({ key: line, value: "", comment: "ללא ערך" }); continue; }
    const key = line.slice(0, idx).trim().replace(/^export\s+/, "");
    let value = line.slice(idx + 1).trim();
    let quote = "";
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      quote = value[0];
      value = value.slice(1, -1);
    }
    rows.push({ key, value, quote, empty: value === "" });
  }
  return rows;
}

export function envToJson(rows) {
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export function tipSplit({ bill, tipPct = 12, people = 1, round = false }) {
  const b = Number(bill);
  if (!(b > 0)) throw new Error("צריך סכום חשבון גדול מאפס");
  const p = Math.max(1, Math.floor(Number(people) || 1));
  const tip = (b * Number(tipPct)) / 100;
  const total = b + tip;
  const perPersonRaw = total / p;
  const perPerson = round ? Math.ceil(perPersonRaw) : perPersonRaw;
  return { bill: b, tip, total, people: p, perPerson, perPersonRounded: Math.ceil(perPersonRaw) };
}

export function quantizeColors(pixels, maxColors = 8) {
  const buckets = new Map();
  for (let i = 0; i < pixels.length; i += 4) {
    const a = pixels[i + 3];
    if (a < 125) continue;
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    const key = `${r >> 4},${g >> 4},${b >> 4}`;
    const cur = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0 };
    cur.r += r; cur.g += g; cur.b += b; cur.n++;
    buckets.set(key, cur);
  }
  return [...buckets.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, maxColors)
    .map((c) => {
      const r = Math.round(c.r / c.n), g = Math.round(c.g / c.n), b = Math.round(c.b / c.n);
      const hex = "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
      return { hex, r, g, b, count: c.n };
    });
}

export const GITIGNORE_PRESETS = {
  node: ["node_modules/", "npm-debug.log*", ".env", ".env.local", "dist/", "coverage/"],
  python: ["__pycache__/", "*.py[cod]", ".venv/", "venv/", ".env", "*.egg-info/", ".pytest_cache/"],
  macos: [".DS_Store", "._*", ".Spotlight-V100", ".Trashes"],
  windows: ["Thumbs.db", "Desktop.ini", "$RECYCLE.BIN/"],
  vscode: [".vscode/", "*.code-workspace"],
  jetbrains: [".idea/", "*.iml"],
  secrets: [".env", ".env.*", "*.pem", "*.key", "secrets.json", "credentials.json"],
  logs: ["*.log", "logs/"],
  build: ["dist/", "build/", "out/", ".cache/"],
};
