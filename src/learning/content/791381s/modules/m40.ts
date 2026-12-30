// Learning Materials — «مرجع أوامر Cisco» (course 791381s, module m40): ADDED revision material, not a section of the printed booklet.
// Every page is teacher-enrichment and marked `revision` (docs/enterprise-snet2-quick-revision.md), so it is never a source of the assistant. The page
// source names the booklet pages the topic comes from. The booklet itself (m00–m36) is unchanged.

import type { ContentModule, ContentSource } from "../../types";

const NOTE = "مادة مراجعة مضافة عن موضوع هذه الصفحات من الأوراق (ليست صفحة من الأوراق المطبوعة).";
const src = (from: number, to?: number): ContentSource => ({ kind: "book", sourceId: "791381s", pdfPageStart: from, ...(to ? { pdfPageEnd: to } : {}), sourceNote: NOTE });

const content: ContentModule = {
  id: "791381s-m40",
  title: "مرجع أوامر Cisco",
  order: 40,
  lessons: [
    {
      id: "791381s-m40-l01", title: "كيف نستعمل المرجع؟", order: 1,
      pages: [
        {
          id: "791381s-m40-l01-p01", title: "قبل أن تبدأ", order: 1, revision: true, source: src(41),
          blocks: [
            {
              id: "m40-l01-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "في كل صفحة: متى نستعمل الأوامر، ثم مثال جاهز، ثم الشرح، ثم أوامر الفحص، ثم الأخطاء الشائعة." }],
            },
            {
              id: "m40-l01-p01-l1", origin: "teacher-enrichment", type: "list", variant: "plain", title: "ثلاث ملاحظات", items: [
                { id: "i1", text: [{ text: "النسخ:", style: "strong" }, { text: " زرّ «نسخ الأوامر» ينسخ الأوامر فقط، بلا اسم الجهاز وبلا الوضع. لذلك يمكنك لصقها مباشرة في نافذة CLI." }] },
                { id: "i2", text: [{ text: "أسماء المنافذ:", style: "strong" }, { text: " " }, { text: "f0/1", style: "code" }, { text: " و " }, { text: "g0/0", style: "code" }, { text: " أمثلة. قد يكون الاسم في جهازك " }, { text: "g0/0/0", style: "code" }, { text: " أو " }, { text: "g1/0/1", style: "code" }, { text: ". افحص الأسماء أولًا." }] },
                { id: "i3", text: [{ text: "نوع الجهاز:", style: "strong" }, { text: " أوامر " }, { text: "switchport", style: "code" }, { text: " للسويتش، و " }, { text: "router", style: "code" }, { text: " و " }, { text: "ip nat", style: "code" }, { text: " للراوتر." }] },
              ],
            },
            {
              id: "m40-l01-p01-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Switch> enable",
                "Switch# show ip interface brief",
              ].join("\n"),
            },
            {
              id: "m40-l01-p01-tb1", origin: "teacher-enrichment", type: "table", caption: "من الاختصار إلى الأمر الكامل", headers: ["الاختصار","الأمر الكامل"],
              columnDirs: ["ltr","ltr"],
              rows: [
                ["en","enable"],
                ["conf t","configure terminal"],
                ["int g0/0","interface g0/0"],
                ["sh run","show running-config"],
                ["wr","write memory"],
              ],
            },
            {
              id: "m40-l01-p01-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " لصق أوامر الإعداد وأنت في " }, { text: "Switch>", style: "code" }, { text: " لا ينجح. تأكّد أنك في الوضع الذي يبدأ منه المثال." }],
            },
            {
              id: "m40-l01-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "في المثال مكتوب f0/1، وفي جهازك لا يوجد منفذ بهذا الاسم. ماذا تفعل؟", options: [{ id: "a", text: "تكتب f0/1 كما هو" }, { id: "b", text: "تعيد تشغيل الجهاز" }, { id: "c", text: "تكتب interface بدون اسم" }, { id: "d", text: "تفحص الأسماء بـ show ip interface brief وتكتب الاسم الموجود", correct: true }],
                feedback: { explanation: "أسماء المنافذ تختلف حسب نوع الجهاز، والأمر show ip interface brief يعرضها." } },
              reviewPageId: "791381s-m25-l01-p03",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m40-l02", title: "الإعداد الأساسي والحماية", order: 2,
      pages: [
        {
          id: "791381s-m40-l02-p01", title: "الإعداد الأساسي Basic Configuration", order: 1, revision: true, source: src(76),
          blocks: [
            {
              id: "m40-l02-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " عند تجهيز راوتر أو سويتش لأول مرة: الاسم، ورسالة التحذير، وعنوان الواجهة، والحفظ." }],
            },
            {
              id: "m40-l02-p01-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Router> enable",
                "Router# configure terminal",
                "Router(config)# hostname R1",
                "R1(config)# banner motd #Authorized only#",
                "R1(config)# no ip domain-lookup",
                "R1(config)# interface g0/0",
                "R1(config-if)# description LAN",
                "R1(config-if)# ip address 192.168.1.1 255.255.255.0",
                "R1(config-if)# no shutdown",
                "R1(config-if)# end",
                "R1# copy running-config startup-config",
              ].join("\n"),
            },
            {
              id: "m40-l02-p01-tb1", origin: "teacher-enrichment", type: "table", caption: "شرح الأوامر", headers: ["الأمر","ماذا يفعل؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["hostname R1","يغيّر اسم الجهاز"],
                ["banner motd #…#","رسالة تظهر قبل الدخول"],
                ["no ip domain-lookup","يمنع الانتظار الطويل عند خطأ إملائي"],
                ["ip address","يعطي الواجهة عنوانًا وقناعًا"],
                ["no shutdown","يشغّل الواجهة"],
                ["copy running-config startup-config","يحفظ الإعدادات"],
              ],
            },
            {
              id: "m40-l02-p01-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l02-p01-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# show ip interface brief",
                "R1# show running-config",
              ].join("\n"),
            },
            {
              id: "m40-l02-p01-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " بعد أمر الحفظ يسأل الجهاز عن اسم الملف. اضغط Enter فقط." }],
            },
            {
              id: "m40-l02-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما الأمر الذي يغيّر اسم الجهاز إلى R1؟", answer: "hostname R1", accept: ["host R1"],
                feedback: { explanation: "hostname ثم الاسم، في وضع الإعدادات العامة." } },
              reviewPageId: "791381s-m25-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m40-l02-p02", title: "حماية الجهاز Device Security", order: 2, revision: true, source: src(73, 75),
          blocks: [
            {
              id: "m40-l02-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " في كل جهاز حقيقي: نحمي الدخول القريب (Console)، والدخول عن بُعد (VTY)، والوضع المتقدّم (\u2066Router#\u2069)." }],
            },
            {
              id: "m40-l02-p02-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# configure terminal",
                "R1(config)# enable secret class123",
                "R1(config)# line console 0",
                "R1(config-line)# password cisco",
                "R1(config-line)# login",
                "R1(config-line)# exit",
                "R1(config)# line vty 0 4",
                "R1(config-line)# password cisco",
                "R1(config-line)# login",
                "R1(config-line)# exit",
                "R1(config)# service password-encryption",
              ].join("\n"),
            },
            {
              id: "m40-l02-p02-tb1", origin: "teacher-enrichment", type: "table", caption: "شرح الأوامر", headers: ["الأمر","ماذا يفعل؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["enable secret","كلمة مرور للوضع المتقدّم (\u2066Router#\u2069)، مخزّنة بشكل آمن"],
                ["line console 0","الدخول بالكابل"],
                ["line vty 0 4","الدخول عن بُعد، خمس جلسات معًا"],
                ["login","يجعل الجهاز يطلب كلمة المرور"],
                ["service password-encryption","يخفي الكلمات في عرض الإعدادات"],
              ],
            },
            {
              id: "m40-l02-p02-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l02-p02-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# show running-config",
              ].join("\n"),
            },
            {
              id: "m40-l02-p02-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " " }, { text: "password", style: "code" }, { text: " بدون " }, { text: "login", style: "code" }, { text: " لا يحمي Console. و " }, { text: "login", style: "code" }, { text: " بدون " }, { text: "password", style: "code" }, { text: " يغلق الدخول عن بُعد تمامًا." }],
            },
            {
              id: "m40-l02-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ما الفرق بين enable password و enable secret؟", options: [{ id: "a", text: "لا فرق بينهما" }, { id: "b", text: "enable secret مخزّنة مشفّرة، وإذا وُجدت الاثنتان تعمل هي", correct: true }, { id: "c", text: "enable secret للكابل فقط" }, { id: "d", text: "enable password أقوى" }],
                feedback: { explanation: "الجهاز يستعمل enable secret إذا وُجدت، وهي الأكثر أمانًا." } },
              reviewPageId: "791381s-m24-l01-p05",
            },
          ],
        },
        {
          id: "791381s-m40-l02-p03", title: "الدخول الآمن SSH", order: 3, revision: true, source: src(108),
          blocks: [
            {
              id: "m40-l02-p03-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " عندما نريد إدارة الجهاز عن بُعد باتصال مشفّر، بدل Telnet." }],
            },
            {
              id: "m40-l02-p03-l1", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "خمس خطوات", items: [
                { id: "i1", text: [{ text: "اسم للجهاز غير الاسم الأصلي، واسم مجال (Domain)." }] },
                { id: "i2", text: [{ text: "إنشاء مفتاح RSA." }] },
                { id: "i3", text: [{ text: "اختيار الإصدار 2." }] },
                { id: "i4", text: [{ text: "اسم مستخدم وكلمة مرور." }] },
                { id: "i5", text: [{ text: "السماح لـ SSH وحده على VTY مع " }, { text: "login local", style: "code" }, { text: "." }] },
              ],
            },
            {
              id: "m40-l02-p03-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Router# configure terminal",
                "Router(config)# hostname R1",
                "R1(config)# ip domain-name school.local",
                "R1(config)# crypto key generate rsa general-keys modulus 1024",
                "R1(config)# ip ssh version 2",
                "R1(config)# username admin secret Admin123",
                "R1(config)# line vty 0 4",
                "R1(config-line)# login local",
                "R1(config-line)# transport input ssh",
              ].join("\n"),
            },
            {
              id: "m40-l02-p03-tb1", origin: "teacher-enrichment", type: "table", caption: "شرح الأوامر", headers: ["الأمر","ماذا يفعل؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["ip domain-name","مع اسم الجهاز يعطي اسمًا للمفتاح"],
                ["crypto key generate rsa","ينشئ مفتاح التشفير ويشغّل SSH"],
                ["username … secret …","حساب على الجهاز نفسه"],
                ["login local","يطلب اسم المستخدم وكلمة المرور من الحسابات المحلية"],
                ["transport input ssh","يسمح بـ SSH ويمنع Telnet"],
              ],
            },
            {
              id: "m40-l02-p03-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l02-p03-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# show ip ssh",
                "R1# show ssh",
              ].join("\n"),
            },
            {
              id: "m40-l02-p03-n1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "من الحاسوب", style: "strong" }, { text: " نكتب في نافذة الأوامر: " }, { text: "ssh -l admin 192.168.1.1", style: "code" }, { text: ". قبل ذلك يجب أن يكون لواجهة الراوتر هذا العنوان وأن تعمل. ويجب أن نكتب على الراوتر " }, { text: "enable secret class123", style: "code" }, { text: "، وإلا لا نستطيع الانتقال إلى " }, { text: "R1#", style: "code" }, { text: " بعد الدخول. وفي بعض نسخ Packet Tracer نكتب " }, { text: "crypto key generate rsa", style: "code" }, { text: " فقط، ثم ندخل الرقم 1024 عندما يسأل." }],
            },
            {
              id: "m40-l02-p03-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " إذا لم نغيّر الاسم الأصلي " }, { text: "Router", style: "code" }, { text: "، يرفض الجهاز إنشاء المفتاح ويطلب تغيير الاسم." }],
            },
            {
              id: "m40-l02-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "ordering", prompt: "رتّب الأوامر كما في مثال هذه الصفحة:", items: [{"id":"i1","text":"ip domain-name school.local"},{"id":"i2","text":"hostname R1"},{"id":"i3","text":"transport input ssh"},{"id":"i4","text":"crypto key generate rsa"}], order: ["i2","i1","i4","i3"],
                feedback: { explanation: "في المثال: اسم الجهاز، ثم اسم المجال، ثم المفتاح الذي يحتاج الاسمين، ثم السماح على VTY." } },
              reviewPageId: "791381s-m35-l01-p06",
            },
          ],
        },
        {
          id: "791381s-m40-l02-p04", title: "حماية المنافذ Port Security", order: 4, revision: true, source: src(70, 72),
          blocks: [
            {
              id: "m40-l02-p04-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " عندما نريد أن يعمل المنفذ مع جهاز معروف فقط." }],
            },
            {
              id: "m40-l02-p04-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Switch# configure terminal",
                "Switch(config)# interface f0/1",
                "Switch(config-if)# switchport mode access",
                "Switch(config-if)# switchport port-security",
                "Switch(config-if)# switchport port-security maximum 1",
                "Switch(config-if)# switchport port-security mac-address sticky",
                "Switch(config-if)# switchport port-security violation restrict",
              ].join("\n"),
            },
            {
              id: "m40-l02-p04-tb1", origin: "teacher-enrichment", type: "table", caption: "شرح الأوامر", headers: ["الأمر","ماذا يفعل؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["switchport port-security","يشغّل الحماية على المنفذ"],
                ["maximum 1","جهاز واحد فقط على المنفذ"],
                ["mac-address sticky","يتعلّم عنوان MAC لأول جهاز ويحفظه في الإعدادات الحالية"],
                ["violation restrict","يمنع الغريب ويسجّل المخالفة، والمنفذ يبقى مفتوحًا"],
              ],
            },
            {
              id: "m40-l02-p04-tb2", origin: "teacher-enrichment", type: "table", caption: "ماذا يحدث عند المخالفة؟", headers: ["الوضع","يمنع الغريب؟","يسجّل المخالفة؟","يغلق المنفذ؟"],
              columnDirs: ["ltr","rtl","rtl","rtl"],
              rows: [
                ["protect","نعم","لا","لا"],
                ["restrict","نعم","نعم","لا"],
                ["shutdown","نعم","نعم","نعم (وهو الافتراضي)"],
              ],
            },
            {
              id: "m40-l02-p04-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l02-p04-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Switch# show port-security",
                "Switch# show port-security interface f0/1",
                "Switch# show port-security address",
              ].join("\n"),
            },
            {
              id: "m40-l02-p04-d1", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "Port Security : Enabled",
                "Port Status : Secure-shutdown",
                "Violation Mode : Shutdown",
                "Maximum MAC Addresses : 1",
              ].join("\n"),
            },
            {
              id: "m40-l02-p04-n1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "Secure-shutdown", style: "code" }, { text: " تعني أن المنفذ أُغلق بسبب مخالفة. و " }, { text: "Secure-up", style: "code" }, { text: " تعني أنه يعمل والحماية مشغّلة." }],
            },
            {
              id: "m40-l02-p04-h2", origin: "teacher-enrichment", type: "heading", level: 3, text: "إعادة فتح منفذ أُغلق بسبب مخالفة",
            },
            {
              id: "m40-l02-p04-c3", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Switch(config)# interface f0/1",
                "Switch(config-if)# shutdown",
                "Switch(config-if)# no shutdown",
              ].join("\n"),
            },
            {
              id: "m40-l02-p04-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " السطر " }, { text: "switchport port-security", style: "code" }, { text: " وحده هو الذي يشغّل الحماية. كثيرون ينسونه ويكتبون باقي الأسطر." }],
            },
            {
              id: "m40-l02-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "المنفذ في حالة err-disabled بعد مخالفة. فصلنا الجهاز الغريب. كيف نعيد المنفذ؟", options: [{ id: "a", text: "ننتظر دقيقة" }, { id: "b", text: "نكتب no shutdown فقط" }, { id: "c", text: "نغيّر رقم الـ VLAN" }, { id: "d", text: "ندخل إلى المنفذ ونكتب shutdown ثم no shutdown", correct: true }],
                feedback: { explanation: "المنفذ المغلق بسبب مخالفة يحتاج shutdown أولًا، ثم no shutdown." } },
              reviewPageId: "791381s-m23-l01-p04",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m40-l03", title: "السويتش و VLAN", order: 3,
      pages: [
        {
          id: "791381s-m40-l03-p01", title: "الشبكات الافتراضية VLAN", order: 1, revision: true, source: src(44, 47),
          blocks: [
            {
              id: "m40-l03-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " عندما نريد تقسيم سويتش واحد إلى شبكات منفصلة." }],
            },
            {
              id: "m40-l03-p01-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Switch# configure terminal",
                "Switch(config)# vlan 10",
                "Switch(config-vlan)# name MNG",
                "Switch(config-vlan)# vlan 20",
                "Switch(config-vlan)# name GAZ",
                "Switch(config-vlan)# exit",
                "Switch(config)# interface range f0/1 - 10",
                "Switch(config-if-range)# switchport mode access",
                "Switch(config-if-range)# switchport access vlan 10",
                "Switch(config-if-range)# exit",
                "Switch(config)# interface range f0/11 - 20",
                "Switch(config-if-range)# switchport mode access",
                "Switch(config-if-range)# switchport access vlan 20",
              ].join("\n"),
            },
            {
              id: "m40-l03-p01-tb1", origin: "teacher-enrichment", type: "table", caption: "شرح الأوامر", headers: ["الأمر","ماذا يفعل؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["vlan 10","ينشئ VLAN رقم 10"],
                ["name MNG","يعطيها اسمًا"],
                ["interface range f0/1 - 10","يختار عشرة منافذ معًا"],
                ["switchport mode access","المنفذ لشبكة VLAN واحدة"],
                ["switchport access vlan 10","يربط المنفذ بـ VLAN 10"],
              ],
            },
            {
              id: "m40-l03-p01-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l03-p01-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Switch# show vlan brief",
              ].join("\n"),
            },
            {
              id: "m40-l03-p01-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " حذف VLAN بالأمر " }, { text: "no vlan 10", style: "code" }, { text: " لا ينقل منافذها. تبقى المنافذ بلا شبكة تعمل حتى نربطها من جديد." }],
            },
            {
              id: "m40-l03-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما الأمر الذي يربط المنفذ بـ VLAN 20 (بعد الدخول إلى المنفذ)؟", answer: "switchport access vlan 20", accept: ["sw access vlan 20","sw acc vlan 20","switchport acc vlan 20"],
                feedback: { explanation: "switchport access vlan ثم الرقم." } },
              reviewPageId: "791381s-m16-l01-p05",
            },
          ],
        },
        {
          id: "791381s-m40-l03-p02", title: "الـ Trunk", order: 2, revision: true, source: src(54, 55),
          blocks: [
            {
              id: "m40-l03-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " بين سويتشين، أو بين سويتش وراوتر، عندما تمرّ عدة VLAN في كابل واحد." }],
            },
            {
              id: "m40-l03-p02-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "SW1# configure terminal",
                "SW1(config)# vlan 99",
                "SW1(config-vlan)# exit",
                "SW1(config)# interface g0/1",
                "SW1(config-if)# switchport mode trunk",
                "SW1(config-if)# switchport trunk native vlan 99",
                "SW1(config-if)# switchport trunk allowed vlan 10,20,99",
              ].join("\n"),
            },
            {
              id: "m40-l03-p02-n1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "نكتب نفس الأسطر على الطرف الآخر من الكابل (SW2). وعلى بعض السويتشات (مثل 3560) نكتب داخل المنفذ، قبل الأمر " }, { text: "switchport mode trunk", style: "code" }, { text: "، هذا الأمر: " }, { text: "switchport trunk encapsulation dot1q", style: "code" }, { text: "." }],
            },
            {
              id: "m40-l03-p02-tb1", origin: "teacher-enrichment", type: "table", caption: "شرح الأوامر", headers: ["الأمر","ماذا يفعل؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["switchport mode trunk","المنفذ يحمل عدة VLAN"],
                ["switchport trunk native vlan 99","هذه الـ VLAN تمرّ بلا Tag"],
                ["switchport trunk allowed vlan 10,20,99","يسمح بهذه الأرقام فقط"],
                ["switchport trunk allowed vlan add 30","يضيف رقمًا إلى القائمة"],
              ],
            },
            {
              id: "m40-l03-p02-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l03-p02-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "SW1# show interfaces trunk",
              ].join("\n"),
            },
            {
              id: "m40-l03-p02-d1", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "Port    Status    Native vlan",
                "Gig0/1  trunking  99",
                "",
                "Port    Vlans allowed on trunk",
                "Gig0/1  10,20,99",
              ].join("\n"),
            },
            {
              id: "m40-l03-p02-n2", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "في المخرج نقرأ ثلاثة أشياء: هل الحالة trunking؟ ما رقم الـ Native؟ وأي شبكات مسموحة؟" }],
            },
            {
              id: "m40-l03-p02-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " " }, { text: "switchport trunk allowed vlan 30", style: "code" }, { text: " بدون كلمة " }, { text: "add", style: "code" }, { text: " " }, { text: "يستبدل", style: "strong" }, { text: " القائمة كلها، فتتوقّف 10 و 20." }],
            },
            {
              id: "m40-l03-p02-n3", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "لاختيار Root Bridge في STP:", style: "strong" }, { text: " " }, { text: "spanning-tree vlan 1 priority 4096", style: "code" }, { text: " على السويتش الذي نريده. للفحص: " }, { text: "show spanning-tree", style: "code" }, { text: "." }],
            },
            {
              id: "m40-l03-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "القائمة المسموحة 10,20. نريد إضافة 30 بدون إيقاف الباقي. ماذا نكتب؟", options: [{ id: "a", text: "switchport trunk allowed vlan 30" }, { id: "b", text: "switchport trunk allowed vlan add 30", correct: true }, { id: "c", text: "switchport access vlan 30" }, { id: "d", text: "vlan add 30" }],
                feedback: { explanation: "كلمة add تضيف إلى القائمة. بدونها نستبدل القائمة." } },
              reviewPageId: "791381s-m17-l01-p04",
            },
          ],
        },
        {
          id: "791381s-m40-l03-p03", title: "بروتوكول VTP", order: 3, revision: true, source: src(51, 53),
          blocks: [
            {
              id: "m40-l03-p03-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " عندما يكون عندنا عدة سويتشات ونريد كتابة قائمة VLAN مرة واحدة." }],
            },
            {
              id: "m40-l03-p03-n1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "قبل البداية:", style: "strong" }, { text: " الوصلة بين السويتشين يجب أن تكون Trunk، واسم المجال وكلمة المرور متطابقين تمامًا على الجهازين." }],
            },
            {
              id: "m40-l03-p03-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "على سويتش Server",
            },
            {
              id: "m40-l03-p03-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "SW1# configure terminal",
                "SW1(config)# vtp mode server",
                "SW1(config)# vtp domain SCHOOL",
                "SW1(config)# vtp password cisco",
                "SW1(config)# vlan 10",
                "SW1(config-vlan)# name MNG",
                "SW1(config-vlan)# exit",
              ].join("\n"),
            },
            {
              id: "m40-l03-p03-h2", origin: "teacher-enrichment", type: "heading", level: 3, text: "على سويتش Client",
            },
            {
              id: "m40-l03-p03-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "SW2# configure terminal",
                "SW2(config)# vtp mode client",
                "SW2(config)# vtp domain SCHOOL",
                "SW2(config)# vtp password cisco",
              ].join("\n"),
            },
            {
              id: "m40-l03-p03-tb1", origin: "teacher-enrichment", type: "table", caption: "الأوضاع الثلاثة", headers: ["الوضع","يضيف ويحذف VLAN؟","يطبّق ما يصله؟"],
              columnDirs: ["ltr","rtl","rtl"],
              rows: [
                ["Server","نعم","نعم"],
                ["Client","لا","نعم"],
                ["Transparent","نعم، على نفسه فقط","لا، يمرّره فقط"],
              ],
            },
            {
              id: "m40-l03-p03-h3", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l03-p03-c3", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "SW2# show vtp status",
                "SW2# show vlan brief",
              ].join("\n"),
            },
            {
              id: "m40-l03-p03-d1", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "VTP Operating Mode     : Client",
                "VTP Domain Name        : SCHOOL",
                "Configuration Revision : 3",
              ].join("\n"),
            },
            {
              id: "m40-l03-p03-n2", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "نقرأ ثلاثة أشياء: الوضع، واسم المجال، ورقم المراجعة. يجب أن يتساوى رقم المراجعة على Server و Client." }],
            },
            {
              id: "m40-l03-p03-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " سويتش قديم رقم المراجعة (Revision) عنده أكبر قد يمسح قائمة VLAN من كل الشبكة. اجعله Transparent قبل توصيله، ثم أعده." }],
            },
            {
              id: "m40-l03-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "لم تصل VLAN من SW1 إلى SW2. أيّ سبب من هذه لا يمكن أن يكون هو المشكلة؟", options: [{ id: "a", text: "اسم الـ Domain مختلف" }, { id: "b", text: "الكابل بينهما ليس Trunk" }, { id: "c", text: "لم نربط المنافذ بـ VLAN على SW1", correct: true }, { id: "d", text: "كلمة المرور مختلفة" }],
                feedback: { explanation: "VTP ينقل القائمة دون علاقة بربط المنافذ. الأسباب الثلاثة الأخرى توقفه." } },
              reviewPageId: "791381s-m18-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m40-l03-p04", title: "الراوتر بين شبكات VLAN: Router on a Stick", order: 4, revision: true, source: src(56, 58),
          blocks: [
            {
              id: "m40-l03-p04-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " عندما نريد أن تتواصل شبكات VLAN مع بعضها، وعندنا راوتر بكابل واحد." }],
            },
            {
              id: "m40-l03-p04-d1", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "VLAN 10 --+",
                "          [SW]g0/1 --- g0/0[R]",
                "VLAN 20 --+     Trunk",
              ].join("\n"),
            },
            {
              id: "m40-l03-p04-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "على السويتش (المنفذ نحو الراوتر)",
            },
            {
              id: "m40-l03-p04-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Switch(config)# interface g0/1",
                "Switch(config-if)# switchport mode trunk",
              ].join("\n"),
            },
            {
              id: "m40-l03-p04-h2", origin: "teacher-enrichment", type: "heading", level: 3, text: "على الراوتر",
            },
            {
              id: "m40-l03-p04-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Router(config)# interface g0/0",
                "Router(config-if)# no shutdown",
                "Router(config-if)# interface g0/0.10",
                "Router(config-subif)# encapsulation dot1Q 10",
                "Router(config-subif)# ip address 192.168.10.254 255.255.255.0",
                "Router(config-subif)# interface g0/0.20",
                "Router(config-subif)# encapsulation dot1Q 20",
                "Router(config-subif)# ip address 192.168.20.254 255.255.255.0",
              ].join("\n"),
            },
            {
              id: "m40-l03-p04-tb1", origin: "teacher-enrichment", type: "table", caption: "شرح الأوامر", headers: ["الأمر","ماذا يفعل؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["interface g0/0.10","ينشئ واجهة فرعية"],
                ["encapsulation dot1Q 10","يربطها بـ VLAN رقم 10"],
                ["ip address","هذا العنوان بوابة أجهزة VLAN 10"],
              ],
            },
            {
              id: "m40-l03-p04-h3", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l03-p04-c3", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Router# show ip interface brief",
                "Router# show ip route",
              ].join("\n"),
            },
            {
              id: "m40-l03-p04-n1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "يمكن أن تكون البوابة أي عنوان صالح في الشبكة، مثل 1 أو 254. المهم أن تكتب على الحاسوب نفس عنوان الواجهة الفرعية." }],
            },
            {
              id: "m40-l03-p04-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " نكتب " }, { text: "encapsulation dot1Q", style: "code" }, { text: " " }, { text: "قبل", style: "strong" }, { text: " " }, { text: "ip address", style: "code" }, { text: ". بالترتيب المعكوس يرفض الراوتر العنوان." }],
            },
            {
              id: "m40-l03-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "حاسوب في VLAN 20 عنوانه 192.168.20.5. ما بوابته؟", options: [{ id: "a", text: "192.168.10.254" }, { id: "b", text: "192.168.20.254", correct: true }, { id: "c", text: "192.168.20.255" }, { id: "d", text: "عنوان السويتش" }],
                feedback: { explanation: "البوابة هي عنوان الواجهة الفرعية g0/0.20." } },
              reviewPageId: "791381s-m19-l01-p06",
            },
          ],
        },
        {
          id: "791381s-m40-l03-p05", title: "عنوان الإدارة للسويتش (SVI)", order: 5, revision: true, source: src(48),
          blocks: [
            {
              id: "m40-l03-p05-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " عندما نريد إدارة السويتش عن بُعد (ping أو Telnet أو SSH). السويتش ينقل البيانات أيضًا بدون هذا العنوان." }],
            },
            {
              id: "m40-l03-p05-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "SW1# configure terminal",
                "SW1(config)# interface vlan 1",
                "SW1(config-if)# ip address 192.168.1.2 255.255.255.0",
                "SW1(config-if)# no shutdown",
                "SW1(config-if)# exit",
                "SW1(config)# ip default-gateway 192.168.1.1",
              ].join("\n"),
            },
            {
              id: "m40-l03-p05-tb1", origin: "teacher-enrichment", type: "table", caption: "شرح الأوامر", headers: ["الأمر","ماذا يفعل؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["interface vlan 1","واجهة افتراضية، وليست منفذًا حقيقيًا"],
                ["ip address","عنوان السويتش نفسه"],
                ["no shutdown","يشغّل الواجهة"],
                ["ip default-gateway","عنوان الراوتر، حتى يجيب السويتش شبكات أخرى"],
              ],
            },
            {
              id: "m40-l03-p05-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l03-p05-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "SW1# show ip interface brief",
                "SW1# show interfaces vlan 1",
              ].join("\n"),
            },
            {
              id: "m40-l03-p05-n1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "إذا كانت شبكة الإدارة هي VLAN 10 نكتب " }, { text: "interface vlan 10", style: "code" }, { text: "، ويجب أن تكون VLAN 10 موجودة وفيها منفذ يعمل." }],
            },
            {
              id: "m40-l03-p05-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " عنوان السويتش للإدارة فقط. بوابة الحواسيب (Default Gateway) تبقى عنوان الراوتر." }],
            },
            {
              id: "m40-l03-p05-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "المدير في شبكة أخرى لا يستطيع الدخول إلى السويتش بـ Telnet، وزميله في نفس الشبكة يستطيع. ما الناقص غالبًا؟", options: [{ id: "a", text: "ip default-gateway على السويتش", correct: true }, { id: "b", text: "no shutdown على interface vlan 1" }, { id: "c", text: "كلمة مرور على line vty" }, { id: "d", text: "switchport mode access" }],
                feedback: { explanation: "من نفس الشبكة ينجح الدخول، إذن الواجهة وكلمة المرور تعملان. السويتش لا يعرف كيف يعيد الجواب إلى شبكة أخرى." } },
              reviewPageId: "791381s-m16-l01-p06",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m40-l04", title: "الخدمات: DHCP و NAT", order: 4,
      pages: [
        {
          id: "791381s-m40-l04-p01", title: "خدمة DHCP على الراوتر", order: 1, revision: true, source: src(67, 69),
          blocks: [
            {
              id: "m40-l04-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " عندما نريد أن يوزّع الراوتر العناوين على الأجهزة تلقائيًا." }],
            },
            {
              id: "m40-l04-p01-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# configure terminal",
                "R1(config)# ip dhcp excluded-address 192.168.1.1 192.168.1.10",
                "R1(config)# ip dhcp pool LAN",
                "R1(dhcp-config)# network 192.168.1.0 255.255.255.0",
                "R1(dhcp-config)# default-router 192.168.1.1",
                "R1(dhcp-config)# dns-server 8.8.8.8",
              ].join("\n"),
            },
            {
              id: "m40-l04-p01-tb1", origin: "teacher-enrichment", type: "table", caption: "شرح الأوامر", headers: ["الأمر","ماذا يفعل؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["ip dhcp excluded-address","عناوين لا نوزّعها (راوتر، خوادم)"],
                ["ip dhcp pool LAN","ينشئ مجموعة عناوين باسم LAN"],
                ["network","الشبكة وقناعها العادي"],
                ["default-router","البوابة التي تأخذها الأجهزة"],
                ["dns-server","عنوان خادم الأسماء"],
              ],
            },
            {
              id: "m40-l04-p01-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l04-p01-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# show ip dhcp binding",
                "R1# show ip dhcp pool",
              ].join("\n"),
            },
            {
              id: "m40-l04-p01-h2", origin: "teacher-enrichment", type: "heading", level: 3, text: "على الحاسوب",
            },
            {
              id: "m40-l04-p01-c3", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "C:\\> ipconfig /release",
                "C:\\> ipconfig /renew",
              ].join("\n"),
            },
            {
              id: "m40-l04-p01-n1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "إذا كان خادم DHCP في شبكة أخرى نكتب على واجهة الراوتر التي " }, { text: "من جهة الأجهزة", style: "strong" }, { text: ": " }, { text: "ip helper-address", style: "code" }, { text: " ثم عنوان الخادم، لأن الراوتر لا يمرّر رسائل البث." }],
            },
            {
              id: "m40-l04-p01-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " في " }, { text: "network", style: "code" }, { text: " نكتب القناع العادي " }, { text: "255.255.255.0", style: "code" }, { text: "، وليس Wildcard." }],
            },
            {
              id: "m40-l04-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "لماذا نستثني العنوان 192.168.1.1؟", options: [{ id: "a", text: "لأنه عنوان الشبكة" }, { id: "b", text: "لأنه عنوان البث" }, { id: "c", text: "لأنه عنوان الراوتر، وتوزيعه يعطي عنوانًا مكرّرًا", correct: true }, { id: "d", text: "لأنه عنوان عام" }],
                feedback: { explanation: "عنوان الراوتر ثابت. إذا أخذه حاسوب أيضًا يحدث تعارض." } },
              reviewPageId: "791381s-m22-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m40-l04-p02", title: "التحويل NAT و PAT", order: 2, revision: true, source: src(109),
          blocks: [
            {
              id: "m40-l04-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " عندما تخرج أجهزة بعناوين خاصة إلى الإنترنت (PAT)، أو عندما ننشر خادمًا للخارج (Static NAT)." }],
            },
            {
              id: "m40-l04-p02-d1", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "LAN                    Internet",
                "192.168.1.0/24",
                "  ------ g0/0[R1]g0/1 ------",
                "      inside    outside",
              ].join("\n"),
            },
            {
              id: "m40-l04-p02-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "أجهزة كثيرة بعنوان عام واحد: PAT",
            },
            {
              id: "m40-l04-p02-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# configure terminal",
                "R1(config)# access-list 1 permit 192.168.1.0 0.0.0.255",
                "R1(config)# ip nat inside source list 1 interface g0/1 overload",
                "R1(config)# interface g0/0",
                "R1(config-if)# ip nat inside",
                "R1(config-if)# interface g0/1",
                "R1(config-if)# ip nat outside",
              ].join("\n"),
            },
            {
              id: "m40-l04-p02-h2", origin: "teacher-enrichment", type: "heading", level: 3, text: "خادم واحد بعنوان عام ثابت: Static NAT",
            },
            {
              id: "m40-l04-p02-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1(config)# ip nat inside source static 192.168.1.10 203.0.113.10",
                "R1(config)# interface g0/0",
                "R1(config-if)# ip nat inside",
                "R1(config-if)# interface g0/1",
                "R1(config-if)# ip nat outside",
              ].join("\n"),
            },
            {
              id: "m40-l04-p02-tb1", origin: "teacher-enrichment", type: "table", caption: "شرح الأوامر", headers: ["الأمر","ماذا يفعل؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["access-list 1 permit","يحدّد من يُسمح بتحويله"],
                ["overload","عنوان عام واحد لأجهزة كثيرة (PAT)"],
                ["ip nat inside","الواجهة نحو الشبكة الداخلية"],
                ["ip nat outside","الواجهة نحو الإنترنت"],
                ["static","عنوان خاص مقابل عنوان عام دائمًا"],
              ],
            },
            {
              id: "m40-l04-p02-h3", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l04-p02-c3", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# show ip nat translations",
                "R1# show ip nat statistics",
              ].join("\n"),
            },
            {
              id: "m40-l04-p02-tb2", origin: "teacher-enrichment", type: "table", caption: "مثال لجدول الترجمة في PAT", headers: ["Inside local","Inside global"],
              columnDirs: ["ltr","ltr"], dir: "ltr",
              rows: [
                ["192.168.1.10:50001","203.0.113.1:50001"],
                ["192.168.1.11:50002","203.0.113.1:50002"],
              ],
            },
            {
              id: "m40-l04-p02-n1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "العنوان العام واحد، ورقم المنفذ مختلف. بهذا الرقم يعرف الراوتر لمن يعيد الجواب." }],
            },
            {
              id: "m40-l04-p02-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " بدون " }, { text: "ip nat inside", style: "code" }, { text: " و " }, { text: "ip nat outside", style: "code" }, { text: " على الواجهتين لا يحدث أي تحويل." }],
            },
            {
              id: "m40-l04-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ما وظيفة كلمة overload في أمر PAT؟", options: [{ id: "a", text: "تزيد سرعة الواجهة" }, { id: "b", text: "تسمح لأجهزة كثيرة بالخروج بعنوان عام واحد", correct: true }, { id: "c", text: "تعطي كل جهاز عنوانًا عامًا خاصًا به" }, { id: "d", text: "تمنع الدخول من الإنترنت" }],
                feedback: { explanation: "overload يسمح بالمشاركة عن طريق أرقام المنافذ: عنوان عام واحد لأجهزة كثيرة." } },
              reviewPageId: "791381s-m36-l01-p01",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m40-l05", title: "التوجيه وقوائم التحكم", order: 5,
      pages: [
        {
          id: "791381s-m40-l05-p01", title: "التوجيه الثابت Static Routing", order: 1, revision: true, source: src(82),
          blocks: [
            {
              id: "m40-l05-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " في شبكة صغيرة لا تتغيّر، أو كطريق افتراضي إلى الإنترنت." }],
            },
            {
              id: "m40-l05-p01-d1", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "192.168.1.0/24   192.168.2.0/24",
                "      |                |",
                "    [R1]------------[R2]",
                "    10.0.0.1   10.0.0.2",
              ].join("\n"),
            },
            {
              id: "m40-l05-p01-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# configure terminal",
                "R1(config)# ip route 192.168.2.0 255.255.255.0 10.0.0.2",
                "R1(config)# ip route 0.0.0.0 0.0.0.0 10.0.0.2",
              ].join("\n"),
            },
            {
              id: "m40-l05-p01-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "على الراوتر الثاني (طريق العودة)",
            },
            {
              id: "m40-l05-p01-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R2(config)# ip route 192.168.1.0 255.255.255.0 10.0.0.1",
              ].join("\n"),
            },
            {
              id: "m40-l05-p01-tb1", origin: "teacher-enrichment", type: "table", caption: "أجزاء الأمر ip route", headers: ["الجزء","المعنى"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["192.168.2.0","الشبكة البعيدة"],
                ["255.255.255.0","قناعها العادي"],
                ["10.0.0.2","الراوتر التالي في الطريق"],
                ["0.0.0.0 0.0.0.0","كل الشبكات: المسار الافتراضي"],
              ],
            },
            {
              id: "m40-l05-p01-h2", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l05-p01-c3", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# show ip route",
                "R1# ping 192.168.2.1",
              ].join("\n"),
            },
            {
              id: "m40-l05-p01-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " لحذف مسار نكتب " }, { text: "no", style: "code" }, { text: " قبل نفس السطر كاملًا. كتابة سطر جديد لا تلغي القديم." }],
            },
            {
              id: "m40-l05-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "اكتب أمر المسار الافتراضي عبر 10.0.0.2.", answer: "ip route 0.0.0.0 0.0.0.0 10.0.0.2",
                feedback: { explanation: "الشبكة 0.0.0.0 والقناع 0.0.0.0 يعنيان كل شبكة غير معروفة." } },
              reviewPageId: "791381s-m35-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m40-l05-p02", title: "بروتوكول OSPF", order: 2, revision: true, source: src(85, 86),
          blocks: [
            {
              id: "m40-l05-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " في شبكة فيها عدة راوترات، ونريد أن تتعلّم الطرق تلقائيًا، حتى من شركات مختلفة." }],
            },
            {
              id: "m40-l05-p02-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# configure terminal",
                "R1(config)# router ospf 1",
                "R1(config-router)# router-id 1.1.1.1",
                "R1(config-router)# network 192.168.1.0 0.0.0.255 area 0",
                "R1(config-router)# network 10.0.0.0 0.0.0.3 area 0",
                "R1(config-router)# passive-interface g0/0",
              ].join("\n"),
            },
            {
              id: "m40-l05-p02-tb1", origin: "teacher-enrichment", type: "table", caption: "شرح الأوامر", headers: ["الأمر","ماذا يفعل؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["router ospf 1","يشغّل OSPF، والرقم محلي"],
                ["router-id 1.1.1.1","اسم رقمي للراوتر (اختياري)"],
                ["network … area 0","يعلن شبكة موصولة، مع Wildcard"],
                ["passive-interface g0/0","لا يرسل رسائل Hello نحو الحواسيب (اختياري)"],
              ],
            },
            {
              id: "m40-l05-p02-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l05-p02-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# show ip ospf neighbor",
                "R1# show ip route ospf",
                "R1# show ip protocols",
              ].join("\n"),
            },
            {
              id: "m40-l05-p02-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " لا تكتب " }, { text: "passive-interface", style: "code" }, { text: " على الواجهة بين الراوترين. عندها لن يتعارفا." }],
            },
            {
              id: "m40-l05-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "الشبكة بين الراوترين 10.0.0.0/30. ما الـ Wildcard الصحيح؟", options: [{ id: "a", text: "0.0.0.3", correct: true }, { id: "b", text: "255.255.255.252" }, { id: "c", text: "0.0.0.255" }, { id: "d", text: "0.0.0.4" }],
                feedback: { explanation: "قناع \u2066/30\u2069 هو 255.255.255.252، و 255 ناقص 252 = 3." } },
              reviewPageId: "791381s-m28-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m40-l05-p03", title: "بروتوكول EIGRP", order: 3, revision: true, source: src(88),
          blocks: [
            {
              id: "m40-l05-p03-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " في شبكة راوترات Cisco، عندما نريد تعلّمًا سريعًا للطرق." }],
            },
            {
              id: "m40-l05-p03-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# configure terminal",
                "R1(config)# router eigrp 100",
                "R1(config-router)# network 192.168.1.0 0.0.0.255",
                "R1(config-router)# network 10.0.0.0 0.0.0.3",
                "R1(config-router)# no auto-summary",
              ].join("\n"),
            },
            {
              id: "m40-l05-p03-tb1", origin: "teacher-enrichment", type: "table", caption: "شرح الأوامر", headers: ["الأمر","ماذا يفعل؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["router eigrp 100","يشغّل EIGRP، والرقم 100 نفسه على كل الراوترات"],
                ["network","يعلن شبكة موصولة، والـ Wildcard اختياري"],
                ["no auto-summary","يمنع جمع الشبكات حسب الفئة"],
              ],
            },
            {
              id: "m40-l05-p03-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l05-p03-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# show ip eigrp neighbors",
                "R1# show ip route eigrp",
                "R1# show ip protocols",
              ].join("\n"),
            },
            {
              id: "m40-l05-p03-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " لا نكتب " }, { text: "area", style: "code" }, { text: " في EIGRP. هذه الكلمة تخص OSPF." }],
            },
            {
              id: "m40-l05-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "على R1 مكتوب router eigrp 100، وعلى R2 مكتوب router eigrp 200. ماذا يحدث؟", options: [{ id: "a", text: "يعملان بشكل عادي" }, { id: "b", text: "يختار الراوتر الرقم الأكبر" }, { id: "c", text: "يتحوّلان إلى OSPF" }, { id: "d", text: "لا يصبحان جارين، ولا تنتقل الطرق", correct: true }],
                feedback: { explanation: "رقم AS يجب أن يكون نفسه على الراوترين." } },
              reviewPageId: "791381s-m29-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m40-l05-p04", title: "قوائم التحكم ACL", order: 4, revision: true, source: src(91, 92),
          blocks: [
            {
              id: "m40-l05-p04-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " عندما نريد السماح أو المنع حسب العنوان أو الخدمة." }],
            },
            {
              id: "m40-l05-p04-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "Standard: منع الشبكة 192.168.2.0 من الوصول إلى شبكتنا",
            },
            {
              id: "m40-l05-p04-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# configure terminal",
                "R1(config)# access-list 10 deny 192.168.2.0 0.0.0.255",
                "R1(config)# access-list 10 permit any",
                "R1(config)# interface g0/0",
                "R1(config-if)# ip access-group 10 out",
              ].join("\n"),
            },
            {
              id: "m40-l05-p04-h2", origin: "teacher-enrichment", type: "heading", level: 3, text: "Extended: منع الويب فقط عن أجهزة شبكتنا 192.168.1.0",
            },
            {
              id: "m40-l05-p04-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# configure terminal",
                "R1(config)# access-list 100 deny tcp 192.168.1.0 0.0.0.255 any eq 80",
                "R1(config)# access-list 100 deny tcp 192.168.1.0 0.0.0.255 any eq 443",
                "R1(config)# access-list 100 permit ip any any",
                "R1(config)# interface g0/0",
                "R1(config-if)# ip access-group 100 in",
              ].join("\n"),
            },
            {
              id: "m40-l05-p04-n1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "أين نضع القائمة؟", style: "strong" }, { text: " في المثالين الواجهة g0/0 موصولة بشبكتنا 192.168.1.0. قائمة Standard نضعها قريبًا من الهدف، وقائمة Extended قريبًا من المصدر." }],
            },
            {
              id: "m40-l05-p04-h3", origin: "teacher-enrichment", type: "heading", level: 3, text: "القائمة ذات الاسم (Named ACL)",
            },
            {
              id: "m40-l05-p04-c3", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# configure terminal",
                "R1(config)# ip access-list extended NO-WEB",
                "R1(config-ext-nacl)# deny tcp 192.168.1.0 0.0.0.255 any eq 80",
                "R1(config-ext-nacl)# permit ip any any",
                "R1(config-ext-nacl)# exit",
                "R1(config)# interface g0/0",
                "R1(config-if)# ip access-group NO-WEB in",
              ].join("\n"),
            },
            {
              id: "m40-l05-p04-n2", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "ترتيب الأجزاء في Extended:", style: "strong" }, { text: " الرقم، ثم permit أو deny، ثم البروتوكول، ثم المصدر، ثم الهدف، ثم " }, { text: "eq", style: "code" }, { text: " ورقم المنفذ." }],
            },
            {
              id: "m40-l05-p04-tb1", origin: "teacher-enrichment", type: "table", caption: "شرح الأوامر", headers: ["الأمر","ماذا يفعل؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["ip access-group 100 in","يفحص ما يدخل إلى الواجهة"],
                ["ip access-group 10 out","يفحص ما يخرج من الواجهة"],
                ["eq 80","المنفذ يساوي 80"],
                ["host 192.168.1.5","جهاز واحد بدل Wildcard بقيمة 0.0.0.0"],
                ["access-class 10 in","يربط القائمة بـ line vty لحماية الدخول عن بُعد"],
              ],
            },
            {
              id: "m40-l05-p04-h4", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l05-p04-c4", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# show access-lists",
                "R1# show ip interface g0/0",
              ].join("\n"),
            },
            {
              id: "m40-l05-p04-n3", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "لمنع ping فقط:", style: "strong" }, { text: " " }, { text: "access-list 100 deny icmp 192.168.1.0 0.0.0.255 any echo", style: "code" }, { text: " ثم " }, { text: "access-list 100 permit ip any any", style: "code" }, { text: ". لا نكتب " }, { text: "eq", style: "code" }, { text: "، لأن ICMP بلا منافذ." }],
            },
            {
              id: "m40-l05-p04-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " الترتيب مهم. إذا كتبنا " }, { text: "permit ip any any", style: "code" }, { text: " أولًا، لا يصل الراوتر أبدًا إلى أسطر " }, { text: "deny", style: "code" }, { text: " بعده. وكل سطر جديد يُضاف في آخر القائمة. لتصحيح الترتيب نحذف القائمة كلها بالأمر " }, { text: "no access-list 100", style: "code" }, { text: "، ثم نكتبها من جديد." }],
            },
            {
              id: "m40-l05-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "القائمة: السطر الأول access-list 100 permit ip any any، والثاني deny للمنفذ 80. هل يُمنع الويب؟", options: [{ id: "a", text: "نعم" }, { id: "b", text: "نعم، بعد إعادة التشغيل" }, { id: "c", text: "يُمنع نصفه" }, { id: "d", text: "لا، لأن السطر الأول يسمح بكل شيء ويتوقّف الفحص", correct: true }],
                feedback: { explanation: "الراوتر يقرأ من الأعلى ويتوقّف عند أول سطر مناسب." } },
              reviewPageId: "791381s-m30-l01-p04",
            },
          ],
        },
        {
          id: "791381s-m40-l05-p05", title: "واجهة Serial وعناوين IPv6", order: 5, revision: true, source: src(63),
          blocks: [
            {
              id: "m40-l05-p05-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " عندما نربط راوترين بكابل تسلسلي (Serial)، أو عندما تعمل الشبكة بعناوين IPv6. تحتاج هذه الأوامر في مختبرات الوحدة 38." }],
            },
            {
              id: "m40-l05-p05-h1", origin: "teacher-enrichment", type: "heading", level: 3, text: "كابل Serial بين راوترين",
            },
            {
              id: "m40-l05-p05-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# configure terminal",
                "R1(config)# interface s0/0/0",
                "R1(config-if)# ip address 10.0.0.1 255.255.255.252",
                "R1(config-if)# clock rate 64000",
                "R1(config-if)# no shutdown",
              ].join("\n"),
            },
            {
              id: "m40-l05-p05-n1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "clock rate", style: "code" }, { text: " نكتبه على جهة واحدة من الكابل فقط: جهة DCE. الجهة الثانية (DTE) بلا هذا السطر." }],
            },
            {
              id: "m40-l05-p05-n2", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "على منفذ Serial في Cisco يعمل HDLC وحده. لاختيار PPP نكتب داخل المنفذ، على الطرفين: " }, { text: "encapsulation ppp", style: "code" }, { text: ". وللرجوع: " }, { text: "encapsulation hdlc", style: "code" }, { text: ". للفحص: " }, { text: "show interfaces s0/0/0", style: "code" }, { text: "، ونبحث عن كلمة Encapsulation." }],
            },
            {
              id: "m40-l05-p05-h2", origin: "teacher-enrichment", type: "heading", level: 3, text: "عناوين IPv6 ومسار ثابت",
            },
            {
              id: "m40-l05-p05-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# configure terminal",
                "R1(config)# ipv6 unicast-routing",
                "R1(config)# interface g0/0",
                "R1(config-if)# ipv6 address 2001:db8:1::1/64",
                "R1(config-if)# no shutdown",
                "R1(config-if)# exit",
                "R1(config)# ipv6 route 2001:db8:2::/64 2001:db8:12::2",
              ].join("\n"),
            },
            {
              id: "m40-l05-p05-tb1", origin: "teacher-enrichment", type: "table", caption: "شرح الأوامر", headers: ["الأمر","ماذا يفعل؟"],
              columnDirs: ["ltr","rtl"],
              rows: [
                ["ipv6 unicast-routing","يشغّل توجيه IPv6 على الراوتر"],
                ["ipv6 address","عنوان الواجهة وطول الشبكة، بلا قناع"],
                ["ipv6 route","الشبكة البعيدة، ثم عنوان الراوتر التالي"],
              ],
            },
            {
              id: "m40-l05-p05-h3", origin: "teacher-enrichment", type: "heading", level: 3, text: "للفحص",
            },
            {
              id: "m40-l05-p05-c3", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1# show ipv6 interface brief",
                "R1# show ipv6 route",
                "R1# show controllers s0/0/0",
              ].join("\n"),
            },
            {
              id: "m40-l05-p05-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " في IPv6 لا نكتب قناعًا بعد العنوان. نكتب طول الشبكة، مثل " }, { text: "/64", style: "code" }, { text: "." }],
            },
            {
              id: "m40-l05-p05-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "واجهات R1 تعمل ولها عناوين IPv6، لكنه لا ينقل الحزم بين الشبكتين. أي أمر ناقص؟", answer: "ipv6 unicast-routing",
                feedback: { explanation: "بدونه تأخذ الواجهات عناوينها، لكن الراوتر لا يوجّه حزم IPv6. نكتبه مرة واحدة في وضع الإعدادات العامة." } },
              reviewPageId: "791381s-m38-l03-p02",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m40-l06", title: "أوامر الفحص", order: 6,
      pages: [
        {
          id: "791381s-m40-l06-p01", title: "أوامر الفحص Verification", order: 1, revision: true, source: src(78),
          blocks: [
            {
              id: "m40-l06-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "متى؟", style: "strong" }, { text: " بعد كل إعداد، وعندما يفشل الاتصال. كل أوامر " }, { text: "show", style: "code" }, { text: " تُكتب في " }, { text: "Router#", style: "code" }, { text: " أو " }, { text: "Switch#", style: "code" }, { text: "." }],
            },
            {
              id: "m40-l06-p01-tb1", origin: "teacher-enrichment", type: "table", caption: "سؤال ثم أمر", headers: ["ماذا أريد أن أعرف؟","الأمر"],
              columnDirs: ["rtl","ltr"],
              rows: [
                ["هل الواجهات تعمل؟ وما عناوينها؟","show ip interface brief"],
                ["ما الإعدادات الحالية؟","show running-config"],
                ["ما الشبكات التي يعرفها الراوتر؟","show ip route"],
                ["ما شبكات VLAN ومنافذها؟","show vlan brief"],
                ["ما منافذ Trunk؟","show interfaces trunk"],
                ["ما وضع VTP واسم المجال؟","show vtp status"],
                ["أي MAC على أي منفذ؟","show mac address-table"],
                ["هل المنفذ محميّ؟","show port-security interface f0/1"],
                ["ما العناوين التي وزّعها DHCP؟","show ip dhcp binding"],
                ["من جيران EIGRP؟","show ip eigrp neighbors"],
                ["أي أجهزة Cisco موصولة بي مباشرة؟","show cdp neighbors"],
                ["من هو Root Bridge؟ وأي منفذ يغلقه STP؟","show spanning-tree"],
                ["أي منافذ السويتش موصولة؟ وفي أي VLAN؟","show interfaces status"],
                ["ما التحويلات الحالية؟","show ip nat translations"],
                ["كم حزمة طابقت كل سطر في ACL؟","show access-lists"],
                ["من جيران OSPF؟","show ip ospf neighbor"],
              ],
            },
            {
              id: "m40-l06-p01-tb2", origin: "teacher-enrichment", type: "table", caption: "قراءة show ip interface brief", headers: ["Status","Protocol","المعنى"],
              columnDirs: ["ltr","ltr","rtl"],
              rows: [
                ["up","up","تعمل"],
                ["up","down","مشكلة في إعداد الطبقة 2"],
                ["down","down","لا كابل، أو الطرف الآخر مغلق"],
                ["administratively down","down","نسينا no shutdown"],
              ],
            },
            {
              id: "m40-l06-p01-l1", origin: "teacher-enrichment", type: "list", variant: "ordered", title: "ترتيب الفحص عندما يفشل ping", items: [
                { id: "i1", text: [{ text: "على الحاسوب: " }, { text: "ipconfig", style: "code" }, { text: ". هل العنوان والبوابة صحيحان؟" }] },
                { id: "i2", text: [{ text: "ping", style: "code" }, { text: " إلى البوابة. إذا فشل: افحص الكابل و VLAN والواجهة." }] },
                { id: "i3", text: [{ text: "show ip interface brief", style: "code" }, { text: " على الراوتر." }] },
                { id: "i4", text: [{ text: "show ip route", style: "code" }, { text: ": هل يعرف الراوتر الشبكة البعيدة؟" }] },
                { id: "i5", text: [{ text: "هل يوجد طريق للعودة على الراوتر الثاني؟" }] },
                { id: "i6", text: [{ text: "show access-lists", style: "code" }, { text: ": هل تمنع قائمة ما هذه البيانات؟" }] },
              ],
            },
            {
              id: "m40-l06-p01-w1", origin: "teacher-enrichment", type: "callout", kind: "clarification", spans: [{ text: "انتبه:", style: "strong" }, { text: " " }, { text: "show ip interface brief", style: "code" }, { text: " لا يعرض القناع. لرؤيته نكتب " }, { text: "show running-config", style: "code" }, { text: " أو " }, { text: "show interfaces g0/0", style: "code" }, { text: "." }],
            },
            {
              id: "m40-l06-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "matching", prompt: "صِل كل سؤال بالأمر المناسب:",
                left: [{"id":"l1","text":"ما منافذ Trunk؟"},{"id":"l2","text":"ما عناوين DHCP الموزّعة؟"},{"id":"l3","text":"ما الشبكات المعروفة؟"},{"id":"l4","text":"أي MAC على أي منفذ؟"}],
                right: [{"id":"r1","text":"show ip dhcp binding"},{"id":"r2","text":"show interfaces trunk"},{"id":"r3","text":"show mac address-table"},{"id":"r4","text":"show ip route"}],
                pairs: {"l1":"r2","l2":"r1","l3":"r4","l4":"r3"},
                feedback: { explanation: "كل أمر show يجيب عن سؤال واحد. احفظ السؤال مع الأمر." } },
              reviewPageId: "791381s-m25-l01-p03",
            },
          ],
        },
      ],
    },
  ],
};

export default content;
