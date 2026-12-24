// BGR57 — «بجروتي+»: the words of a grade review request (docs/enterprise-bagrut-bgr-plan.md §65), the same for the student who asks and the
// staff who answer. The lists are the server's own (api/src/lib/bagrut/reviews.js): a reason and an answer are chosen, never written.
export const REVIEW_REASON: Record<string, string> = {
  exam: "علامة الامتحان غير صحيحة", magen: "المجين غير صحيح أو غير مسجَّل", missing: "امتُحنت ولا علامة مسجَّلة", status: "الحالة المسجَّلة غير صحيحة"
};
export const REVIEW_ANSWER: Record<string, string> = { corrected: "صُحّحت العلامة", confirmed: "العلامة صحيحة كما هي", seeTeacher: "راجع المربّي" };
/** The school's calendar day of a moment, as the school writes it. */
export const reviewDay = (iso: string): string => {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? "" : new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", day: "2-digit", month: "2-digit", year: "numeric" }).format(at);
};
