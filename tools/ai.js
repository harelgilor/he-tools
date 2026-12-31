import { h, input, textarea, button, field, row, grid, out, select, toast, copyBtn, debounce } from "../assets/core.js";
import { aiTool, aiSettingsPanel } from "../assets/aiui.js";

function toneControls() {
  const sel = select([["רשמי וענייני", "רשמי"], ["ידידותי וקליל", "ידידותי"], ["קצר ולעניין", "קצר"], ["משכנע ושיווקי", "שיווקי"], ["אדיב ומנומס", "מנומס"]], "רשמי וענייני", () => {});
  const element = h("div", {}, field("טון מבוקש", sel));
  return { element, value: () => sel.value };
}

function platformControls() {
  const sel = select([["LinkedIn", "LinkedIn"], ["X (טוויטר)", "X"], ["Instagram", "Instagram"], ["Facebook", "Facebook"], ["ניוזלטר", "ניוזלטר"]], "LinkedIn", () => {});
  const element = h("div", {}, field("פלטפורמה", sel));
  return { element, value: () => sel.value };
}

export const tools = [
  {
    id: "ai-summarize",
    cat: "ai",
    name: "סיכום טקסט",
    desc: "מדביקים מאמר או מסמך ומקבלים סיכום בנקודות, בעברית.",
    tags: ["ai", "סיכום", "תקציר"],
    mount: aiTool({
      system: "אתה עורך לשוני ישראלי. תסכם בעברית תקנית, בקצרה ובלי להוסיף מידע שלא הופיע בטקסט. אם הטקסט לא בעברית — תסכם בעברית.",
      inputLabel: "הטקסט לסיכום",
      placeholder: "הדביקו כאן את הטקסט",
      buildPrompt: (text) => `סכם את הטקסט הבא ב-5 נקודות קצרות, ואחר כך משפט אחד של שורה תחתונה:\n\n${text}`,
    }),
  },
  {
    id: "ai-tone",
    cat: "ai",
    name: "שכתוב בטון אחר",
    desc: "לוקח הודעה ומנסח אותה מחדש בטון שתבחרו — רשמי, ידידותי, קצר או שיווקי.",
    tags: ["ai", "טון", "ניסוח", "שכתוב"],
    mount: aiTool({
      system: "אתה כותב עברית מקצועי. אתה שומר על המשמעות המקורית, לא ממציא עובדות, ומחזיר רק את הנוסח החדש.",
      inputLabel: "ההודעה המקורית",
      placeholder: "הדביקו את ההודעה",
      extraControls: toneControls,
      buildPrompt: (text, controls) => `נסח מחדש את ההודעה הבאה בטון: ${controls.value()}. החזר רק את הנוסח החדש.\n\n${text}`,
    }),
  },
  {
    id: "ai-fix-grammar",
    cat: "ai",
    name: "תיקון דקדוק ולשון",
    desc: "מתקן שגיאות כתיב, דקדוק ופיסוק בעברית, ומסביר בקצרה מה תוקן.",
    tags: ["ai", "דקדוק", "כתיב", "עריכה"],
    mount: aiTool({
      system: "אתה מגיה עברית. תקן שגיאות כתיב, דקדוק ופיסוק בלי לשנות את הסגנון או המשמעות. אם אין שגיאות — אמור זאת.",
      inputLabel: "הטקסט להגהה",
      placeholder: "הדביקו טקסט לבדיקה",
      buildPrompt: (text) => `הגה את הטקסט הבא. החזר קודם את הנוסח המתוקן, ואחר כך שורה של "מה תוקן:" עם פירוט קצר.\n\n${text}`,
    }),
  },
  {
    id: "ai-social-post",
    cat: "ai",
    name: "פוסט לרשתות",
    desc: "הופך רעיון או טקסט לפוסט מוכן לרשת שתבחרו, בעברית ובאורך המתאים.",
    tags: ["ai", "פוסט", "רשתות", "שיווק"],
    mount: aiTool({
      system: "אתה כותב תוכן ישראלי. אתה כותב בעברית טבעית, בלי קלישאות שיווקיות, ובלי האשטגים מיותרים.",
      inputLabel: "הרעיון או הטקסט",
      placeholder: "על מה הפוסט?",
      extraControls: platformControls,
      buildPrompt: (text, controls) => `כתוב פוסט ל${controls.value()} על הבסיס הבא. התאם אורך וסגנון לפלטפורמה, בלי האשטגים אלא אם זה מתאים לפלטפורמה.\n\n${text}`,
    }),
  },
  {
    id: "ai-translate",
    cat: "ai",
    name: "תרגום בדפדפן",
    desc: "תרגום עברית↔אנגלית שרץ מקומית בכרום, בלי מפתח API ובלי לשלוח את הטקסט לשום שרת.",
    tags: ["תרגום", "translate", "עברית", "אנגלית"],
    mount(root) {
      const dir = select([["he-en", "עברית → אנגלית"], ["en-he", "אנגלית → עברית"]], "he-en", () => {});
      const ta = textarea({ rows: 8, placeholder: "הטקסט לתרגום" });
      const res = out("");
      const status = h("div", { class: "note" });
      const supported = typeof Translator !== "undefined";
      const run = async () => {
        if (!supported) { status.textContent = "הדפדפן הזה לא תומך בתרגום מקומי (צריך כרום שולחני מגרסה 138 ומעלה)."; return; }
        const [sourceLanguage, targetLanguage] = dir.value.split("-");
        try {
          status.textContent = "בודק זמינות…";
          const availability = await Translator.availability({ sourceLanguage, targetLanguage });
          if (availability === "unavailable") { status.textContent = "זוג השפות הזה לא נתמך במחשב הזה."; return; }
          status.textContent = availability === "available" ? "מתרגם…" : "מוריד את מודל השפה בפעם הראשונה…";
          const translator = await Translator.create({
            sourceLanguage,
            targetLanguage,
            monitor(m) { m.addEventListener("downloadprogress", (e) => { status.textContent = `מוריד מודל… ${Math.round(e.loaded * 100)}%`; }); },
          });
          res.textContent = await translator.translate(ta.value);
          status.textContent = "בוצע. התרגום רץ במחשב שלכם בלבד.";
        } catch (e) { status.textContent = "שגיאה: " + e.message; }
      };
      ta.addEventListener("input", debounce(() => { if (ta.value.trim().length > 2) run(); }, 800));
      root.append(
        h("div", { class: "panel" }, field("כיוון", dir), ta, row(button("תרגום", run)), status),
        h("div", { class: "panel" }, h("h3", { text: "התרגום" }), res, row(copyBtn(() => res.textContent))),
        h("div", { class: "note", text: supported ? "התרגום משתמש במודל השפה המובנה של כרום. הטקסט לא נשלח לשום מקום." : "בדפדפן הזה אין תרגום מקומי. אפשר להשתמש בכלי ה-AI האחרים עם ספק מוגדר." }),
      );
    },
  },
];
