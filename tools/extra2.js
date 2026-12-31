import { h, input, textarea, button, field, row, grid, outLine, copyBtn, downloadBlob, select, toast, debounce } from "../assets/core.js";
import { wordFrequency, stripHtml, parseEnv, envToJson, tipSplit, quantizeColors, GITIGNORE_PRESETS } from "../assets/logic/extra.js";
import { passwordStrength } from "../assets/logic/dev.js";
import * as C from "../assets/logic/calc.js";
import { buildIco } from "../assets/logic/ico.js";

function loadPdfLib() {
  if (globalThis.PDFLib) return Promise.resolve(globalThis.PDFLib);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "vendor/pdf-lib.min.js";
    s.onload = () => resolve(globalThis.PDFLib);
    s.onerror = () => reject(new Error("טעינת ספריית ה-PDF נכשלה"));
    document.head.append(s);
  });
}
const kb = (n) => `${(n / 1024).toFixed(0)} ק״ב`;
async function loadImage(file) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return img;
}

export const tools = [
  {
    id: "word-frequency",
    cat: "text",
    name: "מילים נפוצות בטקסט",
    desc: "סופר כמה פעמים כל מילה מופיעה, עם אפשרות לדלג על מילות קישור.",
    tags: ["מילים", "תדירות", "ספירה"],
    mount(root) {
      const ta = textarea({ rows: 9, placeholder: "הדביקו טקסט" });
      const top = input({ type: "number", value: 20, min: 5, max: 100 });
      const stop = h("input", { type: "checkbox" });
      const res = h("div");
      const run = debounce(() => {
        const list = wordFrequency(ta.value, { top: +top.value || 20, ignoreStopwords: stop.checked });
        if (!list.length) { res.replaceChildren(h("div", { class: "note", text: "אין מילים לספור" })); return; }
        res.replaceChildren(h("table", { class: "tbl" },
          h("tr", {}, h("th", { text: "מילה" }), h("th", { text: "פעמים" }), h("th", { text: "אחוז" })),
          ...list.map((x) => h("tr", {}, h("td", { text: x.word }), h("td", { class: "num", text: x.count }), h("td", { class: "num", text: x.share.toFixed(1) + "%" })))));
      }, 300);
      ta.addEventListener("input", run);
      [top, stop].forEach((el) => el.addEventListener("change", run));
      root.append(h("div", { class: "panel" }, ta, grid(field("כמה מילים להציג", top), h("label", { class: "chip" }, stop, " דילוג על מילות קישור (של, את, על…)")), res));
      run();
    },
  },
  {
    id: "html-stripper",
    cat: "text",
    name: "הסרת תגי HTML",
    desc: "מוציא טקסט נקי מקוד HTML, עם אפשרות להשאיר את כתובות הקישורים.",
    tags: ["html", "טקסט", "ניקוי"],
    mount(root) {
      const ta = textarea({ rows: 10, placeholder: "<p>שלום <b>עולם</b></p>" });
      const res = textarea({ rows: 10 });
      const links = h("input", { type: "checkbox" });
      const run = () => { res.value = stripHtml(ta.value, { keepLinks: links.checked }); };
      ta.addEventListener("input", run);
      links.addEventListener("change", run);
      root.append(h("div", { class: "panel" }, ta, h("label", { class: "chip" }, links, " השארת כתובות קישורים בטקסט")),
        h("div", { class: "panel" }, res, row(copyBtn(() => res.value))));
      run();
    },
  },
  {
    id: "xml-json",
    cat: "dev",
    name: "XML ↔ JSON",
    desc: "ממיר מסמך XML לאובייקט JSON קריא, ובחזרה למבנה XML פשוט.",
    tags: ["xml", "json", "המרה"],
    mount(root) {
      const ta = textarea({ rows: 12, placeholder: "<root><item id=\"1\">שלום</item></root>" });
      const res = textarea({ rows: 12 });
      const toJson = () => {
        try {
          const doc = new DOMParser().parseFromString(ta.value, "application/xml");
          const err = doc.querySelector("parsererror");
          if (err) throw new Error("XML לא תקין");
          const conv = (node) => {
            const obj = {};
            for (const attr of node.attributes) obj["@" + attr.name] = attr.value;
            const kids = [...node.children];
            if (!kids.length) {
              const text = node.textContent.trim();
              if (Object.keys(obj).length === 0) return text;
              if (text) obj["#text"] = text;
              return obj;
            }
            for (const kid of kids) {
              const val = conv(kid);
              if (obj[kid.tagName] === undefined) obj[kid.tagName] = val;
              else if (Array.isArray(obj[kid.tagName])) obj[kid.tagName].push(val);
              else obj[kid.tagName] = [obj[kid.tagName], val];
            }
            return obj;
          };
          res.value = JSON.stringify({ [doc.documentElement.tagName]: conv(doc.documentElement) }, null, 2);
        } catch (e) { res.value = ""; toast(e.message, "bad"); }
      };
      const toXml = () => {
        try {
          const data = JSON.parse(ta.value);
          const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
          const build = (name, val) => {
            if (val === null || val === undefined) return `<${name}/>`;
            if (typeof val !== "object") return `<${name}>${esc(val)}</${name}>`;
            if (Array.isArray(val)) return val.map((v) => build(name, v)).join("");
            const attrs = Object.entries(val).filter(([k]) => k.startsWith("@")).map(([k, v]) => ` ${k.slice(1)}="${esc(v)}"`).join("");
            const kids = Object.entries(val).filter(([k]) => !k.startsWith("@") && k !== "#text");
            const text = val["#text"] ? esc(val["#text"]) : "";
            return `<${name}${attrs}>${text}${kids.map(([k, v]) => build(k, v)).join("")}</${name}>`;
          };
          res.value = Object.entries(data).map(([k, v]) => build(k, v)).join("\n");
        } catch (e) { res.value = ""; toast(e.message, "bad"); }
      };
      root.append(h("div", { class: "panel" }, ta, row(button("XML → JSON", toJson), button("JSON → XML", toXml, "ghost"))),
        h("div", { class: "panel" }, res, row(copyBtn(() => res.value))));
    },
  },
  {
    id: "env-parser",
    cat: "dev",
    name: "מפרש קובץ .env",
    desc: "מציג משתני סביבה כטבלה, מסמן ערכים ריקים, ומייצר מהם JSON.",
    tags: ["env", "משתני סביבה", "config"],
    mount(root) {
      const ta = textarea({ rows: 10, placeholder: "API_URL=https://example.com\nTOKEN=\n# הערה" });
      const res = h("div");
      const json = textarea({ rows: 6 });
      const run = debounce(() => {
        const rows = parseEnv(ta.value);
        if (!rows.length) { res.replaceChildren(h("div", { class: "note", text: "לא נמצאו משתנים" })); json.value = ""; return; }
        res.replaceChildren(h("table", { class: "tbl" },
          h("tr", {}, h("th", { text: "מפתח" }), h("th", { text: "ערך" }), h("th", { text: "מצב" })),
          ...rows.map((r) => h("tr", {},
            h("td", { text: r.key }),
            h("td", { class: "mono", text: r.value || "—" }),
            h("td", { text: r.empty ? "ריק" : r.quote ? `במירכאות ${r.quote}` : "רגיל" })))));
        json.value = JSON.stringify(envToJson(rows), null, 2);
      }, 300);
      ta.addEventListener("input", run);
      root.append(h("div", { class: "panel" }, ta, res), h("div", { class: "panel" }, field("כ-JSON", json), row(copyBtn(() => json.value))));
      run();
    },
  },
  {
    id: "gitignore-generator",
    cat: "dev",
    name: "מחולל .gitignore",
    desc: "בוחרים סוגי פרויקטים ומקבלים קובץ .gitignore מסודר.",
    tags: ["gitignore", "git", "פרויקט"],
    mount(root) {
      const chosen = new Set(["node", "macos", "secrets"]);
      const out = textarea({ rows: 12, class: "mono" });
      const labels = { node: "Node.js", python: "Python", macos: "macOS", windows: "Windows", vscode: "VS Code", jetbrains: "JetBrains", secrets: "סודות (.env, מפתחות)", logs: "לוגים", build: "תוצרי בנייה" };
      const render = () => {
        const lines = ["# נוצר בכלים בעברית"];
        for (const key of Object.keys(GITIGNORE_PRESETS)) {
          if (!chosen.has(key)) continue;
          lines.push("", `# ${labels[key] || key}`, ...GITIGNORE_PRESETS[key]);
        }
        out.value = lines.join("\n") + "\n";
      };
      const chips = Object.keys(GITIGNORE_PRESETS).map((key) => {
        const cb = h("input", { type: "checkbox", checked: chosen.has(key) });
        cb.addEventListener("change", () => { cb.checked ? chosen.add(key) : chosen.delete(key); render(); });
        return h("label", { class: "chip" }, cb, " " + (labels[key] || key));
      });
      root.append(h("div", { class: "panel" }, row(...chips)), h("div", { class: "panel" }, out, row(copyBtn(() => out.value), button("הורדה", () => downloadBlob(".gitignore", new Blob([out.value], { type: "text/plain" })), "ghost"))));
      render();
    },
  },
  {
    id: "file-hash",
    cat: "dev",
    name: "Hash לקובץ",
    desc: "מחשב SHA-256 (וגם SHA-1 ו-SHA-512) של קובץ, לבדיקת שלמות הורדות.",
    tags: ["hash", "checksum", "קובץ", "sha256"],
    mount(root) {
      const res = h("div");
      const info = h("div", { class: "note" });
      const inp = h("input", { type: "file", class: "input" });
      inp.addEventListener("change", async () => {
        const f = inp.files[0];
        if (!f) return;
        info.textContent = `${f.name} · ${kb(f.size)}`;
        const buf = await f.arrayBuffer();
        const rows = [];
        for (const algo of ["SHA-256", "SHA-1", "SHA-512"]) {
          const digest = await crypto.subtle.digest(algo, buf);
          const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
          rows.push(h("div", { class: "outline" },
            h("span", { class: "outline-label", text: algo }),
            h("span", { class: "outline-value mono", text: hex, style: "user-select:all;word-break:break-all" }),
            button("העתקה", () => { navigator.clipboard.writeText(hex); toast("הועתק"); }, "ghost")));
        }
        res.replaceChildren(...rows);
      });
      root.append(h("div", { class: "panel" }, field("בחרו קובץ", inp), info, res,
        h("div", { class: "note", text: "החישוב מקומי בדפדפן. הקובץ לא נשלח לשום מקום." })));
    },
  },
  {
    id: "password-checker",
    cat: "dev",
    name: "בודק חוזק סיסמה",
    desc: "מעריך סיסמה לפי אורך ומגוון תווים, ומראה מה לשפר.",
    tags: ["סיסמה", "אבטחה", "password"],
    mount(root) {
      const pw = input({ placeholder: "הקלידו סיסמה לבדיקה" });
      const bar = h("div", { class: "swatch", style: "height:10px;border-radius:99px;margin-top:12px" });
      const res = h("div");
      const run = debounce(() => {
        const s = passwordStrength(pw.value);
        const colors = ["#f87171", "#f87171", "#fbbf24", "#fbbf24", "#4ade80", "#4ade80", "#7ef0c9"];
        bar.style.background = pw.value ? colors[Math.min(s.score, 6)] : "transparent";
        const tips = [];
        if (pw.value.length < 12) tips.push("אורך מתחת ל-12 תווים");
        if (!/[A-Z]/.test(pw.value) || !/[a-z]/.test(pw.value)) tips.push("חסרות אותיות גדולות וקטנות");
        if (!/\d/.test(pw.value)) tips.push("חסרות ספרות");
        if (!/[^A-Za-z0-9]/.test(pw.value)) tips.push("חסרים סימנים מיוחדים");
        res.replaceChildren(
          outLine("חוזק", pw.value ? s.label : "—"),
          outLine("אורך", pw.value.length),
          outLine("לשיפור", tips.length ? tips.join(" · ") : "לא נמצאו בעיות בסיסיות"),
        );
      }, 200);
      pw.addEventListener("input", run);
      root.append(h("div", { class: "panel" }, field("סיסמה", pw), bar, res,
        h("div", { class: "note", text: "הבדיקה מקומית בלבד. הסיסמה לא נשלחת ולא נשמרת." })));
      run();
    },
  },

  {
    id: "passphrase-generator",
    cat: "dev",
    name: "מחולל ביטוי סיסמה",
    desc: "ארבע או חמש מילים אקראיות שמרכיבות סיסמה חזקה וקלה לזכירה.",
    tags: ["סיסמה", "ביטוי", "passphrase"],
    mount(root) {
      const WORDS = ["נמר", "שמש", "כוכב", "גשר", "יער", "כדור", "מפתח", "נהר", "הר", "ענן", "אש", "רוח", "כסף", "ברזל", "זכוכית", "חלון", "דלת", "שולחן", "כיסא", "מנורה", "ספר", "דרך", "שדה", "פרח", "ציפור", "דג", "סוס", "ארנב", "תפוח", "אגס", "לחם", "מלח", "סוכר", "קפה", "תה", "חלב", "גלגל", "מנוע", "ספינה", "מטוס", "רכבת", "גן", "בית", "מגדל", "חומה", "שער", "מזרקה", "פסל", "תמונה", "מפה"];
      const count = input({ type: "number", value: 4, min: 3, max: 8 });
      const sep = select([["-", "מקף"], [" ", "רווח"], [".", "נקודה"], ["_", "קו תחתי"]], "-", () => gen());
      const addNum = h("input", { type: "checkbox", checked: true });
      const res = h("div", { class: "out mono big" });
      const meter = h("div", { class: "note" });
      const rnd = (n) => { const b = new Uint32Array(1); crypto.getRandomValues(b); return b[0] % n; };
      const gen = () => {
        const n = Math.max(3, Math.min(8, +count.value || 4));
        const picked = Array.from({ length: n }, () => WORDS[rnd(WORDS.length)]);
        let phrase = picked.join(sep.value);
        if (addNum.checked) phrase += sep.value + (10 + rnd(90));
        res.textContent = phrase;
        meter.textContent = `חוזק: ${passwordStrength(phrase).label} · ${phrase.length} תווים`;
      };
      count.addEventListener("input", gen);
      addNum.addEventListener("change", gen);
      root.append(h("div", { class: "panel" }, grid(field("מספר מילים", count), field("מפריד", sep)),
        h("label", { class: "chip" }, addNum, " הוספת מספר בסוף"), res, meter,
        row(button("ביטוי חדש", gen), copyBtn(() => res.textContent)),
        h("div", { class: "note", text: "הביטוי נוצר במחשב שלכם בלבד." })));
      gen();
    },
  },
  {
    id: "image-watermark",
    cat: "image",
    name: "סימן מים על תמונה",
    desc: "מוסיף טקסט על התמונה — פינה או מרכז, עם שקיפות וגודל.",
    tags: ["סימן מים", "watermark", "תמונה"],
    mount(root) {
      let img = null;
      const text = input({ value: "© השם שלי", placeholder: "הטקסט" });
      const size = input({ type: "number", value: 32, min: 8, max: 200 });
      const opacity = input({ type: "range", min: 0.1, max: 1, step: 0.05, value: 0.6, class: "input" });
      const pos = select([["br", "פינה ימנית תחתונה"], ["bl", "פינה שמאלית תחתונה"], ["center", "מרכז"], ["tr", "פינה ימנית עליונה"]], "br", () => run());
      const canvas = h("canvas", { style: "max-width:100%;border-radius:12px;margin-top:14px" });
      const info = h("div", { class: "note" });
      const inp = h("input", { type: "file", accept: "image/*", class: "input" });
      inp.addEventListener("change", async () => {
        const f = inp.files[0];
        if (!f) return;
        img = await loadImage(f);
        info.textContent = `${img.naturalWidth}×${img.naturalHeight} פיקסלים`;
        run();
      });
      const run = () => {
        if (!img) return;
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const fs = +size.value || 32;
        ctx.font = `bold ${fs}px Arial, "Noto Sans Hebrew", sans-serif`;
        ctx.globalAlpha = +opacity.value;
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = "rgba(0,0,0,.45)";
        ctx.lineWidth = Math.max(1, fs / 12);
        const w = ctx.measureText(text.value).width;
        const pad = fs;
        let x = canvas.width - w - pad, y = canvas.height - pad;
        if (pos.value === "bl") x = pad;
        if (pos.value === "center") { x = (canvas.width - w) / 2; y = canvas.height / 2; }
        if (pos.value === "tr") { x = canvas.width - w - pad; y = pad + fs; }
        ctx.strokeText(text.value, x, y);
        ctx.fillText(text.value, x, y);
        ctx.globalAlpha = 1;
      };
      [text, size, opacity].forEach((el) => el.addEventListener("input", debounce(run, 150)));
      root.append(h("div", { class: "panel" }, field("בחרו תמונה", inp), info,
        grid(field("טקסט", text), field("גודל", size)), grid(field("מיקום", pos), field("שקיפות", opacity)),
        row(button("הורדה", () => { if (!img) return toast("בחרו תמונה קודם", "bad"); canvas.toBlob((b) => downloadBlob("watermarked.png", b), "image/png"); })), canvas));
    },
  },
  {
    id: "image-rotate",
    cat: "image",
    name: "סיבוב והיפוך תמונה",
    desc: "מסובב ב-90, 180 או 270 מעלות והופך אופקית או אנכית.",
    tags: ["סיבוב", "היפוך", "rotate", "flip"],
    mount(root) {
      let img = null;
      const angle = select([["90", "90°"], ["180", "180°"], ["270", "270°"]], "90", () => run());
      const flipH = h("input", { type: "checkbox" });
      const flipV = h("input", { type: "checkbox" });
      const canvas = h("canvas", { style: "max-width:100%;border-radius:12px;margin-top:14px" });
      const inp = h("input", { type: "file", accept: "image/*", class: "input" });
      inp.addEventListener("change", async () => { img = await loadImage(inp.files[0]); run(); });
      const run = () => {
        if (!img) return;
        const a = (Number(angle.value) * Math.PI) / 180;
        const swap = angle.value === "90" || angle.value === "270";
        canvas.width = swap ? img.naturalHeight : img.naturalWidth;
        canvas.height = swap ? img.naturalWidth : img.naturalHeight;
        const ctx = canvas.getContext("2d");
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(a);
        ctx.scale(flipH.checked ? -1 : 1, flipV.checked ? -1 : 1);
        ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
        ctx.restore();
      };
      [flipH, flipV].forEach((el) => el.addEventListener("change", run));
      root.append(h("div", { class: "panel" }, field("בחרו תמונה", inp),
        grid(field("זווית", angle), h("div", {}, h("label", { class: "chip" }, flipH, " היפוך אופקי"), h("label", { class: "chip" }, flipV, " היפוך אנכי"))),
        row(button("הורדה", () => { if (!img) return toast("בחרו תמונה קודם", "bad"); canvas.toBlob((b) => downloadBlob("rotated.png", b), "image/png"); })), canvas));
    },
  },
  {
    id: "color-palette",
    cat: "image",
    name: "פלטת צבעים מתמונה",
    desc: "מוציא את שמונת הצבעים הדומיננטיים מהתמונה, עם קוד HEX לכל אחד.",
    tags: ["צבעים", "פלטה", "palette"],
    mount(root) {
      const holder = h("div", { class: "cards", style: "margin-top:14px" });
      const inp = h("input", { type: "file", accept: "image/*", class: "input" });
      inp.addEventListener("change", async () => {
        const img = await loadImage(inp.files[0]);
        const scale = Math.min(1, 200 / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const colors = quantizeColors(data, 8);
        holder.replaceChildren(...colors.map((c) => h("div", { class: "card" },
          h("div", { class: "swatch", style: `background:${c.hex}` }),
          h("h3", { text: c.hex, style: "margin-top:10px" }),
          h("p", { text: `rgb(${c.r}, ${c.g}, ${c.b})` }),
          button("העתקה", () => { navigator.clipboard.writeText(c.hex); toast("הועתק"); }, "ghost"))));
      });
      root.append(h("div", { class: "panel" }, field("בחרו תמונה", inp), holder));
    },
  },
  {
    id: "pdf-page-numbers",
    cat: "pdf",
    name: "מספרי עמודים ל-PDF",
    desc: "מוסיף מספור עמודים לקובץ PDF, עם בחירת מיקום וטקסט מקדים.",
    tags: ["pdf", "מספור", "עמודים"],
    mount(root) {
      let file = null;
      const info = h("div", { class: "note" });
      const fmt = input({ value: "עמוד {n} מתוך {total}" });
      const pos = select([["bottom-center", "תחתון מרכז"], ["bottom-right", "תחתון ימין"], ["top-center", "עליון מרכז"]], "bottom-center", () => {});
      const status = h("div", { class: "note" });
      const inp = h("input", { type: "file", accept: "application/pdf", class: "input" });
      inp.addEventListener("change", async () => {
        file = inp.files[0];
        const { PDFDocument } = await loadPdfLib();
        const doc = await PDFDocument.load(await file.arrayBuffer());
        info.textContent = `${file.name} — ${doc.getPageCount()} עמודים`;
      });
      const run = async () => {
        if (!file) return toast("בחרו קובץ קודם", "bad");
        try {
          const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
          const doc = await PDFDocument.load(await file.arrayBuffer());
          const font = await doc.embedFont(StandardFonts.Helvetica);
          const pages = doc.getPages();
          pages.forEach((page, i) => {
            const label = (fmt.value || "{n}").replace(/\{n\}/g, String(i + 1)).replace(/\{total\}/g, String(pages.length));
            const { width, height } = page.getSize();
            const size = 10;
            const w = font.widthOfTextAtSize(label, size);
            let x = (width - w) / 2, y = 20;
            if (pos.value === "bottom-right") { x = width - w - 30; y = 20; }
            if (pos.value === "top-center") { x = (width - w) / 2; y = height - 30; }
            page.drawText(label, { x, y, size, font, color: rgb(0.25, 0.25, 0.25) });
          });
          const bytes = await doc.save();
          downloadBlob("numbered.pdf", new Blob([bytes], { type: "application/pdf" }));
          status.textContent = `נוספו מספרים ל-${pages.length} עמודים`;
        } catch (e) { status.textContent = "שגיאה: " + e.message; }
      };
      root.append(h("div", { class: "panel" }, field("בחרו קובץ", inp), info,
        grid(field("תבנית", fmt, "{n} = מספר העמוד, {total} = סך העמודים"), field("מיקום", pos)), status,
        row(button("הוספה והורדה", run)),
        h("div", { class: "note", text: "המספור באנגלית ובספרות (הפונט המובנה של PDF לא כולל עברית)." })));
    },
  },
  {
    id: "tip-calculator",
    cat: "calc",
    name: "מחשבון טיפ וחלוקת חשבון",
    desc: "כמה טיפ, כמה יוצא לכל אחד, ואפשרות לעיגול כלפי מעלה.",
    tags: ["טיפ", "חשבון", "חלוקה"],
    mount(root) {
      const bill = input({ type: "number", placeholder: "240" });
      const pct = input({ type: "number", value: 12, min: 0, max: 50 });
      const people = input({ type: "number", value: 2, min: 1 });
      const round = h("input", { type: "checkbox", checked: true });
      const res = h("div");
      const run = () => {
        try {
          const r = tipSplit({ bill: +bill.value, tipPct: +pct.value, people: +people.value, round: round.checked });
          res.replaceChildren(
            outLine("טיפ", C.formatILS(r.tip, 2)),
            outLine("סך הכול", C.formatILS(r.total, 2)),
            outLine(`לכל אחד (${r.people})`, C.formatILS(r.perPerson, 2)),
            outLine("מעוגל כלפי מעלה", C.formatILS(r.perPersonRounded, 0)),
          );
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      };
      [bill, pct, people].forEach((el) => el.addEventListener("input", run));
      round.addEventListener("change", run);
      root.append(h("div", { class: "panel" }, field("סכום החשבון (₪)", bill), grid(field("טיפ (%)", pct), field("מסובים", people)),
        h("label", { class: "chip" }, round, " עיגול לכל אחד כלפי מעלה"), res));
      run();
    },
  },

  {
    id: "base64-to-image",
    cat: "image",
    name: "Base64 לתמונה",
    desc: "מדביקים data URI או מחרוזת Base64 ומקבלים את התמונה חזרה כקובץ.",
    tags: ["base64", "datauri", "תמונה"],
    mount(root) {
      const ta = textarea({ rows: 6, placeholder: "data:image/png;base64,iVBORw0KGgo..." });
      const preview = h("div", { class: "preview" });
      const info = h("div", { class: "note" });
      const run = () => {
        const v = ta.value.trim();
        if (!v) { preview.replaceChildren(); info.textContent = ""; return; }
        const src = v.startsWith("data:") ? v : "data:image/png;base64," + v.replace(/\s+/g, "");
        preview.replaceChildren(h("img", { src, alt: "תצוגה מקדימה" }));
        const m = src.match(/^data:image\/([a-z+]+);base64,/i);
        info.textContent = m ? `סוג: ${m[1]}` : "לא זוהה סוג תמונה";
      };
      ta.addEventListener("input", debounce(run, 250));
      root.append(h("div", { class: "panel" }, ta, info,
        row(button("הורדת התמונה", async () => {
          const v = ta.value.trim();
          if (!v) return toast("אין מה להוריד", "bad");
          const src = v.startsWith("data:") ? v : "data:image/png;base64," + v.replace(/\s+/g, "");
          const res = await fetch(src);
          const blob = await res.blob();
          const ext = (src.match(/^data:image\/([a-z+]+)/i) || [null, "png"])[1].replace("+xml", "");
          downloadBlob(`image.${ext}`, blob);
        })), preview));
      run();
    },
  },
  {
    id: "png-to-ico",
    cat: "image",
    name: "המרת תמונה ל-ICO",
    desc: "יוצר קובץ favicon.ico אמיתי (32 ו-48 פיקסלים) מתמונה אחת.",
    tags: ["ico", "favicon", "המרה"],
    mount(root) {
      let img = null;
      const info = h("div", { class: "note" });
      const inp = h("input", { type: "file", accept: "image/*", class: "input" });
      inp.addEventListener("change", async () => { img = await loadImage(inp.files[0]); info.textContent = `${img.naturalWidth}×${img.naturalHeight} פיקסלים — מוכן להמרה`; });
      const toPngBytes = async (size) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d");
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
        const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
        return new Uint8Array(await blob.arrayBuffer());
      };
      root.append(h("div", { class: "panel" }, field("בחרו תמונה", inp), info,
        row(button("הורדת favicon.ico", async () => {
          if (!img) return toast("בחרו תמונה קודם", "bad");
          const sizes = [32, 48];
          const pngs = await Promise.all(sizes.map(toPngBytes));
          const ico = buildIco(pngs, sizes);
          downloadBlob("favicon.ico", new Blob([ico], { type: "image/x-icon" }));
        })),
        h("div", { class: "note", text: "הקובץ כולל שני גדלים (32 ו-48) בפורמט ICO תקני, מתאים לשורש האתר." })));
    },
  },
];
