import { h, textarea, input, button, field, row, grid, out, outLine, copyBtn, downloadBtn, select, debounce, toast, escapeHtml } from "../assets/core.js";
import * as T from "../assets/logic/text.js";

export const tools = [
  {
    id: "word-counter",
    cat: "text",
    name: "ספירת מילים ותווים",
    desc: "כמה מילים, תווים, שורות ופסקאות יש בטקסט, כולל זמן קריאה משוער.",
    tags: ["מילים", "תווים", "ספירה", "words", "count"],
    mount(root) {
      const ta = textarea({ rows: 10, placeholder: "הדביקו או כתבו כאן טקסט..." });
      const stats = h("div", { class: "stat-grid" });
      const detail = h("div");
      const render = () => {
        const s = T.countText(ta.value);
        stats.replaceChildren(
          stat(s.words, "מילים"),
          stat(s.chars, "תווים"),
          stat(s.charsNoSpaces, "תווים בלי רווחים"),
          stat(s.lines, "שורות"),
          stat(s.sentences, "משפטים"),
          stat(s.paragraphs, "פסקאות"),
        );
        detail.replaceChildren(
          outLine("תווים בעברית", s.hebrewChars),
          outLine("שורות לא ריקות", s.nonEmptyLines),
          outLine("זמן קריאה משוער", s.words === 0 ? "0 דקות" : s.readingMinutes < 1 ? "פחות מדקה" : `${Math.ceil(s.readingMinutes)} דקות`),
        );
      };
      ta.addEventListener("input", render);
      root.append(h("div", { class: "panel" }, ta), h("div", { class: "panel" }, stats, detail));
      render();
    },
  },
  {
    id: "case-converter",
    cat: "text",
    name: "המרת רישיות ואותיות",
    desc: "אותיות גדולות וקטנות, Title Case, camelCase, snake_case ועוד. עובד על אנגלית; עברית נשארת כפי שהיא.",
    tags: ["case", "אותיות", "camel", "snake", "רישיות"],
    mount(root) {
      const ta = textarea({ rows: 8, placeholder: "Paste your text here" });
      const res = textarea({ rows: 8 });
      const modes = [
        ["upper", "UPPERCASE — הכול גדול"], ["lower", "lowercase — הכול קטן"],
        ["title", "Title Case — כל מילה גדולה"], ["sentence", "Sentence case — משפט"],
        ["camel", "camelCase"], ["pascal", "PascalCase"], ["snake", "snake_case"],
        ["kebab", "kebab-case"], ["constant", "CONSTANT_CASE"], ["dot", "dot.case"], ["alternating", "AlTeRnAtInG"],
      ];
      const modeSel = select(modes, "upper", () => render());
      function render() {
        try { res.value = T.toCase(ta.value, modeSel.value); }
        catch (e) { toast(e.message, "bad"); }
      }
      ta.addEventListener("input", render);
      root.append(
        h("div", { class: "panel" }, field("סוג ההמרה", modeSel), ta),
        h("div", { class: "panel" }, field("התוצאה", res), row(copyBtn(() => res.value))),
      );
      render();
    },
  },
  {
    id: "find-replace",
    cat: "text",
    name: "חיפוש והחלפה",
    desc: "החלפת טקסט עם אפשרות לביטוי רגולרי, התעלמות מרישיות והתאמה למילה שלמה.",
    tags: ["replace", "החלפה", "regex", "חיפוש"],
    mount(root) {
      const ta = textarea({ rows: 8, placeholder: "הטקסט המקורי" });
      const find = input({ placeholder: "מה לחפש" });
      const repl = input({ placeholder: "במה להחליף" });
      const re = h("input", { type: "checkbox", id: "fr-re" });
      const cs = h("input", { type: "checkbox", id: "fr-cs", checked: true });
      const ww = h("input", { type: "checkbox", id: "fr-ww" });
      const res = textarea({ rows: 8 });
      const count = h("div", { class: "note" });
      const render = () => {
        try {
          const outText = T.findReplace(ta.value, find.value, repl.value, { regex: re.checked, caseSensitive: cs.checked, wholeWord: ww.checked });
          res.value = outText;
          const diff = ta.value === outText ? 0 : "בוצעה החלפה";
          count.textContent = diff || "לא נמצאו התאמות";
        } catch (e) {
          res.value = "";
          count.textContent = e.message;
        }
      };
      [ta, find, repl].forEach((el) => el.addEventListener("input", render));
      [re, cs, ww].forEach((el) => el.addEventListener("change", render));
      root.append(
        h("div", { class: "panel" }, ta, grid(field("לחפש", find), field("להחליף ב־", repl)),
          row(h("label", { class: "chip" }, re, " ביטוי רגולרי"), h("label", { class: "chip" }, cs, " תלוי רישיות"), h("label", { class: "chip" }, ww, " מילה שלמה"))),
        h("div", { class: "panel" }, count, field("התוצאה", res), row(copyBtn(() => res.value), downloadBtn(() => res.value, "replaced.txt"))),
      );
      render();
    },
  },
  {
    id: "duplicate-remover",
    cat: "text",
    name: "הסרת שורות כפולות",
    desc: "מנקה כפילויות מרשימה, עם אפשרות להתעלם מרווחים ומרישיות.",
    tags: ["כפילויות", "רשימה", "dedupe", "unique"],
    mount(root) {
      const ta = textarea({ rows: 10, placeholder: "שורה בכל שורה" });
      const res = textarea({ rows: 10 });
      const info = h("div", { class: "note" });
      const opts = { trim: true, ci: false, keepEmpty: false };
      const render = () => {
        const before = T.splitLines(ta.value).filter((l) => l.trim() !== "").length;
        res.value = T.dedupeLines(ta.value, { trim: opts.trim, caseInsensitive: opts.ci, keepEmpty: opts.keepEmpty });
        const after = res.value ? T.splitLines(res.value).length : 0;
        info.textContent = `נכנסו ${before} שורות, יצאו ${after} — הוסרו ${Math.max(0, before - after)} כפילויות.`;
      };
      ta.addEventListener("input", render);
      const cb = (label, key) => {
        const c = h("input", { type: "checkbox", checked: key === "trim" });
        c.addEventListener("change", () => { opts[key] = c.checked; render(); });
        return h("label", { class: "chip" }, c, " " + label);
      };
      root.append(
        h("div", { class: "panel" }, ta, row(cb("התעלמות מרווחים בקצוות", "trim"), cb("התעלמות מרישיות", "ci"), cb("השארת שורות ריקות", "keepEmpty"))),
        h("div", { class: "panel" }, info, field("התוצאה", res), row(copyBtn(() => res.value), downloadBtn(() => res.value, "unique.txt"))),
      );
      render();
    },
  },
  {
    id: "line-tools",
    cat: "text",
    name: "מיון וניקוי שורות",
    desc: "מיון לפי א״ב או מספרים, ניקוי רווחים, הסרת שורות ריקות ואיחוד שורות.",
    tags: ["מיון", "sort", "ניקוי", "שורות"],
    mount(root) {
      const ta = textarea({ rows: 10 });
      const res = textarea({ rows: 10 });
      const order = select([["asc", "עולה (א׳-ת׳)"], ["desc", "יורד (ת׳-א׳)"]], "asc", () => render());
      const st = { numeric: false, unique: false, collapse: true, removeEmpty: true, removeBreaks: false };
      function render() {
        let text = ta.value;
        if (st.removeBreaks) text = T.cleanLines(text, { collapseSpaces: st.collapse, removeBreaks: true });
        else {
          text = T.cleanLines(text, { removeEmpty: st.removeEmpty, collapseSpaces: st.collapse });
          text = T.sortLines(text, { order: order.value, numeric: st.numeric, unique: st.unique });
        }
        res.value = text;
      }
      ta.addEventListener("input", render);
      const cb = (label, key) => {
        const c = h("input", { type: "checkbox", checked: st[key] });
        c.addEventListener("change", () => { st[key] = c.checked; render(); });
        return h("label", { class: "chip" }, c, " " + label);
      };
      root.append(
        h("div", { class: "panel" }, ta, field("סדר", order),
          row(cb("מיון מספרי", "numeric"), cb("הסרת כפילויות", "unique"), cb("איחוד רווחים", "collapse"), cb("הסרת שורות ריקות", "removeEmpty"), cb("איחוד הכול לשורה אחת", "removeBreaks"))),
        h("div", { class: "panel" }, field("התוצאה", res), row(copyBtn(() => res.value), downloadBtn(() => res.value, "sorted.txt"))),
      );
      render();
    },
  },
  {
    id: "diff-checker",
    cat: "text",
    name: "השוואת טקסטים",
    desc: "מראה שורה־שורה מה נוסף ומה נמחק בין שני טקסטים.",
    tags: ["diff", "השוואה", "הבדל"],
    mount(root) {
      const a = textarea({ rows: 9, placeholder: "הגרסה הראשונה" });
      const b = textarea({ rows: 9, placeholder: "הגרסה השנייה" });
      const res = h("div", { class: "out" });
      const stats = h("div", { class: "note" });
      const render = debounce(() => {
        try {
          const d = T.diffLines(a.value, b.value);
          const added = d.filter((x) => x.type === "add").length;
          const removed = d.filter((x) => x.type === "del").length;
          stats.textContent = `${added} שורות נוספו, ${removed} שורות נמחקו, ${d.filter((x) => x.type === "same").length} ללא שינוי.`;
          const frag = h("div", { class: "diff" });
          for (const item of d) {
            frag.append(h("span", { class: item.type }, (item.type === "add" ? "+ " : item.type === "del" ? "- " : "  ") + item.text));
          }
          res.replaceChildren(frag);
        } catch (e) { res.textContent = e.message; }
      }, 250);
      a.addEventListener("input", render);
      b.addEventListener("input", render);
      root.append(h("div", { class: "panel" }, grid(field("טקסט א׳", a), field("טקסט ב׳", b))), h("div", { class: "panel" }, stats, res));
      render();
    },
  },
  {
    id: "nikud-remover",
    cat: "text",
    name: "הסרת ניקוד מעברית",
    desc: "מנקה ניקודי עברית וטעמים מטקסט, ומשאיר את האותיות בלבד.",
    tags: ["ניקוד", "עברית", "nikud"],
    mount(root) {
      const ta = textarea({ rows: 9, placeholder: "טקסט מנוקד" });
      const res = textarea({ rows: 9 });
      const info = h("div", { class: "note" });
      const render = () => {
        res.value = T.stripNikud(ta.value);
        const removed = Array.from(ta.value).length - Array.from(res.value).length;
        info.textContent = `הוסרו ${removed} תווי ניקוד וטעמים.`;
      };
      ta.addEventListener("input", render);
      root.append(h("div", { class: "panel" }, ta), h("div", { class: "panel" }, info, res, row(copyBtn(() => res.value))));
      render();
    },
  },
  {
    id: "gematria",
    cat: "text",
    name: "גימטריה",
    desc: "סכום הערכים המספריים של אותיות עבריות במילה או במשפט.",
    tags: ["גימטריה", "עברית", "gematria"],
    mount(root) {
      const ta = textarea({ rows: 4, placeholder: "מילה או משפט" });
      const big = h("div", { class: "out big" });
      const detail = h("div");
      const render = () => {
        const total = T.gematria(ta.value);
        big.textContent = total.toLocaleString("he-IL");
        const clean = T.stripNikud(ta.value).replace(/[^א-ת]/g, "");
        detail.replaceChildren(
          outLine("אותיות שנספרו", clean.length),
          outLine("המילה באותיות", clean || "—"),
          outLine("ערך כל מילה", T.stripNikud(ta.value).split(/\s+/).filter(Boolean).map((w) => `${w}=${T.gematria(w)}`).join(" · ") || "—"),
        );
      };
      ta.addEventListener("input", render);
      root.append(h("div", { class: "panel" }, ta), h("div", { class: "panel" }, big, detail));
      render();
    },
  },
  {
    id: "slug-generator",
    cat: "text",
    name: "מחולל Slug לכתובות",
    desc: "הופך כותרת לכתובת נקייה. שומר על אותיות עבריות או ממיר לאנגלית לפי בחירה.",
    tags: ["slug", "url", "כתובת"],
    mount(root) {
      const ta = input({ placeholder: "כותרת הפוסט" });
      const res = h("div", { class: "out mono" });
      const render = () => { res.textContent = T.slugify(ta.value) || "—"; };
      ta.addEventListener("input", render);
      root.append(h("div", { class: "panel" }, field("כותרת", ta, "רווחים הופכים למקפים, סימנים מיוחדים מוסרים."), res, row(copyBtn(() => res.textContent))));
      render();
    },
  },
  {
    id: "lorem-ipsum",
    cat: "text",
    name: "טקסט דמה (עברית ולטינית)",
    desc: "טקסט מילוי לעיצוב, בעברית טבעית או בלטינית קלאסית.",
    tags: ["lorem", "דמה", "placeholder"],
    mount(root) {
      const lang = select([["he", "עברית"], ["la", "לטינית (Lorem ipsum)"]], "he", () => render());
      const paras = input({ type: "number", value: 3, min: 1, max: 20 });
      const sents = input({ type: "number", value: 4, min: 1, max: 10 });
      const res = textarea({ rows: 12 });
      function render() {
        res.value = T.lorem({ paragraphs: Math.max(1, Math.min(20, +paras.value || 1)), sentences: Math.max(1, Math.min(10, +sents.value || 1)), lang: lang.value });
      }
      [paras, sents].forEach((el) => el.addEventListener("input", render));
      root.append(
        h("div", { class: "panel" }, grid(field("שפה", lang), field("פסקאות", paras)), field("משפטים בפסקה", sents)),
        h("div", { class: "panel" }, res, row(copyBtn(() => res.value), downloadBtn(() => res.value, "lorem.txt"))),
      );
      render();
    },
  },
  {
    id: "reverse-text",
    cat: "text",
    name: "היפוך טקסט",
    desc: "הופך את סדר התווים, שורה אחר שורה.",
    tags: ["היפוך", "reverse"],
    mount(root) {
      const ta = textarea({ rows: 8 });
      const res = textarea({ rows: 8 });
      const perLine = h("input", { type: "checkbox", checked: true });
      const render = () => {
        res.value = perLine.checked ? T.splitLines(ta.value).map((l) => T.reverseText(l)).join("\n") : T.reverseText(ta.value);
      };
      ta.addEventListener("input", render);
      perLine.addEventListener("change", render);
      root.append(h("div", { class: "panel" }, ta, row(h("label", { class: "chip" }, perLine, " היפוך כל שורה בנפרד"))),
        h("div", { class: "panel" }, res, row(copyBtn(() => res.value))));
      render();
    },
  },
];

function stat(value, label) {
  return h("div", { class: "stat" }, h("b", { text: Number(value).toLocaleString("he-IL") }), h("span", { text: label }));
}
