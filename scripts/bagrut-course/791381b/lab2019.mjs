// BGB3 — «جرّب في المختبر» for the summer 2019 exam (docs/enterprise-bagrut-exam-books.md §12): the networks of السؤال 6 أ، 6 د،
// 7 أ، 7 ج and 7 د, rebuilt at the exam's own addresses. The router ports are the lab's (g0/0, g0/1) like the exam's Gig 0/0 and
// Gig 0/1; the intro says what stands in for the drawing (a switch for Hub0, a computer for «the rest of the network»).
import { BUILD, dev, cable, net, routerCli, switchCli, ip, ENTER, iface, linkGoal, reachGoal, labReach, labRoute, check } from "../netbuild.mjs";

const dhcpMode = deviceId => ({ type: "host.setMode", deviceId, adapter: "eth0", mode: "dhcp" });

// ── 6 أ — the via address of a static route ─────────────────────────────────────────────────────────────────────────────────
// The exam prints «S 172.31.0.0/16 [1/0] via 10.0.0.1». Here R1 has PC1's network 192.168.1.0/24, R2 (the next router, 10.0.0.1)
// has the target network 172.31.0.0/16 with PC2; the student writes in R1 the static route that makes exactly that line.
const viaNet = () => net([dev("r1", "router", 0.3, 0.15), dev("r2", "router", 0.7, 0.15), dev("pc1", "pc", 0.3, 0.85), dev("pc2", "pc", 0.7, 0.85)],
  [cable(1, "r1", "g0/1", "r2", "g0/1"), cable(2, "r1", "g0/0", "pc1", "eth0"), cable(3, "r2", "g0/0", "pc2", "eth0")]);
const viaBase = r1Routes => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.1.1", "255.255.255.0"), ...iface("g0/1", "10.0.0.2", "255.255.255.0"), ...r1Routes, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "172.31.0.1", "255.255.0.0"), ...iface("g0/1", "10.0.0.1", "255.255.255.0"),
    "ip route 192.168.1.0 255.255.255.0 10.0.0.2", "end"]),
  ip("pc1", "192.168.1.10", "192.168.1.1"), ip("pc2", "172.31.0.10", "172.31.0.1", "255.255.0.0"),
];
const VIA_ROUTE = "ip route 172.31.0.0 255.255.0.0 10.0.0.1";
export const VIA = BUILD({
  lab: true, kinds: ["router", "pc"],
  title: "جرّب في المختبر: التوجيه الثابت والعنوان via",
  description: "ابنِ شبكة صغيرة، واكتب في R1 التوجيه الثابت الذي يُظهر في جدول التوجيه السطر الذي في السؤال، ثم اضغط «تحقّق من شبكتي».",
  intro: "في السؤال سطر من جدول التوجيه: `S 172.31.0.0/16 [1/0] via 10.0.0.1`. ابنِ شبكة يظهر فيها هذا السطر (الحواسيب والشبكة `192.168.1.0/24` أُضيفت لكي ترى التوجيه يعمل). "
    + "أضف R1 أوّلًا ثم R2، ثم PC1 ثم PC2. صِل `R1 g0/0` بـ PC1، و`R1 g0/1` بـ `R2 g0/1`، و`R2 g0/0` بـ PC2. "
    + "العناوين: `R1 g0/0 = 192.168.1.1/24`، `R1 g0/1 = 10.0.0.2/24`، `R2 g0/1 = 10.0.0.1/24` (هذا هو العنوان via)، `R2 g0/0 = 172.31.0.1/16` (شبكة الهدف)؛ "
    + "`PC1 = 192.168.1.10` (القناع `255.255.255.0`) وبوّابته `192.168.1.1`، `PC2 = 172.31.0.10` (القناع `255.255.0.0`) وبوّابته `172.31.0.1`. لا تنسَ `no shutdown` في كل منفذ. "
    + "في R2 اكتب طريق العودة: `ip route 192.168.1.0 255.255.255.0 10.0.0.2`. "
    + "المطلوب: في R1 اكتب التوجيه الثابت إلى الشبكة `172.31.0.0/16`، ثم اكتب `show ip route` في R1 وقارن بالسطر الذي في السؤال.",
  checks: [
    linkGoal("link", "R1 وR2 موصولان (الرابط `10.0.0.0/24`)", "r1", "r2"),
    labRoute("route", "R1 يعرف الشبكة `172.31.0.0/16` بتوجيه ثابت (S)", "r1", "172.31.0.0/16", "S"),
    labReach("ping", "PC1 يصل إلى PC2 (`172.31.0.10`) في شبكة الهدف", "pc1", "172.31.0.10"),
  ],
  hints: [
    "الأمر: `ip route` ثم الشبكة البعيدة ثم قناعها ثم عنوان القفزة التالية (next hop).",
    "القفزة التالية هي منفذ الراوتر التالي في الطريق: `R2 g0/1 = 10.0.0.1` — ليست عنوانًا في R1، وليست عنوانًا في شبكة الهدف.",
    "في R1: `ip route 172.31.0.0 255.255.0.0 10.0.0.1`. ثم `show ip route` ستجد السطر `S 172.31.0.0/16 [1/0] via 10.0.0.1`.",
  ],
  explanation: "في التوجيه الثابت أنت تكتب العنوان الذي بعد via بيدك: هو عنوان منفذ الراوتر التالي (R2) على الرابط بين الراوترين. R1 يرسل إليه كل رزمة إلى `172.31.0.0/16`، وR2 يوصلها إلى شبكته. لذلك العنوان `10.0.0.1` موجود على الراوتر التالي في الطريق إلى شبكة الهدف — الإمكانية 2.",
  solution: { config: viaNet(), actions: viaBase([VIA_ROUTE]) },
});

// ── 6 د — the order of the lines in MyAccessList ───────────────────────────────────────────────────────────────────────────
// The exam's list is a NAMED standard list; the lab accepts numbered lists only, so the same two lines are written as standard list 10
// (the intro says so). PC1 is 172.16.200.200, PC2 another host of 172.16.0.0/16, PC3 the protected network behind R1. The student first
// types the exam's order and sees PC1 blocked, then puts the permit line first.
// PC4 sits on a third router port (g0/2, 192.168.2.0/24): the list is right only where it stops PC2 on its way to PC3 and nowhere
// else, so a list applied inbound on g0/0 (or one that denies everything but PC1) loses PC2 → PC4. A goal to the router's own g0/0
// address could not tell: the lab does not filter traffic addressed to the router itself.
const aclNet = () => net([dev("r1", "router", 0.5, 0.15), dev("sw1", "switch", 0.25, 0.5), dev("pc1", "pc", 0.1, 0.88), dev("pc2", "pc", 0.4, 0.88), dev("pc3", "pc", 0.7, 0.85), dev("pc4", "pc", 0.9, 0.5)],
  [cable(1, "r1", "g0/0", "sw1", "g0/1"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "sw1", "f0/2", "pc2", "eth0"), cable(4, "r1", "g0/1", "pc3", "eth0"), cable(5, "r1", "g0/2", "pc4", "eth0")]);
const ACL_OUT = ["interface g0/1", "ip access-group 10 out", "exit"];
const aclBase = (lines, apply = ACL_OUT) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "172.16.0.1", "255.255.0.0"), ...iface("g0/1", "192.168.1.1", "255.255.255.0"), ...iface("g0/2", "192.168.2.1", "255.255.255.0"),
    ...lines, ...(lines.length ? apply : []), "end"]),
  ip("pc1", "172.16.200.200", "172.16.0.1", "255.255.0.0"), ip("pc2", "172.16.1.10", "172.16.0.1", "255.255.0.0"), ip("pc3", "192.168.1.10", "192.168.1.1"),
  ip("pc4", "192.168.2.10", "192.168.2.1"),
];
const EXAM_ORDER = ["access-list 10 deny 172.16.0.0 0.0.255.255", "access-list 10 permit host 172.16.200.200"];
const FIXED_ORDER = ["access-list 10 permit host 172.16.200.200", "access-list 10 deny 172.16.0.0 0.0.255.255"];
export const ACL_ORDER = BUILD({
  lab: true, kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: ترتيب الأسطر في قائمة الوصول",
  description: "ابنِ الشبكة، جرّب قائمة الامتحان كما هي وانظر أنّ `172.16.200.200` ممنوع، ثم رتّب الأسطر لكي يُسمح له وحده، واضغط «تحقّق من شبكتي».",
  intro: "ابنِ راوترًا ومفتاحًا وأربعة حواسيب: أضف R1 أوّلًا ثم SW1، ثم PC1 ثم PC2 ثم PC3 ثم PC4. صِل `R1 g0/0` بـ SW1، وPC1 وPC2 بـ SW1، و`R1 g0/1` بـ PC3، و`R1 g0/2` بـ PC4. "
    + "العناوين: `R1 g0/0 = 172.16.0.1/16`، `R1 g0/1 = 192.168.1.1/24`، `R1 g0/2 = 192.168.2.1/24`؛ `PC1 = 172.16.200.200` (الحاسوب الذي في السؤال)، `PC2 = 172.16.1.10` (حاسوب آخر في الشبكة `172.16.0.0/16`)، "
    + "والقناع لهما `255.255.0.0` والبوّابة `172.16.0.1`؛ `PC3 = 192.168.1.10` وبوّابته `192.168.1.1` — PC3 هو الشبكة التي يحميها المدير؛ "
    + "`PC4 = 192.168.2.10` وبوّابته `192.168.2.1` — PC4 شبكة أخرى لا تحميها القائمة. لا تنسَ `no shutdown` في منافذ R1 الثلاثة. "
    + "في الامتحان القائمة باسم MyAccessList؛ المختبر يقبل قوائم بأرقام فقط، لذلك اكتب نفس السطرين في القائمة المعياريّة رقم 10: "
    + "`access-list 10 deny 172.16.0.0 0.0.255.255` ثم `access-list 10 permit host 172.16.200.200`، وضعها على المنفذ نحو PC3: `interface g0/1` ثم `ip access-group 10 out`. "
    + "جرّب `ping 192.168.1.10` من PC1: ممنوع، كما في الجواب. المطلوب: أصلح القائمة لكي يصل PC1 وحده إلى PC3 (احذفها بـ `no access-list 10` واكتبها من جديد بالترتيب الصحيح).",
  checks: [
    labReach("pc1", "PC1 (`172.16.200.200`) يصل إلى PC3 (`192.168.1.10`)", "pc1", "192.168.1.10"),
    labReach("blocked", "PC2 (`172.16.1.10`) لا يصل إلى PC3 (ما زالت شبكته ممنوعة)", "pc2", "192.168.1.10", false),
    labReach("pc2pc4", "PC2 ما زال يصل إلى PC4 (`192.168.2.10`): القائمة تمنعه من PC3 فقط", "pc2", "192.168.2.10"),
  ],
  hints: [
    "الراوتر يفحص الأسطر من الأعلى ويتوقّف عند أوّل سطر يطابق. السطر deny يطابق كل `172.16.x.x` — ومنه `172.16.200.200`.",
    "لذلك يجب أن يأتي سطر permit host قبل سطر deny. اكتب أوّلًا `no access-list 10` لكي تحذف القائمة القديمة.",
    "في R1: `access-list 10 permit host 172.16.200.200` ثم `access-list 10 deny 172.16.0.0 0.0.255.255`. جرّب `show access-lists`.",
  ],
  explanation: "قائمة الوصول تُقرأ بالترتيب، وأوّل سطر يطابق هو الذي يقرّر. في قائمة الامتحان السطر الأول (deny لكل `172.16.0.0/16`) يطابق `172.16.200.200`، فيُمنع، والسطر الثاني لا يُفحص أبدًا — لذلك الجواب «نعم، حُظر». حين يأتي permit host أوّلًا يمرّ PC1، وبقيّة الشبكة تُمنع بالسطر الثاني.",
  solution: { config: aclNet(), actions: aclBase(FIXED_ORDER) },
});

// ── 7 أ — Main-SW as the VTP server of the domain Students ─────────────────────────────────────────────────────────────────
// SW1 is Main-SW, SW2 is SW-CL 12 (a VTP client, its commands in the intro). PC1 on Main-SW stands in for a computer of VLAN12 elsewhere.
// VLAN 12 is created only on the server: SW2 forwards it only when it learned it by VTP, so the ping proves VTP works.
// There is no goal on SW1's VTP mode: the lab refuses `vtp mode transparent` (and the invalid `vtp mode main Server`), so SW1 stays
// in its default server mode and no check can tell a typed `vtp mode server` from the default. The intro and a hint say plainly that
// the lab cannot show why option 4 is wrong; the goals that remain (domain, password, VLAN 12 learned, ping) all need the answer.
const vtpNet = () => net([dev("sw1", "switch", 0.3, 0.2), dev("sw2", "switch", 0.7, 0.2), dev("pc1", "pc", 0.3, 0.85), dev("pc2", "pc", 0.7, 0.85)],
  [cable(1, "sw1", "g0/1", "sw2", "g0/1"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "sw2", "f0/1", "pc2", "eth0")]);
const VTP_SERVER = ["vtp mode server", "vtp domain Students", "vtp password Tikshuv"];
const vtpActions = serverLines => [
  ...switchCli("sw1", [...ENTER, ...serverLines, "vlan 10", "exit", "vlan 11", "exit", "vlan 12", "exit",
    "interface f0/1", "switchport mode access", "switchport access vlan 12", "exit", "interface g0/1", "switchport mode trunk", "end"]),
  ...switchCli("sw2", [...ENTER, "vtp mode client", "vtp domain Students", "vtp password Tikshuv",
    "interface f0/1", "switchport mode access", "switchport access vlan 12", "exit", "interface g0/1", "switchport mode trunk", "end"]),
  ip("pc1", "10.10.20.11"), ip("pc2", "10.10.20.12"),
];
export const VTP = BUILD({
  kinds: ["switch", "pc"],
  title: "جرّب في المختبر: المفتاح الرئيسي خادم VTP",
  description: "ابنِ مفتاحين، واكتب في المفتاح الرئيسي أوامر خادم VTP التي اخترتها، ثم اضغط «تحقّق من شبكتي»: الـ VLAN التي تُنشأ عليه يجب أن تصل إلى المفتاح الآخر.",
  intro: "ابنِ مفتاحين وحاسوبين: أضف SW1 أوّلًا (هو Main-SW في الرسم) ثم SW2 (هو SW-CL 12)، ثم PC1 ثم PC2. صِل `SW1 g0/1` بـ `SW2 g0/1` (الخطّ المتقطّع في الرسم)، وPC1 بـ `SW1 f0/1`، وPC2 بـ `SW2 f0/1`. "
    + "في SW1: أنشئ `vlan 10` و`vlan 11` و`vlan 12`، ضع `f0/1` في VLAN 12 (`switchport mode access` ثم `switchport access vlan 12`)، واجعل `g0/1` Trunk (`switchport mode trunk`). "
    + "في SW2 (عميل VTP): `vtp mode client` ثم `vtp domain Students` ثم `vtp password Tikshuv`، ضع `f0/1` في VLAN 12، واجعل `g0/1` Trunk. لا تُنشئ VLAN في SW2: سيتعلّمها من الخادم. "
    + "`PC1 = 10.10.20.11` و`PC2 = 10.10.20.12`، والقناع `255.255.255.0` (لا حاجة لبوّابة). "
    + "المطلوب: في SW1 أوامر خادم VTP لمجال Students بكلمة المرور Tikshuv (جواب السؤال). "
    + "انتبه: المختبر لا يدعم الوضع Transparent. إذا كتبت `vtp mode transparent` (الإمكانيّة 4) لا يتغيّر شيء، ويبقى SW1 في وضعه الأوّل server، "
    + "لذلك لا يستطيع المختبر أن يُريك خطأ هذه الإمكانيّة. في الحقيقة مفتاح Transparent لا ينشر الـ VLAN التي فيه إلى المفاتيح العميلة، فالإمكانيّة 4 خاطئة.",
  checks: [
    check("domain", "مجال VTP في SW1 هو Students", "switch.vtpDomain", { deviceId: "sw1", value: "Students" }),
    check("pass", "كلمة مرور VTP في SW1 هي Tikshuv", "switch.vtpPassword", { deviceId: "sw1", value: "Tikshuv" }),
    check("learned", "VLAN 12 وصلت إلى SW2 من الخادم", "switch.vlanExists", { deviceId: "sw2", vlan: 12 }),
    reachGoal("ping", "PC1 يصل إلى PC2 في VLAN 12 عبر الـ Trunk", "pc1", "pc2"),
  ],
  hints: [
    "الأمر `vtp mode` يحدّد الدور (server)، والأمر `vtp domain` يحدّد اسم المجال (Students). لا تقلبهما.",
    "اسم المجال وكلمة المرور يجب أن يكونا مثل الذي في SW2 حرفًا بحرف: Students (لا Studensts) وTikshuv.",
    "الوضع Transparent (الإمكانيّة 4) لا ينشر الـ VLAN إلى العملاء. المختبر لا يدعمه: الأمر `vtp mode transparent` لا يغيّر شيئًا فيه، فلا تعتمد على المختبر لكي ترى الفرق بين server وTransparent.",
    "في SW1: `vtp mode server` ثم `vtp domain Students` ثم `vtp password Tikshuv`. جرّب `show vtp status` و`show vlan brief` في SW2.",
  ],
  explanation: "خادم VTP ينشر قائمة الـ VLAN التي فيه إلى كل مفتاح عميل في نفس المجال وبنفس كلمة المرور، عبر الـ Trunk. SW2 لم يُنشئ VLAN 12 بنفسه: تعلّمها من SW1، ولذلك يمرّر حركتها ويصل PC1 إلى PC2. إذا اختلف اسم المجال أو كلمة المرور لا يتعلّم العميل شيئًا.",
  solution: { config: vtpNet(), actions: vtpActions(VTP_SERVER) },
});

// ── 7 ج — the sub-interface of VLAN12 on SCHOOL (Router-on-a-Stick) ───────────────────────────────────────────────────────
// R1 is SCHOOL, SW1 is Main-SW. PC1 is a computer of VLAN10 (10.10.10.11), PC2 of VLAN12 (10.10.20.11). The sub-interface of VLAN10
// (table «ب»: Gig0/1.10 = 10.10.10.1/24) is given; the student writes the one of VLAN12.
const roasNet = () => net([dev("r1", "router", 0.5, 0.1), dev("sw1", "switch", 0.5, 0.45), dev("pc1", "pc", 0.25, 0.88), dev("pc2", "pc", 0.75, 0.88)],
  [cable(1, "r1", "g0/1", "sw1", "g0/1"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "sw1", "f0/2", "pc2", "eth0")]);
const sub20 = (port, vlan) => ["interface " + port, "encapsulation dot1Q " + vlan, "ip address 10.10.20.1 255.255.255.0", "exit"];
const roasActions = vlan12Lines => [
  ...switchCli("sw1", [...ENTER, "vlan 10", "exit", "vlan 12", "exit",
    "interface f0/1", "switchport mode access", "switchport access vlan 10", "exit",
    "interface f0/2", "switchport mode access", "switchport access vlan 12", "exit",
    "interface g0/1", "switchport mode trunk", "end"]),
  ...routerCli("r1", [...ENTER, "interface g0/1", "no shutdown", "exit",
    "interface g0/1.10", "encapsulation dot1Q 10", "ip address 10.10.10.1 255.255.255.0", "exit", ...vlan12Lines, "end"]),
  ip("pc1", "10.10.10.11", "10.10.10.1"), ip("pc2", "10.10.20.11", "10.10.20.1"),
];
export const DOT1Q = BUILD({
  kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: المنفذ الفرعي لـ VLAN12 في الراوتر SCHOOL",
  description: "ابنِ الراوتر SCHOOL والمفتاح الرئيسي، واكتب في الراوتر تعريف DOT1Q لـ VLAN12 الذي اخترته، ثم اضغط «تحقّق من شبكتي».",
  intro: "ابنِ راوترًا ومفتاحًا وحاسوبين: أضف R1 أوّلًا (هو SCHOOL) ثم SW1 (هو Main-SW)، ثم PC1 ثم PC2. صِل `R1 g0/1` بالمنفذ `g0/1` في SW1 (في الرسم Gig 0/1 نحو Students)، وPC1 بـ `SW1 f0/1`، وPC2 بـ `SW1 f0/2`. "
    + "في SW1: أنشئ `vlan 10` و`vlan 12`، ضع `f0/1` في VLAN 10 و`f0/2` في VLAN 12 (`switchport mode access` ثم `switchport access vlan …`)، واجعل `g0/1` نحو الراوتر Trunk (`switchport mode trunk`). "
    + "في R1: شغّل `g0/1` (`interface g0/1` ثم `no shutdown`، بلا عنوان)، وعرّف المنفذ الفرعي لـ VLAN10 كما في الجدول «ب»: `interface g0/1.10` ثم `encapsulation dot1Q 10` ثم `ip address 10.10.10.1 255.255.255.0`. "
    + "`PC1 = 10.10.10.11` (حاسوب في VLAN10) وبوّابته `10.10.10.1`، `PC2 = 10.10.20.11` (حاسوب في VLAN12) وبوّابته `10.10.20.1`، والقناع `255.255.255.0`. "
    + "المطلوب: في R1 المنفذ الفرعي لـ VLAN12 (جواب السؤال).",
  checks: [
    check("trunk", "SW1: المنفذ `g0/1` نحو الراوتر في وضع Trunk", "switch.portMode", { deviceId: "sw1", interface: "g0/1", value: "trunk" }),
    check("vlan", "R1: المنفذ الفرعي `g0/1.20` مربوط بـ VLAN 12", "router.subinterfaceVlan", { deviceId: "r1", interface: "g0/1.20", value: 12 }),
    check("addr", "R1: عنوان المنفذ الفرعي `g0/1.20` هو `10.10.20.1`", "router.ipAddress", { deviceId: "r1", interface: "g0/1.20", value: "10.10.20.1" }),
    reachGoal("far", "PC1 في VLAN10 يصل إلى PC2 في VLAN12", "pc1", "pc2"),
  ],
  hints: [
    "شبكة Students موصولة بالمنفذ Gig 0/1، فالمنفذ الفرعي على `g0/1` لا على `g0/0` (هو منفذ Teachers).",
    "حسب الجدول «ب»: المنفذ الفرعي `g0/1.20` بالعنوان `10.10.20.1/24`، ورقم الـ VLAN في encapsulation هو 12.",
    "في R1: `interface g0/1.20` ثم `encapsulation dot1Q 12` ثم `ip address 10.10.20.1 255.255.255.0`.",
  ],
  explanation: "في Router-on-a-Stick يمرّ الـ Trunk في كابل واحد إلى منفذ الراوتر، ولكل VLAN منفذ فرعي. الأمر `encapsulation dot1Q 12` يربط المنفذ الفرعي بـ VLAN12 (رقمه 20 مجرّد اسم)، وعنوانه `10.10.20.1` هو بوّابة حواسيب VLAN12. لذلك يوجّه الراوتر بين VLAN10 وVLAN12 — المجموعة 2.",
  solution: { config: roasNet(), actions: roasActions(sub20("g0/1.20", 12)) },
});

// ── 7 د — the DHCP pool Teachers on SCHOOL ─────────────────────────────────────────────────────────────────────────────────
// R1 is SCHOOL with Gig0/0 = 10.20.0.254/24 (table «ب»). The plain builder has no hub, so a switch SW1 stands in for Hub0. The pool's
// given lines (ip dhcp pool Teachers, dns-server 8.8.8.8) are in the intro; the student writes network and default-router.
const dhcpNet = () => net([dev("r1", "router", 0.5, 0.1), dev("sw1", "switch", 0.5, 0.45), dev("pc1", "pc", 0.2, 0.88), dev("pc2", "pc", 0.5, 0.88), dev("pc3", "pc", 0.8, 0.88)],
  [cable(1, "r1", "g0/0", "sw1", "g0/1"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "sw1", "f0/2", "pc2", "eth0"), cable(4, "sw1", "f0/3", "pc3", "eth0")]);
const POOL = ["network 10.20.0.0 255.255.255.0", "default-router 10.20.0.254"];
const dhcpActions = poolLines => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "10.20.0.254", "255.255.255.0"), "ip dhcp pool Teachers", ...poolLines, "dns-server 8.8.8.8", "exit", "end"]),
  ...["pc1", "pc2", "pc3"].map(dhcpMode),
];
export const DHCP = BUILD({
  kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: خادم DHCP لشبكة Teachers",
  description: "ابنِ شبكة Teachers، وأكمل في الراوتر مجمع DHCP الذي في السؤال، ثم اضغط «تحقّق من شبكتي»: الحواسيب يجب أن تأخذ عناوينها وبوّابتها منه.",
  intro: "ابنِ راوترًا ومفتاحًا وثلاثة حواسيب: أضف R1 أوّلًا (هو SCHOOL) ثم SW1، ثم PC1 ثم PC2 ثم PC3. في الرسم الحواسيب موصولة بالمحور Hub0؛ في هذا المختبر لا يوجد محور، فالمفتاح SW1 يقوم مقامه. "
    + "صِل `R1 g0/0` بـ SW1 (في الرسم Gig 0/0 نحو Teachers)، والحواسيب الثلاثة بـ SW1. "
    + "في R1: أعطِ `g0/0` عنوانه وقناعه من الجدول «ب» وشغّله بـ `no shutdown`. "
    + "ثم اكتب المجمع: `ip dhcp pool Teachers`، ثم السطرين الناقصين اللذين أكملتهما في السؤال، ثم `dns-server 8.8.8.8` ثم `exit`. "
    + "في المختبر اكتب القناع بالشكل العشري المنقّط، أربعة أعداد بينها نقاط (المختبر لا يقبل الشكل `/24`). "
    + "في كل حاسوب اختر DHCP في IP Configuration لكي يأخذ عنوانه تلقائيًّا.",
  checks: [
    check("net", "المجمع Teachers يوزّع من الشبكة `10.20.0.0/24`", "router.dhcpNetwork", { deviceId: "r1", pool: "Teachers", value: "10.20.0.0 255.255.255.0" }),
    check("gw", "المجمع Teachers يعطي البوّابة الصحيحة: عنوان منفذ الراوتر في شبكة Teachers", "router.dhcpDefaultRouter", { deviceId: "r1", pool: "Teachers", value: "10.20.0.254" }),
    check("lease", "PC1 أخذ عنوانه من DHCP", "host.dhcpLease", { deviceId: "pc1", adapter: "eth0", value: true }),
    check("pcgw", "بوّابة PC1 التي وصلته من DHCP صحيحة", "host.gateway", { deviceId: "pc1", adapter: "eth0", value: "10.20.0.254" }),
  ],
  hints: [
    "بعد `network` يأتي عنوان شبكة Teachers ثم قناعها: الشبكة `10.20.0.0/24`، و`/24` = `255.255.255.0`. في المختبر اكتب القناع بالشكل `255.255.255.0` (المختبر لا يقبل `/24`).",
    "بعد `default-router` يأتي عنوان منفذ الراوتر في شبكة Teachers — من الجدول «ب»: `GigabitEthernet0/0 = 10.20.0.254`.",
    "في المجمع: `network 10.20.0.0 255.255.255.0` ثم `default-router 10.20.0.254`. جرّب `ipconfig` في PC1.",
  ],
  explanation: "الراوتر يجيب طلب DHCP الذي يصل إلى منفذ عنوانه داخل شبكة المجمع: `10.20.0.254` داخل `10.20.0.0/24`، فيعطي كل حاسوب عنوانًا حرًّا من هذه الشبكة، والبوّابة `10.20.0.254`، وخادم DNS `8.8.8.8`. لو كتبت شبكة أخرى (مثل شبكة Students) لما أجاب الراوتر حواسيب Teachers أصلًا.",
  solution: { config: dhcpNet(), actions: dhcpActions(POOL) },
});

// ── negative proofs (src/learning/content/791381b/course791381b.test.ts judges each with the real judge): a near-miss network
// reaches every goal EXCEPT exactly `fails` — so each goal really tests what its label says.
export const PROOFS = [
  { of: VIA, why: "no static route in R1: the target network is unknown",
    network: { config: viaNet(), actions: viaBase([]) }, fails: ["route", "ping"] },
  { of: VIA, why: "via an address in the target network (the exam's wrong option 3): not a next hop R1 can reach",
    network: { config: viaNet(), actions: viaBase(["ip route 172.31.0.0 255.255.0.0 172.31.0.1"]) }, fails: ["route", "ping"] },
  { of: ACL_ORDER, why: "the exam's own order: the deny line matches 172.16.200.200 first",
    network: { config: aclNet(), actions: aclBase(EXAM_ORDER) }, fails: ["pc1"] },
  { of: ACL_ORDER, why: "no list at all: PC2 reaches PC3",
    network: { config: aclNet(), actions: aclBase([]) }, fails: ["blocked"] },
  { of: ACL_ORDER, why: "the right list applied inbound on g0/0 (PC1's side): PC2 loses PC4 too, not only PC3",
    network: { config: aclNet(), actions: aclBase(FIXED_ORDER, ["interface g0/0", "ip access-group 10 in", "exit"]) }, fails: ["pc2pc4"] },
  { of: ACL_ORDER, why: "permit host 172.16.200.200 then deny any, inbound on g0/0: everything but PC1 is cut off, PC4 too",
    network: { config: aclNet(), actions: aclBase(["access-list 10 permit host 172.16.200.200", "access-list 10 deny any"], ["interface g0/0", "ip access-group 10 in", "exit"]) }, fails: ["pc2pc4"] },
  { of: VTP, why: "the domain misspelled Studensts (the exam's option 2): the client learns nothing",
    network: { config: vtpNet(), actions: vtpActions(["vtp mode server", "vtp domain Studensts", "vtp password Tikshuv"]) }, fails: ["domain", "learned", "ping"] },
  { of: VTP, why: "no VTP password on the server: the client's password does not match",
    network: { config: vtpNet(), actions: vtpActions(VTP_SERVER.slice(0, 2)) }, fails: ["pass", "learned", "ping"] },
  { of: VTP, why: "Main-SW made a client too: no server in the domain, VLAN 12 is never created or sent",
    network: { config: vtpNet(), actions: vtpActions(["vtp mode client", "vtp domain Students", "vtp password Tikshuv"]) }, fails: ["learned", "ping"] },
  { of: VTP, why: "no VTP line in SW1 at all (default server, no domain, no password): the client learns nothing",
    network: { config: vtpNet(), actions: vtpActions([]) }, fails: ["domain", "pass", "learned", "ping"] },
  { of: DOT1Q, why: "dot1Q 11 on the sub-interface (the exam's option 3): VLAN12 has no gateway",
    network: { config: roasNet(), actions: roasActions(sub20("g0/1.20", 11)) }, fails: ["vlan", "far"] },
  { of: DOT1Q, why: "the sub-interface on g0/0, the Teachers port (the exam's options 1 and 4)",
    network: { config: roasNet(), actions: roasActions(sub20("g0/0.20", 12)) }, fails: ["vlan", "addr", "far"] },
  { of: DHCP, why: "a guessed default-router 10.20.0.1 instead of the router's own address",
    network: { config: dhcpNet(), actions: dhcpActions(["network 10.20.0.0 255.255.255.0", "default-router 10.20.0.1"]) }, fails: ["gw", "pcgw"] },
  { of: DHCP, why: "the Students network in the Teachers pool: the router does not answer the Teachers computers",
    network: { config: dhcpNet(), actions: dhcpActions(["network 10.10.0.0 255.255.0.0", "default-router 10.20.0.254"]) }, fails: ["net", "lease", "pcgw"] },
];
