// Learning Materials — «أوراق تلخيص للمراجعة» (791381s), section 21 «IPv6 والمنافذ Ports».
//
// Verbatim conversion of booklet PDF pages 63–65 (the section header box → an opener page; each numbered sub-topic → one
// reader page). Every converted block is origin:"book": nothing is added, removed or reworded.
//
// Enrichment (docs/enterprise-791381s-enrichment-plan.md, Phase 6): teacher-enrichment blocks (visuals and the IPv6
// compression practice reused from course 791381 after checking their labels / addresses against this section, and the
// end-of-unit «تدريبات الوحدة» lesson) are ADDED after the book blocks they explain. The book blocks stay verbatim — pinned by
// the book lock (bookLock.test.ts).

import type { ContentModule, ContentSource } from "../../types";

const CID = "791381s";
const src = (pdf: number, end?: number): ContentSource =>
  end ? { kind: "book", sourceId: CID, pdfPageStart: pdf, pdfPageEnd: end } : { kind: "book", sourceId: CID, pdfPageStart: pdf };

const m21: ContentModule = {
  id: "791381s-m21",
  title: "IPv6 والمنافذ Ports",
  order: 21,
  lessons: [
    {
      id: "791381s-m21-l00",
      title: "افتتاحية الوحدة",
      order: 0,
      pages: [
        {
          id: "791381s-m21-l00-p01",
          title: "IPv6 والمنافذ Ports",
          order: 1,
          layout: "opener",
          source: src(63),
          blocks: [
            {
              id: "m21-l00-p01-opener", type: "unit-opener", origin: "book",
              unitLabel: "الدفعة الخامسة · كتاب ص 166–168", unitNumber: "21", title: "IPv6 والمنافذ Ports",
              subtitle: "كيف نكتب عنوان IPv6 ونختصره؟ وما أرقام المنافذ المهمة؟",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m21-l01",
      title: "IPv6 والمنافذ Ports",
      order: 1,
      pages: [
        {
          id: "791381s-m21-l01-p01",
          title: "IPv6 — عنوان الجيل الجديد",
          order: 1,
          source: src(63, 64),
          blocks: [
            {
              id: "m21-l01-p01-def", type: "text", origin: "book",
              spans: [{ text: "IPv6 رقم مميّز لكل جهاز متصل بالشبكة، مثل IPv4 لكنه أطول بكثير.", style: "strong" }],
            },
            {
              id: "m21-l01-p01-intro", type: "text", origin: "book",
              spans: [{ text: "عدد الأجهزة في العالم أصبح كبيرًا جدًا، وعناوين IPv4 لم تعد تكفي. لذلك جاء IPv6 بعدد هائل من العناوين يكفي كل أجهزة العالم." }],
            },
            {
              id: "m21-l01-p01-table", type: "table", origin: "book",
              headers: ["", "IPv4", "IPv6"],
              rows: [
                ["الطول", "32 بت", "128 بت"],
                ["طريقة الكتابة", "عشري، 4 أقسام بينها نقاط", "سادس عشري (Hex)، 8 أقسام بينها نقطتان (:)"],
                ["مثال", "192.168.1.5", "2001:db8::1"],
              ],
              columnDirs: ["rtl", "rtl", "ltr"],
            },
            {
              // ENRICHMENT: SVG of the table's «الطول» row — a 32-bit bar against a 128-bit bar, written in Hex.
              id: "m21-l01-p01-v-length", type: "visual", origin: "teacher-enrichment",
              visualId: "791381/m21/ipv6-anatomy", motion: false,
              source: src(63, 64),
              title: "مخطط: طول IPv4 مقابل طول IPv6",
              alt: "شريطان: شريط قصير لـ IPv4 مكتوب فيه «32 بت»، وشريط أطول بأربع مرات لـ IPv6 مكتوب فيه «128 بت = 4 مرات 32». تحتهما أن IPv6 يُكتب بالنظام السادس عشر Hexadecimal، ورموزه الستة عشر: 0 1 2 3 4 5 6 7 8 9 a b c d e f.",
              caption: "IPv4 = 32 بت · IPv6 = 128 بت، لذلك IPv6 أطول بأربع مرات. ونكتبه بالسادس عشري (Hex) حتى تكون كتابته أقصر.",
            },
            {
              id: "m21-l01-p01-remember", type: "callout", origin: "book", kind: "remember", title: "تذكّر",
              spans: [
                { text: "IPv4\u200F = " },
                { text: "32", style: "strong" },
                { text: " بت · IPv6\u200F = " },
                { text: "128", style: "strong" },
                { text: " بت. وكل قسم في IPv6 فيه 4 رموز Hex (مثل 0db8)." },
              ],
            },
            {
              id: "m21-l01-p01-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "هل العنوان قانوني؟", style: "strong" }, { text: " الرموز من 0 إلى 9 ومن A إلى F فقط، وحتى 4 رموز في كل قسم، والعلامة " }, { text: "::", style: "code" }, { text: " مرة واحدة على الأكثر، و8 أقسام إذا لم توجد " }, { text: "::", style: "code" }, { text: "." }],
            },
          ],
        },
        {
          id: "791381s-m21-l01-p02",
          title: "اختصار عنوان IPv6",
          order: 2,
          source: src(64),
          blocks: [
            {
              id: "m21-l01-p02-intro", type: "text", origin: "book",
              spans: [{ text: "عنوان IPv6 طويل جدًا، لذلك نختصره بقاعدتين بسيطتين:" }],
            },
            {
              id: "m21-l01-p02-rules", type: "list", origin: "book", variant: "ordered",
              items: [
                {
                  id: "m21-l01-p02-r1",
                  text: [{ text: "نحذف الأصفار في بداية كل قسم:", style: "strong" }, { text: " db8 \u200F→\u200F 0db8 و 42 \u200F→\u200F 0042." }],
                },
                {
                  id: "m21-l01-p02-r2",
                  text: [
                    { text: "نستبدل الأقسام المتتالية التي كلها أصفار بـ ::", style: "strong" },
                    { text: " — مرة واحدة فقط في العنوان." },
                  ],
                },
              ],
            },
            {
              id: "m21-l01-p02-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "نحذف الأصفار " }, { text: "من بداية القسم فقط", style: "strong" }, { text: ": " }, { text: "0200", style: "code" }, { text: " تصبح " }, { text: "200", style: "code" }, { text: " وليس 2، و" }, { text: "400F", style: "code" }, { text: " تبقى كما هي. والقسم " }, { text: "0000", style: "code" }, { text: " يصبح " }, { text: "0", style: "code" }, { text: "." }],
            },
            { id: "m21-l01-p02-h-solved", type: "heading", origin: "book", level: 4, text: "مثال محلول خطوة خطوة" },
            {
              id: "m21-l01-p02-solved", type: "table", origin: "book",
              headers: ["الكامل", "2001:0db8:0000:0000:0000:ff00:0042:8329"],
              rows: [
                ["بعد القاعدة 1", "2001:db8:0:0:0:ff00:42:8329"],
                ["بعد القاعدة 2", "2001:db8::ff00:42:8329"],
              ],
              columnDirs: ["rtl", "ltr"],
            },
            { id: "m21-l01-p02-h-more", type: "heading", origin: "book", level: 3, text: "أمثلة أخرى" },
            {
              id: "m21-l01-p02-more", type: "table", origin: "book",
              headers: ["العنوان المختصر", "العنوان الكامل"],
              rows: [
                ["fe80::202:b3ff:fe1e:8329", "fe80:0000:0000:0000:0202:b3ff:fe1e:8329"],
                ["2a00:8640::200:23ff:fe10:8329", "2a00:8640:0000:0000:0200:23ff:fe10:8329"],
              ],
              columnDirs: ["ltr", "ltr"],
            },
            {
              id: "m21-l01-p02-warning", type: "callout", origin: "book", kind: "warning", title: "انتبه",
              spans: [
                { text: "نستعمل :: " },
                { text: "مرة واحدة فقط", style: "strong" },
                { text: " في العنوان، وإلا لن نعرف كم صفرًا حذفنا في كل مكان." },
              ],
            },
            {
              // ENRICHMENT: practice — the student shortens the page's own three full addresses (the solved example and the two
              // «أمثلة أخرى» rows), checked offline against the booklet's exact short form.
              id: "m21-l01-p02-sim-compress", type: "simulation", origin: "teacher-enrichment",
              simulationType: "ipv6-compress", version: 1,
              title: "تدرّب: اختصر العنوان الكامل",
              description: "يظهر لك العنوان الكامل؛ اكتب شكله المختصر كما في الصفحة ثم اضغط «تحقّق». التحقق يتم محليًا وبدون تصحيح أو حفظ، ويُتجاهل اختلاف حجم الأحرف والمسافات المحيطة. أول ثلاثة أمثلة هي أمثلة الصفحة، وبعدها عنوانان جديدان. تلميحان يذكّرانك بالقاعدتين دون كشف الإجابة.",
              source: src(64),
              capabilities: { fullscreen: true, reset: true, interactive: true },
              fallback: { text: "تدريب اختصار IPv6: نحذف الأصفار في بداية كل قسم، ثم نستبدل الأقسام المتتالية التي كلها أصفار بـ :: مرة واحدة فقط." },
              config: {
                examples: [
                  { long: "2001:0db8:0000:0000:0000:ff00:0042:8329", short: "2001:db8::ff00:42:8329" },
                  { long: "fe80:0000:0000:0000:0202:b3ff:fe1e:8329", short: "fe80::202:b3ff:fe1e:8329" },
                  { long: "2a00:8640:0000:0000:0200:23ff:fe10:8329", short: "2a00:8640::200:23ff:fe10:8329" },
                  { long: "fd15:0db8:0000:0000:0700:0004:400f:572b", short: "fd15:db8::700:4:400f:572b" },
                  { long: "2001:0db8:0000:0000:0000:0000:0000:0001", short: "2001:db8::1" },
                ],
              },
            },
            {
              id: "m21-l01-p02-clar2", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "إذا وُجدت سلسلتا أصفار، نضع " }, { text: "::", style: "code" }, { text: " مكان الأطول، ونكتب في الثانية " }, { text: "0", style: "code" }, { text: " لكل قسم. مثال: " }, { text: "2001:0db8:0000:0000:0001:0000:0000:0000", style: "code" }, { text: " يصبح " }, { text: "2001:db8:0:0:1::", style: "code" }, { text: "." }],
            },
            {
              id: "m21-l01-p02-clar3", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "من المختصر إلى الكامل:", style: "strong" }, { text: " نعدّ الأقسام المكتوبة، ونضع مكان " }, { text: "::", style: "code" }, { text: " أقسام " }, { text: "0000", style: "code" }, { text: " حتى يصبح العدد 8، ثم نكمل كل قسم إلى 4 رموز. مثال: " }, { text: "2001:db8::1", style: "code" }, { text: " فيه 3 أقسام، إذن نضيف 5: " }, { text: "2001:0db8:0000:0000:0000:0000:0000:0001", style: "code" }, { text: "." }],
            },
            {
              id: "m21-l01-p02-clar4", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "مثالان على حذف الأصفار من بداية القسم: " }, { text: "0db8", style: "code" }, { text: " تصبح " }, { text: "db8", style: "code" }, { text: "، و " }, { text: "0042", style: "code" }, { text: " تصبح " }, { text: "42", style: "code" }, { text: "." }],
            },
          ],
        },
        {
          id: "791381s-m21-l01-p03",
          title: "المنافذ المهمة Ports",
          order: 3,
          source: src(64, 65),
          blocks: [
            {
              id: "m21-l01-p03-def", type: "text", origin: "book",
              spans: [{ text: "المنفذ (Port) رقم يساعد الجهاز أن يعرف لأي خدمة وصلت البيانات.", style: "strong" }],
            },
            {
              id: "m21-l01-p03-intro", type: "text", origin: "book",
              spans: [{ text: "عنوان IP يوصل البيانات إلى الجهاز الصحيح، ورقم المنفذ يوصلها إلى البرنامج الصحيح داخل الجهاز — مثل رقم البناية (IP) ورقم الشقة (Port)." }],
            },
            {
              id: "m21-l01-p03-table", type: "table", origin: "book",
              headers: ["Port", "الخدمة", "الاستخدام"],
              rows: [
                ["80", "HTTP", "تصفّح مواقع الويب"],
                ["443", "HTTPS", "تصفّح آمن"],
                ["25", "SMTP", "إرسال البريد"],
                ["110", "POP3", "استقبال البريد"],
                ["143", "IMAP", "استقبال البريد"],
                ["22", "SSH", "اتصال آمن للتحكّم عن بُعد"],
                ["23", "Telnet", "اتصال غير آمن للتحكّم عن بُعد"],
                ["21", "FTP", "نقل الملفات"],
                ["53", "DNS", "تحويل اسم الموقع إلى IP"],
              ],
              columnDirs: ["ltr", "rtl", "rtl"],
            },
            {
              id: "m21-l01-p03-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "أضف إلى الجدول DHCP: المنفذ 67 للخادم و68 للجهاز. وفي FTP المنفذ 21 للأوامر و20 لنقل الملف. و" }, { text: "POP3", style: "strong" }, { text: " ينزّل الرسائل إلى الجهاز، أما " }, { text: "IMAP", style: "strong" }, { text: " فيُبقيها على الخادم فنراها من كل الأجهزة." }],
            },
            {
              // ENRICHMENT: SVG of the table — the same nine services and port numbers as cards.
              id: "m21-l01-p03-v-ports", type: "visual", origin: "teacher-enrichment",
              visualId: "791381/m21/well-known-ports", motion: false,
              source: src(64, 65),
              title: "مخطط: المنافذ المهمة وأرقامها",
              alt: "تسع بطاقات، في كل بطاقة اسم خدمة ورقم منفذها وعملها. HTTP 80: تصفّح. HTTPS 443: تصفّح آمن. DNS 53: اسم الموقع إلى IP. SSH 22: اتصال آمن. Telnet 23: اتصال غير آمن. FTP 21: نقل ملفات. SMTP 25: إرسال بريد. POP3 110: استقبال بريد. IMAP 143: استقبال بريد.",
              caption: "رقم المنفذ يوصل البيانات إلى البرنامج الصحيح داخل الجهاز: HTTP 80 · HTTPS 443 · SSH 22 · Telnet 23 · DNS 53.",
            },
            {
              id: "m21-l01-p03-example", type: "callout", origin: "book", kind: "tip", title: "مثال",
              spans: [
                { text: "عندما تفتح موقعًا يبدأ بـ " },
                { text: "https://", dir: "ltr" },
                { text: " يتصل المتصفح بالخادم على المنفذ " },
                { text: "443", style: "strong" },
                { text: "." },
              ],
            },
            {
              id: "m21-l01-p03-memo", type: "callout", origin: "book", kind: "remember", title: "طريقة للحفظ",
              spans: [
                { text: "احفظ الأزواج المتقاربة: " },
                { text: "SSH 22", style: "strong" },
                { text: " و " },
                { text: "Telnet 23", style: "strong" },
                { text: " (الآمن قبل غير الآمن) · " },
                { text: "HTTP 80", style: "strong" },
                { text: " و " },
                { text: "HTTPS 443", style: "strong" },
                { text: "." },
              ],
            },
          ],
        },
      ],
    },
    {
      // «تدريبات الوحدة» — ADDED enrichment: an end-of-unit exercise page after the booklet's own pages. Every question is
      // answered by the section's printed text above (the explanation quotes it). The book pages are unchanged (book lock).
      id: "791381s-m21-l02",
      title: "تدريبات الوحدة",
      order: 2,
      pages: [
        {
          id: "791381s-m21-l02-p01",
          title: "تدريبات الوحدة: IPv6 والمنافذ Ports",
          order: 1,
          layout: "practice",
          source: src(63, 65),
          blocks: [
            {
              id: "m21-l02-p01-q01", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "كم بتًا طول عنوان IPv6؟",
                options: [{ id: "a", text: "32 بت" }, { id: "b", text: "64 بت" }, { id: "c", text: "128 بت", correct: true }, { id: "d", text: "256 بت" }],
                feedback: { explanation: "من الجدول: طول IPv4 هو 32 بت، وطول IPv6 هو 128 بت. تذكّر: IPv4 = 32 بت · IPv6 = 128 بت." },
              },
            },
            {
              id: "m21-l02-p01-q02", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "كم قسمًا في عنوان IPv6 الكامل؟",
                options: [{ id: "a", text: "8 أقسام بينها نقطتان (:)", correct: true }, { id: "b", text: "4 أقسام بينها نقاط" }, { id: "c", text: "6 أقسام بينها نقطتان (:)" }, { id: "d", text: "16 قسمًا بينها نقاط" }],
                feedback: { explanation: "من الجدول: IPv6 يُكتب بالسادس عشري (Hex) في 8 أقسام بينها نقطتان (:)، وكل قسم فيه 4 رموز Hex (مثل 0db8)." },
              },
            },
            {
              id: "m21-l02-p01-q03", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "IPv4 يُكتب بالنظام العشري في 4 أقسام بينها نقاط، مثل 192.168.1.5.", answer: true, feedback: { explanation: "من الجدول: طريقة كتابة IPv4 «عشري، 4 أقسام بينها نقاط»، ومثاله 192.168.1.5." } },
            },
            {
              id: "m21-l02-p01-q04", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "ماذا يصبح العنوان 2001:0db8:0000:0000:0000:ff00:0042:8329 بعد القاعدة 1 فقط (حذف الأصفار في بداية كل قسم)؟",
                options: [{ id: "a", text: "2001:db8::ff00:42:8329" }, { id: "b", text: "2001:db8:0:0:0:ff00:42:8329", correct: true }, { id: "c", text: "2001:0db8::ff00:0042:8329" }, { id: "d", text: "2001:db8:ff00:42:8329" }],
                feedback: { explanation: "المثال المحلول: بعد القاعدة 1 يصبح 2001:db8:0:0:0:ff00:42:8329، وبعد القاعدة 2 يصبح 2001:db8::ff00:42:8329." },
              },
            },
            {
              id: "m21-l02-p01-q05", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "ما الشكل المختصر للعنوان fe80:0000:0000:0000:0202:b3ff:fe1e:8329؟",
                options: [{ id: "a", text: "fe80::0202:b3ff::8329" }, { id: "b", text: "fe80:202:b3ff:fe1e:8329" }, { id: "c", text: "fe80::202:b3ff:fe1e::8329" }, { id: "d", text: "fe80::202:b3ff:fe1e:8329", correct: true }],
                feedback: { explanation: "من جدول «أمثلة أخرى»: fe80:0000:0000:0000:0202:b3ff:fe1e:8329 يُختصر إلى fe80::202:b3ff:fe1e:8329 — الأقسام الصفرية المتتالية تصبح :: مرة واحدة، و 0202 يصبح 202." },
              },
            },
            {
              id: "m21-l02-p01-q06", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "يمكن استعمال :: أكثر من مرة في العنوان الواحد.", answer: false, feedback: { explanation: "انتبه: نستعمل :: مرة واحدة فقط في العنوان، وإلا لن نعرف كم صفرًا حذفنا في كل مكان." } },
            },
            {
              id: "m21-l02-p01-q07", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "ordering", prompt: "رتّب مراحل اختصار العنوان في المثال المحلول، من العنوان الكامل إلى المختصر:",
                items: [
                  { id: "r2", text: "2001:db8::ff00:42:8329" },
                  { id: "full", text: "2001:0db8:0000:0000:0000:ff00:0042:8329" },
                  { id: "r1", text: "2001:db8:0:0:0:ff00:42:8329" },
                ],
                order: ["full", "r1", "r2"],
                feedback: { explanation: "المثال المحلول خطوة خطوة: الكامل 2001:0db8:0000:0000:0000:ff00:0042:8329، ثم بعد القاعدة 1: 2001:db8:0:0:0:ff00:42:8329، ثم بعد القاعدة 2: 2001:db8::ff00:42:8329." },
              },
            },
            {
              id: "m21-l02-p01-q08", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "wordBank", prompt: "أكمل تشبيه الكتاب من مخزن الكلمات:",
                segments: ["عنوان IP يوصل البيانات إلى ", { blank: "b1" }, " الصحيح، ورقم المنفذ يوصلها إلى ", { blank: "b2" }, " الصحيح داخل الجهاز — مثل رقم ", { blank: "b3" }, " (IP) ورقم ", { blank: "b4" }, " (Port)."],
                bank: ["الشقة", "الجهاز", "الشارع", "البناية", "البرنامج"],
                answers: { b1: "الجهاز", b2: "البرنامج", b3: "البناية", b4: "الشقة" },
                feedback: { explanation: "عنوان IP يوصل البيانات إلى الجهاز الصحيح، ورقم المنفذ يوصلها إلى البرنامج الصحيح داخل الجهاز — مثل رقم البناية (IP) ورقم الشقة (Port)." },
              },
            },
            {
              id: "m21-l02-p01-q09", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "matching", prompt: "صِل كل رقم منفذ بخدمته:",
                left: [
                  { id: "p80", text: "80" },
                  { id: "p443", text: "443" },
                  { id: "p22", text: "22" },
                  { id: "p23", text: "23" },
                  { id: "p21", text: "21" },
                  { id: "p53", text: "53" },
                ],
                right: [
                  { id: "r1", text: "SSH" },
                  { id: "r2", text: "DNS" },
                  { id: "r3", text: "HTTP" },
                  { id: "r4", text: "FTP" },
                  { id: "r5", text: "Telnet" },
                  { id: "r6", text: "HTTPS" },
                ],
                pairs: { p80: "r3", p443: "r6", p22: "r1", p23: "r5", p21: "r4", p53: "r2" },
                feedback: { explanation: "من جدول المنافذ: 80 HTTP · 443 HTTPS · 22 SSH · 23 Telnet · 21 FTP · 53 DNS." },
              },
            },
            {
              id: "m21-l02-p01-q10", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "classify", prompt: "صنّف خدمات البريد حسب عمود «الاستخدام» في الجدول:",
                groups: [{ id: "send", text: "إرسال البريد" }, { id: "recv", text: "استقبال البريد" }],
                items: [
                  { id: "pop3", text: "POP3 (110)" },
                  { id: "smtp", text: "SMTP (25)" },
                  { id: "imap", text: "IMAP (143)" },
                ],
                assign: { pop3: "recv", smtp: "send", imap: "recv" },
                feedback: { explanation: "من الجدول: 25 SMTP لإرسال البريد، و 110 POP3 و 143 IMAP لاستقبال البريد." },
              },
            },
            {
              id: "m21-l02-p01-q11", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "عندما تفتح موقعًا يبدأ بـ https://، على أي منفذ يتصل المتصفح بالخادم؟",
                options: [{ id: "a", text: "443", correct: true }, { id: "b", text: "80" }, { id: "c", text: "22" }, { id: "d", text: "53" }],
                feedback: { explanation: "مثال الصفحة: عندما تفتح موقعًا يبدأ بـ https:// يتصل المتصفح بالخادم على المنفذ 443 (HTTPS — تصفّح آمن)." },
              },
            },
            {
              id: "m21-l02-p01-q12", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "أي منفذ يستعمله الاتصال غير الآمن للتحكّم عن بُعد؟",
                options: [{ id: "a", text: "22" }, { id: "b", text: "23", correct: true }, { id: "c", text: "443" }, { id: "d", text: "21" }],
                feedback: { explanation: "من الجدول: 23 Telnet اتصال غير آمن للتحكّم عن بُعد، و 22 SSH اتصال آمن. طريقة للحفظ: SSH 22 و Telnet 23 (الآمن قبل غير الآمن)." },
              },
            },
            // Phase 8C-3 — an advanced exam item (private store api/src/data/learning-exam-items/791381s.json; the official grader judges it).
            { id: "m21-l02-p01-x-adv-ports", type: "exam-item", origin: "teacher-enrichment", itemId: "m21-adv-ports", label: "تدريب متقدّم: IPv6 والمنافذ" },
            { id: "m21-l02-p01-lib-t18", type: "library-training", origin: "teacher-enrichment", trainingId: "T18", label: "تدريب 18", requiredModuleId: "791381s-m21" },
            {
              id: "m21-l02-p01-rv1", origin: "teacher-enrichment", revision: true, type: "list", variant: "plain", title: "بعد التدريب", items: [
                { id: "i1", text: [{ text: "بطاقة المراجعة السريعة" }], pageId: "791381s-m39-l05-p02" },
                { id: "i2", text: [{ text: "الأوامر الجاهزة" }], pageId: "791381s-m40-l05-p05" },
                { id: "i3", text: [{ text: "تدريب إضافي ومراجعة" }], pageId: "791381s-m41-l06-p01" },
                { id: "i4", text: [{ text: "مختبر: ابنِ الشبكة بنفسك" }], pageId: "791381s-m38-l03-p02" },
                { id: "i5", text: [{ text: "الدرس الكامل وأسئلة البجروت" }], pageId: "791381s-m42-l06-p04" },
              ],
            },
          ],
        },
      ],
    },
  ],
};

export default m21;
