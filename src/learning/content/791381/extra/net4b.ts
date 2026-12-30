// NET4 — flows for the lessons on VLAN, trunk, inter-VLAN routing, access lists, port security and routing (m03, m04, m06, m23, m27).
// The book's own names and addresses are used where the page has them.
import type { Extra } from "./enrich";
import { ask, BROADCAST, dstMac, fields, flow, HOP, packet, srcMac, table } from "./flows.kit";

const A1 = "AA:AA:AA:AA:10:01", A2 = "AA:AA:AA:AA:10:02", G1 = "AA:AA:AA:AA:20:01";
const RT = "BB:BB:BB:BB:BB:01";

const vlanPorts = (mark?: number) => table("منافذ السويتش", ["المنفذ", "الجهاز", "VLAN"], [["F0/1", "Pc1-ADMIN", "10"], ["F0/2", "Pc2-ADMIN", "10"], ["F0/11", "Pc1-GAZ", "20"], ["F0/12", "Pc2-GAZ", "20"]], mark);
const vlan = flow(
  "m03-l02-p04-k01", "تتبّع الرزمة: ماذا تفصل VLAN؟",
  "أجهزة جدول الكتاب على سويتش واحد. قارن رسالة داخل VLAN 10 ورسالة بث ورسالة من VLAN 10 إلى VLAN 20.",
  "داخل VLAN 10 تصل الرسالة مباشرةً. رسالة البث من Pc1-ADMIN تصل إلى Pc2-ADMIN فقط، لا إلى جهازي المحاسبة. ومن VLAN 10 إلى VLAN 20 لا تصل الرسالة من دون راوتر.",
  {
    height: 215,
    zones: [{ label: "VLAN 10 (ADMIN)", x: 6, y: 6, w: 112, h: 203 }, { label: "VLAN 20 (GAZ)", x: 242, y: 6, w: 112, h: 203 }],
    nodes: [
      { id: "a1", kind: "pc", label: "Pc1", sub: ["192.168.10.1"], x: 60, y: 50 },
      { id: "a2", kind: "pc", label: "Pc2", sub: ["192.168.10.2"], x: 60, y: 150 },
      { id: "sw", kind: "switch", label: "Switch", x: 180, y: 100 },
      { id: "g1", kind: "pc", label: "Pc1-GAZ", sub: ["192.168.20.1"], x: 300, y: 50 },
      { id: "g2", kind: "pc", label: "Pc2-GAZ", sub: ["192.168.20.2"], x: 300, y: 150 },
    ],
    links: [{ a: "sw", b: "a1", aPort: "F0/1" }, { a: "sw", b: "a2", aPort: "F0/2" }, { a: "sw", b: "g1", aPort: "F0/11" }, { a: "sw", b: "g2", aPort: "F0/12" }],
    scenarios: [
      {
        id: "same", label: "داخل VLAN 10",
        steps: [
          { at: "a1", to: ["sw"], message: "إلى Pc2-ADMIN", fields: fields([[srcMac, A1], [dstMac, A2]]), note: "الإطار يدخل من F0/1، وهذا المنفذ في VLAN 10.", table: vlanPorts(0) },
          { at: "sw", to: ["a2"], note: "المنفذ F0/2 في VLAN 10 أيضًا، فيمرّر السويتش الإطار.", table: vlanPorts(1), end: "delivered" },
        ],
      },
      {
        id: "bcast", label: "رسالة بث",
        steps: [
          { at: "a1", to: ["sw"], message: "Broadcast", fields: fields([[srcMac, A1], [dstMac, BROADCAST]]), note: "Pc1-ADMIN يرسل رسالة إلى الجميع.", table: vlanPorts(0) },
          { at: "sw", to: ["a2"], note: "السويتش يرسل البث إلى منافذ VLAN 10 فقط. جهازا المحاسبة لا يصلهما شيء.", table: vlanPorts(1), ask: ask("إلى كم جهاز تصل رسالة البث؟", ["جهاز واحد: Pc2-ADMIN", "ثلاثة أجهزة", "لا أحد"], 0, "البث يبقى داخل VLAN التي خرج منها."), end: "delivered" },
        ],
      },
      {
        id: "cross", label: "خلل: إلى VLAN 20",
        steps: [
          { at: "a1", note: "يريد Pc1-ADMIN الوصول إلى 192.168.20.1. هذه شبكة أخرى، فيحتاج إلى بوابة. لا راوتر في هذه الشبكة، فلا بوابة.", ask: ask("الأجهزة على السويتش نفسه. هل تصل الرسالة إلى Pc1-GAZ؟", ["نعم، السويتش واحد", "لا، يلزم راوتر"], 1, "كل VLAN شبكة منفصلة. السويتش من الطبقة الثانية لا ينقل بين شبكتين."), end: "dropped" },
        ],
        repair: { symptom: "الأجهزة داخل كل VLAN تتواصل، ولا تواصل بين الإدارة والمحاسبة.", cause: "الانتقال بين VLAN يحتاج إلى توجيه: راوتر (Router on a Stick) أو سويتش من الطبقة الثالثة.", commands: ["Switch(config)# interface g0/1", "Switch(config-if)# switchport mode trunk", "Router(config)# interface g0/0", "Router(config-if)# no shutdown", "Router(config-if)# interface g0/0.10", "Router(config-subif)# encapsulation dot1Q 10", "Router(config-subif)# ip address 192.168.10.254 255.255.255.0", "Router(config-subif)# interface g0/0.20", "Router(config-subif)# encapsulation dot1Q 20", "Router(config-subif)# ip address 192.168.20.254 255.255.255.0"], check: "اكتب في كل جهاز بوابة شبكته (‎.254)، ثم أرسل ping من 192.168.10.1 إلى 192.168.20.1. الأوامر مشروحة في وحدة Trunk و Router on a Stick." },
      },
    ],
    challenge: ask("نُقل كابل Pc2-GAZ خطأً إلى منفذ في VLAN 10 وبقي عنوانه 192.168.20.2. هل يصل إلى Pc1-GAZ؟", ["نعم، العنوان من شبكة المحاسبة", "لا، منفذه الآن في VLAN 10"], 1, "VLAN يحدّدها المنفذ لا عنوان IP. البث وسؤال ARP لن يصلا إلى VLAN 20."),
    limits: "كل الأجهزة هنا على سويتش واحد.",
  });

const tag = (v: string, changed?: boolean) => (changed ? { name: "802.1Q Tag", value: v, changed: true as const } : { name: "802.1Q Tag", value: v });
const trunk = flow(
  "m04-l01-p03-k01", "تتبّع الرزمة: العلامة على وصلة Trunk",
  "إطار من VLAN 20 يعبر من سويتش إلى سويتش. راقب متى تُضاف العلامة ومتى تُنزع، ثم خللًا شائعًا.",
  "الإطار يخرج من الحاسوب بلا علامة. السويتش الأول يضيف علامة VLAN 20 قبل إرساله على وصلة Trunk، والسويتش الثاني يقرأ العلامة ثم ينزعها ويرسل الإطار إلى جهاز في VLAN 20. إن لم يكن الطرفان Trunk لا تعبر كل شبكات VLAN.",
  {
    height: 190,
    nodes: [
      { id: "p1", kind: "pc", label: "PC1", sub: ["VLAN 10"], x: 44, y: 40 },
      { id: "p2", kind: "pc", label: "PC2", sub: ["VLAN 20"], x: 44, y: 140 },
      { id: "s1", kind: "switch", label: "SW1", x: 118, y: 90 },
      { id: "s2", kind: "switch", label: "SW2", x: 242, y: 90 },
      { id: "p3", kind: "pc", label: "PC3", sub: ["VLAN 10"], x: 316, y: 40 },
      { id: "p4", kind: "pc", label: "PC4", sub: ["VLAN 20"], x: 316, y: 140 },
    ],
    links: [{ a: "p1", b: "s1" }, { a: "p2", b: "s1" }, { a: "s1", b: "s2", kind: "trunk", label: "Trunk" }, { a: "s2", b: "p3" }, { a: "s2", b: "p4" }],
    scenarios: [
      {
        id: "ok", label: "Trunk من الجهتين",
        steps: [
          { at: "p2", to: ["s1"], message: "إطار من PC2 إلى PC4", fields: [tag("—")], note: "الحاسوب لا يعرف VLAN. يرسل إطارًا عاديًّا بلا علامة." },
          { at: "s1", to: ["s2"], message: "إطار من PC2 إلى PC4", fields: [tag("VLAN 20", true)], note: "دخل الإطار من منفذ في VLAN 20، فيضيف SW1 علامة فيها الرقم 20 قبل إرساله على Trunk.", ask: ask("من يضيف العلامة؟", ["الحاسوب PC2", "السويتش SW1"], 1, "العلامة تُضاف عند الخروج على Trunk، ولا علاقة للحاسوب بها.") },
          { at: "s2", note: "SW2 يقرأ العلامة، فيعرف أن الإطار يخصّ VLAN 20 ولا يرسله إلى منافذ VLAN 10." },
          { at: "s2", to: ["p4"], message: "إطار من PC2 إلى PC4", fields: [tag("—", true)], note: "ينزع العلامة ويرسل الإطار إلى PC4 عاديًّا.", ask: ask("هل تصل العلامة إلى PC4؟", ["نعم", "لا"], 1, "منفذ Access يرسل إلى الجهاز إطارًا بلا علامة."), end: "delivered" },
        ],
      },
      {
        id: "bad", label: "خلل: طرف واحد Access",
        steps: [
          { at: "p2", to: ["s1"], message: "إطار من PC2 إلى PC4", fields: [tag("—")], note: "منفذ SW1 مضبوط Trunk، ومنفذ SW2 المقابل بقي Access في VLAN 1." },
          { at: "s1", to: ["s2"], message: "إطار من PC2 إلى PC4", fields: [tag("VLAN 20", true)], note: "SW1 يرسل الإطار وعليه علامة VLAN 20." },
          { at: "s2", note: "المنفذ في SW2 من نوع Access في VLAN 1، فلا يقبل إطارًا يحمل علامة VLAN 20 ويحذفه.", ask: ask("ماذا يفعل SW2 بالإطار؟", ["يمرّره إلى PC4", "يحذفه"], 1, "منفذ Access لا يحمل إلا شبكة VLAN واحدة."), end: "dropped" },
        ],
        repair: { symptom: "الأجهزة على كل سويتش تتواصل، ولا تواصل بين السويتشين في VLAN نفسها.", cause: "طرف Trunk وطرف Access على الكابل نفسه.", commands: ["SW2(config)# interface g0/1", "SW2(config-if)# switchport mode trunk", "SW2(config-if)# end", "SW2# show interfaces trunk"], check: "يظهر المنفذ g0/1 في show interfaces trunk على السويتشين، و VLAN 10 و 20 في سطر الشبكات المسموحة." },
      },
    ],
    challenge: ask("خمس شبكات VLAN بين سويتشين. كم كابلًا يلزم بلا Trunk، وكم مع Trunk؟", ["5 بلا Trunk، و 1 معه", "1 في الحالتين", "10 بلا Trunk، و 2 معه"], 0, "بلا Trunk كابل لكل VLAN. مع Trunk يحمل كابل واحد الخمس، والعلامة تفرّق بينها."),
    limits: "إطارات Native VLAN (وهي 1 في البداية) تعبر Trunk بلا علامة، ولا تظهر هنا.",
  });

const subif = (mark?: number) => table("واجهات الراوتر", ["الواجهة", "VLAN", "العنوان"], [["g0/0.10", "10", "192.168.10.254"], ["g0/0.20", "20", "192.168.20.254"]], mark);
const tagged = (v: string) => [["802.1Q Tag", v]] as const;
const stick = flow(
  "m04-l02-p04-k01", "تتبّع الرزمة: من VLAN 10 إلى VLAN 20",
  "الرزمة تذهب إلى الراوتر وتعود على الكابل نفسه. راقب العلامة وعنواني MAC و TTL.",
  "الرزمة من 192.168.10.1 تذهب إلى البوابة 192.168.10.254 بعلامة VLAN 10. الراوتر يستقبلها على g0/0.10 ويخرجها من g0/0.20 بعلامة VLAN 20 وعنواني MAC جديدين و TTL أقلّ بواحد، ثم يوصلها السويتش إلى 192.168.20.1.",
  {
    height: 200,
    nodes: [
      { id: "r", kind: "router", label: "Router", x: 180, y: 35 },
      { id: "sw", kind: "switch", label: "Switch", x: 180, y: 120 },
      { id: "a1", kind: "pc", label: "PC-10", sub: ["192.168.10.1"], x: 55, y: 160 },
      { id: "g1", kind: "pc", label: "PC-20", sub: ["192.168.20.1"], x: 305, y: 160 },
    ],
    links: [{ a: "r", b: "sw", kind: "trunk", aPort: "g0/0", label: "Trunk" }, { a: "sw", b: "a1" }, { a: "sw", b: "g1" }],
    scenarios: [
      {
        id: "ok", label: "الإعداد كامل",
        steps: [
          { at: "a1", to: ["sw"], message: "إلى 192.168.20.1", fields: packet(A1, RT, "192.168.10.1", "192.168.20.1", 128, [], tagged("—")), note: "الوجهة في شبكة أخرى، فيرسل الحاسوب إلى MAC البوابة 192.168.10.254." },
          { at: "sw", to: ["r"], message: "إلى 192.168.20.1", fields: packet(A1, RT, "192.168.10.1", "192.168.20.1", 128, ["802.1Q Tag"], tagged("VLAN 10")), note: "السويتش يضيف علامة VLAN 10 ويرسل على Trunk.", ask: ask("بأيّ علامة تصل الرزمة إلى الراوتر؟", ["VLAN 10", "VLAN 20", "بلا علامة"], 0, "العلامة هي VLAN المنفذ الذي دخلت منه: شبكة المرسل.") },
          { at: "r", note: "العلامة 10 تعني الواجهة الفرعية g0/0.10. الوجهة 192.168.20.1 في الشبكة المتصلة بـ g0/0.20.", table: subif(1), ask: ask("من أيّ واجهة تخرج الرزمة؟", ["g0/0.10", "g0/0.20"], 1, "عنوان الوجهة في الشبكة 192.168.20.0، وهي شبكة g0/0.20.") },
          { at: "r", to: ["sw"], message: "إلى 192.168.20.1", fields: packet(RT, G1, "192.168.10.1", "192.168.20.1", 127, [...HOP, "802.1Q Tag"], tagged("VLAN 20")), note: "تعود على الكابل نفسه بعلامة VLAN 20، بعنواني MAC جديدين، و TTL أقلّ بواحد.", table: subif(1) },
          { at: "sw", to: ["g1"], message: "إلى 192.168.20.1", fields: packet(RT, G1, "192.168.10.1", "192.168.20.1", 127, ["802.1Q Tag"], tagged("—")), note: "السويتش ينزع العلامة ويوصلها إلى جهاز VLAN 20.", end: "delivered" },
        ],
      },
      {
        id: "bad", label: "خلل: العلامة ناقصة",
        steps: [
          { at: "a1", to: ["sw"], message: "إلى 192.168.20.1", fields: packet(A1, RT, "192.168.10.1", "192.168.20.1", 128, [], tagged("—")), note: "أُعدّت g0/0.10 فقط. كُتب interface g0/0.20 ولم يُكتب encapsulation ولا عنوان." },
          { at: "sw", to: ["r"], message: "إلى 192.168.20.1", fields: packet(A1, RT, "192.168.10.1", "192.168.20.1", 128, ["802.1Q Tag"], tagged("VLAN 10")), note: "تصل الرزمة إلى الراوتر كالمعتاد." },
          { at: "r", note: "لا واجهة للراوتر في الشبكة 192.168.20.0، فلا مسار إليها، ويحذف الرزمة.", table: table("واجهات الراوتر", ["الواجهة", "VLAN", "العنوان"], [["g0/0.10", "10", "192.168.10.254"], ["g0/0.20", "—", "unassigned"]], 1), ask: ask("هل ينجح ping من PC-10 إلى البوابة 192.168.10.254؟", ["نعم", "لا"], 0, "g0/0.10 كاملة. الخلل في جهة VLAN 20 فقط."), end: "dropped" },
        ],
        repair: { symptom: "كل جهاز في VLAN 10 يصل إلى بوابته، ولا يصل إلى VLAN 20.", cause: "الواجهة الفرعية g0/0.20 بلا encapsulation وبلا عنوان. في Cisco IOS يُكتب encapsulation أوّلًا، وإلا يرفض الجهاز أمر ip address.", commands: ["Router(config)# interface g0/0.20", "Router(config-subif)# encapsulation dot1Q 20", "Router(config-subif)# ip address 192.168.20.254 255.255.255.0"], check: "show ip interface brief: الواجهتان up/up بعنوانيهما. ثم ping من 192.168.10.1 إلى 192.168.20.1." },
      },
    ],
    challenge: ask("كل واجهات g0/0.10 و g0/0.20 سليمة، و show ip interface brief يعرضها administratively down. ما الأمر الناقص؟", ["no shutdown على g0/0", "switchport mode trunk على الراوتر", "vlan 20 على الراوتر"], 0, "الواجهات الفرعية تتبع الواجهة الأساسية. حين تكون g0/0 مغلقة تُغلق كلّها."),
    limits: "لا تظهر أسئلة ARP التي تسبق الإرسال.",
  });

const RN = {
  height: 120,
  nodes: [
    { id: "p1", kind: "pc" as const, label: "PC1", sub: ["192.168.1.10"], x: 45, y: 50 },
    { id: "r1", kind: "router" as const, label: "R1", sub: ["10.0.0.1"], x: 135, y: 50 },
    { id: "r2", kind: "router" as const, label: "R2", sub: ["10.0.0.2"], x: 225, y: 50 },
    { id: "p2", kind: "pc" as const, label: "PC2", sub: ["192.168.2.20"], x: 314, y: 50 },
  ],
  links: [{ a: "p1", b: "r1" }, { a: "r1", b: "r2" }, { a: "r2", b: "p2" }],
};
const routes = (r: string, rows: string[][], mark?: number) => table("جدول التوجيه في " + r, ["النوع", "الشبكة", "عبر"], rows, mark);
const ping = (src: string, dst: string, t: number, changed: string[] = []) => fields([["Source IP", src], ["Destination IP", dst], ["TTL", String(t)]], changed);
const R1F = [["C", "192.168.1.0/24", "g0/0"], ["C", "10.0.0.0/30", "g0/1"], ["S", "192.168.2.0/24", "10.0.0.2"]];
const R2F = [["C", "192.168.2.0/24", "g0/0"], ["C", "10.0.0.0/30", "g0/1"], ["S", "192.168.1.0/24", "10.0.0.1"]];
const st = flow(
  "m27-l01-p02-k01", "تتبّع الرزمة: المسار الثابت والمسار الراجع",
  "كل راوتر يقرّر من جدوله وحده. شاهد الطريق ذهابًا وإيابًا، ثم خللًا يخفي نفسه: الذهاب يعمل والعودة لا.",
  "R1 يحتاج مسارًا إلى 192.168.2.0 عبر 10.0.0.2، و R2 يحتاج مسارًا إلى 192.168.1.0 عبر 10.0.0.1. إن كُتب الأول فقط يصل الطلب ولا يعود الردّ، فيفشل ping.",
  {
    ...RN,
    scenarios: [
      {
        id: "ok", label: "مساران",
        steps: [
          { at: "p1", to: ["r1"], message: "Echo Request", fields: ping("192.168.1.10", "192.168.2.20", 128), note: "PC1 يرسل ping إلى PC2، والوجهة في شبكة أخرى، فتذهب إلى البوابة R1." },
          { at: "r1", to: ["r2"], message: "Echo Request", fields: ping("192.168.1.10", "192.168.2.20", 127, ["TTL"]), note: "R1 يبحث عن 192.168.2.0 فيجد مسارًا ثابتًا (S) عبر 10.0.0.2.", table: routes("R1", R1F, 2), ask: ask("أيّ سطر يستعمله R1؟", ["C 192.168.1.0/24", "C 10.0.0.0/30", "S 192.168.2.0/24"], 2, "الوجهة 192.168.2.20 تقع في 192.168.2.0/24 فقط.") },
          { at: "r2", to: ["p2"], message: "Echo Request", fields: ping("192.168.1.10", "192.168.2.20", 126, ["TTL"]), note: "الشبكة متصلة مباشرةً بـ R2 (C)، فيوصل الرزمة.", table: routes("R2", R2F, 0) },
          { at: "p2", to: ["r2"], message: "Echo Reply", fields: ping("192.168.2.20", "192.168.1.10", 128), note: "PC2 يردّ. الردّ رزمة جديدة تحتاج طريقها الخاص." },
          { at: "r2", to: ["r1"], message: "Echo Reply", fields: ping("192.168.2.20", "192.168.1.10", 127, ["TTL"]), note: "R2 يجد مسارًا ثابتًا إلى 192.168.1.0 عبر 10.0.0.1.", table: routes("R2", R2F, 2) },
          { at: "r1", to: ["p1"], message: "Echo Reply", fields: ping("192.168.2.20", "192.168.1.10", 126, ["TTL"]), note: "وصل الردّ، فينجح ping.", table: routes("R1", R1F, 0), end: "delivered" },
        ],
      },
      {
        id: "oneway", label: "خلل: لا مسار راجع",
        steps: [
          { at: "p1", to: ["r1"], message: "Echo Request", fields: ping("192.168.1.10", "192.168.2.20", 128), note: "كُتب المسار الثابت في R1 فقط." },
          { at: "r1", to: ["r2"], message: "Echo Request", fields: ping("192.168.1.10", "192.168.2.20", 127, ["TTL"]), note: "R1 يعرف الطريق.", table: routes("R1", R1F, 2) },
          { at: "r2", to: ["p2"], message: "Echo Request", fields: ping("192.168.1.10", "192.168.2.20", 126, ["TTL"]), note: "الطلب وصل إلى PC2 فعلًا." },
          { at: "p2", to: ["r2"], message: "Echo Reply", fields: ping("192.168.2.20", "192.168.1.10", 128), note: "PC2 يردّ إلى بوابته R2." },
          { at: "r2", note: "لا سطر في جدول R2 للشبكة 192.168.1.0، فيحذف الردّ.", table: routes("R2", R2F.slice(0, 2)), ask: ask("ماذا يرى المستخدم على PC1؟", ["Reply from 192.168.2.20", "Request timed out"], 1, "الطلب وصل، والردّ لم يعد. المستخدم يرى فشلًا كاملًا."), end: "dropped" },
        ],
        repair: { symptom: "ping من PC1 يعيد Request timed out، مع أن R1 يملك المسار.", cause: "R2 لا يعرف شبكة PC1. الاتصال يحتاج طريقًا في الاتجاهين.", commands: ["R2(config)# ip route 192.168.1.0 255.255.255.0 10.0.0.1", "R2(config)# end", "R2# show ip route"], check: "يظهر في R2 سطر يبدأ بـ S للشبكة 192.168.1.0/24، ثم ينجح ping." },
      },
    ],
    challenge: ask("ما الأمر الذي يكتبه مدير R1 ليصل إلى 192.168.2.0/24؟", ["ip route 192.168.2.0 255.255.255.0 10.0.0.2", "ip route 192.168.2.0 0.0.0.255 10.0.0.2", "ip route 192.168.1.0 255.255.255.0 10.0.0.2"], 0, "شبكة الوجهة، ثم القناع العادي لا المقلوب، ثم عنوان الراوتر التالي."),
    limits: "تظهر عناوين IP و TTL فقط. عنوانا MAC يتغيّران في كل شبكة.",
  });

const ospfF = (type: string, more: [string, string][]) => fields([["OSPF", type], ...more]);
const ospf = flow(
  "m27-l02-p02-k01", "تتبّع الرزمة: كيف يتعارف راوتران في OSPF؟",
  "مثال الكتاب بين R1 و R2: التعارف أوّلًا، ثم تبادل المعلومات، ثم حساب المسار. بعده خلل في رقم المنطقة.",
  "كل راوتر يرسل Hello. إن توافقت المنطقة والمؤقّتات والشبكة يصبحان جارين، ثم يتبادلان وصف الشبكات (LSA)، ويحسب كل واحد أقصر طريق ويضيف سطرًا يبدأ بـ O. رقم العملية محلّي ولا يلزم أن يتطابق. رقم المنطقة يجب أن يتطابق.",
  {
    ...RN,
    scenarios: [
      {
        id: "ok", label: "المنطقة نفسها",
        steps: [
          { at: "r1", to: ["r2"], message: "Hello من R1", fields: ospfF("Hello", [["Destination IP", "224.0.0.5"], ["Area", "0"], ["Timers", "10 / 40"]]), note: "R1 يعلن عن نفسه برسالة Hello كل 10 ثوانٍ إلى العنوان المخصّص لراوترات OSPF." },
          { at: "r2", to: ["r1"], message: "Hello من R2", fields: ospfF("Hello", [["Destination IP", "224.0.0.5"], ["Area", "0"], ["Timers", "10 / 40"]]), note: "R2 يرسل Hello أيضًا، ويذكر أنه سمع R1. المنطقة والمؤقّتات متوافقة، فيصبحان جارين.", ask: ask("أيّ قيمة يجب أن تتطابق حتى يصبح الراوتران جارين؟", ["رقم العملية (process-id)", "رقم المنطقة (area)", "اسم الراوتر"], 1, "رقم العملية محلّي لكل راوتر. كتابته متساويًا ترتيب جيّد وليس شرطًا.") },
          { at: "r1", to: ["r2"], message: "Link State Update من R1", fields: ospfF("LSU", [["الشبكات", "192.168.1.0/24, 10.0.0.0/30"]]), note: "R1 يصف شبكاته المتصلة، لا جدول التوجيه كاملًا." },
          { at: "r2", to: ["r1"], message: "Link State Update من R2", fields: ospfF("LSU", [["الشبكات", "192.168.2.0/24, 10.0.0.0/30"]]), note: "R2 يصف شبكاته. عند الراوترين الآن الخريطة نفسها." },
          { at: "r1", note: "R1 يحسب أقصر طريق (خوارزمية SPF) ويضيف سطرًا من نوع O.", table: routes("R1", [["C", "192.168.1.0/24", "g0/0"], ["C", "10.0.0.0/30", "g0/1"], ["O", "192.168.2.0/24", "10.0.0.2"]], 2), ask: ask("بأيّ حرف يبدأ المسار الذي تعلّمه R1؟", ["S", "O", "C"], 1, "O يعني OSPF. الحرف S للثابت و C للمتصل مباشرةً."), end: "delivered" },
        ],
      },
      {
        id: "area", label: "خلل: منطقتان مختلفتان",
        steps: [
          { at: "r1", to: ["r2"], message: "Hello من R1", fields: ospfF("Hello", [["Area", "0"]]), note: "R1 يعلن الوصلة 10.0.0.0/30 في area 0." },
          { at: "r2", to: ["r1"], message: "Hello من R2", fields: ospfF("Hello", [["Area", "1"]]), note: "R2 كتب الوصلة نفسها في area 1." },
          { at: "r1", note: "رقم المنطقة لا يتطابق، فيهمل كل راوتر Hello من الآخر. لا جيرة ولا مسارات O.", ask: ask("هل ينجح ping من R1 إلى 10.0.0.2؟", ["نعم", "لا"], 0, "العنوانان في شبكة متصلة مباشرةً، فلا حاجة إلى OSPF. لذلك لا يكفي ping بين الراوترين لإثبات أن OSPF يعمل."), end: "dropped" },
        ],
        repair: { symptom: "ping بين الراوترين ينجح، ولا يظهر أيّ مسار O، و show ip ospf neighbor فارغ.", cause: "الوصلة نفسها كُتبت في منطقتين مختلفتين.", commands: ["R2(config)# router ospf 1", "R2(config-router)# no network 10.0.0.0 0.0.0.3 area 1", "R2(config-router)# network 10.0.0.0 0.0.0.3 area 0", "R2(config-router)# end", "R2# show ip ospf neighbor"], check: "تظهر الجيرة بالحالة FULL، وسطر O في show ip route." },
      },
    ],
    challenge: ask("في R1 كُتب router ospf 1، وفي R2 كُتب router ospf 5، والمنطقة 0 في الاثنين. هل يصبحان جارين؟", ["نعم", "لا"], 0, "رقم العملية محلّي. المنطقة متطابقة، وهذا ما يلزم مع توافق الشبكة والمؤقّتات."),
    limits: "حُذفت مراحل وسطى من تبادل قواعد البيانات، والأوصاف مختصرة.",
  });

const aclTable = (rows: string[][], mark?: number) => table("القائمة على R1", ["السطر", "القاعدة"], rows, mark);
const ACLNET = {
  height: 190,
  nodes: [
    { id: "a", kind: "pc" as const, label: "PC-A", sub: ["192.168.1.10"], x: 48, y: 40 },
    { id: "b", kind: "pc" as const, label: "PC-B", sub: ["192.168.2.10"], x: 48, y: 140 },
    { id: "r", kind: "router" as const, label: "R1", x: 185, y: 90 },
    { id: "s", kind: "server" as const, label: "Server", sub: ["192.168.3.5"], x: 312, y: 90 },
  ],
  links: [{ a: "a", b: "r" }, { a: "b", b: "r" }, { a: "r", b: "s", aPort: "g0/0" }],
};
const STD = [["1", "permit 192.168.1.0 0.0.0.255"], ["—", "deny any (ضمنيّ)"]];
const stdAcl = flow(
  "m06-l01-p03-k01", "تتبّع الرزمة: قائمة قياسية سطرًا سطرًا",
  "أوامر الكتاب نفسها على g0/0 في الاتجاه out. جهاز مسموح وجهاز لا يذكره أيّ سطر.",
  "القائمة 10 تسمح للشبكة 192.168.1.0. رزمة PC-A تطابق السطر الأول فتمرّ. رزمة PC-B لا تطابق أيّ سطر، فتمنعها القاعدة الضمنية deny any في آخر كل قائمة.",
  {
    ...ACLNET,
    scenarios: [
      {
        id: "permit", label: "PC-A مسموح",
        steps: [
          { at: "a", to: ["r"], message: "إلى الخادم", fields: fields([["Source IP", "192.168.1.10"], ["Destination IP", "192.168.3.5"]]), note: "الرزمة تدخل الراوتر، ويختار لها الواجهة g0/0." },
          { at: "r", note: "على g0/0 قائمة في الاتجاه out، فتُفحص قبل الخروج. المصدر 192.168.1.10 يطابق السطر الأول.", table: aclTable(STD, 0), ask: ask("ماذا تفحص القائمة القياسية؟", ["المصدر فقط", "المصدر والوجهة", "المنفذ Port"], 0, "Standard ACL تنظر إلى عنوان المصدر وحده.") },
          { at: "r", to: ["s"], note: "permit: الرزمة تخرج إلى الخادم.", end: "delivered" },
        ],
      },
      {
        id: "deny", label: "خلل: PC-B ممنوع",
        steps: [
          { at: "b", to: ["r"], message: "إلى الخادم", fields: fields([["Source IP", "192.168.2.10"], ["Destination IP", "192.168.3.5"]]), note: "المدير أراد السماح لشبكة PC-B أيضًا، ونسي أن يكتب سطرًا لها." },
          { at: "r", note: "السطر الأول: المصدر ليس في 192.168.1.0. ننتقل إلى التالي.", table: aclTable(STD, 0) },
          { at: "r", note: "انتهت السطور المكتوبة، فتعمل القاعدة الضمنية: منع كل شيء.", table: aclTable(STD, 1), ask: ask("لا سطر يذكر PC-B. ماذا يحدث؟", ["تمرّ، لم يمنعها أحد", "تُمنع بالقاعدة الضمنية"], 1, "في آخر كل قائمة deny any لا تظهر في الإعداد."), end: "dropped" },
        ],
        repair: { symptom: "شبكة 192.168.1.0 تصل إلى الخادم، وشبكة 192.168.2.0 لا تصل، ولا سطر deny في الإعداد.", cause: "القاعدة الضمنية deny any تمنع كل ما لم يُسمح به صراحةً.", commands: ["Router(config)# access-list 10 permit 192.168.2.0 0.0.0.255", "Router(config)# end", "Router# show access-lists"], check: "أرسل ping من PC-B، ثم show access-lists: يزيد عدّاد matches عند السطر الجديد." },
      },
    ],
    challenge: ask("قائمة فيها سطر واحد: access-list 20 deny host 192.168.1.10. من يمرّ؟", ["الجميع إلا 192.168.1.10", "لا أحد"], 1, "بعد السطر المكتوب تأتي deny any الضمنية. للسماح للباقين يلزم: access-list 20 permit any."),
    limits: "لا يظهر هنا مسار الردّ.",
  });
const EXT = [["1", "permit tcp any any eq 80"], ["2", "permit tcp any any eq 443"], ["—", "deny ip any any (ضمنيّ)"]];
const extF = (proto: string, port: string, dst = "192.168.3.5") => fields([["Source IP", "192.168.1.10"], ["Destination IP", dst], ["Protocol", proto], ["Destination Port", port]]);
const extAcl = flow(
  "m06-l01-p01-k01", "تتبّع الرزمة: القائمة الموسّعة تفحص المنفذ",
  "القائمة 100 من الصفحة تسمح بـ HTTP و HTTPS. جرّب ثلاث رزم من الجهاز نفسه إلى الخادم نفسه.",
  "طلب HTTP على المنفذ 80 يطابق السطر الأول فيمرّ. Telnet على المنفذ 23 لا يطابق أيّ سطر فيُمنع. سؤال DNS على UDP 53 يُمنع أيضًا، فلا يفتح المستخدم المواقع بأسمائها مع أن الويب مسموح.",
  {
    ...ACLNET,
    scenarios: [
      {
        id: "http", label: "HTTP",
        steps: [
          { at: "a", to: ["r"], message: "HTTP", fields: extF("TCP", "80"), note: "طلب صفحة ويب." },
          { at: "r", note: "البروتوكول TCP والمنفذ 80: السطر الأول يطابق، فيتوقّف الفحص.", table: aclTable(EXT, 0) },
          { at: "r", to: ["s"], note: "permit: يصل الطلب إلى الخادم.", end: "delivered" },
        ],
      },
      {
        id: "telnet", label: "Telnet",
        steps: [
          { at: "a", to: ["r"], message: "Telnet", fields: extF("TCP", "23"), note: "محاولة دخول إلى الخادم عبر Telnet." },
          { at: "r", note: "TCP يطابق، والمنفذ 23 ليس 80 ولا 443. تصل الرزمة إلى القاعدة الضمنية.", table: aclTable(EXT, 2), ask: ask("هل تمرّ رزمة Telnet؟", ["نعم، لأنها TCP", "لا"], 1, "يجب أن تطابق الرزمة السطر كلّه: البروتوكول والعنوانين والمنفذ."), end: "dropped" },
        ],
      },
      {
        id: "dns", label: "خلل: المواقع لا تُفتح",
        steps: [
          { at: "a", to: ["r"], message: "DNS Query", fields: extF("UDP", "53"), note: "الخادم هو أيضًا خادم DNS. قبل فتح الموقع يسأل الحاسوب عن عنوانه." },
          { at: "r", note: "السؤال UDP على المنفذ 53، ولا سطر يسمح به، فيُمنع.", table: aclTable(EXT, 2), ask: ask("الويب مسموح في القائمة. هل يفتح الموقع بالاسم؟", ["نعم", "لا"], 1, "لا يُعرف عنوان الموقع بلا DNS. يعمل فتح الصفحة بعنوان IP فقط."), end: "dropped" },
        ],
        repair: { symptom: "الصفحة تُفتح بعنوان IP ولا تُفتح بالاسم.", cause: "القائمة لا تسمح بسؤال DNS، فيُمنع ضمنيًّا.", commands: ["Router(config)# access-list 100 permit udp any any eq 53", "Router(config)# end", "Router# show access-lists 100"], check: "nslookup من الحاسوب ينجح، ثم يُفتح الموقع بالاسم." },
      },
    ],
    challenge: ask("أين توضع Extended ACL غالبًا؟", ["قريبًا من المصدر", "قريبًا من الوجهة"], 0, "تعرف الوجهة والمنفذ، فتمنع الرزمة المرفوضة مبكّرًا بلا أن تعبر الشبكة. القياسية توضع قريبًا من الوجهة لأنها تعرف المصدر فقط."),
    limits: "لا يظهر هنا مسار الردّ ولا القوائم المسمّاة.",
  });

const psec = (rows: string[][], mark?: number) => table("Port Security في F0/1", ["ما يُفحص", "القيمة"], rows, mark);
const portSec = flow(
  "m23-l01-p02-k01", "تتبّع الرزمة: جهاز غريب على منفذ محميّ",
  "المنفذ F0/1 يقبل عنوان MAC واحدًا. راقب التعلّم، ثم ما يحدث حين يوصل جهاز غريب مكانه.",
  "أوّل جهاز يرسل من F0/1 يُسجَّل عنوانه (Sticky). حين يوصل جهاز غريب ويرسل، لا يطابق عنوانه المسجَّل، فيعمل الإجراء shutdown: يُغلق المنفذ ويصبح err-disabled حتى يعيد المدير فتحه.",
  {
    height: 185,
    nodes: [
      { id: "pc0", kind: "pc", label: "PC0", sub: ["AA:…:00"], x: 55, y: 45 },
      { id: "bad", kind: "laptop", label: "Laptop", sub: ["EE:…:66"], x: 55, y: 135 },
      { id: "sw", kind: "switch", label: "Switch", x: 185, y: 90 },
      { id: "srv", kind: "server", label: "Server", x: 312, y: 90 },
    ],
    links: [{ a: "sw", b: "pc0", aPort: "F0/1" }, { a: "sw", b: "bad", aPort: "F0/1" }, { a: "sw", b: "srv" }],
    scenarios: [
      {
        id: "ok", label: "الجهاز المصرّح به",
        steps: [
          { at: "pc0", to: ["sw"], message: "إطار من PC0", fields: fields([[srcMac, "AA:AA:AA:AA:AA:00"]]), note: "PC0 موصول بـ F0/1. الإعداد: maximum 1 و Sticky و violation shutdown.", table: psec([["الحدّ الأقصى", "1"], ["المسجَّل", "—"], ["الحالة", "Secure-up"]]) },
          { at: "sw", note: "لا عنوان مسجَّل بعد، فيسجّل السويتش عنوان PC0 ويثبّته في الإعداد.", table: psec([["الحدّ الأقصى", "1"], ["المسجَّل", "AA:AA:AA:AA:AA:00"], ["الحالة", "Secure-up"]], 1) },
          { at: "sw", to: ["srv"], note: "العنوان مسموح، فيمرّ الإطار.", end: "delivered" },
        ],
      },
      {
        id: "bad", label: "خلل: جهاز غريب",
        steps: [
          { at: "bad", to: ["sw"], message: "إطار من Laptop", fields: fields([[srcMac, "EE:EE:EE:EE:EE:66"]]), note: "فصل أحدهم PC0 ووصل حاسوبه المحمول بالمنفذ نفسه.", table: psec([["الحدّ الأقصى", "1"], ["المسجَّل", "AA:AA:AA:AA:AA:00"], ["الحالة", "Secure-up"]], 1) },
          { at: "sw", note: "عنوان المصدر لا يطابق المسجَّل، والحدّ الأقصى 1. هذه مخالفة: يُغلق المنفذ.", table: psec([["الحدّ الأقصى", "1"], ["المسجَّل", "AA:AA:AA:AA:AA:00"], ["الحالة", "Secure-shutdown (err-disabled)"]], 2), ask: ask("الإجراء هو shutdown. ماذا يحدث؟", ["يُهمل الإطار ويبقى المنفذ مفتوحًا", "يُغلق المنفذ كلّه"], 1, "إهمال الإطار مع بقاء المنفذ مفتوحًا هو عمل protect و restrict."), end: "dropped" },
        ],
        repair: { symptom: "عاد PC0 إلى المنفذ ولا يعمل، وضوء المنفذ مطفأ.", cause: "المنفذ err-disabled بعد المخالفة، ولا يعود وحده.", commands: ["Switch# show port-security interface f0/1", "Switch# configure terminal", "Switch(config)# interface f0/1", "Switch(config-if)# shutdown", "Switch(config-if)# no shutdown"], check: "افصل الجهاز الغريب أوّلًا. ثم show port-security interface f0/1: الحالة Secure-up." },
      },
    ],
    challenge: ask("كُتبت أوامر maximum و violation و mac-address sticky، والمنفذ لا يحمي شيئًا. ما الأمر الناقص؟", ["switchport port-security", "switchport mode trunk", "no shutdown"], 0, "الأوامر الأخرى تضبط الميزة. هذا الأمر وحده يشغّلها، ويُكتب بعد switchport mode access."),
    limits: "الجهازان مرسومان معًا للمقارنة، وفي الواقع يوصل كل منهما وحده بـ F0/1.",
  });

export const NET4_B: Extra[] = [
  { page: "791381-m03-l02-p04", blocks: [vlan] },
  { page: "791381-m04-l01-p03", blocks: [trunk] },
  { page: "791381-m04-l02-p04", blocks: [stick] },
  { page: "791381-m06-l01-p03", blocks: [stdAcl] },
  { page: "791381-m06-l01-p01", blocks: [extAcl] },
  { page: "791381-m23-l01-p02", blocks: [portSec] },
  { page: "791381-m27-l01-p02", blocks: [st] },
  { page: "791381-m27-l02-p02", blocks: [ospf] },
];
