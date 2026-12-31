import { h, input, field, row, grid, select } from "../assets/core.js";
import { videoTool } from "./video.js";

const num = (v, d) => (v === "" || v === undefined || v === null ? d : v);

export const tools = [
  {
    id: "video-resize",
    cat: "media",
    name: "שינוי רזולוציית וידאו",
    desc: "מקטין או מגדיל את הווידאו לרוחב שתבחרו, עם שמירה על יחס התמונה.",
    tags: ["וידאו", "רזולוציה", "resize"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ ורוחב בפיקסלים. הגובה מחושב לבד כדי שהתמונה לא תימתח.",
      extraFields: () => {
        const w = select([["1920", "1920 (Full HD)"], ["1280", "1280 (HD)"], ["854", "854 (SD)"], ["640", "640"], ["480", "480"]], "1280", () => {});
        return { element: h("div", {}, field("רוחב", w)), value: () => ({ w: w.value }) };
      },
      outputName: () => "resized.mp4",
      buildArgs: (inName, out, v) => ["-i", inName, "-vf", `scale=${v.w}:-2`, "-vcodec", "libx264", "-crf", "23", "-preset", "veryfast", "-c:a", "aac", "-b:a", "128k", out],
    }),
  },
  {
    id: "video-crop",
    cat: "media",
    name: "חיתוך מסגרת וידאו",
    desc: "גוזר מלבן מתוך הפריים — למשל להפוך וידאו לריבוע לאינסטגרם או לאנכי לטיקטוק.",
    tags: ["וידאו", "חיתוך", "crop", "ריבוע"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ וגודל מלבן בפיקסלים. מיקום ריק = במרכז. רוחב 1080 וגובה 1080 נותן ריבוע. מלבן גדול מהווידאו ייחתך לגודל הווידאו.",
      extraFields: () => {
        const w = input({ type: "number", value: 1080, dir: "ltr" });
        const ht = input({ type: "number", value: 1080, dir: "ltr" });
        const x = input({ placeholder: "מרכז", dir: "ltr" });
        const y = input({ placeholder: "מרכז", dir: "ltr" });
        return {
          element: h("div", {}, grid(field("רוחב", w), field("גובה", ht)), grid(field("מיקום X", x), field("מיקום Y", y))),
          value: () => ({ w: num(w.value, 1080), ht: num(ht.value, 1080), x: x.value.trim(), y: y.value.trim() }),
        };
      },
      outputName: () => "cropped.mp4",
      buildArgs: (inName, out, v) => {
        // מגבילים את המלבן לגודל הווידאו עצמו, כדי שמלבן גדול מדי לא יפיל את הפקודה
        const w = `min(iw\\,${v.w})`;
        const ht = `min(ih\\,${v.ht})`;
        const filt = v.x || v.y
          ? `crop=${w}:${ht}:min(${v.x || 0}\\,iw-ow):min(${v.y || 0}\\,ih-oh)`
          : `crop=${w}:${ht}`;
        return ["-i", inName, "-vf", filt, "-vcodec", "libx264", "-crf", "23", "-preset", "veryfast", "-c:a", "copy", out];
      },
    }),
  },
  {
    id: "video-to-webm",
    cat: "media",
    name: "המרת וידאו ל-WebM",
    desc: "ממיר וידאו ל-WebM (VP9) — פורמט פתוח וקל שמתאים לאתר ולמצגת.",
    tags: ["וידאו", "webm", "המרה"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ. ההמרה ל-VP9 איטית יותר מ-MP4, במיוחד בסרטון ארוך.",
      extraFields: () => {
        const crf = select([["28", "איכות גבוהה"], ["32", "מאוזן"], ["38", "קובץ קטן"]], "32", () => {});
        return { element: h("div", {}, field("איכות", crf)), value: () => ({ crf: crf.value }) };
      },
      outputName: () => "video.webm",
      buildArgs: (inName, out, v) => ["-i", inName, "-c:v", "libvpx-vp9", "-crf", String(v.crf), "-b:v", "0", "-c:a", "libopus", out],
    }),
  },
  {
    id: "video-fps",
    cat: "media",
    name: "שינוי קצב פריימים",
    desc: "מוריד או מעלה את מספר הפריימים בשנייה — לקובץ קל יותר או לתנועה חלקה.",
    tags: ["וידאו", "fps", "פריימים"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ וקצב פריימים. הורדה מ-60 ל-30 מקטינה את הקובץ כמעט בחצי.",
      extraFields: () => {
        const fps = select([["12", "12 fps"], ["15", "15 fps"], ["24", "24 fps (קולנוע)"], ["25", "25 fps"], ["30", "30 fps"], ["60", "60 fps"]], "30", () => {});
        return { element: h("div", {}, field("קצב פריימים", fps)), value: () => ({ fps: fps.value }) };
      },
      outputName: () => "fps.mp4",
      buildArgs: (inName, out, v) => ["-i", inName, "-vf", `fps=${v.fps}`, "-vcodec", "libx264", "-crf", "23", "-preset", "veryfast", "-c:a", "copy", out],
    }),
  },
  {
    id: "video-loop",
    cat: "media",
    name: "הארכת וידאו בחזרות",
    desc: "משמיע את אותו קטע שוב ושוב, כדי להגיע לאורך רצוי — למשל לריל קצר.",
    tags: ["וידאו", "חזרה", "loop"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ ומספר חזרות. 3 חזרות על קטע של 5 שניות נותן 15 שניות.",
      extraFields: () => {
        const n = input({ type: "number", value: 3, min: 2, max: 20, dir: "ltr" });
        return { element: h("div", {}, field("מספר חזרות", n)), value: () => ({ n: Math.max(2, Number(n.value) || 3) }) };
      },
      outputName: () => "looped.mp4",
      buildArgs: (inName, out, v) => ["-stream_loop", String(v.n - 1), "-i", inName, "-c", "copy", out],
    }),
  },
  {
    id: "video-reverse",
    cat: "media",
    name: "היפוך וידאו",
    desc: "מנגן את הקטע מהסוף להתחלה, עם הקול בהיפוך.",
    tags: ["וידאו", "היפוך", "reverse"],
    mount: videoTool({
      accept: "video/*",
      hint: "בחרו קובץ. ההיפוך טוען את כל הפריימים לזיכרון, אז קטע של עד חצי דקה עובד הכי טוב.",
      outputName: () => "reversed.mp4",
      buildArgs: (inName, out) => ["-i", inName, "-vf", "reverse", "-af", "areverse", "-vcodec", "libx264", "-crf", "23", "-preset", "veryfast", "-c:a", "aac", out],
    }),
  },
  {
    id: "audio-volume",
    cat: "media",
    name: "הגברת עוצמת קול",
    desc: "מגבירה או מחלישה קובץ אודיו או את הקול של וידאו, לפי דציבלים.",
    tags: ["אודיו", "עוצמה", "volume"],
    mount: videoTool({
      accept: "audio/*,video/*",
      hint: "בחרו קובץ ורמת שינוי. 6dB בערך כפול בעוצמה, ‎-6dB חצי.",
      preview: "audio",
      extraFields: () => {
        const db = select([["12", "+12dB (חזק מאוד)"], ["6", "+6dB"], ["3", "+3dB"], ["-3", "-3dB"], ["-6", "-6dB"], ["-12", "-12dB (שקט)"]], "6", () => {});
        return { element: h("div", {}, field("שינוי עוצמה", db)), value: () => ({ db: db.value }) };
      },
      outputName: () => "louder.mp3",
      buildArgs: (inName, out, v) => ["-i", inName, "-vn", "-af", `volume=${v.db}dB`, "-acodec", "libmp3lame", "-q:a", "4", out],
    }),
  },
  {
    id: "audio-normalize",
    cat: "media",
    name: "איזון עוצמת קול",
    desc: "מביא את כל הקובץ לרמת עוצמה אחידה, בלי קטעים חזקים או חלשים מדי.",
    tags: ["אודיו", "נרמול", "loudnorm"],
    mount: videoTool({
      accept: "audio/*,video/*",
      hint: "בחרו קובץ. האיזון לפי תקן השידור (‎-16 LUFS), מתאים לפודקאסט ולהרצאה.",
      preview: "audio",
      outputName: () => "normalized.mp3",
      buildArgs: (inName, out) => ["-i", inName, "-vn", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-acodec", "libmp3lame", "-q:a", "4", out],
    }),
  },
  {
    id: "audio-fade",
    cat: "media",
    name: "פתיחה וסיום הדרגתיים",
    desc: "מוסיף עלייה מהשקט בפתיחה וירידה לשקט בסוף, כדי שהקטע לא יתחיל בבת אחת.",
    tags: ["אודיו", "fade", "שקט"],
    mount: videoTool({
      accept: "audio/*,video/*",
      hint: "בחרו קובץ ומשך בשניות לעלייה ולירידה. אפס = בלי שינוי בצד הזה.",
      preview: "audio",
      extraFields: () => {
        const fin = input({ type: "number", value: 2, min: 0, max: 30, dir: "ltr" });
        const fout = input({ type: "number", value: 2, min: 0, max: 30, dir: "ltr" });
        return { element: h("div", {}, grid(field("עלייה (שניות)", fin), field("ירידה (שניות)", fout))), value: () => ({ fin: Number(fin.value) || 0, fout: Number(fout.value) || 0 }) };
      },
      outputName: () => "faded.mp3",
      buildArgs: (inName, out, v) => {
        const parts = [];
        if (v.fin > 0) parts.push(`afade=t=in:st=0:d=${v.fin}`);
        // ירידה מהסוף: הופכים, עושים עלייה, והופכים חזרה — כך לא צריך לדעת את האורך
        if (v.fout > 0) parts.push(`areverse,afade=t=in:st=0:d=${v.fout},areverse`);
        const af = parts.length ? parts.join(",") : "anull";
        return ["-i", inName, "-vn", "-af", af, "-acodec", "libmp3lame", "-q:a", "4", out];
      },
    }),
  },
  {
    id: "audio-reverse",
    cat: "media",
    name: "היפוך אודיו",
    desc: "מנגן את קובץ האודיו מהסוף להתחלה.",
    tags: ["אודיו", "היפוך", "reverse"],
    mount: videoTool({
      accept: "audio/*,video/*",
      hint: "בחרו קובץ והכלי יהפוך את סדר הצלילים.",
      preview: "audio",
      outputName: () => "reversed.mp3",
      buildArgs: (inName, out) => ["-i", inName, "-vn", "-af", "areverse", "-acodec", "libmp3lame", "-q:a", "4", out],
    }),
  },
  {
    id: "audio-remove-silence",
    cat: "media",
    name: "הסרת שקט מהקלטה",
    desc: "מקצר הקלטה של שיעור או פגישה על ידי חיתוך השקטים בין המשפטים.",
    tags: ["אודיו", "שקט", "קיצור"],
    mount: videoTool({
      accept: "audio/*,video/*",
      hint: "בחרו קובץ ורגישות. סף גבוה (‎-30dB) חותך רק שקט מוחלט; נמוך (‎-50dB) חותך גם רעש רקע.",
      preview: "audio",
      extraFields: () => {
        const th = select([["-30dB", "סף גבוה (שקט מוחלט)"], ["-40dB", "סף בינוני"], ["-50dB", "סף נמוך (כולל רעש רקע)"]], "-40dB", () => {});
        const d = input({ type: "number", value: 0.5, min: 0.1, max: 5, step: 0.1, dir: "ltr" });
        return { element: h("div", {}, grid(field("רגישות", th), field("שקט מינימלי (שניות)", d))), value: () => ({ th: th.value, d: Number(d.value) || 0.5 }) };
      },
      outputName: () => "no-silence.mp3",
      buildArgs: (inName, out, v) => [
        "-i", inName, "-vn",
        "-af", `silenceremove=start_periods=1:start_threshold=${v.th}:stop_periods=-1:stop_threshold=${v.th}:stop_duration=${v.d}`,
        "-acodec", "libmp3lame", "-q:a", "4", out,
      ],
    }),
  },
  {
    id: "audio-speed",
    cat: "media",
    name: "שינוי מהירות אודיו",
    desc: "מאיץ או מאט הקלטה בלי לשנות את גובה הקול — נוח להאזנה מהירה לפודקאסט.",
    tags: ["אודיו", "מהירות", "atempo"],
    mount: videoTool({
      accept: "audio/*,video/*",
      hint: "בחרו קובץ ומהירות. 1.5× חוסך שליש מהזמן, 0.75× מאט להבנה טובה יותר.",
      preview: "audio",
      extraFields: () => {
        const s = select([["0.75", "0.75×"], ["1.25", "1.25×"], ["1.5", "1.5×"], ["1.75", "1.75×"], ["2", "2×"], ["3", "3×"]], "1.5", () => {});
        return { element: h("div", {}, field("מהירות", s)), value: () => ({ s: s.value }) };
      },
      outputName: () => "speed.mp3",
      buildArgs: (inName, out, v) => {
        const n = Number(v.s);
        const atempo = n > 2 ? `2.0,atempo=${(n / 2).toFixed(3)}` : String(n);
        return ["-i", inName, "-vn", "-af", `atempo=${atempo}`, "-acodec", "libmp3lame", "-q:a", "4", out];
      },
    }),
  },
  {
    id: "audio-channels",
    cat: "media",
    name: "המרה למונו או סטריאו",
    desc: "מאחד ערוצים למונו (קובץ קטן יותר) או מפצל לסטריאו.",
    tags: ["אודיו", "מונו", "סטריאו"],
    mount: videoTool({
      accept: "audio/*,video/*",
      hint: "בחרו קובץ. מונו מתאים להקלטת דיבור, סטריאו למוזיקה.",
      preview: "audio",
      extraFields: () => {
        const ch = select([["1", "מונו (ערוץ אחד)"], ["2", "סטריאו (שני ערוצים)"]], "1", () => {});
        return { element: h("div", {}, field("ערוצים", ch)), value: () => ({ ch: ch.value }) };
      },
      outputName: () => "channels.mp3",
      buildArgs: (inName, out, v) => ["-i", inName, "-vn", "-ac", String(v.ch), "-acodec", "libmp3lame", "-q:a", "4", out],
    }),
  },
];
