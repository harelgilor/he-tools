import { h, $ } from "./core.js";
import { tools as textTools } from "../tools/text.js";
import { tools as devTools } from "../tools/dev.js";
import { tools as calcTools } from "../tools/calc.js";
import { tools as imageTools } from "../tools/image.js";
import { tools as hebrewTools } from "../tools/hebrew.js";
import { tools as pdfTools } from "../tools/pdf.js";
import { tools as moreTools } from "../tools/more.js";
import { tools as extra2Tools } from "../tools/extra2.js";
import { tools as extra3Tools } from "../tools/extra3.js";
import { tools as aiTools } from "../tools/ai.js";
import { tools as ai2Tools } from "../tools/ai2.js";
import { tools as promptBuilderTools } from "../tools/promptbuilder.js";
import { tools as mediaTools } from "../tools/media.js";
import { tools as videoTools } from "../tools/video.js";
import { tools as video2Tools } from "../tools/video2.js";
import { tools as video3Tools } from "../tools/video3.js";
import { tools as video4Tools } from "../tools/video4.js";
import { tools as pdf2Tools } from "../tools/pdf2.js";
import { tools as image2Tools } from "../tools/image2.js";
import { tools as image3Tools } from "../tools/image3.js";
import { tools as video5Tools } from "../tools/video5.js";
import { tools as pdf3Tools } from "../tools/pdf3.js";
import { tools as image4Tools } from "../tools/image4.js";
import { tools as sheetsTools } from "../tools/sheets.js";
import { tools as ocr2Tools } from "../tools/ocr2.js";

const CATEGORIES = [
  { id: "text", label: "טקסט", icon: "✎", blurb: "ניקוי, ספירה, השוואה ועיצוב טקסט" },
  { id: "hebrew", label: "עברית", icon: "א", blurb: "פריסת מקלדת שגויה, תאריך עברי" },
  { id: "ai", label: "AI", icon: "✦", blurb: "סיכום, שכתוב, הגהה ותרגום — עם הספק שתבחרו" },
  { id: "dev", label: "מפתחים", icon: "{ }", blurb: "JSON, Base64, Hash, צבעים וסיסמאות" },
  { id: "calc", label: "מחשבונים והמרות", icon: "◧", blurb: "מע״מ, הלוואות, יחידות ותאריכים" },
  { id: "pdf", label: "PDF", icon: "▤", blurb: "מיזוג, פיצול, סיבוב וסימן מים — בלי העלאה לשרת" },
  { id: "media", label: "מדיה", icon: "⏺", blurb: "OCR, הקלטת מסך, מצלמה וקול" },
  { id: "image", label: "תמונות", icon: "▣", blurb: "שינוי גודל, כיווץ ו-Base64 — בדפדפן בלבד" },
  { id: "sheets", label: "גיליונות", icon: "▦", blurb: "CSV ↔ Excel, מיזוג ופיצול קבצים" },
];

const ALL = [...textTools, ...hebrewTools, ...devTools, ...calcTools, ...pdfTools, ...imageTools, ...moreTools, ...extra2Tools, ...extra3Tools, ...aiTools, ...ai2Tools, ...promptBuilderTools, ...mediaTools, ...videoTools, ...video2Tools, ...video3Tools, ...video4Tools, ...pdf2Tools, ...image2Tools, ...image3Tools, ...video5Tools, ...pdf3Tools, ...image4Tools, ...sheetsTools, ...ocr2Tools];
const BY_ID = new Map(ALL.map((t) => [t.id, t]));
const catOf = (id) => CATEGORIES.find((c) => c.id === id) || { id, label: id, icon: "•", blurb: "" };

const state = { q: "", cat: "all" };

function header() {
  const input = h("input", {
    type: "search",
    placeholder: "חיפוש כלי… (למשל: מע״מ, JSON, השוואה)",
    "aria-label": "חיפוש כלים",
    oninput: (e) => {
      state.q = e.target.value.trim();
      if (location.hash && location.hash !== "#/") location.hash = "#/";
      else renderHome();
    },
  });
  return h("header", { class: "site" },
    h("div", { class: "wrap bar" },
      h("a", { class: "brand", href: "#/" }, h("span", { class: "dot", text: "א" }), h("span", { class: "name", text: "כלים בעברית" })),
      h("div", { class: "search" }, input),
      h("span", { class: "count-pill", text: `${ALL.length} כלים` }),
    ));
}

function footer() {
  return h("footer", { class: "site" },
    h("div", { class: "wrap" },
      h("div", { class: "row" },
        h("span", { text: "כלים בעברית — הקבצים שלכם לא נשלחים לשום מקום; כלי AI שולחים טקסט לספק שתבחרו." }),
        h("span", { text: "קוד פתוח · רישיון MIT" }),
      )));
}

function matches(t) {
  if (state.cat !== "all" && t.cat !== state.cat) return false;
  if (!state.q) return true;
  const q = state.q.toLowerCase();
  return (t.name + " " + t.desc + " " + (t.tags || []).join(" ")).toLowerCase().includes(q);
}

function card(t) {
  return h("a", { class: "card", href: `#/t/${t.id}` },
    h("h3", { text: t.name }),
    h("p", { text: t.desc }));
}

function renderHome() {
  const main = $("#app");
  const results = ALL.filter(matches);
  const chips = h("div", { class: "chips" },
    chipBtn("all", "הכול"),
    ...CATEGORIES.map((c) => chipBtn(c.id, `${c.icon} ${c.label}`)),
  );
  const sections = [];
  for (const cat of CATEGORIES) {
    const items = results.filter((t) => t.cat === cat.id);
    if (!items.length) continue;
    sections.push(h("section", { class: "cat" },
      h("h2", {}, `${cat.icon} ${cat.label}`, h("span", { class: "n", text: `${items.length} כלים · ${cat.blurb}` })),
      h("div", { class: "cards" }, ...items.map(card))));
  }
  main.replaceChildren(
    h("div", { class: "wrap" },
      h("div", { class: "hero" },
        h("h1", { text: "כלים שימושיים בעברית, ישר בדפדפן — בלי הרשמה" }),
        h("p", { text: "אוסף כלים לעבודה יומיומית — טקסט, מפתחים, מחשבונים, תמונות, PDF ווידאו. קבצים שאתם בוחרים (תמונות, PDF, וידאו ואודיו) לא נשלחים לשום מקום: הם מעובדים בדפדפן שלכם." }),
        h("p", { class: "hint", text: "כלי ה-AI שולחים את הטקסט שתקלידו לספק שתבחרו בהגדרות (Gemini או OpenAI), ורק אם הזנתם מפתח משלכם. עם המודל המובנה של כרום — הכול נשאר במחשב." }),
        chips,
      ),
      ...(results.length ? sections : [h("div", { class: "empty", text: "לא נמצאו כלים מתאימים. נסו מילה אחרת." })]),
    ));
  document.title = "כלים בעברית — כלים חינמיים בדפדפן";
  window.scrollTo({ top: 0 });
}

function chipBtn(id, label) {
  return h("button", {
    class: "chip",
    "aria-pressed": String(state.cat === id),
    onclick: () => { state.cat = id; renderHome(); },
  }, label);
}

function renderTool(id) {
  const tool = BY_ID.get(id);
  const main = $("#app");
  if (!tool) { location.hash = "#/"; return; }
  const cat = catOf(tool.cat);
  const body = h("div");
  main.replaceChildren(
    h("div", { class: "wrap" },
      h("nav", { class: "crumbs" }, h("a", { href: "#/", text: "כל הכלים" }), " / ", h("a", { href: "#/", text: cat.label }), " / ", h("span", { text: tool.name })),
      h("div", { class: "tool-head" }, h("h1", { text: tool.name }), h("p", { text: tool.desc })),
      body,
      h("section", { class: "cat" },
        h("h2", {}, `כלים נוספים: ${cat.label}`),
        h("div", { class: "cards" }, ...ALL.filter((t) => t.cat === tool.cat && t.id !== tool.id).slice(0, 6).map(card))),
    ));
  try {
    tool.mount(body);
  } catch (e) {
    body.append(h("div", { class: "panel out bad", text: "שגיאה בטעינת הכלי: " + e.message }));
  }
  document.title = `${tool.name} · כלים בעברית`;
  window.scrollTo({ top: 0 });
}

function route() {
  const hash = location.hash || "#/";
  const m = hash.match(/^#\/t\/(.+)$/);
  if (m) renderTool(decodeURIComponent(m[1]));
  else renderHome();
}

document.body.prepend(header());
const app = h("main", { id: "app" });
document.body.append(app, footer());
window.addEventListener("hashchange", route);
route();
