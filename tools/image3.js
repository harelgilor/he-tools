import { h, input, button, field, row, grid, select, toast, downloadBlob } from "../assets/core.js";

const loadImg = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("לא ניתן לקרוא את " + file.name)); };
  img.src = url;
});

const kb = (n) => `${(n / 1024).toFixed(0)} ק״ב`;

export const tools = [
  {
    id: "image-batch-resize",
    cat: "image",
    name: "שינוי גודל באצווה",
    desc: "מקטין סדרה שלמה של תמונות בבת אחת — לאוסף תמונות למייל, לאתר או לוואטסאפ.",
    tags: ["תמונות", "אצווה", "גודל", "כיווץ"],
    mount(root) {
      let files = [];
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const maxW = select([["1920", "1920 פיקסלים"], ["1280", "1280"], ["1024", "1024"], ["800", "800"], ["640", "640"]], "1280", () => {});
      const quality = select([["0.85", "איכות גבוהה"], ["0.7", "מאוזן"], ["0.55", "קובץ קטן"]], "0.7", () => {});
      const result = h("div");
      const picker = h("input", { type: "file", accept: "image/*", class: "input", multiple: "" });
      picker.addEventListener("change", () => {
        files = [...picker.files];
        info.textContent = files.length ? `${files.length} תמונות נבחרו` : "";
      });
      const run = async () => {
        if (!files.length) return toast("בחרו תמונות קודם", "bad");
        result.replaceChildren();
        const made = [];
        const cards = [];
        let before = 0, after = 0;
        try {
          for (let i = 0; i < files.length; i++) {
            status.textContent = `מעבד… ${i + 1} מתוך ${files.length}`;
            const f = files[i];
            const img = await loadImg(f);
            const limit = Number(maxW.value);
            const scale = Math.min(1, limit / img.width);
            const w = Math.max(1, Math.round(img.width * scale));
            const ht = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = ht;
            canvas.getContext("2d").drawImage(img, 0, 0, w, ht);
            const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", Number(quality.value)));
            const name = f.name.replace(/\.[^.]+$/, "") + `-${w}.jpg`;
            made.push({ name, blob });
            before += f.size;
            after += blob.size;
            const url = URL.createObjectURL(blob);
            cards.push(h("div", { class: "panel", style: "padding:10px" },
              h("img", { src: url, style: "width:100%;border-radius:8px" }),
              row(h("span", { class: "hint", text: `${name} · ${kb(blob.size)}` }), button("הורדה", () => downloadBlob(name, blob), "ghost"))));
            result.replaceChildren(h("div", { class: "cards", style: "grid-template-columns:repeat(auto-fill,minmax(200px,1fr))" }, ...cards));
          }
          const saved = before ? Math.round((1 - after / before) * 100) : 0;
          result.append(h("div", { class: "panel" }, row(
            h("button", { class: "btn primary", onclick: () => made.forEach((m, i) => setTimeout(() => downloadBlob(m.name, m.blob), i * 350)) }, `הורדת כל ${made.length} התמונות`),
            h("span", { class: "hint", text: saved > 0 ? `ביחד ${kb(after)} במקום ${kb(before)} — חסכון של ${saved}%` : "התמונות היו קטנות מהמגבלה ולכן לא נחסך מקום" }),
          )));
          status.textContent = `בוצע. ${made.length} תמונות.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      };
      root.append(
        h("div", { class: "panel" }, field("תמונות (אפשר לבחור כמה)", picker), info,
          grid(field("רוחב מקסימלי", maxW), field("איכות", quality)),
          row(button("שינוי גודל לכולן", run)), status),
        result,
        h("div", { class: "note", text: "התמונות מעובדות בדפדפן שלכם ולא נשלחות לשום מקום. הפלט הוא JPEG; תמונות קטנות מהרוחב המקסימלי נשארות בגודלן המקורי." }),
      );
    },
  },
  {
    id: "image-adjust",
    cat: "image",
    name: "תיקון בהירות, ניגודיות ורוויה",
    desc: "מתקן תמונה כהה, דהויה או עם צבעים חלשים, ורואה את השינוי בזמן אמת.",
    tags: ["תמונות", "בהירות", "ניגודיות", "צבע"],
    mount(root) {
      let file = null, img = null;
      const status = h("div", { class: "note" });
      const preview = h("img", { style: "max-width:100%;border-radius:12px;display:none" });
      const bri = input({ type: "range", min: 50, max: 150, value: 100 });
      const con = input({ type: "range", min: 50, max: 150, value: 100 });
      const sat = input({ type: "range", min: 0, max: 200, value: 100 });
      const gray = select([["0", "צבע רגיל"], ["1", "שחור לבן"]], "0", () => draw());
      const filterCss = () => `brightness(${bri.value}%) contrast(${con.value}%) saturate(${sat.value}%)${gray.value === "1" ? " grayscale(100%)" : ""}`;
      const draw = () => {
        if (!img) return;
        preview.style.filter = filterCss();
      };
      [bri, con, sat].forEach((el) => el.addEventListener("input", draw));
      const picker = h("input", { type: "file", accept: "image/*", class: "input" });
      picker.addEventListener("change", async () => {
        file = picker.files[0];
        if (!file) return;
        try {
          img = await loadImg(file);
          preview.src = img.src;
          preview.style.display = "block";
          preview.style.filter = filterCss();
          status.textContent = `${file.name} — ${img.width}×${img.height}, ${kb(file.size)}`;
        } catch (e) { status.textContent = "שגיאה: " + e.message; }
      });
      const run = async () => {
        if (!img) return toast("בחרו תמונה קודם", "bad");
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.filter = filterCss();
        ctx.drawImage(img, 0, 0);
        const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
        downloadBlob(file.name.replace(/\.[^.]+$/, "") + "-fixed.png", blob);
        status.textContent = `בוצע. ${img.width}×${img.height} · ${kb(blob.size)}`;
      };
      root.append(
        h("div", { class: "panel" }, field("תמונה", picker), status,
          grid(field("בהירות", bri), field("ניגודיות", con)), grid(field("רוויה", sat), field("צבע", gray)),
          row(button("שמירה כ-PNG", run))),
        h("div", { class: "panel" }, h("h3", { text: "תצוגה מקדימה" }), preview),
        h("div", { class: "note", text: "התמונה נשארת במחשב שלכם. התצוגה המקדימה מציגה את השינוי בזמן אמת, והשמירה מייצרת PNG חדש." }),
      );
    },
  },
];
