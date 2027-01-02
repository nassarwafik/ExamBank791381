import type { BuilderQuestion, BuilderSection } from "../examTypes";
import { questionLabelOf } from "../builder/issueIndex";
import { scenarioOf } from "../scenarioBuilderOps";

// ES3 — where a question added from the bank or the AI goes: right after a question, or first in its section (`afterId` null). The place names
// the question before it, never an index, so it stays the intended one while the dialog is open. Pure; UI state, never exam data.
export type InsertPlace = { sectionId: string; afterId: string | null };
/** What a dialog shows and hands back: the question the batch will follow (null: first in the section) and the same in words. */
export type InsertDestination = { afterId: string | null; text: string };

const lastId = (s: BuilderSection): string | null => s.questions.at(-1)?.examQuestionId ?? null;

/** The place at `index` of a section. Between two questions of one scenario the place is after the scenario's last one: a question that is
 *  not part of a scenario must not split it. */
export function placeAtIndex(section: BuilderSection, index: number): InsertPlace {
  const qs = section.questions;
  let at = Math.max(0, Math.min(index, qs.length));
  const around = at > 0 ? scenarioOf(section, qs[at - 1].examQuestionId) : null;
  if (around) while (at < qs.length && scenarioOf(section, qs[at].examQuestionId)?.id === around.id) at += 1;
  return { sectionId: section.id, afterId: at > 0 ? qs[at - 1].examQuestionId : null };
}

/** The destination in `sectionId` as the exam stands now: the intended place, or the end of the section when the teacher picked another
 *  section or the question it followed is gone. */
export function destinationIn(sections: readonly BuilderSection[], sectionId: string, place: InsertPlace | null): InsertDestination | null {
  const si = sections.findIndex(s => s.id === sectionId);
  if (si < 0) return null;
  const s = sections[si], name = "القسم " + (si + 1) + (s.title?.trim() ? " («" + s.title.trim() + "»)" : "");
  const meant = place?.sectionId === sectionId && (place.afterId === null || s.questions.some(q => q.examQuestionId === place.afterId));
  const afterId = meant ? place.afterId : lastId(s);
  if (!s.questions.length) return { afterId, text: "في " + name + "، وهو فارغ الآن" };
  if (afterId === null) return { afterId, text: "في بداية " + name };
  if (afterId === lastId(s)) return { afterId, text: "في نهاية " + name };
  const qi = s.questions.findIndex(q => q.examQuestionId === afterId);
  return { afterId, text: "بعد السؤال " + questionLabelOf(s.questions[qi].displayNumber, qi) + " في " + name };
}

/** One step: the questions, in their order, right after `afterId` (null: first). Undefined when the section or that question is gone. */
export function insertAfter(sections: BuilderSection[], sectionId: string, afterId: string | null, questions: readonly BuilderQuestion[]): BuilderSection[] | undefined {
  const s = sections.find(x => x.id === sectionId);
  const before = afterId === null ? -1 : s ? s.questions.findIndex(q => q.examQuestionId === afterId) : -1;
  if (!s || (afterId !== null && before < 0)) return undefined;
  return sections.map(x => (x === s ? { ...s, questions: [...s.questions.slice(0, before + 1), ...questions, ...s.questions.slice(before + 1)] } : x));
}
