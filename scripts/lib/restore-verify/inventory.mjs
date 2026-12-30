// DR1 — the PROTECTION INVENTORY of the platform's storage (docs/enterprise-dr1-restore-verifier.md §2): every blob prefix the API
// writes, classified. It is DATA, read by the restore verifier (scripts/lib/restore-verify/verify.mjs) and kept complete by two guards:
//   static  scripts/storage-inventory.dr1.test.mjs — a storage text of the forms scan.mjs reads (a literal, CONST + literal in the same
//           file, a template's head, a stored file name, a prefix variable or property) without an entry here fails CI, and so does an
//           entry whose writer file is gone. A name joined at run time from parts of other forms escapes it (scan.mjs says which).
//   dynamic scripts/test-setup/storage-names-guard.mjs — a blob name that the API code writes through the in-memory storage double during
//           the root test run without an entry here fails that run. It sees only the write paths the tests exercise through that double.
// Neither proves that every name the API can write in production is classified.
//
// Entry fields:
//   container    "bank" | "assets" | "raw" (README.md, docs/data-storage-inventory.md §1)
//   pattern      a blob-name prefix; "*" stands for exactly one path segment (an id). "" = the whole container.
//   kind         how the verifier compares two copies: submission | assignment | gradebook | audit | codingJob | json | binary
//   holds        what the documents hold (Arabic, shown in the verifier's summary and the design record)
//   class        sourceOfTruth (lost = lost) | regenerable (an index or cache rebuilt from a source of truth) |
//                operational (locks, throttles, once-only markers, sweep cursors: no academic data)
//   criticality  critical (an answer, a mark, an audit record) | high | medium | low — for «no answer or mark lost»
//   writeMode    createOnly (If-None-Match: *) | appendOnly (a new uniquely named document per event, never rewritten) |
//                cas (ETag If-Match read-modify-write) | overwrite (unconditional) | lease (blob lease) | mixed (several of these)
//   etag         true when the writer makes a conditional (ETag) write
//   writers      the files that write the prefix (every one must exist; one of them must contain `evidence`)
//   evidence     the text that proves the writer names this prefix (default: the pattern up to its first "*")
//   regenerate   for class regenerable: how it is rebuilt
// Ignoring a prefix in the verifier is allowed only for regenerable and operational entries, and only explicitly (--ignore-regenerable
// or --ignore <pattern>); a source of truth can never be ignored.

export const CLASSES = Object.freeze(["sourceOfTruth", "regenerable", "operational"]);
export const CRITICALITIES = Object.freeze(["critical", "high", "medium", "low"]);
export const KINDS = Object.freeze(["submission", "assignment", "gradebook", "audit", "codingJob", "json", "binary"]);
export const WRITE_MODES = Object.freeze(["createOnly", "appendOnly", "cas", "overwrite", "lease", "mixed"]);
export const CONTAINERS = Object.freeze(["bank", "assets", "raw"]);

const F = "api/src/functions/", L = "api/src/lib/";
const e = (container, pattern, kind, cls, criticality, writeMode, etag, writers, holds, extra = {}) =>
  Object.freeze({ container, pattern, kind, class: cls, criticality, writeMode, etag, writers: Object.freeze(writers), holds, ...extra });
const SOT = "sourceOfTruth", REGEN = "regenerable", OPS = "operational";

export const INVENTORY = Object.freeze([
  // ── answers, marks and grading (the «no answer or mark lost» core) ────────────────────────────────────────────────────────────────
  e("bank", "platform/submissions/", "submission", SOT, "critical", "mixed", true,
    [F + "student-submission.js", L + "coding/official-grading.js", L + "coding/device-grading.js", F + "assignment-review.js", F + "assignment-results.js"],
    "تسليم الطالب لكل واجب: المسودة ورقم مراجعتها، والمحاولات وإجاباتها، والعلامات المطبقة، وأهداف تصحيح البرمجة وملاحظات المعلم",
    { evidence: "platform/submissions/" }),
  e("bank", "platform/assignments/", "assignment", SOT, "critical", "mixed", true, [F + "manage-assignments.js"],
    "الواجب ونسخة الامتحان المجمّدة بمفاتيح الإجابة والأوزان، وإعدادات النشر وإطلاق النتائج"),
  e("bank", "platform/coding-grading-jobs/", "codingJob", SOT, "critical", "cas", true, [L + "coding/official-grading.js"],
    "حالة تسليم مهمة التصحيح الرسمي للبرمجة ومراجعتها (من يحق له التسليم)"),
  e("bank", "platform/gradebooks/", "gradebook", SOT, "critical", "cas", true, [F + "class-gradebook.js"],
    "دفتر علامات الصف: المخطط والعلامات اليدوية والقرارات والاعتمادات المجمّدة"),
  e("bank", "platform/bagrut/data/*/changes/", "audit", SOT, "critical", "appendOnly", true, [L + "bagrut/records.js"],
    "سجل تغييرات علامات «بجروتي+»: القيمة قبل التغيير وبعده (سجل تدقيق)", { evidence: "changes/" }),
  e("bank", "platform/bagrut/data/*/void/", "audit", SOT, "high", "overwrite", false, [L + "bagrut/records.js"],
    "علامة «لم يُطبَّق» لتغيير سُجّل ثم خسر سباق الكتابة: جزء من سجل التغييرات", { evidence: "void/" }),
  e("bank", "platform/bagrut/data/", "json", SOT, "critical", "mixed", true,
    [L + "bagrut/records.js", L + "bagrut/rulesets.js", L + "bagrut/import.js", L + "bagrut/reviews.js", L + "bagrut/materials.js", L + "bagrut/snapshots.js"],
    "سجلات «بجروتي+» لكل فوج: علامات الطلاب والقواعد والاستيراد والمراجعات والمواد واللقطات", { evidence: "DATA_PREFIX" }),
  e("bank", "platform/project-exam-forms/", "json", SOT, "critical", "cas", true, [L + "project-tracker/registry.js", L + "project-tracker/service.js"],
    "استمارة امتحان المشروع: أسئلة الصف المجمّدة وإجابات كل طالب وصوره المرفقة"),
  e("bank", "platform/project-progress/", "json", SOT, "critical", "cas", true, [L + "project-tracker/registry.js", L + "project-tracker/service.js"],
    "تقدّم الطالب في المشروع وعلاماته (تغذّي دفتر العلامات)"),
  e("bank", "platform/games/results/", "json", SOT, "medium", "cas", true, [L + "game-results-store.js", F + "game-live-session.js"],
    "أفضل نتيجة للطالب في الألعاب التي كلّفه بها المعلم (نقاط القوة)"),

  // ── audit (kept ≥ 400 days, never deleted: D17, docs/operations-audit-retention.md) ──────────────────────────────────────────────
  e("bank", "platform/audit/", "audit", SOT, "critical", "appendOnly", false, [L + "audit-log.js"], "سجل تدقيق أفعال المعلمين: حدث واحد لا يتغير لكل فعل"),
  e("bank", "platform/audit-index/", "audit", SOT, "critical", "appendOnly", false, [L + "audit-log.js"], "مؤشرات «سجل نشاطي» لكل معلم إلى أحداث التدقيق"),
  e("bank", "platform/owner-audit/", "audit", SOT, "critical", "appendOnly", false, [L + "audit-log.js"], "سجل تدقيق أفعال المالك"),
  e("bank", "platform/school-isolation/observations/", "audit", SOT, "critical", "cas", true, [L + "school-isolation.js"],
    "ما سجّله وضع مراقبة عزل المدارس (سجل تدقيق)"),

  // ── people, classes and access ────────────────────────────────────────────────────────────────────────────────────────────────
  e("bank", "platform/users/", "json", SOT, "high", "cas", true, [F + "manage-students.js", L + "shared-enrollment.js", F + "student-profile.js"],
    "مستند الطالب: صفه وعضويته المشتركة وإعداداته"),
  e("bank", "platform/classes/", "json", SOT, "high", "mixed", true, [F + "manage-classrooms.js", L + "class-roster-index.js", L + "teacher-transfer.js"],
    "الصف: مالكه وطلابه وحالته"),
  e("bank", "platform/auth/qr-login", "json", OPS, "low", "cas", true, [L + "identity/qr-login.js", F + "qr-login.js"],
    "اقترانات الدخول بالرمز السريع (قصيرة العمر)"),
  e("bank", "platform/auth/", "json", SOT, "high", "createOnly", true, [F + "manage-students.js", L + "bagrut/import.js", F + "platform-login.js"],
    "مستند دخول الطالب (اسمه بصمة لهويته)"),
  e("bank", "platform/accounts/teachers/", "json", SOT, "high", "cas", true, [L + "identity/teacher-accounts.js"], "حسابات المعلمين"),
  e("bank", "platform/accounts/usernames/", "json", SOT, "high", "createOnly", true, [L + "identity/owner-store.js"], "حجز أسماء المستخدمين (التفرّد)"),
  e("bank", "platform/accounts/owners/", "json", SOT, "high", "cas", true, [L + "identity/owner-store.js"], "حساب المالك"),
  e("bank", "platform/accounts/invitations/", "json", SOT, "medium", "cas", true, [L + "identity/teacher-accounts.js"], "دعوات المعلمين"),
  e("bank", "platform/accounts/teacher-mfa/", "json", SOT, "high", "cas", true, [L + "identity/teacher-mfa.js"], "العامل الثاني لمنسّقي «بجروتي+»"),
  e("bank", "platform/sessions/owners/", "json", OPS, "low", "cas", true, [L + "identity/owner-store.js"], "جلسات المالك"),
  e("bank", "platform/owner/bootstrap.json", "json", SOT, "high", "createOnly", true, [L + "identity/owner-store.js"], "سجل التأسيس الوحيد للمالك"),
  e("bank", "platform/owner/bootstrap-pending.json", "json", OPS, "medium", "createOnly", true, [L + "identity/owner-store.js"], "تأسيس المالك الجاري"),
  e("bank", "platform/owner/handoffs", "json", OPS, "low", "cas", true, [F + "owner-handoff.js"], "تسليم جلسة المالك بين الأجهزة (قصير العمر)"),
  e("bank", "platform/owner/qr-login", "json", OPS, "low", "cas", true, [F + "owner-qr-login.js"], "دخول المالك بالرمز السريع (قصير العمر)"),
  e("bank", "platform/access/revisions/", "json", SOT, "high", "createOnly", true, [L + "access/revisions.js"], "مراجعات صلاحيات المعلمين (لا تتغير)"),
  e("bank", "platform/access/observations/", "json", SOT, "medium", "cas", true, [L + "access/observations.js"], "ما رآه وضع مراقبة الصلاحيات لكل معلم"),
  e("bank", "platform/system/access-control.json", "json", SOT, "high", "cas", true, [L + "access/access-mode.js"], "وضع الصلاحيات (مراقبة أو فرض)"),
  e("bank", "platform/system/school-isolation.json", "json", SOT, "high", "cas", true, [L + "school-isolation.js"], "وضع عزل المدارس"),
  e("bank", "platform/schools/", "json", SOT, "medium", "cas", true, [L + "schools.js"], "المدارس (اسم وشعار للعرض فقط)"),
  e("bank", "platform/school-logos/", "binary", SOT, "low", "overwrite", false, [L + "schools.js", L + "profile-photo-store.js"], "صور شعارات المدارس"),
  e("bank", "platform/student-profile-images/", "binary", SOT, "low", "overwrite", false, [F + "student-profile-photo.js", L + "profile-photo-store.js"], "صور الطلاب الشخصية"),
  e("bank", "platform/teacher-profile-images/", "binary", SOT, "low", "overwrite", false, [L + "teacher-profile.js", L + "profile-photo-store.js"], "صور المعلمين الشخصية"),
  e("bank", "platform/teacher-profiles/", "json", SOT, "low", "cas", true, [L + "teacher-profile.js"], "الملف الشخصي للمعلم"),
  e("bank", "platform/transfers/", "json", SOT, "high", "createOnly", true, [L + "teacher-transfer.js"], "سجل نقل الصفوف بين المعلمين"),
  e("bank", "platform/migrations/", "json", SOT, "high", "mixed", true, [L + "migrations/legacy-ownership.js"], "دفتر قرارات ملكية البيانات القديمة"),

  // ── course content, catalogue, projects, tutoring, volunteering ───────────────────────────────────────────────────────────────
  e("bank", "platform/catalog/courses/", "json", SOT, "medium", "cas", true, [L + "access/course-access.js"], "حالة الدورات في الفهرس (منشورة أو مؤرشفة)"),
  e("bank", "platform/catalog/exam-library-audience.json", "json", SOT, "high", "cas", true, [L + "access/library-access.js"], "من يرى امتحانات المكتبة"),
  e("bank", "platform/catalog/exam-library-imported.json", "json", SOT, "high", "cas", true, [L + "exam-library-imported.js"],
    "فهرس امتحانات المكتبة المضافة من المالك (هو المرجع: ما لم يُدرج فيه غير موجود)"),
  e("bank", "platform/catalog/exam-library-items/", "json", SOT, "high", "createOnly", true, [L + "exam-library-imported.js"], "امتحانات المكتبة المضافة (تُكتب مرة واحدة)"),
  e("bank", "platform/catalog/library-submissions/", "json", SOT, "medium", "createOnly", true, [L + "library-submissions.js"], "امتحانات أرسلها المعلمون إلى بنك المنصة"),
  e("bank", "platform/catalog/library-submissions-index.json", "json", SOT, "medium", "cas", true, [L + "library-submissions.js"], "فهرس الإرسالات وحالاتها (الجزء المتغير الوحيد)"),
  e("bank", "platform/project-trackers/", "json", SOT, "high", "cas", true, [L + "project-tracker/registry.js", L + "project-tracker/service.js"], "إعداد متابعة المشاريع لكل صف"),
  e("bank", "platform/tutoring-lessons/", "json", SOT, "high", "cas", true, [L + "tutoring-lessons.js", F + "manage-tutoring-lessons.js"], "حصص التعليم الفردي وملاحظاتها"),
  e("bank", "platform/bagrut/cohorts/", "json", SOT, "high", "cas", true, [L + "bagrut/cohorts.js"], "أفواج «بجروتي+»", { evidence: "cohorts/" }),
  e("bank", "platform/bagrut/homerooms/", "json", SOT, "high", "createOnly", true, [L + "bagrut/cohorts.js"], "ربط الصف بفوجه في «بجروتي+»", { evidence: "homerooms/" }),
  e("bank", "platform/bagrut/retention.json", "json", SOT, "high", "cas", true, [L + "bagrut/retention.js"], "مدة الاحتفاظ بسجلات «بجروتي+»", { evidence: "retention.json" }),
  e("bank", "platform/volunteer/", "json", SOT, "high", "mixed", true, [L + "volunteer/centers.js"], "«تطوعي+»: المراكز ومؤشرات المدارس والصفوف وبيانات الساعات والأماكن"),
  e("bank", "platform/volunteer/data/*/locks/", "json", OPS, "low", "cas", true, [L + "volunteer/signature.js"],
    "قفل توقيع المشرف بعد خمسة رموز خاطئة (ساعة واحدة، بلا بيانات تطوع)", { evidence: "locks/" }),
  e("bank", "platform/learning-progress/", "json", SOT, "medium", "cas", true, [L + "learning-progress.js"], "تقدّم الطالب في الكتب"),
  e("bank", "platform/learning-practice/", "json", SOT, "medium", "cas", true, [L + "learning-practice.js"], "نتائج تدريب الطالب"),
  e("bank", "platform/learning-study/", "json", SOT, "medium", "cas", true, [L + "learning-study.js"], "دراسة الطالب في الكتب"),
  e("bank", "platform/learning-annotations/", "json", SOT, "low", "cas", true, [L + "learning-annotations.js"], "علامات القراءة والملاحظات الخاصة بالطالب"),
  e("bank", "platform/games/live-challenge/", "json", SOT, "medium", "cas", true, [L + "live-challenge-store.js", F + "game-live-session.js"], "تحديات المعلم المباشرة (محتوى ومفاتيح)"),
  e("bank", "platform/games/live-challenge-sessions/", "json", OPS, "low", "cas", true, [L + "live-challenge-session-store.js", F + "game-live-session.js"], "جلسات التحدي المباشر الجارية"),
  e("bank", "platform/games/number-conversion/", "json", SOT, "low", "cas", true, [L + "number-conversion-store.js", F + "game-number-conversion.js"], "لعبة تحويل الأعداد الحرة لكل طالب"),
  e("bank", "platform/feed/", "json", SOT, "low", "mixed", true, [L + "achievement-feed.js"], "منشورات الإنجازات والتفاعل معها"),
  e("bank", "platform/recognition/", "json", SOT, "low", "overwrite", false, [L + "achievement-milestones.js"], "آخر مرحلة قوة رُصدت للطالب"),

  // ── the student assistant (H7-3) ────────────────────────────────────────────────────────────────────────────────────────────
  e("bank", "platform/assistant/school-consent/", "json", SOT, "high", "cas", true, [L + "assistant/school-consent.js", F + "owner-schools.js"],
    "موافقة المدرسة على المساعد التعليمي وإعلام الأهل (يسجّلها المالك)"),
  e("bank", "platform/assistant/cost/", "json", SOT, "medium", "cas", true, [L + "assistant/ask-limits.js"],
    "دفتر كلفة المساعد الشهري: الحجوزات والتسويات مقابل السقف"),
  e("bank", "platform/assistant/usage/", "json", SOT, "low", "cas", true, [L + "assistant/ask-usage.js"],
    "عدّادات استعمال المساعد الشهرية (أعداد فقط، بلا سؤال ولا طالب)"),

  // ── messages and notifications ──────────────────────────────────────────────────────────────────────────────────────────────
  e("bank", "platform/messages/direct/", "json", SOT, "high", "mixed", true, [L + "message-store.js"], "المحادثات المباشرة بين المعلم والطالب", { evidence: "direct/" }),
  e("bank", "platform/messages/announcements/", "json", SOT, "high", "mixed", true, [L + "message-store.js"], "إعلانات الصف", { evidence: "announcements/" }),
  e("bank", "platform/messages/shared/", "json", SOT, "high", "mixed", true, [L + "message-store.js"], "محادثات الصفوف المشتركة", { evidence: "shared/" }),
  e("bank", "platform/messages/read-state/", "json", SOT, "low", "cas", true, [L + "message-read-state.js"], "مؤشرات قراءة الرسائل", { evidence: "read-state/" }),
  e("bank", "platform/messages/send-keys/", "json", OPS, "low", "mixed", true, [L + "message-send-key.js"], "مفاتيح منع تكرار إرسال الرسالة"),
  e("bank", "platform/messages/purge/", "json", OPS, "medium", "overwrite", false, [L + "student-messaging-purge.js"], "سجلات حذف رسائل الطلاب المحذوفين الجارية"),
  // PR-15: a lost record leaves a deleted student's identity number and name in the stored documents, so it is never ignorable.
  e("bank", "platform/privacy/deleted-students/", "json", SOT, "high", "mixed", true, [L + "deleted-student-identity.js"], "سجلات إزالة هوية الطلاب المحذوفين الجارية (بلا اسم ولا رقم هوية)"),
  e("bank", "platform/notifications/", "json", SOT, "medium", "mixed", true, [L + "notification-events.js"], "إشعارات الصف والطالب وحالة قراءتها"),
  e("bank", "platform/push/students/", "json", SOT, "low", "cas", true, [L + "push-subscriptions.js"], "اشتراكات الإشعارات على أجهزة الطالب"),
  e("bank", "platform/push/endpoints/", "json", SOT, "low", "cas", true, [L + "push-subscriptions.js"], "مالك كل عنوان إشعار"),
  e("bank", "platform/assignment-notification-outbox/", "json", OPS, "medium", "mixed", true, [L + "assignment-notification-outbox.js"], "إشعارات نشر واجب ما زالت مستحقة"),

  // ── indexes and caches (rebuilt from a source of truth) ─────────────────────────────────────────────────────────────────────
  e("bank", "platform/assignment-index/classes/", "json", REGEN, "medium", "cas", true, [L + "class-assignment-index.js"],
    "مؤشرات الواجبات المنشورة لكل صف", { regenerate: "يُعاد بناؤها من platform/assignments/ ولا تُعتمد إلا حين يكون مستند التحكم معتمدًا والحقبة متطابقة" }),
  e("bank", "platform/assignment-index/control.json", "json", REGEN, "medium", "cas", true, [L + "class-assignment-index.js"],
    "مستند التحكم بفهرس الواجبات المنشورة", { regenerate: "عند فقده يعود القرّاء إلى قراءة الواجبات نفسها" }),
  e("bank", "platform/assignment-index/summary-cache.json", "json", REGEN, "low", "cas", true, [L + "assignment-summary-cache.js"],
    "ذاكرة مؤقتة لقائمة الواجبات", { regenerate: "تُعاد كتابتها عند أول قراءة بعد التحقق من الوسم" }),
  // Phase H1-3 (docs/enterprise-h1-3-membership-index.md) — written only while the owner's server setting MEMBER_INDEX_MAINTENANCE is
  // "on" (off by default: production writes none of these until the owner turns it on), and by the owner's repair.
  e("bank", "platform/member-index/classes/", "json", REGEN, "medium", "cas", true, [L + "member-index.js"],
    "فهرس أعضاء كل صف: مؤشرات إلى مستندات الطلاب الذين يشير مستندهم إلى الصف", { regenerate: "يُعاد بناؤه من platform/users/ بإصلاح المالك (repairMemberIndex)، ولا يقرؤه أي مسار في H1-3" }),
  e("bank", "platform/member-index/teachers/", "json", REGEN, "medium", "cas", true, [L + "member-index.js"],
    "فهرس صفوف كل معلم: مؤشرات إلى مستندات الصفوف بمالكها المختوم", { regenerate: "يُعاد بناؤه من platform/classes/ بإصلاح المالك (repairMemberIndex)" }),
  e("bank", "platform/member-index/state.json", "json", OPS, "low", "cas", true, [L + "member-index.js"],
    "آخر إصلاح للفهرس وحجر المداخل التالفة وآخر كتابة لم تصنها الصيانة (لا بيانات أكاديمية)"),
  // Phase H1-4 (docs/enterprise-h1-4-index-reads.md) — written only while the owner's server setting MEMBER_INDEX_READS is "shadow" or "on".
  e("bank", "platform/member-index/reads-signal.json", "json", OPS, "low", "cas", true, [L + "member-index-reads.js"],
    "عدّادات قراءات المعلم عبر فهرس الأعضاء (H1-4): مقارنات الظل وأسباب الرجوع إلى القراءة الكاملة، بأعداد ومفاتيح مموّهة فقط"),
  // DR1 Review Fix 1: the questions index was "regenerable" here; no tool in the repository rebuilds it, some entry fields live only in
  // it, and the question ownership check falls back to it (api/src/functions/bank-questions.js ownershipOf). A source of truth until a
  // rebuild tool exists, so --ignore-regenerable never skips it.
  e("bank", "index/questions-index.json", "json", SOT, "high", "cas", true, [L + "bank-index-writes.js"],
    "فهرس أسئلة البنك. مصدر حقيقة إلى أن توجد أداة لإعادة بنائه: لا أداة لذلك في المستودع، وبعض حقول المدخل تُحفظ فيه وحده، ويقرأ فحص ملكية السؤال منه"),
  e("bank", "exam-governance-inbox/", "json", REGEN, "low", "mixed", true, [L + "governance-inbox.js"],
    "مؤشرات صندوق مهام حوكمة الامتحانات", { regenerate: "المستند الرئيس للحوكمة هو المرجع، ويُتحقق من كل مؤشر به" }),

  // ── operational state (no academic data) ────────────────────────────────────────────────────────────────────────────────────
  e("bank", "platform/locks/", "binary", OPS, "low", "lease", false, [L + "assignment-lock.js", L + "student-credential-lock.js", L + "login-throttle.js"], "أقفال قصيرة (عقود إيجار 30 ثانية)"),
  e("bank", "platform/throttle/", "json", OPS, "low", "cas", true,
    [L + "login-throttle.js", L + "ai-rate-limit.js", L + "ai-composer-rate-limit.js", L + "coding/run-rate-limit.js", L + "message-rate-limit.js", L + "identity/qr-login.js"],
    "عدادات تحديد المعدل"),
  e("bank", "platform/reminders/", "json", OPS, "low", "createOnly", true,
    [L + "assignment-reminder-sweep.js", L + "tutoring-lesson-reminder.js", L + "project-tracker/project-notices.js"], "علامات «أُرسل التذكير مرة واحدة»"),
  e("bank", "platform/system/coding-bulk-retry", "json", OPS, "low", "mixed", true, [L + "coding/grading-recovery.js"], "حالة إعادة محاولة التصحيح الجماعية"),
  e("bank", "platform/system/coding-grading-recovery-v1.json", "json", OPS, "low", "cas", true, [L + "coding/grading-recovery.js"], "مؤشر مسح استرجاع التصحيح"),
  e("bank", "platform/system/coding-grading-sweep-lock.json", "json", OPS, "low", "cas", true, [L + "coding/grading-recovery.js"], "قفل مسح استرجاع التصحيح"),
  e("bank", "platform/system/coding-sweep-replay/", "json", OPS, "low", "createOnly", true, [L + "coding/sweep-replay-ledger.js"], "دفتر منع إعادة طلب المسح الموقّع"),
  e("bank", "platform/system/coding-sweep-replay-cursor.json", "json", OPS, "low", "overwrite", false, [L + "coding/sweep-replay-ledger.js"], "مؤشر تنظيف دفتر منع الإعادة"),

  // ── question bank, saved exams, governance, simulations (container `bank`, outside platform/) ────────────────────────────────
  e("bank", "sources/", "json", SOT, "high", "mixed", true, [F + "question-bank-action.js", F + "bank-import-action.js", F + "import-html-exam.js", F + "build-bank-2025.js"], "مصادر أسئلة البنك"),
  e("bank", "exams/", "json", SOT, "high", "mixed", true, [F + "manage-saved-exams.js"], "الامتحانات المحفوظة"),
  e("bank", "templates/", "json", SOT, "medium", "overwrite", false, [F + "manage-templates.js", F + "save-exam-artifact.js"], "قوالب الامتحانات ونسخها المحفوظة"),
  e("bank", "assessment-presets/", "json", SOT, "medium", "cas", true, [L + "assessment-presets.js"], "إعدادات التقييم الجاهزة"),
  e("bank", "assignment-templates/", "json", SOT, "medium", "cas", true, [L + "assignment-templates.js"], "قوالب الواجبات"),
  e("bank", "exam-governance/", "json", SOT, "high", "mixed", true, [L + "exam-governance-model.js", L + "exam-governance.js"],
    "حوكمة الامتحانات: المستند الرئيس والمراجعات والقرارات (لا تتغير)"),
  e("bank", "simulators/", "binary", SOT, "medium", "mixed", true, [L + "smartsim/package-store.js"], "حزم المحاكيات الذكية وملّاكها"),
  e("bank", "mesh-assets/", "binary", SOT, "medium", "mixed", true, [L + "mesh-assets/store.js"], "المجسّمات ثلاثية الأبعاد وسجلاتها"),

  // ── other containers ──────────────────────────────────────────────────────────────────────────────────────────────────────
  e("assets", "", "binary", SOT, "high", "overwrite", false, [F + "bank-import-action.js", F + "import-html-exam.js", F + "build-bank-2025.js"],
    "صور أسئلة البنك (الحاوية كلها)", { evidence: "ASSETS_CONTAINER" }),
  e("raw", "imports/", "binary", SOT, "low", "overwrite", false, [F + "import-upload.js", F + "import-fetch-url.js", F + "import-analyze.js"], "ملفات الاستيراد المرفوعة وحالتها"),
  e("raw", "html/", "binary", SOT, "low", "overwrite", false, [F + "import-html-exam.js"], "نسخ الامتحانات المستوردة بصيغة الصفحة"),
  e("raw", "791381 - 2025.html", "binary", SOT, "low", "overwrite", false, [F + "build-bank-2025.js"], "ملف المصدر الأصلي لبنك 2025"),
]);

// Text the guard's scanner reads as a storage-like fragment in api/src that is NOT a blob prefix (with the reason). Explicit, like the
// inventory: a new fragment must be added either above (it is storage) or here (it is not).
export const NOT_STORAGE_FRAGMENTS = Object.freeze([
  Object.freeze({ fragment: "dist/", reason: "مسار نسبي داخل حزمة المحاكي simulators/packages/<hash>/dist/، مغطى بمدخل simulators/" }),
  Object.freeze({ fragment: "dist/index.html", reason: "مثال في تعليق: مسار عضو في حزمة المحاكي نسبةً إلى dist/ (lib/smartsim/package-store.js)" }),
  Object.freeze({ fragment: "learning-run/", reason: "مفتاح حدّ التشغيل لكل كتاب، يدخل في بصمة اسم العدّاد تحت platform/throttle/coding-run- ولا يكون اسمًا (functions/learning-run.js)" }),
  Object.freeze({ fragment: "student-tools/csharp/book/", reason: "مفتاح حدّ التشغيل لمحرر الكتاب، يدخل في بصمة اسم العدّاد تحت platform/throttle/coding-run- (functions/student-tool-run.js)" }),
  Object.freeze({ fragment: "students/", reason: "وسم في قائمة السجلات غير المقروءة في تصدير «بجروتي+» (lib/bagrut/export.js)؛ المسار الحقيقي تحت platform/bagrut/data/" }),
  Object.freeze({ fragment: "f0/", reason: "اسم منفذ في محاكي الشبكة (f0/1 …)، لا تخزين" }),
]);

// Folders that only PARENT classified entries: a fragment equal to one of these is covered (the code names the folder to list or to
// build a child it then classifies). Any OTHER folder fragment must be covered by an entry itself — so a new "platform/" + segment, or a
// new folder, is not hidden by a broad parent (DR1 Review Fix 1; before it, every folder holding an entry covered everything under it).
export const PARENT_FOLDERS = Object.freeze([
  Object.freeze({ fragment: "index/", reason: "مجلد فهرس الأسئلة وحده: index/questions-index.json" }),
  Object.freeze({ fragment: "platform/system/", reason: "مجلد مستندات النظام؛ كل مستند فيه مدخل باسمه الكامل" }),
  Object.freeze({ fragment: "platform/catalog/", reason: "مجلد المكتبة؛ مداخله exam-library-* وlibrary-submissions*" }),
  Object.freeze({ fragment: "platform/assignment-index/", reason: "مجلد فهارس الواجبات؛ مداخله classes/ وcontrol.json وsummary-cache.json" }),
  Object.freeze({ fragment: "platform/member-index/", reason: "مجلد فهرس الأعضاء (H1-3، H1-4)؛ مداخله classes/ وteachers/ وstate.json وreads-signal.json" }),
  Object.freeze({ fragment: "platform/bagrut/", reason: "مجلد «بجروتي+»؛ مداخله data/ وcohorts/ وhomerooms/ وretention.json" }),
  Object.freeze({ fragment: "platform/owner/", reason: "مجلد المالك؛ مداخله تحته بأسمائها" }),
  Object.freeze({ fragment: "platform/messages/", reason: "مجلد الرسائل؛ مداخله direct/ وannouncements/ وshared/ وread-state/ وsend-keys/ وpurge/" }),
]);

/** The regular expression of a pattern: "*" = one segment, the rest literal, anchored at the start (a prefix). */
export function patternRegex(pattern) {
  const body = String(pattern).split("*").map(part => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^/]+");
  return new RegExp("^" + body);
}

const COMPILED = INVENTORY.map(entry => ({ entry, re: patternRegex(entry.pattern) }));

/** The most specific entry for a blob, or null when the blob is not classified. */
export function classify(container, name, inventory = INVENTORY) {
  const list = inventory === INVENTORY ? COMPILED : inventory.map(entry => ({ entry, re: patternRegex(entry.pattern) }));
  let best = null;
  for (const { entry, re } of list) {
    if (entry.container !== container || !re.test(name)) continue;
    if (!best || entry.pattern.length > best.pattern.length) best = entry;
  }
  return best;
}

/** The entries an explicit --ignore-regenerable skips: every regenerable and operational one (never a source of truth). */
export function regenerableEntries(inventory = INVENTORY) {
  return inventory.filter(entry => entry.class !== "sourceOfTruth");
}
