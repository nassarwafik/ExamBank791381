// AUTO-A2 — the course «الوحدة الخامسة: الأتمتة»: its identity, its overview sections and its units in reading order.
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
import { withChecks } from "./checks.mjs";
import { withFrame } from "./structure.mjs";
import { withFigures } from "./figures.mjs";
import { withLevels } from "./levels.mjs";
import { withExperience } from "./experience.mjs";
import { withSynonyms } from "./synonyms.mjs";

export const COURSE = {
  id: "899271",
  title: "الأتمتة",
  subject: "علم الحاسوب",
  batches: [
    { id: "intro", label: "الكلمات واللغات", units: [1] },
    { id: "b1", label: "الأوتومات المنتهي الحتمي", units: [2, 3, 4] },
    { id: "b2", label: "غير الحتمي واللغات المنتظمة", units: [5, 6, 7] },
    { id: "b3", label: "أوتومات المكدّس", units: [8, 9] },
    { id: "b4", label: "آلة تورنغ", units: [10] },
    { id: "summary", label: "مراجعة وأسئلة بجروت", units: [11] },
  ],
};

/** The units as authored, each with its opening and closing page (EDU-02, structure.mjs) a check on every teaching page (EDU-07, checks.mjs)
 *  the figures beside the ideas they show (EDU-04, figures.mjs), a page of levels before the exercises (EDU-08, levels.mjs), and the guide
 *  to the book with its boxes named by what they say (EDU-15, experience.mjs), and after it the table of the terms the exam writes otherwise
 *  (EDU-17, synonyms.mjs). */
export const UNITS = withSynonyms(withExperience(withLevels(withFigures(withChecks(withFrame([u01, u02, u03, u04, u05, u06, u07, u08, u09, u10, u11]))))));
