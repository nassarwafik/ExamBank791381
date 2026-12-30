// Learning Materials — «أوراق تلخيص للمراجعة» (791381s), section 34 «التبديل و VLANs».
//
// Verbatim conversion of booklet PDF pages 101–104 (the section header box → an opener page; each numbered sub-topic →
// one reader page). Every converted block is origin:"book": nothing is added, removed or reworded; bold runs are `strong`,
// monospace runs are `code`, printed box labels are the callout titles.
//
// Enrichment (docs/enterprise-791381s-enrichment-plan.md, Phase 7): teacher-enrichment blocks (an interactive
// practice-table twin under each review table — the same table with one column turned into dropdowns —, visuals and CLI
// terminal simulations reused from course 791381 after checking their labels / commands against this section, and the
// end-of-unit «تدريبات الوحدة» lesson) are ADDED after the book blocks they explain. The book blocks stay verbatim —
// pinned by the book lock (bookLock.test.ts).

import type { ContentModule, ContentSource, PracticeTableSelectCell } from "../../types";
import type { CliExerciseConfig } from "../../../cli/types";

const CID = "791381s";
const src = (pdf: number, end?: number): ContentSource =>
  end ? { kind: "book", sourceId: CID, pdfPageStart: pdf, pdfPageEnd: end } : { kind: "book", sourceId: CID, pdfPageStart: pdf };
const EX = (exercise: CliExerciseConfig): Record<string, unknown> => ({ ...exercise });
/** A dropdown cell of a practice-table twin: `options` = the values the column takes in the booklet table. */
const sel = (options: readonly string[]) => (key: string): PracticeTableSelectCell => ({ kind: "select", options: [...options], key });
const TECH = sel(["Trunk (802.1Q)", "DMZ", "VPN"]);
const VTP = sel(["Server", "Client", "Transparent"]);
const STP = sel(["الهدف من STP", "الطريقة", "حالات المنافذ"]);
const METRO = sel(["Metro-Ethernet", "VLANs", "العلاقة بينهما"]);

const m34: ContentModule = {
  id: "791381s-m34",
  title: "التبديل و VLANs",
  order: 34,
  lessons: [
    {
      id: "791381s-m34-l00",
      title: "افتتاحية الوحدة",
      order: 0,
      pages: [
        {
          id: "791381s-m34-l00-p01",
          title: "التبديل و VLANs",
          order: 1,
          layout: "opener",
          source: src(101),
          blocks: [
            {
              id: "m34-l00-p01-opener", type: "unit-opener", origin: "book",
              unitLabel: "الملخص الشامل ④ · كتاب ص 245–250", unitNumber: "34", title: "التبديل و VLANs",
              subtitle: "VLAN وTrunk · أوضاع VTP · التوجيه بين VLANs · STP · Metro-Ethernet",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m34-l01",
      title: "التبديل و VLANs",
      order: 1,
      pages: [
        {
          id: "791381s-m34-l01-p01",
          title: "مفهوم VLANs و VTP",
          order: 1,
          source: src(101),
          blocks: [
            {
              id: "m34-l01-p01-def", type: "text", origin: "book",
              spans: [{ text: "VLAN = شبكة محلية افتراضية تقسّم السويتش إلى شبكات منطقية.", style: "strong" }],
            },
            {
              id: "m34-l01-p01-points", type: "list", origin: "book", variant: "plain",
              items: [
                { id: "m34-l01-p01-pt1", text: [{ text: "تقلّل حركة البث (Broadcast) وتزيد الأمان والتنظيم." }] },
                {
                  id: "m34-l01-p01-pt2",
                  text: [
                    { text: "النطاق من " },
                    { text: "1 إلى 4094", style: "strong" },
                    { text: "، و" },
                    { text: "VLAN 1", style: "strong" },
                    { text: " هي الافتراضية." },
                  ],
                },
                {
                  id: "m34-l01-p01-pt3",
                  text: [
                    { text: "VTP", style: "strong" },
                    { text: " يدير الـ VLANs عبر عدة سويتشات ضمن نفس " },
                    { text: "Domain", style: "strong" },
                    { text: "." },
                  ],
                },
              ],
            },
            {
              id: "m34-l01-p01-table", type: "table", origin: "book",
              headers: ["التقنية", "وظيفتها"],
              rows: [
                ["Trunk (802.1Q)", "ينقل عدة VLANs عبر كابل واحد."],
                ["DMZ", "تعزل السيرفرات العامة عن الشبكة الداخلية."],
                ["VPN", "شبكة آمنة (مشفّرة) عبر الإنترنت."],
              ],
            },
            {
              // ENRICHMENT: reuse of 791381/m04/trunk-multi-vlan — one cable carrying VLAN 10 / 20 / 30 (the same VLANs as the
              // trunk box on the next page).
              id: "m34-l01-p01-v-trunk", type: "visual", origin: "teacher-enrichment",
              visualId: "791381/m04/trunk-multi-vlan", motion: true,
              source: src(101),
              title: "مخطط: Trunk ينقل عدة VLANs عبر كابل واحد",
              alt: "مخطط متحرّك من قسمين. في الأعلى «Trunk: كابل واحد يحمل عدة VLAN»: كابل واحد بين Switch 1 و Switch 2 تسير عليه ثلاث حزم مكتوب عليها Tag 10 و Tag 20 و Tag 30، وتحته VLAN 10 · VLAN 20 · VLAN 30. في الأسفل «بدون Trunk: كابل منفصل لكل VLAN»: ثلاثة كوابل بين Switch 1 و Switch 2، واحد لكل من VLAN 10 و VLAN 20 و VLAN 30.",
              caption: "Trunk (802.1Q) ينقل عدة VLANs عبر كابل واحد.",
            },
          ],
        },
        {
          id: "791381s-m34-l01-p02",
          title: "أوامر VLAN و Trunk",
          order: 2,
          source: src(102),
          blocks: [
            { id: "m34-l01-p02-cli1-h", type: "heading", origin: "book", level: 4, text: "Switch CLI", dir: "ltr" },
            {
              id: "m34-l01-p02-cli1", type: "code", origin: "book", language: "cli", dir: "ltr",
              code: [
                "① Switch(config)# vlan 10",
                "② Switch(config-vlan)# name SALES",
                "③ Switch(config)# interface range fa0/1-10",
                "④ Switch(config-if-range)# switchport mode access",
                "⑤ Switch(config-if-range)# switchport access vlan 10",
              ].join("\n"),
            },
            {
              id: "m34-l01-p02-steps1", type: "list", origin: "book", variant: "ordered",
              items: [
                { id: "m34-l01-p02-a1", text: [{ text: "إنشاء VLAN رقم 10." }] },
                { id: "m34-l01-p02-a2", text: [{ text: "تسميتها SALES." }] },
                { id: "m34-l01-p02-a3", text: [{ text: "تحديد عدة منافذ معًا." }] },
                { id: "m34-l01-p02-a4", text: [{ text: "وضع " }, { text: "Access", style: "strong" }, { text: ": المنفذ لجهاز واحد وVLAN واحدة." }] },
                { id: "m34-l01-p02-a5", text: [{ text: "ربط المنافذ بـ VLAN 10." }] },
              ],
            },
            { id: "m34-l01-p02-cli2-h", type: "heading", origin: "book", level: 4, text: "Switch CLI · منفذ الربط", dir: "ltr" },
            {
              id: "m34-l01-p02-cli2", type: "code", origin: "book", language: "cli", dir: "ltr",
              code: [
                "① Switch(config)# interface g0/1",
                "② Switch(config-if)# switchport mode trunk",
                "③ Switch(config-if)# switchport trunk allowed vlan 10,20,30",
                "④ Switch(config-if)# switchport trunk native vlan 99",
              ].join("\n"),
            },
            {
              id: "m34-l01-p02-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "الرقم 99 يجب أن يكون نفسه على السويتشين", style: "strong" }, { text: "، وإلا تظهر الرسالة " }, { text: "Native VLAN mismatch", style: "code" }, { text: ". ونُنشئ VLAN 99 أولًا بالأمر " }, { text: "vlan 99", style: "code" }, { text: "." }],
            },
            {
              id: "m34-l01-p02-steps2", type: "list", origin: "book", variant: "ordered",
              items: [
                { id: "m34-l01-p02-b1", text: [{ text: "اختيار منفذ الربط." }] },
                { id: "m34-l01-p02-b2", text: [{ text: "وضع " }, { text: "Trunk", style: "strong" }, { text: " لنقل عدة VLANs." }] },
                { id: "m34-l01-p02-b3", text: [{ text: "تحديد الـ VLANs المسموح بمرورها." }] },
                { id: "m34-l01-p02-b4", text: [{ text: "تغيير الـ " }, { text: "Native VLAN", style: "strong" }, { text: " إلى 99 لأغراض الأمان." }] },
              ],
            },
            {
              // ENRICHMENT: CLI simulation — the booklet's «منفذ الربط» box exactly: ① interface g0/1 ② switchport mode trunk
              // ③ switchport trunk allowed vlan 10,20,30 ④ switchport trunk native vlan 99. (The first box is not simulated:
              // after interface range the simulator prints Switch(config-if)#, while the booklet prints Switch(config-if-range)#.)
              id: "m34-l01-p02-sim-trunk", type: "simulation", origin: "teacher-enrichment",
              simulationType: "cli-terminal", version: 1,
              title: "مثال موجّه: منفذ الربط g0/1 في وضع Trunk",
              description: "أنت في وضع الإعداد العام للسويتش. نفّذ أسطر صندوق «منفذ الربط» الأربعة بالترتيب. محاكاة تعليمية مبسّطة، ليست جهازًا حقيقيًا.",
              source: src(102),
              capabilities: { fullscreen: true, reset: true, interactive: true },
              fallback: { text: "المثال الموجّه: \u2066Switch(config)#\u2069 interface g0/1 ثم switchport mode trunk ثم switchport trunk allowed vlan 10,20,30 ثم switchport trunk native vlan 99." },
              config: EX({
                kind: "guided",
                device: "switch",
                startMode: "global",
                intro: "أنت في وضع الإعداد العام \u2066Switch(config)#\u2069. اجعل منفذ الربط g0/1 وصلة Trunk كما في الصندوق.",
                steps: [
                  { id: "s1", instruction: "اختر منفذ الربط g0/1", expect: { command: "interface", args: { interfaces: ["g0/1"] } }, success: "✓ أحسنت — الموجّه الآن \u2066Switch(config-if)#\u2069", hints: ["السطر ① في صندوق «منفذ الربط».", "interface ثم g0/1."] },
                  { id: "s2", instruction: "اجعله في وضع Trunk لنقل عدة VLANs", expect: { command: "switchport-mode", args: { mode: "trunk" } }, hints: ["السطر ② في الصندوق.", "switchport mode ثم trunk."] },
                  { id: "s3", instruction: "حدّد الـ VLANs المسموح بمرورها: 10 و 20 و 30", expect: { command: "switchport-trunk-allowed-vlan", args: { vlans: [10, 20, 30] } }, hints: ["السطر ③ في الصندوق: الكلمة allowed.", "switchport trunk allowed vlan 10,20,30"] },
                  { id: "s4", instruction: "غيّر الـ Native VLAN إلى 99 لأغراض الأمان", expect: { command: "switchport-trunk-native-vlan", args: { vlanId: 99 } }, hints: ["السطر ④ في الصندوق: الكلمة native.", "switchport trunk native vlan 99"] },
                ],
                completion: "✓ أحسنت — المنفذ g0/1 أصبح Trunk ينقل VLAN 10 و 20 و 30، والـ Native VLAN عليه 99 لأغراض الأمان.",
              }),
            },
            {
              id: "m34-l01-p02-clar2", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "القائمة 10,20,30 لا تحوي 99. إذا أردنا أن تمرّ بيانات VLAN 99 أيضًا نضيفها: " }, { text: "switchport trunk allowed vlan add 99", style: "code" }, { text: "." }],
            },
          ],
        },
        {
          id: "791381s-m34-l01-p03",
          title: "أوضاع وأوامر VTP",
          order: 3,
          source: src(103),
          blocks: [
            {
              id: "m34-l01-p03-table", type: "table", origin: "book",
              headers: ["الوضع", "الوصف"],
              rows: [
                ["Server", "يُنشئ ويعدّل ويحذف VLANs وينشرها."],
                ["Client", "يستقبل التحديثات فقط ولا يعدّل."],
                ["Transparent", "يحتفظ بإعداداته محليًا ويمرّر التحديثات."],
              ],
            },
            { id: "m34-l01-p03-cli-h", type: "heading", origin: "book", level: 4, text: "Switch CLI", dir: "ltr" },
            {
              id: "m34-l01-p03-cli", type: "code", origin: "book", language: "cli", dir: "ltr",
              code: [
                "① Switch(config)# vtp mode server",
                "② Switch(config)# vtp domain HFA",
                "③ Switch(config)# vtp password SA1234",
              ].join("\n"),
            },
            {
              // ENRICHMENT: CLI simulation — the booklet's box exactly: ① vtp mode server ② vtp domain HFA ③ vtp password SA1234.
              id: "m34-l01-p03-sim-vtp", type: "simulation", origin: "teacher-enrichment",
              simulationType: "cli-terminal", version: 1,
              title: "مثال موجّه: إعداد VTP",
              description: "أنت في وضع الإعداد العام للسويتش. نفّذ أسطر صندوق Switch CLI الثلاثة بالترتيب. محاكاة تعليمية مبسّطة، ليست جهازًا حقيقيًا.",
              source: src(103),
              capabilities: { fullscreen: true, reset: true, interactive: true },
              fallback: { text: "المثال الموجّه: \u2066Switch(config)#\u2069 vtp mode server ثم vtp domain HFA ثم vtp password SA1234." },
              config: EX({
                kind: "guided",
                device: "switch",
                startMode: "global",
                intro: "أنت في وضع الإعداد العام \u2066Switch(config)#\u2069. نفّذ أسطر الصندوق بالترتيب.",
                steps: [
                  { id: "s1", instruction: "اجعل السويتش في وضع Server", expect: { command: "vtp-mode", args: { mode: "server" } }, hints: ["السطر ① في الصندوق.", "vtp mode ثم server."] },
                  { id: "s2", instruction: "حدّد اسم الـ Domain: HFA", expect: { command: "vtp-domain", args: { name: "HFA" } }, hints: ["السطر ② في الصندوق.", "vtp domain ثم HFA."] },
                  { id: "s3", instruction: "حدّد كلمة المرور SA1234", expect: { command: "vtp-password", args: { password: "SA1234" } }, hints: ["السطر ③ في الصندوق.", "vtp password ثم SA1234."] },
                ],
                completion: "✓ أحسنت — السويتش Server في الـ Domain HFA بكلمة المرور SA1234. انتبه: يجب توحيد Domain و Password بين السويتشات حتى تصل التحديثات.",
              }),
            },
            {
              id: "m34-l01-p03-warning", type: "callout", origin: "book", kind: "warning", title: "انتبه",
              spans: [
                { text: "يجب توحيد " },
                { text: "Domain", style: "strong" },
                { text: " و" },
                { text: "Password", style: "strong" },
                { text: " بين السويتشات حتى تصل التحديثات." },
              ],
            },
          ],
        },
        {
          id: "791381s-m34-l01-p04",
          title: "التوجيه بين VLANs — Dot1Q",
          order: 4,
          source: src(103, 104),
          blocks: [
            { id: "m34-l01-p04-cli-h", type: "heading", origin: "book", level: 4, text: "Router CLI", dir: "ltr" },
            {
              id: "m34-l01-p04-cli", type: "code", origin: "book", language: "cli", dir: "ltr",
              code: [
                "① Router(config)# interface gi0/0",
                "② Router(config-if)# no shutdown",
                "③ Router(config)# interface gi0/0.10",
                "④ Router(config-subif)# encapsulation dot1Q 10",
                "⑤ Router(config-subif)# ip address 192.168.10.1 255.255.255.0",
              ].join("\n"),
            },
            {
              id: "m34-l01-p04-steps", type: "list", origin: "book", variant: "ordered",
              items: [
                { id: "m34-l01-p04-s1", text: [{ text: "اختيار المنفذ الفيزيائي." }] },
                { id: "m34-l01-p04-s2", text: [{ text: "تشغيله." }] },
                { id: "m34-l01-p04-s3", text: [{ text: "واجهة فرعية لـ VLAN 10." }] },
                { id: "m34-l01-p04-s4", text: [{ text: "ترميز 802.1Q لـ VLAN 10." }] },
                { id: "m34-l01-p04-s5", text: [{ text: "عنوان Gateway لأجهزة VLAN 10." }] },
              ],
            },
            {
              // ENRICHMENT: CLI simulation — the booklet's Router CLI box exactly: ① interface gi0/0 ② no shutdown
              // ③ interface gi0/0.10 ④ encapsulation dot1Q 10 ⑤ ip address 192.168.10.1 255.255.255.0.
              id: "m34-l01-p04-sim-dot1q", type: "simulation", origin: "teacher-enrichment",
              simulationType: "cli-terminal", version: 1,
              title: "مثال موجّه: الواجهة الفرعية gi0/0.10 لـ VLAN 10",
              description: "أنت في وضع الإعداد العام للراوتر. نفّذ أسطر صندوق Router CLI الخمسة بالترتيب. محاكاة تعليمية مبسّطة، ليست جهازًا حقيقيًا.",
              source: src(103, 104),
              capabilities: { fullscreen: true, reset: true, interactive: true },
              fallback: { text: "المثال الموجّه: \u2066Router(config)#\u2069 interface gi0/0 ثم no shutdown، ثم interface gi0/0.10 ثم encapsulation dot1Q 10 ثم ip address 192.168.10.1 255.255.255.0." },
              config: EX({
                kind: "guided",
                device: "router",
                startMode: "global",
                intro: "أنت في وضع الإعداد العام \u2066Router(config)#\u2069. نفّذ أسطر الصندوق بالترتيب.",
                steps: [
                  { id: "s1", instruction: "اختر المنفذ الفيزيائي gi0/0", expect: { command: "interface", args: { interfaces: ["g0/0"] } }, success: "✓ أحسنت — الموجّه الآن \u2066Router(config-if)#\u2069", hints: ["السطر ① في الصندوق.", "interface ثم gi0/0."] },
                  { id: "s2", instruction: "شغّل المنفذ", expect: { command: "no-shutdown" }, hints: ["السطر ② في الصندوق.", "no shutdown"] },
                  { id: "s3", instruction: "أنشئ الواجهة الفرعية لـ VLAN 10", expect: { command: "interface", args: { interfaces: ["g0/0.10"], sub: true } }, success: "✓ أحسنت — الموجّه الآن \u2066Router(config-subif)#\u2069", hints: ["السطر ③ في الصندوق: اسم المنفذ ثم نقطة ثم 10.", "interface gi0/0.10"] },
                  { id: "s4", instruction: "فعّل ترميز 802.1Q لـ VLAN 10", expect: { command: "encapsulation-dot1q", args: { vlanId: 10 } }, hints: ["السطر ④ في الصندوق.", "encapsulation dot1Q 10"] },
                  { id: "s5", instruction: "أعطِ الواجهة الفرعية عنوان Gateway لأجهزة VLAN 10", expect: { command: "ip-address", args: { address: "192.168.10.1", mask: "255.255.255.0" } }, hints: ["السطر ⑤ في الصندوق.", "ip address 192.168.10.1 255.255.255.0"] },
                ],
                completion: "✓ أحسنت — 192.168.10.1 أصبح عنوان Gateway لأجهزة VLAN 10. شرط أساسي: منفذ السويتش المتصل بالراوتر يجب أن يكون Trunk.",
              }),
            },
            {
              id: "m34-l01-p04-condition", type: "callout", origin: "book", kind: "summary", title: "شرط أساسي",
              spans: [
                { text: "المنفذ في السويتش المتصل بالراوتر يجب أن يكون " },
                { text: "Trunk", style: "strong" },
                { text: " (لا Access) لتمرير وسوم كل الـ VLANs." },
              ],
            },
            {
              id: "m34-l01-p04-clar1", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "للتوجيه بين شبكتين نحتاج واجهة فرعية ثانية: " }, { text: "interface gi0/0.20", style: "code" }, { text: " ثم " }, { text: "encapsulation dot1Q 20", style: "code" }, { text: " ثم " }, { text: "ip address 192.168.20.1 255.255.255.0", style: "code" }, { text: ". المثال الكامل في الوحدة 40." }],
            },
          ],
        },
        {
          id: "791381s-m34-l01-p05",
          title: "بروتوكول STP وسلوك السويتش",
          order: 5,
          source: src(104),
          blocks: [
            {
              id: "m34-l01-p05-table", type: "table", origin: "book",
              headers: ["العنصر", "الشرح"],
              rows: [
                ["الهدف من STP", "يمنع الحلقات (Loops) في الشبكة."],
                ["الطريقة", "اختيار Root Bridge وتعطيل المسارات الزائدة."],
                ["حالات المنافذ", "Blocking → Listening → Learning → Forwarding"],
              ],
            },
            {
              id: "m34-l01-p05-clar1", type: "callout", origin: "teacher-enrichment", revision: true, kind: "clarification",
              spans: [{ text: "يصبح Root Bridge السويتش صاحب " }, { text: "أصغر Bridge ID", style: "strong" }, { text: ": الأولوية أولًا (32768 في الأصل)، وإذا تساوت يفوز أصغر عنوان MAC." }],
            },
            {
              id: "m34-l01-p05-clar2", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "للفحص: " }, { text: "show spanning-tree", style: "code" }, { text: "، والسطر " }, { text: "This bridge is the root", style: "code" }, { text: " يعني أن هذا السويتش هو Root. لنجعله Root نصغّر أولويته: " }, { text: "spanning-tree vlan 1 priority 4096", style: "code" }, { text: "." }],
            },
            {
              // ENRICHMENT: reuse of 791381/m16/stp-loop-blocking — generic SW1 / SW2 / SW3 loop with one redundant path blocked.
              id: "m34-l01-p05-v-stp", type: "visual", origin: "teacher-enrichment",
              visualId: "791381/m16/stp-loop-blocking", motion: true,
              source: src(104),
              title: "مخطط: STP يمنع الحلقة",
              alt: "مخطط متحرّك لثلاثة سويتشات على شكل مثلث: SW1 في الأعلى، و SW2 في الأسفل على اليسار، و SW3 في الأسفل على اليمين. الرابط بين SW2 و SW3 أحمر متقطّع وعليه ✕: «رابط معطّل مؤقّتًا»، «منفذ محظور، والكابل في مكانه». حزمة تسير من SW2 إلى SW1 ثم إلى SW3 على «الطريق الفعّال»، ولا تمرّ على الرابط المعطّل.",
              caption: "STP يمنع الحلقات (Loops) بتعطيل المسارات الزائدة.",
            },
            {
              id: "m34-l01-p05-flooding", type: "callout", origin: "book", kind: "summary", title: "سلوك السويتش مع MAC غير معروف",
              spans: [
                { text: "عند استقبال إطار بعنوان MAC " },
                { text: "غير موجود", style: "strong" },
                { text: " في الجدول، يقوم السويتش بـ " },
                { text: "Flooding", style: "strong" },
                { text: ": يرسله لكل المنافذ عدا المصدر. وعندما يردّ الجهاز الهدف، يتعلّم السويتش العنوان ويضيفه إلى جدول MAC." },
              ],
            },
          ],
        },
        {
          id: "791381s-m34-l01-p06",
          title: "Metro-Ethernet و VLAN",
          order: 6,
          source: src(104),
          blocks: [
            {
              id: "m34-l01-p06-table", type: "table", origin: "book",
              headers: ["المفهوم", "الشرح"],
              rows: [
                ["Metro-Ethernet", "شبكة ألياف تربط عدة فروع أو مدارس بسرعات عالية."],
                ["VLANs", "تقسيم الشبكة منطقيًا داخل البنية نفسها للعزل."],
                ["العلاقة بينهما", "تُطبَّق VLANs في Metro-Ethernet للفصل بين العملاء."],
              ],
            },
            {
              id: "m34-l01-p06-idea", type: "callout", origin: "book", kind: "summary", title: "الفكرة",
              spans: [
                { text: "Metro-Ethernet يربط المواقع " },
                { text: "فيزيائيًا", style: "strong" },
                { text: "، وVLAN تفصلها " },
                { text: "منطقيًا", style: "strong" },
                { text: " داخل نفس البنية." },
              ],
            },
            {
              // ENRICHMENT: reuse of 791381/m28/metro-vlan-summary — the same physical / logical idea (generic branches A / B).
              id: "m34-l01-p06-v-metro", type: "visual", origin: "teacher-enrichment",
              visualId: "791381/m28/metro-vlan-summary", motion: false,
              source: src(104),
              title: "مخطط: Metro-Ethernet و VLAN",
              alt: "مخطط: «فرع 1 أو مدرسة» على اليسار و«فرع 2 أو مدرسة» على اليمين، تصل بينهما «ألياف Metro-Ethernet». داخل الألياف مساران منفصلان: «VLAN A للعميل A» بخط متصل و«VLAN B للعميل B» بخط متقطّع، وبينهما «لا يرى أحدهما الآخر». في الأسفل «الألياف: ربط فيزيائي واحد بين المواقع» و«VLAN: عزل منطقي لكل عميل داخلها».",
              caption: "Metro-Ethernet يربط المواقع فيزيائيًا، و VLAN تفصلها منطقيًا.",
            },
          ],
        },
      ],
    },
    {
      // «تدريبات الوحدة» — ADDED enrichment: an end-of-unit exercise page after the booklet's own pages. Every question is
      // answered by this section's printed tables / text / command boxes above (the explanation quotes it). The book pages
      // are unchanged (book lock).
      id: "791381s-m34-l02",
      title: "تدريبات الوحدة",
      order: 2,
      pages: [
        {
          id: "791381s-m34-l02-p01",
          title: "تدريبات الوحدة: التبديل و VLANs",
          order: 1,
          layout: "practice",
          source: src(101, 104),
          blocks: [
            {
              // ENRICHMENT: interactive twin of the table above — the «التقنية» column becomes dropdowns.
              id: "m34-l02-p01-t01", type: "practice-table", origin: "teacher-enrichment",
              caption: "املأ العمود «التقنية»: اختر التقنية المناسبة لكل وظيفة.",
              source: src(101),
              headers: ["التقنية", "وظيفتها"],
              rows: [
                [TECH("Trunk (802.1Q)"), "ينقل عدة VLANs عبر كابل واحد."],
                [TECH("DMZ"), "تعزل السيرفرات العامة عن الشبكة الداخلية."],
                [TECH("VPN"), "شبكة آمنة (مشفّرة) عبر الإنترنت."],
              ],
              columnDirs: ["ltr", "rtl"],
            },
            {
              // ENRICHMENT: interactive twin of the table above — the «الوضع» column becomes dropdowns.
              id: "m34-l02-p01-t02", type: "practice-table", origin: "teacher-enrichment",
              caption: "املأ العمود «الوضع»: اختر وضع VTP المناسب لكل وصف.",
              source: src(103),
              headers: ["الوضع", "الوصف"],
              rows: [
                [VTP("Server"), "يُنشئ ويعدّل ويحذف VLANs وينشرها."],
                [VTP("Client"), "يستقبل التحديثات فقط ولا يعدّل."],
                [VTP("Transparent"), "يحتفظ بإعداداته محليًا ويمرّر التحديثات."],
              ],
              columnDirs: ["ltr", "rtl"],
            },
            {
              // ENRICHMENT: interactive twin of the table above — the «العنصر» column becomes dropdowns.
              id: "m34-l02-p01-t03", type: "practice-table", origin: "teacher-enrichment",
              caption: "املأ العمود «العنصر»: اختر العنصر المناسب لكل شرح.",
              source: src(104),
              headers: ["العنصر", "الشرح"],
              rows: [
                [STP("الهدف من STP"), "يمنع الحلقات (Loops) في الشبكة."],
                [STP("الطريقة"), "اختيار Root Bridge وتعطيل المسارات الزائدة."],
                [STP("حالات المنافذ"), "Blocking → Listening → Learning → Forwarding"],
              ],
            },
            {
              // ENRICHMENT: interactive twin of the table above — the «المفهوم» column becomes dropdowns.
              id: "m34-l02-p01-t04", type: "practice-table", origin: "teacher-enrichment",
              caption: "املأ العمود «المفهوم»: اختر المفهوم المناسب لكل شرح.",
              source: src(104),
              headers: ["المفهوم", "الشرح"],
              rows: [
                [METRO("Metro-Ethernet"), "شبكة ألياف تربط عدة فروع أو مدارس بسرعات عالية."],
                [METRO("VLANs"), "تقسيم الشبكة منطقيًا داخل البنية نفسها للعزل."],
                [METRO("العلاقة بينهما"), "تُطبَّق VLANs في Metro-Ethernet للفصل بين العملاء."],
              ],
            },
            {
              id: "m34-l02-p01-q01", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "ما نطاق أرقام VLAN بحسب الصفحة؟",
                options: [{ id: "a", text: "من 0 إلى 255" }, { id: "b", text: "من 1 إلى 4094", correct: true }, { id: "c", text: "من 1 إلى 99" }, { id: "d", text: "من 100 إلى 199" }],
                feedback: { explanation: "النطاق من 1 إلى 4094، و VLAN 1 هي الافتراضية." },
              },
            },
            {
              id: "m34-l02-p01-q02", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "VLAN تزيد حركة البث (Broadcast) في الشبكة.", answer: false, feedback: { explanation: "VLAN تقلّل حركة البث (Broadcast) وتزيد الأمان والتنظيم." } },
            },
            {
              id: "m34-l02-p01-q03", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "matching", prompt: "صِل كل تقنية بوظيفتها:",
                left: [{ id: "trunk", text: "Trunk (802.1Q)" }, { id: "dmz", text: "DMZ" }, { id: "vpn", text: "VPN" }],
                right: [{ id: "r1", text: "شبكة آمنة (مشفّرة) عبر الإنترنت." }, { id: "r2", text: "ينقل عدة VLANs عبر كابل واحد." }, { id: "r3", text: "تعزل السيرفرات العامة عن الشبكة الداخلية." }],
                pairs: { trunk: "r2", dmz: "r3", vpn: "r1" },
                feedback: { explanation: "Trunk (802.1Q): ينقل عدة VLANs عبر كابل واحد · DMZ: تعزل السيرفرات العامة عن الشبكة الداخلية · VPN: شبكة آمنة (مشفّرة) عبر الإنترنت." },
              },
            },
            {
              id: "m34-l02-p01-q04", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "classify", prompt: "صنّف كل أمر من صندوقي الصفحة: منفذ Access أم منفذ الربط Trunk؟",
                groups: [{ id: "access", text: "منفذ Access" }, { id: "trunk", text: "منفذ Trunk" }],
                items: [
                  { id: "i1", text: "switchport mode access" },
                  { id: "i2", text: "switchport trunk allowed vlan 10,20,30" },
                  { id: "i3", text: "switchport access vlan 10" },
                  { id: "i4", text: "switchport mode trunk" },
                  { id: "i5", text: "switchport trunk native vlan 99" },
                ],
                assign: { i1: "access", i2: "trunk", i3: "access", i4: "trunk", i5: "trunk" },
                feedback: { explanation: "وضع Access: المنفذ لجهاز واحد وVLAN واحدة (switchport mode access ثم switchport access vlan 10). منفذ الربط Trunk لنقل عدة VLANs (switchport mode trunk ثم allowed vlan 10,20,30 ثم native vlan 99)." },
              },
            },
            {
              id: "m34-l02-p01-q05", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "لماذا نغيّر الـ Native VLAN إلى 99 على منفذ الربط؟",
                options: [{ id: "a", text: "لزيادة سرعة الكابل" }, { id: "b", text: "لأن VLAN 99 هي الافتراضية" }, { id: "c", text: "لأغراض الأمان", correct: true }],
                feedback: { explanation: "④ تغيير الـ Native VLAN إلى 99 لأغراض الأمان. (الافتراضية هي VLAN 1.)" },
              },
            },
            {
              id: "m34-l02-p01-q06", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "ordering", prompt: "رتّب أسطر الصندوق الأول: إنشاء VLAN 10 وربط المنافذ بها:",
                items: [
                  { id: "acc", text: "switchport access vlan 10" },
                  { id: "range", text: "interface range fa0/1-10" },
                  { id: "vlan", text: "vlan 10" },
                  { id: "mode", text: "switchport mode access" },
                  { id: "name", text: "name SALES" },
                ],
                order: ["vlan", "name", "range", "mode", "acc"],
                feedback: { explanation: "① vlan 10 (إنشاء VLAN رقم 10) ② name SALES (تسميتها) ③ interface range fa0/1-10 (تحديد عدة منافذ معًا) ④ switchport mode access ⑤ switchport access vlan 10 (ربط المنافذ بـ VLAN 10)." },
              },
            },
            {
              id: "m34-l02-p01-q07", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "أي وضع VTP يستقبل التحديثات فقط ولا يعدّل؟",
                options: [{ id: "a", text: "Client", correct: true }, { id: "b", text: "Server" }, { id: "c", text: "Transparent" }],
                feedback: { explanation: "Client: يستقبل التحديثات فقط ولا يعدّل. Server يُنشئ ويعدّل ويحذف VLANs وينشرها، و Transparent يحتفظ بإعداداته محليًا ويمرّر التحديثات." },
              },
            },
            {
              id: "m34-l02-p01-q08", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "يكفي توحيد الـ Domain بين السويتشات حتى تصل تحديثات VTP، ولو اختلفت الـ Password.", answer: false, feedback: { explanation: "انتبه: يجب توحيد Domain و Password بين السويتشات حتى تصل التحديثات." } },
            },
            {
              id: "m34-l02-p01-q09", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "أي سطر في صندوق Router CLI يعني «ترميز 802.1Q لـ VLAN 10»؟",
                options: [{ id: "a", text: "interface gi0/0.10" }, { id: "b", text: "no shutdown" }, { id: "c", text: "ip address 192.168.10.1 255.255.255.0" }, { id: "d", text: "encapsulation dot1Q 10", correct: true }],
                feedback: { explanation: "④ encapsulation dot1Q 10 = ترميز 802.1Q لـ VLAN 10. أما interface gi0/0.10 فهي الواجهة الفرعية، و ip address 192.168.10.1 هو عنوان Gateway لأجهزة VLAN 10." },
              },
            },
            {
              id: "m34-l02-p01-q10", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: { kind: "trueFalse", prompt: "في التوجيه بين VLANs يجب أن يكون منفذ السويتش المتصل بالراوتر في وضع Access.", answer: false, feedback: { explanation: "شرط أساسي: المنفذ في السويتش المتصل بالراوتر يجب أن يكون Trunk (لا Access) لتمرير وسوم كل الـ VLANs." } },
            },
            {
              id: "m34-l02-p01-q11", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "ordering", prompt: "رتّب حالات المنافذ في STP كما في الجدول:",
                items: [
                  { id: "learn", text: "Learning" },
                  { id: "fwd", text: "Forwarding" },
                  { id: "block", text: "Blocking" },
                  { id: "listen", text: "Listening" },
                ],
                order: ["block", "listen", "learn", "fwd"],
                feedback: { explanation: "حالات المنافذ: Blocking → Listening → Learning → Forwarding." },
              },
            },
            {
              id: "m34-l02-p01-q12", type: "practice", origin: "teacher-enrichment", reveal: true,
              question: {
                kind: "multipleChoice", prompt: "ماذا يفعل السويتش عند استقبال إطار بعنوان MAC غير موجود في جدوله؟",
                options: [{ id: "a", text: "يحذف الإطار فورًا" }, { id: "b", text: "Flooding: يرسله لكل المنافذ عدا المصدر", correct: true }, { id: "c", text: "يعيده إلى منفذ المصدر فقط" }, { id: "d", text: "يعطّل المنفذ بـ STP" }],
                feedback: { explanation: "عند استقبال إطار بعنوان MAC غير موجود في الجدول، يقوم السويتش بـ Flooding: يرسله لكل المنافذ عدا المصدر. وعندما يردّ الجهاز الهدف، يتعلّم السويتش العنوان ويضيفه إلى جدول MAC." },
              },
            },
            {
              id: "m34-l02-p01-rv1", origin: "teacher-enrichment", revision: true, type: "list", variant: "plain", title: "بعد التدريب", items: [
                { id: "i1", text: [{ text: "بطاقة المراجعة السريعة" }], pageId: "791381s-m39-l07-p05" },
                { id: "i2", text: [{ text: "أوامر عنوان السويتش (SVI)" }], pageId: "791381s-m40-l03-p05" },
                { id: "i3", text: [{ text: "تدريب إضافي ومراجعة" }], pageId: "791381s-m41-l02-p04" },
                { id: "i4", text: [{ text: "اقرأ الرسم: من هو Root Bridge؟" }], pageId: "791381s-m41-l08-p02" },
                { id: "i5", text: [{ text: "أين الخطأ؟ السويتش" }], pageId: "791381s-m41-l03-p01" },
                { id: "i6", text: [{ text: "الدرس الكامل وأسئلة البجروت" }], pageId: "791381s-m42-l06-p06" },
              ],
            },
          ],
        },
      ],
    },
  ],
};

export default m34;
