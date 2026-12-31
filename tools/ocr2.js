import { h, input, button, field, row, grid, select, textarea, toast, copyBtn, downloadBtn } from "../assets/core.js";
import { fixHebrewOrder } from "./pdf2.js";

let pdfjsPromise = null;
function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("../vendor/pdfjs/pdf.min.mjs")
      .then((lib) => {
        lib.GlobalWorkerOptions.workerSrc = "vendor/pdfjs/pdf.worker.min.mjs";
        return lib;
      })
      .catch((e) => { pdfjsPromise = null; throw new Error("טעינת מנוע ה-PDF נכשלה: " + e.message); });
  }
  return pdfjsPromise;
}

function loadScript(src, globalName) {
  if (globalThis[globalName]) return Promise.resolve(globalThis[globalName]);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve(globalThis[globalName]);
    s.onerror = () => reject(new Error("טעינת מנוע הזיהוי נכשלה. בדקו את החיבור לאינטרנט."));
    document.head.append(s);
  });
}

const kb = (n) => `${(n / 1024).toFixed(0)} ק״ב`;

// קורא טווח עמודים כמו "1-3,5" ומחזיר רשימת מספרים (מתחיל מ-1)
export function parsePages(txt, pageCount) {
  if (!String(txt).trim()) return Array.from({ length: pageCount }, (_, i) => i + 1);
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

export const tools = [
  {
    id: "ocr-pdf",
    cat: "pdf",
    name: "זיהוי טקסט ב-PDF סרוק (OCR)",
    desc: "מחלץ טקסט מ-PDF שהוא בעצם תמונה — סריקה, צילום או פקס. עברית, אנגלית או שתיהן.",
    tags: ["pdf", "ocr", "סרוק", "סריקה", "עברית"],
    mount(root) {
      let file = null, pageCount = 0;
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const result = h("div");
      const res = textarea({ rows: 18, placeholder: "הטקסט שיזוהה יופיע כאן, עמוד אחרי עמוד" });
      const lang = select([["heb+eng", "עברית + אנגלית"], ["heb", "עברית"], ["eng", "אנגלית"]], "heb+eng", () => {});
      const range = input({ placeholder: "ריק = כל העמודים. לדוגמה: 1-3" });
      const scale = select([["2", "רגיל (144 DPI)"], ["3", "גבוה (216 DPI) — מדויק יותר, איטי"], ["1.5", "מהיר (108 DPI)"]], "2", () => {});
      const runBtn = button("זיהוי טקסט", run);
      runBtn.disabled = true;

      const picker = h("input", { type: "file", accept: "application/pdf", class: "input" });
      picker.addEventListener("change", async () => {
        file = picker.files[0] || null;
        res.value = "";
        result.replaceChildren();
        if (!file) return;
        info.textContent = "קורא את הקובץ…";
        try {
          const lib = await loadPdfjs();
          const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
          pageCount = doc.numPages;
          info.textContent = `${file.name} — ${pageCount} עמודים, ${kb(file.size)}`;
          doc.destroy();
          runBtn.disabled = false;
        } catch (e) {
          info.textContent = "שגיאה בקריאת הקובץ: " + e.message;
        }
      });

      async function run() {
        if (!file) return toast("בחרו קובץ PDF קודם", "bad");
        runBtn.disabled = true;
        res.value = "";
        result.replaceChildren();
        const started = Date.now();
        try {
          const pages = parsePages(range.value, pageCount);
          if (!pages.length) throw new Error("לא נמצאו עמודים תקינים בטווח");
          if (pages.length > 30) throw new Error("עד 30 עמודים בכל הרצה. עבדו בטווחים — עיבוד בדפדפן של קובץ גדול ייתקע.");

          status.textContent = "טוען את מנוע הזיהוי (בפעם הראשונה יורדת חבילת שפה, כמה MB)…";
          const Tesseract = await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js", "Tesseract");
          const worker = await Tesseract.createWorker(lang.value, 1, {
            logger: (m) => {
              if (m.status === "recognizing text") status.textContent = `${status.dataset.page || ""}מזהה… ${Math.round(m.progress * 100)}%`;
            },
          });

          const lib = await loadPdfjs();
          const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
          const chunks = [];
          for (let i = 0; i < pages.length; i++) {
            const n = pages[i];
            status.dataset.page = `עמוד ${n} (${i + 1} מתוך ${pages.length}) — `;
            status.textContent = `${status.dataset.page}מצייר את העמוד…`;
            const page = await doc.getPage(n);
            const viewport = page.getViewport({ scale: Number(scale.value) || 2 });
            const canvas = document.createElement("canvas");
            canvas.width = Math.floor(viewport.width);
            canvas.height = Math.floor(viewport.height);
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#fff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport }).promise;
            status.textContent = `${status.dataset.page}מזהה טקסט…`;
            const { data } = await worker.recognize(canvas);
            const text = (data.text || "").trim();
            chunks.push(`— עמוד ${n} —\n${text || "(לא זוהה טקסט בעמוד הזה)"}`);
          }
          doc.destroy();
          await worker.terminate();
          status.dataset.page = "";

          const fixed = fixHebrewOrder(chunks.join("\n\n"), "auto");
          res.value = fixed.text;
          const chars = res.value.replace(/\s/g, "").length;
          const empty = chunks.filter((c) => c.includes("(לא זוהה טקסט")).length;
          status.textContent = `בוצע. ${pages.length} עמודים, ${chars.toLocaleString("he-IL")} תווים${empty ? `, ${empty} עמודים בלי טקסט` : ""} · ${Math.round((Date.now() - started) / 1000)} שניות`;
          if (!chars) {
            result.append(h("div", { class: "out bad", text: "לא זוהה טקסט. נסו איכות גבוהה יותר (216 DPI), בדקו שהעמודים באמת מכילים טקסט בתמונה, או בחרו שפה אחרת." }));
          }
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        } finally {
          runBtn.disabled = false;
        }
      }

      root.append(
        h("div", { class: "panel" }, field("קובץ PDF סרוק", picker), info,
          grid(field("שפה", lang), field("איכות הזיהוי", scale)),
          field("טווח עמודים", range, "ריק = כל העמודים, עד 30 בכל הרצה"),
          row(runBtn), status),
        h("div", { class: "panel" }, res, row(copyBtn(() => res.value), downloadBtn(() => res.value, "ocr.txt"))),
        result,
        h("div", { class: "note", text: "הקובץ מעובד בדפדפן שלכם (pdf.js ו-Tesseract בקוד פתוח) ולא נשלח לשום מקום; רק חבילת השפה יורדת מהאינטרנט בפעם הראשונה. אם ה-PDF מכיל טקסט אמיתי (לא סריקה) — הכלי ״חילוץ טקסט מ-PDF״ מהיר ומדויק יותר." }),
      );
    },
  },
];
