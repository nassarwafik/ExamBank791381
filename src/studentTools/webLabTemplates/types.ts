// WL-T (docs/enterprise-883589-web-languages-plan.md §16) — a ready TEMPLATE of the tool bar's SQL, XML or HTML + CSS editor: a
// complete text the learner loads with one press, runs at once and then changes. Pure data, in each tool's own lazy chunk.
/** A title or a note is shown as a right-to-left line: its `…` code is kept left-to-right with the isolates U+2066 … U+2069
 *  (WL-B, §18 — as the course's own plain strings; «@village» would otherwise be drawn «village@»). */
export const iso = (s: string): string => s.replace(/`([^`]+)`/g, "\u2066$1\u2069");

export type EditorTemplate = Readonly<{
  /** stable, unique in its list */
  id: string;
  /** the group heading it is listed under */
  group: string;
  title: string;
  /** one line: what it shows */
  note: string;
  text: string;
  /** a document or a script that is wrong ON PURPOSE (to fix, or to see the database refuse it) */
  mistake?: true;
}>;
