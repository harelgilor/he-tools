import { h, input, field, row, grid, select } from "../assets/core.js";
import { videoTool } from "./video.js";

const POS = [["br", "למטה מימין"], ["bl", "למטה משמאל"], ["tr", "למעלה מימין"], ["tl", "למעלה משמאל"], ["c", "במרכז"]];
const posExpr = (p, m = 20) => ({
  br: `W-w-${m}:H-h-${m}`,
  bl: `${m}:H-h-${m}`,
  tr: `W-w-${m}:${m}`,
  tl: `${m}:${m}`,
  c: "(W-w)/2:(H-h)/2",
}[p] || `W-w-${m}:H-h-${m}`);

export const tools = [
  {
    id: "audio-merge",
    cat: "media",
    name: "איחוד קבצי אודיו",
    desc: "מדביק כמה קבצי אודיו לקובץ אחד, לפי הסדר שבו בחרתם.",
    tags: ["אודיו", "איחוד", "merge"],
    mount: videoTool({
      accept: "audio/*",
      multiple: true,
      hint: "בחרו שניים או יותר קבצי אודיו (אפשר עם Ctrl/Shift). הם יתחברו לפי סדר הבחירה.",
      preview: "audio",
      outputName: () => "merged.mp3",
      buildArgs: (names, out) => {
        const args = [];
        names.forEach((n) => args.push("-i", n));
        args.push("-filter_complex", `concat=n=${names.length}:v=0:a=1`, "-acodec", "libmp3lame", "-q:a", "4", out);
        return args;
      },
    }),
  },
  {
    id: "video-merge",
    cat: "media",
    name: "איחוד סרטונים",
    desc: "מדביק כמה סרטונים לסרטון אחד, עם אחידות בגודל ובקצב הפריימים.",
    tags: ["וידאו", "איחוד", "merge"],
    mount: videoTool({
      accept: "video/*",
      multiple: true,
      hint: "בחרו שניים או יותר סרטונים. כולם יותאמו ל-1280×720 עם שוליים, ולכן כדאי שכל הקטעים יהיו עם פסקול.",
      outputName: () => "merged.mp4",
      buildArgs: (names, out) => {
        const args = [];
        names.forEach((n) => args.push("-i", n));
        const parts = names.map((_, i) => `[${i}:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v${i}]`).join(";");
        const chains = names.map((_, i) => `[v${i}][${i}:a]`).join("");
        const filter = `${parts};${chains}concat=n=${names.length}:v=1:a=1[v][a]`;
        args.push("-filter_complex", filter, "-map", "[v]", "-map", "[a]", "-vcodec", "libx264", "-crf", "23", "-preset", "veryfast", "-c:a", "aac", out);
        return args;
      },
    }),
  },
  {
    id: "video-watermark",
    cat: "media",
    name: "סימן מים על וידאו",
    desc: "מניח לוגו או תמונה קטנה על הווידאו בפינה שתבחרו.",
    tags: ["וידאו", "סימן מים", "לוגו", "watermark"],
    mount: videoTool({
      accept: "video/*",
      second: { accept: "image/*", label: "תמונת הלוגו" },
      hint: "בחרו קובץ וידאו, ואז תמונת PNG עם רקע שקוף (לוגו). אפשר לקבוע גודל ומיקום.",
      outputName: () => "watermarked.mp4",
      extraFields: () => {
        const size = select([["0.1", "קטן (10% מרוחב הווידאו)"], ["0.2", "בינוני (20%)"], ["0.3", "גדול (30%)"]], "0.2", () => {});
        const p = select(POS, "br", () => {});
        return { element: h("div", {}, grid(field("גודל הלוגו", size), field("מיקום", p))), value: () => ({ size: size.value, p: p.value }) };
      },
      buildArgs: (inName, out, v, secondName) => [
        "-i", inName, "-i", secondName,
        "-filter_complex", `[0:v][1:v]overlay=${posExpr(v.p)}:format=auto[v]`,
        "-map", "[v]", "-map", "0:a?", "-vcodec", "libx264", "-crf", "23", "-preset", "veryfast", "-c:a", "aac", out,
      ],
    }),
  },
  {
    id: "video-audio-replace",
    cat: "media",
    name: "החלפת פסקול של וידאו",
    desc: "מחליף את הקול בווידאו בקובץ אודיו אחר — מוזיקה, הקראה או הקלטה חדשה.",
    tags: ["וידאו", "אודיו", "פסקול"],
    mount: videoTool({
      accept: "video/*",
      second: { accept: "audio/*", label: "קובץ האודיו החדש" },
      hint: "בחרו קובץ וידאו, ואז קובץ אודיו. האורך ייקבע לפי הקצר מבין השניים.",
      outputName: () => "replaced.mp4",
      buildArgs: (inName, out, v, secondName) => [
        "-i", inName, "-i", secondName,
        "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-shortest", out,
      ],
    }),
  },
  {
    id: "images-to-video",
    cat: "media",
    name: "תמונות לווידאו",
    desc: "הופך כמה תמונות לווידאו עם מעברים — מצגת, מוצר או סיפור קצר לרשת.",
    tags: ["וידאו", "תמונות", "מצגת", "slideshow"],
    mount: videoTool({
      accept: "image/*",
      multiple: true,
      hint: "בחרו כמה תמונות (לפי הסדר שבו תרצו שיופיעו). כל תמונה תוצג במשך הזמן שתקבעו, והתוצאה תהיה MP4.",
      outputName: () => "slideshow.mp4",
      extraFields: () => {
        const sec = input({ type: "number", value: 2, min: 0.5, max: 30, step: 0.5, dir: "ltr" });
        const size = select([["1280:720", "16:9 (1280×720)"], ["1080:1080", "ריבוע (1080×1080)"], ["720:1280", "אנכי (720×1280)"]], "1280:720", () => {});
        return { element: h("div", {}, grid(field("שניות לכל תמונה", sec), field("גודל", size))), value: () => ({ sec: Number(sec.value) || 2, size: size.value }) };
      },
      buildArgs: (names, out, v) => {
        const [w, hgt] = v.size.split(":");
        const args = [];
        names.forEach((n) => args.push("-loop", "1", "-t", String(v.sec), "-i", n));
        const parts = names.map((_, i) => `[${i}:v]scale=${w}:${hgt}:force_original_aspect_ratio=decrease,pad=${w}:${hgt}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v${i}]`).join(";");
        const chains = names.map((_, i) => `[v${i}]`).join("");
        args.push("-filter_complex", `${parts};${chains}concat=n=${names.length}:v=1:a=0[v]`, "-map", "[v]", "-vcodec", "libx264", "-pix_fmt", "yuv420p", "-crf", "23", "-preset", "veryfast", out);
        return args;
      },
    }),
  },
];
