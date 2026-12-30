// Learning Materials — «أوراق تلخيص للمراجعة» (791381s), section 4 «الفئات وقناع الشبكة و CIDR».
//
// Verbatim conversion of booklet PDF pages 14–19 (the section header box → an opener page; each numbered sub-topic → one
// reader page). Every converted block is origin:"book": nothing is added, removed or reworded; bold runs are `strong`, monospace
// runs are `code`, printed box labels are the callout titles. The IP/Mask drawing and the Default Gateway drawing are
// crops of the booklet itself. The «خلاصة الدفعة الأولى» table ends with its Gateway row at the top of PDF page 19.
//
// Enrichment (docs/enterprise-791381s-enrichment-plan.md, Phases 2–4): teacher-enrichment blocks (visuals / activities reused from
// course 791381 after checking their labels against this section, and the end-of-unit «تدريبات الوحدة» lesson) are ADDED after the
// book blocks they explain. The book blocks above stay verbatim — pinned by the book lock (bookLock.test.ts).

import type { ContentModule, ContentSource } from "../../types";

const CID = "791381s";
const src = (pdf: number, end?: number): ContentSource =>
  end ? { kind: "book", sourceId: CID, pdfPageStart: pdf, pdfPageEnd: end } : { kind: "book", sourceId: CID, pdfPageStart: pdf };

const m04: ContentModule = {
  id: "791381s-m04",
  title: "الفئات وقناع الشبكة و CIDR",
  order: 4,
  lessons: [
    {
      id: "791381s-m04-l00",
      title: "افتتاحية الوحدة",
      order: 0,
      pages: [
        {
          id: "791381s-m04-l00-p01",
          title: "الفئات وقناع الشبكة و CIDR",
          order: 1,
          layout: "opener",
          source: src(14),
          blocks: [
            {
              id: "m04-l00-p01-opener", type: "unit-opener", origin: "book",
              unitLabel: "الدفعة الأولى · الوحدة الرابعة · كتاب ص 34–46", unitNumber: "04", title: "الفئات وقناع الشبكة و CIDR",
              subtitle: "كيف نحدّد جزء الشبكة وجزء الجهاز في العنوان؟",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m04-l01",
      title: "الفئات وقناع الشبكة و CIDR",
      order: 1,
      pages: [
        {
          id: "791381s-m04-l01-p01",
          title: "فئات العناوين (Class)",
          order: 1,
          source: src(14, 15),
          blocks: [
            {
              id: "m04-l01-p01-def", type: "text", origin: "book",
              spans: [{ text: "نحدّد الفئة من الرقم الأول (الأيسر) في العنوان فقط.", style: "strong" }],
            },
            {
              id: "m04-l01-p01-intro", type: "text", origin: "book",
              spans: [{ text: "عناوين IPv4 مقسومة إلى مجموعات اسمها فئات. كل فئة مناسبة لحجم مختلف من الشبكات: كبيرة، متوسطة أو صغيرة." }],
            },
            {
              id: "m04-l01-p01-classes", type: "table", origin: "book",
              headers: ["الفئة", "الرقم الأول", "القناع الطبيعي", "CIDR", "عدد الأجهزة تقريبًا", "تُستعمل لـ"],
              rows: [
                ["A", "1 – 126", "255.0.0.0", "/8", "16 مليون", "شبكات كبيرة جدًا"],
                ["B", "128 – 191", "255.255.0.0", "/16", "65 ألف", "شبكات متوسطة"],
                ["C", "192 – 223", "255.255.255.0", "/24", "254", "شبكات صغيرة"],
              ],
              columnDirs: ["rtl", "ltr", "ltr", "ltr", "rtl", "rtl"],
            },
            {
              id: "m04-l01-p01-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "الرقم 127 غير موجود في الجدول لأنه محجوز للجهاز نفسه (Localhost). وما بعد 223 لا نعطيه لأجهزة: من 224 إلى 239 للبث المجموعي (Class D)، ومن 240 محجوز (Class E)." }],
            },
            {
              id: "m04-l01-p01-v-classes", type: "visual", origin: "teacher-enrichment",
              visualId: "791381/m08/address-classes", motion: true,
              source: src(14, 15),
              title: "مخطط: الفئة من الرقم الأول",
              alt: "في الأعلى عبارة «ننظر إلى الرقم الأول من اليسار فقط»، وتحتها العنوان 172.20.5.9 والرقم 172 فيه مميّز. تحته شريط مقسوم إلى ثلاثة مجالات ملوّنة: A من 1 إلى 126، و B من 128 إلى 191، و C من 192 إلى 223. سهم ينزل من الرقم 172 إلى المجال B. وفي الأسفل: «172 بين 128 و 191، إذًا الفئة B».",
              caption: "نحدّد الفئة من الرقم الأول (الأيسر) في العنوان فقط: A من 1 إلى 126، B من 128 إلى 191، C من 192 إلى 223.",
            },
            { id: "m04-l01-p01-examples-label", type: "heading", origin: "book", level: 4, text: "أمثلة" },
            {
              id: "m04-l01-p01-examples", type: "table", origin: "book",
              headers: ["العنوان", "الرقم الأول", "الفئة", "القناع"],
              rows: [
                ["20.20.20.10", "20", "A", "255.0.0.0"],
                ["129.192.168.100", "129", "B", "255.255.0.0"],
                ["200.100.50.1", "200", "C", "255.255.255.0"],
              ],
              columnDirs: ["ltr", "rtl", "rtl", "ltr"],
            },
            {
              id: "m04-l01-p01-examples-note", type: "text", origin: "book",
              spans: [
                { text: "انتبه: " },
                { text: "129.192.168.100", style: "code" },
                { text: " فئة " },
                { text: "B", style: "strong" },
                { text: " مع أن فيه 192 و 168 — لأننا ننظر للرقم الأول فقط!" },
              ],
            },
          ],
        },
        {
          id: "791381s-m04-l01-p02",
          title: "قناع الشبكة (Subnet Mask)",
          order: 2,
          source: src(15),
          blocks: [
            {
              id: "m04-l01-p02-def", type: "text", origin: "book",
              spans: [{ text: "القناع يخبرنا: أي جزء من عنوان IP يخصّ الشبكة، وأي جزء يخصّ الجهاز.", style: "strong" }],
            },
            {
              id: "m04-l01-p02-phone", type: "text", origin: "book",
              spans: [{ text: "مثل رقم الهاتف: المقدمة تخبرنا عن المنطقة، وباقي الرقم يخبرنا عن البيت. كذلك في عنوان IP: جزء للشبكة وجزء للجهاز." }],
            },
            {
              id: "m04-l01-p02-cover", type: "text", origin: "book",
              spans: [
                { text: "القناع يغطّي جزء الشبكة ويترك جزء الجهاز ظاهرًا: " },
                { text: "255 = هذا القسم للشبكة", style: "strong" },
                { text: " و " },
                { text: "0 = هذا القسم للجهاز", style: "strong" },
                { text: "." },
              ],
            },
            {
              id: "m04-l01-p02-drawing", type: "diagram", origin: "book",
              src: "/learning-assets/791381s/cc8dffda3d7b9e5b.png",
              alt: "شبكة من خانات: صف «IP» فيه 192 و 168 و 1 و 100، وصف «Mask» فيه 255 و 255 و 255 و 0؛ الخانتان الأخيرتان (100 و 0) بإطار عريض. تحت الأقسام الثلاثة الأولى عبارة «الشبكة (أول 3 أقسام)» وتحت القسم الأخير كلمة «الجهاز».",
            },
            {
              id: "m04-l01-p02-v-mask", type: "visual", origin: "teacher-enrichment",
              visualId: "791381/m08/subnet-mask", motion: true,
              source: src(15),
              title: "مخطط: القناع يغطّي جزء الشبكة",
              alt: "صفّان من الخانات. الصف الأول IP: العنوان 192.168.1.100. الصف الثاني Mask: القناع 255.255.255.0. الخانات الثلاث الأولى 192 و 168 و 1 تحتها 255، وفوقها «جزء الشبكة». الخانة الأخيرة 100 تحتها 0، ولونها مختلف، وفوقها «جزء الجهاز».",
              caption: "255 = هذا القسم للشبكة، و 0 = هذا القسم للجهاز: في 192.168.1.100 مع 255.255.255.0 الشبكة أول 3 أقسام، والجهاز القسم الأخير.",
            },
          ],
        },
        {
          id: "791381s-m04-l01-p03",
          title: "جزء الشبكة وجزء الجهاز",
          order: 3,
          source: src(15, 16),
          blocks: [
            {
              id: "m04-l01-p03-intro", type: "text", origin: "book",
              spans: [{ text: "الأجهزة في نفس الشبكة لها نفس جزء الشبكة، وكل جهاز له جزء جهاز مختلف عن غيره." }],
            },
            {
              id: "m04-l01-p03-table", type: "table", origin: "book",
              headers: ["القناع", "جزء الشبكة", "جزء الجهاز"],
              rows: [
                ["/8", "القسم الأول فقط", "آخر 3 أقسام"],
                ["/16", "أول قسمين", "آخر قسمين"],
                ["/24", "أول 3 أقسام", "القسم الأخير"],
              ],
              columnDirs: ["ltr", "rtl", "rtl"],
            },
            { id: "m04-l01-p03-examples-label", type: "heading", origin: "book", level: 4, text: "أمثلة" },
            {
              id: "m04-l01-p03-examples", type: "table", origin: "book",
              headers: ["العنوان", "جزء الشبكة", "جزء الجهاز"],
              rows: [
                ["192.168.10.10/24", "192.168.10", "10"],
                ["10.138.10.1/8", "10", "138.10.1"],
                ["172.18.200.100/16", "172.18", "200.100"],
              ],
              columnDirs: ["ltr", "ltr", "ltr"],
            },
            {
              id: "m04-l01-p03-cidr-activity", type: "interactive-diagram", origin: "teacher-enrichment",
              interactionType: "cidr-network-host", version: 1,
              title: "أين ينتهي جزء الشبكة؟",
              description: "اختر أحد أمثلة الصفحة ثم /8 أو /16 أو /24 لترى أي أقسام العنوان لجزء الشبكة وأيها لجزء الجهاز، ثم جرّب المهمة الصغيرة.",
              source: src(15, 16),
              capabilities: { fullscreen: true, reset: true, interactive: true },
              fallback: { text: "مع /8 جزء الشبكة هو القسم الأول فقط (10.138.10.1 ← الشبكة 10 والجهاز 138.10.1)؛ مع /16 أول قسمين (172.18.200.100 ← الشبكة 172.18 والجهاز 200.100)؛ مع /24 أول 3 أقسام (192.168.10.10 ← الشبكة 192.168.10 والجهاز 10)." },
              config: {
                examples: [
                  { address: "192.168.10.10", label: "المثال الأول" },
                  { address: "10.138.10.1", label: "المثال الثاني" },
                  { address: "172.18.200.100", label: "المثال الثالث" },
                ],
                prefixes: [8, 16, 24],
                initialPrefix: 24,
                networkLabel: "شبكة",
                hostLabel: "جهاز",
                note: "الأجهزة في نفس الشبكة لها نفس جزء الشبكة، وكل جهاز له جزء جهاز مختلف عن غيره.",
                task: { prompt: "مهمة: اختر عنوانًا لجهاز آخر في نفس الشبكة (جزء الشبكة نفسه، وجزء الجهاز مختلف).", pick: "اختر" },
              },
            },
            {
              id: "m04-l01-p03-clar1", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "في الامتحان قد يُكتب جزء الجهاز بكلمة " }, { text: "host", style: "strong" }, { text: "، وعنوان الشبكة باسم «معرّف الشبكة» (Network ID). مثال: ما الجزء host في " }, { text: "192.168.7.200/24", style: "code" }, { text: " بالثنائي؟ القناع \u2066/24\u2069، إذن الجزء host هو القسم الأخير فقط: " }, { text: "200 = 128 + 64 + 8", style: "code" }, { text: "، أي " }, { text: "11001000", style: "code" }, { text: "." }],
            },
          ],
        },
        {
          id: "791381s-m04-l01-p04",
          title: "ما هو CIDR؟",
          order: 4,
          source: src(16),
          blocks: [
            {
              id: "m04-l01-p04-def", type: "text", origin: "book",
              spans: [{ text: "CIDR = طريقة مختصرة لكتابة قناع الشبكة: نكتب عدد بتات الشبكة بعد علامة / مثل 24/.", style: "strong" }],
            },
            {
              id: "m04-l01-p04-why", type: "text", origin: "book",
              spans: [
                { text: "لماذا 24؟ لأن كل 255 = 8 بتات ← 255.255.255.0 = 8 + 8 + 8 = " },
                { text: "24", style: "strong" },
                { text: "." },
              ],
            },
            {
              id: "m04-l01-p04-table", type: "table", origin: "book",
              headers: ["الصيغة", "قناع الشبكة", "عدد بتات الشبكة", "عدد الأجهزة تقريبًا"],
              rows: [
                ["/8", "255.0.0.0", "8", "16 مليون"],
                ["/16", "255.255.0.0", "16", "65 ألف"],
                ["/24", "255.255.255.0", "24", "254"],
              ],
              columnDirs: ["ltr", "ltr", "rtl", "rtl"],
            },
            {
              id: "m04-l01-p04-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "من أين يأتي عدد الأجهزة؟", style: "strong" }, { text: " بتات الجهاز = 32 ناقص الرقم بعد الشرطة. عدد الأجهزة = 2 أس بتات الجهاز، ناقص 2 (عنوان الشبكة وعنوان البث). مثال " }, { text: "/24", style: "code" }, { text: ": يبقى 8 بتات، إذن " }, { text: "256 − 2 = 254", style: "code" }, { text: " جهازًا. ومع " }, { text: "/16", style: "code" }, { text: " العدد 65,534. انتبه للكتابة: الشرطة قبل الرقم، مثل " }, { text: "/24", style: "code" }, { text: "." }],
            },
            {
              id: "m04-l01-p04-clar2", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "إذا لم يقف القناع عند خانة كاملة", style: "strong" }, { text: " نحوّل الخانة التي ليست 255 ولا 0 إلى ثنائي ونعدّ الآحاد. مثال: " }, { text: "255.255.255.240", style: "code" }, { text: ": كل 255 فيها 8 آحاد، أي 24، والرقم 240 هو " }, { text: "11110000", style: "code" }, { text: " وفيه 4 آحاد، إذن القناع " }, { text: "/28", style: "code" }, { text: " لأن 24 + 4 = 28. يبقى 4 بتات للأجهزة: " }, { text: "16 − 2 = 14", style: "code" }, { text: " جهازًا." }],
            },
            {
              id: "m04-l01-p04-remember", type: "callout", origin: "book", kind: "remember", title: "تذكّر",
              spans: [
                { text: "كلما " },
                { text: "زاد", style: "strong" },
                { text: " رقم CIDR، زاد الجزء الخاص بالشبكة، و" },
                { text: "قلّ", style: "strong" },
                { text: " الجزء المتاح للأجهزة." },
              ],
            },
          ],
        },
        {
          id: "791381s-m04-l01-p05",
          title: "أول عنوان وآخر عنوان في الشبكة",
          order: 5,
          source: src(17),
          blocks: [
            {
              id: "m04-l01-p05-intro", type: "text", origin: "book",
              spans: [{ text: "عنوان الشبكة هو «اسم» الشبكة نفسها، وعنوان البث يُستعمل لإرسال رسالة لكل الأجهزة، لذلك لا يأخذهما أي حاسوب." }],
            },
            {
              id: "m04-l01-p05-rule", type: "text", origin: "book",
              spans: [
                { text: "في كل شبكة: " },
                { text: "أول عنوان = عنوان الشبكة", style: "strong" },
                { text: "، و" },
                { text: "آخر عنوان = عنوان البث (Broadcast)", style: "strong" },
                { text: ". لا نعطيهما للحواسيب. العناوين بينهما هي للأجهزة." },
              ],
            },
            { id: "m04-l01-p05-ex-label", type: "heading", origin: "book", level: 4, text: "مثال" },
            {
              id: "m04-l01-p05-ex-task", type: "text", origin: "book",
              spans: [{ text: "الشبكة " }, { text: "192.168.1.0/24", style: "code" }, { text: ":" }],
            },
            {
              id: "m04-l01-p05-ex-table", type: "table", origin: "book",
              headers: ["عنوان الشبكة", "عناوين الأجهزة", "عنوان البث"],
              rows: [["192.168.1.0", "192.168.1.1 → 192.168.1.254", "192.168.1.255"]],
              columnDirs: ["ltr", "ltr", "ltr"],
            },
            { id: "m04-l01-p05-more-heading", type: "heading", origin: "book", level: 3, text: "أمثلة أخرى" },
            {
              id: "m04-l01-p05-more-table", type: "table", origin: "book",
              headers: ["عنوان الشبكة", "قناع الشبكة", "مجال عناوين الأجهزة"],
              rows: [
                ["10.10.10.0/24", "255.255.255.0", "10.10.10.1 → 10.10.10.254"],
                ["172.16.40.0/24", "255.255.255.0", "172.16.40.1 → 172.16.40.254"],
                ["192.168.0.0/16", "255.255.0.0", "192.168.0.1 → 192.168.255.254"],
                ["20.113.0.0/16", "255.255.0.0", "20.113.0.1 → 20.113.255.254"],
              ],
              columnDirs: ["ltr", "ltr", "ltr"],
            },
            {
              id: "m04-l01-p05-clar1", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "كيف نجد عنوان الشبكة من عنوان جهاز؟", style: "strong" }, { text: " نُبقي جزء الشبكة، ونكتب 0 في كل أقسام جزء الجهاز. ولعنوان البث نكتب 255 في هذه الأقسام. مثال: الجهاز " }, { text: "10.10.10.10/8", style: "code" }, { text: ": عنوان الشبكة " }, { text: "10.0.0.0", style: "code" }, { text: "، وعنوان البث " }, { text: "10.255.255.255", style: "code" }, { text: ". هذا للأقنعة " }, { text: "/8", style: "code" }, { text: " و " }, { text: "/16", style: "code" }, { text: " و " }, { text: "/24", style: "code" }, { text: ". للأقنعة الأخرى استعمل صفحة «حساب الشبكة» في الاستعداد للامتحان." }],
            },
          ],
        },
        {
          id: "791381s-m04-l01-p06",
          title: "أجهزة في نفس الشبكة",
          order: 6,
          source: src(17, 18),
          blocks: [
            {
              id: "m04-l01-p06-def", type: "text", origin: "book",
              spans: [{ text: "حتى تتواصل الأجهزة في نفس الشبكة: جزء الشبكة يبقى ثابتًا، ونغيّر جزء الجهاز فقط.", style: "strong" }],
            },
            {
              id: "m04-l01-p06-table", type: "table", origin: "book",
              headers: ["الجهاز", "عنوان IP (القناع 24/)"],
              rows: [
                ["PC1", "192.168.1.1"],
                ["PC2", "192.168.1.2"],
                ["Printer", "192.168.1.10"],
                ["Phone", "192.168.1.20"],
              ],
              columnDirs: ["rtl", "ltr"],
            },
            {
              id: "m04-l01-p06-v-same-network", type: "visual", origin: "teacher-enrichment",
              visualId: "791381/m08/same-network", motion: true,
              source: src(17, 18),
              title: "رسم توضيحي: أجهزة في نفس الشبكة",
              alt: "أربعة أجهزة متصلة بدائرة «شبكة /24»: PC1 بالعنوان 192.168.1.1، و PC2 بالعنوان 192.168.1.2، و Printer بالعنوان 192.168.1.10، و Phone بالعنوان 192.168.1.20؛ الجزء 192.168.1 ملوّن بلون واحد عند الجميع، والقسم الأخير بلون آخر.",
              caption: "جزء الشبكة 192.168.1 يبقى ثابتًا عند كل الأجهزة، ونغيّر جزء الجهاز فقط (1، 2، 10، 20).",
            },
            { id: "m04-l01-p06-ex-label", type: "heading", origin: "book", level: 4, text: "مثال: أعطِ عنوانًا لـ PC2" },
            {
              id: "m04-l01-p06-ex-pc1", type: "text", origin: "book",
              spans: [{ text: "عنوان PC1 هو " }, { text: "172.18.10.10/16", style: "code" }],
            },
            {
              id: "m04-l01-p06-ex-keep", type: "text", origin: "book",
              spans: [
                { text: "القناع 16/ ← نُبقي " },
                { text: "172.18", style: "strong" },
                { text: " ونغيّر الباقي." },
              ],
            },
            {
              id: "m04-l01-p06-ex-pc2", type: "text", origin: "book",
              spans: [{ text: "عنوان مناسب لـ PC2 هو " }, { text: "172.18.50.7", style: "code" }, { text: " ✓" }],
            },
            {
              id: "m04-l01-p06-ex-dont", type: "text", origin: "book",
              spans: [{ text: "لا تستعمل نفس عنوان PC1!" }],
            },
          ],
        },
        {
          id: "791381s-m04-l01-p07",
          title: "البوابة الافتراضية (Default Gateway)",
          order: 7,
          source: src(18, 19),
          blocks: [
            {
              id: "m04-l01-p07-def", type: "text", origin: "book",
              spans: [{ text: "البوابة الافتراضية هي غالبًا عنوان الراوتر. وظيفتها: إخراج البيانات من الشبكة المحلية إلى الإنترنت أو إلى شبكة أخرى.", style: "strong" }],
            },
            {
              id: "m04-l01-p07-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "البوابة هي عنوان منفذ الراوتر " }, { text: "داخل شبكة الحاسوب نفسها", style: "strong" }, { text: ". في الشبكة " }, { text: "192.168.10.0/24", style: "code" }, { text: " يمكن أن تكون " }, { text: "192.168.10.1", style: "code" }, { text: "، ولا يمكن أن تكون عنوان الشبكة " }, { text: "192.168.10.0", style: "code" }, { text: " ولا عنوان البث " }, { text: "192.168.10.255", style: "code" }, { text: "." }],
            },
            {
              id: "m04-l01-p07-route", type: "text", origin: "book",
              spans: [{ text: "عندما يكون الهدف خارج الشبكة المحلية (مثل موقع في الإنترنت)، يرسل الحاسوب الرسالة إلى البوابة، والبوابة تكمل الطريق." }],
            },
            {
              id: "m04-l01-p07-drawing", type: "diagram", origin: "book",
              src: "/learning-assets/791381s/46cfaed59f993987.png",
              alt: "إطار متقطع عنوانه «الشبكة المحلية» فيه حاسوبان متصلان بـ Switch؛ سهم من الشبكة المحلية إلى Router، وسهم من Router إلى سحابة «الإنترنت». تحت Router عبارة «البوابة: 192.168.1.1»، وبجانبه عبارة «كل ما يخرج من الشبكة يمرّ عبر البوابة».",
            },
            {
              id: "m04-l01-p07-gateway-flow", type: "animation", origin: "teacher-enrichment",
              animationType: "gateway-flow", version: 1,
              title: "كل ما يخرج من الشبكة يمرّ عبر البوابة",
              description: "اختر الوجهة ثم اضغط «أرسل البيانات»: داخل الشبكة المحلية تبقى البيانات في الشبكة، أما إلى الإنترنت فيرسلها الحاسوب إلى البوابة (الراوتر) والبوابة تكمل الطريق. هذه شبكة أخرى غير مثال الصفحة السابقة: هنا العنوان 192.168.1.1 هو للراوتر.",
              source: src(18),
              capabilities: { fullscreen: true, replay: true, reset: true, animated: true, interactive: true },
              fallback: { text: "الشبكة المحلية (حاسوبان متصلان بـ Switch) ← Router وهو البوابة 192.168.1.1 ← الإنترنت. عندما يكون الهدف خارج الشبكة المحلية يرسل الحاسوب الرسالة إلى البوابة، والبوابة تكمل الطريق." },
              config: {
                sender: { label: "PC1" },
                local: { label: "PC2" },
                switchLabel: "Switch",
                router: { label: "Router", role: "البوابة", address: "192.168.1.1" },
                outside: { label: "الإنترنت" },
                localCaption: "الهدف داخل الشبكة المحلية: البيانات تبقى في الشبكة المحلية ولا تخرج عبر البوابة.",
                outsideCaption: "الهدف خارج الشبكة المحلية: الحاسوب يرسل الرسالة إلى البوابة (الراوتر)، والبوابة تكمل الطريق إلى الإنترنت.",
              },
            },
            {
              id: "m04-l01-p07-points", type: "list", origin: "book", variant: "plain",
              items: [
                {
                  id: "m04-l01-p07-pt1",
                  text: [
                    { text: "في البيت تكون البوابة غالبًا " },
                    { text: "192.168.1.1", style: "code" },
                    { text: " أو " },
                    { text: "192.168.0.1", style: "code" },
                    { text: "." },
                  ],
                },
                {
                  id: "m04-l01-p07-pt2",
                  text: [
                    { text: "بدون بوابة:", style: "strong" },
                    { text: " الشبكة المحلية قد تعمل، لكن الأجهزة " },
                    { text: "لن تصل إلى الإنترنت", style: "strong" },
                    { text: "." },
                  ],
                },
              ],
            },
            { id: "m04-l01-p07-summary-label", type: "heading", origin: "book", level: 4, text: "خلاصة الدفعة الأولى" },
            {
              id: "m04-l01-p07-summary", type: "table", origin: "book",
              headers: ["الشبكة", "أجهزة متصلة لتبادل المعلومات."],
              rows: [
                ["IP", "عنوان خاص لكل جهاز."],
                ["Subnet Mask", "يحدّد جزء الشبكة وجزء الجهاز."],
                ["CIDR", "طريقة مختصرة لكتابة القناع، مثل 24/."],
                ["Gateway", "الباب الذي يخرج منه الجهاز إلى الخارج (الراوتر)."],
              ],
            },
            {
              id: "m04-l01-p07-clar2", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "كلمة «خاص» في الخلاصة تعني رقمًا يميّز الجهاز في شبكته. العنوان نفسه قد يكون خاصًا (Private) أو عامًا (Public)." }],
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m04-l02",
      title: "تدريبات الوحدة",
      order: 2,
      pages: [
        {
          id: "791381s-m04-l02-p01",
          title: "تدريبات الوحدة: الفئات وقناع الشبكة و CIDR",
          order: 1,
          layout: "practice",
          source: src(14, 19),
          blocks: [
            {
              id: "m04-l02-p01-q01", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "ما فئة العنوان 129.192.168.100؟",
                options: [{ id: "a", text: "A" }, { id: "b", text: "B", correct: true }, { id: "c", text: "C" }],
                feedback: { explanation: "129.192.168.100 فئة B مع أن فيه 192 و 168 — لأننا ننظر للرقم الأول فقط (129 بين 128 و 191)." },
              },
            },
            {
              id: "m04-l02-p01-q02", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "ما القناع الطبيعي للعنوان 200.100.50.1؟",
                options: [{ id: "a", text: "255.0.0.0" }, { id: "b", text: "255.255.0.0" }, { id: "c", text: "255.255.255.0", correct: true }],
                feedback: { explanation: "الرقم الأول 200 بين 192 و 223، فالعنوان فئة C، وقناعها الطبيعي 255.255.255.0." },
              },
            },
            {
              id: "m04-l02-p01-q03", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "في العنوان 10.138.10.1/8، ما جزء الشبكة؟",
                options: [{ id: "a", text: "10", correct: true }, { id: "b", text: "10.138" }, { id: "c", text: "10.138.10" }, { id: "d", text: "138.10.1" }],
                feedback: { explanation: "مع /8 جزء الشبكة هو القسم الأول فقط، وجزء الجهاز آخر 3 أقسام: 10.138.10.1/8 ← الشبكة 10 والجهاز 138.10.1." },
              },
            },
            {
              id: "m04-l02-p01-q04", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "عنوان PC1 هو 172.18.10.10/16. أيّ عنوان مناسب لـ PC2؟",
                options: [{ id: "a", text: "172.19.50.7" }, { id: "b", text: "172.18.10.10" }, { id: "c", text: "10.18.50.7" }, { id: "d", text: "172.18.50.7", correct: true }],
                feedback: { explanation: "القناع \u2066/16\u2069 ← نُبقي 172.18 ونغيّر الباقي، فعنوان مناسب لـ PC2 هو 172.18.50.7. ولا تستعمل نفس عنوان PC1!" },
              },
            },
            {
              id: "m04-l02-p01-q05", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "ما وظيفة البوابة الافتراضية (Default Gateway)؟",
                options: [{ id: "a", text: "تحديد فئة العنوان من الرقم الأول." }, { id: "b", text: "إخراج البيانات من الشبكة المحلية إلى الإنترنت أو إلى شبكة أخرى.", correct: true }, { id: "c", text: "إعطاء كل الأجهزة نفس العنوان." }, { id: "d", text: "كتابة القناع بطريقة مختصرة مثل \u2066/24\u2069." }],
                feedback: { explanation: "البوابة الافتراضية هي غالبًا عنوان الراوتر. وظيفتها: إخراج البيانات من الشبكة المحلية إلى الإنترنت أو إلى شبكة أخرى." },
              },
            },
            {
              id: "m04-l02-p01-q06", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "كلما زاد رقم CIDR، زاد الجزء المتاح للأجهزة.", answer: false, feedback: { explanation: "كلما زاد رقم CIDR، زاد الجزء الخاص بالشبكة، وقلّ الجزء المتاح للأجهزة." } },
            },
            {
              id: "m04-l02-p01-q07", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "بدون بوابة لا تعمل الشبكة المحلية أبدًا.", answer: false, feedback: { explanation: "بدون بوابة: الشبكة المحلية قد تعمل، لكن الأجهزة لن تصل إلى الإنترنت." } },
            },
            {
              id: "m04-l02-p01-q08", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "في كل شبكة: أول عنوان = عنوان الشبكة، وآخر عنوان = عنوان البث (Broadcast)، ولا نعطيهما للحواسيب.", answer: true, feedback: { explanation: "في كل شبكة: أول عنوان = عنوان الشبكة، وآخر عنوان = عنوان البث (Broadcast). لا نعطيهما للحواسيب، والعناوين بينهما هي للأجهزة." } },
            },
            {
              id: "m04-l02-p01-q09", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "wordBank", prompt: "أكمل الفراغات من مخزن الكلمات:",
                segments: ["القناع يغطّي جزء ", { blank: "b1" }, " ويترك جزء ", { blank: "b2" }, " ظاهرًا: 255 = هذا القسم ", { blank: "b3" }, " و 0 = هذا القسم ", { blank: "b4" }, "."],
                bank: ["للجهاز", "الشبكة", "للبث", "الجهاز", "للشبكة"],
                answers: { b1: "الشبكة", b2: "الجهاز", b3: "للشبكة", b4: "للجهاز" },
                feedback: { explanation: "القناع يغطّي جزء الشبكة ويترك جزء الجهاز ظاهرًا: 255 = هذا القسم للشبكة و 0 = هذا القسم للجهاز." },
              },
            },
            {
              id: "m04-l02-p01-q10", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "matching", prompt: "صِل كل صيغة CIDR بقناع الشبكة المقابل:",
                left: [{ id: "p8", text: "/8" }, { id: "p16", text: "/16" }, { id: "p24", text: "/24" }],
                right: [{ id: "r1", text: "255.255.255.0" }, { id: "r2", text: "255.0.0.0" }, { id: "r3", text: "255.255.0.0" }],
                pairs: { p8: "r2", p16: "r3", p24: "r1" },
                feedback: { explanation: "كل 255 = 8 بتات: /8 = 255.0.0.0، /16 = 255.255.0.0، /24 = 255.255.255.0 (8 + 8 + 8 = 24)." },
              },
            },
            {
              id: "m04-l02-p01-q11", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "matching", prompt: "خلاصة الدفعة الأولى: صِل كل مصطلح بمعناه:",
                left: [{ id: "net", text: "الشبكة" }, { id: "ip", text: "IP" }, { id: "mask", text: "Subnet Mask" }, { id: "cidr", text: "CIDR" }, { id: "gw", text: "Gateway" }],
                right: [
                  { id: "r1", text: "طريقة مختصرة لكتابة القناع، مثل \u2066/24\u2069." },
                  { id: "r2", text: "الباب الذي يخرج منه الجهاز إلى الخارج (الراوتر)." },
                  { id: "r3", text: "أجهزة متصلة لتبادل المعلومات." },
                  { id: "r4", text: "يحدّد جزء الشبكة وجزء الجهاز." },
                  { id: "r5", text: "رقم يميّز كل جهاز في الشبكة (خاص أو عام)." },
                ],
                pairs: { net: "r3", ip: "r5", mask: "r4", cidr: "r1", gw: "r2" },
                feedback: { explanation: "الشبكة: أجهزة متصلة لتبادل المعلومات. IP: رقم يميّز كل جهاز في الشبكة، وقد يكون خاصًا أو عامًا. Subnet Mask: يحدّد جزء الشبكة وجزء الجهاز. CIDR: طريقة مختصرة لكتابة القناع، مثل \u2066/24\u2069. Gateway: الباب الذي يخرج منه الجهاز إلى الخارج (الراوتر)." },
              },
            },
            {
              id: "m04-l02-p01-q12", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "classify", prompt: "في الشبكة 192.168.1.0/24: صنّف كل عنوان حسب دوره.",
                groups: [{ id: "network", text: "عنوان الشبكة" }, { id: "host", text: "عنوان جهاز" }, { id: "broadcast", text: "عنوان البث" }],
                items: [
                  { id: "i1", text: "192.168.1.254" },
                  { id: "i2", text: "192.168.1.0" },
                  { id: "i3", text: "192.168.1.255" },
                  { id: "i4", text: "192.168.1.1" },
                ],
                assign: { i1: "host", i2: "network", i3: "broadcast", i4: "host" },
                feedback: { explanation: "الشبكة 192.168.1.0/24: عنوان الشبكة 192.168.1.0، عناوين الأجهزة 192.168.1.1 → 192.168.1.254، عنوان البث 192.168.1.255." },
              },
            },
            // Phase 8C-3 — an advanced exam item (private store api/src/data/learning-exam-items/791381s.json; the official grader judges it).
            { id: "m04-l02-p01-x-adv-classes", type: "exam-item", origin: "teacher-enrichment", itemId: "m04-adv-classes", label: "تدريب متقدّم: الفئات وقناع الشبكة" },
            { id: "m04-l02-p01-lib-t05", type: "library-training", origin: "teacher-enrichment", trainingId: "T05", label: "تدريب 5", requiredModuleId: "791381s-m04" },
            {
              id: "m04-l02-p01-rv1", origin: "teacher-enrichment", revision: true, type: "list", variant: "plain", title: "بعد التدريب", items: [
                { id: "i1", text: [{ text: "بطاقة المراجعة السريعة" }], pageId: "791381s-m39-l01-p04" },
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

export default m04;
