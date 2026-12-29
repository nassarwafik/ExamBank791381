import type { LearningActivityProps } from "./engine";

// EDU-11 — the reader of `guided / staged-help / v1` and the book's suggested self-assessment, by the kind of question (StagedHelpActivity.tsx).
export const HELP_KINDS = ["claim", "words", "regular", "closure", "trace", "cases", "example", "build", "short", "trace-code", "method", "program", "class"] as const;
export type HelpKind = (typeof HELP_KINDS)[number];

/** What to look for in a written answer, and out of ten how much of it that is. General by kind, so it tells no answer. */
export const RUBRICS: Readonly<Record<HelpKind, readonly (readonly [string, number])[]>> = {
  claim: [["قرار واضح", 2], ["سبب عامّ، أو مثال مناقض محدّد يحقّق الشرط", 5], ["حساب النتيجة وبيان أنّها تؤيّد القرار", 3]],
  words: [["قرار صحيح لكل كلمة", 4], ["لكل كلمة مقبولة: كل الشروط فُحصت", 3], ["لكل كلمة مرفوضة: ذُكر الشرط الذي لا يتحقّق", 3]],
  regular: [["قرار واضح لكل لغة", 3], ["ماذا يجب أن تتذكّر الآلة", 4], ["لماذا يوجد له حدّ أو لا يوجد", 3]],
  closure: [["تعريف دقيق للغات البسيطة", 3], ["سبب نظاميّة كل واحدة منها", 3], ["كتابة L بالعمليّات الصحيحة", 2], ["ذكر صفات الانغلاق والاستنتاج", 2]],
  trace: [["كل الخطوات بالترتيب", 5], ["الحالة ومكان الرأس في كل خطوة", 3], ["الشريط الأخير وسبب التوقّف", 2]],
  cases: [["قرار لكل حالة", 3], ["مثال بشريط المدخَلات وشريط المخرَجات", 4], ["تفسير مكان الخطأ عندما لا تعمل الآلة", 3]],
  example: [["كلمة تناسب المطلوب في كل بند", 5], ["فحص كل الشروط على الكلمة", 3], ["ذكر الشرط الذي لا يتحقّق", 2]],
  build: [["فكرة الآلة ومعنى حالاتها", 3], ["الأسهم صحيحة وكاملة", 4], ["حالات القبول", 1], ["الحالات الخاصّة: الكلمة الأقصر، والقيم الصغرى", 2]],
  short: [["الجواب صحيح وكامل", 6], ["الطريقة أو السبب", 4]],
  // CS4 — the programming exams (899371b)
  "trace-code": [["جدول متابعة فيه عمود لكل متغيّر", 3], ["قيم صحيحة في كل دورة، حتى آخر دورة", 5], ["المخرَج أو القيمة الأخيرة", 2]],
  method: [["العنوان: النوع المُعاد والمعاملات", 2], ["الحلقة والحدود صحيحة", 3], ["الشرط والحساب صحيحان", 3], ["القيمة المُعادة في كل الحالات", 2]],
  program: [["استقبال كل القيم بالترتيب والنوع الصحيحين", 2], ["قيم بداية صحيحة للمتغيّرات", 2], ["الشروط والحلقات", 4], ["المخرَج كما طُلب", 2]],
  class: [["الصفات بالنوع الصحيح وخاصّة", 2], ["العمليّة البنائيّة تضع كل صفة", 2], ["العمليّات المطلوبة: العنوان والجسم", 4], ["استعمال عمليّات الكائن بدل صفاته الخاصّة", 2]],
};

export interface StagedHelp { kind: HelpKind; stages: readonly string[]; why: string; lesson: string; path: readonly { label: string; text: string }[]; book: string }

/** The help a block carries; null = not whole (the block shows its empty state, never a guess). */
export function readStagedHelp(block: LearningActivityProps["block"]): StagedHelp | null {
  if (block.type !== "guided") return null;
  const { kind, stages, why, lesson, path, book } = (block.config ?? {}) as { book?: unknown; kind?: unknown; stages?: { text?: unknown }[]; why?: { text?: unknown }; lesson?: { text?: unknown }; path?: unknown };
  const texts = Array.isArray(stages) ? stages.map(s => s?.text).filter((t): t is string => typeof t === "string" && t !== "") : [];
  if (texts.length !== 3) return null;
  if (!HELP_KINDS.includes(kind as HelpKind) || typeof why?.text !== "string" || typeof lesson?.text !== "string") return null;
  // EDU-14 — the pages of the teaching book that lead to this question; optional, and a row that is not whole is left out
  const rows = (Array.isArray(path) ? path : []).filter((r): r is { label: string; text: string } => typeof r?.label === "string" && typeof r?.text === "string");
  return { kind: kind as HelpKind, stages: texts, why: why.text, lesson: lesson.text, path: rows, book: typeof book === "string" && book.trim() ? book : "الأتمتة" };   // CS4 — the teaching book the path is in
}
