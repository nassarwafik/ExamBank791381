// BGB3 — «جرّب في المختبر» for the summer 2026 exam (docs/enterprise-bagrut-exam-books.md §12): the networks of السؤال 25 ز،
// 25 ي and 25 ي أ, rebuilt at the exam's own addresses. The router ports are the lab's (g0/0, g0/1, g0/2) where the exam prints Fa0/0
// or Fa1/0, and the builder names the devices by creation order (R1, PC1 …), so the exam's R0 / PC0 get the builder's names; each intro
// says so.
import { BUILD, dev, cable, net, routerCli, ip, ENTER, iface, linkGoal, reachGoal, labReach, labRoute, check } from "../netbuild.mjs";

// ── 25 ز — DHCP in the router R0 (plain mode) ──────────────────────────────────────────────────────────────────────────────────
// The goals never print the pool's lines: they are the answers of the page's questions (review RF1).
// The exam's R0 (here R1) on Switch0 (here SW1) with PC0, PC1 and the printer (here PC1, PC2 and PC3, the printer at its static
// 192.168.1.100). The student writes the pool MyLan and the excluded address; the DNS line is given in the exam, so in the intro.
const dhcpNet = () => net([dev("r1", "router", 0.5, 0.1), dev("sw1", "switch", 0.5, 0.45), dev("pc1", "pc", 0.2, 0.88), dev("pc2", "pc", 0.5, 0.88), dev("pc3", "pc", 0.8, 0.88)],
  [cable(1, "r1", "g0/0", "sw1", "f0/4"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "sw1", "f0/2", "pc2", "eth0"), cable(4, "sw1", "f0/3", "pc3", "eth0")]);
const POOL = ["network 192.168.1.0 255.255.255.0", "default-router 192.168.1.1"];
const dhcpActions = (pool, excluded) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.1.1", "255.255.255.0"), "ip dhcp pool MyLan", ...pool, "dns-server 8.8.8.8", "exit", ...excluded, "end"]),
  ip("pc3", "192.168.1.100", "192.168.1.1"),
  ...["pc1", "pc2"].map(deviceId => ({ type: "host.setMode", deviceId, adapter: "eth0", mode: "dhcp" })),
];
const EXCLUDED = ["ip dhcp excluded-address 192.168.1.100"];
export const DHCP = BUILD({
  kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: DHCP في الراوتر R0",
  description: "ابنِ شبكة السؤال، واكتب في الراوتر أوامر DHCP التي أكملتها، ثم اضغط «تحقّق من شبكتي».",
  intro: "ابنِ راوترًا ومفتاحًا وثلاثة حواسيب: أضف الراوتر أوّلًا (اسمه في المختبر R1، وهو R0 في الرسم)، ثم المفتاح SW1 (هو Switch0)، ثم PC1 ثم PC2 ثم PC3. "
    + "PC1 هو PC0 في الرسم، وPC2 هو PC1، وPC3 يقوم مقام الطابعة Printer0. "
    + "صِل `R1 g0/0` بالمنفذ `f0/4` في SW1 (في الامتحان Fa0/0 وFa0/4)، وPC1 بـ `f0/1`، وPC2 بـ `f0/2`، وPC3 بـ `f0/3`. "
    + "في R1: `interface g0/0` ثم `ip address 192.168.1.1 255.255.255.0` ثم `no shutdown` ثم `exit`. "
    + "الطابعة PC3 عنوانها ثابت (Static): `192.168.1.100`، القناع `255.255.255.0`، البوّابة `192.168.1.1`. "
    + "ثم اكتب في R1 أوامر السؤال: `ip dhcp pool MyLan`، وسطر network وسطر default-router اللذين أكملتهما، و`dns-server 8.8.8.8` كما في الامتحان، ثم `exit`، ثم السطر الأخير الذي يستثني عنوان الطابعة. "
    + "في النهاية اجعل PC1 وPC2 يأخذان عنوانهما بـ DHCP (في IP Configuration اختر DHCP بدل Static).",
  checks: [
    check("net", "المجموعة MyLan توزّع العناوين من شبكة الحواسيب (سطر network)", "router.dhcpNetwork", { deviceId: "r1", pool: "MyLan", value: "192.168.1.0 255.255.255.0" }),
    check("gw", "المجموعة MyLan تعطي البوّابة الصحيحة: عنوان منفذ الراوتر (سطر default-router)", "router.dhcpDefaultRouter", { deviceId: "r1", pool: "MyLan", value: "192.168.1.1" }),
    check("excl", "عنوان الطابعة مستثنى من التوزيع (السطر الأخير)", "router.dhcpExcluded", { deviceId: "r1", value: "192.168.1.100" }),
    check("lease1", "PC1 (هو PC0 في الرسم) أخذ عنوانه من DHCP", "host.dhcpLease", { deviceId: "pc1", adapter: "eth0", value: true }),
    check("lease2", "PC2 (هو PC1 في الرسم) أخذ عنوانه من DHCP", "host.dhcpLease", { deviceId: "pc2", adapter: "eth0", value: true }),
    check("hostgw", "PC2 حصل من DHCP على البوّابة الصحيحة", "host.gateway", { deviceId: "pc2", adapter: "eth0", value: "192.168.1.1" }),
    reachGoal("printer", "PC1 يصل إلى الطابعة PC3 (`192.168.1.100`)", "pc1", "pc3"),
  ],
  hints: [
    "في الـ pool نكتب عنوان الشبكة لا عنوان الراوتر، ثم قناعها بالشكل المنقّط. (المختبر يقبل أيضًا عنوان المنفذ ويحوّله إلى الشبكة، لكن الجواب في الامتحان هو عنوان الشبكة.)",
    "البوّابة التي يوزّعها الراوتر هي عنوان منفذه في هذه الشبكة.",
    "العنوان الذي لا يوزّعه الـ pool يُستثنى بأمر يبدأ بـ `ip dhcp` ويُكتب خارج الـ pool (بعد `exit`). جرّب `show running-config` في R1.",
  ],
  explanation: "الراوتر R0 هو خادم DHCP: من المجموعة MyLan يعطي كل حاسوب عنوانًا من الشبكة `192.168.1.0/24`، والبوّابة `192.168.1.1`، وخادم DNS `8.8.8.8`. الأمر excluded-address يقول له: لا تعطِ العنوان `192.168.1.100` لأحد، لأنّه محفوظ للطابعة التي عرّفناها يدويًّا.",
  solution: { config: dhcpNet(), actions: dhcpActions(POOL, EXCLUDED) },
});

// ── 25 ي — OSPF in R3, then a static route in R3 through R2 ────────────────────────────────────────────────────────────────────
// The exam's triangle R1 – R2 – R3. The drawing prints no addresses on the R1–R2 link (only «10.8» in the middle) and none for R3 on
// the R2 link: here R1–R2 is 10.8.8.0/24 and R3 is 200.3.3.2. R1 and R2 already run OSPF (the stem says so; their commands are in the
// intro). The switches are left out: each PC is cabled straight to its router.
const triNet = () => net([dev("r1", "router", 0.15, 0.15), dev("r2", "router", 0.5, 0.5), dev("r3", "router", 0.85, 0.15), dev("pc1", "pc", 0.15, 0.88), dev("pc2", "pc", 0.85, 0.88)],
  [cable(1, "r1", "g0/1", "r3", "g0/1"), cable(2, "r1", "g0/2", "r2", "g0/0"), cable(3, "r2", "g0/1", "r3", "g0/2"), cable(4, "r1", "g0/0", "pc1", "eth0"), cable(5, "r3", "g0/0", "pc2", "eth0")]);
const W24 = "0.0.0.255";
// R1 and R2 name their ports by address (wildcard 0.0.0.0), so the intro never prints R3's answer lines (review RF1).
const OSPF_R1 = ["router ospf 1", "network 192.168.1.1 0.0.0.0 area 0", "network 200.8.8.1 0.0.0.0 area 0", "network 10.8.8.1 0.0.0.0 area 0", "exit"];
const OSPF_R2 = ["router ospf 1", "network 10.8.8.2 0.0.0.0 area 0", "network 200.3.3.1 0.0.0.0 area 0", "exit"];
const R3_LAN = "network 192.168.2.0 " + W24 + " area 0";
const R3_LINKS = ["network 200.8.8.0 " + W24 + " area 0", "network 200.3.3.0 " + W24 + " area 0"];
const R3_STATIC = ["ip route 192.168.1.0 255.255.255.0 200.3.3.1"];
const triActions = (r3Ospf, r3Static) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.1.1", "255.255.255.0"), ...iface("g0/1", "200.8.8.1", "255.255.255.0"), ...iface("g0/2", "10.8.8.1", "255.255.255.0"), ...OSPF_R1, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "10.8.8.2", "255.255.255.0"), ...iface("g0/1", "200.3.3.1", "255.255.255.0"), ...OSPF_R2, "end"]),
  ...routerCli("r3", [...ENTER, ...iface("g0/0", "192.168.2.1", "255.255.255.0"), ...iface("g0/1", "200.8.8.2", "255.255.255.0"), ...iface("g0/2", "200.3.3.2", "255.255.255.0"),
    "router ospf 1", ...r3Ospf, "exit", ...r3Static, "end"]),
  ip("pc1", "192.168.1.10", "192.168.1.1"), ip("pc2", "192.168.2.10", "192.168.2.1"),
];
export const OSPF_STATIC = BUILD({
  lab: true, kinds: ["router", "pc"],
  title: "جرّب في المختبر: OSPF وتوجيه ثابت في R3",
  description: "ابنِ مثلّث الراوترات من السؤال، واكتب في R3 أوامر OSPF والتوجيه الثابت اللذين أكملتهما، ثم اضغط «تحقّق من شبكتي».",
  intro: "ابنِ ثلاثة راوترات وحاسوبين: أضف R1 أوّلًا ثم R2 ثم R3، ثم PC1 ثم PC2. PC1 هو PC0 في الرسم (عند R1)، وPC2 هو PC1 في الرسم (عند R3)؛ كل حاسوب موصول بالراوتر مباشرةً بدل المفتاح. "
    + "الكوابل: `R1 g0/1` بـ `R3 g0/1` (الشبكة `200.8.8.0/24`)، و`R1 g0/2` بـ `R2 g0/0`، و`R2 g0/1` بـ `R3 g0/2` (الشبكة `200.3.3.0/24`)، و`R1 g0/0` بـ PC1، و`R3 g0/0` بـ PC2. "
    + "العناوين (القناع `255.255.255.0` في كل مكان): `R1 g0/0 = 192.168.1.1`، `R1 g0/1 = 200.8.8.1`، `R3 g0/1 = 200.8.8.2`، `R2 g0/1 = 200.3.3.1`، `R3 g0/2 = 200.3.3.2`، `R3 g0/0 = 192.168.2.1`. "
    + "الرسم لا يكتب عناوين الخطّ بين R1 وR2 (فقط «10.8» في الوسط)، ولا عنوان R3 نحو R2، فاستعمل هنا: `R1 g0/2 = 10.8.8.1`، `R2 g0/0 = 10.8.8.2`، و`R3 g0/2 = 200.3.3.2`. "
    + "`PC1 = 192.168.1.10` وبوّابته `192.168.1.1`، `PC2 = 192.168.2.10` وبوّابته `192.168.2.1`. لا تنسَ `no shutdown` في كل منفذ. "
    + "R1 وR2 معرّفان بـ OSPF كما في السؤال. هنا يضمّ كل سطر منفذًا واحدًا بعنوانه (الـ wildcard `0.0.0.0`)، وهذا يعمل كتعريف الشبكة كلّها. في R1 اكتب: `router ospf 1` ثم `network 192.168.1.1 0.0.0.0 area 0` ثم `network 200.8.8.1 0.0.0.0 area 0` ثم `network 10.8.8.1 0.0.0.0 area 0`. "
    + "وفي R2: `router ospf 1` ثم `network 10.8.8.2 0.0.0.0 area 0` ثم `network 200.3.3.1 0.0.0.0 area 0`. "
    + "المطلوب في R3: أوّلًا `router ospf 1` والأسطر الثلاثة التي أكملتها في البند 1؛ ثم التوجيه الثابت إلى الشبكة `192.168.1.0/24` عن طريق R2 (البند 2). "
    + "في المختبر اكتب في التوجيه الثابت عنوان القفزة التالية كما في الامتحان، لا اسم المنفذ: المختبر لا يوصل الرزم عبر منفذ Ethernet مكتوب باسمه.",
  checks: [
    linkGoal("link", "R2 وR3 موصولان (الشبكة `200.3.3.0/24`)", "r2", "r3"),
    labRoute("r1o", "R1 تعلّم شبكة R3 `192.168.2.0/24` بـ OSPF (الحرف O) مباشرةً من R3، على الخطّ `200.8.8.0/24`", "r1", "192.168.2.0/24", "O", "200.8.8.2"),
    labRoute("r2o", "R2 تعلّم شبكة R3 `192.168.2.0/24` بـ OSPF (الحرف O) مباشرةً من R3، على الخطّ `200.3.3.0/24`", "r2", "192.168.2.0/24", "O", "200.3.3.2"),
    labRoute("r3o", "R3 تعلّم من جيرانه الشبكة `10.8.8.0/24` (بين R1 وR2) بـ OSPF", "r3", "10.8.8.0/24", "O"),
    labRoute("r3s", "R3 يعرف الشبكة `192.168.1.0/24` بتوجيه ثابت (S) عن طريق R2", "r3", "192.168.1.0/24", "S", "200.3.3.1"),
    labReach("ping", "PC2 (هو PC1 في الرسم) يصل إلى PC1 (`192.168.1.10`)", "pc2", "192.168.1.10"),
  ],
  hints: [
    "الـ wildcard عكس القناع: اطرح كل خانة في القناع من 255 — ولا تكتب القناع نفسه.",
    "في R3 سطر network لكل واحدة من الشبكات الثلاث الموصولة به، كلّها في `area 0`.",
    "التوجيه الثابت: `ip route` ثم الشبكة الهدف وقناعها، ثم القفزة التالية: عنوان R2 على الخطّ إلى R3، لا منفذ في R3. جرّب `show ip route` في R3: شبكة PC1 تظهر بالحرف S.",
  ],
  explanation: "أوامر network في R3 تشغّل OSPF على منافذه الثلاثة: السطر الأوّل يعلن شبكة PC1 (في الرسم) لجيرانه، والسطران الآخران يجعلان R1 وR2 جيرانًا له فيتبادلون المسارات. "
    + "التوجيه الثابت أقوى من OSPF (المسافة الإدارية 1 مقابل 110)، لذلك يظهر في جدول R3 الحرف S للشبكة `192.168.1.0/24`، وتمرّ الرزم إليها عن طريق R2 (`200.3.3.1`) وليس مباشرةً إلى R1.",
  solution: { config: triNet(), actions: triActions([R3_LAN, ...R3_LINKS], R3_STATIC) },
});

// ── 25 ي أ — NAT overload in Home_Router ────────────────────────────────────────────────────────────────────────────────────────
// The exam's Home_Router (here R1): Fa0/0 inside (here g0/0), Fa1/0 outside (here g0/1, 100.2.3.2/24). The Internet cloud is a router
// R2 (100.2.3.1, 8.8.8.1) with the server www.mynet.com (SRV1, 8.8.8.5) behind it. R2 knows nothing of 172.16.1.0/24, so a reply comes
// home only to 100.2.3.2 — only with PAT. «The server cannot send to the private address» catches the workaround of a route in R2 to
// 172.16.1.0/24 instead of NAT (a proof). «The server reaches 100.2.3.2» and the HTTP goal (the same exchange as the ping) were dropped
// (reviews RF1, RF2): they held in any network. PC1 is the exam's PC1 (172.16.1.100), PC2 the exam's PC0 (172.16.1.200).
const natNet = () => net([dev("r1", "router", 0.3, 0.1), dev("r2", "router", 0.75, 0.1), dev("sw1", "switch", 0.3, 0.45), dev("pc1", "pc", 0.45, 0.88), dev("pc2", "pc", 0.15, 0.88), dev("srv1", "server", 0.75, 0.78)],
  [cable(1, "r1", "g0/1", "r2", "g0/1"), cable(2, "r1", "g0/0", "sw1", "g0/1"), cable(3, "sw1", "f0/1", "pc1", "eth0"), cable(4, "sw1", "f0/2", "pc2", "eth0"), cable(5, "r2", "g0/0", "srv1", "eth0")]);
const NAT_IN = ["ip nat inside"], NAT_OUT = ["ip nat outside"];
const PAT = (wild = W24) => ["access-list 1 permit 172.16.1.0 " + wild, "ip nat inside source list 1 interface g0/1 overload"];
const natActions = (inside, outside, pat) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "172.16.1.1", "255.255.255.0", inside), ...iface("g0/1", "100.2.3.2", "255.255.255.0", outside),
    "ip route 0.0.0.0 0.0.0.0 100.2.3.1", ...pat, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/1", "100.2.3.1", "255.255.255.0"), ...iface("g0/0", "8.8.8.1", "255.255.255.0"), "end"]),
  ip("pc1", "172.16.1.100", "172.16.1.1"), ip("pc2", "172.16.1.200", "172.16.1.1"), ip("srv1", "8.8.8.5", "8.8.8.1"),
  { type: "server.setHttp", deviceId: "srv1", enabled: true, title: "www.mynet.com", body: "mynet" },
];
export const NAT = BUILD({
  lab: true, kinds: ["router", "switch", "pc", "server"],
  title: "جرّب في المختبر: NAT overload في Home_Router",
  description: "ابنِ شبكة البيت من السؤال، وشغّل في الراوتر NAT overload كما في نصّ السؤال، ثم اضغط «تحقّق من شبكتي»: الردّ من الخادم يصل إلى PC1 فقط عن طريق العنوان `100.2.3.2`.",
  intro: "ابنِ راوترين ومفتاحًا وحاسوبين وخادمًا: أضف R1 أوّلًا (هو Home_Router)، ثم R2 (يقوم مقام سحابة الإنترنت)، ثم المفتاح SW1 (هو Switch0)، ثم PC1 ثم PC2، ثم الخادم SRV1 (هو الموقع `www.mynet.com`)؛ "
    + "وPC1 هو PC1 في الرسم (`172.16.1.100`)، وPC2 هو PC0 في الرسم (`172.16.1.200`). "
    + "الكوابل: `R1 g0/0` بالمنفذ `g0/1` في SW1 (جهة Nat Inside، في الامتحان Fa0/0)، وPC1 بـ `f0/1`، وPC2 بـ `f0/2`؛ `R1 g0/1` بـ `R2 g0/1` (جهة Nat Outside، في الامتحان Fa1/0)؛ و`R2 g0/0` بالخادم SRV1. "
    + "العناوين (القناع `255.255.255.0` في كل مكان): `R1 g0/0 = 172.16.1.1`، `R1 g0/1 = 100.2.3.2`، `R2 g0/1 = 100.2.3.1`، `R2 g0/0 = 8.8.8.1`؛ "
    + "`PC1 = 172.16.1.100` و`PC2 = 172.16.1.200` وبوّابتهما `172.16.1.1`؛ `SRV1 = 8.8.8.5` وبوّابته `8.8.8.1`، وشغّل فيه خدمة HTTP. لا تنسَ `no shutdown` في كل منفذ. "
    + "في R1 أضف طريقًا افتراضيًّا نحو الإنترنت: `ip route 0.0.0.0 0.0.0.0 100.2.3.1`. R2 (الإنترنت) لا يعرف الشبكة الخاصّة `172.16.1.0/24` ولن يعرفها. "
    + "المطلوب: شغّل في R1 الـ NAT overload من السؤال — `g0/0` هو inside، و`g0/1` هو outside، وكل الشبكة `172.16.1.0/24` تخرج بعنوان `g0/1`.",
  checks: [
    linkGoal("wan", "الراوتر R1 (هو Home_Router) موصول بالإنترنت R2", "r1", "r2"),
    labReach("pc1", "PC1 (`172.16.1.100`) يصل إلى الخادم `8.8.8.5`", "pc1", "8.8.8.5"),
    labReach("pc2", "PC2 (هو PC0 في الرسم، `172.16.1.200`) يصل إلى الخادم `8.8.8.5`", "pc2", "8.8.8.5"),
    labReach("private", "الخادم لا يستطيع أن يرسل إلى العنوان الخاص `172.16.1.100`: الإنترنت لا يعرف الشبكة الخاصّة (لا تضف طريقًا إليها في R2)", "srv1", "172.16.1.100", false),
  ],
  hints: [
    "حدّد الجهتين: `interface g0/0` ثم `ip nat inside`، و`interface g0/1` ثم `ip nat outside`.",
    "قائمة العناوين التي تُترجَم: `access-list 1 permit 172.16.1.0 0.0.0.255` — الـ wildcard `0.0.0.255` يشمل كل الشبكة، PC1 وPC2 معًا.",
    "ثم: `ip nat inside source list 1 interface g0/1 overload` — كل الحواسيب تخرج بعنوان `g0/1` الواحد `100.2.3.2`، ويميّز الراوتر بينها برقم المنفذ.",
  ],
  explanation: "الخادم لا يعرف العنوان الخاص `172.16.1.100`، ولا يوجد طريق إليه في الإنترنت. NAT overload يبدّل عنوان المصدر لكل رزمة خارجة بالعنوان `100.2.3.2`، لذلك يردّ الخادم إلى `100.2.3.2` (هدف «رزمة المعطيات 1»). "
    + "الراوتر يجد في جدول NAT (بحسب رقم المنفذ) أنّ الردّ لـ PC1، فيبدّل الهدف إلى `172.16.1.100` (هدف «رزمة المعطيات 2»)، والمصدر يبقى `8.8.8.5`. بدون NAT لا يعود الردّ أبدًا.",
  solution: { config: natNet(), actions: natActions(NAT_IN, NAT_OUT, PAT()) },
});

// ── negative proofs (src/learning/content/791381b/course791381b.test.ts judges each with the real judge): a near-miss network
// reaches every goal EXCEPT exactly `fails` — so each goal really tests what its label says.
export const PROOFS = [
  { of: DHCP, why: "no excluded-address: the printer's address stays in the pool",
    network: { config: dhcpNet(), actions: dhcpActions(POOL, []) }, fails: ["excl"] },
  { of: DHCP, why: "the pool without its network line: nobody gets a lease (APIPA), so PC1 cannot reach the printer",
    network: { config: dhcpNet(), actions: dhcpActions(POOL.slice(1), EXCLUDED) }, fails: ["net", "lease1", "lease2", "hostgw", "printer"] },
  { of: DHCP, why: "the pool without default-router: the PCs get an address but no gateway",
    network: { config: dhcpNet(), actions: dhcpActions(POOL.slice(0, 1), EXCLUDED) }, fails: ["gw", "hostgw"] },
  { of: OSPF_STATIC, why: "R3 without the network line of its own LAN: nobody learns 192.168.2.0/24, so the reply to PC2 never comes back",
    network: { config: triNet(), actions: triActions(R3_LINKS, R3_STATIC) }, fails: ["r1o", "r2o", "ping"] },
  { of: OSPF_STATIC, why: "the mask written instead of the wildcard (255.255.255.0): the line matches no interface of R3",
    network: { config: triNet(), actions: triActions(["network 192.168.2.0 255.255.255.0 area 0", ...R3_LINKS], R3_STATIC) }, fails: ["r1o", "r2o", "ping"] },
  { of: OSPF_STATIC, why: "R3 with its LAN line only: no OSPF neighbour, nothing learned either way",
    network: { config: triNet(), actions: triActions([R3_LAN], R3_STATIC) }, fails: ["r1o", "r2o", "r3o", "ping"] },
  { of: OSPF_STATIC, why: "no static route in R3: 192.168.1.0/24 is learned by OSPF (O), not S",
    network: { config: triNet(), actions: triActions([R3_LAN, ...R3_LINKS], []) }, fails: ["r3s"] },
  { of: OSPF_STATIC, why: "the static route through R1 (200.8.8.1), not through R2 as the question asks: S, but the wrong next hop",
    network: { config: triNet(), actions: triActions([R3_LAN, ...R3_LINKS], ["ip route 192.168.1.0 255.255.255.0 200.8.8.1"]) }, fails: ["r3s"] },
  { of: OSPF_STATIC, why: "the R1 link line with wildcard 0.0.0.0 on the network address: no port matches, R1 learns R3's LAN the long way, through R2",
    network: { config: triNet(), actions: triActions([R3_LAN, "network 200.8.8.0 0.0.0.0 area 0", R3_LINKS[1]], R3_STATIC) }, fails: ["r1o"] },
  { of: OSPF_STATIC, why: "R3 without the R2 link line: R2 learns R3's LAN the long way, through R1",
    network: { config: triNet(), actions: triActions([R3_LAN, R3_LINKS[0]], R3_STATIC) }, fails: ["r2o"] },
  { of: NAT, why: "no «ip nat outside» on g0/1: nothing is translated, the server's reply to 172.16.1.x has no route back",
    network: { config: natNet(), actions: natActions(NAT_IN, [], PAT()) }, fails: ["pc1", "pc2"] },
  { of: NAT, why: "the ACL wildcard 0.0.0.127 covers .0–.127 only: PC1 (.100) goes out, PC2 (.200) is not translated",
    network: { config: natNet(), actions: natActions(NAT_IN, NAT_OUT, PAT("0.0.0.127")) }, fails: ["pc2"] },
  { of: NAT, why: "no NAT at all, and a route in R2 to the private network instead: the PCs reach the server, but the Internet now knows 172.16.1.0/24",
    network: { config: natNet(), actions: [...natActions([], [], []), ...routerCli("r2", [...ENTER, "ip route 172.16.1.0 255.255.255.0 100.2.3.2", "end"])] }, fails: ["private"] },
];
