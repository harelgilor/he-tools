import { h, textarea, input, button, field, row, grid, outLine, copyBtn, select, toast } from "../assets/core.js";
import { fixLayout, toHebrewDate, fromHebrewDate, HE_MONTHS } from "../assets/logic/hebrewdate.js";


export const tools = [
  {
    id: "hebrew-keyboard-fix",
    cat: "hebrew",
    name: "פריסת מקלדת שגויה",
    desc: "כתבתם בעברית ויצא ג׳יבריש באנגלית (או להפך)? הכלי ממיר את הטקסט לפריסה הנכונה.",
    tags: ["מקלדת", "פריסה", "ג'יבריש", "keyboard"],
    mount(root) {
      const ta = textarea({ rows: 8, placeholder: "akuo" });
      const res = textarea({ rows: 8 });
      const dir = select([["en2he", "אנגלית → עברית"], ["he2en", "עברית → אנגלית"]], "en2he", () => render());
      function render() { res.value = fixLayout(ta.value, dir.value); }
      ta.addEventListener("input", render);
      root.append(
        h("div", { class: "panel" }, field("כיוון ההמרה", dir), ta),
        h("div", { class: "panel" }, res, row(copyBtn(() => res.value))),
        h("div", { class: "note", text: "לדוגמה: הקלדת \"akuo\" במקום \"שלום\" — בחרו אנגלית → עברית." }),
      );
      render();
    },
  },
  {
    id: "hebrew-date",
    cat: "hebrew",
    name: "המרת תאריך עברי",
    desc: "המרה בין תאריך לועזי לעברי ובחזרה, כולל שם החודש העברי.",
    tags: ["תאריך עברי", "לוח עברי", "hebrew date"],
    mount(root) {
      const g = input({ type: "date" });
      const gOut = h("div");
      const dIn = input({ type: "number", placeholder: "יום", min: 1, max: 30 });
      const mIn = select(HE_MONTHS.map((m, i) => [String(i), m]), "0", () => {});
      const yIn = input({ type: "number", placeholder: "שנה עברית", value: 5786 });
      const hOut = h("div");
      const runG = () => {
        try {
          const r = toHebrewDate(new Date(g.value));
          gOut.replaceChildren(outLine("תאריך עברי", r.text), outLine("יום בחודש", r.day), outLine("חודש", r.monthName), outLine("שנה", r.year));
        } catch (e) { gOut.replaceChildren(outLine("שגיאה", e.message)); }
      };
      const runH = () => {
        try {
          const d = fromHebrewDate(dIn.value, mIn.value, yIn.value);
          hOut.replaceChildren(outLine("תאריך לועזי", d.toLocaleDateString("he-IL", { dateStyle: "full" })), outLine("ISO", d.toISOString().slice(0, 10)));
        } catch (e) { hOut.replaceChildren(outLine("שגיאה", e.message)); }
      };
      g.addEventListener("change", runG);
      [dIn, yIn].forEach((el) => el.addEventListener("input", runH));
      mIn.addEventListener("change", runH);
      root.append(
        h("div", { class: "panel" }, h("h3", { text: "לועזי → עברי" }), field("תאריך לועזי", g), gOut),
        h("div", { class: "panel" }, h("h3", { text: "עברי → לועזי" }), grid(field("יום", dIn), field("חודש", mIn)), field("שנה", yIn), hOut),
        h("div", { class: "note", text: "החישוב לפי לוח השנה העברי בדפדפן. תאריכים לפני 1900 או אחרי 2100 עלולים להיות פחות מדויקים." }),
      );
    },
  },
];
