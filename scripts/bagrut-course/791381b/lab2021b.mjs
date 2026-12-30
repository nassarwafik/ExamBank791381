// BGB3 — «جرّب في المختبر» for the summer 2021 «موعد العاجزين» exam (docs/enterprise-bagrut-exam-books.md §12): السؤال 7 أ (a PC in
// 192.168.10.24/29), 7 ج (ip route), 7 د (port security on SW2) and 7 هـ – و (the passwords of SW1), rebuilt at the exam's own
// addresses and names. The router ports are the lab's (g0/0, g0/1); where the exam draws nothing (7 أ, 7 ج), the intro gives a small
// network that stands in for it.
import { BUILD, dev, cable, net, routerCli, switchCli, ip, ENTER, iface, linkGoal, reachGoal, labReach, labRoute, check } from "../netbuild.mjs";

// ── 7 أ — a PC in 192.168.10.24/29 ──────────────────────────────────────────────────────────────────────────────────────────
// The exam gives no drawing: a router R1 is the network's default gateway, and a second network behind it (PC2 in 192.168.20.0/24)
// shows that the gateway really works. The intro prints none of the values that tell the options apart (review N1): the student
// computes the first and last usable addresses and the /29 mask, gives R1's g0/0 the gateway address and PC1 its settings, and the
// goals judge each value with a neutral label.
const pcNet = () => net([dev("r1", "router", 0.5, 0.2), dev("pc1", "pc", 0.2, 0.85), dev("pc2", "pc", 0.8, 0.85)],
  [cable(1, "r1", "g0/0", "pc1", "eth0"), cable(2, "r1", "g0/1", "pc2", "eth0")]);
const pcActions = (pc1Mask, pc1Gateway, { r1Address = "192.168.10.30", r1Mask = "255.255.255.248", pc1Address = "192.168.10.25" } = {}) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", r1Address, r1Mask), ...iface("g0/1", "192.168.20.1", "255.255.255.0"), "end"]),
  ip("pc1", pc1Address, pc1Gateway, pc1Mask), ip("pc2", "192.168.20.10", "192.168.20.1"),
];
export const PC29 = BUILD({
  kinds: ["router", "pc"],
  title: "جرّب في المختبر: حاسوب في الشبكة `192.168.10.24/29`",
  description: "ابنِ شبكة صغيرة، وعرّف الحاسوب PC1 وبوّابته كما طُلب في السؤال (العنوان الأوّل، القناع، البوّابة)، ثم اضغط «تحقّق من شبكتي».",
  intro: "في الامتحان لا يوجد رسم، لذلك نبني شبكة صغيرة بدلًا منه: راوتر R1 وحاسوبين. أضف R1 أوّلًا، ثم PC1 ثم PC2. "
    + "صِل `R1 g0/0` بـ PC1، و`R1 g0/1` بـ PC2. "
    + "المنفذ `R1 g0/0` هو البوّابة الافتراضيّة للشبكة `192.168.10.24/29`: أعطِه العنوان والقناع حسب طلبات السؤال. "
    + "والمنفذ `g0/1` بالعنوان `192.168.20.1` والقناع `255.255.255.0`. لا تنسَ `no shutdown` في كل منفذ. "
    + "الحاسوب PC2 هو حاسوب في شبكة أخرى: `PC2 = 192.168.20.10`، القناع `255.255.255.0`، والبوّابة `192.168.20.1`. "
    + "المطلوب: عرّف في PC1 في نافذة `IP Configuration` العنوان والقناع والبوّابة حسب طلبات السؤال، كما اخترت في السؤال.",
  checks: [
    check("addr", "عنوان PC1 حسب طلبات السؤال", "host.address", { deviceId: "pc1", adapter: "eth0", value: "192.168.10.25" }),
    check("mask", "قناع PC1 صحيح للشبكة `192.168.10.24/29`", "host.mask", { deviceId: "pc1", adapter: "eth0", value: "255.255.255.248" }),
    check("gw", "بوّابة PC1 حسب طلبات السؤال", "host.gateway", { deviceId: "pc1", adapter: "eth0", value: "192.168.10.30" }),
    check("rtr", "R1: عنوان `g0/0` هو البوّابة التي في طلبات السؤال", "router.ipAddress", { deviceId: "r1", interface: "g0/0", value: "192.168.10.30" }),
    check("rmask", "R1: قناع `g0/0` صحيح للشبكة `192.168.10.24/29`", "router.subnetMask", { deviceId: "r1", interface: "g0/0", value: "255.255.255.248" }),
    reachGoal("far", "PC1 يصل إلى PC2 في شبكة أخرى (عبر البوّابة)", "pc1", "pc2"),
  ],
  hints: [
    "`/29` يعني 29 بتًّا قيمتها 1 في القناع. يبقى للحواسيب `32 − 29 = 3` بتّات، فعدد العناوين في الشبكة 2 أس 3. والقسم الأخير في القناع = 256 ناقص عدد العناوين.",
    "الشبكة تبدأ بالعنوان `192.168.10.24`. العنوان الأوّل في كل شبكة هو عنوان الشبكة، والعنوان الأخير هو عنوان البثّ: لا يُعطيان لجهاز. «العنوان الممكن» هو عنوان يمكن إعطاؤه لجهاز.",
    "إذا رفض المختبر عنوانًا، فهو ليس عنوانًا ممكنًا في هذه الشبكة. إذا لم يصل PC1 إلى PC2: بوّابة PC1 يجب أن تكون عنوان `R1 g0/0` بالضبط، والقناع نفسه في الطرفين. جرّب `ipconfig` في PC1.",
  ],
  explanation: "`/29` يعني 8 عناوين: من `192.168.10.24` (عنوان الشبكة) حتى `192.168.10.31` (عنوان البثّ)، والقناع `255.255.255.248`. "
    + "الحاسوب يأخذ العنوان الأوّل الممكن `192.168.10.25`، والبوّابة هي العنوان الأخير الممكن `192.168.10.30` — وهو عنوان منفذ الراوتر في هذه الشبكة. "
    + "القناع يقول للحاسوب إنّ شبكته من 24 حتى 31؛ كل عنوان خارجها، مثل PC2، يُرسل إلى البوّابة، والراوتر ينقله إلى الشبكة الأخرى. هذا جواب البند: الإمكانيّة 1.",
  solution: { config: pcNet(), actions: pcActions("255.255.255.248", "192.168.10.30") },
});

// ── 7 ج — the command ip route 172.16.10.32 255.255.255.240 200.20.20.1 ────────────────────────────────────────────────────────
// The exam shows only the command. Here R2 owns 200.20.20.1 on the link to R1, and behind R2 lies the network the command sends to.
// The intro does not print that network (it tells the options apart, review N1): the student reads it from the command and gives
// R2's g0/0 its first usable address and PC2 its last one (172.16.10.33 and 172.16.10.46, mask 255.255.255.240). A student who reads
// the command as 172.16.10.0/28 builds PC2 elsewhere and the ping to 172.16.10.46 fails (proof). R2's route back is in the intro.
const routeNet = () => net([dev("r1", "router", 0.3, 0.2), dev("r2", "router", 0.7, 0.2), dev("pc1", "pc", 0.3, 0.85), dev("pc2", "pc", 0.7, 0.85)],
  [cable(1, "r1", "g0/1", "r2", "g0/1"), cable(2, "r1", "g0/0", "pc1", "eth0"), cable(3, "r2", "g0/0", "pc2", "eth0")]);
const routeActions = (r1Route, [r2Address, pc2Address] = ["172.16.10.33", "172.16.10.46"]) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.1.1", "255.255.255.0"), ...iface("g0/1", "200.20.20.2", "255.255.255.0"), ...r1Route, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", r2Address, "255.255.255.240"), ...iface("g0/1", "200.20.20.1", "255.255.255.0"),
    "ip route 192.168.1.0 255.255.255.0 200.20.20.2", "end"]),
  ip("pc1", "192.168.1.10", "192.168.1.1"), ip("pc2", pc2Address, r2Address, "255.255.255.240"),
];
const EXAM_ROUTE = ["ip route 172.16.10.32 255.255.255.240 200.20.20.1"];
export const IP_ROUTE = BUILD({
  lab: true, kinds: ["router", "pc"],
  title: "جرّب في المختبر: الأمر `ip route` في الراوتر R1",
  description: "ابنِ راوترين، واكتب في R1 أمر التوجيه الثابت من السؤال، ثم اضغط «تحقّق من شبكتي».",
  intro: "في الامتحان يوجد الأمر فقط، لذلك نبني شبكة صغيرة بدلًا من الرسم: راوتران وحاسوبان. أضف R1 أوّلًا ثم R2، ثم PC1 ثم PC2. "
    + "صِل `R1 g0/0` بـ PC1، و`R2 g0/0` بـ PC2، و`R1 g0/1` بـ `R2 g0/1`. "
    + "العناوين: `R1 g0/0 = 192.168.1.1` (القناع `255.255.255.0`)، `R1 g0/1 = 200.20.20.2` (القناع `255.255.255.0`)؛ وأعطِ `R2 g0/1` (القناع `255.255.255.0`) العنوان الذي يرسل إليه أمر السؤال الرزم: اقرأه أنت من الأمر. `PC1 = 192.168.1.10` (القناع `255.255.255.0`) وبوّابته `192.168.1.1`. "
    + "خلف R2 (على `R2 g0/0` وPC2) الشبكة التي يرسل إليها أمر السؤال رزمها، بالقناع الذي في الأمر: اقرأها أنت من الأمر. "
    + "أعطِ `R2 g0/0` العنوان الأوّل الممكن في هذه الشبكة، وأعطِ PC2 العنوان الأخير الممكن فيها، بنفس القناع، وبوّابته عنوان `R2 g0/0`. "
    + "لا تنسَ `no shutdown` في كل منفذ. في R2 اكتب طريق العودة: `ip route 192.168.1.0 255.255.255.0 200.20.20.2`. "
    + "المطلوب: في R1 اكتب الأمر من السؤال، ثم جرّب `show ip route`.",
  checks: [
    linkGoal("link", "R1 وR2 موصولان", "r1", "r2"),
    labRoute("route", "في جدول R1 سطر بالحرف S كما يعطيه أمر السؤال", "r1", "172.16.10.32/28", "S", "200.20.20.1"),
    labReach("ping", "PC1 يصل إلى PC2، العنوان الأخير الممكن في الشبكة التي يرسل إليها الأمر", "pc1", "172.16.10.46"),
  ],
  hints: [
    "اكتب في R1 الأمر كما هو في السؤال، ثم `show ip route` في R1: انظر أيّ شبكة ظهرت بالحرف S، وما العنوان بعد via.",
    "القناع `255.255.255.240` يعني `/28`: في كل شبكة 16 عنوانًا. العنوان الأوّل في الشبكة عنوانها، والأخير عنوان البثّ، والعناوين الممكنة بينهما.",
    "إذا لم يصل PC1 إلى PC2: الشبكة التي بنيتها خلف R2 ليست الشبكة التي ظهرت في جدول R1، أو عنوان PC2 ليس الأخير الممكن فيها. افحص أيضًا بوّابة PC2 وطريق العودة في R2.",
  ],
  explanation: "الأمر يقول لـ R1: كل رزمة إلى الشبكة `172.16.10.32/28` أرسلها إلى العنوان `200.20.20.1`. هذا العنوان هو R2، وR2 موصول بهذه الشبكة مباشرة (`R2 g0/0 = 172.16.10.33`) فيوصل الرزمة إلى PC2 (`172.16.10.46`). "
    + "لذلك ظهر في جدول R1 السطر `S 172.16.10.32/28 via 200.20.20.1`، ووصل PC1 إلى PC2 — وهذا جواب البند: الإمكانيّة 4.",
  solution: { config: routeNet(), actions: routeActions(EXAM_ROUTE) },
});

// ── 7 د — port security on SW2's f0/2 ───────────────────────────────────────────────────────────────────────────────────────
// The lab's computers have their own MAC addresses (none is aaaa.bbbb.cccc), so the computer on f0/2 plays the stranger
// 1111.2222.3333 of the question: the student types the exam's five lines, pings from PC2 and sees the frame stopped and the port shut.
const PS_LINES = ["interface f0/2", "switchport mode access", "switchport port-security", "switchport port-security maximum 1", "switchport port-security mac-address aaaa.bbbb.cccc", "exit"];
const psNet = () => net([dev("sw1", "switch", 0.2, 0.2), dev("sw2", "switch", 0.6, 0.2), dev("pc1", "pc", 0.35, 0.85), dev("pc2", "pc", 0.6, 0.85), dev("pc3", "pc", 0.85, 0.85)],
  [cable(1, "sw1", "g0/1", "sw2", "g0/1"), cable(2, "sw2", "f0/1", "pc1", "eth0"), cable(3, "sw2", "f0/2", "pc2", "eth0"), cable(4, "sw2", "f0/3", "pc3", "eth0")]);
const psActions = (sw2Lines, ping = true) => [
  ...switchCli("sw2", [...ENTER, ...sw2Lines, "end"]),
  ip("pc1", "10.10.10.1", "", "255.255.255.0"), ip("pc2", "10.10.10.2", "", "255.255.255.0"), ip("pc3", "10.10.10.3", "", "255.255.255.0"),
  ...(ping ? [{ type: "host.command", deviceId: "pc2", command: "ping 10.10.10.1" }] : []),
];
export const PORT_SECURITY = BUILD({
  kinds: ["switch", "pc"],
  title: "جرّب في المختبر: port security في المفتاح SW2",
  description: "ابنِ SW2 وحواسيبه، واكتب في SW2 أوامر port security من السؤال، ثم أرسل ping من الحاسوب على المنفذ `f0/2` وانظر ماذا يحدث.",
  intro: "ابنِ مفتاحين وثلاثة حواسيب: أضف SW1 أوّلًا ثم SW2 (هكذا يحمل المفتاح الثاني الاسم SW2 كما في الرسم)، ثم PC1 ثم PC2 ثم PC3. "
    + "صِل `SW1 g0/1` بـ `SW2 g0/1`، وفي SW2: PC1 بـ `f0/1`، وPC2 بـ `f0/2`، وPC3 بـ `f0/3`. "
    + "العناوين كما في الرسم (القناع `255.255.255.0`، بلا بوّابة): `PC1 = 10.10.10.1`، `PC2 = 10.10.10.2`، `PC3 = 10.10.10.3`. لا حاجة لتعريف VLAN في هذا التمرين. "
    + "انتبه: في المختبر لكل حاسوب عنوان MAC خاصّ به، وليس بينها `aaaa.bbbb.cccc`. لذلك الحاسوب على المنفذ `f0/2` هنا يلعب دور الحاسوب الغريب `1111.2222.3333` من السؤال. "
    + "المطلوب: (1) في SW2 اكتب الأوامر الخمسة من السؤال على `interface f0/2`؛ (2) من Command Prompt في PC2 اكتب `ping 10.10.10.1`؛ (3) في SW2 جرّب `show port-security interface f0/2`.",
  checks: [
    check("ps", "SW2: port security مفعّل على `f0/2`", "switch.portSecurity", { deviceId: "sw2", interface: "f0/2", value: true }),
    check("max", "SW2: الحدّ الأقصى على `f0/2` عنوان MAC واحد (القيمة الافتراضيّة 1 تكفي إن لم تكتب maximum)", "switch.portSecurityMaximum", { deviceId: "sw2", interface: "f0/2", value: 1 }),
    reachGoal("blocked", "إطار الحاسوب الغريب على `f0/2` إلى PC1 يُعامَل كما تقرّر أوامر السؤال", "pc2", "pc1", false),
    check("errdis", "SW2: المنفذ `f0/2` بعد الـ ping في الحالة الصحيحة", "switch.portErrDisabled", { deviceId: "sw2", interface: "f0/2", value: true }),
    reachGoal("others", "PC1 ما زال يصل إلى PC3 (باقي المنافذ تعمل)", "pc1", "pc3"),
  ],
  hints: [
    "اكتب في SW2 أوامر السؤال فقط، كما هي، بلا أمر إضافيّ: السؤال يسأل ماذا تفعل هذه الأوامر بالضبط. Port Security يعمل على منفذ access فقط.",
    "المفتاح يفحص الإطار فقط عندما يصل إليه: بعد الأوامر اكتب `ping 10.10.10.1` في Command Prompt في PC2.",
    "لكي ترى ماذا حدث: `show port-security interface f0/2` في SW2 (انظر Port Status وViolation Mode)، وجرّب `ping` من PC1 إلى PC3.",
  ],
  explanation: "على المنفذ `f0/2` مسموح عنوان MAC واحد فقط: `aaaa.bbbb.cccc`. الحاسوب الذي أرسل الـ ping له عنوان آخر، فهذا خرق (violation): الإطار لا يُنقل. "
    + "لم نعرّف نوع الردّ على الخرق، فيعمل الافتراض shutdown: المفتاح يغلق المنفذ (err-disabled)، وباقي المنافذ تعمل كالعادة. هذا جواب البند: الإمكانيّة 3.",
  solution: { config: psNet(), actions: psActions(PS_LINES) },
});

// ── 7 هـ – و — the passwords of SW1 ─────────────────────────────────────────────────────────────────────────────────────────
// The exam's listing typed into SW1; the goals judge every line of it with neutral labels (which word is asked after enable and which
// on Telnet are the answers of «هـ» and «و», told only by the explanation). The lab does not run Telnet, so the goals judge the
// switch's own settings.
const PW_LINES = ["enable password class", "enable secret cisco", "line console 0", "password password", "login", "exit", "line vty 0 15", "password class", "login", "exit"];
const pwNet = () => net([dev("sw1", "switch", 0.5, 0.4)], []);
const pwActions = lines => switchCli("sw1", [...ENTER, ...lines, "end"]);
export const PASSWORDS = BUILD({
  kinds: ["switch"],
  title: "جرّب في المختبر: كلمات المرور في المفتاح SW1",
  description: "اكتب في المفتاح SW1 سلسلة الأوامر من البندين «هـ» – «و»، ثم اضغط «تحقّق من شبكتي»، واقرأ في `show running-config` أيّ كلمة مرور عُرِّفت في كل مكان: لوضع enable، ولخطّ الـ console، ولخطوط vty.",
  intro: "أضف مفتاحًا واحدًا: SW1. "
    + "المطلوب: في SW1 اكتب سلسلة الأوامر المطبوعة في البند «هـ» (الصفحة السابقة) كما هي، سطرًا سطرًا وبالترتيب نفسه، من `enable` حتى آخر `exit`. "
    + "بعد ذلك جرّب `show running-config` وانظر كيف تظهر فيه كلمات المرور. (المختبر لا يشغّل Telnet، لذلك الأهداف تفحص تعريفات المفتاح نفسه.)",
  checks: [
    check("secret", "SW1: كلمة `enable secret` صحيحة", "switch.enableSecret", { deviceId: "sw1", value: "cisco" }),
    check("enpw", "SW1: كلمة `enable password` صحيحة", "switch.enablePassword", { deviceId: "sw1", value: "class" }),
    check("vty", "SW1: كلمة مرور خطوط vty صحيحة", "switch.vtyPassword", { deviceId: "sw1", value: "class" }),
    check("vtylogin", "SW1: `login` على خطوط vty", "switch.vtyLogin", { deviceId: "sw1", value: true }),
    check("con", "SW1: كلمة مرور خطّ الـ console صحيحة", "switch.consolePassword", { deviceId: "sw1", value: "password" }),
    check("conlogin", "SW1: `login` على خطّ الـ console", "switch.consoleLogin", { deviceId: "sw1", value: true }),
  ],
  hints: [
    "الأوامر تُكتب في وضع `configure terminal`، كما في السؤال وبالترتيب نفسه، حرفًا بحرف.",
    "لكي تقرأ النتيجة: `show running-config` في SW1. انظر إلى السطرين اللذين يبدآن بـ enable، وإلى الأسطر تحت `line con 0` وتحت `line vty 0 15`.",
    "إذا لم يتحقّق هدف login: الأمر `login` يُكتب تحت الخطّ نفسه، بعد password. بدونه لا يطلب المفتاح كلمة المرور على ذلك الخطّ.",
  ],
  explanation: "بعد الأمر enable يطلب المفتاح كلمة enable secret (المشفّرة) — cisco — لأنّها أقوى من enable password، فكلمة class لا تُستعمل هناك (جواب «هـ»). "
    + "الاتصال بـ Telnet يمرّ عبر خطوط vty، وكلمة مرورها class مع login (جواب «و»). كلمة password هي للدخول من كابل الـ console فقط.",
  solution: { config: pwNet(), actions: pwActions(PW_LINES) },
});

// ── negative proofs (src/learning/content/791381b/course791381b.test.ts judges each with the real judge): a near-miss network
// reaches every goal EXCEPT exactly `fails` — so each goal really tests what its label says.
export const PROOFS = [
  { of: PC29, why: "the exam's option 3: mask 255.255.255.240 (/28) on PC1 — the PC still reaches PC2, but the mask is not the /29 one",
    network: { config: pcNet(), actions: pcActions("255.255.255.240", "192.168.10.30") }, fails: ["mask"] },
  { of: PC29, why: "the exam's option 3 everywhere: /28 on PC1 and on R1 g0/0 — everything works, both masks are wrong",
    network: { config: pcNet(), actions: pcActions("255.255.255.240", "192.168.10.30", { r1Mask: "255.255.255.240" }) }, fails: ["mask", "rmask"] },
  { of: PC29, why: "the gateway on the first usable address instead of the last: R1 g0/0 = .25, PC1 = .26 with gateway .25 — it works, but not as the question asks",
    network: { config: pcNet(), actions: pcActions("255.255.255.248", "192.168.10.25", { r1Address: "192.168.10.25", pc1Address: "192.168.10.26" }) }, fails: ["addr", "gw", "rtr"] },
  { of: PC29, why: "PC1 without a default gateway: it cannot leave its own network",
    network: { config: pcNet(), actions: pcActions("255.255.255.248", "") }, fails: ["gw", "far"] },
  { of: IP_ROUTE, why: "no ip route in R1: R1 does not know 172.16.10.32/28",
    network: { config: routeNet(), actions: routeActions([]) }, fails: ["route", "ping"] },
  { of: IP_ROUTE, why: "the exam's command typed, but the network behind R2 read as 172.16.10.0/28 (option 2): R2 g0/0 = .1, PC2 = .14 — no computer at 172.16.10.46",
    network: { config: routeNet(), actions: routeActions(EXAM_ROUTE, ["172.16.10.1", "172.16.10.14"]) }, fails: ["ping"] },
  { of: IP_ROUTE, why: "the exam's option 2: a route to 172.16.10.0/28 — PC2 (172.16.10.46) is not in it",
    network: { config: routeNet(), actions: routeActions(["ip route 172.16.10.0 255.255.255.240 200.20.20.1"]) }, fails: ["route", "ping"] },
  { of: PORT_SECURITY, why: "no static secure MAC: PC2's own MAC is learned as the one allowed, so it gets through and the port stays up",
    network: { config: psNet(), actions: psActions(PS_LINES.filter(l => !l.includes("mac-address"))) }, fails: ["blocked", "errdis"] },
  { of: PORT_SECURITY, why: "port security never enabled on f0/2: nothing is checked",
    network: { config: psNet(), actions: psActions(PS_LINES.filter(l => l !== "switchport port-security")) }, fails: ["ps", "max", "blocked", "errdis"] },
  { of: PORT_SECURITY, why: "the commands typed but no ping from PC2: no frame was seen, so the port is not shut yet",
    network: { config: psNet(), actions: psActions(PS_LINES, false) }, fails: ["errdis"] },
  { of: PASSWORDS, why: "only enable password class (no enable secret): cisco is never set",
    network: { config: pwNet(), actions: pwActions(PW_LINES.filter(l => l !== "enable secret cisco")) }, fails: ["secret"] },
  { of: PASSWORDS, why: "only enable secret, no enable password",
    network: { config: pwNet(), actions: pwActions(PW_LINES.filter(l => l !== "enable password class")) }, fails: ["enpw"] },
  { of: PASSWORDS, why: "the console line without login",
    network: { config: pwNet(), actions: pwActions(["enable password class", "enable secret cisco", "line console 0", "password password", "exit", "line vty 0 15", "password class", "login", "exit"]) }, fails: ["conlogin"] },
  { of: PASSWORDS, why: "vty password without login: Telnet would not ask for it",
    network: { config: pwNet(), actions: pwActions(PW_LINES.slice(0, 8).concat(["exit"])) }, fails: ["vtylogin"] },
];
