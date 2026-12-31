import { h, input, button, field, row, grid, select, textarea, toast, downloadBlob, copyBtn, downloadBtn } from "../assets/core.js";
import { loadPdfLib } from "./pdf.js";

let pdfjsPromise = null;
function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("../vendor/pdfjs/pdf.min.mjs")
      .then((lib) => {
        lib.GlobalWorkerOptions.workerSrc = "vendor/pdfjs/pdf.worker.min.mjs";
        return lib;
      })
      .catch((e) => {
        pdfjsPromise = null;
        throw new Error("טעינת מנוע ה-PDF נכשלה: " + e.message);
      });
  }
  return pdfjsPromise;
}

async function openPdf(file) {
  const lib = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  return lib.getDocument({ data }).promise;
}

const kb = (n) => `${(n / 1024).toFixed(0)} ק״ב`;

// קורא טווח עמודים כמו "1-3,5" ומחזיר רשימת מספרים (מתחיל מ-1)
function parseRange(txt, pageCount) {
  const set = new Set();
  for (const part of String(txt).split(",")) {
    const p = part.trim();
    if (!p) continue;
    const m = p.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) {
      const a = Math.min(+m[1], +m[2]), b = Math.max(+m[1], +m[2]);
      for (let i = a; i <= b; i++) if (i >= 1 && i <= pageCount) set.add(i);
    } else if (/^\d+$/.test(p) && +p >= 1 && +p <= pageCount) set.add(+p);
  }
  return [...set].sort((a, b) => a - b);
}

const HEB = /[\u0590-\u05FF]/;
const FINAL = /[\u05DD\u05DF\u05E5\u05E3\u05DA]/; // ם ן ץ ף ך

// הופך שורה שנשמרה בסדר ויזואלי לסדר קריאה; ספרות ומילים באנגלית נשארות קריאות
export function reverseLine(line) {
  return line
    .split("")
    .reverse()
    .join("")
    .replace(/[0-9A-Za-z][0-9A-Za-z.\-_/]*/g, (m) => m.split("").reverse().join(""));
}

// שורה בעברית שנשמרה הפוך: אותיות סופיות מופיעות בראש המילים
export function looksReversed(line) {
  if (!HEB.test(line)) return false;
  let start = 0, end = 0;
  for (const w of line.split(/\s+/)) {
    const clean = w.replace(/[^\u0590-\u05FF]/g, "");
    if (!clean) continue;
    if (FINAL.test(clean[0])) start++;
    if (FINAL.test(clean[clean.length - 1])) end++;
  }
  return start > end;
}

export function fixHebrewOrder(text, mode = "auto") {
  if (mode === "keep") return { text, flipped: 0 };
  let flipped = 0;
  const lines = text.split("\n").map((line) => {
    const want = mode === "flip" ? HEB.test(line) : looksReversed(line);
    if (!want) return line;
    flipped++;
    return reverseLine(line);
  });
  return { text: lines.join("\n"), flipped };
}

// מאחד פריטי טקסט של עמוד לשורות קריאות
function pageText(items) {
  let text = "";
  for (const it of items) {
    if (typeof it.str !== "string") continue;
    text += it.str;
    if (it.hasEOL) text += "\n";
  }
  return text.replace(/[ \t]+\n/g, "\n").trim();
}

export const tools = [
  {
    id: "pdf-to-text",
    cat: "pdf",
    name: "חילוץ טקסט מ-PDF",
    desc: "מוציא את הטקסט מקובץ PDF לטקסט שאפשר להעתיק, לחפש ולערוך — כולל עברית.",
    tags: ["pdf", "טקסט", "חילוץ", "המרה", "עברית"],
    mount(root) {
      let file = null, pageCount = 0;
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const range = input({ placeholder: "ריק = כל העמודים. לדוגמה: 1-3,5" });
      const dir = select([["auto", "אוטומטי (מזהה עברית הפוכה)"], ["keep", "כמו בקובץ"], ["flip", "היפוך כל שורה עברית"]], "auto", () => {});
      const res = textarea({ rows: 16, placeholder: "הטקסט שיחולץ יופיע כאן" });
      const picker = h("input", { type: "file", accept: "application/pdf", class: "input" });
      picker.addEventListener("change", async () => {
        file = picker.files[0];
        if (!file) return;
        info.textContent = "קורא את הקובץ…";
        try {
          const doc = await openPdf(file);
          pageCount = doc.numPages;
          info.textContent = `${file.name} — ${pageCount} עמודים, ${kb(file.size)}`;
          doc.destroy();
        } catch (e) {
          info.textContent = "שגיאה בקריאת הקובץ: " + e.message;
        }
      });
      const run = async () => {
        if (!file) return toast("בחרו קובץ קודם", "bad");
        status.textContent = "מחלץ טקסט…";
        res.value = "";
        try {
          const doc = await openPdf(file);
          const pages = range.value.trim() ? parseRange(range.value, doc.numPages) : Array.from({ length: doc.numPages }, (_, i) => i + 1);
          if (!pages.length) { status.textContent = "לא נמצאו עמודים תקינים."; doc.destroy(); return; }
          const chunks = [];
          for (const n of pages) {
            const page = await doc.getPage(n);
            const content = await page.getTextContent();
            const txt = pageText(content.items);
            chunks.push(`— עמוד ${n} —\n${txt}`);
            status.textContent = `מחלץ… עמוד ${n} מתוך ${pages.length + pages[0] - 1}`;
          }
          doc.destroy();
          const fixed = fixHebrewOrder(chunks.join("\n\n"), dir.value);
          res.value = fixed.text;
          const chars = res.value.replace(/\s/g, "").length;
          status.textContent = chars
            ? `בוצע. ${chars.toLocaleString("he-IL")} תווים מ-${pages.length} עמודים${fixed.flipped ? ` (${fixed.flipped} שורות עבריות הופכו לסדר קריאה)` : ""}.`
            : "לא נמצא טקסט. ייתכן שזה PDF סרוק (תמונה) — המירו אותו לתמונות ואז הריצו עליהן את כלי זיהוי הטקסט (OCR).";
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      };
      root.append(
        h("div", { class: "panel" }, field("קובץ PDF", picker), info, grid(field("טווח עמודים", range, "ריק = כל העמודים"), field("סדר הטקסט", dir)), row(button("חילוץ טקסט", run)), status),
        h("div", { class: "panel" }, res, row(copyBtn(() => res.value), downloadBtn(() => res.value, "pdf-text.txt"))),
        h("div", { class: "note", text: "הקובץ מעובד בדפדפן שלכם (מנוע pdf.js בקוד פתוח) ולא נשלח לשום מקום. PDF שנבנה מימין לשמאל שומר לפעמים את האותיות בסדר הפוך; הכלי מזהה את זה לפי אותיות סופיות ומחזיר את סדר הקריאה. שורה קצרה בלי אות סופית עלולה להישאר הפוכה — אז בוחרים ״היפוך כל שורה עברית״." }),
      );
    },
  },
  {
    id: "pdf-to-images",
    cat: "pdf",
    name: "המרת PDF לתמונות",
    desc: "הופך כל עמוד בתדריך או בחשבונית לתמונת PNG — נוח לשליחה בוואטסאפ או לתצוגה בטלפון.",
    tags: ["pdf", "תמונות", "png", "המרה"],
    mount(root) {
      let file = null, pageCount = 0;
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const range = input({ placeholder: "ריק = כל העמודים. לדוגמה: 1-3" });
      const quality = select([["1", "רגיל (72 DPI)"], ["2", "טוב (144 DPI)"], ["3", "גבוה (216 DPI)"]], "2", () => {});
      const result = h("div");
      const picker = h("input", { type: "file", accept: "application/pdf", class: "input" });
      picker.addEventListener("change", async () => {
        file = picker.files[0];
        if (!file) return;
        info.textContent = "קורא את הקובץ…";
        try {
          const doc = await openPdf(file);
          pageCount = doc.numPages;
          info.textContent = `${file.name} — ${pageCount} עמודים, ${kb(file.size)}`;
          doc.destroy();
        } catch (e) {
          info.textContent = "שגיאה בקריאת הקובץ: " + e.message;
        }
      });
      let made = [];
      const run = async () => {
        if (!file) return toast("בחרו קובץ קודם", "bad");
        result.replaceChildren();
        made = [];
        const scale = Number(quality.value);
        try {
          const doc = await openPdf(file);
          const pages = range.value.trim() ? parseRange(range.value, doc.numPages) : Array.from({ length: doc.numPages }, (_, i) => i + 1);
          if (!pages.length) { status.textContent = "לא נמצאו עמודים תקינים."; doc.destroy(); return; }
          const cards = [];
          for (const n of pages) {
            status.textContent = `ממיר… עמוד ${n} (${pages.indexOf(n) + 1} מתוך ${pages.length})`;
            const page = await doc.getPage(n);
            const viewport = page.getViewport({ scale });
            const canvas = document.createElement("canvas");
            canvas.width = Math.floor(viewport.width);
            canvas.height = Math.floor(viewport.height);
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#fff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport }).promise;
            const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
            const name = `page-${String(n).padStart(2, "0")}.png`;
            made.push({ name, blob });
            const url = URL.createObjectURL(blob);
            cards.push(h("div", { class: "panel", style: "padding:10px" },
              h("img", { src: url, style: "width:100%;border-radius:8px;border:1px solid var(--line)" }),
              row(h("span", { class: "hint", text: `${name} · ${kb(blob.size)}` }), button("הורדה", () => downloadBlob(name, blob), "ghost"))));
            result.replaceChildren(h("div", { class: "cards", style: "grid-template-columns:repeat(auto-fill,minmax(240px,1fr))" }, ...cards));
          }
          doc.destroy();
          const all = h("button", { class: "btn primary", onclick: () => made.forEach((m, i) => setTimeout(() => downloadBlob(m.name, m.blob), i * 350)) }, `הורדת כל ${made.length} התמונות`);
          result.append(h("div", { class: "panel" }, row(all, h("span", { class: "hint", text: "הדפדפן ישמור אותן אחת אחרי השנייה" }))));
          status.textContent = made.length === 1 ? "בוצע. תמונה אחת." : `בוצע. ${made.length} תמונות.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      };
      root.append(
        h("div", { class: "panel" }, field("קובץ PDF", picker), info, grid(field("טווח עמודים", range, "ריק = כל העמודים"), field("איכות", quality)), row(button("המרה לתמונות", run)), status),
        result,
        h("div", { class: "note", text: "ההמרה רצה בדפדפן שלכם ולא נשלחת לשום מקום. PDF סרוק יוצא כתמונה — אפשר להריץ עליה אחר כך את כלי זיהוי הטקסט (OCR)." }),
      );
    },
  },
  {
    id: "pdf-reorder",
    cat: "pdf",
    name: "סידור מחדש ומחיקת עמודים",
    desc: "מסדר מחדש את עמודי ה-PDF לפי הסדר שתכתבו, ומאפשר למחוק עמודים — בלי להעלות את הקובץ.",
    tags: ["pdf", "עמודים", "סדר", "מחיקה"],
    mount(root) {
      let file = null, pageCount = 0;
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const order = input({ placeholder: "לדוגמה: 3,1,2,5-7" });
      const picker = h("input", { type: "file", accept: "application/pdf", class: "input" });
      picker.addEventListener("change", async () => {
        file = picker.files[0];
        if (!file) return;
        info.textContent = "קורא את הקובץ…";
        try {
          const { PDFDocument } = await loadPdfLib();
          const doc = await PDFDocument.load(await file.arrayBuffer());
          pageCount = doc.getPageCount();
          info.textContent = `${file.name} — ${pageCount} עמודים, ${kb(file.size)}`;
          order.value = `1-${pageCount}`;
        } catch (e) { info.textContent = "שגיאה בקריאת הקובץ: " + e.message; }
      });
      // כמו parseRange אבל שומר על הסדר שנכתב
      const orderedPages = (txt) => {
        const list = [];
        for (const part of String(txt).split(",")) {
          const p = part.trim();
          if (!p) continue;
          const m = p.match(/^(\d+)\s*-\s*(\d+)$/);
          if (m) {
            const a = +m[1], b = +m[2], step = a <= b ? 1 : -1;
            for (let i = a; step > 0 ? i <= b : i >= b; i += step) if (i >= 1 && i <= pageCount) list.push(i);
          } else if (/^\d+$/.test(p) && +p >= 1 && +p <= pageCount) list.push(+p);
        }
        return list;
      };
      const run = async () => {
        if (!file) return toast("בחרו קובץ קודם", "bad");
        const pages = orderedPages(order.value);
        if (!pages.length) return toast("לא נמצאו עמודים תקינים", "bad");
        status.textContent = "מסדר…";
        try {
          const { PDFDocument } = await loadPdfLib();
          const src = await PDFDocument.load(await file.arrayBuffer());
          const out = await PDFDocument.create();
          const copied = await out.copyPages(src, pages.map((n) => n - 1));
          copied.forEach((p) => out.addPage(p));
          const bytes = await out.save();
          downloadBlob("reordered.pdf", new Blob([bytes], { type: "application/pdf" }));
          status.textContent = `בוצע. ${pages.length} עמודים בסדר החדש: ${pages.join(", ")}`;
        } catch (e) { status.textContent = "שגיאה: " + e.message; }
      };
      root.append(h("div", { class: "panel" }, field("קובץ PDF", picker), info,
        field("סדר העמודים", order, "כתבו את המספרים בסדר הרצוי, או טווחים. עמוד שלא כתבתם — נמחק מהעותק."),
        row(button("סידור והורדה", run)), status),
        h("div", { class: "note", text: "הקובץ מעובד בדפדפן שלכם ולא נשלח לשום מקום. הקובץ המקורי לא משתנה — מתקבל עותק חדש." }));
    },
  },
  {
    id: "pdf-compress",
    cat: "pdf",
    name: "כיווץ PDF",
    desc: "מקטין את נפח ה-PDF על ידי הפיכת העמודים לתמונות באיכות שתבחרו — מצוין לסריקות ולמצגות כבדות.",
    tags: ["pdf", "כיווץ", "compress", "גודל"],
    mount(root) {
      let file = null, pageCount = 0;
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const quality = select([["0.85", "איכות גבוהה (קובץ גדול יותר)"], ["0.7", "מאוזן"], ["0.5", "קובץ קטן (איכות בינונית)"], ["0.35", "הכי קטן (טקסט עלול להיטשטש)"]], "0.7", () => {});
      const picker = h("input", { type: "file", accept: "application/pdf", class: "input" });
      picker.addEventListener("change", async () => {
        file = picker.files[0];
        if (!file) return;
        info.textContent = "קורא את הקובץ…";
        try {
          const doc = await openPdf(file);
          pageCount = doc.numPages;
          info.textContent = `${file.name} — ${pageCount} עמודים, ${kb(file.size)}`;
          doc.destroy();
        } catch (e) { info.textContent = "שגיאה בקריאת הקובץ: " + e.message; }
      });
      const run = async () => {
        if (!file) return toast("בחרו קובץ קודם", "bad");
        status.textContent = "מכווץ…";
        try {
          const q = Number(quality.value);
          const { PDFDocument } = await loadPdfLib();
          const doc = await openPdf(file);
          const out = await PDFDocument.create();
          for (let n = 1; n <= doc.numPages; n++) {
            status.textContent = `מכווץ… עמוד ${n} מתוך ${doc.numPages}`;
            const page = await doc.getPage(n);
            const base = page.getViewport({ scale: 1 });
            const viewport = page.getViewport({ scale: 2 });
            const canvas = document.createElement("canvas");
            canvas.width = Math.floor(viewport.width);
            canvas.height = Math.floor(viewport.height);
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#fff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport }).promise;
            const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", q));
            const jpg = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
            const p = out.addPage([base.width, base.height]);
            p.drawImage(jpg, { x: 0, y: 0, width: base.width, height: base.height });
          }
          doc.destroy();
          const bytes = await out.save();
          const before = file.size, after = bytes.length;
          const saved = Math.round((1 - after / before) * 100);
          downloadBlob("compressed.pdf", new Blob([bytes], { type: "application/pdf" }));
          status.textContent = saved > 0
            ? `בוצע. ${kb(before)} → ${kb(after)} (חסכון של ${saved}%).`
            : `בוצע, אבל הקובץ לא קטן (${kb(before)} → ${kb(after)}). נסו איכות נמוכה יותר.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      };
      root.append(
        h("div", { class: "panel" }, field("קובץ PDF", picker), info, field("איכות", quality), row(button("כיווץ והורדה", run)), status),
        h("div", { class: "note", text: "הכיווץ הופך כל עמוד לתמונה ולכן הטקסט לא יישאר ניתן לבחירה או לחיפוש. הוא מתאים במיוחד ל-PDF סרוק או לתמונות; אם הקובץ כבר קטן — הוא עלול דווקא לגדול. הכול רץ בדפדפן." }),
      );
    },
  },
];
