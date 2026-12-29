// Learning Materials — «أوراق تلخيص للمراجعة» (791381s), section 2 «الأعداد والتحويل بينها».
//
// Verbatim conversion of booklet PDF pages 6–10 (the section header box → an opener page; each numbered sub-topic → one
// reader page). Every converted block is origin:"book": nothing is added, removed or reworded; bold runs are `strong`, monospace
// runs are `code`, printed box labels are the callout titles.
//
// Enrichment (docs/enterprise-791381s-enrichment-plan.md, Phases 2–4): teacher-enrichment blocks (visuals / activities reused from
// course 791381 after checking their labels against this section, and the end-of-unit «تدريبات الوحدة» lesson) are ADDED after the
// book blocks they explain. The book blocks above stay verbatim — pinned by the book lock (bookLock.test.ts).

import type { ContentModule, ContentSource } from "../../types";

const CID = "791381s";
const src = (pdf: number, end?: number): ContentSource =>
  end ? { kind: "book", sourceId: CID, pdfPageStart: pdf, pdfPageEnd: end } : { kind: "book", sourceId: CID, pdfPageStart: pdf };

const m02: ContentModule = {
  id: "791381s-m02",
  title: "الأعداد والتحويل بينها",
  order: 2,
  lessons: [
    {
      id: "791381s-m02-l00",
      title: "افتتاحية الوحدة",
      order: 0,
      pages: [
        {
          id: "791381s-m02-l00-p01",
          title: "الأعداد والتحويل بينها",
          order: 1,
          layout: "opener",
          source: src(6),
          blocks: [
            {
              id: "m02-l00-p01-opener", type: "unit-opener", origin: "book",
              unitLabel: "الدفعة الأولى · الوحدة الثانية · كتاب ص 14–23", unitNumber: "02", title: "الأعداد والتحويل بينها",
              subtitle: "العشري، الثنائي، السادس عشر — وكيف نحوّل من نظام إلى آخر.",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m02-l01",
      title: "الأعداد والتحويل بينها",
      order: 1,
      pages: [
        {
          id: "791381s-m02-l01-p01",
          title: "العشري والثنائي",
          order: 1,
          source: src(6),
          blocks: [
            {
              id: "m02-l01-p01-intro", type: "text", origin: "book",
              spans: [{ text: "الإنسان يعدّ بالنظام العشري. أما الحاسوب فيعمل بالكهرباء، والكهرباء لها حالتان فقط: يوجد تيار أو لا يوجد، لذلك يستعمل رقمين فقط." }],
            },
            {
              id: "m02-l01-p01-cards", type: "list", origin: "book", variant: "cards",
              items: [
                {
                  id: "m02-l01-p01-c1", term: "العدد العشري",
                  text: [{ text: "النظام الذي نستعمله يوميًا. الرموز: من 0 إلى 9 (عشرة رموز). " }, { text: "مثال:", style: "strong" }, { text: " 123" }],
                },
                {
                  id: "m02-l01-p01-c2", term: "العدد الثنائي",
                  text: [{ text: "النظام الذي يفهمه الحاسوب. الرموز: 0 و 1 فقط. " }, { text: "مثال:", style: "strong" }, { text: " 1010" }],
                },
              ],
            },
            {
              id: "m02-l01-p01-bits", type: "text", origin: "book",
              spans: [
                { text: "في الحاسوب: " },
                { text: "0 = إطفاء", style: "strong" },
                { text: " و " },
                { text: "1 = تشغيل", style: "strong" },
                { text: ". كل البيانات في الحاسوب هي في النهاية أصفار وآحاد. كل رقم ثنائي اسمه " },
                { text: "بت", style: "strong" },
                { text: "." },
              ],
            },
            {
              id: "m02-l01-p01-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "8 بتات معًا = بايت واحد (Byte).", style: "strong" }, { text: " لذلك نرسم 8 صناديق. أكبر عدد في 8 بتات هو 255، وعدد القيم الممكنة 256 لأننا نعدّ الصفر أيضًا." }],
            },
          ],
        },
        {
          id: "791381s-m02-l01-p02",
          title: "طريقة الصناديق (أهم أداة في الوحدة)",
          order: 2,
          source: src(7),
          blocks: [
            {
              id: "m02-l01-p02-intro", type: "text", origin: "book",
              spans: [{ text: "كل صندوق له قيمة. عندما نكتب 1 تحت الصندوق نأخذ قيمته، وعندما نكتب 0 لا نأخذها." }],
            },
            {
              id: "m02-l01-p02-eight", type: "text", origin: "book",
              spans: [
                { text: "نكتب 8 صناديق. نبدأ من اليمين بـ 1، وكل صندوق " },
                { text: "ضعف", style: "strong" },
                { text: " الذي قبله:" },
              ],
            },
            {
              id: "m02-l01-p02-boxes", type: "table", origin: "book",
              headers: ["1", "2", "4", "8", "16", "32", "64", "128"],
              rows: [],
            },
            {
              id: "m02-l01-p02-memorize", type: "text", origin: "book",
              spans: [{ text: "احفظها: 1 ← 2 ← 4 ← 8 ← 16 ← 32 ← 64 ← 128 (مجموعها كلها = 255)" }],
            },
          ],
        },
        {
          id: "791381s-m02-l01-p03",
          title: "من الثنائي إلى العشري",
          order: 3,
          source: src(7),
          blocks: [
            {
              id: "m02-l01-p03-def", type: "text", origin: "book",
              spans: [{ text: "نضع كل رقم ثنائي تحت صندوقه، ثم نجمع فقط القيم التي تحتها 1.", style: "strong" }],
            },
            {
              id: "m02-l01-p03-explain", type: "text", origin: "book",
              spans: [{ text: "أي أننا ننظر إلى كل رقم 1 ونسأل: ما القيمة المكتوبة فوقه؟ ثم نجمع هذه القيم فقط." }],
            },
            { id: "m02-l01-p03-ex1-label", type: "heading", origin: "book", level: 4, text: "مثال 1" },
            {
              id: "m02-l01-p03-ex1-task", type: "text", origin: "book",
              spans: [{ text: "حوّل " }, { text: "01111011", style: "code" }, { text: " إلى عشري:" }],
            },
            {
              id: "m02-l01-p03-ex1-table", type: "table", origin: "book",
              headers: ["1", "2", "4", "8", "16", "32", "64", "128"],
              rows: [["1", "1", "0", "1", "1", "1", "1", "0"]],
            },
            {
              id: "m02-l01-p03-ex1-sum", type: "text", origin: "book",
              spans: [{ text: "64 + 32 + 16 + 8 + 2 + 1 = 123", style: "code", dir: "ltr" }],
            },
            {
              // ENRICHMENT: SVG of the booklet's own example 1 — 01111011 under the boxes 128…1; the boxes with 1 light up.
              id: "m02-l01-p03-v-boxes", type: "visual", origin: "teacher-enrichment",
              visualId: "791381/m02/binary-to-decimal", motion: true,
              source: src(7),
              title: "رسم توضيحي: مثال 1 بطريقة الصناديق",
              alt: "ثمانية صناديق قيمها من اليسار 128، 64، 32، 16، 8، 4، 2، 1 وتحتها الأرقام 0 1 1 1 1 0 1 1؛ الصناديق التي تحتها 1 مضاءة، وتحتها المجموع 64 + 32 + 16 + 8 + 2 + 1 = 123.",
              caption: "نجمع فقط القيم التي تحتها 1: العدد 01111011 = 123.",
            },
            {
              id: "m02-l01-p03-ex1-result", type: "text", origin: "book",
              spans: [
                { text: "إذن " },
                { text: "01111011", style: "code" },
                { text: " في الثنائي = " },
                { text: "123", style: "strong" },
                { text: " في العشري." },
              ],
            },
            {
              id: "m02-l01-p03-ex2", type: "callout", origin: "book", kind: "tip", title: "مثال 2 (أسهل)",
              spans: [
                { text: "00001010", style: "code" },
                { text: " ← تحت 8 يوجد 1، وتحت 2 يوجد 1 ← " },
                { text: "8 + 2 = 10", style: "code", dir: "ltr" },
              ],
            },
          ],
        },
        {
          id: "791381s-m02-l01-p04",
          title: "من العشري إلى الثنائي",
          order: 4,
          source: src(7, 8),
          blocks: [
            {
              id: "m02-l01-p04-def", type: "text", origin: "book",
              spans: [{ text: "نختار الصناديق التي مجموعها يساوي العدد: نكتب 1 تحت المستعمَل، و 0 تحت غير المستعمَل.", style: "strong" }],
            },
            {
              id: "m02-l01-p04-reverse", type: "text", origin: "book",
              spans: [{ text: "هذا عكس التحويل السابق: نبحث عن الصناديق التي إذا جمعناها نحصل على العدد المطلوب." }],
            },
            {
              id: "m02-l01-p04-steps", type: "text", origin: "book",
              spans: [
                { text: "الخطوات:", style: "strong" },
                { text: " نبدأ من أكبر صندوق (128). نسأل: هل يدخل في الباقي؟ " },
                { text: "نعم", style: "strong" },
                { text: " ← نكتب 1 ونطرحه. " },
                { text: "لا", style: "strong" },
                { text: " ← نكتب 0. ثم ننتقل للصندوق التالي." },
              ],
            },
            { id: "m02-l01-p04-ex-label", type: "heading", origin: "book", level: 4, text: "مثال" },
            {
              id: "m02-l01-p04-ex-task", type: "text", origin: "book",
              spans: [{ text: "حوّل " }, { text: "44", style: "strong" }, { text: " إلى ثنائي:" }],
            },
            {
              id: "m02-l01-p04-ex-table", type: "table", origin: "book",
              headers: ["الصندوق", "128", "64", "32", "16", "8", "4", "2", "1"],
              rows: [
                ["هل يدخل؟", "لا", "لا", "نعم \u200E44−32=12", "لا", "نعم \u200E12−8=4", "نعم \u200E4−4=0", "لا", "لا"],
                ["الرقم", "0", "0", "1", "0", "1", "1", "0", "0"],
              ],
              columnDirs: ["rtl", "ltr", "ltr", "ltr", "ltr", "ltr", "ltr", "ltr", "ltr"],
            },
            {
              id: "m02-l01-p04-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "انتبه لاتجاه القراءة: في هذا الجدول الصندوق 128 على اليمين. لكن " }, { text: "عند كتابة العدد الثنائي نضع رقم الصندوق 128 في أقصى اليسار", style: "strong" }, { text: " ورقم الصندوق 1 في أقصى اليمين، فيكون 44 هو " }, { text: "00101100", style: "code" }, { text: "." }],
            },
            {
              id: "m02-l01-p04-ex-sum", type: "text", origin: "book",
              spans: [{ text: "32 + 8 + 4 = 44   →   00101100", style: "code", dir: "ltr" }],
            },
          ],
        },
        {
          id: "791381s-m02-l01-p05",
          title: "النظام السادس عشر (Hex)",
          order: 5,
          source: src(8, 9),
          blocks: [
            {
              id: "m02-l01-p05-def", type: "text", origin: "book",
              spans: [{ text: "نظام فيه 16 رمزًا: الأرقام من 0 إلى 9، ثم الأحرف A B C D E F.", style: "strong" }],
            },
            {
              id: "m02-l01-p05-letters", type: "text", origin: "book",
              spans: [{ text: "بعد الرقم 9 لا يوجد رمز واحد يمثّل 10، لذلك نستعمل الأحرف: A تعني 10، و B تعني 11، وهكذا حتى F التي تعني 15." }],
            },
            {
              id: "m02-l01-p05-letters-table", type: "table", origin: "book",
              headers: ["F", "E", "D", "C", "B", "A"],
              rows: [["15", "14", "13", "12", "11", "10"]],
            },
            {
              id: "m02-l01-p05-why", type: "text", origin: "book",
              spans: [
                { text: "لماذا نستعمله؟", style: "strong" },
                { text: " لأنه يختصر الأعداد الثنائية الطويلة كثيرًا. نراه في عناوين MAC وفي IPv6." },
              ],
            },
            { id: "m02-l01-p05-table-heading", type: "heading", origin: "book", level: 3, text: "جدول السادس عشر والثنائي (مهم جدًا للحفظ)" },
            {
              id: "m02-l01-p05-hex-table", type: "table", origin: "book",
              headers: ["عشري", "ثنائي", "Hex", "عشري", "ثنائي", "Hex"],
              rows: [
                ["8", "1000", "8", "0", "0000", "0"],
                ["9", "1001", "9", "1", "0001", "1"],
                ["10", "1010", "A", "2", "0010", "2"],
                ["11", "1011", "B", "3", "0011", "3"],
                ["12", "1100", "C", "4", "0100", "4"],
                ["13", "1101", "D", "5", "0101", "5"],
                ["14", "1110", "E", "6", "0110", "6"],
                ["15", "1111", "F", "7", "0111", "7"],
              ],
              columnDirs: ["rtl", "ltr", "ltr", "rtl", "ltr", "ltr"],
            },
            {
              id: "m02-l01-p05-idea", type: "text", origin: "book",
              spans: [{ text: "احفظ الفكرة:", style: "strong" }, { text: " كل رمز Hex واحد = 4 بتات (4 أرقام ثنائية) بالضبط." }],
            },
          ],
        },
        {
          id: "791381s-m02-l01-p06",
          title: "من Hex إلى الثنائي",
          order: 6,
          source: src(9),
          blocks: [
            {
              id: "m02-l01-p06-def", type: "text", origin: "book",
              spans: [{ text: "نأخذ كل رمز Hex ونحوّله إلى 4 أرقام ثنائية حسب الجدول، بنفس الترتيب.", style: "strong" }],
            },
            {
              id: "m02-l01-p06-why", type: "text", origin: "book",
              spans: [{ text: "لأن كل رمز Hex يساوي 4 بتات، يكفي أن نعرف الجدول ونستبدل كل رمز بأربعة أرقام ثنائية." }],
            },
            { id: "m02-l01-p06-ex-label", type: "heading", origin: "book", level: 4, text: "مثال" },
            {
              id: "m02-l01-p06-ex-task", type: "text", origin: "book",
              spans: [{ text: "حوّل " }, { text: "A23F", style: "code" }, { text: " إلى ثنائي:" }],
            },
            {
              id: "m02-l01-p06-ex-table", type: "table", origin: "book",
              headers: ["F", "3", "2", "A"],
              rows: [["1111", "0011", "0010", "1010"]],
              columnDirs: ["ltr", "ltr", "ltr", "ltr"],
            },
            {
              id: "m02-l01-p06-ex-result", type: "text", origin: "book",
              spans: [{ text: "A23F = 1010 0010 0011 1111", style: "code", dir: "ltr" }],
            },
            {
              // ENRICHMENT: SVG of the booklet's own example — each symbol of A23F becomes 4 bits, in the same order.
              id: "m02-l01-p06-v-hex", type: "visual", origin: "teacher-enrichment",
              visualId: "791381/m02/hex-to-binary", motion: true,
              source: src(9),
              title: "رسم توضيحي: كل رمز Hex ← 4 بتات",
              alt: "الرموز A و 2 و 3 و F، وتحت كل رمز أربعة أرقام ثنائية: 1010 و 0010 و 0011 و 1111، بنفس الترتيب.",
              caption: "A23F = 1010 0010 0011 1111: نستبدل كل رمز بأربعة أرقام ثنائية حسب الجدول.",
            },
            {
              id: "m02-l01-p06-ex-other", type: "text", origin: "book",
              spans: [{ text: "مثال آخر: " }, { text: "9A2C5 = 1001 1010 0010 1100 0101", style: "code", dir: "ltr" }],
            },
          ],
        },
        {
          id: "791381s-m02-l01-p07",
          title: "من الثنائي إلى Hex",
          order: 7,
          source: src(10),
          blocks: [
            {
              id: "m02-l01-p07-intro", type: "text", origin: "book",
              spans: [{ text: "هذا عكس التحويل السابق: نجمع كل 4 بتات معًا ونستبدلها برمز Hex واحد." }],
            },
            {
              id: "m02-l01-p07-steps", type: "list", origin: "book", variant: "ordered",
              items: [
                { id: "m02-l01-p07-s1", text: [{ text: "نقسّم العدد الثنائي إلى مجموعات من 4 بتات، " }, { text: "نبدأ من اليمين", style: "strong" }, { text: "." }] },
                { id: "m02-l01-p07-s2", text: [{ text: "إذا كانت المجموعة الأخيرة (في اليسار) ناقصة، نضيف أصفارًا من اليسار." }] },
                { id: "m02-l01-p07-s3", text: [{ text: "نحوّل كل مجموعة إلى رمز Hex حسب الجدول." }] },
              ],
            },
            { id: "m02-l01-p07-ex-label", type: "heading", origin: "book", level: 4, text: "مثال" },
            {
              id: "m02-l01-p07-ex-table", type: "table", origin: "book",
              headers: ["1001", "1010", "0101", "0010"],
              rows: [["9", "A", "5", "2"]],
              columnDirs: ["ltr", "ltr", "ltr", "ltr"],
            },
            {
              id: "m02-l01-p07-ex-result", type: "text", origin: "book",
              spans: [{ text: "0010 0101 1010 1001 = 25A9", style: "code", dir: "ltr" }],
            },
            {
              id: "m02-l01-p07-ex-zeros", type: "text", origin: "book",
              spans: [
                { text: "مثال مع إكمال أصفار: " },
                { text: "110101", style: "code" },
                { text: " ← " },
                { text: "0011 0101", style: "code", dir: "ltr" },
                { text: " ← " },
                { text: "35", style: "code" },
              ],
            },
          ],
        },
        {
          id: "791381s-m02-l01-p08",
          title: "خلاصة التحويلات",
          order: 8,
          source: src(10),
          blocks: [
            {
              id: "m02-l01-p08-table", type: "table", origin: "book",
              headers: ["التحويل", "كيف؟"],
              rows: [
                ["ثنائي ← عشري", "نستعمل الصناديق ثم نجمع القيم التي تحتها 1."],
                ["عشري ← ثنائي", "نبني العدد من قيم الصناديق ونكتب 1 أو 0."],
                ["Hex ← ثنائي", "نقسّم إلى مجموعات من 4 (من اليمين) ثم نستعمل الجدول."],
                ["ثنائي ← Hex", "كل رمز Hex يتحوّل إلى 4 بتات."],
              ],
            },
            {
              id: "m02-l01-p08-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "انتبه إلى السطرين الأخيرين: الطريقتان فيهما متبادلتان.", style: "strong" }, { text: " الصحيح: من الثنائي إلى Hex نقسّم إلى مجموعات من 4 بدءًا من اليمين ثم نستعمل الجدول. ومن Hex إلى الثنائي نكتب كل رمز Hex كأربعة بتات." }],
            },
            {
              id: "m02-l01-p08-rv1", origin: "teacher-enrichment", revision: true, type: "table", caption: "الطريقتان الصحيحتان", headers: ["التحويل","الطريقة"],
              columnDirs: ["rtl","rtl"],
              rows: [
                ["من ثنائي إلى Hex","نقسّم إلى مجموعات من 4 من اليمين، ثم نستعمل الجدول"],
                ["من Hex إلى ثنائي","نكتب كل رمز كأربعة بتات"],
              ],
            },
            {
              id: "m02-l01-p08-important", type: "callout", origin: "book", kind: "important", title: "مهم للامتحان",
              spans: [
                { text: "لا تحفظ الأجوبة فقط — احفظ " },
                { text: "طريقة الصناديق", style: "strong" },
                { text: " و" },
                { text: "جدول التحويل", style: "strong" },
                { text: ". هذه المهارات نحتاجها لاحقًا في عناوين IPv4 و IPv6 وقناع الشبكة." },
              ],
            },
            {
              id: "m02-l01-p08-clar2", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "من Hex إلى العشري مباشرة:", style: "strong" }, { text: " الرمز الأيسر × 16 + الرمز الأيمن. مثال: " }, { text: "CD = 12 × 16 + 13 = 205", style: "code" }, { text: ". " }, { text: "من العشري إلى Hex", style: "strong" }, { text: " نمرّ بالثنائي: " }, { text: "175 = 1010 1111 = AF", style: "code" }, { text: "." }],
            },
          ],
        },
      ],
    },
    {
      // «تدريبات الوحدة» — ADDED enrichment: an end-of-unit exercise page after the booklet's own pages (same shape as
      // 791381s-m01-l02-p01). Every question is answered by the section's printed text above (the explanation quotes it);
      // reveal mode shows the right answer and the explanation after each answer. The book pages are unchanged (book lock).
      id: "791381s-m02-l02",
      title: "تدريبات الوحدة",
      order: 2,
      pages: [
        {
          id: "791381s-m02-l02-p01",
          title: "تدريبات الوحدة: الأعداد والتحويل بينها",
          order: 1,
          layout: "practice",
          source: src(6, 10),
          blocks: [
            {
              id: "m02-l02-p01-q01", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "كم رمزًا يستعمل النظام الثنائي الذي يفهمه الحاسوب؟",
                options: [{ id: "a", text: "عشرة رموز: من 0 إلى 9" }, { id: "b", text: "رمزان فقط: 0 و 1", correct: true }, { id: "c", text: "16 رمزًا" }, { id: "d", text: "8 رموز" }],
                feedback: { explanation: "العدد الثنائي: النظام الذي يفهمه الحاسوب. الرموز: 0 و 1 فقط، لأن الكهرباء لها حالتان فقط." },
              },
            },
            {
              id: "m02-l02-p01-q02", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "في الحاسوب: 0 = تشغيل و 1 = إطفاء.", answer: false, feedback: { explanation: "في الحاسوب: 0 = إطفاء و 1 = تشغيل. كل رقم ثنائي اسمه بت." } },
            },
            {
              id: "m02-l02-p01-q03", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "حوّل 01111011 من الثنائي إلى العشري:",
                options: [{ id: "a", text: "111" }, { id: "b", text: "132" }, { id: "c", text: "255" }, { id: "d", text: "123", correct: true }],
                feedback: { explanation: "نجمع فقط القيم التي تحتها 1: 64 + 32 + 16 + 8 + 2 + 1 = 123. إذن 01111011 في الثنائي = 123 في العشري." },
              },
            },
            {
              id: "m02-l02-p01-q04", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "مجموع قيم الصناديق الثمانية كلها (من 1 إلى 128) يساوي 255.", answer: true, feedback: { explanation: "احفظها: 1 ← 2 ← 4 ← 8 ← 16 ← 32 ← 64 ← 128 (مجموعها كلها = 255)." } },
            },
            {
              id: "m02-l02-p01-q05", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "حوّل العدد العشري 44 إلى ثنائي:",
                options: [{ id: "a", text: "00101100", correct: true }, { id: "b", text: "00110100" }, { id: "c", text: "01000100" }, { id: "d", text: "00101010" }],
                feedback: { explanation: "نبدأ من أكبر صندوق: 32 يدخل (44−32=12)، ثم 8 (12−8=4)، ثم 4 (4−4=0): 32 + 8 + 4 = 44 ← 00101100." },
              },
            },
            {
              id: "m02-l02-p01-q06", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "حوّل A23F من Hex إلى ثنائي:",
                options: [{ id: "a", text: "1111 0011 0010 1010" }, { id: "b", text: "1010 0010 0011 1110" }, { id: "c", text: "1010 0010 0011 1111", correct: true }, { id: "d", text: "1011 0010 0011 1111" }],
                feedback: { explanation: "نأخذ كل رمز Hex ونحوّله إلى 4 أرقام ثنائية حسب الجدول، بنفس الترتيب: A23F = 1010 0010 0011 1111." },
              },
            },
            {
              id: "m02-l02-p01-q07", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "حوّل 0010 0101 1010 1001 من الثنائي إلى Hex:",
                options: [{ id: "a", text: "52A9" }, { id: "b", text: "25A9", correct: true }, { id: "c", text: "25B9" }, { id: "d", text: "9A52" }],
                feedback: { explanation: "نجمع كل 4 بتات معًا ونستبدلها برمز Hex واحد: 0010 0101 1010 1001 = 25A9." },
              },
            },
            {
              id: "m02-l02-p01-q08", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "عند التحويل من الثنائي إلى Hex، إذا كانت المجموعة الأخيرة ناقصة نضيف أصفارًا من اليمين.", answer: false, feedback: { explanation: "إذا كانت المجموعة الأخيرة (في اليسار) ناقصة، نضيف أصفارًا من اليسار. مثال: 110101 ← 0011 0101 ← 35." } },
            },
            {
              id: "m02-l02-p01-q09", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "matching", prompt: "صِل كل حرف في النظام السادس عشر بقيمته:",
                left: [{ id: "A", text: "A" }, { id: "B", text: "B" }, { id: "C", text: "C" }, { id: "D", text: "D" }, { id: "E", text: "E" }, { id: "F", text: "F" }],
                right: [{ id: "r1", text: "13" }, { id: "r2", text: "10" }, { id: "r3", text: "15" }, { id: "r4", text: "11" }, { id: "r5", text: "14" }, { id: "r6", text: "12" }],
                pairs: { A: "r2", B: "r4", C: "r6", D: "r1", E: "r5", F: "r3" },
                feedback: { explanation: "بعد الرقم 9 نستعمل الأحرف: A تعني 10، و B تعني 11، وهكذا حتى F التي تعني 15 (C = 12، D = 13، E = 14)." },
              },
            },
            {
              id: "m02-l02-p01-q10", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "ordering", prompt: "رتّب خطوات التحويل من الثنائي إلى Hex:",
                items: [
                  { id: "s3", text: "نحوّل كل مجموعة إلى رمز Hex حسب الجدول." },
                  { id: "s1", text: "نقسّم العدد الثنائي إلى مجموعات من 4 بتات، نبدأ من اليمين." },
                  { id: "s2", text: "إذا كانت المجموعة الأخيرة (في اليسار) ناقصة، نضيف أصفارًا من اليسار." },
                ],
                order: ["s1", "s2", "s3"],
                feedback: { explanation: "1. نقسّم إلى مجموعات من 4 بتات من اليمين. 2. نكمل المجموعة الناقصة بأصفار من اليسار. 3. نحوّل كل مجموعة إلى رمز Hex حسب الجدول." },
              },
            },
            {
              id: "m02-l02-p01-q11", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "wordBank", prompt: "أكمل الفراغات من مخزن الكلمات (طريقة الصناديق):",
                segments: ["نكتب 8 صناديق. نبدأ من اليمين بـ ", { blank: "b1" }, "، وكل صندوق ", { blank: "b2" }, " الذي قبله. مجموعها كلها = ", { blank: "b3" }, "."],
                bank: ["ضعف", "255", "نصف", "1", "128"],
                answers: { b1: "1", b2: "ضعف", b3: "255" },
                feedback: { explanation: "نكتب 8 صناديق. نبدأ من اليمين بـ 1، وكل صندوق ضعف الذي قبله: 1 ← 2 ← 4 ← 8 ← 16 ← 32 ← 64 ← 128 (مجموعها كلها = 255)." },
              },
            },
            {
              id: "m02-l02-p01-q12", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "classify", prompt: "صنّف كل عدد: هل يمكن أن يكون عددًا ثنائيًا؟",
                groups: [{ id: "bin", text: "يمكن أن يكون ثنائيًا (فيه 0 و 1 فقط)" }, { id: "not", text: "لا يمكن أن يكون ثنائيًا" }],
                items: [
                  { id: "i1", text: "1010" },
                  { id: "i2", text: "123" },
                  { id: "i3", text: "01111011" },
                  { id: "i4", text: "A23F" },
                  { id: "i5", text: "00101100" },
                  { id: "i6", text: "44" },
                ],
                assign: { i1: "bin", i2: "not", i3: "bin", i4: "not", i5: "bin", i6: "not" },
                feedback: { explanation: "العدد الثنائي رموزه 0 و 1 فقط. العدد 123 أو 44 فيه رموز من 0 إلى 9 (عشري)، و A23F فيه أحرف (Hex)." },
              },
            },
            // Phase 8C-3 — an advanced exam item (private store api/src/data/learning-exam-items/791381s.json; the official grader judges it).
            { id: "m02-l02-p01-x-adv-numbers", type: "exam-item", origin: "teacher-enrichment", itemId: "m02-adv-numbers", label: "تدريب متقدّم: أنظمة العد" },
            { id: "m02-l02-p01-lib-t02", type: "library-training", origin: "teacher-enrichment", trainingId: "T02", label: "تدريب 2", requiredModuleId: "791381s-m02" },
            {
              id: "m02-l02-p01-rv1", origin: "teacher-enrichment", revision: true, type: "list", variant: "plain", title: "بعد التدريب", items: [
                { id: "i1", text: [{ text: "بطاقة المراجعة السريعة" }], pageId: "791381s-m39-l01-p02" },
                { id: "i2", text: [{ text: "تدريب إضافي ومراجعة" }], pageId: "791381s-m41-l06-p01" },
                { id: "i3", text: [{ text: "الدرس الكامل وأسئلة البجروت" }], pageId: "791381s-m42-l06-p01" },
              ],
            },
          ],
        },
      ],
    },
  ],
};

export default m02;
