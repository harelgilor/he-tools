// שכבת ספקי AI. המפתח נשמר רק ב-localStorage של הדפדפן — אף פעם לא בקוד ולא במאגר.
const STORAGE_KEY = "he-tools.ai.settings.v1";

export const PROVIDERS = [
  { id: "none", label: "בלי AI (כבוי)" },
  { id: "chrome", label: "המודל המובנה של כרום (בלי מפתח)" },
  { id: "gemini", label: "Google Gemini (מפתח אישי)" },
  { id: "openai", label: "OpenAI (מפתח אישי)" },
];

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { provider: "none", key: "", model: "" };
    const s = JSON.parse(raw);
    return { provider: s.provider || "none", key: s.key || "", model: s.model || "" };
  } catch {
    return { provider: "none", key: "", model: "" };
  }
}

export function saveSettings(settings) {
  const clean = { provider: settings.provider || "none", key: settings.key || "", model: settings.model || "" };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  return clean;
}

export function clearKey() {
  const s = loadSettings();
  saveSettings({ ...s, key: "" });
}

export async function chromeAvailability() {
  if (typeof LanguageModel === "undefined") return "unsupported";
  try { return await LanguageModel.availability(); } catch { return "error"; }
}

export function defaultModel(provider) {
  if (provider === "gemini") return "gemini-2.0-flash";
  if (provider === "openai") return "gpt-4o-mini";
  return "";
}

/**
 * מריץ בקשה ומחזיר טקסט. זורק שגיאה בעברית עם הסבר כשמשהו חסר.
 */
export async function runPrompt({ system = "", prompt = "", onToken = null } = {}) {
  const s = loadSettings();
  if (s.provider === "none") throw new Error("לא נבחר ספק AI. פתחו את ההגדרות ובחרו ספק.");
  if (s.provider === "chrome") return runChrome({ system, prompt, onToken });
  if (s.provider === "gemini" || s.provider === "openai") {
    if (!s.key) throw new Error("חסר מפתח API. אפשר להוסיף אותו בהגדרות — הוא נשמר רק בדפדפן שלכם.");
    if (s.provider === "gemini") return runGemini({ system, prompt, key: s.key, model: s.model || defaultModel("gemini") });
    return runOpenAI({ system, prompt, key: s.key, model: s.model || defaultModel("openai") });
  }
  throw new Error("ספק לא מוכר");
}

async function runChrome({ system, prompt, onToken }) {
  const availability = await chromeAvailability();
  if (availability !== "available" && availability !== "downloadable" && availability !== "downloading") {
    throw new Error(`המודל המובנה של כרום לא זמין במחשב הזה (מצב: ${availability}). צריך כרום שולחני עם GPU מתאים, 16GB RAM ו-22GB פנויים.`);
  }
  const session = await LanguageModel.create({
    initialPrompts: system ? [{ role: "system", content: system }] : [],
    expectedInputs: [{ type: "text", languages: ["he"] }],
    expectedOutputs: [{ type: "text", languages: ["he"] }],
    monitor(m) {
      m.addEventListener("downloadprogress", (e) => {
        if (onToken) onToken({ status: `מוריד את המודל… ${Math.round(e.loaded * 100)}%` });
      });
    },
  });
  const out = await session.prompt(prompt);
  if (onToken) onToken({ status: "" });
  return out;
}

async function runGemini({ system, prompt, key, model }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const body = {
    contents: [{ role: "user", parts: [{ text: system ? `${system}\n\n${prompt}` : prompt }] }],
    generationConfig: { temperature: 0.7, maxOutputTokens: 1024 },
  };
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(describeError(res.status, data?.error?.message));
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
  if (!text) throw new Error("המודל החזיר תשובה ריקה. נסו שוב או נסחו את הבקשה אחרת.");
  return text;
}

async function runOpenAI({ system, prompt, key, model }) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [...(system ? [{ role: "system", content: system }] : []), { role: "user", content: prompt }],
      temperature: 0.7,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(describeError(res.status, data?.error?.message));
  const text = data?.choices?.[0]?.message?.content || "";
  if (!text) throw new Error("המודל החזיר תשובה ריקה.");
  return text;
}

function describeError(status, message) {
  if (status === 401 || status === 403) return "המפתח לא תקין או שאין לו הרשאה. בדקו אותו בהגדרות.";
  if (status === 429) return "חריגה ממכסת השימוש של המפתח. נסו שוב מאוחר יותר או בדקו את המכסה בחשבון.";
  return `שגיאה מהשירות (${status})${message ? ": " + message : ""}`;
}
