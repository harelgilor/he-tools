import { h, input, button, field, row, grid, select, toast, downloadBlob } from "../assets/core.js";

export const tools = [
  {
    id: "image-collage",
    cat: "image",
    name: "קולאז' מתמונות",
    desc: "מדביק כמה תמונות לתמונה אחת מסודרת — לרשת, למוצר או לסיכום טיול.",
    tags: ["תמונות", "קולאז'", "collage", "רשת"],
    mount(root) {
      let files = [];
      const info = h("div", { class: "note" });
      const status = h("div", { class: "note" });
      const cols = select([["2", "2 תמונות בשורה"], ["3", "3 בשורה"], ["4", "4 בשורה"]], "2", () => {});
      const width = select([["1200", "1200 פיקסלים"], ["1600", "1600"], ["2000", "2000"]], "1200", () => {});
      const gap = select([["0", "בלי רווח"], ["8", "רווח קטן"], ["20", "רווח גדול"]], "8", () => {});
      const bg = select([["#ffffff", "רקע לבן"], ["#000000", "רקע שחור"], ["#f2f4f8", "רקע אפור בהיר"]], "#ffffff", () => {});
      const result = h("div");
      const picker = h("input", { type: "file", accept: "image/*", class: "input", multiple: "" });
      picker.addEventListener("change", () => {
        files = [...picker.files];
        info.textContent = files.length ? `${files.length} תמונות נבחרו` : "";
      });
      const loadImg = (file) => new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("לא ניתן לקרוא את " + file.name)); };
        img.src = url;
      });
      const run = async () => {
        if (files.length < 2) return toast("בחרו לפחות שתי תמונות", "bad");
        status.textContent = "מרכיב קולאז'…";
        result.replaceChildren();
        try {
          const imgs = [];
          for (const f of files) imgs.push(await loadImg(f));
          const n = Number(cols.value);
          const W = Number(width.value);
          const g = Number(gap.value);
          const cellW = Math.floor((W - g * (n + 1)) / n);
          // גובה התא לפי התמונה הגבוהה ביותר ביחס לרוחב התא
          const cellH = Math.max(...imgs.map((im) => Math.round((im.height / im.width) * cellW)));
          const rows = Math.ceil(imgs.length / n);
          const H = g + rows * (cellH + g);
          const canvas = document.createElement("canvas");
          canvas.width = W;
          canvas.height = H;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = bg.value;
          ctx.fillRect(0, 0, W, H);
          imgs.forEach((im, i) => {
            const r = Math.floor(i / n), c = i % n;
            const x = g + c * (cellW + g), y = g + r * (cellH + g);
            const scale = Math.min(cellW / im.width, cellH / im.height);
            const dw = Math.round(im.width * scale), dh = Math.round(im.height * scale);
            ctx.drawImage(im, x + Math.round((cellW - dw) / 2), y + Math.round((cellH - dh) / 2), dw, dh);
          });
          const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
          const url = URL.createObjectURL(blob);
          result.append(
            h("img", { src: url, style: "max-width:100%;border-radius:12px;margin-top:12px" }),
            row(button("הורדה", () => downloadBlob("collage.png", blob)), h("span", { class: "hint", text: `${W}×${H} · ${(blob.size / 1024).toFixed(0)} ק״ב` })),
          );
          status.textContent = `בוצע. ${imgs.length} תמונות בקולאז'.`;
        } catch (e) {
          status.textContent = "שגיאה: " + e.message;
        }
      };
      root.append(
        h("div", { class: "panel" }, field("תמונות (אפשר לבחור כמה)", picker), info,
          grid(field("עמודות", cols), field("רוחב התמונה", width)),
          grid(field("רווח בין תמונות", gap), field("צבע רקע", bg)),
          row(button("יצירת קולאז'", run)), status),
        h("div", { class: "panel" }, h("h3", { text: "התוצאה" }), result),
        h("div", { class: "note", text: "התמונות נשארות במחשב שלכם — הקולאז' נבנה בדפדפן ולא נשלח לשום מקום." }),
      );
    },
  },
];
