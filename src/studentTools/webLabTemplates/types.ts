// WL-T (docs/enterprise-883589-web-languages-plan.md §16) — a ready TEMPLATE of the tool bar's SQL, XML or HTML + CSS editor: a
// complete text the learner loads with one press, runs at once and then changes. Pure data, in each tool's own lazy chunk.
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
