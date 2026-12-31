# ספריות צד-שלישי

שתי הספריות בתיקייה הזו הן בקוד פתוח ברישיון MIT, ומופצות כאן כמו שהן (ללא שינוי).

## pdf-lib

- קובץ: `pdf-lib.min.js` (גרסה 1.17.1, מגיעה עם `@pdf-lib/standard-fonts` ו-`pako` בתוך אותו bundle)
- פרויקט: https://github.com/Hopding/pdf-lib
- רישיון: MIT
- Copyright (c) 2019 Andrew Dillon
- כולל רכיבים של Microsoft Corporation (tslib) ברישיון Apache 2.0, כפי שמופיע בכותרת הקובץ.

## qrcode-generator

- קובץ: `qrcode.min.js` (גרסה 1.4.4)
- פרויקט: http://www.d-project.com/ · https://github.com/kazuhikoarase/qrcode-generator
- רישיון: MIT
- Copyright (c) 2009 Kazuhiko Arase
- "QR Code" הוא סימן מסחר רשום של DENSO WAVE INCORPORATED.

## pdf.js

- קבצים: `pdfjs/pdf.min.mjs`, `pdfjs/pdf.worker.min.mjs` (גרסה 4.10.38)
- פרויקט: https://github.com/mozilla/pdf.js
- רישיון: Apache License 2.0
- Copyright 2024 Mozilla Foundation

## ffmpeg.wasm

- קבצים: `ffmpeg/ffmpeg.js`, `ffmpeg/43.ffmpeg.js`, `ffmpeg/util.js` (גרסה 0.13.0 של `@ffmpeg/ffmpeg` ו-`@ffmpeg/util`)
- פרויקט: https://github.com/ffmpegwasm/ffmpeg.wasm
- רישיון: MIT
- הליבה (`ffmpeg-core`, ~35MB) אינה נכללת במאגר; היא יורדת בזמן ריצה מ-jsDelivr, גם היא ברישיון MIT, ומבוססת על FFmpeg (LGPL/GPL בהתאם לבנייה).

## נוסח רישיון MIT (חל על הספריות ברישיון MIT)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## fontkit + Heebo
- `fontkit.umd.min.js` — @pdf-lib/fontkit 1.1.1, רישיון MIT (https://github.com/Hopding/fontkit).
- `Heebo-Regular.ttf` — פונט Heebo מבית Google Fonts, רישיון SIL Open Font License 1.1 (https://fonts.google.com/specimen/Heebo). משמש למילוי שדות טופס בעברית ב-PDF.

## SheetJS
- `xlsx.full.min.js` — SheetJS Community Edition 0.18.5, רישיון Apache-2.0 (https://sheetjs.com). משמש להמרה בין CSV ל-XLSX.
