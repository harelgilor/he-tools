import { h, input, button, field, row, grid, outLine, select, toast, downloadBlob } from "../assets/core.js";

let libPromise = null;
export function loadPdfLib() {
  if (globalThis.PDFLib) return Promise.resolve(globalThis.PDFLib);
  if (!libPromise) {
    libPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "vendor/pdf-lib.min.js";
      s.onload = () => resolve(globalThis.PDFLib);
      s.onerror = () => reject(new Error("טעינת ספריית ה-PDF נכשלה"));
      document.head.append(s);
    });
  }
  return libPromise;
}

function pdfPicker(multiple, onFiles) {
  const inp = h("input", { type: "file", accept: "application/pdf", class: "input", multiple: multiple ? "" : null });
  inp.addEventListener("change", () => { if (inp.files.length) onFiles([...inp.files]); });
  return inp;
}

const kb = (n) => `${(n / 1024).toFixed(0)} ק״ב`;

export const tools = [
  {
    id: "pdf-merge",
    cat: "pdf",
    name: "מיזוג קבצי PDF",
    desc: "מאחד כמה קבצי PDF לקובץ אחד, לפי הסדר שבו בחרתם. הכול בדפדפן — הקבצים לא עולים לשום מקום.",
    tags: ["pdf", "מיזוג", "merge"],
    mount(root) {
      let files = [];
      const list = h("div");
      const status = h("div", { class: "note" });
      const render = () => {
        list.replaceChildren(...(files.length ? files.map((f, i) => h("div", { class: "outline" },
          h("span", { class: "outline-label", text: `${i + 1}. ${f.name}` }),
          h("span", { class: "outline-value", text: kb(f.size) }),
          button("הסרה", () => { files = files.filter((_, j) => j !== i); render(); }, "ghost"))) : [h("div", { class: "hint", text: "לא נבחרו קבצים" })]));
        status.textContent = files.length ? `${files.length} קבצים, ${kb(files.reduce((s, f) => s + f.size, 0))} סה״כ` : "";
      };
      const picker = pdfPicker(true, (fs) => { files = [...files, ...fs]; render(); });
      const run = async () => {
        if (files.length < 2) return toast("צריך לפחות שני קבצים", "bad");
        try {
          status.textContent = "ממזג…";
          const { PDFDocument } = await loadPdfLib();
          const out = await PDFDocument.create();
          for (const f of files) {
            const doc = await PDFDocument.load(await f.arrayBuffer());
            const pages = await out.copyPages(doc, doc.getPageIndices());
            pages.forEach((p) => out.addPage(p));
          }
          const bytes = await out.save();
          downloadBlob("merged.pdf", new Blob([bytes], { type: "application/pdf" }));
          status.textContent = `מוזג בהצלחה: ${out.getPageCount()} עמודים, ${kb(bytes.length)}`;
        } catch (e) { status.textContent = "שגיאה: " + e.message; }
      };
      root.append(h("div", { class: "panel" }, field("בחירת קבצים", picker), list, status, row(button("מיזוג והורדה", run))));
      render();
    },
  },
  {
    id: "pdf-split",
    cat: "pdf",
    name: "פיצול PDF",
    desc: "מחלץ טווח עמודים או מפצל כל עמוד לקובץ נפרד.",
    tags: ["pdf", "פיצול", "split"],
    mount(root) {
      let file = null, pageCount = 0;
      const info = h("div", { class: "note" });
      const range = input({ placeholder: "לדוגמה: 1-3,5,7-9" });
      const status = h("div", { class: "note" });
      const picker = pdfPicker(false, async ([f]) => {
        file = f;
        try {
          const { PDFDocument } = await loadPdfLib();
          const doc = await PDFDocument.load(await f.arrayBuffer());
          pageCount = doc.getPageCount();
          info.textContent = `${f.name} — ${pageCount} עמודים, ${kb(f.size)}`;
          range.value = `1-${pageCount}`;
        } catch (e) { info.textContent = "שגיאה בקריאת הקובץ: " + e.message; }
      });
      const parseRange = (txt) => {
        const set = new Set();
        for (const part of txt.split(",")) {
          const p = part.trim();
          if (!p) continue;
          const m = p.match(/^(\d+)\s*-\s*(\d+)$/);
          if (m) {
            const [a, b] = [Math.min(+m[1], +m[2]), Math.max(+m[1], +m[2])];
            for (let i = a; i <= b; i++) if (i >= 1 && i <= pageCount) set.add(i);
          } else if (/^\d+$/.test(p) && +p >= 1 && +p <= pageCount) set.add(+p);
        }
        return [...set].sort((a, b) => a - b);
      };
      const run = async () => {
        if (!file) return toast("בחרו קובץ קודם", "bad");
        try {
          const pages = parseRange(range.value);
          if (!pages.length) return toast("לא נמצאו עמודים תקינים", "bad");
          const { PDFDocument } = await loadPdfLib();
          const src = await PDFDocument.load(await file.arrayBuffer());
          const out = await PDFDocument.create();
          const copied = await out.copyPages(src, pages.map((n) => n - 1));
          copied.forEach((p) => out.addPage(p));
          const bytes = await out.save();
          downloadBlob("split.pdf", new Blob([bytes], { type: "application/pdf" }));
          status.textContent = `נוצרו ${pages.length} עמודים: ${pages.join(", ")}`;
        } catch (e) { status.textContent = "שגיאה: " + e.message; }
      };
      root.append(h("div", { class: "panel" }, field("בחירת קובץ", picker), info, field("טווח עמודים", range, "אפשר גם עמוד בודד או כמה טווחים, מופרדים בפסיק"), status, row(button("פיצול והורדה", run))));
    },
  },
  {
    id: "pdf-rotate",
    cat: "pdf",
    name: "סיבוב עמודים ב-PDF",
    desc: "מסובב את כל העמודים או רק את אלה שתבחרו, ב-90, 180 או 270 מעלות.",
    tags: ["pdf", "סיבוב", "rotate"],
    mount(root) {
      let file = null;
      const info = h("div", { class: "note" });
      const angle = select([["90", "90°"], ["180", "180°"], ["270", "270°"]], "90", () => {});
      const pages = input({ placeholder: "הכול, או למשל 1-3,5" });
      const status = h("div", { class: "note" });
      const picker = pdfPicker(false, async ([f]) => {
        file = f;
        const { PDFDocument } = await loadPdfLib();
        const doc = await PDFDocument.load(await f.arrayBuffer());
        info.textContent = `${f.name} — ${doc.getPageCount()} עמודים`;
      });
      const run = async () => {
        if (!file) return toast("בחרו קובץ קודם", "bad");
        try {
          const { PDFDocument, degrees } = await loadPdfLib();
          const doc = await PDFDocument.load(await file.arrayBuffer());
          const total = doc.getPageCount();
          const set = new Set();
          const txt = pages.value.trim();
          if (!txt) for (let i = 1; i <= total; i++) set.add(i);
          else for (const part of txt.split(",")) {
            const m = part.trim().match(/^(\d+)\s*-\s*(\d+)$/);
            if (m) for (let i = +m[1]; i <= +m[2]; i++) set.add(i);
            else if (/^\d+$/.test(part.trim())) set.add(+part.trim());
          }
          doc.getPages().forEach((p, i) => {
            if (!set.has(i + 1)) return;
            const current = p.getRotation().angle || 0;
            p.setRotation(degrees((current + Number(angle.value)) % 360));
          });
          const bytes = await doc.save();
          downloadBlob("rotated.pdf", new Blob([bytes], { type: "application/pdf" }));
          status.textContent = `סובבו ${set.size} עמודים ב-${angle.value}°`;
        } catch (e) { status.textContent = "שגיאה: " + e.message; }
      };
      root.append(h("div", { class: "panel" }, field("בחירת קובץ", picker), info, grid(field("זווית", angle), field("עמודים", pages, "ריק = כל העמודים")), status, row(button("סיבוב והורדה", run))));
    },
  },
  {
    id: "pdf-watermark",
    cat: "pdf",
    name: "סימן מים ל-PDF",
    desc: "מוסיף טקסט אלכסוני או לוגו־טקסט על כל עמוד, עם בקרת שקיפות וגודל.",
    tags: ["pdf", "סימן מים", "watermark"],
    mount(root) {
      let file = null;
      const info = h("div", { class: "note" });
      const text = input({ placeholder: "טיוטה", value: "טיוטה" });
      const size = input({ type: "number", value: 48, min: 8, max: 200 });
      const opacity = input({ type: "range", min: 0.05, max: 0.8, step: 0.05, value: 0.25, class: "input" });
      const status = h("div", { class: "note" });
      const picker = pdfPicker(false, async ([f]) => {
        file = f;
        const { PDFDocument } = await loadPdfLib();
        const doc = await PDFDocument.load(await f.arrayBuffer());
        info.textContent = `${f.name} — ${doc.getPageCount()} עמודים`;
      });
      const run = async () => {
        if (!file) return toast("בחרו קובץ קודם", "bad");
        try {
          const { PDFDocument, StandardFonts, degrees, rgb } = await loadPdfLib();
          const doc = await PDFDocument.load(await file.arrayBuffer());
          const font = await doc.embedFont(StandardFonts.HelveticaBold);
          // טקסט עברי דורש טמבּד פונט; ניסוח באנגלית עובד תמיד
          const label = text.value || "DRAFT";
          for (const page of doc.getPages()) {
            const { width, height } = page.getSize();
            const fontSize = Number(size.value);
            const w = font.widthOfTextAtSize(label, fontSize);
            page.drawText(label, {
              x: (width - w * 0.7) / 2,
              y: height / 2 - fontSize,
              size: fontSize,
              font,
              color: rgb(0.6, 0.6, 0.6),
              opacity: Number(opacity.value),
              rotate: degrees(35),
            });
          }
          const bytes = await doc.save();
          downloadBlob("watermarked.pdf", new Blob([bytes], { type: "application/pdf" }));
          status.textContent = "סימן המים נוסף לכל העמודים";
        } catch (e) { status.textContent = "שגיאה: " + e.message; }
      };
      root.append(h("div", { class: "panel" }, field("בחירת קובץ", picker), info,
        grid(field("טקסט סימן המים", text), field("גודל", size)), field("שקיפות", opacity), status,
        row(button("הוספה והורדה", run)),
        h("div", { class: "note", text: "סימן המים כרגע בטקסט אנגלי (הפונט המובנה ב-PDF לא כולל עברית). עברית תחייב הטמעת פונט — בגרסה הבאה." })));
    },
  },
  {
    id: "images-to-pdf",
    cat: "pdf",
    name: "תמונות ל-PDF",
    desc: "הופך תמונות JPG או PNG לקובץ PDF אחד, עמוד לכל תמונה.",
    tags: ["pdf", "תמונות", "jpg", "png"],
    mount(root) {
      let files = [];
      const list = h("div");
      const status = h("div", { class: "note" });
      const inp = h("input", { type: "file", accept: "image/*", multiple: "", class: "input" });
      inp.addEventListener("change", () => { files = [...files, ...[...inp.files]]; render(); });
      const render = () => {
        list.replaceChildren(...(files.length ? files.map((f, i) => h("div", { class: "outline" },
          h("span", { class: "outline-label", text: `${i + 1}. ${f.name}` }),
          button("הסרה", () => { files = files.filter((_, j) => j !== i); render(); }, "ghost"))) : [h("div", { class: "hint", text: "לא נבחרו תמונות" })]));
      };
      const run = async () => {
        if (!files.length) return toast("בחרו תמונות קודם", "bad");
        try {
          status.textContent = "בונה PDF…";
          const { PDFDocument } = await loadPdfLib();
          const doc = await PDFDocument.create();
          for (const f of files) {
            const bytes = new Uint8Array(await f.arrayBuffer());
            const img = f.type === "image/png" ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
            const page = doc.addPage([img.width, img.height]);
            page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
          }
          const out = await doc.save();
          downloadBlob("images.pdf", new Blob([out], { type: "application/pdf" }));
          status.textContent = `נוצר PDF עם ${files.length} עמודים`;
        } catch (e) { status.textContent = "שגיאה: " + e.message + " (רק JPG ו-PNG נתמכים)"; }
      };
      root.append(h("div", { class: "panel" }, field("בחירת תמונות", inp), list, status, row(button("יצירת PDF", run))));
      render();
    },
  },
];
