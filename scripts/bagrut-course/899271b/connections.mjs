// EDU-14 (docs/enterprise-edu14-connections.md) — what each exam question needs from the teaching book 899271, page by page: the concept, what to
// know before it, a solved example, a simulator and a practice page. Text, not links: the platform has no link between two books. The learner
// sees it with the third stage of the help, before the answer: a question with two possible sides is sent to pages about both.
export const PAGE_TITLES = {
  "m01-l03-p01": "الأبجدية، الكلمة، اللغة، الطول", "m01-l04-p02": "المهمة 2: ثلاث لغات", "m01-l05-p01": "تدريبات الوحدة (1)",
  "m02-l02-p02": "حالة القبول، المسار، حالة المصيدة", "m02-l03-p01": "اللغة المنتظمة والأوتومات الحتمي الكامل",
  "m03-l01-p01": "خطوات بناء أوتومات منتهٍ حتمي كامل", "m03-l06-p02": "تبدأ بـ ab، طولها فردي، ولا aa فيها", "m03-l07-p01": "تدريبات الوحدة (1)", "m03-l08-p02": "نحلّ معًا: عدد b يقبل القسمة على 3",
  "m04-l01-p01": "اتحاد لغتين وتقاطعهما", "m04-l01-p02": "مثال 1: لغات منتهية", "m04-l02-p04": "المثال: أوتومات التقاطع الناتج", "m04-l03-p01": "تعريف ومثال", "m04-l04-p01": "تدريبات الوحدة (1)", "m04-l04-p02": "تدريبات الوحدة (2)",
  "m06-l02-p01": "هل كل لغة غير منتهية منتظمة؟", "m06-l03-p01": "تدريبات الوحدة (1)", "m06-l04-p02": "نحلّ معًا: منتظمة أم لا؟",
  "m07-l01-p01": "العمليات على اللغات: التعريفات", "m07-l02-p01": "جدول خصائص الانغلاق", "m07-l02-p03": "الانغلاق على المتمّمة", "m07-l02-p04": "الانغلاق على التسلسل", "m07-l02-p05": "الانغلاق على العكس", "m07-l02-p09": "الانغلاق لا يُعكس", "m07-l02-p10": "برهان مستقل: ثلاثة شروط", "m07-l02-p11": "إثراء: النجمة والتعابير المنتظمة", "m07-l03-p01": "تدريبات الوحدة (1)", "m07-l04-p03": "نحلّ معًا: نحسب التسلسل والقوة والعكس", "m07-l04-p04": "نحلّ معًا: هل الكلمة في R(L) · L؟ أين نقسم؟", "m07-l04-p02": "نحلّ معًا: الطرح بالتقاطع والمتمّمة",
  "m08-l01-p02": "المكوّنات الستة والكتابة المعتمدة", "m08-l02-p02": "تتبّع المكدّس: الكلمة aaabbb", "m08-l03-p05": "مهمتان مستقلتان بلا حل مرسوم", "m08-l05-p01": "نحلّ معًا: aⁿb²ⁿ",
  "m09-l02-p02": "الاتحاد",
  "m10-l01-p02": "التعريف الصوري والكتابة المعتمدة", "m10-l01-p03": "متى تتوقف آلة تورنغ؟", "m10-l02-p01": "مثال: awb", "m10-l02-p02": "مثال: aⁿbⁿ", "m10-l03-p01": "مثال: f(x) = x + 2", "m10-l03-p02": "مثال: X + Y", "m10-l03-p03": "مثال: هل طول الكلمة زوجي؟", "m10-l03-p04": "f(x) = x + 2: ماذا تفعل كل حالة؟", "m10-l03-p05": "مثال محلول: الطرح x − y", "m10-l03-p06": "أكمل التتبّع، ثم قارن وحدك", "m10-l06-p01": "تدريبات الوحدة (1)", "m10-l06-p02": "تدريبات الوحدة (2)", "m10-l06-p03": "تدريبات الوحدة (3): صمّم آلة تورنغ تميّز لغة", "m10-l06-p04": "تدريبات الوحدة (4): صمّم آلة تورنغ تحسب دالة", "m10-l07-p01": "نحلّ معًا: المتناظرات w = R(w)",
  "m11-l01-p01": "بجروت 2016: دالة حسب باقي القسمة على 3",
};
/** By subject: [concept, know before, solved example, simulator, practice]. */
export const PATHS = {
  words: ["شروط اللغة، وفحص كلمة شرطًا شرطًا", "m01-l03-p01", "m01-l04-p02", "m02-l02-p02", "m01-l05-p01"],
  // EDU-17 — the same, in a language that needs counting (aⁿbᵏaᵏc²ⁿ): its simulator is a push-down automaton's, not a finite automaton's
  wordscf: ["شروط اللغة، وفحص كلمة شرطًا شرطًا، في لغة تحتاج إلى عدّ", "m01-l03-p01", "m01-l04-p02", "m08-l02-p02", "m01-l05-p01"],
  dfa: ["بناء أوتومات حتمي كامل", "m02-l03-p01", "m03-l08-p02", "m03-l01-p01", "m03-l07-p01"],
  partial: ["بناء أوتومات حتمي ليس كاملًا", "m03-l01-p01", "m03-l06-p02", "m04-l03-p01", "m04-l04-p02"],
  decide: ["ماذا يجب أن تتذكّر الآلة؟", "m03-l01-p01", "m06-l04-p02", "m06-l02-p01", "m06-l03-p01"],
  sets: ["الاتحاد والتقاطع", "m04-l01-p01", "m04-l01-p02", "m04-l02-p04", "m04-l04-p01"],
  // EDU-17 — a question on words is sent to a worked example on words (words-ops.mjs), never to the construction of a machine
  join: ["ربط اللغات والقوّة. كتاب الشرح يسمّي الربط «التسلسل»", "m07-l01-p01", "m07-l04-p03", "m07-l02-p04", "m07-l03-p01"],
  member: ["هل الكلمة في ربط لغتين؟ أين نقسمها؟ كتاب الشرح يسمّي الربط «التسلسل» والمقلوبة «العكس»", "m07-l01-p01", "m07-l04-p04", "m07-l02-p04", "m07-l03-p01"],
  reverse: ["عكس اللغة: كلماتها مقلوبة", "m07-l01-p01", "m07-l04-p03", "m07-l02-p05", "m07-l03-p01"],
  star: ["النجمة، وفحص ادّعاء: سبب عامّ أم مثال مناقض", "m07-l01-p01", "m07-l04-p03", "m07-l02-p11", "m07-l02-p09"],
  clos: ["خصائص الانغلاق", "m04-l01-p01", "m07-l04-p02", "m07-l02-p03", "m07-l02-p10"],
  limits: ["خصائص الانغلاق، ولغات نظاميّة وغير نظاميّة", "m07-l02-p01", "m06-l04-p02", "m06-l02-p01", "m07-l02-p09"],
  pda: ["بناء أوتومات المكدّس (الراصّة)", "m08-l01-p02", "m08-l05-p01", "m08-l02-p02", "m08-l03-p05"],
  tmdef: ["تتبّع آلة تورنغ", "m10-l01-p02", "m10-l02-p01", "m10-l03-p03", "m10-l03-p06"],
  tmread: ["ماذا تنفّذ الآلة؟ نفهم دور كل حالة", "m10-l01-p02", "m10-l03-p01", "m10-l03-p03", "m10-l03-p04"],
  tmlang: ["آلة تورنغ تميّز لغة", "m10-l01-p02", "m10-l07-p01", "m10-l02-p02", "m10-l06-p03"],
  tmfn: ["آلة تورنغ تحسب دالة", "m10-l01-p02", "m10-l03-p05", "m10-l03-p02", "m10-l06-p04"],
  halt: ["تشغيل الآلة على الحالات الخاصّة: تقبل، أو تتوقّف بلا قبول، أو لا تتوقّف", "m10-l01-p03", "m10-l03-p01", "m10-l06-p01", "m10-l06-p02"],
};
/** Questions whose subject is narrower than their lesson of help.mjs: the operation they ask about, or what they ask of the machine. */
export const SUBJECT = Object.fromEntries(Object.entries({
  sets: ["m01-l03-p01", "m02-l03-p03", "m03-l03-p02"],
  join: ["m01-l02-p02", "m01-l03-p03", "m01-l03-p04", "m01-l03-p05", "m10-l03-p01"],
  member: ["m04-l04-p03", "m07-l02-p03"],   // EDU-17 — is a word in L1 · L1, in R(L1) · L1: where to cut it
  // EDU-17 — words of a language that needs counting (no finite automaton accepts it), so «جرّب المحاكي» is the stack automaton:
  // a power named twice (aⁿ … bⁿ), or, Review Fix 1, a condition tying two powers (m = n / k = n; m = n + k / k = n + m; k words then
  // dᵏ⁺¹). Two counting languages stay on `words`, with no simulator, because the next item asks whether they are regular (NO_SIMULATOR).
  wordscf: ["m04-l04-p01", "m07-l02-p01", "m03-l02-p02", "m04-l03-p01", "m04-l03-p02", "m08-l03-p01", "m08-l03-p02"],
  reverse: ["m01-l03-p02"],
  star: ["m04-l02-p02", "m06-l03-p01", "m07-l03-p01"],
  limits: ["m01-l02-p01", "m04-l02-p01", "m05-l02-p02", "m08-l02-p02", "m09-l02-p02", "m10-l02-p01"],   // the answer may be either side
  tmread: ["m01-l04-p03", "m06-l04-p04", "m08-l04-p03", "m09-l04-p03"],
}).flatMap(([k, ids]) => ids.map(id => [id, k])));
/** Questions with a closer page than their subject's: { 2: example, 3: simulator }. */
export const CLOSER = {
  "m05-l04-p01": { 2: "m11-l01-p01" },   // by the remainder of 3
  // EDU-17 Review Fix 1 — a language given by two cases (n even / n odd) is the union of two languages: the page runs the union's stack
  // automaton. (m02-l02-p01, n + m ≥ k, had the page of k < n + m; Review Fix 2 takes its simulator away: NO_SIMULATOR below.)
  "m04-l03-p01": { 3: "m09-l02-p02" }, "m04-l03-p02": { 3: "m09-l02-p02" }, "m08-l03-p01": { 3: "m09-l02-p02" }, "m08-l03-p02": { 3: "m09-l02-p02" },
};
/** EDU-17 Review Fix 2 — questions whose help names no simulator, and why. Their language needs counting, but the very next item asks
 * whether it is regular: «في لغة تحتاج إلى عدّ» or a stack automaton's simulator would give that answer away, and a finite automaton's
 * would say the opposite. Their concept stays the neutral one of `words`, and their help has four steps, not five. */
export const NO_SIMULATOR = {
  "m02-l02-p01": "البند التالي (7 ب) يسأل هل L1 نظاميّة: محاكي أيّ آلة يقول الجواب",
  "m03-l04-p02": "البند التالي (9 ب (2)) يسأل هل L نظاميّة: محاكي أيّ آلة يقول الجواب",
};
/** Pages whose example is a line of the text, not a solved question. EDU-17: none is left — every question has a worked example. */
export const IN_TEXT = new Set([]);
const LABELS = ["المفهوم", "يلزمك قبل السؤال", "مثال محلول", "جرّب المحاكي", "تدرّب على سؤال مشابه"];
/** Where the learner goes for a question, as rows of [label, text]. */
export function pathOf(id, lesson) {
  const subject = SUBJECT[id] ?? lesson, row = PATHS[subject]; if (!row) throw new Error("no path in 899271 for " + id + " " + subject);
  return LABELS.flatMap((label, i) => (i === 3 && NO_SIMULATOR[id] ? [] : [{ label, i }])).map(({ label, i }) => {
    const at = CLOSER[id]?.[i] ?? row[i], title = i === 0 ? at : PAGE_TITLES[at];
    if (!title) throw new Error("no such page of 899271: " + at);
    return { label: i === 2 && IN_TEXT.has(at) ? "مثال" : label, text: i === 0 ? title : "الوحدة " + Number(at.slice(1, 3)) + "، صفحة «" + title + "»" };
  });
}
