// BGB3 — «جرّب في المختبر» for the summer 2019 exam (docs/enterprise-bagrut-exam-books.md §12): the networks of السؤال 6 أ، 6 د،
// 7 أ، 7 ج and 7 د, rebuilt at the exam's own addresses. The router ports are the lab's (g0/0, g0/1) like the exam's Gig 0/0 and
// Gig 0/1; the intro says what stands in for the drawing (a switch for Hub0, a computer for «the rest of the network»).
import { BUILD, dev, cable, net, routerCli, switchCli, ip, ENTER, iface, linkGoal, reachGoal, labReach, labRoute, check } from "../netbuild.mjs";

const dhcpMode = deviceId => ({ type: "host.setMode", deviceId, adapter: "eth0", mode: "dhcp" });

// ── 6 أ — the via address of a static route ─────────────────────────────────────────────────────────────────────────────────
// The exam prints «S 172.31.0.0/16 [1/0] via 10.0.0.1» and asks where 10.0.0.1 is. The intro gives the link 10.0.0.0/24 between R1
// and R2 and its two addresses, but not which router holds 10.0.0.1: the student places it as the answer says (review N1). The route
// goal checks the next hop (via 10.0.0.1); the ping only arrives when 10.0.0.1 is R2's, the next router (10.0.0.1 on R1 is the
// near-miss below). R2's route back goes through R1's address on the link, whichever it is.
const viaNet = () => net([dev("r1", "router", 0.3, 0.15), dev("r2", "router", 0.7, 0.15), dev("pc1", "pc", 0.3, 0.85), dev("pc2", "pc", 0.7, 0.85)],
  [cable(1, "r1", "g0/1", "r2", "g0/1"), cable(2, "r1", "g0/0", "pc1", "eth0"), cable(3, "r2", "g0/0", "pc2", "eth0")]);
const viaBase = (r1Routes, r1Link = "10.0.0.2", r2Link = "10.0.0.1") => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.1.1", "255.255.255.0"), ...iface("g0/1", r1Link, "255.255.255.0"), ...r1Routes, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "172.31.0.1", "255.255.0.0"), ...iface("g0/1", r2Link, "255.255.255.0"),
    "ip route 192.168.1.0 255.255.255.0 " + r1Link, "end"]),
  ip("pc1", "192.168.1.10", "192.168.1.1"), ip("pc2", "172.31.0.10", "172.31.0.1", "255.255.0.0"),
];
const VIA_ROUTE = "ip route 172.31.0.0 255.255.0.0 10.0.0.1";
export const VIA = BUILD({
  lab: true, kinds: ["router", "pc"],
  title: "جرّب في المختبر: التوجيه الثابت والعنوان via",
  description: "ابنِ شبكة صغيرة، وضع العنوان `10.0.0.1` حيث يجب أن يكون حسب جوابك، واكتب في R1 التوجيه الثابت الذي يُظهر السطر الذي في السؤال، ثم اضغط «تحقّق من شبكتي».",
  intro: "في السؤال سطر من جدول التوجيه: `S 172.31.0.0/16 [1/0] via 10.0.0.1`. ابنِ شبكة يظهر فيها هذا السطر في R1 (الحواسيب والشبكة `192.168.1.0/24` أُضيفت لكي ترى التوجيه يعمل). "
    + "أضف R1 أوّلًا ثم R2، ثم PC1 ثم PC2. صِل `R1 g0/0` بـ PC1، و`R1 g0/1` بـ `R2 g0/1`، و`R2 g0/0` بـ PC2. "
    + "العناوين: `R1 g0/0 = 192.168.1.1` (القناع `255.255.255.0`)، `R2 g0/0 = 172.31.0.1` (القناع `255.255.0.0`، شبكة الهدف)؛ `PC1 = 192.168.1.10` (القناع `255.255.255.0`) وبوّابته `192.168.1.1`، `PC2 = 172.31.0.10` (القناع `255.255.0.0`) وبوّابته `172.31.0.1`. "
    + "الرابط بين `R1 g0/1` و`R2 g0/1` هو الشبكة `10.0.0.0/24`، وعليه العنوانان `10.0.0.1` و`10.0.0.2` (القناع `255.255.255.0`): قرّر أنت حسب جوابك عن السؤال أيّ راوتر يأخذ العنوان `10.0.0.1`، وأعطِ الطرف الآخر العنوان `10.0.0.2`. "
    + "لا تنسَ `no shutdown` في كل منفذ. في R2 اكتب طريق العودة إلى الشبكة `192.168.1.0/24`: `ip route 192.168.1.0 255.255.255.0` ثم عنوان R1 على الرابط. "
    + "المطلوب: في R1 اكتب التوجيه الثابت إلى الشبكة `172.31.0.0/16` الذي يُظهر السطر الذي في السؤال، ثم اكتب `show ip route` في R1 وقارن.",
  checks: [
    linkGoal("link", "R1 وR2 موصولان (الرابط `10.0.0.0/24`)", "r1", "r2"),
    labRoute("route", "في جدول R1 السطر الذي في السؤال: الشبكة `172.31.0.0/16` بتوجيه ثابت (S) عبر `10.0.0.1`", "r1", "172.31.0.0/16", "S", "10.0.0.1"),
    labReach("ping", "PC1 يصل إلى PC2 (`172.31.0.10`) في شبكة الهدف", "pc1", "172.31.0.10"),
  ],
  hints: [
    "الأمر: `ip route` ثم الشبكة البعيدة ثم قناعها ثم العنوان الذي يأتي بعد via في السطر.",
    "إذا ظهر السطر في `show ip route` لكنّ PC1 لا يصل إلى PC2: الراوتر يرسل كل رزمة إلى الشبكة البعيدة إلى العنوان الذي بعد via. جرّب `ping` من PC1، وافحص في R1 وفي R2 أيّ عنوان على أيّ منفذ (`show ip interface brief`).",
    "جرّب أن تبدّل مكانَي العنوانين `10.0.0.1` و`10.0.0.2` على الرابط (ولا تنسَ أن تصلح طريق العودة في R2)، وانظر في أيّ ترتيب يصل PC1 إلى PC2.",
  ],
  explanation: "في التوجيه الثابت أنت تكتب العنوان الذي بعد via بيدك: هو عنوان منفذ الراوتر التالي (R2) على الرابط بين الراوترين. R1 يرسل إليه كل رزمة إلى `172.31.0.0/16`، وR2 يوصلها إلى شبكته. "
    + "لو كان `10.0.0.1` على R1 نفسه لرفض الراوتر الحقيقي الأمر أصلًا (العنوان التالي هو عنوانه هو)؛ وفي المختبر يظهر السطر في الجدول لكنّ الرزم لا تصل. لذلك العنوان `10.0.0.1` موجود على الراوتر التالي في الطريق إلى شبكة الهدف — الإمكانية 2.",
  solution: { config: viaNet(), actions: viaBase([VIA_ROUTE]) },
});

// ── 6 د — the order of the lines in MyAccessList ───────────────────────────────────────────────────────────────────────────
// The exam's list is a NAMED standard list; the lab accepts numbered lists only, so the same two lines are written as standard list 10
// (the intro says so). PC1 is 172.16.200.200, PC2 and PC5 two other hosts of 172.16.0.0/16 (PC5 is 172.16.200.201, next to PC1, so a list that stops only PC2
// — `deny host 172.16.1.10` + `permit any` — or lets PC1's whole /24 through — `permit 172.16.200.0 0.0.0.255` — is caught by PC5;
// review RF3), PC3 the protected network behind R1. The student types the exam's order
// and sees what happens to PC1 (the intro never says: that is the answer), then makes the list let PC1 alone through.
// PC4 sits on a third router port (g0/2, 192.168.2.0/24): the list is right only where it stops PC2 on its way to PC3 and nowhere
// else, so a list applied inbound on g0/0 (or one that denies everything but PC1) loses PC2 → PC4. A goal to the router's own g0/0
// address could not tell: the lab does not filter traffic addressed to the router itself.
const aclNet = () => net([dev("r1", "router", 0.5, 0.15), dev("sw1", "switch", 0.25, 0.5), dev("pc1", "pc", 0.1, 0.88), dev("pc2", "pc", 0.3, 0.88), dev("pc3", "pc", 0.7, 0.85), dev("pc4", "pc", 0.9, 0.5),
  dev("pc5", "pc", 0.48, 0.88)],
  [cable(1, "r1", "g0/0", "sw1", "g0/1"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "sw1", "f0/2", "pc2", "eth0"), cable(4, "r1", "g0/1", "pc3", "eth0"), cable(5, "r1", "g0/2", "pc4", "eth0"),
    cable(6, "sw1", "f0/3", "pc5", "eth0")]);
const ACL_OUT = ["interface g0/1", "ip access-group 10 out", "exit"];
const aclBase = (lines, apply = ACL_OUT) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "172.16.0.1", "255.255.0.0"), ...iface("g0/1", "192.168.1.1", "255.255.255.0"), ...iface("g0/2", "192.168.2.1", "255.255.255.0"),
    ...lines, ...(lines.length ? apply : []), "end"]),
  ip("pc1", "172.16.200.200", "172.16.0.1", "255.255.0.0"), ip("pc2", "172.16.1.10", "172.16.0.1", "255.255.0.0"), ip("pc3", "192.168.1.10", "192.168.1.1"),
  ip("pc4", "192.168.2.10", "192.168.2.1"), ip("pc5", "172.16.200.201", "172.16.0.1", "255.255.0.0"),
];
const EXAM_ORDER = ["access-list 10 deny 172.16.0.0 0.0.255.255", "access-list 10 permit host 172.16.200.200"];
const FIXED_ORDER = ["access-list 10 permit host 172.16.200.200", "access-list 10 deny 172.16.0.0 0.0.255.255"];
export const ACL_ORDER = BUILD({
  lab: true, kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: ترتيب الأسطر في قائمة الوصول",
  description: "ابنِ الشبكة، جرّب قائمة الامتحان كما هي وانظر ماذا يحدث للحاسوب `172.16.200.200`، ثم اجعل القائمة تسمح له وحده من شبكته، واضغط «تحقّق من شبكتي».",
  intro: "ابنِ راوترًا ومفتاحًا وخمسة حواسيب: أضف R1 أوّلًا ثم SW1، ثم PC1 ثم PC2 ثم PC3 ثم PC4 ثم PC5. صِل `R1 g0/0` بـ SW1، وPC1 وPC2 وPC5 بـ SW1، و`R1 g0/1` بـ PC3، و`R1 g0/2` بـ PC4. "
    + "العناوين: `R1 g0/0 = 172.16.0.1` (القناع `255.255.0.0`)، `R1 g0/1 = 192.168.1.1` (القناع `255.255.255.0`)، `R1 g0/2 = 192.168.2.1` (القناع `255.255.255.0`)؛ `PC1 = 172.16.200.200` (الحاسوب الذي في السؤال)، `PC2 = 172.16.1.10` و`PC5 = 172.16.200.201` (حاسوبان آخران في الشبكة `172.16.0.0/16`)، "
    + "والقناع للثلاثة `255.255.0.0` والبوّابة `172.16.0.1`؛ `PC3 = 192.168.1.10` وبوّابته `192.168.1.1` — PC3 هو الشبكة التي يحميها المدير؛ "
    + "`PC4 = 192.168.2.10` وبوّابته `192.168.2.1` — القائمة ليست على المنفذ نحو PC4. لا تنسَ `no shutdown` في منافذ R1 الثلاثة. "
    + "في الامتحان القائمة باسم MyAccessList؛ المختبر يقبل قوائم بأرقام فقط، لذلك اكتب نفس السطرين في القائمة المعياريّة رقم 10: "
    + "`access-list 10 deny 172.16.0.0 0.0.255.255` ثم `access-list 10 permit host 172.16.200.200`، وضعها على المنفذ نحو PC3: `interface g0/1` ثم `ip access-group 10 out`. "
    + "جرّب `ping 192.168.1.10` من PC1 وانظر النتيجة: هذا ما يحدث للحاسوب `172.16.200.200` في السؤال. "
    + "المطلوب بعد ذلك: المدير يريد أن يصل PC1 وحده من الشبكة `172.16.0.0/16` إلى PC3. إذا كانت القائمة تفعل ذلك فاتركها، وإلّا فغيّرها (لكي تغيّر قائمة: احذفها بـ `no access-list 10` واكتبها من جديد).",
  checks: [
    labReach("pc1", "PC1 (`172.16.200.200`) يصل إلى PC3 (`192.168.1.10`)", "pc1", "192.168.1.10"),
    labReach("blocked", "PC2 (`172.16.1.10`) لا يصل إلى PC3", "pc2", "192.168.1.10", false),
    labReach("blocked5", "PC5 (`172.16.200.201`) لا يصل إلى PC3", "pc5", "192.168.1.10", false),
    labReach("pc2pc4", "PC2 ما زال يصل إلى PC4 (`192.168.2.10`): القائمة تمنعه من PC3 فقط", "pc2", "192.168.2.10"),
  ],
  hints: [
    "لكي ترى القائمة بأسطرها وبترتيبها: `show access-lists` في R1. لكي تغيّرها: `no access-list 10` يحذفها كلّها، ثم اكتب أسطرها من جديد بالترتيب الذي تريده.",
    "إذا لم يصل PC1 إلى PC3: انظر في `show access-lists` أيّ سطر يطابق العنوان `172.16.200.200` أوّلًا عندما يقرأ الراوتر القائمة من الأعلى.",
    "إذا وصل PC2 أو PC5 إلى PC3: القائمة تسمح لأكثر من حاسوب واحد من الشبكة `172.16.0.0/16`. إذا لم يصل PC2 إلى PC4: القائمة على المنفذ الخطأ أو بالاتّجاه الخطأ — مكانها `g0/1` للخارج (`out`).",
  ],
  explanation: "قائمة الوصول تُقرأ بالترتيب، وأوّل سطر يطابق هو الذي يقرّر. في قائمة الامتحان السطر الأول (deny لكل `172.16.0.0/16`) يطابق `172.16.200.200`، فيُمنع، والسطر الثاني لا يُفحص أبدًا — لذلك الجواب «نعم، حُظر». حين يأتي permit host أوّلًا يمرّ PC1، وبقيّة الشبكة (PC2 وPC5) تُمنع بالسطر الثاني. "
    + "ملاحظة: في أجهزة حقيقية قد يرفض النظام إضافة سطر permit host بعد سطر deny يشمل العنوان نفسه؛ المختبر يقبله لكي ترى أثر الترتيب.",
  solution: { config: aclNet(), actions: aclBase(FIXED_ORDER) },
});

// ── 7 أ — Main-SW as the VTP server of the domain Students ─────────────────────────────────────────────────────────────────
// SW1 is Main-SW, SW2 is SW-CL 12 (a VTP client). PC1 on Main-SW stands in for a computer of VLAN12 elsewhere. VLAN 12 is created only
// on the server: SW2 forwards it only when it learned it by VTP, so the ping proves VTP works; `client` proves SW2 did not simply stay a
// server with VLAN 12 typed by hand. The intro never prints the chosen option's lines (review N1): the student types the set chosen
// in SW1 and the same domain and password in SW2; the domain goal (Students) and the password goal judge the choice.
// There is no goal on SW1's VTP mode: the lab refuses `vtp mode transparent` (and the invalid `vtp mode main Server`), so SW1 stays
// in its default server mode and no check can tell a typed `vtp mode server` from the default. The intro says plainly that the lab
// has no Transparent mode, without judging any option; the explanation (served only once the network is right) says why 4 is wrong.
const vtpNet = () => net([dev("sw1", "switch", 0.3, 0.2), dev("sw2", "switch", 0.7, 0.2), dev("pc1", "pc", 0.3, 0.85), dev("pc2", "pc", 0.7, 0.85)],
  [cable(1, "sw1", "g0/1", "sw2", "g0/1"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "sw2", "f0/1", "pc2", "eth0")]);
const VTP_SERVER = ["vtp mode server", "vtp domain Students", "vtp password Tikshuv"];
const VTP_CLIENT = ["vtp mode client", "vtp domain Students", "vtp password Tikshuv"];
const vtpActions = (serverLines, clientLines = VTP_CLIENT) => [
  ...switchCli("sw1", [...ENTER, ...serverLines, "vlan 10", "exit", "vlan 11", "exit", "vlan 12", "exit",
    "interface f0/1", "switchport mode access", "switchport access vlan 12", "exit", "interface g0/1", "switchport mode trunk", "end"]),
  ...switchCli("sw2", [...ENTER, ...clientLines,
    "interface f0/1", "switchport mode access", "switchport access vlan 12", "exit", "interface g0/1", "switchport mode trunk", "end"]),
  ip("pc1", "10.10.20.11"), ip("pc2", "10.10.20.12"),
];
export const VTP = BUILD({
  // its explanation says to whom VTP sends the VLANs: the word missing in 2 هـ (section 1) — the check waits for that page too (review RF5)
  waitAlso: ["l02-p10"],
  kinds: ["switch", "pc"],
  title: "جرّب في المختبر: المفتاح الرئيسي خادم VTP",
  description: "ابنِ مفتاحين، واكتب في المفتاح الرئيسي أوامر خادم VTP التي اخترتها، ثم اضغط «تحقّق من شبكتي»: الـ VLAN التي تُنشأ عليه يجب أن تصل إلى المفتاح الآخر.",
  intro: "ابنِ مفتاحين وحاسوبين: أضف SW1 أوّلًا (هو Main-SW في الرسم) ثم SW2 (هو SW-CL 12)، ثم PC1 ثم PC2. صِل `SW1 g0/1` بـ `SW2 g0/1` (الخطّ المتقطّع في الرسم)، وPC1 بـ `SW1 f0/1`، وPC2 بـ `SW2 f0/1`. "
    + "في SW1: اكتب أوّلًا الأسطر الثلاثة من المجموعة التي اخترتها في السؤال، كما هي. ثم أنشئ `vlan 10` و`vlan 11` و`vlan 12`، ضع `f0/1` في VLAN 12 (`switchport mode access` ثم `switchport access vlan 12`)، واجعل `g0/1` Trunk (`switchport mode trunk`). "
    + "في SW2 (عميل VTP): `vtp mode client`، ثم `vtp domain` و`vtp password` بنفس اسم المجال ونفس كلمة المرور اللذين كتبتهما في SW1 (حرفًا بحرف)؛ ضع `f0/1` في VLAN 12، واجعل `g0/1` Trunk. لا تُنشئ VLAN في SW2: يجب أن يتعلّمها من SW1. "
    + "`PC1 = 10.10.20.11` و`PC2 = 10.10.20.12`، والقناع `255.255.255.0` (لا حاجة لبوّابة). "
    + "انتبه: المختبر لا يدعم الوضع Transparent: يرفض الأمر `vtp mode transparent`، ويبقى المفتاح في وضعه الأوّل server. لذلك لا يستطيع المختبر أن يفحص الوضع Transparent.",
  checks: [
    check("domain", "اسم مجال VTP في SW1 صحيح", "switch.vtpDomain", { deviceId: "sw1", value: "Students" }),
    check("pass", "كلمة مرور VTP في SW1 صحيحة", "switch.vtpPassword", { deviceId: "sw1", value: "Tikshuv" }),
    check("client", "SW2 عميل VTP: `vtp mode client`", "switch.vtpMode", { deviceId: "sw2", value: "client" }),
    check("learned", "VLAN 12 وصلت إلى SW2 من SW1", "switch.vlanExists", { deviceId: "sw2", vlan: 12 }),
    reachGoal("ping", "PC1 يصل إلى PC2 في VLAN 12 عبر الـ Trunk", "pc1", "pc2"),
  ],
  hints: [
    "إذا ردّ المفتاح برسالة خطأ على أحد الأسطر، فهذا السطر ليس أمرًا صحيحًا بهذا الشكل، والمفتاح لم ينفّذه. جرّب `show vtp status` في SW1 وانظر الدور (Operating Mode) واسم المجال.",
    "إذا لم يتحقّق هدف اسم المجال أو كلمة المرور: اقرأ من جديد الأمرين اللذين كتبتهما في SW1، حرفًا بحرف، وافحصهما بـ `show vtp status`.",
    "إذا لم تصل VLAN 12 إلى SW2: افحص `show vtp status` في المفتاحين (الدور، واسم المجال، وكلمة المرور متطابقان؟)، وأنّ `g0/1` Trunk في الطرفين. لا تُنشئ VLAN 12 في SW2 بيدك.",
  ],
  explanation: "خادم VTP ينشر قائمة الـ VLAN التي فيه إلى كل مفتاح عميل في نفس المجال وبنفس كلمة المرور، عبر الـ Trunk. SW2 لم يُنشئ VLAN 12 بنفسه: تعلّمها من SW1، ولذلك يمرّر حركتها ويصل PC1 إلى PC2. "
    + "المجموعة الصحيحة هي 3: `vtp mode server` ثم `vtp domain Students` ثم `vtp password Tikshuv`. المجموعة 1 تقلب الأمرين، والمجموعة 2 فيها أمر غير موجود واسم مجال خطأ (Studensts)، "
    + "والمجموعة 4 تجعل المفتاح Transparent — مفتاح Transparent لا ينشر الـ VLAN التي فيه إلى المفاتيح العميلة (هذا ما لا يستطيع المختبر أن يُريك).",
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
    + "المطلوب: في R1 اكتب أوامر المجموعة التي اخترتها في السؤال، كما هي.",
  checks: [
    check("trunk", "SW1: المنفذ `g0/1` نحو الراوتر في وضع Trunk", "switch.portMode", { deviceId: "sw1", interface: "g0/1", value: "trunk" }),
    check("vlan", "R1: المنفذ الفرعي لـ VLAN12 موجود ومربوط بالـ VLAN الصحيحة", "router.subinterfaceVlan", { deviceId: "r1", interface: "g0/1.20", value: 12 }),
    check("addr", "R1: عنوان المنفذ الفرعي لـ VLAN12 صحيح", "router.ipAddress", { deviceId: "r1", interface: "g0/1.20", value: "10.10.20.1" }),
    reachGoal("far", "PC1 في VLAN10 يصل إلى PC2 في VLAN12", "pc1", "pc2"),
  ],
  hints: [
    "المنفذ الفرعي يُكتب على المنفذ الذي يصل الراوتر بشبكة Students في الرسم «أ». اسمه ورقمه وعنوانه تجدها في الجدول «ب».",
    "الأمر `encapsulation dot1Q` يربط المنفذ الفرعي بـ VLAN: الرقم الذي بعده هو رقم الـ VLAN التي يخدمها المنفذ الفرعي، وليس رقم المنفذ الفرعي نفسه.",
    "إذا لم يصل PC1 إلى PC2: افحص ما كتبته في R1 (على أيّ منفذ كتبت، وأيّ رقم بعد dot1Q، وأيّ عنوان)، وجرّب `ping 10.10.20.1` من PC2. الراوتر لا يقبل عنوانًا في منفذ فرعي قبل أمر encapsulation.",
  ],
  explanation: "في Router-on-a-Stick يمرّ الـ Trunk في كابل واحد إلى منفذ الراوتر، ولكل VLAN منفذ فرعي. الأمر `encapsulation dot1Q 12` يربط المنفذ الفرعي بـ VLAN12 (رقمه 20 مجرّد اسم)، وعنوانه `10.10.20.1` هو بوّابة حواسيب VLAN12. لذلك يوجّه الراوتر بين VLAN10 وVLAN12 — المجموعة 2. "
    + "انتبه: أهداف المختبر تفحص المنفذ الفرعي بالاسم الذي في المجموعة 2 (`g0/1.20`). منفذ فرعيّ باسم آخر (مثل `g0/1.12` مع `encapsulation dot1Q 12`) يعمل في الراوتر الحقيقي أيضًا، لكنّه ليس ما في الجدول ولا جواب السؤال.",
  solution: { config: roasNet(), actions: roasActions(sub20("g0/1.20", 12)) },
});

// ── 7 د — the DHCP pool Teachers on SCHOOL ─────────────────────────────────────────────────────────────────────────────────
// R1 is SCHOOL with Gig0/0 = 10.20.0.254/24 (table «ب», printed on the page of item «أ», not on this one). The plain builder has no
// hub, so a switch SW1 stands in for Hub0. The pool's given lines (ip dhcp pool Teachers, dns-server 8.8.8.8) are in the intro; the
// student writes network and default-router. `rgw` proves R1's g0/0 holds the gateway address of the table: a router given a guessed
// 10.20.0.1 still serves the pool, but is not the network of the question. No pre-check text prints the typed answers.
const dhcpNet = () => net([dev("r1", "router", 0.5, 0.1), dev("sw1", "switch", 0.5, 0.45), dev("pc1", "pc", 0.2, 0.88), dev("pc2", "pc", 0.5, 0.88), dev("pc3", "pc", 0.8, 0.88)],
  [cable(1, "r1", "g0/0", "sw1", "g0/1"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "sw1", "f0/2", "pc2", "eth0"), cable(4, "sw1", "f0/3", "pc3", "eth0")]);
const POOL = ["network 10.20.0.0 255.255.255.0", "default-router 10.20.0.254"];
const dhcpActions = (poolLines, r1g00 = "10.20.0.254") => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", r1g00, "255.255.255.0"), "ip dhcp pool Teachers", ...poolLines, "dns-server 8.8.8.8", "exit", "end"]),
  ...["pc1", "pc2", "pc3"].map(dhcpMode),
];
export const DHCP = BUILD({
  kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: خادم DHCP لشبكة Teachers",
  description: "ابنِ شبكة Teachers، وأكمل في الراوتر مجمع DHCP الذي في السؤال، ثم اضغط «تحقّق من شبكتي»: الحواسيب يجب أن تأخذ عناوينها وبوّابتها منه.",
  intro: "ابنِ راوترًا ومفتاحًا وثلاثة حواسيب: أضف R1 أوّلًا (هو SCHOOL) ثم SW1، ثم PC1 ثم PC2 ثم PC3. في الرسم الحواسيب موصولة بالمحور Hub0؛ في هذا المختبر لا يوجد محور، فالمفتاح SW1 يقوم مقامه. "
    + "صِل `R1 g0/0` بـ SW1 (في الرسم Gig 0/0 نحو Teachers)، والحواسيب الثلاثة بـ SW1. "
    + "في R1: أعطِ `g0/0` عنوانه وقناعه من الجدول «ب» (الجدول في صفحة البند «أ») وشغّله بـ `no shutdown`. "
    + "ثم اكتب المجمع: `ip dhcp pool Teachers`، ثم السطرين الناقصين اللذين أكملتهما في السؤال، ثم `dns-server 8.8.8.8` ثم `exit`. "
    + "في المختبر اكتب القناع بالشكل العشري المنقّط، أربعة أعداد بينها نقاط (المختبر لا يقبل الشكل `/24`). "
    + "في كل حاسوب اختر DHCP في IP Configuration لكي يأخذ عنوانه تلقائيًّا.",
  checks: [
    check("rgw", "R1: عنوان المنفذ `g0/0` كما في الجدول «ب»", "router.ipAddress", { deviceId: "r1", interface: "g0/0", value: "10.20.0.254" }),
    check("net", "المجمع Teachers يوزّع من الشبكة الصحيحة", "router.dhcpNetwork", { deviceId: "r1", pool: "Teachers", value: "10.20.0.0 255.255.255.0" }),
    check("gw", "المجمع Teachers يعطي البوّابة الصحيحة", "router.dhcpDefaultRouter", { deviceId: "r1", pool: "Teachers", value: "10.20.0.254" }),
    check("lease", "PC1 أخذ عنوانه من DHCP", "host.dhcpLease", { deviceId: "pc1", adapter: "eth0", value: true }),
    check("pcgw", "بوّابة PC1 التي وصلته من DHCP صحيحة", "host.gateway", { deviceId: "pc1", adapter: "eth0", value: "10.20.0.254" }),
  ],
  hints: [
    "بعد `network` يأتي عنوان شبكة Teachers ثم قناعها. في المختبر اكتب القناع بالشكل العشري المنقّط: `/24` يعني 24 بتًّا قيمتها 1، وكل 8 بتّات قيمتها 1 تساوي 255.",
    "بعد `default-router` يأتي عنوان البوّابة الذي يأخذه كل حاسوب في شبكة Teachers. ابحث عنه في الجدول «ب» في صفحة البند «أ».",
    "إذا لم يأخذ PC1 عنوانًا: الشبكة في المجمع يجب أن تكون الشبكة التي فيها منفذ الراوتر `g0/0`. جرّب `ipconfig` في PC1، وافحص أسطر المجمع في R1.",
  ],
  explanation: "الراوتر يجيب طلب DHCP الذي يصل إلى منفذ عنوانه داخل شبكة المجمع: `10.20.0.254` داخل `10.20.0.0/24`، فيعطي كل حاسوب عنوانًا حرًّا من هذه الشبكة، والبوّابة `10.20.0.254`، وخادم DNS `8.8.8.8`. "
    + "السطران: `network 10.20.0.0 255.255.255.0` و`default-router 10.20.0.254`. لو كتبت شبكة أخرى (مثل شبكة Students) لما أجاب الراوتر حواسيب Teachers أصلًا. "
    + "انتبه: المختبر يقبل أيضًا `network 10.20.0.254 255.255.255.0` (عنوان داخل الشبكة بدل عنوانها)، والراوتر الحقيقي يرفض هذا السطر؛ جواب السؤال هو عنوان الشبكة `10.20.0.0`.",
  solution: { config: dhcpNet(), actions: dhcpActions(POOL) },
});

// ── negative proofs (src/learning/content/791381b/course791381b.test.ts judges each with the real judge): a near-miss network
// reaches every goal EXCEPT exactly `fails` — so each goal really tests what its label says.
export const PROOFS = [
  { of: VIA, why: "no static route in R1: the target network is unknown",
    network: { config: viaNet(), actions: viaBase([]) }, fails: ["route", "ping"] },
  { of: VIA, why: "via an address in the target network (the exam's wrong option 3): not a next hop R1 can reach",
    network: { config: viaNet(), actions: viaBase(["ip route 172.31.0.0 255.255.0.0 172.31.0.1"]) }, fails: ["route", "ping"] },
  { of: VIA, why: "10.0.0.1 placed on R1 itself (the exam's wrong option 1): the line shows in R1's table, but R1 sends the packets to itself",
    network: { config: viaNet(), actions: viaBase([VIA_ROUTE], "10.0.0.1", "10.0.0.2") }, fails: ["ping"] },
  { of: VIA, why: "the route through the exit interface g0/1: the network is known, but not via 10.0.0.1 as in the question",
    network: { config: viaNet(), actions: viaBase(["ip route 172.31.0.0 255.255.0.0 g0/1"]) }, fails: ["route", "ping"] },
  { of: ACL_ORDER, why: "the exam's own order: the deny line matches 172.16.200.200 first",
    network: { config: aclNet(), actions: aclBase(EXAM_ORDER) }, fails: ["pc1"] },
  { of: ACL_ORDER, why: "permit 172.16.200.0 0.0.0.255 (PC1's /24, not PC1 alone) before the deny: PC5 (172.16.200.201) gets through too",
    network: { config: aclNet(), actions: aclBase(["access-list 10 permit 172.16.200.0 0.0.0.255", "access-list 10 deny 172.16.0.0 0.0.255.255"]) }, fails: ["blocked5"] },
  { of: ACL_ORDER, why: "no list at all: PC2 and PC5 reach PC3",
    network: { config: aclNet(), actions: aclBase([]) }, fails: ["blocked", "blocked5"] },
  { of: ACL_ORDER, why: "deny host 172.16.1.10 then permit any: only PC2 is stopped, PC5 of the same network gets through",
    network: { config: aclNet(), actions: aclBase(["access-list 10 deny host 172.16.1.10", "access-list 10 permit any"]) }, fails: ["blocked5"] },
  { of: ACL_ORDER, why: "the right list applied inbound on g0/0 (PC1's side): PC2 loses PC4 too, not only PC3",
    network: { config: aclNet(), actions: aclBase(FIXED_ORDER, ["interface g0/0", "ip access-group 10 in", "exit"]) }, fails: ["pc2pc4"] },
  { of: ACL_ORDER, why: "permit host 172.16.200.200 then deny any, inbound on g0/0: everything but PC1 is cut off, PC4 too",
    network: { config: aclNet(), actions: aclBase(["access-list 10 permit host 172.16.200.200", "access-list 10 deny any"], ["interface g0/0", "ip access-group 10 in", "exit"]) }, fails: ["pc2pc4"] },
  { of: VTP, why: "the domain misspelled Studensts on SW1 only: the client learns nothing",
    network: { config: vtpNet(), actions: vtpActions(["vtp mode server", "vtp domain Studensts", "vtp password Tikshuv"]) }, fails: ["domain", "learned", "ping"] },
  { of: VTP, why: "the exam's option 2 typed in SW1 (mode main Server is refused) and its domain Studensts copied to SW2: VTP works, the domain is wrong",
    network: { config: vtpNet(), actions: vtpActions(["vtp mode main Server", "vtp domain Studensts", "vtp password Tikshuv"], ["vtp mode client", "vtp domain Studensts", "vtp password Tikshuv"]) }, fails: ["domain"] },
  { of: VTP, why: "the exam's option 1 typed in SW1 (domain Server, mode Students is refused) and its domain copied to SW2",
    network: { config: vtpNet(), actions: vtpActions(["vtp domain Server", "vtp mode Students", "vtp password Tikshuv"], ["vtp mode client", "vtp domain Server", "vtp password Tikshuv"]) }, fails: ["domain"] },
  { of: VTP, why: "no VTP password on the server: the client's password does not match",
    network: { config: vtpNet(), actions: vtpActions(VTP_SERVER.slice(0, 2)) }, fails: ["pass", "learned", "ping"] },
  { of: VTP, why: "Main-SW made a client too: no server in the domain, VLAN 12 is never created or sent",
    network: { config: vtpNet(), actions: vtpActions(["vtp mode client", "vtp domain Students", "vtp password Tikshuv"]) }, fails: ["learned", "ping"] },
  { of: VTP, why: "no VTP line in SW1 at all (default server, no domain, no password): the client learns nothing",
    network: { config: vtpNet(), actions: vtpActions([]) }, fails: ["domain", "pass", "learned", "ping"] },
  { of: VTP, why: "SW2 left a server with VLAN 12 typed by hand: the VLAN is there and the ping works, but nothing was learned by VTP",
    network: { config: vtpNet(), actions: vtpActions(VTP_SERVER, ["vlan 12", "exit"]) }, fails: ["client"] },
  { of: DOT1Q, why: "dot1Q 11 on the sub-interface (the exam's option 3): VLAN12 has no gateway",
    network: { config: roasNet(), actions: roasActions(sub20("g0/1.20", 11)) }, fails: ["vlan", "far"] },
  { of: DOT1Q, why: "the sub-interface on g0/0, the Teachers port (the exam's options 1 and 4)",
    network: { config: roasNet(), actions: roasActions(sub20("g0/0.20", 12)) }, fails: ["vlan", "addr", "far"] },
  { of: DHCP, why: "a guessed default-router 10.20.0.1 instead of the router's own address",
    network: { config: dhcpNet(), actions: dhcpActions(["network 10.20.0.0 255.255.255.0", "default-router 10.20.0.1"]) }, fails: ["gw", "pcgw"] },
  { of: DHCP, why: "the Students network in the Teachers pool: the router does not answer the Teachers computers",
    network: { config: dhcpNet(), actions: dhcpActions(["network 10.10.0.0 255.255.0.0", "default-router 10.20.0.254"]) }, fails: ["net", "lease", "pcgw"] },
  { of: DHCP, why: "R1 g0/0 given a guessed 10.20.0.1 (not table «ب»'s address) and the pool's gateway guessed the same: everything works, but it is not the question's network",
    network: { config: dhcpNet(), actions: dhcpActions(["network 10.20.0.0 255.255.255.0", "default-router 10.20.0.1"], "10.20.0.1") }, fails: ["rgw", "gw", "pcgw"] },
  { of: DHCP, why: "R1 g0/0 = 10.20.0.1 while the pool hands out 10.20.0.254: the computers get a gateway nobody holds",
    network: { config: dhcpNet(), actions: dhcpActions(POOL, "10.20.0.1") }, fails: ["rgw"] },
];
