// Learning Materials — «المراجعة السريعة» (course 791381s, module m39): ADDED revision material, not a section of the printed booklet.
// Every page is teacher-enrichment and marked `revision` (docs/enterprise-snet2-quick-revision.md), so it is never a source of the assistant. The page
// source names the booklet pages the topic comes from. The booklet itself (m00–m36) is unchanged.

import type { ContentModule, ContentSource } from "../../types";

const NOTE = "مراجعة سريعة لموضوع هذه الصفحات من الأوراق (ليست صفحة من الأوراق المطبوعة).";
const src = (from: number, to?: number): ContentSource => ({ kind: "book", sourceId: "791381s", pdfPageStart: from, ...(to ? { pdfPageEnd: to } : {}), sourceNote: NOTE });

const content: ContentModule = {
  id: "791381s-m39",
  title: "المراجعة السريعة",
  order: 39,
  lessons: [
    {
      id: "791381s-m39-l01", title: "الأساسيات والأعداد والعناوين (الوحدات 1–4)", order: 1,
      pages: [
        {
          id: "791381s-m39-l01-p01", title: "أساسيات الشبكات", order: 1, revision: true, source: src(4, 6),
          blocks: [
            {
              id: "m39-l01-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " الشبكة مجموعة أجهزة متصلة تتبادل البيانات وتتشارك الموارد." }],
            },
            {
              id: "m39-l01-p01-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " بدل طابعة لكل حاسوب، طابعة واحدة للجميع." }],
            },
            {
              id: "m39-l01-p01-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "PAN حول الشخص، LAN في مبنى، MAN في مدينة، WAN بين مدن ودول." }] },
                { id: "i2", text: [{ text: "نميّز بين الأنواع بالحجم والمسافة، لا بعدد الأجهزة فقط." }] },
                { id: "i3", text: [{ text: "خادم–زبون (Client-Server): خادم مركزي يعطي الخدمات ويدير المستخدمين." }] },
                { id: "i4", text: [{ text: "نظير إلى نظير (Peer-to-Peer): كل حاسوب يعطي ويأخذ، بلا خادم مركزي." }] },
                { id: "i5", text: [{ text: "لبناء شبكة نحتاج: أجهزة، وسط نقل (كابل أو لاسلكي)، وعناوين وبروتوكولات." }] },
              ],
            },
            {
              id: "m39-l01-p01-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " حواسيب مختبر المدرسة = LAN. فروع بنك في عدة مدن = WAN." }],
            },
            {
              id: "m39-l01-p01-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " الإنترنت شبكة WAN ضخمة. أما Wi-Fi فهو طريقة اتصال داخل LAN، وليس الإنترنت نفسه." }],
            },
            {
              id: "m39-l01-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "سماعة بلوتوث متصلة بهاتفك. ما نوع هذه الشبكة؟", options: [{ id: "a", text: "PAN", correct: true }, { id: "b", text: "LAN" }, { id: "c", text: "MAN" }, { id: "d", text: "WAN" }],
                feedback: { explanation: "شبكة صغيرة جدًا حول شخص واحد = PAN." } },
              reviewPageId: "791381s-m01-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m39-l01-p02", title: "الأعداد والتحويل", order: 2, revision: true, source: src(6, 10),
          blocks: [
            {
              id: "m39-l01-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " العشري أساسه 10، والثنائي أساسه 2، و Hex أساسه 16." }],
            },
            {
              id: "m39-l01-p02-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " الحاسوب يفهم 0 و 1 فقط، و Hex كتابة قصيرة للثنائي." }],
            },
            {
              id: "m39-l01-p02-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "قيم الخانات الثماني: " }, { text: "128 64 32 16 8 4 2 1", style: "code" }, { text: "، ومجموعها 255." }] },
                { id: "i2", text: [{ text: "من ثنائي إلى عشري: اجمع قيم الخانات التي فيها 1." }] },
                { id: "i3", text: [{ text: "من عشري إلى ثنائي: ابدأ من 128. إذا كان العدد أكبر من قيمة الخانة أو يساويها، اكتب 1 واطرح القيمة. وإلا اكتب 0." }] },
                { id: "i4", text: [{ text: "كل رمز Hex = 4 بتات. A=10 حتى F=15." }] },
              ],
            },
            {
              id: "m39-l01-p02-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " 200 = 128+64+8، أي " }, { text: "11001000", style: "code" }, { text: "، وفي Hex تصبح " }, { text: "C8", style: "code" }, { text: "." }],
            },
            {
              id: "m39-l01-p02-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " عند التحويل من ثنائي إلى Hex نقسم إلى مجموعات من 4 " }, { text: "من اليمين", style: "strong" }, { text: "، ونكمل بأصفار من اليسار." }],
            },
            {
              id: "m39-l01-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "حوّل العدد الثنائي 10101100 إلى عشري.", answer: "172",
                feedback: { explanation: "128 + 32 + 8 + 4 = 172." } },
              reviewPageId: "791381s-m02-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m39-l01-p03", title: "عناوين IP", order: 3, revision: true, source: src(11, 14),
          blocks: [
            {
              id: "m39-l01-p03-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " عنوان IP رقم يميّز الجهاز داخل الشبكة. طول IPv4 هو 32 بت: أربعة أقسام من 0 إلى 255." }],
            },
            {
              id: "m39-l01-p03-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " مثل عنوان البيت: بدونه لا تصل الرسالة." }],
            },
            {
              id: "m39-l01-p03-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "أي قسم أكبر من 255 = عنوان غير صالح." }] },
                { id: "i2", text: [{ text: "127 محجوز للجهاز نفسه (Loopback)، و 169.254 يأتي عند فشل DHCP." }] },
                { id: "i3", text: [{ text: "الخاص: يبدأ بـ 10، أو من 172.16 حتى 172.31، أو 192.168. ما عدا المحجوز، الباقي عام." }] },
                { id: "i4", text: [{ text: "الثابت للخوادم والطابعات، والمتغيّر من DHCP للحواسيب والهواتف." }] },
              ],
            },
            {
              id: "m39-l01-p03-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " 172.20.5.1 خاص، و 172.40.5.1 عام." }],
            },
            {
              id: "m39-l01-p03-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " عنوان الشبكة وعنوان البث لا يُعطيان لجهاز. مع القناع " }, { text: "/24", style: "code" }, { text: " هما اللذان ينتهيان بـ 0 و 255." }],
            },
            {
              id: "m39-l01-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي عنوان من هذه خاص؟", options: [{ id: "a", text: "172.32.1.1" }, { id: "b", text: "192.169.1.1" }, { id: "c", text: "11.0.0.1" }, { id: "d", text: "172.31.1.1", correct: true }],
                feedback: { explanation: "المجال الخاص الثاني من 172.16 حتى 172.31. لذلك 172.31.1.1 خاص و 172.32.1.1 عام." } },
              reviewPageId: "791381s-m03-l01-p05",
            },
          ],
        },
        {
          id: "791381s-m39-l01-p04", title: "الفئات والقناع و CIDR", order: 4, revision: true, source: src(14, 18),
          blocks: [
            {
              id: "m39-l01-p04-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " القناع يحدّد أي جزء من العنوان للشبكة وأي جزء للجهاز. CIDR كتابة قصيرة له: عدد البتات 1 في القناع." }],
            },
            {
              id: "m39-l01-p04-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " جهازان في نفس الشبكة يتكلّمان مباشرة. إلى شبكة أخرى نمرّ عبر البوابة." }],
            },
            {
              id: "m39-l01-p04-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "الفئات حسب القسم الأول: A من 1 إلى 126، و B من 128 إلى 191، و C من 192 إلى 223." }] },
                { id: "i2", text: [{ text: "/8", style: "code" }, { text: " = 255.0.0.0، و " }, { text: "/16", style: "code" }, { text: " = 255.255.0.0، و " }, { text: "/24", style: "code" }, { text: " = 255.255.255.0." }] },
                { id: "i3", text: [{ text: "عدد الأجهزة = 2 أس (بتات الجهاز) ناقص 2." }] },
                { id: "i4", text: [{ text: "البوابة الافتراضية = عنوان الراوتر في نفس شبكة الجهاز." }] },
                { id: "i5", text: [{ text: "قناع مثل " }, { text: "/26", style: "code" }, { text: ": القفزة " }, { text: "256 − 192 = 64", style: "code" }, { text: "، فالشبكات تبدأ بـ 0 و 64 و 128 و 192." }] },
              ],
            },
            {
              id: "m39-l01-p04-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " في 192.168.5.40/24: الشبكة 192.168.5.0، البث 192.168.5.255، والأجهزة من 1 إلى 254." }],
            },
            {
              id: "m39-l01-p04-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " لا تكتب عنوان الشبكة أو البث كعنوان جهاز، ولا تكتب بوابة من شبكة أخرى." }],
            },
            {
              id: "m39-l01-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "حاسوب عنوانه 192.168.5.40/24. أي بوابة مناسبة له؟", options: [{ id: "a", text: "192.168.5.1", correct: true }, { id: "b", text: "192.168.4.1" }, { id: "c", text: "192.168.5.255" }, { id: "d", text: "192.168.5.0" }],
                feedback: { explanation: "البوابة في نفس الشبكة 192.168.5.0، وليست عنوان الشبكة ولا عنوان البث." } },
              reviewPageId: "791381s-m04-l01-p07",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m39-l02", title: "الأجهزة والرسائل (الوحدات 5–8)", order: 2,
      pages: [
        {
          id: "791381s-m39-l02-p01", title: "أجهزة الشبكات", order: 1, revision: true, source: src(19, 21),
          blocks: [
            {
              id: "m39-l02-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " Hub يكرّر الإشارة، و Switch يوصل أجهزة الشبكة الواحدة، و Router يوصل شبكات مختلفة." }],
            },
            {
              id: "m39-l02-p01-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " Hub يصرخ للجميع، و Switch يهمس لصاحب الرسالة، و Router يختار الطريق إلى شبكة أخرى." }],
            },
            {
              id: "m39-l02-p01-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "Hub في الطبقة 1، و Switch في الطبقة 2 (عنوان MAC)، و Router في الطبقة 3 (عنوان IP)." }] },
                { id: "i2", text: [{ text: "السويتش يتعلّم عناوين MAC ويحفظها في جدول." }] },
                { id: "i3", text: [{ text: "عنوان لا يعرفه السويتش: يرسل إلى كل المنافذ ما عدا منفذ الدخول." }] },
              ],
            },
            {
              id: "m39-l02-p01-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " حاسوبان في 192.168.1.0/24 يكفيهما سويتش. للوصول إلى 192.168.2.0/24 نحتاج راوترًا." }],
            },
            {
              id: "m39-l02-p01-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " السويتش العادي لا يوصل بين شبكتين مختلفتين، حتى لو كان الكابل موصولًا." }],
            },
            {
              id: "m39-l02-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي جهاز يقرأ عنوان IP ليختار الطريق؟", options: [{ id: "a", text: "Hub" }, { id: "b", text: "Switch عادي" }, { id: "c", text: "Router", correct: true }, { id: "d", text: "كابل" }],
                feedback: { explanation: "الراوتر يعمل في الطبقة 3 ويقرّر حسب عنوان IP الهدف." } },
              reviewPageId: "791381s-m05-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m39-l02-p02", title: "أشكال التوصيل (Topologies)", order: 2, revision: true, source: src(21, 22),
          blocks: [
            {
              id: "m39-l02-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " Topology هو شكل توصيل الأجهزة ببعضها." }],
            },
            {
              id: "m39-l02-p02-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " الشكل يحدّد ماذا يحدث عندما ينقطع كابل أو يتعطّل جهاز." }],
            },
            {
              id: "m39-l02-p02-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "Bus: كابل رئيسي واحد. إذا انقطع توقّفت الشبكة." }] },
                { id: "i2", text: [{ text: "Ring: دائرة. انقطاع واحد قد يوقف الجميع." }] },
                { id: "i3", text: [{ text: "Star: كل جهاز إلى سويتش. انقطاع كابل يوقف جهازًا واحدًا، وهذا الشكل الأكثر استعمالًا." }] },
                { id: "i4", text: [{ text: "Tree: مستويات فوق بعضها. Hybrid: دمج أكثر من شكل." }] },
                { id: "i5", text: [{ text: "Mesh: طرق كثيرة بين الأجهزة، فهو الأكثر أمانًا من الانقطاع والأغلى." }] },
              ],
            },
            {
              id: "m39-l02-p02-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " مختبر حواسيب موصول بسويتش واحد = Star." }],
            },
            {
              id: "m39-l02-p02-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " في Star نقطة الضعف هي الجهاز المركزي: إذا تعطّل السويتش توقّف الجميع." }],
            },
            {
              id: "m39-l02-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "في شبكة Star انقطع كابل حاسوب واحد. من يتوقّف؟", options: [{ id: "a", text: "هذا الحاسوب فقط", correct: true }, { id: "b", text: "كل الشبكة" }, { id: "c", text: "نصف الشبكة" }, { id: "d", text: "السويتش" }],
                feedback: { explanation: "لكل جهاز كابل خاص إلى السويتش، فلا يتأثّر الباقي." } },
              reviewPageId: "791381s-m06-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m39-l02-p03", title: "الكوابل وعنوان MAC", order: 3, revision: true, source: src(23, 25),
          blocks: [
            {
              id: "m39-l02-p03-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " عنوان MAC عنوان بطاقة الشبكة. طوله 48 بت ويُكتب 12 رمز Hex." }],
            },
            {
              id: "m39-l02-p03-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " عنوان IP مثل عنوان البيت وقد يتغيّر، و MAC مثل رقم الهوية المطبوع على البطاقة." }],
            },
            {
              id: "m39-l02-p03-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "أول 6 رموز = الشركة المصنّعة، وآخر 6 = رقم البطاقة." }] },
                { id: "i2", text: [{ text: "UTP بلا حماية من التشويش، و STP محميّ، والألياف تنقل الضوء لمسافات بعيدة." }] },
                { id: "i3", text: [{ text: "Straight بين مجموعتين مختلفتين (حاسوب وسويتش)، و Cross بين جهازين من نفس المجموعة." }] },
              ],
            },
            {
              id: "m39-l02-p03-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " في " }, { text: "00:1A:2B:3C:4D:5E", style: "code" }, { text: " الشركة هي " }, { text: "00:1A:2B", style: "code" }, { text: "." }],
            },
            {
              id: "m39-l02-p03-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " الحاسوب والراوتر من نفس المجموعة، لذلك التوصيل المباشر بينهما بكابل Cross." }],
            },
            {
              id: "m39-l02-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ما طول عنوان MAC؟", options: [{ id: "a", text: "32 بت" }, { id: "b", text: "64 بت" }, { id: "c", text: "128 بت" }, { id: "d", text: "48 بت", correct: true }],
                feedback: { explanation: "12 رمز Hex × 4 بتات = 48 بت. أما 32 فهو IPv4 و 128 فهو IPv6." } },
              reviewPageId: "791381s-m07-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m39-l02-p04", title: "أنواع الرسائل ووحدات التخزين", order: 4, revision: true, source: src(25, 27),
          blocks: [
            {
              id: "m39-l02-p04-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " Unicast لجهاز واحد، و Multicast لمجموعة، و Broadcast لكل أجهزة الشبكة." }],
            },
            {
              id: "m39-l02-p04-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " رسالة خاصة، أو رسالة لمجموعة صف، أو إعلان بمكبّر الصوت." }],
            },
            {
              id: "m39-l02-p04-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "عنوان البث = كل بتات الجهاز 1." }] },
                { id: "i2", text: [{ text: "MAC البث هو " }, { text: "FF:FF:FF:FF:FF:FF", style: "code" }, { text: "." }] },
                { id: "i3", text: [{ text: "الراوتر يوقف رسائل Broadcast ولا يمرّرها إلى شبكة أخرى." }] },
                { id: "i4", text: [{ text: "1 بايت = 8 بت، ثم كل وحدة أكبر بـ 1024 ضعفًا." }] },
              ],
            },
            {
              id: "m39-l02-p04-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " في 10.0.0.0/8 عنوان البث 10.255.255.255." }],
            },
            {
              id: "m39-l02-p04-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " سرعة الإنترنت بالبت (Mb)، وحجم الملف بالبايت (MB). من بايت إلى بت نضرب في 8، ومن بت إلى بايت نقسم على 8." }],
            },
            {
              id: "m39-l02-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما عنوان البث للشبكة 172.16.0.0/16؟", answer: "172.16.255.255",
                feedback: { explanation: "آخر قسمين للجهاز، فنضع كل بتاتهما 1: 255.255." } },
              reviewPageId: "791381s-m08-l01-p01",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m39-l03", title: "النماذج والبروتوكولات والأمان (الوحدات 9–14)", order: 3,
      pages: [
        {
          id: "791381s-m39-l03-p01", title: "نموذج OSI ونموذج TCP/IP", order: 1, revision: true, source: src(28, 30),
          blocks: [
            {
              id: "m39-l03-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " OSI نموذج من 7 طبقات يشرح كيف تنتقل البيانات. TCP/IP النموذج العملي، وله 4 طبقات." }],
            },
            {
              id: "m39-l03-p01-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " كل طبقة لها وظيفة واحدة وتسلّم العمل للتي تليها." }],
            },
            {
              id: "m39-l03-p01-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "من 7 إلى 1: Application ثم Presentation ثم Session ثم Transport ثم Network ثم Data Link ثم Physical." }] },
                { id: "i2", text: [{ text: "الطبقة 4: TCP و UDP والمنافذ. الطبقة 3: عنوان IP. الطبقة 2: عنوان MAC." }] },
                { id: "i3", text: [{ text: "TCP يتأكد من الوصول، و UDP سريع بلا تأكيد." }] },
              ],
            },
            {
              id: "m39-l03-p01-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " تنزيل ملف بـ TCP، ومكالمة صوتية مباشرة بـ UDP." }],
            },
            {
              id: "m39-l03-p01-t4", origin: "teacher-enrichment", type: "text", spans: [{ text: "طبقات TCP/IP من الأعلى:", style: "strong" }, { text: " Application (تقابل 5 و 6 و 7)، ثم Transport (4)، ثم Internet (3)، ثم Network Access (1 و 2)." }],
            },
            {
              id: "m39-l03-p01-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " الطبقات العليا الثلاث في OSI (5 و 6 و 7) تقابل طبقة واحدة في TCP/IP هي Application." }],
            },
            {
              id: "m39-l03-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "ordering", prompt: "رتّب من الطبقة 1 إلى الطبقة 4:", items: [{"id":"i1","text":"Data Link"},{"id":"i2","text":"Physical"},{"id":"i3","text":"Transport"},{"id":"i4","text":"Network"}], order: ["i2","i1","i4","i3"],
                feedback: { explanation: "من الأسفل: الإشارات، ثم MAC، ثم IP، ثم TCP و UDP." } },
              reviewPageId: "791381s-m09-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m39-l03-p02", title: "البروتوكولات", order: 2, revision: true, source: src(31, 32),
          blocks: [
            {
              id: "m39-l03-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " البروتوكول مجموعة قواعد متّفق عليها بين جهازين." }],
            },
            {
              id: "m39-l03-p02-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " مثل لغة مشتركة: إذا لم يتكلّم الطرفان نفس اللغة لن يفهما بعضهما." }],
            },
            {
              id: "m39-l03-p02-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "DNS يحوّل الاسم إلى عنوان IP، و DHCP يوزّع العناوين، و ARP يعطي MAC من IP." }] },
                { id: "i2", text: [{ text: "HTTP للويب، و HTTPS ويب مشفّر." }] },
                { id: "i3", text: [{ text: "SMTP لإرسال البريد، و POP3 و IMAP لاستلامه." }] },
                { id: "i4", text: [{ text: "FTP و TFTP للملفات، و SSH و Telnet للدخول عن بُعد." }] },
              ],
            },
            {
              id: "m39-l03-p02-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " كتبت اسم موقع ولم يفتح، لكن عنوانه الرقمي يفتح: المشكلة في DNS." }],
            },
            {
              id: "m39-l03-p02-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " لا تخلط: DNS يعطي عنوان " }, { text: "الموقع", style: "strong" }, { text: "، و DHCP يعطي عنوان " }, { text: "جهازك", style: "strong" }, { text: "." }],
            },
            {
              id: "m39-l03-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "matching", prompt: "صِل كل بروتوكول بوظيفته:",
                left: [{"id":"l1","text":"DNS"},{"id":"l2","text":"DHCP"},{"id":"l3","text":"ARP"},{"id":"l4","text":"SMTP"}],
                right: [{"id":"r1","text":"عنوان تلقائي للجهاز"},{"id":"r2","text":"من اسم الموقع إلى IP"},{"id":"r3","text":"إرسال البريد"},{"id":"r4","text":"من IP إلى MAC"}],
                pairs: {"l1":"r2","l2":"r1","l3":"r4","l4":"r3"},
                feedback: { explanation: "DNS للأسماء، و DHCP للتوزيع، و ARP داخل الشبكة، و SMTP للإرسال." } },
              reviewPageId: "791381s-m10-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m39-l03-p03", title: "أوامر فحص الشبكة", order: 3, revision: true, source: src(32, 34),
          blocks: [
            {
              id: "m39-l03-p03-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " أوامر في نافذة CMD تساعدنا على معرفة مكان العطل." }],
            },
            {
              id: "m39-l03-p03-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " نفحص من القريب إلى البعيد: الجهاز، ثم البوابة، ثم الإنترنت." }],
            },
            {
              id: "m39-l03-p03-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "ipconfig /all", style: "code" }, { text: " يعرض العنوان والقناع والبوابة و DNS و MAC." }] },
                { id: "i2", text: [{ text: "ping", style: "code" }, { text: " يفحص هل يصل الجهاز الآخر، و " }, { text: "tracert", style: "code" }, { text: " يعرض الراوترات في الطريق." }] },
                { id: "i3", text: [{ text: "nslookup", style: "code" }, { text: " يفحص DNS، و " }, { text: "arp -a", style: "code" }, { text: " يعرض جدول IP و MAC." }] },
              ],
            },
            {
              id: "m39-l03-p03-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "ping 127.0.0.1",
                "ping 192.168.1.1",
                "ping 8.8.8.8",
                "nslookup example.com",
              ].join("\n"),
            },
            {
              id: "m39-l03-p03-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " البوابة تردّ و 8.8.8.8 لا يردّ: شبكتك الداخلية تعمل. افحص عنوان البوابة في الحاسوب، ثم الراوتر، ثم خط الإنترنت." }],
            },
            {
              id: "m39-l03-p03-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " " }, { text: "Request timed out", style: "code" }, { text: " لا يعني دائمًا أن الجهاز مطفأ. قد يمنع جدار الحماية الردّ." }],
            },
            {
              id: "m39-l03-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ping 8.8.8.8 ناجح، لكن فتح الموقع باسمه فاشل. ماذا تفحص؟", options: [{ id: "a", text: "الكابل" }, { id: "b", text: "DNS بالأمر nslookup", correct: true }, { id: "c", text: "عنوان MAC" }, { id: "d", text: "القناع" }],
                feedback: { explanation: "الاتصال بالإنترنت يعمل. المشكلة في تحويل الاسم إلى عنوان، أي DNS." } },
              reviewPageId: "791381s-m11-l01-p04",
            },
          ],
        },
        {
          id: "791381s-m39-l03-p04", title: "المجالات والمفاهيم", order: 4, revision: true, source: src(34, 36),
          blocks: [
            {
              id: "m39-l03-p04-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " مجال التصادم: الأجهزة التي قد تتصادم إشاراتها. مجال البث: الأجهزة التي تصلها رسالة Broadcast." }],
            },
            {
              id: "m39-l03-p04-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " السويتش يقسم مجال التصادم، والراوتر يقسم مجال البث." }],
            },
            {
              id: "m39-l03-p04-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "Hub: كل المنافذ مجال تصادم واحد." }] },
                { id: "i2", text: [{ text: "Switch: كل منفذ مجال تصادم، وكلها مجال بث واحد (إلا إذا قسمنا بـ VLAN)." }] },
                { id: "i3", text: [{ text: "Router: كل واجهة مجال بث." }] },
                { id: "i4", text: [{ text: "CSMA/CD في الشبكة السلكية: الجهاز يسمع الكابل قبل أن يرسل. إذا حدث تصادم يتوقّف، وينتظر وقتًا عشوائيًا، ثم يعيد." }] },
                { id: "i5", text: [{ text: "CSMA/CA في Wi-Fi: يحاول منع التصادم قبل أن يحدث." }] },
                { id: "i6", text: [{ text: "STP يغلق منفذًا زائدًا ليمنع الدوران (Loop)." }] },
                { id: "i7", text: [{ text: "Localhost هو 127.0.0.1، و APIPA يبدأ بـ 169.254." }] },
              ],
            },
            {
              id: "m39-l03-p04-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " راوتر بواجهتين. على الأولى سويتش فيه 4 حواسيب، وعلى الثانية Hub فيه 3 حواسيب. مجالات البث: 2، واحد لكل واجهة. مجالات التصادم: في السويتش 5 (4 حواسيب وكابل الراوتر)، ومع Hub مجال واحد. المجموع 6." }],
            },
            {
              id: "m39-l03-p04-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " VLAN أيضًا تقسم مجال البث: كل VLAN مجال بث وحدها." }],
            },
            {
              id: "m39-l03-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "سويتش واحد عليه 3 شبكات VLAN. كم مجال بث فيه؟", answer: "3", accept: ["ثلاثة","ثلاث"],
                feedback: { explanation: "كل VLAN مجال بث مستقل." } },
              reviewPageId: "791381s-m12-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m39-l03-p05", title: "أمان الشبكات", order: 5, revision: true, source: src(37, 38),
          blocks: [
            {
              id: "m39-l03-p05-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " أمان الشبكة هو حماية البيانات والأجهزة من الدخول والتجسّس والتعطيل." }],
            },
            {
              id: "m39-l03-p05-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " نحمي بشيئين: التشفير، والتأكد من هوية الطرف الآخر." }],
            },
            {
              id: "m39-l03-p05-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "DoS إغراق من جهاز واحد، و DDoS من أجهزة كثيرة." }] },
                { id: "i2", text: [{ text: "Phishing رسالة مزيّفة تسرق كلمة المرور، و Spoofing انتحال هوية." }] },
                { id: "i3", text: [{ text: "MitM شخص بين الطرفين، و Session Hijacking سرقة جلسة مفتوحة." }] },
                { id: "i4", text: [{ text: "VPN نفق مشفّر، و HTTPS ويب مشفّر، و SSH دخول مشفّر." }] },
              ],
            },
            {
              id: "m39-l03-p05-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " رسالة «حسابك سيُغلق، اضغط هنا» = Phishing." }],
            },
            {
              id: "m39-l03-p05-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " القفل في المتصفّح يعني أن الاتصال مشفّر. لا يعني أن الموقع صادق." }],
            },
            {
              id: "m39-l03-p05-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "آلاف الأجهزة ترسل طلبات معًا حتى يتوقّف الموقع. ما اسم الهجوم؟", options: [{ id: "a", text: "DoS" }, { id: "b", text: "Phishing" }, { id: "c", text: "DDoS", correct: true }, { id: "d", text: "MitM" }],
                feedback: { explanation: "حرف D الأول يعني Distributed، أي موزّع على أجهزة كثيرة." } },
              reviewPageId: "791381s-m13-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m39-l03-p06", title: "التغليف والمصافحة الثلاثية", order: 6, revision: true, source: src(39, 41),
          blocks: [
            {
              id: "m39-l03-p06-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " التغليف: كل طبقة تضيف معلوماتها إلى البيانات. المصافحة: ثلاث رسائل تفتح اتصال TCP." }],
            },
            {
              id: "m39-l03-p06-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " رسالة في ظرف، والظرف في ظرف أكبر." }],
            },
            {
              id: "m39-l03-p06-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "الأسماء بالترتيب: Data ثم Segment ثم Packet ثم Frame ثم Bits." }] },
                { id: "i2", text: [{ text: "Segment فيه المنافذ، و Packet فيه عناوين IP، و Frame فيه عناوين MAC." }] },
                { id: "i3", text: [{ text: "المصافحة: " }, { text: "SYN", style: "code" }, { text: " ثم " }, { text: "SYN-ACK", style: "code" }, { text: " ثم " }, { text: "ACK", style: "code" }, { text: "." }] },
              ],
            },
            {
              id: "m39-l03-p06-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " المتصفّح يرسل SYN إلى الخادم على المنفذ 443 قبل طلب الصفحة." }],
            },
            {
              id: "m39-l03-p06-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " UDP ليس له مصافحة. يرسل مباشرة." }],
            },
            {
              id: "m39-l03-p06-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "ordering", prompt: "رتّب خطوات المصافحة الثلاثية:", items: [{"id":"i1","text":"SYN-ACK من الخادم"},{"id":"i2","text":"SYN من العميل"},{"id":"i3","text":"ACK من العميل"}], order: ["i2","i1","i3"],
                feedback: { explanation: "طلب، ثم موافقة وطلب، ثم تأكيد." } },
              reviewPageId: "791381s-m14-l01-p02",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m39-l04", title: "برمجة السويتش و VLAN (الوحدات 15–19)", order: 4,
      pages: [
        {
          id: "791381s-m39-l04-p01", title: "برمجة السويتش من CLI", order: 1, revision: true, source: src(41, 43),
          blocks: [
            {
              id: "m39-l04-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " CLI نافذة نكتب فيها أوامر للجهاز بدل الضغط بالفأرة." }],
            },
            {
              id: "m39-l04-p01-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " مثل طوابق: كل طابق يسمح بأوامر معيّنة." }],
            },
            {
              id: "m39-l04-p01-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "Switch>", style: "code" }, { text: " مشاهدة، و " }, { text: "Switch#", style: "code" }, { text: " فحص وحفظ، و " }, { text: "Switch(config)#", style: "code" }, { text: " إعدادات عامة، و " }, { text: "Switch(config-if)#", style: "code" }, { text: " إعدادات منفذ." }] },
                { id: "i2", text: [{ text: "exit", style: "code" }, { text: " يرجع خطوة، و " }, { text: "end", style: "code" }, { text: " يرجع إلى " }, { text: "Switch#", style: "code" }, { text: "." }] },
                { id: "i3", text: [{ text: "قبل أي إعداد لمنفذ ندخل إليه بـ " }, { text: "interface", style: "code" }, { text: "." }] },
              ],
            },
            {
              id: "m39-l04-p01-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Switch> enable",
                "Switch# configure terminal",
                "Switch(config)# interface f0/1",
                "Switch(config-if)# switchport mode access",
                "Switch(config-if)# end",
              ].join("\n"),
            },
            {
              id: "m39-l04-p01-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " نكتب " }, { text: "vlan 10", style: "code" }, { text: " في " }, { text: "Switch(config)#", style: "code" }, { text: "، و " }, { text: "show vlan brief", style: "code" }, { text: " في " }, { text: "Switch#", style: "code" }, { text: "." }],
            },
            {
              id: "m39-l04-p01-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " الاسم الكامل FastEthernet0/1 قد يختلف في جهازك (مثل g0/1). افحص الأسماء بـ " }, { text: "show ip interface brief", style: "code" }, { text: "." }],
            },
            {
              id: "m39-l04-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما الأمر الذي ينقلنا من \u2066Switch#\u2069 إلى \u2066Switch(config)#\u2069؟", answer: "configure terminal", accept: ["conf t","config t","configure t","conf term","config term","configure term","conf terminal","config terminal"],
                feedback: { explanation: "configure terminal يفتح وضع الإعدادات العامة، ويمكن اختصاره conf t." } },
              reviewPageId: "791381s-m15-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m39-l04-p02", title: "الشبكات الافتراضية VLAN", order: 2, revision: true, source: src(44, 48),
          blocks: [
            {
              id: "m39-l04-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " VLAN تقسم سويتشًا واحدًا إلى عدة شبكات منفصلة." }],
            },
            {
              id: "m39-l04-p02-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " كأن السويتش صار عدة سويتشات، بدون شراء أجهزة." }],
            },
            {
              id: "m39-l04-p02-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "كل VLAN = شبكة IP خاصة = مجال بث خاص." }] },
                { id: "i2", text: [{ text: "منفذ Access يتبع VLAN واحدة، ونوصل به حاسوبًا." }] },
                { id: "i3", text: [{ text: "بين VLAN وأخرى نحتاج راوترًا أو سويتش Layer 3." }] },
                { id: "i4", text: [{ text: "SVI واجهة منطقية: " }, { text: "interface vlan 10", style: "code" }, { text: "." }] },
              ],
            },
            {
              id: "m39-l04-p02-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Switch(config)# vlan 10",
                "Switch(config-vlan)# name MNG",
                "Switch(config-vlan)# exit",
                "Switch(config)# interface f0/1",
                "Switch(config-if)# switchport mode access",
                "Switch(config-if)# switchport access vlan 10",
              ].join("\n"),
            },
            {
              id: "m39-l04-p02-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " الإدارة في VLAN 10 والشبكة 192.168.10.0/24، والمحاسبة في VLAN 20 والشبكة 192.168.20.0/24." }],
            },
            {
              id: "m39-l04-p02-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " إنشاء VLAN لا يكفي. إذا نسينا " }, { text: "switchport access vlan", style: "code" }, { text: " يبقى المنفذ في VLAN 1." }],
            },
            {
              id: "m39-l04-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "PC1 في VLAN 10 و PC2 في VLAN 20 على نفس السويتش، ولا يوجد راوتر. هل ينجح ping؟", options: [{ id: "a", text: "لا، نحتاج توجيهًا بين الشبكتين", correct: true }, { id: "b", text: "نعم، لأنهما على نفس السويتش" }, { id: "c", text: "نعم، إذا كان الكابل جيدًا" }, { id: "d", text: "نعم، بعد دقيقة" }],
                feedback: { explanation: "كل VLAN شبكة منفصلة. الانتقال بينهما يحتاج جهازًا في الطبقة 3." } },
              reviewPageId: "791381s-m16-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m39-l04-p03", title: "الأنواع Native و Tagged و Untagged", order: 3, revision: true, source: src(48, 50),
          blocks: [
            {
              id: "m39-l04-p03-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " Tag رقم VLAN يُضاف إلى الإطار عندما يمرّ على Trunk." }],
            },
            {
              id: "m39-l04-p03-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " ملصق على كل صندوق حتى نعرف لأي قسم هو." }],
            },
            {
              id: "m39-l04-p03-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "Tagged: عليه رقم، ويمرّ على Trunk." }] },
                { id: "i2", text: [{ text: "Untagged: بلا رقم، وهو ما يصل إلى الحاسوب من منفذ Access." }] },
                { id: "i3", text: [{ text: "Native: شبكة VLAN واحدة تمرّ على Trunk بلا Tag. من البداية هي VLAN 1." }] },
              ],
            },
            {
              id: "m39-l04-p03-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Switch(config)# interface g0/1",
                "Switch(config-if)# switchport mode trunk",
                "Switch(config-if)# switchport trunk native vlan 99",
                "Switch(config-if)# switchport trunk allowed vlan 10,20,99",
              ].join("\n"),
            },
            {
              id: "m39-l04-p03-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " إطار من VLAN 10 على Trunk يحمل Tag 10. إطار Native 99 يمرّ بلا Tag." }],
            },
            {
              id: "m39-l04-p03-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " يجب أن يكون رقم Native " }, { text: "نفسه", style: "strong" }, { text: " على طرفي الكابل، وإلا تظهر رسالة Native VLAN mismatch." }],
            },
            {
              id: "m39-l04-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "trueFalse", prompt: "إطارات الـ Native VLAN تمرّ على Trunk بدون Tag.", answer: true,
                feedback: { explanation: "هذه هي ميزة الـ Native. باقي شبكات VLAN تحمل Tag." } },
              reviewPageId: "791381s-m17-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m39-l04-p04", title: "بروتوكول VTP", order: 4, revision: true, source: src(51, 53),
          blocks: [
            {
              id: "m39-l04-p04-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " VTP ينقل قائمة VLAN من سويتش إلى باقي السويتشات." }],
            },
            {
              id: "m39-l04-p04-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " نكتب مرة واحدة على Server، والباقي يتعلّم." }],
            },
            {
              id: "m39-l04-p04-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "Server يضيف ويحذف، و Client يستقبل فقط، و Transparent يضيف ويحذف على نفسه فقط، ويمرّر ما يصله ولا يطبّقه." }] },
                { id: "i2", text: [{ text: "نفس اسم Domain ونفس كلمة المرور على الجميع." }] },
                { id: "i3", text: [{ text: "يجب أن يكون الكابل بين السويتشات Trunk." }] },
              ],
            },
            {
              id: "m39-l04-p04-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "SW1(config)# vtp mode server",
                "SW1(config)# vtp domain SCHOOL",
                "SW1(config)# vtp password cisco",
              ].join("\n"),
            },
            {
              id: "m39-l04-p04-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " أضفنا " }, { text: "vlan 30", style: "code" }, { text: " على SW1 (Server)، فظهرت على SW2 (Client)." }],
            },
            {
              id: "m39-l04-p04-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " VTP ينقل أسماء وأرقام VLAN فقط. ربط المنافذ بـ VLAN نكتبه على كل سويتش وحده." }],
            },
            {
              id: "m39-l04-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "كتبت vlan 40 على سويتش Client. ماذا يحدث؟", options: [{ id: "a", text: "تُضاف إلى كل السويتشات" }, { id: "b", text: "يرفض السويتش الأمر", correct: true }, { id: "c", text: "تُضاف على هذا السويتش فقط" }, { id: "d", text: "تُحذف باقي الشبكات" }],
                feedback: { explanation: "Client لا يستطيع إضافة VLAN. نضيفها على Server." } },
              reviewPageId: "791381s-m18-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m39-l04-p05", title: "الـ Trunk و Router on a Stick", order: 5, revision: true, source: src(54, 58),
          blocks: [
            {
              id: "m39-l04-p05-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " Trunk كابل واحد يحمل عدة VLAN. و Router on a Stick راوتر بكابل واحد يوصل بين شبكات VLAN." }],
            },
            {
              id: "m39-l04-p05-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " نقسم واجهة الراوتر إلى واجهات فرعية، واحدة لكل VLAN. (هي «المنفذ الفرعي» في الوحدة 19.)" }],
            },
            {
              id: "m39-l04-p05-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "بين سويتشين، أو بين سويتش وراوتر من هذا النوع: Trunk." }] },
                { id: "i2", text: [{ text: "لكل VLAN واجهة فرعية وأمر " }, { text: "encapsulation dot1Q", style: "code" }, { text: " برقمها." }] },
                { id: "i3", text: [{ text: "عنوان الواجهة الفرعية = بوابة أجهزة هذه الـ VLAN." }] },
              ],
            },
            {
              id: "m39-l04-p05-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Router(config)# interface g0/0",
                "Router(config-if)# no shutdown",
                "Router(config-if)# exit",
                "Router(config)# interface g0/0.10",
                "Router(config-subif)# encapsulation dot1Q 10",
                "Router(config-subif)# ip address 192.168.10.254 255.255.255.0",
              ].join("\n"),
            },
            {
              id: "m39-l04-p05-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " حاسوب في VLAN 10 بوابته 192.168.10.254، وحاسوب في VLAN 20 بوابته 192.168.20.254. أي عنوان صالح في الشبكة يصلح، والمهم أن يكون نفسه على الحاسوب وعلى الواجهة الفرعية." }],
            },
            {
              id: "m39-l04-p05-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " ننسى " }, { text: "no shutdown", style: "code" }, { text: " على الواجهة الأصلية g0/0، فتبقى كل الواجهات الفرعية متوقّفة." }],
            },
            {
              id: "m39-l04-p05-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "الواجهة g0/0.20 تخدم VLAN 20. ما الأمر الصحيح بداخلها؟", options: [{ id: "a", text: "switchport access vlan 20" }, { id: "b", text: "vlan 20" }, { id: "c", text: "encapsulation dot1Q 20", correct: true }, { id: "d", text: "switchport mode trunk" }],
                feedback: { explanation: "على الراوتر نكتب encapsulation dot1Q ورقم الـ VLAN. أوامر switchport للسويتش." } },
              reviewPageId: "791381s-m19-l01-p06",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m39-l05", title: "\u200fWi-Fi و IPv6 و DHCP والأمان (الوحدات 20–25)", order: 5,
      pages: [
        {
          id: "791381s-m39-l05-p01", title: "المنطقة DMZ والشبكات اللاسلكية", order: 1, revision: true, source: src(59, 62),
          blocks: [
            {
              id: "m39-l05-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " DMZ شبكة منفصلة للخوادم التي يصل إليها الناس من الإنترنت. Wi-Fi شبكة محلية بلا كوابل." }],
            },
            {
              id: "m39-l05-p01-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " DMZ مثل غرفة استقبال: الزائر يدخلها ولا يدخل البيت." }],
            },
            {
              id: "m39-l05-p01-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "WPAN بلوتوث، و WLAN هو Wi-Fi، و WWAN شبكة خلوية." }] },
                { id: "i2", text: [{ text: "SSID هو اسم الشبكة، و Access Point يوصل الأجهزة اللاسلكية بالشبكة السلكية." }] },
                { id: "i3", text: [{ text: "من الأضعف إلى الأقوى: WEP ثم WPA ثم WPA2 ثم WPA3." }] },
              ],
            },
            {
              id: "m39-l05-p01-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " خادم موقع المدرسة في DMZ، وقاعدة العلامات في الشبكة الداخلية." }],
            },
            {
              id: "m39-l05-p01-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " إخفاء SSID ليس حماية. الحماية من WPA2 أو WPA3 مع كلمة مرور قوية." }],
            },
            {
              id: "m39-l05-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ما أفضل اختيار لشبكة Wi-Fi جديدة؟", options: [{ id: "a", text: "WEP" }, { id: "b", text: "WPA" }, { id: "c", text: "شبكة مفتوحة باسم مخفي" }, { id: "d", text: "WPA3", correct: true }],
                feedback: { explanation: "WPA3 هو الأحدث والأقوى. إذا لم تدعمه الأجهزة نستعمل WPA2." } },
              reviewPageId: "791381s-m20-l01-p05",
            },
          ],
        },
        {
          id: "791381s-m39-l05-p02", title: "العنوان IPv6 والمنافذ", order: 2, revision: true, source: src(63, 65),
          blocks: [
            {
              id: "m39-l05-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " IPv6 عنوان طوله 128 بت: 8 أقسام، في كل قسم 4 رموز Hex. المنفذ (Port) رقم يحدّد الخدمة داخل الجهاز." }],
            },
            {
              id: "m39-l05-p02-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " IP يوصلنا إلى البناية، والمنفذ إلى الشقّة." }],
            },
            {
              id: "m39-l05-p02-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "نحذف الأصفار من " }, { text: "بداية", style: "strong" }, { text: " كل قسم." }] },
                { id: "i2", text: [{ text: "نستبدل سلسلة أقسام كلها أصفار بـ " }, { text: "::", style: "code" }, { text: " " }, { text: "مرة واحدة", style: "strong" }, { text: " فقط." }] },
                { id: "i3", text: [{ text: "منافذ مهمة: SSH 22، Telnet 23، DNS 53، HTTP 80، HTTPS 443." }] },
              ],
            },
            {
              id: "m39-l05-p02-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " " }, { text: "2001:0db8:0000:0000:0000:0000:0000:0001", style: "code" }, { text: " يصبح " }, { text: "2001:db8::1", style: "code" }, { text: "." }],
            },
            {
              id: "m39-l05-p02-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " لا نحذف الأصفار من نهاية القسم: " }, { text: "0700", style: "code" }, { text: " تصبح " }, { text: "700", style: "code" }, { text: " وليس " }, { text: "7", style: "code" }, { text: "." }],
            },
            {
              id: "m39-l05-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "اختصر العنوان: 2001:0db8:0000:0000:0000:0000:0000:0005", answer: "2001:db8::5", accept: ["2001:DB8::5"],
                feedback: { explanation: "حذفنا أصفار البداية، واستبدلنا خمسة أقسام أصفار بـ \u2066::\u2069، وبقي 5." } },
              reviewPageId: "791381s-m21-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m39-l05-p03", title: "بروتوكول DHCP", order: 3, revision: true, source: src(66, 69),
          blocks: [
            {
              id: "m39-l05-p03-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " DHCP يعطي الجهاز تلقائيًا: عنوانًا وقناعًا وبوابة و DNS." }],
            },
            {
              id: "m39-l05-p03-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " مثل موظف استقبال يوزّع أرقام الغرف لمدة محددة." }],
            },
            {
              id: "m39-l05-p03-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "الخطوات DORA: Discover ثم Offer ثم Request ثم Acknowledge." }] },
                { id: "i2", text: [{ text: "يستعمل UDP: المنفذ 67 للخادم و 68 للعميل." }] },
                { id: "i3", text: [{ text: "نستثني عناوين الراوتر والخوادم. الأفضل قبل إنشاء Pool، ويعمل أيضًا بعده كما في الوحدة 22." }] },
                { id: "i4", text: [{ text: "فشل DHCP يعطي عنوانًا يبدأ بـ 169.254." }] },
              ],
            },
            {
              id: "m39-l05-p03-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Router(config)# ip dhcp excluded-address 192.168.1.1 192.168.1.10",
                "Router(config)# ip dhcp pool LAN",
                "Router(dhcp-config)# network 192.168.1.0 255.255.255.0",
                "Router(dhcp-config)# default-router 192.168.1.1",
                "Router(dhcp-config)# dns-server 8.8.8.8",
              ].join("\n"),
            },
            {
              id: "m39-l05-p03-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " مع هذه الأوامر، أول حاسوب يأخذ 192.168.1.11." }],
            },
            {
              id: "m39-l05-p03-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " في " }, { text: "network", style: "code" }, { text: " نكتب عنوان " }, { text: "الشبكة", style: "strong" }, { text: " 192.168.1.0، لا عنوان الراوتر." }],
            },
            {
              id: "m39-l05-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "ordering", prompt: "رتّب مراحل DHCP:", items: [{"id":"i1","text":"Offer"},{"id":"i2","text":"Discover"},{"id":"i3","text":"Acknowledge"},{"id":"i4","text":"Request"}], order: ["i2","i1","i4","i3"],
                feedback: { explanation: "DORA: يبحث الجهاز، يعرض الخادم، يطلب الجهاز، يؤكّد الخادم." } },
              reviewPageId: "791381s-m22-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m39-l05-p04", title: "حماية المنافذ Port Security", order: 4, revision: true, source: src(70, 72),
          blocks: [
            {
              id: "m39-l05-p04-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " Port Security يسمح لعناوين MAC معيّنة فقط باستعمال المنفذ." }],
            },
            {
              id: "m39-l05-p04-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " مثل حارس على الباب معه قائمة أسماء." }],
            },
            {
              id: "m39-l05-p04-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "يعمل على منفذ " }, { text: "access", style: "code" }, { text: "، ويجب تشغيله بالأمر " }, { text: "switchport port-security", style: "code" }, { text: "." }] },
                { id: "i2", text: [{ text: "sticky", style: "code" }, { text: " يتعلّم MAC تلقائيًا، و " }, { text: "maximum", style: "code" }, { text: " يحدّد العدد (من البداية 1)." }] },
                { id: "i3", text: [{ text: "المخالفة: " }, { text: "protect", style: "code" }, { text: " يمنع بصمت، " }, { text: "restrict", style: "code" }, { text: " يمنع ويسجّل، " }, { text: "shutdown", style: "code" }, { text: " يغلق المنفذ (وهو الافتراضي)." }] },
              ],
            },
            {
              id: "m39-l05-p04-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Switch(config)# interface f0/1",
                "Switch(config-if)# switchport mode access",
                "Switch(config-if)# switchport port-security",
                "Switch(config-if)# switchport port-security maximum 2",
                "Switch(config-if)# switchport port-security mac-address sticky",
                "Switch(config-if)# switchport port-security violation restrict",
              ].join("\n"),
            },
            {
              id: "m39-l05-p04-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " " }, { text: "maximum 2", style: "code" }, { text: " وجهاز ثالث يحاول الاتصال: مخالفة." }],
            },
            {
              id: "m39-l05-p04-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " كتابة " }, { text: "maximum", style: "code" }, { text: " و " }, { text: "sticky", style: "code" }, { text: " بدون الأمر " }, { text: "switchport port-security", style: "code" }, { text: " لا تشغّل الحماية." }],
            },
            {
              id: "m39-l05-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "نريد منع الجهاز الغريب وتسجيل المخالفة، والمنفذ يبقى يعمل. ماذا نختار؟", options: [{ id: "a", text: "protect" }, { id: "b", text: "shutdown" }, { id: "c", text: "sticky" }, { id: "d", text: "restrict", correct: true }],
                feedback: { explanation: "restrict يمنع ويزيد عدّاد المخالفات. protect يمنع بلا تسجيل، و shutdown يغلق المنفذ." } },
              reviewPageId: "791381s-m35-l01-p05",
            },
          ],
        },
        {
          id: "791381s-m39-l05-p05", title: "حماية أجهزة Cisco", order: 5, revision: true, source: src(73, 75),
          blocks: [
            {
              id: "m39-l05-p05-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " كلمات مرور تمنع الغريب من الدخول إلى السويتش أو الراوتر وتغيير إعداداته." }],
            },
            {
              id: "m39-l05-p05-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " لكل باب مفتاح: Console باب قريب، و VTY باب عن بُعد، و enable باب الإعدادات." }],
            },
            {
              id: "m39-l05-p05-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "line console 0", style: "code" }, { text: " للكابل، و " }, { text: "line vty 0 4", style: "code" }, { text: " للدخول عن بُعد." }] },
                { id: "i2", text: [{ text: "login", style: "code" }, { text: " يجعل الجهاز " }, { text: "يطلب", style: "strong" }, { text: " كلمة المرور." }] },
                { id: "i3", text: [{ text: "enable secret", style: "code" }, { text: " مخزّنة مشفّرة، وأقوى من " }, { text: "enable password", style: "code" }, { text: "." }] },
                { id: "i4", text: [{ text: "الحفظ: " }, { text: "copy running-config startup-config", style: "code" }, { text: "." }] },
              ],
            },
            {
              id: "m39-l05-p05-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Router(config)# enable secret class123",
                "Router(config)# line console 0",
                "Router(config-line)# password cisco",
                "Router(config-line)# login",
                "Router(config-line)# exit",
                "Router(config)# line vty 0 4",
                "Router(config-line)# password cisco",
                "Router(config-line)# login",
                "Router(config-line)# exit",
                "Router(config)# service password-encryption",
              ].join("\n"),
            },
            {
              id: "m39-l05-p05-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " بعد إطفاء الجهاز اختفت الإعدادات: نسينا الحفظ." }],
            },
            {
              id: "m39-l05-p05-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " " }, { text: "service password-encryption", style: "code" }, { text: " تشفير ضعيف يخفي الكلمة عن النظر فقط." }],
            },
            {
              id: "m39-l05-p05-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "كتبنا password cisco على Console، لكن الجهاز لا يطلب كلمة مرور. ماذا نسينا؟", options: [{ id: "a", text: "enable" }, { id: "b", text: "no shutdown" }, { id: "c", text: "exit" }, { id: "d", text: "login", correct: true }],
                feedback: { explanation: "login هو الأمر الذي يطلب كلمة المرور عند الدخول." } },
              reviewPageId: "791381s-m24-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m39-l05-p06", title: "مرجع أوامر Cisco باختصار", order: 6, revision: true, source: src(76, 79),
          blocks: [
            {
              id: "m39-l05-p06-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " مجموعة صغيرة من الأوامر تتكرّر في كل تمرين." }],
            },
            {
              id: "m39-l05-p06-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " ثلاث خطوات دائمًا: ادخل، غيّر، افحص واحفظ." }],
            },
            {
              id: "m39-l05-p06-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "hostname", style: "code" }, { text: " يغيّر اسم الجهاز، و " }, { text: "banner motd", style: "code" }, { text: " يعرض رسالة تحذير." }] },
                { id: "i2", text: [{ text: "واجهات الراوتر مغلقة من البداية، لذلك نكتب " }, { text: "no shutdown", style: "code" }, { text: "." }] },
                { id: "i3", text: [{ text: "أوامر " }, { text: "show", style: "code" }, { text: " تُكتب في " }, { text: "Switch#", style: "code" }, { text: ". من وضع الإعدادات نكتب " }, { text: "do show", style: "code" }, { text: "." }] },
              ],
            },
            {
              id: "m39-l05-p06-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Router(config)# hostname R1",
                "R1(config)# interface g0/0",
                "R1(config-if)# ip address 192.168.1.1 255.255.255.0",
                "R1(config-if)# no shutdown",
                "R1(config-if)# end",
                "R1# show ip interface brief",
                "R1# copy running-config startup-config",
              ].join("\n"),
            },
            {
              id: "m39-l05-p06-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " في " }, { text: "show ip interface brief", style: "code" }, { text: " نريد أن نرى " }, { text: "up", style: "code" }, { text: " و " }, { text: "up", style: "code" }, { text: "." }],
            },
            {
              id: "m39-l05-p06-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " " }, { text: "administratively down", style: "code" }, { text: " يعني أننا نسينا " }, { text: "no shutdown", style: "code" }, { text: "." }],
            },
            {
              id: "m39-l05-p06-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما الأمر الذي يشغّل واجهة راوتر مغلقة؟", answer: "no shutdown", accept: ["no shut"],
                feedback: { explanation: "الأمر shutdown يغلق، وكلمة no قبله تلغيه." } },
              reviewPageId: "791381s-m25-l01-p01",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m39-l06", title: "\u200fWAN والتوجيه و ACL (الوحدات 26–30)", order: 6,
      pages: [
        {
          id: "791381s-m39-l06-p01", title: "الشبكة الواسعة WAN", order: 1, revision: true, source: src(80, 81),
          blocks: [
            {
              id: "m39-l06-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " WAN توصل شبكات محلية بعيدة عن بعضها، وغالبًا عبر شركة اتصالات." }],
            },
            {
              id: "m39-l06-p01-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " LAN داخل البيت، و WAN الطريق بين البيوت." }],
            },
            {
              id: "m39-l06-p01-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "Frame Relay و ATM قلّ استعمالهما اليوم." }] },
                { id: "i2", text: [{ text: "HDLC بين راوترين من Cisco، و Metro Ethernet يوصل فروعًا في مدينة." }] },
              ],
            },
            {
              id: "m39-l06-p01-tb1", origin: "teacher-enrichment", type: "table", caption: "LAN أم WAN؟", headers: ["وجه المقارنة","LAN","WAN"],
              columnDirs: ["rtl","rtl","rtl"],
              rows: [
                ["المسافة","بيت أو مدرسة","مدن ودول"],
                ["لمن؟","ملك المؤسسة","غالبًا نستأجرها من شركة"],
                ["السرعة","عالية","أقل غالبًا"],
                ["مثال","Ethernet و Wi-Fi","Metro Ethernet والإنترنت"],
              ],
            },
            {
              id: "m39-l06-p01-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " بنك يوصل فروعه في الناصرة وحيفا: WAN." }],
            },
            {
              id: "m39-l06-p01-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " كتابك يسمّي HDLC «أحدث». في الواقع هو قديم وما زال مستعملًا. في الامتحان اعتمد تقسيم الكتاب." }],
            },
            {
              id: "m39-l06-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ما الذي يميّز WAN عن LAN؟", options: [{ id: "a", text: "توصل مواقع بعيدة عن بعضها", correct: true }, { id: "b", text: "تستعمل Wi-Fi فقط" }, { id: "c", text: "لا تحتاج راوترًا" }, { id: "d", text: "فيها حاسوبان فقط" }],
                feedback: { explanation: "WAN لمسافات كبيرة بين مدن ودول، وتوصل الشبكات المحلية ببعضها." } },
              reviewPageId: "791381s-m26-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m39-l06-p02", title: "مفاهيم التوجيه Routing", order: 2, revision: true, source: src(82, 84),
          blocks: [
            {
              id: "m39-l06-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " التوجيه هو اختيار الطريق إلى شبكة أخرى حسب جدول التوجيه." }],
            },
            {
              id: "m39-l06-p02-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " الراوتر يعرف وحده الشبكات الموصولة به فقط. الباقي نكتبه أو يتعلّمه." }],
            },
            {
              id: "m39-l06-p02-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "Static نكتبه بأيدينا، و Dynamic تتبادله الراوترات، و Default لكل ما لا نعرفه." }] },
                { id: "i2", text: [{ text: "Metric يقارن طرقًا داخل نفس البروتوكول، و AD يقارن بين مصادر مختلفة. الأصغر أفضل." }] },
                { id: "i3", text: [{ text: "قيم AD: Connected 0، Static 1، EIGRP 90، OSPF 110، RIP 120." }] },
              ],
            },
            {
              id: "m39-l06-p02-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1(config)# ip route 192.168.2.0 255.255.255.0 10.0.0.2",
                "R1(config)# ip route 0.0.0.0 0.0.0.0 10.0.0.2",
              ].join("\n"),
            },
            {
              id: "m39-l06-p02-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " OSPF و EIGRP يعرفان نفس الشبكة: يدخل الجدول مسار EIGRP لأن 90 أصغر من 110." }],
            },
            {
              id: "m39-l06-p02-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " يجب أن نكتب المسار في " }, { text: "الاتجاهين", style: "strong" }, { text: ". بدون طريق للعودة يفشل ping." }],
            },
            {
              id: "m39-l06-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "في ip route 192.168.2.0 255.255.255.0 10.0.0.2، ما هو 10.0.0.2؟", options: [{ id: "a", text: "عنوان الراوتر التالي", correct: true }, { id: "b", text: "الشبكة البعيدة" }, { id: "c", text: "قناع الشبكة" }, { id: "d", text: "عنوان الحاسوب" }],
                feedback: { explanation: "الترتيب: شبكة الهدف، قناعها، ثم الراوتر التالي (Next Hop)." } },
              reviewPageId: "791381s-m27-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m39-l06-p03", title: "بروتوكول OSPF", order: 3, revision: true, source: src(84, 86),
          blocks: [
            {
              id: "m39-l06-p03-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " OSPF بروتوكول توجيه من نوع Link-State. كل راوتر يعرف خريطة المنطقة ويحسب أقصر طريق." }],
            },
            {
              id: "m39-l06-p03-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " بدل أن نكتب المسارات، نعلن شبكاتنا والراوترات تتبادلها." }],
            },
            {
              id: "m39-l06-p03-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "نعلن الشبكات " }, { text: "الموصولة", style: "strong" }, { text: " بالراوتر فقط، مع Wildcard ورقم المنطقة." }] },
                { id: "i2", text: [{ text: "المقياس Cost = 100 ÷ سرعة الخط بوحدة Mb. خط 10 Mb كلفته 10، وخط 100 Mb كلفته 1. أقل كلفة هي 1، لذلك خط 1000 Mb كلفته 1 أيضًا. نجمع كلفة كل الخطوط، والمجموع الأصغر يفوز." }] },
                { id: "i3", text: [{ text: "قيمة AD هي 110." }] },
                { id: "i4", text: [{ text: "رقم العملية محلي. رقم " }, { text: "area", style: "code" }, { text: " يجب أن يتساوى على الكابل المشترك." }] },
              ],
            },
            {
              id: "m39-l06-p03-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1(config)# router ospf 1",
                "R1(config-router)# network 192.168.1.0 0.0.0.255 area 0",
                "R1(config-router)# network 10.0.0.0 0.0.0.3 area 0",
              ].join("\n"),
            },
            {
              id: "m39-l06-p03-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " القناع 255.255.255.252 يصبح Wildcard بقيمة 0.0.0.3." }],
            },
            {
              id: "m39-l06-p03-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " لا نعلن شبكة الراوتر الآخر. كل راوتر يعلن شبكاته هو." }],
            },
            {
              id: "m39-l06-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما الـ Wildcard للقناع 255.255.255.0؟", answer: "0.0.0.255",
                feedback: { explanation: "نطرح كل قسم من 255: 0 ثم 0 ثم 0 ثم 255." } },
              reviewPageId: "791381s-m28-l01-p04",
            },
          ],
        },
        {
          id: "791381s-m39-l06-p04", title: "بروتوكول EIGRP وجدول التوجيه", order: 4, revision: true, source: src(87, 90),
          blocks: [
            {
              id: "m39-l06-p04-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " EIGRP بروتوكول توجيه من Cisco. مقياسه من سرعة الخط (Bandwidth) والتأخير (Delay)." }],
            },
            {
              id: "m39-l06-p04-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " نفس فكرة OSPF: نعلن شبكاتنا، لكن بلا " }, { text: "area", style: "code" }, { text: "." }],
            },
            {
              id: "m39-l06-p04-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "رقم AS يجب أن يكون " }, { text: "نفسه", style: "strong" }, { text: " على كل الراوترات." }] },
                { id: "i2", text: [{ text: "no auto-summary", style: "code" }, { text: " يمنع دمج الشبكات حسب الفئة." }] },
                { id: "i3", text: [{ text: "رموز الجدول: C موصول، L عنوان الراوتر نفسه، S ثابت، O من OSPF، D من EIGRP، R من RIP." }] },
              ],
            },
            {
              id: "m39-l06-p04-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1(config)# router eigrp 100",
                "R1(config-router)# network 192.168.1.0 0.0.0.255",
                "R1(config-router)# network 10.0.0.0 0.0.0.3",
                "R1(config-router)# no auto-summary",
              ].join("\n"),
            },
            {
              id: "m39-l06-p04-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " " }, { text: "D 192.168.2.0/24 [90/3072] via 10.0.0.2", style: "code" }, { text: " يعني: تعلّمناه من EIGRP، والقيمة 90 هي AD، و 3072 هي Metric. لو كان من OSPF لبدأ بالحرف O وكانت القيمة 110." }],
            },
            {
              id: "m39-l06-p04-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " E ليس رمز EIGRP. رمزه D." }],
            },
            {
              id: "m39-l06-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ما معنى الرمز S في show ip route؟", options: [{ id: "a", text: "شبكة موصولة مباشرة" }, { id: "b", text: "مسار من OSPF" }, { id: "c", text: "مسار ثابت كتبناه", correct: true }, { id: "d", text: "مسار من EIGRP" }],
                feedback: { explanation: "S = Static. الموصول C، و OSPF هو O، و EIGRP هو D." } },
              reviewPageId: "791381s-m29-l01-p05",
            },
          ],
        },
        {
          id: "791381s-m39-l06-p05", title: "قوائم التحكم ACL", order: 5, revision: true, source: src(90, 93),
          blocks: [
            {
              id: "m39-l06-p05-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "التعريف:", style: "strong" }, { text: " ACL قائمة أسطر " }, { text: "permit", style: "code" }, { text: " و " }, { text: "deny", style: "code" }, { text: " على واجهة الراوتر." }],
            },
            {
              id: "m39-l06-p05-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "الفكرة:", style: "strong" }, { text: " حارس يقرأ القائمة من الأعلى. أول سطر مناسب يقرّر ويتوقّف." }],
            },
            {
              id: "m39-l06-p05-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "قواعد أساسية", items: [
                { id: "i1", text: [{ text: "Standard من 1 إلى 99: يفحص المصدر فقط، ونضعه قرب الهدف." }] },
                { id: "i2", text: [{ text: "Extended من 100 إلى 199: يفحص المصدر والهدف والبروتوكول والمنفذ، ونضعه قرب المصدر." }] },
                { id: "i3", text: [{ text: "في النهاية سطر مخفي: امنع كل شيء." }] },
                { id: "i4", text: [{ text: "القائمة لا تعمل حتى نربطها بـ " }, { text: "ip access-group", style: "code" }, { text: "." }] },
              ],
            },
            {
              id: "m39-l06-p05-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1(config)# access-list 10 deny 192.168.2.0 0.0.0.255",
                "R1(config)# access-list 10 permit any",
                "R1(config)# interface g0/0",
                "R1(config-if)# ip access-group 10 out",
              ].join("\n"),
            },
            {
              id: "m39-l06-p05-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال:", style: "strong" }, { text: " " }, { text: "access-list 100 deny tcp 192.168.2.0 0.0.0.255 any eq 80", style: "code" }, { text: " يمنع HTTP فقط (HTTPS على المنفذ 443 يبقى مسموحًا)، وبعده " }, { text: "access-list 100 permit ip any any", style: "code" }, { text: "." }],
            },
            {
              id: "m39-l06-p05-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " " }, { text: "permit any", style: "code" }, { text: " للنوع Standard. في Extended نكتب " }, { text: "permit ip any any", style: "code" }, { text: "." }],
            },
            {
              id: "m39-l06-p05-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "قائمة فيها سطر deny واحد فقط، ومربوطة بالواجهة. ماذا يحدث لباقي الشبكات؟", options: [{ id: "a", text: "تمرّ كلها" }, { id: "b", text: "تُمنع كلها", correct: true }, { id: "c", text: "تمرّ نصفها" }, { id: "d", text: "يتوقّف الراوتر" }],
                feedback: { explanation: "السطر المخفي في النهاية يمنع كل ما لم نسمح به. نضيف permit any." } },
              reviewPageId: "791381s-m30-l01-p04",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m39-l07", title: "جداول المقارنة", order: 7,
      pages: [
        {
          id: "791381s-m39-l07-p01", title: "الأجهزة: Hub و Switch و Router", order: 1, revision: true, source: src(19, 21),
          blocks: [
            {
              id: "m39-l07-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "السؤال الذي يميّزها:", style: "strong" }, { text: " على أي عنوان يعتمد الجهاز عندما يرسل؟" }],
            },
            {
              id: "m39-l07-p01-tb1", origin: "teacher-enrichment", type: "table", caption: "مقارنة الأجهزة", headers: ["وجه المقارنة","Hub","Switch","Router"],
              columnDirs: ["rtl","rtl","rtl","rtl"],
              rows: [
                ["الطبقة","1","2","3"],
                ["يعتمد على","لا شيء، يكرّر الإشارة","عنوان MAC","عنوان IP"],
                ["يرسل إلى","كل المنافذ","المنفذ المناسب إذا كان يعرفه","الشبكة المناسبة"],
                ["مجال التصادم","واحد للجميع","واحد لكل منفذ","واحد لكل واجهة"],
                ["مجال البث","واحد","واحد (أو واحد لكل VLAN)","واحد لكل واجهة"],
                ["الاستعمال اليوم","نادر","داخل الشبكة","بين الشبكات"],
              ],
            },
            {
              id: "m39-l07-p01-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m28/network-device-roles", title: "مخطط: أجهزة الشبكة ووظائفها",
              alt: "خمسة صفوف، لكل جهاز وظيفته وطبقته. Hub: «يرسل للجميع (قديم)»، الطبقة 1 Physical. Switch: «يرسل للمقصود فقط ويحفظ MAC»، الطبقة 2 Data Link. Router: «يربط شبكات مختلفة ويفهم IP»، الطبقة 3 Network. Access Point: «نقطة وصول Wi-Fi لاسلكية»، الطبقة 2 Data Link. Modem: «يحوّل الإشارة: رقمي وتناظري»، الطبقة 1 Physical.",
            },
            {
              id: "m39-l07-p01-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " السويتش لا يعرف مكان الجهاز في البداية. عندها يرسل إلى كل المنافذ ما عدا منفذ الدخول." }],
            },
            {
              id: "m39-l07-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "سويتش بلا VLAN فيه 24 منفذًا، وكل منفذ عليه حاسوب. كم مجال تصادم؟", answer: "24",
                feedback: { explanation: "كل منفذ في السويتش مجال تصادم مستقل. لكن مجال البث واحد." } },
              reviewPageId: "791381s-m12-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m39-l07-p02", title: "بروتوكولا TCP و UDP", order: 2, revision: true, source: src(30),
          blocks: [
            {
              id: "m39-l07-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "السؤال الذي يميّزهما:", style: "strong" }, { text: " هل نحتاج التأكد من وصول كل جزء، أم السرعة أهم؟" }],
            },
            {
              id: "m39-l07-p02-tb1", origin: "teacher-enrichment", type: "table", caption: "مقارنة TCP و UDP", headers: ["وجه المقارنة","TCP","UDP"],
              columnDirs: ["rtl","rtl","rtl"],
              rows: [
                ["فتح اتصال","نعم، مصافحة ثلاثية","لا"],
                ["تأكيد الوصول","نعم، ويعيد الإرسال","لا"],
                ["ترتيب الأجزاء","نعم","لا"],
                ["السرعة","أبطأ، رأس أكبر","أسرع، رأس أصغر"],
                ["أمثلة","HTTP و HTTPS و FTP و SMTP و SSH","DHCP و TFTP وبث الصوت المباشر"],
              ],
            },
            {
              id: "m39-l07-p02-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m13/tcp-vs-udp", title: "رسم: TCP يؤكّد و UDP يرسل فقط",
              alt: "رسم متحرّك من قسمين، في كل منهما «المرسِل» على اليسار و«المستقبِل» على اليمين. TCP «موثوق: يتأكّد من الوصول»: تذهب البيانات إلى المستقبِل، ثم يعود «تأكيد الوصول ACK» إلى المرسِل. «مناسب: الويب، البريد، الملفات». UDP «سريع: بلا تأكيد»: ثلاث رسائل متتابعة تذهب إلى المستقبِل ولا يعود شيء. «مناسب: بث مباشر، ألعاب».",
            },
            {
              id: "m39-l07-p02-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " DNS يستعمل الاثنين: UDP للسؤال العادي، و TCP للجواب الكبير." }],
            },
            {
              id: "m39-l07-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "لماذا تستعمل المكالمة الصوتية UDP؟", options: [{ id: "a", text: "لأنه يعيد إرسال كل جزء ضاع" }, { id: "b", text: "لأن التأخير يضرّ المكالمة أكثر من ضياع جزء صغير", correct: true }, { id: "c", text: "لأنه مشفّر" }, { id: "d", text: "لأنه يحتاج مصافحة" }],
                feedback: { explanation: "إعادة إرسال صوت قديم لا تفيد. لذلك السرعة أهم." } },
              reviewPageId: "791381s-m09-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m39-l07-p03", title: "العنوانان IPv4 و IPv6", order: 3, revision: true, source: src(11),
          blocks: [
            {
              id: "m39-l07-p03-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "السؤال الذي يميّزهما:", style: "strong" }, { text: " كم بتًّا طول العنوان، وكيف نكتبه؟" }],
            },
            {
              id: "m39-l07-p03-tb1", origin: "teacher-enrichment", type: "table", caption: "مقارنة IPv4 و IPv6", headers: ["وجه المقارنة","IPv4","IPv6"],
              columnDirs: ["rtl","rtl","rtl"],
              rows: [
                ["الطول","32 بت","128 بت"],
                ["الأقسام","4 أقسام","8 أقسام"],
                ["نوع الأعداد","عشري، من 0 إلى 255","Hex، أربعة رموز"],
                ["الفاصل","نقطة","نقطتان رأسيتان"],
                ["الاختصار","لا يوجد","نعم، مع \u2066::\u2069 مرة واحدة"],
                ["البث Broadcast","موجود","غير موجود، ويستعمل Multicast"],
                ["عنوان الجهاز نفسه","127.0.0.1","::1"],
              ],
            },
            {
              id: "m39-l07-p03-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m07/ipv4-vs-ipv6", title: "مخطط: مقارنة IPv4 و IPv6",
              alt: "مخطط من قسمين. IPv4: المثال 192.168.1.5 في أربعة مربعات: 192 و 168 و 1 و 5، وتحتها «4 مقاطع من الأرقام فقط، طولها 32 بت». IPv6: المثال 2001:db8::1 في ثمانية مربعات: 2001 ثم 0db8 ثم خمسة أصفار ثم 1، وتحتها «8 مجموعات من أرقام وحروف، طولها 128 بت».",
            },
            {
              id: "m39-l07-p03-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "عنوان يبدأ بـ fe80:", style: "strong" }, { text: " عنوان محلي (Link-local). يصنعه الجهاز وحده، ويعمل داخل شبكته فقط، ولا يخرج عبر الراوتر. نراه في مخرج " }, { text: "ipconfig /all", style: "code" }, { text: "." }],
            },
            {
              id: "m39-l07-p03-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " لا نكتب " }, { text: "::", style: "code" }, { text: " مرتين في عنوان واحد، لأننا لن نعرف كم قسم أصفار في كل مكان." }],
            },
            {
              id: "m39-l07-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي عنوان مكتوب بشكل صحيح؟", options: [{ id: "a", text: "2001:db8::1::5" }, { id: "b", text: "2001:db8:1" }, { id: "c", text: "2001:db8::15", correct: true }, { id: "d", text: "2001:dg8::1" }],
                feedback: { explanation: "العنوان 2001:db8::1::5 فيه \u2066::\u2069 مرتين، والعنوان 2001:db8:1 فيه 3 أقسام فقط، والعنوان 2001:dg8::1 فيه الحرف g وهو ليس رمز Hex." } },
              reviewPageId: "791381s-m21-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m39-l07-p04", title: "عنوان عام وخاص، ثابت ومتغيّر", order: 4, revision: true, source: src(13, 14),
          blocks: [
            {
              id: "m39-l07-p04-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "هذان تقسيمان مختلفان. الأول: " }, { text: "أين", style: "strong" }, { text: " يُستعمل العنوان؟ والثاني: " }, { text: "كيف", style: "strong" }, { text: " حصل عليه الجهاز؟" }],
            },
            {
              id: "m39-l07-p04-tb1", origin: "teacher-enrichment", type: "table", caption: "خاص وعام", headers: ["وجه المقارنة","خاص (Private)","عام (Public)"],
              columnDirs: ["rtl","rtl","rtl"],
              rows: [
                ["أين؟","داخل الشبكة المحلية","على الإنترنت"],
                ["فريد في العالم؟","لا، يتكرّر في كل بيت","نعم"],
                ["من يعطيه؟","الراوتر أو مدير الشبكة","شركة الإنترنت"],
                ["للخروج إلى الإنترنت","يحتاج NAT","مباشرة"],
              ],
            },
            {
              id: "m39-l07-p04-tb2", origin: "teacher-enrichment", type: "table", caption: "ثابت ومتغيّر", headers: ["وجه المقارنة","ثابت (Static)","متغيّر (Dynamic)"],
              columnDirs: ["rtl","rtl","rtl"],
              rows: [
                ["كيف؟","نكتبه بأيدينا","من خادم DHCP"],
                ["يتغيّر؟","لا","قد يتغيّر بعد انتهاء المدة"],
                ["لمن؟","خادم، طابعة، راوتر","حاسوب، هاتف"],
                ["المشكلة المحتملة","خطأ في الكتابة أو عنوان مكرّر","لا عنوان إذا توقّف الخادم"],
              ],
            },
            {
              id: "m39-l07-p04-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m07/private-public", title: "رسم: العناوين الخاصة داخل الشبكة والراوتر مخرجها",
              alt: "رسم متحرّك: على اليسار إطار «شبكة محلية — خاصة» فيه ثلاثة أجهزة بعناوين 192.168.1.5 و 192.168.1.6 و 192.168.1.20، وكلها متصلة بـ«راوتر» في الوسط. تحت الراوتر 203.0.113.7 «عنوانه العام». على اليمين «الإنترنت» وفيه «سيرفر» عنوانه 8.8.8.8 «عنوان عام». حزمة تخرج من الجهاز 192.168.1.5 وتمرّ عبر الراوتر إلى السيرفر.",
            },
            {
              id: "m39-l07-p04-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " «خاص» لا يعني «ثابت». طابعة البيت قد يكون عنوانها خاصًا وثابتًا، وهاتفك خاصًا ومتغيّرًا." }],
            },
            {
              id: "m39-l07-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "classify", prompt: "صنّف العناوين: خاص أم عام؟", groups: [{"id":"g1","text":"خاص"},{"id":"g2","text":"عام"}],
                items: [{"id":"i1","text":"192.169.1.1"},{"id":"i2","text":"192.168.0.7"},{"id":"i3","text":"172.16.9.9"},{"id":"i4","text":"10.200.1.1"},{"id":"i5","text":"8.8.4.4"},{"id":"i6","text":"172.32.0.1"}],
                assign: {"i1":"g2","i2":"g1","i3":"g1","i4":"g1","i5":"g2","i6":"g2"},
                feedback: { explanation: "الخاص: 10، ومن 172.16 حتى 172.31، و 192.168. كل عنوان آخر هنا عام." } },
              reviewPageId: "791381s-m03-l01-p05",
            },
          ],
        },
        {
          id: "791381s-m39-l07-p05", title: "منفذ Access ومنفذ Trunk", order: 5, revision: true, source: src(50),
          blocks: [
            {
              id: "m39-l07-p05-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "السؤال الذي يميّزهما:", style: "strong" }, { text: " كم VLAN تمرّ في الكابل؟" }],
            },
            {
              id: "m39-l07-p05-tb1", origin: "teacher-enrichment", type: "table", caption: "مقارنة Access و Trunk", headers: ["وجه المقارنة","Access","Trunk"],
              columnDirs: ["rtl","rtl","rtl"],
              rows: [
                ["عدد شبكات VLAN","واحدة","عدة شبكات"],
                ["ماذا نوصل؟","حاسوب، طابعة","سويتش، أو راوتر لـ Router on a Stick"],
                ["الـ Tag","لا يوجد","موجود، ما عدا Native"],
                ["الأمر الأول","switchport mode access","switchport mode trunk"],
                ["الأمر الثاني","switchport access vlan 10","switchport trunk allowed vlan 10,20"],
                ["الفحص","show vlan brief","show interfaces trunk"],
              ],
            },
            {
              id: "m39-l07-p05-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m03/vlan-access-trunk-terms", title: "رسم: Access مقابل Trunk",
              alt: "رسم متحرّك: SW1 و SW2 بينهما كابل واحد سميك مكتوب عليه «Trunk: كابل واحد» و«VLAN 10 + VLAN 20». تحت كل سويتش وصلتان: وصلة متصلة إلى جهاز في VLAN 10، ووصلة خضراء متقطّعة إلى جهاز في VLAN 20. حزمة من VLAN 10 تعبر الـ Trunk إلى جهاز VLAN 10، وحزمة من VLAN 20 تعبره إلى جهاز VLAN 20. في الأسفل «كل وصلة إلى جهاز هي Access: لها VLAN واحدة» و«Access = جهاز في VLAN واحدة · Trunk = عدة VLAN بين السويتشات».",
            },
            {
              id: "m39-l07-p05-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " منفذ Trunk العامل لا يظهر في " }, { text: "show vlan brief", style: "code" }, { text: ". هذا طبيعي، نبحث عنه في " }, { text: "show interfaces trunk", style: "code" }, { text: "." }],
            },
            {
              id: "m39-l07-p05-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "classify", prompt: "ما نوع المنفذ المناسب لكل وصلة؟", groups: [{"id":"g1","text":"Access"},{"id":"g2","text":"Trunk"}],
                items: [{"id":"i1","text":"سويتش إلى راوتر واحد لكل شبكات VLAN"},{"id":"i2","text":"حاسوب إلى سويتش"},{"id":"i3","text":"طابعة إلى سويتش"},{"id":"i4","text":"سويتش إلى سويتش وفيهما VLAN 10 و 20"}],
                assign: {"i1":"g2","i2":"g1","i3":"g1","i4":"g2"},
                feedback: { explanation: "كابل يحمل شبكة واحدة = Access. كابل يحمل عدة شبكات = Trunk." } },
              reviewPageId: "791381s-m19-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m39-l07-p06", title: "شبكة VLAN عادية وشبكة Native", order: 6, revision: true, source: src(48, 49),
          blocks: [
            {
              id: "m39-l07-p06-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "السؤال الذي يميّزهما:", style: "strong" }, { text: " ماذا يحدث للإطار عندما يمرّ على Trunk؟" }],
            },
            {
              id: "m39-l07-p06-tb1", origin: "teacher-enrichment", type: "table", caption: "مقارنة VLAN عادية و Native VLAN", headers: ["وجه المقارنة","VLAN عادية","Native VLAN"],
              columnDirs: ["rtl","rtl","rtl"],
              rows: [
                ["على Trunk","يحمل Tag برقمها","يمرّ بلا Tag"],
                ["كم واحدة على Trunk؟","عدة شبكات","واحدة فقط"],
                ["الرقم من البداية","نختاره نحن","1"],
                ["نصيحة أمان","—","نغيّرها إلى رقم لا يستعمله أحد، مثل 99"],
                ["الأمر","vlan 10","switchport trunk native vlan 99"],
              ],
            },
            {
              id: "m39-l07-p06-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m03/tagged-untagged-native", title: "رسم: Tagged و Untagged و Native",
              alt: "رسم متحرّك عنوانه «ثلاث حالات: Tagged و Native و Untagged». بين SW1 و SW2 وصلة «Trunk بين السويتشين» من المنفذ F0/24 في SW1، تعبرها ثلاث حزم: VLAN 10 وعليها Tag 10، و VLAN 20 وعليها Tag 20، و VLAN 99 «بلا Tag». تحت SW1 حاسوب PC على المنفذ F0/1. ومكتوب: «Tagged: حزم VLAN 10 و 20 تحمل Tag»، «Native: VLAN 99 تعبر Trunk بلا Tag»، «Untagged: منفذ Access للجهاز بلا Tag».",
            },
            {
              id: "m39-l07-p06-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " إذا كانت Native 99 على طرف و 1 على الطرف الآخر، تختلط الشبكتان ويظهر تحذير." }],
            },
            {
              id: "m39-l07-p06-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "وصل إطار بلا Tag على منفذ Trunk، و Native هي 99. لأي VLAN ينتمي؟", options: [{ id: "a", text: "VLAN 99", correct: true }, { id: "b", text: "VLAN 1" }, { id: "c", text: "VLAN 10" }, { id: "d", text: "يُحذف" }],
                feedback: { explanation: "كل إطار بلا Tag على Trunk ينتمي إلى الـ Native VLAN، وهي هنا 99." } },
              reviewPageId: "791381s-m17-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m39-l07-p07", title: "بروتوكولا OSPF و EIGRP", order: 7, revision: true, source: src(84, 89),
          blocks: [
            {
              id: "m39-l07-p07-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "السؤال الذي يميّزهما:", style: "strong" }, { text: " هل يحفظ الراوتر خريطة كاملة، أم يتعلّم من جيرانه؟" }],
            },
            {
              id: "m39-l07-p07-tb1", origin: "teacher-enrichment", type: "table", caption: "مقارنة OSPF و EIGRP", headers: ["وجه المقارنة","OSPF","EIGRP"],
              columnDirs: ["rtl","rtl","rtl"],
              rows: [
                ["النوع","Link-State","Distance Vector متطوّر (ويسمّى أيضًا Hybrid)"],
                ["المصدر","معيار مفتوح لكل الشركات","من Cisco"],
                ["المقياس","Cost حسب السرعة","السرعة (Bandwidth) والتأخير (Delay)"],
                ["قيمة AD","110","90"],
                ["الرمز في الجدول","O","D"],
                ["الرقم بعد الاسم","رقم عملية محلي، قد يختلف","رقم AS، يجب أن يتساوى"],
                ["نهاية سطر network","area 0","بلا area"],
                ["فحص الجيران","show ip ospf neighbor","show ip eigrp neighbors"],
              ],
            },
            {
              id: "m39-l07-p07-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m27/admin-distance", title: "مخطط: Metric مقابل AD",
              alt: "مخطط عنوانه «سؤالان مختلفان، وفي الحالتين الأصغر أفضل». السؤال الأول، Metric: «أي طريق أفضل داخل البروتوكول؟»، وتحته EIGRP Metric = Bandwidth + Delay و OSPF Metric = Bandwidth. السؤال الثاني، AD: «أي مصدر نصدّق للشبكة نفسها؟»، وتحته Connected 0 «يفوز أولًا»، ثم Static 1، ثم EIGRP 90، ثم OSPF 110، ثم RIP 120 «الأخير».",
            },
            {
              id: "m39-l07-p07-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " كتابك يذكر EIGRP مثالًا على التحديثات الدورية. في الواقع RIP يرسل دوريًا، و EIGRP يرسل عند التغيير فقط." }],
            },
            {
              id: "m39-l07-p07-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "راوتران يستعملان router ospf 1 و router ospf 5. هل يمكن أن يتعارفا؟", options: [{ id: "a", text: "نعم، إذا كانت المنطقة area نفسها على الكابل بينهما", correct: true }, { id: "b", text: "لا، يجب أن يتساوى الرقم" }, { id: "c", text: "نعم، بشرط أن يستعملا EIGRP أيضًا" }, { id: "d", text: "لا، OSPF يعمل على راوتر واحد" }],
                feedback: { explanation: "رقم عملية OSPF محلي. أما في EIGRP فيجب أن يتساوى رقم AS." } },
              reviewPageId: "791381s-m29-l01-p04",
            },
          ],
        },
        {
          id: "791381s-m39-l07-p08", title: "قائمتا Standard و Extended", order: 8, revision: true, source: src(90, 93),
          blocks: [
            {
              id: "m39-l07-p08-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "السؤال الذي يميّزهما:", style: "strong" }, { text: " هل نمنع " }, { text: "من", style: "strong" }, { text: " فقط، أم نمنع أيضًا " }, { text: "إلى أين", style: "strong" }, { text: " و" }, { text: "ماذا", style: "strong" }, { text: "؟" }],
            },
            {
              id: "m39-l07-p08-tb1", origin: "teacher-enrichment", type: "table", caption: "مقارنة Standard ACL و Extended ACL", headers: ["وجه المقارنة","Standard","Extended"],
              columnDirs: ["rtl","rtl","rtl"],
              rows: [
                ["الأرقام","1–99","100–199"],
                ["يفحص","المصدر فقط","المصدر والهدف والبروتوكول والمنفذ"],
                ["أين نضعه؟","قرب الهدف","قرب المصدر"],
                ["السماح بالباقي","permit any","permit ip any any"],
                ["مثال","access-list 10 deny host 192.168.1.5","access-list 100 deny tcp any any eq 23"],
              ],
            },
            {
              id: "m39-l07-p08-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m06/acl-gate", title: "رسم متحرّك: بوابة permit و deny",
              alt: "رسم متحرّك عنوانه «ACL: بوابة على واجهة الراوتر». على اليسار جهازان، وفي الوسط بوابة ACL ملاصقة للراوتر Router، وعلى اليمين «الوجهة». حزمة «الجهاز الأول» خضراء وعليها «Permit ✓»: تعبر البوابة والراوتر وتصل إلى الوجهة. حزمة «الجهاز الثاني» حمراء على خط متقطّع وعليها «Deny ✕»: تتوقّف عند البوابة. في الأسفل بطاقتان. Standard: «قريبة من الوجهة»، «تفحص المصدر فقط». Extended: «قريبة من المصدر»، «تفحص المصدر والوجهة والبروتوكول والمنفذ».",
            },
            {
              id: "m39-l07-p08-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " إذا وضعنا Standard قرب المصدر، نمنع الجهاز من كل الشبكات، لا من الهدف وحده." }],
            },
            {
              id: "m39-l07-p08-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "نريد منع شبكة الطلاب من الويب فقط، ويبقى ping مسموحًا. ماذا نستعمل؟", options: [{ id: "a", text: "Standard ACL" }, { id: "b", text: "Port Security" }, { id: "c", text: "VTP" }, { id: "d", text: "Extended ACL", correct: true }],
                feedback: { explanation: "فحص المنفذ 80 أو 443 ممكن فقط في Extended." } },
              reviewPageId: "791381s-m30-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m39-l07-p09", title: "التحويل NAT والتحويل PAT", order: 9, revision: true, source: src(109),
          blocks: [
            {
              id: "m39-l07-p09-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "السؤال الذي يميّزهما:", style: "strong" }, { text: " كم جهازًا يستعمل العنوان العام الواحد؟" }],
            },
            {
              id: "m39-l07-p09-tb1", origin: "teacher-enrichment", type: "table", caption: "مقارنة Static NAT و PAT", headers: ["وجه المقارنة","Static NAT","PAT"],
              columnDirs: ["rtl","rtl","rtl"],
              rows: [
                ["العلاقة","عنوان خاص واحد مع عنوان عام واحد","أجهزة كثيرة مع عنوان عام واحد"],
                ["يميّز بينها","العنوان","رقم المنفذ"],
                ["الاستعمال","خادم نريد الوصول إليه من الإنترنت","خروج أجهزة البيت أو المدرسة"],
                ["كلمة مهمة في الأمر","static","overload"],
                ["اتصال يبدأ من الخارج","ممكن","غير ممكن إلا إذا فتحنا منفذًا"],
              ],
            },
            {
              id: "m39-l07-p09-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m28/nat-pat-apipa", title: "مخطط: NAT و PAT و APIPA",
              alt: "مخطط من ثلاثة صفوف. تحت العنوان «تحويل العنوان للخروج إلى الإنترنت» صفان. NAT «العنوان الخاص يصبح عامًّا»: من «عنوان خاص» إلى «الراوتر» ثم إلى «عنوان عام». PAT «عنوان عام واحد لعدة أجهزة (Ports)»: من «عدة أجهزة» إلى «الراوتر» ثم إلى «عنوان واحد + منفذ». وتحت خط فاصل متقطّع «ليس تحويلًا: علامة على مشكلة» الصف الثالث. APIPA «الجهاز يعطي نفسه عنوانًا»: من «فشل DHCP» إلى «الجهاز» ثم إلى 169.254.x.x.",
            },
            {
              id: "m39-l07-p09-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " APIPA ليس تحويلًا. هو عنوان مؤقت يبدأ بـ 169.254 عندما لا يجيب خادم DHCP." }],
            },
            {
              id: "m39-l07-p09-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "في مدرسة 200 حاسوب وعنوان عام واحد. ماذا يستعمل الراوتر؟", options: [{ id: "a", text: "PAT", correct: true }, { id: "b", text: "Static NAT" }, { id: "c", text: "APIPA" }, { id: "d", text: "DNS" }],
                feedback: { explanation: "PAT يميّز الأجهزة بأرقام المنافذ، فتشترك في عنوان عام واحد." } },
              reviewPageId: "791381s-m36-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m39-l07-p10", title: "الدخول عن بُعد: SSH و Telnet", order: 10, revision: true, source: src(32),
          blocks: [
            {
              id: "m39-l07-p10-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "السؤال الذي يميّزهما:", style: "strong" }, { text: " إذا تجسّس أحد على الكابل، ماذا يرى؟" }],
            },
            {
              id: "m39-l07-p10-tb1", origin: "teacher-enrichment", type: "table", caption: "مقارنة SSH و Telnet", headers: ["وجه المقارنة","Telnet","SSH"],
              columnDirs: ["rtl","rtl","rtl"],
              rows: [
                ["المنفذ","23","22"],
                ["التشفير","لا، كلمة المرور مكشوفة","نعم"],
                ["نوع النقل","TCP","TCP"],
                ["يحتاج على الجهاز","كلمة مرور على VTY و login","اسم للجهاز واسم مجال (Domain)، ومفتاح RSA، واسم مستخدم، و login local"],
                ["السماح على VTY","transport input telnet","transport input ssh"],
                ["الاستعمال","للتدريب فقط","في كل شبكة حقيقية"],
              ],
            },
            {
              id: "m39-l07-p10-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m14/ssh-vs-telnet", title: "رسم: SSH مشفّر و Telnet مكشوف",
              alt: "رسم متحرّك من قسمين، في كل منهما حزمة تسير من «المدير» على اليسار إلى «الجهاز» على اليمين. SSH «قناة مشفّرة»: الحزمة داخل قناة مغلقة، و«من يتنصّت على الخط يرى» رموزًا غير مفهومة: x7#Q!9vK2@. Telnet «نص صريح مكشوف»: الحزمة على خط متقطّع مكشوف، و«من يتنصّت على الخط يرى» كلمة المرور نفسها: password: 1234.",
            },
            {
              id: "m39-l07-p10-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " " }, { text: "service password-encryption", style: "code" }, { text: " لا يحمي Telnet. الكلمة تمرّ في الكابل مكشوفة." }],
            },
            {
              id: "m39-l07-p10-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ما المنفذ والبروتوكول الآمن للدخول عن بُعد إلى راوتر؟", options: [{ id: "a", text: "Telnet على 23" }, { id: "b", text: "HTTP على 80" }, { id: "c", text: "FTP على 21" }, { id: "d", text: "SSH على 22", correct: true }],
                feedback: { explanation: "SSH يشفّر الاتصال كله ويعمل على المنفذ 22." } },
              reviewPageId: "791381s-m35-l01-p06",
            },
          ],
        },
        {
          id: "791381s-m39-l07-p11", title: "حماية Wi-Fi: من WEP إلى WPA3", order: 11, revision: true, source: src(62),
          blocks: [
            {
              id: "m39-l07-p11-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "السؤال الذي يميّزها:", style: "strong" }, { text: " هل ما زال كسر الحماية سهلًا؟" }],
            },
            {
              id: "m39-l07-p11-tb1", origin: "teacher-enrichment", type: "table", caption: "مقارنة حماية Wi-Fi", headers: ["وجه المقارنة","السنة","التشفير","هل نستعمله؟"],
              columnDirs: ["rtl","rtl","rtl","rtl"],
              rows: [
                ["WEP","1997","RC4، مفتاح ثابت","لا، يُكسر خلال دقائق"],
                ["WPA","2003","TKIP، حلّ مؤقت","لا"],
                ["WPA2","2004","AES","نعم، مع كلمة مرور قوية"],
                ["WPA3","2018","AES مع تبادل مفاتيح أقوى (SAE)","نعم، الأفضل"],
              ],
            },
            {
              id: "m39-l07-p11-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m20/wifi-protection-technologies", title: "مخطط: أجيال حماية Wi-Fi",
              alt: "مخطط يعرض تقنيات حماية الشبكة اللاسلكية من الأقدم والأضعف إلى الأحدث والأقوى.",
            },
            {
              id: "m39-l07-p11-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " كلمة مرور ضعيفة تضعف WPA2 كثيرًا. استعمل 12 رمزًا أو أكثر." }],
            },
            {
              id: "m39-l07-p11-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "ordering", prompt: "رتّب من الأضعف إلى الأقوى:", items: [{"id":"i1","text":"WPA"},{"id":"i2","text":"WEP"},{"id":"i3","text":"WPA3"},{"id":"i4","text":"WPA2"}], order: ["i2","i1","i4","i3"],
                feedback: { explanation: "كل جيل جاء ليصلح ضعف الجيل الذي قبله." } },
              reviewPageId: "791381s-m20-l01-p05",
            },
          ],
        },
        {
          id: "791381s-m39-l07-p12", title: "خدمتا DHCP و DNS", order: 12, revision: true, source: src(32),
          blocks: [
            {
              id: "m39-l07-p12-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "السؤال الذي يميّزهما:", style: "strong" }, { text: " عنوان من نحتاج، عنوان جهازي أم عنوان الموقع؟" }],
            },
            {
              id: "m39-l07-p12-tb1", origin: "teacher-enrichment", type: "table", caption: "مقارنة DHCP و DNS", headers: ["وجه المقارنة","DHCP","DNS"],
              columnDirs: ["rtl","rtl","rtl"],
              rows: [
                ["ماذا يعطي؟","عنوانًا وقناعًا وبوابة لجهازي","عنوان IP لاسم الموقع"],
                ["متى؟","عند وصل الجهاز بالشبكة","عند كتابة اسم موقع"],
                ["المنفذ","67 و 68","53"],
                ["نوع النقل","UDP","UDP غالبًا، و TCP أحيانًا"],
                ["إذا توقّف","عنوان يبدأ بـ 169.254","الموقع يفتح بعنوانه الرقمي فقط"],
                ["أمر الفحص","ipconfig /renew","nslookup"],
              ],
            },
            {
              id: "m39-l07-p12-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m14/dns-http-dhcp", title: "رسم: وظيفة DNS و HTTP و DHCP",
              alt: "رسم متحرّك لثلاث خطوات مرقّمة تُقرأ من اليمين إلى اليسار وبينها أسهم. 1 DHCP: «يمنح الجهاز عنوان IP تلقائيًّا». 2 DNS: «يحوّل الاسم google.com إلى عنوان IP». 3 HTTP: «يجلب صفحة الويب من الخادم».",
            },
            {
              id: "m39-l07-p12-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " خادم DHCP هو الذي يخبر الجهاز بعنوان خادم DNS. لذلك خطأ في إعداد DHCP قد يظهر كمشكلة DNS." }],
            },
            {
              id: "m39-l07-p12-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "حاسوب عنوانه 169.254.10.3 ولا يصل إلى شيء. أي خدمة نفحص أولًا؟", options: [{ id: "a", text: "DNS" }, { id: "b", text: "DHCP", correct: true }, { id: "c", text: "HTTP" }, { id: "d", text: "SMTP" }],
                feedback: { explanation: "العنوان الذي يبدأ بـ 169.254 يعني أن الجهاز لم يحصل على جواب من خادم DHCP." } },
              reviewPageId: "791381s-m22-l01-p04",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m39-l08", title: "بطاقات مرجعية سريعة", order: 8,
      pages: [
        {
          id: "791381s-m39-l08-p01", title: "بطاقة: طبقات OSI السبع", order: 1, revision: true, source: src(28, 29),
          blocks: [
            {
              id: "m39-l08-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "اقرأ الجدول من الأعلى إلى الأسفل عندما " }, { text: "نرسل", style: "strong" }, { text: "، ومن الأسفل إلى الأعلى عندما " }, { text: "نستقبل", style: "strong" }, { text: "." }],
            },
            {
              id: "m39-l08-p01-tb1", origin: "teacher-enrichment", type: "table", caption: "الطبقات السبع", headers: ["الطبقة","الوظيفة بكلمتين","وحدة البيانات","مثال"],
              columnDirs: ["ltr","rtl","rtl","rtl"],
              rows: [
                ["7 Application","خدمة المستخدم","Data","HTTP و DNS"],
                ["6 Presentation","الشكل والتشفير","Data","JPEG وضغط البيانات"],
                ["5 Session","فتح الجلسة وإغلاقها","Data","جلسة دخول"],
                ["4 Transport","النقل والمنافذ","Segment","TCP و UDP"],
                ["3 Network","العنوان والطريق","Packet","عنوان IP وراوتر"],
                ["2 Data Link","الجهاز التالي","Frame","عنوان MAC وسويتش"],
                ["1 Physical","الإشارات","Bits","كابل و Hub"],
              ],
            },
            {
              id: "m39-l08-p01-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m13/osi-seven-layers", title: "مخطط: طبقات OSI السبع",
              alt: "رسم متحرّك لسبعة صفوف من الأعلى إلى الأسفل: 7 التطبيق Application، و 6 العرض Presentation، و 5 الجلسة Session، و 4 النقل Transport «TCP/UDP»، و 3 الشبكة Network «IP»، و 2 ربط البيانات Data Link «MAC»، و 1 الفيزيائية Physical «Cable». على اليمين سهم ينزل: «إرسال من 7 إلى 1». على اليسار سهم أخضر متقطّع يصعد: «استقبال من 1 إلى 7».",
            },
            {
              id: "m39-l08-p01-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "للحفظ:", style: "strong" }, { text: " احفظ أرقام الأجهزة أولًا: كابل 1، سويتش 2، راوتر 3. ثم TCP في 4. للثلاث العليا فكّر من فوق: 7 البرنامج الذي تستعمله، 6 شكل البيانات وتشفيرها، 5 فتح الجلسة وإغلاقها." }],
            },
            {
              id: "m39-l08-p01-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "ولترتيب الأسماء من 7 إلى 1 احفظ الحروف الأولى: " }, { text: "A P S T N D P", style: "code" }, { text: ". الحرف P يأتي مرتين: الأول Presentation في 6، والأخير Physical في 1." }],
            },
            {
              id: "m39-l08-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "matching", prompt: "صِل كل شيء برقم طبقته:",
                left: [{"id":"l1","text":"Router"},{"id":"l2","text":"Switch"},{"id":"l3","text":"TCP"},{"id":"l4","text":"كابل"}],
                right: [{"id":"r1","text":"الطبقة 2"},{"id":"r2","text":"الطبقة 3"},{"id":"r3","text":"الطبقة 1"},{"id":"r4","text":"الطبقة 4"}],
                pairs: {"l1":"r2","l2":"r1","l3":"r4","l4":"r3"},
                feedback: { explanation: "الكابل ينقل الإشارات (1)، والسويتش يستعمل MAC (2)، والراوتر يستعمل IP (3)، و TCP للنقل (4)." } },
              reviewPageId: "791381s-m32-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m39-l08-p02", title: "بطاقة: المنافذ المشهورة", order: 2, revision: true, source: src(64),
          blocks: [
            {
              id: "m39-l08-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "هذه المنافذ تكفي لمعظم أسئلة الامتحان. احفظها أزواجًا." }],
            },
            {
              id: "m39-l08-p02-tb1", origin: "teacher-enrichment", type: "table", caption: "المنافذ", headers: ["الخدمة","المنفذ","النقل","للحفظ"],
              columnDirs: ["rtl","ltr","rtl","rtl"],
              rows: [
                ["FTP","20 و 21","TCP","ملفات: 20 بيانات و 21 أوامر"],
                ["SSH","22","TCP","دخول آمن"],
                ["Telnet","23","TCP","دخول غير آمن"],
                ["SMTP","25","TCP","إرسال البريد"],
                ["DNS","53","UDP و TCP","أسماء المواقع"],
                ["DHCP","67 و 68","UDP","خادم 67 وعميل 68"],
                ["TFTP","69","UDP","ملفات بسيطة"],
                ["HTTP","80","TCP","ويب"],
                ["POP3","110","TCP","استلام البريد"],
                ["IMAP","143","TCP","استلام البريد ويبقى على الخادم"],
                ["HTTPS","443","TCP","ويب مشفّر"],
              ],
            },
            {
              id: "m39-l08-p02-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " " }, { text: "ping", style: "code" }, { text: " ليس له منفذ، لأنه يستعمل ICMP في الطبقة 3 ولا يستعمل TCP أو UDP." }],
            },
            {
              id: "m39-l08-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "matching", prompt: "صِل كل خدمة بمنفذها:",
                left: [{"id":"l1","text":"SSH"},{"id":"l2","text":"DNS"},{"id":"l3","text":"HTTP"},{"id":"l4","text":"HTTPS"}],
                right: [{"id":"r1","text":"53"},{"id":"r2","text":"22"},{"id":"r3","text":"443"},{"id":"r4","text":"80"}],
                pairs: {"l1":"r2","l2":"r1","l3":"r4","l4":"r3"},
                feedback: { explanation: "22 دخول آمن، و 53 أسماء، و 80 ويب، و 443 ويب مشفّر." } },
              reviewPageId: "791381s-m21-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m39-l08-p03", title: "بطاقة: الأقنعة Subnet Masks", order: 3, revision: true, source: src(15, 17),
          blocks: [
            {
              id: "m39-l08-p03-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "القفزة = 256 ناقص القسم الذي ليس 255 ولا 0 في القناع. من \u2066/25\u2069 حتى \u2066/30\u2069 هو القسم الأخير. كل شبكة تبدأ بعد قفزة." }],
            },
            {
              id: "m39-l08-p03-tb1", origin: "teacher-enrichment", type: "table", caption: "الأقنعة من \u2066/24\u2069 حتى \u2066/30\u2069", headers: ["CIDR","القناع","بتات الجهاز","عدد الأجهزة","القفزة"],
              columnDirs: ["ltr","ltr","ltr","ltr","ltr"],
              rows: [
                ["/24","255.255.255.0","8","254","256"],
                ["/25","255.255.255.128","7","126","128"],
                ["/26","255.255.255.192","6","62","64"],
                ["/27","255.255.255.224","5","30","32"],
                ["/28","255.255.255.240","4","14","16"],
                ["/29","255.255.255.248","3","6","8"],
                ["/30","255.255.255.252","2","2","4"],
              ],
            },
            {
              id: "m39-l08-p03-tb2", origin: "teacher-enrichment", type: "table", caption: "الأقنعة الطبيعية للفئات", headers: ["الفئة","القناع","CIDR","عدد الأجهزة"],
              columnDirs: ["ltr","ltr","ltr","ltr"],
              rows: [
                ["A","255.0.0.0","/8","16,777,214"],
                ["B","255.255.0.0","/16","65,534"],
                ["C","255.255.255.0","/24","254"],
              ],
            },
            {
              id: "m39-l08-p03-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "مثال محلول:", style: "strong" }, { text: " 192.168.1.100/27. القفزة 32، والشبكات تبدأ بـ 0 ثم 32 ثم 64 ثم 96 ثم 128. الرقم 100 يقع بعد 96، إذن الشبكة 192.168.1.96، والبث 192.168.1.127، والأجهزة من 97 إلى 126." }],
            },
            {
              id: "m39-l08-p03-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " عدد " }, { text: "العناوين", style: "strong" }, { text: " في " }, { text: "/27", style: "code" }, { text: " هو 32، وعدد " }, { text: "الأجهزة", style: "strong" }, { text: " 30. لا تنسَ طرح 2." }],
            },
            {
              id: "m39-l08-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "كم جهازًا يمكن أن يكون في شبكة \u2066/28\u2069؟", answer: "14",
                feedback: { explanation: "32 − 28 = 4 بتات للأجهزة. 2 أس 4 = 16، ناقص 2 = 14." } },
              reviewPageId: "791381s-m04-l01-p04",
            },
          ],
        },
        {
          id: "791381s-m39-l08-p04", title: "بطاقة: العناوين الخاصة والمحجوزة", order: 4, revision: true, source: src(13),
          blocks: [
            {
              id: "m39-l08-p04-tb1", origin: "teacher-enrichment", type: "table", caption: "المجالات الخاصة", headers: ["الفئة","من","إلى","CIDR"],
              columnDirs: ["rtl","ltr","ltr","ltr"],
              rows: [
                ["A","10.0.0.0","10.255.255.255","/8"],
                ["B","172.16.0.0","172.31.255.255","/12"],
                ["C","192.168.0.0","192.168.255.255","/16"],
              ],
            },
            {
              id: "m39-l08-p04-tb2", origin: "teacher-enrichment", type: "table", caption: "عناوين لها معنى خاص", headers: ["العنوان","المعنى"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["127.0.0.1","الجهاز نفسه (Localhost أو Loopback)"],
                ["169.254.0.0 /16","APIPA: لم يجب خادم DHCP"],
                ["224.0.0.0 حتى 239.255.255.255","Multicast، لا يُعطى لجهاز"],
                ["255.255.255.255","بث إلى كل أجهزة الشبكة المحلية"],
                ["0.0.0.0","لا يوجد عنوان: الجهاز لم يأخذ عنوانًا بعد"],
                ["0.0.0.0 /0","كل الشبكات (المسار الافتراضي)"],
              ],
            },
            {
              id: "m39-l08-p04-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " مجال B الخاص ينتهي عند 172.31. العنوان 172.32.0.1 عام." }],
            },
            {
              id: "m39-l08-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "classify", prompt: "صنّف كل عنوان:", groups: [{"id":"g1","text":"خاص"},{"id":"g2","text":"APIPA"},{"id":"g3","text":"Loopback"},{"id":"g4","text":"عام"}],
                items: [{"id":"i1","text":"172.30.0.9"},{"id":"i2","text":"9.9.9.9"},{"id":"i3","text":"127.0.0.1"},{"id":"i4","text":"169.254.7.7"},{"id":"i5","text":"172.15.0.1"},{"id":"i6","text":"10.1.2.3"}],
                assign: {"i1":"g1","i2":"g4","i3":"g3","i4":"g2","i5":"g4","i6":"g1"},
                feedback: { explanation: "172.15 قبل بداية المجال الخاص (172.16)، لذلك هو عام." } },
              reviewPageId: "791381s-m03-l01-p05",
            },
          ],
        },
        {
          id: "791381s-m39-l08-p05", title: "بطاقة: الأقنعة العكسية Wildcard", order: 5, revision: true, source: src(85),
          blocks: [
            {
              id: "m39-l08-p05-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "القاعدة:", style: "strong" }, { text: " Wildcard = 255 ناقص كل قسم في القناع. الرقم 0 يعني «يجب أن يتطابق»، و 255 يعني «أي قيمة»." }],
            },
            {
              id: "m39-l08-p05-tb1", origin: "teacher-enrichment", type: "table", caption: "من القناع إلى Wildcard", headers: ["CIDR","القناع","Wildcard"],
              columnDirs: ["ltr","ltr","ltr"],
              rows: [
                ["/8","255.0.0.0","0.255.255.255"],
                ["/16","255.255.0.0","0.0.255.255"],
                ["/24","255.255.255.0","0.0.0.255"],
                ["/25","255.255.255.128","0.0.0.127"],
                ["/26","255.255.255.192","0.0.0.63"],
                ["/27","255.255.255.224","0.0.0.31"],
                ["/28","255.255.255.240","0.0.0.15"],
                ["/29","255.255.255.248","0.0.0.7"],
                ["/30","255.255.255.252","0.0.0.3"],
                ["/32","255.255.255.255","0.0.0.0"],
              ],
            },
            {
              id: "m39-l08-p05-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m28/wildcard-inversion", title: "مخطط: قلب القناع إلى Wildcard",
              alt: "مخطط يحوّل القناع 255.255.255.0 إلى Wildcard 0.0.0.255 خانة خانة: كل خانة = 255 ناقص الخانة المقابلة.",
            },
            {
              id: "m39-l08-p05-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "أين نستعمله؟", style: "strong" }, { text: " في " }, { text: "network", style: "code" }, { text: " مع OSPF و EIGRP، وفي ACL. أما " }, { text: "ip route", style: "code" }, { text: " و " }, { text: "ip address", style: "code" }, { text: " فنكتب فيهما القناع العادي." }],
            },
            {
              id: "m39-l08-p05-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "اختصاران:", style: "strong" }, { text: " " }, { text: "host 192.168.1.5", style: "code" }, { text: " يساوي " }, { text: "192.168.1.5 0.0.0.0", style: "code" }, { text: "، و " }, { text: "any", style: "code" }, { text: " يساوي " }, { text: "0.0.0.0 255.255.255.255", style: "code" }, { text: "." }],
            },
            {
              id: "m39-l08-p05-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما الـ Wildcard للقناع 255.255.255.224؟", answer: "0.0.0.31",
                feedback: { explanation: "255 − 224 = 31، والأقسام الأولى 255 − 255 = 0." } },
              reviewPageId: "791381s-m33-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m39-l08-p06", title: "بطاقة: أوضاع Cisco CLI", order: 6, revision: true, source: src(42),
          blocks: [
            {
              id: "m39-l08-p06-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "القاعدة:", style: "strong" }, { text: " انظر إلى آخر السطر قبل أن تكتب. الأمر الصحيح في الوضع الخطأ يعطي رسالة خطأ." }],
            },
            {
              id: "m39-l08-p06-tb1", origin: "teacher-enrichment", type: "table", caption: "الأوضاع", headers: ["ما نراه","ندخل بالأمر","ماذا نفعل هنا؟"],
              columnDirs: ["ltr","ltr","rtl"],
              rows: [
                ["Switch>","(عند الدخول)","مشاهدة بسيطة"],
                ["Switch#","enable","فحص show وحفظ"],
                ["Switch(config)#","configure terminal","إعدادات عامة: الاسم، VLAN، المسارات"],
                ["Switch(config-if)#","interface f0/1","إعدادات منفذ واحد"],
                ["Switch(config-if-range)#","interface range f0/1 - 10","نفس الإعداد لعدة منافذ"],
                ["Switch(config-vlan)#","vlan 10","اسم الـ VLAN"],
                ["Switch(config-line)#","line console 0","كلمات مرور الدخول"],
                ["Router(config-subif)#","interface g0/0.10","واجهة فرعية لـ VLAN"],
                ["Router(config-router)#","router ospf 1","شبكات بروتوكول التوجيه"],
                ["Router(dhcp-config)#","ip dhcp pool LAN","إعدادات DHCP"],
              ],
            },
            {
              id: "m39-l08-p06-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m03/cli-mode-ladder", title: "مخطط: من enable إلى إعداد VLAN",
              alt: "مخطط عنوانه «الموجّه يتغيّر بعد كل أمر»، من الأعلى إلى الأسفل. أولًا Switch> «وضع المستخدم». نكتب enable فيصبح Switch# «وضع الأوامر المتقدّم». نكتب configure terminal فيصبح Switch(config)# «وضع الإعدادات». وتحته vlan 10 «مثال على أمر إعداد».",
            },
            {
              id: "m39-l08-p06-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "رسائل الخطأ:", style: "strong" }, { text: " " }, { text: "Invalid input detected", style: "code" }, { text: " تعني خطأ إملائيًا أو وضعًا خطأ. " }, { text: "Incomplete command", style: "code" }, { text: " تعني أن الأمر ناقص. " }, { text: "Ambiguous command", style: "code" }, { text: " تعني أن الاختصار قصير جدًا." }],
            },
            {
              id: "m39-l08-p06-t3", origin: "teacher-enrichment", type: "text", spans: [{ text: "مساعدة:", style: "strong" }, { text: " اكتب " }, { text: "?", style: "code" }, { text: " لترى الأوامر الممكنة، واضغط Tab لإكمال الكلمة." }],
            },
            {
              id: "m39-l08-p06-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "كتبنا vlan 10 في \u2066Switch#\u2069 وظهرت رسالة خطأ. ما السبب؟", options: [{ id: "a", text: "رقم الـ VLAN خطأ" }, { id: "b", text: "نحن في الوضع الخطأ، نحتاج configure terminal أولًا", correct: true }, { id: "c", text: "السويتش معطّل" }, { id: "d", text: "يجب كتابة VLAN بحروف كبيرة" }],
                feedback: { explanation: "إنشاء VLAN يتم في وضع الإعدادات العامة \u2066Switch(config)#\u2069." } },
              reviewPageId: "791381s-m15-l01-p02",
            },
            {
              id: "m39-l08-p06-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "كتبنا configure terminal وظهرت الرسالة Invalid input detected. كان السطر يبدأ بـ \u2066Switch>\u2069. ما السبب؟", options: [{ id: "a", text: "الأمر غير موجود" }, { id: "b", text: "نحن في وضع المستخدم، ويجب أن نكتب enable أولًا", correct: true }, { id: "c", text: "كلمة المرور خاطئة" }, { id: "d", text: "يجب أن نكتب exit أولًا" }],
                feedback: { explanation: "الأمر configure terminal يعمل فقط من \u2066Switch#\u2069." } },
              reviewPageId: "791381s-m15-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m39-l08-p07", title: "بطاقة: أوامر التوجيه", order: 7, revision: true, source: src(82, 89),
          blocks: [
            {
              id: "m39-l08-p07-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "أربع طرق حتى يصل R1 إلى الشبكة البعيدة 192.168.2.0/24." }],
            },
            {
              id: "m39-l08-p07-tb1", origin: "teacher-enrichment", type: "table", caption: "أوامر التوجيه على R1", headers: ["الطريقة","الأوامر"],
              columnDirs: ["rtl","ltr"],
              rows: [
                ["Static","ip route 192.168.2.0 255.255.255.0 10.0.0.2"],
                ["Default","ip route 0.0.0.0 0.0.0.0 10.0.0.2"],
                ["OSPF","router ospf 1"],
                ["","network 192.168.1.0 0.0.0.255 area 0"],
                ["","network 10.0.0.0 0.0.0.3 area 0"],
                ["EIGRP","router eigrp 100"],
                ["","network 192.168.1.0 0.0.0.255"],
                ["","network 10.0.0.0 0.0.0.3"],
              ],
            },
            {
              id: "m39-l08-p07-v1", origin: "teacher-enrichment", type: "visual", visualId: "791381/m28/route-types-summary", title: "مخطط: أنواع المسارات",
              alt: "مخطط من جزأين. في الأعلى ثلاث بطاقات. Static: «يدوي، يكتبه المدير، لا يتغيّر تلقائيًّا». Dynamic: «تلقائي بالبروتوكولات OSPF · EIGRP». Default: «لكل وجهة غير معروفة 0.0.0.0/0». في الأسفل «نقرأ أمر المسار الثابت جزءًا بعد جزء»: ip route «الأمر»، ثم 192.168.2.0 «الشبكة الهدف»، ثم 255.255.255.0 «القناع»، ثم 10.0.0.2 «القفزة التالية». وتحته «المسار الافتراضي: الشبكة والقناع أصفار» 0.0.0.0 0.0.0.0.",
            },
            {
              id: "m39-l08-p07-tb2", origin: "teacher-enrichment", type: "table", caption: "أوامر الفحص", headers: ["الأمر","ماذا يعرض؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["show ip route","كل الشبكات التي يعرفها الراوتر"],
                ["show ip protocols","البروتوكول العامل والشبكات المعلنة"],
                ["show ip ospf neighbor","جيران OSPF"],
                ["show ip eigrp neighbors","جيران EIGRP"],
                ["show ip interface brief","الواجهات وحالتها"],
              ],
            },
            {
              id: "m39-l08-p07-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " في Static نكتب الشبكة " }, { text: "البعيدة", style: "strong" }, { text: ". في OSPF و EIGRP نكتب الشبكات " }, { text: "الموصولة", style: "strong" }, { text: " بنا." }],
            },
            {
              id: "m39-l08-p07-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "على R1 نريد OSPF. أي شبكات نكتب بعد network؟", options: [{ id: "a", text: "الشبكات الموصولة بـ R1 مباشرة", correct: true }, { id: "b", text: "شبكات R2 البعيدة" }, { id: "c", text: "كل شبكات العالم" }, { id: "d", text: "عنوان الراوتر التالي فقط" }],
                feedback: { explanation: "كل راوتر يعلن شبكاته، والجيران يتعلّمون منه." } },
              reviewPageId: "791381s-m29-l01-p04",
            },
          ],
        },
      ],
    },
  ],
};

export default content;
