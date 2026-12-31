import { h, input, button, field, row, grid, select } from "../assets/core.js";
import { videoTool } from "./video.js";

export const tools = [
  {
    id: "video-to-mp4",
    cat: "media",
    name: "המרת וידאו ל-MP4",
    desc: "ממיר WebM, MOV או AVI ל-MP4 סטנדרטי שאפשר לשלוח בוואטסאפ ולפתוח בכל נגן.",
    tags: ["וידאו", "המרה", "mp4", "webm"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ וידאו והכלי ימיר אותו ל-MP4 (H.264 + AAC).",
      outputName: () => "video.mp4",
      buildArgs: (inName, out) => ["-i", inName, "-vcodec", "libx264", "-crf", "23", "-preset", "veryfast", "-c:a", "aac", "-b:a", "128k", out],
    }),
  },
  {
    id: "video-speed",
    cat: "media",
    name: "שינוי מהירות וידאו",
    desc: "מאיץ או מאט את הווידאו, עם התאמת הקול כדי שלא יישמע כמו סנאי.",
    tags: ["וידאו", "מהירות", "speed"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ ומהירות (0.5 = חצי מהירות, 2 = כפול). הקול מותאם אוטומטית.",
      extraFields: () => {
        const speed = select([["0.5", "חצי מהירות"], ["0.75", "0.75×"], ["1.25", "1.25×"], ["1.5", "1.5×"], ["2", "כפול"], ["3", "3×"], ["4", "4×"]], "1.5", () => {});
        return { element: h("div", {}, field("מהירות", speed)), value: () => ({ speed: speed.value }) };
      },
      outputName: () => "speed.mp4",
      buildArgs: (inName, out, v) => {
        const s = Number(v.speed);
        const atempo = s > 2 ? "2.0,atempo=" + (s / 2) : s < 0.5 ? "0.5,atempo=" + (s / 0.5) : String(s);
        return ["-i", inName, "-filter:v", `setpts=PTS/${s}`, "-filter:a", `atempo=${atempo}`, out];
      },
    }),
  },
  {
    id: "video-rotate",
    cat: "media",
    name: "סיבוב והיפוך וידאו",
    desc: "מסובב את הווידאו ב-90 או 180 מעלות, או הופך אותו אופקית ואנכית.",
    tags: ["וידאו", "סיבוב", "היפוך"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ ואת סוג הסיבוב.",
      extraFields: () => {
        const dir = select([["cw", "90° ימינה"], ["ccw", "90° שמאלה"], ["180", "180°"], ["hflip", "היפוך אופקי"], ["vflip", "היפוך אנכי"]], "cw", () => {});
        return { element: h("div", {}, field("סיבוב", dir)), value: () => ({ dir: dir.value }) };
      },
      outputName: () => "rotated.mp4",
      buildArgs: (inName, out, v) => {
        const map = { cw: "transpose=1", ccw: "transpose=2", "180": "transpose=1,transpose=1", hflip: "hflip", vflip: "vflip" };
        return ["-i", inName, "-vf", map[v.dir] || "transpose=1", "-c:a", "copy", out];
      },
    }),
  },
  {
    id: "frame-extractor",
    cat: "media",
    name: "חילוץ פריים מווידאו",
    desc: "מוציא תמונה מתוך הווידאו בזמן שתבחרו — לכותרת, לתמונת מוצר או לבדיקה.",
    tags: ["וידאו", "תמונה", "פריים"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ, קבעו את הזמן בשניות, וקבלו תמונת PNG של הפריים הזה.",
      preview: "image",
      extraFields: () => {
        const t = input({ value: "1", dir: "ltr" });
        return { element: h("div", {}, field("זמן בשניות", t)), value: () => ({ t: t.value || "0" }) };
      },
      outputName: () => "frame.png",
      buildArgs: (inName, out, v) => ["-ss", String(v.t), "-i", inName, "-frames:v", "1", out],
    }),
  },
  {
    id: "audio-convert",
    cat: "media",
    name: "המרת פורמט אודיו",
    desc: "ממיר קובץ אודיו ל-MP3 או WAV — נוח כשהוא לא נפתח בנגן או בטלפון.",
    tags: ["אודיו", "המרה", "mp3", "wav"],
    mount: videoTool({
      accept: "audio/*",
      hint: "בחרו קובץ אודיו ובחרו פורמט יעד.",
      preview: "audio",
      extraFields: () => {
        const fmt = select([["mp3", "MP3"], ["wav", "WAV"]], "mp3", () => {});
        return { element: h("div", {}, field("פורמט יעד", fmt)), value: () => ({ fmt: fmt.value }) };
      },
      outputName: (f, v) => "audio." + v.fmt,
      buildArgs: (inName, out, v) => (v.fmt === "wav" ? ["-i", inName, "-vn", out] : ["-i", inName, "-vn", "-acodec", "libmp3lame", "-q:a", "4", out]),
    }),
  },
  {
    id: "audio-trim",
    cat: "media",
    name: "חיתוך אודיו",
    desc: "גוזר קטע מקובץ אודיו או מהקול של וידאו, לפי זמן התחלה וסיום.",
    tags: ["אודיו", "חיתוך", "trim"],
    mount: videoTool({
      accept: "audio/*,video/*",
      hint: "בחרו קובץ אודיו (או וידאו), קבעו התחלה וסוף, והכלי יוציא MP3 של הקטע.",
      preview: "audio",
      extraFields: () => {
        const start = input({ value: "0", dir: "ltr" });
        const end = input({ placeholder: "ריק = עד הסוף", dir: "ltr" });
        return { element: h("div", {}, grid(field("משנייה", start), field("עד שנייה", end))), value: () => ({ start: start.value || "0", end: end.value }) };
      },
      outputName: () => "audio-trim.mp3",
      buildArgs: (inName, out, v) => {
        const args = ["-ss", String(v.start), "-i", inName];
        if (v.end) args.push("-to", String(v.end));
        args.push("-vn", "-acodec", "libmp3lame", "-q:a", "4", out);
        return args;
      },
    }),
  },
];
