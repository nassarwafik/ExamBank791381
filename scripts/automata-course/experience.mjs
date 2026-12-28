// EDU-15 (docs/enterprise-edu15-experience.md) — one look for one meaning, and the page that says how the book is used (899271).
import { ADDED, H, P, TABLE } from "./dsl.mjs";

/** Boxes whose colour and label said something else than their text: page id, title of the box, the kind it is. The text does not change. */
export const BOX_KINDS = {
  "m02-l03-p03": ["يُستحسن!", "tip"],                 // advice
  "m04-l01-p01": ["لكل لغة L يتحقق", "important"],     // a rule
  "m04-l02-p04": ["ملاحظة", "tip"],                   // a way to make the table smaller
  "m06-l01-p01": ["ملاحظة مهمة", "important"],        // a theorem
  "m07-l01-p02": ["مهم للتذكر", "remember"],
  "m07-l02-p09": ["إذن", "summary"],
  "m08-l01-p02": ["مهم للتذكر", "remember"],
  "m09-l02-p03": ["نتخيّل الرسم", "tip"],
  "m11-l01-p04": ["قائمة فحص قبل التسليم", "tip"],
};

export const GUIDE_PAGE_ID = "m01-l01-p03";
export const isGuideBlock = id => id.startsWith(GUIDE_PAGE_ID + "-");

/** The four modes are parts of a page, in this order; there is no switch between them (the record says why). */
const GUIDE = {
  title: "كيف تتعلّم من هذا الكتاب؟",
  blocks: [
    ADDED(P("للتعلّم هنا أربعة أوضاع، بهذا الترتيب. لا تجد الأربعة في كل صفحة.")),
    ADDED(TABLE(["الوضع", "ماذا تجد؟", "ماذا تفعل؟"], [
      ["تعلّم", "شرح ورسوم وأمثلة محلولة", "اقرأ، ثم غطِّ الحل واشرح المثال بكلماتك"],
      ["جرّب", "محاكٍ يشغّل الآلة خطوة بخطوة", "اكتب كلمة، وتوقّع الجواب قبل أن تشغّلها"],
      ["تدرّب", "أسئلة بتلميحات، وآلات تبنيها", "حاول وحدك أولًا، ثم افتح التلميح"],
      ["اختبر نفسك", "صفحة «مستواك» والتدريبات في آخر كل وحدة", "حلّ بلا مساعدة، ثم ارجع إلى ما أخطأت فيه"],
    ], { caption: "أربعة أوضاع للتعلّم" })),
    ADDED(P("زر «توسيع» يملأ الشاشة بالمحاكي، وزر «إغلاق» يعيدك إلى مكانك في الدرس.")),
    ADDED(H("ماذا تعني الصناديق؟", 2)),
    ADDED(TABLE(["الصندوق", "معناه"], [
      ["تعريف أو قاعدة", "احفظه وافهمه: نستعمله في كل ما بعده"],
      ["تنبيه أو أخطاء شائعة", "خطأ يقع فيه طلاب كثيرون. توقّف عنده"],
      ["نصيحة", "طريقة تسهّل الحل"],
      ["تذكير", "شيء تعلّمته من قبل ونحتاجه الآن"],
      ["خلاصة", "الفكرة في جمل قليلة"],
      ["مثال محلول", "سؤال وحلّه خطوة بخطوة"],
    ], { caption: "لكل معنى شكل واحد في كل الكتاب، وعنوان الصندوق يقول معناه" })),
    ADDED(P("كتاب «حلول امتحانات بجروت» للمرحلة الأخيرة: ابدأ به بعد أن تنهي الوحدات التي يسأل عنها السؤال.")),
  ],
};

/** The units with their boxes named by what they say, and the guide as the first page. A box that is gone stops the build. */
export function withExperience(units) {
  const left = new Set(Object.keys(BOX_KINDS)), pad = n => String(n).padStart(2, "0");
  const out = units.map(u => ({ ...u, lessons: u.lessons.map((l, li) => ({ ...l, pages: l.pages.map((p, pi) => {
    const id = `m${pad(u.n)}-l${pad(l.no ?? li + 1)}-p${pad(p.no ?? pi + 1)}`;
    if (!BOX_KINDS[id]) return p;
    const [title, kind] = BOX_KINDS[id];
    const boxes = p.blocks.filter(b => b.type === "callout" && b.kind === "warning" && b.title === title);
    if (boxes.length !== 1) throw new Error(id + ": " + boxes.length + " boxes «" + title + "»");
    left.delete(id);
    return { ...p, blocks: p.blocks.map(b => (b === boxes[0] ? { ...b, kind } : b)) };
  }) })) }));
  if (left.size) throw new Error("a box for no page: " + [...left].join(", "));
  const [first, ...rest] = out, [lesson, ...lessons] = first.lessons;
  const no = Math.max(...lesson.pages.map((p, i) => p.no ?? i)) + 1;
  if (no !== 3) throw new Error("a new number for the guide: " + no);
  // the pages without a number of their own count from 1 whatever stands before them (numbered in structure.mjs)
  return [{ ...first, lessons: [{ ...lesson, pages: [{ ...GUIDE, no }, ...lesson.pages] }, ...lessons] }, ...rest];
}
