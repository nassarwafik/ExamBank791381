# DR1 — جاهزية النسخ الاحتياطي والاسترجاع، وأداة التحقق من الاسترجاع

المرحلة الأولى من مجموعة حماية البيانات P0 في الخطة الرئيسة (`docs/development/master-execution-plan-97.md` §6.1، على الفرع `docs/g2-quality-rescore`). تجرد كل ما تكتبه المنصة في التخزين وتصنّفه، وتبني أداة تقارن نسخة مستعادة بالأصل مستندًا مستندًا، ولقطة اصطناعية تُختبر بها الأداة وتُستعمل في التمرين اللاحق.

**ما لا تفعله المرحلة:** لا تقرأ الإنتاج ولا تكتب فيه، ولا تستعمل سطر أوامر السحابة ولا البوابة، ولا تُنشئ حسابًا ولا خدمة مدفوعة، ولا تُنفّذ أي تمرين. التمرينان DR2 وRB1 مكتوبان خطواتٍ فقط في `docs/operations-restore-drill.md`، وعليهما «لم يُنفَّذ بعد».

## 1. ما هو ولماذا

**قرارات المالك التي تلتزم بها المرحلة (2026-12-27):**
- **PR-19:** المالك يقرأ إعدادات حماية التخزين في الإنتاج قراءةً فقط (الحذف المؤقت، والإصدارات، والاستعادة الزمنية)، ويُنشئ حساب تخزين معزولًا مؤقتًا لتمرين استرجاع ببيانات اصطناعية، ثم يحذفه. الوكيل يُعدّ الخطوات والكلفة التقديرية أولًا. لا تُنسخ بيانات طلاب حقيقية إليه. التمرين هو DR2.
- **OP-14:** تمرين تراجع بمحضر مكتوب: الويب على بيئة معاينة طلب دمج، والمشغّل على آلة تجريبية مؤقتة يُنشئها المالك. التمرين هو RB1.
- لا خدمة مدفوعة ولا تغيير في السحابة من وكيل، ولا قراءة ولا كتابة على الإنتاج.

**ما يُبنى:**

| الملف | ما هو |
|---|---|
| `scripts/lib/restore-verify/inventory.mjs` | جرد الحماية: كل مسار يكتبه الخادم، بصنفه وأهميته وكاتبه وطريقة كتابته (§2) |
| `scripts/lib/restore-verify/scan.mjs` | الماسح الذي يقرأ شيفرة الخادم ويستخرج كل نص يسمّي موقعًا في التخزين (§2.2) |
| `scripts/lib/restore-verify/verify.mjs` | أداة التحقق: المقارنة، وقواعد الأمان، والملخص العربي (§3) |
| `scripts/restore-verify.mjs` | سطر أوامر الأداة |
| `scripts/lib/restore-verify/fixture.mjs` و`scripts/restore-verify-fixture.mjs` | مولّد اللقطة الاصطناعية وسطر أوامره (§4) |
| `scripts/storage-inventory.dr1.test.mjs` | حارس الجرد: 8 اختبارات |
| `scripts/restore-verify.dr1.test.mjs` | اختبارات الأداة والمولّد: 31 اختبارًا |
| `scripts/mutate-dr1.mjs` | حملة الطفرات: 30 طفرة (§5) |
| `docs/operations-restore-drill.md` | خطوات DR2 وخطوط RB1، لم يُنفَّذ أيّ منهما بعد |

**لماذا:** كل بيانات المنصة مستندات في حساب تخزين واحد، ولا قاعدة بيانات ولا نسخة ثانية (`docs/operations-backup-restore.md`). الاسترجاع ممكن بإعدادات يفعّلها المالك، لكن لم يكن في المستودع ما يجيب عن سؤالين: ماذا يجب أن يعود بالضبط؟ وكيف نعرف أنه عاد كاملًا، بلا إجابة أقدم ولا علامة تغيّرت؟ هذه المرحلة تجيب عن الأول بالجرد، وعن الثاني بالأداة.

## 2. جرد الحماية

### 2.1 الجدول

قرأتُ كل كاتب للتخزين في `api/src/lib` و`api/src/functions`. الجرد **بيانات** في `inventory.mjs`، وهذا الجدول مولَّد منها. الحارس (§2.2) يُسقط CI إذا ظهر مسار جديد في الشيفرة بلا مدخل، أو اختفى ملف كاتب مذكور، أو غاب مدخل من هذا الجدول.

**المفردات:**
- **الصنف:** «مصدر الحقيقة»: ما فُقد منه فُقد. «يُعاد بناؤه»: فهرس أو ذاكرة مؤقتة تُبنى من مصدر الحقيقة. «تشغيلي»: أقفال وعدادات وعلامات «مرة واحدة» ومؤشرات مسح، بلا بيانات أكاديمية.
- **الأهمية** لهدف «لا فقد لإجابة ولا لعلامة»: «حرجة» للإجابات والعلامات وسجلات التدقيق، ثم «عالية» و«متوسطة» و«منخفضة».
- **المقارنة:** كيف تقارن الأداة النسختين (§3.3).
- **الكتابة:** «إنشاء فقط» (شرط عدم الوجود)، «إضافة فقط» (مستند جديد باسم فريد لكل حدث، لا يُعاد كتابته)، «مقارنة وتبديل» (قراءة ثم كتابة مشروطة بالوسم)، «استبدال» (كتابة بلا شرط)، «عقد إيجار»، «مختلط».
- **وسم:** هل يكتب الكاتب كتابة مشروطة بالوسم (ETag).
- **المسار** يبدأ باسم الحاوية. النجمة مقطع واحد (معرّف). المسار الفارغ بعد الحاوية يعني الحاوية كلها.

| المسار | ما يحفظه | الصنف | الأهمية | المقارنة | الكتابة | وسم | الكاتب |
|---|---|---|---|---|---|---|---|
| `bank/platform/submissions/` | تسليم الطالب لكل واجب: المسودة ورقم مراجعتها، والمحاولات وإجاباتها، والعلامات المطبقة، وأهداف تصحيح البرمجة وملاحظات المعلم | مصدر الحقيقة | حرجة | تسليم | مختلط | نعم | `functions/student-submission.js`، `lib/coding/official-grading.js`، `lib/coding/device-grading.js`، `functions/assignment-review.js`، `functions/assignment-results.js` |
| `bank/platform/assignments/` | الواجب ونسخة الامتحان المجمّدة بمفاتيح الإجابة والأوزان، وإعدادات النشر وإطلاق النتائج | مصدر الحقيقة | حرجة | واجب | مختلط | نعم | `functions/manage-assignments.js` |
| `bank/platform/coding-grading-jobs/` | حالة تسليم مهمة التصحيح الرسمي للبرمجة ومراجعتها (من يحق له التسليم) | مصدر الحقيقة | حرجة | مهمة تصحيح | مقارنة وتبديل | نعم | `lib/coding/official-grading.js` |
| `bank/platform/gradebooks/` | دفتر علامات الصف: المخطط والعلامات اليدوية والقرارات والاعتمادات المجمّدة | مصدر الحقيقة | حرجة | دفتر علامات | مقارنة وتبديل | نعم | `functions/class-gradebook.js` |
| `bank/platform/bagrut/data/*/changes/` | سجل تغييرات علامات «بجروتي+»: القيمة قبل التغيير وبعده (سجل تدقيق) | مصدر الحقيقة | حرجة | تدقيق | إضافة فقط | نعم | `lib/bagrut/records.js` |
| `bank/platform/bagrut/data/` | سجلات «بجروتي+» لكل فوج: علامات الطلاب والقواعد والاستيراد والمراجعات والمواد واللقطات | مصدر الحقيقة | حرجة | مستند | مختلط | نعم | `lib/bagrut/records.js`، `lib/bagrut/rulesets.js`، `lib/bagrut/import.js`، `lib/bagrut/reviews.js`، `lib/bagrut/materials.js`، `lib/bagrut/snapshots.js` |
| `bank/platform/project-exam-forms/` | استمارة امتحان المشروع: أسئلة الصف المجمّدة وإجابات كل طالب وصوره المرفقة | مصدر الحقيقة | حرجة | مستند | مقارنة وتبديل | نعم | `lib/project-tracker/registry.js`، `lib/project-tracker/service.js` |
| `bank/platform/project-progress/` | تقدّم الطالب في المشروع وعلاماته | مصدر الحقيقة | عالية | مستند | مقارنة وتبديل | نعم | `lib/project-tracker/registry.js`، `lib/project-tracker/service.js` |
| `bank/platform/games/results/` | أفضل نتيجة للطالب في الألعاب التي كلّفه بها المعلم (نقاط القوة) | مصدر الحقيقة | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/game-results-store.js`، `functions/game-live-session.js` |
| `bank/platform/audit/` | سجل تدقيق أفعال المعلمين: حدث واحد لا يتغير لكل فعل | مصدر الحقيقة | حرجة | تدقيق | إضافة فقط | لا | `lib/audit-log.js` |
| `bank/platform/audit-index/` | مؤشرات «سجل نشاطي» لكل معلم إلى أحداث التدقيق | مصدر الحقيقة | حرجة | تدقيق | إضافة فقط | لا | `lib/audit-log.js` |
| `bank/platform/owner-audit/` | سجل تدقيق أفعال المالك | مصدر الحقيقة | حرجة | تدقيق | إضافة فقط | لا | `lib/audit-log.js` |
| `bank/platform/school-isolation/observations/` | ما سجّله وضع مراقبة عزل المدارس (سجل تدقيق) | مصدر الحقيقة | حرجة | تدقيق | مقارنة وتبديل | نعم | `lib/school-isolation.js` |
| `bank/platform/users/` | مستند الطالب: صفه وعضويته المشتركة وإعداداته | مصدر الحقيقة | عالية | مستند | مقارنة وتبديل | نعم | `functions/manage-students.js`، `lib/shared-enrollment.js`، `functions/student-profile.js` |
| `bank/platform/classes/` | الصف: مالكه وطلابه وحالته | مصدر الحقيقة | عالية | مستند | مختلط | نعم | `functions/manage-classrooms.js`، `lib/class-roster-index.js`، `lib/teacher-transfer.js` |
| `bank/platform/auth/qr-login` | اقترانات الدخول بالرمز السريع (قصيرة العمر) | تشغيلي | منخفضة | مستند | مقارنة وتبديل | نعم | `lib/identity/qr-login.js`، `functions/qr-login.js` |
| `bank/platform/auth/` | مستند دخول الطالب (اسمه بصمة لهويته) | مصدر الحقيقة | عالية | مستند | إنشاء فقط | نعم | `functions/manage-students.js`، `lib/bagrut/import.js`، `functions/platform-login.js` |
| `bank/platform/accounts/teachers/` | حسابات المعلمين | مصدر الحقيقة | عالية | مستند | مقارنة وتبديل | نعم | `lib/identity/teacher-accounts.js` |
| `bank/platform/accounts/usernames/` | حجز أسماء المستخدمين (التفرّد) | مصدر الحقيقة | عالية | مستند | إنشاء فقط | نعم | `lib/identity/owner-store.js` |
| `bank/platform/accounts/owners/` | حساب المالك | مصدر الحقيقة | عالية | مستند | مقارنة وتبديل | نعم | `lib/identity/owner-store.js` |
| `bank/platform/accounts/invitations/` | دعوات المعلمين | مصدر الحقيقة | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/identity/teacher-accounts.js` |
| `bank/platform/accounts/teacher-mfa/` | العامل الثاني لمنسّقي «بجروتي+» | مصدر الحقيقة | عالية | مستند | مقارنة وتبديل | نعم | `lib/identity/teacher-mfa.js` |
| `bank/platform/sessions/owners/` | جلسات المالك | تشغيلي | منخفضة | مستند | مقارنة وتبديل | نعم | `lib/identity/owner-store.js` |
| `bank/platform/owner/bootstrap.json` | سجل التأسيس الوحيد للمالك | مصدر الحقيقة | عالية | مستند | إنشاء فقط | نعم | `lib/identity/owner-store.js` |
| `bank/platform/owner/bootstrap-pending.json` | تأسيس المالك الجاري | تشغيلي | متوسطة | مستند | إنشاء فقط | نعم | `lib/identity/owner-store.js` |
| `bank/platform/owner/handoffs` | تسليم جلسة المالك بين الأجهزة (قصير العمر) | تشغيلي | منخفضة | مستند | مقارنة وتبديل | نعم | `functions/owner-handoff.js` |
| `bank/platform/owner/qr-login` | دخول المالك بالرمز السريع (قصير العمر) | تشغيلي | منخفضة | مستند | مقارنة وتبديل | نعم | `functions/owner-qr-login.js` |
| `bank/platform/access/revisions/` | مراجعات صلاحيات المعلمين (لا تتغير) | مصدر الحقيقة | عالية | مستند | إنشاء فقط | نعم | `lib/access/revisions.js` |
| `bank/platform/access/observations/` | ما رآه وضع مراقبة الصلاحيات لكل معلم | مصدر الحقيقة | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/access/observations.js` |
| `bank/platform/system/access-control.json` | وضع الصلاحيات (مراقبة أو فرض) | مصدر الحقيقة | عالية | مستند | مقارنة وتبديل | نعم | `lib/access/access-mode.js` |
| `bank/platform/system/school-isolation.json` | وضع عزل المدارس | مصدر الحقيقة | عالية | مستند | مقارنة وتبديل | نعم | `lib/school-isolation.js` |
| `bank/platform/schools/` | المدارس (اسم وشعار للعرض فقط) | مصدر الحقيقة | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/schools.js` |
| `bank/platform/school-logos/` | صور شعارات المدارس | مصدر الحقيقة | منخفضة | ثنائي | استبدال | لا | `lib/schools.js`، `lib/profile-photo-store.js` |
| `bank/platform/student-profile-images/` | صور الطلاب الشخصية | مصدر الحقيقة | منخفضة | ثنائي | استبدال | لا | `functions/student-profile-photo.js`، `lib/profile-photo-store.js` |
| `bank/platform/teacher-profile-images/` | صور المعلمين الشخصية | مصدر الحقيقة | منخفضة | ثنائي | استبدال | لا | `lib/teacher-profile.js`، `lib/profile-photo-store.js` |
| `bank/platform/teacher-profiles/` | الملف الشخصي للمعلم | مصدر الحقيقة | منخفضة | مستند | مقارنة وتبديل | نعم | `lib/teacher-profile.js` |
| `bank/platform/transfers/` | سجل نقل الصفوف بين المعلمين | مصدر الحقيقة | عالية | مستند | إنشاء فقط | نعم | `lib/teacher-transfer.js` |
| `bank/platform/migrations/` | دفتر قرارات ملكية البيانات القديمة | مصدر الحقيقة | عالية | مستند | مختلط | نعم | `lib/migrations/legacy-ownership.js` |
| `bank/platform/catalog/courses/` | حالة الدورات في الفهرس (منشورة أو مؤرشفة) | مصدر الحقيقة | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/access/course-access.js` |
| `bank/platform/catalog/exam-library-audience.json` | من يرى امتحانات المكتبة | مصدر الحقيقة | عالية | مستند | مقارنة وتبديل | نعم | `lib/access/library-access.js` |
| `bank/platform/catalog/exam-library-imported.json` | فهرس امتحانات المكتبة المضافة من المالك (هو المرجع: ما لم يُدرج فيه غير موجود) | مصدر الحقيقة | عالية | مستند | مقارنة وتبديل | نعم | `lib/exam-library-imported.js` |
| `bank/platform/catalog/exam-library-items/` | امتحانات المكتبة المضافة (تُكتب مرة واحدة) | مصدر الحقيقة | عالية | مستند | إنشاء فقط | نعم | `lib/exam-library-imported.js` |
| `bank/platform/catalog/library-submissions/` | امتحانات أرسلها المعلمون إلى بنك المنصة | مصدر الحقيقة | متوسطة | مستند | إنشاء فقط | نعم | `lib/library-submissions.js` |
| `bank/platform/catalog/library-submissions-index.json` | فهرس الإرسالات وحالاتها (الجزء المتغير الوحيد) | مصدر الحقيقة | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/library-submissions.js` |
| `bank/platform/project-trackers/` | إعداد متابعة المشاريع لكل صف | مصدر الحقيقة | عالية | مستند | مقارنة وتبديل | نعم | `lib/project-tracker/registry.js`، `lib/project-tracker/service.js` |
| `bank/platform/tutoring-lessons/` | حصص التعليم الفردي وملاحظاتها | مصدر الحقيقة | عالية | مستند | مقارنة وتبديل | نعم | `lib/tutoring-lessons.js`، `functions/manage-tutoring-lessons.js` |
| `bank/platform/bagrut/cohorts/` | أفواج «بجروتي+» | مصدر الحقيقة | عالية | مستند | مقارنة وتبديل | نعم | `lib/bagrut/cohorts.js` |
| `bank/platform/bagrut/homerooms/` | ربط الصف بفوجه في «بجروتي+» | مصدر الحقيقة | عالية | مستند | إنشاء فقط | نعم | `lib/bagrut/cohorts.js` |
| `bank/platform/bagrut/retention.json` | مدة الاحتفاظ بسجلات «بجروتي+» | مصدر الحقيقة | عالية | مستند | مقارنة وتبديل | نعم | `lib/bagrut/retention.js` |
| `bank/platform/volunteer/` | «تطوعي+»: المراكز ومؤشرات المدارس والصفوف وبيانات الساعات والأماكن | مصدر الحقيقة | عالية | مستند | مختلط | نعم | `lib/volunteer/centers.js` |
| `bank/platform/learning-progress/` | تقدّم الطالب في الكتب | مصدر الحقيقة | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/learning-progress.js` |
| `bank/platform/learning-practice/` | نتائج تدريب الطالب | مصدر الحقيقة | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/learning-practice.js` |
| `bank/platform/learning-study/` | دراسة الطالب في الكتب | مصدر الحقيقة | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/learning-study.js` |
| `bank/platform/learning-annotations/` | علامات القراءة والملاحظات الخاصة بالطالب | مصدر الحقيقة | منخفضة | مستند | مقارنة وتبديل | نعم | `lib/learning-annotations.js` |
| `bank/platform/games/live-challenge/` | تحديات المعلم المباشرة (محتوى ومفاتيح) | مصدر الحقيقة | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/live-challenge-store.js`، `functions/game-live-session.js` |
| `bank/platform/games/live-challenge-sessions/` | جلسات التحدي المباشر الجارية | تشغيلي | منخفضة | مستند | مقارنة وتبديل | نعم | `lib/live-challenge-session-store.js`، `functions/game-live-session.js` |
| `bank/platform/games/number-conversion/` | لعبة تحويل الأعداد الحرة لكل طالب | مصدر الحقيقة | منخفضة | مستند | مقارنة وتبديل | نعم | `lib/number-conversion-store.js`، `functions/game-number-conversion.js` |
| `bank/platform/feed/` | منشورات الإنجازات والتفاعل معها | مصدر الحقيقة | منخفضة | مستند | مختلط | نعم | `lib/achievement-feed.js` |
| `bank/platform/recognition/` | آخر مرحلة قوة رُصدت للطالب | مصدر الحقيقة | منخفضة | مستند | استبدال | لا | `lib/achievement-milestones.js` |
| `bank/platform/assistant/school-consent/` | موافقة المدرسة على المساعد التعليمي وإعلام الأهل (يسجّلها المالك) | مصدر الحقيقة | عالية | مستند | مقارنة وتبديل | نعم | `lib/assistant/school-consent.js`، `functions/owner-schools.js` |
| `bank/platform/assistant/cost/` | دفتر كلفة المساعد الشهري: الحجوزات والتسويات مقابل السقف | مصدر الحقيقة | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/assistant/ask-limits.js` |
| `bank/platform/assistant/usage/` | عدّادات استعمال المساعد الشهرية (أعداد فقط، بلا سؤال ولا طالب) | مصدر الحقيقة | منخفضة | مستند | مقارنة وتبديل | نعم | `lib/assistant/ask-usage.js` |
| `bank/platform/messages/direct/` | المحادثات المباشرة بين المعلم والطالب | مصدر الحقيقة | عالية | مستند | مختلط | نعم | `lib/message-store.js` |
| `bank/platform/messages/announcements/` | إعلانات الصف | مصدر الحقيقة | عالية | مستند | مختلط | نعم | `lib/message-store.js` |
| `bank/platform/messages/shared/` | محادثات الصفوف المشتركة | مصدر الحقيقة | عالية | مستند | مختلط | نعم | `lib/message-store.js` |
| `bank/platform/messages/read-state/` | مؤشرات قراءة الرسائل | مصدر الحقيقة | منخفضة | مستند | مقارنة وتبديل | نعم | `lib/message-read-state.js` |
| `bank/platform/messages/send-keys/` | مفاتيح منع تكرار إرسال الرسالة | تشغيلي | منخفضة | مستند | مختلط | نعم | `lib/message-send-key.js` |
| `bank/platform/messages/purge/` | سجلات حذف رسائل الطلاب المحذوفين الجارية | تشغيلي | متوسطة | مستند | استبدال | لا | `lib/student-messaging-purge.js` |
| `bank/platform/notifications/` | إشعارات الصف والطالب وحالة قراءتها | مصدر الحقيقة | متوسطة | مستند | مختلط | نعم | `lib/notification-events.js` |
| `bank/platform/push/students/` | اشتراكات الإشعارات على أجهزة الطالب | مصدر الحقيقة | منخفضة | مستند | مقارنة وتبديل | نعم | `lib/push-subscriptions.js` |
| `bank/platform/push/endpoints/` | مالك كل عنوان إشعار | مصدر الحقيقة | منخفضة | مستند | مقارنة وتبديل | نعم | `lib/push-subscriptions.js` |
| `bank/platform/assignment-notification-outbox/` | إشعارات نشر واجب ما زالت مستحقة | تشغيلي | متوسطة | مستند | مختلط | نعم | `lib/assignment-notification-outbox.js` |
| `bank/platform/assignment-index/classes/` | مؤشرات الواجبات المنشورة لكل صف؛ يُعاد بناؤها من platform/assignments/ ولا تُعتمد إلا حين يكون مستند التحكم معتمدًا والحقبة متطابقة | يُعاد بناؤه | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/class-assignment-index.js` |
| `bank/platform/assignment-index/control.json` | مستند التحكم بفهرس الواجبات المنشورة؛ عند فقده يعود القرّاء إلى قراءة الواجبات نفسها | يُعاد بناؤه | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/class-assignment-index.js` |
| `bank/platform/assignment-index/summary-cache.json` | ذاكرة مؤقتة لقائمة الواجبات؛ تُعاد كتابتها عند أول قراءة بعد التحقق من الوسم | يُعاد بناؤه | منخفضة | مستند | مقارنة وتبديل | نعم | `lib/assignment-summary-cache.js` |
| `bank/index/questions-index.json` | فهرس أسئلة البنك؛ مشتق من مستندات sources/ | يُعاد بناؤه | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/bank-index-writes.js` |
| `bank/exam-governance-inbox/` | مؤشرات صندوق مهام حوكمة الامتحانات؛ المستند الرئيس للحوكمة هو المرجع، ويُتحقق من كل مؤشر به | يُعاد بناؤه | منخفضة | مستند | مختلط | نعم | `lib/governance-inbox.js` |
| `bank/platform/locks/` | أقفال قصيرة (عقود إيجار 30 ثانية) | تشغيلي | منخفضة | ثنائي | عقد إيجار | لا | `lib/assignment-lock.js`، `lib/student-credential-lock.js`، `lib/login-throttle.js` |
| `bank/platform/throttle/` | عدادات تحديد المعدل | تشغيلي | منخفضة | مستند | مقارنة وتبديل | نعم | `lib/login-throttle.js`، `lib/ai-rate-limit.js`، `lib/ai-composer-rate-limit.js`، `lib/coding/run-rate-limit.js`، `lib/message-rate-limit.js`، `lib/identity/qr-login.js` |
| `bank/platform/reminders/` | علامات «أُرسل التذكير مرة واحدة» | تشغيلي | منخفضة | مستند | إنشاء فقط | نعم | `lib/assignment-reminder-sweep.js`، `lib/tutoring-lesson-reminder.js`، `lib/project-tracker/project-notices.js` |
| `bank/platform/system/coding-bulk-retry` | حالة إعادة محاولة التصحيح الجماعية | تشغيلي | منخفضة | مستند | مختلط | نعم | `lib/coding/grading-recovery.js` |
| `bank/platform/system/coding-grading-recovery-v1.json` | مؤشر مسح استرجاع التصحيح | تشغيلي | منخفضة | مستند | مقارنة وتبديل | نعم | `lib/coding/grading-recovery.js` |
| `bank/platform/system/coding-grading-sweep-lock.json` | قفل مسح استرجاع التصحيح | تشغيلي | منخفضة | مستند | مقارنة وتبديل | نعم | `lib/coding/grading-recovery.js` |
| `bank/platform/system/coding-sweep-replay/` | دفتر منع إعادة طلب المسح الموقّع | تشغيلي | منخفضة | مستند | إنشاء فقط | نعم | `lib/coding/sweep-replay-ledger.js` |
| `bank/platform/system/coding-sweep-replay-cursor.json` | مؤشر تنظيف دفتر منع الإعادة | تشغيلي | منخفضة | مستند | استبدال | لا | `lib/coding/sweep-replay-ledger.js` |
| `bank/sources/` | مصادر أسئلة البنك | مصدر الحقيقة | عالية | مستند | مختلط | نعم | `functions/question-bank-action.js`، `functions/bank-import-action.js`، `functions/import-html-exam.js`، `functions/build-bank-2025.js` |
| `bank/exams/` | الامتحانات المحفوظة | مصدر الحقيقة | عالية | مستند | مختلط | نعم | `functions/manage-saved-exams.js` |
| `bank/templates/` | قوالب الامتحانات ونسخها المحفوظة | مصدر الحقيقة | متوسطة | مستند | استبدال | لا | `functions/manage-templates.js`، `functions/save-exam-artifact.js` |
| `bank/assessment-presets/` | إعدادات التقييم الجاهزة | مصدر الحقيقة | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/assessment-presets.js` |
| `bank/assignment-templates/` | قوالب الواجبات | مصدر الحقيقة | متوسطة | مستند | مقارنة وتبديل | نعم | `lib/assignment-templates.js` |
| `bank/exam-governance/` | حوكمة الامتحانات: المستند الرئيس والمراجعات والقرارات (لا تتغير) | مصدر الحقيقة | عالية | مستند | مختلط | نعم | `lib/exam-governance-model.js`، `lib/exam-governance.js` |
| `bank/simulators/` | حزم المحاكيات الذكية وملّاكها | مصدر الحقيقة | متوسطة | ثنائي | مختلط | نعم | `lib/smartsim/package-store.js` |
| `bank/mesh-assets/` | المجسّمات ثلاثية الأبعاد وسجلاتها | مصدر الحقيقة | متوسطة | ثنائي | مختلط | نعم | `lib/mesh-assets/store.js` |
| `assets/` | صور أسئلة البنك (الحاوية كلها) | مصدر الحقيقة | عالية | ثنائي | استبدال | لا | `functions/bank-import-action.js`، `functions/import-html-exam.js`، `functions/build-bank-2025.js` |
| `raw/imports/` | ملفات الاستيراد المرفوعة وحالتها | مصدر الحقيقة | منخفضة | ثنائي | استبدال | لا | `functions/import-upload.js`، `functions/import-fetch-url.js`، `functions/import-analyze.js` |
| `raw/html/` | نسخ الامتحانات المستوردة بصيغة الصفحة | مصدر الحقيقة | منخفضة | ثنائي | استبدال | لا | `functions/import-html-exam.js` |
| `raw/791381 - 2025.html` | ملف المصدر الأصلي لبنك 2025 | مصدر الحقيقة | منخفضة | ثنائي | استبدال | لا | `functions/build-bank-2025.js` |

**الأعداد:** 97 مدخلًا: 75 مصدر حقيقة، و5 تُعاد بناؤها، و17 تشغيلية. الأهمية: 11 حرجة، و31 عالية، و24 متوسطة، و31 منخفضة. الحاويات: 93 في `bank`، وواحد في `assets` (الحاوية كلها)، و3 في `raw`.

### 2.2 الحارس

`scripts/storage-inventory.dr1.test.mjs` يقرأ شيفرة الخادم (`api/src`، بلا الاختبارات وبلا البيانات المضمّنة في `api/src/data`) بالماسح `scan.mjs`، ويستخرج كل نص يسمّي موقعًا في التخزين:
1. كل نص يبدأ بـ `platform/`؛
2. كل ثابت اسمه ينتهي بـ `PREFIX` أو `BLOB` أو `NAME` أو `FOLDER` أو `ROOT` أو `DIR` أو `DOC`، ونصه يبدأ بمقطع ثم «/»؛
3. كل نص على شكل `مقطع/…/` يليه `${` مباشرة، أو ينتهي بامتداد ملف مخزّن (`.json` و`.html` و`.lock` و`.bin` و`.glb` و`.png` و`.webp`)؛
4. ثابت + نص، إذا كان الثابت معروفًا في الملف نفسه (مثل `VOLUNTEER_PREFIX + "centers/"`)، حتى لا يبقى ما يُحلّ.

كل نص مستخرج يجب أن يغطيه مدخل في الجرد: النص تحت مسار المدخل، أو مجلد يحوي مدخلات مصنفة. وإلا فهو مُدرج في قائمة «ليس تخزينًا» مع سببه (اليوم: `dist/` وحده، مسار نسبي داخل حزمة المحاكي). يرى الماسح اليوم 126 نصًا، وكلها مصنفة. وقد أثبت الحارس عمله عند دمج الفرع الرئيسي في هذا الفرع: أضاف المساعد التعليمي (H7-3) ثلاثة مسارات جديدة (`platform/assistant/school-consent/` و`cost/` و`usage/`) ففشل الاختبار حتى صُنّفت.

ويتحقق الحارس أيضًا من:
- صحة كل مدخل: القيم من مفرداتها، ولا تكرار، وكل ملف كاتب موجود، وأحد الكتّاب يحوي نص الإثبات (المسار أو ثابته)، ولكل مدخل «يُعاد بناؤه» طريقة إعادة بنائه؛
- لا مدخل قديم: كل مدخل في `bank` يسمّيه نص في الشيفرة؛
- نواة «لا فقد» مصدر حقيقة حرجة: التسليمات، والواجبات، ودفاتر العلامات، ومهام تصحيح البرمجة، وسجلات التدقيق الخمسة. والتدقيق نوعه «تدقيق» فلا يُترك أبدًا؛
- اختيار المدخل الأدق: تغييرات «بجروتي+» تدقيق وليست بيانات الفوج العامة؛
- هذا المستند يذكر كل مدخل، ومستند التمرين موجود وعليه «لم يُنفَّذ بعد».

### 2.3 ما يقوله الجرد للتمرين

- **ما يحميه الوسم وما لا يحميه.** أغلب مصادر الحقيقة تُكتب بمقارنة وتبديل، فالكتابة المتزامنة لا تمحو كتابة أحدث. لكن الوسم لا يحمي من حذف خاطئ أو من استبدال صحيح الشكل وخاطئ المضمون. هنا الإصدارات والحذف المؤقت وحدها تُرجع النسخة السابقة.
- **ما يُكتب بالاستبدال بلا شرط:** الصور (شعارات المدارس، وصور الطلاب والمعلمين، وصور البنك)، وملفات الاستيراد، وقوالب الامتحانات `templates/`، وآخر مرحلة قوة `platform/recognition/`، وسجلات حذف الرسائل الجارية. لهذه لا حماية من الخطأ إلا الإصدارات.
- **التدقيق «إضافة فقط»:** حدث واحد باسم فريد لكل فعل، بلا وسم (`audit-log.js`)، ولا شيفرة تحذفه (`api/tests/audit-retention-p9b3.test.js`). فقد مستند تدقيق في الاسترجاع فجوة، والأداة تسمّيها كذلك.
- **ما يُعاد بناؤه خمسة فقط:** فهرس الأسئلة، وفهرس الواجبات المنشورة ومستند تحكمه، وذاكرة قائمة الواجبات، ومؤشرات صندوق الحوكمة. كل ما سواها إما مصدر حقيقة وإما تشغيلي.
- **الاستعادة الزمنية والأقفال:** القفل `platform/locks/assignment-*.lock` عقد إيجار 30 ثانية. الاستعادة الزمنية تفشل كلها إذا كان في نطاقها عقد نشط (`docs/operations-backup-restore.md` §2.4)، فالأفضل إبقاء `platform/locks/` خارج النطاق.

## 3. أداة التحقق

### 3.1 اللقطة والتشغيل

اللقطة مجلد محلي: ملف البيان `restore-verify-snapshot.json` في جذره، ومجلد لكل حاوية (`bank/` و`assets/` و`raw/`) فيه المستندات بأسمائها. هذا ما يعطيه تنزيل الحاوية كلها بأداة النسخ. البيان:

```json
{ "format": "tadris-restore-snapshot/1", "environment": "drill", "label": "نسخة بعد الاسترجاع", "etags": {} }
```

`environment` إلزامي: `synthetic` أو `drill`. `etags` اختياري: وسم كل مستند باسمه الكامل، إن عُرف.

```bash
node scripts/restore-verify.mjs --original <مجلد-الأصل> --restored <مجلد-المستعادة> [--ignore-regenerable] [--ignore <مسار>]... [--out <تقرير.json>] [--json]
```

- **المخرج:** ملخص عربي على المخرج القياسي. مع `--json` التقرير الآلي بدلًا منه. مع `--out` يُكتب التقرير الآلي في ملف **جديد خارج المجلدين**؛ ملف موجود أو مسار داخل أحد المجلدين يُرفض.
- **رمز الخروج:** 0 لا فقد، و1 فقد أو اختلاف، و2 رفضته قاعدة أمان، و3 خطأ في الاستعمال أو القراءة.

### 3.2 قراءة فقط، وأبدًا لا إنتاج

- **قراءة فقط بالبناء:** `verify.mjs` لا يستورد من نظام الملفات إلا `lstat` و`readdir` و`readFile` و`realpath`. اختبار يقرأ الملف ويرفض أي اسم كتابة أو حذف أو إعادة تسمية، وأي استيراد ديناميكي، وأي وحدة شبكة. واختبار ثانٍ يحسب بصمة كل ملف في المجلدين ووقت تعديله قبل التشغيل وبعده، عبر المكتبة وسطر الأوامر معًا، ويتحقق أن لا شيء تغيّر ولا ملف جديد ظهر. الروابط الرمزية لا تُتبع: تُسجَّل بندًا.
- **لا شبكة:** لا شيفرة شبكة في الأداة أصلًا. مدخل يشبه عنوان تخزين أو سلسلة اتصال (`https://…`، `blob.core.windows.net`، `AccountKey=`، توقيع وصول) يُرفض.
- **أبدًا لا إنتاج:** تُرفض لقطة بلا بيان، أو ببيان لا يصرّح ببيئة اصطناعية أو بيئة تمرين، أو ببيان يصرّح بالإنتاج. ويُرفض التشغيل في عملية مضبوطة على حساب تخزين حقيقي (`AZURE_STORAGE_CONNECTION_STRING` بغير قيمة المحاكي المحلي). الاستثناء الوحيد على نمط أداة الحمل (`runner/tests/load/lib/targets.js`): المالك وحده يضع `SMARTASSESS_ALLOW_PRODUCTION_RESTORE_VERIFY=I_UNDERSTAND` في بيئة العملية. **لا يضعه وكيل أبدًا**، والاختبارات تمرّره قيمةً للدالة ولا تمسّ بيئة العملية.
- ويُرفض أيضًا: المجلد نفسه مرتين، ومجلد داخل الآخر، ومجلد غير موجود.

### 3.3 ما تقارنه وكيف تسمّيه

لكل مستند في أحد الجانبين يُختار أدقّ مدخل في الجرد، ثم:

| البند | متى | فقد؟ |
|---|---|---|
| مستند مفقود | في الأصل وليس في المستعادة | نعم |
| فجوة في سجل التدقيق | مستند تدقيق مفقود | نعم |
| مستند استُعيد باسم آخر | مفقود من اسمه، وبصمة محتواه نفسها ظهرت باسم آخر في المستعادة (بادئة خاطئة) | نعم، ولا يُعدّ الزائد مرتين |
| مستند زائد | في المستعادة وليس في الأصل، تحت مدخل مصنف | نعم |
| مستند غير مصنّف في الجرد | لا مدخل له، في أي جانب، أو مجلد في الجذر ليس حاوية | نعم: لا يُحكم بالتساوي على ما لا يُعرف |
| مستند تالف أو مبتور | لا يُقرأ مستندًا في المستعادة | نعم |
| نسخة أقدم من الأصل | عدّاد أو وقت رجع إلى الوراء: `revision` و`rev` و`draftRevision` و`updatedAt` و`draftSavedAt` و`submittedAt`؛ وفي التسليم أيضًا عدد المحاولات، ووقت كل محاولة، ومراجعة كل هدف تصحيح برمجة | نعم |
| علامة تغيّرت | مسار مختلف ينتهي بحقل علامة (`score` و`totalMarks` و`percentage` و`manualReviewMarks` و`finalized` وغيرها)، أو في التسليم أي فرق داخل `codingGrading` | نعم |
| فرق في دفتر العلامات | أي فرق في مستند من `platform/gradebooks/` | نعم |
| سجل تدقيق تغيّر | أي فرق في مستند تدقيق (لا يتغير بعد كتابته) | نعم |
| محتوى مختلف | فرق آخر في مستند | نعم |
| ملف ثنائي مختلف | بايتات مختلفة لصورة أو ملف | نعم |
| اختلاف الوسم فقط | المحتوى مطابق بايتًا ببايت، والوسمان في البيانين مختلفان | **لا** (معلومة) |
| اختلاف التنسيق فقط | البايتات مختلفة والمستند المعياري (مفاتيح مرتبة) مطابق | **لا** (معلومة) |

**قرار: اختلاف الوسم وحده ليس فقدًا.** الوسم يتجدد مع كل كتابة، والاسترجاع كتابة: جعل إصدار سابق حاليًا، والاستعادة الزمنية، يعطيان وسمًا جديدًا لمحتوى مطابق. الدليل هو المحتوى. يظهر العدد في التقرير معلومةً، ولا يغيّر رمز الخروج.

**الخصوصية:** التقرير يحمل أسماء المستندات ومسارات الحقول المختلفة فقط، أبدًا القيم. لا إجابة ولا اسم ولا علامة في التقرير. اختبار يتحقق من ذلك.

### 3.4 الترك صريح ومُدرج، لا ضمني

افتراضيًا تُقارن كل المسارات، ومنها ما يُعاد بناؤه وما هو تشغيلي. `--ignore-regenerable` يترك كل مدخل «يُعاد بناؤه» أو «تشغيلي» (22 مدخلًا)، و`--ignore <مسار>` يترك مدخلًا واحدًا منها. مصدر الحقيقة لا يُترك أبدًا: طلبه يُرفض. ومسار غير موجود في الجرد يُرفض. كل مسار متروك يُذكر في التقرير وفي الملخص، مع عدد مستنداته في كل جانب.

## 4. اللقطة الاصطناعية

`generateSnapshot({ seed, teachers, classesPerTeacher, studentsPerClass })` تبني لقطة كاملة في الذاكرة، و`writeSnapshot` تكتبها في مجلد فارغ أو جديد فقط، ولا تستبدل ملفًا موجودًا.

- **ما فيها:** مدرسة، ومعلمون بحساباتهم ومراجعات صلاحياتهم، وصفوف وطلاب ومستندات دخولهم، وامتحان محفوظ وحوكمته، وواجب لكل صف بنسخة امتحان من ثلاثة أسئلة (اختيار من متعدد، وإجابة قصيرة، وسؤال برمجة باختبارات مخفية)، وتسليمات على ثلاث حالات: مسودة فقط، ومسلّم ومصحح، ومسلّم وتصحيح البرمجة فيه «قابل لإعادة المحاولة» بعلامة فارغة (لا صفر). ومعها مهام تصحيح البرمجة، ودفتر علامات لكل صف، وسجلات تدقيق المعلم والمالك ومؤشراتها، وإعلان ورسالة وإشعار، وتقدّم الطالب، وبنك الأسئلة وفهرسه، وصورة، وملف استيراد، وقفل وعداد.
- **اصطناعية فقط:** الأسماء «طالب اصطناعي NN» و«معلم اصطناعي N»، ورموز الطلاب `SYN-NNNN`، وليست رقم هوية أبدًا. اختبار يرفض أي رقم من تسعة أرقام في المستندات.
- **حتمية:** البذرة نفسها تعطي البايتات نفسها، والبيان نفسه بوسوم مشتقة من المحتوى.
- **الحجم المقيس على هذا الجهاز:** البذرة الافتراضية 126 مستندًا. بعشرين معلمًا وثلاثة صفوف لكل معلم وثلاثين طالبًا في الصف: 11,930 مستندًا، نحو 6.3 ميغابايت، كُتبت في 2.8 ثانية، وقارنتها الأداة في 2.3 ثانية.

## 5. الاختبارات والطفرات

**الاختبارات (39):** 31 في `restore-verify.dr1.test.mjs` و8 في `storage-inventory.dr1.test.mjs`. كل عيب مزروع في المطلوب يُكشف:

| العيب المزروع | البند المتوقع |
|---|---|
| حذف تسليم | مستند مفقود |
| تغيير علامة محاولة، وتغيير نتيجة تصحيح برمجة مطبقة | علامة تغيّرت |
| إجابة بمراجعة مسودة أقدم | نسخة أقدم (`draftRevision` و`draftSavedAt`) |
| تسليم من قبل أن يسلّم الطالب | نسخة أقدم (عدد المحاولات) |
| هدف برمجة بمراجعة أقدم | نسخة أقدم (والأحدث فرق وليس «أقدم») |
| حذف سجل تدقيق معلم، وحذف سجل تدقيق مالك | فجوة في سجل التدقيق |
| تعديل سجل تدقيق | سجل تدقيق تغيّر |
| مستند مبتور | مستند تالف أو مبتور |
| مستند نُقل إلى بادئة خاطئة، مصنّفة أو غير مصنفة | مستند استُعيد باسم آخر |
| مستند زائد غير معروف، ومستند زائد مصنف، ومجلد غريب في الجذر | غير مصنّف / زائد |
| فرق في دفتر العلامات، وصورة مختلفة، وصف مختلف | فرق في دفتر العلامات / ملف ثنائي مختلف / محتوى مختلف |
| وسم مختلف بمحتوى مطابق، ومستند أعيد تنسيقه | لا فقد (معلومة)، رمز الخروج 0 |

الطفرات (`node scripts/mutate-dr1.mjs`): 30 طفرة على الأداة والجرد والماسح وسطر الأوامر، واحدة في كل مرة، تُقتل فقط إذا فشل اختبار بسببها (من تقرير الاختبارات الآلي، لا من نص المخرج). كل ملف يُعاد بايتًا ببايت ويُتحقق ببصمته بعد كل طفرة.

| المعرّف | العيب المزروع | النتيجة | قتلها الاختبار |
|---|---|---|---|
| DR1-M1 | مسار مصدر حقيقة (التسليمات) يُترك بصمت | قُتلت | `restore-verify.dr1.test.mjs`: «every document compared, nothing found, exit 0, Arabic summary says no loss» |
| DR1-M2 | تُقارن الأسماء وحدها (كل مستندين موجودين «متطابقان») | قُتلت | `restore-verify.dr1.test.mjs`: «a changed mark → markChanged (score and percentage paths, never their values)» |
| DR1-M3 | ترتيب المراجعات يُهمل (المراجعة الأقل ليست «أقدم») | قُتلت | `restore-verify.dr1.test.mjs`: «an answer brought back at an older draft revision → olderVersion (draftRevision)» |
| DR1-M4 | المستند المفقود يُعدّ مساويًا | قُتلت | `restore-verify.dr1.test.mjs`: «a deleted submission → missing» |
| DR1-M5 | رمز الخروج 0 مع الفقد | قُتلت | `restore-verify.dr1.test.mjs`: «a deleted submission → missing» |
| DR1-M6 | الأداة تكتب في مجلد المستعادة | قُتلت | `restore-verify.dr1.test.mjs`: «the Arabic summary names each finding and the report counts them by type» |
| DR1-M7 | التقرير يقول «لا فقد» وفيه بنود | قُتلت | `restore-verify.dr1.test.mjs`: «a changed mark → markChanged (score and percentage paths, never their values)» |
| DR1-M8 | المستند غير المصنف يُقبل بصمت | قُتلت | `restore-verify.dr1.test.mjs`: «a document restored under the wrong prefix → misplaced (from → to), not a silent extra» |
| DR1-M9 | فقد سجل التدقيق يُسمّى مفقودًا عاديًا | قُتلت | `restore-verify.dr1.test.mjs`: «a missing audit record → auditGap; an altered one → auditAltered» |
| DR1-M10 | المستند المستعاد باسم آخر لا يُعرف | قُتلت | `restore-verify.dr1.test.mjs`: «a document restored under the wrong prefix → misplaced (from → to), not a silent extra» |
| DR1-M11 | المستند المبتور يُعدّ مطابقًا | قُتلت | `restore-verify.dr1.test.mjs`: «a truncated JSON document → corrupt» |
| DR1-M12 | تغيّر العلامة داخل التسليم لا يُرصد | قُتلت | `restore-verify.dr1.test.mjs`: «a changed mark → markChanged (score and percentage paths, never their values)» |
| DR1-M13 | نقص المحاولات (من قبل التسليم) ليس «أقدم» | قُتلت | `restore-verify.dr1.test.mjs`: «a submission brought back from before the student submitted → olderVersion (attempts.length)» |
| DR1-M14 | مراجعة هدف البرمجة لا تُقارن | قُتلت | `restore-verify.dr1.test.mjs`: «an official coding target brought back at an older revision → olderVersion; a newer one is a difference, not older» |
| DR1-M15 | لقطة الإنتاج تُقبل بلا إقرار المالك | قُتلت | `restore-verify.dr1.test.mjs`: «a snapshot without a manifest, or declaring another environment, is refused; production needs the owner's acknowledgement» |
| DR1-M16 | لقطة ببيئة غير مصرّح بها تُقبل | قُتلت | `restore-verify.dr1.test.mjs`: «a snapshot without a manifest, or declaring another environment, is refused; production needs the owner's acknowledgement» |
| DR1-M17 | عنوان تخزين أو سلسلة اتصال يُقبل مدخلًا | قُتلت | `restore-verify.dr1.test.mjs`: «a storage URL or a connection string as an input is refused (the verifier has no network code)» |
| DR1-M18 | حساب تخزين حقيقي في بيئة العملية يُقبل | قُتلت | `restore-verify.dr1.test.mjs`: «a process configured with a real storage account is refused; the development emulator setting is not» |
| DR1-M19 | مصدر الحقيقة يمكن تركه | قُتلت | `restore-verify.dr1.test.mjs`: «ignoring a source-of-truth or unknown prefix is refused» |
| DR1-M20 | فرق دفتر العلامات لا يُسمّى كذلك | قُتلت | `restore-verify.dr1.test.mjs`: «a gradebook difference → gradebookDiff; a changed image → binaryDiff; a changed class → contentDiff» |
| DR1-M21 | المستند المعياري يحفظ ترتيب المفاتيح (إعادة التنسيق تصير «فرقًا») | قُتلت | `restore-verify.dr1.test.mjs`: «a re-serialized document (other key order and indentation) → informational formattingOnly, exit 0» |
| DR1-M22 | المجلد نفسه مدخلين يُقبل | قُتلت | `restore-verify.dr1.test.mjs`: «the same directory twice, nested inputs, a missing input are refused» |
| DR1-M23 | المستند الزائد المصنف لا يُذكر | قُتلت | `restore-verify.dr1.test.mjs`: «an extra unknown document → unclassified; an extra classified one → extra; a stray container folder → unclassified» |
| DR1-M24 | مجلد غريب في جذر اللقطة يُهمل | قُتلت | `restore-verify.dr1.test.mjs`: «an extra unknown document → unclassified; an extra classified one → extra; a stray container folder → unclassified» |
| DR1-M25 | التصنيف يختار المدخل الأعم (تغييرات «بجروتي+» لا تبقى تدقيقًا) | قُتلت | `storage-inventory.dr1.test.mjs`: «classify picks the most specific entry (a wildcard segment is one id)» |
| DR1-M26 | الماسح لا يحلّ «ثابت + نص» | قُتلت | `storage-inventory.dr1.test.mjs`: «the scanner reports what is new: a constant, a resolved concatenation, a template name, a new top-level folder» |
| DR1-M27 | الحارس يعدّ كل مجلد مصنفًا | قُتلت | `storage-inventory.dr1.test.mjs`: «the scanner reports what is new: a constant, a resolved concatenation, a template name, a new top-level folder» |
| DR1-M28 | سطر الأوامر يكتب التقرير داخل مدخل | قُتلت | `restore-verify.dr1.test.mjs`: «the CLI writes its report only to a NEW file outside both inputs» |
| DR1-M29 | سطر الأوامر يخرج بـ 0 أيًّا كان التقرير | قُتلت | `restore-verify.dr1.test.mjs`: «both inputs are byte-for-byte, mtime and listing unchanged after a run with findings, through the library and the CLI» |
| DR1-M30 | وقت رجع إلى الوراء (`draftSavedAt` و`updatedAt`) ليس «أقدم» | قُتلت | `restore-verify.dr1.test.mjs`: «an answer brought back at an older draft revision → olderVersion (draftRevision)» |

**30 من 30 قُتلت**، والخط الأساسي أخضر قبل الحملة، وكل ملف أُعيد ببصمته، و`git status` بلا تغيير بعدها. لا مهلة ولا خطأ.

## 6. الحدود

- **الماسح ثابت، لا برهان.** اسم يُركّب أثناء التشغيل من أجزاء لا تظهر نصًا (مثل `dataPrefix(cohortId) + "students/"`) لا يراه الماسح إلا بأوله. لذلك مدخلات «بجروتي+» و«تطوعي+» تغطي المسار الأعلى كله، ولا تُفرّق إلا ما يظهر نصًا.
- **وثائق اللقطة الاصطناعية ليست من الخادم.** شكلها يحمل الحقول التي تقرؤها الأداة والمنصة، لكنها لا تُنتج بمسارات الخادم الحقيقية. DR3 (سيناريو كامل: امتحان وحفظ وتسليم وتصحيح ثم استرجاع) يسدّ هذا.
- **«أقدم» بحقول معروفة.** مستند يتأخر في حقل غير مدرج يظهر «محتوى مختلف»، وهو فقد أيضًا برمز الخروج 1، لكن باسم أعم.
- **المقارنة بالأصل لا بالحقيقة.** إن كان الأصل نفسه ناقصًا، لا تعرف الأداة. ولهذا يبدأ التمرين بمقارنة ما رُفع بما ولّده المولّد.
- **مستند تالف في الأصل** يُسجَّل بندًا ولا يُقارن.
- **الحجم:** تقرأ الأداة المستند من الجانبين ثم تتركه، ولا تحفظ في الذاكرة إلا بصمات المفقود والزائد. لم تُقس على حجم الإنتاج.
- **لا اختبار سحابة.** لا شيء هنا يثبت أن الإعدادات مفعّلة في الإنتاج، ولا زمن الاسترجاع الحقيقي. هذا DR2.

## 7. ما تمهّد له المرحلة في بطاقة الجودة

**DR1 وحدها لا تجعل أي معيار ناجحًا.**

| المعيار | الحالة قبل DR1 | بعد DR1 | ما يلزم |
|---|---|---|---|
| PR-19 (حرجة) | لم يُختبر | **لم يُختبر**، بلا تغيير | DR2: قراءة المالك لإعدادات الإنتاج، وتمرين استرجاع معزول ناجح بهذه الأداة، ومحضر |
| OP-14 (عالية) | جزئي | **جزئي**، بلا تغيير | RB1: دليل تراجع للويب، وتمرينا تراجع بمحضرين، وهذه الأداة تثبت «لا فقد» بعدهما |

ما تقدّمه DR1 لهما: الجرد (ماذا يجب أن يعود)، والأداة (كيف نثبت أنه عاد)، واللقطة (بيانات التمرين)، وخطوات التمرينين مكتوبة. وتستعمل DR3 وSK6 الأداة نفسها.

## 8. الأدلة

```bash
npx vitest run scripts/restore-verify.dr1.test.mjs scripts/storage-inventory.dr1.test.mjs
node scripts/mutate-dr1.mjs
node scripts/restore-verify-fixture.mjs --out <مجلد-جديد> --seed 7
node scripts/restore-verify.mjs --original <مجلد> --restored <مجلد>
```
