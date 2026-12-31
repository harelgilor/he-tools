import { h, textarea, input, button, field, row, grid, out, outLine, copyBtn, downloadBtn, select, debounce, toast } from "../assets/core.js";
import * as D from "../assets/logic/dev.js";

export const tools = [
  {
    id: "json-formatter",
    cat: "dev",
    name: "מעצב JSON",
    desc: "מסדר, ממצער ומאמת JSON, ומראה כמה מפתחות ועומק יש בו.",
    tags: ["json", "format", "validate"],
    mount(root) {
      const ta = textarea({ rows: 12, placeholder: '{"שם":"דוגמה","רשימה":[1,2,3]}' });
      const res = textarea({ rows: 12, placeholder: "התוצאה תופיע כאן" });
      const status = h("div", { class: "note" });
      const indent = select([["2", "2 רווחים"], ["4", "4 רווחים"], ["tab", "טאב"]], "2", () => render());
      const run = (mode) => {
        try {
          const parsed = JSON.parse(ta.value);
          const ind = indent.value === "tab" ? "\t" : Number(indent.value);
          res.value = mode === "min" ? JSON.stringify(parsed) : JSON.stringify(parsed, null, ind);
          const s = D.jsonStats(parsed);
          status.className = "note";
          status.textContent = `JSON תקין · ${s.keys} מפתחות · עומק ${s.depth}`;
        } catch (e) {
          status.className = "note";
          status.textContent = "שגיאה: " + e.message;
          res.value = "";
        }
      };
      function render() { if (ta.value.trim()) run("pretty"); }
      ta.addEventListener("input", debounce(render, 300));
      indent.addEventListener("change", render);
      root.append(
        h("div", { class: "panel" }, ta, row(button("סדר והדפס", () => run("pretty")), button("מזעור", () => run("min"), "ghost"), field("הזחה", indent))),
        h("div", { class: "panel" }, status, res, row(copyBtn(() => res.value), downloadBtn(() => res.value, "formatted.json", "application/json"))),
      );
    },
  },
  {
    id: "base64",
    cat: "dev",
    name: "Base64 — קידוד ופענוח",
    desc: "קידוד ופענוח Base64 עם תמיכה מלאה בעברית ו-UTF-8.",
    tags: ["base64", "encode", "decode", "קידוד"],
    mount(root) {
      const ta = textarea({ rows: 8, placeholder: "טקסט או Base64" });
      const res = textarea({ rows: 8 });
      const status = h("div", { class: "note" });
      const act = (dir) => {
        try {
          res.value = dir === "enc" ? D.base64Encode(ta.value) : D.base64Decode(ta.value);
          status.textContent = dir === "enc" ? "קודד ל-Base64" : "פוענח מ-Base64";
        } catch (e) { status.textContent = "שגיאה: " + e.message; res.value = ""; }
      };
      root.append(
        h("div", { class: "panel" }, ta, row(button("קידוד →", () => act("enc")), button("פענוח ←", () => act("dec"), "ghost"))),
        h("div", { class: "panel" }, status, res, row(copyBtn(() => res.value))),
      );
    },
  },
  {
    id: "url-encoder",
    cat: "dev",
    name: "קידוד URL ופירוק פרמטרים",
    desc: "קידוד ופענוח כתובות, ופירוק של שאילת פרמטרים לטבלה קריאה.",
    tags: ["url", "encode", "query", "params"],
    mount(root) {
      const ta = textarea({ rows: 4, placeholder: "https://example.com/?a=1&b=שלום" });
      const res = textarea({ rows: 4 });
      const params = h("div");
      const run = (dir) => {
        try {
          res.value = dir === "enc" ? D.urlEncode(ta.value) : D.urlDecode(ta.value);
          const qs = (res.value.split("?")[1] || "").split("#")[0];
          const obj = D.parseQuery(qs);
          const keys = Object.keys(obj);
          params.replaceChildren(...(keys.length ? keys.map((k) => outLine(k, obj[k])) : [outLine("פרמטרים", "לא נמצאו")]));
        } catch (e) { toast(e.message, "bad"); }
      };
      root.append(
        h("div", { class: "panel" }, ta, row(button("קידוד", () => run("enc")), button("פענוח", () => run("dec"), "ghost"))),
        h("div", { class: "panel" }, res, row(copyBtn(() => res.value))),
        h("div", { class: "panel" }, h("h3", { text: "פרמטרים" }), params),
      );
    },
  },
  {
    id: "jwt-decoder",
    cat: "dev",
    name: "מפענח JWT",
    desc: "מציג כותרת ותוכן של טוקן JWT, כולל מועד התפוגה. שום דבר לא נשלח לשרת.",
    tags: ["jwt", "token", "decode"],
    mount(root) {
      const ta = textarea({ rows: 4, placeholder: "eyJhbGciOi..." });
      const head = h("pre", { class: "out mono" });
      const body = h("pre", { class: "out mono" });
      const info = h("div");
      const render = debounce(() => {
        if (!ta.value.trim()) { head.textContent = ""; body.textContent = ""; info.replaceChildren(); return; }
        try {
          const r = D.jwtDecode(ta.value);
          head.textContent = JSON.stringify(r.header, null, 2);
          body.textContent = JSON.stringify(r.payload, null, 2);
          info.replaceChildren(
            outLine("אלגוריתם", r.header.alg || "—"),
            outLine("מועד תפוגה", r.expiry ? new Date(r.expiry.date).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" }) : "לא צוין"),
            outLine("סטטוס", r.expiry ? (r.expiry.expired ? "פג תוקף" : `בתוקף, נותרו ${Math.floor(r.expiry.secondsLeft / 60)} דקות`) : "—"),
          );
        } catch (e) { head.textContent = ""; body.textContent = ""; info.replaceChildren(outLine("שגיאה", e.message)); }
      }, 250);
      ta.addEventListener("input", render);
      root.append(h("div", { class: "panel" }, ta, h("div", { class: "note", text: "הפענוח מקומי בלבד. אין אימות חתימה — אל תסתמכו על זה לבדיקת אמינות טוקן." })),
        h("div", { class: "panel" }, info, h("h3", { text: "Header" }), head, h("h3", { text: "Payload" }), body));
      render();
    },
  },
  {
    id: "hash-generator",
    cat: "dev",
    name: "מחולל Hash",
    desc: "SHA-1, SHA-256, SHA-384 ו-SHA-512 של טקסט, בדפדפן.",
    tags: ["hash", "sha256", "checksum"],
    mount(root) {
      const ta = textarea({ rows: 6, placeholder: "הטקסט לחישוב" });
      const res = h("div");
      const run = async () => {
        const algos = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"];
        const rows = [];
        for (const a of algos) {
          const val = ta.value ? await D.hashText(ta.value, a) : "—";
          rows.push(h("div", { class: "outline" },
            h("span", { class: "outline-label", text: a }),
            h("span", { class: "outline-value mono", text: val, style: "user-select:all" }),
            button("העתקה", () => { navigator.clipboard.writeText(val); toast("הועתק"); }, "ghost")));
        }
        res.replaceChildren(...rows);
      };
      ta.addEventListener("input", debounce(run, 300));
      root.append(h("div", { class: "panel" }, ta, h("div", { class: "note", text: "החישוב מקומי בדפדפן. אותו טקסט תמיד ייתן את אותו Hash." }), res));
      run();
    },
  },
  {
    id: "uuid-generator",
    cat: "dev",
    name: "מחולל UUID",
    desc: "מייצר מזהים ייחודיים בגרסה 4, בכמות שתבחרו.",
    tags: ["uuid", "guid", "id"],
    mount(root) {
      const n = input({ type: "number", value: 5, min: 1, max: 100 });
      const res = textarea({ rows: 8, class: "mono" });
      const gen = () => {
        const count = Math.max(1, Math.min(100, +n.value || 1));
        res.value = Array.from({ length: count }, () => D.uuidV4()).join("\n");
      };
      root.append(h("div", { class: "panel" }, field("כמה מזהים", n), row(button("ייצור", gen)), res, row(copyBtn(() => res.value))));
      gen();
    },
  },
  {
    id: "regex-tester",
    cat: "dev",
    name: "בודק ביטויים רגולריים",
    desc: "מריץ ביטוי רגולרי על טקסט ומראה את כל ההתאמות והקבוצות.",
    tags: ["regex", "regexp", "ביטוי"],
    mount(root) {
      const pat = input({ placeholder: "\\d{3}-\\d{4}" });
      const flags = input({ value: "g", placeholder: "gim" });
      const ta = textarea({ rows: 8, placeholder: "הטקסט לבדיקה" });
      const res = h("div");
      const run = () => {
        try {
          const m = D.regexMatches(pat.value, flags.value || "g", ta.value);
          res.replaceChildren(
            h("div", { class: "note", text: `${m.length} התאמות` }),
            ...(m.length ? m.slice(0, 200).map((x, i) => outLine(`#${i + 1} במיקום ${x.index}`, x.groups.length ? `${x.match}  →  ${x.groups.join(" | ")}` : x.match)) : [outLine("תוצאה", "אין התאמות")]),
          );
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      };
      [pat, flags, ta].forEach((el) => el.addEventListener("input", debounce(run, 250)));
      root.append(h("div", { class: "panel" }, grid(field("ביטוי", pat), field("דגלים", flags)), ta), h("div", { class: "panel" }, res));
    },
  },
  {
    id: "html-entities",
    cat: "dev",
    name: "ישויות HTML",
    desc: "קידוד ופענוח של תווים מיוחדים לישויות HTML.",
    tags: ["html", "entities", "escape"],
    mount(root) {
      const ta = textarea({ rows: 8, placeholder: "<div>שלום & עולם</div>" });
      const res = textarea({ rows: 8 });
      const run = (dir) => {
        res.value = dir === "enc" ? D.htmlEncode(ta.value) : D.htmlDecode(ta.value);
      };
      root.append(h("div", { class: "panel" }, ta, row(button("קידוד", () => run("enc")), button("פענוח", () => run("dec"), "ghost"))),
        h("div", { class: "panel" }, res, row(copyBtn(() => res.value))));
    },
  },
  {
    id: "timestamp-converter",
    cat: "dev",
    name: "המרת חותמות זמן",
    desc: "Unix לעברית קריאה ובחזרה, כולל אזור זמן ישראל.",
    tags: ["timestamp", "unix", "זמן", "תאריך"],
    mount(root) {
      const unix = input({ placeholder: "1767225600" });
      const dateInput = input({ type: "datetime-local" });
      const res = h("div");
      const fromUnix = () => {
        try {
          const r = D.unixToDate(unix.value);
          res.replaceChildren(
            outLine("זמן מקומי (ישראל)", r.local),
            outLine("ISO 8601", r.iso),
            outLine("UTC", r.utc),
            outLine("שניות", r.unixSeconds),
            outLine("מילישניות", r.unixMillis),
          );
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      };
      const fromDate = () => {
        try {
          const r = D.dateToUnix(dateInput.value);
          res.replaceChildren(outLine("שניות", r.unixSeconds), outLine("מילישניות", r.unixMillis), outLine("ISO", r.iso));
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      };
      root.append(
        h("div", { class: "panel" }, field("חותמת Unix (שניות או מילישניות)", unix), row(button("המר לתאריך", fromUnix), button("הזמן עכשיו", () => { unix.value = Math.floor(Date.now() / 1000); fromUnix(); }, "ghost"))),
        h("div", { class: "panel" }, field("תאריך", dateInput), row(button("המר ל-Unix", fromDate))),
        h("div", { class: "panel" }, res),
      );
    },
  },
  {
    id: "csv-json",
    cat: "dev",
    name: "CSV ↔ JSON",
    desc: "המרה דו־כיוונית בין CSV ל-JSON, כולל שדות עם פסיקים ומירכאות.",
    tags: ["csv", "json", "excel", "טבלה"],
    mount(root) {
      const ta = textarea({ rows: 12, placeholder: "שם,גיל\nדנה,34\nיוסי,29" });
      const res = textarea({ rows: 12 });
      const status = h("div", { class: "note" });
      const toJson = () => {
        try {
          const data = D.csvToJson(ta.value);
          res.value = JSON.stringify(data, null, 2);
          status.textContent = `${data.length} שורות הומרו ל-JSON`;
        } catch (e) { status.textContent = "שגיאה: " + e.message; }
      };
      const toCsv = () => {
        try {
          const data = JSON.parse(ta.value);
          res.value = D.jsonToCsv(data);
          status.textContent = "הומר ל-CSV";
        } catch (e) { status.textContent = "שגיאה: " + e.message; }
      };
      root.append(h("div", { class: "panel" }, ta, row(button("CSV → JSON", toJson), button("JSON → CSV", toCsv, "ghost"))),
        h("div", { class: "panel" }, status, res, row(copyBtn(() => res.value), downloadBtn(() => res.value, "output.txt"))));
    },
  },
  {
    id: "markdown-preview",
    cat: "dev",
    name: "תצוגה מקדימה של Markdown",
    desc: "כותבים Markdown ורואים מיד איך זה נראה. עובד גם עם עברית מימין לשמאל.",
    tags: ["markdown", "md", "תצוגה"],
    mount(root) {
      const ta = textarea({ rows: 14, placeholder: "# כותרת\n\nטקסט **מודגש** ו-*נטוי*.\n\n- פריט ראשון\n- פריט שני" });
      const preview = h("div", { class: "preview", dir: "rtl" });
      const render = debounce(() => { preview.innerHTML = D.markdownToHtml(ta.value); }, 200);
      ta.addEventListener("input", render);
      root.append(h("div", { class: "panel" }, grid(field("Markdown", ta), field("תצוגה", preview))));
      render();
    },
  },
  {
    id: "color-converter",
    cat: "dev",
    name: "ממיר צבעים",
    desc: "HEX, RGB ו-HSL, עם דוגמה חיה ובדיקת ניגודיות מול לבן ושחור.",
    tags: ["color", "hex", "rgb", "hsl", "צבע"],
    mount(root) {
      const hex = input({ value: "#6ea8fe" });
      const swatch = h("div", { class: "swatch" });
      const res = h("div");
      const picker = h("input", { type: "color", value: "#6ea8fe", class: "input" });
      const render = () => {
        try {
          const rgb = D.hexToRgb(hex.value);
          const hsl = D.rgbToHsl(rgb);
          swatch.style.background = D.rgbToHex(rgb);
          picker.value = D.rgbToHex(rgb);
          res.replaceChildren(
            outLine("HEX", D.rgbToHex(rgb)),
            outLine("RGB", `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`),
            outLine("HSL", `hsl(${Math.round(hsl.h)}, ${Math.round(hsl.s)}%, ${Math.round(hsl.l)}%)`),
            outLine("ניגודיות מול לבן", D.contrastRatio(rgb, { r: 255, g: 255, b: 255 }).toFixed(2) + ":1"),
            outLine("ניגודיות מול שחור", D.contrastRatio(rgb, { r: 0, g: 0, b: 0 }).toFixed(2) + ":1"),
          );
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      };
      hex.addEventListener("input", debounce(render, 200));
      picker.addEventListener("input", () => { hex.value = picker.value; render(); });
      root.append(h("div", { class: "panel" }, grid(field("קוד HEX", hex), field("בורר צבע", picker)), swatch, res));
      render();
    },
  },
  {
    id: "password-generator",
    cat: "dev",
    name: "מחולל סיסמאות",
    desc: "סיסמה אקראית חזקה עם בחירת אורך וסוגי תווים. נוצרת במחשב שלכם בלבד.",
    tags: ["password", "סיסמה", "אבטחה"],
    mount(root) {
      const len = input({ type: "number", value: 16, min: 6, max: 128 });
      const res = h("div", { class: "out mono big" });
      const meter = h("div", { class: "note" });
      const st = { lower: true, upper: true, digits: true, symbols: true, avoidAmbiguous: false };
      const gen = () => {
        try {
          const pw = D.generatePassword({ length: Math.max(6, Math.min(128, +len.value || 16)), ...st });
          res.textContent = pw;
          meter.textContent = "חוזק: " + D.passwordStrength(pw).label;
        } catch (e) { meter.textContent = e.message; }
      };
      const cb = (label, key) => {
        const c = h("input", { type: "checkbox", checked: st[key] });
        c.addEventListener("change", () => { st[key] = c.checked; gen(); });
        return h("label", { class: "chip" }, c, " " + label);
      };
      len.addEventListener("input", debounce(gen, 200));
      root.append(h("div", { class: "panel" }, field("אורך", len),
        row(cb("אותיות קטנות", "lower"), cb("אותיות גדולות", "upper"), cb("ספרות", "digits"), cb("סימנים", "symbols"), cb("בלי תווים דומים (l/1/O/0)", "avoidAmbiguous"))),
        h("div", { class: "panel" }, res, meter, row(button("סיסמה חדשה", gen), copyBtn(() => res.textContent))));
      gen();
    },
  },
  {
    id: "number-base",
    cat: "dev",
    name: "בסיסי ספירה ובינארי",
    desc: "המרה בין עשרוני, בינארי, אוקטלי והקסדצימלי, והמרת טקסט לביטים ובחזרה.",
    tags: ["binary", "hex", "base", "בינארי"],
    mount(root) {
      const val = input({ value: "255" });
      const from = select([["10", "עשרוני"], ["2", "בינארי"], ["8", "אוקטלי"], ["16", "הקסדצימלי"]], "10", render);
      const res = h("div");
      const text = input({ placeholder: "טקסט להמרה לביטים" });
      const bits = h("div", { class: "out mono" });
      function render() {
        try {
          const v = D.convertBase(val.value, from.value, 10);
          res.replaceChildren(
            outLine("עשרוני", v),
            outLine("בינארי", D.convertBase(v, 10, 2)),
            outLine("אוקטלי", D.convertBase(v, 10, 8)),
            outLine("הקסדצימלי", D.convertBase(v, 10, 16).toUpperCase()),
          );
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      }
      val.addEventListener("input", debounce(render, 200));
      const toBits = () => {
        try { bits.textContent = text.value ? D.textToBinary(text.value) : "—"; }
        catch (e) { bits.textContent = e.message; }
      };
      text.addEventListener("input", debounce(toBits, 250));
      root.append(h("div", { class: "panel" }, grid(field("ערך", val), field("מבסיס", from)), res),
        h("div", { class: "panel" }, field("טקסט לביטים", text), bits));
      render();
      toBits();
    },
  },
];
