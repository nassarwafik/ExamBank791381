// Learning Materials — «أوراق تلخيص للمراجعة» (791381s), section 8 «أنواع الرسائل».
//
// Verbatim conversion of booklet PDF pages 25–27 (the section header box → an opener page; each numbered sub-topic → one
// reader page). Every converted block is origin:"book": nothing is added, removed or reworded; bold runs are `strong`, monospace
// runs are `code`, printed box labels are the callout titles. The drawing above the Unicast/Multicast/Broadcast cards is
// a crop of the booklet itself.
//
// Enrichment (docs/enterprise-791381s-enrichment-plan.md, Phases 2–4): teacher-enrichment blocks (visuals / activities reused from
// course 791381 after checking their labels against this section, and the end-of-unit «تدريبات الوحدة» lesson) are ADDED after the
// book blocks they explain. The book blocks above stay verbatim — pinned by the book lock (bookLock.test.ts).

import type { ContentModule, ContentSource } from "../../types";

const CID = "791381s";
const src = (pdf: number, end?: number): ContentSource =>
  end ? { kind: "book", sourceId: CID, pdfPageStart: pdf, pdfPageEnd: end } : { kind: "book", sourceId: CID, pdfPageStart: pdf };

const m08: ContentModule = {
  id: "791381s-m08",
  title: "أنواع الرسائل",
  order: 8,
  lessons: [
    {
      id: "791381s-m08-l00",
      title: "افتتاحية الوحدة",
      order: 0,
      pages: [
        {
          id: "791381s-m08-l00-p01",
          title: "أنواع الرسائل",
          order: 1,
          layout: "opener",
          source: src(25),
          blocks: [
            {
              id: "m08-l00-p01-opener", type: "unit-opener", origin: "book",
              unitLabel: "الدفعة الثانية · الوحدة الثامنة · كتاب ص 66–75", unitNumber: "08", title: "أنواع الرسائل",
              subtitle: "ما الفرق بين رسالة لجهاز واحد، لمجموعة، أو للجميع؟",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m08-l01",
      title: "أنواع الرسائل",
      order: 1,
      pages: [
        {
          id: "791381s-m08-l01-p01",
          title: "البث (Broadcast) بالتفصيل",
          order: 1,
          source: src(25, 26),
          blocks: [
            {
              id: "m08-l01-p01-lead", type: "text", origin: "book",
              spans: [{ text: "كل رسالة في الشبكة لها مرسِل واحد، لكن عدد المستقبِلين يختلف: جهاز واحد، أو مجموعة، أو كل الأجهزة." }],
            },
            {
              id: "m08-l01-p01-drawing", type: "diagram", origin: "book",
              src: "/learning-assets/791381s/2d44d84037488cb1.png",
              alt: "ثلاث رسومات، في كل منها Switch فوق ثلاثة حواسيب: في الأولى سهم إلى الحاسوب الأوسط فقط والعلامات تحت الحواسيب ✗ ✓ ✗؛ في الثانية سهمان إلى حاسوبين وخط متقطع إلى الأوسط والعلامات ✓ ✗ ✓؛ في الثالثة خطوط إلى الحواسيب الثلاثة والعلامات ✓ ✓ ✓.",
            },
            {
              id: "m08-l01-p01-cards", type: "list", origin: "book", variant: "cards",
              items: [
                {
                  id: "m08-l01-p01-c1", term: "Unicast · رسالة فردية",
                  text: [{ text: "من جهاز واحد ← إلى " }, { text: "جهاز واحد", style: "strong" }, { text: " محدّد. " }, { text: "مثال:", style: "strong" }, { text: " تصفّح موقع." }],
                },
                {
                  id: "m08-l01-p01-c2", term: "Multicast · رسالة لمجموعة",
                  text: [{ text: "من جهاز واحد ← إلى " }, { text: "مجموعة محدّدة", style: "strong" }, { text: ". " }, { text: "مثال:", style: "strong" }, { text: " بث فيديو لمجموعة مشتركين." }],
                },
                {
                  id: "m08-l01-p01-c3", term: "Broadcast · رسالة للجميع (بث)",
                  text: [{ text: "من جهاز واحد ← إلى " }, { text: "جميع الأجهزة", style: "strong" }, { text: " في الشبكة. " }, { text: "مثال:", style: "strong" }, { text: " البحث عن جهاز أو خدمة." }],
                },
              ],
            },
            {
              id: "m08-l01-p01-memo", type: "text", origin: "book",
              spans: [{ text: "الفرق هو عدد الأجهزة التي تستقبل الرسالة: واحد · مجموعة · الجميع", style: "strong" }],
            },
            {
              // ENRICHMENT — simulation / message-delivery / v1 (reused from 791381-m12): the booklet drawing's three
              // cases (Switch over three computers: the middle one only · the two outer ones · all three) plus the
              // page's own point that the router does not pass the broadcast to another network.
              id: "m08-l01-p01-sim", type: "simulation", origin: "teacher-enrichment",
              simulationType: "message-delivery", version: 1,
              title: "جرّب: من يستقبل الرسالة؟",
              description: "اختر نوع الرسالة ثم اضغط «أرسل الرسالة» وعدّ الأجهزة التي تستقبلها.",
              source: src(25, 26),
              capabilities: { fullscreen: true, reset: true, replay: true, animated: true, interactive: true },
              fallback: { text: "Unicast: من جهاز واحد إلى جهاز واحد محدّد. Multicast: من جهاز واحد إلى مجموعة محدّدة. Broadcast: من جهاز واحد إلى جميع الأجهزة في الشبكة، والراوتر لا يمرّر البث بين الشبكات فيبقى داخل الشبكة نفسها. الفرق هو عدد الأجهزة التي تستقبل الرسالة: واحد · مجموعة · الجميع." },
              config: {
                sender: "PC1", receivers: ["PC2", "PC3", "PC4"], switchLabel: "Switch",
                unicast: { target: "PC3", caption: "Unicast: من جهاز واحد إلى جهاز واحد محدّد." },
                multicast: { group: ["PC2", "PC4"], caption: "Multicast: من جهاز واحد إلى مجموعة محدّدة فقط." },
                broadcast: { caption: "Broadcast: إلى جميع الأجهزة في الشبكة، والراوتر لا يمرّر البث بين الشبكات.", router: { label: "Router", stopLabel: "يتوقّف هنا", outside: "شبكة أخرى" } },
                receivesLabel: "يستقبل", notLabel: "لا يستقبل", localLabel: "الشبكة نفسها",
              },
            },
            {
              id: "m08-l01-p01-intro", type: "text", origin: "book",
              spans: [{ text: "البث مثل إعلان في مكبّر الصوت في المدرسة: كل الطلاب في المدرسة يسمعونه، لكنه لا يصل إلى مدرسة أخرى." }],
            },
            {
              id: "m08-l01-p01-points", type: "list", origin: "book", variant: "plain",
              items: [
                { id: "m08-l01-p01-pt1", text: [{ text: "مفيد عند " }, { text: "البحث عن جهاز أو خدمة", style: "strong" }, { text: " في الشبكة." }] },
                { id: "m08-l01-p01-pt2", text: [{ text: "يزيد حركة المرور داخل الشبكة، لذلك يُستخدم بشكل محدود." }] },
                { id: "m08-l01-p01-pt3", text: [{ text: "الراوتر لا يمرّر البث", style: "strong" }, { text: " بين الشبكات، فيبقى داخل الشبكة نفسها." }] },
                {
                  id: "m08-l01-p01-pt4",
                  text: [{ text: "في البث يكون MAC الهدف: " }, { text: "FF:FF:FF:FF:FF:FF", style: "code" }, { text: " ومعناه: «أرسل الرسالة لكل الأجهزة في الشبكة المحلية»." }],
                },
              ],
            },
            { id: "m08-l01-p01-ip-h", type: "heading", origin: "book", level: 3, text: "كيف نعرف عنوان البث (Broadcast) في IP؟" },
            {
              id: "m08-l01-p01-ip-def", type: "text", origin: "book",
              spans: [{ text: "نكتب 255 في كل أقسام جزء الجهاز.", style: "strong" }],
            },
            {
              id: "m08-l01-p01-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "هذه القاعدة للأقنعة " }, { text: "/8", style: "code" }, { text: " و" }, { text: "/16", style: "code" }, { text: " و" }, { text: "/24", style: "code" }, { text: ". وعندما لا يعرف الجهاز شبكته بعد، مثل حاسوب يبحث عن خادم DHCP، يستعمل عنوان البث العام " }, { text: "255.255.255.255", style: "code" }, { text: "." }],
            },
            {
              id: "m08-l01-p01-clar2", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "مع قناع آخر نضع 1 في كل بتات الجهاز. مثال: الشبكة " }, { text: "192.168.1.0/26", style: "code" }, { text: ": بقي 6 بتات للجهاز، فعنوان البث " }, { text: "192.168.1.63", style: "code" }, { text: ". الطريقة كاملة في صفحة «حساب الشبكة» في الاستعداد للامتحان." }],
            },
            {
              id: "m08-l01-p01-ip-table", type: "table", origin: "book",
              headers: ["عنوان الشبكة", "القناع", "عنوان البث"],
              rows: [
                ["192.168.10.0", "/24", "192.168.10.255"],
                ["172.18.20.0", "/24", "172.18.20.255"],
                ["192.168.0.0", "/16", "192.168.255.255"],
                ["172.30.0.0", "/16", "172.30.255.255"],
                ["10.0.0.0", "/8", "10.255.255.255"],
              ],
              columnDirs: ["ltr", "ltr", "ltr"],
            },
            {
              id: "m08-l01-p01-ip-rule", type: "text", origin: "book",
              spans: [
                { text: "القاعدة:", style: "strong" },
                { text: " في 24/ آخر رقم 255 · في 16/ آخر رقمين 255.255 · في 8/ آخر ثلاثة أرقام 255.255.255" },
              ],
            },
            {
              // ENRICHMENT — interactive-diagram / broadcast-address / v1 (reused from 791381-m12): the examples are the
              // booklet's five table rows; the practice items are three of those same rows (no invented network).
              id: "m08-l01-p01-builder", type: "interactive-diagram", origin: "teacher-enrichment",
              interactionType: "broadcast-address", version: 1,
              title: "ابنِ عنوان البث (Broadcast)",
              description: "اختر شبكة من أمثلة الجدول لترى أقسام الشبكة وأقسام الجهاز، ثم في التدريب اجعل أقسام الجهاز 255 واضغط «تحقّق».",
              source: src(25, 26),
              capabilities: { fullscreen: true, reset: true, interactive: true },
              fallback: { text: "لإيجاد عنوان البث في IP نكتب 255 في كل أقسام جزء الجهاز. أمثلة الجدول: 192.168.10.0 /24 يصبح 192.168.10.255؛ 172.18.20.0 /24 يصبح 172.18.20.255؛ 192.168.0.0 /16 يصبح 192.168.255.255؛ 172.30.0.0 /16 يصبح 172.30.255.255؛ 10.0.0.0 /8 يصبح 10.255.255.255." },
              config: {
                examples: [
                  { network: "192.168.10.0", prefix: 24 },
                  { network: "172.18.20.0", prefix: 24 },
                  { network: "192.168.0.0", prefix: 16 },
                  { network: "172.30.0.0", prefix: 16 },
                  { network: "10.0.0.0", prefix: 8 },
                ],
                // Practice uses the booklet's own table rows (no invented network): build each broadcast address yourself.
                practice: [
                  { network: "172.18.20.0", prefix: 24 },
                  { network: "172.30.0.0", prefix: 16 },
                  { network: "10.0.0.0", prefix: 8 },
                ],
                networkLabel: "شبكة", hostLabel: "جهاز",
                rule: "نكتب 255 في كل أقسام جزء الجهاز.",
              },
            },
            { id: "m08-l01-p01-protocols-h", type: "heading", origin: "book", level: 3, text: "بروتوكولات تستعمل البث" },
            {
              id: "m08-l01-p01-protocols", type: "table", origin: "book",
              headers: ["البروتوكول", "متى يستعمل البث؟"],
              rows: [
                ["ARP", "عندما يبحث الجهاز عن عنوان MAC لجهاز داخل نفس الشبكة."],
                ["DHCP", "عندما يبحث الجهاز عن خادم DHCP ليحصل على عنوان IP."],
                ["RIP", "لإعلان جداول التوجيه: الإصدار الأول يستعمل Broadcast، والثاني Multicast."],
              ],
            },
          ],
        },
        {
          id: "791381s-m08-l01-p02",
          title: "مبنى الرسالة في الشبكة",
          order: 2,
          source: src(27),
          blocks: [
            {
              id: "m08-l01-p02-intro", type: "text", origin: "book",
              spans: [{ text: "مثل الرسالة بالبريد: نكتب عنوان المرسِل وعنوان المستقبِل، حتى تصل الرسالة ويعرف المستقبِل ممّن جاءت." }],
            },
            {
              id: "m08-l01-p02-four", type: "text", origin: "book",
              spans: [{ text: "حتى تصل الرسالة للهدف الصحيح، تحمل معها 4 عناوين:" }],
            },
            {
              id: "m08-l01-p02-table", type: "table", origin: "book",
              headers: ["", "المرسِل (المصدر)", "المستقبِل (الهدف)"],
              rows: [
                ["IP", "IP المصدر = عنوان الجهاز المرسِل", "IP الهدف = عنوان الجهاز المستقبِل"],
                ["MAC", "MAC المصدر = كرت شبكة المرسِل", "MAC الهدف = كرت شبكة المستقبِل"],
              ],
            },
            {
              id: "m08-l01-p02-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "MAC الهدف هو كرت المستقبِل فقط إذا كان الجهازان في الشبكة نفسها.", style: "strong" }, { text: " إذا كان الهدف في شبكة أخرى، مثل موقع في الإنترنت، يبقى IP الهدف عنوان الجهاز البعيد، لكن MAC الهدف هو MAC البوابة (الراوتر)." }],
            },
            {
              id: "m08-l01-p02-cases", type: "list", origin: "book", variant: "plain",
              items: [
                { id: "m08-l01-p02-cs1", text: [{ text: "في رسالة Unicast:", style: "strong" }, { text: " مصدر واحد وهدف واحد محدّد، فتُملأ الحقول الأربعة بعناوين معروفة." }] },
                {
                  id: "m08-l01-p02-cs2",
                  text: [
                    { text: "في رسالة Broadcast:", style: "strong" },
                    { text: " لا يوجد هدف واحد، فيكون MAC الهدف " },
                    { text: "FF:FF:FF:FF:FF:FF", style: "code" },
                    { text: ". والرسالة تبقى داخل نفس مجال البث (Broadcast Domain)، والراوتر يفصل بين مجالات البث." },
                  ],
                },
              ],
            },
          ],
        },
        {
          id: "791381s-m08-l01-p03",
          title: "وحدات التخزين",
          order: 3,
          source: src(27),
          blocks: [
            {
              id: "m08-l01-p03-def", type: "text", origin: "book",
              spans: [{ text: "وحدات التخزين تقيس كمية البيانات التي يمكن حفظها في الأجهزة.", style: "strong" }],
            },
            {
              id: "m08-l01-p03-table", type: "table", origin: "book",
              headers: ["الوحدة", "تساوي"],
              rows: [
                ["Bit (بت)", "أصغر وحدة: 0 أو 1"],
                ["Byte (بايت)", "8 بت (تقريبًا حرف واحد)"],
                ["KB", "1024 بايت"],
                ["MB", "1024 كيلوبايت"],
                ["GB", "1024 ميجابايت"],
                ["TB", "1024 جيجابايت"],
              ],
            },
            {
              id: "m08-l01-p03-note", type: "callout", origin: "book", kind: "summary", title: "لاحظ",
              spans: [
                { text: "كلما صعدنا في الجدول، تكبر الوحدة " },
                { text: "1024 ضعفًا", style: "strong" },
                { text: " (ما عدا البايت = 8 بت)." },
              ],
            },
            {
              id: "m08-l01-p03-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "انتبه: الجملة السابقة معكوسة.", style: "strong" }, { text: " في هذا الجدول تكبر الوحدات كلما نزلنا من Bit إلى TB. من وحدة صغيرة إلى كبيرة نقسم، ومن كبيرة إلى صغيرة نضرب. مثال: " }, { text: "3 MB = 3 × 1024 = 3072 KB", style: "code" }, { text: "." }],
            },
            {
              id: "m08-l01-p03-v-ladder", type: "visual", origin: "teacher-enrichment",
              visualId: "791381/m12/storage-units", motion: true,
              source: src(27),
              title: "سلّم وحدات التخزين",
              alt: "ست درجات تصعد من الأصغر على اليسار إلى الأكبر على اليمين. Bit (بت) = 0 أو 1، وهو أصغر وحدة. Byte (بايت) = 8 بت. KB (كيلوبايت) = 1024 بايت. MB (ميجابايت) = 1024 كيلوبايت. GB (جيجابايت) = 1024 ميجابايت. TB (تيرابايت) = 1024 جيجابايت.",
              caption: "كلما صعدنا تكبر الوحدة 1024 ضعفًا، ما عدا البايت = 8 بت.",
            },
            { id: "m08-l01-p03-example-h", type: "heading", origin: "book", level: 4, text: "مثال" },
            {
              id: "m08-l01-p03-example-1", type: "text", origin: "book", dir: "ltr",
              spans: [{ text: "بايت", dir: "rtl" }, { text: " " }, { text: "2048", style: "strong" }, { text: " = 1024 × 2 = 2 KB" }],
            },
            {
              id: "m08-l01-p03-example-2", type: "text", origin: "book", dir: "ltr",
              spans: [{ text: "بت", dir: "rtl" }, { text: " " }, { text: "24", style: "strong" }, { text: " = 8 × 3 = 3 Byte" }],
            },
            {
              id: "m08-l01-p03-ex1", type: "example", origin: "teacher-enrichment", mode: "solved",
              title: "مثال محلول: كم KB في 2048 بايت؟",
              prompt: "2048 بايت = كم KB؟",
              steps: [
                { text: "من الجدول: KB = 1024 بايت." },
                { text: "2048 = 1024 × 2، أي مرّتان 1024 بايت." },
                { text: "كل 1024 بايت = 1 KB، إذن 2048 بايت = 2 KB." },
              ],
              result: "2048 بايت = 2 KB",
              explanation: "بين البايت والكيلوبايت نستعمل 1024؛ أما بين البت والبايت فنستعمل 8: 24 بت = 8 × 3 = 3 Byte.",
            },
          ],
        },
      ],
    },
    {
      // «تدريبات الوحدة» — ADDED enrichment: an end-of-unit exercise page after the booklet's own pages. Every question is
      // answered by the section's printed text above (the explanation quotes it). The book pages are unchanged (book lock).
      id: "791381s-m08-l02",
      title: "تدريبات الوحدة",
      order: 2,
      pages: [
        {
          id: "791381s-m08-l02-p01",
          title: "تدريبات الوحدة: أنواع الرسائل",
          order: 1,
          layout: "practice",
          source: src(25, 27),
          blocks: [
            {
              id: "m08-l02-p01-q01", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "«تصفّح موقع» مثال على أي نوع من الرسائل؟",
                options: [{ id: "a", text: "Multicast · رسالة لمجموعة" }, { id: "b", text: "Broadcast · رسالة للجميع (بث)" }, { id: "c", text: "Unicast · رسالة فردية", correct: true }],
                feedback: { explanation: "Unicast · رسالة فردية: من جهاز واحد ← إلى جهاز واحد محدّد. مثال: تصفّح موقع." },
              },
            },
            {
              id: "m08-l02-p01-q02", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "ما عنوان البث (Broadcast) للشبكة 172.30.0.0 مع القناع ‎/16‎؟",
                options: [{ id: "a", text: "172.30.0.255" }, { id: "b", text: "172.30.255.255", correct: true }, { id: "c", text: "172.255.255.255" }, { id: "d", text: "255.255.255.255" }],
                feedback: { explanation: "نكتب 255 في كل أقسام جزء الجهاز: في ‎/16‎ آخر رقمين 255.255، فيصبح 172.30.0.0 ← 172.30.255.255." },
              },
            },
            {
              id: "m08-l02-p01-q03", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "لماذا يُستخدم البث (Broadcast) بشكل محدود؟",
                options: [{ id: "a", text: "لأنه يزيد حركة المرور داخل الشبكة.", correct: true }, { id: "b", text: "لأن الراوتر يمرّره إلى كل الشبكات الأخرى." }, { id: "c", text: "لأنه يصل إلى جهاز واحد فقط." }],
                feedback: { explanation: "البث يزيد حركة المرور داخل الشبكة، لذلك يُستخدم بشكل محدود." },
              },
            },
            {
              id: "m08-l02-p01-q04", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "في رسالة Broadcast، ما قيمة MAC الهدف؟",
                options: [{ id: "a", text: "MAC كرت شبكة المرسِل" }, { id: "b", text: "192.168.10.255" }, { id: "c", text: "MAC كرت شبكة الراوتر" }, { id: "d", text: "FF:FF:FF:FF:FF:FF", correct: true }],
                feedback: { explanation: "في رسالة Broadcast لا يوجد هدف واحد، فيكون MAC الهدف FF:FF:FF:FF:FF:FF ومعناه: «أرسل الرسالة لكل الأجهزة في الشبكة المحلية»." },
              },
            },
            {
              id: "m08-l02-p01-q05", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "كم بايت يساوي 1 KB؟",
                options: [{ id: "a", text: "8" }, { id: "b", text: "1000" }, { id: "c", text: "1024", correct: true }, { id: "d", text: "2048" }],
                feedback: { explanation: "KB = 1024 بايت (كما في جدول وحدات التخزين)." },
              },
            },
            {
              id: "m08-l02-p01-q06", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "24 بت = ؟",
                options: [{ id: "a", text: "3 Byte", correct: true }, { id: "b", text: "24 Byte" }, { id: "c", text: "3 KB" }],
                feedback: { explanation: "البايت = 8 بت، إذن 24 بت = 8 × 3 = 3 Byte." },
              },
            },
            {
              id: "m08-l02-p01-q07", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "الراوتر يمرّر رسالة البث (Broadcast) إلى الشبكات الأخرى.", answer: false, feedback: { explanation: "الراوتر لا يمرّر البث بين الشبكات، فيبقى داخل الشبكة نفسها؛ والراوتر يفصل بين مجالات البث (Broadcast Domain)." } },
            },
            {
              id: "m08-l02-p01-q08", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "في رسالة Unicast مصدر واحد وهدف واحد محدّد، فتُملأ الحقول الأربعة بعناوين معروفة.", answer: true, feedback: { explanation: "في رسالة Unicast: مصدر واحد وهدف واحد محدّد، فتُملأ الحقول الأربعة بعناوين معروفة. إذا كان المستقبِل في شبكة أخرى يكون MAC الهدف هو MAC البوابة." } },
            },
            {
              id: "m08-l02-p01-q09", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "في جدول وحدات التخزين، كل وحدة أكبر من التي قبلها 1024 ضعفًا بلا أي استثناء.", answer: false, feedback: { explanation: "كل وحدة تساوي 1024 من الوحدة التي قبلها، ما عدا البايت: البايت = 8 بت. مثال: 1 MB = 1024 KB." } },
            },
            {
              id: "m08-l02-p01-q10", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "matching", prompt: "صِل كل بروتوكول بالحالة التي يستعمل فيها البث:",
                left: [{ id: "arp", text: "ARP" }, { id: "dhcp", text: "DHCP" }, { id: "rip", text: "RIP" }],
                right: [{ id: "r1", text: "لإعلان جداول التوجيه" }, { id: "r2", text: "عندما يبحث الجهاز عن عنوان MAC لجهاز داخل نفس الشبكة" }, { id: "r3", text: "عندما يبحث الجهاز عن خادم ليحصل على عنوان IP" }],
                pairs: { arp: "r2", dhcp: "r3", rip: "r1" },
                feedback: { explanation: "ARP: عندما يبحث الجهاز عن عنوان MAC لجهاز داخل نفس الشبكة. DHCP: عندما يبحث الجهاز عن خادم DHCP ليحصل على عنوان IP. RIP: لإعلان جداول التوجيه (الإصدار الأول Broadcast، والثاني Multicast)." },
              },
            },
            {
              id: "m08-l02-p01-q11", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "classify", prompt: "صنّف كل مثال حسب نوع الرسالة:",
                groups: [{ id: "uni", text: "Unicast" }, { id: "multi", text: "Multicast" }, { id: "broad", text: "Broadcast" }],
                items: [
                  { id: "i1", text: "تصفّح موقع" },
                  { id: "i2", text: "بث فيديو لمجموعة مشتركين" },
                  { id: "i3", text: "البحث عن جهاز أو خدمة في الشبكة" },
                  { id: "i4", text: "جهاز يبحث عن خادم DHCP ليحصل على عنوان IP" },
                  { id: "i5", text: "RIP الإصدار الثاني يعلن جداول التوجيه" },
                  { id: "i6", text: "RIP الإصدار الأول يعلن جداول التوجيه" },
                ],
                assign: { i1: "uni", i2: "multi", i3: "broad", i4: "broad", i5: "multi", i6: "broad" },
                feedback: { explanation: "Unicast: تصفّح موقع. Multicast: بث فيديو لمجموعة مشتركين، و RIP الإصدار الثاني. Broadcast: البحث عن جهاز أو خدمة، و DHCP عند البحث عن خادم، و RIP الإصدار الأول." },
              },
            },
            {
              id: "m08-l02-p01-q12", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "ordering", prompt: "رتّب وحدات التخزين من الأصغر إلى الأكبر:",
                items: [{ id: "gb", text: "GB" }, { id: "bit", text: "Bit (بت)" }, { id: "kb", text: "KB" }, { id: "tb", text: "TB" }, { id: "byte", text: "Byte (بايت)" }, { id: "mb", text: "MB" }],
                order: ["bit", "byte", "kb", "mb", "gb", "tb"],
                feedback: { explanation: "Bit أصغر وحدة، ثم Byte = 8 بت، ثم KB = 1024 بايت، ثم MB = 1024 كيلوبايت، ثم GB = 1024 ميجابايت، ثم TB = 1024 جيجابايت." },
              },
            },
            { id: "m08-l02-p01-lib-t09", type: "library-training", origin: "teacher-enrichment", trainingId: "T09", label: "تدريب 9", requiredModuleId: "791381s-m08" },
            {
              id: "m08-l02-p01-rv1", origin: "teacher-enrichment", revision: true, type: "list", variant: "plain", title: "بعد التدريب", items: [
                { id: "i1", text: [{ text: "بطاقة المراجعة السريعة" }], pageId: "791381s-m39-l02-p04" },
                { id: "i2", text: [{ text: "تدريب إضافي ومراجعة" }], pageId: "791381s-m41-l06-p02" },
                { id: "i3", text: [{ text: "الدرس الكامل وأسئلة البجروت" }], pageId: "791381s-m42-l06-p01" },
              ],
            },
          ],
        },
      ],
    },
  ],
};

export default m08;
