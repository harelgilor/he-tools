// בניית קובץ HTML אחד עצמאי (standalone.html) לשימוש בלי שרת ובלי אינטרנט.
// לא חבילה חיצונית: ממיר את מודולי ה-ES לרישום מודולים קטן ומאחד הכול לקובץ אחד.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const ENTRY = "assets/app.js";

const modules = new Map();
const order = [];

function resolveId(fromFile, spec) {
  const dir = path.posix.dirname(fromFile);
  return path.posix.normalize(path.posix.join(dir, spec));
}

function transform(id) {
  if (modules.has(id)) return;
  modules.set(id, null); // סימון בטיפול, מונע לולאה
  let src = fs.readFileSync(path.join(ROOT, id), "utf8");
  const deps = [];

  src = src.replace(/^import\s+\*\s+as\s+(\w+)\s+from\s+["']([^"']+)["'];?$/gm, (_, name, spec) => {
    const dep = resolveId(id, spec);
    deps.push(dep);
    return `const ${name} = __req(${JSON.stringify(dep)});`;
  });
  src = src.replace(/^import\s+\{([^}]+)\}\s+from\s+["']([^"']+)["'];?$/gm, (_, names, spec) => {
    const dep = resolveId(id, spec);
    deps.push(dep);
    const list = names.split(",").map((n) => n.trim()).filter(Boolean)
      .map((n) => n.replace(/\s+as\s+/, ": ")).join(", ");
    return `const { ${list} } = __req(${JSON.stringify(dep)});`;
  });

  const exported = [];
  src = src.replace(/^export\s+(const|let|function|async function|class)\s+([A-Za-z_$][\w$]*)/gm, (_, kind, name) => {
    exported.push(name);
    return `${kind} ${name}`;
  });
  if (/^export\s+/m.test(src)) {
    throw new Error(`ייצוא לא נתמך בקובץ ${id}: ${src.match(/^export\s+.*/m)[0]}`);
  }

  const body = `${src}\nObject.assign(__exp, { ${exported.join(", ")} });`;
  modules.set(id, body);
  order.push(id);
  deps.forEach(transform);
}

transform(ENTRY);

const runtime = `
const __mods = Object.create(null);
function __req(id) {
  const m = __mods[id];
  if (!m) throw new Error("מודול חסר: " + id);
  if (!m.loaded) { m.loaded = true; m.fn(m.exports, __req); }
  return m.exports;
}
${order.map((id) => `__mods[${JSON.stringify(id)}] = { exports: {}, loaded: false, fn: function (__exp, __req) {\n${modules.get(id)}\n} };`).join("\n")}
__req(${JSON.stringify(ENTRY)});
`;

let html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
// ספריות צד-שלישי (UMD) נטענות בדפדפן כדיסקריפטים; בקובץ העצמאי מטמיעים אותן מראש
const vendorDir = path.join(ROOT, "vendor");
const vendor = fs.existsSync(vendorDir)
  ? fs.readdirSync(vendorDir).filter((f) => f.endsWith(".js")).sort()
      .map((f) => fs.readFileSync(path.join(vendorDir, f), "utf8"))
      .join("\n")
  : "";
if (vendor.includes("</script")) throw new Error("קובץ ספרייה מכיל תג סגירה של script — אי אפשר להטמיע אותו כך");

const css = fs.readFileSync(path.join(ROOT, "assets/style.css"), "utf8");
// שימוש בפונקציה ולא במחרוזת החלפה: מחרוזת החלפה מפרשת $& ודומיו ומשבשת קוד שמכיל אותם
html = html.replace('<link rel="stylesheet" href="assets/style.css">', () => `<style>\n${css}\n</style>`);
html = html.replace('<script type="module" src="assets/app.js"></script>', () => `${vendor ? `<script>\n${vendor}\n</script>\n` : ""}<script>\n${runtime}\n</script>`);
fs.writeFileSync(path.join(ROOT, "standalone.html"), html, "utf8");
console.log(`נבנה standalone.html — ${order.length} מודולים, ${(html.length / 1024).toFixed(0)} ק״ב`);
