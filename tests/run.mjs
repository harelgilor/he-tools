import assert from "node:assert/strict";
import * as T from "../assets/logic/text.js";
import * as D from "../assets/logic/dev.js";
import * as C from "../assets/logic/calc.js";
import { fixLayout, toHebrewDate, fromHebrewDate } from "../assets/logic/hebrewdate.js";
import { upcomingHolidays } from "../assets/logic/holidays.js";
import { wordFrequency, stripHtml, parseEnv, envToJson, tipSplit, quantizeColors, GITIGNORE_PRESETS } from "../assets/logic/extra.js";
import { buildIco } from "../assets/logic/ico.js";
import { estimateTokens, estimateCost, PRICING } from "../assets/logic/tokens.js";
import { extractInteractionText, defaultModel, GEMINI_MODELS } from "../assets/ai.js";
import { buildPromptText } from "../tools/promptbuilder.js";
import { convertZones, formatDateVariants, curlToFetch, cleanCsv, fuelCost, socialCheck } from "../assets/logic/extra3.js";
import { numberToHebrew, numberToHebrewWithDecimals } from "../assets/logic/hebrewnum.js";
import { parseCron, nextRuns, describeCron } from "../assets/logic/cron.js";
import { diffJson } from "../assets/logic/jsondiff.js";
import { tradePnl, workHours, positionSize } from "../assets/logic/trade.js";
import { reverseLine, looksReversed, fixHebrewOrder } from "../tools/pdf2.js";
import { toSeconds, parseSubtitles, wrapLines, subtitleFilter, parseSilences, parseDuration, segmentsFromSilences, silenceFilter } from "../tools/video5.js";
import { placeSignature, batesPosition, formatBates } from "../tools/pdf3.js";
import { parseExif, stripExif, gpsToDecimal, exifGps, formatExifValue } from "../assets/logic/exif.js";
import { detectDelimiter, parseCsv, toCsv, mergeRows, chunkRows, groupRows } from "../tools/sheets.js";
import { parsePages } from "../tools/ocr2.js";

let pass = 0, fail = 0;
const results = [];
function test(name, fn) {
  try { fn(); pass++; results.push(`✓ ${name}`); }
  catch (e) { fail++; results.push(`✗ ${name}\n    ${e.message}`); }
}
async function testAsync(name, fn) {
  try { await fn(); pass++; results.push(`✓ ${name}`); }
  catch (e) { fail++; results.push(`✗ ${name}\n    ${e.message}`); }
}

/* ---------- טקסט ---------- */
test("countText סופר מילים עבריות", () => {
  const s = T.countText("שלום עולם, זה מבחן.");
  assert.equal(s.words, 4);
  assert.equal(s.lines, 1);
  assert.equal(s.sentences, 1);
});
test("countText טקסט ריק", () => {
  const s = T.countText("");
  assert.equal(s.words, 0);
  assert.equal(s.lines, 0);
});
test("toCase title על אנגלית ומשאיר עברית", () => {
  assert.equal(T.toCase("hello world", "title"), "Hello World");
  assert.equal(T.toCase("שלום world", "title"), "שלום World");
});
test("toCase camel/snake", () => {
  assert.equal(T.toCase("hello big world", "camel"), "helloBigWorld");
  assert.equal(T.toCase("hello big world", "snake"), "hello_big_world");
  assert.equal(T.toCase("helloWorld", "kebab"), "hello-world");
});
test("findReplace רגיל ותלוי רישיות", () => {
  assert.equal(T.findReplace("abc ABC", "abc", "X"), "X ABC");
  assert.equal(T.findReplace("abc ABC", "abc", "X", { caseSensitive: false }), "X X");
});
test("findReplace עם ביטוי רגולרי", () => {
  assert.equal(T.findReplace("a1 b2", "\\d", "#", { regex: true }), "a# b#");
  assert.throws(() => T.findReplace("x", "(", "y", { regex: true }));
});
test("findReplace מילה שלמה", () => {
  assert.equal(T.findReplace("cat category", "cat", "dog", { wholeWord: true }), "dog category");
});
test("dedupeLines מסיר כפילויות", () => {
  assert.equal(T.dedupeLines("a\nb\na\n"), "a\nb");
  assert.equal(T.dedupeLines("A\na", { caseInsensitive: true }), "A");
});
test("sortLines מיון עברי עולה", () => {
  const sorted = T.sortLines("תפוח\nאבטיח\nבננה", { order: "asc" });
  assert.equal(sorted, "אבטיח\nבננה\nתפוח");
});
test("sortLines מיון מספרי", () => {
  assert.equal(T.sortLines("10\n2\n1", { numeric: true }), "1\n2\n10");
});
test("cleanLines איחוד שורות", () => {
  assert.equal(T.cleanLines("  a  b \n\n c ", { collapseSpaces: true }), "a b\nc");
  assert.equal(T.cleanLines("a\nb", { removeBreaks: true }), "a b");
});
test("diffLines מזהה הוספה ומחיקה", () => {
  const d = T.diffLines("a\nb", "a\nc");
  assert.deepEqual(d.map((x) => x.type), ["same", "del", "add"]);
});
test("stripNikud מסיר ניקוד", () => {
  assert.equal(T.stripNikud("שָׁלוֹם"), "שלום");
});
test("slugify שומר עברית ומנקה סימנים", () => {
  assert.equal(T.slugify("שלום, עולם!"), "שלום-עולם");
  assert.equal(T.slugify("Hello World 2"), "hello-world-2");
});
test("gematria שלום = 376", () => {
  assert.equal(T.gematria("שלום"), 376);
});
test("reverseText", () => {
  assert.equal(T.reverseText("אבג"), "גבא");
});
test("lorem מייצר את מספר הפסקאות", () => {
  const s = T.lorem({ paragraphs: 3, sentences: 2 });
  assert.equal(s.split("\n\n").length, 3);
});

/* ---------- עברית ---------- */
test("פריסת מקלדת: akuo הופך לשלום", () => {
  assert.equal(fixLayout("akuo", "en2he"), "שלום");
  assert.equal(fixLayout("שלום", "he2en"), "akuo");
});
test("פריסת מקלדת משאירה תווים לא ממופים", () => {
  assert.equal(fixLayout("abc123", "en2he"), "שנב123");
});
test("תאריך עברי: 1.1.2026 = י״ב טבת תשפ״ו", () => {
  const r = toHebrewDate(new Date(Date.UTC(2026, 0, 1, 12)));
  assert.equal(r.year, 5786);
  assert.equal(r.monthName, "טבת");
  assert.equal(r.day, 12);
});
test("תאריך עברי: המרה חזרה ללועזי", () => {
  const d = fromHebrewDate(12, "טבת", 5786);
  assert.equal(d.toISOString().slice(0, 10), "2026-01-01");
});
test("תאריך עברי: סבב מלא על ראש השנה", () => {
  for (const iso of ["2026-09-12", "2027-10-02", "2026-04-01", "2027-03-15", "2028-02-29"]) {
    const he = toHebrewDate(new Date(`${iso}T09:00:00Z`));
    const back = fromHebrewDate(he.day, he.monthName, he.year);
    assert.equal(back.toISOString().slice(0, 10), iso);
  }
});

/* ---------- מפתחים ---------- */
test("jsonFormat מסדר ומזער", () => {
  assert.equal(D.jsonFormat('{"a":1}', 2), '{\n  "a": 1\n}');
  assert.equal(D.jsonMinify('{ "a" : 1 }'), '{"a":1}');
  assert.throws(() => D.jsonFormat("{oops"));
});
test("base64 סבב מלא בעברית", () => {
  const s = "שלום עולם! 123";
  assert.equal(D.base64Decode(D.base64Encode(s)), s);
});
test("base64 מפענח קלט עם רווחים ו-url-safe", () => {
  assert.equal(D.base64Decode("aGVsbG8"), "hello");
});
test("urlEncode/Decode", () => {
  assert.equal(D.urlDecode(D.urlEncode("שלום עולם")), "שלום עולם");
  assert.equal(D.urlEncode("a b"), "a%20b");
});
test("parseQuery", () => {
  assert.deepEqual(D.parseQuery("?a=1&b=2"), { a: "1", b: "2" });
});
test("jwtDecode מפענח header ו-payload", () => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "1", exp: 4102444800 })}.sig`;
  const r = D.jwtDecode(token);
  assert.equal(r.header.alg, "HS256");
  assert.equal(r.payload.sub, "1");
  assert.equal(r.expiry.expired, false);
});
test("uuidV4 במבנה תקין", () => {
  assert.match(D.uuidV4(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
test("regexMatches מחזיר קבוצות", () => {
  const m = D.regexMatches("(\\d+)", "g", "a1 b22");
  assert.equal(m.length, 2);
  assert.equal(m[1].groups[0], "22");
});
test("htmlEncode/Decode סבב", () => {
  const s = '<a href="x">&</a>';
  assert.equal(D.htmlDecode(D.htmlEncode(s)), s);
});
test("unixToDate ממיר שניות", () => {
  const r = D.unixToDate(1767225600);
  assert.equal(r.iso, "2026-01-01T00:00:00.000Z");
});
test("csvToJson ו-jsonToCsv סבב", () => {
  const csv = 'שם,גיל\n"דנה, לוי",34\nיוסי,29';
  const json = D.csvToJson(csv);
  assert.equal(json.length, 2);
  assert.equal(json[0]["שם"], "דנה, לוי");
  const back = D.jsonToCsv(json);
  assert.equal(D.csvToJson(back).length, 2);
});
test("markdownToHtml כותרות והדגשה", () => {
  const html = D.markdownToHtml("# כותרת\n\n**מודגש**");
  assert.match(html, /<h1>כותרת<\/h1>/);
  assert.match(html, /<strong>מודגש<\/strong>/);
});
test("markdownToHtml מנטרל HTML זדוני", () => {
  const html = D.markdownToHtml("<script>alert(1)</script>");
  assert.ok(!html.includes("<script>"));
});
test("צבעים: hex→rgb→hex ו-hsl סבב", () => {
  const rgb = D.hexToRgb("#6ea8fe");
  assert.equal(D.rgbToHex(rgb), "#6ea8fe");
  const hsl = D.rgbToHsl(rgb);
  assert.equal(D.rgbToHex(D.hslToRgb(hsl)), "#6ea8fe");
});
test("ניגודיות שחור לבן = 21", () => {
  assert.equal(Math.round(D.contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })), 21);
});
test("generatePassword באורך המבוקש", () => {
  const pw = D.generatePassword({ length: 24 });
  assert.equal(pw.length, 24);
  assert.throws(() => D.generatePassword({ lower: false, upper: false, digits: false, symbols: false }));
});
test("convertBase", () => {
  assert.equal(D.convertBase("ff", 16, 10), "255");
  assert.equal(D.convertBase("255", 10, 2), "11111111");
});
test("טקסט לביטים ובחזרה בעברית", () => {
  const s = "שלום";
  assert.equal(D.binaryToText(D.textToBinary(s)), s);
});

/* ---------- מחשבונים ---------- */
test("אחוזים", () => {
  assert.equal(C.percentOf(200, 15), 30);
  assert.equal(Math.round(C.percentChange(80, 100)), 25);
  assert.equal(C.percentOfTotal(25, 200), 12.5);
});
test("מע״מ 18% הוספה וחילוץ", () => {
  const add = C.vatAdd(1000);
  assert.equal(Math.round(add.vat), 180);
  assert.equal(Math.round(add.total), 1180);
  const rem = C.vatRemove(1180);
  assert.equal(Math.round(rem.base), 1000);
  assert.equal(Math.round(rem.vat), 180);
});
test("הלוואה: 100,000 ב-5% ל-30 שנה", () => {
  const r = C.loanPayment(100000, 5, 360);
  assert.equal(Math.round(r.payment), 537);
  assert.ok(Math.abs(r.schedule[r.schedule.length - 1].balance) < 1);
});
test("הלוואה בלי ריבית", () => {
  const r = C.loanPayment(1200, 0, 12);
  assert.equal(Math.round(r.payment), 100);
  assert.equal(Math.round(r.interestTotal), 0);
});
test("BMI", () => {
  const r = C.bmi(75, 178);
  assert.equal(r.value.toFixed(1), "23.7");
  assert.equal(r.label, "משקל תקין");
});
test("גיל", () => {
  const r = C.ageFrom("2000-01-15", new Date("2026-01-20"));
  assert.equal(r.years, 26);
  assert.equal(r.months, 0);
  assert.equal(r.days, 5);
});
test("הפרש תאריכים וימי עבודה", () => {
  const r = C.dateDiff("2026-01-01", "2026-01-08");
  assert.equal(r.days, 7);
  assert.equal(r.workdays, 6); // 1.1.2026 חמישי עד 8.1, בלי שישי ושבת
});
test("הוספת ימים", () => {
  assert.equal(C.addDays("2026-01-30", 5), "2026-02-04");
});
test("המרות יחידות", () => {
  assert.equal(C.convertUnit("length", "mile", "m", 1), 1609.344);
  assert.equal(Math.round(C.convertUnit("mass", "lb", "kg", 1) * 1000) / 1000, 0.454);
  assert.equal(C.convertUnit("temperature", "c", "f", 100), 212);
  assert.equal(C.convertUnit("area", "dunam", "m2", 1), 1000);
});
test("ריבית דריבית", () => {
  const r = C.compoundInterest({ principal: 10000, monthly: 0, annualRatePct: 10, years: 1, perYear: 1 });
  assert.equal(Math.round(r.finalBalance), 11000);
});

/* ---------- מספר למילים ---------- */
test("מספר למילים: 1,234", () => {
  assert.equal(numberToHebrew(1234), "אלף מאתיים ושלושים וארבעה");
});
test("מספר למילים: 21 ו-100 ו-0", () => {
  assert.equal(numberToHebrew(21), "עשרים ואחד");
  assert.equal(numberToHebrew(100), "מאה");
  assert.equal(numberToHebrew(0), "אפס");
});
test("מספר למילים בלשון נקבה", () => {
  assert.equal(numberToHebrew(3, "f"), "שלוש");
  assert.equal(numberToHebrew(12, "f"), "שתים עשרה");
});
test("מספר למילים עם אגורות", () => {
  assert.equal(numberToHebrewWithDecimals("12.5"), "שנים עשר נקודה חמישה");
});

/* ---------- cron ---------- */
test("cron: פירוש שדות", () => {
  const p = parseCron("*/15 9-17 * * 0-4");
  assert.deepEqual([...p.minutes].sort((a,b)=>a-b), [0,15,30,45]);
  assert.equal(p.hours.size, 9);
  assert.equal(p.dows.size, 5);
});
test("cron: הרצות הבאות", () => {
  const runs = nextRuns("0 8 * * 0", new Date("2026-12-31T10:00:00"), 2);
  assert.equal(runs.length, 2);
  assert.equal(runs[0].getDay(), 0);
  assert.equal(runs[0].getHours(), 8);
  assert.ok(runs[0] > new Date("2026-12-31T10:00:00"));
});
test("cron: ביטוי שגוי נדחה", () => {
  assert.throws(() => parseCron("* * *"));
  assert.throws(() => parseCron("99 * * * *"));
});
test("cron: תיאור בעברית", () => {
  const d = describeCron("0 8 * * 0");
  assert.ok(d.includes("8:00"));
});

/* ---------- JSON diff ---------- */
test("json diff מזהה הוספה, מחיקה ושינוי", () => {
  const d = diffJson({ a: 1, b: 2 }, { a: 1, b: 3, c: 4 });
  const kinds = d.map((x) => x.kind).sort();
  assert.deepEqual(kinds, ["added", "changed"]);
  assert.equal(d.find((x) => x.kind === "changed").path, "b");
  assert.equal(d.find((x) => x.kind === "added").path, "c");
});
test("json diff על מערכים", () => {
  const d = diffJson([1, 2], [1, 2, 3]);
  assert.equal(d.length, 1);
  assert.equal(d[0].path, "[2]");
});

/* ---------- מסחר ושעות ---------- */
test("רווח מעסקה", () => {
  const r = tradePnl({ shares: 100, entry: 10, exit: 12, commission: 2, fx: 3.2 });
  assert.equal(r.grossUsd, 200);
  assert.equal(r.netUsd, 198);
  assert.equal(Math.round(r.netIls), 634);
  assert.equal(r.pct, 20);
  assert.equal(r.breakEven, 10.02);
});
test("גודל פוזיציה", () => {
  const r = positionSize({ account: 10000, riskPct: 1, entry: 50, stop: 48 });
  assert.equal(r.riskAmount, 100);
  assert.equal(r.shares, 50);
});
test("שעות עבודה ושעות נוספות", () => {
  const r = workHours({ start: "09:00", end: "19:00", breakMin: 30, hourlyRate: 100 });
  assert.equal(r.hours, 9.5);
  assert.equal(r.standard, 8);
  assert.equal(r.otFirst, 1.5);
  assert.equal(r.pay, 800 + 1.5 * 125);
});
test("משמרת שחוצה חצות", () => {
  const r = workHours({ start: "22:00", end: "06:00", breakMin: 0, hourlyRate: 0 });
  assert.equal(r.hours, 8);
});

/* ---------- חגים ---------- */
test("החגים הבאים: ממוינים, עתידיים ומספרם נכון", () => {
  const list = upcomingHolidays(new Date("2026-12-31T12:00:00"), 8);
  assert.equal(list.length, 8);
  for (let i = 0; i < list.length; i++) {
    assert.ok(list[i].inDays >= 0, "חג בעבר: " + list[i].name);
    if (i) assert.ok(list[i].date >= list[i - 1].date, "לא ממוין");
  }
  assert.ok(list.some((h) => h.name === "פסח"));
});

/* ---------- נוספים ---------- */
test("תדירות מילים", () => {
  const r = wordFrequency("שלום עולם שלום", { top: 5 });
  assert.equal(r[0].word, "שלום");
  assert.equal(r[0].count, 2);
});
test("תדירות מילים עם דילוג על מילות קישור", () => {
  const r = wordFrequency("של את של", { ignoreStopwords: true });
  assert.equal(r.length, 0);
});
test("הסרת תגי HTML", () => {
  assert.equal(stripHtml("<p>שלום <b>עולם</b></p>"), "שלום עולם");
  assert.equal(stripHtml("<script>alert(1)</script>טקסט"), "טקסט");
  assert.equal(stripHtml('<a href="https://x.com">קישור</a>', { keepLinks: true }), "קישור (https://x.com)");
});
test("פירוש .env", () => {
  const rows = parseEnv('A=1\n# הערה\nexport B="שתיים"\nC=');
  assert.equal(rows.length, 3);
  assert.equal(rows[1].key, "B");
  assert.equal(rows[1].value, "שתיים");
  assert.equal(rows[2].empty, true);
  assert.deepEqual(envToJson(rows), { A: "1", B: "שתיים", C: "" });
});
test("טיפ וחלוקה", () => {
  const r = tipSplit({ bill: 240, tipPct: 12, people: 2 });
  assert.equal(Math.round(r.tip), 29);
  assert.equal(Math.round(r.total), 269);
  assert.equal(Math.round(r.perPerson), 134);
});
test("פלטת צבעים", () => {
  const px = new Uint8ClampedArray(4 * 4);
  for (let i = 0; i < 4; i++) { px[i*4] = 255; px[i*4+1] = 0; px[i*4+2] = 0; px[i*4+3] = 255; }
  const colors = quantizeColors(px, 4);
  assert.equal(colors[0].hex, "#ff0000");
  assert.equal(colors[0].count, 4);
});
test("תבניות gitignore קיימות", () => {
  assert.ok(GITIGNORE_PRESETS.node.includes("node_modules/"));
});

/* ---------- מנה שלישית ---------- */
test("אזורי זמן: ישראל ו-UTC", () => {
  const rows = convertZones(new Date("2026-12-31T12:00:00Z"));
  const il = rows.find((r) => r.tz === "Asia/Jerusalem");
  assert.equal(il.time, "14:00");
  assert.equal(rows.find((r) => r.tz === "UTC").time, "12:00");
});
test("פורמטי תאריך", () => {
  const v = formatDateVariants("2026-03-05T10:30:00Z");
  assert.equal(v.dateISO, "2026-03-05");
  assert.equal(v.ymd, "2026-03-05");
  assert.ok(v.dmy.includes("05"));
});
test("curl ל-fetch: POST עם כותרות וגוף", () => {
  const r = curlToFetch(`curl -X POST https://api.example.com/v1 -H 'Content-Type: application/json' -H "X-Token: abc" -d '{"a":1}'`);
  assert.equal(r.method, "POST");
  assert.equal(r.url, "https://api.example.com/v1");
  assert.equal(r.headers["Content-Type"], "application/json");
  assert.ok(r.code.includes("fetch("));
  assert.equal(r.body, '{"a":1}');
  assert.ok(r.code.includes("body:"));
});
test("curl בלי -X הופך ל-GET", () => {
  assert.equal(curlToFetch("curl https://example.com").method, "GET");
});
test("ניקוי CSV מסיר כפילויות ועמודות ריקות", () => {
  const r = cleanCsv("שם,גיל,\nדנה,34,\nדנה,34,\n,,");
  assert.equal(r.text.split("\n").length, 2);
  assert.equal(r.columns, 2);
});
test("עלות דלק", () => {
  const r = fuelCost({ distanceKm: 100, kmPerLiter: 10, pricePerLiter: 7, passengers: 2 });
  assert.equal(r.liters, 10);
  assert.equal(r.cost, 70);
  assert.equal(r.perPerson, 35);
});
test("מגבלות רשתות", () => {
  const rows = socialCheck("א".repeat(300));
  assert.equal(rows.find((r) => r.id === "x").ok, false);
  assert.equal(rows.find((r) => r.id === "linkedin").ok, true);
});

test("בניית ICO: כותרת ורשומות תקינות", () => {
  const png1 = new Uint8Array([1, 2, 3, 4]);
  const png2 = new Uint8Array([5, 6, 7]);
  const ico = buildIco([png1, png2], [32, 48]);
  const dv = new DataView(ico.buffer);
  assert.equal(dv.getUint16(2, true), 1, "סוג ICO");
  assert.equal(dv.getUint16(4, true), 2, "שתי תמונות");
  assert.equal(ico[6], 32);
  assert.equal(ico[22], 48);
  const firstLen = dv.getUint32(6 + 8, true);
  const firstOff = dv.getUint32(6 + 12, true);
  assert.equal(firstLen, 4);
  assert.equal(firstOff, 6 + 32);
  assert.deepEqual([...ico.slice(firstOff, firstOff + 4)], [1, 2, 3, 4]);
  assert.equal(ico.length, 6 + 32 + 7);
});

/* ---------- AI ---------- */
test("פירוש תגובת Interactions: steps", () => {
  const data = { status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: "שלום " }, { type: "text", text: "עולם" }] }] };
  assert.equal(extractInteractionText(data), "שלום עולם");
});
test("פירוש תגובת Interactions: output_text", () => {
  assert.equal(extractInteractionText({ output_text: "טקסט" }), "טקסט");
});
test("פירוש תגובת Interactions: ריק", () => {
  assert.equal(extractInteractionText({}), "");
  assert.equal(extractInteractionText(null), "");
});
test("ברירת מחדל של מודל Gemini היא מהרשימה הרשמית", () => {
  assert.ok(GEMINI_MODELS.some((m) => m.id === defaultModel("gemini")));
});
test("אומדן טוקנים: עברית צורכת יותר מאנגלית באותו אורך", () => {
  const he = estimateTokens("שלום עולם שלום עולם");
  const en = estimateTokens("hello world hello world");
  assert.ok(he > en, `he=${he} en=${en}`);
});
test("חישוב עלות לפי מחירי helium", () => {
  const c = estimateCost({ inputTokens: 1_000_000, outputTokens: 1_000_000, model: "gemini-helium" });
  assert.equal(Math.round(c.totalUsd * 100) / 100, 9);
  assert.equal(c.free, true);
});
test("כל המודלים בתמחור קיימים גם ברשימת המודלים", () => {
  for (const id of Object.keys(PRICING)) assert.ok(GEMINI_MODELS.some((m) => m.id === id), id);
});

/* ---------- בונה פרומפטים ---------- */
test("בונה פרומפטים: מרכיב סעיפים לפי הסדר", () => {
  const t = buildPromptText({ role: "כותב", task: "כתוב פוסט", context: "קהל: הורים", format: "נקודות", tones: ["מקצועי", "תמציתי"], constraints: "עד 200 מילים", examples: "" });
  assert.ok(t.startsWith("## תפקיד\nכותב"));
  assert.ok(t.includes("## משימה\nכתוב פוסט"));
  assert.ok(t.includes("## פורמט הפלט\nנקודות"));
  assert.ok(t.includes("## טון\nמקצועי, תמציתי"));
  assert.ok(t.includes("## אילוצים וכללים\nעד 200 מילים"));
  assert.ok(!t.includes("## דוגמאות"), "שדה ריק לא אמור להיכנס");
});
test("בונה פרומפטים: פורמט חופשי דורס את הצ׳יפ", () => {
  const t = buildPromptText({ role: "", task: "משימה", context: "", format: "טבלה", customFormat: "רשימת צ׳ק", tones: [], constraints: "", examples: "" });
  assert.ok(t.includes("## פורמט הפלט\nרשימת צ׳ק"));
  assert.ok(!t.includes("טבלה"));
});
test("בונה פרומפטים: עובד גם עם Set של טונים (כמו מהממשק)", () => {
  const t = buildPromptText({ role: "", task: "משימה", context: "", format: "פסקה", customFormat: "", tones: new Set(["טכני", "תמציתי"]), constraints: "", examples: "" });
  assert.ok(t.includes("## טון\nטכני, תמציתי"), t);
});
test("בונה פרומפטים: בלי טון אין סעיף טון", () => {
  const t = buildPromptText({ role: "", task: "משימה", context: "", format: "פסקה", customFormat: "", tones: [], constraints: "", examples: "" });
  assert.ok(!t.includes("## טון"));
});

/* ---------- כתוביות ושקטים (וידאו) ---------- */
test("כתוביות: המרת חותמות זמן לשניות", () => {
  assert.equal(toSeconds("00:01:02,500"), 62.5);
  assert.equal(toSeconds("01:02.500"), 62.5);
  assert.equal(toSeconds("2.5"), 2.5);
  assert.equal(toSeconds("01:00:00,000"), 3600);
});
test("כתוביות: קורא SRT עם עברית", () => {
  const srt = "1\n00:00:00,500 --> 00:00:02,000\nשלום עולם\n\n2\n00:00:02,200 --> 00:00:03,500\nשורה אחת\nשורה שתיים\n";
  const cues = parseSubtitles(srt);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].start, 0.5);
  assert.equal(cues[0].end, 2);
  assert.equal(cues[0].text, "שלום עולם");
  assert.equal(cues[1].text, "שורה אחת\nשורה שתיים");
});
test("כתוביות: קורא VTT ומסיר תגיות", () => {
  const vtt = "WEBVTT\n\n00:00:01.000 --> 00:00:03.000 align:middle\n<b>Hello</b> <i>world</i>\n";
  const cues = parseSubtitles(vtt);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].start, 1);
  assert.equal(cues[0].text, "Hello world");
});
test("כתוביות: מתעלם מקטעים פגומים", () => {
  const bad = "1\n00:00:05,000 --> 00:00:02,000\nהפוך\n\nלא כתובית בכלל\n";
  assert.equal(parseSubtitles(bad).length, 0);
  assert.equal(parseSubtitles("").length, 0);
});
test("כתוביות: פיצול שורות לפי רוחב", () => {
  const measure = (s) => s.length * 10;
  assert.deepEqual(wrapLines(measure, "aaaa bbbb cccc", 100), ["aaaa bbbb", "cccc"]);
  assert.deepEqual(wrapLines(measure, "קצר", 100), ["קצר"]);
  assert.deepEqual(wrapLines(measure, "a\nb", 100), ["a", "b"]);
});
test("כתוביות: מסנן overlay עם חלון זמן ומיקום", () => {
  const r = subtitleFilter([{ start: 0.5, end: 2, position: "bottom" }, { start: 3, end: 4.25, position: "top" }], { margin: 20 });
  assert.ok(r.filter.includes("enable='between(t,0.500,2.000)'"), r.filter);
  assert.ok(r.filter.includes("overlay=0:H-h-20"), r.filter);
  assert.ok(r.filter.includes("overlay=0:20"), r.filter);
  assert.equal(r.last, "s2");
  assert.ok(r.filter.split(";").length === 2);
});
test("שקטים: קורא silencedetect מהלוג", () => {
  const log = "[silencedetect @ 0x1] silence_start: 1.5\n[silencedetect @ 0x1] silence_end: 3.25 | silence_duration: 1.75\n[silencedetect @ 0x1] silence_start: 6\n[silencedetect @ 0x1] silence_end: 7.5 | silence_duration: 1.5";
  const s = parseSilences(log);
  assert.equal(s.length, 2);
  assert.deepEqual(s[0], { start: 1.5, end: 3.25 });
  assert.deepEqual(s[1], { start: 6, end: 7.5 });
});
test("שקטים: קורא אורך קובץ מהלוג", () => {
  assert.equal(parseDuration("  Duration: 00:00:04.03, start: 0.000000, bitrate: 100 kb/s"), 4.03);
  assert.equal(parseDuration("בלי אורך"), 0);
});
test("שקטים: ממיר שקטים לקטעים שנשארים", () => {
  const segs = segmentsFromSilences([{ start: 2, end: 4 }], 10, { pad: 0 });
  assert.equal(segs.length, 2);
  assert.deepEqual(segs[0], { start: 0, end: 2 });
  assert.deepEqual(segs[1], { start: 4, end: 10 });
});
test("שקטים: השהיה מקצרת את השקט ולא מכסה את הדיבור", () => {
  const segs = segmentsFromSilences([{ start: 2, end: 4 }], 10, { pad: 0.2 });
  assert.deepEqual(segs[0], { start: 0, end: 2.2 });
  assert.deepEqual(segs[1], { start: 3.8, end: 10 });
});
test("שקטים: שקט עד הסוף נחתך עד סוף הקובץ", () => {
  const segs = segmentsFromSilences([{ start: 8, end: Infinity }], 10, { pad: 0 });
  assert.equal(segs.length, 1);
  assert.deepEqual(segs[0], { start: 0, end: 8 });
});
test("שקטים: בונה מסנן trim+concat לוידאו ולאודיו", () => {
  const segs = [{ start: 0, end: 2 }, { start: 4, end: 10 }];
  const v = silenceFilter(segs, true);
  assert.ok(v.filter.includes("[0:v]trim=start=0.000:end=2.000"));
  assert.ok(v.filter.includes("[0:a]atrim=start=4.000:end=10.000"));
  assert.ok(v.filter.includes("concat=n=2:v=1:a=1[vout][aout]"));
  const a = silenceFilter(segs, false);
  assert.ok(a.filter.includes("concat=n=2:v=0:a=1[aout]"));
  assert.equal(a.video, null);
});

/* ---------- PDF: חתימה ומספרי בייטס ---------- */
test("חתימה: לחיצה במרכז העמוד ממקמת את החתימה במרכז", () => {
  const p = placeSignature({ clickX: 150, clickY: 100, previewWidth: 300, previewHeight: 400, pageWidth: 600, pageHeight: 800, sigWidthPx: 300, sigHeightPx: 100, previewSigWidth: 150 });
  assert.equal(p.width, 300);
  assert.equal(p.height, 100);
  assert.equal(p.x, 150);
  assert.equal(p.y, 550);
});
test("חתימה: לחיצה בפינה לא יוצאת מהעמוד", () => {
  const p = placeSignature({ clickX: 2, clickY: 2, previewWidth: 300, previewHeight: 400, pageWidth: 600, pageHeight: 800, sigWidthPx: 200, sigHeightPx: 100, previewSigWidth: 120 });
  assert.ok(p.x >= 0 && p.y >= 0, JSON.stringify(p));
  assert.ok(p.x + p.width <= 600.001 && p.y + p.height <= 800.001, JSON.stringify(p));
});
test("בייטס: פורמט עם אפסים מובילים וקידומת", () => {
  assert.equal(formatBates({ prefix: "ABC-", start: 5, index: 0, digits: 6 }), "ABC-000005");
  assert.equal(formatBates({ prefix: "", start: 1, index: 99, digits: 4 }), "0100");
  assert.equal(formatBates({ prefix: "", start: 1, index: 2, digits: 3, total: 10, showTotal: true }), "003 / 010");
});
test("בייטס: מיקום בפינות העמוד", () => {
  const base = { pageWidth: 595, pageHeight: 842, textWidth: 50, fontSize: 10, margin: 20 };
  const br = batesPosition({ ...base, position: "br" });
  assert.equal(br.x, 595 - 20 - 50);
  assert.equal(br.y, 20);
  const tl = batesPosition({ ...base, position: "tl" });
  assert.equal(tl.x, 20);
  assert.equal(tl.y, 842 - 20 - 10);
  const bc = batesPosition({ ...base, position: "bc" });
  assert.equal(bc.x, (595 - 50) / 2);
});

/* ---------- EXIF ---------- */
function makeJpegWithExif() {
  // TIFF קטן: IFD0 עם Make (ASCII) ו-Orientation (SHORT)
  const make = "Canon\0";
  const entries = 2;
  const dataStart = 8 + 2 + entries * 12 + 4;
  const tiffLen = dataStart + make.length;
  const tiff = new Uint8Array(tiffLen);
  const dv = new DataView(tiff.buffer);
  tiff[0] = 0x49; tiff[1] = 0x49; // little endian
  dv.setUint16(2, 42, true);
  dv.setUint32(4, 8, true);
  dv.setUint16(8, entries, true);
  // Make
  dv.setUint16(10, 0x010f, true); dv.setUint16(12, 2, true); dv.setUint32(14, make.length, true); dv.setUint32(18, dataStart, true);
  // Orientation = 6
  dv.setUint16(22, 0x0112, true); dv.setUint16(24, 3, true); dv.setUint32(26, 1, true); dv.setUint16(30, 6, true);
  dv.setUint32(34, 0, true);
  for (let i = 0; i < make.length; i++) tiff[dataStart + i] = make.charCodeAt(i);

  const app1Len = 2 + 6 + tiffLen;
  const out = [0xff, 0xd8, 0xff, 0xe1, (app1Len >> 8) & 0xff, app1Len & 0xff];
  for (const c of "Exif\0\0") out.push(c.charCodeAt(0));
  for (const b of tiff) out.push(b);
  // סגמנט COM ואז התחלת נתוני תמונה
  out.push(0xff, 0xfe, 0x00, 0x04, 0x41, 0x42);
  out.push(0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0xff, 0xd9);
  return new Uint8Array(out);
}

test("EXIF: קורא יצרן וכיוון מהקובץ", () => {
  const tags = parseExif(makeJpegWithExif());
  assert.equal(tags.Make, "Canon");
  assert.equal(tags.Orientation, 6);
  assert.equal(formatExifValue("Orientation", 6), "מסובב 90° ימינה");
});
test("EXIF: מסיר את בלוק המטא ומשאיר את התמונה", () => {
  const src = makeJpegWithExif();
  const { bytes, removed } = stripExif(src);
  assert.equal(removed, 1);
  assert.equal(bytes[0], 0xff);
  assert.equal(bytes[1], 0xd8);
  assert.ok(bytes.length < src.length);
  assert.equal(parseExif(bytes), null);
  // נתוני התמונה נשמרו בסוף
  assert.equal(bytes[bytes.length - 2], 0xff);
  assert.equal(bytes[bytes.length - 1], 0xd9);
});
test("EXIF: קובץ בלי מטא לא משתנה", () => {
  const plain = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02, 0xaa, 0xff, 0xd9]);
  const { bytes, removed } = stripExif(plain);
  assert.equal(removed, 0);
  assert.deepEqual([...bytes], [...plain]);
});
test("EXIF: המרת קואורדינטות GPS", () => {
  assert.equal(gpsToDecimal([32, 4, 26.4], "N"), 32.074);
  assert.equal(gpsToDecimal([34, 46, 46.4], "E"), 34.779556);
  assert.ok(gpsToDecimal([33, 0, 0], "S") < 0);
  assert.equal(gpsToDecimal([1], "N"), null);
});
test("EXIF: מיקום GPS מתוך תגיות", () => {
  const tags = { GPS: { GPSLatitude: [32, 4, 26.4], GPSLatitudeRef: "N", GPSLongitude: [34, 46, 46.4], GPSLongitudeRef: "E" } };
  const g = exifGps(tags);
  assert.ok(Math.abs(g.lat - 32.074) < 0.001, String(g.lat));
  assert.ok(Math.abs(g.lon - 34.7796) < 0.001, String(g.lon));
  assert.equal(exifGps({}), null);
});

/* ---------- CSV / גיליונות ---------- */
test("CSV: מזהה מפריד לפי השורה הראשונה", () => {
  assert.equal(detectDelimiter("a,b,c\n1,2,3"), ",");
  assert.equal(detectDelimiter("a;b;c\n1;2;3"), ";");
  assert.equal(detectDelimiter("a\tb\tc"), "\t");
  assert.equal(detectDelimiter("עמודה אחת"), ",");
});
test("CSV: פירסור עם מרכאות, פסיקים בתוך תא ועברית", () => {
  const rows = parseCsv('שם,עיר,הערה\n"כהן, דוד",חיפה,"שורה\nשנייה"\nשרה,תל אביב,');
  assert.equal(rows.length, 3);
  assert.equal(rows[1][0], "כהן, דוד");
  assert.equal(rows[1][2], "שורה\nשנייה");
  assert.equal(rows[2][1], "תל אביב");
});
test("CSV: מרכאה כפולה מיוצגת נכון", () => {
  const rows = parseCsv('a,b\n"הוא אמר ""שלום""",2');
  assert.equal(rows[1][0], 'הוא אמר "שלום"');
});
test("CSV: בנייה מוסיפה מרכאות רק כשצריך", () => {
  const csv = toCsv([["a", "b"], ["x,y", 'z"w']]);
  assert.equal(csv, 'a,b\n"x,y","z""w"');
});
test("CSV: מיזוג קבצים עם סדר עמודות שונה", () => {
  const t1 = { header: ["שם", "עיר"], rows: [["דוד", "חיפה"]] };
  const t2 = { header: ["עיר", "שם", "גיל"], rows: [["תל אביב", "שרה", "30"]] };
  const m = mergeRows([t1, t2]);
  assert.deepEqual(m.header, ["שם", "עיר", "גיל"]);
  assert.deepEqual(m.rows[0], ["דוד", "חיפה", ""]);
  assert.deepEqual(m.rows[1], ["שרה", "תל אביב", "30"]);
});
test("CSV: מיזוג עם הסרת כפילויות", () => {
  const t = { header: ["א"], rows: [["1"], ["2"]] };
  const m = mergeRows([t, t], { dedupe: true });
  assert.equal(m.rows.length, 2);
  const m2 = mergeRows([t, t]);
  assert.equal(m2.rows.length, 4);
});
test("CSV: פיצול לפי מספר שורות", () => {
  const chunks = chunkRows([[1], [2], [3], [4], [5]], 2);
  assert.equal(chunks.length, 3);
  assert.deepEqual(chunks[0], [[1], [2]]);
  assert.deepEqual(chunks[2], [[5]]);
});
test("CSV: קיבוץ לפי עמודה", () => {
  const g = groupRows([["a", "1"], ["b", "2"], ["a", "3"]], 0);
  assert.equal(g.size, 2);
  assert.equal(g.get("a").length, 2);
});

/* ---------- OCR ל-PDF ---------- */
test("OCR: טווח עמודים ריק = כל העמודים", () => {
  assert.deepEqual(parsePages("", 3), [1, 2, 3]);
  assert.deepEqual(parsePages("1-2,4", 5), [1, 2, 4]);
  assert.deepEqual(parsePages("9", 3), []);
  assert.deepEqual(parsePages("3-1", 3), [1, 2, 3]);
});

/* ---------- אסינכרוני ---------- */
await testAsync("hashText SHA-256 מוכר", async () => {
  const h = await D.hashText("abc", "SHA-256");
  assert.equal(h, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

/* ---------- PDF: סדר טקסט עברי ---------- */
test("pdf2: היפוך שורה שנשמרה ויזואלית מחזיר סדר קריאה", () => {
  assert.equal(reverseLine(".ןושאר דומע הז ,םלוע םולש"), "שלום עולם, זה עמוד ראשון.");
});
test("pdf2: מספרים נשארים קריאים אחרי היפוך", () => {
  assert.equal(reverseLine(".םירפסמ םע 2026 תירבע תקידב"), "בדיקת עברית 2026 עם מספרים.");
});
test("pdf2: מזהה שורה הפוכה ולא נוגע בשורה תקינה", () => {
  assert.equal(looksReversed(".ןושאר דומע הז ,םלוע םולש"), true);
  assert.equal(looksReversed("שלום עולם, זה עמוד ראשון."), false);
  assert.equal(looksReversed("Hello world"), false);
});
test("pdf2: fixHebrewOrder במצב אוטומטי מתקן רק שורות הפוכות", () => {
  const r = fixHebrewOrder("שלום עולם\nםלוע םולש", "auto");
  assert.equal(r.flipped, 1);
  assert.equal(r.text, "שלום עולם\nשלום עולם");
});
test("pdf2: מצב כמו בקובץ לא משנה כלום", () => {
  const r = fixHebrewOrder(".הפוכה הרוש", "keep");
  assert.equal(r.text, ".הפוכה הרוש");
  assert.equal(r.flipped, 0);
});

console.log(results.join("\n"));
console.log(`\n${pass} עברו, ${fail} נכשלו`);
if (fail) process.exit(1);
