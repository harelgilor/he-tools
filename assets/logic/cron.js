// פירוש ביטויי cron וחישוב ההרצות הבאות
const RANGES = { minute: [0, 59], hour: [0, 23], dom: [1, 31], month: [1, 12], dow: [0, 6] };
const NAMES = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];

function expand(field, [min, max], { sundayIsSeven = false } = {}) {
  const out = new Set();
  for (const rawPart of String(field).split(",")) {
    const part = rawPart.trim();
    if (!part) throw new Error("שדה ריק בביטוי");
    const [rangePart, stepPart] = part.split("/");
    const step = stepPart ? Number(stepPart) : 1;
    if (!Number.isInteger(step) || step < 1) throw new Error("צעד לא תקין: " + part);
    let from, to;
    if (rangePart === "*") { from = min; to = max; }
    else if (rangePart.includes("-")) {
      const [a, b] = rangePart.split("-").map(Number);
      if (!Number.isInteger(a) || !Number.isInteger(b)) throw new Error("טווח לא תקין: " + part);
      from = a; to = b;
    } else {
      const v = Number(rangePart);
      if (!Number.isInteger(v)) throw new Error("ערך לא תקין: " + part);
      from = v; to = stepPart ? max : v;
    }
    if (sundayIsSeven) {
      if (from === 7) from = 0;
      if (to === 7) to = 0;
    }
    if (from < min || to > max || from > to) throw new Error(`ערך מחוץ לתחום (${min}-${max}): ${part}`);
    for (let v = from; v <= to; v += step) out.add(v);
  }
  return out;
}

export function parseCron(expr) {
  const fields = String(expr).trim().split(/\s+/);
  if (fields.length !== 5) throw new Error("ביטוי cron צריך חמישה שדות: דקה שעה יום-בחודש חודש יום-בשבוע");
  const [minute, hour, dom, month, dow] = fields;
  return {
    minutes: expand(minute, RANGES.minute),
    hours: expand(hour, RANGES.hour),
    doms: expand(dom, RANGES.dom),
    months: expand(month, RANGES.month),
    dows: expand(dow, RANGES.dow, { sundayIsSeven: true }),
    domRestricted: dom !== "*",
    dowRestricted: dow !== "*",
  };
}

export function nextRuns(expr, from = new Date(), count = 5, maxMinutes = 60 * 24 * 400) {
  const p = parseCron(expr);
  const out = [];
  const start = new Date(from);
  start.setSeconds(0, 0);
  start.setMinutes(start.getMinutes() + 1);
  const cursor = new Date(start);
  for (let i = 0; i < maxMinutes && out.length < count; i++) {
    const domOk = p.doms.has(cursor.getDate());
    const dowOk = p.dows.has(cursor.getDay());
    // ב-cron רגיל: אם גם יום-בחודש וגם יום-בשבוע מוגבלים, די באחד מהם
    const dayOk = p.domRestricted && p.dowRestricted ? domOk || dowOk : domOk && dowOk;
    if (p.minutes.has(cursor.getMinutes()) && p.hours.has(cursor.getHours()) && p.months.has(cursor.getMonth() + 1) && dayOk) {
      out.push(new Date(cursor));
    }
    cursor.setMinutes(cursor.getMinutes() + 1);
  }
  return out;
}

export function describeCron(expr) {
  const p = parseCron(expr);
  const parts = [];
  const fmtList = (set, suffix, label) => {
    const arr = [...set].sort((a, b) => a - b);
    if (arr.length === 1) return `${label} ${arr[0]}${suffix}`;
    if (arr.length > 6) return label + " כל ערך";
    return `${label} ${arr.slice(0, -1).join(", ")} ו-${arr[arr.length - 1]}${suffix}`;
  };
  if (p.minutes.size === 60) parts.push("כל דקה");
  else if (p.minutes.size === 1) parts.push(`בדקה ${[...p.minutes][0]}`);
  else parts.push(fmtList(p.minutes, "", "בדקות"));
  if (p.hours.size === 24) parts.push("בכל שעה");
  else if (p.hours.size === 1) parts.push(`בשעה ${String([...p.hours][0]).padStart(2, "0")}:00`);
  else parts.push(fmtList(p.hours, ":00", "בשעות"));
  if (p.dows.size === 7) parts.push("בכל יום");
  else parts.push("בימי " + [...p.dows].sort().map((d) => NAMES[d]).join(", "));
  return parts.join(" · ");
}
