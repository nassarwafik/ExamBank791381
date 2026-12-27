// Tadris+ P3-A — ready-made access presets (blueprint §5.4–§5.5). A preset is identified by { id, version }; a published version
// never changes. A revision points at one exact version, so changing a preset later is a NEW version that the owner rolls out to
// chosen teachers — never a silent mass change.
//
//   legacy-full                 = today's behaviour exactly (every teacher capability, nothing from platform.*). Applied
//                                 automatically only to identities that predate the Owner Console (owner decision D7).
//   full-teaching               = Teacher C. Owner decision D18 (revised): the owner creates and manages classes, so no
//                                 classes.class.create / classes.class.manage; a removed student is archived, so no
//                                 students.student.delete.
//   learning-ready-assignments  = Teacher B.
//   learning-only               = Teacher A.
// «read-only-observer» (§5.5) is only proposed; it is added when the owner decides to.
//   full-teaching v2 (Tadris+ P5-B4, owner direction §19.19: «المالك يقوم بانشاء الصفوف وايضا المعلم لديه القدرة») = v1 PLUS
//                                 classes.class.create / classes.class.manage (the teacher may also create and manage classes).
//                                 v1 stays exactly as published: teachers on it keep it until the owner moves them (one click on
//                                 the teacher's page); new teachers are offered the CURRENT version only (`current` below).
const { TEACHER_CAPABILITIES, isCapability, isOwnerOnly, unmetDependencies } = require("./capabilities");

const STUDENT_CARE = ["students.student.view", "students.student.create", "students.student.edit", "students.student.archive", "students.student.restore", "students.credential.reset"];
const LEARNING = ["learning.course.view", "learning.course.assign", "learning.module.release", "learning.progress.view"];
const APPEARANCE = ["appearance.theme.choose", "appearance.palette.choose", "appearance.density.choose", "appearance.layout.choose"];
const BASE = ["classes.class.view", ...STUDENT_CARE, ...LEARNING, "reports.widget.view", ...APPEARANCE, "audit.self.view"];
// BGR2 — the «بجروتي+» capabilities are in NO teaching preset: full-teaching v1 and v2 are defined as «every teacher capability but
// these», so without this exclusion a new bagrut.* capability would silently enter every teacher's access. A published preset
// version never changes; the owner grants the module per teacher (or, from BGR3, through the module's own presets).
const BAGRUT = TEACHER_CAPABILITIES.filter(c => c.startsWith("bagrut."));
const BAGRUT_BASE = ["classes.class.view", "students.student.view", ...APPEARANCE, "audit.self.view"];
// OS1 (owner request 2026-12-09) — a homeroom teacher cares for the students of their own class as an ordinary teacher does: add and
// import them, edit their details, set a new password, deactivate, archive and restore. Permanent deletion stays out (owner decision
// D18: no preset holds students.student.delete; the owner grants it explicitly). Listed BY NAME like every module preset.
const HOMEROOM_STUDENT_CARE = [...STUDENT_CARE, "students.student.import"];
// OS2 (owner decision 2026-12-09: «أضف الحذف النهائي لصلاحيات المربّي أيضًا») — the homeroom teacher may also delete a student of
// their class permanently. This is the owner's explicit grant of students.student.delete to these two module presets only; the
// teaching presets keep D18 unchanged. The server still refuses a delete while work awaits grading (assertNoPendingGrading).
const HOMEROOM_STUDENT_CARE_WITH_DELETE = [...HOMEROOM_STUDENT_CARE, "students.student.delete"];
// TV1 — the «تطوعي+» capabilities are excluded from every teaching preset for the same reason (docs/enterprise-volunteer-tv-plan.md
// §5.2): full-teaching is «every teacher capability but these», so a new volunteer.* capability would otherwise enter every teacher's
// access silently. The module has its own presets below, listed BY NAME.
const VOLUNTEER = TEACHER_CAPABILITIES.filter(c => c.startsWith("volunteer."));
// AUTO-I1 — «آلة من صورة» (learning.automatonImage.use) is a paid service added AFTER these presets were published. full-teaching is
// «every teacher capability but these», so without this exclusion it would enter every teacher's access silently — and a published
// preset version never changes. The owner grants it per teacher. (legacy-full stays what it is by definition: today's behaviour of the
// identities that predate the Owner Console — every teacher capability.)
// H7-3a — the student assistant's class switch (learning.assistant.use) is excluded for the same reason: granted by name only.
const LATER_PAID = ["learning.automatonImage.use", "learning.assistant.use"];
const NOT_IN_TEACHING = new Set(["classes.class.create", "classes.class.manage", "students.student.delete", ...BAGRUT, ...VOLUNTEER, ...LATER_PAID]);
const NOT_IN_TEACHING_V2 = new Set(["students.student.delete", ...BAGRUT, ...VOLUNTEER, ...LATER_PAID]);

const DEFINITIONS = [
  { id: "legacy-full", version: 1, label: "الوصول الحالي", description: "كل ما يستطيعه المعلم اليوم، كما هو. للحسابات التي سبقت لوحة المالك.", capabilities: [...TEACHER_CAPABILITIES] },
  { id: "full-teaching", version: 1, label: "تدريس كامل", description: "كل أدوات التدريس: البنك، ومنشئ الامتحانات، والواجبات، والرسائل، والألعاب، والتقارير. الصفوف ينشئها المالك، وحذف الطالب أرشفة.", capabilities: TEACHER_CAPABILITIES.filter(c => !NOT_IN_TEACHING.has(c)) },
  { id: "full-teaching", version: 2, label: "تدريس كامل مع إدارة الصفوف", description: "كل أدوات التدريس، ويستطيع المعلم أيضًا إنشاء صفوفه وتعديلها وأرشفتها، إلى جانب ما ينشئه المالك. حذف الطالب أرشفة.", capabilities: TEACHER_CAPABILITIES.filter(c => !NOT_IN_TEACHING_V2.has(c)) },
  {
    id: "learning-ready-assignments", version: 1, label: "التعلّم + الواجبات الجاهزة", description: "المقررات، والواجبات الجاهزة من المكتبة وتصحيحها، والرسائل، وتشغيل الألعاب. بلا منشئ امتحانات.",
    capabilities: [...BASE, "examLibrary.item.view", "examLibrary.item.preview", "examBank.collection.view", "assignments.assignment.view", "assignments.ready.assign", "assignments.schedule.set", "assignments.grading.grade", "assignments.results.release",
      "messages.inbox.read", "messages.direct.send", "messages.announcement.send", "messages.history.view", "games.catalog.view", "games.session.run", "games.results.view"]
  },
  { id: "learning-only", version: 1, label: "التعلّم فقط", description: "المقررات وتقدّم الطلاب وإدارة الطلاب. بلا امتحانات ولا واجبات ولا رسائل.", capabilities: [...BASE] },
  // BGR3 — «بجروتي+» (docs/enterprise-bagrut-bgr-plan.md §4.3): for staff who do not teach on the platform. The capabilities are
  // LISTED BY NAME, so a later bagrut.* capability never enters a published version: it will be a new version the owner rolls out.
  // No AI capability (owner decision 8). What each account may actually read is the module's scope, not the preset.
  { id: "bagrut-layer-coordinator", version: 1, label: "مركّز طبقة (بجروتي+)", description: "متابعة استحقاق البجروت لطبقة كاملة: العلامات، الحذف والتراجع، الأوزان والمسارات ومواعيد الامتحانات. يتطلب التحقق بخطوتين.",
    capabilities: [...BAGRUT_BASE, "bagrut.grades.view", "bagrut.grades.edit", "bagrut.grades.delete", "bagrut.history.view", "bagrut.history.revert", "bagrut.rules.manage"] },
  // BGR4 — version 2 of the coordinator's preset adds the Excel import. Version 1 stays exactly as published: a coordinator on it
  // keeps it until the owner moves the account (the same rule as full-teaching v1 → v2).
  { id: "bagrut-layer-coordinator", version: 2, label: "مركّز طبقة (بجروتي+) مع الاستيراد", description: "متابعة استحقاق البجروت لطبقة كاملة: العلامات، الحذف والتراجع، الأوزان والمسارات ومواعيد الامتحانات، والاستيراد من Excel. يتطلب التحقق بخطوتين.",
    capabilities: [...BAGRUT_BASE, "bagrut.grades.view", "bagrut.grades.edit", "bagrut.grades.delete", "bagrut.history.view", "bagrut.history.revert", "bagrut.rules.manage", "bagrut.import.use"] },
  { id: "bagrut-homeroom-teacher", version: 1, label: "مربّي صف (بجروتي+)", description: "متابعة استحقاق البجروت لطلاب صفه التربوي: إدخال العلامات وتعديلها وسجل تغييراتها.",
    capabilities: [...BAGRUT_BASE, "bagrut.grades.view", "bagrut.grades.edit", "bagrut.history.view"] },
  // BGR7 — the reports. A published version never changes: version 3 of the coordinator's preset and version 2 of the homeroom
  // teacher's add «bagrut.reports.view»; an account on an earlier version keeps it until the owner moves it.
  { id: "bagrut-layer-coordinator", version: 3, label: "مركّز طبقة (بجروتي+) مع الاستيراد والتقارير", description: "متابعة استحقاق البجروت لطبقة كاملة: العلامات، الحذف والتراجع، الأوزان والمسارات ومواعيد الامتحانات، الاستيراد من Excel، والتقارير والطباعة والتصدير. يتطلب التحقق بخطوتين.",
    capabilities: [...BAGRUT_BASE, "bagrut.grades.view", "bagrut.grades.edit", "bagrut.grades.delete", "bagrut.history.view", "bagrut.history.revert", "bagrut.rules.manage", "bagrut.import.use", "bagrut.reports.view"] },
  { id: "bagrut-homeroom-teacher", version: 2, label: "مربّي صف (بجروتي+) مع التقارير", description: "متابعة استحقاق البجروت لطلاب صفه التربوي: إدخال العلامات وتعديلها وسجل تغييراتها، وتقارير الصف وطباعة بطاقات الطلاب.",
    capabilities: [...BAGRUT_BASE, "bagrut.grades.view", "bagrut.grades.edit", "bagrut.history.view", "bagrut.reports.view"] },
  // TV1 — «تطوعي+» (docs/enterprise-volunteer-tv-plan.md §5.2). Listed BY NAME, so a later volunteer.* capability never enters a
  // published version. No AI capability (§5.12). What each account may actually read is the module's scope, not the preset: the
  // officer's center (with the second factor), the homeroom teacher's class, the project supervisor's project.
  { id: "volunteer-officer", version: 1, label: "مسؤول التطوع (تطوعي+)", description: "إدارة مركز التطوع في المدرسة: الأماكن ورموز المشرفين، طلبات الطلاب، اعتماد الساعات، سياسة الساعات والنماذج والمشاريع، التقارير وتقرير الوزارة. يتطلب التحقق بخطوتين.",
    capabilities: [...BAGRUT_BASE, "volunteer.center.view", "volunteer.places.manage", "volunteer.applications.decide", "volunteer.sessions.verify", "volunteer.policy.manage", "volunteer.reports.view", "volunteer.reports.ministry"] },
  { id: "volunteer-homeroom", version: 1, label: "مربّي صف (تطوعي+)", description: "متابعة تطوع طلاب صفه: ساعاتهم ولقاءاتهم وكشوفهم، وتقييم تأملاتهم، وإقرار لقاءات المشاريع التي يشرف عليها.",
    capabilities: [...BAGRUT_BASE, "volunteer.center.view", "volunteer.reflections.evaluate", "volunteer.reports.view", "volunteer.sessions.attest"] },
  // OS1 — the homeroom teacher's presets, a NEW version each with the care of their class's students (HOMEROOM_STUDENT_CARE above).
  // The earlier versions stay exactly as published: a teacher on one keeps it until the owner moves the account (one click on the
  // teacher's page, «تغيير الصلاحيات»).
  { id: "bagrut-homeroom-teacher", version: 3, label: "مربّي صف (بجروتي+) مع التقارير وإدارة الطلاب", description: "متابعة استحقاق البجروت لطلاب صفه التربوي: إدخال العلامات وتعديلها وسجل تغييراتها، وتقارير الصف وطباعة بطاقات الطلاب، وإدارة طلاب صفه كالمعلم: الإضافة والاستيراد والتعديل وكلمة المرور والتعطيل والأرشفة والاستعادة.",
    capabilities: [...BAGRUT_BASE, ...HOMEROOM_STUDENT_CARE, "bagrut.grades.view", "bagrut.grades.edit", "bagrut.history.view", "bagrut.reports.view"] },
  { id: "volunteer-homeroom", version: 2, label: "مربّي صف (تطوعي+) مع إدارة الطلاب", description: "متابعة تطوع طلاب صفه: ساعاتهم ولقاءاتهم وكشوفهم، وتقييم تأملاتهم، وإقرار لقاءات المشاريع التي يشرف عليها، وإدارة طلاب صفه كالمعلم: الإضافة والاستيراد والتعديل وكلمة المرور والتعطيل والأرشفة والاستعادة.",
    capabilities: [...BAGRUT_BASE, ...HOMEROOM_STUDENT_CARE, "volunteer.center.view", "volunteer.reflections.evaluate", "volunteer.reports.view", "volunteer.sessions.attest"] },
  // OS2 — a NEW version each with the permanent deletion (HOMEROOM_STUDENT_CARE_WITH_DELETE above). The OS1 versions stay exactly as
  // published; a teacher on one keeps it until the owner moves the account («تغيير الصلاحيات»).
  { id: "bagrut-homeroom-teacher", version: 4, label: "مربّي صف (بجروتي+) مع التقارير وإدارة الطلاب والحذف", description: "متابعة استحقاق البجروت لطلاب صفه التربوي: إدخال العلامات وتعديلها وسجل تغييراتها، وتقارير الصف وطباعة بطاقات الطلاب، وإدارة طلاب صفه كالمعلم: الإضافة والاستيراد والتعديل وكلمة المرور والتعطيل والأرشفة والاستعادة والحذف النهائي.",
    capabilities: [...BAGRUT_BASE, ...HOMEROOM_STUDENT_CARE_WITH_DELETE, "bagrut.grades.view", "bagrut.grades.edit", "bagrut.history.view", "bagrut.reports.view"] },
  { id: "volunteer-homeroom", version: 3, label: "مربّي صف (تطوعي+) مع إدارة الطلاب والحذف", description: "متابعة تطوع طلاب صفه: ساعاتهم ولقاءاتهم وكشوفهم، وتقييم تأملاتهم، وإقرار لقاءات المشاريع التي يشرف عليها، وإدارة طلاب صفه كالمعلم: الإضافة والاستيراد والتعديل وكلمة المرور والتعطيل والأرشفة والاستعادة والحذف النهائي.",
    capabilities: [...BAGRUT_BASE, ...HOMEROOM_STUDENT_CARE_WITH_DELETE, "volunteer.center.view", "volunteer.reflections.evaluate", "volunteer.reports.view", "volunteer.sessions.attest"] }
];

const PRESETS = Object.freeze(DEFINITIONS.map(p => Object.freeze({ ...p, capabilities: Object.freeze([...new Set(p.capabilities)]) })));
const key = (id, version) => id + "@" + version;
const BY_KEY = new Map(PRESETS.map(p => [key(p.id, p.version), p]));

/** Whether a preset version is the CURRENT one of its id (no higher version exists). Superseded versions stay valid for the
 *  teachers already on them; the console offers only current versions to new choices. */
function isCurrentPreset(p) {
  return !PRESETS.some(x => x.id === p.id && x.version > p.version);
}

/** The preset version { id, version }, or null when it does not exist. */
function preset(id, version) {
  return BY_KEY.get(key(String(id), Number(version))) || null;
}

/** Self-check (also run by the tests): every preset uses known teacher capabilities only and meets every dependency. */
function presetProblems() {
  const out = [];
  for (const p of PRESETS) {
    for (const c of p.capabilities) if (!isCapability(c) || isOwnerOnly(c)) out.push(p.id + ": " + c);
    for (const u of unmetDependencies(p.capabilities)) out.push(p.id + ": " + u.capability + " needs " + u.requires);
  }
  return out;
}

const LEGACY_FULL = Object.freeze({ id: "legacy-full", version: 1 });

module.exports = {
  isCurrentPreset, PRESETS, LEGACY_FULL, preset, presetProblems };
