// SERVER-AUTHORITATIVE registry of the learning materials a teacher may publish to a class.
//
// This is the ONLY list the API trusts for course/module ids arriving from the browser (the React catalog is a
// convenience, never an authority). It contains exactly the PRODUCTION-APPROVED, fully converted modules of each
// book — never skeleton-only modules (791381: since Batch 10 every module of the book's manifest has a body, so
// every one of them is listed; a future skeleton would be absent here and could neither be published nor become
// student-visible).
//
// ORDER is the explicit content order of the book (module `order` in the frontend manifest), NEVER a lexical
// sort of ids: m07 («عناوين IP») is the book's Unit 3 and reads after m02 even though its id is not m03; m08–m10
// are Units 4–6 (orders 4–6), m11–m12 are Units 7–8 (orders 7–8), m13 is the Batch-3 section «نماذج الاتصال»
// (order 9), m14–m16 are the Batch-4 sections (orders 10–12), m17–m18 are the Batch-5 sections (orders 13–14) and
// m03 — the historical skeleton id completed in place by Batch 6 — is the switch CLI / VLAN section (order 15), m19 is
// the Batch-7 VTP section (order 16) and m04 — the historical skeleton id completed in place by Batch 7 — is the
// Trunk / Router on a Stick section (order 17); m20–m22 are the Batch-8 sections Wi-Fi, IPv6 والمنافذ and DHCP
// (orders 18–20), m23–m24 are the Batch-9 sections Port Security and حماية أجهزة Cisco (orders 21–22) and m05 — the
// historical skeleton id completed in place by Batch 9 — is the command reference (order 23); m25–m27 are the Batch-10
// sections مراجعة الأوامر, WAN and بروتوكولات التوجيه (orders 24–26) and m06 — the historical skeleton id completed in
// place by Batch 10 — is the ACL section (order 27); m28 is the final summary «الملخّص الشامل» (order 28), the last module.
//
// FUTURE CONTENT ONBOARDING RULE: when a new unit is converted and approved, the developer appends its module
// here (id, title, order). That alone makes it PUBLISHABLE (the teacher sees it as «مخفي عن الطلاب»); it is
// NEVER appended to any class's visibleModuleIds automatically — the teacher publishes it explicitly.
// DEPLOYMENT ≠ PUBLICATION.
//
// No page bodies, lesson bodies, answer keys or PDF text live here: identity + title + order only.

const COURSES = [
  {
    courseId: "791381",
    title: "شبكات الاتصال",
    subject: "أنظمة محوسبة",
    modules: [
      { moduleId: "791381-m01", title: "أساسيات الشبكات", order: 1 },
      { moduleId: "791381-m02", title: "الأعداد والموازين", order: 2 },
      { moduleId: "791381-m07", title: "عناوين IP", order: 3 },
      // Units 4–6 phase: publishable (the teacher sees them as «مخفي عن الطلاب»); NEVER auto-published to any class.
      { moduleId: "791381-m08", title: "Class و Subnet و CIDR", order: 4 },
      { moduleId: "791381-m09", title: "أجهزة الشبكات", order: 5 },
      { moduleId: "791381-m10", title: "أنواع شبكات الاتصال", order: 6 },
      // Units 7–8 phase: publishable (the teacher sees them as «مخفي عن الطلاب»); NEVER auto-published to any class.
      { moduleId: "791381-m11", title: "الكوابل وعنوان MAC", order: 7 },
      { moduleId: "791381-m12", title: "أنواع الرسائل", order: 8 },
      // Batch 3 phase: publishable (the teacher sees it as «مخفي عن الطلاب»); NEVER auto-published to any class.
      { moduleId: "791381-m13", title: "نماذج الاتصال: OSI و TCP/IP", order: 9 },
      // Batch 4 phase: publishable (the teacher sees them as «مخفي عن الطلاب»); NEVER auto-published to any class.
      { moduleId: "791381-m14", title: "البروتوكولات", order: 10 },
      { moduleId: "791381-m15", title: "أوامر فحص الشبكة", order: 11 },
      { moduleId: "791381-m16", title: "المجالات والمفاهيم", order: 12 },
      // Batch 5 phase: publishable (the teacher sees them as «مخفي عن الطلاب»); NEVER auto-published to any class.
      { moduleId: "791381-m17", title: "أمان الشبكات", order: 13 },
      { moduleId: "791381-m18", title: "تجزئة البيانات", order: 14 },
      // Batch 6 phase: the historical m03 id completed in place; publishable (the teacher sees it as «مخفي عن الطلاب»);
      // NEVER auto-published to any class.
      { moduleId: "791381-m03", title: "برمجة السويتش CLI و VLAN", order: 15 },
      // Batch 7 phase: the VTP section (new id m19) and the historical m04 id completed in place; publishable (the
      // teacher sees them as «مخفي عن الطلاب»); NEVER auto-published to any class.
      { moduleId: "791381-m19", title: "إدارة VLAN: VTP", order: 16 },
      { moduleId: "791381-m04", title: "Trunk و Router on a Stick", order: 17 },
      // Batch 8 phase: the fifth-batch sections Wi-Fi (m20), IPv6 والمنافذ (m21) and DHCP (m22) — new stable ids;
      // publishable (the teacher sees them as «مخفي عن الطلاب»); NEVER auto-published to any class.
      { moduleId: "791381-m20", title: "Wi-Fi والشبكات اللاسلكية", order: 18 },
      { moduleId: "791381-m21", title: "IPv6 والمنافذ", order: 19 },
      { moduleId: "791381-m22", title: "بروتوكول DHCP", order: 20 },
      // Batch 9 phase: Port Security (m23), حماية أجهزة Cisco (m24) — new stable ids — and the historical m05 id
      // («مرجع أوامر Cisco») completed in place; publishable (the teacher sees them as «مخفي عن الطلاب»); NEVER
      // auto-published to any class.
      { moduleId: "791381-m23", title: "Port Security", order: 21 },
      { moduleId: "791381-m24", title: "حماية أجهزة Cisco", order: 22 },
      { moduleId: "791381-m05", title: "مرجع أوامر Cisco", order: 23 },
      // Batch 10 phase: مراجعة الأوامر (m25), الشبكة الواسعة WAN (m26), بروتوكولات التوجيه (m27) — new stable ids — and
      // the historical m06 id («قوائم التحكم ACL») completed in place; publishable (the teacher sees them as
      // «مخفي عن الطلاب»); NEVER auto-published to any class.
      { moduleId: "791381-m25", title: "مراجعة الأوامر", order: 24 },
      { moduleId: "791381-m26", title: "الشبكة الواسعة WAN", order: 25 },
      { moduleId: "791381-m27", title: "بروتوكولات التوجيه", order: 26 },
      { moduleId: "791381-m06", title: "قوائم التحكم ACL", order: 27 },
      // Final summary phase: the book's closing reference «الملخّص الشامل» (PDF 230–263) — new stable id m28, the LAST
      // module; publishable (the teacher sees it as «مخفي عن الطلاب»); NEVER auto-published to any class.
      { moduleId: "791381-m28", title: "الملخّص الشامل", order: 28 },
      // «ابنِ الشبكة»: a practice module (seven build-the-network exercises judged on the server) — new stable id m29, after the final
      // summary; publishable (the teacher sees it as «مخفي عن الطلاب»); NEVER auto-published to any class.
      { moduleId: "791381-m29", title: "ابنِ الشبكة", order: 29 },
      // «ابنِ الشبكة: التوجيه والأمان»: a practice module (eight lab-mode build exercises — WAN, routing, ACL, NAT, IPv6 — judged on the
      // server with the network lab's own replay, owner decision 2026-11-26); publishable, NEVER auto-published to any class.
      { moduleId: "791381-m30", title: "ابنِ الشبكة: التوجيه والأمان", order: 30 }
    ]
  },
  // The summary booklet «أوراق تلخيص للمراجعة» (نموذج 791381) — an independent second course: module mNN is the booklet's
  // section NN (m00 = its cover / introduction), in the booklet's own order. Publishable (the teacher sees each as «مخفي عن
  // الطلاب»); NEVER auto-published to any class.
  {
    courseId: "791381s",
    title: "أوراق تلخيص شبكات الاتصال",
    subject: "أنظمة محوسبة",
    modules: [
      { moduleId: "791381s-m00", title: "أوراق تلخيص للمراجعة", order: 0 },
      { moduleId: "791381s-m01", title: "أساسيات الشبكات", order: 1 },
      { moduleId: "791381s-m02", title: "الأعداد والتحويل بينها", order: 2 },
      { moduleId: "791381s-m03", title: "عناوين IP", order: 3 },
      { moduleId: "791381s-m04", title: "الفئات وقناع الشبكة و CIDR", order: 4 },
      { moduleId: "791381s-m05", title: "أجهزة الشبكات", order: 5 },
      { moduleId: "791381s-m06", title: "أنواع شبكات الاتصال (أشكال التوصيل)", order: 6 },
      { moduleId: "791381s-m07", title: "الكوابل وعنوان MAC", order: 7 },
      { moduleId: "791381s-m08", title: "أنواع الرسائل", order: 8 },
      { moduleId: "791381s-m09", title: "نموذج OSI ونموذج TCP/IP", order: 9 },
      { moduleId: "791381s-m10", title: "البروتوكولات", order: 10 },
      { moduleId: "791381s-m11", title: "أوامر فحص الشبكة", order: 11 },
      { moduleId: "791381s-m12", title: "المجالات والمفاهيم", order: 12 },
      { moduleId: "791381s-m13", title: "أمان الشبكات", order: 13 },
      { moduleId: "791381s-m14", title: "تجزئة البيانات والمصافحة الثلاثية", order: 14 },
      { moduleId: "791381s-m15", title: "برمجة السويتش من CLI", order: 15 },
      { moduleId: "791381s-m16", title: "الشبكات الافتراضية VLAN", order: 16 },
      { moduleId: "791381s-m17", title: "Native و Tagged و Untagged", order: 17 },
      { moduleId: "791381s-m18", title: "إدارة VLAN مركزيًا: VTP", order: 18 },
      { moduleId: "791381s-m19", title: "Trunk و Router on a Stick", order: 19 },
      { moduleId: "791381s-m20", title: "المنطقة العازلة DMZ والشبكات اللاسلكية", order: 20 },
      { moduleId: "791381s-m21", title: "IPv6 والمنافذ Ports", order: 21 },
      { moduleId: "791381s-m22", title: "بروتوكول DHCP", order: 22 },
      { moduleId: "791381s-m23", title: "حماية المنافذ Port Security", order: 23 },
      { moduleId: "791381s-m24", title: "حماية أجهزة Cisco بكلمات المرور", order: 24 },
      { moduleId: "791381s-m25", title: "مرجع أوامر Cisco", order: 25 },
      { moduleId: "791381s-m26", title: "الشبكة الواسعة WAN", order: 26 },
      { moduleId: "791381s-m27", title: "مفاهيم التوجيه Routing", order: 27 },
      { moduleId: "791381s-m28", title: "بروتوكول OSPF", order: 28 },
      { moduleId: "791381s-m29", title: "بروتوكول EIGRP وجدول التوجيه", order: 29 },
      { moduleId: "791381s-m30", title: "قوائم التحكم بالوصول ACL", order: 30 },
      { moduleId: "791381s-m31", title: "الأساسيات", order: 31 },
      { moduleId: "791381s-m32", title: "النماذج والبروتوكولات", order: 32 },
      { moduleId: "791381s-m33", title: "العنونة والتجزئة", order: 33 },
      { moduleId: "791381s-m34", title: "التبديل و VLANs", order: 34 },
      { moduleId: "791381s-m35", title: "التوجيه والأمان", order: 35 },
      { moduleId: "791381s-m36", title: "الخدمات والأوامر", order: 36 },
      // «ابنِ الشبكة»: a practice module (seven build-the-network exercises judged on the server, owner decision 2026-11-26) — not a
      // section of the printed booklet; publishable, NEVER auto-published to any class.
      { moduleId: "791381s-m37", title: "ابنِ الشبكة", order: 37 },
      // «ابنِ الشبكة: التوجيه والأمان»: a practice module (seven lab-mode build exercises judged on the server, owner request 2026-11-26)
      // — not a section of the printed booklet; publishable, NEVER auto-published to any class.
      { moduleId: "791381s-m38", title: "ابنِ الشبكة: التوجيه والأمان", order: 38 },
      // added revision material (SNET2, docs/enterprise-snet2-quick-revision.md), not a section of the printed booklet; publishable, NEVER auto-published to any class.
      { moduleId: "791381s-m39", title: "المراجعة السريعة", order: 39 },
      // added revision material (SNET3, docs/enterprise-snet3-cisco-reference.md), not a section of the printed booklet; publishable, NEVER auto-published to any class.
      { moduleId: "791381s-m40", title: "مرجع أوامر Cisco", order: 40 },
      // added revision material (SNET4, docs/enterprise-snet4-active-recall.md), not a section of the printed booklet; publishable, NEVER auto-published to any class.
      { moduleId: "791381s-m41", title: "تدرّب واسترجع", order: 41 },
      // added revision material (SNET5, docs/enterprise-snet5-exam-preparation.md), not a section of the printed booklet; publishable, NEVER auto-published to any class.
      { moduleId: "791381s-m42", title: "الاستعداد للامتحان", order: 42 }
    ]
  },
  // 899371 P2 — «أسس علم الحاسوب» (مجمع أسئلة نموذج 899371, C#): module mNN = chapter NN of the book (m00 = its opening), generated
  // from the owner's Word source. Publishable (the teacher sees each as «مخفي عن الطلاب»); NEVER auto-published to any class.
  {
    courseId: "899371",
    title: "أسس علم الحاسوب",
    subject: "علم الحاسوب",
    modules: [
      { moduleId: "899371-m00", title: "افتتاحية", order: 0 },
      { moduleId: "899371-m01", title: "الطباعة والمتغيرات", order: 1 },
      { moduleId: "899371-m02", title: "العوامل والتعابير المنطقية", order: 2 },
      { moduleId: "899371-m03", title: "المكتبة الرياضية", order: 3 },
      { moduleId: "899371-m04", title: "جملة الشرط", order: 4 },
      { moduleId: "899371-m05", title: "جملة التكرار for", order: 5 },
      { moduleId: "899371-m06", title: "جملة التكرار while", order: 6 },
      { moduleId: "899371-m07", title: "العمليات", order: 7 },
      { moduleId: "899371-m08", title: "النصوص", order: 8 },
      { moduleId: "899371-m09", title: "المصفوفات", order: 9 },
      { moduleId: "899371-m10", title: "مصفوفة ثنائية الابعاد", order: 10 },
      { moduleId: "899371-m11", title: "الكائنات", order: 11 },
      { moduleId: "899371-m12", title: "الكلمة الختامية", order: 12 }
    ]
  },
  // AUTO-A2 — «الوحدة الخامسة: الأتمتة» (899271), translated from the slides of the teacher-training course «מודלים חישוביים».
  // Publishable (the teacher sees each unit as «مخفي عن الطلاب»); NEVER auto-published to any class.
  // BEGIN 899271 (generated by scripts/build-automata-course.mjs — do not edit by hand)
  {
    courseId: "899271",
    title: "الأتمتة",
    subject: "علم الحاسوب",
    modules: [
      { moduleId: "899271-m01", title: "الكلمات واللغات", order: 1 },
      { moduleId: "899271-m02", title: "الأوتومات المنتهي الحتمي", order: 2 },
      { moduleId: "899271-m03", title: "بناء أوتومات منتهٍ حتمي كامل", order: 3 },
      { moduleId: "899271-m04", title: "اتحاد اللغات المنتظمة وتقاطعها", order: 4 },
      { moduleId: "899271-m05", title: "الأوتومات المنتهي غير الحتمي", order: 5 },
      { moduleId: "899271-m06", title: "اللغات غير المنتظمة", order: 6 },
      { moduleId: "899271-m07", title: "العمليات على اللغات وخصائص الانغلاق", order: 7 },
      { moduleId: "899271-m08", title: "أوتومات المكدّس", order: 8 },
      { moduleId: "899271-m09", title: "اللغات الخالية من السياق وخصائص انغلاقها", order: 9 },
      { moduleId: "899271-m10", title: "آلة تورنغ", order: 10 },
      { moduleId: "899271-m11", title: "مراجعة وأسئلة بجروت", order: 11 }
    ]
  },
  // END 899271
  // DS-A2 — «الوحدة الرابعة: مبنى المعطيات» (899271d), from the book «مقدّمة في مباني المعلومات بلغة C#».
  // Publishable (the teacher sees each unit as «مخفي عن الطلاب»); NEVER auto-published to any class.
  // BEGIN 899271d (generated by scripts/build-ds-course.mjs — do not edit by hand)
  {
    courseId: "899271d",
    title: "مبنى المعطيات",
    subject: "علم الحاسوب",
    modules: [
      { moduleId: "899271d-m00", title: "المقدّمة: ما مبنى المعطيات؟", order: 1 },
      { moduleId: "899271d-m01", title: "العمليات التراجعية", order: 2 },
      { moduleId: "899271d-m02", title: "تحليل نجاعة الألغوريثمات", order: 3 },
      { moduleId: "899271d-m03", title: "سلاسل الخلايا المترابطة (Node)", order: 4 },
      { moduleId: "899271d-m04", title: "الراصّة (Stack)", order: 5 },
      { moduleId: "899271d-m05", title: "الدور (Queue)", order: 6 },
      { moduleId: "899271d-m06", title: "الأشجار الثنائية (BinNode)", order: 7 },
      { moduleId: "899271d-m07", title: "شجرة البحث الثنائية", order: 8 },
      { moduleId: "899271d-m08", title: "مراجعة شاملة: المباني تعمل معًا", order: 9 }
    ]
  },
  // END 899271d
  // HW-A2 — «أنظمة محوسبة» (791283), from the teacher's book (computer components, lab safety, the operating system).
  // Publishable (the teacher sees each unit as «مخفي عن الطلاب»); NEVER auto-published to any class.
  // BEGIN 791283 (generated by scripts/build-hw-course.mjs — do not edit by hand)
  {
    courseId: "791283",
    title: "أنظمة محوسبة",
    subject: "أنظمة محوسبة",
    modules: [
      { moduleId: "791283-m01", title: "مقدمة في مكونات الحاسوب", order: 1 },
      { moduleId: "791283-m02", title: "مكونات الحاسوب الشخصي", order: 2 },
      { moduleId: "791283-m03", title: "الأمن والأمان في المختبر", order: 3 },
      { moduleId: "791283-m04", title: "نظام التشغيل", order: 4 }
    ]
  },
  // END 791283
  // WL — «883589W — لغات الويب وقواعد البيانات»: SQL, XML, HTML and CSS for project 883589, written for the project on the owner's
  // request, with the three learning editors. Publishable; never auto-published to any class.
  // BEGIN 883589w (generated by scripts/build-web-course.mjs — do not edit by hand)
  {
    courseId: "883589w",
    title: "883589W — لغات الويب وقواعد البيانات",
    subject: "مشروع 883589",
    modules: [
      { moduleId: "883589w-m01", title: "كيف يعمل موقع المشروع؟", order: 1 },
      { moduleId: "883589w-m02", title: "1.1 الجداول وقاعدة البيانات", order: 2 },
      { moduleId: "883589w-m03", title: "1.2 الاستعلام SELECT", order: 3 },
      { moduleId: "883589w-m04", title: "1.3 الشرط WHERE", order: 4 },
      { moduleId: "883589w-m05", title: "1.4 الحساب والتجميع", order: 5 },
      { moduleId: "883589w-m06", title: "1.5 ربط الجداول JOIN", order: 6 },
      { moduleId: "883589w-m07", title: "1.6 تغيير المعطيات", order: 7 },
      { moduleId: "883589w-m08", title: "1.7 بناء الجداول CREATE TABLE", order: 8 },
      { moduleId: "883589w-m09", title: "1.8 البارامتر والأمان", order: 9 },
      { moduleId: "883589w-m10", title: "2.1 ما هو XML؟", order: 10 },
      { moduleId: "883589w-m11", title: "2.2 قواعد الكتابة الصحيحة", order: 11 },
      { moduleId: "883589w-m12", title: "2.3 XML للمعطيات", order: 12 },
      { moduleId: "883589w-m13", title: "3.1 أول صفحة HTML", order: 13 },
      { moduleId: "883589w-m14", title: "3.2 النصوص والقوائم والروابط والصور", order: 14 },
      { moduleId: "883589w-m15", title: "3.3 الجداول", order: 15 },
      { moduleId: "883589w-m16", title: "3.4 النماذج", order: 16 },
      { moduleId: "883589w-m17", title: "3.5 مبنى الصفحة", order: 17 },
      { moduleId: "883589w-m18", title: "4.1 أساسيات CSS", order: 18 },
      { moduleId: "883589w-m19", title: "4.2 الألوان والخطوط", order: 19 },
      { moduleId: "883589w-m20", title: "4.3 نموذج الصندوق", order: 20 },
      { moduleId: "883589w-m21", title: "4.4 ترتيب العناصر بـ Flexbox", order: 21 },
      { moduleId: "883589w-m22", title: "4.5 صفحة تناسب الهاتف", order: 22 },
      { moduleId: "883589w-m23", title: "5.1 مشروع مصغّر: من الجدول إلى الصفحة", order: 23 },
      { moduleId: "883589w-m24", title: "6.1 التحقق من صحة المعطيات", order: 24 }
    ]
  },
  // END 883589w
  // BGB1 — «791381 حلول امتحانات بجروت»: the Bagrut exams of نموذج 791381, one module per exam, every answer with its solution (reveal
  // mode, the key on the server). Publishable; never auto-published to any class.
  // BEGIN 791381b (generated by scripts/build-bagrut-course.mjs — do not edit by hand)
  {
    courseId: "791381b",
    title: "791381 حلول امتحانات بجروت",
    subject: "أنظمة محوسبة",
    modules: [
      { moduleId: "791381b-m03", title: "بجروت صيف 2026", order: 1 },
      { moduleId: "791381b-m02", title: "بجروت صيف 2025", order: 2 },
      { moduleId: "791381b-m01", title: "بجروت صيف 2024", order: 3 },
      { moduleId: "791381b-m04", title: "بجروت صيف 2023", order: 4 },
      { moduleId: "791381b-m05", title: "بجروت صيف موعد خاص 2022", order: 5 },
      { moduleId: "791381b-m06", title: "بجروت صيف 2021", order: 6 },
      { moduleId: "791381b-m07", title: "بجروت صيف 2021 — موعد العاجزين", order: 7 },
      { moduleId: "791381b-m08", title: "بجروت صيف 2020", order: 8 },
      { moduleId: "791381b-m09", title: "بجروت صيف 2019", order: 9 },
      { moduleId: "791381b-m10", title: "امتحان تدريبي 1 — من مخزن الأسئلة", order: 10 },
      { moduleId: "791381b-m11", title: "امتحان تدريبي 2 — من مخزن الأسئلة", order: 11 },
      { moduleId: "791381b-m12", title: "تدريب حسب النمط — من إعداد الكتاب", order: 12 }
    ]
  },
  // END 791381b
  // BGB-C1 — «899371 حلول امتحانات بجروت»: the Bagrut exams of نموذج 899371 (C#), one module per exam, every check with its solution
  // (reveal mode, the key on the server) and a worked program per question. Publishable; never auto-published to any class.
  // BEGIN 899371b (generated by scripts/build-bagrut-course.mjs — do not edit by hand)
  {
    courseId: "899371b",
    title: "899371 حلول امتحانات بجروت",
    subject: "علم الحاسوب",
    modules: [
      { moduleId: "899371b-m04", title: "بجروت صيف 2026 — موعد بديل", order: 1 },
      { moduleId: "899371b-m02", title: "بجروت صيف 2025", order: 2 },
      { moduleId: "899371b-m01", title: "بجروت صيف 2024", order: 3 },
      { moduleId: "899371b-m03", title: "بجروت صيف 2023", order: 4 },
      { moduleId: "899371b-m05", title: "امتحان تجريبي 1 (شباط 2025)", order: 5 },
      { moduleId: "899371b-m06", title: "نموذج امتحان (דוגמה)", order: 6 },
      { moduleId: "899371b-m07", title: "امتحان تجريبي 2", order: 7 },
      { moduleId: "899371b-m08", title: "نموذج تدريب 1: مصفوفات، نصوص وفئات", order: 8 },
      { moduleId: "899371b-m09", title: "نموذج تدريب 2: استقبال، نصوص وفئات", order: 9 },
      { moduleId: "899371b-m10", title: "نموذج تدريب 3: نصوص، مصفوفات وروبوتات", order: 10 }
    ]
  },
  // END 899371b
  // BGB-A1 — «899271 حلول امتحانات بجروت»: the Bagrut exams of نموذج 899271, track «موديلات حسابية» (الأتمتة) only, one module per exam,
  // every answer with its solution (reveal mode, the key on the server). Publishable; never auto-published to any class.
  // BEGIN 899271b (generated by scripts/build-bagrut-course.mjs — do not edit by hand)
  {
    courseId: "899271b",
    title: "899271 حلول امتحانات بجروت الموديلات الحسابية",
    subject: "علم الحاسوب",
    modules: [
      { moduleId: "899271b-m03", title: "بجروت موعد بديل صيف 2026", order: 1 },
      { moduleId: "899271b-m02", title: "بجروت موعد بديل صيف 2025", order: 2 },
      { moduleId: "899271b-m01", title: "بجروت صيف 2024", order: 3 },
      { moduleId: "899271b-m04", title: "امتحان تجريبي 1", order: 4 },
      { moduleId: "899271b-m05", title: "امتحان تجريبي 2", order: 5 },
      { moduleId: "899271b-m06", title: "امتحان تجريبي 3", order: 6 },
      { moduleId: "899271b-m07", title: "امتحان تجريبي 4", order: 7 },
      { moduleId: "899271b-m08", title: "امتحان تجريبي 5", order: 8 },
      { moduleId: "899271b-m09", title: "امتحان تجريبي 6", order: 9 },
      { moduleId: "899271b-m10", title: "امتحان تجريبي 7", order: 10 }
    ]
  },
  // END 899271b
  // BGB-D1 — «9899271 امتحانات بجروت مبنى المعطيات»: chapter 1 (مبنى المعطيات) of the Bagrut exams of 899271
  // BEGIN 9899271 (generated by scripts/build-bagrut-course.mjs — do not edit by hand)
  {
    courseId: "9899271",
    title: "899271 حلول امتحانات بجروت مبنى المعطيات",
    subject: "علم الحاسوب",
    modules: [
      { moduleId: "9899271-m03", title: "بجروت موعد بديل صيف 2026", order: 1 },
      { moduleId: "9899271-m02", title: "بجروت موعد بديل صيف 2025", order: 2 },
      { moduleId: "9899271-m01", title: "بجروت صيف 2024", order: 3 },
      { moduleId: "9899271-m04", title: "امتحان تجريبي 1", order: 4 },
      { moduleId: "9899271-m05", title: "امتحان تجريبي 2", order: 5 },
      { moduleId: "9899271-m06", title: "امتحان تجريبي 3", order: 6 },
      { moduleId: "9899271-m07", title: "امتحان تجريبي 4", order: 7 },
      { moduleId: "9899271-m08", title: "امتحان تجريبي 5", order: 8 },
      { moduleId: "9899271-m09", title: "امتحان تجريبي 6", order: 9 },
      { moduleId: "9899271-m10", title: "امتحان تجريبي 7", order: 10 }
    ]
  },
  // END 9899271
];

const byOrderThenId = (a, b) => a.order - b.order || (a.moduleId < b.moduleId ? -1 : a.moduleId > b.moduleId ? 1 : 0);
const cloneModule = m => ({ moduleId: m.moduleId, title: m.title, order: m.order });
const cloneCourse = c => ({ courseId: c.courseId, title: c.title, subject: c.subject, modules: c.modules.slice().sort(byOrderThenId).map(cloneModule) });
const cleanId = value => String(value || "").trim();

/** Every publishable course with its releasable modules in canonical order. Pure; returns fresh copies. */
function listLearningCourses() {
  return COURSES.map(cloneCourse);
}

/** One course (copy) or null when the id is unknown / empty. Pure. */
function findLearningCourse(courseId) {
  const id = cleanId(courseId);
  const course = id ? COURSES.find(c => c.courseId === id) : null;
  return course ? cloneCourse(course) : null;
}

/** The releasable modules of a course in canonical order ([] for an unknown course). Pure. */
function listLearningModules(courseId) {
  const course = findLearningCourse(courseId);
  return course ? course.modules : [];
}

/** One module (copy) of a course, or null when the course or module is unknown. Pure. */
function findLearningModule(courseId, moduleId) {
  const id = cleanId(moduleId);
  return listLearningModules(courseId).find(m => m.moduleId === id) || null;
}

/**
 * Canonicalize module ids against the registry WITHOUT throwing: trims, drops empties/unknowns/duplicates and
 * returns the survivors in canonical (registry) order — never in the order they arrived. Used for everything
 * that reads STORAGE (a stale or hand-edited id must never surface). [] in → [] out; unknown course → [].
 */
function canonicalizeLearningModuleIds(courseId, moduleIds) {
  const wanted = new Set((Array.isArray(moduleIds) ? moduleIds : []).map(cleanId).filter(Boolean));
  return listLearningModules(courseId).filter(m => wanted.has(m.moduleId)).map(m => m.moduleId);
}

/**
 * Validate ids arriving from a REQUEST: the course must be registered and every non-empty id must be one of its
 * releasable modules, else throws { httpStatus: 400 }. Returns the deduplicated ids in canonical order
 * ([] is valid: the course stays attached with nothing released).
 */
function validateLearningModuleIds(courseId, moduleIds) {
  const course = findLearningCourse(courseId);
  if (!course) { const e = new Error("مادة تعليمية غير مدعومة."); e.httpStatus = 400; throw e; }
  if (moduleIds !== undefined && moduleIds !== null && !Array.isArray(moduleIds)) { const e = new Error("قائمة الفصول غير صالحة."); e.httpStatus = 400; throw e; }
  const known = new Set(course.modules.map(m => m.moduleId));
  for (const raw of (moduleIds || [])) {
    const id = cleanId(raw);
    if (!id) continue;
    if (!known.has(id)) { const e = new Error("فصل غير مدعوم: " + id); e.httpStatus = 400; throw e; }
  }
  return canonicalizeLearningModuleIds(courseId, moduleIds);
}

/**
 * 899371 enrichment P13 (decision D1) — the courses whose BOOK solutions and output tracers stay closed to students until the teacher
 * opens them per module for a class. Only 899371 has them; every other course has nothing to release (a release request is refused).
 */
const SOLUTION_RELEASE_COURSES = Object.freeze(["899371"]);
function courseHasSolutionRelease(courseId) {
  return SOLUTION_RELEASE_COURSES.includes(cleanId(courseId)) && Boolean(findLearningCourse(courseId));
}

module.exports = { listLearningCourses, findLearningCourse, listLearningModules, findLearningModule, canonicalizeLearningModuleIds, validateLearningModuleIds, courseHasSolutionRelease, SOLUTION_RELEASE_COURSES };
