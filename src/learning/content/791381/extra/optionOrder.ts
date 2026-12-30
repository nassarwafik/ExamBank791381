// NET5 (docs/enterprise-net5-practice.md) — the audit found the right answer standing first in most choice questions of the book: a
// student who always presses the first option looks as if they knew. The options keep their ids, their text and their key; only the order
// shown changes, always to the same one, chosen from the question's own id. A question whose options are already in a meaningful order
// (numbers going up or down) keeps it.
import type { ContentBlock, ContentModule, PracticeOption } from "../../types";

/** A small, stable hash (FNV-1a). */
function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; }

const number = (s: string) => (/^[\u2066-\u2069\s]*\d+(?:\.\d+)?[\u2066-\u2069\s]*$/.test(s) ? parseFloat(s.replace(/[^\d.]/g, "")) : NaN);
export function inOrder(options: readonly PracticeOption[]): boolean {
  const n = options.map(o => number(o.text));
  return n.every(x => !Number.isNaN(x)) && (n.every((x, i) => !i || x > n[i - 1]) || n.every((x, i) => !i || x < n[i - 1]));
}

/** The options in an order picked by the question's id and their own, whichever of them is right. */
export function placeOptions(blockId: string, options: PracticeOption[]): PracticeOption[] {
  if (options.length < 3 || options.filter(o => o.correct).length !== 1 || inOrder(options)) return options;
  // Every option is placed by its id alone: moving only the right one would show it by the order of the ids.
  const place = (o: PracticeOption) => hash(o.id.slice(-1) + blockId);
  return [...options].sort((x, y) => place(x) - place(y));
}

const placed = (b: ContentBlock): ContentBlock =>
  b.type === "practice" && b.question.kind === "multipleChoice" ? { ...b, question: { ...b.question, options: placeOptions(b.id, b.question.options) } } : b;

export const withPlacedOptions = (m: ContentModule): ContentModule => ({ ...m, lessons: m.lessons.map(l => ({ ...l, pages: l.pages.map(p => ({ ...p, blocks: p.blocks.map(placed) })) })) });
