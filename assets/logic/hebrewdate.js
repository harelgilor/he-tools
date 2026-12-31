// לוגיקה עברית: פריסת מקלדת ולוח שנה עברי — בלי DOM
/* מיפוי פריסת מקלדת עברית סטנדרטית (ללא Shift) */
const EN_TO_HE = {
  q: "/", w: "'", e: "ק", r: "ר", t: "א", y: "ט", u: "ו", i: "ן", o: "ם", p: "פ",
  a: "ש", s: "ד", d: "ג", f: "כ", g: "ע", h: "י", j: "ח", k: "ל", l: "ך", ";": "ף",
  z: "ז", x: "ס", c: "ב", v: "ה", b: "נ", n: "מ", m: "צ", ",": "ת", ".": "ץ", "/": ".",
  "[": ")", "]": "(", "'": ",", "`": ";", "\\": "\\",
};
const SHIFT_EN_TO_HE = {
  Q: "/", W: "'", E: "ק", R: "ר", T: "א", Y: "ט", U: "ו", I: "ן", O: "ם", P: "פ",
  A: "ש", S: "ד", D: "ג", F: "כ", G: "ע", H: "י", J: "ח", K: "ל", L: "ך", ":": "ף",
  Z: "ז", X: "ס", C: "ב", V: "ה", B: "נ", N: "מ", M: "צ", "<": "ת", ">": "ץ", "?": ".",
  "{": ")", "}": "(", '"': ",", "~": ";", "|": "\\",
};
const HE_TO_EN = (() => {
  const map = {};
  for (const [k, v] of Object.entries(SHIFT_EN_TO_HE)) map[v] = k;   // קודם האותיות הגדולות
  for (const [k, v] of Object.entries(EN_TO_HE)) map[v] = k;          // ואז הקטנות דורסות אותיות
  return map;
})();

export function fixLayout(text, direction = "en2he") {
  const map = direction === "en2he" ? { ...EN_TO_HE, ...SHIFT_EN_TO_HE } : HE_TO_EN;
  let out = "";
  for (const ch of String(text)) out += map[ch] ?? ch;
  return out;
}

export const HE_MONTHS = ["תשרי", "חשוון", "כסלו", "טבת", "שבט", "אדר א׳", "אדר ב׳", "ניסן", "אייר", "סיוון", "תמוז", "אב", "אלול"];
const MONTH_ORDER = { תשרי: 0, חשוון: 1, כסלו: 2, טבת: 3, שבט: 4, "אדר א׳": 5, "אדר ב׳": 6, אדר: 6, ניסן: 7, אייר: 8, סיוון: 9, תמוז: 10, אב: 11, אלול: 12 };
export function monthOrder(name) {
  const key = String(name).replace(/['׳]/g, "׳").trim();
  if (key in MONTH_ORDER) return MONTH_ORDER[key];
  const base = Object.keys(MONTH_ORDER).find((m) => key.startsWith(m.replace(/['׳]/g, "").slice(0, 3)));
  return base === undefined ? -1 : MONTH_ORDER[base];
}
const hebrewFormatter = new Intl.DateTimeFormat("he-IL-u-ca-hebrew", { day: "numeric", month: "long", year: "numeric" });

export function toHebrewDate(date) {
  const parts = hebrewFormatter.formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value || "";
  const day = Number(get("day").replace(/[^\d]/g, ""));
  const monthName = get("month");
  const year = Number(get("year").replace(/[^\d]/g, ""));
  return { day, monthName, year, text: hebrewFormatter.format(date) };
}

export function fromHebrewDate(day, month, year) {
  const monthName = /^\d+$/.test(String(month)) ? HE_MONTHS[Number(month)] : String(month);
  const monthIdx = monthOrder(monthName);
  if (monthIdx < 0) throw new Error("חודש עברי לא מזוהה");
  const target = { year: Number(year), month: monthIdx, day: Number(day) };
  if (!(target.day >= 1 && target.day <= 30)) throw new Error("יום חייב להיות בין 1 ל-30");
  const cmp = (date) => {
    const cur = toHebrewDate(date);
    if (cur.year !== target.year) return cur.year < target.year ? -1 : 1;
    const cm = monthOrder(cur.monthName);
    if (cm !== target.month) return cm < target.month ? -1 : 1;
    return cur.day - target.day;
  };
  // חיפוש בינארי על ימים, בשעות צהריים ב-UTC כדי לעקוף מעברי שעון
  const base = Date.UTC(target.year - 3762, 0, 1, 12);
  let lo = 0, hi = 1100, found = -1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const d = new Date(base + mid * 86400000);
    const c = cmp(d);
    if (c === 0) { found = mid; break; }
    if (c < 0) lo = mid + 1; else hi = mid - 1;
  }
  if (found < 0) throw new Error("לא נמצא התאריך העברי בטווח החיפוש");
  return new Date(base + found * 86400000);
}

