import { h, input, textarea, button, field, row, grid, outLine, copyBtn, downloadBtn, debounce } from "../assets/core.js";
import { convertZones, formatDateVariants, curlToFetch, cleanCsv, fuelCost, socialCheck } from "../assets/logic/extra3.js";
import * as C from "../assets/logic/calc.js";

export const tools = [
  {
    id: "timezone-converter",
    cat: "calc",
    name: "המרת אזורי זמן",
    desc: "שעה אחת בכל העולם בבת אחת — שימושי לשיחות עם ארה״ב, אירופה ואסיה.",
    tags: ["אזור זמן", "שעון", "timezone"],
    mount(root) {
      const local = input({ type: "datetime-local" });
      const res = h("div");
      const now = () => {
        const d = new Date();
        const pad = (n) => String(n).padStart(2, "0");
        local.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      };
      const run = () => {
        try {
          const rows = convertZones(new Date(local.value || Date.now()));
          res.replaceChildren(h("table", { class: "tbl" },
            h("tr", {}, h("th", { text: "מקום" }), h("th", { text: "שעה" }), h("th", { text: "תאריך" }), h("th", { text: "יום" }), h("th", { text: "יחס ל-UTC" })),
            ...rows.map((r) => h("tr", {},
              h("td", { text: r.label }),
              h("td", { class: "num", text: r.time }),
              h("td", { text: r.date }),
              h("td", { text: r.weekday }),
              h("td", { class: "mono", text: r.offset })))));
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      };
      local.addEventListener("input", run);
      root.append(h("div", { class: "panel" }, field("מתי (לפי השעון שלכם)", local), row(button("עכשיו", () => { now(); run(); })), res));
      now();
      run();
    },
  },
  {
    id: "date-format",
    cat: "dev",
    name: "המרת פורמט תאריך",
    desc: "תאריך אחד בכל הפורמטים המקובלים: ISO, ישראלי, אמריקאי, RFC ו-Unix.",
    tags: ["תאריך", "פורמט", "date"],
    mount(root) {
      const inp = input({ type: "datetime-local" });
      const res = h("div");
      const run = () => {
        try {
          const v = formatDateVariants(inp.value || Date.now());
          res.replaceChildren(
            outLine("ISO 8601", v.iso),
            outLine("תאריך בלבד", v.dateISO),
            outLine("ישראלי (יום/חודש/שנה)", v.dmy),
            outLine("אמריקאי (חודש/יום/שנה)", v.mdy),
            outLine("RFC / UTC", v.rfc),
            outLine("Unix (שניות)", v.unix),
            outLine("בעברית", v.local),
          );
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      };
      inp.addEventListener("input", run);
      root.append(h("div", { class: "panel" }, field("תאריך ושעה", inp), res));
      run();
    },
  },
  {
    id: "curl-to-fetch",
    cat: "dev",
    name: "curl לפקודת fetch",
    desc: "מדביקים פקודת curl ומקבלים קוד JavaScript מוכן עם fetch, כותרות וגוף בקשה.",
    tags: ["curl", "fetch", "javascript", "api"],
    mount(root) {
      const ta = textarea({ rows: 8, placeholder: "curl -X POST https://api.example.com -H 'Content-Type: application/json' -d '{\"a\":1}'" });
      const res = textarea({ rows: 12, class: "mono" });
      const info = h("div", { class: "note" });
      const run = debounce(() => {
        if (!ta.value.trim()) { res.value = ""; info.textContent = ""; return; }
        try {
          const r = curlToFetch(ta.value);
          res.value = r.code;
          info.textContent = `${r.method} ${r.url} · ${Object.keys(r.headers).length} כותרות`;
        } catch (e) { res.value = ""; info.textContent = e.message; }
      }, 300);
      ta.addEventListener("input", run);
      root.append(h("div", { class: "panel" }, ta, info), h("div", { class: "panel" }, res, row(copyBtn(() => res.value), downloadBtn(() => res.value, "request.js", "text/javascript"))));
    },
  },
  {
    id: "csv-cleaner",
    cat: "dev",
    name: "ניקוי קובץ CSV",
    desc: "מסיר שורות כפולות, רווחים מיותרים ועמודות ריקות מקובץ CSV או מטבלה שהודבקה.",
    tags: ["csv", "ניקוי", "טבלה"],
    mount(root) {
      const ta = textarea({ rows: 12, placeholder: "שם,גיל\nדנה,34\nדנה,34\n,," });
      const res = textarea({ rows: 12 });
      const info = h("div", { class: "note" });
      const st = { dedupe: true, trim: true, dropEmptyColumns: true };
      const run = () => {
        try {
          const r = cleanCsv(ta.value, st);
          res.value = r.text;
          info.textContent = `${r.rows} שורות · ${r.columns} עמודות · הוסרו ${r.removed} שורות כפולות`;
        } catch (e) { info.textContent = e.message; res.value = ""; }
      };
      ta.addEventListener("input", debounce(run, 300));
      const cb = (label, key) => {
        const c = h("input", { type: "checkbox", checked: st[key] });
        c.addEventListener("change", () => { st[key] = c.checked; run(); });
        return h("label", { class: "chip" }, c, " " + label);
      };
      root.append(h("div", { class: "panel" }, ta, row(cb("הסרת כפילויות", "dedupe"), cb("ניקוי רווחים", "trim"), cb("הסרת עמודות ריקות", "dropEmptyColumns")), info),
        h("div", { class: "panel" }, res, row(copyBtn(() => res.value), downloadBtn(() => res.value, "clean.csv", "text/csv"))));
      run();
    },
  },
  {
    id: "fuel-cost",
    cat: "calc",
    name: "מחשבון עלות דלק לנסיעה",
    desc: "כמה ליטרים וכמה שקלים תעלה נסיעה, לפי מרחק, צריכה ומחיר לליטר — וגם חלוקה בין נוסעים.",
    tags: ["דלק", "נסיעה", "עלות", "רכב"],
    mount(root) {
      const dist = input({ type: "number", placeholder: "120" });
      const eff = input({ type: "number", placeholder: "14", value: 14 });
      const price = input({ type: "number", placeholder: "7.4", value: 7.4 });
      const round = h("input", { type: "checkbox" });
      const people = input({ type: "number", value: 1, min: 1 });
      const res = h("div");
      const run = () => {
        try {
          const r = fuelCost({ distanceKm: +dist.value, kmPerLiter: +eff.value, pricePerLiter: +price.value, roundTrip: round.checked, passengers: +people.value });
          res.replaceChildren(
            outLine("מרחק", `${C.formatNum(r.distance, 0)} ק״מ`),
            outLine("ליטרים", C.formatNum(r.liters, 2)),
            outLine("עלות דלק", C.formatILS(r.cost, 2)),
            outLine("עלות לק״מ", C.formatILS(r.perKm, 2)),
            outLine("לאדם", C.formatILS(r.perPerson, 2)),
          );
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      };
      [dist, eff, price, people].forEach((el) => el.addEventListener("input", run));
      round.addEventListener("change", run);
      root.append(h("div", { class: "panel" }, field("מרחק (ק״מ)", dist), grid(field("צריכה (ק״מ לליטר)", eff), field("מחיר לליטר (₪)", price)),
        grid(field("נוסעים", people), h("label", { class: "chip" }, round, " נסיעה הלוך ושוב")), res));
      run();
    },
  },
  {
    id: "social-counter",
    cat: "text",
    name: "ספירת תווים לרשתות",
    desc: "בודק כמה תווים נשארו לפוסט בכל פלטפורמה — X, לינקדאין, אינסטגרם, יוטיוב ועוד.",
    tags: ["תווים", "רשתות", "פוסט", "טוויטר"],
    mount(root) {
      const ta = textarea({ rows: 8, placeholder: "כתבו או הדביקו את הפוסט" });
      const res = h("div");
      const run = debounce(() => {
        const rows = socialCheck(ta.value);
        res.replaceChildren(h("table", { class: "tbl" },
          h("tr", {}, h("th", { text: "פלטפורמה" }), h("th", { text: "מגבלה" }), h("th", { text: "נשארו" }), h("th", { text: "מצב" })),
          ...rows.map((r) => h("tr", {},
            h("td", { text: r.name }),
            h("td", { class: "num", text: r.limit.toLocaleString("he-IL") }),
            h("td", { class: "num", text: r.left.toLocaleString("he-IL") }),
            h("td", { text: r.ok ? "בסדר" : "חריגה" })))));
      }, 200);
      ta.addEventListener("input", run);
      root.append(h("div", { class: "panel" }, ta, res));
      run();
    },
  },
];
