const { NO_STORE } = require("./scope");

// TV — «تطوعي+»: what every route of the module shares: reading the request, answering, and turning a refusal of the domain (a ledger,
// place or versioned-document rule) into its HTTP answer with an Arabic message. An error that is not a refusal is a 503: never data,
// never «not found», never a silent success.

const MESSAGES = Object.freeze({
  VOLUNTEER_STALE: "تغيّر هذا السجل في هذه الأثناء. حدّث الصفحة وحاول مجددًا.",
  VOLUNTEER_PLACE_NOT_FOUND: "مكان التطوع غير موجود.",
  VOLUNTEER_PLACE_TRANSITION: "لا يمكن هذا الإجراء في حالة المكان الحالية.",
  VOLUNTEER_ORG_NOT_FOUND: "الجهة غير موجودة.",
  VOLUNTEER_REQUIREMENTS_MISSING: "لم تُستوفَ كل الشروط بعد.",
  VOLUNTEER_PLACE_FULL: "اكتمل عدد الطلاب في هذا المكان.",
  VOLUNTEER_PLACE_NOT_APPROVED: "المكان غير معتمد: لا يمكن تسجيل الطالب فيه.",
  VOLUNTEER_PLACE_CLOSED: "هذا المكان غير متاح للتقديم.",
  VOLUNTEER_GRADE_TOO_LOW: "هذا المكان لصفوف أعلى.",
  VOLUNTEER_APPLICATION_OPEN: "يوجد طلب مفتوح لهذا المكان بالفعل.",
  VOLUNTEER_ALREADY_PLACED: "أنت مسجّل في هذا المكان بالفعل.",
  VOLUNTEER_TOO_MANY_APPLICATIONS: "لديك طلبات مفتوحة كثيرة. انتظر قرار المدرسة.",
  VOLUNTEER_APPLICATION_NOT_FOUND: "الطلب غير موجود.",
  VOLUNTEER_APPLICATION_DECIDED: "تم البت في هذا الطلب من قبل.",
  VOLUNTEER_APPLICATION_STEP: "لا يمكن هذا الإجراء في حالة الطلب الحالية.",
  VOLUNTEER_DECISION_INVALID: "قرار غير معروف.",
  VOLUNTEER_NOTE_REQUIRED: "اكتب ملاحظة توضّح السبب.",
  VOLUNTEER_ALREADY_CHECKED: "سُجّل هذا الشرط من قبل.",
  VOLUNTEER_PLACEMENT_NOT_FOUND: "التسجيل في المكان غير موجود.",
  VOLUNTEER_PLACEMENT_STATE: "لا يمكن هذا الإجراء في حالة التسجيل الحالية.",
  VOLUNTEER_NO_ACTIVE_PLACEMENT: "لست مسجّلًا الآن في هذا المكان.",
  VOLUNTEER_NO_POLICY: "لم تنشر المدرسة سياسة الساعات بعد.",
  VOLUNTEER_SESSION_FIELDS: "أكمل التاريخ ووقت البداية والنهاية.",
  VOLUNTEER_SESSION_OUT_OF_RANGE: "التاريخ خارج السنة الدراسية أو خارج فترة المشروع.",
  VOLUNTEER_SESSION_FUTURE: "لا يمكن تسجيل لقاء بتاريخ لاحق.",
  VOLUNTEER_SESSION_TIMES: "وقت النهاية يجب أن يكون بعد البداية، وفي اليوم نفسه (حتى 12 ساعة).",
  VOLUNTEER_SESSION_CATEGORY: "اختر فئة ساعات من سياسة المدرسة.",
  VOLUNTEER_SESSION_OVERLAP: "يتداخل هذا اللقاء مع لقاء آخر لك في الوقت نفسه.",
  VOLUNTEER_SESSION_NOT_FOUND: "اللقاء غير موجود.",
  VOLUNTEER_SESSION_LOCKED: "أُرسل هذا اللقاء فلا يمكن تعديله.",
  VOLUNTEER_SESSION_STATE: "لا يمكن هذا الإجراء في حالة اللقاء الحالية.",
  VOLUNTEER_SESSION_STEP: "إجراء غير معروف.",
  VOLUNTEER_TOO_MANY_SESSIONS: "بلغت الحد الأقصى من اللقاءات.",
  VOLUNTEER_NOT_ATTESTED: "لا يمكن اعتماد اللقاء قبل إقرار المشرف بنسخته الحالية.",
  VOLUNTEER_VERIFIER_ATTESTED: "من أقرّ اللقاء لا يعتمده.",
  VOLUNTEER_PLACEMENT_PROVISIONAL: "التسجيل في المكان مؤقت: لا يُعتمد اللقاء قبل تثبيت التسجيل رسميًا.",
  VOLUNTEER_NOT_SIGNABLE: "لا يمكن التوقيع على هذا اللقاء هنا.",
  VOLUNTEER_ALREADY_ATTESTED: "أقرّ المشرف هذه النسخة من اللقاء من قبل.",
  VOLUNTEER_SUPERVISOR_NAME: "يكتب المشرف اسمه.",
  VOLUNTEER_NO_CODE: "لم تُصدر المدرسة رمز مشرف لهذا المكان بعد. تواصل مع مسؤول التطوع.",
  VOLUNTEER_CODE_REQUIRED: "يكتب المشرف رمزه المكوّن من 4 أرقام.",
  VOLUNTEER_WRONG_CODE: "الرمز غير صحيح.",
  VOLUNTEER_SIGNING_LOCKED: "كُتب رمز خاطئ 5 مرات. أُوقف التوقيع في هذا المكان ساعة، وأُبلغ مسؤول التطوع.",
  VOLUNTEER_DRAWING_INVALID: "التوقيع المرسوم غير صالح. امسحه وارسمه من جديد، أو اتركه فارغًا.",
  VOLUNTEER_DRAFT_EXISTS: "توجد مسودة مفتوحة بالفعل.",
  VOLUNTEER_NO_DRAFT: "لا توجد مسودة.",
  VOLUNTEER_NO_PUBLISHED: "لا توجد نسخة منشورة لنسخها.",
  VOLUNTEER_POLICY_CATEGORIES: "فئات الساعات غير صالحة: رمز إنجليزي فريد واسم لكل فئة (حتى 12 فئة).",
  VOLUNTEER_POLICY_PROJECT_CATEGORY: "يلزم فئة «مشروع جماعي» برمز Project، وهي وحدها لساعات المشاريع.",
  VOLUNTEER_POLICY_REQUIREMENTS: "متطلبات الساعات غير صالحة: لكل صف وفئة رقم بين 0 و500 بخطوات نصف ساعة.",
  VOLUNTEER_FORM_INVALID: "النموذج غير صالح: عنوان وسؤال واحد على الأقل.",
  VOLUNTEER_NO_FORM: "لم تنشر المدرسة هذا النموذج بعد.",
  VOLUNTEER_ANSWERS_INVALID: "أكمل الإجابات المطلوبة.",
  VOLUNTEER_PROJECT_NOT_FOUND: "المشروع غير موجود.",
  VOLUNTEER_PROJECT_CLOSED: "أُغلق هذا المشروع: لا لقاءات ولا أعضاء جدد.",
  VOLUNTEER_NOT_A_MEMBER: "لست عضوًا في هذا المشروع.",
  VOLUNTEER_SUPERVISOR_INVALID: "مشرف المشروع معلّم له حساب في لوحة المالك، وليس مسؤول التطوع.",
  VOLUNTEER_STUDENT_NOT_IN_CENTER: "الطالب ليس في صفوف مركز التطوع.",
  VOLUNTEER_NO_REFLECTION: "لم يكتب الطالب تأمله بعد.",
  VOLUNTEER_TOO_MANY_EVALUATIONS: "بلغ الحد الأقصى من التقييمات.",
  VOLUNTEER_TOO_MANY_REFLECTIONS: "بلغ الحد الأقصى من التأملات.",
  VOLUNTEER_INPUT_INVALID: "القيمة غير صالحة.",
  VOLUNTEER_ORG_NAME: "اسم الجهة مطلوب.",
  VOLUNTEER_PLACE_NAME: "اسم المكان مطلوب.",
  VOLUNTEER_GRADE_INVALID: "أدنى صف: العاشر أو الحادي عشر أو الثاني عشر.",
  VOLUNTEER_CAPACITY_INVALID: "عدد الطلاب رقم بين 1 و1000.",
  VOLUNTEER_PHONE_INVALID: "رقم الهاتف غير صالح.",
  VOLUNTEER_EMAIL_INVALID: "البريد الإلكتروني غير صالح.",
  VOLUNTEER_REQUIREMENT_INVALID: "الشرط غير صالح.",
  NOT_FOUND: "غير موجود."
});

const reply = (status, body, extra = {}) => ({ status, headers: { ...NO_STORE, ...extra }, jsonBody: body });
const refused = (status, code, extra = {}) => reply(status, { ok: false, code, error: MESSAGES[code] || "تعذّر تنفيذ الطلب.", ...extra });
const unavailable = () => reply(503, { ok: false, code: "VOLUNTEER_UNAVAILABLE", error: "تعذّر تنفيذ الطلب الآن. أعد المحاولة بعد قليل." }, { "Retry-After": "5" });

const queryOf = request => (request.query && typeof request.query.get === "function" ? request.query : new URL(request.url).searchParams);
async function bodyOf(request) {
  try { const b = await request.json(); return b && typeof b === "object" && !Array.isArray(b) ? b : {}; } catch { return {}; }
}

/** A refusal of the domain → its answer; anything else → null (the caller answers 503). */
function answerRefusal(e) {
  if (!e || typeof e.code !== "string" || !Number.isInteger(e.status)) return null;
  if (!Object.prototype.hasOwnProperty.call(MESSAGES, e.code)) return null;
  const extra = {};
  if (Array.isArray(e.missing)) extra.missing = e.missing;
  return refused(e.status, e.code, extra);
}

class Refusal extends Error { constructor(code, status = 409) { super(code); this.code = code; this.status = status; } }

module.exports = { MESSAGES, reply, refused, unavailable, queryOf, bodyOf, answerRefusal, Refusal };
