// מחשבונים — פונקציות טהורות

export const VAT_RATE = 18; // מע"מ בישראל, נכון ל-2025 והלאה

export function percentOf(value, percent) {
  return (Number(value) * Number(percent)) / 100;
}
export function percentChange(from, to) {
  const a = Number(from), b = Number(to);
  if (a === 0) throw new Error("ערך ההתחלה לא יכול להיות 0");
  return ((b - a) / Math.abs(a)) * 100;
}
export function percentOfTotal(part, whole) {
  const w = Number(whole);
  if (w === 0) throw new Error("השלם לא יכול להיות 0");
  return (Number(part) / w) * 100;
}
export function addPercent(value, percent) {
  return Number(value) * (1 + Number(percent) / 100);
}
export function subtractPercent(value, percent) {
  return Number(value) * (1 - Number(percent) / 100);
}

export function vatAdd(amount, rate = VAT_RATE) {
  const base = Number(amount);
  const vat = (base * rate) / 100;
  return { base, vat, total: base + vat, rate };
}
export function vatRemove(amount, rate = VAT_RATE) {
  const total = Number(amount);
  const base = total / (1 + rate / 100);
  return { base, vat: total - base, total, rate };
}

export function loanPayment(principal, annualRatePct, months) {
  const P = Number(principal), r = Number(annualRatePct) / 100 / 12, n = Math.round(Number(months));
  if (!(P > 0) || !(n > 0)) throw new Error("צריך סכום ומספר חודשים גדולים מאפס");
  const payment = r === 0 ? P / n : (P * r) / (1 - Math.pow(1 + r, -n));
  let balance = P;
  const schedule = [];
  for (let m = 1; m <= n; m++) {
    const interest = balance * r;
    const principalPart = payment - interest;
    balance = Math.max(0, balance - principalPart);
    schedule.push({ month: m, payment, interest, principal: principalPart, balance });
  }
  return { payment, total: payment * n, interestTotal: payment * n - P, months: n, schedule };
}

export function bmi(weightKg, heightCm) {
  const w = Number(weightKg), h = Number(heightCm) / 100;
  if (!(w > 0) || !(h > 0)) throw new Error("צריך משקל וגובה גדולים מאפס");
  const value = w / (h * h);
  let label, tone;
  if (value < 18.5) { label = "תת־משקל"; tone = "warn"; }
  else if (value < 25) { label = "משקל תקין"; tone = "good"; }
  else if (value < 30) { label = "עודף משקל"; tone = "warn"; }
  else { label = "השמנה"; tone = "bad"; }
  return { value, label, tone };
}

export function ageFrom(birthISO, now = new Date()) {
  const b = new Date(birthISO);
  if (Number.isNaN(b.getTime())) throw new Error("תאריך לידה לא תקין");
  const ref = new Date(now);
  let years = ref.getFullYear() - b.getFullYear();
  let months = ref.getMonth() - b.getMonth();
  let days = ref.getDate() - b.getDate();
  if (days < 0) {
    months--;
    const prevMonth = new Date(ref.getFullYear(), ref.getMonth(), 0).getDate();
    days += prevMonth;
  }
  if (months < 0) { years--; months += 12; }
  const totalDays = Math.floor((ref - b) / 86400000);
  return { years, months, days, totalDays, totalMonths: years * 12 + months, nextBirthdayInDays: nextBirthday(b, ref) };
}
function nextBirthday(b, ref) {
  const y = ref.getFullYear();
  let next = new Date(y, b.getMonth(), b.getDate());
  if (next < new Date(ref.getFullYear(), ref.getMonth(), ref.getDate())) next = new Date(y + 1, b.getMonth(), b.getDate());
  return Math.round((next - new Date(ref.getFullYear(), ref.getMonth(), ref.getDate())) / 86400000);
}

export function dateDiff(fromISO, toISO) {
  const a = new Date(fromISO), b = new Date(toISO);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) throw new Error("אחד התאריכים לא תקין");
  const ms = b - a;
  const days = Math.round(ms / 86400000);
  const weeks = days / 7;
  const months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + (b.getDate() - a.getDate()) / 30.44;
  return { days, weeks, months, years: days / 365.25, hours: Math.round(ms / 3600000), workdays: countWorkdays(a, b) };
}
export function countWorkdays(a, b) {
  const start = a <= b ? new Date(a) : new Date(b);
  const end = a <= b ? new Date(b) : new Date(a);
  let count = 0;
  const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  while (cur <= last) {
    const d = cur.getDay();
    if (d !== 5 && d !== 6) count++; // שישי ושבת הם סוף השבוע בישראל
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}
export function addDays(dateISO, days) {
  const d = new Date(dateISO);
  if (Number.isNaN(d.getTime())) throw new Error("תאריך לא תקין");
  d.setDate(d.getDate() + Number(days));
  return d.toISOString().slice(0, 10);
}

/* ---------- המרות יחידות ---------- */
const UNITS = {
  length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, inch: 0.0254, ft: 0.3048, yd: 0.9144, mile: 1609.344, nmi: 1852 },
  mass: { kg: 1, g: 0.001, mg: 1e-6, ton: 1000, lb: 0.45359237, oz: 0.028349523125 },
  volume: { l: 1, ml: 0.001, m3: 1000, gal_us: 3.785411784, gal_uk: 4.54609, cup: 0.2365882365, floz_us: 0.0295735295625 },
  area: { m2: 1, km2: 1e6, cm2: 1e-4, dunam: 1000, hectare: 10000, ft2: 0.09290304, acre: 4046.8564224 },
  speed: { mps: 1, kph: 0.277777778, mph: 0.44704, knot: 0.514444444 },
  data: { byte: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4, kb_dec: 1000, mb_dec: 1e6, gb_dec: 1e9 },
  time: { sec: 1, min: 60, hour: 3600, day: 86400, week: 604800, month: 2629800, year: 31557600 },
};
export const UNIT_GROUPS = Object.keys(UNITS);
export const unitLabels = {
  length: { m: "מטר", km: "קילומטר", cm: "סנטימטר", mm: "מילימטר", inch: "אינץ'", ft: "רגל", yd: "יארד", mile: "מייל", nmi: "מייל ימי" },
  mass: { kg: "קילוגרם", g: "גרם", mg: "מיליגרם", ton: "טון", lb: "פאונד", oz: "אונקיה" },
  volume: { l: "ליטר", ml: "מיליליטר", m3: "מטר מעוקב", gal_us: "גלון אמריקאי", gal_uk: "גלון בריטי", cup: "כוס", floz_us: "אונקיית נוזל" },
  area: { m2: "מטר רבוע", km2: "קילומטר רבוע", cm2: "סנטימטר רבוע", dunam: "דונם", hectare: "הקטאר", ft2: "רגל רבוע", acre: "אקר" },
  speed: { mps: "מטר לשנייה", kph: "קמ\"ש", mph: "מייל לשעה", knot: "קשר" },
  data: { byte: "בייט", kb: "קילובייט (1024)", mb: "מגהבייט (1024)", gb: "גיגהבייט (1024)", tb: "טרהבייט (1024)", kb_dec: "קילובייט (1000)", mb_dec: "מגהבייט (1000)", gb_dec: "גיגהבייט (1000)" },
  time: { sec: "שנייה", min: "דקה", hour: "שעה", day: "יום", week: "שבוע", month: "חודש (ממוצע)", year: "שנה" },
};
export function convertUnit(group, from, to, value) {
  const v = Number(value);
  if (!Number.isFinite(v)) throw new Error("ערך לא מספרי");
  if (group === "temperature") {
    const c = from === "c" ? v : from === "f" ? ((v - 32) * 5) / 9 : v - 273.15;
    if (to === "c") return c;
    if (to === "f") return (c * 9) / 5 + 32;
    return c + 273.15;
  }
  const table = UNITS[group];
  if (!table) throw new Error("קבוצת יחידות לא מוכרת");
  if (!(from in table) || !(to in table)) throw new Error("יחידה לא מוכרת");
  return (v * table[from]) / table[to];
}

export function compoundInterest({ principal = 0, monthly = 0, annualRatePct = 0, years = 1, perYear = 12 }) {
  const P = Number(principal), M = Number(monthly), rate = Number(annualRatePct) / 100, t = Number(years), n = Number(perYear);
  const periods = Math.round(t * n);
  const r = rate / n;
  let balance = P;
  const depositPerPeriod = (M * 12) / n;
  const rows = [];
  for (let i = 1; i <= periods; i++) {
    balance = balance * (1 + r) + depositPerPeriod;
    if (i % Math.max(1, Math.round(n)) === 0) rows.push({ year: Math.round(i / n), balance });
  }
  const contributed = P + M * 12 * t;
  return { finalBalance: balance, contributed, earnings: balance - contributed, rows };
}

export function formatILS(n, digits = 0) {
  return new Intl.NumberFormat("he-IL", { style: "currency", currency: "ILS", maximumFractionDigits: digits }).format(Number(n) || 0);
}
export function formatNum(n, digits = 2) {
  return new Intl.NumberFormat("he-IL", { maximumFractionDigits: digits }).format(Number(n) || 0);
}
