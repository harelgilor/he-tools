import { h, input, button, field, row, grid, out, copyBtn, downloadBlob, toast, select } from "../assets/core.js";

async function loadImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

function filePicker(accept, onFile) {
  const inp = h("input", { type: "file", accept, class: "input" });
  inp.addEventListener("change", () => { if (inp.files[0]) onFile(inp.files[0]); });
  return inp;
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((res) => canvas.toBlob(res, type, quality));
}

export const tools = [
  {
    id: "image-resize",
    cat: "image",
    name: "שינוי גודל תמונה",
    desc: "מקטין או מגדיל תמונה לרוחב וגובה שתבחרו, ושומר על יחס הגובה־רוחב. התמונה לא נשלחת לשום מקום.",
    tags: ["תמונה", "resize", "גודל"],
    mount(root) {
      let img = null;
      const info = h("div", { class: "note" });
      const width = input({ type: "number", placeholder: "רוחב" });
      const height = input({ type: "number", placeholder: "גובה" });
      const keep = h("input", { type: "checkbox", checked: true });
      const canvas = h("canvas", { style: "max-width:100%;border-radius:12px;margin-top:14px" });
      const run = async () => {
        if (!img) return;
        const w = +width.value || img.naturalWidth;
        const hgt = keep.checked ? Math.round((w * img.naturalHeight) / img.naturalWidth) : (+height.value || img.naturalHeight);
        height.value = hgt;
        canvas.width = w;
        canvas.height = hgt;
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, w, hgt);
      };
      const picker = filePicker("image/*", async (file) => {
        img = await loadImage(file);
        info.textContent = `התמונה נטענה: ${img.naturalWidth}×${img.naturalHeight} פיקסלים, ${(file.size / 1024).toFixed(0)} ק״ב`;
        width.value = img.naturalWidth;
        height.value = img.naturalHeight;
        await run();
      });
      width.addEventListener("input", run);
      height.addEventListener("input", () => { keep.checked = false; run(); });
      keep.addEventListener("change", run);
      root.append(h("div", { class: "panel" }, field("בחרו תמונה", picker), info,
        grid(field("רוחב (פיקסלים)", width), field("גובה (פיקסלים)", height)),
        row(h("label", { class: "chip" }, keep, " שמירה על יחס גובה־רוחב"), button("הורדה", async () => {
          if (!img) return toast("בחרו תמונה קודם", "bad");
          const blob = await canvasToBlob(canvas, "image/png");
          downloadBlob("resized.png", blob);
        })), canvas));
    },
  },
  {
    id: "image-compress",
    cat: "image",
    name: "כיווץ והמרת תמונה",
    desc: "מכווץ JPG או ממיר ל-WebP עם בקרת איכות, ורואה כמה קבצים קטן יותר.",
    tags: ["כיווץ", "compress", "webp", "jpg"],
    mount(root) {
      let img = null, origSize = 0, origName = "image";
      const info = h("div", { class: "note" });
      const quality = input({ type: "range", min: 0.3, max: 1, step: 0.05, value: 0.8, class: "input" });
      const format = select([["image/jpeg", "JPG"], ["image/webp", "WebP"], ["image/png", "PNG"]], "image/jpeg", () => run());
      const canvas = h("canvas", { style: "max-width:100%;border-radius:12px;margin-top:14px" });
      let blob = null;
      const run = async () => {
        if (!img) return;
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext("2d").drawImage(img, 0, 0);
        blob = await canvasToBlob(canvas, format.value, +quality.value);
        if (!blob) return;
        const saved = origSize ? Math.round((1 - blob.size / origSize) * 100) : 0;
        info.textContent = `מקורי: ${(origSize / 1024).toFixed(0)} ק״ב · חדש: ${(blob.size / 1024).toFixed(0)} ק״ב · ${saved >= 0 ? "חסכון" : "גידול"} של ${Math.abs(saved)}%`;
      };
      const picker = filePicker("image/*", async (file) => {
        img = await loadImage(file);
        origSize = file.size;
        origName = file.name.replace(/\.[^.]+$/, "");
        await run();
      });
      quality.addEventListener("input", run);
      root.append(h("div", { class: "panel" }, field("בחרו תמונה", picker),
        grid(field("פורמט", format), field("איכות", quality)), info,
        row(button("הורדה", () => {
          if (!blob) return toast("בחרו תמונה קודם", "bad");
          const ext = format.value === "image/png" ? "png" : format.value === "image/webp" ? "webp" : "jpg";
          downloadBlob(`${origName}-compressed.${ext}`, blob);
        })), canvas));
    },
  },
  {
    id: "image-base64",
    cat: "image",
    name: "תמונה ל-Base64",
    desc: "ממיר תמונה לטקסט Base64 מוכן להטמעה ב-HTML או ב-CSS, ולהפך.",
    tags: ["base64", "datauri", "תמונה"],
    mount(root) {
      const outBox = h("textarea", { class: "input area mono", rows: 10, placeholder: "data:image/png;base64,... או העלו תמונה" });
      const preview = h("div", { class: "preview" });
      const size = h("div", { class: "note" });
      const picker = filePicker("image/*", (file) => {
        const reader = new FileReader();
        reader.onload = () => {
          outBox.value = reader.result;
          preview.replaceChildren(h("img", { src: reader.result, alt: "תצוגה מקדימה" }));
          size.textContent = `גודל מקורי: ${(file.size / 1024).toFixed(0)} ק״ב · אורך הטקסט: ${Math.round(reader.result.length / 1024)} ק״ב`;
        };
        reader.readAsDataURL(file);
      });
      outBox.addEventListener("input", () => {
        if (outBox.value.startsWith("data:image")) preview.replaceChildren(h("img", { src: outBox.value, alt: "תצוגה מקדימה" }));
      });
      root.append(h("div", { class: "panel" }, field("בחרו תמונה", picker), size, outBox, row(copyBtn(() => outBox.value)), preview));
    },
  },

  {
    id: "image-crop",
    cat: "image",
    name: "חיתוך תמונה",
    desc: "חיתוך לפי מיקום וגודל בפיקסלים, עם תצוגה מקדימה של התוצאה לפני ההורדה.",
    tags: ["חיתוך", "crop", "תמונה"],
    mount(root) {
      let img = null;
      const info = h("div", { class: "note" });
      const x = input({ type: "number", value: 0, min: 0 });
      const y = input({ type: "number", value: 0, min: 0 });
      const w = input({ type: "number", value: 400, min: 1 });
      const hgt = input({ type: "number", value: 400, min: 1 });
      const canvas = h("canvas", { style: "max-width:100%;border-radius:12px;margin-top:14px" });
      const picker = filePicker("image/*", async (file) => {
        img = await loadImage(file);
        info.textContent = `${file.name} — ${img.naturalWidth}×${img.naturalHeight} פיקסלים`;
        w.value = Math.min(400, img.naturalWidth);
        hgt.value = Math.min(400, img.naturalHeight);
        run();
      });
      const run = () => {
        if (!img) return;
        const cw = Math.max(1, Math.min(+w.value || 1, img.naturalWidth));
        const ch = Math.max(1, Math.min(+hgt.value || 1, img.naturalHeight));
        const cx = Math.max(0, Math.min(+x.value || 0, img.naturalWidth - cw));
        const cy = Math.max(0, Math.min(+y.value || 0, img.naturalHeight - ch));
        canvas.width = cw;
        canvas.height = ch;
        canvas.getContext("2d").drawImage(img, cx, cy, cw, ch, 0, 0, cw, ch);
      };
      [x, y, w, hgt].forEach((el) => el.addEventListener("input", run));
      root.append(h("div", { class: "panel" }, field("בחרו תמונה", picker), info,
        grid(field("מיקום אופקי (X)", x), field("מיקום אנכי (Y)", y)),
        grid(field("רוחב", w), field("גובה", hgt)),
        row(button("הורדה", async () => {
          if (!img) return toast("בחרו תמונה קודם", "bad");
          const blob = await canvasToBlob(canvas, "image/png");
          downloadBlob("cropped.png", blob);
        })), canvas));
    },
  },
  {
    id: "favicon-generator",
    cat: "image",
    name: "מחולל Favicon",
    desc: "יוצר אייקונים לאתר בגדלים 16, 32, 180 ו-512 פיקסלים מתמונה אחת, חיתוך מרובע ממרכז התמונה.",
    tags: ["favicon", "אייקון", "אתר"],
    mount(root) {
      let img = null;
      const holder = h("div", { class: "cards", style: "margin-top:14px" });
      const sizes = [16, 32, 180, 512];
      const make = (size) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d");
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - side) / 2;
        const sy = (img.naturalHeight - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        return canvas;
      };
      const render = () => {
        if (!img) return;
        holder.replaceChildren(...sizes.map((size) => {
          const canvas = make(size);
          const card = h("div", { class: "card" },
            h("h3", { text: `${size}×${size}` }),
            h("div", { style: "background:#fff;display:grid;place-items:center;padding:8px;border-radius:8px;margin:8px 0" }, canvas),
            button("הורדה", async () => {
              const blob = await canvasToBlob(canvas, "image/png");
              downloadBlob(`favicon-${size}.png`, blob);
            }, "ghost"));
          return card;
        }));
      };
      const picker = filePicker("image/*", async (file) => {
        img = await loadImage(file);
        render();
      });
      root.append(h("div", { class: "panel" }, field("בחרו תמונה", picker), holder,
        h("div", { class: "note", text: "לאתר סטנדרטי מספיק 32×32 ו-180×180 (לאייפון). את ה-16 משאירים לדפדפנים ישנים." })));
    },
  },
];
