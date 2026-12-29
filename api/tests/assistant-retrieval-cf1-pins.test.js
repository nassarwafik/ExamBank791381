import { describe, it, expect } from "vitest";
import { courseIndex } from "../src/lib/assistant/retrieval-index.js";

// CF1 (docs/enterprise-content-fixes-cf1.md §6) — INDEPENDENT of the exclusion code: the pages whose solutions CF1 moved into a hidden
// window or after it, named solution snippets that must be ABSENT from the course's indexed passages, and named statements and
// teaching texts of the same pages that must be PRESENT. Written from the content audit (CA-01, 04, 05, 08, 09, 11, 12, 13), not from
// the index's rules.
// EDU-01 — compared without the invisible direction marks (LRI / PDI), so an «absent» sentence cannot hide behind one
const passagesOf = (courseId, pageId) => courseIndex(courseId).passages.filter(p => p.pageId === pageId).map(p => p.text).join("\n").replace(/[\u2066\u2069\u2060]/g, "");   // EDU-17: and the word joiner a short run keeps after «|» and «-» (U+2060)
const PIN = [
  // RF1 (LOW-1): the book's «خلاصة» states the result the exercise asks to prove: it follows the window and is out with it.
  ["899271", "899271-m09-l01-p01", ["على الأوتومات أن يخمّن أين المنتصف", "يكفي أوتومات حتمي", "لا يوجد أوتومات مكدّس حتمي يقبل لغة «المرآة غير المعلّمة»"],
    ["برهن أن اللغة L = {wcR(w) | w فوق {a,b}} خالية من السياق.", "ثم برهن أن اللغة L = {wR(w) | w فوق {a,b}} خالية من السياق."]],
  // RF1 (LOW-2): the solution machine of «المهمة 8», drawn at the end of the page, is out of the index as on the baseline.
  ["899271", "899271-m03-l05-p01", ["q4 حالة مصيدة: تتذكّر أن الكلمة لم تبدأ كما يجب.", "q2 تتذكّر أن الكلمة بدأت كما يجب بـ ab، لكنها لا تنتهي بـ a.",
    "المهمة 8: تبدأ بـ ab وتنتهي بـ a", "DFA بحالات q0، q1، q2، q3، q4"],
    ["ابنِ أوتومات منتهيًا حتميًا يقبل لغة كل الكلمات فوق {a,b,c} التي تبدأ بـ ab وتنتهي بـ a.", "صمّم الآلة: المهمة الإضافية 1", "صمّم الآلة: المهمة الإضافية 2"]],
  // RF1 (LOW-1): the bounded aⁿbⁿ machine and the sentence before it hint at L2 and L3: they follow the window and are out with it.
  ["899271", "899271-m06-l02-p01", ["L2 منتظمة لأنها منتهية", "الأوتومات الحتمي لا يتذكّر إلا بحالاته", "aⁿbⁿ حتى n = 3 فقط: حالة لكل عدد"],
    ["أمامك 4 لغات. لكل لغة حدّد هل هي منتظمة أم غير منتظمة، وعلّل", "لغة غير منتظمة هي لغة لا يمكن وصفها بأوتومات منتهٍ حتمي كامل."]],
  ["899271", "899271-m03-l06-p03", ["الخروج عن المجال", "بجروت 2018: الحل"], ["انتبه: لا يجوز إضافة حالات.", "أمثلة للغات إضافية"]],
  ["899271", "899271-m10-l02-p03", ["ونستمر يمينًا حتى نجد c فنعلّمه بـ C"],
    ["آلة تورنغ تقبلها — فهي أقوى من أوتومات المكدّس.", "ابنِ آلة تورنغ لتمييز اللغة: L = {aⁿbⁿcⁿ | n ≥ 0}"]],
  ["899271", "899271-m10-l03-p01", [], ["المدخل المكتوب على الشريط بالتمثيل الأحادي"]],
  ["899271d", "899271d-m02-l07-p01", ["فيها 9 خلايا"], ["كم مرة تُستدعى العملية (مع الاستدعاء الأول)"]],
  ["899271d", "899271d-m02-l05-p02", ["خمسة عشر استدعاءً", "فيها 15 خلية"], []],
  ["899271d", "899271d-m06-l03-p01", ["Sum of tree values is 35"], ["الكتاب لا يطبع ناتج كود الفحص."]],
  ["791381", "791381-m28-l04-p04", ["Device(config)# encapsulation dot1Q 10"], ["Device(config-subif)# encapsulation dot1Q 10", "الوسم الحقيقي فيحدّده encapsulation dot1Q 10"]],
];

describe("CF1 — the moved solutions are out of the index, the statements and the teaching stay in", () => {
  it("PIN (independent): ten pages CF1 changed", () => {
    for (const [courseId, pageId, absent, present] of PIN) {
      const t = passagesOf(courseId, pageId);
      expect(t.length, pageId).toBeGreaterThan(0);
      for (const a of absent) expect(t.includes(a), pageId + " must not hold " + a).toBe(false);
      for (const p of present) expect(t.includes(p), pageId + " must hold " + p).toBe(true);
    }
  });
});
