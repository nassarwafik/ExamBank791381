// EDU-14 (docs/enterprise-edu14-connections.md) — what each exam question needs from the teaching book 899271, page by page: the concept, what to
// know before it, a solved example, a simulator and a practice page. Text, not links: the platform has no link between two books. The learner
// sees it with the third stage of the help, so it names no answer; a «regular or not» question is sent to both kinds of language.
export const PAGE_TITLES = {
  "m01-l03-p01": "الأبجدية، الكلمة، اللغة، الطول", "m01-l04-p02": "المهمة 2: ثلاث لغات", "m01-l05-p01": "تدريبات الوحدة (1)",
  "m02-l02-p02": "حالة القبول، المسار، حالة المصيدة", "m02-l03-p01": "اللغة المنتظمة والأوتومات الحتمي الكامل",
  "m03-l01-p01": "خطوات بناء أوتومات منتهٍ حتمي كامل", "m03-l06-p02": "تبدأ بـ ab، طولها فردي، ولا aa فيها", "m03-l07-p01": "تدريبات الوحدة (1)", "m03-l08-p02": "نحلّ معًا: عدد b يقبل القسمة على 3",
  "m04-l01-p01": "اتحاد لغتين وتقاطعهما", "m04-l01-p02": "مثال 1: لغات منتهية", "m04-l03-p01": "تعريف ومثال", "m04-l04-p02": "تدريبات الوحدة (2)",
  "m06-l02-p01": "هل كل لغة غير منتهية منتظمة؟", "m06-l03-p01": "تدريبات الوحدة (1)", "m06-l04-p02": "نحلّ معًا: منتظمة أم لا؟",
  "m07-l01-p01": "العمليات على اللغات: التعريفات", "m07-l02-p03": "الانغلاق على المتمّمة", "m07-l02-p04": "الانغلاق على التسلسل", "m07-l02-p05": "الانغلاق على العكس", "m07-l02-p10": "برهان مستقل: ثلاثة شروط",
  "m07-l02-p11": "إثراء: النجمة والتعابير المنتظمة", "m07-l03-p01": "تدريبات الوحدة (1)", "m07-l04-p02": "نحلّ معًا: الطرح بالتقاطع والمتمّمة",
  "m08-l01-p02": "المكوّنات الستة والكتابة المعتمدة", "m08-l02-p02": "تتبّع المكدّس: الكلمة aaabbb", "m08-l03-p05": "مهمتان مستقلتان بلا حل مرسوم", "m08-l05-p01": "نحلّ معًا: aⁿb²ⁿ",
  "m10-l01-p02": "التعريف الصوري والكتابة المعتمدة", "m10-l01-p03": "متى تتوقف آلة تورنغ؟", "m10-l02-p01": "مثال: awb", "m10-l02-p02": "مثال: aⁿbⁿ", "m10-l03-p02": "مثال: X + Y",
  "m10-l03-p03": "مثال: هل طول الكلمة زوجي؟", "m10-l03-p04": "f(x) = x + 2: ماذا تفعل كل حالة؟", "m10-l03-p05": "مثال محلول: الطرح x − y", "m10-l04-p01": "آلة لا تتوقف، وأطروحة تشرتش وتورنغ",
  "m10-l06-p02": "تدريبات الوحدة (2)", "m10-l06-p03": "تدريبات الوحدة (3): صمّم آلة تورنغ تميّز لغة", "m10-l06-p04": "تدريبات الوحدة (4): صمّم آلة تورنغ تحسب دالة", "m10-l07-p01": "نحلّ معًا: المتناظرات w = R(w)",
  "m11-l01-p01": "بجروت 2016: دالة حسب باقي القسمة على 3", "m11-l01-p02": "آلة تورنغ لا تتوقف",
};
/** By the lesson key of help.mjs: [concept, know before, solved example, simulator, practice]. */
export const PATHS = {
  words: ["شروط اللغة، وفحص كلمة شرطًا شرطًا", "m01-l03-p01", "m01-l04-p02", "m02-l02-p02", "m01-l05-p01"],
  dfa: ["بناء أوتومات حتمي كامل", "m02-l03-p01", "m03-l08-p02", "m03-l01-p01", "m03-l07-p01"],
  partial: ["بناء أوتومات حتمي ليس كاملًا", "m03-l01-p01", "m03-l06-p02", "m04-l03-p01", "m04-l04-p02"],
  decide: ["ماذا يجب أن تتذكّر الآلة؟", "m03-l01-p01", "m06-l04-p02", "m06-l02-p01", "m06-l03-p01"],
  ops: ["العمليات على اللغات", "m07-l01-p01", "m04-l01-p02", "m07-l02-p04", "m07-l03-p01"],
  clos: ["خصائص الانغلاق", "m04-l01-p01", "m07-l04-p02", "m07-l02-p03", "m07-l02-p10"],
  pda: ["بناء أوتومات المكدّس (الراصّة)", "m08-l01-p02", "m08-l05-p01", "m08-l02-p02", "m08-l03-p05"],
  tmdef: ["تتبّع آلة تورنغ", "m10-l01-p02", "m10-l02-p01", "m10-l03-p03", "m10-l03-p04"],
  tmlang: ["آلة تورنغ تميّز لغة", "m10-l01-p02", "m10-l07-p01", "m10-l02-p02", "m10-l06-p03"],
  tmfn: ["آلة تورنغ تحسب دالة", "m10-l01-p02", "m10-l03-p05", "m10-l03-p02", "m10-l06-p04"],
  halt: ["متى تعمل الآلة، ومتى لا تتوقف", "m10-l01-p03", "m11-l01-p02", "m10-l04-p01", "m10-l06-p02"],
};
/** Questions with a closer page than their concept's: { 2: example, 3: simulator }. */
export const CLOSER = {
  "m01-l03-p02": { 3: "m07-l02-p05" }, "m04-l04-p03": { 3: "m07-l02-p05" },                                        // the reverse of a language
  "m04-l02-p02": { 3: "m07-l02-p11" }, "m06-l03-p01": { 3: "m07-l02-p11" }, "m07-l03-p01": { 3: "m07-l02-p11" },   // the star
  "m05-l04-p01": { 2: "m11-l01-p01" },                                                                             // by the remainder of 3
};
const LABELS = ["المفهوم", "يلزمك قبل السؤال", "مثال محلول", "جرّب المحاكي", "تدرّب على سؤال مشابه"];
/** Where the learner goes for a question, as rows of [label, text]. */
export function pathOf(id, lesson) {
  const row = PATHS[lesson]; if (!row) throw new Error("no path in 899271 for " + id + " " + lesson);
  return LABELS.map((label, i) => {
    const at = CLOSER[id]?.[i] ?? row[i], title = i === 0 ? at : PAGE_TITLES[at];
    if (!title) throw new Error("no such page of 899271: " + at);
    return { label, text: i === 0 ? title : "الوحدة " + Number(at.slice(1, 3)) + "، صفحة «" + title + "»" };
  });
}
