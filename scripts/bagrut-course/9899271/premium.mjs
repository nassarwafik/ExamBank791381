// DS4 (docs/enterprise-ds4-bagrut-solutions.md) — what surrounds each exam question of the book 9899271. The exam files stay as they
// are: the question's words, its checks and its worked program. This layer, written in premium/<exam>.mjs, adds to every question page
//   • first a card: topic, skills, level, which exam, what to read before in «مبنى المعطيات» (899271d);
//   • before the checks: a drawing / a short plan (`before`), which never answers a check;
//   • in the place of the worked program: the «الحل» window — staged hints first, then the idea, the program, a recorded trace, the
//     structure after the run, efficiency, edge cases, usual mistakes, another solution. The window takes the program's block id;
//   • last: an ORIGINAL question of the same kind (`similar`), with its own solution.
// Blocks added here take ids of their own (`_own: "h"` → `-hNN`), so no published block id moves.
import { XTABLE, XH, XNOTE, SOLUTION } from "../../ds-course/dsl.mjs";
import { UNITS as DS_UNITS } from "./lessons-of-ds.mjs";

export const LEVELS = ["متوسط", "متقدّم"];
const own = b => (b._own === "k" ? b : { ...b, _own: "h" });   // "k": the check program (DS6), numbered apart so no «h» id moves
const isSolutionHead = b => b?.type === "heading" && b.text === "الحل المقترح: برنامج كامل";
const isIdea = b => b?.type === "callout" && ["فكرة الحل", "جرّبوا بأنفسكم"].includes(b.title);
const GONE = { _teacher: [] };   // a slot whose block left the page: it keeps its number (scripts/build-bagrut-course.mjs, BGB3 RF4)

/** A program without its `Main`: what the edge cases and the trace run with a `Main` of their own. */
export function withoutMain(code) {
  const at = /^[ \t]*(?:public\s+)?static\s+void\s+Main\s*\(/m.exec(code);
  if (!at) throw new Error("a worked program holds its Main");
  let i = code.indexOf("{", at.index), depth = 0;
  for (; i < code.length; i++) { if (code[i] === "{") depth++; else if (code[i] === "}" && --depth === 0) break; }
  return (code.slice(0, at.index).trimEnd() + "\n" + code.slice(i + 1)).trim();
}

const NUMBER = /^السؤال (\d+)/;
/** One question page with its layer. `u` = the exam, `x` = premium/<exam>.mjs' entry of the question. */
function page(u, p, x) {
  const where = u.title + " / " + p.title;
  for (const k of ["topic", "skills", "level", "read", "before", "hints", "steps", "efficiency", "tests", "mistakes", "similar"]) if (x[k] === undefined) throw new Error(where + ": missing `" + k + "`");
  if (!LEVELS.includes(x.level)) throw new Error(where + ": the level is one of " + LEVELS.join(" / "));
  if (!(x.hints.length >= 2) || !(x.tests.length >= 2)) throw new Error(where + ": two hints and two edge cases at least");
  const official = !/تجريبي/.test(u.title);
  const card = XTABLE(["بطاقة السؤال", ""], [
    ["المصدر", u.title + "، السؤال " + NUMBER.exec(p.title)[1] + (official ? "" : " (تجريبي، ليس بجروت رسميًّا)")],
    ["الموضوع", x.topic], ["المهارات", x.skills.join("، ")], ["المستوى (تقدير الكتاب)", x.level],
    ["راجع قبل الحل", "في كتاب «مبنى المعطيات»: " + x.read.map(id => { const t = DS_UNITS[id]; if (!t) throw new Error(where + ": no page " + id + " in 899271d"); return t; }).join("؛ ")],
  ]);
  const blocks = [own(card)];
  const firstCheck = p.blocks.findIndex(b => b?.type === "practice"), last = p.blocks.length - 1;
  p.blocks.forEach((b, i) => {
    if (i === firstCheck) blocks.push(...x.before.map(own));
    if (i !== last) { blocks.push(isIdea(b) || (b?.type === "table" && b.origin !== "book" && i > firstCheck) ? GONE : isSolutionHead(b) ? { ...b, text: "اكتب حلّك، ثم افتح الحل" } : b); return; }
    if (b.type !== "code" || !("_expect" in b)) throw new Error(where + ": the worked program closes the page");
    const core = withoutMain(b.code);
    const w = SOLUTION({
      title: "حل " + p.title.split(" — ")[0], steps: x.steps, code: b.code, prove: { code: x.tests[0].code ?? core, lib: x.tests[0].lib, run: x.tests[0].run, out: x.tests[0].out }, note: x.note, hints: x.hints, after: x.after, efficiency: x.efficiency,
      tests: x.tests.map(t => ({ code: core, ...t })), mistakes: x.mistakes, alternative: x.alternative, checklist: x.checklist, trace: x.trace ? { code: core, ...x.trace } : undefined,
    });
    blocks.push({ ...w, config: { ...w.config, runs: true }, _program: b });
  });
  blocks.push(...[XH("سؤال مشابه من إعداد الكتاب", 2), XNOTE("ليس سؤال بجروت", "كتبناه على نمط أسئلة البجروت، للتدريب على الفكرة نفسها."), ...x.similar].map(own));
  return { ...p, blocks };
}

export function withPremium(units, layer) {
  return units.map(u => ({
    ...u, lessons: u.lessons.map(l => ({
      ...l, pages: l.pages.map(p => {
        const n = NUMBER.exec(p.title)?.[1];
        const x = n && layer[u.n]?.[n];
        return x ? page(u, p, x) : p;
      }),
    })),
  }));
}
