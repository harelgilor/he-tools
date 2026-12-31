import { h, input, button, field, row, grid, select, toast, downloadBlob, textarea, copyBtn } from "../assets/core.js";
import { parseExif, stripExif, exifGps, formatExifValue } from "../assets/logic/exif.js";

const loadImg = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  const isUrl = typeof src === "string";
  img.onload = () => { if (isUrl) URL.revokeObjectURL(src); resolve(img); };
  img.onerror = () => { if (isUrl) URL.revokeObjectURL(src); reject(new Error("לא ניתן לקרוא את התמונה")); };
  img.src = isUrl ? src : URL.createObjectURL(src);
});

const kb = (n) => `${(n / 1024).toFixed(0)} ק״ב`;

const FORMATS = [
  ["image/jpeg", "JPG", "jpg"],
  ["image/png", "PNG", "png"],
  ["image/webp", "WebP", "webp"],
  ["image/avif", "AVIF", "avif"],
];

async function supports(type) {
  const c = document.createElement("canvas");
  c.width = 1;
  c.height = 1;
  const blob = await new Promise((r) => c.toBlob(r, type));
  return !!blob && blob.type === type;
}

export const tools = [
  {
    id: "image-convert",
    cat: "image",
    name: "המרת פורמט תמונות",
    desc: "ממיר תמונות בין JPG, PNG, WebP ו-AVIF — אחת או כמה בבת אחת, עם בקרת איכות וגודל.",
    tags: ["תמונות", "המרה", "webp", "avif", "jpg", "png"],
    mount(root) {
      let files = [];
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const result = h("div");
      const picker = h("input", { type: "file", accept: "image/*", class: "input", multiple: "" });
      const format = select([["image/webp", "WebP — קובץ קטן, נתמך בכל הדפדפנים"], ["image/jpeg", "JPG — הכי נתמך, בלי שקיפות"], ["image/png", "PNG — שקיפות, קובץ גדול"], ["image/avif", "AVIF — הקטן ביותר, דפדפנים חדשים"]], "image/webp", () => {});
      const quality = input({ type: "range", min: 50, max: 95, value: 82 });
      const qualityLabel = h("span", { class: "hint", text: "איכות 82%" });
      const maxW = select([["0", "בלי שינוי גודל"], ["1920", "עד 1920 פיקסלים"], ["1280", "עד 1280"], ["800", "עד 800"]], "0", () => {});
      const runBtn = button("המרה", run);

      picker.addEventListener("change", () => {
        files = [...picker.files];
        info.textContent = files.length ? `${files.length === 1 ? files[0].name : files.length + " תמונות"} · ${kb(files.reduce((a, f) => a + f.size, 0))}` : "";
      });
      quality.addEventListener("input", () => { qualityLabel.textContent = `איכות ${quality.value}%`; });

      supports("image/avif").then((ok) => {
        if (!ok) {
          const opt = [...format.options].find((o) => o.value === "image/avif");
          if (opt) { opt.textContent = "AVIF — לא נתמך בדפדפן הזה"; opt.disabled = true; }
        }
      });

      async function run() {
        if (!files.length) return toast("בחרו תמונות קודם", "bad");
        const type = format.value;
        const ext = (FORMATS.find((f) => f[0] === type) || FORMATS[0])[2];
        const lossy = type !== "image/png";
        const q = Number(quality.value) / 100;
        const limit = Number(maxW.value);
        result.replaceChildren();
        const made = [];
        const cards = [];
        let before = 0, after = 0;
        try {
          for (let i = 0; i < files.length; i++) {
            status.textContent = `ממיר… ${i + 1} מתוך ${files.length}`;
            const f = files[i];
            const img = await loadImg(f);
            const scale = limit ? Math.min(1, limit / img.width) : 1;
            const w = Math.max(1, Math.round(img.width * scale));
            const hh = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = hh;
            const ctx = canvas.getContext("2d");
            if (type === "image/jpeg") { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, hh); }
            ctx.drawImage(img, 0, 0, w, hh);
            const blob = await new Promise((r) => canvas.toBlob(r, type, lossy ? q : undefined));
            if (!blob) throw new Error(`הדפדפן לא הצליח ליצור ${ext.toUpperCase()}`);
            const name = f.name.replace(/\.[^.]+$/, "") + "." + ext;
            made.push({ name, blob });
            before += f.size;
            after += blob.size;
            const url = URL.createObjectURL(blob);
            cards.push(h("div", { class: "panel", style: "padding:10px" },
              h("img", { src: url, style: "width:100%;border-radius:8px;background:repeating-conic-gradient(#eee 0 25%,#fff 0 50%) 0 0/16px 16px" }),
              row(h("span", { class: "hint", text: `${name} · ${w}×${hh} · ${kb(blob.size)}` }), button("הורדה", () => downloadBlob(name, blob), "ghost"))));
            result.replaceChildren(h("div", { class: "cards", style: "grid-template-columns:repeat(auto-fill,minmax(200px,1fr))" }, ...cards));
          }
          const saved = before ? Math.round((1 - after / before) * 100) : 0;
          result.append(h("div", { class: "panel" }, row(
            h("button", { class: "btn primary", onclick: () => made.forEach((m, i) => setTimeout(() => downloadBlob(m.name, m.blob), i * 350)) }, `הורדת כל ${made.length} הקבצים`),
            h("span", { class: "hint", text: saved > 0 ? `${kb(after)} במקום ${kb(before)} — קטן ב-${saved}%` : `${kb(after)} (הקובץ לא קטן מהמקור)` }),
          )));
          status.textContent = `בוצע. ${made.length} קבצים.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      }

      root.append(
        h("div", { class: "panel" }, field("תמונות (אפשר לבחור כמה)", picker), info,
          grid(field("פורמט היעד", format), field("גודל מקסימלי", maxW)),
          field("איכות (ל-JPG, WebP ו-AVIF)", quality), qualityLabel,
          row(runBtn), status),
        result,
        h("div", { class: "note", text: "התמונות מעובדות בדפדפן שלכם ולא נשלחות לשום מקום. המרה ל-JPG משטחת שקיפות על רקע לבן. הפורמט הזמין תלוי בדפדפן: כרום ואדג׳ תומכים בכולם, ספארי בלי AVIF." }),
      );
    },
  },
  {
    id: "image-exif",
    cat: "image",
    name: "EXIF בתמונות — צפייה והסרה",
    desc: "מראה איזה מידע מסתתר בתמונה (מצלמה, תאריך, מיקום GPS) ומסיר אותו לפני שליחה — בלי לפגוע באיכות התמונה.",
    tags: ["תמונות", "exif", "פרטיות", "gps", "מטא"],
    mount(root) {
      let file = null;
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const table = h("div");
      const preview = h("div");
      const out = textarea({ rows: 10, placeholder: "פרטי ה-EXIF יופיעו כאן" });
      const stripBtn = button("הסרת המטא והורדה", run);
      stripBtn.disabled = true;

      const picker = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/avif", class: "input" });
      picker.addEventListener("change", async () => {
        file = picker.files[0] || null;
        table.replaceChildren();
        out.value = "";
        preview.replaceChildren();
        stripBtn.disabled = true;
        if (!file) return;
        info.textContent = `${file.name} · ${kb(file.size)}`;
        const url = URL.createObjectURL(file);
        preview.replaceChildren(h("img", { src: url, style: "max-width:100%;max-height:320px;border-radius:12px;margin-top:10px" }));
        const isJpeg = /jpe?g$/i.test(file.name) || file.type === "image/jpeg";
        if (!isJpeg) {
          table.append(h("div", { class: "out bad", text: "הקובץ אינו JPEG. הסרת מטא ללא אובדן אפשרית רק ב-JPEG; ב-PNG/WebP אפשר להמיר מחדש בכלי ״המרת פורמט תמונות״ וכך להיפטר מהמטא." }));
          return;
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const tags = parseExif(bytes);
        if (!tags) {
          table.append(h("div", { class: "out", text: "לא נמצאו נתוני EXIF בקובץ הזה (התמונה נקייה או שעובדה קודם)." }));
          stripBtn.disabled = false;
          return;
        }
        const gps = exifGps(tags);
        const rows = [];
        for (const [k, v] of Object.entries(tags)) {
          if (k === "GPS") continue;
          rows.push(h("div", { class: "outline" },
            h("span", { class: "outline-label", text: k }),
            h("span", { class: "outline-value", text: formatExifValue(k, v) })));
        }
        if (gps) {
          rows.push(h("div", { class: "outline" },
            h("span", { class: "outline-label", text: "מיקום GPS" }),
            h("span", { class: "outline-value" },
              h("a", { href: `https://www.openstreetmap.org/?mlat=${gps.lat}&mlon=${gps.lon}#map=15/${gps.lat}/${gps.lon}`, target: "_blank", rel: "noopener", text: `${gps.lat}, ${gps.lon}` }))));
        }
        table.append(
          h("div", { class: "panel" }, h("h3", { text: "מה יש בתמונה" }), ...rows),
          gps ? h("div", { class: "out bad", text: "התמונה מכילה את מקום הצילום — מי ששולחים לו אותה יכול לדעת איפה צולמה." }) : null,
        );
        out.value = Object.entries(tags).map(([k, v]) => (k === "GPS" ? `GPS: ${JSON.stringify(v)}` : `${k}: ${formatExifValue(k, v)}`)).join("\n");
        stripBtn.disabled = false;
        status.textContent = "מוכן להסרה.";
      });

      async function run() {
        if (!file) return toast("בחרו תמונה קודם", "bad");
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const { bytes: clean, removed } = stripExif(bytes);
          if (!removed) {
            status.textContent = "לא נמצא מה להסיר בקובץ הזה.";
            return;
          }
          const blob = new Blob([clean], { type: "image/jpeg" });
          const name = file.name.replace(/\.[^.]+$/, "") + "-clean.jpg";
          downloadBlob(name, blob);
          status.textContent = `בוצע. הוסרו ${removed} סגמנטים של מטא (${kb(file.size)} → ${kb(blob.size)}). התמונה עצמה לא עובדה מחדש ולא איבדה איכות.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      }

      root.append(
        h("div", { class: "panel" }, field("תמונה", picker), info, table, row(stripBtn), status),
        h("div", { class: "panel" }, h("h3", { text: "תצוגה מקדימה" }), preview),
        h("div", { class: "panel" }, out, row(copyBtn(() => out.value))),
        h("div", { class: "note", text: "התמונה לא נשלחת לשום מקום — הכול נקרא ונמחק בדפדפן. ההסרה חותכת את בלוקי המטא מהקובץ עצמו, ולכן התמונה נשארת באיכות המקורית (בניגוד להמרה מחדש שדוחסת אותה)." }),
      );
    },
  },
  {
    id: "svg-to-png",
    cat: "image",
    name: "SVG לתמונת PNG",
    desc: "הופך קובץ SVG לתמונת PNG בכל גודל — לאייקונים, לוגו או תמונה לוורד או למצגת.",
    tags: ["svg", "png", "המרה", "תמונות"],
    mount(root) {
      let file = null, svgText = "", natural = { w: 300, h: 300 };
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const preview = h("div");
      const result = h("div");
      const width = input({ type: "number", value: 1024, min: 16, max: 8000, dir: "ltr" });
      const bg = select([["transparent", "רקע שקוף"], ["white", "רקע לבן"]], "transparent", () => {});
      const runBtn = button("המרה ל-PNG", run);
      runBtn.disabled = true;

      const picker = h("input", { type: "file", accept: ".svg,image/svg+xml", class: "input" });
      picker.addEventListener("change", async () => {
        file = picker.files[0] || null;
        result.replaceChildren();
        if (!file) return;
        try {
          svgText = await file.text();
          if (!/<svg[\s>]/i.test(svgText)) throw new Error("הקובץ לא נראה כמו SVG");
          const m = svgText.match(/viewBox\s*=\s*["']\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)/i);
          let w = 300, hh = 300;
          if (m) { w = Number(m[3]); hh = Number(m[4]); }
          else {
            const wm = svgText.match(/\bwidth\s*=\s*["']([\d.]+)/i);
            const hm = svgText.match(/\bheight\s*=\s*["']([\d.]+)/i);
            if (wm) w = Number(wm[1]);
            if (hm) hh = Number(hm[1]);
          }
          natural = { w: w || 300, h: hh || 300 };
          info.textContent = `${file.name} · מידות בקובץ: ${Math.round(natural.w)}×${Math.round(natural.h)}`;
          const img = await loadImg("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgText));
          preview.replaceChildren(h("img", { src: img.src, style: "max-width:100%;max-height:240px;border-radius:12px;margin-top:10px;background:repeating-conic-gradient(#eee 0 25%,#fff 0 50%) 0 0/16px 16px" }));
          runBtn.disabled = false;
        } catch (e) {
          info.textContent = "שגיאה: " + e.message;
          runBtn.disabled = true;
        }
      });

      async function run() {
        if (!file) return toast("בחרו קובץ SVG קודם", "bad");
        try {
          status.textContent = "ממיר…";
          const targetW = Math.max(16, Number(width.value) || 1024);
          const targetH = Math.round((targetW * natural.h) / natural.w);
          const img = await loadImg("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgText));
          const canvas = document.createElement("canvas");
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext("2d");
          if (bg.value === "white") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, targetW, targetH); }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
          const name = file.name.replace(/\.svg$/i, "") + `-${targetW}.png`;
          const url = URL.createObjectURL(blob);
          result.replaceChildren(
            h("div", { class: "panel" },
              h("img", { src: url, style: "max-width:100%;max-height:280px;border-radius:12px;background:repeating-conic-gradient(#eee 0 25%,#fff 0 50%) 0 0/16px 16px" }),
              row(h("span", { class: "hint", text: `${name} · ${targetW}×${targetH} · ${kb(blob.size)}` }), button("הורדה", () => downloadBlob(name, blob), "ghost"))));
          status.textContent = `בוצע. ${targetW}×${targetH} פיקסלים.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      }

      root.append(
        h("div", { class: "panel" }, field("קובץ SVG", picker), info,
          grid(field("רוחב ב-PNG (פיקסלים)", width), field("רקע", bg)),
          row(runBtn), status),
        h("div", { class: "panel" }, h("h3", { text: "המקור" }), preview),
        result,
        h("div", { class: "note", text: "ההמרה רצה בדפדפן שלכם. הגובה נגזר מיחס המידות של ה-SVG. פונטים שמוגדרים בקובץ עצמו יומרו כפי שהדפדפן מצייר אותם; פונטים חיצוניים (font-face עם קישור) לא ייטענו." }),
      );
    },
  },
];
