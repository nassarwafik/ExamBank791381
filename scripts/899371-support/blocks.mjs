// CS1 + CS3 (docs/enterprise-cs1-cs3-899371-support.md) — the SUPPORT pages of the chapters of «أسس علم الحاسوب» (899371), all written for the platform
// (origin "teacher-enrichment"), never the book's words. Each chapter's text is authored in scripts/899371-support/mNN.mjs; convert-899371.mjs
// adds the pages here described, with ids of their own, so no published page, exercise or recorded progress moves:
//   • `mNN-l00-p02` «قبل أن تبدأ الوحدة»: the goals, what to know before, an everyday example and two readiness questions;
//   • the last pages of `mNN-l01` (after «نحلّ معًا»): four examples, from simple to Bagrut level, each explained step by step;
//   • `mNN-l05` «تدريبات متدرّجة»: four pages of exercises, one per level, with two hints before the explanation;
//   • `mNN-l06` «مراجعة الوحدة»: the common mistakes and the chapter's summary.
// Every program, every wrong program's error or output, and every answer that a program prints is proven by a run (prove-899371-support.mjs →
// proofs.json). Checked by the server, never counted in Strength (`studyEligible: false`): the counted exercises stay the ones they were.
import { plain, spans as rich, dedent } from "../web-course/dsl.mjs";

export const SUPPORT_NOTE = "إثراء: صفحات مساندة للفصل (ليست من الكتاب)";
export const LEVEL_NAMES = ["مبتدئ", "متوسّط", "متقدّم", "بمستوى البجروت"];
export const LESSON_TITLES = { levels: "تدريبات متدرّجة", review: "مراجعة الوحدة" };
/** The type of an exercise, as the learner reads it above the question. */
export const TYPES = { choose: "اختر الإجابة", tf: "صحيح أم خطأ؟", output: "ما المخرَج؟", complete: "أكمل الكود", find: "اكتشف الخطأ", fix: "أصلح الكود", arrange: "رتّب الأسطر", trace: "جدول متابعة", write: "اكتب برنامجًا", match: "صل بين المتناسبين" };
/** Rich text, refused like a plain string when code stands outside `…` (dsl.mjs). */
const spans = md => { plain(md); return rich(md).map(s => (s.dir === "ltr" && !s.style ? { ...s, style: "code" } : s)); };
const pad = n => String(n).padStart(2, "0");
const enr = b => ({ origin: "teacher-enrichment", ...b });
const text = md => enr({ type: "text", spans: spans(md) });
const heading = (t, level = 3) => enr({ type: "heading", level, text: plain(t) });
const code = c => enr({ type: "code", language: "csharp", dir: "ltr", code: dedent(c) });
const list = (items, variant) => enr({ type: "list", variant, items: items.map((t, i) => ({ id: "i" + (i + 1), text: spans(t) })) });
/** A table head that is code (no Arabic letter, a sign beside a name) keeps its left-to-right order in the right-to-left head: «GetName()», not «()GetName». */
const head = h => (/[\u0600-\u06FF]/.test(h) || /^\w*$/.test(h) ? h : "\u2066" + h + "\u2069");
const table = (headers, rows, dirs, caption) => enr({ type: "table", ...(caption ? { caption: plain(caption) } : {}), headers: headers.map(head), rows, columnDirs: dirs });
const output = out => enr({ type: "code", language: "text", dir: "ltr", code: out });
const fence = c => "```csharp\n" + dedent(c) + "\n```";

/** «راجع الكود الذي كتبته», by chapter: what to look for in one's own program. It comes with the worked program, after the answer. */
const REVIEW = {
  m01: ["كل متغيّر عُرّف بنوع يناسب قيمته.", "كل أمر ينتهي بفاصلة منقوطة.", "النصّ بين علامتين مزدوجتين، والمتغيّر بلا علامات."],
  m02: ["القوسان يحدّدان ما يُحسب أوّلًا.", "القسمة بين عددين صحيحين مقصودة، أو أحد العددين `double`.", "المقارنة بعلامتين `==`، والحفظ بعلامة واحدة."],
  m03: ["اسم الدالّة يبدأ بـ `Math.`، والحروف الكبيرة في مكانها.", "ناتج الدالّة محفوظ في متغيّر أو مطبوع.", "النوع يناسب الناتج: `Math.Sqrt` و`Math.Pow` تعيدان `double`."],
  m04: ["كل حدّ في السؤال له شرط، مع `=` أو بدونه كما كُتب.", "كل قيمة تصل إلى فرع واحد فقط.", "جرّبت القيم التي تقع على الحدود."],
  m05: ["الحلقة تبدأ وتنتهي في المكان الصحيح، لا قبله ولا بعده بواحد.", "العدّاد والمجمّع معرّفان قبل الحلقة.", "الطباعة الأخيرة بعد الحلقة، لا داخلها."],
  m06: ["شيء ما يتغيّر داخل الحلقة، فتتوقّف في النهاية.", "القيمة الخاصّة التي تنهي الاستقبال لا تدخل في الحساب.", "العدّاد والمجمّع معرّفان قبل الحلقة."],
  m07: ["رأس العمليّة مطابق للسؤال: الاسم، ونوع القيمة المعادة، والبارامترات بالترتيب.", "كل طريق في العمليّة يصل إلى `return`.", "`Main` يستعمل القيمة المعادة، ولا يحسبها من جديد."],
  m08: ["الحلقة تمرّ من 0 حتى `s.Length - 1`.", "الرمز بين علامتين مفردتين، والنصّ بين علامتين مزدوجتين.", "النصّ الجديد محفوظ، لأنّ النصّ الأصلي لا يتغيّر."],
  m09: ["الحلقة لا تخرج من المصفوفة، حتى عند فحص `a[i + 1]`.", "الأكبر أو الأصغر يبدأ من `a[0]`.", "`i` هو المكان، و`a[i]` هو القيمة."],
  m10: ["الصفوف من `GetLength(0)` والأعمدة من `GetLength(1)`.", "المؤشّر الأوّل للصفّ والثاني للعمود، في كل سطر.", "المجمّع الخاصّ بصفّ واحد يعود إلى 0 في بداية كل صفّ."],
  m11: ["الصفات `private`، والوصول إليها بعمليّات عامّة.", "العمليّة البنّاءة باسم الفئة، بلا نوع إعادة.", "أنشأت المصفوفة، وأنشأت كل كائن فيها، قبل استعماله."],
};

/** Seeded order that is never the authored one. */
function shuffled(n, seed) {
  let h = 2166136261;
  for (const ch of seed) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const idx = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 13), 1540483477) >>> 0; const j = h % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  if (n > 1 && idx.every((v, i) => v === i)) idx.push(idx.shift());
  return idx;
}
/** One exercise → its blocks (no ids yet). `seed`: its place, so a re-run never moves an option. */
export function exercise(it, seed) {
  if (!TYPES[it.type]) throw new Error(seed + ": unknown type " + it.type);
  if (!it.why?.trim() || (it.hints?.length !== 2)) throw new Error(seed + ": an exercise needs its explanation and two hints");
  const shown = it.code ? [code(it.code)] : [];
  if (it.type === "trace") return [text(it.ask), ...shown, enr({ type: "practice-table", studyEligible: false, headers: it.headers.map(head), rows: it.rows.map(r => r.map(c => (typeof c === "string" ? c : { kind: "select", options: c.options, key: c.key }))), columnDirs: it.headers.map(() => "ltr"), feedback: { hints: it.hints.map(plain), explanation: plain(dedent(it.why)) } })];
  const solution = it.solution ? "\n\n### الحل المقترح: برنامج كامل\n" + plain(it.solution.idea) + "\n" + fence(it.solution.code) + "\n\n### راجع الكود الذي كتبته\n" + REVIEW[seed.slice(0, 3)].map((r, i) => (i + 1) + ". " + plain(r)).join("\n") : "";
  const feedback = { incorrectFeedback: plain(it.wrong ?? "راجع التلميح، ثم حاول مرّة أخرى."), hints: it.hints.map(plain), explanation: plain(dedent(it.why)) + solution };
  const prompt = plain(it.ask);
  let question;
  if (it.options) {
    if (!(it.right >= 0 && it.right < it.options.length)) throw new Error(seed + ": «right» must index an option");
    if (new Set(it.options).size !== it.options.length) throw new Error(seed + ": two options are the same");
    question = { kind: "multipleChoice", prompt, options: shuffled(it.options.length, seed).map((o, i) => ({ id: "abcdef"[i], text: plain(it.options[o]), ...(o === it.right ? { correct: true } : {}) })), feedback };
  } else if (it.lines) {
    const at = shuffled(it.lines.length, seed);
    question = { kind: "ordering", prompt, items: at.map((o, i) => ({ id: "s" + (i + 1), text: plain("`" + it.lines[o].trim() + "`") })), order: it.lines.map((_, i) => "s" + (at.indexOf(i) + 1)), feedback };
    if (new Set(it.lines.map(l => l.trim())).size !== it.lines.length) throw new Error(seed + ": two lines to arrange are the same");
  } else if (it.pairs) {
    const at = shuffled(it.pairs.length, seed);
    question = { kind: "matching", prompt, left: it.pairs.map(([l], i) => ({ id: "l" + (i + 1), text: plain(l) })), right: at.map((o, i) => ({ id: "r" + (i + 1), text: plain(it.pairs[o][1]) })), pairs: Object.fromEntries(it.pairs.map((_, i) => ["l" + (i + 1), "r" + (at.indexOf(i) + 1)])), feedback };
  } else if (typeof it.answer === "boolean") question = { kind: "trueFalse", prompt, answer: it.answer, feedback };
  else if (typeof it.answer === "string" && it.answer.trim()) question = { kind: "shortInput", prompt, answer: it.answer, ...(it.accept ? { accept: it.accept } : {}), feedback };
  else throw new Error(seed + ": no answer");
  return [...shown, enr({ type: "practice", studyEligible: false, question, ...(it.review ? { reviewPageId: "899371-" + it.review } : {}) })];
}

/** The pages of one chapter: { start, examples, levels } → page bodies { title, layout?, blocks } by lesson. */
export function supportPages(mNN, s, titles) {
  const place = id => { if (!titles[id]) throw new Error(mNN + ": no such page " + id); return "«" + titles[id] + "»"; };
  const start = [
    heading("ماذا ستتعلّم؟"), list(s.start.goals, "checklist"),
    heading("ماذا تحتاج قبلها؟"), list(s.start.prior.map(([t, id]) => (id ? t + " راجع صفحة " + place(id) + " في الوحدة " + Number(id.slice(1, 3)) + "." : t)), "plain"),
    heading("مثال من الحياة: " + s.start.life.title), text(s.start.life.text),
    heading("هل أنت جاهز؟"), text("سؤالان قصيران. إذا أخطأت فيهما، فارجع إلى الصفحة المذكورة قبل أن تبدأ."),
    ...s.start.ready.flatMap((it, i) => exercise(it, mNN + "-ready" + i)),
  ];
  const example = (e, i) => [
    heading("مثال " + (i + 1) + " (" + LEVEL_NAMES[e.level - 1] + "): " + e.title), text(e.ask), code(e.code),
    heading("الشرح خطوة بخطوة", 4), list(e.steps, "ordered"),
    ...(e.trace ? [table(e.trace.headers, e.trace.rows, e.trace.headers.map(() => "ltr"), e.trace.title ?? "جدول المتابعة")] : []),
    heading(e.stdin ? "المخرَج عند إدخال " + e.stdin.trim().split("\n").map(x => "`" + x + "`").join(" ثم ") : "المخرَج", 4), output(e.out),
    ...(e.change ? [enr({ type: "callout", kind: "tip", title: "جرّب وغيّر", spans: spans(e.change) })] : []),
  ];
  if (s.examples.length !== 4 || s.examples.some((e, i) => e.level !== i + 1)) throw new Error(mNN + ": four examples, one per level");
  const examples = [
    { title: "مثال بسيط ومثال متوسّط", blocks: [...example(s.examples[0], 0), ...example(s.examples[1], 1)] },
    { title: "مثال متقدّم", blocks: example(s.examples[2], 2) },
    { title: "مثال بمستوى البجروت", blocks: [text("هذا مثال من إعداد المنصّة، على نمط أسئلة البجروت. ليس سؤالًا رسميًّا."), ...example(s.examples[3], 3)] },
  ];
  const review = [
    { title: "أخطاء شائعة", blocks: s.mistakes.flatMap((m, i) => [heading("خطأ " + (i + 1) + ": " + m.title), text("**الكود الخاطئ:**"), code(m.wrong), text("**ماذا يحدث؟** " + m.happens), text("**الصحيح:**"), code(m.right), text("**تذكّر:** " + m.why)]) },
    { title: "خلاصة الوحدة", blocks: [
      enr({ type: "callout", kind: "summary", title: "الأفكار الأساسية", spans: spans("هذه أهمّ أفكار الوحدة. إذا كانت فكرة منها غير واضحة، فارجع إلى صفحتها في درس الملخّص.") }),
      list(s.summary.points, "checklist"),
      heading("المصطلحات"), table(["المصطلح", "في الكود أو بالإنجليزية", "المعنى"], s.summary.terms.map(([a, b, c]) => [plain(a), b, plain(c)]), ["rtl", "ltr", "rtl"]),
      heading("نصائح لكتابة الحل"), list(s.summary.tips, "plain"),
      heading("أين تتدرّب على هذه الفكرة لاحقًا؟"), text("هذه الأسئلة في كتاب «899371 حلول امتحانات بجروت»، إذا كان مفتوحًا لصفّك. ما يبدأ بـ «بجروت صيف» هو امتحان رسميّ. الباقي نماذج وامتحانات للتدريب، وليست رسميّة."),
      ...(Number(mNN.slice(1)) < 11 ? [text("**لا تحلّها الآن.** معظمها يحتاج إلى وحدات لاحقة، مثل العمليّات والمصفوفات. انظر أين تظهر الفكرة، وعُد إليها عندما تنهي الوحدات المطلوبة.")] : []), list(s.summary.bagrut.map(([exam, q, why]) => "**" + exam + "، " + q + ":** " + why), "plain"),
    ] },
  ];
  if (s.levels.length !== 4) throw new Error(mNN + ": four levels of exercises");
  let n = 0;
  const levels = s.levels.map((items, i) => ({ title: "المستوى " + (i + 1) + ": " + LEVEL_NAMES[i], layout: "practice", blocks: [...(i === 3 ? [text("هذه تمارين من إعداد المنصّة، على نمط أسئلة البجروت. ليست أسئلة رسميّة.")] : []), ...items.flatMap(it => [heading("تمرين " + ++n + ": " + TYPES[it.type]), ...exercise(it, mNN + "-x" + n)])] }));
  return { start: { title: "قبل أن تبدأ الوحدة", blocks: start }, examples, levels, review };
}

/** Adds the support pages of every authored chapter to the converted modules (convert-899371.mjs). */
export function addSupport(modules, support) {
  const titles = Object.fromEntries(modules.flatMap(m => m.lessons.flatMap(l => l.pages.map(p => [p.id.slice(7), p.title]))));
  for (const [mNN, s] of Object.entries(support)) {
    const m = modules.find(x => x.id === "899371-" + mNN);
    if (!m) throw new Error("support pages for no chapter: " + mNN);
    const made = supportPages(mNN, s, titles), toc = m.lessons.find(l => l.id.endsWith("-l01")).pages[0].source.pdfPageStart;
    const page = (lid, order, p) => {
      const short = lid.slice(7) + "-p" + pad(order);
      return { id: "899371-" + short, title: p.title, order, ...(p.layout ? { layout: p.layout } : {}), revision: true, source: { kind: "book", sourceId: "899371", pdfPageStart: toc, printedPage: toc, sourceNote: SUPPORT_NOTE },
        blocks: p.blocks.map((b, i) => ({ id: short + "-s" + pad(i + 1), ...b })) };
    };
    const opener = m.lessons.find(l => l.id.endsWith("-l00"));
    opener.pages.push(page(opener.id, 2, made.start));
    const book = m.lessons.find(l => l.id.endsWith("-l01")), after = book.pages.length;
    made.examples.forEach((p, i) => book.pages.push(page(book.id, after + i + 1, p)));
    // after every published lesson, so no book lesson changes its place (book-lock.json)
    for (const [n, title, pages] of [[5, LESSON_TITLES.levels, made.levels], [6, LESSON_TITLES.review, made.review]]) {
      if (m.lessons.length !== n) throw new Error(mNN + ": lesson " + n + " is not the next one");
      const lid = m.id + "-l" + pad(n);
      m.lessons.push({ id: lid, title, order: n, pages: pages.map((p, i) => page(lid, i + 1, p)) });
    }
  }
}
