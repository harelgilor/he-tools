import { h, input, button, field, row, grid, outLine, copyBtn, select, toast, out } from "../assets/core.js";
import * as C from "../assets/logic/calc.js";

const num = (v) => Number(String(v).replace(/[^\d.\-]/g, ""));

export const tools = [
  {
    id: "percent-calculator",
    cat: "calc",
    name: "מחשבון אחוזים",
    desc: "אחוז מתוך מספר, שינוי באחוזים, וכמה אחוז חלק מהשלם — בשלושה חישובים במסך אחד.",
    tags: ["אחוז", "percent", "שינוי"],
    mount(root) {
      const a1 = input({ placeholder: "200", inputmode: "decimal" });
      const a2 = input({ placeholder: "15", inputmode: "decimal" });
      const r1 = outLine("תוצאה", "—");
      const b1 = input({ placeholder: "80" });
      const b2 = input({ placeholder: "100" });
      const r2 = outLine("תוצאה", "—");
      const c1 = input({ placeholder: "25" });
      const c2 = input({ placeholder: "200" });
      const r3 = outLine("תוצאה", "—");
      const upd = () => {
        try { r1.lastChild.textContent = C.formatNum(C.percentOf(num(a1.value), num(a2.value)), 4); } catch { r1.lastChild.textContent = "—"; }
        try { const v = C.percentChange(num(b1.value), num(b2.value)); r2.lastChild.textContent = (v > 0 ? "+" : "") + C.formatNum(v, 2) + "%"; } catch { r2.lastChild.textContent = "—"; }
        try { r3.lastChild.textContent = C.formatNum(C.percentOfTotal(num(c1.value), num(c2.value)), 2) + "%"; } catch { r3.lastChild.textContent = "—"; }
      };
      [a1, a2, b1, b2, c1, c2].forEach((el) => el.addEventListener("input", upd));
      root.append(
        h("div", { class: "panel" }, h("h3", { text: "כמה זה X אחוז מתוך Y" }), grid(field("המספר", a1), field("האחוז", a2)), r1),
        h("div", { class: "panel" }, h("h3", { text: "שינוי באחוזים בין שני מספרים" }), grid(field("מערך התחלתי", b1), field("ערך חדש", b2)), r2),
        h("div", { class: "panel" }, h("h3", { text: "איזה אחוז מהווה חלק מהשלם" }), grid(field("החלק", c1), field("השלם", c2)), r3),
      );
      upd();
    },
  },
  {
    id: "vat-calculator",
    cat: "calc",
    name: "מחשבון מע״מ",
    desc: "הוספת מע״מ למחיר או חילוץ מע״מ מתוך מחיר כולל. ברירת המחדל 18%.",
    tags: ["מעמ", "מע\"מ", "vat", "מס"],
    mount(root) {
      const amount = input({ placeholder: "1000" });
      const rate = input({ type: "number", value: C.VAT_RATE, min: 0, max: 50 });
      const res = h("div");
      const run = (mode) => {
        try {
          const r = mode === "add" ? C.vatAdd(num(amount.value), num(rate.value)) : C.vatRemove(num(amount.value), num(rate.value));
          res.replaceChildren(
            outLine("לפני מע״מ", C.formatILS(r.base, 2)),
            outLine(`מע״מ ${rate.value}%`, C.formatILS(r.vat, 2)),
            outLine("כולל מע״מ", C.formatILS(r.total, 2)),
          );
        } catch (e) { toast(e.message, "bad"); }
      };
      root.append(h("div", { class: "panel" }, grid(field("סכום", amount), field("שיעור מע״מ (%)", rate)),
        row(button("הוספת מע״מ", () => run("add")), button("חילוץ מע״מ", () => run("remove"), "ghost")), res));
    },
  },
  {
    id: "loan-calculator",
    cat: "calc",
    name: "מחשבון הלוואה ומשכנתא",
    desc: "החזר חודשי, סך ריבית ולוח סילוקין מלא לפי סכום, ריבית ותקופה.",
    tags: ["הלוואה", "משכנתא", "ריבית", "loan"],
    mount(root) {
      const amount = input({ placeholder: "500000" });
      const rate = input({ placeholder: "4.5" });
      const years = input({ placeholder: "20" });
      const res = h("div");
      const table = h("div");
      const run = () => {
        try {
          const months = Math.round(num(years.value) * 12);
          const r = C.loanPayment(num(amount.value), num(rate.value), months);
          res.replaceChildren(
            outLine("החזר חודשי", C.formatILS(r.payment, 2)),
            outLine("סך תשלומים", C.formatILS(r.total, 0)),
            outLine("סך ריבית", C.formatILS(r.interestTotal, 0)),
            outLine("מספר תשלומים", r.months),
          );
          const rows = [h("tr", {}, h("th", { text: "חודש" }), h("th", { text: "קרן" }), h("th", { text: "ריבית" }), h("th", { text: "יתרה" }))];
          for (const s of r.schedule.filter((_, i) => i % Math.max(1, Math.floor(r.months / 24)) === 0 || i === r.months - 1)) {
            rows.push(h("tr", {}, h("td", { class: "num", text: s.month }), h("td", { class: "num", text: C.formatILS(s.principal, 0) }), h("td", { class: "num", text: C.formatILS(s.interest, 0) }), h("td", { class: "num", text: C.formatILS(s.balance, 0) })));
          }
          table.replaceChildren(h("table", { class: "tbl" }, ...rows));
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); table.replaceChildren(); }
      };
      [amount, rate, years].forEach((el) => el.addEventListener("input", run));
      root.append(h("div", { class: "panel" }, grid(field("סכום ההלוואה (₪)", amount), field("ריבית שנתית (%)", rate)), field("תקופה בשנים", years), res),
        h("div", { class: "panel" }, h("h3", { text: "לוח סילוקין (מדגם)" }), table));
      run();
    },
  },
  {
    id: "bmi-calculator",
    cat: "calc",
    name: "מחשבון BMI",
    desc: "מדד מסת גוף לפי משקל וגובה, עם טווח המשקל התקין לגובה שלכם.",
    tags: ["bmi", "משקל", "גובה", "בריאות"],
    mount(root) {
      const w = input({ placeholder: "75" });
      const hgt = input({ placeholder: "178" });
      const big = out("", { class: "big" });
      const detail = h("div");
      const run = () => {
        try {
          const r = C.bmi(num(w.value), num(hgt.value));
          big.textContent = `${r.value.toFixed(1)} · ${r.label}`;
          big.className = "out big " + r.tone;
          const m = num(hgt.value) / 100;
          detail.replaceChildren(
            outLine("טווח משקל תקין", `${(18.5 * m * m).toFixed(1)}–${(24.9 * m * m).toFixed(1)} ק״ג`),
            outLine("הערה", "מדד גס בלבד; לא מתאים לספורטאים, ילדים ונשים בהיריון."),
          );
        } catch (e) { big.textContent = e.message; big.className = "out big bad"; detail.replaceChildren(); }
      };
      [w, hgt].forEach((el) => el.addEventListener("input", run));
      root.append(h("div", { class: "panel" }, grid(field("משקל (ק״ג)", w), field("גובה (ס״מ)", hgt)), big, detail));
      run();
    },
  },
  {
    id: "age-calculator",
    cat: "calc",
    name: "מחשבון גיל",
    desc: "גיל מדויק בשנים, חודשים וימים, ובעוד כמה ימים יום ההולדת הבא.",
    tags: ["גיל", "age", "יום הולדת"],
    mount(root) {
      const d = input({ type: "date" });
      const res = h("div");
      const run = () => {
        try {
          const r = C.ageFrom(d.value);
          res.replaceChildren(
            outLine("גיל", `${r.years} שנים, ${r.months} חודשים ו-${r.days} ימים`),
            outLine("סה״כ ימים", r.totalDays.toLocaleString("he-IL")),
            outLine("סה״כ חודשים", r.totalMonths.toLocaleString("he-IL")),
            outLine("ימים ליום ההולדת הבא", r.nextBirthdayInDays),
          );
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      };
      d.addEventListener("change", run);
      root.append(h("div", { class: "panel" }, field("תאריך לידה", d), res));
    },
  },
  {
    id: "date-diff",
    cat: "calc",
    name: "הפרש בין תאריכים",
    desc: "כמה ימים, שבועות וימי עבודה בין שני תאריכים, ועוד חישוב תאריך עתידי.",
    tags: ["תאריכים", "ימים", "date"],
    mount(root) {
      const a = input({ type: "date" });
      const b = input({ type: "date" });
      const res = h("div");
      const base = input({ type: "date" });
      const days = input({ type: "number", value: 30 });
      const fut = out("");
      const run = () => {
        try {
          const r = C.dateDiff(a.value, b.value);
          res.replaceChildren(
            outLine("ימים", r.days),
            outLine("שבועות", r.weeks.toFixed(1)),
            outLine("חודשים (משוער)", r.months.toFixed(1)),
            outLine("שנים (משוער)", r.years.toFixed(2)),
            outLine("ימי עבודה (א׳-ה׳)", r.workdays),
            outLine("שעות", r.hours.toLocaleString("he-IL")),
          );
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      };
      const add = () => {
        try { fut.textContent = C.addDays(base.value, num(days.value)); } catch (e) { fut.textContent = e.message; }
      };
      [a, b].forEach((el) => el.addEventListener("change", run));
      [base, days].forEach((el) => el.addEventListener("input", add));
      root.append(h("div", { class: "panel" }, grid(field("מתאריך", a), field("עד תאריך", b)), res),
        h("div", { class: "panel" }, h("h3", { text: "הוספת ימים לתאריך" }), grid(field("תאריך התחלה", base), field("כמה ימים", days)), fut));
    },
  },
  {
    id: "unit-converter",
    cat: "calc",
    name: "ממיר יחידות",
    desc: "אורך, משקל, נפח, שטח, מהירות, נפח נתונים וזמן — עם דונם ועם קמ״ש.",
    tags: ["יחידות", "המרה", "units", "מידות"],
    mount(root) {
      const groups = [
        ["length", "אורך"], ["mass", "משקל"], ["volume", "נפח"], ["area", "שטח"],
        ["speed", "מהירות"], ["data", "נפח נתונים"], ["time", "זמן"], ["temperature", "טמפרטורה"],
      ];
      const val = input({ value: "1" });
      const groupSel = select(groups, "length", () => rebuild());
      let fromSel, toSel;
      const res = out("", { class: "big" });
      const build = (g) => {
        const labels = g === "temperature" ? { c: "צלזיוס", f: "פרנהייט", k: "קלווין" } : C.unitLabels[g];
        fromSel = select(Object.entries(labels), Object.keys(labels)[0], convert);
        toSel = select(Object.entries(labels), Object.keys(labels)[1] || Object.keys(labels)[0], convert);
        return labels;
      };
      function rebuild() {
        const wrap = root.querySelector("#uc-units");
        const labels = build(groupSel.value);
        wrap.replaceChildren(field("מ־", fromSel), field("ל־", toSel));
        convert();
      }
      function convert() {
        try {
          const v = C.convertUnit(groupSel.value, fromSel.value, toSel.value, num(val.value));
          res.textContent = `${C.formatNum(num(val.value), 6)} ${fromSel.options[fromSel.selectedIndex].text} = ${C.formatNum(v, 6)} ${toSel.options[toSel.selectedIndex].text}`;
        } catch (e) { res.textContent = e.message; }
      }
      val.addEventListener("input", convert);
      const wrap = h("div", { id: "uc-units", class: "grid2" });
      root.append(h("div", { class: "panel" }, grid(field("סוג המידה", groupSel), field("ערך", val)), wrap, res));
      rebuild();
    },
  },
  {
    id: "compound-interest",
    cat: "calc",
    name: "ריבית דריבית",
    desc: "כמה יצטבר בחיסכון או בהשקעה עם הפקדה חודשית וריבית שנתית.",
    tags: ["ריבית", "חיסכון", "השקעה", "compound"],
    mount(root) {
      const p = input({ placeholder: "50000" });
      const m = input({ placeholder: "1000" });
      const r = input({ placeholder: "6" });
      const y = input({ placeholder: "20" });
      const res = h("div");
      const table = h("div");
      const run = () => {
        try {
          const out = C.compoundInterest({ principal: num(p.value), monthly: num(m.value), annualRatePct: num(r.value), years: num(y.value) || 1 });
          res.replaceChildren(
            outLine("יתרה סופית", C.formatILS(out.finalBalance, 0)),
            outLine("סך הפקדות", C.formatILS(out.contributed, 0)),
            outLine("סך תשואה", C.formatILS(out.earnings, 0)),
          );
          const rows = [h("tr", {}, h("th", { text: "שנה" }), h("th", { text: "יתרה" }))];
          out.rows.forEach((row) => rows.push(h("tr", {}, h("td", { class: "num", text: row.year }), h("td", { class: "num", text: C.formatILS(row.balance, 0) }))));
          table.replaceChildren(h("table", { class: "tbl" }, ...rows));
        } catch (e) { res.replaceChildren(outLine("שגיאה", e.message)); }
      };
      [p, m, r, y].forEach((el) => el.addEventListener("input", run));
      root.append(h("div", { class: "panel" }, grid(field("סכום התחלתי (₪)", p), field("הפקדה חודשית (₪)", m)), grid(field("ריבית שנתית (%)", r), field("שנים", y)), res),
        h("div", { class: "panel" }, table));
      run();
    },
  },
];
