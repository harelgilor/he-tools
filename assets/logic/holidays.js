import { toHebrewDate, fromHebrewDate } from "./hebrewdate.js";

export const HOLIDAYS = [
  { name: "ראש השנה", day: 1, month: "תשרי" },
  { name: "ראש השנה — יום ב׳", day: 2, month: "תשרי" },
  { name: "ערב יום כיפור", day: 9, month: "תשרי" },
  { name: "יום כיפור", day: 10, month: "תשרי" },
  { name: "סוכות", day: 15, month: "תשרי" },
  { name: "שמיני עצרת / שמחת תורה", day: 22, month: "תשרי" },
  { name: "חנוכה", day: 25, month: "כסלו" },
  { name: "ט״ו בשבט", day: 15, month: "שבט" },
  { name: "פורים", day: 14, month: "אדר ב׳" },
  { name: "פסח", day: 15, month: "ניסן" },
  { name: "ל״ג בעומר", day: 18, month: "אייר" },
  { name: "שבועות", day: 6, month: "סיוון" },
];

export function upcomingHolidays(from = new Date(), count = 8) {
  const baseYear = toHebrewDate(from).year;
  const list = [];
  for (const y of [baseYear, baseYear + 1, baseYear + 2]) {
    for (const h of HOLIDAYS) {
      let date;
      try { date = fromHebrewDate(h.day, h.month, y); } catch { continue; }
      list.push({ ...h, hebrewYear: y, date, inDays: Math.round((date - from) / 86400000) });
    }
  }
  return list
    .filter((h) => h.date >= new Date(from.getFullYear(), from.getMonth(), from.getDate()))
    .sort((a, b) => a.date - b.date)
    .slice(0, count);
}
