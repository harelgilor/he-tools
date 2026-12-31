import { h, input, button, field, row, grid, select, toast, downloadBlob } from "../assets/core.js";
import { videoTool, getFFmpeg } from "./video.js";

const ext = (name) => (name.match(/\.([a-z0-9]+)$/i) || [, "bin"])[1].toLowerCase();
const kb = (n) => `${(n / 1024).toFixed(0)} ק״ב`;

/* ================= כתוביות ================= */

// "00:01:02,500" או "01:02.500" או "62.5" → שניות
export function toSeconds(ts) {
  const t = String(ts).trim().replace(",", ".");
  const parts = t.split(":").map((x) => Number(x));
  if (parts.some((n) => !isFinite(n))) return NaN;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0];
}

const stripTags = (s) =>
  String(s)
    .replace(/<[^>]+>/g, "")
    .replace(/\{\\[^}]*\}/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();

// קורא SRT או VTT ומחזיר [{start, end, text}]
export function parseSubtitles(text) {
  const norm = String(text).replace(/\r\n?/g, "\n").replace(/^\uFEFF/, "");
  const cues = [];
  for (const block of norm.split(/\n{2,}/)) {
    const lines = block.split("\n").filter((l) => l.trim() !== "");
    if (!lines.length) continue;
    if (/^WEBVTT/i.test(lines[0])) continue;
    let i = 0;
    if (!lines[0].includes("-->")) i = 1;
    const timeLine = lines[i];
    if (!timeLine || !timeLine.includes("-->")) continue;
    const m = timeLine.match(/(\d{1,3}:\d{2}:\d{2}[.,]\d{1,3}|\d{1,3}:\d{2}[.,]\d{1,3})\s*-->\s*(\d{1,3}:\d{2}:\d{2}[.,]\d{1,3}|\d{1,3}:\d{2}[.,]\d{1,3})/);
    if (!m) continue;
    const start = toSeconds(m[1]);
    const end = toSeconds(m[2]);
    if (!isFinite(start) || !isFinite(end) || end <= start) continue;
    const body = lines.slice(i + 1).map(stripTags).filter(Boolean);
    if (!body.length) continue;
    cues.push({ start, end, text: body.join("\n") });
  }
  return cues.sort((a, b) => a.start - b.start);
}

// פיצול שורה לרוחב מקסימלי, לפי מדידת טקסט על הקנבס
export function wrapLines(measure, text, maxWidth) {
  const out = [];
  for (const raw of String(text).split("\n")) {
    const words = raw.trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = line + " " + words[i];
      if (measure(test) <= maxWidth) line = test;
      else { out.push(line); line = words[i]; }
    }
    out.push(line);
  }
  return out;
}

// בונה מסגרת overlay לכל כתובית: enable=between(t,start,end)
export function subtitleFilter(cues, { margin = 24 } = {}) {
  const parts = [];
  let prev = "0:v";
  cues.forEach((c, i) => {
    const label = `s${i + 1}`;
    const y = c.position === "top" ? String(margin) : `H-h-${margin}`;
    parts.push(`[${prev}][${i + 1}:v]overlay=0:${y}:enable='between(t,${c.start.toFixed(3)},${c.end.toFixed(3)})'[${label}]`);
    prev = label;
  });
  return { filter: parts.join(";"), last: prev };
}

const HEBREW = /[\u0590-\u05FF]/;

function drawCue(cue, opts) {
  const { width, height, sizeFactor, style } = opts;
  const fontSize = Math.max(14, Math.round(height * sizeFactor));
  const lineHeight = Math.round(fontSize * 1.28);
  const pad = Math.round(fontSize * 0.36);
  const probe = document.createElement("canvas").getContext("2d");
  const font = `bold ${fontSize}px "Heebo", "Rubik", "Segoe UI", Arial, sans-serif`;
  probe.font = font;
  const maxWidth = width * 0.9;
  const lines = wrapLines((s) => probe.measureText(s).width, cue.text, maxWidth);
  const shown = lines.slice(0, 4);
  const bandHeight = Math.min(height, shown.length * lineHeight + pad * 2);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = bandHeight;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (style === "band") {
    ctx.fillStyle = "rgba(0,0,0,0.62)";
    const r = Math.min(18, pad * 1.4);
    const x0 = Math.round(width * 0.03), y0 = 2;
    const w = width - x0 * 2, hh = bandHeight - 4;
    ctx.beginPath();
    ctx.moveTo(x0 + r, y0);
    ctx.arcTo(x0 + w, y0, x0 + w, y0 + hh, r);
    ctx.arcTo(x0 + w, y0 + hh, x0, y0 + hh, r);
    ctx.arcTo(x0, y0 + hh, x0, y0, r);
    ctx.arcTo(x0, y0, x0 + w, y0, r);
    ctx.closePath();
    ctx.fill();
  }

  shown.forEach((line, i) => {
    const y = pad + lineHeight * i + lineHeight / 2;
    ctx.direction = HEBREW.test(line) ? "rtl" : "ltr";
    if (style === "outline") {
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;
      ctx.lineWidth = Math.max(3, fontSize * 0.16);
      ctx.strokeStyle = "rgba(0,0,0,0.9)";
      ctx.strokeText(line, width / 2, y, maxWidth);
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillText(line, width / 2, y, maxWidth);
  });
  return canvas;
}

function videoMeta(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      const meta = { width: v.videoWidth, height: v.videoHeight, duration: v.duration };
      URL.revokeObjectURL(url);
      if (!meta.width || !meta.height) reject(new Error("לא ניתן לקרוא את מידות הווידאו"));
      else resolve(meta);
    };
    v.onerror = () => { URL.revokeObjectURL(url); reject(new Error("הדפדפן לא הצליח לקרוא את קובץ הווידאו")); };
    v.src = url;
  });
}

function subtitlesTool() {
  return (root) => {
    let videoFile = null, subText = "", meta = null;
    const status = h("div", { class: "note" });
    const log = h("div", { class: "out mono", style: "max-height:140px;overflow:auto;font-size:.78rem;display:none" });
    const result = h("div");
    const info = h("div", { class: "note" });
    const runBtn = button("צריבת כתוביות", run);
    runBtn.disabled = true;

    const size = select([["0.035", "קטן"], ["0.048", "בינוני"], ["0.065", "גדול"]], "0.048", () => {});
    const style = select([["band", "רצועה כהה מאחורי הטקסט"], ["outline", "מתאר (בלי רצועה)"]], "band", () => {});
    const position = select([["bottom", "למטה"], ["top", "למעלה"]], "bottom", () => {});

    const videoInp = h("input", { type: "file", accept: "video/*", class: "input" });
    const subInp = h("input", { type: "file", accept: ".srt,.vtt,text/plain", class: "input" });

    const refresh = () => {
      runBtn.disabled = !(videoFile && subText.trim());
    };

    videoInp.addEventListener("change", async () => {
      videoFile = videoInp.files[0] || null;
      meta = null;
      info.textContent = videoFile ? "קורא את הווידאו…" : "";
      if (videoFile) {
        try {
          meta = await videoMeta(videoFile);
          info.textContent = `${videoFile.name} · ${meta.width}×${meta.height} · ${Math.round(meta.duration)} שניות`;
        } catch (e) { info.textContent = "שגיאה: " + e.message; videoFile = null; }
      }
      refresh();
    });

    subInp.addEventListener("change", async () => {
      const f = subInp.files[0];
      subText = f ? await f.text() : "";
      const cues = subText ? parseSubtitles(subText) : [];
      status.textContent = cues.length
        ? `${cues.length} כתוביות נקראו (${cues[0].start.toFixed(1)}–${cues[cues.length - 1].end.toFixed(1)} שניות)`
        : subText ? "לא נמצאו כתוביות בקובץ — בדקו שזה SRT או VTT תקין" : "";
      refresh();
    });

    async function run() {
      if (!videoFile || !subText) return toast("בחרו וידאו וקובץ כתוביות", "bad");
      const cues = parseSubtitles(subText);
      if (!cues.length) return toast("לא נמצאו כתוביות בקובץ", "bad");
      if (cues.length > 120) return toast("יותר מדי כתוביות (מעל 120) — עיבוד בדפדפן ייתקע. פצלו את הסרטון.", "bad");
      runBtn.disabled = true;
      result.replaceChildren();
      log.style.display = "none";
      log.textContent = "";
      const started = Date.now();
      try {
        const ff = await getFFmpeg((msg, isLog) => {
          if (isLog) { log.style.display = "block"; log.textContent = (log.textContent + "\n" + msg).slice(-4000); }
          else status.textContent = msg;
        });
        const m = meta || (await videoMeta(videoFile));
        const inName = "input." + ext(videoFile.name);
        await ff.writeFile(inName, new Uint8Array(await videoFile.arrayBuffer()));

        const opts = {
          width: m.width,
          height: m.height,
          sizeFactor: Number(size.value),
          style: style.value,
          position: position.value,
          maxCues: 120,
        };
        const placed = cues.map((c) => ({ ...c, position: opts.position }));
        const names = [];
        for (let i = 0; i < placed.length; i++) {
          status.textContent = `מצייר כתובית ${i + 1} מתוך ${placed.length}…`;
          const canvas = drawCue(placed[i], opts);
          const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
          const nm = `cue${i}.png`;
          await ff.writeFile(nm, new Uint8Array(await blob.arrayBuffer()));
          names.push(nm);
        }
        const { filter, last } = subtitleFilter(placed, { margin: Math.round(m.height * 0.04) });
        const args = ["-i", inName];
        names.forEach((n) => args.push("-i", n));
        args.push(
          "-filter_complex", filter,
          "-map", `[${last}]`, "-map", "0:a?",
          "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p",
          "-c:a", "aac", "-b:a", "128k", "subtitled.mp4",
        );
        status.textContent = "צורב כתוביות… (בדפדפן, בלי העלאה)";
        const code = await ff.exec(args);
        if (code !== 0) throw new Error("הפקודה נכשלה (קוד " + code + "). ראו את הלוג למטה.");
        const data = await ff.readFile("subtitled.mp4");
        const blob = new Blob([data], { type: "video/mp4" });
        const url = URL.createObjectURL(blob);
        result.replaceChildren(
          h("video", { src: url, controls: "", style: "width:100%;border-radius:12px;margin-top:12px" }),
          row(button("הורדה", () => downloadBlob("subtitled.mp4", blob)), h("span", { class: "hint", text: `${kb(blob.size)} · ${Math.round((Date.now() - started) / 1000)} שניות` })),
        );
        status.textContent = `בוצע. ${placed.length} כתוביות נצרבו על הסרטון.`;
      } catch (e) {
        status.textContent = "שגיאה: " + e.message;
        log.style.display = "block";
      } finally {
        runBtn.disabled = false;
      }
    }

    root.append(
      h("div", { class: "panel" },
        field("קובץ וידאו", videoInp),
        field("קובץ כתוביות (SRT או VTT)", subInp),
        info,
        grid(field("גודל הטקסט", size), field("סגנון", style)),
        grid(field("מיקום", position)),
        row(runBtn), status, log),
      h("div", { class: "panel" }, h("h3", { text: "התוצאה" }), result),
      h("div", { class: "note", text: "הסרטון והכתוביות נשארים במחשב שלכם; הצריבה רצה בדפדפן (בפעם הראשונה יורד מנוע של ~35MB). הטקסט מצויר כפי שהדפדפן שלכם מצייר עברית — כולל כיווניות נכונה." }),
    );
  };
}

/* ================= חיתוך שקטים ================= */

export function parseSilences(logText) {
  const out = [];
  let open = null;
  for (const line of String(logText).split("\n")) {
    const s = line.match(/silence_start:\s*(-?[\d.]+)/);
    if (s) { open = Number(s[1]); continue; }
    const e = line.match(/silence_end:\s*(-?[\d.]+)/);
    if (e && open !== null) { out.push({ start: Math.max(0, open), end: Number(e[1]) }); open = null; }
  }
  if (open !== null) out.push({ start: Math.max(0, open), end: Infinity });
  return out.filter((s) => s.end > s.start);
}

export function parseDuration(logText) {
  const m = String(logText).match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

// ממיר שקטים לרשימת קטעים שמושארים, עם השהיה קטנה מסביב לדיבור
export function segmentsFromSilences(silences, duration, { pad = 0.12, minKeep = 0.18 } = {}) {
  const list = silences
    .map((s) => ({ start: Math.max(0, s.start), end: Math.min(duration, isFinite(s.end) ? s.end : duration) }))
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start);
  const keep = [];
  let cursor = 0;
  for (const s of list) {
    if (s.start > cursor) keep.push({ start: cursor, end: Math.min(s.start + pad, s.end) });
    cursor = Math.max(cursor, s.end - pad);
  }
  if (cursor < duration) keep.push({ start: cursor, end: duration });
  const cleaned = keep
    .map((k) => ({ start: Math.max(0, k.start), end: Math.min(duration, k.end) }))
    .filter((k) => k.end - k.start >= minKeep);
  const merged = [];
  for (const k of cleaned) {
    const last = merged[merged.length - 1];
    if (last && k.start - last.end < 0.02) last.end = k.end;
    else merged.push({ ...k });
  }
  return merged;
}

export function silenceFilter(segments, hasVideo) {
  const parts = [];
  const labels = [];
  segments.forEach((s, i) => {
    const a = s.start.toFixed(3), b = s.end.toFixed(3);
    if (hasVideo) parts.push(`[0:v]trim=start=${a}:end=${b},setpts=PTS-STARTPTS[v${i}]`);
    parts.push(`[0:a]atrim=start=${a}:end=${b},asetpts=PTS-STARTPTS[a${i}]`);
    labels.push(hasVideo ? `[v${i}][a${i}]` : `[a${i}]`);
  });
  parts.push(`${labels.join("")}concat=n=${segments.length}:v=${hasVideo ? 1 : 0}:a=1${hasVideo ? "[vout][aout]" : "[aout]"}`);
  return { filter: parts.join(";"), video: hasVideo ? "vout" : null, audio: "aout" };
}

function silenceTool() {
  return (root) => {
    let file = null;
    const status = h("div", { class: "note" });
    const log = h("div", { class: "out mono", style: "max-height:140px;overflow:auto;font-size:.78rem;display:none" });
    const result = h("div");
    const threshold = select([["-25", "25dB- — רק שקט מוחלט"], ["-30", "30dB- (מומלץ)"], ["-35", "35dB- — כולל רעש רקע חלש"], ["-45", "45dB- — אגרסיבי"]], "-30", () => {});
    const minDur = input({ type: "number", value: 0.5, min: 0.2, max: 10, step: 0.1, dir: "ltr" });
    const pad = input({ type: "number", value: 0.12, min: 0, max: 1, step: 0.02, dir: "ltr" });
    const kind = select([["video", "וידאו (התמונה נחתכת יחד עם הקול)"], ["audio", "אודיו בלבד"]], "video", () => {});
    const runBtn = button("הסרת השקטים", run);
    runBtn.disabled = true;

    const inp = h("input", { type: "file", accept: "video/*,audio/*", class: "input" });
    inp.addEventListener("change", () => {
      file = inp.files[0] || null;
      runBtn.disabled = !file;
      status.textContent = file ? `${file.name} · ${kb(file.size)} — מוכן` : "";
    });

    async function run() {
      if (!file) return toast("בחרו קובץ קודם", "bad");
      runBtn.disabled = true;
      result.replaceChildren();
      log.textContent = "";
      log.style.display = "none";
      const started = Date.now();
      try {
        const raw = [];
        const ff = await getFFmpeg((msg, isLog) => {
          if (isLog) { raw.push(msg); log.style.display = "block"; log.textContent = raw.join("\n").slice(-4000); }
          else status.textContent = msg;
        });
        const isVideo = kind.value === "video";
        const inName = "input." + ext(file.name);
        await ff.writeFile(inName, new Uint8Array(await file.arrayBuffer()));

        status.textContent = "מאתר שקטים…";
        await ff.exec(["-i", inName, "-af", `silencedetect=noise=${threshold.value}dB:d=${minDur.value}`, "-f", "null", "-"]);
        const detectLog = raw.join("\n");
        log.textContent = "";
        const silences = parseSilences(detectLog);
        const duration = parseDuration(detectLog);
        if (!duration) throw new Error("לא הצלחתי לקרוא את אורך הקובץ (אולי אין בו פס קול).");
        const segments = segmentsFromSilences(silences, duration, { pad: Number(pad.value) || 0 });
        if (silences.length === 0) {
          status.textContent = "לא נמצאו שקטים בקובץ הזה עם הסף שנבחר. נסו סף גבוה יותר (למשל 25dB-).";
          return;
        }
        if (segments.length > 200) throw new Error("נמצאו יותר מדי קטעים (" + segments.length + "). העלו את אורך השקט המינימלי ונסו שוב.");

        const { filter, video, audio } = silenceFilter(segments, isVideo);
        const outName = isVideo ? "no-silence.mp4" : "no-silence.mp3";
        const args = ["-i", inName, "-filter_complex", filter];
        if (isVideo) {
          args.push("-map", `[${video}]`, "-map", `[${audio}]`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", outName);
        } else {
          args.push("-map", `[${audio}]`, "-acodec", "libmp3lame", "-q:a", "4", outName);
        }
        status.textContent = "חותך ומחבר… (בדפדפן, בלי העלאה)";
        const code = await ff.exec(args);
        if (code !== 0) throw new Error("הפקודה נכשלה (קוד " + code + "). ראו את הלוג למטה.");
        const data = await ff.readFile(outName);
        const blob = new Blob([data], { type: isVideo ? "video/mp4" : "audio/mpeg" });
        const url = URL.createObjectURL(blob);
        const removed = Math.max(0, duration - segments.reduce((a, s) => a + (s.end - s.start), 0));
        result.replaceChildren(
          isVideo
            ? h("video", { src: url, controls: "", style: "width:100%;border-radius:12px;margin-top:12px" })
            : h("audio", { src: url, controls: "", style: "width:100%;margin-top:12px" }),
          row(button("הורדה", () => downloadBlob(outName, blob)), h("span", { class: "hint", text: `${kb(blob.size)} · ${Math.round((Date.now() - started) / 1000)} שניות` })),
        );
        status.textContent = `בוצע. ${silences.length} שקטים, ${segments.length} קטעים נשמרו, ${removed.toFixed(1)} שניות נחתכו מתוך ${duration.toFixed(1)}.`;
      } catch (e) {
        status.textContent = "שגיאה: " + e.message;
        log.style.display = "block";
      } finally {
        runBtn.disabled = false;
      }
    }

    root.append(
      h("div", { class: "panel" },
        field("קובץ", inp),
        grid(field("סוג", kind)),
        grid(field("סף שקט", threshold), field("אורך שקט מינימלי (שניות)", minDur)),
        grid(field("השהיה מסביב לדיבור (שניות)", pad, "כמה שקט להשאיר לפני ואחרי כל משפט")),
        row(runBtn), status, log),
      h("div", { class: "panel" }, h("h3", { text: "התוצאה" }), result),
      h("div", { class: "note", text: "הקובץ נשאר במחשב שלכם. הכלי מאתר שקטים, גוזר אותם ומדביק את הקטעים מחדש — בוידאו התמונה נחתכת יחד עם הקול ולכן נדרש קידוד מחדש (איטי יותר)." }),
    );
  };
}

/* ================= GIF ================= */

function canvasFrames(images, { width, height }) {
  return images.map((img) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    const scale = Math.min(width / img.width, height / img.height);
    const w = Math.round(img.width * scale);
    const hh = Math.round(img.height * scale);
    ctx.drawImage(img, Math.round((width - w) / 2), Math.round((height - hh) / 2), w, hh);
    return canvas;
  });
}

const loadImg = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("לא ניתן לקרוא את " + file.name)); };
  img.src = url;
});

export const tools = [
  {
    id: "video-subtitles",
    cat: "media",
    name: "צריבת כתוביות על וידאו",
    desc: "שם כתוביות SRT או VTT על הסרטון עצמו — הטקסט נצרב בתמונה ונשאר גם בנגן בלי כתוביות.",
    tags: ["וידאו", "כתוביות", "srt", "vtt", "subtitle"],
    mount: subtitlesTool(),
  },
  {
    id: "video-cut-silence",
    cat: "media",
    name: "חיתוך שקטים מווידאו",
    desc: "מוציא מהסרטון את כל הקטעים שבהם אין דיבור — שיעור, הקלטת מסך או הרצאה הופכים לקצרים בלי לאבד את הרצף.",
    tags: ["וידאו", "שקטים", "silence", "קיצור"],
    mount: silenceTool(),
  },
  {
    id: "gif-to-video",
    cat: "media",
    name: "המרת GIF לווידאו",
    desc: "הופך קובץ GIF ל-MP4 שאפשר לשלוח בוואטסאפ, להעלות לאינסטגרם או לשלב במצגת.",
    tags: ["gif", "וידאו", "mp4", "המרה"],
    mount: videoTool({
      accept: "image/gif",
      hint: "בחרו קובץ GIF והכלי ימיר אותו ל-MP4 (H.264) בגודל המקורי.",
      outputName: () => "from-gif.mp4",
      buildArgs: (inName, out) => [
        "-i", inName,
        "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-movflags", "faststart", "-an", out,
      ],
    }),
  },
  {
    id: "images-to-gif",
    cat: "media",
    name: "תמונות ל-GIF",
    desc: "הופך כמה תמונות ל-GIF מונפש — מדריך קצר, מוצר מסתובב או מדבקה לצ׳אט.",
    tags: ["gif", "תמונות", "אנימציה", "מדבקה"],
    mount: videoTool({
      accept: "image/*",
      multiple: true,
      preview: "image",
      hint: "בחרו כמה תמונות לפי הסדר שבו הן יופיעו ב-GIF. כולן יותאמו לאותו גודל.",
      extraFields: () => {
        const fps = select([["1", "תמונה לשנייה"], ["2", "2 לשנייה"], ["5", "5 לשנייה (חלק)"], ["10", "10 לשנייה"]], "2", () => {});
        const sizeSel = select([["480", "480 פיקסלים"], ["320", "320"], ["640", "640"], ["800", "800"]], "480", () => {});
        const loop = select([["0", "חזרה אינסופית"], ["1", "פעם אחת"]], "0", () => {});
        return {
          element: h("div", {}, grid(field("קצב", fps), field("רוחב", sizeSel)), grid(field("חזרה", loop))),
          value: () => ({ fps: fps.value, width: sizeSel.value, loop: loop.value }),
        };
      },
      preFiles: async (ff, files, v) => {
        const imgs = [];
        for (const f of files) imgs.push(await loadImg(f));
        const width = Number(v.width);
        const ratio = imgs[0].height / imgs[0].width;
        const height = Math.max(2, Math.round(width * ratio / 2) * 2);
        const frames = canvasFrames(imgs, { width, height });
        for (let i = 0; i < frames.length; i++) {
          const blob = await new Promise((r) => frames[i].toBlob(r, "image/png"));
          await ff.writeFile(`frame${i}.png`, new Uint8Array(await blob.arrayBuffer()));
        }
      },
      outputName: () => "animation.gif",
      buildArgs: (inNames, out, v) => [
        "-framerate", String(v.fps), "-i", "frame%d.png",
        "-vf", "split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse",
        "-loop", String(v.loop), out,
      ],
    }),
  },
  {
    id: "gif-toolkit",
    cat: "media",
    name: "עריכת GIF — כיווץ, האצה והיפוך",
    desc: "מקטין GIF כבד, מאיץ או מאט אותו, או הופך אותו לאחור — בלי להוריד תוכנה.",
    tags: ["gif", "כיווץ", "מהירות", "היפוך"],
    mount: videoTool({
      accept: "image/gif",
      preview: "image",
      hint: "בחרו GIF ואת הפעולה. כיווץ מוריד רוחב וקצב פריימים ולכן הקובץ קטן משמעותית.",
      extraFields: () => {
        const mode = select([["compress", "כיווץ (הקטנת נפח)"], ["speed", "שינוי מהירות"], ["reverse", "היפוך לאחור"]], "compress", () => {});
        const width = select([["640", "640 פיקסלים"], ["480", "480"], ["360", "360"], ["240", "240"]], "480", () => {});
        const fps = select([["10", "10 פריימים לשנייה"], ["15", "15"], ["8", "8"], ["5", "5"]], "10", () => {});
        const speed = select([["0.5", "חצי מהירות"], ["2", "כפול"], ["3", "3×"], ["4", "4×"]], "2", () => {});
        return {
          element: h("div", {}, grid(field("פעולה", mode), field("רוחב (בכיווץ)", width)), grid(field("קצב (בכיווץ)", fps), field("מהירות", speed))),
          value: () => ({ mode: mode.value, width: width.value, fps: fps.value, speed: speed.value }),
        };
      },
      outputName: () => "edited.gif",
      buildArgs: (inName, out, v) => {
        if (v.mode === "reverse") {
          return ["-i", inName, "-vf", "reverse", "-loop", "0", out];
        }
        if (v.mode === "speed") {
          const s = Number(v.speed);
          return ["-i", inName, "-vf", `setpts=PTS/${s},split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`, "-loop", "0", out];
        }
        return [
          "-i", inName,
          "-vf", `fps=${v.fps},scale=${v.width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`,
          "-loop", "0", out,
        ];
      },
    }),
  },
];
