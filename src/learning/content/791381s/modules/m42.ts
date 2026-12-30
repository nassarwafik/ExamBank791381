// Learning Materials — «الاستعداد للامتحان» (course 791381s, module m42): ADDED revision material, not a section of the printed booklet.
// Every page is teacher-enrichment and marked `revision` (docs/enterprise-snet2-quick-revision.md), so it is never a source of the assistant. The page
// source names the booklet pages the topic comes from. The booklet itself (m00–m36) is unchanged.

import type { ContentModule, ContentSource } from "../../types";

const NOTE = "مادة مراجعة مضافة عن موضوع هذه الصفحات من الأوراق (ليست صفحة من الأوراق المطبوعة).";
const src = (from: number, to?: number): ContentSource => ({ kind: "book", sourceId: "791381s", pdfPageStart: from, ...(to ? { pdfPageEnd: to } : {}), sourceNote: NOTE });

const content: ContentModule = {
  id: "791381s-m42",
  title: "الاستعداد للامتحان",
  order: 42,
  lessons: [
    {
      id: "791381s-m42-l01", title: "اختر مسارك", order: 1,
      pages: [
        {
          id: "791381s-m42-l01-p01", title: "كم من الوقت عندك؟", order: 1, revision: true, source: src(1, 112),
          blocks: [
            {
              id: "m42-l01-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "اختر المسار حسب الوقت الموجود، وليس حسب ما تتمنّاه. مسار قصير تنهيه أفضل من مسار طويل تتركه في الوسط." }],
            },
            {
              id: "m42-l01-p01-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "مسارات حسب الوقت", items: [
                { id: "i1", text: [{ text: "10 دقائق: قبل الدخول إلى الامتحان" }], pageId: "791381s-m42-l01-p02" },
                { id: "i2", text: [{ text: "30 دقيقة: أهم المواضيع واختبار قصير" }], pageId: "791381s-m42-l01-p03" },
                { id: "i3", text: [{ text: "ساعة واحدة: مراجعة مركّزة مع تمارين" }], pageId: "791381s-m42-l01-p04" },
                { id: "i4", text: [{ text: "تسع جلسات: مراجعة الوحدات 1–30 ثم تلخيص" }], pageId: "791381s-m42-l02-p01" },
              ],
            },
            {
              id: "m42-l01-p01-l2", origin: "teacher-enrichment", type: "list", variant: "plain", title: "مسارات حسب الحاجة", items: [
                { id: "i1", text: [{ text: "أوامر Cisco فقط" }], pageId: "791381s-m42-l03-p01" },
                { id: "i2", text: [{ text: "الحسابات والعناوين فقط" }], pageId: "791381s-m42-l03-p02" },
                { id: "i3", text: [{ text: "الأخطاء الشائعة فقط" }], pageId: "791381s-m42-l03-p03" },
                { id: "i4", text: [{ text: "موضوع واحد لا أفهمه: الدرس وسؤال بجروت" }], pageId: "791381s-m42-l06-p01" },
              ],
            },
            {
              id: "m42-l01-p01-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "المدد تقديرية. حُسبت من عدد الكلمات والأسئلة في كل صفحة، ولكل مختبر وقت أطول. تدريبات المكتبة الكاملة غير محسوبة. إذا احتجت وقتًا أطول فهذا طبيعي." }],
            },
            {
              id: "m42-l01-p01-n1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "إذا لم يظهر زرّ «افتح الصفحة»، فالصفحة غير منشورة لصفّك بعد. اسأل معلّمك." }],
            },
            {
              id: "m42-l01-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "trueFalse", prompt: "قبل الامتحان بعشر دقائق أفضل شيء هو البدء بدرس جديد.", answer: false,
                feedback: { explanation: "في الدقائق الأخيرة نثبّت ما نعرفه: جداول وأرقام. الدرس الجديد يحتاج هدوءًا ووقتًا." } },
              reviewPageId: "791381s-m00-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m42-l01-p02", title: "مسار 10 دقائق", order: 2, revision: true, source: src(9, 18),
          blocks: [
            {
              id: "m42-l01-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "أرقام وجداول تُنسى بسرعة. اقرأ كل بطاقة، ثم أغلق عينيك وكرّرها." }],
            },
            {
              id: "m42-l01-p02-l1", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "اقرأ بالترتيب (10 دقائق)", items: [
                { id: "i1", text: [{ text: "المنافذ المشهورة" }], note: "دقيقتان", pageId: "791381s-m39-l08-p02" },
                { id: "i2", text: [{ text: "الأقنعة Subnet Masks" }], note: "3 دقائق", pageId: "791381s-m39-l08-p03" },
                { id: "i3", text: [{ text: "طبقات OSI" }], note: "3 دقائق", pageId: "791381s-m39-l08-p01" },
                { id: "i4", text: [{ text: "الأقنعة العكسية Wildcard" }], note: "دقيقتان", pageId: "791381s-m39-l08-p05" },
              ],
            },
            {
              id: "m42-l01-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "قبل أن تغلق: ما رقم منفذ DNS؟", answer: "53",
                feedback: { explanation: "DNS على المنفذ 53." } },
              reviewPageId: "791381s-m21-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m42-l01-p03", title: "مسار 30 دقيقة", order: 3, revision: true, source: src(1, 93),
          blocks: [
            {
              id: "m42-l01-p03-l1", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "اقرأ البطاقات (24 دقيقة)", items: [
                { id: "i1", text: [{ text: "الفئات والقناع و CIDR" }], note: "3 دقائق", pageId: "791381s-m39-l01-p04" },
                { id: "i2", text: [{ text: "الشبكات الافتراضية VLAN" }], note: "3 دقائق", pageId: "791381s-m39-l04-p02" },
                { id: "i3", text: [{ text: "الـ Trunk و Router on a Stick" }], note: "3 دقائق", pageId: "791381s-m39-l04-p05" },
                { id: "i4", text: [{ text: "بروتوكول DHCP" }], note: "دقيقتان", pageId: "791381s-m39-l05-p03" },
                { id: "i5", text: [{ text: "مفاهيم التوجيه" }], note: "دقيقتان", pageId: "791381s-m39-l06-p02" },
                { id: "i6", text: [{ text: "قوائم التحكم ACL" }], note: "3 دقائق", pageId: "791381s-m39-l06-p05" },
                { id: "i7", text: [{ text: "التحويل NAT و PAT" }], note: "دقيقتان", pageId: "791381s-m39-l07-p09" },
                { id: "i8", text: [{ text: "المنافذ المشهورة" }], note: "دقيقتان", pageId: "791381s-m39-l08-p02" },
                { id: "i9", text: [{ text: "أوضاع Cisco CLI" }], note: "4 دقائق", pageId: "791381s-m39-l08-p06" },
              ],
            },
            {
              id: "m42-l01-p03-l2", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "اختبر نفسك (6 دقائق)", items: [
                { id: "i1", text: [{ text: "تحدٍّ 3: التوجيه والأمان" }], note: "6 دقائق", pageId: "791381s-m41-l07-p03" },
              ],
            },
            {
              id: "m42-l01-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أنهيت المسار وأخطأت في ثلاثة أسئلة. ما أفضل خطوة الآن؟", options: [{ id: "a", text: "أعيد المسار كله من البداية" }, { id: "b", text: "أحفظ الأجوبة الصحيحة" }, { id: "c", text: "أفتح «راجع في الكتاب» تحت كل سؤال أخطأت فيه", correct: true }, { id: "d", text: "أنتقل إلى مسار أطول" }],
                feedback: { explanation: "الرابط تحت السؤال يفتح الدرس المناسب بالضبط، فتصلح الخطأ بأقل وقت." } },
              reviewPageId: "791381s-m00-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m42-l01-p04", title: "مسار ساعة واحدة", order: 4, revision: true, source: src(4, 93),
          blocks: [
            {
              id: "m42-l01-p04-l1", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "الأعداد والعناوين (15 دقيقة)", items: [
                { id: "i1", text: [{ text: "الأعداد والتحويل" }], note: "دقيقتان", pageId: "791381s-m39-l01-p02" },
                { id: "i2", text: [{ text: "عناوين IP" }], note: "دقيقتان", pageId: "791381s-m39-l01-p03" },
                { id: "i3", text: [{ text: "الفئات والقناع و CIDR" }], note: "3 دقائق", pageId: "791381s-m39-l01-p04" },
                { id: "i4", text: [{ text: "حوّل واحسب" }], note: "8 دقائق", pageId: "791381s-m41-l06-p01" },
              ],
            },
            {
              id: "m42-l01-p04-l2", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "الطبقات والبروتوكولات (8 دقائق)", items: [
                { id: "i1", text: [{ text: "نموذج OSI ونموذج TCP/IP" }], note: "3 دقائق", pageId: "791381s-m39-l03-p01" },
                { id: "i2", text: [{ text: "بطاقات البروتوكولات والمنافذ" }], note: "5 دقائق", pageId: "791381s-m41-l01-p02" },
              ],
            },
            {
              id: "m42-l01-p04-l3", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "السويتش (12 دقيقة)", items: [
                { id: "i1", text: [{ text: "الشبكات الافتراضية VLAN" }], note: "3 دقائق", pageId: "791381s-m39-l04-p02" },
                { id: "i2", text: [{ text: "بروتوكول VTP" }], note: "دقيقتان", pageId: "791381s-m39-l04-p04" },
                { id: "i3", text: [{ text: "الـ Trunk و Router on a Stick" }], note: "3 دقائق", pageId: "791381s-m39-l04-p05" },
                { id: "i4", text: [{ text: "أين الخطأ؟ السويتش" }], note: "4 دقائق", pageId: "791381s-m41-l03-p01" },
              ],
            },
            {
              id: "m42-l01-p04-l4", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "الراوتر والخدمات (18 دقيقة)", items: [
                { id: "i1", text: [{ text: "مفاهيم التوجيه" }], note: "دقيقتان", pageId: "791381s-m39-l06-p02" },
                { id: "i2", text: [{ text: "بروتوكول OSPF" }], note: "3 دقائق", pageId: "791381s-m39-l06-p03" },
                { id: "i3", text: [{ text: "قوائم التحكم ACL" }], note: "3 دقائق", pageId: "791381s-m39-l06-p05" },
                { id: "i4", text: [{ text: "بروتوكول DHCP" }], note: "دقيقتان", pageId: "791381s-m39-l05-p03" },
                { id: "i5", text: [{ text: "التحويل NAT و PAT" }], note: "دقيقتان", pageId: "791381s-m39-l07-p09" },
                { id: "i6", text: [{ text: "أين الخطأ؟ الراوتر" }], note: "6 دقائق", pageId: "791381s-m41-l03-p02" },
              ],
            },
            {
              id: "m42-l01-p04-l5", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "في النهاية (6 دقائق)", items: [
                { id: "i1", text: [{ text: "تحدٍّ 3: التوجيه والأمان" }], note: "6 دقائق", pageId: "791381s-m41-l07-p03" },
              ],
            },
            {
              id: "m42-l01-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "كم جهازًا يمكن أن يأخذ عنوانًا في شبكة \u2066/24\u2069؟", answer: "254",
                feedback: { explanation: "256 عنوانًا، ناقص عنوان الشبكة وعنوان البث = 254." } },
              reviewPageId: "791381s-m33-l01-p02",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m42-l02", title: "المراجعة الكاملة: تسع جلسات", order: 2,
      pages: [
        {
          id: "791381s-m42-l02-p01", title: "الجلسات 1–3: الأساسيات", order: 1, revision: true, source: src(1, 41),
          blocks: [
            {
              id: "m42-l02-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "في كل وحدة: اقرأ البطاقة، ثم حلّ تدريبات الوحدة. إذا أخطأت كثيرًا، افتح دروس الوحدة قبل أن تتابع. جلسة واحدة في اليوم تكفي." }],
            },
            {
              id: "m42-l02-p01-l1", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "الجلسة 1: الأعداد والعناوين (64 دقيقة)", items: [
                { id: "i1", text: [{ text: "بطاقة: أساسيات الشبكات" }], note: "دقيقتان", pageId: "791381s-m39-l01-p01" },
                { id: "i2", text: [{ text: "تدريبات الوحدة 1" }], note: "14 دقيقة", pageId: "791381s-m01-l02-p01" },
                { id: "i3", text: [{ text: "بطاقة: الأعداد والتحويل" }], note: "دقيقتان", pageId: "791381s-m39-l01-p02" },
                { id: "i4", text: [{ text: "تدريبات الوحدة 2" }], note: "14 دقيقة", pageId: "791381s-m02-l02-p01" },
                { id: "i5", text: [{ text: "بطاقة: عناوين IP" }], note: "دقيقتان", pageId: "791381s-m39-l01-p03" },
                { id: "i6", text: [{ text: "تدريبات الوحدة 3" }], note: "14 دقيقة", pageId: "791381s-m03-l02-p01" },
                { id: "i7", text: [{ text: "بطاقة: الفئات والقناع و CIDR" }], note: "3 دقائق", pageId: "791381s-m39-l01-p04" },
                { id: "i8", text: [{ text: "تدريبات الوحدة 4" }], note: "13 دقيقة", pageId: "791381s-m04-l02-p01" },
              ],
            },
            {
              id: "m42-l02-p01-l2", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "الجلسة 2: الأجهزة والطبقات (74 دقيقة)", items: [
                { id: "i1", text: [{ text: "بطاقة: أجهزة الشبكات" }], note: "دقيقتان", pageId: "791381s-m39-l02-p01" },
                { id: "i2", text: [{ text: "تدريبات الوحدة 5" }], note: "14 دقيقة", pageId: "791381s-m05-l02-p01" },
                { id: "i3", text: [{ text: "بطاقة: أشكال التوصيل" }], note: "دقيقتان", pageId: "791381s-m39-l02-p02" },
                { id: "i4", text: [{ text: "تدريبات الوحدة 6" }], note: "11 دقيقة", pageId: "791381s-m06-l02-p01" },
                { id: "i5", text: [{ text: "بطاقة: الكوابل وعنوان MAC" }], note: "دقيقتان", pageId: "791381s-m39-l02-p03" },
                { id: "i6", text: [{ text: "تدريبات الوحدة 7" }], note: "12 دقيقة", pageId: "791381s-m07-l02-p01" },
                { id: "i7", text: [{ text: "بطاقة: أنواع الرسائل" }], note: "دقيقتان", pageId: "791381s-m39-l02-p04" },
                { id: "i8", text: [{ text: "تدريبات الوحدة 8" }], note: "12 دقيقة", pageId: "791381s-m08-l02-p01" },
                { id: "i9", text: [{ text: "بطاقة: OSI و TCP/IP" }], note: "3 دقائق", pageId: "791381s-m39-l03-p01" },
                { id: "i10", text: [{ text: "تدريبات الوحدة 9" }], note: "14 دقيقة", pageId: "791381s-m09-l02-p01" },
              ],
            },
            {
              id: "m42-l02-p01-l3", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "الجلسة 3: البروتوكولات والأمان (76 دقيقة)", items: [
                { id: "i1", text: [{ text: "بطاقة: البروتوكولات" }], note: "دقيقتان", pageId: "791381s-m39-l03-p02" },
                { id: "i2", text: [{ text: "تدريبات الوحدة 10" }], note: "14 دقيقة", pageId: "791381s-m10-l02-p01" },
                { id: "i3", text: [{ text: "بطاقة: أوامر فحص الشبكة" }], note: "دقيقتان", pageId: "791381s-m39-l03-p03" },
                { id: "i4", text: [{ text: "تدريبات الوحدة 11" }], note: "12 دقيقة", pageId: "791381s-m11-l02-p01" },
                { id: "i5", text: [{ text: "بطاقة: المجالات والمفاهيم" }], note: "3 دقائق", pageId: "791381s-m39-l03-p04" },
                { id: "i6", text: [{ text: "تدريبات الوحدة 12" }], note: "13 دقيقة", pageId: "791381s-m12-l02-p01" },
                { id: "i7", text: [{ text: "بطاقة: أمان الشبكات" }], note: "دقيقتان", pageId: "791381s-m39-l03-p05" },
                { id: "i8", text: [{ text: "تدريبات الوحدة 13" }], note: "13 دقيقة", pageId: "791381s-m13-l02-p01" },
                { id: "i9", text: [{ text: "بطاقة: التغليف والمصافحة" }], note: "دقيقتان", pageId: "791381s-m39-l03-p06" },
                { id: "i10", text: [{ text: "تدريبات الوحدة 14" }], note: "13 دقيقة", pageId: "791381s-m14-l02-p01" },
              ],
            },
            {
              id: "m42-l02-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "في أي طبقة يعمل السويتش العادي؟", options: [{ id: "a", text: "الطبقة 1" }, { id: "b", text: "الطبقة 3" }, { id: "c", text: "الطبقة 4" }, { id: "d", text: "الطبقة 2", correct: true }],
                feedback: { explanation: "السويتش يرسل حسب عنوان MAC، وهذا في الطبقة 2." } },
              reviewPageId: "791381s-m09-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m42-l02-p02", title: "الجلسات 4–6: السويتش والخدمات", order: 2, revision: true, source: src(41, 72),
          blocks: [
            {
              id: "m42-l02-p02-l1", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "الجلسة 4: CLI و VLAN (61 دقيقة)", items: [
                { id: "i1", text: [{ text: "بطاقة: برمجة السويتش" }], note: "دقيقتان", pageId: "791381s-m39-l04-p01" },
                { id: "i2", text: [{ text: "تدريبات الوحدة 15" }], note: "12 دقيقة", pageId: "791381s-m15-l02-p01" },
                { id: "i3", text: [{ text: "بطاقة: VLAN" }], note: "3 دقائق", pageId: "791381s-m39-l04-p02" },
                { id: "i4", text: [{ text: "تدريبات الوحدة 16" }], note: "21 دقيقة", pageId: "791381s-m16-l02-p01" },
                { id: "i5", text: [{ text: "بطاقة: Native و Tagged" }], note: "دقيقتان", pageId: "791381s-m39-l04-p03" },
                { id: "i6", text: [{ text: "تدريبات الوحدة 17" }], note: "21 دقيقة", pageId: "791381s-m17-l02-p01" },
              ],
            },
            {
              id: "m42-l02-p02-l2", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "الجلسة 5: VTP و Trunk واللاسلكي (59 دقيقة)", items: [
                { id: "i1", text: [{ text: "بطاقة: VTP" }], note: "دقيقتان", pageId: "791381s-m39-l04-p04" },
                { id: "i2", text: [{ text: "تدريبات الوحدة 18" }], note: "20 دقيقة", pageId: "791381s-m18-l02-p01" },
                { id: "i3", text: [{ text: "بطاقة: Trunk و Router on a Stick" }], note: "3 دقائق", pageId: "791381s-m39-l04-p05" },
                { id: "i4", text: [{ text: "تدريبات الوحدة 19" }], note: "20 دقيقة", pageId: "791381s-m19-l02-p01" },
                { id: "i5", text: [{ text: "بطاقة: DMZ واللاسلكي" }], note: "دقيقتان", pageId: "791381s-m39-l05-p01" },
                { id: "i6", text: [{ text: "تدريبات الوحدة 20" }], note: "12 دقيقة", pageId: "791381s-m20-l02-p01" },
              ],
            },
            {
              id: "m42-l02-p02-l3", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "الجلسة 6: IPv6 و DHCP وحماية المنافذ (60 دقيقة)", items: [
                { id: "i1", text: [{ text: "بطاقة: IPv6 والمنافذ" }], note: "دقيقتان", pageId: "791381s-m39-l05-p02" },
                { id: "i2", text: [{ text: "تدريبات الوحدة 21" }], note: "13 دقيقة", pageId: "791381s-m21-l02-p01" },
                { id: "i3", text: [{ text: "بطاقة: DHCP" }], note: "دقيقتان", pageId: "791381s-m39-l05-p03" },
                { id: "i4", text: [{ text: "تدريبات الوحدة 22" }], note: "21 دقيقة", pageId: "791381s-m22-l02-p01" },
                { id: "i5", text: [{ text: "بطاقة: Port Security" }], note: "دقيقتان", pageId: "791381s-m39-l05-p04" },
                { id: "i6", text: [{ text: "تدريبات الوحدة 23" }], note: "20 دقيقة", pageId: "791381s-m23-l02-p01" },
              ],
            },
            {
              id: "m42-l02-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "كم رسالة في عملية DHCP (اكتب رقمًا)؟", answer: "4", accept: ["أربع","أربعة"],
                feedback: { explanation: "Discover ثم Offer ثم Request ثم Acknowledge." } },
              reviewPageId: "791381s-m22-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m42-l02-p03", title: "الجلسات 7–9: الراوتر والتلخيص", order: 3, revision: true, source: src(73, 112),
          blocks: [
            {
              id: "m42-l02-p03-l1", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "الجلسة 7: حماية الأجهزة و WAN (66 دقيقة)", items: [
                { id: "i1", text: [{ text: "بطاقة: حماية أجهزة Cisco" }], note: "3 دقائق", pageId: "791381s-m39-l05-p05" },
                { id: "i2", text: [{ text: "تدريبات الوحدة 24" }], note: "21 دقيقة", pageId: "791381s-m24-l02-p01" },
                { id: "i3", text: [{ text: "بطاقة: مرجع الأوامر" }], note: "دقيقتان", pageId: "791381s-m39-l05-p06" },
                { id: "i4", text: [{ text: "تدريبات الوحدة 25" }], note: "12 دقيقة", pageId: "791381s-m25-l02-p01" },
                { id: "i5", text: [{ text: "بطاقة: WAN" }], note: "دقيقتان", pageId: "791381s-m39-l06-p01" },
                { id: "i6", text: [{ text: "تدريبات الوحدة 26" }], note: "11 دقيقة", pageId: "791381s-m26-l02-p01" },
                { id: "i7", text: [{ text: "بطاقة: مفاهيم التوجيه" }], note: "دقيقتان", pageId: "791381s-m39-l06-p02" },
                { id: "i8", text: [{ text: "تدريبات الوحدة 27" }], note: "13 دقيقة", pageId: "791381s-m27-l02-p01" },
              ],
            },
            {
              id: "m42-l02-p03-l2", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "الجلسة 8: OSPF و EIGRP و ACL (46 دقيقة)", items: [
                { id: "i1", text: [{ text: "بطاقة: OSPF" }], note: "3 دقائق", pageId: "791381s-m39-l06-p03" },
                { id: "i2", text: [{ text: "تدريبات الوحدة 28" }], note: "12 دقيقة", pageId: "791381s-m28-l02-p01" },
                { id: "i3", text: [{ text: "بطاقة: EIGRP وجدول التوجيه" }], note: "3 دقائق", pageId: "791381s-m39-l06-p04" },
                { id: "i4", text: [{ text: "تدريبات الوحدة 29" }], note: "12 دقيقة", pageId: "791381s-m29-l02-p01" },
                { id: "i5", text: [{ text: "بطاقة: ACL" }], note: "3 دقائق", pageId: "791381s-m39-l06-p05" },
                { id: "i6", text: [{ text: "تدريبات الوحدة 30" }], note: "13 دقيقة", pageId: "791381s-m30-l02-p01" },
              ],
            },
            {
              id: "m42-l02-p03-l3", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "إضافة لمن يريد: مختبر (27 دقيقة)", items: [
                { id: "i1", text: [{ text: "ابنِ الشبكة: ثلاثة راوترات مع OSPF" }], note: "27 دقيقة", pageId: "791381s-m38-l01-p02" },
              ],
            },
            {
              id: "m42-l02-p03-l4", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "الجلسة 9: تلخيص واختبار (65 دقيقة)", items: [
                { id: "i1", text: [{ text: "تدريبات الوحدة 36: الخدمات والأوامر" }], note: "26 دقيقة", pageId: "791381s-m36-l02-p01" },
                { id: "i2", text: [{ text: "حساب الشبكة خطوة بخطوة" }], note: "5 دقائق", pageId: "791381s-m42-l05-p02" },
                { id: "i3", text: [{ text: "تحدٍّ 1: أساسيات" }], note: "6 دقائق", pageId: "791381s-m41-l07-p01" },
                { id: "i4", text: [{ text: "تحدٍّ 2: السويتش والخدمات" }], note: "6 دقائق", pageId: "791381s-m41-l07-p02" },
                { id: "i5", text: [{ text: "تحدٍّ 3: التوجيه والأمان" }], note: "6 دقائق", pageId: "791381s-m41-l07-p03" },
                { id: "i6", text: [{ text: "أسئلة بجروت: أساسيات وأجهزة" }], note: "8 دقائق", pageId: "791381s-m41-l08-p01" },
                { id: "i7", text: [{ text: "أسئلة بجروت: اقرأ الرسم والإعدادات" }], note: "5 دقائق", pageId: "791381s-m41-l08-p02" },
                { id: "i8", text: [{ text: "الأخطاء الشائعة: الأوامر" }], note: "3 دقائق", pageId: "791381s-m42-l04-p02" },
              ],
            },
            {
              id: "m42-l02-p03-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "بعد الجلسة 9 حلّ امتحان بجروت كاملًا في كتاب حلول الامتحانات، إذا كان مفتوحًا لصفّك، وفي الوقت الرسمي. إذا بقي عندك وقت، حلّ أيضًا تدريبات الوحدات 31–35." }],
            },
            {
              id: "m42-l02-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي بروتوكول توجيه يستعمل كلمة area في أوامره؟", options: [{ id: "a", text: "EIGRP" }, { id: "b", text: "RIP" }, { id: "c", text: "OSPF", correct: true }, { id: "d", text: "VTP" }],
                feedback: { explanation: "OSPF يقسم الشبكة إلى مناطق، والمنطقة الأساسية area 0." } },
              reviewPageId: "791381s-m28-l01-p01",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m42-l03", title: "مسارات خاصة", order: 3,
      pages: [
        {
          id: "791381s-m42-l03-p01", title: "مسار أوامر Cisco", order: 1, revision: true, source: src(41, 93),
          blocks: [
            {
              id: "m42-l03-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "هذا المسار طويل. اقسمه إلى جلستين: اليوم القراءة، وغدًا التدريب." }],
            },
            {
              id: "m42-l03-p01-l1", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "اليوم الأول: اقرأ واكتب بيدك (51 دقيقة)", items: [
                { id: "i1", text: [{ text: "أوضاع CLI" }], note: "4 دقائق", pageId: "791381s-m39-l08-p06" },
                { id: "i2", text: [{ text: "الإعداد الأساسي" }], note: "دقيقتان", pageId: "791381s-m40-l02-p01" },
                { id: "i3", text: [{ text: "حماية الجهاز" }], note: "3 دقائق", pageId: "791381s-m40-l02-p02" },
                { id: "i4", text: [{ text: "الدخول الآمن SSH" }], note: "4 دقائق", pageId: "791381s-m40-l02-p03" },
                { id: "i5", text: [{ text: "حماية المنافذ Port Security" }], note: "3 دقائق", pageId: "791381s-m40-l02-p04" },
                { id: "i6", text: [{ text: "شبكات VLAN" }], note: "3 دقائق", pageId: "791381s-m40-l03-p01" },
                { id: "i7", text: [{ text: "الـ Trunk" }], note: "3 دقائق", pageId: "791381s-m40-l03-p02" },
                { id: "i8", text: [{ text: "بروتوكول VTP" }], note: "3 دقائق", pageId: "791381s-m40-l03-p03" },
                { id: "i9", text: [{ text: "Router on a Stick" }], note: "3 دقائق", pageId: "791381s-m40-l03-p04" },
                { id: "i10", text: [{ text: "عنوان الإدارة للسويتش" }], note: "3 دقائق", pageId: "791381s-m40-l03-p05" },
                { id: "i11", text: [{ text: "خدمة DHCP" }], note: "3 دقائق", pageId: "791381s-m40-l04-p01" },
                { id: "i12", text: [{ text: "التحويل NAT و PAT" }], note: "3 دقائق", pageId: "791381s-m40-l04-p02" },
                { id: "i13", text: [{ text: "التوجيه الثابت" }], note: "دقيقتان", pageId: "791381s-m40-l05-p01" },
                { id: "i14", text: [{ text: "بروتوكول OSPF" }], note: "دقيقتان", pageId: "791381s-m40-l05-p02" },
                { id: "i15", text: [{ text: "بروتوكول EIGRP" }], note: "دقيقتان", pageId: "791381s-m40-l05-p03" },
                { id: "i16", text: [{ text: "قوائم التحكم ACL" }], note: "4 دقائق", pageId: "791381s-m40-l05-p04" },
                { id: "i17", text: [{ text: "أوامر الفحص" }], note: "4 دقائق", pageId: "791381s-m40-l06-p01" },
              ],
            },
            {
              id: "m42-l03-p01-l2", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "اليوم الثاني: تدرّب (72 دقيقة)", items: [
                { id: "i1", text: [{ text: "بطاقات: ما الأمر؟" }], note: "4 دقائق", pageId: "791381s-m41-l01-p06" },
                { id: "i2", text: [{ text: "أكمل: أوامر السويتش" }], note: "5 دقائق", pageId: "791381s-m41-l02-p01" },
                { id: "i3", text: [{ text: "أكمل: أوامر الراوتر" }], note: "5 دقائق", pageId: "791381s-m41-l02-p02" },
                { id: "i4", text: [{ text: "أكمل: الخدمات والحماية" }], note: "7 دقائق", pageId: "791381s-m41-l02-p03" },
                { id: "i5", text: [{ text: "اكتب الإعداد كاملًا على ورقة" }], note: "24 دقيقة", pageId: "791381s-m41-l02-p04" },
                { id: "i6", text: [{ text: "أين الخطأ؟ الراوتر" }], note: "6 دقائق", pageId: "791381s-m41-l03-p02" },
                { id: "i7", text: [{ text: "ابنِ الشبكة: VLAN على سويتشين" }], note: "21 دقيقة", pageId: "791381s-m37-l01-p01" },
              ],
            },
            {
              id: "m42-l03-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما الأمر الذي ينقلنا من \u2066Switch>\u2069 إلى \u2066Switch#\u2069؟", answer: "enable", accept: ["en"],
                feedback: { explanation: "enable يفتح الوضع المتقدّم." } },
              reviewPageId: "791381s-m15-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m42-l03-p02", title: "مسار الحسابات والعناوين", order: 2, revision: true, source: src(4, 6),
          blocks: [
            {
              id: "m42-l03-p02-l1", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "تعلّم الطريقة (14 دقيقة)", items: [
                { id: "i1", text: [{ text: "حساب الأعداد خطوة بخطوة" }], note: "4 دقائق", pageId: "791381s-m42-l05-p01" },
                { id: "i2", text: [{ text: "حساب الشبكة خطوة بخطوة" }], note: "5 دقائق", pageId: "791381s-m42-l05-p02" },
                { id: "i3", text: [{ text: "بطاقة: الأقنعة" }], note: "3 دقائق", pageId: "791381s-m39-l08-p03" },
                { id: "i4", text: [{ text: "بطاقة: Wildcard" }], note: "دقيقتان", pageId: "791381s-m39-l08-p05" },
              ],
            },
            {
              id: "m42-l03-p02-l2", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "تدرّب (49 دقيقة)", items: [
                { id: "i1", text: [{ text: "حوّل واحسب" }], note: "8 دقائق", pageId: "791381s-m41-l06-p01" },
                { id: "i2", text: [{ text: "حسابات من نوع البجروت" }], note: "10 دقائق", pageId: "791381s-m41-l06-p02" },
                { id: "i3", text: [{ text: "أين الخطأ؟ عنوان الحاسوب" }], note: "4 دقائق", pageId: "791381s-m41-l03-p03" },
                { id: "i4", text: [{ text: "تدريبات الوحدة 2" }], note: "14 دقيقة", pageId: "791381s-m02-l02-p01" },
                { id: "i5", text: [{ text: "تدريبات الوحدة 4" }], note: "13 دقيقة", pageId: "791381s-m04-l02-p01" },
              ],
            },
            {
              id: "m42-l03-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما القناع العشري لـ \u2066/26\u2069؟", answer: "255.255.255.192",
                feedback: { explanation: "في الخانة الأخيرة بتّان: 128 + 64 = 192." } },
              reviewPageId: "791381s-m33-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m42-l03-p03", title: "مسار الأخطاء الشائعة", order: 3, revision: true, source: src(1, 93),
          blocks: [
            {
              id: "m42-l03-p03-l1", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "اقرأ (8 دقائق)", items: [
                { id: "i1", text: [{ text: "أخطاء في العناوين والمفاهيم" }], note: "دقيقتان", pageId: "791381s-m42-l04-p01" },
                { id: "i2", text: [{ text: "أخطاء في الأوامر" }], note: "3 دقائق", pageId: "791381s-m42-l04-p02" },
                { id: "i3", text: [{ text: "كلمات متشابهة" }], note: "3 دقائق", pageId: "791381s-m42-l04-p03" },
              ],
            },
            {
              id: "m42-l03-p03-l2", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "اكتشف الخطأ بنفسك (19 دقيقة)", items: [
                { id: "i1", text: [{ text: "أين الخطأ؟ السويتش" }], note: "4 دقائق", pageId: "791381s-m41-l03-p01" },
                { id: "i2", text: [{ text: "أين الخطأ؟ الراوتر" }], note: "6 دقائق", pageId: "791381s-m41-l03-p02" },
                { id: "i3", text: [{ text: "أين الخطأ؟ عنوان الحاسوب" }], note: "4 دقائق", pageId: "791381s-m41-l03-p03" },
                { id: "i4", text: [{ text: "ماذا سيحدث؟" }], note: "5 دقائق", pageId: "791381s-m41-l04-p02" },
              ],
            },
            {
              id: "m42-l03-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "trueFalse", prompt: "تغيير القناع قد يجعل جهازين جارين في شبكتين مختلفتين.", answer: true,
                feedback: { explanation: "القناع يحدّد أين ينتهي جزء الشبكة. مثلًا 192.168.1.10 و 192.168.1.200 في نفس الشبكة مع \u2066/24\u2069، وفي شبكتين مع \u2066/25\u2069." } },
              reviewPageId: "791381s-m04-l01-p06",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m42-l04", title: "الأخطاء الشائعة", order: 4,
      pages: [
        {
          id: "791381s-m42-l04-p01", title: "أخطاء في العناوين والمفاهيم", order: 1, revision: true, source: src(4, 41),
          blocks: [
            {
              id: "m42-l04-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "غطِّ العمود الثاني، واقرأ الأول. هل تعرف كيف تصلحه؟" }],
            },
            {
              id: "m42-l04-p01-tb1", origin: "teacher-enrichment", type: "table", caption: "الخطأ وتصحيحه", headers: ["الخطأ","الصحيح"],
              columnDirs: ["rtl","rtl"],
              rows: [
                ["عنوان الشبكة أو عنوان البث لحاسوب","الأول للشبكة والأخير للبث، وما بينهما للأجهزة"],
                ["البوابة في شبكة أخرى","البوابة في نفس شبكة الحاسوب"],
                ["كل عنوان يبدأ بـ 172 هو خاص","الخاص فقط من 172.16 حتى 172.31"],
                ["قسم أكبر من 255 في IPv4","كل قسم من 0 حتى 255"],
                ["استعمال \u2066::\u2069 مرتين في عنوان IPv6","مرة واحدة فقط"],
                ["السويتش يفصل مجالات البث","السويتش يفصل التصادم، والراوتر أو VLAN يفصل البث"],
                ["عنوان MAC يتغيّر عندما ننتقل إلى شبكة أخرى","IP يتغيّر، و MAC للبطاقة يبقى"],
                ["100 Mb تساوي 100 MB","نقسم على 8: 12.5 MB"],
                ["خطوات DHCP تبدأ من الخادم","تبدأ من الجهاز: Discover"],
              ],
            },
            {
              id: "m42-l04-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "حاسوب عنوانه 10.0.0.5/8. أي بوابة صحيحة؟", options: [{ id: "a", text: "11.0.0.1" }, { id: "b", text: "10.0.0.1", correct: true }, { id: "c", text: "192.168.0.1" }, { id: "d", text: "10.255.255.255" }],
                feedback: { explanation: "مع \u2066/8\u2069 يجب أن تبدأ البوابة بـ 10. والعنوان 10.255.255.255 هو عنوان البث." } },
              reviewPageId: "791381s-m04-l01-p07",
            },
          ],
        },
        {
          id: "791381s-m42-l04-p02", title: "أخطاء في الأوامر", order: 2, revision: true, source: src(41, 93),
          blocks: [
            {
              id: "m42-l04-p02-tb1", origin: "teacher-enrichment", type: "table", caption: "الخطأ وتصحيحه", headers: ["الخطأ","الصحيح"],
              columnDirs: ["rtl","rtl"],
              rows: [
                ["أمر إعداد في \u2066Router#\u2069","ندخل أولًا بـ configure terminal"],
                ["واجهة راوتر لا تعمل بعد إعطاء العنوان","نكتب no shutdown"],
                ["منفذ access بين سويتشين فيهما عدة VLAN","نكتب switchport mode trunk على الطرفين"],
                ["إضافة VLAN إلى Trunk بدون add","نكتب allowed vlan add، وإلا نستبدل القائمة"],
                ["ip address قبل encapsulation dot1Q","encapsulation أولًا"],
                ["Wildcard في DHCP أو في ip route","هناك القناع العادي. و Wildcard في OSPF و ACL"],
                ["network في OSPF بلا area","نكتب area 0 في آخر السطر"],
                ["ACL فيها deny فقط","نضيف permit، لأن النهاية تمنع كل شيء"],
                ["ACL كُتبت ولم تُربط","نربطها بـ ip access-group على الواجهة"],
                ["إنشاء VLAN على سويتش Client","ننشئها على Server، وهي تصل إلى الـ Client"],
                ["نسيان الحفظ","copy running-config startup-config"],
              ],
            },
            {
              id: "m42-l04-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "كتبنا ACL صحيحة، لكنها لا تمنع أحدًا. وعند الفحص بـ show access-lists تظهر كاملة. ماذا نفحص؟", options: [{ id: "a", text: "هل الراوتر من نوع Cisco" }, { id: "b", text: "هل رُبطت بالواجهة بـ ip access-group وبالاتجاه الصحيح", correct: true }, { id: "c", text: "هل يوجد VLAN" }, { id: "d", text: "هل كلمة المرور صحيحة" }],
                feedback: { explanation: "القائمة لا تعمل حتى نربطها بواجهة، وباتجاه in أو out المناسب." } },
              reviewPageId: "791381s-m30-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m42-l04-p03", title: "كلمات متشابهة", order: 3, revision: true, source: src(9, 93),
          blocks: [
            {
              id: "m42-l04-p03-tb1", origin: "teacher-enrichment", type: "table", caption: "لا تخلط بينها", headers: ["الكلمة","ليست مثل"],
              columnDirs: ["rtl","rtl"],
              rows: [
                ["vlan 10: ينشئ الشبكة","switchport access vlan 10: يربط منفذًا بها"],
                ["interface vlan 1: عنوان لإدارة السويتش","interface f0/1: منفذ حقيقي"],
                ["enable: يفتح الوضع المتقدّم","enable secret: يضع له كلمة مرور"],
                ["running-config: ما يعمل الآن","startup-config: ما يعود بعد التشغيل"],
                ["access-group: للواجهة","access-class: لخطوط VTY"],
                ["OSPF 1: رقم محلي","EIGRP 100: رقم مشترك لكل الراوترات"],
                ["Metric: كلفة الطريق داخل البروتوكول","AD: مدى الثقة بمصدر الطريق"],
                ["NAT الثابت: عنوان لعنوان","PAT: عنوان واحد لأجهزة كثيرة"],
                ["Segment: وحدة الطبقة 4","Packet: وحدة الطبقة 3"],
              ],
            },
            {
              id: "m42-l04-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "matching", prompt: "صِل كل حالة بجوابها:",
                left: [{"id":"l1","text":"غيّرنا اسم الراوتر ولم نحفظ. أين الاسم الجديد؟"},{"id":"l2","text":"أطفأنا الراوتر وشغّلناه. من أين يقرأ إعداداته؟"},{"id":"l3","text":"OSPF ومسار ثابت يعرفان نفس الشبكة. ماذا يقارن الراوتر؟"},{"id":"l4","text":"طريقان من OSPF إلى نفس الشبكة. ماذا يقارن الراوتر؟"}],
                right: [{"id":"r1","text":"startup-config"},{"id":"r2","text":"running-config فقط"},{"id":"r3","text":"Metric"},{"id":"r4","text":"AD"}],
                pairs: {"l1":"r2","l2":"r1","l3":"r4","l4":"r3"},
                feedback: { explanation: "إذا عرف الراوتر أكثر من طريق لنفس الشبكة، يقارن AD أولًا، ثم Metric داخل نفس البروتوكول." } },
              reviewPageId: "791381s-m27-l01-p06",
            },
          ],
        },
        {
          id: "791381s-m42-l04-p04", title: "كلمات الامتحان", order: 4, revision: true, source: src(9, 93),
          blocks: [
            {
              id: "m42-l04-p04-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "امتحان البجروت مترجم، وفيه أحيانًا كلمات مختلفة عن كلمات هذه الأوراق. المعنى نفسه." }],
            },
            {
              id: "m42-l04-p04-tb1", origin: "teacher-enrichment", type: "table", caption: "كلمة الامتحان وكلمتنا", headers: ["في الامتحان","في هذه الأوراق"],
              columnDirs: ["rtl","rtl"],
              rows: [
                ["المفتاح","السويتش (Switch)"],
                ["صنف","فئة (Class)"],
                ["معرّف الشبكة","عنوان الشبكة (Network ID)"],
                ["المضيف (host)","الجهاز"],
                ["المنفذ أو الواجهة","Interface مثل f0/1"],
                ["رزمة","Packet"],
                ["إطار","Frame"],
                ["العنوان الفيزيائي","عنوان MAC"],
                ["العنوان المنطقي","عنوان IP"],
                ["واجهة افتراضية في المفتاح","SVI، مثل interface vlan 1"],
                ["خادم–زبون","Client-Server"],
                ["زميل إلى زميل","نظير إلى نظير (Peer-to-Peer)"],
              ],
            },
            {
              id: "m42-l04-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "matching", prompt: "كل سطر يشبه سؤال امتحان. صِله بجواب مناسب:",
                left: [{"id":"l1","text":"«ما معرّف الشبكة للمضيف 192.168.5.9/24؟»"},{"id":"l2","text":"«اكتب صنف العنوان 172.20.1.1»"},{"id":"l3","text":"«ما العنوان الفيزيائي للحاسوب؟»"},{"id":"l4","text":"«ما العنوان المنطقي للحاسوب؟»"}],
                right: [{"id":"r1","text":"B"},{"id":"r2","text":"192.168.5.0"},{"id":"r3","text":"192.168.5.9"},{"id":"r4","text":"00-1A-2B-3C-4D-5E"}],
                pairs: {"l1":"r2","l2":"r1","l3":"r4","l4":"r3"},
                feedback: { explanation: "إذا لم تفهم كلمة في السؤال، ابحث عن الرقم أو الأمر الذي بجانبها." } },
              reviewPageId: "791381s-m04-l01-p05",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m42-l05", title: "الحسابات خطوة بخطوة", order: 5,
      pages: [
        {
          id: "791381s-m42-l05-p01", title: "حساب الأعداد", order: 1, revision: true, source: src(4, 6),
          blocks: [
            {
              id: "m42-l05-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "ارسم دائمًا نفس الصناديق الثمانية، حتى لو كان العدد صغيرًا." }],
            },
            {
              id: "m42-l05-p01-tb1", origin: "teacher-enrichment", type: "table", caption: "الصناديق", headers: ["128","64","32","16","8","4","2","1"],
              columnDirs: ["ltr","ltr","ltr","ltr","ltr","ltr","ltr","ltr"], dir: "ltr",
              rows: [
                ["1","1","0","0","1","0","1","0"],
              ],
            },
            {
              id: "m42-l05-p01-l1", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "من عشري إلى ثنائي: 202", items: [
                { id: "i1", text: [{ text: "202 أكبر من 128: نكتب 1، ويبقى 74." }] },
                { id: "i2", text: [{ text: "74 أكبر من 64: نكتب 1، ويبقى 10." }] },
                { id: "i3", text: [{ text: "32 و 16 أكبر من 10: نكتب 0 و 0." }] },
                { id: "i4", text: [{ text: "10 أكبر من 8: نكتب 1، ويبقى 2." }] },
                { id: "i5", text: [{ text: "4 أكبر من 2: نكتب 0. و 2 يساوي 2: نكتب 1. ثم 0." }] },
                { id: "i6", text: [{ text: "الجواب: " }, { text: "11001010", style: "code" }, { text: "." }] },
              ],
            },
            {
              id: "m42-l05-p01-l2", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "من ثنائي إلى Hex", items: [
                { id: "i1", text: [{ text: "نقسم العدد إلى قسمين، في كل قسم أربع خانات: " }, { text: "1100", style: "code" }, { text: " و " }, { text: "1010", style: "code" }, { text: "." }] },
                { id: "i2", text: [{ text: "كل قسم بصناديق 8 4 2 1: 12 و 10." }] },
                { id: "i3", text: [{ text: "12 = C و 10 = A. الجواب: " }, { text: "CA", style: "code" }, { text: "." }] },
              ],
            },
            {
              id: "m42-l05-p01-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "فحص سريع:", style: "strong" }, { text: " من Hex إلى عشري: 12 × 16 + 10 = 202. رجعنا إلى البداية، إذن الحساب صحيح." }],
            },
            {
              id: "m42-l05-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "حوّل 77 إلى ثنائي (8 خانات).", answer: "01001101", accept: ["1001101"],
                feedback: { explanation: "64 + 8 + 4 + 1 = 77." } },
              reviewPageId: "791381s-m02-l01-p04",
            },
            {
              id: "m42-l05-p01-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "حوّل 11100000 إلى Hex.", answer: "E0",
                feedback: { explanation: "1110 = 14 = E، و 0000 = 0." } },
              reviewPageId: "791381s-m02-l01-p07",
            },
          ],
        },
        {
          id: "791381s-m42-l05-p02", title: "حساب الشبكة", order: 2, revision: true, source: src(13, 18),
          blocks: [
            {
              id: "m42-l05-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال: الجهاز 192.168.1.130 مع القناع 255.255.255.192." }],
            },
            {
              id: "m42-l05-p02-l1", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "خمس خطوات", items: [
                { id: "i1", text: [{ text: "القسم المهم:", style: "strong" }, { text: " أول قسم في القناع ليس 255. هنا الرابع: 192." }] },
                { id: "i2", text: [{ text: "القفزة:", style: "strong" }, { text: " 256 − 192 = 64." }] },
                { id: "i3", text: [{ text: "بدايات الشبكات:", style: "strong" }, { text: " 0 ثم 64 ثم 128 ثم 192." }] },
                { id: "i4", text: [{ text: "الشبكة:", style: "strong" }, { text: " أكبر بداية لا تزيد عن 130. الجواب: 192.168.1.128." }] },
                { id: "i5", text: [{ text: "البث:", style: "strong" }, { text: " البداية التالية ناقص 1. الجواب: 192.168.1.191." }] },
              ],
            },
            {
              id: "m42-l05-p02-tb1", origin: "teacher-enrichment", type: "table", caption: "النتيجة", headers: ["المطلوب","الجواب"],
              columnDirs: ["rtl","ltr"],
              rows: [
                ["عنوان الشبكة","192.168.1.128/26"],
                ["أول جهاز","192.168.1.129"],
                ["آخر جهاز","192.168.1.190"],
                ["عنوان البث","192.168.1.191"],
                ["عدد الأجهزة","62"],
              ],
            },
            {
              id: "m42-l05-p02-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "كم حاسوبًا؟ أي قناع؟", style: "strong" }, { text: " نريد 50 حاسوبًا في كل شبكة. 5 بتات تعطي 32 − 2 = 30، لا تكفي. 6 بتات تعطي 64 − 2 = 62، تكفي. القناع: 32 − 6 = \u2066/26\u2069، أي 255.255.255.192." }],
            },
            {
              id: "m42-l05-p02-l2", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "نقسم 192.168.1.0/24 إلى 4 شبكات متساوية", items: [
                { id: "i1", text: [{ text: "4 = 2 أس 2، فنأخذ 2 بت من جزء الجهاز. القناع الجديد \u2066/26\u2069، والقفزة 64." }] },
                { id: "i2", text: [{ text: "الشبكات: 192.168.1.0 و 192.168.1.64 و 192.168.1.128 و 192.168.1.192." }] },
                { id: "i3", text: [{ text: "في كل شبكة 62 جهازًا." }] },
              ],
            },
            {
              id: "m42-l05-p02-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "عدد الأجهزة:", style: "strong" }, { text: " في \u2066/26\u2069 يبقى 32 − 26 = 6 بت للأجهزة. إذن 64 عنوانًا، ناقص 2 = 62." }],
            },
            {
              id: "m42-l05-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما عنوان الشبكة للجهاز 192.168.5.77 مع القناع 255.255.255.224؟", answer: "192.168.5.64",
                feedback: { explanation: "القفزة 256 − 224 = 32. البدايات 0 ثم 32 ثم 64 ثم 96. و 77 يقع بعد 64." } },
              reviewPageId: "791381s-m33-l01-p02",
            },
            {
              id: "m42-l05-p02-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما عنوان البث لنفس الشبكة؟", answer: "192.168.5.95",
                feedback: { explanation: "البداية التالية 96، ناقص 1 = 95." } },
              reviewPageId: "791381s-m33-l01-p02",
            },
            {
              id: "m42-l05-p02-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "كم جهازًا يمكن أن يأخذ عنوانًا فيها؟", answer: "30",
                feedback: { explanation: "32 عنوانًا ناقص 2 = 30." } },
              reviewPageId: "791381s-m33-l01-p02",
            },
            {
              id: "m42-l05-p02-l3", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "كلفة OSPF: أي طريق يختاره الراوتر؟", items: [
                { id: "i1", text: [{ text: "كلفة الخط = 100 ÷ السرعة بوحدة Mb، وأقل كلفة هي 1." }] },
                { id: "i2", text: [{ text: "الطريق الأول: 100 Mb ثم 10 Mb. الكلفة 1 + 10 = 11." }] },
                { id: "i3", text: [{ text: "الطريق الثاني: 10 Mb ثم 10 Mb. الكلفة 10 + 10 = 20." }] },
                { id: "i4", text: [{ text: "الراوتر يختار الأصغر: الطريق الأول." }] },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m42-l06", title: "الدروس وأسئلة البجروت", order: 6,
      pages: [
        {
          id: "791381s-m42-l06-p01", title: "أساسيات وعناوين (الوحدات 1–8)", order: 1, revision: true, source: src(1, 28),
          blocks: [
            {
              id: "m42-l06-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "لكل موضوع: اسم الدرس في كتاب «شبكات الاتصال»، وأسئلة عنه من امتحانات بجروت حقيقية في كتاب حلول الامتحانات. تجد الكتابين في مكتبتك إذا كانا مفتوحين لصفّك. والزرّ يفتح بطاقة الموضوع هنا." }],
            },
            {
              id: "m42-l06-p01-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "الموضوع، ودرسه، وأسئلته", items: [
                { id: "u1", term: "1. أساسيات الشبكات", text: [{ text: "الدرس:", style: "strong" }, { text: " «ما هي الشبكة؟» و «أنواع الشبكات». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2025: السؤال 3، ثم بجروت صيف 2026: السؤال 12." }], pageId: "791381s-m39-l01-p01" },
                { id: "u2", term: "2. الأعداد والتحويل", text: [{ text: "الدرس:", style: "strong" }, { text: " «تحويل من الثنائي للعشري» و «تحويل من العشري للثنائي». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2025: السؤال 1، ثم بجروت صيف 2024: السؤال 1." }], pageId: "791381s-m39-l01-p02" },
                { id: "u3", term: "3. عناوين IP", text: [{ text: "الدرس:", style: "strong" }, { text: " «متى يكون عنوان IP غير صالح؟» و «مجالات العناوين الخاصة». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2020: السؤال 2 ج، ثم بجروت صيف 2025: السؤال 4." }], pageId: "791381s-m39-l01-p03" },
                { id: "u4", term: "4. الفئات والقناع و CIDR", text: [{ text: "الدرس:", style: "strong" }, { text: " «فئات العناوين» و «ما هو CIDR؟». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2024: السؤال 16، ثم بجروت صيف 2024: السؤال 18." }], pageId: "791381s-m39-l01-p04" },
                { id: "u5", term: "5. أجهزة الشبكات", text: [{ text: "الدرس:", style: "strong" }, { text: " «لماذا استُبدل Hub بـ Switch؟» و «جهاز Switch». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2024: السؤال 26 د، ثم بجروت صيف 2025: السؤال 23 ج." }], pageId: "791381s-m39-l02-p01" },
                { id: "u6", term: "6. أشكال التوصيل (Topologies)", text: [{ text: "الدرس:", style: "strong" }, { text: " «أنواع الشبكات البسيطة» و «الشبكات السلكية التقليدية». لا يوجد سؤال مباشر عن هذا الموضوع في كتاب حلول الامتحانات." }], pageId: "791381s-m39-l02-p02" },
                { id: "u7", term: "7. الكوابل وعنوان MAC", text: [{ text: "الدرس:", style: "strong" }, { text: " «الكوابل المستعملة في الشبكات» و «عنوان MAC Address». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2025: السؤال 15، ثم بجروت صيف 2023: السؤال 5." }], pageId: "791381s-m39-l02-p03" },
                { id: "u8", term: "8. أنواع الرسائل ووحدات التخزين", text: [{ text: "الدرس:", style: "strong" }, { text: " «Unicast / Multicast / Broadcast» و «كيف نعرف عنوان Broadcast؟». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2024: السؤال 10، ثم بجروت صيف 2025: السؤال 11." }], pageId: "791381s-m39-l02-p04" },
              ],
            },
            {
              id: "m42-l06-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما اسم العنوان الذي يبدأ بـ 169.254؟", answer: "APIPA",
                feedback: { explanation: "يأخذه الجهاز وحده عندما لا يجيبه خادم DHCP." } },
              reviewPageId: "791381s-m12-l01-p05",
            },
          ],
        },
        {
          id: "791381s-m42-l06-p02", title: "طبقات وبروتوكولات وأمان (الوحدات 9–14)", order: 2, revision: true, source: src(28, 41),
          blocks: [
            {
              id: "m42-l06-p02-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "الموضوع، ودرسه، وأسئلته", items: [
                { id: "u9", term: "9. نموذج OSI ونموذج TCP/IP", text: [{ text: "الدرس:", style: "strong" }, { text: " «طبقات OSI السبع» و «مقارنة سريعة: OSI و TCP/IP». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2026: السؤال 1، ثم بجروت صيف 2025: السؤال 23 د." }], pageId: "791381s-m39-l03-p01" },
                { id: "u10", term: "10. البروتوكولات", text: [{ text: "الدرس:", style: "strong" }, { text: " «أهم البروتوكولات» و «البروتوكولات ونوع النقل». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2025: السؤال 14، ثم بجروت صيف موعد خاص 2022: السؤال 18." }], pageId: "791381s-m39-l03-p02" },
                { id: "u11", term: "11. أوامر فحص الشبكة", text: [{ text: "الدرس:", style: "strong" }, { text: " «أمر ping» و «أمر ipconfig». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف موعد خاص 2022: السؤال 8، ثم بجروت صيف 2023: السؤال 27." }], pageId: "791381s-m39-l03-p03" },
                { id: "u12", term: "12. المجالات والمفاهيم", text: [{ text: "الدرس:", style: "strong" }, { text: " «Collision Domain» و «Broadcast Domain في Switch و Router» و «بروتوكول STP». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2025: السؤال 19، ثم بجروت صيف 2023: السؤال 7، ثم بجروت صيف 2019: السؤال 4 ج، ثم بجروت صيف 2019: السؤال 5 هـ." }], pageId: "791381s-m39-l03-p04" },
                { id: "u13", term: "13. أمان الشبكات", text: [{ text: "الدرس:", style: "strong" }, { text: " «القرصنة والهجمات على الشبكة» و «Phishing / Spoofing». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2021: السؤال 7 ب، ثم بجروت صيف 2019: السؤال 4 ب." }], pageId: "791381s-m39-l03-p05" },
                { id: "u14", term: "14. التغليف والمصافحة الثلاثية", text: [{ text: "الدرس:", style: "strong" }, { text: " «تجزئة البيانات في OSI» و «TCP 3-Way Handshake». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2023: السؤال 14، ثم بجروت صيف 2021 — موعد العاجزين: السؤال 3 و." }], pageId: "791381s-m39-l03-p06" },
              ],
            },
            {
              id: "m42-l06-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي طبقة في OSI هي الأقرب إلى المستخدم؟", options: [{ id: "a", text: "Physical" }, { id: "b", text: "Network" }, { id: "c", text: "Transport" }, { id: "d", text: "Application", correct: true }],
                feedback: { explanation: "Application هي الطبقة 7، وتعمل معها البرامج مثل المتصفّح." } },
              reviewPageId: "791381s-m09-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m42-l06-p03", title: "السويتش و VLAN (الوحدات 15–19)", order: 3, revision: true, source: src(41, 58),
          blocks: [
            {
              id: "m42-l06-p03-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "الموضوع، ودرسه، وأسئلته", items: [
                { id: "u15", term: "15. برمجة السويتش من CLI", text: [{ text: "الدرس:", style: "strong" }, { text: " «الدخول إلى وضع البرمجة» و «منافذ السويتش». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2026: السؤال 16، ثم بجروت صيف موعد خاص 2022: السؤال 1." }], pageId: "791381s-m39-l04-p01" },
                { id: "u16", term: "16. الشبكات الافتراضية VLAN", text: [{ text: "الدرس:", style: "strong" }, { text: " «مصطلحات مهمة في VLAN» و «ربط المنافذ مع VLAN». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2021 — موعد العاجزين: السؤال 6 هـ، ثم بجروت صيف موعد خاص 2022: السؤال 16." }], pageId: "791381s-m39-l04-p02" },
                { id: "u17", term: "17. الأنواع Native و Tagged و Untagged", text: [{ text: "الدرس:", style: "strong" }, { text: " «Native / Tagged / Untagged VLAN» و «إعداد Native VLAN». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2026: السؤال 3، ثم بجروت صيف 2025: السؤال 23 أ. لا يوجد سؤال مباشر عن Native VLAN؛ السؤالان عن المنافذ بين السويتشات." }], pageId: "791381s-m39-l04-p03" },
                { id: "u18", term: "18. بروتوكول VTP", text: [{ text: "الدرس:", style: "strong" }, { text: " «ما هو VTP؟» و «إعداد VTP: Server و Client». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2019: السؤال 7 أ، ثم بجروت صيف 2019: السؤال 2 هـ." }], pageId: "791381s-m39-l04-p04" },
                { id: "u19", term: "19. الـ Trunk و Router on a Stick", text: [{ text: "الدرس:", style: "strong" }, { text: " «ما هو Trunk؟» و «Router on a Stick». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2024: السؤال 26 ط ز، ثم بجروت صيف 2019: السؤال 7 ج." }], pageId: "791381s-m39-l04-p05" },
              ],
            },
            {
              id: "m42-l06-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "trueFalse", prompt: "منفذ Trunk يستطيع أن يحمل أكثر من VLAN.", answer: true,
                feedback: { explanation: "وهذا هو هدفه: كابل واحد لعدة شبكات VLAN." } },
              reviewPageId: "791381s-m19-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m42-l06-p04", title: "الخدمات والحماية (الوحدات 20–25)", order: 4, revision: true, source: src(59, 78),
          blocks: [
            {
              id: "m42-l06-p04-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "الموضوع، ودرسه، وأسئلته", items: [
                { id: "u20", term: "20. المنطقة DMZ والشبكات اللاسلكية", text: [{ text: "الدرس:", style: "strong" }, { text: " «DMZ — المنطقة العازلة» و «أنواع الشبكات اللاسلكية». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2020: السؤال 5 د، ثم بجروت صيف 2020: السؤال 5 هـ. لا يوجد سؤال مباشر عن DMZ؛ السؤالان عن الشبكة اللاسلكية." }], pageId: "791381s-m39-l05-p01" },
                { id: "u21", term: "21. العنوان IPv6 والمنافذ", text: [{ text: "الدرس:", style: "strong" }, { text: " «IPv6 — عنوان الجيل الجديد» و «Ports — المنافذ المهمة». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2020: السؤال 4 د، ثم بجروت صيف 2019: السؤال 5 د." }], pageId: "791381s-m39-l05-p02" },
                { id: "u22", term: "22. بروتوكول DHCP", text: [{ text: "الدرس:", style: "strong" }, { text: " «مراحل عمل DHCP» و «DHCP على الراوتر — الجزء الأول». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2026: السؤال 25 ز، ثم بجروت صيف 2019: السؤال 7 د." }], pageId: "791381s-m39-l05-p03" },
                { id: "u23", term: "23. حماية المنافذ Port Security", text: [{ text: "الدرس:", style: "strong" }, { text: " «Port Security» و «Port Security — MAC ثابت». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2020: السؤال 7 أ، ثم بجروت صيف 2021: السؤال 7 ج." }], pageId: "791381s-m39-l05-p04" },
                { id: "u24", term: "24. حماية أجهزة Cisco", text: [{ text: "الدرس:", style: "strong" }, { text: " «طرق الدخول إلى أجهزة Cisco» و «تشفير كلمات المرور». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2020: السؤال 7 د–هـ، ثم بجروت صيف 2024: السؤال 26 هـ." }], pageId: "791381s-m39-l05-p05" },
                { id: "u25", term: "25. مرجع أوامر Cisco باختصار", text: [{ text: "الدرس:", style: "strong" }, { text: " «الدخول والإعداد الأساسي» و «VLAN و Trunk». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2023: السؤال 23، ثم بجروت صيف 2021 — موعد العاجزين: السؤال 6 و." }], pageId: "791381s-m39-l05-p06" },
              ],
            },
            {
              id: "m42-l06-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "trueFalse", prompt: "العنوان 2001:db8::1 هو صيغة مختصرة صحيحة لعنوان IPv6.", answer: true,
                feedback: { explanation: "\u2066::\u2069 ظهرت مرة واحدة، وهي مكان مجموعات من الأصفار." } },
              reviewPageId: "791381s-m21-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m42-l06-p05", title: "التوجيه و ACL (الوحدات 26–30)", order: 5, revision: true, source: src(79, 93),
          blocks: [
            {
              id: "m42-l06-p05-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "الموضوع، ودرسه، وأسئلته", items: [
                { id: "u26", term: "26. الشبكة الواسعة WAN", text: [{ text: "الدرس:", style: "strong" }, { text: " «الشبكة الواسعة WAN» و «HDLC و Metro Ethernet». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2021 — موعد العاجزين: السؤال 5 د، ثم بجروت صيف 2021 — موعد العاجزين: السؤال 5 هـ." }], pageId: "791381s-m39-l06-p01" },
                { id: "u27", term: "27. مفاهيم التوجيه Routing", text: [{ text: "الدرس:", style: "strong" }, { text: " «Static Route — التوجيه الثابت» و «Administrative Distance و METRIC». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2021 — موعد العاجزين: السؤال 3 د، ثم بجروت صيف 2021: السؤال 6 ج." }], pageId: "791381s-m39-l06-p02" },
                { id: "u28", term: "28. بروتوكول OSPF", text: [{ text: "الدرس:", style: "strong" }, { text: " «OSPF» و «مثال OSPF — تعريفات R1». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2023: السؤال 26، ثم بجروت صيف 2021: السؤال 6 أ." }], pageId: "791381s-m39-l06-p03" },
                { id: "u29", term: "29. بروتوكول EIGRP وجدول التوجيه", text: [{ text: "الدرس:", style: "strong" }, { text: " «EIGRP» و «show ip route». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2019: السؤال 6 ب، ثم بجروت صيف 2020: السؤال 6." }], pageId: "791381s-m39-l06-p04" },
                { id: "u30", term: "30. قوائم التحكم ACL", text: [{ text: "الدرس:", style: "strong" }, { text: " «Standard ACL» و «Extended ACL». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف موعد خاص 2022: السؤال 28، ثم بجروت صيف 2024: السؤال 26 ي د." }], pageId: "791381s-m39-l06-p05" },
              ],
            },
            {
              id: "m42-l06-p05-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي حرف في جدول التوجيه يعني OSPF؟", options: [{ id: "a", text: "E" }, { id: "b", text: "S" }, { id: "c", text: "O", correct: true }, { id: "d", text: "D" }],
                feedback: { explanation: "O لـ OSPF، و D لـ EIGRP، و S للمسار الثابت، و C للشبكة الموصولة." } },
              reviewPageId: "791381s-m29-l01-p05",
            },
          ],
        },
        {
          id: "791381s-m42-l06-p06", title: "مواضيع إضافية والوحدات 31–36", order: 6, revision: true, source: src(94, 112),
          blocks: [
            {
              id: "m42-l06-p06-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "الموضوع، ودرسه، وأسئلته", items: [
                { id: "u31", term: "التحويل NAT و PAT", text: [{ text: "الدرس:", style: "strong" }, { text: " «NAT و PAT و APIPA» و «NAT / PAT إلى الإنترنت». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2026: السؤال 25 ي أ، ثم بجروت صيف 2019: السؤال 4 د." }], pageId: "791381s-m39-l07-p09" },
                { id: "u32", term: "الدخول عن بُعد SSH و Telnet", text: [{ text: "الدرس:", style: "strong" }, { text: " «SSH» و «تأمين الوصول بكلمات المرور و SSH». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2023: السؤال 21، ثم بجروت صيف 2020: السؤال 5 ب." }], pageId: "791381s-m39-l07-p10" },
                { id: "u33", term: "عنوان الإدارة للسويتش (SVI)", text: [{ text: "الدرس:", style: "strong" }, { text: " «الواجهة SVI» و «فكرة SVI و Gateway». " }, { text: "أسئلة:", style: "strong" }, { text: " بجروت صيف 2021: السؤال 4 د، ثم بجروت صيف 2021: السؤال 5 و." }], pageId: "791381s-m40-l03-p05" },
              ],
            },
            {
              id: "m42-l06-p06-l2", origin: "teacher-enrichment", type: "list", variant: "plain", title: "الوحدات 31–36 تلخّص ما سبق. ارجع إلى صفحات مواضيعها", items: [
                { id: "i1", text: [{ text: "الأساسيات (31): المواضيع 1–8" }], pageId: "791381s-m42-l06-p01" },
                { id: "i2", text: [{ text: "النماذج والمصافحة (32 و 36): المواضيع 9 و 10 و 14" }], pageId: "791381s-m42-l06-p02" },
                { id: "i3", text: [{ text: "العنونة (33): المواضيع 2 و 3 و 4 و 8" }], pageId: "791381s-m42-l06-p01" },
                { id: "i4", text: [{ text: "الهجمات وأوامر CMD (35 و 36): المواضيع 11 و 13" }], pageId: "791381s-m42-l06-p02" },
                { id: "i5", text: [{ text: "التبديل (34): المواضيع 12 و 16–19 و 26" }], pageId: "791381s-m42-l06-p03" },
                { id: "i6", text: [{ text: "العنوان IPv6 والخدمات والحماية (33 و 35 و 36): المواضيع 21–24" }], pageId: "791381s-m42-l06-p04" },
                { id: "i7", text: [{ text: "التوجيه (35): المواضيع 27–30" }], pageId: "791381s-m42-l06-p05" },
              ],
            },
            {
              id: "m42-l06-p06-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ما وظيفة NAT؟", options: [{ id: "a", text: "يحوّل اسم الموقع إلى عنوان IP" }, { id: "b", text: "يعطي الأجهزة عناوين تلقائيًا" }, { id: "c", text: "يحوّل عناوين IP خاصة إلى عناوين عامة", correct: true }, { id: "d", text: "يشفّر كلمة المرور" }],
                feedback: { explanation: "اسم الموقع لـ DNS، والتوزيع لـ DHCP، و NAT للتحويل بين خاص وعام." } },
              reviewPageId: "791381s-m36-l01-p01",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m42-l07", title: "يوم الامتحان", order: 7,
      pages: [
        {
          id: "791381s-m42-l07-p01", title: "هل أنا جاهز؟", order: 1, revision: true, source: src(1, 112),
          blocks: [
            {
              id: "m42-l07-p01-l1", origin: "teacher-enrichment", type: "list", variant: "checklist", title: "ضع إشارة في ذهنك أمام كل ما تستطيع أن تفعله وحدك، بلا كتاب", items: [
                { id: "i1", text: [{ text: "أحوّل بين عشري وثنائي و Hex." }], pageId: "791381s-m42-l05-p01" },
                { id: "i2", text: [{ text: "أجد عنوان الشبكة وعنوان البث وعدد الأجهزة." }], pageId: "791381s-m42-l05-p02" },
                { id: "i3", text: [{ text: "أسمّي طبقات OSI السبع بالترتيب." }], pageId: "791381s-m39-l08-p01" },
                { id: "i4", text: [{ text: "أعرف منافذ البروتوكولات المشهورة." }], pageId: "791381s-m39-l08-p02" },
                { id: "i5", text: [{ text: "أكتب أوامر VLAN." }], pageId: "791381s-m40-l03-p01" },
                { id: "i6", text: [{ text: "أكتب أوامر Trunk." }], pageId: "791381s-m40-l03-p02" },
                { id: "i7", text: [{ text: "أكتب أوامر Router on a Stick." }], pageId: "791381s-m40-l03-p04" },
                { id: "i8", text: [{ text: "أكتب أوامر OSPF مع Wildcard." }], pageId: "791381s-m40-l05-p02" },
                { id: "i9", text: [{ text: "أقرأ جدول التوجيه وأختار الطريق." }], pageId: "791381s-m41-l04-p01" },
                { id: "i10", text: [{ text: "أكتب إعدادًا كاملًا على ورقة." }], pageId: "791381s-m41-l02-p04" },
                { id: "i11", text: [{ text: "أجيب عن سؤال «علّل» بسبب ونتيجة." }], pageId: "791381s-m41-l08-p03" },
                { id: "i12", text: [{ text: "أكتب ACL في المكان الصحيح." }], pageId: "791381s-m40-l05-p04" },
                { id: "i13", text: [{ text: "أفسّر مخرج أوامر show." }], pageId: "791381s-m40-l06-p01" },
              ],
            },
            {
              id: "m42-l07-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "كل سطر لا تستطيع فعله: افتح صفحته الآن، قبل أي شيء آخر." }],
            },
            {
              id: "m42-l07-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "trueFalse", prompt: "قراءة الحل بعيني تكفي لأعرف أنني أستطيع كتابته في الامتحان.", answer: false,
                feedback: { explanation: "القراءة تعطي شعورًا بالمعرفة فقط. اكتب الأوامر على ورقة ثم قارن." } },
              reviewPageId: "791381s-m00-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m42-l07-p02", title: "في قاعة الامتحان", order: 2, revision: true, source: src(1, 112),
          blocks: [
            {
              id: "m42-l07-p02-l1", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "قبل الحل", items: [
                { id: "i1", text: [{ text: "اقرأ تعليمات كل قسم: كم سؤالًا أو بندًا يجب أن تجيب؟" }] },
                { id: "i2", text: [{ text: "اقرأ الأسئلة كلها بسرعة، واختر الأسئلة التي تعرفها جيدًا." }] },
                { id: "i3", text: [{ text: "قسّم الوقت حسب النقاط: سؤال بنقاط أكثر يأخذ وقتًا أكثر." }] },
                { id: "i4", text: [{ text: "ابدأ بالسؤال الأسهل عندك." }] },
              ],
            },
            {
              id: "m42-l07-p02-l2", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "أثناء الحل", items: [
                { id: "i1", text: [{ text: "ضع خطًا تحت المطلوب: اذكر؟ علّل؟ اكتب أمرًا؟" }] },
                { id: "i2", text: [{ text: "في سؤال الرسم: اكتب على الورقة شبكة كل واجهة وقناعها قبل أن تحسب." }] },
                { id: "i3", text: [{ text: "في الأوامر: اكتب الوضع أيضًا، مثل " }, { text: "R1(config-if)#", style: "code" }, { text: "." }] },
                { id: "i4", text: [{ text: "في الحساب: اكتب الخطوات. الخطوات الصحيحة قد تعطيك جزءًا من النقاط." }] },
                { id: "i5", text: [{ text: "في «علّل»: اكتب السبب، وليس تعريفًا فقط." }] },
              ],
            },
            {
              id: "m42-l07-p02-l3", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "قبل التسليم", items: [
                { id: "i1", text: [{ text: "هل أجبت عن كل البنود المطلوبة؟" }] },
                { id: "i2", text: [{ text: "هل كل عنوان فيه أربعة أقسام، وكل قسم حتى 255؟" }] },
                { id: "i3", text: [{ text: "هل القناع أو Wildcard في مكانه الصحيح؟" }] },
                { id: "i4", text: [{ text: "هل كتبت no shutdown حيث يلزم؟" }] },
              ],
            },
            {
              id: "m42-l07-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "السؤال: «علّل لماذا لا يصل الحاسوب إلى الإنترنت». أي جواب كامل؟", options: [{ id: "a", text: "لأن هناك مشكلة" }, { id: "b", text: "لأن بوابته 192.168.2.1 ليست في شبكته 192.168.1.0/24، فلا يستطيع الوصول إليها", correct: true }, { id: "c", text: "البوابة هي عنوان الراوتر" }, { id: "d", text: "نغيّر الكابل" }],
                feedback: { explanation: "الجواب الكامل يذكر السبب من معطيات السؤال ويربطه بالنتيجة." } },
              reviewPageId: "791381s-m04-l01-p07",
            },
          ],
        },
      ],
    },
  ],
};

export default content;
