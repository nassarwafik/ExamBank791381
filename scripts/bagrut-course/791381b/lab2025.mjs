// BGB3 — «جرّب في المختبر» for the summer 2025 exam (docs/enterprise-bagrut-exam-books.md §12): the trunk of السؤال 23 أ, and the
// networks of 23 ز (ACL 60), 23 ي (a static route by exit interface) and 23 ي أ (OSPF in Router0), rebuilt at the exam's own addresses.
// The builder names devices by creation order (r1 → R1), so the exam's Router0 / Router1 / Router4 are R1 / R2 here; the intros say
// which is which. The router ports are the lab's (g0/0 – g0/3, s0/0/0) where the exam prints Fa0/0, Fa4/0 …; the intros say so too.
import { BUILD, dev, cable, net, routerCli, switchCli, ip, ENTER, iface, linkGoal, reachGoal, labReach, labRoute, check } from "../netbuild.mjs";

// ── 23 أ — a trunk between two switches carries many VLANs ───────────────────────────────────────────────────────────────
// The item is true / false about the trunk. Statement 1 (a trunk carries many VLANs between switches) and statement 2 (the PCs' ports
// are access, not trunk) are seen working: two switches, VLAN 10 and VLAN 20 on each, one cable between them. All four PCs share one
// subnet on purpose, so only the VLAN keeps PC1 and PC2 apart.
const trunkNet = () => net([dev("sw1", "switch", 0.3, 0.35), dev("sw2", "switch", 0.7, 0.35),
  dev("pc1", "pc", 0.15, 0.88), dev("pc2", "pc", 0.4, 0.88), dev("pc3", "pc", 0.6, 0.88), dev("pc4", "pc", 0.85, 0.88)],
  [cable(1, "sw1", "g0/1", "sw2", "g0/1"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "sw1", "f0/2", "pc2", "eth0"),
    cable(4, "sw2", "f0/1", "pc3", "eth0"), cable(5, "sw2", "f0/2", "pc4", "eth0")]);
const ACCESS = ["vlan 10", "exit", "vlan 20", "exit",
  "interface f0/1", "switchport mode access", "switchport access vlan 10", "exit",
  "interface f0/2", "switchport mode access", "switchport access vlan 20", "exit"];
const TRUNK = ["interface g0/1", "switchport mode trunk", "exit"];
const trunkActions = (sw1Trunk, sw2Trunk) => [
  ...switchCli("sw1", [...ENTER, ...ACCESS, ...sw1Trunk, "end"]),
  ...switchCli("sw2", [...ENTER, ...ACCESS, ...sw2Trunk, "end"]),
  ip("pc1", "192.168.1.1", "", "255.255.255.0"), ip("pc2", "192.168.1.2", "", "255.255.255.0"),
  ip("pc3", "192.168.1.3", "", "255.255.255.0"), ip("pc4", "192.168.1.4", "", "255.255.255.0"),
];
export const TRUNK_VLANS = BUILD({
  kinds: ["switch", "pc"],
  title: "جرّب في المختبر: VLAN 10 وVLAN 20 في مفتاحين",
  description: "ابنِ مفتاحين، وفي كل مفتاح VLAN 10 وVLAN 20، ثم اضغط «تحقّق من شبكتي».",
  intro: "ابنِ مفتاحين وأربعة حواسيب: أضف SW1 أوّلًا ثم SW2، ثم PC1 ثم PC2 ثم PC3 ثم PC4. "
    + "صِل المنفذ `g0/1` في SW1 بالمنفذ `g0/1` في SW2. في SW1: PC1 على `f0/1` وPC2 على `f0/2`. في SW2: PC3 على `f0/1` وPC4 على `f0/2`. "
    + "العناوين (القناع `255.255.255.0`، بلا بوّابة): `PC1 = 192.168.1.1`، `PC2 = 192.168.1.2`، `PC3 = 192.168.1.3`، `PC4 = 192.168.1.4`. "
    + "في كل واحد من المفتاحين: `vlan 10` ثم `exit`، `vlan 20` ثم `exit`؛ وضع الحاسوب على `f0/1` في VLAN 10 والحاسوب على `f0/2` في VLAN 20. "
    + "المطلوب منك: اضبط المنفذ `g0/1` في المفتاحين بحيث يصل كل حاسوب إلى الحاسوب الذي في الـ VLAN نفسها على المفتاح الآخر. "
    + "إن لم تعرف الأوامر، تظهر في التلميحات بعد «تحقّق من شبكتي».",
  checks: [
    check("t1", "SW1: المنفذ `g0/1` نحو SW2 في الوضع الصحيح", "switch.portMode", { deviceId: "sw1", interface: "g0/1", value: "trunk" }),
    check("t2", "SW2: المنفذ `g0/1` نحو SW1 في الوضع الصحيح", "switch.portMode", { deviceId: "sw2", interface: "g0/1", value: "trunk" }),
    reachGoal("v10", "PC1 يصل إلى PC3 — كلاهما في VLAN 10", "pc1", "pc3"),
    reachGoal("v20", "PC2 يصل إلى PC4 — كلاهما في VLAN 20", "pc2", "pc4"),
    reachGoal("sep", "PC1 في VLAN 10 لا يصل إلى PC2 في VLAN 20، مع أنّهما على نفس المفتاح", "pc1", "pc2", false),
  ],
  hints: [
    "منافذ الحواسيب في كل مفتاح: `interface f0/1` ثم `switchport mode access` ثم `switchport access vlan 10` ثم `exit`؛ و`interface f0/2` ثم `switchport mode access` ثم `switchport access vlan 20` ثم `exit`.",
    "الـ trunk يُعرَّف على المنفذ الذي بين المفتاحين، لا على منافذ الحواسيب.",
    "في SW1 وفي SW2: `interface g0/1` ثم `switchport mode trunk`.",
    "في المختبر، إذا جعلت trunk في مفتاح واحد فقط، يبقى منفذ المفتاح الآخر access (المختبر لا يتفاوض على الـ trunk كما يفعل DTP في المفاتيح الحقيقيّة)، فيرمي الإطارات التي عليها رقم VLAN، ولن يصل PC1 إلى PC3.",
  ],
  explanation: "منفذ trunk يحمل إطارات كل الـ VLANs على كابل واحد، وكل إطار يحمل علامة (tag) برقم الـ VLAN حسب 802.1Q، إلا إطارات الـ `native VLAN` (كافتراض `VLAN 1`) التي تمرّ بلا علامة — هذا هو القول 1 الصحيح. منافذ الحواسيب access في VLAN واحد (القول 2 غير صحيح). والحاسوب PC1 لا يصل إلى PC2 لأنّهما في VLANين مختلفين، حتى في نفس الشبكة ونفس المفتاح. والـ trunk يصلح أيضًا بين مفتاح وراوتر (Router-on-a-Stick)، لذلك القول 3 غير صحيح.",
  solution: { config: trunkNet(), actions: trunkActions(TRUNK, TRUNK) },
});

// ── 23 ز — ACL 60: PC2 may not leave through Router0 ─────────────────────────────────────────────────────────────────────
// The exam's Router0 (here R1) has the LAN 192.168.1.0/24 (Switch0, PC1 .4, PC2 .5) and the link Fa4/0 to Router1 (here R2), which
// leads to the web server 140.18.32.14/16. The link's addresses and Router1's port address are not in the drawing; the intro gives
// them, the two routes, and the line that applies the list (the item asks for the two list lines only).
const aclNet = () => net([dev("r1", "router", 0.3, 0.15), dev("r2", "router", 0.75, 0.15), dev("sw1", "switch", 0.3, 0.5),
  dev("pc1", "pc", 0.15, 0.88), dev("pc2", "pc", 0.45, 0.88), dev("srv1", "server", 0.75, 0.78), dev("pc3", "pc", 0.05, 0.6)],
  [cable(1, "r1", "g0/1", "r2", "g0/1"), cable(2, "r1", "g0/0", "sw1", "g0/1"), cable(3, "sw1", "f0/1", "pc1", "eth0"),
    cable(4, "sw1", "f0/2", "pc2", "eth0"), cable(5, "r2", "g0/0", "srv1", "eth0"), cable(6, "sw1", "f0/3", "pc3", "eth0")]);
const APPLY_OUT = ["interface g0/1", "ip access-group 60 out", "exit"];
const aclBase = (acl, apply = APPLY_OUT, r2Acl = []) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.1.1", "255.255.255.0"), ...iface("g0/1", "10.0.0.1", "255.255.255.0"),
    "ip route 0.0.0.0 0.0.0.0 10.0.0.2", ...acl, ...apply, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/1", "10.0.0.2", "255.255.255.0"), ...iface("g0/0", "140.18.0.1", "255.255.0.0"),
    "ip route 192.168.1.0 255.255.255.0 10.0.0.1", ...r2Acl, "end"]),
  ip("pc1", "192.168.1.4", "192.168.1.1"), ip("pc2", "192.168.1.5", "192.168.1.1"), ip("srv1", "140.18.32.14", "140.18.0.1", "255.255.0.0"),
  ip("pc3", "192.168.1.6", "192.168.1.1"),
];
const ACL60 = ["access-list 60 deny 192.168.1.5 0.0.0.0", "access-list 60 permit any"];
export const ACL60_PC2 = BUILD({
  lab: true, kinds: ["router", "switch", "pc", "server"],
  title: "جرّب في المختبر: القائمة 60 تمنع PC2",
  description: "ابنِ شبكة البنود «و» – «ح»، واكتب في R1 (هو Router0) سطرَي القائمة 60 اللذين أكملتهما، ثم اضغط «تحقّق من شبكتي».",
  intro: "ابنِ راوترين ومفتاحًا وثلاثة حواسيب وخادمًا: أضف R1 أوّلًا ثم R2، ثم SW1، ثم PC1 ثم PC2، ثم الخادم SRV1، ثم PC3. "
    + "في المختبر R1 هو Router0 من الرسم، وR2 هو Router1، وSW1 هو Switch0، وSRV1 هو خادم الموقع www.tikshuv.co.il. "
    + "صِل `R1 g0/0` بالمنفذ `g0/1` في SW1، وPC1 بـ `f0/1` وPC2 بـ `f0/2` وPC3 (حاسوب آخر في الشبكة، ليس في الرسم) بـ `f0/3` في SW1، و`R1 g0/1` بـ `R2 g0/1` (في الرسم Fa4/0 إلى Fa4/0)، و`R2 g0/0` بالخادم SRV1. "
    + "العناوين: `R1 g0/0 = 192.168.1.1` بالقناع `255.255.255.0`؛ `PC1 = 192.168.1.4` و`PC2 = 192.168.1.5` و`PC3 = 192.168.1.6` (القناع `255.255.255.0`، والبوّابة `192.168.1.1`)؛ "
    + "وهذه ليست في الرسم: `R1 g0/1 = 10.0.0.1` و`R2 g0/1 = 10.0.0.2` بالقناع `255.255.255.0`، و`R2 g0/0 = 140.18.0.1` بالقناع `255.255.0.0`؛ و`SRV1 = 140.18.32.14` بالقناع `255.255.0.0` والبوّابة `140.18.0.1`. لا تنسَ `no shutdown` في كل منفذ. "
    + "في R1 اكتب طريقًا افتراضيًّا: `ip route 0.0.0.0 0.0.0.0 10.0.0.2`. وفي R2 اكتب الطريق إلى شبكة الحواسيب: `ip route 192.168.1.0 255.255.255.0 10.0.0.1`. "
    + "المطلوب في R1: سطرا القائمة 60 اللذان أكملتهما في السؤال، ثم طبّق القائمة على المنفذ نحو Router1: `interface g0/1` ثم `ip access-group 60 out` (البند لا يطلب هذا السطر، لكنّ القائمة لا تعمل بدونه).",
  checks: [
    linkGoal("link", "R1 وR2 موصولان (الرابط `Fa4/0` في الرسم)", "r1", "r2"),
    labReach("blocked", "PC2 (`192.168.1.5`) لا يصل إلى خادم الموقع `140.18.32.14` (ممنوع بالقائمة 60)", "pc2", "140.18.32.14", false),
    labReach("pc1web", "PC1 (`192.168.1.4`) ما زال يصل إلى خادم الموقع `140.18.32.14`", "pc1", "140.18.32.14"),
    labReach("pc3web", "PC3 (`192.168.1.6`، في شبكة PC1 وPC2) ما زال يصل إلى خادم الموقع", "pc3", "140.18.32.14"),
    labReach("pc2r1", "PC2 ما زال يصل إلى الراوتر R1 نفسه (`10.0.0.1`): القائمة تفحص ما يخرج من `g0/1` فقط", "pc2", "10.0.0.1"),
    labReach("pc2r2", "PC2 لا يصل إلى R2 (`10.0.0.2`): القائمة في R1 تمنعه من الخروج إليه", "pc2", "10.0.0.2", false),
  ],
  hints: [
    "القائمة 60 Standard: تفحص المصدر فقط. المصدر الممنوع هو PC2 بالعنوان `192.168.1.5`.",
    "الـ wildcard من أصفار يعني هذا العنوان بالضبط، أمّا wildcard تنتهي بـ 255 فتمنع الشبكة كلّها، ومعها PC1.",
    "بعد سطر المنع أضف سطرًا يسمح بكل الباقي — بدونه يمنع الـ deny الخفيّ كل شيء. جرّب `show access-lists`.",
  ],
  explanation: "القائمة 60 قائمة Standard تفحص عنوان المصدر فقط. السطر الأول يمنع ما مصدره PC2 وحده، والسطر الثاني يسمح بكل ما عداه، لأنّ في نهاية كل قائمة منعًا خفيًّا لكل شيء. القائمة على المنفذ نحو Router1 للخارج (out)، لذلك PC2 لا يخرج من R1 إلى الخادم، لكنّه ما زال يصل إلى الراوتر R1 نفسه (القائمة للخارج لا تفحص ما يصل إلى الراوتر)، وPC1 ما زال يصل إلى الخادم. "
    + "انتبه: المختبر لا يفحص رقم القائمة ما دام الرقم في `ip access-group` هو رقمها (قائمة معياريّة برقم آخر تعمل كذلك)، ويقبل أيضًا `permit 192.168.1.0 0.0.0.255` بدل `permit any` لأنّ كل الحواسيب هنا في هذه الشبكة؛ جواب السؤال هو القائمة 60 و`permit any`. والسؤال يطلب كتابتها في Router0، أي R1: المختبر يفحص من يصل ومن لا يصل، ولا يفحص في أيّ راوتر كُتبت القائمة.",
  solution: { config: aclNet(), actions: aclBase(ACL60) },
});

// ── 23 ي — a static route to PC1's network by exit interface ───────────────────────────────────────────────────────────────
// The exam's Router0 (here R1) reaches Router4 (here R2) through Fa0/4, and the answer names that exit interface. The lab forwards by
// exit interface only on a point-to-point serial line (it has no proxy ARP on Ethernet), so the link Fa0/4 – Fa4/0 is a serial line
// s0/0/0 here, and the answer is `ip route 192.168.2.0 255.255.255.0 s0/0/0`. Server0 (192.168.3.1) sits on R1's own network to see the
// route work; the link addresses and the routers' LAN addresses are not in the drawing, so the intro gives them. Router3 is left out.
const staticNet = () => net([dev("r1", "router", 0.3, 0.15), dev("r2", "router", 0.75, 0.15), dev("pc1", "pc", 0.75, 0.85), dev("srv1", "server", 0.3, 0.8)],
  [cable(1, "r1", "s0/0/0", "r2", "s0/0/0"), cable(2, "r1", "g0/0", "srv1", "eth0"), cable(3, "r2", "g0/0", "pc1", "eth0")]);
const staticBase = r1Route => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.3.254", "255.255.255.0"), ...iface("s0/0/0", "10.0.4.1", "255.255.255.0", ["clock rate 64000"]), ...r1Route, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "192.168.2.254", "255.255.255.0"), ...iface("s0/0/0", "10.0.4.2", "255.255.255.0"), "ip route 0.0.0.0 0.0.0.0 10.0.4.1", "end"]),
  ip("pc1", "192.168.2.1", "192.168.2.254"), ip("srv1", "192.168.3.1", "192.168.3.254"),
];
const ROUTE_PC1 = ["ip route 192.168.2.0 255.255.255.0 s0/0/0"];
export const STATIC_PC1 = BUILD({
  lab: true, kinds: ["router", "pc", "server"],
  title: "جرّب في المختبر: توجيه ثابت إلى شبكة PC1",
  description: "ابنِ جزءًا من شبكة السؤال، واكتب في R1 (هو Router0) التوجيه الثابت إلى شبكة PC1 بمنفذ الخروج، ثم اضغط «تحقّق من شبكتي».",
  intro: "ابنِ راوترين وحاسوبًا وخادمًا: أضف R1 أوّلًا ثم R2، ثم PC1، ثم الخادم SRV1. "
    + "في المختبر R1 هو Router0 من الرسم، وR2 هو Router4، وSRV1 هو Server0؛ أمّا Router3 وحواسيبه فغير مطلوبين هنا. "
    + "صِل الراوترين بكابل تسلسلي من `s0/0/0` في R1 إلى `s0/0/0` في R2 — هذا مكان الرابط `Fa0/4` – `Fa4/0` في الرسم: في المختبر يعمل التوجيه بمنفذ الخروج على خطّ تسلسلي، فمنفذ الخروج عندنا هو `s0/0/0` بدل `Fa0/4`. "
    + "صِل `R1 g0/0` بالخادم SRV1، و`R2 g0/0` بالحاسوب PC1 (المفاتيح غير مطلوبة). "
    + "العناوين (القناع `255.255.255.0` في كل مكان): `SRV1 = 192.168.3.1` و`PC1 = 192.168.2.1` كما في الرسم؛ وهذه ليست في الرسم: `R1 g0/0 = 192.168.3.254` وهي بوّابة SRV1، "
    + "`R1 s0/0/0 = 10.0.4.1` ومعه `clock rate 64000`، `R2 s0/0/0 = 10.0.4.2`، `R2 g0/0 = 192.168.2.254` وهي بوّابة PC1. "
    + "في R2 اكتب طريقًا افتراضيًّا نحو R1: `ip route 0.0.0.0 0.0.0.0 10.0.4.1`. لا تنسَ `no shutdown` في كل منفذ. "
    + "المطلوب في R1: التوجيه الثابت إلى شبكة PC1 كما في جوابك، بمنفذ الخروج `s0/0/0` — وبدون 0.0.0.0.",
  checks: [
    linkGoal("wan", "R1 وR2 موصولان بالخطّ التسلسلي", "r1", "r2"),
    labRoute("route", "R1 يعرف شبكة PC1 بتوجيه ثابت (S)", "r1", "192.168.2.0/24", "S"),
    labReach("ping", "Server0 (`192.168.3.1`) يصل إلى PC1 (`192.168.2.1`)", "srv1", "192.168.2.1"),
  ],
  hints: [
    "الصيغة: `ip route` ثم الشبكة الهدف ثم قناعها ثم منفذ الخروج. الشبكة الهدف هي عنوان شبكة PC1، لا عنوان الحاسوب نفسه.",
    "منفذ الخروج هو المنفذ في R1 الذي يقود إلى R2: هنا `s0/0/0`. (ويصحّ أيضًا عنوان R2 على الخطّ `10.0.4.2` بدل المنفذ.)",
    "اكتب الأمر في R1، ثم جرّب `show ip route` وابحث عن السطر الذي يبدأ بالحرف S.",
  ],
  explanation: "التوجيه الثابت يعلّم R1 أين الشبكة البعيدة: كل رزمة إلى `192.168.2.0/24` تخرج من المنفذ نحو R2، وR2 يسلّمها إلى PC1 لأنّ الشبكة موصولة به. لو كتبنا `0.0.0.0` لكان هذا توجيهًا افتراضيًّا لكل الشبكات، والسؤال يطلب طريقًا لشبكة PC1 بالضبط.",
  solution: { config: staticNet(), actions: staticBase(ROUTE_PC1) },
});

// ── 23 ي أ — OSPF in Router0 (the right set: group 2) ─────────────────────────────────────────────────────────────────────
// The exam's Router0 (here R1) has three /16 LANs and the /24 link to Router1 (here R2). To SEE R1 publish its networks, R2 already
// runs OSPF on the link 200.1.1.0/24 (its address there, 200.1.1.2, is not in the drawing). One PC per LAN keeps each port up; the
// switches are left out. The near misses are the exam's own wrong groups 4 (masks for wildcards) and 3 (other areas).
const ospfNet = () => net([dev("r1", "router", 0.45, 0.4), dev("r2", "router", 0.85, 0.15),
  dev("pc1", "pc", 0.45, 0.9), dev("pc2", "pc", 0.1, 0.75), dev("pc3", "pc", 0.1, 0.15)],
  [cable(1, "r1", "g0/3", "r2", "g0/0"), cable(2, "r1", "g0/2", "pc1", "eth0"), cable(3, "r1", "g0/1", "pc2", "eth0"), cable(4, "r1", "g0/0", "pc3", "eth0")]);
const ospfBase = r1Ospf => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "172.16.1.1", "255.255.0.0"), ...iface("g0/1", "172.17.1.1", "255.255.0.0"),
    ...iface("g0/2", "172.18.1.1", "255.255.0.0"), ...iface("g0/3", "200.1.1.1", "255.255.255.0"), "router ospf 1", ...r1Ospf, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "200.1.1.2", "255.255.255.0"), "router ospf 1", "network 200.1.1.2 0.0.0.0 area 0", "end"]),
  ip("pc1", "172.18.1.10", "172.18.1.1", "255.255.0.0"), ip("pc2", "172.17.1.10", "172.17.1.1", "255.255.0.0"), ip("pc3", "172.16.1.10", "172.16.1.1", "255.255.0.0"),
];
const GROUP2 = ["network 172.16.0.0 0.0.255.255 area 0", "network 172.17.0.0 0.0.255.255 area 0", "network 172.18.0.0 0.0.255.255 area 0", "network 200.1.1.0 0.0.0.255 area 0"];
const GROUP3 = ["network 172.16.0.0 0.0.255.255 area 0", "network 172.17.0.0 0.0.255.255 area 1", "network 172.18.0.0 0.0.255.255 area 2", "network 200.1.1.0 0.0.255.255 area 3"];
const GROUP4 = ["network 172.16.0.0 255.255.0.0 area 0", "network 172.17.0.0 255.255.0.0 area 0", "network 172.18.0.0 255.255.0.0 area 0", "network 200.1.1.0 255.255.255.0 area 0"];
export const OSPF_ROUTER0 = BUILD({
  lab: true, kinds: ["router", "pc"],
  title: "جرّب في المختبر: Router0 ينشر شبكاته في OSPF",
  description: "ابنِ شبكة السؤال، واكتب في R1 (هو Router0) أوامر المجموعة التي اخترتها، ثم اضغط «تحقّق من شبكتي»: هل تعلّم الراوتر المجاور شبكاته الثلاث؟",
  intro: "ابنِ راوترين وثلاثة حواسيب: أضف R1 أوّلًا ثم R2، ثم PC1 ثم PC2 ثم PC3. "
    + "في المختبر R1 هو Router0 من الرسم، وR2 هو Router1. بدل كل مفتاح وحواسيبه نضع حاسوبًا واحدًا موصولًا بالراوتر مباشرة. "
    + "المنافذ في المختبر (في الرسم Fa0/0 وFa1/0 وFa4/0 وFa5/0): صِل `R1 g0/0` بـ PC3 (الشبكة `172.16.0.0/16`)، و`R1 g0/1` بـ PC2 (الشبكة `172.17.0.0/16`)، و`R1 g0/2` بـ PC1 (الشبكة `172.18.0.0/16`)، و`R1 g0/3` بـ `R2 g0/0` (الشبكة `200.1.1.0/24`). "
    + "العناوين: `R1 g0/0 = 172.16.1.1`، `R1 g0/1 = 172.17.1.1`، `R1 g0/2 = 172.18.1.1` (القناع `255.255.0.0`)، `R1 g0/3 = 200.1.1.1` (القناع `255.255.255.0`)؛ "
    + "`R2 g0/0 = 200.1.1.2` (القناع `255.255.255.0`، ليس في الرسم)؛ "
    + "`PC1 = 172.18.1.10` وبوّابته `172.18.1.1`، `PC2 = 172.17.1.10` وبوّابته `172.17.1.1`، `PC3 = 172.16.1.10` وبوّابته `172.16.1.1` (القناع `255.255.0.0`). "
    + "في R2 اكتب: `router ospf 1` ثم `network 200.1.1.2 0.0.0.0 area 0` (سطر يضمّ منفذ R2 بعنوانه). لا تنسَ `no shutdown` في كل منفذ. "
    + "المطلوب في R1: `router ospf 1` ثم أوامر network الأربعة من المجموعة الصحيحة.",
  checks: [
    linkGoal("link", "R1 وR2 موصولان (الشبكة `200.1.1.0/24`)", "r1", "r2"),
    labRoute("r16", "R2 تعلّم الشبكة `172.16.0.0/16` بـ OSPF (الحرف O)", "r2", "172.16.0.0/16", "O"),
    labRoute("r17", "R2 تعلّم الشبكة `172.17.0.0/16` بـ OSPF (الحرف O)", "r2", "172.17.0.0/16", "O"),
    labRoute("r18", "R2 تعلّم الشبكة `172.18.0.0/16` بـ OSPF (الحرف O)", "r2", "172.18.0.0/16", "O"),
    labReach("ping", "PC1 (`172.18.1.10`) يصل إلى R2 (`200.1.1.2`)", "pc1", "200.1.1.2"),
  ],
  hints: [
    "بعد عنوان الشبكة نكتب الـ wildcard، وهو عكس القناع: اطرح كل خانة في القناع من 255.",
    "الراوتران يتبادلان المسارات فقط إذا كان الرابط بينهما في المنطقة نفسها. في أيّ منطقة يعمل R2 على هذا الرابط؟",
    "في R1 سطر network لكل واحدة من الشبكات الأربع الموصولة به. جرّب `show ip route` في R2: يجب أن تظهر الشبكات الثلاث بالحرف O.",
  ],
  explanation: "كل أمر network في OSPF يقول للراوتر: شغّل OSPF على المنافذ التي في هذه الشبكة، وأعلن عنها لجيرانك. السطر الأخير يشغّل OSPF على الرابط إلى R2، فيصبحان جارين، وR2 يتعلّم الشبكات الثلاث بالحرف O. في المختبر، لو كتبنا القناع بدل الـ wildcard (المجموعة 4) لما طابق أيّ منفذ (بعض إصدارات IOS تحوّل القناع إلى wildcard من تلقاء نفسها، لكنّ الصيغة التي يطلبها الامتحان هي الـ wildcard)، ولو وضعنا الرابط في area 3 (المجموعة 3) لما أصبح R1 وR2 جارين. "
    + "انتبه: المجموعة 1 تنجح أيضًا، في المختبر وفي الراوتر الحقيقي، لأنّ الـ wildcard `255.255.255.255` يطابق كل العناوين فيشغّل OSPF على كل المنافذ؛ لكنها ليست الجواب، فالـ wildcard يجب أن يصف الشبكة نفسها. "
    + "وكذلك لا يميّز المختبر المناطق: لو وضعت الشبكات الثلاث في area 1 وarea 2 والرابط في area 0، لتعلّمها R2 في المختبر بالحرف O، أمّا الراوتر الحقيقي فيعرضها بـ O IA (من منطقة أخرى). الجواب: كلها في area 0.",
  solution: { config: ospfNet(), actions: ospfBase(GROUP2) },
});

// ── negative proofs (src/learning/content/791381b/course791381b.test.ts judges each with the real judge): a near-miss network
// reaches every goal EXCEPT exactly `fails` — so each goal really tests what its label says.
export const PROOFS = [
  { of: TRUNK_VLANS, why: "the trunk set on SW1 only: SW2's access port drops the tagged frames of both VLANs",
    network: { config: trunkNet(), actions: trunkActions(TRUNK, []) }, fails: ["t2", "v10", "v20"] },
  { of: TRUNK_VLANS, why: "no trunk at all: the link between the switches carries VLAN 1 only",
    network: { config: trunkNet(), actions: trunkActions([], []) }, fails: ["t1", "t2", "v10", "v20"] },
  { of: ACL60_PC2, why: "no ACL lines at all (the empty list applied filters nothing): PC2 reaches the web server",
    network: { config: aclNet(), actions: aclBase([]) }, fails: ["blocked", "pc2r2"] },
  { of: ACL60_PC2, why: "ACL 60 without «permit any»: the implicit deny stops PC1 too",
    network: { config: aclNet(), actions: aclBase(ACL60.slice(0, 1)) }, fails: ["pc1web", "pc3web"] },
  { of: ACL60_PC2, why: "wrong wildcard 0.0.0.255: the whole network 192.168.1.0/24 is denied, PC1 with it",
    network: { config: aclNet(), actions: aclBase(["access-list 60 deny 192.168.1.5 0.0.0.255", "access-list 60 permit any"]) }, fails: ["pc1web", "pc3web"] },
  { of: ACL60_PC2, why: "the list applied inbound on the LAN port g0/0: PC2 cannot even reach R1 itself",
    network: { config: aclNet(), actions: aclBase(ACL60, ["interface g0/0", "ip access-group 60 in", "exit"]) }, fails: ["pc2r1"] },
  { of: ACL60_PC2, why: "«permit» of PC1 alone instead of «permit any» (review RF4): the rest of the network is stopped, PC3 with it",
    network: { config: aclNet(), actions: aclBase(["access-list 60 deny 192.168.1.5 0.0.0.0", "access-list 60 permit 192.168.1.4 0.0.0.0"]) }, fails: ["pc3web"] },
  { of: ACL60_PC2, why: "the list written in R2 instead of R1, out on its server port (review RF4): PC2 still reaches R2 itself",
    network: { config: aclNet(), actions: aclBase([], [], ["access-list 60 deny 192.168.1.5 0.0.0.0", "access-list 60 permit any", "interface g0/0", "ip access-group 60 out", "exit"]) }, fails: ["pc2r2"] },
  // The same list in R2, inbound on its port from R1, is no proof here. Today's lab refuses it only because it does not check an inbound list
  // when the packet's destination is the address of that very port; a real router checks it, and then no goal of this network tells the two
  // apart (a goal judges what arrives, not where a line is typed). The exam names Router0 (R1), and the explanation says so.
  { of: STATIC_PC1, why: "no static route in R1: PC1's network is unknown",
    network: { config: staticNet(), actions: staticBase([]) }, fails: ["route", "ping"] },
  { of: STATIC_PC1, why: "the wrong exit interface (g0/0, towards Server0): the route is in the table but the packets never reach R2",
    network: { config: staticNet(), actions: staticBase(["ip route 192.168.2.0 255.255.255.0 g0/0"]) }, fails: ["ping"] },
  { of: STATIC_PC1, why: "the forbidden default route 0.0.0.0: the ping works, but R1 has no route to 192.168.2.0/24 itself",
    network: { config: staticNet(), actions: staticBase(["ip route 0.0.0.0 0.0.0.0 s0/0/0"]) }, fails: ["route"] },
  { of: OSPF_ROUTER0, why: "the exam's group 4 (masks instead of wildcards): no interface matches, OSPF runs nowhere",
    network: { config: ospfNet(), actions: ospfBase(GROUP4) }, fails: ["r16", "r17", "r18", "ping"] },
  { of: OSPF_ROUTER0, why: "the exam's group 3: the link 200.1.1.0 in area 3 while R2 is in area 0, so no adjacency",
    network: { config: ospfNet(), actions: ospfBase(GROUP3) }, fails: ["r16", "r17", "r18", "ping"] },
  { of: OSPF_ROUTER0, why: "the 172.17.0.0 line forgotten: only that network stays unknown to R2",
    network: { config: ospfNet(), actions: ospfBase(GROUP2.filter(l => !l.includes("172.17"))) }, fails: ["r17"] },
];
