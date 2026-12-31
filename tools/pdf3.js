import { h, input, button, field, row, grid, select, textarea, toast, downloadBlob, downloadBtn, copyBtn } from "../assets/core.js";
import { loadPdfLib } from "./pdf.js";
import { fixHebrewOrder } from "./pdf2.js";
import { diffLines } from "../assets/logic/text.js";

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

async function openPdf(file) {
  const lib = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  return lib.getDocument({ data }).promise;
}

const kb = (n) => `${(n / 1024).toFixed(0)} ק״ב`;

/* פונט עברי להטבעת ערכים בשדות טופס (pdf-lib בלי פונט תואם מייצר טקסט שבור) */
let fontkitPromise = null;
function loadFontkit() {
  if (globalThis.fontkit) return Promise.resolve(globalThis.fontkit);
  if (!fontkitPromise) {
    fontkitPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "vendor/fontkit.umd.min.js";
      s.onload = () => resolve(globalThis.fontkit);
      s.onerror = () => { fontkitPromise = null; reject(new Error("טעינת מנוע הפונטים נכשלה")); };
      document.head.append(s);
    });
  }
  return fontkitPromise;
}

let hebrewFontBytes = null;
export async function embedHebrewFont(doc) {
  if (!hebrewFontBytes) {
    const res = await fetch("vendor/Heebo-Regular.ttf");
    if (!res.ok) throw new Error("לא נמצא קובץ הפונט העברי");
    hebrewFontBytes = new Uint8Array(await res.arrayBuffer());
  }
  const fk = await loadFontkit();
  doc.registerFontkit(fk);
  return doc.embedFont(hebrewFontBytes, { subset: true });
}
const pdfPicker = (onFile) => {
  const inp = h("input", { type: "file", accept: "application/pdf", class: "input" });
  inp.addEventListener("change", () => { const f = inp.files[0]; if (f) onFile(f); });
  return inp;
};

// ממיר לחיצה על התצוגה המקדימה לקואורדינטות בעמוד ה-PDF (נקודות, מלמטה)
export function placeSignature({ clickX, clickY, previewWidth, previewHeight, pageWidth, pageHeight, sigWidthPx, sigHeightPx, previewSigWidth }) {
  const scale = pageWidth / previewWidth;
  const width = previewSigWidth * scale;
  const height = (sigHeightPx / sigWidthPx) * width;
  const x = Math.max(0, Math.min(pageWidth - width, clickX * scale - width / 2));
  const y = Math.max(0, Math.min(pageHeight - height, pageHeight - clickY * scale - height / 2));
  void previewHeight;
  return { x, y, width, height };
}

// מחשב היכן לצייר מספר בייטס לפי מיקום ובשוליים
export function batesPosition({ pageWidth, pageHeight, textWidth, fontSize, position, margin = 24 }) {
  const vertical = position[0];
  const horizontal = position[1];
  const y = vertical === "t" ? pageHeight - margin - fontSize : margin;
  const x = horizontal === "r" ? pageWidth - margin - textWidth : horizontal === "c" ? (pageWidth - textWidth) / 2 : margin;
  return { x, y };
}

export function formatBates({ prefix = "", start = 1, index = 0, digits = 6, total = 0, showTotal = false }) {
  const n = String(start + index).padStart(digits, "0");
  const base = `${prefix}${n}`;
  return showTotal ? `${base} / ${prefix}${String(start + total - 1).padStart(digits, "0")}` : base;
}

const HEB = /[\u0590-\u05FF]/;
function pageToText(items) {
  let text = "";
  for (const it of items) {
    if (typeof it.str !== "string") continue;
    text += it.str;
    if (it.hasEOL) text += "\n";
  }
  return text.replace(/[ \t]+\n/g, "\n").trim();
}

// מזהה סוג שדה לפי היכולות שלו — ספריית ה-PDF המכווצת לא משמרת שמות מחלקה
export function fieldKind(fld) {
  if (typeof fld.isChecked === "function") return "check";
  if (typeof fld.getOptions === "function") return "choice";
  return "text";
}

export const tools = [
  {
    id: "pdf-sign",
    cat: "pdf",
    name: "חתימה על PDF",
    desc: "מציירים חתימה עם העכבר או האצבע ומניחים אותה על הקובץ במקום שתבחרו — חוזה, טופס או אישור.",
    tags: ["pdf", "חתימה", "signature", "חוזה"],
    mount(root) {
      let file = null, doc = null, pageCount = 0, pageSize = null;
      let sigCanvas = null, hasInk = false;
      const status = h("div", { class: "note" });
      const info = h("div", { class: "note" });
      const previewWrap = h("div", { class: "sig-preview", style: "position:relative;display:inline-block;max-width:100%;margin-top:12px" });
      const previewImg = h("img", { style: "display:block;max-width:100%;border:1px solid var(--line);border-radius:8px" });
      const marker = h("div", {
        style: "position:absolute;border:2px dashed #6ea8fe;border-radius:4px;pointer-events:none;display:none;background:rgba(110,168,254,.12)",
      });
      previewWrap.append(previewImg, marker);

      const pageInput = input({ type: "number", value: 1, min: 1, dir: "ltr" });
      const widthPct = input({ type: "range", min: 10, max: 60, value: 30 });
      const widthLabel = h("span", { class: "hint", text: "30% מרוחב העמוד" });
      const withDate = select([["0", "בלי תאריך"], ["1", "עם תאריך היום"]], "0", () => {});
      const mode = select([["draw", "ציור חופשי"], ["type", "הקלדת שם"]], "draw", () => { renderSigPad(); });
      const nameInput = input({ placeholder: "השם לחתימה", value: "" });
      nameInput.style.display = "none";
      const sigHost = h("div");

      let place = null; // {x,y,width,height} בנקודות PDF

      function renderSigPad() {
        if (mode.value === "type") {
          nameInput.style.display = "";
          sigHost.replaceChildren();
          return;
        }
        nameInput.style.display = "none";
        sigCanvas = h("canvas", { width: 600, height: 220, style: "width:100%;max-width:420px;border:1px dashed var(--line);border-radius:10px;background:#fff;touch-action:none;cursor:crosshair" });
        const ctx = sigCanvas.getContext("2d");
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#111";
        let drawing = false;
        const pos = (e) => {
          const r = sigCanvas.getBoundingClientRect();
          return { x: ((e.clientX - r.left) / r.width) * sigCanvas.width, y: ((e.clientY - r.top) / r.height) * sigCanvas.height };
        };
        sigCanvas.addEventListener("pointerdown", (e) => {
          drawing = true;
          hasInk = true;
          const p = pos(e);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          try { sigCanvas.setPointerCapture(e.pointerId); } catch {}
        });
        sigCanvas.addEventListener("pointermove", (e) => {
          if (!drawing) return;
          const p = pos(e);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        });
        sigCanvas.addEventListener("pointerup", () => { drawing = false; });
        sigCanvas.addEventListener("pointerleave", () => { drawing = false; });
        const clearBtn = button("ניקוי", () => { ctx.clearRect(0, 0, sigCanvas.width, sigCanvas.height); hasInk = false; }, "ghost");
        sigHost.replaceChildren(sigCanvas, row(clearBtn, h("span", { class: "hint", text: "חתמו בתוך המסגרת" })));
        hasInk = false;
      }

      async function signaturePng() {
        if (mode.value === "type") {
          const name = nameInput.value.trim();
          if (!name) return null;
          const c = document.createElement("canvas");
          c.width = 900;
          c.height = 300;
          const ctx = c.getContext("2d");
          ctx.clearRect(0, 0, c.width, c.height);
          ctx.fillStyle = "#111";
          ctx.font = 'italic 110px "Segoe Script", "Brush Script MT", "Comic Sans MS", cursive';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.direction = HEB.test(name) ? "rtl" : "ltr";
          ctx.fillText(name, c.width / 2, c.height / 2, c.width * 0.92);
          return c;
        }
        if (!sigCanvas || !hasInk) return null;
        // חיתוך שוליים ריקים כדי שהחתימה תודבק בגודל אמיתי
        const ctx = sigCanvas.getContext("2d");
        const data = ctx.getImageData(0, 0, sigCanvas.width, sigCanvas.height).data;
        let minX = sigCanvas.width, minY = sigCanvas.height, maxX = 0, maxY = 0;
        for (let y = 0; y < sigCanvas.height; y++) {
          for (let x = 0; x < sigCanvas.width; x++) {
            if (data[(y * sigCanvas.width + x) * 4 + 3] > 8) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX <= minX || maxY <= minY) return null;
        const pad = 6;
        const w = maxX - minX + pad * 2, hh = maxY - minY + pad * 2;
        const out = document.createElement("canvas");
        out.width = w;
        out.height = hh;
        out.getContext("2d").drawImage(sigCanvas, minX - pad, minY - pad, w, hh, 0, 0, w, hh);
        return out;
      }

      async function renderPage() {
        if (!file) return;
        const n = Math.max(1, Math.min(pageCount, Number(pageInput.value) || 1));
        pageInput.value = n;
        const pdf = await openPdf(file);
        const page = await pdf.getPage(n);
        const vp = page.getViewport({ scale: 2 });
        pageSize = page.getViewport({ scale: 1 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        previewImg.src = canvas.toDataURL("image/png");
        pdf.destroy();
        place = null;
        marker.style.display = "none";
      }

      const picker = pdfPicker(async (f) => {
        file = f;
        info.textContent = "קורא את הקובץ…";
        try {
          doc = await openPdf(file);
          pageCount = doc.numPages;
          doc.destroy();
          info.textContent = `${file.name} — ${pageCount} עמודים, ${kb(file.size)}. לחצו על התצוגה במקום שבו החתימה תונח.`;
          await renderPage();
        } catch (e) { info.textContent = "שגיאה בקריאת הקובץ: " + e.message; }
      });

      pageInput.addEventListener("change", () => { renderPage().catch(() => {}); });

      previewImg.addEventListener("click", async (e) => {
        if (!file || !pageSize) return;
        const sig = await signaturePng();
        if (!sig) return toast("ציירו או הקלידו חתימה קודם", "bad");
        const rect = previewImg.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const clickY = e.clientY - rect.top;
        const pct = Number(widthPct.value) / 100;
        const pos = placeSignature({
          clickX, clickY,
          previewWidth: rect.width,
          previewHeight: rect.height,
          pageWidth: pageSize.width,
          pageHeight: pageSize.height,
          sigWidthPx: sig.width,
          sigHeightPx: sig.height,
          previewSigWidth: rect.width * pct,
        });
        place = { ...pos, pct };
        marker.style.display = "block";
        marker.style.left = `${(pos.x / pageSize.width) * rect.width}px`;
        marker.style.top = `${((pageSize.height - pos.y - pos.height) / pageSize.height) * rect.height}px`;
        marker.style.width = `${(pos.width / pageSize.width) * rect.width}px`;
        marker.style.height = `${(pos.height / pageSize.height) * rect.height}px`;
        status.textContent = `החתימה תמוקם בעמוד ${pageInput.value} בגודל ${Math.round((pos.width / pageSize.width) * 100)}% מרוחב העמוד.`;
      });

      widthPct.addEventListener("input", () => { widthLabel.textContent = `${widthPct.value}% מרוחב העמוד`; });

      const run = async () => {
        if (!file) return toast("בחרו קובץ PDF קודם", "bad");
        if (!place) return toast("לחצו על התצוגה כדי למקם את החתימה", "bad");
        status.textContent = "מטביע את החתימה…";
        try {
          const sig = await signaturePng();
          if (!sig) return toast("ציירו או הקלידו חתימה קודם", "bad");
          const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
          const src = await PDFDocument.load(await file.arrayBuffer());
          const pngBytes = await new Promise((r) => sig.toBlob((b) => b.arrayBuffer().then(r), "image/png"));
          const image = await src.embedPng(new Uint8Array(pngBytes));
          const page = src.getPage(Number(pageInput.value) - 1);
          page.drawImage(image, { x: place.x, y: place.y, width: place.width, height: place.height });
          if (withDate.value === "1") {
            const font = await src.embedFont(StandardFonts.Helvetica);
            const d = new Date();
            const label = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
            page.drawText(label, { x: place.x, y: Math.max(6, place.y - 14), size: 9, font, color: rgb(0.15, 0.15, 0.15) });
          }
          const bytes = await src.save();
          downloadBlob("signed.pdf", new Blob([bytes], { type: "application/pdf" }));
          status.textContent = `בוצע. החתימה הוטבעה בעמוד ${pageInput.value}.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      };

      renderSigPad();
      root.append(
        h("div", { class: "panel" },
          field("קובץ PDF", picker), info,
          grid(field("אופן החתימה", mode), field("עמוד", pageInput)),
          nameInput, sigHost,
          grid(field("רוחב החתימה", widthPct), field("תאריך", withDate)),
          widthLabel,
          row(button("הטבעת החתימה והורדה", run)), status),
        h("div", { class: "panel" }, h("h3", { text: "לחצו על העמוד במקום שבו החתימה תופיע" }), previewWrap),
        h("div", { class: "note", text: "הקובץ והחתימה נשארים במחשב שלכם. החתימה מוטבעת כתמונה על העמוד — היא נראית בכל נגן PDF, אבל זו חתימה גרפית ולא חתימה דיגיטלית מאושרת (אישור זהות)." }),
      );
    },
  },
  {
    id: "pdf-fill-forms",
    cat: "pdf",
    name: "מילוי טפסי PDF",
    desc: "מזהה את השדות בטופס PDF ומאפשר למלא אותם בדפדפן — כולל שדות סימון, רשימות ובחירה מרובה.",
    tags: ["pdf", "טופס", "form", "מילוי"],
    mount(root) {
      let file = null, fields = [];
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const formHost = h("div");
      const flatten = select([["0", "להשאיר את השדות ניתנים לעריכה"], ["1", "לשטח (לנעול את הערכים)"]], "1", () => {});
      const runBtn = button("מילוי והורדה", run);
      runBtn.disabled = true;
      const inputs = new Map();

      const picker = pdfPicker(async (f) => {
        file = f;
        formHost.replaceChildren();
        inputs.clear();
        fields = [];
        info.textContent = "קורא את הקובץ…";
        try {
          const { PDFDocument } = await loadPdfLib();
          const doc = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
          const form = doc.getForm();
          fields = form.getFields();
          info.textContent = `${f.name} — ${doc.getPageCount()} עמודים, ${fields.length} שדות טופס`;
          if (!fields.length) {
            formHost.append(h("div", { class: "out bad", text: "לקובץ הזה אין שדות טופס למילוי. אם הוא סרוק כתמונה — אי אפשר למלא אותו אוטומטית; אפשר להשתמש בכלי ״חתימה על PDF״ כדי להוסיף טקסט במקום." }));
            runBtn.disabled = true;
            return;
          }
          for (const fld of fields) {
            const name = fld.getName();
            const kind = fieldKind(fld);
            let el;
            if (kind === "check") {
              el = h("input", { type: "checkbox" });
            } else if (kind === "choice") {
              const opts = (() => { try { return fld.getOptions() || []; } catch { return []; } })();
              el = h("select", { class: "input select" });
              el.append(h("option", { value: "", text: "— בחירה —" }));
              for (const o of opts) el.append(h("option", { value: o, text: o }));
            } else {
              el = input({ placeholder: "הערך" });
              try { const cur = fld.getText?.(); if (cur) el.value = cur; } catch {}
            }
            inputs.set(name, { el, kind });
            formHost.append(field(name || "שדה ללא שם", el, kind === "check" ? "סימון" : undefined));
          }
          runBtn.disabled = false;
        } catch (e) {
          info.textContent = "שגיאה בקריאת הטופס: " + e.message;
        }
      });

      async function run() {
        if (!file || !fields.length) return toast("בחרו טופס עם שדות קודם", "bad");
        status.textContent = "ממלא…";
        try {
          const { PDFDocument } = await loadPdfLib();
          const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
          const form = doc.getForm();
          let filled = 0;
          for (const fld of form.getFields()) {
            const entry = inputs.get(fld.getName());
            if (!entry) continue;
            const kind = entry.kind;
            try {
              if (kind === "check") {
                if (entry.el.checked) { fld.check(); filled++; } else { fld.uncheck(); }
              } else if (kind === "choice") {
                if (entry.el.value) { fld.select(entry.el.value); filled++; }
              } else if (entry.el.value.trim()) {
                fld.setText(entry.el.value);
                filled++;
              }
            } catch (e) {
              status.textContent = `שדה ״${fld.getName()}״ לא מולא: ${e.message}`;
            }
          }
          const hebrewUsed = [...inputs.values()].some((x) => HEB.test(x.el.value || ""));
          if (hebrewUsed) {
            status.textContent = "מטביע את הערכים בעברית…";
            const font = await embedHebrewFont(doc);
            form.updateFieldAppearances(font);
          }
          if (flatten.value === "1") form.flatten();
          const bytes = await doc.save();
          downloadBlob("filled.pdf", new Blob([bytes], { type: "application/pdf" }));
          status.textContent = `בוצע. ${filled} שדות מולאו${flatten.value === "1" ? " והטופס שוטח" : ""}.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      }

      root.append(
        h("div", { class: "panel" }, field("קובץ טופס PDF", picker), info, grid(field("אחרי המילוי", flatten)), formHost, row(runBtn), status),
        h("div", { class: "note", text: "הקובץ מעובד בדפדפן שלכם. שדות שמסומנים באדום בקובץ המקורי לא ישתנו. שטיחה הופכת את הערכים לטקסט קבוע — כדאי לשמור עותק לפני כן." }),
      );
    },
  },
  {
    id: "pdf-bates",
    cat: "pdf",
    name: "מספרי בייטס ל-PDF",
    desc: "מוסיף מספור רץ לכל עמוד — נדרש בתיקי בית משפט, במכרזים ובצירופים רשמיים.",
    tags: ["pdf", "בייטס", "מספור", "bates"],
    mount(root) {
      let file = null, pageCount = 0;
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const prefix = input({ placeholder: "למשל: תיק-", value: "" });
      const start = input({ type: "number", value: 1, min: 0, dir: "ltr" });
      const digits = select([["4", "4 ספרות"], ["5", "5 ספרות"], ["6", "6 ספרות"], ["3", "3 ספרות"]], "6", () => {});
      const position = select([["br", "למטה מימין"], ["bl", "למטה משמאל"], ["bc", "למטה במרכז"], ["tr", "למעלה מימין"], ["tl", "למעלה משמאל"]], "br", () => {});
      const size = select([["9", "קטן"], ["11", "בינוני"], ["14", "גדול"]], "9", () => {});
      const showTotal = select([["0", "רק המספר הרץ"], ["1", "מספר / סה״כ"]], "0", () => {});

      const picker = pdfPicker(async (f) => {
        file = f;
        info.textContent = "קורא את הקובץ…";
        try {
          const { PDFDocument } = await loadPdfLib();
          const doc = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
          pageCount = doc.getPageCount();
          info.textContent = `${f.name} — ${pageCount} עמודים`;
          status.textContent = `המספור יתחיל ב-${formatBates({ prefix: prefix.value, start: Number(start.value) || 1, index: 0, digits: Number(digits.value), total: pageCount, showTotal: showTotal.value === "1" })} ויסתיים ב-${formatBates({ prefix: prefix.value, start: Number(start.value) || 1, index: pageCount - 1, digits: Number(digits.value), total: pageCount, showTotal: showTotal.value === "1" })}`;
        } catch (e) { info.textContent = "שגיאה בקריאת הקובץ: " + e.message; }
      });

      const run = async () => {
        if (!file) return toast("בחרו קובץ קודם", "bad");
        status.textContent = "מוסיף מספרים…";
        try {
          const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
          const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
          const font = await doc.embedFont(StandardFonts.Helvetica);
          const fontSize = Number(size.value);
          const pages = doc.getPages();
          pages.forEach((page, i) => {
            const label = formatBates({
              prefix: prefix.value,
              start: Number(start.value) || 1,
              index: i,
              digits: Number(digits.value),
              total: pages.length,
              showTotal: showTotal.value === "1",
            });
            const textWidth = font.widthOfTextAtSize(label, fontSize);
            const { x, y } = batesPosition({ pageWidth: page.getWidth(), pageHeight: page.getHeight(), textWidth, fontSize, position: position.value });
            page.drawText(label, { x, y, size: fontSize, font, color: rgb(0.1, 0.1, 0.1) });
          });
          const bytes = await doc.save();
          downloadBlob("bates.pdf", new Blob([bytes], { type: "application/pdf" }));
          status.textContent = `בוצע. ${pages.length} עמודים מוספרו.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      };

      root.append(
        h("div", { class: "panel" }, field("קובץ PDF", picker), info,
          grid(field("קידומת", prefix), field("מספר התחלה", start)),
          grid(field("מספר ספרות", digits), field("מיקום", position)),
          grid(field("גודל", size), field("תצוגה", showTotal)),
          row(button("הוספת מספרים והורדה", run)), status),
        h("div", { class: "note", text: "המספור מתווסף כטקסט על כל עמוד. הספרות תמיד באנגלית (1, 2, 3) כמו שנהוג במסמכים רשמיים. הקובץ מעובד בדפדפן." }),
      );
    },
  },
  {
    id: "pdf-compare",
    cat: "pdf",
    name: "השוואת שני קבצי PDF",
    desc: "מראה מה השתנה בין שתי גרסאות של מסמך — שורות שנוספו, נמחקו או השתנו, עמוד אחרי עמוד.",
    tags: ["pdf", "השוואה", "diff", "גרסאות"],
    mount(root) {
      let fileA = null, fileB = null;
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const result = h("div");
      const res = textarea({ rows: 16, placeholder: "ההבדלים יופיעו כאן" });
      const onlyChanges = select([["1", "רק שורות שהשתנו"], ["0", "כל הטקסט, עם סימון"]], "1", () => {});

      const pickerA = pdfPicker((f) => { fileA = f; info.textContent = `גרסה ראשונה: ${f.name}`; });
      const pickerB = pdfPicker((f) => { fileB = f; info.textContent = (info.textContent + ` · גרסה שנייה: ${f.name}`).replace(/^ · /, ""); });

      async function textOf(file) {
        const pdf = await openPdf(file);
        const pages = [];
        for (let n = 1; n <= pdf.numPages; n++) {
          const page = await pdf.getPage(n);
          const content = await page.getTextContent();
          pages.push(fixHebrewOrder(pageToText(content.items), "auto").text);
        }
        pdf.destroy();
        return pages;
      }

      const run = async () => {
        if (!fileA || !fileB) return toast("בחרו שני קבצים", "bad");
        result.replaceChildren();
        res.value = "";
        status.textContent = "מחלץ טקסט משני הקבצים…";
        try {
          const [a, b] = await Promise.all([textOf(fileA), textOf(fileB)]);
          const linesA = a.join("\n").split("\n");
          const linesB = b.join("\n").split("\n");
          const diff = diffLines(linesA.join("\n"), linesB.join("\n"));
          let added = 0, removed = 0;
          const outLines = [];
          for (const d of diff) {
            if (d.type === "add") { added++; outLines.push("+ " + d.text); }
            else if (d.type === "del") { removed++; outLines.push("- " + d.text); }
            else if (onlyChanges.value === "0") outLines.push("  " + d.text);
          }
          res.value = outLines.join("\n");
          const same = added === 0 && removed === 0;
          result.replaceChildren(
            h("div", { class: "panel" },
              h("div", { class: "outline" }, h("span", { class: "outline-label", text: "עמודים" }), h("span", { class: "outline-value", text: `${a.length} מול ${b.length}` })),
              h("div", { class: "outline" }, h("span", { class: "outline-label", text: "שורות שנוספו" }), h("span", { class: "outline-value", text: String(added) })),
              h("div", { class: "outline" }, h("span", { class: "outline-label", text: "שורות שנמחקו" }), h("span", { class: "outline-value", text: String(removed) })),
            ));
          status.textContent = same
            ? "הטקסט בשני הקבצים זהה."
            : `נמצאו הבדלים: ${added} שורות נוספו, ${removed} שורות נמחקו.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      };

      root.append(
        h("div", { class: "panel" }, field("גרסה ראשונה (ישנה)", pickerA), field("גרסה שנייה (חדשה)", pickerB), info,
          grid(field("תצוגה", onlyChanges)), row(button("השוואה", run)), status),
        result,
        h("div", { class: "panel" }, res, row(copyBtn(() => res.value), downloadBtn(() => res.value, "pdf-diff.txt"))),
        h("div", { class: "note", text: "ההשוואה מתבצעת על הטקסט שבקובץ. PDF סרוק (תמונה) לא מכיל טקסט ולכן ייראה ריק — המר אותו קודם בכלי זיהוי הטקסט. שורות שזזו בעמוד יסומנו כהבדל." }),
      );
    },
  },
];
