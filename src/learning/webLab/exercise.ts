// WL (docs/enterprise-883589-web-languages-plan.md §4.1, §8) — what the three editors' exercises have in common.
//
// An editor block's `config` is DATA written in the course content. It is read STRICTLY: any shape this code does not expect gives
// null, and the activity then shows its static fallback («غير متوفّر حاليًا») instead of guessing. An exercise is PRACTICE: its
// goals are checked here in the page, nothing is stored or sent, and no mark comes of it.

/** example = code to run and change freely · task = goals to reach (ticked as the learner types). */
export type ExerciseMode = "example" | "task";
export type ExerciseFrame = { mode: ExerciseMode; intro?: string; hints: string[] };

export const isStr = (v: unknown): v is string => typeof v === "string";
export const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
export const optional = <T>(v: unknown, ok: (v: unknown) => v is T): v is T | undefined => v === undefined || ok(v);
export const onlyKeys = (o: Record<string, unknown>, keys: readonly string[]) => Object.keys(o).every(k => keys.includes(k));

/** mode / intro / hints of any editor config; null when they are not what they should be. */
export function readFrame(c: Record<string, unknown>): ExerciseFrame | null {
  if (c.mode !== "example" && c.mode !== "task") return null;
  if (!optional(c.intro, (v): v is string => isText(v, 600))) return null;
  const hints = c.hints === undefined ? [] : c.hints;
  if (!Array.isArray(hints) || hints.length > 4 || !hints.every(h => isText(h, 300) && h.trim())) return null;
  return { mode: c.mode, ...(c.intro ? { intro: c.intro as string } : {}), hints: hints as string[] };
}
/** Goals: 1–8 for a task, none for an example. Each goal object goes through `one`. */
export function readGoals<G>(c: Record<string, unknown>, mode: ExerciseMode, one: (g: Record<string, unknown>) => G | null): G[] | null {
  if (c.goals === undefined) return mode === "task" ? null : [];
  if (!Array.isArray(c.goals) || c.goals.length > 8 || (mode === "task" && !c.goals.length) || (mode === "example" && c.goals.length)) return null;
  const out: G[] = [];
  for (const g of c.goals) {
    if (!isObj(g) || !isText(g.label, 200) || !g.label.trim()) return null;
    const read = one(g);
    if (!read) return null;
    out.push(read);
  }
  return out;
}
