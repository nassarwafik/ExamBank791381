// Learning Materials catalog (المواد التعليمية) — library and course-overview METADATA.
//
// This is the ONE central place that owns course/book metadata for the Learning Materials product. The page and
// its cards read every string from here — nothing course-specific is hardcoded in JSX, so adding a second book
// later (e.g. 794589, 899371) is a data edit here, not a UI rewrite.
//
// The reading structure (Course → Module → Lesson → Page → Blocks) lives in each course's content manifest
// (`content/<courseId>/manifest.ts`), and the API's publishable list in `api/src/lib/learning-materials-registry.js`.
// `overviewBatches` here are the course overview's presentation labels only; their module membership and page
// ranges come from the manifest's `batches` (pinned equal by courseHomePremium.21el1b.test.ts), and a batch whose
// modules have no pages yet is shown as «قريبًا» (Phase L.0).

/** Whether a course can be opened (its overview and, when it has content, the Reader) or is still upcoming. */
export type LearningCourseStatus = "available" | "coming-soon";

/** A single high-level content section shown on the course overview (its id matches a manifest batch). */
export type LearningBatch = { id: string; label: string };

/** BC1 — the topic icon on a book's library card (drawn by `courseIcons.tsx`). */
export type LearningCourseIcon = "network" | "summary" | "code" | "automata" | "tree" | "hardware" | "web" | "exam";

/** BC1 — a book card's colour: one of the design system's book tones (`--eb-book-<tone>`, light and dark). */
export type LearningCourseTone = "blue" | "teal" | "violet" | "orange" | "green" | "amber" | "rose" | "indigo" | "purple" | "crimson" | "emerald" | "sky";

/** Minimal, forward-compatible course/book identity for the Learning Materials library. */
export type LearningCourse = {
  /** Canonical course id (also the owner's book number), e.g. "791381". */
  id: string;
  /** Short subject title, e.g. "شبكات الاتصال". */
  title: string;
  /** Product-facing title used on the overview, e.g. "كتاب 791381 — شبكات الاتصال". */
  productTitle: string;
  /** BK1 — the book's number on its card («كتاب …») when it is not its id (owner decision 2026-12-14: 9899271 reads 899271). */
  code?: string;
  /** Curriculum subject, e.g. "أنظمة محوسبة". */
  subject: string;
  /** Target grades, e.g. "الصف العاشر / الحادي عشر". */
  grades: string;
  /** Author display name. Optional: a course without one shows no «المؤلّف» row (DS-A2: the owner asked for none on 899271d). */
  author?: string;
  /** Academic year, e.g. "2026–2027". */
  year: string;
  /** Availability of the course entry. */
  status: LearningCourseStatus;
  /** BC1 — the topic icon on its library card; without one, an open book. */
  icon?: LearningCourseIcon;
  /** BC1 — its card's tone; without one, the platform's primary colour. */
  tone?: LearningCourseTone;
  /** BC1 — a small second icon on the card's cover: the subject a solutions book belongs to. */
  badgeIcon?: LearningCourseIcon;
  /** One-line description shown on the card and the overview intro. */
  description: string;
  /** High-level content batches for the Phase-1 overview (labels only; no lessons/pages yet). */
  overviewBatches: LearningBatch[];
};

/**
 * The first course: the owner-provided networking book 791381. Its eight high-level presentation sections
 * (المقدمة · الأساسيات·الأعداد·IP · الأجهزة والرسائل · النماذج والبروتوكولات والأمان · برمجة السويتش و VLAN ·
 * الأمان·Wi-Fi·IPv6·DHCP · ACL·التوجيه·WAN · التلخيص) mirror the source book's organization at a high level — they
 * are overview labels only (not lessons/pages, and not a transcription of the 264-page source PDF, which stays the
 * authoritative content for future conversion).
 */
export const LEARNING_COURSES: LearningCourse[] = [
  {
    id: "791381",
    title: "شبكات الاتصال",
    productTitle: "كتاب 791381 — شبكات الاتصال",
    subject: "أنظمة محوسبة",
    grades: "الصف العاشر / الحادي عشر",
    author: "الأستاذ وفيق نصار",
    year: "2026–2027",
    status: "available",
    icon: "network", tone: "blue",
    description: "كتاب تفاعلي في شبكات الاتصال يغطي الأساسيات والأجهزة والبروتوكولات والأمان والتوجيه خطوة بخطوة.",
    // Eight OWNER-approved high-level presentation sections in exact visible order (Phase 3). The middle six keep
    // their stable Phase-1/2 ids (b1..b6); "intro" (المقدمة) and "summary" (التلخيص) frame them and are the real
    // introductory / summary sections of the book (canonical modules for them are authored during conversion).
    overviewBatches: [
      { id: "intro", label: "المقدمة" },
      { id: "b1", label: "الأساسيات · الأعداد · IP" },
      { id: "b2", label: "الأجهزة والرسائل" },
      { id: "b3", label: "النماذج والبروتوكولات والأمان" },
      { id: "b4", label: "برمجة السويتش و VLAN" },
      { id: "b5", label: "الأمان · Wi-Fi · IPv6 · DHCP" },
      { id: "b6", label: "ACL · التوجيه · WAN" },
      { id: "summary", label: "التلخيص" },
      { id: "build", label: "ابنِ الشبكة" },   // the practice module «ابنِ الشبكة» (m29)
    ],
  },
  /**
   * The second course: the owner's summary booklet «أوراق تلخيص للمراجعة» for the same networking book (نموذج 791381).
   * It is an independent course (its own id, manifest, modules and publication); the id `791381s` keeps the model
   * number visible while never colliding with `791381-…` ids. Its eight overview sections are the booklet's own
   * groups (the introduction, the six «دفعات» of its table of contents and «الملخص الشامل»).
   */
  {
    id: "791381s",
    title: "أوراق تلخيص شبكات الاتصال",
    productTitle: "أوراق تلخيص 791381 — شبكات الاتصال",
    subject: "أنظمة محوسبة",
    grades: "الصف العاشر / الحادي عشر",
    author: "الأستاذ وفيق نصار",
    year: "2026–2027",
    status: "available",
    icon: "summary", tone: "teal",
    description: "أوراق تلخيص للمراجعة: تلخيص الكتاب كاملاً · الصفحات 1–264، مع الملخّص الشامل: مراجعة نهائية لكل الوحدات في جداول.",
    overviewBatches: [
      { id: "intro", label: "المقدمة" },
      { id: "b1", label: "الأساسيات والأعداد وعناوين IP" },
      { id: "b2", label: "الأجهزة والرسائل" },
      { id: "b3", label: "النماذج والبروتوكولات والأمان" },
      { id: "b4", label: "برمجة السويتش و VLAN" },
      { id: "b5", label: "Wi-Fi و IPv6 و DHCP والأمان" },
      { id: "b6", label: "WAN والتوجيه و ACL" },
      { id: "summary", label: "الملخص الشامل" },
      { id: "build", label: "ابنِ الشبكة" },   // the practice module «ابنِ الشبكة» (m37)
      { id: "quick", label: "المراجعة السريعة" },   // the added revision modules (m39 …, SNET2)
    ],
  },
  /**
   * 899371 P2 (docs/enterprise-899371-learning-plan.md §14) — the owner's C# question bank «مجمع أسئلة في أسس علم الحاسوب»
   * (نموذج 899371), for the eleventh grade, 2026–2027 (owner, 2026-11-09). An independent course generated from the owner's Word
   * source (scripts/convert-899371.mjs). Its six sections are the book's own chapter groups; a section whose chapters are not
   * converted yet is shown as «قريبًا».
   */
  {
    id: "899371",
    title: "أسس علم الحاسوب",
    productTitle: "مجمع أسئلة 899371 — أسس علم الحاسوب",
    subject: "علم الحاسوب",
    grades: "الصف الحادي عشر",
    author: "الأستاذ وفيق نصار",
    year: "2026–2027",
    status: "available",
    icon: "code", tone: "violet",
    description: "رفيقك العملي في أسس علم الحاسوب بلغة C#: تلخيصات قصيرة وتمارين منتقاة من الفكرة إلى التطبيق، مع وظائف بيتية ووظائف برمجة لكل فصل.",
    overviewBatches: [
      { id: "intro", label: "المقدمة" },
      { id: "b1", label: "الأساسيات: الطباعة والمتغيرات والعوامل و Math" },
      { id: "b2", label: "الشرط والتكرار" },
      { id: "b3", label: "العمليات والنصوص" },
      { id: "b4", label: "المصفوفات" },
      { id: "b5", label: "الكائنات" },
    ],
  },
  /**
   * AUTO-A2 (docs/enterprise-automata-course-a2.md) — «الوحدة الخامسة: الأتمتة» (899271): the computational models of the CS
   * curriculum (automata, languages, push-down automata, Turing machines), translated to Arabic from the slides of the teacher-training
   * course «מודלים חישוביים», with the simulator on every machine. Generated by scripts/build-automata-course.mjs; its sections are
   * the manifest's batches (pinned equal by course899271.test.ts).
   */
  {
    id: "899271",
    title: "الأتمتة",
    productTitle: "الوحدة الخامسة — الأتمتة",
    subject: "علم الحاسوب",
    grades: "الصف الحادي عشر / الثاني عشر",
    author: "الأستاذ وفيق نصار",
    year: "2026–2027",
    status: "available",
    icon: "automata", tone: "orange",
    description: "النماذج الحسابية خطوة بخطوة: اللغات، الأوتومات المنتهي الحتمي وغير الحتمي، أوتومات المكدّس وآلة تورنغ — مع محاكٍ تفاعلي لكل آلة، أمثلة محلولة، وتدريبات من نمط البجروت.",
    overviewBatches: [
      // BEGIN 899271 (generated by scripts/build-automata-course.mjs — do not edit by hand)
      { id: "intro", label: "الكلمات واللغات" },
      { id: "b1", label: "الأوتومات المنتهي الحتمي" },
      { id: "b2", label: "غير الحتمي واللغات المنتظمة" },
      { id: "b3", label: "أوتومات المكدّس" },
      { id: "b4", label: "آلة تورنغ" },
      { id: "summary", label: "مراجعة وأسئلة بجروت" },
      // END 899271
    ],
  },
  /**
   * DS-A2 (docs/enterprise-data-structures-course.md) — «الوحدة الرابعة: مبنى المعطيات» (899271d): recursion, efficiency, chains of
   * cells, the stack, the queue and binary trees in C#, from the book «مقدّمة في مباني المعلومات بلغة C#», with a step-by-step trace of
   * the programs, an interactive lab for every structure and SVG drawings. An independent course (its own id; the model number
   * 899271 stays visible and `899271d-…` ids never collide with `899271-…`). Generated by scripts/build-ds-course.mjs; its sections
   * are the manifest's batches (pinned equal by course899271d.test.ts).
   */
  {
    id: "899271d",
    title: "مبنى المعطيات",
    productTitle: "الوحدة الرابعة — مبنى المعطيات",
    subject: "علم الحاسوب",
    grades: "الصف الحادي عشر / الثاني عشر",
    year: "2026–2027",
    status: "available",
    icon: "tree", tone: "green",
    description: "مباني المعطيات بلغة C# خطوة بخطوة: التراجعية، النجاعة، سلاسل الخلايا، الراصّة، الدور والأشجار الثنائية — مع تتبّع للبرامج، مختبر تفاعلي لكل مبنى، رسوم توضيحية، وأسئلة تتبّع وكتابة.",
    overviewBatches: [
      // BEGIN 899271d (generated by scripts/build-ds-course.mjs — do not edit by hand)
      { id: "intro", label: "المقدّمة" },
      { id: "b1", label: "التراجعية والنجاعة" },
      { id: "b2", label: "سلاسل الخلايا المترابطة" },
      { id: "b3", label: "الراصّة والدور" },
      { id: "b4", label: "الأشجار الثنائية" },
      { id: "summary", label: "مراجعة شاملة" },
      // END 899271d
    ],
  },
  /**
   * HW-A2 (docs/enterprise-791283-course.md) — «أنظمة محوسبة» (791283): computer components, the PC's parts, lab safety and the
   * operating system, from the teacher's book, in simple language, with 3D models of the parts (interactive-diagram / hw-part-3d) and
   * ten questions from past Bagrut exams (model 791282) at the end of every unit. Generated by scripts/build-hw-course.mjs; its
   * sections are the manifest's batches (pinned equal by course791283.test.ts).
   */
  {
    id: "791283",
    title: "أنظمة محوسبة",
    productTitle: "أنظمة محوسبة — مكونات الحاسوب ونظام التشغيل",
    subject: "أنظمة محوسبة",
    grades: "الصف العاشر / الحادي عشر",
    author: "الأستاذ وفيق نصار",
    year: "2026–2027",
    status: "available",
    icon: "hardware", tone: "amber",
    description: "مكونات الحاسوب بلغة سهلة: الأجزاء المادية والبرمجية، اللوحة الأم والبطاقات، التبريد، الأمان في المختبر ونظام التشغيل — مع نماذج ثلاثية الأبعاد للقطع تُدار باليد، وعشرة أسئلة بجروت في نهاية كل فصل.",
    overviewBatches: [
      // BEGIN 791283 (generated by scripts/build-hw-course.mjs — do not edit by hand)
      { id: "b1", label: "مقدمة في مكونات الحاسوب" },
      { id: "b2", label: "مكونات الحاسوب الشخصي" },
      { id: "b3", label: "الأمن والأمان في المختبر" },
      { id: "b4", label: "نظام التشغيل" },
      // END 791283
    ],
  },
  /**
   * WL (docs/enterprise-883589-web-languages-plan.md) — «883589W»: the languages of project 883589's web site — SQL, XML, HTML and
   * CSS — at a beginner's level, written for the project on the owner's request (no source book). Its main chapters are the manifest's
   * batches and its sub-chapters the units; every sub-chapter has editors in which the learner writes code and sees the result at
   * once (simulation / sql-editor | xml-editor | web-editor). Generated by scripts/build-web-course.mjs.
   */
  {
    id: "883589w",
    title: "883589W — لغات الويب وقواعد البيانات",
    productTitle: "883589W — لغات الويب وقواعد البيانات: SQL و XML و HTML و CSS",
    subject: "مشروع 883589",
    grades: "الصف الحادي عشر / الثاني عشر",
    author: "الأستاذ وفيق نصار",
    year: "2026–2027",
    status: "available",
    icon: "web", tone: "rose",
    description: "أساسيات اللغات التي تبني بها موقع مشروع 883589: SQL لقاعدة البيانات، XML لنقل المعطيات، HTML لبناء الصفحة و CSS لتنسيقها — بشرح بسيط ومحرّرات تكتب فيها الكود وترى النتيجة فورًا.",
    overviewBatches: [
      // BEGIN 883589w (generated by scripts/build-web-course.mjs — do not edit by hand)
      { id: "intro", label: "المقدّمة" },
      { id: "b1", label: "الفصل 1 · SQL — قواعد البيانات" },
      { id: "b2", label: "الفصل 2 · XML" },
      { id: "b3", label: "الفصل 3 · HTML" },
      { id: "b4", label: "الفصل 4 · CSS" },
      { id: "summary", label: "الفصل 5 · من الجدول إلى الصفحة" },
      { id: "b5", label: "الفصل 6 · التحقق من صحة المعطيات" },
      // END 883589w
    ],
  },
  /**
   * BGB1 (docs/enterprise-bagrut-exam-books.md) — «791381 حلول امتحانات بجروت»: the Bagrut exams of نموذج 791381 to practise on, one
   * module per exam and one page per question; every answer shows green or red at once with the right answer and its worked solution.
   * Generated by scripts/build-bagrut-course.mjs.
   */
  {
    id: "791381b",
    title: "791381 حلول امتحانات بجروت",
    productTitle: "حلول امتحانات بجروت 791381 — أنظمة حوسبة (شبكات الاتصال)",
    subject: "أنظمة محوسبة",
    grades: "الصف الحادي عشر / الثاني عشر",
    author: "الأستاذ وفيق نصار",
    year: "2026–2027",
    status: "available",
    icon: "exam", badgeIcon: "network", tone: "indigo",
    description: "امتحانات البجروت في نموذج 791381 للتدريب: كل امتحان في وحدة وكل سؤال في صفحة. أجب فتظهر إجابتك بالأخضر أو بالأحمر فورًا، ومعها الإجابة الصحيحة والحل خطوة بخطوة.",
    overviewBatches: [
      // BEGIN 791381b (generated by scripts/build-bagrut-course.mjs — do not edit by hand)
      { id: "b1", label: "المبنى الجديد: قسم إلزامي وسؤال تخصّص (2024–2026)" },
      { id: "b2", label: "ثلاثة فصول مع اختيار الأسئلة (2022–2023)" },
      { id: "b3", label: "المبنى القديم: سبعة أسئلة ببنود (2019–2021)" },
      { id: "b4", label: "امتحانات تدريبيّة من مخزن الأسئلة: أنواع أسئلة متنوّعة" },
      { id: "b5", label: "تدريب حسب النمط — من إعداد الكتاب، ليس من امتحان بجروت" },
      // END 791381b
    ],
  },
  /**
   * BGB-C1 (docs/enterprise-bagrut-exam-books.md §10) — «899371 حلول امتحانات بجروت»: the Bagrut exams of نموذج 899371 (علم الحاسوب، C#)
   * to practise on, one module per exam and one page per question: the checks (output, a value, a choice) show green or red at once
   * with the right answer and its solution, and every question ends with a worked program to try in the book's C# editor.
   * Generated by scripts/build-bagrut-course.mjs.
   */
  {
    id: "899371b",
    title: "899371 حلول امتحانات بجروت",
    productTitle: "حلول امتحانات بجروت 899371 — علم الحاسوب (C#)",
    subject: "علم الحاسوب",
    grades: "الصف الحادي عشر / الثاني عشر",
    author: "الأستاذ وفيق نصار",
    year: "2026–2027",
    status: "available",
    icon: "exam", badgeIcon: "code", tone: "purple",
    description: "امتحانات البجروت في نموذج 899371 للتدريب بلغة C#: كل امتحان في وحدة وكل سؤال في صفحة. أجب عن أسئلة الفحص فتظهر إجابتك بالأخضر أو بالأحمر فورًا مع الحل، ثم جرّب برنامج الحل الكامل في محرّر C#.",
    overviewBatches: [
      // BEGIN 899371b (generated by scripts/build-bagrut-course.mjs — do not edit by hand)
      { id: "b1", label: "امتحانات البجروت الرسمية" },
      { id: "b2", label: "امتحانات تجريبية ونموذج امتحان (مترجمة إلى العربية)" },
      { id: "b3", label: "أسئلة تدريب إضافية — ليست امتحانات بجروت رسمية (مترجمة إلى العربية)" },
      // END 899371b
    ],
  },
  /**
   * BGB-A1 (docs/enterprise-bagrut-exam-book-899271b.md) — «899271 حلول امتحانات بجروت»: the Bagrut exams of نموذج 899271 to practise on,
   * the track «موديلات حسابية» (الأتمتة) only, one module per exam and one page per question; every answer shows green or red at once
   * with the right answer and its worked solution, and a machine the learner builds is judged by the server, which then shows the right
   * machine. Generated by scripts/build-bagrut-course.mjs.
   */
  {
    id: "899271b",
    title: "899271 حلول امتحانات بجروت الموديلات الحسابية",
    productTitle: "حلول امتحانات بجروت 899271 — علم الحاسوب (الأتمتة)",
    subject: "علم الحاسوب",
    grades: "الصف الحادي عشر / الثاني عشر",
    author: "الأستاذ وفيق نصار",
    year: "2026–2027",
    status: "available",
    icon: "exam", badgeIcon: "automata", tone: "crimson",
    description: "أسئلة مسار «موديلات حسابية» (الأتمتة) من امتحانات البجروت في نموذج 899271 للتدريب: كل امتحان في وحدة وكل سؤال في صفحة. أجب أو ابنِ الآلة، فتظهر إجابتك بالأخضر أو بالأحمر فورًا، ومعها الإجابة الصحيحة والحل.",
    overviewBatches: [
      // BEGIN 899271b (generated by scripts/build-bagrut-course.mjs — do not edit by hand)
      { id: "b1", label: "امتحانات بجروت رسميّة (2024–2026)" },
      { id: "b2", label: "امتحانات تجريبية (ليست بجروت رسميّة، مترجمة من العبريّة)" },
      // END 899271b
    ],
  },
  /**
   * BGB-D1 (docs/enterprise-bagrut-exam-book-9899271.md) — «9899271 امتحانات بجروت مبنى المعطيات»: the FIRST chapter of the Bagrut
   * exams of نموذج 899271 (مبنى المعطيات: الدَّوْر، الراصّة، سلسلة الحلقات، الشجرة الثنائية، التراجعيّة والنجاعة), one module per exam and
   * one page per question: the checks show green or red at once with the right answer and its solution, and every question ends with a
   * worked C# program that runs in the book's C# editor with the classes of «مبنى المعطيات» (Node<T>, Stack<T>, Queue<T>, BinNode<T>).
   * The course id is the owner's own (2026-12-14). Generated by scripts/build-bagrut-course.mjs.
   */
  {
    id: "9899271",
    // BK1 (owner 2026-12-14): the card reads «كتاب 899271» — the exam's own number; the id stays 9899271 (stored progress keys on it)
    code: "899271",
    title: "899271 حلول امتحانات بجروت مبنى المعطيات",
    productTitle: "حلول امتحانات بجروت 899271 — مبنى المعطيات (C#)",
    subject: "علم الحاسوب",
    grades: "الصف الحادي عشر / الثاني عشر",
    author: "الأستاذ وفيق نصار",
    year: "2026–2027",
    status: "available",
    icon: "exam", badgeIcon: "tree", tone: "emerald",
    description: "أسئلة الفصل الأوّل (مبنى المعطيات) من امتحانات البجروت في نموذج 899271 للتدريب بلغة C#: كل امتحان في وحدة وكل سؤال في صفحة. أجب عن أسئلة الفحص فتظهر إجابتك بالأخضر أو بالأحمر فورًا مع الحل، ثم جرّب برنامج الحل الكامل في محرّر C# مع فئات الكتاب (الدَّوْر، الراصّة، الحلقة، الشجرة).",
    overviewBatches: [
      // BEGIN 9899271 (generated by scripts/build-bagrut-course.mjs — do not edit by hand)
      { id: "b1", label: "امتحانات بجروت رسميّة (2024–2026)" },
      { id: "b2", label: "امتحانات تجريبية (ليست بجروت رسميّة، مترجمة من العبريّة)" },
      // END 9899271
    ],
  },
];

/** Find a course by its canonical id (used by the page when an overview is opened). */
export function findLearningCourse(id: string | null | undefined): LearningCourse | undefined {
  if (!id) return undefined;
  return LEARNING_COURSES.find(c => c.id === id);
}
