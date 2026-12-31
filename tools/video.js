import { h, input, button, field, row, grid, out, select, toast, downloadBlob } from "../assets/core.js";

// הספרייה עצמה מוגשת מהאתר עצמו: ה-worker שלה חייב להיות same-origin
const FFMPEG_CDN = "vendor/ffmpeg/ffmpeg.js";
const UTIL_CDN = "vendor/ffmpeg/util.js";
const CORE_BASE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.13.0/dist/umd";

let instance = null;
let loading = null;

function loadScript(src, globalName) {
  if (globalThis[globalName]) return Promise.resolve(globalThis[globalName]);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve(globalThis[globalName]);
    s.onerror = () => reject(new Error("טעינת הספרייה נכשלה. בדקו את החיבור לאינטרנט."));
    document.head.append(s);
  });
}

export async function getFFmpeg(onProgress = () => {}) {
  if (instance) {
    // המנוע נשמר בין כלים; מחברים מחדש את מאזין הלוג כדי שהפלט יגיע לכלי הנוכחי
    if (typeof instance.off === "function") instance.off("log");
    instance.on("log", ({ message }) => onProgress(message, true));
    return instance;
  }
  if (loading) return loading;
  loading = (async () => {
    onProgress("טוען את מנוע הווידאו (בפעם הראשונה יורדים ~35MB)…");
    const { FFmpeg } = await loadScript(FFMPEG_CDN, "FFmpegWASM");
    const { toBlobURL } = await loadScript(UTIL_CDN, "FFmpegUtil");
    const ff = new FFmpeg();
    ff.on("log", ({ message }) => onProgress(message, true));
    await ff.load({
      coreURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, "application/wasm"),
    });
    instance = ff;
    return ff;
  })();
  try {
    return await loading;
  } finally {
    loading = null;
  }
}

const ext = (name) => (name.match(/\.([a-z0-9]+)$/i) || [, "bin"])[1].toLowerCase();

/**
 * מעטפת לכלי וידאו/אודיו: בחירת קובץ, הרצת פקודת ffmpeg, הורדה ותצוגה מקדימה.
 */
export function videoTool({ accept, hint, buildArgs, outputName, extraFields, preview = "video", note, multiple = false, second = null, preFiles = null }) {
  return (root) => {
    let files = [];
    let secondFile = null;
    const status = h("div", { class: "note" });
    const log = h("div", { class: "out mono", style: "max-height:140px;overflow:auto;font-size:.78rem;display:none" });
    const result = h("div");
    const controls = extraFields ? extraFields() : { element: null, value: () => ({}) };
    const runBtn = button("הפעלה", run);
    runBtn.disabled = true;

    const inp = h("input", { type: "file", accept, class: "input", multiple: multiple ? "" : null });
    inp.addEventListener("change", () => {
      files = [...inp.files];
      if (!files.length) return;
      const total = files.reduce((a, f) => a + f.size, 0);
      status.textContent = `${files.length === 1 ? files[0].name : files.length + " קבצים"} · ${(total / 1024 / 1024).toFixed(1)}MB — מוכן`;
      runBtn.disabled = !(files.length && (!second || secondFile));
    });

    let secondInput = null;
    if (second) {
      secondInput = h("input", { type: "file", accept: second.accept, class: "input" });
      secondInput.addEventListener("change", () => {
        secondFile = secondInput.files[0] || null;
        if (secondFile) status.textContent = `${files.length || 0} קובץ ראשי + ${secondFile.name} — מוכן`;
        runBtn.disabled = !(files.length && secondFile);
      });
    }

    async function run() {
      if (!files.length) return toast("בחרו קובץ קודם", "bad");
      if (second && !secondFile) return toast("בחרו גם את הקובץ השני", "bad");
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
        const inNames = [];
        for (let i = 0; i < files.length; i++) {
          const nm = multiple ? `input${i}.` + ext(files[i].name) : "input." + ext(files[i].name);
          await ff.writeFile(nm, new Uint8Array(await files[i].arrayBuffer()));
          inNames.push(nm);
        }
        let secondName = null;
        if (secondFile) {
          secondName = "second." + ext(secondFile.name);
          await ff.writeFile(secondName, new Uint8Array(await secondFile.arrayBuffer()));
        }
        if (preFiles) await preFiles(ff, files, controls.value());
        const out = outputName(multiple ? files[0] : files[0], controls.value());
        const args = buildArgs(multiple ? inNames : inNames[0], out, controls.value(), secondName);
        status.textContent = "מעבד… (בדפדפן, בלי העלאה)";
        const code = await ff.exec(args);
        if (code !== 0) throw new Error("הפקודה נכשלה (קוד " + code + "). ראו את הלוג למטה.");
        const data = await ff.readFile(out);
        const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
        const mime = out.endsWith(".gif") ? "image/gif" : out.endsWith(".png") ? "image/png" : out.endsWith(".mp3") ? "audio/mpeg" : out.endsWith(".wav") ? "audio/wav" : out.endsWith(".mp4") ? "video/mp4" : out.endsWith(".webm") ? "video/webm" : out.endsWith(".ogg") ? "audio/ogg" : "application/octet-stream";
        const blob = new Blob([bytes], { type: mime });
        const url = URL.createObjectURL(blob);
        result.replaceChildren(
          preview === "video" ? h("video", { src: url, controls: "", style: "width:100%;border-radius:12px;margin-top:12px" })
            : preview === "audio" ? h("audio", { src: url, controls: "", style: "width:100%;margin-top:12px" })
              : h("img", { src: url, style: "max-width:100%;border-radius:12px;margin-top:12px" }),
          row(button("הורדה", () => downloadBlob(out, blob)), h("span", { class: "hint", text: `${(blob.size / 1024).toFixed(0)} ק״ב · ${Math.round((Date.now() - started) / 1000)} שניות` })),
        );
        status.textContent = "בוצע.";
      } catch (e) {
        status.textContent = "שגיאה: " + e.message;
        log.style.display = "block";
      } finally {
        runBtn.disabled = false;
      }
    }

    root.append(
      h("div", { class: "panel" },
        field(multiple ? "קבצים (אפשר לבחור כמה)" : "קובץ", inp),
        secondInput ? field(second.label || "קובץ שני", secondInput) : null,
        hint ? h("div", { class: "hint", text: hint }) : null,
        controls.element, row(runBtn), status, log),
      h("div", { class: "panel" }, h("h3", { text: "התוצאה" }), result),
      h("div", { class: "note", text: note || "הקובץ נשאר במחשב שלכם. העיבוד רץ בדפדפן; בפעם הראשונה יורד מנוע של ~35MB, ואחר כך הוא נשמר בדפדפן." }),
    );
  };
}

const timeField = (label, value) => {
  const el = input({ placeholder: value, dir: "ltr" });
  return { el, label };
};

export const tools = [
  {
    id: "video-trim",
    cat: "media",
    name: "חיתוך וידאו",
    desc: "גוזר קטע מקובץ וידאו לפי זמן התחלה וסיום, בלי להעלות אותו לשום מקום.",
    tags: ["וידאו", "חיתוך", "trim"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ וידאו, קבעו נקודת התחלה וסיום (בשניות או בפורמט 00:00:05), והכלי יגזור את הקטע.",
      extraFields: () => {
        const start = input({ placeholder: "0", value: "0", dir: "ltr" });
        const end = input({ placeholder: "00:00:10", dir: "ltr" });
        return {
          element: h("div", {}, grid(field("משנייה (התחלה)", start), field("עד שנייה (סוף)", end, "ריק = עד הסוף"))),
          value: () => ({ start: start.value.trim() || "0", end: end.value.trim() }),
        };
      },
      outputName: (f) => "trimmed." + (ext(f.name) === "webm" ? "webm" : "mp4"),
      buildArgs: (inName, out, v) => {
        const args = ["-ss", v.start, "-i", inName];
        if (v.end) args.push("-to", v.end);
        args.push("-c", "copy", "-avoid_negative_ts", "make_zero", out);
        return args;
      },
    }),
  },
  {
    id: "video-to-gif",
    cat: "media",
    name: "וידאו ל-GIF",
    desc: "הופך קטע וידאו ל-GIF עם בקרת רוחב וקצב פריימים.",
    tags: ["gif", "וידאו", "אנימציה"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ, קבעו רוחב וקצב פריימים. קובץ גדול או ארוך ייקח יותר זמן.",
      extraFields: () => {
        const width = input({ type: "number", value: 480, min: 120, max: 1280 });
        const fps = input({ type: "number", value: 12, min: 5, max: 30 });
        const start = input({ placeholder: "0", value: "0", dir: "ltr" });
        const dur = input({ placeholder: "5", value: "5", dir: "ltr" });
        return {
          element: h("div", {}, grid(field("רוחב (פיקסלים)", width), field("פריימים לשנייה", fps)), grid(field("משנייה", start), field("אורך (שניות)", dur))),
          value: () => ({ width: width.value || 480, fps: fps.value || 12, start: start.value || "0", dur: dur.value || "5" }),
        };
      },
      outputName: () => "animation.gif",
      preview: "image",
      buildArgs: (inName, out, v) => [
        "-ss", String(v.start), "-t", String(v.dur), "-i", inName,
        "-vf", `fps=${v.fps},scale=${v.width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`,
        "-loop", "0", out,
      ],
    }),
  },
  {
    id: "audio-extract",
    cat: "media",
    name: "חילוץ אודיו מווידאו",
    desc: "מוציא את soundtrack הווידאו לקובץ אודיו נפרד (MP3).",
    tags: ["אודיו", "mp3", "חילוץ"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ וידאו והכלי יחלץ ממנו את הפסקול ל-MP3.",
      preview: "audio",
      outputName: () => "audio.mp3",
      buildArgs: (inName, out) => ["-i", inName, "-vn", "-acodec", "libmp3lame", "-q:a", "4", out],
    }),
  },
  {
    id: "video-compress",
    cat: "media",
    name: "כיווץ וידאו",
    desc: "מקטין את נפח הווידאו עם בקרת איכות ורזולוציה — שימושי לשליחה בוואטסאפ או במייל.",
    tags: ["וידאו", "כיווץ", "compress"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ. CRF גבוה = קובץ קטן יותר ואיכות נמוכה יותר. 28 הוא איזון טוב.",
      extraFields: () => {
        const crf = input({ type: "number", value: 28, min: 18, max: 40 });
        const height = select([["", "בלי שינוי רזולוציה"], ["720", "720p"], ["480", "480p"], ["360", "360p"]], "", () => {});
        return {
          element: h("div", {}, grid(field("איכות (CRF)", crf), field("רזולוציה", height))),
          value: () => ({ crf: crf.value || 28, height: height.value }),
        };
      },
      outputName: () => "compressed.mp4",
      buildArgs: (inName, out, v) => {
        const args = ["-i", inName, "-vcodec", "libx264", "-crf", String(v.crf), "-preset", "veryfast"];
        if (v.height) args.push("-vf", `scale=-2:${v.height}`);
        args.push("-c:a", "aac", "-b:a", "96k", out);
        return args;
      },
    }),
  },
  {
    id: "video-mute",
    cat: "media",
    name: "השתקת וידאו",
    desc: "מסיר את הפסקול מהווידאו ומשאיר את התמונה — מהיר, בלי הקלטה מחדש.",
    tags: ["וידאו", "השתקה", "mute"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ והכלי יסיר את הקול. התמונה נשארת כמו שהיא, בלי איבוד איכות.",
      outputName: (f) => "muted." + (ext(f.name) === "webm" ? "webm" : "mp4"),
      buildArgs: (inName, out) => ["-i", inName, "-c", "copy", "-an", out],
    }),
  },
];
