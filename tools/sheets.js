import { h, input, button, field, row, grid, select, toast, downloadBlob } from "../assets/core.js";

let xlsxPromise = null;
function loadXlsx() {
  if (globalThis.XLSX) return Promise.resolve(globalThis.XLSX);
  if (!xlsxPromise) {
    xlsxPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "vendor/xlsx.full.min.js";
      s.onload = () => resolve(globalThis.XLSX);
      s.onerror = () => { xlsxPromise = null; reject(new Error("טעינת ספריית הגיליונות נכשלה")); };
      document.head.append(s);
    });
  }
  return xlsxPromise;
}

const kb = (n) => `${(n / 1024).toFixed(0)} ק״ב`;

/* ---------- CSV: פירסור ובנייה (בלי תלויות, עם בדיקות) ---------- */

export function detectDelimiter(text) {
  const firstLine = String(text).split(/\r?\n/)[0] || "";
  const counts = [[",", 0], [";", 0], ["\t", 0], ["|", 0]];
  let quoted = false;
  for (const ch of firstLine) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted) for (const c of counts) if (c[0] === ch) c[1]++;
  }
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ",";
}

export function parseCsv(text, delimiter = ",") {
  const rows = [];
  let row = [], cur = "", quoted = false;
  const src = String(text).replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') { cur += '"'; i++; }
        else quoted = false;
      } else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
    else if (c === "\r") continue;
    else cur += c;
  }
  if (cur.length || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.length > 1 || (r[0] || "").trim() !== "");
}

export function toCsv(rows, delimiter = ",") {
  const cell = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /["\n\r]/.test(s) || s.includes(delimiter) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return rows.map((r) => r.map(cell).join(delimiter)).join("\n");
}

// מאחד כמה קבצי CSV לפי כותרות; מחזיר {header, rows}
export function mergeRows(tables, { dedupe = false } = {}) {
  const header = [];
  for (const t of tables) for (const name of t.header) if (!header.includes(name)) header.push(name);
  const out = [];
  const seen = new Set();
  for (const t of tables) {
    const idx = header.map((name) => t.header.indexOf(name));
    for (const r of t.rows) {
      const line = idx.map((i) => (i >= 0 ? r[i] ?? "" : ""));
      if (dedupe) {
        const key = line.join("\u0001");
        if (seen.has(key)) continue;
        seen.add(key);
      }
      out.push(line);
    }
  }
  return { header, rows: out };
}

// מפצל שורות לקבוצות של עד n שורות
export function chunkRows(rows, size) {
  const n = Math.max(1, Math.floor(size) || 1);
  const out = [];
  for (let i = 0; i < rows.length; i += n) out.push(rows.slice(i, i + n));
  return out;
}

// מפצל לפי ערך בעמודה — מחזיר מפה {value: rows}
export function groupRows(rows, colIndex) {
  const map = new Map();
  for (const r of rows) {
    const key = (r[colIndex] ?? "").trim() || "ריק";
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(r);
  }
  return map;
}

function safeName(s) {
  return String(s).replace(/[\\/:*?"<>|]/g, "-").slice(0, 40) || "file";
}

export const tools = [
  {
    id: "csv-to-excel",
    cat: "sheets",
    name: "CSV לאקסל (XLSX)",
    desc: "הופך קובץ CSV לגיליון אקסל אמיתי — עם כותרות, רוחבי עמודות וסוגי נתונים.",
    tags: ["csv", "excel", "xlsx", "גיליון"],
    mount(root) {
      let file = null, text = "";
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const sheetName = input({ value: "גיליון1" });
      const delim = select([["auto", "זיהוי אוטומטי"], [",", "פסיק ( , )"], [";", "נקודה־פסיק ( ; )"], ["\t", "טאב"]], "auto", () => {});
      const types = select([["1", "זיהוי מספרים ותאריכים"], ["0", "הכול כטקסט"]], "1", () => {});
      const runBtn = button("המרה ל-XLSX", run);
      runBtn.disabled = true;

      const picker = h("input", { type: "file", accept: ".csv,text/csv,text/plain", class: "input" });
      picker.addEventListener("change", async () => {
        file = picker.files[0] || null;
        runBtn.disabled = !file;
        if (!file) return;
        text = await file.text();
        const d = delim.value === "auto" ? detectDelimiter(text) : delim.value;
        const rows = parseCsv(text, d);
        info.textContent = `${file.name} · ${rows.length} שורות · ${rows[0]?.length || 0} עמודות · מפריד ״${d === "\t" ? "טאב" : d}״`;
        sheetName.value = file.name.replace(/\.[^.]+$/, "").slice(0, 28) || "גיליון1";
      });

      async function run() {
        if (!file) return toast("בחרו קובץ CSV קודם", "bad");
        status.textContent = "ממיר…";
        try {
          const XLSX = await loadXlsx();
          const d = delim.value === "auto" ? detectDelimiter(text) : delim.value;
          const rows = parseCsv(text, d);
          const wb = XLSX.utils.book_new();
          const ws = XLSX.utils.aoa_to_sheet(rows, { cellDates: types.value === "1" });
          // רוחבי עמודות לפי אורך התוכן
          const widths = (rows[0] || []).map((_, i) => ({
            wch: Math.min(48, Math.max(8, ...rows.slice(0, 200).map((r) => String(r[i] ?? "").length + 2))),
          }));
          ws["!cols"] = widths;
          XLSX.utils.book_append_sheet(wb, ws, (sheetName.value || "גיליון1").slice(0, 31));
          const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
          const name = file.name.replace(/\.[^.]+$/, "") + ".xlsx";
          downloadBlob(name, new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
          status.textContent = `בוצע. ${rows.length} שורות ו-${rows[0]?.length || 0} עמודות.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      }

      root.append(
        h("div", { class: "panel" }, field("קובץ CSV", picker), info,
          grid(field("מפריד", delim), field("שם הגיליון", sheetName)),
          grid(field("סוגי נתונים", types)),
          row(runBtn), status),
        h("div", { class: "note", text: "הקובץ מעובד בדפדפן ולא נשלח לשום מקום. אם העברית מופיעה בג׳יבריש — הקובץ נשמר ב-Windows-1255; שמרו אותו כ-UTF-8 ונסו שוב." }),
      );
    },
  },
  {
    id: "excel-to-csv",
    cat: "sheets",
    name: "אקסל ל-CSV",
    desc: "מוציא גיליון מקובץ XLSX או XLS לקובץ CSV נקי — כולל בחירת גיליון וקידוד שמתאים לאקסל בעברית.",
    tags: ["excel", "xlsx", "csv", "המרה"],
    mount(root) {
      let file = null, wb = null;
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const sheet = select([["", "— בחרו גיליון —"]], "", () => {});
      const delim = select([[",", "פסיק ( , )"], [";", "נקודה־פסיק ( ; )"], ["\t", "טאב"]], ",", () => {});
      const bom = select([["1", "עם BOM (מומלץ לאקסל בעברית)"], ["0", "בלי BOM"]], "1", () => {});
      const runBtn = button("הורדת CSV", run);
      runBtn.disabled = true;

      const picker = h("input", { type: "file", accept: ".xlsx,.xls,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", class: "input" });
      picker.addEventListener("change", async () => {
        file = picker.files[0] || null;
        if (!file) return;
        info.textContent = "קורא את הקובץ…";
        try {
          const XLSX = await loadXlsx();
          wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array", cellDates: true });
          const names = wb.SheetNames;
          sheet.replaceChildren(...names.map((n) => h("option", { value: n, text: n })));
          sheet.value = names[0];
          info.textContent = `${file.name} — ${names.length} גיליונות: ${names.join(", ")}`;
          runBtn.disabled = false;
        } catch (e) {
          info.textContent = "שגיאה בקריאת הקובץ: " + e.message;
        }
      });

      async function run() {
        if (!file || !wb) return toast("בחרו קובץ קודם", "bad");
        status.textContent = "ממיר…";
        try {
          const XLSX = await loadXlsx();
          const ws = wb.Sheets[sheet.value];
          if (!ws) throw new Error("הגיליון לא נמצא");
          const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" });
          const csv = toCsv(rows, delim.value);
          const text = bom.value === "1" ? "\uFEFF" + csv : csv;
          const name = `${safeName(sheet.value)}.csv`;
          downloadBlob(name, new Blob([text], { type: "text/csv;charset=utf-8" }));
          status.textContent = `בוצע. ${rows.length} שורות מ״${sheet.value}״.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      }

      root.append(
        h("div", { class: "panel" }, field("קובץ אקסל", picker), info,
          grid(field("גיליון", sheet), field("מפריד", delim)),
          grid(field("קידוד", bom)),
          row(runBtn), status),
        h("div", { class: "note", text: "הקובץ מעובד בדפדפן. ה-BOM גורם לאקסל לזהות את הקובץ כ-UTF-8 — בלי זה עברית עלולה להיראות משובשת בפתיחה ישירה באקסל." }),
      );
    },
  },
  {
    id: "csv-merge",
    cat: "sheets",
    name: "מיזוג קבצי CSV",
    desc: "מאחד כמה קבצי CSV לקובץ אחד — גם אם סדר העמודות שונה, וגם עם הסרת שורות כפולות.",
    tags: ["csv", "מיזוג", "merge", "גיליון"],
    mount(root) {
      let tables = [];
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const dedupe = select([["0", "להשאיר כפילויות"], ["1", "להסיר שורות כפולות"]], "0", () => {});
      const runBtn = button("מיזוג והורדה", run);
      runBtn.disabled = true;

      const picker = h("input", { type: "file", accept: ".csv,text/csv", class: "input", multiple: "" });
      picker.addEventListener("change", async () => {
        tables = [];
        const files = [...picker.files];
        for (const f of files) {
          const text = await f.text();
          const rows = parseCsv(text, detectDelimiter(text));
          if (!rows.length) continue;
          tables.push({ name: f.name, header: rows[0], rows: rows.slice(1) });
        }
        info.textContent = tables.length
          ? tables.map((t) => `${t.name} (${t.rows.length} שורות)`).join(" · ")
          : "לא נמצאו קבצים תקינים";
        runBtn.disabled = tables.length === 0;
      });

      async function run() {
        if (!tables.length) return toast("בחרו קבצים קודם", "bad");
        try {
          const { header, rows } = mergeRows(tables, { dedupe: dedupe.value === "1" });
          const csv = toCsv([header, ...rows], ",");
          downloadBlob("merged.csv", new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
          const total = tables.reduce((a, t) => a + t.rows.length, 0);
          status.textContent = `בוצע. ${tables.length} קבצים, ${total} שורות נקראו, ${rows.length} נכתבו, ${header.length} עמודות.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      }

      root.append(
        h("div", { class: "panel" }, field("קבצי CSV (אפשר כמה)", picker), info, grid(field("כפילויות", dedupe)), row(runBtn), status),
        h("div", { class: "note", text: "המיזוג מאחד כותרות: עמודה שקיימת רק בחלק מהקבצים תישאר ריקה בשורות האחרות. השורה הראשונה בכל קובץ נחשבת כותרת. הכול רץ בדפדפן." }),
      );
    },
  },
  {
    id: "csv-split",
    cat: "sheets",
    name: "פיצול קובץ CSV",
    desc: "מחלק קובץ גדול לכמה קבצים — לפי מספר שורות או לפי הערך בעמודה (למשל לפי לקוח או חודש).",
    tags: ["csv", "פיצול", "split", "גיליון"],
    mount(root) {
      let rows = null, header = [];
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const mode = select([["rows", "לפי מספר שורות"], ["col", "לפי ערך בעמודה"]], "rows", () => {});
      const size = input({ type: "number", value: 500, min: 1, dir: "ltr" });
      const col = select([["0", "עמודה 1"]], "0", () => {});
      const result = h("div");

      const picker = h("input", { type: "file", accept: ".csv,text/csv", class: "input" });
      picker.addEventListener("change", async () => {
        const f = picker.files[0];
        result.replaceChildren();
        if (!f) return;
        const text = await f.text();
        const all = parseCsv(text, detectDelimiter(text));
        header = all[0] || [];
        rows = all.slice(1);
        col.replaceChildren(...header.map((name, i) => h("option", { value: String(i), text: `${i + 1}. ${name || "(בלי כותרת)"}` })));
        info.textContent = `${f.name} · ${rows.length} שורות · ${header.length} עמודות`;
      });

      const run = async () => {
        if (!rows) return toast("בחרו קובץ קודם", "bad");
        result.replaceChildren();
        try {
          const parts = [];
          if (mode.value === "rows") {
            const chunks = chunkRows(rows, Number(size.value) || 500);
            chunks.forEach((c, i) => parts.push({ name: `part-${String(i + 1).padStart(2, "0")}.csv`, rows: c }));
          } else {
            const groups = groupRows(rows, Number(col.value) || 0);
            let i = 0;
            for (const [key, rs] of groups) {
              i++;
              parts.push({ name: `${safeName(key)}.csv`, rows: rs });
            }
            if (i > 60) throw new Error("נוצרו יותר מ-60 קבצים — בחרו עמודה עם פחות ערכים שונים");
          }
          if (parts.length > 200) throw new Error("נוצרו יותר מדי קבצים — הגדילו את מספר השורות בכל קובץ");
          const cards = parts.map((p) => {
            const csv = toCsv([header, ...p.rows], ",");
            const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
            return h("div", { class: "panel", style: "padding:10px" },
              row(h("span", { class: "hint", text: `${p.name} · ${p.rows.length} שורות · ${kb(blob.size)}` }), button("הורדה", () => downloadBlob(p.name, blob), "ghost")));
          });
          result.append(
            h("div", { class: "panel" }, row(h("button", { class: "btn primary", onclick: () => parts.forEach((p, i) => setTimeout(() => {
              const csv = toCsv([header, ...p.rows], ",");
              downloadBlob(p.name, new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
            }, i * 350)) }, `הורדת כל ${parts.length} הקבצים`))),
            h("div", { class: "cards", style: "grid-template-columns:repeat(auto-fill,minmax(240px,1fr))" }, ...cards),
          );
          status.textContent = `בוצע. ${parts.length} קבצים.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      };

      root.append(
        h("div", { class: "panel" }, field("קובץ CSV", picker), info,
          grid(field("שיטה", mode), field("שורות בכל קובץ", size)),
          grid(field("עמודה לפיצול", col)),
          row(button("פיצול", run)), status),
        result,
        h("div", { class: "note", text: "כל קובץ שיוצא כולל את שורת הכותרות. השורה הראשונה בקובץ המקורי נחשבת כותרת. הכול רץ בדפדפן." }),
      );
    },
  },
];
