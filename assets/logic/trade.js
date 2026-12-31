// חישובי מסחר ושעות עבודה

export function tradePnl({ shares, entry, exit, commission = 0, fx = 1 }) {
  const s = Number(shares), e = Number(entry), x = Number(exit);
  const c = Number(commission) || 0, rate = Number(fx) || 1;
  if (!(s > 0) || !(e > 0) || !(x > 0)) throw new Error("צריך מספר מניות, מחיר כניסה ומחיר יציאה גדולים מאפס");
  const grossUsd = (x - e) * s;
  const netUsd = grossUsd - c;
  const pct = ((x - e) / e) * 100;
  const breakEven = e + c / s;
  const riskPerShare = e - breakEven;
  return {
    grossUsd, fees: c, netUsd,
    grossIls: grossUsd * rate, netIls: netUsd * rate,
    pct, breakEven, riskPerShare, fx: rate,
  };
}

export function positionSize({ account, riskPct, entry, stop }) {
  const a = Number(account), r = Number(riskPct), e = Number(entry), st = Number(stop);
  if (!(a > 0) || !(e > 0)) throw new Error("צריך גודל חשבון ומחיר כניסה");
  if (!(r > 0)) throw new Error("אחוז סיכון חייב להיות גדול מאפס");
  const riskAmount = (a * r) / 100;
  const perShare = Math.abs(e - st);
  if (!(perShare > 0)) throw new Error("צריך מחיר סטופ שונה ממחיר הכניסה");
  return { riskAmount, perShare, shares: Math.floor(riskAmount / perShare), cost: Math.floor(riskAmount / perShare) * e };
}

const toMinutes = (hhmm) => {
  const m = String(hhmm).match(/^(\d{1,2}):(\d{2})$/);
  if (!m) throw new Error("שעה צריכה להיות במבנה HH:MM");
  return Number(m[1]) * 60 + Number(m[2]);
};

export function workHours({ start = "09:00", end = "17:00", breakMin = 0, hourlyRate = 0, dailyStandardHours = 8, overtimeFirstRate = 125, overtimeSecondRate = 150 }) {
  const s = toMinutes(start);
  let e = toMinutes(end);
  if (e <= s) e += 24 * 60; // משמרת שחוצה חצות
  const grossMinutes = e - s - (Number(breakMin) || 0);
  if (grossMinutes < 0) throw new Error("ההפסקה ארוכה מהמשמרת");
  const hours = grossMinutes / 60;
  const standard = Math.min(hours, Number(dailyStandardHours));
  const ot = Math.max(0, hours - Number(dailyStandardHours));
  const otFirst = Math.min(ot, 2);
  const otSecond = Math.max(0, ot - 2);
  const rate = Number(hourlyRate) || 0;
  const pay = standard * rate + otFirst * rate * (Number(overtimeFirstRate) / 100) + otSecond * rate * (Number(overtimeSecondRate) / 100);
  return { hours, standard, otFirst, otSecond, pay, hourlyRate: rate };
}
