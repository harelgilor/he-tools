// המרת מספר למילים בעברית
const M = {
  0: "אפס", 1: "אחד", 2: "שניים", 3: "שלושה", 4: "ארבעה", 5: "חמישה", 6: "שישה", 7: "שבעה", 8: "שמונה", 9: "תשעה", 10: "עשרה",
  11: "אחד עשר", 12: "שנים עשר", 13: "שלושה עשר", 14: "ארבעה עשר", 15: "חמישה עשר", 16: "שישה עשר", 17: "שבעה עשר", 18: "שמונה עשר", 19: "תשעה עשר",
  20: "עשרים", 30: "שלושים", 40: "ארבעים", 50: "חמישים", 60: "שישים", 70: "שבעים", 80: "שמונים", 90: "תשעים",
  100: "מאה", 200: "מאתיים", 300: "שלוש מאות", 400: "ארבע מאות", 500: "חמש מאות", 600: "שש מאות", 700: "שבע מאות", 800: "שמונה מאות", 900: "תשע מאות",
};
const F = {
  ...M,
  1: "אחת", 2: "שתיים", 3: "שלוש", 4: "ארבע", 5: "חמש", 6: "שש", 7: "שבע", 8: "שמונה", 9: "תשע", 10: "עשר",
  11: "אחת עשרה", 12: "שתים עשרה", 13: "שלוש עשרה", 14: "ארבע עשרה", 15: "חמש עשרה", 16: "שש עשרה", 17: "שבע עשרה", 18: "שמונה עשרה", 19: "תשע עשרה",
};
const THOUSANDS = { 1: "אלף", 2: "אלפיים", 3: "שלושת אלפים", 4: "ארבעת אלפים", 5: "חמשת אלפים", 6: "ששת אלפים", 7: "שבעת אלפים", 8: "שמונת אלפים", 9: "תשעת אלפים", 10: "עשרת אלפים" };

// מחזיר את חלקי המספר עד 999, כך שרק החלק האחרון יקבל "ו" בחיבור הסופי
function below1000Parts(n, words) {
  const parts = [];
  const h = Math.floor(n / 100) * 100;
  const r = n % 100;
  if (h) parts.push(words[h]);
  if (r) {
    if (r < 20) parts.push(words[r]);
    else {
      const t = Math.floor(r / 10) * 10;
      const u = r % 10;
      parts.push(u ? `${words[t]} ו${words[u]}` : words[t]);
    }
  }
  return parts;
}
const below1000 = (n, words) => below1000Parts(n, words).join(" ");

export function numberToHebrew(value, gender = "m") {
  const words = gender === "f" ? F : M;
  let n = Math.trunc(Number(value));
  if (!Number.isFinite(n)) throw new Error("ערך לא מספרי");
  if (Math.abs(n) > 999_999_999) throw new Error("המספר גדול מדי (עד מיליארד)");
  const sign = n < 0 ? "מינוס " : "";
  n = Math.abs(n);
  if (n === 0) return sign + words[0];

  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const rest = n % 1000;

  const parts = [];
  if (millions) {
    if (millions === 1) parts.push("מיליון");
    else if (millions === 2) parts.push("שני מיליון");
    else parts.push(`${below1000(millions, words)} מיליון`);
  }
  if (thousands) {
    parts.push(THOUSANDS[thousands] || `${below1000(thousands, words)} אלף`);
  }
  if (rest) parts.push(...below1000Parts(rest, words));

  if (parts.length === 1) return sign + parts[0];
  return sign + parts.slice(0, -1).join(" ") + " ו" + parts[parts.length - 1];
}

export function numberToHebrewWithDecimals(value, gender = "m") {
  const s = String(value).trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) throw new Error("אפשר להמיר רק מספרים");
  const [intPart, decPart] = s.split(".");
  let out = numberToHebrew(Number(intPart), gender);
  if (decPart) out += " נקודה " + decPart.split("").map((d) => numberToHebrew(Number(d), gender)).join(" ");
  return out;
}
