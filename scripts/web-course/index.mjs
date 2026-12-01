// WL — the course «883589W»: its identity, its main chapters (the overview's sections) and its units (sub-chapters) in reading order.
import u01 from "./u01.mjs";
import u02 from "./u02.mjs";

export const COURSE = {
  id: "883589w",
  title: "883589W — لغات الويب وقواعد البيانات",
  subject: "مشروع 883589",
  sourceNote: "مادة من إعداد المعلّم لمشروع 883589 (ليست من كتاب)",
  batches: [
    { id: "intro", label: "المقدّمة", units: [1] },
    // the ids are the skin's colour families (courseTheme.ts THEME_TONES): one colour per main chapter
    { id: "b1", label: "الفصل 1 · SQL — قواعد البيانات", units: [2] },
  ],
};

export const UNITS = [u01, u02];
