// עזרי DOM קטנים — בלי תלויות

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat(9)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export const $ = (sel, root = document) => root.querySelector(sel);

export function toast(msg, kind = "ok") {
  let box = $("#toast");
  if (!box) {
    box = h("div", { id: "toast", class: "toast", role: "status", "aria-live": "polite" });
    document.body.append(box);
  }
  box.textContent = msg;
  box.dataset.kind = kind;
  box.classList.add("show");
  clearTimeout(box._t);
  box._t = setTimeout(() => box.classList.remove("show"), 2600);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast("הועתק ללוח");
  } catch {
    const ta = h("textarea", { class: "sr-only" });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    toast("הועתק ללוח");
  }
}

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export function downloadText(filename, text, type = "text/plain;charset=utf-8") {
  downloadBlob(filename, new Blob([text], { type }));
}

/* ---------- רכיבי ממשק ---------- */
export function field(labelText, input, hint) {
  return h("label", { class: "field" },
    h("span", { class: "field-label", text: labelText }),
    input,
    hint ? h("span", { class: "hint", text: hint }) : null,
  );
}

export function textarea(opts = {}) {
  return h("textarea", {
    class: "input area",
    rows: opts.rows || 8,
    placeholder: opts.placeholder || "",
    dir: opts.dir || "auto",
    spellcheck: opts.spellcheck === undefined ? "false" : String(opts.spellcheck),
  });
}

export function input(opts = {}) {
  return h("input", {
    class: "input",
    type: opts.type || "text",
    value: opts.value ?? "",
    placeholder: opts.placeholder || "",
    min: opts.min,
    max: opts.max,
    step: opts.step,
    dir: opts.dir || "auto",
    inputmode: opts.inputmode,
  });
}

export function button(text, onClick, kind = "primary") {
  return h("button", { class: `btn ${kind}`, type: "button", onclick: onClick }, text);
}

export function select(options, value, onChange) {
  const sel = h("select", { class: "input select", onchange: (e) => onChange?.(e.target.value) });
  for (const [val, label] of options) {
    const opt = h("option", { value: val }, label);
    if (String(val) === String(value)) opt.selected = true;
    sel.append(opt);
  }
  return sel;
}

export function row(...kids) {
  return h("div", { class: "row" }, ...kids);
}
export function grid(...kids) {
  return h("div", { class: "grid2" }, ...kids);
}
export function out(value = "", opts = {}) {
  return h("div", { class: `out ${opts.class || ""}` }, value);
}
export function outLine(label, value) {
  return h("div", { class: "outline" },
    h("span", { class: "outline-label", text: label }),
    h("span", { class: "outline-value", text: String(value) }),
  );
}

export function copyBtn(getText) {
  return button("העתקה", async () => copyText(await getText()), "ghost");
}
export function downloadBtn(getText, filename, type) {
  return button("הורדה", async () => downloadText(filename, await getText(), type), "ghost");
}

export function debounce(fn, ms = 200) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
