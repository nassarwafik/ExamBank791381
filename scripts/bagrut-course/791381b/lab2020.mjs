// BGB3 — «جرّب في المختبر» for the summer 2020 exam (docs/enterprise-bagrut-exam-books.md §12): the networks of السؤال 5 أ (the Trunk
// fault between SW1 and SW2), 7 أ (Port Security on SW2), 7 ب (the access list ALLOW-HTTP) and 7 د–هـ (the passwords of SW1), rebuilt
// at the exam's own addresses where it gives them. The switch ports are the lab's (f0/1 …) where the exam prints Fa 0/1; the router
// ports are the lab's g0/0 – g0/2; the intros say so.
import { BUILD, dev, cable, net, routerCli, switchCli, ip, ENTER, iface, linkGoal, reachGoal, labReach, check } from "../netbuild.mjs";

// ── 5 أ — the link between SW1 and SW2 must be a Trunk at both ends ──────────────────────────────────────────────────────────
// The exam's SW2 has `switchport mode access` on Fa0/1 (the link to SW1) although SW1's end is a trunk, so VLAN 10 never crosses.
// The lab keeps only the two computers the question is about: PC0 (SW1 Fa0/2, VLAN 10) and PC5 (SW2 Fa0/4, VLAN 10). The exam gives
// no addresses; the intro gives two in one network.
const trunkNet = () => net([dev("sw1", "switch", 0.3, 0.3), dev("sw2", "switch", 0.7, 0.3), dev("pc1", "pc", 0.15, 0.85), dev("pc2", "pc", 0.85, 0.85)],
  [cable(1, "sw1", "f0/1", "sw2", "f0/1"), cable(2, "sw1", "f0/2", "pc1", "eth0"), cable(3, "sw2", "f0/4", "pc2", "eth0")]);
const trunkActions = (sw2Link, pc5Vlan = 10) => [
  ...switchCli("sw1", [...ENTER, "interface f0/1", "switchport mode trunk", "exit",
    "interface f0/2", "switchport access vlan 10", "switchport mode access", "end"]),
  ...switchCli("sw2", [...ENTER, "interface f0/1", ...sw2Link, "exit",
    "interface f0/4", "switchport access vlan " + pc5Vlan, "switchport mode access", "end"]),
  ip("pc1", "192.168.10.1"), ip("pc2", "192.168.10.2"),
];
export const TRUNK = BUILD({
  kinds: ["switch", "pc"],
  title: "جرّب في المختبر: إصلاح الخطّ بين SW1 وSW2",
  description: "ابنِ شبكة السؤال كما في المخرَج، ثم أصلح الخلل كما في جوابك، واضغط «تحقّق من شبكتي»: PC0 يجب أن يصل إلى PC5.",
  intro: "ابنِ مفتاحين وحاسوبين: أضف SW1 أوّلًا ثم SW2، ثم PC1 ثم PC2. في المختبر PC1 يقوم مقام PC0 من الرسم، وPC2 يقوم مقام PC5 (انتبه: ليسا PC1 وPC2 اللذين في الرسم). "
    + "صِل `SW1 f0/1` بـ `SW2 f0/1` (الخطّ بين المفتاحين)، وPC1 بـ `SW1 f0/2`، وPC2 بـ `SW2 f0/4` (في الامتحان Fa 0/1 وFa 0/2 وFa 0/4). "
    + "الامتحان لا يعطي عناوين، فخذ هذين: `PC1 = 192.168.10.1` و`PC2 = 192.168.10.2`، والقناع `255.255.255.0` (بلا بوّابة). "
    + "اكتب الإعدادات كما في المخرَج: في SW1: `interface f0/1` ثم `switchport mode trunk` ثم `exit`، ثم `interface f0/2` ثم `switchport access vlan 10` ثم `switchport mode access`. "
    + "وفي SW2: `interface f0/1` ثم `switchport mode access`، ثم `exit`، ثم `interface f0/4` ثم `switchport access vlan 10` ثم `switchport mode access`. "
    + "جرّب من PC1 أن تصل إلى `192.168.10.2`: كما في السؤال، الحاسوبان لا يتواصلان. ثم أصلح الخلل كما في جوابك عن السؤال.",
  checks: [
    linkGoal("link", "SW1 وSW2 موصولان (الخطّ بين المفتاحين)", "sw1", "sw2"),
    check("t1", "SW1: المنفذ `f0/1` نحو SW2 في الوضع الصحيح", "switch.portMode", { deviceId: "sw1", interface: "f0/1", value: "trunk" }),
    check("t2", "SW2: المنفذ `f0/1` نحو SW1 في الوضع الصحيح", "switch.portMode", { deviceId: "sw2", interface: "f0/1", value: "trunk" }),
    check("a1", "SW1: المنفذ `f0/2` (PC0) في VLAN 10", "switch.accessVlan", { deviceId: "sw1", interface: "f0/2", value: 10 }),
    check("a2", "SW2: المنفذ `f0/4` (PC5) في VLAN 10", "switch.accessVlan", { deviceId: "sw2", interface: "f0/4", value: 10 }),
    reachGoal("far", "PC0 — في المختبر PC1 — يصل إلى PC5 — في المختبر PC2 — عبر المفتاحين", "pc1", "pc2"),
  ],
  hints: [
    "PC0 وPC5 كلاهما في VLAN 10، لكنّهما على مفتاحين مختلفين: الـ VLAN 10 يجب أن يعبر الخطّ بين المفتاحين.",
    "اختبر الاتصال من PC1: `ping 192.168.10.2`.",
    "قارن طرفَي الخطّ بين المفتاحين: اكتب `show running-config` في SW1 وفي SW2، وانظر في أيّ وضع كل طرف من الخطّ.",
    "إذا لم يتحقّق هدف الوصول: افحص أنّ `f0/2` في SW1 و`f0/4` في SW2 في VLAN 10 (`show vlan brief`)، وأنّ الخطّ بين المفتاحين يستطيع أن يحمل VLAN 10.",
  ],
  explanation: "منفذ access ينتمي إلى VLAN واحد فقط (هنا VLAN 1 كافتراض)، فإطارات VLAN 10 التي يرسلها SW1 على الـ Trunk لا تمرّ عبره. عندما يصبح `f0/1` في SW2 Trunk أيضًا، يحمل الخطّ كل الـ VLANs ومعها VLAN 10، فيصل PC0 إلى PC5.",
  solution: { config: trunkNet(), actions: trunkActions(["switchport mode trunk"]) },
});

// ── 7 أ — Port Security on SW2 Fa0/2 (PC2) ──────────────────────────────────────────────────────────────────────────────────
// The exam's commands allow only aaaa.bbbb.cccc on Fa0/2. In the lab, PC2's own MAC address is another one, so PC2 plays the
// computer 1111.2222.3333 of the question: its frame is not forwarded and the port is shut (err-disabled, the default violation).
const psNet = () => net([dev("sw1", "switch", 0.5, 0.3), dev("pc1", "pc", 0.2, 0.85), dev("pc2", "pc", 0.5, 0.85), dev("pc3", "pc", 0.8, 0.85)],
  [cable(1, "sw1", "f0/1", "pc1", "eth0"), cable(2, "sw1", "f0/2", "pc2", "eth0"), cable(3, "sw1", "f0/3", "pc3", "eth0")]);
const PS_LINES = ["switchport mode access", "switchport port-security", "switchport port-security maximum 1", "switchport port-security mac-address aaaa.bbbb.cccc"];
const psActions = (f02Lines, pc2Sends = true) => [
  ip("pc1", "10.10.10.1"), ip("pc2", "10.10.10.2"), ip("pc3", "10.10.10.3"),
  ...switchCli("sw1", [...ENTER, "interface f0/2", ...f02Lines, "end"]),
  ...(pc2Sends ? [{ type: "host.command", deviceId: "pc2", command: "ping 10.10.10.1" }] : []),
];
export const PORTSEC = BUILD({
  kinds: ["switch", "pc"],
  title: "جرّب في المختبر: Port Security في المفتاح SW2",
  description: "ابنِ المفتاح SW2 وحواسيبه، واكتب أوامر السؤال على المنفذ `f0/2`، ثم أرسل من PC2 وانظر ماذا يحدث، واضغط «تحقّق من شبكتي».",
  intro: "ابنِ مفتاحًا وثلاثة حواسيب: أضف مفتاحًا أوّلًا (سيظهر باسم SW1، وهو SW2 من الرسم)، ثم PC1 ثم PC2 ثم PC3. "
    + "صِل PC1 بـ `f0/1`، وPC2 بـ `f0/2`، وPC3 بـ `f0/3` (في الامتحان `fastEthernet 0/2`). "
    + "العناوين كما في الرسم، والقناع `255.255.255.0`: `PC1 = 10.10.10.1`، `PC2 = 10.10.10.2`، `PC3 = 10.10.10.3` (المفتاح وحده هنا، فلا حاجة إلى VLAN 10 ولا إلى بوّابة). "
    + "اكتب في المفتاح أوامر السؤال: `interface f0/2` ثم `switchport mode access` ثم `switchport port-security` ثم `switchport port-security maximum 1` ثم `switchport port-security mac-address aaaa.bbbb.cccc`. "
    + "عنوان الـ MAC الحقيقيّ لـ PC2 في المختبر ليس `aaaa.bbbb.cccc`، فـ PC2 هنا يقوم مقام الحاسوب `1111.2222.3333` من السؤال. "
    + "ثم افتح Command Prompt في PC2 واكتب `ping 10.10.10.1`، وانظر ماذا حدث للمنفذ `f0/2` (`show port-security interface f0/2` في المفتاح).",
  checks: [
    check("ps", "المفتاح: Port Security مفعّل على `f0/2`", "switch.portSecurity", { deviceId: "sw1", interface: "f0/2", value: true }),
    check("max", "المفتاح: الحدّ الأقصى على `f0/2` عنوان MAC واحد (القيمة الافتراضيّة 1 تكفي إن لم تكتب maximum)", "switch.portSecurityMaximum", { deviceId: "sw1", interface: "f0/2", value: 1 }),
    check("viol", "المفتاح: وضع المخالفة (violation) على `f0/2` كما تعطيه أوامر السؤال", "switch.portSecurityViolation", { deviceId: "sw1", interface: "f0/2", value: "shutdown" }),
    check("errdis", "المنفذ `f0/2` بعد أن أرسل PC2 في الحالة الصحيحة", "switch.portErrDisabled", { deviceId: "sw1", interface: "f0/2", value: true }),
    reachGoal("blocked", "إطار PC2 إلى PC1 يُعامَل كما تقرّر أوامر السؤال", "pc2", "pc1", false),
    reachGoal("others", "PC1 ما زال يصل إلى PC3 (المنافذ الأخرى تعمل)", "pc1", "pc3"),
  ],
  hints: [
    "Port Security يعمل على منفذ access فقط، لذلك أوّل أمر بعد `interface f0/2` هو `switchport mode access`.",
    "اكتب أوامر السؤال فقط، كما هي، بلا أمر إضافيّ: السؤال يسأل ماذا تفعل هذه الأوامر بالضبط.",
    "المفتاح يفحص الإطار فقط عندما يصل إليه: بعد الأوامر اكتب `ping 10.10.10.1` في PC2، ثم `show port-security interface f0/2` في المفتاح (انظر Port Status وViolation Mode).",
  ],
  explanation: "على `f0/2` مسموح عنوان MAC واحد فقط، وهو `aaaa.bbbb.cccc`. حين يرسل حاسوب آخر إطارًا عبر هذا المنفذ، فهذه مخالفة (violation)، والافتراض shutdown: المفتاح لا ينقل الإطار ويغلق المنفذ (err-disabled) حتى يعيد المدير تشغيله بـ `shutdown` ثم `no shutdown`. المنافذ الأخرى تبقى تعمل.",
  solution: { config: psNet(), actions: psActions(PS_LINES) },
});

// ── 7 ب — the access list ALLOW-HTTP in R1 ───────────────────────────────────────────────────────────────────────────────────
// The exam's R1 reaches the three VLANs through one link to SW1. In the lab R1 has one port per network (g0/0 VLAN 10, g0/1
// VLAN 20, g0/2 VLAN 30), with one computer for VLAN 10 (PC1), one for VLAN 20 (PC4) and the web server. The lab has only numbered
// lists, so ALLOW-HTTP is list 100 with the same two lines; it filters traffic going out to the server (g0/2 out).
const httpNet = () => net([dev("r1", "router", 0.5, 0.15), dev("pc1", "pc", 0.15, 0.85), dev("pc2", "pc", 0.5, 0.85), dev("srv1", "server", 0.85, 0.85)],
  [cable(1, "r1", "g0/0", "pc1", "eth0"), cable(2, "r1", "g0/1", "pc2", "eth0"), cable(3, "r1", "g0/2", "srv1", "eth0")]);
const ACL100 = ["access-list 100 permit tcp 10.10.10.0 0.0.0.255 host 10.10.30.100 eq www", "access-list 100 deny ip any any"];
const httpActions = (r1Acl) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "10.10.10.254", "255.255.255.0"), ...iface("g0/1", "10.10.20.254", "255.255.255.0"),
    ...iface("g0/2", "10.10.30.254", "255.255.255.0"), ...r1Acl, "end"]),
  ip("pc1", "10.10.10.1", "10.10.10.254"), ip("pc2", "10.10.20.1", "10.10.20.254"), ip("srv1", "10.10.30.100", "10.10.30.254"),
  { type: "server.setHttp", deviceId: "srv1", enabled: true, title: "WEB SERVER", body: "Welcome" },
];
const aclOn = (port, dir) => [...ACL100, "interface " + port, "ip access-group 100 " + dir, "exit"];
const http = (id, label, source, destination, value = true) => ({ ...labReach(id, label, source, destination, value), proto: "http" });
export const ACL_HTTP = BUILD({
  lab: true, kinds: ["router", "pc", "server"],
  title: "جرّب في المختبر: قائمة الوصول ALLOW-HTTP",
  description: "ابنِ الشبكة، واكتب في R1 سطرَي القائمة من المخرَج، ثم اضغط «تحقّق من شبكتي»: من يصل إلى خادم الـ WEB؟",
  intro: "ابنِ راوترًا وحاسوبين وخادمًا: أضف R1 أوّلًا، ثم PC1 ثم PC2، ثم الخادم SRV1. PC1 يقوم مقام حواسيب VLAN 10، وPC2 يقوم مقام PC4 من VLAN 20 (انتبه: ليس PC2 الذي في الرسم)، وSRV1 هو WEB SERVER. "
    + "في الرسم R1 موصول بالمفتاح SW1 بخطّ واحد؛ في المختبر نصل كل شبكة بمنفذ خاصّ بها: `R1 g0/0` بـ PC1، و`R1 g0/1` بـ PC2، و`R1 g0/2` بـ SRV1. "
    + "العناوين (القناع `255.255.255.0` في كل مكان، والبوّابات اخترناها نحن لأنّ الامتحان لا يعطيها): `R1 g0/0 = 10.10.10.254`، `R1 g0/1 = 10.10.20.254`، `R1 g0/2 = 10.10.30.254`؛ "
    + "`PC1 = 10.10.10.1` وبوّابته `10.10.10.254`، `PC2 = 10.10.20.1` وبوّابته `10.10.20.254`، `SRV1 = 10.10.30.100` وبوّابته `10.10.30.254`، وشغّل HTTP في خدمات SRV1 لكي ترى صفحة الموقع في المتصفّح (الأهداف تفحص هل تمرّ حركة HTTP إلى الخادم، لا هل الخدمة تعمل). "
    + "المختبر يقبل القوائم المرقّمة فقط، لذلك القائمة ALLOW-HTTP هنا هي القائمة 100، وسطراها كما في المخرَج: "
    + "`access-list 100 permit tcp 10.10.10.0 0.0.0.255 host 10.10.30.100 eq www` ثم `access-list 100 deny ip any any`. "
    + "طبّقها على المنفذ نحو الخادم للخارج: `interface g0/2` ثم `ip access-group 100 out`. لا تنسَ `no shutdown` في كل منفذ. ثم افتح `http://10.10.30.100` في متصفّح PC1 وفي متصفّح PC2.",
  checks: [
    linkGoal("srv", "SRV1 (خادم الـ WEB) موصول بالراوتر R1", "r1", "srv1"),
    http("web10", "حركة HTTP من PC1، حاسوب في VLAN 10، إلى الخادم: كما تقرّر القائمة", "pc1", "10.10.30.100"),
    http("web20", "حركة HTTP من PC4، حاسوب في VLAN 20 — في المختبر PC2 — إلى الخادم: كما تقرّر القائمة", "pc2", "10.10.30.100", false),
    labReach("ping10", "ping من PC1 إلى الخادم: كما تقرّر القائمة", "pc1", "10.10.30.100", false),
    labReach("pc4pc1", "PC4 ما زال يصل إلى PC1 (`10.10.10.1`): القائمة لا تمسّ غير الخادم", "pc2", "10.10.10.1"),
  ],
  hints: [
    "لكي تقرأ سطرًا في قائمة موسّعة: بعد permit أو deny يأتي البروتوكول، ثم المصدر مع الـ wildcard، ثم الهدف، ثم المنفذ (`eq www` هو المنفذ 80، أي HTTP). الـ wildcard `0.0.0.255` يعني أنّ الأقسام الثلاثة الأولى من عنوان المصدر يجب أن تطابق، والأخير أيًّا كان.",
    "ping يستعمل البروتوكول ICMP، وتصفّح موقع يستعمل TCP إلى المنفذ 80. جرّب الاثنين من PC1 ومن PC2، وانظر ماذا يمرّ.",
    "إذا لم يتحقّق هدف: افحص العناوين والبوّابات، وأنّ القائمة على `g0/2` للخارج (`out`)، لا للداخل. جرّب `show access-lists`.",
  ],
  explanation: "القائمة تسمح فقط بحركة HTTP — `tcp` إلى المنفذ `www` — من الشبكة `10.10.10.0/24`، أي من حواسيب VLAN 10، إلى الخادم `10.10.30.100`، والسطر `deny ip any any` يمنع كل ما عداها. لذلك حواسيب VLAN 10 وحدها تصل إلى موقع خادم الـ WEB، وحتى هي لا تستطيع ping إليه. حركة لا تخرج نحو الخادم (مثل PC4 إلى PC1) لا تمرّ بالقائمة أصلًا.",
  solution: { config: httpNet(), actions: httpActions(aclOn("g0/2", "out")) },
});

// ── 7 د–هـ — the passwords of SW1 ────────────────────────────────────────────────────────────────────────────────────────────
// The exam's commands on SW1. To give the Telnet of item هـ a place to arrive, SW1 gets a management address on `interface vlan 1`
// and PC1 (the administrator) reaches it; the exam gives no address, the intro gives one.
const pwNet = () => net([dev("sw1", "switch", 0.5, 0.3), dev("pc1", "pc", 0.5, 0.85)], [cable(1, "sw1", "f0/1", "pc1", "eth0")]);
const PW_LINES = ["enable password class", "enable secret cisco", "line console 0", "password password", "login", "exit", "line vty 0 15", "password class", "login", "exit"];
const pwActions = lines => [
  ...switchCli("sw1", [...ENTER, ...lines, "interface vlan 1", "ip address 10.10.10.250 255.255.255.0", "no shutdown", "end"]),
  ip("pc1", "10.10.10.1"),
];
export const PASSWORDS = BUILD({
  kinds: ["switch", "pc"],
  title: "جرّب في المختبر: عنوان الإدارة وكلمات المرور في SW1",
  description: "اكتب في SW1 سلسلة الأوامر من السؤال، ثم اضغط «تحقّق من شبكتي»: أيّ كلمة تُطلب بعد enable، وأيّها في Telnet؟",
  intro: "ابنِ مفتاحًا SW1 وحاسوبًا PC1 (حاسوب المدير)، وصِل PC1 بـ `SW1 f0/1`. `PC1 = 10.10.10.1` والقناع `255.255.255.0`. "
    + "أعطِ SW1 عنوان إدارة (الامتحان لا يعطيه؛ إليه يتّصل المدير بـ Telnet): `interface vlan 1` ثم `ip address 10.10.10.250 255.255.255.0` ثم `no shutdown`. "
    + "ثم اكتب في SW1 سلسلة الأوامر المطبوعة في السؤال كما هي، سطرًا سطرًا وبالترتيب نفسه، من `configure terminal` حتى آخر `exit`. جرّب `show running-config` وانظر كيف تظهر الكلمتان بعد enable.",
  checks: [
    check("secret", "SW1: كلمة `enable secret` صحيحة", "switch.enableSecret", { deviceId: "sw1", value: "cisco" }),
    check("enpw", "SW1: كلمة `enable password` صحيحة", "switch.enablePassword", { deviceId: "sw1", value: "class" }),
    check("con", "SW1: كلمة مرور خطّ الـ console صحيحة", "switch.consolePassword", { deviceId: "sw1", value: "password" }),
    check("conlogin", "SW1: `login` على خطّ الـ console", "switch.consoleLogin", { deviceId: "sw1", value: true }),
    check("vty", "SW1: كلمة مرور خطوط VTY صحيحة", "switch.vtyPassword", { deviceId: "sw1", value: "class" }),
    check("vtylogin", "SW1: `login` على خطوط VTY", "switch.vtyLogin", { deviceId: "sw1", value: true }),
    reachGoal("mgmt", "PC1 يصل إلى عنوان الإدارة في SW1 (`10.10.10.250`)", "pc1", "sw1"),
  ],
  hints: [
    "الأوامر تُكتب في وضع `configure terminal`، كما في السؤال وبالترتيب نفسه، حرفًا بحرف.",
    "لكي تقرأ النتيجة: `show running-config` في SW1. انظر إلى السطرين اللذين يبدآن بـ enable، وإلى الأسطر تحت `line con 0` وتحت `line vty 0 15`.",
    "إذا لم يتحقّق هدف login: الأمر `login` يُكتب تحت الخطّ نفسه، بعد password. بدونه لا يطلب المفتاح كلمة المرور على ذلك الخطّ.",
  ],
  explanation: "للدخول إلى الوضع المميّز بعد enable عُرّفت كلمتان؛ حين توجد enable secret، المفتاح يطلبها هي فقط (cisco)، وهي محفوظة مشفّرة. الارتباط بـ Telnet يمرّ عبر خطوط vty، وعليها `password class` مع login، فيطلب المفتاح class. أمّا password فهي كلمة خط console، للارتباط بالكابل المباشر.",
  solution: { config: pwNet(), actions: pwActions(PW_LINES) },
});

// ── negative proofs (src/learning/content/791381b/course791381b.test.ts judges each with the real judge): a near-miss network
// reaches every goal EXCEPT exactly `fails` — so each goal really tests what its label says.
export const PROOFS = [
  { of: TRUNK, why: "the exam's own fault: SW2 Fa0/1 left in access mode, VLAN 10 does not cross",
    network: { config: trunkNet(), actions: trunkActions(["switchport mode access"]) }, fails: ["t2", "far"] },
  { of: TRUNK, why: "trunk fixed, but PC5's port left in VLAN 20 (the wrong VLAN)",
    network: { config: trunkNet(), actions: trunkActions(["switchport mode trunk"], 20) }, fails: ["a2", "far"] },
  { of: PORTSEC, why: "violation protect instead of the default shutdown: the frame is dropped but the port stays up",
    network: { config: psNet(), actions: psActions([...PS_LINES, "switchport port-security violation protect"]) }, fails: ["viol", "errdis"] },
  { of: PORTSEC, why: "PC2 never sends: the port is closed only when a foreign frame arrives",
    network: { config: psNet(), actions: psActions(PS_LINES, false) }, fails: ["errdis"] },
  { of: PORTSEC, why: "no port security on Fa0/2: PC2 gets through",
    network: { config: psNet(), actions: psActions(["switchport mode access"]) }, fails: ["ps", "max", "viol", "errdis", "blocked"] },
  { of: ACL_HTTP, why: "no access list: VLAN 20 reaches the web and PC1 can ping the server",
    network: { config: httpNet(), actions: httpActions([]) }, fails: ["web20", "ping10"] },
  { of: ACL_HTTP, why: "the list applied in on the server's port: the server's replies are denied",
    network: { config: httpNet(), actions: httpActions(aclOn("g0/2", "in")) }, fails: ["web10"] },
  { of: ACL_HTTP, why: "the list applied in on VLAN 10's port: VLAN 20 is not filtered and PC1's replies to PC4 are denied",
    network: { config: httpNet(), actions: httpActions(aclOn("g0/0", "in")) }, fails: ["web20", "pc4pc1"] },
  { of: PASSWORDS, why: "only enable password, no enable secret",
    network: { config: pwNet(), actions: pwActions(PW_LINES.filter(l => l !== "enable secret cisco")) }, fails: ["secret"] },
  { of: PASSWORDS, why: "the console line without its password",
    network: { config: pwNet(), actions: pwActions(PW_LINES.filter(l => l !== "password password")) }, fails: ["con"] },
  { of: PASSWORDS, why: "the console line without login",
    network: { config: pwNet(), actions: pwActions(["enable password class", "enable secret cisco", "line console 0", "password password", "exit", "line vty 0 15", "password class", "login", "exit"]) }, fails: ["conlogin"] },
  { of: PASSWORDS, why: "only enable secret, no enable password",
    network: { config: pwNet(), actions: pwActions(PW_LINES.filter(l => l !== "enable password class")) }, fails: ["enpw"] },
  { of: PASSWORDS, why: "the vty lines without login",
    network: { config: pwNet(), actions: pwActions(["enable password class", "enable secret cisco", "line console 0", "password password", "login", "exit", "line vty 0 15", "password class", "exit"]) }, fails: ["vtylogin"] },
];
