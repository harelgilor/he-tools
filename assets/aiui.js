import { h, input, textarea, button, field, row, grid, out, select, toast, copyBtn } from "../assets/core.js";
import { PROVIDERS, GEMINI_MODELS, loadSettings, saveSettings, chromeAvailability, defaultModel, runPrompt } from "../assets/ai.js";

/** פאנל הגדרות AI — משותף לכל כלי ה-AI */
export function aiSettingsPanel() {
  const s = loadSettings();
  const provider = select(PROVIDERS.map((p) => [p.id, p.label]), s.provider, () => update());
  const key = input({ type: "password", placeholder: "מפתח API (נשמר רק בדפדפן שלכם)", value: s.key });
  const model = input({ placeholder: "מודל (לא חובה)", value: s.model });
  const status = h("div", { class: "note" });
  const keyRow = h("div");
  const modelRow = h("div");

  function update() {
    const p = provider.value;
    const needsKey = p === "gemini" || p === "openai";
    keyRow.replaceChildren(...(needsKey ? [field("מפתח API", key, p === "gemini" ? "מפתח חינמי מ-Google AI Studio (aistudio.google.com/apikey). נשמר רק בדפדפן שלכם." : "נשמר רק בדפדפן שלכם.")] : []));
    if (p === "gemini") {
      const sel = select(GEMINI_MODELS.map((m) => [m.id, m.label]), model.value || defaultModel("gemini"), () => {
        model.value = sel.value;
        saveSettings({ provider: p, key: key.value.trim(), model: model.value.trim() });
      });
      modelRow.replaceChildren(field("מודל", sel, "helium ו-hydrogen כלולים במסלול החינמי; neon ו-carbon בתשלום בלבד."));
    } else if (p === "openai") {
      modelRow.replaceChildren(field("מודל", model, `ברירת מחדל: ${defaultModel(p)}`));
    } else {
      modelRow.replaceChildren();
    }
    saveSettings({ provider: p, key: key.value.trim(), model: model.value.trim() });
    if (p === "chrome") checkChrome();
    else status.textContent = "";
  }

  async function checkChrome() {
    status.textContent = "בודק את המודל המובנה…";
    const a = await chromeAvailability();
    const map = { available: "זמין ומוכן", downloadable: "ניתן להורדה — יורד בשימוש הראשון (כ-4GB)", downloading: "בהורדה כרגע", unavailable: "לא זמין במחשב הזה", unsupported: "הדפדפן לא תומך", error: "שגיאה בבדיקה" };
    status.textContent = `המודל המובנה: ${map[a] || a}`;
  }

  key.addEventListener("input", () => saveSettings({ provider: provider.value, key: key.value.trim(), model: model.value.trim() }));
  model.addEventListener("input", () => saveSettings({ provider: provider.value, key: key.value.trim(), model: model.value.trim() }));

  const panel = h("details", { class: "panel" },
    h("summary", { style: "cursor:pointer;font-weight:600" }, "הגדרות AI (ספק ומפתח)"),
    h("div", { style: "margin-top:14px" }, field("ספק", provider), keyRow, modelRow, status,
      row(button("בדיקת חיבור", async () => {
        try {
          status.textContent = "שולח בקשה קצרה…";
          const t = await runPrompt({ prompt: "כתוב את המילה: שלום" });
          status.textContent = "החיבור עובד. תשובה: " + t.slice(0, 80);
        } catch (e) { status.textContent = e.message; }
      }), button("שמירה", () => { saveSettings({ provider: provider.value, key: key.value.trim(), model: model.value.trim() }); toast("נשמר בדפדפן"); }, "ghost")),
      h("div", { class: "note", text: "המפתח נשמר רק בדפדפן שלכם (localStorage). הוא לא נכתב לקוד, לא נשלח אלינו ולא נכנס למאגר הציבורי." })));
  update();
  return panel;
}

/**
 * כלי AI גנרי: כותרת, הוראה למערכת, שדה קלט, כפתור, פלט.
 */
export function aiTool({ system, placeholder, inputLabel = "הטקסט", rows = 8, extraControls = null, buildPrompt }) {
  return (root) => {
    const ta = textarea({ rows, placeholder });
    const res = out("", { class: "" });
    const status = h("div", { class: "note" });
    const controls = extraControls ? extraControls() : null;
    const runBtn = button("הפעלה", async () => {
      if (!ta.value.trim()) return toast("צריך טקסט קודם", "bad");
      runBtn.disabled = true;
      status.textContent = "עובד…";
      res.textContent = "";
      try {
        const prompt = buildPrompt ? buildPrompt(ta.value, controls) : ta.value;
        const text = await runPrompt({ system, prompt });
        res.textContent = text.trim();
        status.textContent = "";
      } catch (e) {
        status.textContent = e.message;
      } finally {
        runBtn.disabled = false;
      }
    });
    root.append(aiSettingsPanel(),
      h("div", { class: "panel" }, field(inputLabel, ta), controls ? controls.element : null, row(runBtn), status),
      h("div", { class: "panel" }, h("h3", { text: "התוצאה" }), res, row(copyBtn(() => res.textContent))),
      h("div", { class: "note", text: "הכלי שולח את הטקסט שלכם לספק ה-AI שבחרתם בהגדרות. בלי ספק מוגדר — לא נשלח שום דבר." }));
  };
}
