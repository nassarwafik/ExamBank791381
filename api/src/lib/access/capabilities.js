// Tadris+ P3-A — the capability registry v1 (blueprint §5.2–§5.3). A capability is an ACTION on a TYPE of resource,
// named <module>.<resource>.<action>. This file is the one list: the resolver, the presets, revision validation, authorize() and
// the Owner Console all read it, and nothing outside it is a capability (an unknown name is refused, never ignored).
//
//   ownerOnly  — platform.* capabilities belong to the platform owner. They can never be granted to a teacher: a revision that
//                tries is refused when it is saved, and the resolver removes them from any teacher's effective set anyway.
//   requires   — dependencies (§5.3). A revision whose effective set breaks one is refused when it is saved — never corrected
//                silently — and refused again (fail closed) if such a revision is ever read back.
//
// Owner decision D18 (2026-11-01, revised): the owner creates classes; a teacher adds, edits, archives and restores students, and
// «حذف الطالب من قِبل المعلم يكون أرشفة تحفظ نتائجه». The permanent deletion of a student is therefore its own capability
// (students.student.delete), held by no teaching preset; the owner grants it explicitly.

const MODULE_LABEL = Object.freeze({
  classes: "الصفوف", students: "الطلاب", learning: "التعلّم", examLibrary: "مكتبة الامتحانات", examBank: "بنك الأسئلة",
  examBuilder: "منشئ الامتحانات", examGovernance: "حوكمة الامتحانات", assignments: "الواجبات", games: "الألعاب", messages: "الرسائل",
  reports: "التقارير", projects: "المشاريع", bagrut: "بجروتي+", volunteer: "تطوعي+", appearance: "المظهر", audit: "السجل", platform: "المنصة (للمالك)"
});

const LIST = [
  ["classes.class.view", "رؤية صفوفه"],
  ["classes.class.create", "إنشاء صف بنفسه"],
  ["classes.class.manage", "تعديل صفوفه وأرشفتها واستعادتها"],
  ["students.student.view", "رؤية طلابه"],
  ["students.student.create", "إضافة طالب"],
  ["students.student.edit", "تعديل بيانات طالب"],
  ["students.student.archive", "أرشفة طالب (تبقى نتائجه)"],
  ["students.student.restore", "استعادة طالب من الأرشيف"],
  ["students.student.delete", "حذف طالب نهائيًا"],
  ["students.student.import", "استيراد طلاب دفعة واحدة"],
  ["students.credential.reset", "إعادة تعيين كلمة مرور طالب"],
  ["students.student.move", "نقل طالب بين صفوفه"],
  ["learning.course.view", "رؤية المقررات المخوّلة ومعاينتها"],
  ["learning.course.assign", "إسناد مقرر لصف"],
  ["learning.module.release", "نشر الوحدات وإخفاؤها", ["learning.course.assign"]],
  ["learning.progress.view", "تقدّم القراءة لطلابه"],
  // AUTO-I1 (owner decision 2026-12-11: «رفع أوتومات من صورة فقط للمعلم متاح»; docs/enterprise-automata-image-i1.md) — the book's
  // automata lab reads a machine from a picture. A PAID service (below) held by NO teaching preset (presets.js): the owner grants it
  // to a teacher by name. It needs the course book the lab is opened from.
  ["learning.automatonImage.use", "آلة من صورة في مختبر الآلات", ["learning.course.view"]],
  // H7-3a (owner decisions H7-ق1 and H7-ق4; docs/enterprise-assistant-route-h73.md) — the student assistant («المساعد التعليمي»): the
  // class's teacher switches it on for their own class (manage-classrooms.js "setassistant"), and only for a class whose school's consent
  // the owner recorded (H7-ق5). A PAID service held by NO published teaching preset (presets.js): the owner grants it by name. The
  // provider is called by the STUDENT route of the class (H7-3b), so this capability is also checked there, in the enforce mode.
  ["learning.assistant.use", "تفعيل المساعد التعليمي لطلاب صفوفه", ["learning.course.view"]],
  ["examLibrary.item.view", "قائمة مكتبة الامتحانات"],
  ["examLibrary.item.preview", "معاينة بلا مفاتيح إجابة"],
  ["examLibrary.item.viewKeys", "رؤية مفاتيح الإجابة"],
  ["examLibrary.item.copy", "نسخ عنصر إلى امتحاناته", ["examBuilder.exam.create"]],
  ["examLibrary.item.assign", "إسناد عنصر كواجب"],
  ["examBank.collection.view", "تصفّح مجموعات البنك"],
  ["examBank.question.select", "اختيار أسئلة لامتحان"],
  ["examBank.question.create", "إضافة أسئلته الخاصة"],
  ["examBank.question.edit", "تعديل أسئلته الخاصة"],
  ["examBank.import.use", "استيراد أسئلة (HTML / ملف / رابط)"],
  ["examBuilder.exam.create", "إنشاء امتحان"],
  ["examBuilder.exam.edit", "تعديل امتحان"],
  ["examBuilder.exam.save", "حفظ امتحان"],
  ["examBuilder.exam.publish", "نشر امتحان"],
  ["examBuilder.ai.use", "التأليف بالذكاء الاصطناعي"],
  ["examGovernance.exam.author", "حوكمة: تأليف"],
  ["examGovernance.exam.review", "حوكمة: مراجعة"],
  ["examGovernance.exam.approve", "حوكمة: اعتماد"],
  ["examGovernance.exam.publish", "حوكمة: نشر"],
  ["assignments.assignment.view", "رؤية الواجبات"],
  ["assignments.ready.assign", "إسناد واجب جاهز من المكتبة"],
  ["assignments.assignment.create", "إنشاء واجب من امتحاناته"],
  ["assignments.content.edit", "تعديل عنوان الواجب وتعليماته"],
  ["assignments.schedule.set", "تحديد بدء الواجب ونهايته"],
  ["assignments.grading.grade", "التصحيح"],
  ["assignments.results.release", "نشر النتائج"],
  ["games.catalog.view", "قائمة الألعاب"],
  ["games.session.run", "تشغيل لعبة لصف"],
  ["games.challenge.create", "إنشاء تحدٍّ"],
  ["games.results.view", "نتائج الألعاب"],
  ["messages.inbox.read", "قراءة الرسائل"],
  ["messages.direct.send", "إرسال رسالة مباشرة"],
  ["messages.announcement.send", "إرسال إعلان"],
  ["messages.history.view", "سجل الرسائل"],
  ["reports.widget.view", "لوحات التقارير"],
  ["reports.export.use", "تصدير التقارير"],
  ["reports.ai.use", "التقارير بالذكاء الاصطناعي"],
  ["projects.tracker.view", "رؤية متابعة المشاريع"],
  ["projects.tracker.manage", "إدارة متابعة المشاريع"],
  // BGR2 — «بجروتي+» (docs/enterprise-bagrut-bgr-plan.md §4.3). A capability of this module is only the SECOND layer: what a teacher may
  // read is decided, in every access mode, by the module's own scope (lib/bagrut/scope.js) — holding this grants no data by itself.
  // Each further bagrut.* capability enters this list in the phase whose route asks for it (a capability no route asks is «reserved»).
  ["bagrut.grades.view", "رؤية علامات البجروت"],
  // BGR3 — entering and correcting grades; deleting one and reverting a change are the layer coordinator's (the scope decides that,
  // in every mode); the rules of a cohort (weights, track plans, exam dates).
  ["bagrut.grades.edit", "إدخال علامة بجروت وتعديلها", ["bagrut.grades.view"]],
  ["bagrut.grades.delete", "حذف علامة بجروت", ["bagrut.grades.edit"]],
  ["bagrut.history.view", "سجل تغييرات البجروت", ["bagrut.grades.view"]],
  ["bagrut.history.revert", "التراجع عن تغيير في البجروت", ["bagrut.history.view", "bagrut.grades.edit"]],
  ["bagrut.rules.manage", "أوزان البجروت ومساراته ومواعيد امتحاناته", ["bagrut.grades.view"]],
  // BGR4 — the Excel import of a class workbook (the layer coordinator's; the scope decides that).
  ["bagrut.import.use", "استيراد علامات البجروت من Excel", ["bagrut.grades.edit"]],
  // BGR7 — the reports of a layer or of a homeroom class: status lists, subjects, exams ahead, print and export. No separate export
  // capability (design record §4.3): the export with identity numbers is the layer coordinator's, decided by the scope.
  ["bagrut.reports.view", "تقارير البجروت والبحث", ["bagrut.grades.view"]],
  // TV1 — «تطوعي+» (docs/enterprise-volunteer-tv-plan.md §5.2). As for «بجروتي+», a capability of this module is only the SECOND layer:
  // what a teacher may read and change is decided, in every access mode, by the module's own scope (lib/volunteer/scope.js): the
  // officer's whole center (with a recent second factor), the homeroom teacher's own class, the project supervisor's own project.
  ["volunteer.center.view", "رؤية مركز التطوع"],
  ["volunteer.places.manage", "أماكن التطوع وجهاتها وشروطها ورموز المشرفين", ["volunteer.center.view"]],
  ["volunteer.applications.decide", "البتّ في طلبات التطوع وتثبيت الطلاب", ["volunteer.center.view"]],
  ["volunteer.sessions.verify", "اعتماد ساعات التطوع", ["volunteer.center.view"]],
  ["volunteer.sessions.attest", "إقرار لقاءات المشروع الجماعي (مشرف المشروع)", ["volunteer.center.view"]],
  ["volunteer.policy.manage", "سياسة الساعات ونماذج التقييم والمشاريع الجماعية", ["volunteer.center.view"]],
  ["volunteer.reflections.evaluate", "تقييم تأملات طلاب الصف", ["volunteer.center.view"]],
  ["volunteer.reports.view", "تقارير التطوع وكشوف الطباعة", ["volunteer.center.view"]],
  ["volunteer.reports.ministry", "تقرير الوزارة بأرقام الهوية", ["volunteer.reports.view"]],
  ["appearance.theme.choose", "اختيار السمة"],
  ["appearance.palette.choose", "اختيار لوحة الألوان"],
  ["appearance.density.choose", "اختيار الكثافة"],
  ["appearance.layout.choose", "اختيار التخطيط"],
  ["audit.self.view", "سجل عملياته"],
  ["platform.teachers.manage", "إدارة المعلمين"],
  ["platform.access.manage", "إدارة الصلاحيات"],
  ["platform.catalog.manage", "إدارة الكتالوج"],
  ["platform.assignmentLibrary.manage", "إدارة مكتبة الواجبات"],
  ["platform.audit.viewAll", "كل سجلات التدقيق"],
  ["platform.operations.run", "أدوات التشغيل"],
  ["platform.system.view", "حالة النظام"],
  ["platform.legacyData.assign", "إسناد البيانات القديمة"]
];

// Tadris+ P10-K (O11, owner decision §19.48) — RESERVED: a capability no route enforces yet. The Owner Console shows it «محجوزة»
// with this reason, and the owner's save refuses a NEW grant or deny of it (reservedAdditions): a choice that changes nothing is
// not offered as one. Reading a stored revision never looks at this, so no teacher is ever blocked by it. When a route starts to
// ask one of these, it leaves this list in that phase (the static guard api/tests/reserved-capabilities-p10k.test.js holds both
// directions: every other teacher capability is asked somewhere in the API, and a reserved one nowhere).
const RESERVED = Object.freeze({
  "examLibrary.item.copy": "النسخة تُفتح في المنشئ، والحفظ يحكمه «حفظ امتحان».",
  "examLibrary.item.assign": "يحكم الإسناد من المكتبة: «إسناد واجب جاهز من المكتبة».",
  "examBuilder.exam.publish": "النشر في حوكمة الامتحانات، بصلاحية «حوكمة: نشر».",
  "games.results.view": "لا عرض مستقلًا لنتائج الألعاب بعد.",
  "messages.history.view": "سجل الرسائل هو صندوق الرسائل نفسه: «قراءة الرسائل».",
  "reports.export.use": "التصدير يُبنى في المتصفح من تقرير يراه المعلم أصلًا: «لوحات التقارير»."
});

// PS1 (owner decision 2026-12-11: «كل الخدمات التي تتطلب خدمة API مدفوعة … لكي يكون للمالك الإمكانية من منعها من المعلمين أو السماح
// بها», docs/enterprise-paid-services-ps1.md) — PAID: a capability whose route calls a provider the platform pays per use (today: the
// AI providers). The Owner Console names these «خدمة مدفوعة» with this note, and offers each one as its own choice when a teacher's
// account is opened. The flag changes NO decision: who holds a capability is the preset and the owner's grants and denies, as before.
// The static guard api/tests/paid-services-ps1.test.js holds both directions: a teacher route that reaches a paid provider asks a
// capability listed here, and a capability listed here is asked by such a route. A new paid route enters this list in its own phase.
const PAID = Object.freeze({
  "examBank.import.use": "تحليل الملف أو الرابط المستورد إلى أسئلة يجري بالذكاء الاصطناعي.",
  "learning.automatonImage.use": "قراءة رسم الآلة من صورة يرفعها المعلم تجري بالذكاء الاصطناعي، وتُحسب كل صورة.",
  "examBuilder.ai.use": "تأليف الأسئلة والامتحانات والسيناريوهات وإصلاحها، توليد صور الأسئلة، واقتراح مخطط العلامات — كلها بالذكاء الاصطناعي.",
  "reports.ai.use": "تحليل نتائج الطلاب وكتابة ملخصاتها بالذكاء الاصطناعي.",
  // H7-3a — a class switch: the teacher's route switches the service on for a class; the provider is reached by the class's students.
  "learning.assistant.use": "المساعد التعليمي يجيب طلاب الصف من كتبهم بالذكاء الاصطناعي، ويُحسب كل سؤال ضمن سقف شهري للمنصة."
});

const NAME_RE = /^[a-z][A-Za-z]*\.[a-z][A-Za-z]*\.[a-z][A-Za-z]*$/;

const CAPABILITIES = Object.freeze(LIST.map(([id, label, requires = []]) => {
  const module = id.split(".")[0];
  const reserved = Object.prototype.hasOwnProperty.call(RESERVED, id);
  const paid = Object.prototype.hasOwnProperty.call(PAID, id);
  return Object.freeze({ id, module, moduleLabel: MODULE_LABEL[module], label, ownerOnly: module === "platform", requires: Object.freeze([...requires]), reserved, reservedNote: reserved ? RESERVED[id] : "", paid, paidNote: paid ? PAID[id] : "" });
}));
const BY_ID = new Map(CAPABILITIES.map(c => [c.id, c]));

const isCapability = id => typeof id === "string" && BY_ID.has(id);
const capability = id => BY_ID.get(id) || null;
const isOwnerOnly = id => Boolean(BY_ID.get(id) && BY_ID.get(id).ownerOnly);
/** Every capability a teacher may ever hold (the registry minus platform.*), in registry order. */
const TEACHER_CAPABILITIES = Object.freeze(CAPABILITIES.filter(c => !c.ownerOnly).map(c => c.id));

/** The dependencies an effective set breaks: [{ capability, requires }] (empty = consistent). */
function unmetDependencies(set) {
  const has = set instanceof Set ? set : new Set(set);
  const out = [];
  for (const id of has) {
    const c = BY_ID.get(id);
    if (!c) continue;
    for (const r of c.requires) if (!has.has(r)) out.push({ capability: id, requires: r });
  }
  return out;
}

const isReserved = id => Boolean(BY_ID.get(id) && BY_ID.get(id).reserved);
/** PS1 — whether using the capability costs the platform money (a paid provider is called). */
const isPaid = id => Boolean(BY_ID.get(id) && BY_ID.get(id).paid);
/** PS1 — the paid capabilities a teacher may hold, in registry order. */
const PAID_CAPABILITIES = Object.freeze(CAPABILITIES.filter(c => c.paid).map(c => c.id));

/**
 * Tadris+ P10-K — the reserved entries a SAVE would add by the owner's own choice (empty = acceptable):
 *   a grant not already granted by the teacher's current revision (`parent`);
 *   a deny not already denied by it, unless a dependency forces it (one of its requirements is missing from the new effective set).
 * Removing an entry is always acceptable; `parent` is { grants, denies } of the current revision ({} for a new teacher).
 */
function reservedAdditions({ grants = [], denies = [] }, parent, effective) {
  const prev = { grants: new Set((parent && parent.grants) || []), denies: new Set((parent && parent.denies) || []) };
  const has = effective instanceof Set ? effective : new Set(effective || []);
  const forced = id => BY_ID.get(id).requires.some(r => !has.has(r));
  return [
    ...grants.filter(id => isReserved(id) && !prev.grants.has(id)),
    ...denies.filter(id => isReserved(id) && !prev.denies.has(id) && !forced(id))
  ];
}

module.exports = { CAPABILITIES, TEACHER_CAPABILITIES, MODULE_LABEL, NAME_RE, RESERVED, PAID, PAID_CAPABILITIES, isCapability, capability, isOwnerOnly, isReserved, isPaid, reservedAdditions, unmetDependencies };
