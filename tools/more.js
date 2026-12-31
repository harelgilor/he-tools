import { h, input, textarea, button, field, row, grid, outLine, copyBtn, downloadBlob, select, toast, debounce } from "../assets/core.js";
import { numberToHebrew, numberToHebrewWithDecimals } from "../assets/logic/hebrewnum.js";
import { parseCron, nextRuns, describeCron } from "../assets/logic/cron.js";
import { diffJson, formatValue } from "../assets/logic/jsondiff.js";
import { tradePnl, positionSize, workHours } from "../assets/logic/trade.js";
import * as C from "../assets/logic/calc.js";
import { upcomingHolidays } from "../assets/logic/holidays.js";

function loadScript(src, globalName) {
  if (globalThis[globalName]) return Promise.resolve(globalThis[globalName]);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve(globalThis[globalName]);
    s.onerror = () => reject(new Error("טעינת הספרייה נכשלה: " + src));
    document.head.append(s);
  });
}

export const tools = [
  {
    id: "number-to-words",
    cat: "hebrew",
    name: "מספר למילים בעברית",
    desc: "הופך מספר למילים — שימושי לצ׳קים, חוזים והודעות. כולל בחירת לשון זכר או נקבה.",
    tags: ["מילים", "מספר", "סכום", "צ'ק"],
    mount(root) {
      const val = input({ value: "1234" });
      const gender = select([["m", "לשון זכר"], ["f", "לשון נקבה"]], "m", () => render());
      const big = h("div", { class: "out big" });
      const alt = h("div");
      function render() {
        try {
          big.textContent = numberToHebrewWithDecimals(val.value, gender.value);
          const n = Number(val.value);
          alt.replaceChildren(
            outLine("בספרות", n.toLocaleString("he-IL")),
            outLine("בשקלים (מילים)", `${numberToHebrew(Math.trunc(n), gender.value)} שקלים`),
            outLine("לשון שנייה", numberToHebrewWithDecimals(val.value, gender.value === "m" ? "f" : "m")),
          );
        } catch (e) { big.textContent = e.message; alt.replaceChildren(); }
      }
      val.addEventListener("input", debounce(render, 200));
      root.append(h("div", { class: "panel" }, grid(field("המספר", val), field("לשון", gender)), big, alt, row(copyBtn(() => big.textContent))));
      render();
    },
  },
  {
    id: "qr-code",
    cat: "dev",
    name: "מחולל QR",
    desc: "יוצר קוד QR מטקסט או מקישור, ומוריד אותו כתמונה. הכול בדפדפן.",
    tags: ["qr", "ברקוד", "קישור"],
    mount(root) {
      const text = input({ placeholder: "https://example.com", value: "https://" });
      const size = input({ type: "number", value: 8, min: 2, max: 20 });
      const ec = select([["L", "נמוכה (L)"], ["M", "בינונית (M)"], ["Q", "גבוהה (Q)"], ["H", "גבוהה מאוד (H)"]], "M", () => render());
      const holder = h("div", { class: "preview", style: "display:grid;place-items:center" });
      let svgMarkup = "";
      const render = debounce(async () => {
        try {
          const qrcode = await loadScript("vendor/qrcode.min.js", "qrcode");
          if (!text.value.trim()) { holder.replaceChildren(h("span", { class: "hint", text: "כתבו טקסט או קישור" })); svgMarkup = ""; return; }
          const qr = qrcode(0, ec.value);
          qr.addData(text.value);
          qr.make();
          svgMarkup = qr.createSvgTag({ cellSize: Number(size.value) || 8, margin: 4 });
          holder.innerHTML = svgMarkup;
        } catch (e) { holder.replaceChildren(h("span", { class: "hint", text: e.message })); }
      }, 300);
      text.addEventListener("input", render);
      [size, ec].forEach((el) => el.addEventListener("change", render));
      const downloadSvg = () => {
        if (!svgMarkup) return toast("אין קוד להורדה", "bad");
        downloadBlob("qr.svg", new Blob([svgMarkup], { type: "image/svg+xml" }));
      };
      const downloadPng = () => {
        if (!svgMarkup) return toast("אין קוד להורדה", "bad");
        const img = new Image();
        const svg64 = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgMarkup)));
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const px = 1024;
          canvas.width = px; canvas.height = px;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, px, px);
          ctx.drawImage(img, 0, 0, px, px);
          canvas.toBlob((blob) => downloadBlob("qr.png", blob), "image/png");
        };
        img.src = svg64;
      };
      root.append(h("div", { class: "panel" }, field("טקסט או קישור", text), grid(field("גודל תא (פיקסלים)", size), field("רמת תיקון שגיאות", ec)), row(button("הורדת PNG", downloadPng), button("הורדת SVG", downloadSvg, "ghost")), holder));
      render();
    },
  },
  {
    id: "cron-parser",
    cat: "dev",
    name: "מפרש Cron",
    desc: "מסביר ביטוי cron בעברית ומראה את חמש ההרצות הבאות.",
    tags: ["cron", "תזמון", "schedule"],
    mount(root) {
      const expr = input({ value: "*/15 9-17 * * 0-4" });
      const desc = h("div", { class: "note" });
      const list = h("div");
      const render = debounce(() => {
        try {
          desc.textContent = describeCron(expr.value);
          const runs = nextRuns(expr.value, new Date(), 5);
          list.replaceChildren(...(runs.length ? runs.map((d, i) => outLine(`הרצה ${i + 1}`, d.toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "short", timeStyle: "short" }))) : [outLine("תוצאה", "לא נמצאו הרצות בטווח החיפוש")]));
        } catch (e) { desc.textContent = "שגיאה: " + e.message; list.replaceChildren(); }
      }, 300);
      expr.addEventListener("input", render);
      const presets = [
        ["*/15 9-17 * * 0-4", "כל 15 דקות בשעות העבודה"],
        ["0 8 * * 0", "כל יום ראשון ב-8:00"],
        ["0 0 1 * *", "בראשון לכל חודש"],
        ["30 9 * * 0-4", "9:30 בכל יום עבודה"],
      ];
      root.append(h("div", { class: "panel" }, field("ביטוי cron", expr, "דקה שעה יום-בחודש חודש יום-בשבוע"),
        row(...presets.map(([e, label]) => button(label, () => { expr.value = e; render(); }, "ghost"))), desc, list),
        h("div", { class: "note", text: "ימי השבוע: 0 = ראשון, 6 = שבת. הזמנים מוצגים לפי שעון ישראל." }));
      render();
    },
  },
  {
    id: "json-diff",
    cat: "dev",
    name: "השוואת שני JSON",
    desc: "מראה בדיוק אילו מפתחות נוספו, נמחקו או השתנו בין שני מסמכי JSON.",
    tags: ["json", "diff", "השוואה"],
    mount(root) {
      const a = textarea({ rows: 10, placeholder: '{"a":1}' });
      const b = textarea({ rows: 10, placeholder: '{"a":2,"b":3}' });
      const res = h("div");
      const run = debounce(() => {
        try {
          const ja = a.value.trim() ? JSON.parse(a.value) : {};
          const jb = b.value.trim() ? JSON.parse(b.value) : {};
          const d = diffJson(ja, jb);
          if (!d.length) { res.replaceChildren(h("div", { class: "note", text: "המסמכים זהים" })); return; }
          res.replaceChildren(
            h("div", { class: "note", text: `${d.length} הבדלים` }),
            ...d.map((x) => outLine(`${x.kind === "added" ? "נוסף" : x.kind === "removed" ? "נמחק" : "השתנה"} · ${x.path}`,
              x.kind === "changed" ? `${formatValue(x.from)} → ${formatValue(x.to)}` : formatValue(x.to ?? x.from))),
          );
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      }, 350);
      [a, b].forEach((el) => el.addEventListener("input", run));
      root.append(h("div", { class: "panel" }, grid(field("JSON ראשון", a), field("JSON שני", b))), h("div", { class: "panel" }, res));
    },
  },
  {
    id: "work-hours",
    cat: "calc",
    name: "מחשבון שעות עבודה ושכר",
    desc: "שעות עבודה מתחילת משמרת עד סופה, כולל הפסקה ושעות נוספות לפי 125% ו-150%.",
    tags: ["שעות", "שכר", "שעות נוספות", "משמרת"],
    mount(root) {
      const start = input({ type: "time", value: "09:00" });
      const end = input({ type: "time", value: "17:30" });
      const brk = input({ type: "number", value: 30, min: 0 });
      const rate = input({ type: "number", value: 60, min: 0 });
      const res = h("div");
      const run = () => {
        try {
          const r = workHours({ start: start.value, end: end.value, breakMin: +brk.value, hourlyRate: +rate.value });
          res.replaceChildren(
            outLine("שעות נטו", C.formatNum(r.hours, 2)),
            outLine("שעות רגילות", C.formatNum(r.standard, 2)),
            outLine("שעות נוספות 125%", C.formatNum(r.otFirst, 2)),
            outLine("שעות נוספות 150%", C.formatNum(r.otSecond, 2)),
            outLine("שכר ברוטו ליום", C.formatILS(r.pay, 2)),
          );
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      };
      [start, end, brk, rate].forEach((el) => el.addEventListener("input", run));
      root.append(h("div", { class: "panel" }, grid(field("תחילת משמרת", start), field("סוף משמרת", end)),
        grid(field("הפסקה (דקות)", brk), field("שכר לשעה (₪)", rate)), res,
        h("div", { class: "note", text: "לפי חוק שעות עבודה ומנוחה: 8 שעות ביום, שעתיים נוספות ב-125% ומעבר לכך 150%. החישוב הערכה בלבד." })));
      run();
    },
  },
  {
    id: "trade-pnl",
    cat: "calc",
    name: "מחשבון רווח מעסקה",
    desc: "רווח או הפסד בעסקת מניות, בשקלים ובדולרים, כולל עמלות ומחיר איזון.",
    tags: ["מסחר", "מניות", "רווח", "pnl"],
    mount(root) {
      const shares = input({ type: "number", placeholder: "100" });
      const entry = input({ type: "number", placeholder: "כניסה" });
      const exit = input({ type: "number", placeholder: "יציאה" });
      const comm = input({ type: "number", placeholder: "עמלות", value: 0 });
      const fx = input({ type: "number", placeholder: "שער דולר", value: 3.2 });
      const res = h("div");
      const run = () => {
        try {
          const r = tradePnl({ shares: +shares.value, entry: +entry.value, exit: +exit.value, commission: +comm.value || 0, fx: +fx.value || 1 });
          res.replaceChildren(
            outLine("רווח נקי (USD)", `$${C.formatNum(r.netUsd, 2)}`),
            outLine("רווח נקי (₪)", C.formatILS(r.netIls, 0)),
            outLine("שינוי באחוזים", `${r.pct >= 0 ? "+" : ""}${C.formatNum(r.pct, 2)}%`),
            outLine("סך עמלות", `$${C.formatNum(r.fees, 2)}`),
            outLine("מחיר איזון", `$${C.formatNum(r.breakEven, 2)}`),
          );
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      };
      [shares, entry, exit, comm, fx].forEach((el) => el.addEventListener("input", run));
      root.append(h("div", { class: "panel" }, grid(field("מספר מניות", shares), field("מחיר כניסה ($)", entry)),
        grid(field("מחיר יציאה ($)", exit), field("עמלות ($)", comm)), field("שער דולר־שקל", fx), res,
        h("div", { class: "note", text: "הערכה בלבד, לא ייעוץ השקעות. לא כולל מיסים." })));
    },
  },

  {
    id: "upcoming-holidays",
    cat: "hebrew",
    name: "החגים הבאים",
    desc: "החגים היהודיים בשנה הקרובה, עם התאריך הלועזי ובעוד כמה ימים כל חג.",
    tags: ["חגים", "לוח עברי", "חג", "holidays"],
    mount(root) {
      const res = h("div");
      const render = () => {
        const list = upcomingHolidays(new Date(), 10);
        res.replaceChildren(h("table", { class: "tbl" },
          h("tr", {}, h("th", { text: "חג" }), h("th", { text: "תאריך לועזי" }), h("th", { text: "בעוד" })),
          ...list.map((x) => h("tr", {},
            h("td", { text: x.name }),
            h("td", { text: x.date.toLocaleDateString("he-IL", { dateStyle: "full", timeZone: "Asia/Jerusalem" }) }),
            h("td", { class: "num", text: x.inDays === 0 ? "היום" : `${x.inDays} ימים` })),
          )));
      };
      root.append(h("div", { class: "panel" }, h("h3", { text: "החגים הבאים" }), res,
        h("div", { class: "note", text: "חישוב לפי לוח השנה העברי. ימים טובים וחגי ישראל בלבד; לא כולל יום העצמאות וימי זיכרון שמשתנים לפי החלטות." })));
      render();
    },
  },
  {
    id: "extract-data",
    cat: "text",
    name: "חילוץ קישורים, מיילים ומספרים",
    desc: "מוציא מטקסט את כל הקישורים, כתובות המייל ומספרי הטלפון, בלי למיין ביד.",
    tags: ["חילוץ", "קישורים", "מייל", "טלפון"],
    mount(root) {
      const ta = textarea({ rows: 10, placeholder: "הדביקו טקסט עם קישורים, מיילים או טלפונים" });
      const res = h("div");
      const run = debounce(() => {
        const text = ta.value;
        const urls = [...new Set(text.match(/https?:\/\/[^\s<>"')\]]+/g) || [])];
        const emails = [...new Set(text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) || [])];
        const phones = [...new Set(text.match(/(?:\+972[-\s]?|0)(?:\d[-\s]?){8,9}\d/g) || [])];
        const block = (title, arr) => h("div", {},
          h("h3", { text: `${title} (${arr.length})` }),
          h("div", { class: "out mono", text: arr.length ? arr.join("\n") : "לא נמצאו" }));
        res.replaceChildren(block("קישורים", urls), block("כתובות מייל", emails), block("מספרי טלפון", phones));
      }, 300);
      ta.addEventListener("input", run);
      root.append(h("div", { class: "panel" }, ta), h("div", { class: "panel" }, res));
    },
  },
];
