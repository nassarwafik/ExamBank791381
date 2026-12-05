// TV9 — «تطوعي+»: the words the teacher screens show for the server's states. Presentation only; every state is shown in words (never
// colour alone). The words are the standalone app's (owner decision ق3), as the student's tab shows them (studentVolunteerView.ts).
export const SESSION_STATUS: Record<string, string> = {
  Draft: "مسودة عند الطالب", Submitted: "بانتظار توقيع المشرف", SupervisorAttested: "وقّع المشرف — بانتظار المدرسة", SchoolUnderReview: "قيد فحص المدرسة",
  Verified: "معتمدة", Rejected: "مرفوضة", NeedsCorrection: "أُعيدت للطالب للتصحيح", Cancelled: "ملغاة"
};
export const APPLICATION_STATUS: Record<string, string> = { Submitted: "طلب جديد", NeedsInformation: "بانتظار معلومات من الطالب", Approved: "مقبول", Rejected: "مرفوض", Withdrawn: "سحبه الطالب" };
export const PLACE_STATUS: Record<string, string> = {
  Suggested: "مقترح", Submitted: "مقدَّم", UnderReview: "قيد الفحص", Approved: "معتمد", Rejected: "مرفوض", NeedsInformation: "بحاجة لمعلومات", Suspended: "موقوف"
};
/** The steps of a place's path the officer may take from each status (lib/volunteer/places.js TRANSITIONS; the server checks again). */
export const PLACE_STEPS: Record<string, string[]> = {
  Suggested: ["Submitted", "Rejected"], Submitted: ["UnderReview"], UnderReview: ["Approved", "Rejected", "NeedsInformation"],
  NeedsInformation: ["Submitted"], Approved: ["Suspended"], Suspended: ["UnderReview"], Rejected: []
};
export const PLACE_STEP_LABEL: Record<string, string> = {
  Submitted: "تقديم للفحص", UnderReview: "بدء الفحص", Approved: "اعتماد المكان", Rejected: "رفض", NeedsInformation: "طلب معلومات", Suspended: "إيقاف"
};
export const PLACEMENT_KIND: Record<string, string> = { Official: "تنسيب رسمي", Provisional: "تنسيب مؤقت" };
export const PLACEMENT_STATUS: Record<string, string> = { Active: "فعّال", Ended: "منتهٍ" };
export const BAND: Record<string, string> = { Excellence: "تميّز", Meets: "يستوفي المتطلبات", DoesNotMeet: "لا يستوفي المتطلبات" };
export const HINT: Record<string, string> = {
  late: "وُقّعت بعد انتهاء النشاط بوقت طويل", night: "وُقّعت في ساعة متأخرة من الليل", batch: "وُقّعت مع عدد كبير من الساعات في وقت واحد"
};
export const ATTEST_METHOD: Record<string, string> = { code: "رمز المشرف على هاتف الطالب", project: "من حساب مشرف المشروع" };
export const GRADE: Record<number, string> = { 10: "العاشر", 11: "الحادي عشر", 12: "الثاني عشر" };
export const label = (map: Record<string, string>, key: string) => map[key] || key;

/** One decimal, Arabic text around Latin digits (the numbers stay in the tabular font). */
export const hoursText = (h: number) => (Math.round(h * 10) / 10).toString();
export const minutesAsHours = (minutes: number) => hoursText((Number(minutes) || 0) / 60);
export const shortDate = (iso: string) => String(iso || "").slice(0, 10);

/** A wa.me link with the place's code for its supervisor (the officer sends it from their own phone; the code is never stored here). */
export function whatsappLink(phone: string, text: string): string {
  const digits = String(phone || "").replace(/[^\d]/g, "");
  const intl = digits.startsWith("0") ? "972" + digits.slice(1) : digits;
  return "https://wa.me/" + intl + "?text=" + encodeURIComponent(text);
}
export const codeMessage = (placeName: string, code: string) =>
  "رمز التوقيع لمكان التطوع «" + placeName + "»: " + code + "\nأدخله على هاتف الطالب لتأكيد ساعات تطوعه بعد أن تتحقق منها. لا تشارك الرمز مع الطلاب.";
