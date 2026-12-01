// WL — the course «883589W»: its identity, its main chapters (the overview's sections) and its units (sub-chapters) in reading order.
import u01 from "./u01.mjs";
import u02 from "./u02.mjs";
import u03 from "./u03.mjs";
import u04 from "./u04.mjs";
import u05 from "./u05.mjs";
import u06 from "./u06.mjs";
import u07 from "./u07.mjs";
import u08 from "./u08.mjs";
import u09 from "./u09.mjs";
import u10 from "./u10.mjs";
import u11 from "./u11.mjs";
import u12 from "./u12.mjs";
import u13 from "./u13.mjs";
import u14 from "./u14.mjs";
import u15 from "./u15.mjs";
import u16 from "./u16.mjs";
import u17 from "./u17.mjs";
import u18 from "./u18.mjs";
import u19 from "./u19.mjs";
import u20 from "./u20.mjs";
import u21 from "./u21.mjs";
import u22 from "./u22.mjs";
import u23 from "./u23.mjs";
import u24 from "./u24.mjs";

export const COURSE = {
  id: "883589w",
  title: "883589W — لغات الويب وقواعد البيانات",
  subject: "مشروع 883589",
  sourceNote: "مادة من إعداد المعلّم لمشروع 883589 (ليست من كتاب)",
  // Main chapters. The ids are the skin's colour families (courseTheme.ts THEME_TONES): one colour per main chapter.
  batches: [
    { id: "intro", label: "المقدّمة", units: [1] },
    { id: "b1", label: "الفصل 1 · SQL — قواعد البيانات", units: [2, 3, 4, 5, 6, 7, 8, 9] },
    { id: "b2", label: "الفصل 2 · XML", units: [10, 11, 12] },
    { id: "b3", label: "الفصل 3 · HTML", units: [13, 14, 15, 16, 17] },
    { id: "b4", label: "الفصل 4 · CSS", units: [18, 19, 20, 21, 22] },
    { id: "summary", label: "الفصل 5 · من الجدول إلى الصفحة", units: [23] },
    // owner request 2026-12-01: a short chapter on data validation (HTML · C# · SQL · Regex with its simulator)
    { id: "b5", label: "الفصل 6 · التحقق من صحة المعطيات", units: [24] },
  ],
};

export const UNITS = [u01, u02, u03, u04, u05, u06, u07, u08, u09, u10, u11, u12, u13, u14, u15, u16, u17, u18, u19, u20, u21, u22, u23, u24];
