import { h, input, textarea, button, field, row, grid, out, select, toast, copyBtn, downloadBlob, downloadBtn, debounce } from "../assets/core.js";

/* ---------- טעינת ספריות חיצוניות ---------- */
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

/* ---------- הקלטה ---------- */
function mmss(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function recorderTool({ id, name, desc, kind, video, constraints, filename, note }) {
  return {
    id, cat: "media", name, desc,
    tags: ["הקלטה", "record", kind],
    mount(root) {
      let stream = null, recorder = null, chunks = [], timer = null, seconds = 0;
      const preview = video ? h("video", { autoplay: "", muted: "", playsinline: "", style: "width:100%;border-radius:12px;background:#000;max-height:360px" }) : null;
      const audioPreview = video ? null : h("audio", { controls: "", style: "width:100%;margin-top:12px" });
      const status = h("div", { class: "note" });
      const timerEl = h("div", { class: "out big", text: "00:00" });
      const result = h("div");
      const startBtn = button("התחלת הקלטה", start);
      const stopBtn = button("עצירה", stop, "ghost");
      stopBtn.disabled = true;

      function supported() {
        if (kind === "screen") return !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
        return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && typeof MediaRecorder !== "undefined";
      }

      async function start() {
        if (!supported()) { status.textContent = "הדפדפן הזה לא תומך בהקלטה מהסוג הזה."; return; }
        try {
          status.textContent = kind === "screen" ? "בחרו מה לשתף בחלון שנפתח…" : "מבקש הרשאה…";
          stream = kind === "screen"
            ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
            : await navigator.mediaDevices.getUserMedia(constraints);
          if (preview) { preview.srcObject = stream; }
          const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus") ? "video/webm;codecs=vp9,opus"
            : MediaRecorder.isTypeSupported("video/webm") ? "video/webm"
            : MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
          recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
          chunks = [];
          recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
          recorder.onstop = () => {
            const blob = new Blob(chunks, { type: recorder.mimeType || (video ? "video/webm" : "audio/webm") });
            const url = URL.createObjectURL(blob);
            if (video) result.replaceChildren(h("video", { src: url, controls: "", style: "width:100%;border-radius:12px;margin-top:12px" }));
            else result.replaceChildren(h("audio", { src: url, controls: "", style: "width:100%;margin-top:12px" }));
            result.append(row(button("הורדה", () => downloadBlob(filename, blob)), h("span", { class: "hint", text: `${(blob.size / 1024 / 1024).toFixed(1)} MB` })));
            status.textContent = "ההקלטה מוכנה.";
          };
          stream.getTracks().forEach((t) => t.addEventListener("ended", () => { if (recorder && recorder.state === "recording") stop(); }));
          recorder.start(1000);
          seconds = 0; timerEl.textContent = "00:00";
          timer = setInterval(() => { seconds++; timerEl.textContent = mmss(seconds); }, 1000);
          startBtn.disabled = true; stopBtn.disabled = false;
          status.textContent = "מקליט…";
        } catch (e) {
          status.textContent = "לא ניתן להתחיל הקלטה: " + (e.message || e.name);
        }
      }

      function stop() {
        clearInterval(timer);
        if (recorder && recorder.state !== "inactive") recorder.stop();
        if (stream) stream.getTracks().forEach((t) => t.stop());
        startBtn.disabled = false; stopBtn.disabled = true;
      }

      root.append(
        h("div", { class: "panel" },
          field("הקלטה", h("div", { class: "hint", text: desc })),
          row(startBtn, stopBtn),
          timerEl, status),
        h("div", { class: "panel" }, h("h3", { text: video ? "תצוגה" : "השמעה" }), preview || audioPreview, result),
        h("div", { class: "note", text: note || "ההקלטה נעשית בדפדפן שלכם. שום דבר לא עולה לשום שרת." }),
      );
    },
  };
}

export const tools = [
  {
    id: "ocr-image",
    cat: "media",
    name: "זיהוי טקסט מתמונה (OCR)",
    desc: "מחלץ טקסט מתמונה או צילום מסך — בעברית, באנגלית או בשתיהן. רץ בדפדפן.",
    tags: ["ocr", "טקסט מתמונה", "סריקה", "עברית"],
    mount(root) {
      let file = null;
      const lang = select([["heb+eng", "עברית + אנגלית"], ["heb", "עברית"], ["eng", "אנגלית"]], "heb+eng", () => {});
      const status = h("div", { class: "note" });
      const res = textarea({ rows: 12, placeholder: "הטקסט שיזוהה יופיע כאן" });
      const preview = h("div");
      const inp = h("input", { type: "file", accept: "image/*", class: "input" });
      inp.addEventListener("change", () => {
        file = inp.files[0];
        if (!file) return;
        const url = URL.createObjectURL(file);
        preview.replaceChildren(h("img", { src: url, style: "max-width:100%;border-radius:12px;margin-top:12px" }));
        status.textContent = `${file.name} · ${(file.size / 1024).toFixed(0)} ק״ב — מוכן לזיהוי`;
      });
      const run = async () => {
        if (!file) return toast("בחרו תמונה קודם", "bad");
        try {
          status.textContent = "טוען את מנוע הזיהוי (בפעם הראשונה יורדת חבילת שפה, כמה MB)…";
          const Tesseract = await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js", "Tesseract");
          status.textContent = "מזהה טקסט…";
          const { data } = await Tesseract.recognize(file, lang.value, {
            logger: (m) => {
              if (m.status === "recognizing text") status.textContent = `מזהה… ${Math.round(m.progress * 100)}%`;
            },
          });
          res.value = (data.text || "").trim();
          status.textContent = res.value ? `זוהה טקסט (רמת ודאות ${Math.round(data.confidence)}%)` : "לא זוהה טקסט בתמונה.";
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      };
      root.append(
        h("div", { class: "panel" }, field("תמונה", inp), grid(field("שפה", lang)), row(button("זיהוי טקסט", run)), status, preview),
        h("div", { class: "panel" }, res, row(copyBtn(() => res.value), downloadBtn(() => res.value, "ocr.txt"))),
        h("div", { class: "note", text: "הזיהוי רץ בדפדפן שלכם (מנוע Tesseract בקוד פתוח). התמונה לא נשלחת לשום מקום; רק חבילת השפה יורדת מהאינטרנט בפעם הראשונה." }),
      );
    },
  },
  recorderTool({
    kind: "screen", video: true,
    id: "screen-recorder",
    name: "מקליט מסך",
    desc: "מקליט את המסך, חלון או לשונית עם קול, ושומר וידאו. ההקלטה נשארת במחשב שלכם.",
    constraints: { video: true, audio: true },
    filename: "recording.webm",
    note: "ההקלטה רצה בדפדפן; שום דבר לא עולה לשרת. הקובץ נשמר כ-WebM ומוכן לנגן או להמיר.",
  }),
  recorderTool({
    kind: "webcam", video: true,
    id: "webcam-recorder",
    name: "מקליט וידאו מהמצלמה",
    desc: "מקליט וידאו מהמצלמה ומהמיקרופון, עם תצוגה מקדימה והורדה.",
    constraints: { video: true, audio: true },
    filename: "webcam.webm",
    note: "ההרשאה ניתנת פעם אחת בדפדפן. ההקלטה לא נשלחת לשום מקום.",
  }),
  recorderTool({
    kind: "audio", video: false,
    id: "voice-recorder",
    name: "מקליט קול",
    desc: "הקלטת הודעה קולית או פגישה מהמיקרופון, עם טיימר והורדה.",
    constraints: { audio: true },
    filename: "recording.webm",
    note: "ההקלטה נשמרת במחשב שלכם בלבד.",
  }),
];
