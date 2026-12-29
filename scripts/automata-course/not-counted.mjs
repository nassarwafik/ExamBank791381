// EDU-03 — the pages this programme added to the published book. Their exercises are judged and explained like the others, but they are not
// counted in the unit's Strength: round(completed / counted × 20) would take points from a learner who had finished the unit before.
import { FRAME_PAGE_IDS } from "./structure.mjs";
import { WORKED_PAGE_IDS } from "./worked.mjs";
import { STAR_PAGE_ID } from "./figures.mjs";
import { LEVEL_PAGE_IDS } from "./levels.mjs";

export const NOT_COUNTED_PAGE_IDS = new Set([
  "m03-l02-p03", "m03-l02-p04",                                                                   // EDU-05, the lesson «تحوي aa»
  "m06-l02-p04", "m06-l02-p05", "m06-l02-p06", "m06-l02-p07", "m06-l02-p08", "m06-l02-p09",       // EDU-10, writing a proof
  "m07-l02-p07", "m07-l02-p08", "m07-l02-p09", "m07-l02-p10",
  ...WORKED_PAGE_IDS,                                                                             // EDU-03, worked examples
  STAR_PAGE_ID,                                                                                   // EDU-04, the star (enrichment)
  ...LEVEL_PAGE_IDS,                                                                              // EDU-08, the pages of levels
  ...FRAME_PAGE_IDS,                                                                              // EDU-02, opening and closing pages
]);
const JUDGED = b => b.type === "practice" || b.type === "practice-table" || (b.type === "simulation" && /^(automaton|machine)-design$/.test(b.simulationType));
/** A block as published on page `pid`. */
export const asCounted = (pid, b) => (NOT_COUNTED_PAGE_IDS.has(pid) && JUDGED(b) ? { ...b, studyEligible: false } : b);
