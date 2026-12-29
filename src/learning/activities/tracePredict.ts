// CS2 (docs/enterprise-cs2-visuals-899371.md) — «توقّع قبل التنفيذ» in the C# tracer: the question a step can ask BEFORE it is shown. Pure; the answer
// is always the recorded step's own (csharpTrace.ts), so nothing here interprets C#.
import type { Pair, Step, TraceConfig, Val } from "./csharpTrace";

export type Ask = { kind: "truth"; line: number; expr: string; answer: string } | { kind: "value"; line: number; name: string; answer: string; type: "number" | "text" | "char" } | { kind: "print"; line: number; answer: string };

/** The three speeds of «تشغيل تلقائي». */
export const SPEEDS = [{ name: "بطيء", ms: 2600 }, { name: "عادي", ms: 1500 }, { name: "سريع", ms: 700 }] as const;

const same = (a: Val | undefined, b: Val | undefined) => JSON.stringify(a) === JSON.stringify(b);
const scalar = (p: Pair): p is [string, Extract<Val, { s: string }>] => "s" in p[1];

/** The question for moving from `prev` to `next`: a condition (true or false?), else the one value that changes, else what is printed. Null when the step has nothing a learner
 *  can work out: a random number, a new array or object, two values changing at once. */
export function askFor(cfg: TraceConfig, prev: Step, next: Step): Ask | null {
  if (/\.Next\s*\(|\.NextDouble\s*\(/.test(cfg.lines[next.line - 1] ?? "")) return null;
  const truth = next.evals.find(([, v]) => v.t === "v" && /^(True|False)$/.test(v.s));
  if (truth && scalar(truth)) return { kind: "truth", line: next.line, expr: truth[0], answer: truth[1].s };
  const frame = next.frames[next.frames.length - 1], was = prev.frames.length === next.frames.length ? prev.frames[prev.frames.length - 1] : undefined;
  if (was && was.name === frame.name) {
    const changed = frame.vars.filter(([n, v]) => !same(was.vars.find(p => p[0] === n)?.[1], v));
    if (changed.length === 1 && scalar(changed[0]) && changed[0][1].s.trim()) {
      const [name, v] = changed[0];
      return { kind: "value", line: next.line, name, answer: v.s, type: v.t === "str" ? "text" : v.t === "char" ? "char" : "number" };
    }
    if (changed.length > 1) return null;
  }
  const printed = next.out.startsWith(prev.out) ? next.out.slice(prev.out.length).trim() : "";
  return printed && !printed.includes("\n") && printed.length <= 40 ? { kind: "print", line: next.line, answer: printed } : null;
}

/** Spaces are collapsed, quotes around the whole text are optional, and a real number may be written with a zero more (3.0 for 3). Letters keep their case. */
export function isRight(ask: Ask, said: string): boolean {
  const clean = (s: string) => s.replace(/[\u2066-\u2069\u200E\u200F]/g, "").replace(/\s+/g, " ").trim();
  const a = clean(ask.answer), b = clean(said), bare = b.replace(/^(["'])(.*)\1$/, "$2");
  if (a === b || a === bare) return true;
  const number = /^-?\d+(\.\d+)?$/, typed = b.replace("−", "-");
  return ask.kind !== "truth" && number.test(a) && number.test(typed) && Number(a) === Number(typed);
}
