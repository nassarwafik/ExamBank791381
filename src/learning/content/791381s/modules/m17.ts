// Learning Materials — «أوراق تلخيص للمراجعة» (791381s), section 17 «Native و Tagged و Untagged».
//
// Verbatim conversion of booklet PDF pages 48–51 (the section header box → an opener page; each numbered sub-topic → one
// reader page). Every converted block is origin:"book": nothing is added, removed or reworded; bold runs are `strong`, monospace
// runs are `code`, printed box labels are the callout titles. The tagged-packet drawing is a crop of the booklet itself.
//
// Enrichment (docs/enterprise-791381s-enrichment-plan.md, Phases 2–5; the network lab: Phase 8B-3): teacher-enrichment blocks (visuals / activities reused from
// course 791381 after checking their labels against this section, and the end-of-unit «تدريبات الوحدة» lesson) are ADDED after the
// book blocks they explain. The book blocks above stay verbatim — pinned by the book lock (bookLock.test.ts).

import type { ContentModule, ContentSource } from "../../types";

const CID = "791381s";
const src = (pdf: number, end?: number): ContentSource =>
  end ? { kind: "book", sourceId: CID, pdfPageStart: pdf, pdfPageEnd: end } : { kind: "book", sourceId: CID, pdfPageStart: pdf };

const m17: ContentModule = {
  id: "791381s-m17",
  title: "Native و Tagged و Untagged",
  order: 17,
  lessons: [
    {
      id: "791381s-m17-l00",
      title: "افتتاحية الوحدة",
      order: 0,
      pages: [
        {
          id: "791381s-m17-l00-p01",
          title: "Native و Tagged و Untagged",
          order: 1,
          layout: "opener",
          source: src(48),
          blocks: [
            {
              id: "m17-l00-p01-opener", type: "unit-opener", origin: "book",
              unitLabel: "الدفعة الرابعة · كتاب ص 135–138", unitNumber: "17", title: "Native و Tagged و Untagged",
              subtitle: "كيف يعرف السويتش لأي VLAN تنتمي كل رسالة تمرّ في كابل Trunk؟",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m17-l01",
      title: "Native و Tagged و Untagged",
      order: 1,
      pages: [
        {
          id: "791381s-m17-l01-p01",
          title: "ما هو الـ Tag؟",
          order: 1,
          source: src(48, 49),
          blocks: [
            {
              id: "m17-l01-p01-def", type: "text", origin: "book",
              spans: [{ text: "الـ Tag = علامة داخل الحزمة تخبر السويتش: هذه الحزمة تابعة لـ VLAN رقم كذا.", style: "strong" }],
            },
            {
              id: "m17-l01-p01-clar1", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "بشكل أدق: السويتش يضيف الـ Tag إلى الإطار (Frame) في الطبقة 2، وليس إلى Packet. اسم المعيار 802.1Q، ويُكتب في الأوامر " }, { text: "dot1q", style: "code" }, { text: "." }],
            },
            {
              id: "m17-l01-p01-intro", type: "text", origin: "book",
              spans: [{ text: "في كابل Trunk تمرّ رسائل من عدة VLAN معًا. حتى لا تختلط، نلصق على كل رسالة «ملصقًا» عليه رقم VLAN — مثل ملصق اسم الصف على دفتر الطالب." }],
            },
            {
              id: "m17-l01-p01-drawing", type: "diagram", origin: "book",
              src: "/learning-assets/791381s/0cf86d4a49977049.png",
              alt: "شريط حزمة مقسوم إلى أجزاء: «فحص»، «البيانات»، جزء مؤطّر بخط عريض مكتوب فيه «Tag» و«VLAN 10»، ثم «MAC».",
              caption: "الحزمة مع Tag (علامة) فيها رقم VLAN",
            },
          ],
        },
        {
          id: "791381s-m17-l01-p02",
          title: "الأنواع الثلاثة",
          order: 2,
          source: src(49),
          blocks: [
            {
              id: "m17-l01-p02-cards", type: "list", origin: "book", variant: "cards",
              items: [
                {
                  id: "m17-l01-p02-c1", term: "Tagged · مع علامة",
                  text: [
                    { text: "الحزمة تحمل رقم VLAN. تُستخدم عبر وصلات " },
                    { text: "Trunk", style: "strong" },
                    { text: ". " },
                    { text: "مثال:", style: "strong" },
                    { text: " VLAN 10 و 20" },
                  ],
                },
                {
                  id: "m17-l01-p02-c2", term: "Untagged · بدون علامة",
                  text: [
                    { text: "الحزمة بدون Tag. تظهر في منافذ " },
                    { text: "Access", style: "strong" },
                    { text: " للأجهزة العادية. " },
                    { text: "مثال:", style: "strong" },
                    { text: " حاسوب، طابعة" },
                  ],
                },
                {
                  id: "m17-l01-p02-c3", term: "Native · الأصلية",
                  text: [
                    { text: "VLAN تمرّ عبر " },
                    { text: "Trunk بدون Tag", style: "strong" },
                    { text: "، للتوافق مع أجهزة قديمة. " },
                    { text: "يُفضّل", style: "strong" },
                    { text: " تغييرها من VLAN 1" },
                  ],
                },
              ],
            },
            {
              // ENRICHMENT: SVG — the three cards in one picture: Tagged (VLAN 10 · 20 on Trunk), Untagged (Access), Native
              // (crosses the Trunk without a Tag; 99 is the unit's own Native example, p03).
              id: "m17-l01-p02-v-tagged-untagged-native", type: "visual", origin: "teacher-enrichment",
              visualId: "791381/m03/tagged-untagged-native", motion: true,
              source: src(49),
              title: "رسم توضيحي: Tagged و Untagged و Native",
              alt: "سويتشان SW1 و SW2 بينهما وصلة Trunk من المنفذ F0/24. تعبرها ثلاث حزم: حزمة VLAN 10 عليها «Tag 10»، وحزمة VLAN 20 عليها «Tag 20»، وحزمة VLAN 99 عليها «بلا Tag». تحت SW1 حاسوب PC على المنفذ F0/1. وبجانبه شرح الحالات الثلاث: Tagged: حزم VLAN 10 و 20 تحمل Tag. Native: حزم VLAN 99 تعبر Trunk بلا Tag. Untagged: منفذ Access للجهاز بلا Tag.",
              caption: "على Trunk: VLAN 10 و 20 مع Tag، والـ Native بدون Tag · على منفذ Access: الحزمة بدون Tag.",
            },
            {
              id: "m17-l01-p02-remember", type: "callout", origin: "book", kind: "remember", title: "تذكّر",
              spans: [
                { text: "Access", style: "strong" },
                { text: " = لجهاز عادي (بدون Tag).   " },
                { text: "Trunk", style: "strong" },
                { text: " = وصلة بين أجهزة الشبكة (مع Tag)." },
              ],
            },
          ],
        },
        {
          id: "791381s-m17-l01-p03",
          title: "إعداد Native VLAN",
          order: 3,
          source: src(49, 50),
          blocks: [
            {
              id: "m17-l01-p03-intro", type: "text", origin: "book",
              spans: [{ text: "بشكل تلقائي تكون Native VLAN هي VLAN 1. لأسباب أمنية نغيّرها إلى رقم آخر لا نستعمله للأجهزة، مثل 99." }],
            },
            { id: "m17-l01-p03-cli-h", type: "heading", origin: "book", level: 4, text: "Switch CLI", dir: "ltr" },
            {
              id: "m17-l01-p03-cli", type: "code", origin: "book", language: "cli", dir: "ltr",
              code: "① Switch(config)# interface f0/24\n② Switch(config-if)# switchport mode trunk\n③ Switch(config-if)# switchport trunk native vlan 99",
            },
            {
              id: "m17-l01-p03-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "نكتب الأوامر نفسها على السويتش الثاني.", style: "strong" }, { text: " رقم الـ Native VLAN يجب أن يكون واحدًا في الطرفين، وإلا تظهر الرسالة " }, { text: "Native VLAN mismatch", style: "code" }, { text: "." }],
            },
            {
              id: "m17-l01-p03-clar3", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "قبل هذه الأوامر ننشئ الشبكة على كل سويتش: " }, { text: "vlan 99", style: "code" }, { text: " ثم " }, { text: "exit", style: "code" }, { text: ". تغيير رقم الـ Native لا ينشئ الـ VLAN وحده." }],
            },
            {
              id: "m17-l01-p03-steps", type: "list", origin: "book", variant: "ordered",
              items: [
                { id: "m17-l01-p03-s1", text: [{ text: "نختار المنفذ الذي يربط بين السويتشات (F0/24)." }] },
                { id: "m17-l01-p03-s2", text: [{ text: "نجعله Trunk حتى يمرّر عدة VLAN." }] },
                { id: "m17-l01-p03-s3", text: [{ text: "نجعل VLAN 99 هي الـ Native بدل VLAN 1." }] },
              ],
            },
            {
              id: "m17-l01-p03-why", type: "callout", origin: "book", kind: "summary", title: "لماذا؟",
              spans: [
                { text: "الـ Native VLAN لا تحمل Tag على وصلة Trunk، لذلك يُفضّل " },
                { text: "عدم تركها على VLAN 1", style: "strong" },
                { text: " لأسباب أمنية." },
              ],
            },
            {
              id: "m17-l01-p03-clar2", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "السبب الأدق: كل منافذ السويتش تكون في VLAN 1 من البداية. لذلك نختار للـ Native رقمًا لا يستعمله أي جهاز، مثل 99." }],
            },
            {
              // ENRICHMENT: CLI simulation — the booklet's own box ① interface f0/24 ② switchport mode trunk
              // ③ switchport trunk native vlan 99.
              id: "m17-l01-p03-sim", type: "simulation", origin: "teacher-enrichment",
              simulationType: "cli-terminal", version: 1,
              source: src(49, 50),
              title: "مثال موجّه: Native VLAN 99 على المنفذ F0/24",
              description: "أنت في وضع الإعدادات العامة. نفّذ أسطر صندوق Switch CLI الثلاثة بالترتيب. محاكاة تعليمية مبسّطة، ليست جهازًا حقيقيًا.",
              capabilities: { fullscreen: true, reset: true, interactive: true },
              fallback: { text: "المثال الموجّه: \u2066Switch(config)#\u2069 interface f0/24 ثم switchport mode trunk ثم switchport trunk native vlan 99." },
              config: {
                kind: "guided",
                device: "switch",
                startMode: "global",
                intro: "أنت في وضع الإعدادات العامة \u2066Switch(config)#\u2069. اجعل VLAN 99 هي الـ Native على المنفذ الذي يربط بين السويتشات، بدل VLAN 1.",
                steps: [
                  { id: "s1", instruction: "اختر المنفذ الذي يربط بين السويتشات (F0/24)", expect: { command: "interface", args: { interfaces: ["f0/24"] } }, success: "✓ أحسنت — الموجّه الآن \u2066Switch(config-if)#\u2069", hints: ["السطر ① في صندوق Switch CLI.", "interface ثم f0/24."] },
                  { id: "s2", instruction: "اجعله Trunk حتى يمرّر عدة VLAN", expect: { command: "switchport-mode", args: { mode: "trunk" } }, hints: ["السطر ② في الصندوق.", "switchport mode ثم trunk."] },
                  { id: "s3", instruction: "اجعل VLAN 99 هي الـ Native بدل VLAN 1", expect: { command: "switchport-trunk-native-vlan", args: { vlanId: 99 } }, hints: ["السطر ③ في الصندوق: الكلمة native.", "switchport trunk native vlan 99"] },
                ],
                completion: "✓ أحسنت — F0/24 أصبح Trunk، والـ Native VLAN عليه هي 99 بدل VLAN 1: الـ Native لا تحمل Tag على وصلة Trunk، لذلك لا نتركها على VLAN 1 لأسباب أمنية.",
              },
            },
          ],
        },
        {
          id: "791381s-m17-l01-p04",
          title: "إعداد Tagged VLAN عبر Trunk",
          order: 4,
          source: src(50),
          blocks: [
            {
              id: "m17-l01-p04-intro", type: "text", origin: "book",
              spans: [{ text: "نستطيع أن نحدّد أي VLAN مسموح لها أن تمرّ في كابل Trunk، فلا يمرّ إلا ما نحتاجه." }],
            },
            { id: "m17-l01-p04-cli-h", type: "heading", origin: "book", level: 4, text: "Switch CLI", dir: "ltr" },
            {
              id: "m17-l01-p04-cli", type: "code", origin: "book", language: "cli", dir: "ltr",
              code: "① Switch(config)# interface f0/24\n② Switch(config-if)# switchport mode trunk\n③ Switch(config-if)# switchport trunk allowed vlan 10,20",
            },
            {
              id: "m17-l01-p04-steps", type: "list", origin: "book", variant: "ordered",
              items: [
                { id: "m17-l01-p04-s1", text: [{ text: "نختار منفذ الوصلة." }] },
                { id: "m17-l01-p04-s2", text: [{ text: "نجعله Trunk ليسمح بمرور عدة VLAN." }] },
                { id: "m17-l01-p04-s3", text: [{ text: "allowed vlan 10,20", style: "strong" }, { text: ": نسمح فقط لـ VLAN 10 و 20 بالمرور." }] },
              ],
            },
            {
              id: "m17-l01-p04-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "هذا الأمر " }, { text: "يستبدل القائمة كلها", style: "strong" }, { text: ". لإضافة VLAN 30 دون حذف 10 و20 نكتب: " }, { text: "switchport trunk allowed vlan add 30", style: "code" }, { text: ". وللفحص: " }, { text: "show interfaces trunk", style: "code" }, { text: "." }],
            },
            {
              id: "m17-l01-p04-clar3", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "إذا كانت الـ Native هي 99 وأردنا أن تمرّ بيانات VLAN 99 أيضًا، نضيفها إلى القائمة: " }, { text: "switchport trunk allowed vlan 10,20,99", style: "code" }, { text: ". بدونها تمرّ 10 و 20 بشكل طبيعي، ولا تمرّ بيانات 99." }],
            },
            {
              id: "m17-l01-p04-benefit", type: "callout", origin: "book", kind: "summary", title: "الفائدة",
              spans: [{ text: "كل حزمة تحمل Tag برقم VLAN، فيعرف السويتش في الطرف الآخر مصدر كل حزمة ويرسلها للقسم الصحيح." }],
            },
            {
              id: "m17-l01-p04-clar2", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "كل الإطارات على Trunk تحمل Tag " }, { text: "ما عدا إطارات الـ Native VLAN", style: "strong" }, { text: ". والسويتش هو الذي يضيف الـ Tag ويزيله، والحاسوب لا يراه." }],
            },
            {
              // ENRICHMENT: CLI simulation — the booklet's own box ① interface f0/24 ② switchport mode trunk
              // ③ switchport trunk allowed vlan 10,20.
              id: "m17-l01-p04-sim", type: "simulation", origin: "teacher-enrichment",
              simulationType: "cli-terminal", version: 1,
              source: src(50),
              title: "تحدّي الأمر: السماح لـ VLAN 10 و 20 فقط على Trunk",
              description: "أنت في وضع الإعدادات العامة. اكتب الأمر المطلوب في كل سؤال كما في صندوق Switch CLI؛ المحاكي لا يكشف الإجابة. محاكاة تعليمية مبسّطة، ليست جهازًا حقيقيًا.",
              capabilities: { fullscreen: true, reset: true, interactive: true },
              fallback: { text: "التحدّي: \u2066Switch(config)#\u2069 interface f0/24 ثم switchport mode trunk ثم switchport trunk allowed vlan 10,20." },
              config: {
                kind: "challenge",
                device: "switch",
                startMode: "global",
                intro: "أنت في وضع الإعدادات العامة \u2066Switch(config)#\u2069. حدّد أي VLAN مسموح لها أن تمرّ في كابل Trunk.",
                steps: [
                  { id: "c1", instruction: "اختر منفذ الوصلة F0/24", expect: { command: "interface", args: { interfaces: ["f0/24"] } }, hints: ["السطر ① في صندوق Switch CLI.", "interface ثم اسم المنفذ."] },
                  { id: "c2", instruction: "اجعله Trunk ليسمح بمرور عدة VLAN", expect: { command: "switchport-mode", args: { mode: "trunk" } }, hints: ["السطر ② في الصندوق.", "switchport mode ثم نوع المنفذ."] },
                  { id: "c3", instruction: "اسمح فقط لـ VLAN 10 و 20 بالمرور", expect: { command: "switchport-trunk-allowed-vlan", args: { vlans: [10, 20] } }, hints: ["السطر ③ في الصندوق: الكلمة allowed (لا native).", "switchport trunk allowed vlan ثم الرقمان مفصولان بفاصلة."] },
                ],
                allowed: ["switchport-mode", "switchport-trunk-allowed-vlan"],
                completion: "✓ صحيح — لا يمرّ في كابل Trunk إلا VLAN 10 و 20، والـ Tag يحمل رقم VLAN فيعرف السويتش في الطرف الآخر مصدرها.",
              },
            },
          ],
        },
        {
          id: "791381s-m17-l01-p05",
          title: "إعداد Untagged / Access (تذكير)",
          order: 5,
          source: src(50, 51),
          blocks: [
            { id: "m17-l01-p05-cli-h", type: "heading", origin: "book", level: 4, text: "Switch CLI", dir: "ltr" },
            {
              id: "m17-l01-p05-cli", type: "code", origin: "book", language: "cli", dir: "ltr",
              code: "① Switch(config)# interface f0/1\n② Switch(config-if)# switchport mode access\n③ Switch(config-if)# switchport access vlan 10",
            },
            {
              id: "m17-l01-p05-steps", type: "list", origin: "book", variant: "ordered",
              items: [
                { id: "m17-l01-p05-s1", text: [{ text: "منفذ لجهاز نهائي مثل حاسوب." }] },
                { id: "m17-l01-p05-s2", text: [{ text: "المنفذ ينتمي إلى VLAN واحدة." }] },
                { id: "m17-l01-p05-s3", text: [{ text: "الجهاز يرسل ويستقبل " }, { text: "بدون Tag", style: "strong" }, { text: "." }] },
              ],
            },
            {
              // ENRICHMENT: SVG — the page's own box (interface f0/1 → switchport mode access → switchport access vlan 10):
              // the device joins VLAN 10 and sends / receives without a Tag.
              id: "m17-l01-p05-v-access-port", type: "visual", origin: "teacher-enrichment",
              visualId: "791381/m03/access-port-assignment", motion: true,
              source: src(50),
              title: "رسم توضيحي: منفذ Access في VLAN 10",
              alt: "ثلاثة أوامر مرقّمة تظهر بالترتيب: 1 interface f0/1، ثم 2 switchport mode access، ثم 3 switchport access vlan 10. بجانبها إطار VLAN 10 فيه سويتش وحاسوب موصول بالمنفذ F0/1. بعد الأمر الثالث تظهر تحت الحاسوب عبارة «عضو في VLAN 10». وتحت الأوامر: لعدة منافذ معًا يكون الأمر الأول interface range f0/1-10.",
              caption: "منفذ Access لجهاز نهائي: ينتمي إلى VLAN واحدة، والجهاز يرسل ويستقبل بدون Tag.",
            },
            {
              id: "m17-l01-p05-table", type: "table", origin: "book",
              headers: ["النوع", "Access Port", "Trunk Port"],
              rows: [
                ["متصل بـ", "جهاز عادي (حاسوب، طابعة)", "سويتش آخر أو راوتر"],
                ["كم VLAN؟", "VLAN واحدة", "عدة VLAN"],
                ["Tag؟", "بدون Tag", "مع Tag (ما عدا Native)"],
                ["الأمر", "switchport mode access", "switchport mode trunk"],
              ],
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m17-l02",
      title: "تدريبات الوحدة",
      order: 2,
      pages: [
        {
          id: "791381s-m17-l02-p01",
          title: "تدريبات الوحدة: Native و Tagged و Untagged",
          order: 1,
          layout: "practice",
          source: src(48, 51),
          blocks: [
            {
              id: "m17-l02-p01-q01", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "ما هو الـ Tag؟",
                options: [{ id: "a", text: "كلمة مرور نضعها على المنفذ." }, { id: "b", text: "علامة داخل الحزمة تخبر السويتش أن هذه الحزمة تابعة لـ VLAN رقم كذا.", correct: true }, { id: "c", text: "عنوان IP للسويتش." }, { id: "d", text: "اسم VLAN مثل MNG." }],
                feedback: { explanation: "الـ Tag = علامة داخل الحزمة تخبر السويتش: هذه الحزمة تابعة لـ VLAN رقم كذا — مثل ملصق اسم الصف على دفتر الطالب." },
              },
            },
            {
              id: "m17-l02-p01-q02", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "في كابل Trunk نلصق Tag على رسائل كل VLAN، ما عدا الـ Native VLAN، حتى لا تختلط الرسائل.", answer: true, feedback: { explanation: "في كابل Trunk تمرّ رسائل من عدة VLAN معًا. حتى لا تختلط، يضع السويتش على كل رسالة «ملصقًا» عليه رقم VLAN. ورسائل الـ Native VLAN وحدها تمرّ بدون Tag." } },
            },
            {
              id: "m17-l02-p01-q03", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "matching", prompt: "صِل كل نوع بوصفه:",
                left: [{ id: "tagged", text: "Tagged · مع علامة" }, { id: "untagged", text: "Untagged · بدون علامة" }, { id: "native", text: "Native · الأصلية" }],
                right: [{ id: "r1", text: "VLAN تمرّ عبر Trunk بدون Tag، للتوافق مع أجهزة قديمة." }, { id: "r2", text: "الحزمة تحمل رقم VLAN، وتُستخدم عبر وصلات Trunk." }, { id: "r3", text: "الحزمة بدون Tag، وتظهر في منافذ Access للأجهزة العادية." }],
                pairs: { tagged: "r2", untagged: "r3", native: "r1" },
                feedback: { explanation: "Tagged: الحزمة تحمل رقم VLAN عبر Trunk (مثال: VLAN 10 و 20). Untagged: بدون Tag في منافذ Access (حاسوب، طابعة). Native: VLAN تمرّ عبر Trunk بدون Tag، للتوافق مع أجهزة قديمة." },
              },
            },
            {
              id: "m17-l02-p01-q04", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "classify", prompt: "صنّف كل حالة: هل تمرّ الحزمة مع Tag أم بدون Tag؟",
                groups: [{ id: "tag", text: "مع Tag" }, { id: "notag", text: "بدون Tag" }],
                items: [{ id: "i1", text: "حزمة VLAN 10 على وصلة Trunk" }, { id: "i2", text: "حاسوب على منفذ Access" }, { id: "i3", text: "Native VLAN على وصلة Trunk" }, { id: "i4", text: "حزمة VLAN 20 على وصلة Trunk" }, { id: "i5", text: "طابعة على منفذ Access" }],
                assign: { i1: "tag", i2: "notag", i3: "notag", i4: "tag", i5: "notag" },
                feedback: { explanation: "Trunk = وصلة بين أجهزة الشبكة (مع Tag)، ما عدا الـ Native التي تمرّ عبر Trunk بدون Tag. Access = لجهاز عادي (بدون Tag)." },
              },
            },
            {
              id: "m17-l02-p01-q05", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "ما هي Native VLAN بشكل تلقائي؟",
                options: [{ id: "a", text: "VLAN 99" }, { id: "b", text: "VLAN 10" }, { id: "c", text: "VLAN 1", correct: true }, { id: "d", text: "VLAN 20" }],
                feedback: { explanation: "بشكل تلقائي تكون Native VLAN هي VLAN 1. لأسباب أمنية نغيّرها إلى رقم آخر لا نستعمله للأجهزة، مثل 99." },
              },
            },
            {
              id: "m17-l02-p01-q06", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "يُفضّل ترك Native VLAN على VLAN 1.", answer: false, feedback: { explanation: "الـ Native VLAN لا تحمل Tag على وصلة Trunk، لذلك يُفضّل عدم تركها على VLAN 1 لأسباب أمنية." } },
            },
            {
              id: "m17-l02-p01-q07", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "wordBank", prompt: "أكمل الأوامر التي تجعل VLAN 99 هي الـ Native على المنفذ F0/24:",
                segments: ["interface f0/24، ثم switchport mode ", { blank: "b1" }, "، ثم switchport trunk ", { blank: "b2" }, " vlan 99."],
                bank: ["trunk", "native", "access", "allowed"],
                answers: { b1: "trunk", b2: "native" },
                feedback: { explanation: "① interface f0/24 نختار المنفذ الذي يربط بين السويتشات ② switchport mode trunk نجعله Trunk ③ switchport trunk native vlan 99 نجعل VLAN 99 هي الـ Native بدل VLAN 1." },
              },
            },
            {
              id: "m17-l02-p01-q08", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "ماذا يفعل الأمر switchport trunk allowed vlan 10,20؟",
                options: [{ id: "a", text: "ينشئ VLAN 10 و VLAN 20." }, { id: "b", text: "يجعل VLAN 10 هي الـ Native." }, { id: "c", text: "يسمح فقط لـ VLAN 10 و 20 بالمرور في كابل Trunk.", correct: true }, { id: "d", text: "يجعل المنفذ منفذ Access." }],
                feedback: { explanation: "allowed vlan 10,20: نسمح فقط لـ VLAN 10 و 20 بالمرور — نحدّد أي VLAN مسموح لها أن تمرّ في كابل Trunk، فلا يمرّ إلا ما نحتاجه." },
              },
            },
            {
              id: "m17-l02-p01-q09", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "منفذ يصل السويتش بسويتش آخر، ويجب أن تمرّ عبره عدة VLAN. أي أمر نكتب له؟",
                options: [{ id: "a", text: "switchport mode trunk", correct: true }, { id: "b", text: "switchport mode access" }, { id: "c", text: "switchport access vlan 10" }],
                feedback: { explanation: "Trunk Port متصل بسويتش آخر أو راوتر ويمرّر عدة VLAN، وأمره switchport mode trunk. أما Access Port فلجهاز عادي في VLAN واحدة، وأمره switchport mode access." },
              },
            },
            {
              id: "m17-l02-p01-q10", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "classify", prompt: "صنّف كل صفة حسب جدول المقارنة: Access Port أم Trunk Port؟",
                groups: [{ id: "access", text: "Access Port" }, { id: "trunk", text: "Trunk Port" }],
                items: [{ id: "i1", text: "متصل بجهاز عادي (حاسوب، طابعة)" }, { id: "i2", text: "عدة VLAN" }, { id: "i3", text: "بدون Tag" }, { id: "i4", text: "switchport mode trunk" }, { id: "i5", text: "VLAN واحدة" }, { id: "i6", text: "متصل بسويتش آخر أو راوتر" }, { id: "i7", text: "مع Tag (ما عدا Native)" }, { id: "i8", text: "switchport mode access" }],
                assign: { i1: "access", i2: "trunk", i3: "access", i4: "trunk", i5: "access", i6: "trunk", i7: "trunk", i8: "access" },
                feedback: { explanation: "Access Port: جهاز عادي (حاسوب، طابعة) · VLAN واحدة · بدون Tag · switchport mode access. Trunk Port: سويتش آخر أو راوتر · عدة VLAN · مع Tag (ما عدا Native) · switchport mode trunk." },
              },
            },
            {
              id: "m17-l02-p01-q11", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "الجهاز الموصول بمنفذ Access يرسل ويستقبل بدون Tag.", answer: true, feedback: { explanation: "منفذ Access لجهاز نهائي مثل حاسوب، ينتمي إلى VLAN واحدة، والجهاز يرسل ويستقبل بدون Tag." } },
            },
            {
              id: "m17-l02-p01-q12", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "لماذا يُفضّل عدم ترك Native VLAN على VLAN 1؟",
                options: [{ id: "a", text: "لأن كل المنافذ تكون في VLAN 1 من البداية، فالأفضل رقم لا يستعمله أي جهاز.", correct: true }, { id: "b", text: "لأن الـ Native VLAN تحمل Tag مثل باقي VLAN." }, { id: "c", text: "لأن الرقم 1 خارج مجال أرقام VLAN." }],
                feedback: { explanation: "كل منافذ السويتش تكون في VLAN 1 من البداية، والـ Native VLAN تمرّ على Trunk بدون Tag. لذلك نغيّرها، لأسباب أمنية، إلى رقم لا نستعمله للأجهزة، مثل 99." },
              },
            },
            {
              // Phase 8B-3 — a network lab on the curriculum network simulator (networkTopology@2) with this unit's own values; the
              // SERVER replays and judges it (checks, feedback and solution never reach the browser). Counted in
              // Study Strength (owner decision 2026-11-01, §21). Proven by networkLab.contract.test.ts (no free credit, solution passes).
              id: "m17-l02-p01-lab-native", type: "simulation", origin: "teacher-enrichment", simulationType: "network-lab", version: 1,
              title: "مختبر شبكي: Trunk و Native VLAN 99",
              description: "مختبر على محاكي الشبكات: اربط سويتشين بوصلة Trunk آمنة، ثم اضغط «تحقّق من الإعداد».",
              capabilities: { fullscreen: true, reset: true, interactive: true },
              fallback: { text: "على SW1 و SW2: interface f0/24 ثم switchport mode trunk ثم switchport trunk native vlan 99 ثم switchport trunk allowed vlan 10,20." },
              config: {
                topology: {"v":2,"devices":[{"id":"sw1","kind":"switch","label":"SW1","x":0.3,"y":0.25,"initial":{"v":2,"device":"switch","hostname":"SW1","vlans":{"10":{"name":"VLAN0010"},"20":{"name":"VLAN0020"}},"interfaces":{"f0/1":{"mode":"access","accessVlan":10}},"vtp":{"mode":"server","domain":"","password":"","version":1,"revision":0},"security":{}}},{"id":"sw2","kind":"switch","label":"SW2","x":0.7,"y":0.25,"initial":{"v":2,"device":"switch","hostname":"SW2","vlans":{"10":{"name":"VLAN0010"},"20":{"name":"VLAN0020"}},"interfaces":{"f0/1":{"mode":"access","accessVlan":10}},"vtp":{"mode":"server","domain":"","password":"","version":1,"revision":0},"security":{}}},{"id":"pc1","kind":"pc","label":"PC1","x":0.3,"y":0.8,"initial":{"v":2,"device":"host","adapters":{"eth0":{"mode":"static","address":"192.168.10.11","mask":"255.255.255.0","gateway":""}}}},{"id":"pc2","kind":"pc","label":"PC2","x":0.7,"y":0.8,"initial":{"v":2,"device":"host","adapters":{"eth0":{"mode":"static","address":"192.168.10.12","mask":"255.255.255.0","gateway":""}}}}],"links":[{"id":"t","a":{"deviceId":"sw1","port":"f0/24"},"b":{"deviceId":"sw2","port":"f0/24"}},{"id":"a","a":{"deviceId":"sw1","port":"f0/1"},"b":{"deviceId":"pc1","port":"eth0"}},{"id":"b","a":{"deviceId":"sw2","port":"f0/1"},"b":{"deviceId":"pc2","port":"eth0"}}]},
                task: {
                  intro: "السويتشان SW1 و SW2 متصلان بالمنفذ f0/24، و PC1 و PC2 كلاهما في VLAN 10. على كل سويتش: اجعل f0/24 منفذ Trunk، وغيّر الـ Native VLAN إلى 99، واسمح بمرور VLAN 10 و 20 فقط.",
                  goals: [{"id":"t1","label":"SW1: المنفذ f0/24 في وضع Trunk"},{"id":"n1","label":"SW1: Native VLAN على f0/24 هي 99"},{"id":"a1","label":"SW1: يمرّ على f0/24 فقط VLAN 10 و 20"},{"id":"t2","label":"SW2: المنفذ f0/24 في وضع Trunk"},{"id":"n2","label":"SW2: Native VLAN على f0/24 هي 99"},{"id":"a2","label":"SW2: يمرّ على f0/24 فقط VLAN 10 و 20"},{"id":"ping","label":"PC1 يصل إلى PC2 (كلاهما في VLAN 10) عبر الـ Trunk"}],
                },
                checks: [{"id":"t1","label":"SW1: المنفذ f0/24 في وضع Trunk","weight":1,"kind":"switch.portMode","deviceId":"sw1","interface":"f0/24","value":"trunk"},{"id":"n1","label":"SW1: Native VLAN على f0/24 هي 99","weight":1,"kind":"switch.nativeVlan","deviceId":"sw1","interface":"f0/24","value":99},{"id":"a1","label":"SW1: يمرّ على f0/24 فقط VLAN 10 و 20","weight":1,"kind":"switch.allowedVlans","deviceId":"sw1","interface":"f0/24","value":"10,20"},{"id":"t2","label":"SW2: المنفذ f0/24 في وضع Trunk","weight":1,"kind":"switch.portMode","deviceId":"sw2","interface":"f0/24","value":"trunk"},{"id":"n2","label":"SW2: Native VLAN على f0/24 هي 99","weight":1,"kind":"switch.nativeVlan","deviceId":"sw2","interface":"f0/24","value":99},{"id":"a2","label":"SW2: يمرّ على f0/24 فقط VLAN 10 و 20","weight":1,"kind":"switch.allowedVlans","deviceId":"sw2","interface":"f0/24","value":"10,20"},{"id":"ping","label":"PC1 يصل إلى PC2 (كلاهما في VLAN 10) عبر الـ Trunk","weight":1,"kind":"reachability","source":"pc1","destination":"pc2","value":true}],
                feedback: {
                  correctFeedback: "أحسنت! تحققت كل أهداف المختبر.",
                  incorrectFeedback: "لم تتحقق كل الأهداف بعد.",
                  hints: ["على كل سويتش: interface f0/24 ثم switchport mode trunk.","switchport trunk native vlan 99 — بدل VLAN 1.","switchport trunk allowed vlan 10,20 — يجب أن تتطابق الإعدادات على طرفي الوصلة."],
                  explanation: "الـ Trunk يمرّر عدة VLAN، والـ Tag على الحزمة يحمل رقم VLAN (ما عدا الـ Native). بشكل تلقائي تكون Native VLAN هي VLAN 1؛ لأسباب أمنية نغيّرها إلى رقم لا نستعمله للأجهزة، مثل 99.",
                },
                solution: [{"type":"switch.command","deviceId":"sw1","command":"enable"},{"type":"switch.command","deviceId":"sw1","command":"configure terminal"},{"type":"switch.command","deviceId":"sw1","command":"interface f0/24"},{"type":"switch.command","deviceId":"sw1","command":"switchport mode trunk"},{"type":"switch.command","deviceId":"sw1","command":"switchport trunk native vlan 99"},{"type":"switch.command","deviceId":"sw1","command":"switchport trunk allowed vlan 10,20"},{"type":"switch.command","deviceId":"sw1","command":"end"},{"type":"switch.command","deviceId":"sw2","command":"enable"},{"type":"switch.command","deviceId":"sw2","command":"configure terminal"},{"type":"switch.command","deviceId":"sw2","command":"interface f0/24"},{"type":"switch.command","deviceId":"sw2","command":"switchport mode trunk"},{"type":"switch.command","deviceId":"sw2","command":"switchport trunk native vlan 99"},{"type":"switch.command","deviceId":"sw2","command":"switchport trunk allowed vlan 10,20"},{"type":"switch.command","deviceId":"sw2","command":"end"}],
              },
            },
            {
              id: "m17-l02-p01-rv1", origin: "teacher-enrichment", revision: true, type: "list", variant: "plain", title: "بعد التدريب", items: [
                { id: "i1", text: [{ text: "بطاقة المراجعة السريعة" }], pageId: "791381s-m39-l04-p03" },
                { id: "i2", text: [{ text: "الأوامر الجاهزة" }], pageId: "791381s-m40-l03-p02" },
                { id: "i3", text: [{ text: "تدريب إضافي ومراجعة" }], pageId: "791381s-m41-l01-p03" },
                { id: "i4", text: [{ text: "مختبر: ابنِ الشبكة بنفسك" }], pageId: "791381s-m37-l01-p02" },
                { id: "i5", text: [{ text: "الدرس الكامل وأسئلة البجروت" }], pageId: "791381s-m42-l06-p03" },
              ],
            },
          ],
        },
      ],
    },
  ],
};

export default m17;
