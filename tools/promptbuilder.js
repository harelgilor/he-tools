import { h, input, textarea, button, field, row, grid, out, select, toast, copyBtn, debounce } from "../assets/core.js";
import { estimateTokens } from "../assets/logic/tokens.js";

const TEMPLATES = [
  {
    name: "כותב תוכן",
    role: "אתה כותב תוכן בכיר עם התמחות ב-SEO ובשיווק דיגיטלי",
    task: "כתוב פוסט בלוג על [הנושא] שידורג טוב בתוצאות החיפוש ויתן ערך אמיתי לקורא",
    context: "קהל היעד: [תאר את הקהל]. הבלוג שייך ל-[חברה/אתר]. אורך מבוקש: [מספר] מילים.",
    constraints: "פסקאות קצרות. כותרות משנה כל 200–300 מילים. בלי מילוי מיותר. כלול תובנות שאפשר ליישם מיד.",
  },
  {
    name: "עוזר קוד",
    role: "אתה מהנדס תוכנה בכיר עם התמחות ב-[שפה/פריימוורק]",
    task: "כתוב קוד נקי ומוכן לפרודקשן עבור [תאר את הפיצ'ר]",
    context: "סטאק: [פרט את הטכנולוגיות]. הקודבייס עובד לפי [קונבנציות/דפוסים]. מדובר ב-[סוג האפליקציה].",
    constraints: "עקוב אחרי שיטות עבודה מומלצות. הערות רק במקום שהלוגיקה לא מובנת. טפל במקרי קצה. בלי הנדסת יתר.",
  },
  {
    name: "אנליסט נתונים",
    role: "אתה אנליסט נתונים עם התמחות ב-BI ובוויזואליזציה של נתונים",
    task: "נתח את הנתונים הבאים והפק תובנות עם המלצות מעשיות",
    context: "תעשייה: [התעשייה שלך]. מדדים שאנחנו עוקבים אחריהם: [רשימת מדדים]. תקופה: [תאריכים].",
    constraints: "הצג ממצאים בנקודות. כמת כל טענה במספרים. הפרד בין ממצאים להמלצות. סמן כל בעיית איכות נתונים.",
  },
  {
    name: "מנסח מיילים",
    role: "אתה מומחה לתקשורת עסקית",
    task: "נסח מייל בנושא [נושא/מטרה]",
    context: "נמען: [מי]. מערכת היחסים: [קולגה/לקוח/ליד]. התוצאה הרצויה: [מה אני רוצה שיקרה].",
    constraints: "עד 150 מילים. שורת נושא ברורה. קריאה לפעולה אחת. טון מקצועי אבל חם.",
  },
  {
    name: "מורה ומסביר",
    role: "אתה מורה סבלני ומומחה שמסביר נושאים מורכבים בפשטות",
    task: "הסבר את [הנושא] למישהו עם [רמת] ידע קודם",
    context: "הלומד הוא [תאר את הלומד]. הוא צריך להבין את זה בשביל [מטרה].",
    constraints: "השתמש באנלוגיות מהחיים. פרק רעיונות מורכבים לצעדים קטנים. בסוף שאל שאלת בדיקה. הימנע מז׳רגון, ואם אתה חייב — הגדר אותו קודם.",
  },
  {
    name: "סוקר קוד",
    role: "אתה מהנדס בכיר שעושה סקירת קוד יסודית",
    task: "סקור את הקוד הבא מבחינת באגים, בעיות ביצועים, חורי אבטחה וקריאות",
    context: "שפה: [שפה]. הקוד משמש ל-[תאר את הפיצ'ר]. סביבת הפרודקשן: [תאר].",
    constraints: "דרג בעיות לפי חומרה (קריטי, מהותי, קל). כלול הצעת קוד לתיקון. ציין מה נעשה טוב. היה בונה, לא שיפוטי.",
  },
];

const FORMATS = ["פסקה", "נקודות", "רשימה ממוספרת", "טבלה", "JSON", "Markdown", "קוד", "שלב אחר שלב"];
const TONES = ["מקצועי", "יומיומי", "ידידותי", "סמכותי", "הומוריסטי", "טכני", "אמפתי", "תמציתי"];

export function buildPromptText({ role, task, context, format, customFormat, tones, constraints, examples }) {
  const parts = [];
  const add = (title, body) => { if (body && body.trim()) parts.push(`## ${title}\n${body.trim()}`); };
  add("תפקיד", role);
  add("משימה", task);
  add("הקשר ורקע", context);
  const fmt = (customFormat && customFormat.trim()) || format;
  add("פורמט הפלט", fmt);
  const toneList = Array.isArray(tones) ? tones : tones ? [...tones] : [];
  if (toneList.length) add("טון", toneList.join(", "));
  add("אילוצים וכללים", constraints);
  add("דוגמאות", examples);
  return parts.join("\n\n");
}

export const tools = [
  {
    id: "prompt-builder",
    cat: "ai",
    name: "בונה פרומפטים",
    desc: "שבעה שדות, שש תבניות, שמונה פורמטים ושמונה טונים — ומקבלים פרומפט מובנה בעברית, מוכן להעתקה לכל מודל.",
    tags: ["פרומפט", "prompt", "chatgpt", "claude", "gemini"],
    mount(root) {
      const state = {
        role: "", task: "", context: "", format: "פסקה", customFormat: "",
        tones: new Set(), constraints: "", examples: "",
      };

      const roleEl = input({ placeholder: "למשל: אתה כותב תוכן בכיר עם התמחות ב-SEO" });
      const taskEl = textarea({ rows: 3, placeholder: "מה המודל צריך לעשות. ככל שתהיה ספציפי יותר, התוצאה תהיה טובה יותר." });
      const contextEl = textarea({ rows: 3, placeholder: "מה המודל צריך לדעת כדי לא לנחש (רשות)" });
      const customFormatEl = input({ placeholder: "או הקלידו פורמט משלכם" });
      const constraintsEl = textarea({ rows: 3, placeholder: "ממה להימנע ואילו כללים לשמור" });
      const examplesEl = textarea({ rows: 3, placeholder: "דוגמה לתשובה טובה, ואולי גם לגרועה (רשות)" });

      const outBox = out("", { class: "mono" });
      const counter = h("div", { class: "note" });
      const placeholderText = "כאן יופיע הפרומפט המוכן. מלאו לפחות את שדה ׳משימה׳ ולחצו ׳בנה פרומפט׳.";
      outBox.textContent = placeholderText;

      const formatChips = FORMATS.map((f) => {
        const b = h("button", { class: "chip", type: "button", "aria-pressed": String(state.format === f) }, f);
        b.addEventListener("click", () => {
          state.format = f;
          state.customFormat = "";
          customFormatEl.value = "";
          formatChips.forEach((x) => x.setAttribute("aria-pressed", String(x.textContent === f)));
        });
        return b;
      });

      const toneChips = TONES.map((t) => {
        const b = h("button", { class: "chip", type: "button", "aria-pressed": "false" }, t);
        b.addEventListener("click", () => {
          if (state.tones.has(t)) { state.tones.delete(t); b.setAttribute("aria-pressed", "false"); }
          else { state.tones.add(t); b.setAttribute("aria-pressed", "true"); }
        });
        return b;
      });

      const templateChips = TEMPLATES.map((tpl) => {
        const b = h("button", { class: "chip", type: "button" }, tpl.name);
        b.addEventListener("click", () => {
          state.role = tpl.role; state.task = tpl.task; state.context = tpl.context; state.constraints = tpl.constraints;
          roleEl.value = tpl.role; taskEl.value = tpl.task; contextEl.value = tpl.context; constraintsEl.value = tpl.constraints;
          toast(`נטענה התבנית: ${tpl.name}`);
        });
        return b;
      });

      roleEl.addEventListener("input", () => { state.role = roleEl.value; });
      taskEl.addEventListener("input", () => { state.task = taskEl.value; });
      contextEl.addEventListener("input", () => { state.context = contextEl.value; });
      constraintsEl.addEventListener("input", () => { state.constraints = constraintsEl.value; });
      examplesEl.addEventListener("input", () => { state.examples = examplesEl.value; });
      customFormatEl.addEventListener("input", () => { state.customFormat = customFormatEl.value; });

      const build = () => {
        if (!state.task.trim()) { toast("מלאו קודם את שדה ׳משימה׳", "bad"); return; }
        const text = buildPromptText(state);
        outBox.textContent = text;
        const words = text.trim().split(/\s+/).length;
        counter.textContent = `${words} מילים · ~${estimateTokens(text)} טוקנים (הערכה גסה; עברית ׳עולה׳ יותר טוקנים מאנגלית)`;
      };

      const clear = () => {
        state.role = state.task = state.context = state.customFormat = state.constraints = state.examples = "";
        state.tones.clear();
        state.format = "פסקה";
        roleEl.value = taskEl.value = contextEl.value = customFormatEl.value = constraintsEl.value = examplesEl.value = "";
        toneChips.forEach((c) => c.setAttribute("aria-pressed", "false"));
        formatChips.forEach((c) => c.setAttribute("aria-pressed", String(c.textContent === "פסקה")));
        outBox.textContent = placeholderText;
        counter.textContent = "";
      };

      root.append(
        h("div", { class: "panel" },
          h("h3", { text: "התחלה מהירה" }),
          h("p", { class: "hint", text: "לחיצה על תבנית ממלאת את השדות. אחר כך משנים כל שדה שרוצים." }),
          row(...templateChips)),
        h("div", { class: "panel" },
          h("h3", { text: "השדות" }),
          field("1. תפקיד ופרסונה — מי המודל ומה הניסיון שלו", roleEl),
          field("2. משימה — מה המודל צריך לעשות (חובה)", taskEl),
          field("3. הקשר ורקע — רשות", contextEl),
          h("div", { class: "field-label", text: "4. פורמט הפלט — בחירה אחת, או פורמט משלכם" }),
          row(...formatChips),
          customFormatEl,
          h("div", { class: "field-label", text: "5. טון — אפשר לבחור כמה" }),
          row(...toneChips),
          field("6. אילוצים וכללים — ממה להימנע", constraintsEl),
          field("7. דוגמאות — רשות", examplesEl),
          row(button("בנה פרומפט", build), button("נקה הכול", clear, "ghost"))),
        h("div", { class: "panel" },
          h("h3", { text: "הפרומפט שלכם" }),
          outBox,
          counter,
          row(copyBtn(() => (outBox.textContent === placeholderText ? "" : outBox.textContent)))),
        h("details", { class: "panel" },
          h("summary", { style: "cursor:pointer;font-weight:600" }, "למה זה עובד"),
          h("div", { style: "margin-top:12px" },
            h("p", { html: "<strong>תפקיד, משימה, פורמט ואילוצים.</strong> הוספה של תפקיד ופורמט לבקשה בסיסית משפרת את התשובה בלי לשנות את המודל." }),
            h("p", { html: "<strong>הקשר — רק מה שייחודי למקרה שלכם.</strong> אם המודל כבר יודע את זה, זה רק מבזבז טוקנים." }),
            h("p", { html: "<strong>דוגמה אחת או שתיים קובעות דפוס.</strong> במיוחד בכתיבה, שם קשה לתאר טון במילים." }))),
        h("div", { class: "note", text: "כל מה שאתם כותבים נשאר בדפדפן ואינו נשלח לשום מקום. הפרומפט מוכן להעתקה לכל מודל." }),
      );
    },
  },
];
