// Learning Materials — Phase 3E: REAL converted body for Book 791381, module m07 (عناوين IP — the book's Unit 3).
//
// Faithful native conversion of source PDF pages 24–33 (Unit 3, complete), 1 source page → 1 interactive page.
// The module id is `m07` — the next free stable id — NOT `m03`: the historical Phase-2 skeleton `m03` (switch
// CLI/VLAN, PDF 123+) keeps its id; reading position comes from the explicit `order` (3) in the manifest.
//
// Book-derived blocks are origin:"book" and reproduce the RENDERED source wording (the PDF text layer is scrambled
// for RTL/mixed lines and was never trusted on its own). The book states simplified school-level IP rules (PDF 28,
// 31, 32) — they are converted AS WRITTEN; no outside networking nuance is substituted. Every IP address, range,
// IPv4/IPv6 token and PC label is an LTR code span or an LTR table column so digits and dots never reverse inside
// the RTL page. The two exercises (PDF 29, 32) are faithful blank worksheets — no answers, no evaluator, no
// checking (Phase 4). The only enrichment: the four-octet interactive diagram (PDF 27) and a "حل مع المعلم" reveal
// of PDF 28's own rules — both origin:"teacher-enrichment" with a source ASSOCIATION (association ≠ book origin).
// NOTHING here goes beyond PDF 33 (PDF 34 opens Unit 4 — CIDR / Subnet / Class — not started).

import type { ContentModule, ContentSource, InlineSpan, PracticeTableSelectCell } from "../../types";

const CID = "791381";
const src = (pdf: number, printed?: number): ContentSource => ({ kind: "book", sourceId: CID, pdfPageStart: pdf, printedPage: printed });
/** An LTR technical token (IP address, range, protocol name) — never reversed under RTL. */
const L = (text: string): InlineSpan => ({ text, dir: "ltr", style: "code" });
// Worksheet choice cells (PDF 29 / PDF 32): the printed column's own two words, with the expected one as the key.
const V = (key: "صالح" | "غير صالح"): PracticeTableSelectCell => ({ kind: "select", options: ["صالح", "غير صالح"], key });
const P = (key: "خاص" | "عام"): PracticeTableSelectCell => ({ kind: "select", options: ["خاص", "عام"], key });

const m07: ContentModule = {
  id: "791381-m07",
  title: "عناوين IP",
  shortTitle: "عناوين IP",
  order: 3,
  // COMPLETE: every manifest page of m07 (PDF 24–33) has a body — no `partial` flag.
  lessons: [
    // ── l00 — unit opener (PDF 24) ───────────────────────────────────────────────────────────────────────────
    {
      id: "791381-m07-l00",
      title: "افتتاحية الوحدة",
      order: 0,
      pages: [
        {
          id: "791381-m07-l00-p01",
          title: "عناوين IP",
          order: 1,
          layout: "opener",
          source: src(24),
          blocks: [
            {
              id: "m07-l00-p01-opener", type: "unit-opener", origin: "book",
              unitLabel: "الوحدة الثالثة", unitNumber: "03", title: "عناوين IP",
              subtitle: "ما هو عنوان IP؟ وما الفرق بين العام والخاص؟",
              goal: "الهدف: فكرة أساسية + مثال واضح + تدريب",
            },
          ],
        },
      ],
    },

    // ── l01 — what an IP address is, IPv4 structure and validity (PDF 25–29) ─────────────────────────────────
    {
      id: "791381-m07-l01",
      title: "عنوان IP وبنية IPv4",
      order: 1,
      pages: [
        // PDF 25 — ما هو عنوان IP؟
        {
          id: "791381-m07-l01-p01",
          title: "ما هو عنوان IP؟",
          order: 1,
          source: src(25, 23),
          blocks: [
            {
              // The house-address analogy is BOOK content (the definition card), not enrichment.
              id: "m07-l01-p01-def", type: "text", origin: "book",
              spans: [
                { text: "عنوان " }, L("IP"),
                { text: " هو رقم خاص لكل جهاز على الشبكة. يشبه عنوان البيت: بدون عنوان لا تصل الرسالة إلى المكان الصحيح." },
              ],
            },
            {
              id: "m07-l01-p01-n01", type: "callout", origin: "teacher-enrichment", kind: "clarification", title: "توضيح",
              spans: [{ text: "«رقم خاص» تعني هنا رقمًا لا يتكرر داخل الشبكة نفسها. وسنتعلّم لاحقًا «العنوان الخاص» (" }, L("Private IP"), { text: ") بمعنى آخر: عنوان يُستعمل داخل الشبكة المحلية فقط." }],
            },
            {
              id: "m07-l01-p01-role", type: "callout", origin: "book", kind: "important", title: "وظيفة العنوان",
              spans: [{ text: "يحدّد موقع الجهاز على الشبكة، ويساعد في إرسال واستقبال البيانات." }],
            },
            {
              id: "m07-l01-p01-sum", type: "callout", origin: "book", kind: "summary", title: "الخلاصة",
              spans: [{ text: "كل جهاز يحتاج عنوانًا ليتواصل مع باقي الأجهزة." }],
            },
            {
              // ENRICHMENT (Batch 2): SVG visual enrichment appended after the book content.
              id: "m07-l01-p01-visual", type: "visual", revision: true, origin: "teacher-enrichment",
              visualId: "791381/m07/ip-identity", motion: true,
              source: src(25),
              title: "رسم توضيحي: عنوان لكل جهاز",
              alt: "رسم يبيّن أجهزة على الشبكة يحمل كل منها عنوان IP، ووصول رسالة إلى الجهاز صاحب العنوان المقصود.",
              caption: "كل جهاز له عنوان خاص، فتصل البيانات إلى الجهاز الصحيح.",
            },
          ],
        },
        // PDF 26 — IPv4 و IPv6
        {
          id: "791381-m07-l01-p02",
          title: "IPv4 و IPv6",
          order: 2,
          source: src(26, 24),
          blocks: [
            {
              id: "m07-l01-p02-versions", type: "list", origin: "book", variant: "cards",
              items: [
                { id: "m07-l01-p02-v4", term: "IPv4", text: [{ text: "الأقدم والأكثر استعمالًا، ويتكوّن من أرقام فقط. " }, L("192.168.1.5")] },
                { id: "m07-l01-p02-v6", term: "IPv6", text: [{ text: "الأحدث، ويحتوي أرقامًا وحروفًا معًا. " }, L("2001:db8::1")] },
              ],
            },
            {
              id: "m07-l01-p02-focus", type: "callout", origin: "book", kind: "important", title: "تركيزنا",
              spans: [
                { text: "في هذه الوحدة نركّز غالبًا على " }, L("IPv4"),
                { text: " لأنه الأساس في تدريبات الشبكات والامتحانات." },
              ],
            },
            {
              // ENRICHMENT (Batch 2): SVG visual enrichment appended after the book content.
              id: "m07-l01-p02-visual", type: "visual", revision: true, origin: "teacher-enrichment",
              visualId: "791381/m07/ipv4-vs-ipv6", motion: true,
              source: src(26),
              title: "مخطط: مقارنة IPv4 و IPv6",
              alt: "مخطط يقارن عنوان IPv4 المكوّن من 4 مقاطع رقمية بعنوان IPv6 المكوّن من 8 مجموعات.",
              caption: "IPv4 أقصر (4 مقاطع رقمية)، وIPv6 أطول (8 مجموعات، أرقام وحروف).",
            },
          ],
        },
        // PDF 27 — مبنى عنوان IPv4 (+ the unit's interactive diagram: the four octets)
        {
          id: "791381-m07-l01-p03",
          title: "مبنى عنوان IPv4",
          order: 3,
          source: src(27, 25),
          blocks: [
            {
              id: "m07-l01-p03-structure", type: "callout", origin: "book", kind: "important", title: "التركيب",
              spans: [
                { text: "يتكوّن عنوان " }, L("IPv4"), { text: " من 4 أقسام (" }, L("Octets"),
                { text: ")، كل قسم بين 0 و 255." },
              ],
            },
            { id: "m07-l01-p03-boxes", type: "text", origin: "book", spans: [L("0-255 . 0-255 . 0-255 . 0-255")] },
            {
              id: "m07-l01-p03-examples", type: "list", origin: "book", variant: "cards",
              items: [
                { id: "m07-l01-p03-e1", term: "مثال 1", text: [L("192.168.100.10")] },
                { id: "m07-l01-p03-e2", term: "مثال 2", text: [L("100.200.10.20")] },
                { id: "m07-l01-p03-e3", term: "مثال 3", text: [L("240.200.0.20")] },
              ],
            },
            {
              id: "m07-l01-p03-n01", type: "callout", origin: "teacher-enrichment", kind: "warning", title: "تنبيه",
              spans: [{ text: "المثال " }, L("240.200.0.20"), { text: " يوضّح الشكل فقط، ولا يُعطى لحاسوب. العناوين التي تبدأ برقم من 224 إلى 239 مخصّصة لإرسال رسالة إلى مجموعة، والتي تبدأ برقم من 240 إلى 255 محجوزة. عنوان الحاسوب يبدأ برقم من 1 إلى 223 ما عدا 127." }],
            },
            {
              // The source WARNING is kept — four parts alone do not make an address valid; rules follow on PDF 28.
              id: "m07-l01-p03-warn", type: "callout", origin: "book", kind: "warning", title: "انتبه",
              spans: [{ text: "وجود 4 أقسام لا يعني أن العنوان صالح دائمًا للحاسوب؛ هناك قواعد إضافية سنراها في الشريحة التالية." }],
            },
            {
              id: "m07-l01-p03-n02", type: "callout", origin: "teacher-enrichment", kind: "clarification", title: "توضيح",
              spans: [{ text: "المقصود بـ «الشريحة التالية» الصفحة التالية هنا: «متى يكون عنوان " }, L("IP"), { text: " غير صالح؟»." }],
            },
            {
              // ENRICHMENT: interactive-diagram / ipv4-octets / v1 — see the FOUR parts of the book's first example.
              // Strictly PDF 27's concept (four octets, each 0–255): no validity rules, no CIDR/mask/class, no input.
              id: "m07-l01-p03-octets", type: "interactive-diagram", origin: "teacher-enrichment",
              interactionType: "ipv4-octets", version: 1,
              title: "الأقسام الأربعة لعنوان IPv4",
              description: "اختر قسمًا من الأقسام الأربعة لترى أنه جزء واحد من أربعة، وأن كل قسم عدد بين 0 و 255.",
              source: src(27, 25),
              capabilities: { fullscreen: true, reset: true, interactive: true },
              fallback: { text: "يتكوّن عنوان IPv4 من 4 أقسام تفصل بينها نقاط، وكل قسم بين 0 و 255 — مثل 192.168.100.10." },
              config: {
                address: "192.168.100.10",
                rangeText: "كل قسم بين 0 و 255.",
                caption: "اختر قسمًا من الأقسام الأربعة.",
                note: "أربعة أقسام تفصل بينها نقاط.",
              },
            },
          ],
        },
        // PDF 28 — متى يكون عنوان IP غير صالح؟ (the book's own school rules, as written)
        {
          id: "791381-m07-l01-p04",
          title: "متى يكون عنوان IP غير صالح؟",
          order: 4,
          source: src(28, 26),
          blocks: [
            {
              id: "m07-l01-p04-rules", type: "list", origin: "book", variant: "plain",
              items: [
                { id: "m07-l01-p04-r1", text: [{ text: "لا يبدأ العنوان بـ 0 أو 255." }] },
                { id: "m07-l01-p04-r2", text: [{ text: "لا ينتهي العنوان بـ 0 أو 255." }] },
                { id: "m07-l01-p04-r3", text: [{ text: "لا يزيد أي قسم عن 255، فالمجال من 0 إلى 255." }] },
                { id: "m07-l01-p04-r4", text: [{ text: "لا يبدأ بـ 127 لأنه " }, L("Localhost"), { text: "." }] },
                { id: "m07-l01-p04-r5", text: [{ text: "لا يكون من المجال " }, L("169.254.x.x"), { text: " (" }, L("APIPA"), { text: ")." }] },
              ],
            },
            {
              id: "m07-l01-p04-n01", type: "callout", origin: "teacher-enrichment", kind: "clarification", title: "توضيح",
              spans: [{ text: "قاعدة «لا ينتهي بـ 0 أو 255» مبسّطة، وهي مناسبة للشبكات الصغيرة وللتدريبات هنا. في شبكة كبيرة قد يكون " }, L("172.16.5.0"), { text: " عنوان حاسوب صالحًا. القاعدة الدقيقة: أول عنوان في الشبكة للشبكة نفسها، وآخر عنوان فيها للبث؛ وستتعلّم تحديدهما في الوحدة التالية. وأضف قاعدة: عنوان الحاسوب لا يبدأ برقم من 224 فما فوق." }],
            },
            {
              id: "m07-l01-p04-valid", type: "list", origin: "book", variant: "cards",
              items: [
                { id: "m07-l01-p04-ok", term: "مثال صالح", text: [L("192.168.10.1"), { text: " — يحقّق كل القواعد، صالح للاستخدام." }] },
              ],
            },
            {
              id: "m07-l01-p04-invalid", type: "list", origin: "book", variant: "plain", title: "مثال غير صالح",
              items: [
                { id: "m07-l01-p04-bad1", text: [L("192.168.10.255"), { text: " — ينتهي بـ 255، فهو عنوان البث " }, L("Broadcast"), { text: "." }] },
                { id: "m07-l01-p04-bad2", text: [L("192.168.300.10"), { text: " — القسم 300 أكبر من 255." }] },
              ],
            },
            {
              // The source's own nuance is preserved verbatim: 255 is forbidden in the FIRST and LAST part only.
              id: "m07-l01-p04-benefit", type: "callout", origin: "book", kind: "important", title: "الفائدة",
              spans: [
                { text: "هذه القواعد تساعدنا في اختيار عناوين صحيحة للحواسيب داخل الشبكة. وانتبه: الرقم 255 ممنوع في القسم الأول والأخير فقط؛ أما في الوسط — مثل " },
                L("192.255.10.10"), { text: " — فالعنوان صالح." },
              ],
            },
            {
              // ENRICHMENT: "حل مع المعلم" — reveal THIS page's rules one at a time (built-in guided/reveal/v1).
              // No new rules; no answers from the PDF 29 training.
              id: "m07-l01-p04-guided", type: "guided", origin: "teacher-enrichment",
              guidedType: "reveal", version: 1,
              title: "كيف نفحص إن كان العنوان صالحًا حسب قواعد هذه الصفحة؟",
              source: src(28, 26),
              capabilities: { fullscreen: true, reset: true },
              prompt: [{ text: "هل العنوان " }, L("127.10.300.5"), { text: " صالح لحاسوب؟ افحصه بالقواعد الخمس وقرّر كم قاعدة يخالف، ثم اكشف القواعد واحدة واحدة وقارن." }],
              steps: [
                { id: "m07-l01-p04-g1", text: [{ text: "لا يبدأ العنوان بـ 0 أو 255." }] },
                { id: "m07-l01-p04-g2", text: [{ text: "لا ينتهي العنوان بـ 0 أو 255." }] },
                { id: "m07-l01-p04-g3", text: [{ text: "لا يزيد أي قسم عن 255، فالمجال من 0 إلى 255." }] },
                { id: "m07-l01-p04-g4", text: [{ text: "لا يبدأ بـ 127 لأنه " }, L("Localhost"), { text: "." }] },
                { id: "m07-l01-p04-g5", text: [{ text: "لا يكون من المجال " }, L("169.254.x.x"), { text: " (" }, L("APIPA"), { text: ")." }] },
              ],
              explanation: "العنوان 127.10.300.5 غير صالح لسببين: القسم 300 أكبر من 255، والعنوان يبدأ بـ 127. ومخالفة قاعدة واحدة تكفي ليكون العنوان غير صالح.",
            },
          ],
        },
        // PDF 29 — تدريب: صالح أو غير صالح؟ (blank worksheet — no answers, no checking)
        {
          id: "791381-m07-l01-p05",
          title: "تدريب: صالح أو غير صالح؟",
          order: 5,
          source: src(29, 27),
          blocks: [
            // The book's blank worksheet, answerable in place: the «صالح / غير صالح» column is a closed choice checked
            // locally against the book's own rules (PDF 28); the «السبب» column stays the learner's (blank, as printed).
            {
              id: "m07-l01-p05-table", type: "practice-table", origin: "book",
              headers: ["العنوان", "صالح / غير صالح", "السبب"],
              columnDirs: ["ltr", "rtl", "rtl"],
              rows: [
                ["192.168.10.1", V("صالح"), ""],
                ["192.255.10.10", V("صالح"), ""],
                ["127.11.10.1", V("غير صالح"), ""],
                ["169.169.10.10", V("صالح"), ""],
                ["169.254.10.234", V("غير صالح"), ""],
              ],
            },
            {
              id: "m07-l01-p05-how", type: "callout", origin: "book", kind: "tip", title: "طريقة الحل",
              spans: [{ text: "حلّ الجدول بنفسك أولًا، ثم راجع القواعد في الشريحة السابقة للتأكد." }],
            },
            {
              id: "m07-l01-p05-n01", type: "guided", origin: "teacher-enrichment",
              guidedType: "reveal", version: 1,
              title: "تلميح لكل سطر في الجدول",
              source: src(29, 27),
              capabilities: { fullscreen: true, reset: true },
              prompt: [{ text: "اكتب سبب كل سطر في دفترك. إن احتجت مساعدة فاكشف التلميحات واحدًا واحدًا. القواعد في الصفحة السابقة، وهي المقصودة بـ «الشريحة السابقة»." }],
              steps: [
                { id: "m07-l01-p05-n01-s1", text: [L("192.168.10.1"), { text: ": مرّ على القواعد الخمس واحدة واحدة. هل يخالف واحدة منها؟" }] },
                { id: "m07-l01-p05-n01-s2", text: [L("192.255.10.10"), { text: ": في أي قسم يقع الرقم 255؟ راجع صندوق «الفائدة» في الصفحة السابقة." }] },
                { id: "m07-l01-p05-n01-s3", text: [L("127.11.10.1"), { text: ": انظر إلى القسم الأول. أي قاعدة تذكر هذا الرقم؟" }] },
                { id: "m07-l01-p05-n01-s4", text: [L("169.169.10.10"), { text: ": قارن القسمين الأولين بالمجال " }, L("169.254.x.x"), { text: "." }] },
                { id: "m07-l01-p05-n01-s5", text: [L("169.254.10.234"), { text: ": قارن القسمين الأولين بمجال " }, L("APIPA"), { text: "." }] },
              ],
              explanation: "مخالفة قاعدة واحدة تكفي ليكون العنوان غير صالح.",
            },
          ],
        },
      ],
    },

    // ── l02 — public vs private addresses, ranges, static vs dynamic (PDF 30–33) ──────────────────────────────
    {
      id: "791381-m07-l02",
      title: "العناوين العامة والخاصة",
      order: 2,
      pages: [
        // PDF 30 — عنوان خاص وعنوان عام
        {
          id: "791381-m07-l02-p01",
          title: "عنوان خاص وعنوان عام",
          order: 1,
          source: src(30, 28),
          blocks: [
            {
              id: "m07-l02-p01-kinds", type: "list", origin: "book", variant: "cards",
              items: [
                { id: "m07-l02-p01-public", term: "Public IP — عام", text: [{ text: "عنوان يمكن الوصول إليه من الإنترنت، يُستخدم للمواقع والسيرفرات. مثال: " }, L("8.8.8.8")] },
                { id: "m07-l02-p01-private", term: "Private IP — خاص", text: [{ text: "عنوان يُستخدم داخل شبكة محلية فقط، مثل البيت أو المدرسة. مثال: " }, L("192.168.1.5")] },
              ],
            },
            {
              id: "m07-l02-p01-important", type: "callout", origin: "book", kind: "important", title: "مهم",
              spans: [{ text: "العنوان الخاص لا يُستخدم مباشرة على الإنترنت العام، بل داخل الشبكة المحلية فقط." }],
            },
            {
              // ENRICHMENT (Batch 2): SVG visual enrichment appended after the book content.
              id: "m07-l02-p01-visual", type: "visual", revision: true, origin: "teacher-enrichment",
              visualId: "791381/m07/private-public", motion: true,
              source: src(30),
              title: "رسم توضيحي: خاص وعام",
              alt: "رسم يبيّن أجهزة بعناوين خاصة داخل شبكة محلية خلف راوتر عنوانه العام 203.0.113.7، يصل عبره طلبها إلى سيرفر على الإنترنت عنوانه العام 8.8.8.8.",
              caption: "العناوين الخاصة داخل الشبكة المحلية، والعام هو الوجه نحو الإنترنت.",
            },
          ],
        },
        // PDF 31 — مجالات العناوين الخاصة (the table is reproduced exactly as rendered)
        {
          id: "791381-m07-l02-p02",
          title: "مجالات العناوين الخاصة",
          order: 2,
          source: src(31, 29),
          blocks: [
            {
              id: "m07-l02-p02-table", type: "table", origin: "book",
              headers: ["الفئة", "العنوان الخاص", "مثال"],
              columnDirs: ["ltr", "ltr", "ltr"],
              rows: [
                ["Class A", "10.x.x.x", "10.0.0.1"],
                ["Class B", "172.16 - 172.31", "172.23.100.13"],
                ["Class C", "192.168.x.x", "192.168.100.6"],
              ],
            },
            {
              id: "m07-l02-p02-benefit", type: "callout", origin: "book", kind: "tip", title: "الفائدة",
              spans: [{ text: "معرفة هذه المجالات تساعدك على التمييز السريع بين الشبكات الداخلية والعناوين العامة على الإنترنت." }],
            },
            {
              id: "m07-l02-p02-remember", type: "callout", origin: "book", kind: "remember", title: "تذكّر",
              spans: [{ text: "إذا رأيت " }, L("10"), { text: " أو " }, L("192.168"), { text: " فغالبًا أنت أمام عنوان خاص." }],
            },
            {
              id: "m07-l02-p02-n01", type: "callout", origin: "teacher-enrichment", kind: "clarification", title: "توضيح",
              spans: [{ text: "إذا كان القسم الأول " }, L("10"), { text: "، أو كان القسمان الأولان " }, L("192.168"), { text: "، فالعنوان خاص دائمًا. أما " }, L("20.10.5.5"), { text: " فعنوان عام، لأن 10 ليست في القسم الأول." }],
            },
            {
              id: "m07-l02-p02-172", type: "callout", origin: "book", kind: "warning", title: "انتبه لـ 172",
              spans: [{ text: "يجب أن يكون القسم الثاني بين 16 و 31 فقط ليكون العنوان خاصًا." }],
            },
          ],
        },
        // PDF 32 — تدريب: خاص أم عام؟ (blank worksheet — no answers, no checking)
        {
          id: "791381-m07-l02-p03",
          title: "تدريب: خاص أم عام؟",
          order: 3,
          source: src(32, 30),
          blocks: [
            // The book's blank classification worksheet, answerable in place: «خاص / عام» is a closed choice checked
            // locally against the private ranges of PDF 31 (192.167 is NOT 192.168 → عام).
            {
              id: "m07-l02-p03-table", type: "practice-table", origin: "book",
              headers: ["الجهاز", "العنوان", "خاص / عام"],
              columnDirs: ["ltr", "ltr", "rtl"],
              rows: [
                ["PC1", "192.167.100.2", P("عام")],
                ["PC2", "10.100.10.10", P("خاص")],
                ["PC3", "172.16.32.30", P("خاص")],
                ["PC4", "220.100.100.100", P("عام")],
                ["PC5", "9.10.11.12", P("عام")],
              ],
            },
            {
              // The source's own warning (a hint, not a printed answer): 192.167 is not the 192.168 range.
              id: "m07-l02-p03-warn", type: "callout", origin: "book", kind: "warning", title: "لا تنخدع",
              spans: [
                { text: "العنوان " }, L("192.167"), { text: " ليس مثل " }, L("192.168"),
                { text: " — افحص الأرقام بدقة قبل الحكم." },
              ],
            },
          ],
        },
        // PDF 33 — Static IP / Dynamic IP — the LAST page of Unit 3 (PDF 34 opens Unit 4).
        // Title: the source renders «Static IP» as the rightmost token, so the logical RTL string is
        // "Static IP و Dynamic IP" (it reproduces the printed visual under the reader's RTL base direction).
        {
          id: "791381-m07-l02-p04",
          title: "Static IP و Dynamic IP",
          order: 4,
          source: src(33, 31),
          blocks: [
            {
              id: "m07-l02-p04-kinds", type: "list", origin: "book", variant: "cards",
              items: [
                { id: "m07-l02-p04-dynamic", term: "Dynamic IP", text: [{ text: "عنوان يتغيّر من وقت لآخر، وقد يتغيّر عند إعادة تشغيل المودم. مناسب للبيوت والشركات الصغيرة." }] },
                { id: "m07-l02-p04-static", term: "Static IP", text: [{ text: "عنوان ثابت لا يتغيّر إلا إذا غيّرناه يدويًا. مناسب للطابعات والكاميرات والسيرفرات." }] },
              ],
            },
            {
              // The book's closing comparison line. (The printed box is laid out with an LTR base direction — an
              // authoring artifact; the logical content is kept exactly and shown as normal RTL prose.)
              id: "m07-l02-p04-diff", type: "callout", origin: "book", kind: "summary", title: "الفرق الأساسي",
              spans: [L("Dynamic"), { text: " = متغيّر · " }, L("Static"), { text: " = ثابت" }],
            },
            {
              // ENRICHMENT (Batch 2): SVG visual enrichment appended after the book content.
              id: "m07-l02-p04-visual", type: "visual", revision: true, origin: "teacher-enrichment",
              visualId: "791381/m07/static-dynamic", motion: true,
              source: src(33),
              title: "مخطط: ثابت ومتغيّر",
              alt: "مخطط يقارن عنوانًا ثابتًا يُضبط يدويًا بعنوان متغيّر يوزّعه سيرفر DHCP.",
              caption: "الثابت يُضبط يدويًا، والمتغيّر يوزّعه DHCP وقد يتغيّر.",
            },
          ],
        },
      ],
    },
  ],
};

export default m07;
