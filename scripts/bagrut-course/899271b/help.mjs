// EDU-11 (docs/enterprise-edu11-staged-help.md) — the staged help of every question page of the exams, and what joins each worked solution.
// `withHelp` puts one block before the first thing to answer or write (`-h01`: no published id moves), and adds the notebook answer, the
// common mistake and the way to verify to the solution the server sends after an answer. A question page without its help stops the build.
import { plain } from "../dsl.mjs";
import official from "./help1.mjs";
import mock1 from "./help2.mjs";
import mock2 from "./help3.mjs";
import { pathOf } from "./connections.mjs";

export const HELP = { ...official, ...mock1, ...mock2 };
/** Where the teaching book 899271 explains it: [unit, lessons…]. `decide` names both lessons, so the reference tells no decision. */
export const LESSONS = {
  words: ["m01", "m01-l03"], dfa: ["m03", "m03-l01"], partial: ["m04", "m04-l03"], decide: ["m06", "m06-l01", "m06-l02"], ops: ["m07", "m07-l01"], clos: ["m07", "m07-l02"],
  pda: ["m08", "m08-l02", "m08-l03"], tmdef: ["m10", "m10-l01"], tmlang: ["m10", "m10-l02"], tmfn: ["m10", "m10-l03"], halt: ["m10", "m10-l04"],
};
export const LESSON_TITLES = {
  "m01-l03": "الأبجدية والكلمة واللغة", "m03-l01": "خطوات البناء", "m04-l03": "الأوتومات الحتمي غير الكامل", "m06-l01": "اللغات المنتظمة", "m06-l02": "اللغات غير المنتظمة",
  "m07-l01": "العمليات على اللغات", "m07-l02": "خصائص الانغلاق للغات المنتظمة", "m08-l02": "مثال: aⁿbⁿ", "m08-l03": "تدريب",
  "m10-l01": "التعريف", "m10-l02": "تمييز لغات", "m10-l03": "حساب دوال", "m10-l04": "التوقف وأطروحة تشرتش وتورنغ",
};
const pad = n => String(n).padStart(2, "0");
const isBuild = b => b?.simulationType === "automaton-design" || b?.simulationType === "machine-design";
const isAnswer = b => b?.type === "practice" || isBuild(b);
const list = words => words.map(w => "`" + (w || "ε") + "`").join("، ");

/** The three parts after the worked solution. `yes` / `no` / `runs` are words the course test runs on the reference machine. */
export function afterText({ book, trap, check, yes, no, runs }) {
  const verify = yes ? "شغّل آلتك على " + list(yes) + " (يجب أن تقبل)، وعلى " + list(no) + " (يجب أن ترفض)." : runs ? "شغّل آلتك على " + list(runs) + "، وقارن ما بين علامتي `$` بالجواب الذي تحسبه بيدك." : check;
  return [book && "الإجابة في دفتر الامتحان: " + book, trap && "خطأ شائع: " + trap, verify && "كيف تتحقّق؟ " + verify].filter(Boolean).map(s => "\n\n" + plain(s)).join("");
}
function helpBlock(id, entry, blocks) {
  const [lesson, hint, asked, plan, why] = entry, [unit, ...lessons] = LESSONS[lesson];
  const written = blocks.find(b => b?.guidedType === "write-reasoning");
  return {
    _own: "h", type: "guided", guidedType: "staged-help", version: 1, origin: "teacher-enrichment", title: "مساعدة على مراحل",
    // the stages are in `config`, which the assistant's index does not read: a hint is no explanation to answer from, and must not outrank the question (help.edu11.test.ts)
    steps: [{ id: "s1", text: [{ text: "تلميح" }] }],
    capabilities: { reset: true, interactive: true },
    config: { kind: written ? written.config.kind : blocks.some(isBuild) ? "build" : "short", stages: [hint, asked, plan].map(t => ({ text: plain(t) })), why: { text: plain(why) }, lesson: { text: "الوحدة " + Number(unit.slice(1)) + ": " + lessons.map(l => "«" + LESSON_TITLES[l] + "»").join(" و") }, path: pathOf(id, lesson) },
    fallback: { text: "المساعدة غير متوفرة الآن." },
  };
}
export function withHelp(units) {
  const used = new Set();
  const out = units.map(u => ({ ...u, lessons: u.lessons.map((l, li) => ({ ...l, pages: l.pages.map((p, pi) => {
    const id = "m" + pad(u.n) + "-l" + pad(li + 1) + "-p" + pad(pi + 1), entry = HELP[id];
    if (!p.blocks.some(isAnswer)) return p;
    if (!entry) throw new Error("a question page without its staged help: " + id + " " + p.title);
    used.add(id);
    const after = { ...entry[5] };
    let n = 0;
    const blocks = p.blocks.map(b => {
      if (b?._net || b?._own) return b;
      const no = "b" + pad(++n), add = after[no];
      if (!add) return b;
      delete after[no];
      if (!isAnswer(b)) throw new Error("no answer to join: " + id + " " + no);
      const join = fb => ({ ...fb, explanation: fb.explanation + afterText(add) });
      return b.type === "practice" ? { ...b, question: { ...b.question, feedback: join(b.question.feedback) } } : { ...b, config: { ...b.config, feedback: join(b.config.feedback) } };
    });
    if (Object.keys(after).length) throw new Error("no such answer: " + id + " " + Object.keys(after));
    blocks.splice(blocks.findIndex(b => isAnswer(b) || b?._own === "w"), 0, helpBlock(id, entry, p.blocks));
    return { ...p, blocks };
  }) })) }));
  const left = Object.keys(HELP).filter(id => !used.has(id));
  if (left.length) throw new Error("staged help of no question page: " + left);
  return out;
}
