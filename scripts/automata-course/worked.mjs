// EDU-03 (docs/enterprise-edu03-worked-examples.md) — worked examples, «أين الخطأ؟» and new independent tasks for the constructions that had
// only a finished machine: the product table (unit 4), the subset table (unit 5), the stack (units 8, 9), the tape (units 10, 11).
// All of it is enrichment, placed after the pages of a lesson, so no published page or activity id moves. The tables are COMPUTED from the
// machines below, so a table never differs from its machine; worked.edu03.test.ts checks the machines against their languages.
import { P, H, LIST, TABLE, NOTE, TIP, MC, PTABLE, GUIDED, SOLUTION, SIM, DESIGN, DESIGN_MACHINE, ADDED, dfa, nfa, pda, tm, product, subsets } from "./dsl.mjs";

const AB = ["a", "b"];
const E = md => ADDED(P(md));
const HEAD = (t, l) => ADDED(H(t, l));
/** A table cell is plain text in the Reader: an authored mark would be shown as it is. */
export const T = (headers, rows, opts) => {
  if (/\*\*|`/.test(JSON.stringify([headers, rows, opts ?? {}]))) throw new Error("a mark (** or `) in a table: " + headers.join(" | "));
  return ADDED(TABLE(headers, rows, opts));
};
const count = (w, x) => [...w].filter(c => c === x).length;
const ones = n => "1".repeat(n);

/** Exercises and machines of the book only: the published exams (scripts/build-899271-automata-*.mjs) keep their questions and ids. */
const bookOnly = pages => pages.map(p => ({ ...p, blocks: p.blocks.map(b => (b.type === "practice" || b.type === "simulation" ? { ...b, _bookOnly: true } : b)) }));

/**
 * A worked example in one fixed shape. Every part is required, so no example shows only the finished machine: how the question is read,
 * what is given and asked, the plan, the steps with their reasons, the machine or table, how to check, what goes wrong.
 */
export function WORKED({ title, read, given, need, plan, steps, result, show, check, mistakes }) {
  for (const [k, v] of Object.entries({ title, read, given, need, plan, result })) if (typeof v !== "string" || !v.trim()) throw new Error("WORKED «" + title + "»: missing " + k);
  for (const [k, v] of Object.entries({ steps, show, check, mistakes })) if (!Array.isArray(v) || !v.length) throw new Error("WORKED «" + title + "»: missing " + k);
  return [
    HEAD(title, 2),
    T(["قبل أن نبدأ", ""], [["كيف نقرأ السؤال؟", read], ["ما المعطى؟", given], ["ما المطلوب؟", need], ["كيف نختار الطريق؟", plan]]),
    GUIDED({ title: "نحلّ خطوة خطوة", steps, result }),
    ...show,
    ADDED(LIST(check, { title: "كيف نتحقّق؟" })),
    ADDED(NOTE("أخطاء شائعة", mistakes.join(" "))),
  ];
}

// ── tables computed from the machines ────────────────────────────────────────────────────────────────────────────────────────
const step = (m, q, s) => m.transitions.find(([f, x]) => f === q && x === s)?.[2];
/** The product table of two automata (`step` gives nothing where an arrow is missing): [pair, on a, on b, accepts]. */
export function productRows(A, B, mode) {
  const m = product([A, B], mode), split = q => { const i = q.indexOf(B.states[0][0]); return "(" + q.slice(0, i) + ", " + q.slice(i) + ")"; };
  return m.states.map(q => [split(q), ...m.alphabet.map(s => split(step(m, q, s))), m.accept.includes(q) ? "نعم" : "لا"]);
}
/** The subset table of a non-deterministic automaton: [set, on a, on b, accepts]; no state reached = ∅ (the trap). */
export function subsetRows(N) {
  const m = subsets(N), show = q => (q === "qT" ? "∅" : "{" + q.match(/q\d+/g).join(", ") + "}");
  return m.states.map(q => [show(q), ...m.alphabet.map(s => show(step(m, q, s))), m.accept.includes(q) ? "نعم" : "لا"]);
}
const OPS = { push: "ادفع", pop: "اسحب", none: "بلا تغيير" };
/** The run of a push-down automaton on a word: [read, the state after, the stack from its bottom, what was done]; ends where it stops. */
export function stackRows(m, word) {
  const stack = [], rows = [["—", m.start, "⏊", "البداية"]];
  let q = m.start;
  for (const x of word) {
    const t = m.transitions.find(t => t.from === q && t.read === x && t.top === (stack.at(-1) ?? "⏊"));
    if (!t) { rows.push([x, "—", "⏊" + stack.join(""), "لا يوجد انتقال: الأوتومات يعلق"]); return rows; }
    if (t.op === "push") stack.push(...t.write); else if (t.op === "pop") stack.pop();
    q = t.to;
    rows.push([x, q, "⏊" + stack.join(""), OPS[t.op] + (t.op === "none" ? "" : " " + t[t.op === "push" ? "write" : "top"])]);
  }
  return rows;
}
/** The run of a Turing machine: [state, the tape with the head's cell in brackets] of every step. */
export function tapeRows(m, word) {
  const cells = ["├", ...word];
  let q = m.start, at = 1;
  const rows = [];
  for (let n = 0; n < 500; n++) {
    while (at >= cells.length) cells.push("∆");
    rows.push([q, cells.map((c, i) => (i === at ? "[" + c + "]" : c)).join("")]);
    const t = m.transitions.find(t => t.from === q && t.read === cells[at]);
    if (!t) return rows;
    cells[at] = t.write; q = t.to; at += t.move === "R" ? 1 : t.move === "L" ? -1 : 0;
  }
  throw new Error("the machine does not stop on " + word);
}
const PAIRS = ["الزوج", "عند a", "عند b", "حالة قبول؟"], SETS = ["المجموعة", "عند a", "عند b", "حالة قبول؟"];
const STACK = ["قرأنا", "الحالة بعد القراءة", "المكدّس (القمة في اليمين)", "ماذا فعل؟"];

// ── unit 3 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** A learner's wrong machine for «exactly two a»: it accepts two or more. */
export const TWO_A_WRONG = dfa({ states: ["q0", "q1", "q2"], alphabet: AB, accept: ["q2"], t: ["q0 b q0", "q0 a q1", "q1 b q1", "q1 a q2", "q2 a,b q2"] });
export const FIND_MISTAKE_PAGES = bookOnly([
  {
    title: "أين الخطأ؟ بالضبط a مرتين",
    blocks: [
      HEAD("أين الخطأ؟", 2),
      E("طُلب من طالب أوتومات للغة الكلمات فوق `{a, b}` التي فيها `a` **بالضبط مرتين**. رسم هذا الأوتومات. جرّب عليه كلمات قبل أن تجيب."),
      SIM(TWO_A_WRONG, { title: "إجابة الطالب (فيها خطأ)", words: ["aa", "abab", "ab", "aaa"], lang: w => count(w, "a") >= 2, langMax: 9 }),
      MC("أيّ كلمة تكشف الخطأ؟", ["aa", "ab", "*aaa", "bb"], "الكلمة aaa فيها a ثلاث مرات، فليست في اللغة، لكن الأوتومات يقبلها. على aa و ab و bb يجيب الأوتومات جوابًا صحيحًا، لذلك لا تكشف الخطأ.", { hints: ["ابحث عن كلمة يخالف فيها جواب الأوتومات شرط اللغة."] }),
      GUIDED({
        title: "نصلح الخطأ معًا",
        prompt: "ماذا تتذكّر كل حالة؟ وأيّ معلومة ينساها الأوتومات؟",
        steps: [
          "`q0`: لم نقرأ `a`. `q1`: قرأنا `a` مرة. `q2`: قرأنا `a` مرتين.",
          "عند `a` ثالثة يبقى الأوتومات في `q2`. هكذا ينسى أن العدد زاد عن اثنين.",
          "نحتاج حالة جديدة `q3`: «أكثر من مرتين». نغيّر الانتقال: `q2 -a→ q3`.",
          "من `q3` لا يمكن أن ينقص عدد `a`. لذلك هي حالة مصيدة: `q3 -a,b→ q3`، وليست حالة قبول.",
        ],
        result: "نجرّب من جديد: `aaa` تنتهي في `q3` فتُرفض، و `aa` و `abab` تنتهيان في `q2` فتُقبلان.",
      }),
      ADDED(TIP("قاعدة عملية", "جرّب دائمًا كلمة فيها **زيادة واحدة** عن المطلوب. كلمة «بالضبط» تعني حدًّا من الجهتين: لا أقل ولا أكثر.")),
    ],
  },
]);

// ── unit 4 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const EVEN_A = dfa({ states: ["q0", "q1"], alphabet: AB, accept: ["q0"], t: ["q0 a q1", "q0 b q0", "q1 a q0", "q1 b q1"] });
export const ENDS_B = dfa({ states: ["p0", "p1"], alphabet: AB, start: "p0", accept: ["p1"], t: ["p0 a p0", "p0 b p1", "p1 a p0", "p1 b p1"] });
export const HAS_A = dfa({ states: ["q0", "q1"], alphabet: AB, accept: ["q1"], t: ["q0 a q1", "q0 b q0", "q1 a,b q1"] });
export const EVEN_B = dfa({ states: ["p0", "p1"], alphabet: AB, start: "p0", accept: ["p0"], t: ["p0 a p0", "p0 b p1", "p1 a p1", "p1 b p0"] });
export const ONLY_A = dfa({ states: ["q0", "q1", "q2"], alphabet: AB, accept: ["q1"], t: ["q0 a q1", "q0 b q2", "q1 a,b q2", "q2 a,b q2"] });
export const ONLY_B = dfa({ states: ["p0", "p1", "p2"], alphabet: AB, start: "p0", accept: ["p1"], t: ["p0 b p1", "p0 a p2", "p1 a,b p2", "p2 a,b p2"] });
const PAIR_NAMES = ["(q0, p0)", "(q0, p1)", "(q1, p0)", "(q1, p1)"];
const pick = key => ({ sel: PAIR_NAMES, key }), yes = key => ({ sel: ["نعم", "لا"], key });
export const PRODUCT_PAGES = bookOnly([
  {
    title: "مثال محلول: جدول الأزواج سطرًا سطرًا",
    blocks: [
      ...WORKED({
        title: "عدد a زوجي، والكلمة تنتهي بـ b",
        read: "في السؤال شرطان بينهما «و». كلاهما يجب أن يتحقّق.",
        given: "الأبجدية {a, b}، والشرطان: عدد a زوجي؛ الرمز الأخير b.",
        need: "أوتومات حتمي كامل للغة، بخوارزمية التقاطع.",
        plan: "«و» تعني تقاطعًا. كل شرط وحده سهل: أوتومات بحالتين. نبني الاثنين ثم نجمعهما.",
        steps: [
          "`A1` لعدد `a`: `q0` (زوجي، قبول) و `q1` (فردي). عند `a` نبدّل الحالة، وعند `b` نبقى. **لماذا؟** `b` لا يغيّر عدد `a`.",
          "`A2` للرمز الأخير: `p0` (ليس `b`، أو لا رمز بعد) و `p1` (الأخير `b`، قبول). عند `a` إلى `p0`، وعند `b` إلى `p1`.",
          "البداية `(q0, p0)`. **لماذا؟** كل أوتومات يبدأ من حالة البداية الخاصة به.",
          "السطر الأول: من `(q0, p0)` عند `a`: `q0` يذهب إلى `q1`، و `p0` يبقى `p0`. الهدف `(q1, p0)`. عند `b`: الهدف `(q0, p1)`.",
          "ظهر زوجان جديدان، فلكل واحد سطر. نكمل حتى لا يظهر زوج جديد. هنا نتوقّف بعد أربعة أسطر.",
          "القبول: في التقاطع يجب أن تكون **الحالتان** حالتي قبول. هذا يتحقّق في `(q0, p1)` فقط.",
        ],
        result: "أوتومات بأربع حالات، وحالة قبول واحدة `(q0, p1)`.",
        show: [
          T(PAIRS, productRows(EVEN_A, ENDS_B, "intersection"), { caption: "الجدول الكامل", ltr: [0, 1, 2] }),
          SIM(product([EVEN_A, ENDS_B]), { title: "الأوتومات من الجدول (الزوج مكتوب q0p1)", words: ["aab", "ab", "", "b"], word: "aab", lang: w => count(w, "a") % 2 === 0 && w.endsWith("b"), langMax: 9 }),
        ],
        check: [
          "كلمة في اللغة: `aab` تمرّ في `(q1, p0)`، `(q0, p0)`، `(q0, p1)`، وتُقبل.",
          "كلمة يتحقّق فيها شرط واحد فقط: `ab` تنتهي بـ `b` لكن عدد `a` فيها فردي. تنتهي في `(q1, p1)` وتُرفض.",
          "الكلمة الفارغة: لا تنتهي بـ `b`، و `(q0, p0)` ليست حالة قبول.",
          "في كل سطر هدف لكل رمز: الأوتومات كامل.",
        ],
        mistakes: ["تحريك أوتومات واحد فقط وترك الثاني.", "قبول كل زوج فيه حالة قبول واحدة: هذا اتحاد، لا تقاطع.", "التوقّف قبل كتابة سطر لكل زوج ظهر."],
      }),
    ],
  },
  {
    title: "أكمل جدول الأزواج، ثم ابنِ وحدك",
    blocks: [
      HEAD("أكمل الجدول", 2),
      E("نريد أوتومات **الاتحاد**: الكلمة تحوي `a`، **أو** عدد `b` فيها زوجي."),
      T(["الأوتومات", "حالاته", "عند a", "عند b"], [
        ["A1: تحوي a", "q0 بداية، q1 قبول", "إلى q1 دائمًا", "يبقى في مكانه"],
        ["A2: عدد b زوجي", "p0 بداية وقبول، p1", "يبقى في مكانه", "يبدّل بين p0 و p1"],
      ]),
      PTABLE(PAIRS, productRows(HAS_A, EVEN_B, "union").map((r, i) => (i === 0 ? [r[0], r[1], r[2], yes(r[3])] : [r[0], pick(r[1]), pick(r[2]), yes(r[3])])), { caption: "السطر الأول جاهز في الانتقالات. أكمل الباقي.", ltr: [0, 1, 2] }),
      MC("نغيّر «أو» إلى «و» ونبقي الجدول نفسه. ما حالات القبول الآن؟", ["كل الأزواج إلا (q0, p1)", "*(q1, p0) فقط", "(q0, p0) و (q1, p0)", "كل زوج فيه q1"], "في التقاطع يجب أن تكون q1 و p0 معًا. الانتقالات لا تتغيّر، تتغيّر حالات القبول فقط.", { hints: ["ما الفرق الوحيد بين أوتومات الاتحاد وأوتومات التقاطع؟"] }),
      HEAD("ابنِ وحدك"),
      DESIGN({
        title: "مهمة مستقلة: شرطان معًا",
        intro: "صمّم أوتومات منتهيًا حتميًا كاملًا لكل الكلمات فوق `{a, b}` التي **يقبل فيها عدد a القسمة على 3، وفيها b مرة واحدة على الأقل**.",
        machine: "DFA", alphabet: AB, maxStates: 8, complete: true,
        accept: ["b", "aaab", "abaa"], reject: ["", "aaa", "ab", "aabb"],
        reference: product([dfa({ states: ["r0", "r1", "r2"], alphabet: AB, start: "r0", accept: ["r0"], t: ["r0 a r1", "r1 a r2", "r2 a r0", "r0 b r0", "r1 b r1", "r2 b r2"] }), dfa({ states: ["s0", "s1"], alphabet: AB, start: "s0", accept: ["s1"], t: ["s0 a s0", "s0 b s1", "s1 a,b s1"] })]),
        lang: w => count(w, "a") % 3 === 0 && w.includes("b"), langMax: 9,
        hints: ["ابنِ أوتومات للباقي (0، 1، 2) وأوتومات لـ «هل ظهر b؟».", "كم زوجًا يمكن أن ينتج؟ اكتب الجدول قبل الرسم."],
        explanation: "ثلاث حالات للباقي وحالتان لـ «هل ظهر b؟»: ستة أزواج. القبول فقط حين يكون الباقي 0 وقد ظهر b.",
      }),
    ],
  },
  {
    title: "أين الخطأ؟ أوتومات ناقص في الاتحاد",
    blocks: [
      HEAD("أين الخطأ؟", 2),
      E("طالب يبني أوتومات الاتحاد للغتين `{a}` و `{b}`. أوتومات `A1` عنده: `q0 -a→ q1` فقط (`q1` قبول). أوتومات `A2` عنده: `p0 -b→ p1` فقط (`p1` قبول). بدأ من `(q0, p0)` وكتب: «عند `a` لا انتقال في `A2`، إذن لا انتقال للزوج»."),
      MC("ماذا يجيب أوتومات الطالب عن الكلمة a؟", ["يقبلها، وهذا صحيح", "*يرفضها، وهذا خطأ", "يرفضها، وهذا صحيح"], "a في الاتحاد لأنها في اللغة الأولى. لكن الزوج يعلق حين يعلق أحد الأوتوماتين، فتُرفض a. وللسبب نفسه تُرفض b.", { hints: ["هل الكلمة a في الاتحاد؟"] }),
      GUIDED({
        title: "نصلح الخطأ معًا",
        prompt: "أيّ خطوة نسيها الطالب قبل بناء الأزواج؟",
        steps: [
          "الخوارزمية تعمل على أوتوماتين **كاملين**: لكل حالة ولكل رمز يوجد هدف.",
          "نكمّل `A1` بحالة مصيدة `q2`: كل انتقال ناقص يذهب إليها. ونكمّل `A2` بحالة مصيدة `p2`.",
          "الآن من `(q0, p0)` عند `a`: `q0` إلى `q1`، و `p0` إلى المصيدة `p2`. الهدف `(q1, p2)`.",
          "`q1` حالة قبول، وفي الاتحاد يكفي واحدة. إذن `a` مقبولة.",
        ],
        result: "بعد التكميل يُقبل `a` و `b`، ولا كلمة غيرهما.",
      }),
      T(PAIRS, productRows(ONLY_A, ONLY_B, "union"), { caption: "الجدول بعد إضافة المصيدتين q2 و p2", ltr: [0, 1, 2] }),
      SIM(product([ONLY_A, ONLY_B], "union"), { title: "أوتومات الاتحاد بعد الإصلاح", words: ["a", "b", "ab", ""], word: "a", lang: w => w === "a" || w === "b" }),
      ADDED(TIP("قاعدة عملية", "قبل كتابة السطر الأول اسأل: هل كل أوتومات كامل؟ إذا كان الجواب لا، أضف مصيدة أولًا.")),
    ],
  },
]);

// ── unit 5 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const A_TO_A = nfa({ states: ["q0", "q1", "q2"], alphabet: AB, accept: ["q2"], t: ["q0 a q1", "q1 a,b q1", "q1 a q2"] });
export const ENDS_BB = nfa({ states: ["q0", "q1", "q2"], alphabet: AB, accept: ["q2"], t: ["q0 a,b q0", "q0 b q1", "q1 b q2"] });
const SET_NAMES = ["{q0}", "{q0, q1}", "{q0, q1, q2}", "∅"];
export const SUBSET_PAGES = bookOnly([
  {
    title: "مثال محلول: جدول المجموعات",
    blocks: [
      ...WORKED({
        title: "تبدأ بـ a وتنتهي بـ a، وطولها 2 على الأقل",
        read: "السؤال يعطي أوتومات غير حتمي ويطلب أوتومات حتميًا للغة نفسها. لا نغيّر اللغة.",
        given: "الأوتومات غير الحتمي المرسوم تحت الجدول. من q1 عند a يوجد هدفان: q1 و q2.",
        need: "أوتومات حتمي كامل مكافئ.",
        plan: "نتابع كل الطرق معًا. لذلك كل حالة جديدة هي مجموعة: كل الحالات التي يمكن أن نكون فيها الآن.",
        steps: [
          "نبدأ من `{q0}`. **لماذا؟** قبل القراءة نحن في حالة البداية فقط.",
          "من `{q0}` عند `a`: `{q1}`. عند `b`: لا هدف، فالمجموعة فارغة `∅`. نكتبها ولا نتركها.",
          "من `{q1}` عند `a`: نجمع كل الأهداف، `q1` و `q2`. المجموعة `{q1, q2}`. عند `b`: `{q1}`.",
          "من `{q1, q2}` عند `a`: أهداف `q1` هي `q1` و `q2`، ولا هدف من `q2`. النتيجة `{q1, q2}`. عند `b`: `{q1}`.",
          "من `∅` نبقى في `∅` عند كل رمز. هذه حالة المصيدة.",
          "لا مجموعة جديدة، فالجدول انتهى. حالة قبول: كل مجموعة **فيها** حالة قبول. هنا `{q1, q2}` فقط، لأن فيها `q2`.",
        ],
        result: "أربع حالات: `{q0}`، `{q1}`، `{q1, q2}`، والمصيدة `∅`.",
        show: [
          T(SETS, subsetRows(A_TO_A), { caption: "الجدول الكامل", ltr: [0, 1, 2] }),
          SIM(A_TO_A, { title: "المعطى: الأوتومات غير الحتمي", words: ["aba", "ab", "a", "ba"], word: "aba", lang: w => w.length >= 2 && w.startsWith("a") && w.endsWith("a") }),
          SIM(subsets(A_TO_A), { title: "الناتج: الأوتومات الحتمي (qT هي ∅)", words: ["aba", "ab", "a", "ba"], word: "aba", lang: w => w.length >= 2 && w.startsWith("a") && w.endsWith("a") }),
        ],
        check: [
          "نجرّب الكلمة نفسها في الأوتوماتين: `aba` مقبولة في الاثنين.",
          "`a` وحدها تنتهي في `{q1}` وتُرفض: طولها 1.",
          "`ba` تذهب إلى المصيدة من الرمز الأول.",
        ],
        mistakes: ["ترك الخانة فارغة بدل كتابة ∅ وسطر لها.", "أخذ هدف واحد فقط حين يوجد هدفان.", "طلب أن تكون كل حالات المجموعة حالات قبول: تكفي واحدة."],
      }),
    ],
  },
  {
    title: "أكمل جدول المجموعات، ثم حوّل وحدك",
    blocks: [
      HEAD("أكمل الجدول", 2),
      E("هذا أوتومات غير حتمي للكلمات التي تنتهي بـ `bb`:"),
      SIM(ENDS_BB, { title: "تنتهي بـ bb (غير حتمي)", words: ["abb", "bab"], word: "abb", lang: w => w.endsWith("bb") }),
      PTABLE(SETS, subsetRows(ENDS_BB).map(r => [r[0], { sel: SET_NAMES, key: r[1] }, { sel: SET_NAMES, key: r[2] }, yes(r[3])]), { caption: "أكمل: إلى أيّ مجموعة نصل؟", ltr: [0, 1, 2] }),
      MC("لماذا {q0, q1, q2} حالة قبول؟", ["لأنها المجموعة الأكبر", "لأن q0 فيها", "*لأن فيها q2، وهي حالة قبول", "لأنها آخر سطر في الجدول"], "مجموعة هي حالة قبول إذا وُجد فيها طريق واحد على الأقل وصل إلى حالة قبول.", { hints: ["ماذا يعني أن يقبل الأوتومات غير الحتمي كلمة؟"] }),
      HEAD("حوّل وحدك"),
      DESIGN({
        title: "مهمة مستقلة: من غير حتمي إلى حتمي",
        intro: "ارسم في دفترك أوتومات غير حتمي للكلمات فوق `{a, b}` التي **تنتهي بـ ab أو بـ ba**. حوّله بجدول المجموعات، وابنِ هنا الأوتومات **الحتمي الكامل**.",
        machine: "DFA", alphabet: AB, maxStates: 8, complete: true,
        accept: ["ab", "ba", "aaba"], reject: ["", "a", "aa", "abb"],
        reference: dfa({ states: ["q0", "qa", "qb", "qab", "qba"], alphabet: AB, accept: ["qab", "qba"], t: ["q0 a qa", "q0 b qb", "qa a qa", "qa b qab", "qb b qb", "qb a qba", "qab a qba", "qab b qb", "qba a qa", "qba b qab"] }),
        lang: w => w.endsWith("ab") || w.endsWith("ba"), langMax: 9,
        hints: ["في غير الحتمي: حلقة على البداية، ومنها طريقان قصيران.", "إذا كنت في مجموعة انتهت كلمتها بـ ab، ماذا يحدث عند a؟"],
        explanation: "تكفي خمس حالات: البداية، «الأخير a»، «الأخير b»، «انتهت بـ ab»، «انتهت بـ ba». بعد ab يأتي a فنحصل على ba، وبعد ba يأتي b فنحصل على ab.",
      }),
    ],
  },
]);

// ── unit 8 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const ANBN = pda({ states: ["q0", "q1", "q2", "q3"], alphabet: AB, accept: ["q0", "q2"], stack: ["S", "A"], t: [
  "q0 → q1 : ادفع a,⏊/S", "q1 → q1 : ادفع a,S/A", "q1 → q1 : ادفع a,A/A", "q1 → q2 : اسحب b,S/S", "q1 → q3 : اسحب b,A/A", "q3 → q3 : اسحب b,A/A", "q3 → q2 : اسحب b,S/S"] });
export const ONE_MORE_A = pda({ states: ["q0", "q1", "q2", "q3", "q4"], alphabet: AB, accept: ["q1", "q4"], stack: ["S", "T", "A"], t: [
  "q0 → q1 : ادفع a,⏊/S", "q1 → q2 : ادفع a,S/T", "q2 → q2 : ادفع a,T/A", "q2 → q2 : ادفع a,A/A",
  "q2 → q4 : اسحب b,T/T", "q2 → q3 : اسحب b,A/A", "q3 → q3 : اسحب b,A/A", "q3 → q4 : اسحب b,T/T"] });
/** A learner's wrong machine for aⁿbⁿ (n ≥ 1): it accepts while a's are left in the stack. */
export const ANBN_WRONG = pda({ states: ["q0", "q1", "q2"], alphabet: AB, accept: ["q2"], stack: ["A"], t: [
  "q0 → q1 : ادفع a,⏊/A", "q1 → q1 : ادفع a,A/A", "q1 → q2 : اسحب b,A/A", "q2 → q2 : اسحب b,A/A"] });
const A2N_BN = pda({ states: ["q0", "q1", "q2", "q3", "q4", "q5"], alphabet: AB, accept: ["q0", "q5"], stack: ["S", "A"], t: [
  "q0 → q1 : بلا تغيير a,⏊/", "q1 → q2 : ادفع a,⏊/S", "q2 → q3 : بلا تغيير a,S/", "q2 → q3 : بلا تغيير a,A/", "q3 → q2 : ادفع a,S/A", "q3 → q2 : ادفع a,A/A",
  "q2 → q4 : اسحب b,A/A", "q4 → q4 : اسحب b,A/A", "q2 → q5 : اسحب b,S/S", "q4 → q5 : اسحب b,S/S"] });
const MORE_B = pda({ states: ["q0", "q1", "q2", "q3", "q4"], alphabet: AB, accept: ["q4"], stack: ["S", "A"], t: [
  "q0 → q1 : ادفع a,⏊/S", "q1 → q1 : ادفع a,S/A", "q1 → q1 : ادفع a,A/A", "q1 → q2 : اسحب b,A/A", "q2 → q2 : اسحب b,A/A", "q1 → q3 : اسحب b,S/S", "q2 → q3 : اسحب b,S/S",
  "q3 → q4 : بلا تغيير b,⏊/", "q4 → q4 : بلا تغيير b,⏊/", "q0 → q4 : بلا تغيير b,⏊/"] });
const split2 = w => { const m = /^(a*)(b*)$/.exec(w); return m ? [m[1].length, m[2].length] : null; };
export const STACK_PAGES = bookOnly([
  {
    title: "ثلاث كلمات مرفوضة، وثلاثة أسباب",
    blocks: [
      HEAD("كيف يرفض أوتومات aⁿbⁿ؟", 2),
      E("تتبّعنا كلمة مقبولة. الآن نتتبّع في الأوتومات نفسه ثلاث كلمات مرفوضة. حالتا القبول هما `q0` و `q2`. قبل كل جدول توقّع: أين تتوقّف الكلمة؟"),
      T(STACK, stackRows(ANBN, "aab"), { caption: "الكلمة aab: عدد a أكبر", ltr: [0, 1, 2] }),
      E("**السبب الأول:** قرأنا الكلمة كلها، لكننا في `q3` وهي ليست حالة قبول. بقي رمز في المكدّس: `a` بلا `b` مقابلها."),
      T(STACK, stackRows(ANBN, "abb"), { caption: "الكلمة abb: عدد b أكبر", ltr: [0, 1, 2] }),
      E("**السبب الثاني:** وصلنا إلى حالة القبول `q2` **قبل نهاية الكلمة**. بقي `b`، والمكدّس فارغ، فلا انتقال. الوصول إلى حالة قبول في الوسط لا يكفي."),
      T(STACK, stackRows(ANBN, "aba"), { caption: "الكلمة aba: الترتيب خاطئ", ltr: [0, 1, 2] }),
      E("**السبب الثالث:** بعد `b` لا يجوز أن يأتي `a`. الحالات تحفظ **الترتيب**، والمكدّس يحفظ **العدد**."),
      MC("أيّ سبب يرفض الكلمة aabbb؟", ["بقي رمز في المكدّس في نهاية الكلمة", "*بقي b والمكدّس فارغ", "جاء a بعد b"], "بعد aabb نكون في q2 والمكدّس فارغ. الرمز b الثالث لا انتقال له، فيعلق الأوتومات.", { hints: ["قارن بين عدد a وعدد b."] }),
    ],
  },
  {
    title: "مثال محلول: عدد a أكبر بواحد",
    blocks: [
      ...WORKED({
        title: "L = {aⁿ⁺¹bⁿ | n ≥ 0}",
        read: "كل كلمة: مجموعة a ثم مجموعة b، وعدد a أكبر من عدد b بواحد بالضبط.",
        given: "الأبجدية {a, b}، و n يمكن أن يكون 0. أقصر كلمة: a.",
        need: "أوتومات مكدّس حتمي يقبل اللغة.",
        plan: "تشبه aⁿbⁿ: كل b تسحب رمزًا. لكن رمزًا واحدًا يبقى في المكدّس في النهاية. نحتاج أن نعرف متى بقي واحد فقط.",
        steps: [
          "نكتب كلمات: `a`، `aab`، `aaabb`. ونكتب كلمات قريبة ليست في اللغة: `ε`، `ab`، `aaab`.",
          "لـ `a` الأولى ندفع `S`. لن نسحبها أبدًا: هي الـ `a` الزائدة. الحالة `q1` حالة قبول، لأن `a` وحدها في اللغة.",
          "لـ `a` الثانية ندفع رمزًا خاصًّا `T`. **لماذا؟** الأوتومات يرى القمة فقط. حين يرى `T` يعرف أن هذه آخر `a` لها `b` مقابلها.",
          "لكل `a` بعدها ندفع `A`.",
          "كل `b` تسحب رمزًا واحدًا. إذا سحبنا `A` نبقى في حالة المقارنة `q3`. إذا سحبنا `T` ننتقل إلى حالة القبول `q4`.",
          "من `q4` لا انتقالات. إذا جاء رمز آخر يعلق الأوتومات، وهذا ما نريده.",
        ],
        result: "خمس حالات، وحالتا القبول `q1` و `q4`. في نهاية كل كلمة مقبولة يبقى `S` وحده في المكدّس.",
        show: [
          T(STACK, stackRows(ONE_MORE_A, "aaabb"), { caption: "تتبّع الكلمة aaabb", ltr: [0, 1, 2] }),
          SIM(ONE_MORE_A, { title: "أوتومات aⁿ⁺¹bⁿ", words: ["aaabb", "a", "ab", "aaab"], word: "aaabb", lang: w => { const s = split2(w); return !!s && s[0] === s[1] + 1; }, langMax: 10 }),
        ],
        check: [
          "الحالة الحدّية `n = 0`: الكلمة `a` مقبولة في `q1`.",
          "ينقص `b`: `aaab` تنتهي في `q3` وتُرفض.",
          "يزيد `b`: `ab` لا انتقال لها من `q1` عند `b`، فتُرفض.",
          "الترتيب: `aba` تعلق أيضًا.",
        ],
        mistakes: ["نسيان الحالة n = 0.", "استعمال رمز واحد لكل a: عندها لا يعرف الأوتومات متى بقي واحد.", "قبول الكلمة لأن المكدّس ليس فارغًا: الشرط في هذا الكتاب هو حالة القبول في نهاية الكلمة."],
      }),
    ],
  },
]);
export const STACK_TASK_PAGES = bookOnly([
  {
    title: "أين الخطأ؟ كلمات تُقبل ولا يجب",
    blocks: [
      HEAD("أين الخطأ؟", 2),
      E("طُلب من طالبة أوتومات مكدّس للغة `{aⁿbⁿ | n ≥ 1}`. بنت هذا الأوتومات، وقالت: «كل `b` تسحب `A`، إذن العددان متساويان»."),
      SIM(ANBN_WRONG, { title: "إجابة الطالبة (فيها خطأ)", words: ["ab", "aabb", "aab", "abb"], word: "aab", lang: w => { const s = split2(w); return !!s && s[1] >= 1 && s[1] <= s[0]; }, langMax: 9 }),
      MC("أيّ كلمة تكشف الخطأ؟", ["ab", "aabb", "*aab", "abb"], "aab ليست في اللغة، لكن الأوتومات ينتهي في q2 ويقبلها، ويبقى A في المكدّس. أما abb فيرفضها الأوتومات، وهذا صحيح.", { hints: ["أيّ جهة لم تُفحص: a زائدة أم b زائدة؟"] }),
      GUIDED({
        title: "نصلح الخطأ معًا",
        prompt: "كيف يعرف الأوتومات أن المكدّس أصبح فارغًا؟",
        steps: [
          "حالة القبول `q2` نصل إليها بعد أول `b`، حتى إذا بقيت رموز `A`.",
          "الأوتومات لا يعدّ، ولا يرى إلا القمة. نضع **علامة** تحت الجميع: لـ `a` الأولى ندفع `S`، وللباقي `A`.",
          "عند سحب `A` نبقى في حالة مقارنة **ليست** حالة قبول.",
          "عند سحب `S` نعرف أن كل `a` وجدت `b`. ننتقل عندها إلى حالة القبول.",
        ],
        result: "هذا هو أوتومات `aⁿbⁿ` من الدرس السابق. الرمز `S` ليس زينة: هو الذي يخبرنا أن المكدّس انتهى.",
      }),
    ],
  },
  {
    title: "مهمتان مستقلتان بلا حل مرسوم",
    blocks: [
      HEAD("ابنِ وحدك", 2),
      E("لا توجد في الكتاب آلة جاهزة لهاتين اللغتين. قبل البناء اكتب في دفترك: ثلاث كلمات في اللغة، وثلاث كلمات قريبة ليست فيها، وماذا يحفظ المكدّس."),
      DESIGN_MACHINE({
        title: "مهمة 1 (متوسطة): اثنان من a مقابل b واحدة",
        intro: "صمّم أوتومات مكدّس حتميًا يقبل اللغة `{a²ⁿbⁿ | n ≥ 0}`.",
        reference: A2N_BN, maxStates: 8, langMax: 9,
        accept: ["", "aab", "aaaabb"], reject: ["ab", "aabb", "aaab"], probes: ["aaaaaabbb"],
        lang: w => { const s = split2(w); return !!s && s[0] === 2 * s[1]; },
        hints: ["كم رمزًا يجب أن يكون في المكدّس بعد aaaa؟", "حالتان تتبادلان على a: في واحدة لا نغيّر المكدّس، وفي الثانية ندفع."],
        explanation: "ندفع رمزًا واحدًا لكل زوج من a. الأول S والباقي A. كل b تسحب رمزًا، وسحب S يقود إلى حالة القبول. إذا كان عدد a فرديًا نكون في حالة لا تقرأ b.",
      }),
      DESIGN_MACHINE({
        title: "مهمة 2 (أصعب): b أكثر من a",
        intro: "صمّم أوتومات مكدّس حتميًا يقبل اللغة `{aⁿbᵐ | m > n ≥ 0}`.",
        reference: MORE_B, maxStates: 8, langMax: 9,
        accept: ["b", "abb", "aabbbb"], reject: ["", "ab", "aabb", "abba"],
        lang: w => { const s = split2(w); return !!s && s[1] > s[0]; },
        hints: ["كيف يعرف الأوتومات أن كل a وجدت b؟", "بعد أن يفرغ المكدّس يجب أن تأتي b واحدة على الأقل. ولا تنسَ الكلمات بلا a."],
        explanation: "كل b تسحب رمزًا. بعد سحب S العددان متساويان، وهذه ليست حالة قبول. b التالية تأتي والمكدّس فارغ: ننتقل إلى حالة القبول ونبقى فيها. إذا كان n = 0 فأول b تقود مباشرة إلى حالة القبول.",
      }),
    ],
  },
]);

// ── unit 9 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const SUM_AB_C = pda({ states: ["q0", "q1", "q2", "q3", "q4"], alphabet: ["a", "b", "c"], accept: ["q4"], stack: ["S", "A"], t: [
  "q0 → q1 : ادفع a,⏊/S", "q1 → q1 : ادفع a,S/A", "q1 → q1 : ادفع a,A/A", "q1 → q2 : ادفع b,S/A", "q1 → q2 : ادفع b,A/A", "q2 → q2 : ادفع b,A/A",
  "q2 → q3 : اسحب c,A/A", "q3 → q3 : اسحب c,A/A", "q3 → q4 : اسحب c,S/S"] });
const MIDDLE_SUM = pda({ states: ["q0", "q1", "q2", "q3", "q4", "q5", "q6"], alphabet: ["a", "b", "c"], accept: ["q6"], stack: ["S", "A"], t: [
  "q0 → q1 : ادفع a,⏊/S", "q1 → q1 : ادفع a,S/A", "q1 → q1 : ادفع a,A/A", "q1 → q2 : اسحب b,A/A", "q2 → q2 : اسحب b,A/A", "q1 → q3 : اسحب b,S/S", "q2 → q3 : اسحب b,S/S",
  "q3 → q4 : ادفع b,⏊/S", "q4 → q4 : ادفع b,S/A", "q4 → q4 : ادفع b,A/A", "q4 → q5 : اسحب c,A/A", "q5 → q5 : اسحب c,A/A", "q4 → q6 : اسحب c,S/S", "q5 → q6 : اسحب c,S/S"] });
const split3 = w => { const m = /^(a*)(b*)(c*)$/.exec(w); return m ? m.slice(1).map(x => x.length) : null; };
/** The non-deterministic machines of the unit, [state, read, tops, op, symbol, to] (tops: every top it is allowed on): the simulator runs
 *  deterministic push-down automata only, so these are shown as tables and proven by trying every guess (worked.edu03.test.ts). */
export const MIRROR_GUESS = { start: "q0", accept: ["q0", "q3"], emptyStack: false, arrows: [
  ["q0", "a", "⏊", "push", "S", "q1"], ["q0", "b", "⏊", "push", "T", "q1"],
  ["q1", "a", "STAB", "push", "A", "q1"], ["q1", "b", "STAB", "push", "B", "q1"],
  ["q1", "a", "A", "pop", "A", "q2"], ["q1", "b", "B", "pop", "B", "q2"], ["q1", "a", "S", "pop", "S", "q3"], ["q1", "b", "T", "pop", "T", "q3"],
  ["q2", "a", "A", "pop", "A", "q2"], ["q2", "b", "B", "pop", "B", "q2"], ["q2", "a", "S", "pop", "S", "q3"], ["q2", "b", "T", "pop", "T", "q3"]] };
export const ITEM_C_GUESS = { start: "q0", accept: ["q3"], emptyStack: true, arrows: [
  ["q0", "a", "⏊A", "none", "", "q1"], ["q1", "a", "⏊A", "push", "A", "q0"], ["q1", "a", "⏊A", "none", "", "q0"],
  ["q0", "b", "⏊A", "push", "A", "q2"], ["q0", "b", "⏊A", "none", "", "q2"], ["q2", "b", "⏊A", "push", "A", "q2"], ["q2", "b", "⏊A", "none", "", "q2"],
  ["q0", "c", "A", "pop", "A", "q3"], ["q2", "c", "A", "pop", "A", "q3"], ["q3", "c", "A", "pop", "A", "q3"]] };
export const GUESS_PAGES = bookOnly([
  {
    title: "كيف يخمّن أوتومات المكدّس؟ الكلمة abba",
    blocks: [
      HEAD("نخمّن منتصف الكلمة", 2),
      E("نعود إلى المرآة غير المعلّمة `L = {wR(w) | w ∈ {a,b}*}`. لا رمز يخبرنا أين المنتصف. قلنا إن الأوتومات «يخمّن». هنا نرى ماذا يعني ذلك."),
      T(["متى؟", "ماذا يفعل؟"], [
        ["الرمز الأول", "q0 إلى q1: ندفع S إذا قرأنا a، و T إذا قرأنا b. هكذا نعرف قاع المكدّس."],
        ["النصف الأول", "نبقى في q1: ندفع A لكل a، و B لكل b."],
        ["التخمين: هنا بدأ النصف الثاني", "من q1 إلى q2: نسحب، بشرط أن يطابق الرمزُ القمة."],
        ["النصف الثاني", "نبقى في q2: كل رمز يسحب ما يطابقه."],
        ["نسحب S عند a، أو T عند b", "ننتقل إلى q3، وهي حالة قبول. و q0 أيضًا حالة قبول، لأن ε في اللغة."],
      ], { caption: "الأوتومات بالكلمات" }),
      E("في `q1`، حين يطابق الرمزُ القمة، يوجد انتقالان: **ندفع** (لم نصل إلى المنتصف) أو **نسحب** (وصلنا). هنا التخمين. نتابع `abba`:"),
      T(["قرأنا", "تخمين صحيح: نسحب عند b الثانية", "تخمين خاطئ: لا نسحب أبدًا"], [
        ["a", "q1، المكدّس S", "q1، المكدّس S"], ["b", "q1، المكدّس SB", "q1، المكدّس SB"], ["b", "q2، المكدّس S", "q1، المكدّس SBB"], ["a", "q3، المكدّس فارغ: قبول", "q1، المكدّس SBBA: ليست حالة قبول"],
      ], { caption: "طريقان للكلمة نفسها" }),
      E("**الكلمة مقبولة، لأن طريقًا واحدًا على الأقل وصل إلى حالة قبول.** الطريق الخاطئ لا يضرّ. وتُرفض الكلمة فقط إذا فشلت **كل** الطرق، مثل `abab`."),
      MC("للكلمة aaaa: عند أيّ رمز يجب أن يبدأ السحب كي تُقبل؟", ["عند a الثانية", "*عند a الثالثة", "عند a الرابعة", "لا يهم، كل تخمين يقود إلى القبول"], "المنتصف بعد رمزين. إذا بدأنا السحب عند a الثانية يفرغ المكدّس مبكرًا ويبقى a بلا انتقال. وإذا بدأنا عند a الرابعة يبقى في المكدّس رمزان.", { hints: ["كم رمزًا ندفع، وكم رمزًا نسحب؟"] }),
      ADDED(TIP("في الامتحان", "«برهنوا أن اللغة خالية من السياق» تعني: ابنوا أوتومات مكدّس يقبلها. جملة «الأوتومات يخمّن» وحدها ليست برهانًا.")),
    ],
  },
  {
    title: "حل البند ج: نخمّن ماذا ندفع",
    blocks: [
      HEAD("البند ج من الصفحة السابقة", 2),
      E("`L = {a²ⁿbᵐcᵏ | n, m ≥ 0, 0 < k ≤ n + m}`، والمكدّس **يجب أن يكون فارغًا** في النهاية. حاول أولًا: كم رمزًا ندفع إذا كان `k` أصغر من `n + m`؟"),
      SOLUTION({
        title: "حل السؤال: البند ج",
        steps: [
          "كل `c` تسحب رمزًا، والمكدّس فارغ في النهاية. إذن يجب أن ندفع **بالضبط** `k` رمزًا.",
          "لكن حين نقرأ `a` و `b` لا نعرف `k` بعد. لذلك نخمّن.",
          "لكل زوج `aa` انتقالان: ندفع `A`، أو لا نغيّر المكدّس. ولكل `b` انتقالان مثلهما.",
          "هكذا يمكن أن ندفع أيّ عدد من 0 حتى `n + m`. يوجد طريق ندفع فيه بالضبط `k`.",
          "عند `c` الأولى ننتقل إلى حالة قبول ونسحب `A`. كل `c` بعدها تسحب `A`.",
          "إذا كان `k > n + m` فلا طريق فيه رموز كافية، فتُرفض الكلمة. وإذا كان `k = 0` لا نصل إلى حالة القبول.",
        ],
        answer: "أربع حالات: `q0` (عدد `a` زوجي)، `q1` (فردي)، `q2` (قرأنا `b`)، `q3` (نقرأ `c`، حالة القبول).",
        note: "مثال: aabbc (n = 1، m = 2، k = 1). ندفع مرة واحدة فقط، مثلًا عند aa، ولا ندفع عند b. ثم c تسحب ويفرغ المكدّس.",
      }),
    ],
  },
  {
    title: "ثلاث مجموعات رموز: ممكن أم لا؟",
    blocks: [
      ...WORKED({
        title: "L = {aⁿbᵐcⁿ⁺ᵐ | n, m ≥ 1}",
        read: "ثلاث مجموعات بالترتيب a ثم b ثم c. عدد c يساوي مجموع عدد a وعدد b.",
        given: "الأبجدية {a, b, c}، و n, m ≥ 1. أقصر كلمة: abcc.",
        need: "أوتومات مكدّس حتمي يقبل اللغة.",
        plan: "نسأل: كم مقارنة نحتاج؟ هنا مقارنة واحدة: كل a وكل b تنتظر c واحدة. مكدّس واحد يكفي.",
        steps: [
          "لـ `a` الأولى ندفع `S`، ولكل `a` بعدها `A`. **لماذا S؟** لنعرف متى وصلنا إلى آخر رمز.",
          "لكل `b` ندفع `A` أيضًا. **لماذا الرمز نفسه؟** لأن `c` لا تهتم هل جاء الرمز من `a` أم من `b`.",
          "ننتقل إلى حالة جديدة عند `b` الأولى، كي لا نقبل `a` بعد `b`.",
          "كل `c` تسحب `A`. الحالة `q3` حالة مقارنة، وليست حالة قبول.",
          "حين نسحب `S` نكون قرأنا `n + m` من `c`. ننتقل إلى حالة القبول `q4`.",
        ],
        result: "خمس حالات، وحالة قبول واحدة `q4`.",
        show: [
          T(STACK, stackRows(SUM_AB_C, "abbccc"), { caption: "تتبّع الكلمة abbccc", ltr: [0, 1, 2] }),
          SIM(SUM_AB_C, { title: "أوتومات aⁿbᵐcⁿ⁺ᵐ", words: ["abbccc", "abcc", "abc", "abccc"], word: "abbccc", lang: w => { const s = split3(w); return !!s && s[0] >= 1 && s[1] >= 1 && s[2] === s[0] + s[1]; }, langMax: 8 }),
        ],
        check: ["ينقص `c`: `abc` تنتهي في `q3` وتُرفض.", "تزيد `c`: `abccc` يفرغ مكدّسها قبل النهاية فتعلق.", "بلا `b`: `acc` لا انتقال لها من `q1` عند `c`."],
        mistakes: ["الظن أن ثلاث مجموعات تعني دائمًا أن المكدّس لا يكفي.", "الخلط مع aⁿbⁿcⁿ: هناك نحتاج العدد n مرتين، مرة لـ b ومرة لـ c، والسحب الأول يمحو المعلومة."],
      }),
      HEAD("ابنِ وحدك"),
      DESIGN_MACHINE({
        title: "مهمة مستقلة: المجموع في الوسط",
        intro: "صمّم أوتومات مكدّس حتميًا يقبل اللغة `{aⁿbⁿ⁺ᵐcᵐ | n, m ≥ 1}`.",
        reference: MIDDLE_SUM, maxStates: 9, langMax: 8,
        accept: ["abbc", "aabbbc", "abbbcc"], reject: ["abc", "abcc", "aabbcc"], probes: ["aabbbbcc", "aaabbbbbbccc", "aaabbbbc", "abbbbccc", "aaabbbbbcc"],
        lang: w => { const s = split3(w); return !!s && s[0] >= 1 && s[2] >= 1 && s[1] === s[0] + s[2]; },
        hints: ["اكتب الكلمة هكذا: aⁿbⁿ ثم bᵐcᵐ.", "متى يعرف الأوتومات أن الجزء الأول انتهى؟ ماذا يفعل عند b التالية؟"],
        explanation: "أول n من b تسحب رموز a. بعد سحب S المكدّس فارغ، فنعرف أن الجزء الأول انتهى. كل b بعدها تدفع رمزًا، وكل c تسحبه. سحب S للمرة الثانية يقود إلى القبول.",
      }),
    ],
  },
]);

// ── unit 10 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const A_B2 = tm({ states: ["q0", "q1", "q2", "q3", "q4", "q5"], alphabet: AB, accept: ["q5"], tape: ["A", "B"], t: [
  "q0 → q1 : a/A,R", "q1 → q1 : a/a,R", "q1 → q1 : B/B,R", "q1 → q2 : b/B,R", "q2 → q3 : b/B,L", "q3 → q3 : a/a,L", "q3 → q3 : B/B,L", "q3 → q0 : A/A,R",
  "q0 → q4 : B/B,R", "q4 → q4 : B/B,R", "q4 → q5 : ∆/∆,L"] });
export const MINUS = tm({ states: ["q0", "q1", "q2", "q3", "q4", "q5"], alphabet: ["1", "#"], accept: ["q5"], tape: ["X", "$"], t: [
  "q0 → q0 : 1/1,R", "q0 → q0 : #/#,R", "q0 → q1 : ∆/∆,L", "q1 → q2 : 1/∆,L", "q2 → q2 : 1/1,L", "q2 → q2 : #/#,L", "q2 → q3 : ├/├,R", "q3 → q3 : X/X,R", "q3 → q0 : 1/X,R",
  "q1 → q4 : #/$,L", "q4 → q4 : 1/1,L", "q4 → q5 : X/$,R", "q2 → q2 : X/X,L"] });
const COMPARE = tm({ states: ["q0", "r", "q1", "q2", "q3", "c", "w1", "w0", "v1", "v0", "e", "acc"], alphabet: ["1", "#"], accept: ["acc"], tape: ["X", "$", "0"], t: [
  "q0 → q0 : 1/1,R", "q0 → r : #/#,R", "r → r : 1/1,R", "r → q1 : ∆/∆,L", "q1 → q2 : 1/∆,L", "q2 → q2 : 1/1,L", "q2 → q2 : #/#,L", "q2 → q3 : X/X,R", "q2 → q3 : ├/├,R", "q3 → q0 : 1/X,R",
  "q3 → v0 : #/$,R", "q1 → c : #/#,L", "c → w1 : 1/1,R", "c → w0 : X/X,R", "c → w0 : ├/├,R", "w1 → v1 : #/$,R", "w0 → v0 : #/$,R",
  "v1 → e : ∆/1,R", "v0 → e : ∆/0,R", "v0 → e : 1/0,R", "e → acc : ∆/$,R", "e → acc : 1/$,R"] });
const numbers = (w, n) => (/^[1#]*$/.test(w) && w.split("#").length === n ? w.split("#").map(x => x.length) : null);
const minusTape = (x, y) => [ones(x) + "#" + ones(y), "X".repeat(y - 1) + "$" + ones(x - y) + "$"];
/** After every round of MINUS: the tape when the machine enters `q0` again (the blanks at its end dropped). */
export function rounds(word) {
  return tapeRows(MINUS, word).map(([q, t]) => [q, t.replace(/[[\]]/g, "").replace(/∆+$/, "")]).filter(([q], i, all) => q === "q0" && (i === 0 || all[i - 1][0] !== "q0")).map(([, t]) => t);
}
const TAPES = [...rounds("1111#111"), "├XX11#11", "├X111#1"];
export const TAPE_LANGUAGE_PAGES = bookOnly([
  {
    title: "مهمة مستقلة: aⁿb²ⁿ على الشريط",
    blocks: [
      HEAD("ابنِ وحدك", 2),
      E("في `aⁿbⁿ` علّمنا في كل جولة `a` واحدة و `b` واحدة. هنا يتغيّر شيء واحد. قبل البناء اكتب الشريط بعد الجولة الأولى للكلمة `aabbbb`."),
      DESIGN_MACHINE({
        title: "صمّم الآلة: aⁿb²ⁿ",
        intro: "صمّم آلة تورنغ تقبل اللغة `{aⁿb²ⁿ | n ≥ 1}`. الكلمة مكتوبة بعد ├، والرأس على أول رمز.",
        reference: A_B2, maxStates: 8, langMax: 9, maxLength: 9,
        accept: ["abb", "aabbbb"], reject: ["", "ab", "abbb", "aabb"],
        lang: w => { const s = split2(w); return !!s && s[0] >= 1 && s[1] === 2 * s[0]; },
        hints: ["في كل جولة: a واحدة، وكم b؟", "بعد أن تنتهي كل a افحص أن الشريط ليس فيه b بلا علامة."],
        explanation: "في كل جولة نعلّم a واحدة بـ A و b اثنتين بـ B، ثم نعود يسارًا إلى آخر A. حين لا تبقى a نمرّ على رموز B حتى الخانة الفارغة. إذا وجدنا b بلا علامة لا يوجد انتقال، فتُرفض الكلمة.",
      }),
    ],
  },
]);
export const TAPE_FUNCTION_PAGES = bookOnly([
  {
    title: "f(x) = x + 2: ماذا تفعل كل حالة؟",
    blocks: [
      HEAD("نقرأ الآلة حالة حالة", 2),
      E("آلة `f(x) = x + 2` مرسومة في أول الدرس. هنا نسأل عن كل حالة: ماذا تتذكّر، ولماذا تكتب ما تكتبه؟"),
      T(["الحالة", "ماذا تفعل؟", "لماذا؟"], [
        ["q0", "على 1: تكتب $ وتنتقل إلى q1. على ∆ (أي x = 0): تكتب $ وتنتقل إلى q2.", "الجواب يجب أن يبدأ بـ $. لا مكان قبل الكلمة، فنكتب فوق أول 1."],
        ["q1", "تتحرّك يمينًا فوق بقية الآحاد. على ∆ تكتب 1.", "هذا بدل الـ 1 الذي صار $. الآن بعد $ يوجد x من الآحاد."],
        ["q2 ثم q3", "كل واحدة تكتب 1.", "هذه هي الزيادة: 2."],
        ["q4", "تكتب $ وتنتقل إلى q5.", "نغلق الجواب."],
        ["q5", "حالة قبول.", "الآلة تتوقّف."],
      ]),
      E("**التحقّق:** عند `x = 3` نكتب `$`، ويبقى `11`، ثم نضيف `1` و `1` و `1`، ثم `$`. الناتج `$11111$`: خمسة. وعند `x = 0` نكتب `$`، ثم `1` و `1`، ثم `$`: اثنان."),
      MC("نريد f(x) = x + 3. ما أقل تغيير؟", ["نكتب $ في مكان آخر", "*نضيف حالة واحدة تكتب 1 قبل حالة $ الأخيرة", "نغيّر الانتقال عند x = 0 فقط"], "كل حالة من q2 و q3 تضيف 1. حالة ثالثة مثلهما تضيف 1 آخر، لكل x ولـ x = 0 أيضًا.", { hints: ["أيّ حالات تكتب الزيادة؟"] }),
      ADDED(NOTE("أخطاء شائعة", "نسيان أن أول 1 صار $، فينقص الجواب واحدًا. نسيان الحالة x = 0. نسيان إحدى علامتي $.")),
    ],
  },
  {
    title: "مثال محلول: الطرح x − y",
    blocks: [
      ...WORKED({
        title: "f(x, y) = x − y، حيث x ≥ y ≥ 1",
        read: "المدخل عددان، والمطلوب عدد يُكتب بين علامتي $. الشرط x ≥ y ≥ 1 يعفينا من الناتج السالب ومن y = 0.",
        given: "الشريط بعد ├ فيه 1ˣ#1ʸ. مثلًا 1111#11 يعني x = 4 و y = 2.",
        need: "آلة تورنغ تترك x − y من الآحاد بين علامتي $.",
        plan: "الطرح يعني: كل 1 من y يلغي 1 واحدًا من x. الآلة لا تعدّ، فنعمل في جولات: في كل جولة نلغي واحدًا من كل جهة.",
        steps: [
          "`q0` تمشي يمينًا حتى نهاية الكلمة، ثم خطوة يسارًا إلى `q1`.",
          "`q1` على الرمز الأخير. إذا كان `1` فهو من `y`: نمحوه (نكتب `∆`). **لماذا من النهاية؟** المحو من الطرف لا يترك فراغًا في الوسط.",
          "`q2` تعود يسارًا حتى `├`، ثم `q3` تتجاوز كل `X` وتجد أول `1` باقٍ من `x`، وتكتب مكانه `X`.",
          "نعود إلى `q0` ونبدأ جولة جديدة.",
          "إذا وجدت `q1` الرمز `#` فقد انتهى `y`. نكتب `$` مكان `#`: هذه نهاية الجواب.",
          "`q4` تمشي يسارًا فوق الآحاد الباقية، وعند أول `X` تكتب `$`: هذه بداية الجواب.",
        ],
        result: "بين علامتي `$` يبقى `x − y` من الآحاد.",
        show: [
          T(["متى؟", "الشريط"], [...rounds("1111#11").map((t, i) => [i === 0 ? "البداية" : "بعد الجولة " + i, t]), ["النهاية", "├" + minusTape(4, 2)[1]]], { caption: "المدخل 1111#11 جولة جولة", ltr: [1] }),
          SIM(MINUS, { title: "آلة x − y", words: ["1111#11", "11#11", "111#1"], word: "1111#11", tapes: [[4, 2], [2, 2], [3, 1], [5, 4], [1, 1], [5, 2]].map(([x, y]) => minusTape(x, y)) }),
        ],
        check: ["حالة عادية: `x = 4`، `y = 2`، والناتج `11`.", "حالة حدّية `x = y`: الناتج `$$`، أي صفر.", "نعدّ الجولات: يجب أن تكون `y` بالضبط."],
        mistakes: ["محو 1 من y قبل وضع علامة على x ثم نسيان الجهة الثانية.", "نسيان تجاوز X في الجولة الثانية.", "كتابة $ في مكان واحد فقط."],
      }),
    ],
  },
  {
    title: "أكمل التتبّع، ثم قارن وحدك",
    blocks: [
      HEAD("أكمل جدول التتبّع", 2),
      E("نشغّل آلة الطرح من الصفحة السابقة على `1111#111`، أي `x = 4` و `y = 3`. ما الشريط بعد كل جولة؟ جاوب في الجدول قبل أن تشغّل المحاكي."),
      PTABLE(["متى؟", "الشريط"], rounds("1111#111").map((t, i) => [i === 0 ? "البداية" : "بعد الجولة " + i, i === 0 ? t : { sel: [...TAPES].sort(), key: t }]), { ltr: [1] }),
      MC("ماذا بين علامتي $ في النهاية؟", ["لا شيء", "*1", "11", "111"], "ثلاث جولات تلغي ثلاثة آحاد من x. يبقى 4 − 3 = 1.", { hints: ["كم X على الشريط بعد الجولة الأخيرة؟"] }),
      HEAD("ابنِ وحدك"),
      E("هذه المهمة على نمط أسئلة المقارنة في الامتحان. الجولات هي نفسها، لكن السؤال تغيّر: لا نريد الفرق، بل **من انتهى أولًا**."),
      DESIGN_MACHINE({
        title: "مهمة مستقلة: هل x > y؟",
        intro: "صمّم آلة تورنغ تستقبل `1ˣ#1ʸ`، حيث `x, y ≥ 0`. تكتب الآلة على الشريط `$1$` إذا كان `x > y`، و `$0$` في كل حالة أخرى. مدخلات من شكل آخر لا تُفحص.",
        reference: COMPARE, maxStates: 12, mode: "compute", langMax: 9, maxLength: 9,
        fn: w => { const n = numbers(w, 2); return n ? (n[0] > n[1] ? "1" : "0") : null; },
        compute: [{ word: "111#1", answer: "1" }, { word: "11#11", answer: "0" }, { word: "1#111", answer: "0" }, { word: "#", answer: "0" }],
        hints: ["استعمل جولات آلة الطرح: امحُ 1 من y، وعلّم 1 من x.", "إذا انتهى y: هل بقي 1 قبل #؟ إذا انتهى x أولًا: ما الجواب؟", "افحص الحالات الحدّية: x = 0، y = 0، x = y."],
        explanation: "في كل جولة نمحو 1 من y ونعلّم 1 من x. إذا لم نجد 1 في x فالجواب 0. إذا انتهى y ننظر إلى الرمز قبل #: إذا كان 1 فالجواب 1، وإلا فالعددان متساويان والجواب 0. نكتب $ مكان #، ثم الجواب، ثم $.",
      }),
    ],
  },
]);

// ── unit 11 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const SHORT_2020 = ["q0 → odd : 1/$,R", "odd → even : 1/1,R", "even → odd : 1/1,R", "odd → O : #/1,R", "even → E : #/1,R", "E → E : 1/1,R",
  "q0 → A : #/$,R", "A → A : 1/1,R", "A → B : #/1,R", "B → B : 1/1,R", "B → C : ∆/∆,L", "C → acc : 1/$,R"];
/** Bagrut 2020 in one pass: nine states. The answer is right for every x, y, z ≥ 0. */
export const F2020 = tm({ states: ["q0", "odd", "even", "O", "E", "A", "B", "C", "acc"], alphabet: ["1", "#"], accept: ["acc"], tape: ["$"], t: [...SHORT_2020, "O → acc : 1/$,R", "O → acc : #/$,R", "E → acc : #/$,R"] });
/** The same, reading on to the end so that an input that is not three numbers is not accepted: the judge then skips it. */
const F2020_REF = tm({ states: ["q0", "odd", "even", "O", "E", "A", "B", "C", "V1", "V2", "acc"], alphabet: ["1", "#"], accept: ["acc"], tape: ["$"], t: [...SHORT_2020,
  "O → V1 : 1/$,R", "O → V2 : #/$,R", "E → V2 : #/$,R", "V1 → V1 : 1/1,R", "V1 → V2 : #/#,R", "V2 → V2 : 1/1,R", "V2 → acc : ∆/∆,L"] });
export const f2020 = (x, y, z) => (x === 0 ? y + z : x % 2 === 0 ? x + y : x);
/** Every page of this phase, for the tests that pin the ids published before it. */
export const WORKED_PAGE_IDS = ["m03-l03-p03", "m04-l02-p05", "m04-l02-p06", "m04-l02-p07", "m05-l03-p03", "m05-l03-p04", "m08-l02-p03", "m08-l02-p04", "m08-l03-p04", "m08-l03-p05",
  "m09-l01-p03", "m09-l01-p04", "m09-l01-p05", "m10-l02-p04", "m10-l03-p04", "m10-l03-p05", "m10-l03-p06", "m11-l01-p04"];
export const BAGRUT_2020_PAGES = bookOnly([
  {
    title: "سؤال بجروت 2020: حل موجّه وفحص",
    blocks: [
      HEAD("نحلّ سؤال 2020 معًا", 2),
      T(["قبل أن نبدأ", ""], [
        ["كيف نقرأ السؤال؟", "دالة بثلاث حالات. x هو الذي يحدّد الحالة، فنبدأ منه."],
        ["ما المعطى؟", "الشريط بعد ├ فيه 1ˣ#1ʸ#1ᶻ. الأعداد غير سالبة: يمكن أن يكون كل عدد 0."],
        ["ما المطلوب؟", "إذا كان x = 0 فالناتج y + z. إذا كان x زوجيًا وأكبر من 0 فالناتج x + y. إذا كان x فرديًا فالناتج x. الناتج بين علامتي $."],
        ["كيف نختار الطريق؟", "نبحث عن جزء متّصل من الشريط فيه العدد المطلوب تقريبًا، ونحيطه بعلامتي $."],
      ]),
      GUIDED({
        title: "نحلّ خطوة خطوة",
        prompt: "قبل فتح الخطوات: ماذا يجب أن تتذكّر الآلة وهي تقرأ `x`؟",
        steps: [
          "الرمز الأول يفصل الحالة الأولى: إذا كان `#` فإن `x = 0`.",
          "إذا كان الرمز الأول `1` نكتب مكانه `$`. نقص 1 من `x`، فيجب أن نُرجعه لاحقًا. ثم حالتان تتبادلان: `x` فردي، `x` زوجي.",
          "`x` فردي، ووصلنا إلى `#`: نكتب `1` مكان `#`، فعاد العدد `x`. ثم نكتب `$` فوق الرمز التالي مهما كان.",
          "`x` زوجي، ووصلنا إلى `#`: نكتب `1` مكان `#`، ثم نتجاوز `y`، ونكتب `$` مكان `#` الثاني. بين العلامتين `x + y`.",
          "`x = 0`: نكتب `$` مكان `#` الأول، نتجاوز `y`، ونكتب `1` مكان `#` الثاني، ثم نتجاوز `z`. زاد 1، فنكتب `$` فوق آخر `1`. بين العلامتين `y + z`.",
        ],
        result: "مرور واحد يكفي، وبتسع حالات. توجد حلول أخرى صحيحة.",
        explanation: "الفكرة التي وفّرت العمل: # يصير 1 ليعوّض الـ 1 الذي صار $.",
      }),
      HEAD("ابنِها وافحصها"),
      DESIGN_MACHINE({
        title: "صمّم آلة بجروت 2020",
        intro: "صمّم آلة تورنغ تحسب `f(x, y, z)`: إذا كان `x = 0` فالناتج `y + z`؛ إذا كان `x > 0` وزوجيًا فالناتج `x + y`؛ إذا كان `x` فرديًا فالناتج `x`. المدخل `1ˣ#1ʸ#1ᶻ`، والناتج بين علامتي $. مدخلات من شكل آخر لا تُفحص.",
        reference: F2020_REF, maxStates: 12, mode: "compute", langMax: 9, maxLength: 9,
        fn: w => { const n = numbers(w, 3); return n ? ones(f2020(...n)) : null; },
        compute: [{ word: "#11#1", answer: "111" }, { word: "11#1#1", answer: "111" }, { word: "111##", answer: "111" }, { word: "##", answer: "" }],
        hints: ["ابدأ بحالة واحدة من الثلاث، وافحصها، ثم أضف الثانية.", "إذا كتبت $ فوق أول 1، أين تُرجع هذا الـ 1؟", "افحص y = 0 و z = 0 في كل حالة."],
        explanation: "الرمز الأول يخبرنا هل x = 0. حالتان تتبادلان لفحص الزوجية. # الذي بعد x (أو بعد y حين x = 0) يصير 1، وعلامتا $ تحيطان بالجزء المطلوب.",
      }),
      ADDED(NOTE("قائمة فحص قبل التسليم", "هل عالجت y = 0 و z = 0؟ هل فحصت الزوجية بحالتين؟ هل أرجعت الـ 1 الذي صار $؟ هل كتبت علامتي $ الاثنتين؟")),
      SOLUTION({
        title: "حل السؤال: آلة بتسع حالات (بعد أن تحاول)",
        steps: F2020.states.filter(q => !F2020.accept.includes(q)).map(q => "من `" + q + "`: " + F2020.transitions.filter(t => t.from === q).map(t => "`" + t.read + "/" + t.write + "," + t.move + " → " + t.to + "`").join("، ") + "."),
        answer: "البداية `q0`، وحالة القبول `acc`. `odd` و `even`: عدد الآحاد التي قرأناها من `x` فردي أو زوجي.",
        note: "كل سطر يعطي: الرمز المقروء / الرمز المكتوب، اتجاه الحركة، ثم الحالة التالية. انسخها إلى المصمّم إذا أردت تشغيلها.",
      }),
      ADDED({ ...NOTE("هذا حل مقترح", "السؤال من صفحة «بجروت 2020» في هذا الدرس. الحل من إعداد الكتاب، وليس حلًّا رسميًّا ولا سلّم تصحيح."), kind: "important" }),
    ],
  },
]);
