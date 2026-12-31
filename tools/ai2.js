import { h, input, textarea, button, field, row, grid, out, outLine, select, toast, copyBtn, debounce } from "../assets/core.js";
import { aiTool, aiSettingsPanel } from "../assets/aiui.js";
import { estimateTokens, estimateCost, PRICING } from "../assets/logic/tokens.js";
import { formatNum } from "../assets/logic/calc.js";

function picker(options, label) {
  const sel = select(options, options[0][0], () => {});
  return { element: h("div", {}, field(label, sel)), value: () => sel.value };
}

export const tools = [
  {
    id: "ai-email",
    cat: "ai",
    name: "כתיבת מייל",
    desc: "כותב מייל מוכן מעברית: בקשה, עדכון, תשובה או תודה — לפי הקשר וטון שתבחרו.",
    tags: ["ai", "מייל", "אימייל", "ניסוח"],
    mount: aiTool({
      system: "אתה כותב מכתבים בעברית מקצועית. אתה כותב מיילים קצרים וברורים, בלי סופרלטיבים, עם פנייה מנומסת וסיום ברור. מחזיר רק את גוף המייל, בלי הסברים.",
      inputLabel: "על מה המייל? למי, ומה צריך שיקרה",
      placeholder: "למשל: לספק התאורה, לבקש דחייה של שבוע באספקה, טון ידידותי",
      buildPrompt: (text) => `כתוב מייל על הבסיס הבא. אם לא צוין אחרת — עברית, פנייה מנומסת, אורך של 3-5 משפטים.\n\n${text}`,
    }),
  },
  {
    id: "ai-paraphrase",
    cat: "ai",
    name: "ניסוח מחדש",
    desc: "אותו תוכן, מילים אחרות — עם בחירת אורך: קצר יותר, דומה או מפורט יותר.",
    tags: ["ai", "ניסוח", "paraphrase"],
    mount: aiTool({
      system: "אתה עורך לשוני עברי. אתה מנסח מחדש בלי לשנות את המשמעות, בלי להוסיף עובדות, ובלי קלישאות.",
      inputLabel: "הטקסט לניסוח",
      extraControls: () => picker([["קצר יותר", "קצר יותר"], ["דומה באורך", "דומה באורך"], ["מפורט יותר", "מפורט יותר"]], "אורך היעד"),
      buildPrompt: (text, c) => `נסח מחדש את הטקסט הבא (${c.value()}). החזר רק את הנוסח החדש.\n\n${text}`,
    }),
  },
  {
    id: "ai-blog-outline",
    cat: "ai",
    name: "מתווה לפוסט",
    desc: "בונה שלד לפוסט או מאמר: כותרת, פתיחה, סעיפים ונקודות לכל סעיף.",
    tags: ["ai", "מתווה", "בלוג", "outline"],
    mount: aiTool({
      system: "אתה עורך תוכן ישראלי. אתה בונה מתווים ברורים וקונקרטיים, בלי סעיפים גנריים.",
      inputLabel: "נושא הפוסט ולמי הוא מיועד",
      placeholder: "למשל: איך בוחרים מצלמה ראשונה — לקהל של הורים",
      buildPrompt: (text) => `בנה מתווה לפוסט על הבסיס הבא: כותרת מוצעת, 3-4 משפטי פתיחה, 4-6 סעיפים עם 2-3 נקודות בכל סעיף, וקריאה לפעולה בסוף.\n\n${text}`,
    }),
  },
  {
    id: "ai-product-desc",
    cat: "ai",
    name: "תיאור מוצר",
    desc: "הופך מפרט יבש לתיאור מוצר שמוכר — לחנות, לאתר או למודעה.",
    tags: ["ai", "מוצר", "חנות", "שיווק"],
    mount: aiTool({
      system: "אתה קופירייטר ישראלי. אתה כותב תיאורי מוצר קונקרטיים, בלי סופרלטיבים ריקים, ומדגיש תועלת ולא רק מפרט.",
      inputLabel: "פרטי המוצר",
      placeholder: "שם, מה הוא עושה, למי, מפרט עיקרי, מחיר אם רלוונטי",
      buildPrompt: (text) => `כתוב תיאור מוצר בעברית: משפט פתיחה אחד, 3-5 יתרונות כנקודות, ופסקה קצרה שמסבירה למי זה מתאים.\n\n${text}`,
    }),
  },
  {
    id: "ai-meeting-notes",
    cat: "ai",
    name: "סיכום פגישה",
    desc: "מדביקים תמלול או רשימות ומקבלים סיכום מסודר: החלטות, משימות ומי אחראי.",
    tags: ["ai", "פגישה", "סיכום", "משימות"],
    mount: aiTool({
      system: "אתה כותב פרוטוקולים בעברית. אתה מפריד בין עובדות להחלטות, לא ממציא משימות, ומסמן במפורש מה לא הוחלט.",
      inputLabel: "התמלול או הרשימות",
      rows: 12,
      buildPrompt: (text) => `סכם את הפגישה: (1) עיקרי הדברים ב-5 נקודות, (2) החלטות שהתקבלו, (3) משימות עם אחראי אם צוין, (4) מה נשאר פתוח.\n\n${text}`,
    }),
  },
  {
    id: "ai-cover-letter",
    cat: "ai",
    name: "מכתב מקדים",
    desc: "מכתב מקדים קצר וממוקד למשרה, על בסיס קורות חיים ותיאור התפקיד.",
    tags: ["ai", "קורות חיים", "משרה", "cover letter"],
    mount: aiTool({
      system: "אתה כותב מכתבים מקדימים בעברית. אתה קצר, קונקרטי, ומחבר ניסיון רלוונטי לדרישות התפקיד בלי להמציא ניסיון.",
      inputLabel: "התפקיד והניסיון הרלוונטי שלכם",
      rows: 10,
      buildPrompt: (text) => `כתוב מכתב מקדים של 150-200 מילים: פנייה, למה התפקיד מתאים לי, דוגמה אחת קונקרטית מהניסיון, וסיום עם בקשה לשיחה.\n\n${text}`,
    }),
  },
  {
    id: "ai-meta-desc",
    cat: "ai",
    name: "תיאור מטא ל-SEO",
    desc: "שלוש אפשרויות לתיאור מטא בעברית, עד 160 תווים, עם בדיקת אורך.",
    tags: ["ai", "seo", "מטא", "תיאור"],
    mount: aiTool({
      system: "אתה מומחה SEO בעברית. אתה כותב תיאורי מטא מדויקים, עם מילת מפתח טבעית, בלי הבטחות שווא.",
      inputLabel: "נושא העמוד ומילת המפתח",
      buildPrompt: (text) => `כתוב 3 תיאורי מטא בעברית, כל אחד עד 155 תווים. אחרי כל אחד — מספר התווים שלו. בלי מרכאות מסביב.\n\n${text}`,
    }),
  },
  {
    id: "ai-subject-lines",
    cat: "ai",
    name: "כותרות למייל",
    desc: "חמש אפשרויות לכותרת מייל, מאופציה עניינית ועד כזו שנפתחת.",
    tags: ["ai", "כותרת", "מייל", "subject"],
    mount: aiTool({
      system: "אתה כותב כותרות למיילים שיווקיים בעברית. אתה ספציפי, בלי קליקבייט שקרי, ובלי אימוג׳ים אלא אם התבקש.",
      inputLabel: "על מה המייל ולמי",
      buildPrompt: (text) => `הצע 5 כותרות למייל בעברית, בטונים שונים: ענייני, סקרן, תועלתי, קצר, אישי. שורה לכל כותרת, בלי הסברים.\n\n${text}`,
    }),
  },
  {
    id: "ai-code-explain",
    cat: "ai",
    name: "הסבר קוד",
    desc: "מדביקים קטע קוד ומקבלים הסבר בעברית: מה הוא עושה, ולמה הוא עלול להיכשל.",
    tags: ["ai", "קוד", "הסבר", "code"],
    mount: aiTool({
      system: "אתה מהנדס תוכנה שמסביר קוד בעברית, בפשטות. אתה מתאר מה הקוד עושה, מזהה סיכונים אמיתיים, ולא ממציא באגים.",
      inputLabel: "הקוד",
      rows: 12,
      buildPrompt: (text) => `הסבר את הקוד הבא: (1) מה הוא עושה בשורה אחת, (2) פירוט שלב-שלב, (3) מקרי קצה או סיכונים אם יש.\n\n${text}`,
    }),
  },
  {
    id: "ai-prompt-builder",
    cat: "ai",
    name: "בניית פרומפט",
    desc: "הופך בקשה קצרה לפרומפט מפורט ומדויק שאפשר להעביר לכל מודל.",
    tags: ["ai", "פרומפט", "prompt"],
    mount: aiTool({
      system: "אתה מהנדס פרומפטים. אתה הופך כוונה עמומה לפרומפט מדויק: תפקיד, משימה, מגבלות, פורמט פלט ודוגמה אם צריך.",
      inputLabel: "מה אתם רוצים שהמודל יעשה",
      buildPrompt: (text) => `כתוב פרומפט מוכן לשימוש שיגרום למודל לבצע את הבקשה הבאה בצורה הטובה ביותר. החזר רק את הפרומפט עצמו, בעברית.\n\n${text}`,
    }),
  },
  {
    id: "ai-token-counter",
    cat: "ai",
    name: "ספירת טוקנים",
    desc: "אומדן טוקנים לטקסט בעברית ובאנגלית, כדי לדעת מה זה יעלה לפני שמפעילים מודל.",
    tags: ["ai", "טוקנים", "עלות"],
    mount(root) {
      const ta = textarea({ rows: 8, placeholder: "הדביקו טקסט" });
      const res = h("div");
      const run = debounce(() => {
        const tokens = estimateTokens(ta.value);
        const rows = Object.entries(PRICING).map(([id, p]) => {
          const c = estimateCost({ inputTokens: tokens, outputTokens: Math.round(tokens * 0.5), model: id });
          return outLine(`${p.label}${p.free ? " (חינם במסלול החינמי)" : ""}`, p.free ? "0$" : `$${c.totalUsd.toFixed(5)}`);
        });
        res.replaceChildren(
          outLine("תווים", ta.value.length.toLocaleString("he-IL")),
          outLine("מילים", (ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0).toLocaleString("he-IL")),
          outLine("אומדן טוקנים", tokens.toLocaleString("he-IL")),
          h("h3", { text: "עלות משוערת (קלט + פלט בגודל חצי מהקלט)" }),
          ...rows,
        );
      }, 250);
      ta.addEventListener("input", run);
      root.append(h("div", { class: "panel" }, ta, res,
        h("div", { class: "note", text: "אומדן בלבד: עברית צורכת יותר טוקנים מאנגלית. המחירים לפי התיעוד הרשמי של גוגל, דצמבר 2026, למיליון טוקנים." })));
      run();
    },
  },
  {
    id: "ai-cost-calculator",
    cat: "ai",
    name: "מחשבון עלות AI",
    desc: "כמה יעלה קריאה למודל: מזינים טקסט או מספר טוקנים ומקבלים עלות בכל מודל.",
    tags: ["ai", "עלות", "תמחור", "טוקנים"],
    mount(root) {
      const ta = textarea({ rows: 6, placeholder: "הדביקו את הפרומפט (או השאירו ריק והזינו טוקנים ידנית)" });
      const inputTokens = input({ type: "number", placeholder: "טוקנים בקלט" });
      const outputTokens = input({ type: "number", placeholder: "טוקנים בפלט" });
      const res = h("div");
      const run = () => {
        const inTok = +inputTokens.value || estimateTokens(ta.value);
        const outTok = +outputTokens.value || Math.round(inTok * 0.5);
        res.replaceChildren(
          outLine("קלט (טוקנים)", inTok.toLocaleString("he-IL")),
          outLine("פלט (טוקנים)", outTok.toLocaleString("he-IL")),
          h("table", { class: "tbl" },
            h("tr", {}, h("th", { text: "מודל" }), h("th", { text: "קלט ל-1M" }), h("th", { text: "פלט ל-1M" }), h("th", { text: "עלות לקריאה" }), h("th", { text: "מסלול חינמי" })),
            ...Object.entries(PRICING).map(([id, p]) => {
              const c = estimateCost({ inputTokens: inTok, outputTokens: outTok, model: id });
              return h("tr", {},
                h("td", { text: p.label }),
                h("td", { class: "num", text: `$${p.in.toFixed(2)}` }),
                h("td", { class: "num", text: `$${p.out.toFixed(2)}` }),
                h("td", { class: "num", text: `$${c.totalUsd.toFixed(5)}` }),
                h("td", { text: p.free ? "כן" : "לא" }));
            })),
        );
      };
      ta.addEventListener("input", debounce(run, 250));
      [inputTokens, outputTokens].forEach((el) => el.addEventListener("input", run));
      root.append(h("div", { class: "panel" }, field("טקסט לבדיקה", ta), grid(field("טוקנים בקלט", inputTokens), field("טוקנים בפלט", outputTokens)), res,
        h("div", { class: "note", text: "הערכה לפי מחירי גוגל הרשמיים לדצמבר 2026. מסלול חינמי מוגבל במכסה יומית." })));
      run();
    },
  },
];
