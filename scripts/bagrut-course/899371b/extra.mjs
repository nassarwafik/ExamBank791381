// CS4 (docs/enterprise-cs4-bagrut-899371b.md) — what the book adds to every question of the exams, kept apart from the exam files (extra/<exam>.mjs):
//   • a one-line card (level, topic, skills) and «مساعدة على مراحل» before the first answer — they tell no answer and no decision;
//   • `after`: the notebook answer, a common mistake and a way to verify, joined to ONE answer's explanation (the server sends it after that answer);
//   • `cases`: inputs with their expected results, to try the learner's own program on (each one is run: scripts/prove-bagrut-csharp.mjs). They come
//     with the worked program, because a case may decide an answer of the same page;
//   • the worked program, its idea and the alternative one leave the page's body: they join the LAST answer's explanation, so the server sends them
//     only after the learner answers it (the owner's instruction of 2026-12-29: no solution before its stage, in the API's answers too);
//   • an original question like it, on a page of its own at the end of the exam (never the exam's words), and the exam's map of topics.
// Nothing here moves a published id: an added block takes an id of its own (`-hNN`, `-tNN`), the removed program was the last block of its page.
import traceProofs from "./trace-proofs.mjs";
import { plain, dedent, HEAD, NOTE, ASK, TABLE, Q } from "../dsl.mjs";
import { TOPICS, LEVELS, REVIEW, pathOf, placeOf } from "./paths.mjs";

const pad = n => String(n).padStart(2, "0");
const own = b => ({ _own: "t", origin: "teacher-enrichment", ...b });
const isAnswer = b => b?.type === "practice";
const isProgram = b => b?.type === "code" && "_expect" in b;
export const SOLUTION_TITLE = "الحل المقترح: برنامج كامل", ALT_TITLE = "حل آخر", CASES_TITLE = "جرّب برنامجك على هذه الحالات", REVIEW_TITLE = "راجع الكود الذي كتبته";
export const NOTICE = "اكتبوا حلّكم أولًا في «محرّر C#» (شريط أدوات الكتاب) وجرّبوه. فكرة الحل والبرنامج الكامل وحالات للتجربة تظهر تحت **آخر سؤال فحص** في هذه الصفحة، بعد أن تجيبوا عنه.";

/** A program inside an explanation: the Reader shows it as a C# panel (src/learning/reader/SolutionText.tsx). */
const fence = code => "```csharp\n" + dedent(code) + "\n```";
const FENCED = /```/;
/** The text the learner gets with the last answer: the idea, the program, and another way when it is worth it. */
function solutionText(idea, code, topic, alt, cases) {
  if (FENCED.test(code) || FENCED.test(alt?.code ?? "")) throw new Error("a worked program holds a fence");
  return "\n\n### " + SOLUTION_TITLE + "\n" + idea + "\n" + fence(code) + (alt ? "\n### " + ALT_TITLE + "\n" + plain(alt.idea) + "\n" + fence(alt.code) : "") + (cases ? "\n### " + (cases.title?.startsWith(CASES_TITLE) ? plain(cases.title) : CASES_TITLE + (cases.title ? "\n" + plain(cases.title) : "")) + "\n" + caseRows(cases).map(([call, gives, why]) => [call, gives, plain(why)].join("\t")).join("\n") : "")
    + "\n### " + REVIEW_TITLE + "\n" + REVIEW[topic].map((r, i) => (i + 1) + ". " + plain(r)).join("\n");
}
/** The three parts after the worked solution of one answer. */
export const afterText = ({ book, trap, check }) =>
  [book && "الإجابة في دفتر الامتحان: " + book, trap && "خطأ شائع: " + trap, check && "كيف تتحقّق؟ " + check].filter(Boolean).map(s => "\n\n" + plain(s)).join("");
const explain = (b, more) => ({ ...b, question: { ...b.question, feedback: { ...b.question.feedback, explanation: b.question.feedback.explanation + more } } });

export function caseRows(cases) { return cases.rows.map(([call, gives, why]) => [call === "" ? "—" : call.replace(/\n/g, " ⏎ "), gives.replace(/\n/g, " ⏎ "), why]); }

const splitAt = t => { const k = t.indexOf("\n\n### "); return k < 0 ? [t, ""] : [t.slice(0, k), t.slice(k)]; };

function helpBlock(e) {
  const [, kind] = TOPICS[e.topic];
  return {
    _own: "h", type: "guided", revision: true, guidedType: "staged-help", version: 1, origin: "teacher-enrichment", title: "مساعدة على مراحل",
    steps: [{ id: "s1", text: [{ text: "تلميح" }] }], capabilities: { reset: true, interactive: true },
    config: { kind: e.kind ?? kind, stages: [e.hint, e.asked, e.plan].map(t => ({ text: plain(t) })), why: { text: plain(e.why) }, lesson: { text: placeOf(TOPICS[e.topic][2]) }, path: pathOf(e.topic), book: "أسس علم الحاسوب 899371" },
    fallback: { text: "المساعدة غير متوفرة الآن." },
  };
}
const cardOf = e => own({ type: "text", revision: true, spans: [{ text: "المستوى: ", style: "strong" }, { text: LEVELS[e.level] + ". " }, { text: "الموضوع: ", style: "strong" }, { text: plain(TOPICS[e.topic][0]) + ". " }, { text: "المهارات: ", style: "strong" }, { text: e.skills.map(plain).join("، ") + "." }] });

/** One question page with its additions. */
function questionPage(p, e, where, traceProof) {
  for (const k of ["topic", "level", "skills", "hint", "asked", "plan", "why", "after", "similar"]) if (e[k] === undefined) throw new Error(where + ": «" + k + "» is missing");
  if (!TOPICS[e.topic] || !LEVELS[e.level] || !e.skills.length) throw new Error(where + ": unknown topic or level");
  const [head, note, program] = p.blocks.slice(-3);
  if (head?.type !== "heading" || note?.type !== "callout" || !isProgram(program)) throw new Error(where + ": the page must end with the worked program");
  const after = { ...e.after }, last = p.blocks.findLastIndex(isAnswer);
  const blocks = p.blocks.slice(0, -3).map((b, i) => {
    const no = "b" + pad(i + 1), add = after[no];
    if (add) { delete after[no]; if (!isAnswer(b)) throw new Error(where + ": no answer to join: " + no); b = explain(b, afterText(add)); }
    return i === last ? explain(b, solutionText(ideaOf(note), program.code, e.topic, e.alt, e.cases)) : b;
  });
  // `later`: an answer whose explanation holds the answer of a later question of the page keeps a short one; its whole explanation joins that later answer
  for (const [no, { to, text }] of Object.entries(e.later ?? {})) {
    const i = Number(no.slice(1)) - 1, j = Number(to.slice(1)) - 1, whole = blocks[i].question.feedback.explanation;
    if (!isAnswer(blocks[j]) || j <= i) throw new Error(where + ": no later answer: " + to);
    blocks[i] = { ...blocks[i], question: { ...blocks[i].question, feedback: { ...blocks[i].question.feedback, explanation: plain(text) } } };
    const [said, solution] = splitAt(blocks[j].question.feedback.explanation);
    blocks[j] = { ...blocks[j], question: { ...blocks[j].question, feedback: { ...blocks[j].question.feedback, explanation: said + "\n\nالتتبّع كاملًا:\n" + whole + solution } } };
  }
  if (Object.keys(after).length) throw new Error(where + ": no such answer: " + Object.keys(after));
  const trace = e.trace ? [own({ type: "practice-table", studyEligible: false, caption: plain(e.trace.title), headers: e.trace.headers.map(codeHead), rows: e.trace.rows.map(r => r.map(c => (typeof c === "string" ? c : { kind: "select", options: c.options, key: c.key }))), columnDirs: e.trace.headers.map(() => "ltr") })] : [];
  if (Boolean(e.trace) !== Boolean(traceProof)) throw new Error(where + ": a trace table needs its proof (trace-proofs.mjs), and only it");
  if (trace[0]) trace[0]._proof = { code: traceProof, expect: e.trace.rows.map(r => r.map(c => (typeof c === "string" ? c : c.key)).join("|")).join("\n") };
  blocks.splice(blocks.findIndex(isAnswer), 0, helpBlock(e), ...trace);
  return { ...p, blocks: [cardOf(e), ...blocks, HEAD(SOLUTION_TITLE), { ...NOTE("كيف ترى الحل؟", NOTICE), _worked: program, ...(e.alt ? { _alt: e.alt } : {}), ...(e.cases ? { _cases: e.cases } : {}) }] };
}
/** A table head that is code (no Arabic letter, a sign beside a name) keeps its left-to-right order in the right-to-left head: «GetName()», not «()GetName». */
export const codeHead = h => (/[\u0600-\u06FF]/.test(h) || /^\w*$/.test(h) ? h : "\u2066" + h + "\u2069");
const LTR = t => "\u2066" + t + "\u2069";
/** The note was printed ABOVE the program; now it comes after the answer, so its call to write first (said by NOTICE) is left out. */
const BEFORE_ANSWER = /\s*اكتبوا حلّكم أولًا في «محرّر [^»]*»[^]*$/;
/** The published note as an explanation's text: its left-to-right runs keep their isolation. */
const ideaOf = note => note.spans.map(s => (s.dir === "ltr" ? LTR(s.text) : s.text.replace(/C#/g, LTR("C#")))).join("").replace(BEFORE_ANSWER, "").trim();

/** «تدريب على السؤال N»: an original question of the book. A question to write a program for gives its solution with its last answer. */
function similarPage(p, s, where, topic) {
  const n = /^السؤال (\d+)/.exec(p.title)?.[1];
  if (!s.title || !s.blocks?.some(isAnswer)) throw new Error(where + ": the similar question needs a title and an answer to check");
  if (!s.solution === !s.proof) throw new Error(where + ": the similar question has either a `solution` (shown after the answer) or a `proof` (its answer, printed)");
  const last = s.blocks.findLastIndex(isAnswer);
  const blocks = s.blocks.map((b, i) => (isAnswer(b) ? { ...(i === last && s.solution ? explain(b, solutionText(plain(s.solution.idea), s.solution.code, topic)) : b), studyEligible: false } : b));
  if (blocks.some(b => b.origin !== "teacher-enrichment")) throw new Error(where + ": a similar question prints nothing as the exam's");
  const proof = s.solution ?? s.proof;
  return Q("تدريب على السؤال " + n + " — " + s.title, p.pdf, [{ ...ASK("هذا سؤال من إعداد الكتاب، على نمط السؤال " + n + ". ليس من الامتحان."), _proof: { code: dedent(proof.code), expect: proof.expect, stdin: proof.stdin } }, ...blocks], { own: true });
}

/** `extra`: by the exam's module number, { "l02-p01": entry } (extra/index.mjs). */
export function withExtra(units, extra) {
  return units.map(u => {
    const entries = { ...extra[u.n] }, map = [], similar = [];
    const lessons = u.lessons.map((l, li) => ({ ...l, pages: l.pages.map((p, pi) => {
      const id = "l" + pad(li + 1) + "-p" + pad(pi + 1), where = "m" + pad(u.n) + "-" + id, e = entries[id];
      if (!p.blocks.some(isAnswer)) return p;
      if (!e) throw new Error("a question page without its additions: " + where + " " + p.title);
      delete entries[id];
      const cut = p.title.indexOf(" — ");
      map.push([p.title.slice(0, cut), p.title.slice(cut + 3), TOPICS[e.topic][0], LEVELS[e.level], placeOf(TOPICS[e.topic][2])]);
      similar.push(similarPage(p, e.similar, where, e.topic));
      return questionPage(p, e, where, traceProofs["m" + pad(u.n)]?.[id]);
    }) }));
    if (Object.keys(entries).length) throw new Error("additions of no question page: m" + pad(u.n) + " " + Object.keys(entries));
    const about = Q("خريطة الأسئلة: الموضوع والمستوى", 1, [
      ASK("اختر من هنا ما تتدرّب عليه. إذا كان الموضوع صعبًا عليك، فابدأ بصفحته في كتاب «أسس علم الحاسوب 899371»، إذا كان مفتوحًا لصفّك."),
      { ...TABLE(["السؤال", "العنوان", "الموضوع", "المستوى", "راجع في كتاب الشرح"], map, { solver: true }), caption: "أسئلة " + u.title },
      ASK("المستوى تقدير من إعداد الكتاب للمراجعة، وليس من الامتحان. بعد كل سؤال من الامتحان، حلّ السؤال المشابه له في الصفحات التالية."),
    ], { own: true });
    return { ...u, lessons: [...lessons, { title: "تدريب مشابه", pages: [about, ...similar].map(p => ({ ...p, revision: true })) }] };
  });
}
