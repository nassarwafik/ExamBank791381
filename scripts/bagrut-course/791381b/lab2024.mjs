// BGB3 — «جرّب في المختبر» for the summer 2024 exam (docs/enterprise-bagrut-exam-books.md §12): the networks of السؤال 26 ي أ،
// 26 ي ب–ي د and 26 ط ز, rebuilt at the exam's own addresses. The router ports are the lab's (g0/0, g0/1, s0/0/0) where the exam
// prints Fa0/0; the intro says so.
import { BUILD, dev, cable, net, routerCli, switchCli, ip, ENTER, iface, linkGoal, reachGoal, labReach, labRoute, check } from "../netbuild.mjs";

// ── 26 ي أ — OSPF on R1 ─────────────────────────────────────────────────────────────────────────────────────────────────────
// The exam's R1 joins 192.168.10.0/24 and 172.16.0.0/16. To SEE OSPF work, a second router R2 sits on 172.16.0.0/16 with its own
// network 192.168.20.0/24, already running OSPF (its commands are in the intro); the student writes R1's two network commands.
// R2's lines name its two ports by address (wildcard 0.0.0.0), so the intro never prints the answers of the page's questions
// (review RF1). The link is 172.16.1.0 inside 172.16.0.0/16: a /24 wildcard on R1's 172.16.0.0 line misses it (a proof).
const OSPF_R2 = ["router ospf 1", "network 192.168.20.1 0.0.0.0 area 0", "network 172.16.1.2 0.0.0.0 area 0", "exit"];
const ospfNet = () => net([dev("r1", "router", 0.3, 0.15), dev("r2", "router", 0.7, 0.15), dev("pc1", "pc", 0.3, 0.85), dev("pc2", "pc", 0.7, 0.85)],
  [cable(1, "r1", "g0/1", "r2", "g0/1"), cable(2, "r1", "g0/0", "pc1", "eth0"), cable(3, "r2", "g0/0", "pc2", "eth0")]);
const ospfBase = r1Ospf => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.10.1", "255.255.255.0"), ...iface("g0/1", "172.16.1.1", "255.255.0.0"), ...r1Ospf, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "192.168.20.1", "255.255.255.0"), ...iface("g0/1", "172.16.1.2", "255.255.0.0"), ...OSPF_R2, "end"]),
  ip("pc1", "192.168.10.10", "192.168.10.1"), ip("pc2", "192.168.20.10", "192.168.20.1"),
];
export const OSPF = BUILD({
  lab: true, kinds: ["router", "pc"],
  title: "جرّب في المختبر: OSPF في الراوتر R1",
  description: "ابنِ شبكة السؤال، واكتب في R1 أمرَي network اللذين أكملتهما، ثم اضغط «تحقّق من شبكتي».",
  intro: "ابنِ راوترين وحاسوبين: أضف R1 أوّلًا ثم R2، ثم PC1 ثم PC2. صِل `R1 g0/0` بـ PC1، و`R2 g0/0` بـ PC2، و`R1 g0/1` بـ `R2 g0/1` (هذا الرابط هو الشبكة `172.16.0.0/16` من الرسم). "
    + "العناوين: `R1 g0/0 = 192.168.10.1` و`R2 g0/0 = 192.168.20.1` بالقناع `255.255.255.0`، و`R1 g0/1 = 172.16.1.1` و`R2 g0/1 = 172.16.1.2` بالقناع `255.255.0.0`؛ `PC1 = 192.168.10.10` وبوّابته `192.168.10.1`، `PC2 = 192.168.20.10` وبوّابته `192.168.20.1` (القناع `255.255.255.0`). لا تنسَ `no shutdown` في كل منفذ. "
    + "في R2 اكتب: `router ospf 1` ثم `network 192.168.20.1 0.0.0.0 area 0` ثم `network 172.16.1.2 0.0.0.0 area 0` (هنا كل سطر يضمّ منفذًا واحدًا بعنوانه، فالـ wildcard هو `0.0.0.0`). "
    + "وفي R1 اكتب `router ospf 1` والأمرين اللذين أكملتهما في السؤال. (في الامتحان اسم المنفذ Fa0/0؛ في المختبر g0/0 وg0/1.)",
  checks: [
    linkGoal("link", "R1 وR2 موصولان (الشبكة `172.16.0.0/16`)", "r1", "r2"),
    labRoute("r2", "R2 تعلّم شبكة R1 `192.168.10.0/24` بـ OSPF (الحرف O)", "r2", "192.168.10.0/24", "O"),
    labRoute("r1", "R1 تعلّم الشبكة `192.168.20.0/24` بـ OSPF (الحرف O)", "r1", "192.168.20.0/24", "O"),
    labReach("ping", "PC1 يصل إلى PC2 (`192.168.20.10`)", "pc1", "192.168.20.10"),
  ],
  hints: [
    "الـ wildcard عكس القناع: اطرح كل خانة من خانات القناع من 255.",
    "في R1 سطر network لكل شبكة موصولة به: عنوان الشبكة (لا عنوان المنفذ)، ثم الـ wildcard، ثم `area 0`.",
    "إذا لم يتعلّم R2 الشبكة `192.168.10.0/24`، فالسطر الأول ناقص في R1. جرّب `show ip route` في R2.",
  ],
  explanation: "كل أمر network في OSPF يقول للراوتر: شغّل OSPF على المنافذ التي في هذه الشبكة، وأعلن عنها لجيرانك. السطر الأول يعلن شبكة PC1، والثاني يشغّل OSPF على الرابط إلى R2، فيتبادلان المسارات ويظهر الحرف O في جدول التوجيه. "
    + "انتبه: المختبر لا يميّز المناطق، فلو كتبت area أخرى لشبكة PC1 لتعلّمها R2 هنا بالحرف O؛ الراوتر الحقيقي يعرضها بـ O IA. والجواب: area 0. "
    + "ويقبل المختبر أيضًا سطرًا أوسع يضمّ عنوان المنفذ (مثل `192.168.0.0 0.0.255.255`)، لكنّ جواب السؤال هو wildcard الشبكة نفسها: `0.0.0.255`.",
  solution: { config: ospfNet(), actions: ospfBase(["router ospf 1", "network 192.168.10.0 0.0.0.255 area 0", "network 172.16.0.0 0.0.255.255 area 0", "exit"]) },
});

// ── 26 ي ب – ي د — a static route in R2, then ACL 30 in R1 ─────────────────────────────────────────────────────────────────
// The exam's network: R2 —serial— R1, R1 has PC-1 (192.16.1.0/24) and PC-2 (192.16.2.0/24). The Internet behind R2 is a computer
// PC3 on R2's own network 192.16.4.0/24 here, so the static route and the ACL can be seen working. A second computer PC4 shares
// PC-2's network through SW1 (review RF1): the exam stops PC-2 alone (`deny 192.16.2.1 0.0.0.0`), so a list that stops the whole
// network 192.16.2.0/24 stops PC4 too and is wrong.
const aclNet = () => net([dev("r1", "router", 0.35, 0.2), dev("r2", "router", 0.8, 0.2), dev("sw1", "switch", 0.15, 0.5), dev("pc1", "pc", 0.55, 0.85), dev("pc2", "pc", 0.05, 0.85), dev("pc3", "pc", 0.8, 0.85), dev("pc4", "pc", 0.3, 0.85)],
  [cable(1, "r1", "s0/0/0", "r2", "s0/0/0"), cable(2, "r1", "g0/0", "pc1", "eth0"), cable(3, "r1", "g0/1", "sw1", "f0/1"), cable(4, "sw1", "f0/2", "pc2", "eth0"),
    cable(5, "sw1", "f0/3", "pc4", "eth0"), cable(6, "r2", "g0/0", "pc3", "eth0")]);
const aclBase = (r2Routes, r1Acl) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.16.1.254", "255.255.255.0"), ...iface("g0/1", "192.16.2.254", "255.255.255.0"),
    ...iface("s0/0/0", "192.16.3.1", "255.255.255.0", ["clock rate 64000"]), "ip route 0.0.0.0 0.0.0.0 192.16.3.2", ...r1Acl, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "192.16.4.254", "255.255.255.0"), ...iface("s0/0/0", "192.16.3.2", "255.255.255.0"), ...r2Routes, "end"]),
  ip("pc1", "192.16.1.1", "192.16.1.254"), ip("pc2", "192.16.2.1", "192.16.2.254"), ip("pc3", "192.16.4.10", "192.16.4.254"), ip("pc4", "192.16.2.2", "192.16.2.254"),
];
const R2_ROUTES = ["ip route 192.16.2.0 255.255.255.0 192.16.3.1", "ip route 192.16.1.0 255.255.255.0 192.16.3.1"];
const ACL30 = ["access-list 30 deny 192.16.2.1 0.0.0.0", "access-list 30 permit any", "interface g0/0", "ip access-group 30 out", "exit"];
export const STATIC_ACL = BUILD({
  lab: true, kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: التوجيه الثابت وقائمة الوصول 30",
  description: "ابنِ شبكة البنود «ي ب» – «ي د»: اكتب في R2 التوجيه الثابت إلى شبكة PC-2، وفي R1 قائمة الوصول 30، ثم اضغط «تحقّق من شبكتي».",
  intro: "ابنِ راوترين ومفتاحًا وأربعة حواسيب: أضف R1 أوّلًا ثم R2، ثم المفتاح SW1، ثم PC1 ثم PC2 ثم PC3 ثم PC4. "
    + "صِل `R1 g0/0` بـ PC1 (الحاسوب PC-1)، و`R1 g0/1` بالمنفذ `f0/1` في SW1، وPC2 (الحاسوب PC-2) بـ `f0/2` في SW1، وPC4 (حاسوب آخر في شبكة PC-2، ليس في الرسم) بـ `f0/3` في SW1، والراوترين بكابل تسلسلي من `s0/0/0` إلى `s0/0/0`، و`R2 g0/0` بـ PC3 (هو مكان الإنترنت في الرسم). "
    + "العناوين كما في الامتحان (القناع `255.255.255.0` في كل مكان): `R1 g0/0 = 192.16.1.254`، `R1 g0/1 = 192.16.2.254`، `R1 s0/0/0 = 192.16.3.1` ومعه `clock rate 64000`، `R2 s0/0/0 = 192.16.3.2`، `R2 g0/0 = 192.16.4.254`؛ "
    + "`PC1 = 192.16.1.1` وبوّابته `192.16.1.254`، `PC2 = 192.16.2.1` وبوّابته `192.16.2.254`، `PC3 = 192.16.4.10` وبوّابته `192.16.4.254`، `PC4 = 192.16.2.2` وبوّابته `192.16.2.254`. لا تنسَ `no shutdown` في كل منفذ. "
    + "في R1 أضف طريقًا افتراضيًّا نحو R2: `ip route 0.0.0.0 0.0.0.0 192.16.3.2`. "
    + "المطلوب: (1) في R2 التوجيه الثابت إلى شبكة PC-2 (جواب «ي ب»)، وكذلك إلى شبكة PC-1؛ (2) في R1 قائمة الوصول 30 التي تمنع PC-2 من الدخول إلى مقطع PC-1 (جواب «ي د»)، على المنفذ g0/0 نحو PC-1 للخارج (out).",
  checks: [
    linkGoal("wan", "R1 وR2 موصولان بالخطّ التسلسلي", "r1", "r2"),
    labRoute("route", "R2 يعرف شبكة PC-2 `192.16.2.0/24` بتوجيه ثابت (S)", "r2", "192.16.2.0/24", "S"),
    labReach("pc3pc2", "PC3 (جهة الإنترنت) يصل إلى PC-2 (`192.16.2.1`)", "pc3", "192.16.2.1"),
    labReach("blocked", "PC-2 لا يصل إلى PC-1 (ممنوع بالقائمة 30)", "pc2", "192.16.1.1", false),
    labReach("pc3pc1", "PC3 ما زال يصل إلى PC-1 (`192.16.1.1`)", "pc3", "192.16.1.1"),
    labReach("pc4pc1", "PC4 (في شبكة PC-2) ما زال يصل إلى PC-1: القائمة تمنع PC-2 وحده", "pc4", "192.16.1.1"),
    labReach("pc2out", "PC-2 ما زال يصل إلى PC3 (القائمة لا تمنعه من غير ذلك)", "pc2", "192.16.4.10"),
  ],
  hints: [
    "في R2: `ip route 192.16.2.0 255.255.255.0 192.16.3.1` — الشبكة، قناعها، ثم عنوان R1 على الخطّ بينهما. وبنفس الطريقة للشبكة `192.16.1.0`.",
    "في R1 قائمة معيارية رقمها 30 تفحص المصدر فقط: سطر يمنع عنوان PC-2 وحده (wildcard من أصفار)، ثم سطر يسمح بكل الباقي — بدونه يمنع الـ deny الخفيّ كل شيء.",
    "ثم اربط القائمة بالمنفذ الذي يقود إلى PC-1، باتّجاه الخروج (`ip access-group 30 out` داخل ذلك المنفذ). جرّب `show access-lists`.",
  ],
  explanation: "التوجيه الثابت يعلّم R2 أين الشبكة البعيدة: كل رزمة إلى `192.16.2.0/24` تُرسل إلى R1 (`192.16.3.1`). قائمة الوصول 30 قائمة معياريّة تفحص المصدر فقط: على المنفذ نحو PC-1 تمنع ما مصدره PC-2، وتسمح بكل ما عداه؛ لذلك ما زال PC-2 يصل إلى غير PC-1، وما زال الآخرون يصلون إلى PC-1، ومنهم PC4 في شبكة PC-2 نفسها (الـ wildcard `0.0.0.0` يطابق عنوانًا واحدًا فقط).",
  solution: { config: aclNet(), actions: aclBase(R2_ROUTES, ACL30) },
});

// ── 26 ط ز — Router-on-a-Stick, the fault fixed ────────────────────────────────────────────────────────────────────────────
// The exam's R1 has `encapsulation dot1q 15` on the sub-interface of PC-1's network although PC-1 is in VLAN 10. The student builds
// the network right: the sub-interface of 192.168.10.254 tagged for VLAN 10.
const roasNet = () => net([dev("r1", "router", 0.5, 0.1), dev("sw1", "switch", 0.5, 0.45), dev("pc1", "pc", 0.25, 0.88), dev("pc2", "pc", 0.75, 0.88)],
  [cable(1, "r1", "g0/0", "sw1", "g0/1"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "sw1", "f0/15", "pc2", "eth0")]);
const roasActions = vlanOfSub15 => [
  ...switchCli("sw1", [...ENTER, "vlan 10", "exit", "vlan 20", "exit",
    "interface f0/1", "switchport mode access", "switchport access vlan 10", "exit",
    "interface f0/15", "switchport mode access", "switchport access vlan 20", "exit",
    "interface g0/1", "switchport mode trunk", "end"]),
  ...routerCli("r1", [...ENTER, "interface g0/0", "no shutdown", "exit",
    "interface g0/0.15", "encapsulation dot1Q " + vlanOfSub15, "ip address 192.168.10.254 255.255.255.0", "exit",
    "interface g0/0.20", "encapsulation dot1Q 20", "ip address 192.168.20.254 255.255.255.0", "end"]),
  ip("pc1", "192.168.10.1", "192.168.10.254"), ip("pc2", "192.168.20.1", "192.168.20.254"),
];
export const ROAS = BUILD({
  kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: Router-on-a-Stick بعد الإصلاح",
  description: "ابنِ شبكة السؤال بالإصلاح الصحيح، ثم اضغط «تحقّق من شبكتي»: PC-1 في VLAN 10 يجب أن يصل إلى PC-2 في VLAN 20.",
  intro: "ابنِ راوترًا R1 ومفتاحًا SW1 وحاسوبين PC1 ثم PC2. صِل `R1 g0/0` بالمنفذ `g0/1` في SW1 (في الامتحان Gi1/1)، وPC1 بـ `f0/1`، وPC2 بـ `f0/15`. "
    + "في SW1: `vlan 10` ثم `vlan 20` (كل واحد ثم `exit`)؛ ثم `interface f0/1` و`switchport mode access` و`switchport access vlan 10`، و`interface f0/15` و`switchport mode access` و`switchport access vlan 20`؛ ثم `interface g0/1` و`switchport mode trunk` (المنفذ نحو الراوتر). "
    + "في R1: شغّل `g0/0` (`no shutdown`، بلا عنوان)، وعرّف المنفذين الفرعيّين كما في المخرَج: `g0/0.15` بالعنوان `192.168.10.254` و`g0/0.20` بالعنوان `192.168.20.254`، كلاهما بالقناع `255.255.255.0` — لكن بالإصلاح الذي وجدته في السؤال. "
    + "`PC1 = 192.168.10.1` وبوّابته `192.168.10.254`، `PC2 = 192.168.20.1` وبوّابته `192.168.20.254` (القناع `255.255.255.0`).",
  checks: [
    check("trunk", "SW1: المنفذ `g0/1` نحو الراوتر في وضع Trunk", "switch.portMode", { deviceId: "sw1", interface: "g0/1", value: "trunk" }),
    check("a1", "SW1: المنفذ `f0/1` (PC-1) في VLAN 10", "switch.accessVlan", { deviceId: "sw1", interface: "f0/1", value: 10 }),
    check("a2", "SW1: المنفذ `f0/15` (PC-2) في VLAN 20", "switch.accessVlan", { deviceId: "sw1", interface: "f0/15", value: 20 }),
    check("s15", "R1: المنفذ الفرعي `g0/0.15` (بوّابة PC-1) مربوط بالـ VLAN الصحيحة", "router.subinterfaceVlan", { deviceId: "r1", interface: "g0/0.15", value: 10 }),
    check("s20", "R1: المنفذ الفرعي `g0/0.20` مربوط بـ VLAN 20", "router.subinterfaceVlan", { deviceId: "r1", interface: "g0/0.20", value: 20 }),
    reachGoal("far", "PC-1 في VLAN 10 يصل إلى PC-2 في VLAN 20", "pc1", "pc2"),
  ],
  hints: [
    "في SW1: `interface g0/1` ثم `switchport mode trunk`.",
    "في R1: `interface g0/0.15` ثم `encapsulation dot1Q 10` ثم `ip address 192.168.10.254 255.255.255.0` — رقم الـ VLAN في encapsulation هو ما يهمّ، لا رقم المنفذ الفرعي.",
    "جرّب أوّلًا `encapsulation dot1Q 15` كما في الامتحان، وانظر أنّ PC-1 لا يصل؛ ثم أصلحه.",
  ],
  explanation: "الراوتر يعرف لأيّ VLAN ينتمي المنفذ الفرعي من الأمر encapsulation dot1Q فقط. PC-1 في VLAN 10، فبوّابته `192.168.10.254` يجب أن تكون على منفذ فرعي معرّف لـ VLAN 10. اسم المنفذ الفرعي (15) يمكن أن يبقى كما هو.",
  solution: { config: roasNet(), actions: roasActions(10) },
});

// ── negative proofs (src/learning/content/791381b/course791381b.test.ts judges each with the real judge): a near-miss network
// reaches every goal EXCEPT exactly `fails` — so each goal really tests what its label says.
export const PROOFS = [
  { of: OSPF, why: "R1 without its first network command: R2 never learns PC1's network",
    network: { config: ospfNet(), actions: ospfBase(["router ospf 1", "network 172.16.0.0 0.0.255.255 area 0", "exit"]) }, fails: ["r2", "ping"] },
  { of: OSPF, why: "the /24 wildcard on the /16 link (172.16.0.0 0.0.0.255) misses R1's port 172.16.1.1: no neighbour, nothing learned",
    network: { config: ospfNet(), actions: ospfBase(["router ospf 1", "network 192.168.10.0 0.0.0.255 area 0", "network 172.16.0.0 0.0.0.255 area 0", "exit"]) }, fails: ["r2", "r1", "ping"] },
  { of: STATIC_ACL, why: "no static route to PC-2's network in R2",
    network: { config: aclNet(), actions: aclBase(R2_ROUTES.slice(1), ACL30) }, fails: ["route", "pc3pc2", "pc2out"] },
  { of: STATIC_ACL, why: "ACL 30 without «permit any»: the implicit deny closes PC-1's segment to everyone",
    network: { config: aclNet(), actions: aclBase(R2_ROUTES, ACL30.filter(l => !l.includes("permit"))) }, fails: ["pc3pc1", "pc4pc1"] },
  { of: STATIC_ACL, why: "no ACL at all: PC-2 reaches PC-1",
    network: { config: aclNet(), actions: aclBase(R2_ROUTES, []) }, fails: ["blocked"] },
  { of: STATIC_ACL, why: "the whole network denied (deny 192.16.2.1 0.0.0.255 = 192.16.2.0/24): PC4 is stopped too",
    network: { config: aclNet(), actions: aclBase(R2_ROUTES, ["access-list 30 deny 192.16.2.1 0.0.0.255", ...ACL30.slice(1)]) }, fails: ["pc4pc1"] },
  { of: ROAS, why: "the exam's own fault: dot1Q 15 on PC-1's gateway",
    network: { config: roasNet(), actions: roasActions(15) }, fails: ["s15", "far"] },
];
