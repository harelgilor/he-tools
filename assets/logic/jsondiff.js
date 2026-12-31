// השוואת שני אובייקטי JSON
export function diffJson(a, b, path = "", out = []) {
  const type = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
  const ta = type(a), tb = type(b);
  if (ta !== tb) {
    out.push({ path: path || "(root)", kind: "changed", from: a, to: b });
    return out;
  }
  if (ta === "array") {
    const len = Math.max(a.length, b.length);
    for (let i = 0; i < len; i++) {
      if (i >= a.length) out.push({ path: `${path}[${i}]`, kind: "added", to: b[i] });
      else if (i >= b.length) out.push({ path: `${path}[${i}]`, kind: "removed", from: a[i] });
      else diffJson(a[i], b[i], `${path}[${i}]`, out);
    }
    return out;
  }
  if (ta === "object") {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      const p = path ? `${path}.${k}` : k;
      if (!(k in a)) out.push({ path: p, kind: "added", to: b[k] });
      else if (!(k in b)) out.push({ path: p, kind: "removed", from: a[k] });
      else diffJson(a[k], b[k], p, out);
    }
    return out;
  }
  if (a !== b) out.push({ path: path || "(root)", kind: "changed", from: a, to: b });
  return out;
}

export function formatValue(v) {
  if (v === undefined) return "";
  if (typeof v === "string") return JSON.stringify(v);
  return JSON.stringify(v);
}
