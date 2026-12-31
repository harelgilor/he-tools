// פונקציות טקסט טהורות — בלי DOM, ניתנות לבדיקה ב-Node
export function countText(t = "") {
  const text = String(t);
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
  const chars = Array.from(text).length;
  const charsNoSpaces = Array.from(text.replace(/\s/g, "")).length;
  const lines = text === "" ? 0 : text.split(/\r\n|\r|\n/).length;
  const nonEmptyLines = text.split(/\r\n|\r|\n/).filter((l) => l.trim() !== "").length;
  const sentences = trimmed ? (trimmed.match(/[.!?…׃]+(\s|$)/g) || []).length || 1 : 0;
  const paragraphs = trimmed ? trimmed.split(/\n\s*\n/).filter((p) => p.trim() !== "").length : 0;
  const hebrewChars = (text.match(/[\u0590-\u05FF]/g) || []).length;
  const readingMinutes = words / 200;
  return {
    words, chars, charsNoSpaces, lines, nonEmptyLines, sentences, paragraphs,
    hebrewChars, readingMinutes,
  };
}

const LATIN_WORD = /[A-Za-z\u00C0-\u024F]+/g;

export function toCase(text = "", mode = "lower") {
  const t = String(text);
  switch (mode) {
    case "upper": return t.toUpperCase();
    case "lower": return t.toLowerCase();
    case "title": return t.replace(LATIN_WORD, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
    case "sentence": {
      const lower = t.toLowerCase();
      return lower.replace(/(^\s*[a-z\u00C0-\u024F]|[.!?]\s+[a-z\u00C0-\u024F])/g, (m) => m.toUpperCase());
    }
    case "camel": return words(t).map((w, i) => (i === 0 ? w.toLowerCase() : cap(w))).join("");
    case "pascal": return words(t).map(cap).join("");
    case "snake": return words(t).map((w) => w.toLowerCase()).join("_");
    case "kebab": return words(t).map((w) => w.toLowerCase()).join("-");
    case "constant": return words(t).map((w) => w.toUpperCase()).join("_");
    case "dot": return words(t).map((w) => w.toLowerCase()).join(".");
    case "alternating": return Array.from(t).map((c, i) => (i % 2 ? c.toUpperCase() : c.toLowerCase())).join("");
    default: return t;
  }
}

function words(t) {
  return String(t)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[\s_\-./]+/)
    .filter(Boolean);
}
function cap(w) {
  return w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w;
}

export function findReplace(text = "", find = "", replace = "", opts = {}) {
  const { regex = false, caseSensitive = true, wholeWord = false } = opts;
  if (find === "") return String(text);
  let flags = "g" + (caseSensitive ? "" : "i");
  let pattern = find;
  if (regex) {
    try {
      const re = new RegExp(find, flags);
      return String(text).replace(re, replace);
    } catch (e) {
      throw new Error("ביטוי רגולרי לא תקין: " + e.message);
    }
  }
  pattern = find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (wholeWord) pattern = `(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`;
  return String(text).replace(new RegExp(pattern, flags + "u"), replace);
}

export function splitLines(text = "") {
  return String(text).split(/\r\n|\r|\n/);
}

export function dedupeLines(text = "", opts = {}) {
  const { trim = true, caseInsensitive = false, keepEmpty = false } = opts;
  const seen = new Set();
  const out = [];
  for (const raw of splitLines(text)) {
    const line = trim ? raw.trim() : raw;
    if (!keepEmpty && line === "") continue;
    const key = caseInsensitive ? line.toLowerCase() : line;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
  }
  return out.join("\n");
}

export function sortLines(text = "", opts = {}) {
  const { order = "asc", numeric = false, unique = false, caseSensitive = true, locale = "he" } = opts;
  let lines = splitLines(text).filter((l) => l.trim() !== "");
  if (unique) {
    const seen = new Set();
    lines = lines.filter((l) => {
      const k = caseSensitive ? l : l.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  const cmp = numeric
    ? (a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0)
    : (a, b) => new Intl.Collator(locale, { sensitivity: caseSensitive ? "variant" : "base", numeric: true }).compare(a, b);
  lines.sort(cmp);
  if (order === "desc") lines.reverse();
  return lines.join("\n");
}

export function cleanLines(text = "", opts = {}) {
  const { trim = true, removeEmpty = true, collapseSpaces = false, removeBreaks = false, removeTabs = false } = opts;
  let s = String(text);
  if (removeBreaks) s = s.replace(/\s*\r?\n\s*/g, " ");
  if (removeTabs) s = s.replace(/\t/g, " ");
  let lines = removeBreaks ? [s] : splitLines(s);
  lines = lines.map((l) => {
    let x = trim ? l.trim() : l;
    if (collapseSpaces) x = x.replace(/[ \u00A0]{2,}/g, " ");
    return x;
  });
  if (removeEmpty) lines = lines.filter((l) => l !== "");
  return lines.join(removeBreaks ? "\n" : "\n");
}

export function reverseText(text = "") {
  return Array.from(String(text)).reverse().join("");
}

export function stripNikud(text = "") {
  return String(text)
    .replace(/[\u0591-\u05C7]/g, "")
    .replace(/\u05F3/g, "'")
    .replace(/\u05F4/g, '"');
}

export function slugify(text = "") {
  return String(text)
    .trim()
    .toLowerCase()
    .replace(/['"׳״]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

export function diffLines(a = "", b = "") {
  const A = splitLines(a);
  const B = splitLines(b);
  const n = A.length, m = B.length;
  // LCS table (bounded: 2000x2000 max)
  if (n * m > 4_000_000) throw new Error("הקלט גדול מדי להשוואה (מעל ~2000 שורות בכל צד)");
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push({ type: "same", text: A[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ type: "del", text: A[i] }); i++; }
    else { out.push({ type: "add", text: B[j] }); j++; }
  }
  while (i < n) out.push({ type: "del", text: A[i++] });
  while (j < m) out.push({ type: "add", text: B[j++] });
  return out;
}

const GEMATRIA = { א: 1, ב: 2, ג: 3, ד: 4, ה: 5, ו: 6, ז: 7, ח: 8, ט: 9, י: 10, כ: 20, ל: 30, מ: 40, נ: 50, ס: 60, ע: 70, פ: 80, צ: 90, ק: 100, ר: 200, ש: 300, ת: 400 };
export function gematria(text = "") {
  let sum = 0;
  const clean = stripNikud(text).replace(/ך/g, "כ").replace(/ם/g, "מ").replace(/ן/g, "נ").replace(/ף/g, "פ").replace(/ץ/g, "צ");
  for (const ch of clean) sum += GEMATRIA[ch] || 0;
  return sum;
}

const LOREM_HE = [
  "זהו טקסט דמה שנועד למלא מקום בעיצוב, לפני שהתוכן האמיתי מוכן.",
  "עיצוב טוב מתחיל בתוכן אמיתי, אבל לפעמים צריך לראות את המבנה קודם.",
  "השורה הזאת נכתבה כדי לבדוק רוחב, גובה ושורות בהן הטקסט נשבר.",
  "אפשר להחליף אותה בכל רגע בטקסט המקורי, בלי לשנות את העיצוב.",
  "טיפוגרפיה עברית דורשת רווח שורה נדיב, במיוחד בגוף טקסט ארוך.",
];
const LOREM_LA = [
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
  "Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
  "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.",
  "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum.",
  "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia.",
];
export function lorem({ paragraphs = 3, sentences = 4, lang = "he", startWithLorem = true } = {}) {
  const pool = lang === "la" ? LOREM_LA : LOREM_HE;
  const out = [];
  for (let p = 0; p < paragraphs; p++) {
    const parts = [];
    for (let s = 0; s < sentences; s++) {
      const idx = (p * sentences + s) % pool.length;
      let line = pool[idx];
      if (p === 0 && s === 0 && !startWithLorem) line = line.replace(/^\S+\s/, "");
      parts.push(line);
    }
    out.push(parts.join(" "));
  }
  return out.join("\n\n");
}
