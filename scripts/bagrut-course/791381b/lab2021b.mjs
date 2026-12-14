// BGB3 — «جرّب في المختبر» for the summer 2021 «موعد العاجزين» exam (docs/enterprise-bagrut-exam-books.md §11): السؤال 7 أ (a PC in
// 192.168.10.24/29), 7 ج (ip route), 7 د (port security on SW2) and 7 هـ – و (the passwords of SW1), rebuilt at the exam's own
// addresses and names. The router ports are the lab's (g0/0, g0/1); where the exam draws nothing (7 أ, 7 ج), the intro gives a small
// network that stands in for it.
import { BUILD, dev, cable, net, routerCli, switchCli, ip, ENTER, iface, linkGoal, reachGoal, labReach, labRoute, check } from "../netbuild.mjs";

// ── 7 أ — a PC in 192.168.10.24/29 ──────────────────────────────────────────────────────────────────────────────────────────
// The exam gives no drawing: a router R1 is the last address of the network (192.168.10.30), and a second network behind it
// (PC2 in 192.168.20.0/24) shows that the gateway really works. The student types PC1's settings — the answer (option 1).
const pcNet = () => net([dev("r1", "router", 0.5, 0.2), dev("pc1", "pc", 0.2, 0.85), dev("pc2", "pc", 0.8, 0.85)],
  [cable(1, "r1", "g0/0", "pc1", "eth0"), cable(2, "r1", "g0/1", "pc2", "eth0")]);
const pcActions = (pc1Mask, pc1Gateway) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.10.30", "255.255.255.248"), ...iface("g0/1", "192.168.20.1", "255.255.255.0"), "end"]),
  ip("pc1", "192.168.10.25", pc1Gateway, pc1Mask), ip("pc2", "192.168.20.10", "192.168.20.1"),
];
export const PC29 = BUILD({
  kinds: ["router", "pc"],
  title: "جرّب في المختبر: حاسوب في الشبكة `192.168.10.24/29`",
  description: "ابنِ شبكة صغيرة، وعرّف الحاسوب PC1 كما طُلب في السؤال (العنوان الأوّل، القناع، البوّابة)، ثم اضغط «تحقّق من شبكتي».",
  intro: "في الامتحان لا يوجد رسم، لذلك نبني شبكة صغيرة بدلًا منه: راوتر R1 وحاسوبين. أضف R1 أوّلًا، ثم PC1 ثم PC2. "
    + "صِل `R1 g0/0` بـ PC1، و`R1 g0/1` بـ PC2. "
    + "في R1: المنفذ `g0/0` بالعنوان `192.168.10.30` والقناع `255.255.255.248` (هذا العنوان الأخير الممكن في الشبكة `192.168.10.24/29` — بوّابة الشبكة)، "
    + "والمنفذ `g0/1` بالعنوان `192.168.20.1` والقناع `255.255.255.0`. لا تنسَ `no shutdown` في كل منفذ. "
    + "الحاسوب PC2 هو حاسوب في شبكة أخرى: `PC2 = 192.168.20.10`، القناع `255.255.255.0`، والبوّابة `192.168.20.1`. "
    + "المطلوب: عرّف في PC1 في نافذة `IP Configuration` العنوان والقناع والبوّابة حسب طلبات السؤال — هذا هو جواب البند «أ».",
  checks: [
    check("addr", "PC1 حصل على العنوان الأوّل في الشبكة: `192.168.10.25`", "host.address", { deviceId: "pc1", adapter: "eth0", value: "192.168.10.25" }),
    check("mask", "قناع PC1 هو قناع `/29`: `255.255.255.248`", "host.mask", { deviceId: "pc1", adapter: "eth0", value: "255.255.255.248" }),
    check("gw", "بوّابة PC1 هي العنوان الأخير الممكن: `192.168.10.30`", "host.gateway", { deviceId: "pc1", adapter: "eth0", value: "192.168.10.30" }),
    reachGoal("far", "PC1 يصل إلى PC2 في شبكة أخرى (عبر البوّابة)", "pc1", "pc2"),
  ],
  hints: [
    "`/29` يترك 3 بتّات للحواسيب: 8 عناوين، من `192.168.10.24` حتى `192.168.10.31`. القناع `255.255.255.248` (لأنّ 256 − 8 = 248).",
    "العنوان `192.168.10.24` عنوان الشبكة، و`192.168.10.31` عنوان البثّ — لا يُعطيان لجهاز.",
    "في PC1: العنوان `192.168.10.25`، القناع `255.255.255.248`، البوّابة `192.168.10.30`.",
  ],
  explanation: "الحاسوب يأخذ العنوان الأوّل الممكن `192.168.10.25`، والبوّابة هي العنوان الأخير الممكن `192.168.10.30` — وهو عنوان منفذ الراوتر في هذه الشبكة. "
    + "القناع `255.255.255.248` يقول للحاسوب إنّ شبكته من 24 حتى 31؛ كل عنوان خارجها، مثل PC2، يُرسل إلى البوّابة، والراوتر ينقله إلى الشبكة الأخرى.",
  fallback: "PC1: العنوان `192.168.10.25` · القناع `255.255.255.248` · البوّابة `192.168.10.30`.",
  solution: { config: pcNet(), actions: pcActions("255.255.255.248", "192.168.10.30") },
});

// ── 7 ج — the command ip route 172.16.10.32 255.255.255.240 200.20.20.1 ────────────────────────────────────────────────────────
// The exam shows only the command. Here R2 owns 200.20.20.1 and the network 172.16.10.32/28 (PC2 = 172.16.10.40); R1 has its own
// network 192.168.1.0/24 (PC1). R2's route back is in the intro; the student types the exam's ip route in R1 and sees it in the table.
const routeNet = () => net([dev("r1", "router", 0.3, 0.2), dev("r2", "router", 0.7, 0.2), dev("pc1", "pc", 0.3, 0.85), dev("pc2", "pc", 0.7, 0.85)],
  [cable(1, "r1", "g0/1", "r2", "g0/1"), cable(2, "r1", "g0/0", "pc1", "eth0"), cable(3, "r2", "g0/0", "pc2", "eth0")]);
const routeActions = r1Route => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.1.1", "255.255.255.0"), ...iface("g0/1", "200.20.20.2", "255.255.255.0"), ...r1Route, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "172.16.10.33", "255.255.255.240"), ...iface("g0/1", "200.20.20.1", "255.255.255.0"),
    "ip route 192.168.1.0 255.255.255.0 200.20.20.2", "end"]),
  ip("pc1", "192.168.1.10", "192.168.1.1"), ip("pc2", "172.16.10.40", "172.16.10.33", "255.255.255.240"),
];
const EXAM_ROUTE = ["ip route 172.16.10.32 255.255.255.240 200.20.20.1"];
export const IP_ROUTE = BUILD({
  lab: true, kinds: ["router", "pc"],
  title: "جرّب في المختبر: الأمر `ip route` في الراوتر R1",
  description: "ابنِ راوترين، واكتب في R1 أمر التوجيه الثابت من السؤال، ثم اضغط «تحقّق من شبكتي»: هل وصلت الرزم إلى الشبكة `172.16.10.32/28`؟",
  intro: "في الامتحان يوجد الأمر فقط، لذلك نبني شبكة صغيرة بدلًا من الرسم: راوتران وحاسوبان. أضف R1 أوّلًا ثم R2، ثم PC1 ثم PC2. "
    + "صِل `R1 g0/0` بـ PC1، و`R2 g0/0` بـ PC2، و`R1 g0/1` بـ `R2 g0/1`. "
    + "العناوين: `R1 g0/0 = 192.168.1.1/24`، `R1 g0/1 = 200.20.20.2/24`، `R2 g0/1 = 200.20.20.1/24` (هذا العنوان `200.20.20.1` من السؤال)، "
    + "`R2 g0/0 = 172.16.10.33` والقناع `255.255.255.240` (الشبكة `172.16.10.32/28`). لا تنسَ `no shutdown` في كل منفذ. "
    + "`PC1 = 192.168.1.10/24` وبوّابته `192.168.1.1`؛ `PC2 = 172.16.10.40` والقناع `255.255.255.240` وبوّابته `172.16.10.33`. "
    + "في R2 اكتب طريق العودة: `ip route 192.168.1.0 255.255.255.0 200.20.20.2`. "
    + "المطلوب: في R1 اكتب الأمر من السؤال، ثم جرّب `show ip route`.",
  checks: [
    linkGoal("link", "R1 وR2 موصولان (الشبكة `200.20.20.0/24`)", "r1", "r2"),
    labRoute("route", "في جدول R1 الشبكة `172.16.10.32/28` بتوجيه ثابت (الحرف S)", "r1", "172.16.10.32/28", "S"),
    labReach("ping", "PC1 يصل إلى PC2 (`172.16.10.40`) في الشبكة `172.16.10.32/28`", "pc1", "172.16.10.40"),
  ],
  hints: [
    "صيغة الأمر: `ip route` ثم الشبكة الهدف ثم قناعها ثم عنوان الراوتر التالي.",
    "الشبكة الهدف `172.16.10.32`، القناع `255.255.255.240` (أي `/28`)، والراوتر التالي `200.20.20.1` — هو R2.",
    "في R1: `ip route 172.16.10.32 255.255.255.240 200.20.20.1`. ثم في R1 `show ip route`: يظهر `S 172.16.10.32/28 via 200.20.20.1`.",
  ],
  explanation: "الأمر يقول لـ R1: كل رزمة إلى الشبكة `172.16.10.32/28` أرسلها إلى العنوان `200.20.20.1`. هذا العنوان هو R2، وR2 موصول بهذه الشبكة مباشرة فيوصل الرزمة إلى PC2. "
    + "لذلك ظهر في جدول R1 سطر بالحرف `S` (توجيه ثابت)، ووصل PC1 إلى PC2 — وهذا جواب البند: الإمكانيّة 4.",
  fallback: "R1: `ip route 172.16.10.32 255.255.255.240 200.20.20.1`.",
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
    check("max", "SW2: عنوان MAC واحد فقط مسموح على `f0/2` (maximum 1)", "switch.portSecurityMaximum", { deviceId: "sw2", interface: "f0/2", value: 1 }),
    reachGoal("blocked", "الحاسوب الغريب على `f0/2` لا يصل إلى PC1 (الإطار لا يُنقل)", "pc2", "pc1", false),
    check("errdis", "SW2: المنفذ `f0/2` أُغلق بعد الـ ping: حالة `err-disabled`", "switch.portErrDisabled", { deviceId: "sw2", interface: "f0/2", value: true }),
    reachGoal("others", "PC1 ما زال يصل إلى PC3 (باقي المنافذ تعمل)", "pc1", "pc3"),
  ],
  hints: [
    "في SW2: `interface f0/2` ثم `switchport mode access` ثم `switchport port-security`.",
    "ثم `switchport port-security maximum 1` و`switchport port-security mac-address aaaa.bbbb.cccc`.",
    "لا تنسَ: من Command Prompt في PC2 `ping 10.10.10.1`. الـ ping يفشل، والمنفذ ينتقل إلى err-disabled — هذا ما يحدث في السؤال.",
  ],
  explanation: "على المنفذ `f0/2` مسموح عنوان MAC واحد فقط: `aaaa.bbbb.cccc`. الحاسوب الذي أرسل الـ ping له عنوان آخر، فهذا خرق (violation): الإطار لا يُنقل. "
    + "لم نعرّف نوع الردّ على الخرق، فيعمل الافتراض shutdown: المفتاح يغلق المنفذ (err-disabled)، وباقي المنافذ تعمل كالعادة. هذا جواب البند: الإمكانيّة 3.",
  fallback: "SW2: `interface f0/2` · `switchport mode access` · `switchport port-security` · `switchport port-security maximum 1` · `switchport port-security mac-address aaaa.bbbb.cccc` · ثم من PC2: `ping 10.10.10.1`.",
  solution: { config: psNet(), actions: psActions(PS_LINES) },
});

// ── 7 هـ – و — the passwords of SW1 ─────────────────────────────────────────────────────────────────────────────────────────
// The exam's listing typed into SW1; the goals show which word is the enable secret (cisco — asked after enable) and which is the
// Telnet (vty) password (class, with login). The lab does not run Telnet, so the goals judge the switch's own settings.
const PW_LINES = ["enable password class", "enable secret cisco", "line console 0", "password password", "login", "exit", "line vty 0 15", "password class", "login", "exit"];
const pwNet = () => net([dev("sw1", "switch", 0.5, 0.4)], []);
const pwActions = lines => switchCli("sw1", [...ENTER, ...lines, "end"]);
export const PASSWORDS = BUILD({
  kinds: ["switch"],
  title: "جرّب في المختبر: كلمات المرور في المفتاح SW1",
  description: "اكتب في المفتاح SW1 سلسلة الأوامر من البندين «هـ» – «و»، ثم اضغط «تحقّق من شبكتي» وانظر أيّ كلمة مرور تُطلب بعد enable وأيّها عند الاتصال بـ Telnet.",
  intro: "أضف مفتاحًا واحدًا: SW1. "
    + "المطلوب: في SW1 اكتب سلسلة الأوامر من السؤال كما هي: `enable` ثم `configure terminal`، ثم `enable password class` و`enable secret cisco`، "
    + "ثم `line console 0` و`password password` و`login` و`exit`، ثم `line vty 0 15` و`password class` و`login` و`exit`. "
    + "بعد ذلك جرّب `show running-config` وابحث عن السطرين enable secret وline vty. (المختبر لا يشغّل Telnet، لذلك الأهداف تفحص تعريفات المفتاح نفسه.)",
  checks: [
    check("secret", "SW1: `enable secret` هي cisco — هي التي تُطلب بعد enable", "switch.enableSecret", { deviceId: "sw1", value: "cisco" }),
    check("vty", "SW1: كلمة مرور خطوط vty (الاتصال بـ Telnet) هي class", "switch.vtyPassword", { deviceId: "sw1", value: "class" }),
    check("vtylogin", "SW1: `login` على خطوط vty — بدونه لا تُطلب كلمة المرور", "switch.vtyLogin", { deviceId: "sw1", value: true }),
    check("con", "SW1: كلمة مرور الـ console هي password", "switch.consolePassword", { deviceId: "sw1", value: "password" }),
  ],
  hints: [
    "الأوامر تُكتب في وضع `configure terminal`: `enable password class` ثم `enable secret cisco`.",
    "لخطوط Telnet: `line vty 0 15` ثم `password class` ثم `login` ثم `exit`.",
    "عندما يوجد enable password وenable secret معًا، يطلب المفتاح enable secret فقط — أي cisco.",
  ],
  explanation: "بعد الأمر enable يطلب المفتاح كلمة enable secret (المشفّرة) — cisco — لأنّها أقوى من enable password، فكلمة class لا تُستعمل هناك (جواب «هـ»). "
    + "الاتصال بـ Telnet يمرّ عبر خطوط vty، وكلمة مرورها class مع login (جواب «و»). كلمة password هي للدخول من كابل الـ console فقط.",
  fallback: "SW1: `enable password class` · `enable secret cisco` · `line console 0` · `password password` · `login` · `exit` · `line vty 0 15` · `password class` · `login`.",
  solution: { config: pwNet(), actions: pwActions(PW_LINES) },
});

// ── negative proofs (src/learning/content/791381b/course791381b.test.ts judges each with the real judge): a near-miss network
// reaches every goal EXCEPT exactly `fails` — so each goal really tests what its label says.
export const PROOFS = [
  { of: PC29, why: "the exam's option 3: mask 255.255.255.240 (/28) — the PC still reaches PC2, but the mask is not the /29 one",
    network: { config: pcNet(), actions: pcActions("255.255.255.240", "192.168.10.30") }, fails: ["mask"] },
  { of: PC29, why: "PC1 without a default gateway: it cannot leave its own network",
    network: { config: pcNet(), actions: pcActions("255.255.255.248", "") }, fails: ["gw", "far"] },
  { of: IP_ROUTE, why: "no ip route in R1: R1 does not know 172.16.10.32/28",
    network: { config: routeNet(), actions: routeActions([]) }, fails: ["route", "ping"] },
  { of: IP_ROUTE, why: "the exam's option 2: a route to 172.16.10.0/28 — PC2 (172.16.10.40) is not in it",
    network: { config: routeNet(), actions: routeActions(["ip route 172.16.10.0 255.255.255.240 200.20.20.1"]) }, fails: ["route", "ping"] },
  { of: PORT_SECURITY, why: "no static secure MAC: PC2's own MAC is learned as the one allowed, so it gets through and the port stays up",
    network: { config: psNet(), actions: psActions(PS_LINES.filter(l => !l.includes("mac-address"))) }, fails: ["blocked", "errdis"] },
  { of: PORT_SECURITY, why: "port security never enabled on f0/2: nothing is checked",
    network: { config: psNet(), actions: psActions(PS_LINES.filter(l => l !== "switchport port-security")) }, fails: ["ps", "max", "blocked", "errdis"] },
  { of: PORT_SECURITY, why: "the commands typed but no ping from PC2: no frame was seen, so the port is not shut yet",
    network: { config: psNet(), actions: psActions(PS_LINES, false) }, fails: ["errdis"] },
  { of: PASSWORDS, why: "only enable password class (no enable secret): cisco is never set",
    network: { config: pwNet(), actions: pwActions(PW_LINES.filter(l => l !== "enable secret cisco")) }, fails: ["secret"] },
  { of: PASSWORDS, why: "vty password without login: Telnet would not ask for it",
    network: { config: pwNet(), actions: pwActions(PW_LINES.slice(0, 8).concat(["exit"])) }, fails: ["vtylogin"] },
];
