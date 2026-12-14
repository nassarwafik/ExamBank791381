// BGB3 — «جرّب في المختبر» for the summer 2021 exam (docs/enterprise-bagrut-exam-books.md §12): the router Talmid's DHCP pool of
// السؤال 4 هـ, R4's two static routes of 6 د, R1's OSPF process 200 of 6 و and the standard access list of 7 أ, each rebuilt at the
// exam's own addresses. Where the exam draws no network (6 د, 6 و, 7 أ), the intro says which routers and computers stand in for it.
// The router ports are the lab's (g0/0, g0/1, g0/2).
import { BUILD, dev, cable, net, routerCli, ip, ENTER, iface, linkGoal, labReach, labRoute, check } from "../netbuild.mjs";

// ── 4 هـ — a DHCP service in the router Talmid ─────────────────────────────────────────────────────────────────────────────────
// The exam's pool MIVHAN: network 192.168.10.0 255.255.255.0, dns-server 8.8.8.8, default-router 192.168.10.254. Talmid's own port
// carries the gateway address 192.168.10.254; two computers on a switch take their addresses from the pool.
const dhcpNet = () => net([dev("r1", "router", 0.5, 0.1), dev("sw1", "switch", 0.5, 0.45), dev("pc1", "pc", 0.25, 0.88), dev("pc2", "pc", 0.75, 0.88)],
  [cable(1, "r1", "g0/0", "sw1", "g0/1"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "sw1", "f0/2", "pc2", "eth0")]);
const POOL = ["ip dhcp pool MIVHAN", "network 192.168.10.0 255.255.255.0", "dns-server 8.8.8.8", "default-router 192.168.10.254", "exit"];
const dhcpActions = pool => [
  ...routerCli("r1", [...ENTER, "hostname Talmid", ...iface("g0/0", "192.168.10.254", "255.255.255.0"), ...pool, "end"]),
  ...["pc1", "pc2"].map(deviceId => ({ type: "host.setMode", deviceId, adapter: "eth0", mode: "dhcp" })),
];
export const DHCP = BUILD({
  kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: خدمة DHCP في الراوتر Talmid",
  description: "ابنِ شبكة صغيرة، واكتب في الراوتر Talmid أوامر المخزن MIVHAN التي أكملتها، ثم اضغط «تحقّق من شبكتي»: الحاسوبان يجب أن يأخذا عناوينهما منه.",
  intro: "ابنِ راوترًا ومفتاحًا وحاسوبين: أضف R1 أوّلًا (هو الراوتر Talmid)، ثم SW1، ثم PC1 ثم PC2. صِل `R1 g0/0` بالمنفذ `g0/1` في SW1، وPC1 بالمنفذ `f0/1`، وPC2 بالمنفذ `f0/2`. "
    + "في R1 اكتب `hostname Talmid` (هكذا يصبح اسمه كما في الامتحان)، ثم أعطِ المنفذ g0/0 العنوان `192.168.10.254` والقناع `255.255.255.0` وشغّله: `interface g0/0` ثم `ip address 192.168.10.254 255.255.255.0` ثم `no shutdown` ثم `exit`. "
    + "ثم اكتب أوامر المخزن الأربعة كما أكملتها في السؤال (السطر الثالث `dns-server 8.8.8.8` مكتوب في الامتحان). "
    + "في المختبر اكتب القناع بالشكل `255.255.255.0` (المختبر لا يقبل `/24`). "
    + "في كل حاسوب افتح `IP Configuration` واختر DHCP بدل Static. لا حاجة إلى أيّ أمر في SW1.",
  checks: [
    check("pool", "في Talmid مخزن DHCP اسمه MIVHAN", "router.dhcpPool", { deviceId: "r1", pool: "MIVHAN", value: true }),
    check("net", "المخزن MIVHAN يوزّع من الشبكة الصحيحة", "router.dhcpNetwork", { deviceId: "r1", pool: "MIVHAN", value: "192.168.10.0 255.255.255.0" }),
    check("d1", "PC1 أخذ عنوانه من DHCP", "host.dhcpLease", { deviceId: "pc1", adapter: "eth0", value: true }),
    check("gw", "البوّابة التي وصلت إلى PC1 هي `192.168.10.254`", "host.gateway", { deviceId: "pc1", adapter: "eth0", value: "192.168.10.254" }),
    check("dns", "خادم DNS الذي وصل إلى PC1 هو `8.8.8.8`", "host.dns", { deviceId: "pc1", adapter: "eth0", value: "8.8.8.8" }),
    check("d2", "PC2 أخذ عنوانه من DHCP", "host.dhcpLease", { deviceId: "pc2", adapter: "eth0", value: true }),
  ],
  hints: [
    "السطر الأوّل يُنشئ المخزن MIVHAN. إذا كتبته صحيحًا، يصبح المؤشّر `Talmid(dhcp-config)#`؛ إذا ظهرت رسالة خطأ، فالأمر ناقص أو مكتوب باختصار.",
    "السطر الثاني يقول من أيّ شبكة يوزّع المخزن: عنوان الشبكة ثم القناع. عنوان الشبكة تجده من عنوان البوّابة والقناع: القسم الذي في القناع 255 يبقى كما هو، والقسم الذي في القناع 0 يصبح 0. "
      + "اكتب عنوان الشبكة، لا عنوان البوّابة (المختبر يقبل عنوان البوّابة أيضًا ويحوّله إلى عنوان الشبكة، لكنّ الجواب المطلوب في الامتحان هو عنوان الشبكة).",
    "إذا أخذ PC1 عنوانًا لكن بلا بوّابة: ينقص السطر الذي يعطي البوّابة، أو كُتب خطأ. إذا لم يأخذ عنوانًا أبدًا: افحص سطر الشبكة. جرّب `ipconfig` في PC1 و`show running-config` في R1.",
  ],
  explanation: "الراوتر Talmid هنا خادم DHCP: المخزن MIVHAN يقول من أيّ شبكة يوزّع العناوين (network)، وأيّ بوّابة يعطي (default-router)، وأيّ خادم DNS يعطي (dns-server). البوّابة هي عنوان منفذ الراوتر نفسه في هذه الشبكة، `192.168.10.254`؛ لذلك يصل كل حاسوب يأخذ عنوانه من المخزن إلى الراوتر ومنه إلى الشبكات الأخرى.",
  solution: { config: dhcpNet(), actions: dhcpActions(POOL) },
});

// ── 6 د — the two static routes of R4 ─────────────────────────────────────────────────────────────────────────────────────────
// The exam prints only R4's two lines. Here R1 plays R4 (the builder names routers by creation order), R2 is the router at
// 192.168.200.2, R3 the router at 192.168.250.34; each of them sends everything back to R4 with a default route (in the intro). The
// intro does not say which of the networks 192.168.102.0/24 and 192.168.202.0/24 sits behind which router (that is the question's
// answer, review N1): the student places them from R4's lines. A swapped placement keeps both S routes but loses both pings (proof).
// The exam's trap — 102 via 250.34 — is the other near-miss below.
const r4Net = () => net([dev("r1", "router", 0.5, 0.15), dev("r2", "router", 0.2, 0.45), dev("r3", "router", 0.8, 0.45),
  dev("pc1", "pc", 0.5, 0.88), dev("pc2", "pc", 0.2, 0.88), dev("pc3", "pc", 0.8, 0.88)],
  [cable(1, "r1", "g0/1", "r2", "g0/1"), cable(2, "r1", "g0/2", "r3", "g0/1"), cable(3, "r1", "g0/0", "pc1", "eth0"),
    cable(4, "r2", "g0/0", "pc2", "eth0"), cable(5, "r3", "g0/0", "pc3", "eth0")]);
const R4_ROUTES = ["ip route 192.168.202.0 255.255.255.0 192.168.250.34", "ip route 192.168.102.0 255.255.255.0 192.168.200.2"];
const r4Actions = (r4Routes, [n2, n3] = ["102", "202"]) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.1.1", "255.255.255.0"), ...iface("g0/1", "192.168.200.1", "255.255.255.0"),
    ...iface("g0/2", "192.168.250.33", "255.255.255.0"), ...r4Routes, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "192.168." + n2 + ".1", "255.255.255.0"), ...iface("g0/1", "192.168.200.2", "255.255.255.0"),
    "ip route 0.0.0.0 0.0.0.0 192.168.200.1", "end"]),
  ...routerCli("r3", [...ENTER, ...iface("g0/0", "192.168." + n3 + ".1", "255.255.255.0"), ...iface("g0/1", "192.168.250.34", "255.255.255.0"),
    "ip route 0.0.0.0 0.0.0.0 192.168.250.33", "end"]),
  ip("pc1", "192.168.1.10", "192.168.1.1"), ip("pc2", "192.168." + n2 + ".10", "192.168." + n2 + ".1"), ip("pc3", "192.168." + n3 + ".10", "192.168." + n3 + ".1"),
];
export const R4_STATIC = BUILD({
  lab: true, kinds: ["router", "pc"],
  title: "جرّب في المختبر: التوجيه الثابت في الراوتر R4",
  description: "ابنِ R4 وجارَيه، وضع الشبكتين البعيدتين حيث يجب أن تكونا حسب سطرَي `ip route` في السؤال، ثم اكتبهما في R4 واضغط «تحقّق من شبكتي».",
  intro: "في الامتحان سطران فقط، بلا رسم؛ هنا نبني لهما شبكة. ابنِ ثلاثة راوترات وثلاثة حواسيب: أضف R1 أوّلًا (هو الراوتر R4 من السؤال)، ثم R2 ثم R3، ثم PC1 ثم PC2 ثم PC3. "
    + "صِل `R1 g0/0` بـ PC1، و`R1 g0/1` بـ `R2 g0/1`، و`R1 g0/2` بـ `R3 g0/1`، و`R2 g0/0` بـ PC2، و`R3 g0/0` بـ PC3. "
    + "العناوين (القناع `255.255.255.0` في كل مكان): `R1 g0/0 = 192.168.1.1`، `R1 g0/1 = 192.168.200.1`، `R1 g0/2 = 192.168.250.33`، `R2 g0/1 = 192.168.200.2`، `R3 g0/1 = 192.168.250.34`؛ `PC1 = 192.168.1.10` وبوّابته `192.168.1.1`. "
    + "خلف R2 وخلف R3 الشبكتان `192.168.102.0/24` و`192.168.202.0/24`، شبكة خلف كل راوتر: قرّر أنت حسب سطرَي R4 في السؤال أيّ شبكة خلف R2 وأيّها خلف R3. "
    + "أعطِ `g0/0` في كل منهما العنوان `.1` في شبكته (`192.168.102.1` أو `192.168.202.1`)، والحاسوب الذي خلفه العنوان `.10` في الشبكة نفسها (`192.168.102.10` أو `192.168.202.10`)، وبوّابته عنوان `g0/0` الذي أمامه. "
    + "لا تنسَ `no shutdown` في كل منفذ. في R2 اكتب طريق العودة `ip route 0.0.0.0 0.0.0.0 192.168.200.1`، وفي R3 اكتب `ip route 0.0.0.0 0.0.0.0 192.168.250.33`. "
    + "وفي R1 اكتب السطرين اللذين عُرِّفا في R4 في السؤال، كما هما.",
  checks: [
    labRoute("r102", "R1 (أي R4) يعرف الشبكة `192.168.102.0/24` بتوجيه ثابت (S)", "r1", "192.168.102.0/24", "S"),
    labRoute("r202", "R1 (أي R4) يعرف الشبكة `192.168.202.0/24` بتوجيه ثابت (S)", "r1", "192.168.202.0/24", "S"),
    labReach("p102", "PC1 يصل إلى الحاسوب `192.168.102.10`", "pc1", "192.168.102.10"),
    labReach("p202", "PC1 يصل إلى الحاسوب `192.168.202.10`", "pc1", "192.168.202.10"),
  ],
  hints: [
    "صيغة الأمر: `ip route` ثم شبكة الهدف ثم القناع ثم عنوان الراوتر التالي (next hop).",
    "R4 يرسل الرزم إلى شبكة الهدف إلى العنوان الذي في آخر سطرها. لكي تصل الرزمة، يجب أن تكون شبكة الهدف خلف الراوتر الذي يملك هذا العنوان.",
    "إذا ظهر الحرف S للشبكتين في `show ip route` في R1 لكنّ PC1 لا يصل: الشبكة خلف راوتر غير الذي يرسل إليه R1. قارن كل سطر في `show ip route` في R1 بعناوين R2 وR3 (`show ip interface brief`).",
  ],
  explanation: "كل سطر ip route يقول للراوتر: الرزم إلى هذه الشبكة أرسِلها إلى هذا العنوان. الرسالة إلى `192.168.102.0` تطابق السطر الثاني، فيرسلها R4 دائمًا إلى `192.168.200.2` — وهو الجواب الصحيح في السؤال. لو بدّلنا العنوانين (الفخّ في الإمكانيّة الثانية) لبقي الحرف S في الجدول، لكن الرسالة تذهب إلى الراوتر الخطأ ولا تصل.",
  solution: { config: r4Net(), actions: r4Actions(R4_ROUTES) },
});

// ── 6 و — the network 192.168.90.0/24 joins OSPF process 200 in R1 ──────────────────────────────────────────────────────────────
// The exam says OSPF already runs in R1. Here R1 also has a link 192.168.12.0/24 to a second router R2 (network 192.168.20.0/24),
// already in OSPF on both sides (their lines are in the intro); R2 runs `router ospf 1`, since the process ID stays inside one router.
// R2 and R1's link line name the ports by address (wildcard 0.0.0.0): the intro never prints a /24 wildcard, the page's answer (review RF1).
// R1 has a third network 192.168.91.0/24 (PC3) that stays OUT of OSPF (review N3): a wildcard wider than /24 (0.0.255.255, 0.0.3.255,
// 0.255.255.255, 255.255.255.255) also takes g0/2 into OSPF, R2 learns 192.168.91.0/24 and PC2 reaches PC3 — the goal `pc2pc91` fails.
// A narrower wildcard (0.0.0.127 still covers 192.168.90.1) and another area number still work in the lab; the explanation says so.
const OSPF_R2 = ["router ospf 1", "network 192.168.20.1 0.0.0.0 area 0", "network 192.168.12.2 0.0.0.0 area 0", "exit"];
const ospfNet = () => net([dev("r1", "router", 0.3, 0.15), dev("r2", "router", 0.7, 0.15), dev("pc1", "pc", 0.3, 0.85), dev("pc2", "pc", 0.7, 0.85), dev("pc3", "pc", 0.08, 0.5)],
  [cable(1, "r1", "g0/1", "r2", "g0/1"), cable(2, "r1", "g0/0", "pc1", "eth0"), cable(3, "r2", "g0/0", "pc2", "eth0"), cable(4, "r1", "g0/2", "pc3", "eth0")]);
const ospfActions = net90 => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.90.1", "255.255.255.0"), ...iface("g0/1", "192.168.12.1", "255.255.255.0"),
    ...iface("g0/2", "192.168.91.1", "255.255.255.0"), "router ospf 200", "network 192.168.12.1 0.0.0.0 area 0", ...net90, "exit", "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "192.168.20.1", "255.255.255.0"), ...iface("g0/1", "192.168.12.2", "255.255.255.0"), ...OSPF_R2, "end"]),
  ip("pc1", "192.168.90.10", "192.168.90.1"), ip("pc2", "192.168.20.10", "192.168.20.1"), ip("pc3", "192.168.91.10", "192.168.91.1"),
];
export const OSPF200 = BUILD({
  lab: true, kinds: ["router", "pc"],
  title: "جرّب في المختبر: ضمّ الشبكة `192.168.90.0` إلى OSPF",
  description: "ابنِ R1 وجاره R2، واكتب في R1 السطرين اللذين أكملتهما، ثم اضغط «تحقّق من شبكتي»: R2 يجب أن يتعلّم الشبكة `192.168.90.0/24` بـ OSPF، ولا شبكة أخرى من R1.",
  intro: "ابنِ راوترين وثلاثة حواسيب: أضف R1 أوّلًا ثم R2، ثم PC1 ثم PC2 ثم PC3. صِل `R1 g0/0` بـ PC1 (هو الشبكة `192.168.90.0/24` من السؤال)، و`R1 g0/1` بـ `R2 g0/1`، و`R2 g0/0` بـ PC2، و`R1 g0/2` بـ PC3. "
    + "R2 والرابط بينهما ليسا في الامتحان: هما هنا لكي نرى OSPF يعمل. وPC3 في شبكة أخرى في R1، `192.168.91.0/24`، لا نضمّها إلى OSPF: يجب ألّا يتعلّمها R2. "
    + "العناوين (القناع `255.255.255.0` في كل مكان): `R1 g0/0 = 192.168.90.1`، `R1 g0/1 = 192.168.12.1`، `R1 g0/2 = 192.168.91.1`، `R2 g0/1 = 192.168.12.2`، `R2 g0/0 = 192.168.20.1`؛ "
    + "`PC1 = 192.168.90.10` وبوّابته `192.168.90.1`، `PC2 = 192.168.20.10` وبوّابته `192.168.20.1`، `PC3 = 192.168.91.10` وبوّابته `192.168.91.1`. لا تنسَ `no shutdown` في كل منفذ. "
    + "في R2 اكتب: `router ospf 1` ثم `network 192.168.20.1 0.0.0.0 area 0` ثم `network 192.168.12.2 0.0.0.0 area 0` (هنا يضمّ كل سطر منفذًا واحدًا بعنوانه، فالـ wildcard هو `0.0.0.0`). "
    + "في R1 اكتب السطر الأوّل الذي أكملته في السؤال، ثم سطرًا يضمّ الرابط نحو R2 (كأنّه كان في R1 من قبل): `network 192.168.12.1 0.0.0.0 area 0`، ثم سطر الشبكة `192.168.90.0` الذي أكملته. "
    + "انتبه: سطر الشبكة `192.168.90.0` يضمّ الشبكة كلّها، فالـ wildcard فيه هو wildcard الشبكة `/24`، لا `0.0.0.0`.",
  checks: [
    linkGoal("link", "R1 وR2 موصولان (الشبكة `192.168.12.0/24`)", "r1", "r2"),
    labRoute("r2", "R2 تعلّم الشبكة `192.168.90.0/24` بـ OSPF (الحرف O)", "r2", "192.168.90.0/24", "O"),
    labRoute("r1", "R1 تعلّم الشبكة `192.168.20.0/24` بـ OSPF (الحرف O)", "r1", "192.168.20.0/24", "O"),
    labReach("ping", "PC2 يصل إلى PC1 في الشبكة `192.168.90.0` (`192.168.90.10`)", "pc2", "192.168.90.10"),
    labReach("pc2pc91", "PC2 لا يصل إلى PC3 (`192.168.91.10`): الشبكة `192.168.91.0/24` بقيت خارج OSPF", "pc2", "192.168.91.10", false),
  ],
  hints: [
    "السطر الأوّل يشغّل في R1 بروتوكول التوجيه الذي في السؤال، برقم العمليّة 200. الرقم 200 داخل R1 فقط، لذلك يعمل R2 برقم آخر.",
    "بعد عنوان الشبكة نكتب الـ wildcard، لا القناع: الـ wildcard = `255.255.255.255` ناقص القناع، قسمًا قسمًا.",
    "إذا لم يتعلّم R2 الشبكة `192.168.90.0/24`: ربما كتبت القناع بدل الـ wildcard. إذا وصل PC2 إلى PC3: الـ wildcard واسع أكثر من اللازم، فضمّ إلى OSPF المنفذ `g0/2` أيضًا. جرّب `show ip route` في R2.",
  ],
  explanation: "الأمر `network 192.168.90.0 0.0.0.255 area 0` يقول لـ R1: شغّل OSPF على المنفذ الذي في الشبكة `192.168.90.0/24`، وأعلن عنها لجيرانك في المنطقة الرئيسيّة 0. لذلك يتعلّمها R2 ويظهر عنده الحرف O، ويصل PC2 إلى PC1. "
    + "رقم العمليّة 200 لا يُرسَل إلى الجيران، فلا يلزم أن يكون متطابقًا في الراوترين. wildcard أوسع (مثل `0.0.255.255`) كان سيضمّ الشبكة `192.168.91.0/24` أيضًا. "
    + "انتبه: في المختبر يعمل أيضًا wildcard أضيق (مثل `0.0.0.127`، لأنّه ما زال يشمل `192.168.90.1`)، وتعمل منطقة أخرى (مثل area 1)، لكنّ جواب الامتحان هو `0.0.0.255` والمنطقة 0 كما في السؤال.",
  solution: { config: ospfNet(), actions: ospfActions(["network 192.168.90.0 0.0.0.255 area 0"]) },
});

// ── 7 أ — a standard access list that stops the network 172.16.0.0/16 ────────────────────────────────────────────────────────────
// The exam prints one line, `access-list __ deny 172.16.0.0 __`. Here a router R1 joins four networks: 172.16.0.0/16 (a switch SW1
// with PC1 at 172.16.1.10 and PC4 at 172.16.200.10, so neither a /24 wildcard, a host line nor 172.16.1.0/24 catches the whole
// network), 192.168.1.0/24 (PC2), the protected network 192.168.2.0/24 (PC3) and 172.17.0.0/16 (PC5, so a /8 wildcard that also
// stops 172.17.x.x is caught). The list, with `permit any` after the deny line, sits on R1's port toward PC3, outbound (in the intro).
const aclNet = () => net([dev("r1", "router", 0.5, 0.15), dev("sw1", "switch", 0.15, 0.5),
  dev("pc1", "pc", 0.05, 0.88), dev("pc2", "pc", 0.45, 0.88), dev("pc3", "pc", 0.7, 0.88), dev("pc4", "pc", 0.25, 0.88), dev("pc5", "pc", 0.9, 0.5)],
  [cable(1, "r1", "g0/0", "sw1", "g0/1"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "r1", "g0/1", "pc2", "eth0"), cable(4, "r1", "g0/2", "pc3", "eth0"),
    cable(5, "sw1", "f0/2", "pc4", "eth0"), cable(6, "r1", "g0/3", "pc5", "eth0")]);
const aclLines = (deny = "172.16.0.0 0.0.255.255", { permit = true, port = "g0/2", dir = "out", n = 1 } = {}) =>
  ["access-list " + n + " deny " + deny, ...(permit ? ["access-list " + n + " permit any"] : []), "interface " + port, "ip access-group " + n + " " + dir, "exit"];
const aclActions = acl => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "172.16.0.1", "255.255.0.0"), ...iface("g0/1", "192.168.1.1", "255.255.255.0"),
    ...iface("g0/2", "192.168.2.1", "255.255.255.0"), ...iface("g0/3", "172.17.0.1", "255.255.0.0"), ...acl, "end"]),
  ip("pc1", "172.16.1.10", "172.16.0.1", "255.255.0.0"), ip("pc2", "192.168.1.10", "192.168.1.1"), ip("pc3", "192.168.2.10", "192.168.2.1"),
  ip("pc4", "172.16.200.10", "172.16.0.1", "255.255.0.0"), ip("pc5", "172.17.0.10", "172.17.0.1", "255.255.0.0"),
];
export const ACL_172 = BUILD({
  lab: true, kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: قائمة وصول معياريّة للشبكة `172.16.0.0/16`",
  description: "ابنِ راوترًا يصل أربع شبكات، واكتب سطر قائمة الوصول الذي أكملته، ثم اضغط «تحقّق من شبكتي»: الشبكة `172.16.0.0/16` لا تصل إلى الشبكة المحميّة.",
  intro: "في الامتحان سطر واحد بلا رسم؛ هنا نبني له شبكة. ابنِ راوترًا ومفتاحًا وخمسة حواسيب: أضف R1 أوّلًا، ثم SW1، ثم PC1 ثم PC2 ثم PC3 ثم PC4 ثم PC5. "
    + "صِل `R1 g0/0` بـ SW1، وPC1 وPC4 بـ SW1 (هما في الشبكة `172.16.0.0/16`)، و`R1 g0/1` بـ PC2، و`R1 g0/2` بـ PC3، و`R1 g0/3` بـ PC5. "
    + "العناوين: `R1 g0/0 = 172.16.0.1` والقناع `255.255.0.0` (الشبكة `172.16.0.0/16`)، `R1 g0/1 = 192.168.1.1` و`R1 g0/2 = 192.168.2.1` والقناع `255.255.255.0`، "
    + "`R1 g0/3 = 172.17.0.1` والقناع `255.255.0.0` (الشبكة `172.17.0.0/16`، ليست من الشبكة الممنوعة)؛ "
    + "`PC1 = 172.16.1.10` و`PC4 = 172.16.200.10`، والقناع لهما `255.255.0.0` والبوّابة `172.16.0.1`؛ `PC2 = 192.168.1.10` وبوّابته `192.168.1.1`، `PC3 = 192.168.2.10` وبوّابته `192.168.2.1` (القناع `255.255.255.0`)؛ "
    + "`PC5 = 172.17.0.10` والقناع `255.255.0.0` وبوّابته `172.17.0.1`. لا تنسَ `no shutdown` في كل منفذ. "
    + "الشبكة المحميّة هي شبكة PC3. في R1 اكتب بالترتيب: (1) السطر الذي أكملته في السؤال، كما هو؛ "
    + "(2) سطرًا ثانيًا في القائمة نفسها، بنفس رقمها: `access-list` ثم رقم قائمتك ثم `permit any`؛ "
    + "(3) `interface g0/2` ثم `ip access-group` ثم رقم قائمتك ثم `out`، ثم `exit` — القائمة على المنفذ نحو الشبكة المحميّة، باتّجاه الخروج.",
  checks: [
    labReach("blocked", "PC1 من الشبكة `172.16.0.0/16` لا يصل إلى PC3", "pc1", "192.168.2.10", false),
    labReach("blocked4", "PC4 (`172.16.200.10`) من نفس الشبكة لا يصل إلى PC3 أيضًا", "pc4", "192.168.2.10", false),
    labReach("pc2pc3", "PC2 ما زال يصل إلى PC3 (`192.168.2.10`)", "pc2", "192.168.2.10"),
    labReach("pc5pc3", "PC5 (`172.17.0.10`) ما زال يصل إلى PC3: الشبكة `172.17.0.0/16` غير ممنوعة", "pc5", "192.168.2.10"),
    labReach("pc1pc2", "PC1 ما زال يصل إلى PC2 (القائمة تحمي شبكة PC3 فقط)", "pc1", "192.168.1.10"),
  ],
  hints: [
    "القائمة المعياريّة تفحص عنوان المصدر فقط، ولها مجال أرقام خاصّ بها، غير مجال القوائم الموسّعة. إذا رفض الراوتر السطر، فافحص الرقم الذي اخترته.",
    "بعد العنوان نكتب الـ wildcard، عكس القناع: `255.255.255.255` ناقص القناع، قسمًا قسمًا. قناع الشبكة `172.16.0.0/16` تجده في عنوان `R1 g0/0` في نصّ التمرين.",
    "إذا وصل PC1 أو PC4 إلى PC3: السطر لا يطابق كل الشبكة (wildcard ضيّق، أو قناع بدل wildcard). إذا لم يصل PC5: الـ wildcard واسع أكثر من اللازم. إذا لم يصل أحد إلى PC3: ينقص سطر `permit any`. جرّب `show access-lists`.",
  ],
  explanation: "السطر `access-list 1 deny 172.16.0.0 0.0.255.255` يمنع كل رزمة مصدرها في الشبكة `172.16.0.0/16`: الـ wildcard `0.0.255.255` يقول إنّ الخانتين الأوليين يجب أن تكونا 172.16، والأخيرتين كيفما كانتا. `permit any` بعده يسمح لكل ما عداها، لأنّ في آخر كل قائمة deny خفيًّا. القائمة على المنفذ نحو PC3 للخروج، لذلك ما زال PC1 يصل إلى غير شبكة PC3.",
  solution: { config: aclNet(), actions: aclActions(aclLines()) },
});

// ── negative proofs (src/learning/content/791381b/course791381b.test.ts judges each with the real judge): a near-miss network
// reaches every goal EXCEPT exactly `fails` — so each goal really tests what its label says.
export const PROOFS = [
  { of: DHCP, why: "the pool without its network command: no computer gets an address",
    network: { config: dhcpNet(), actions: dhcpActions(POOL.filter(l => !l.startsWith("network"))) }, fails: ["net", "d1", "gw", "dns", "d2"] },
  { of: DHCP, why: "the pool without default-router: the computers get an address but no gateway",
    network: { config: dhcpNet(), actions: dhcpActions(POOL.filter(l => !l.startsWith("default-router"))) }, fails: ["gw"] },
  { of: R4_STATIC, why: "the exam's trap: 192.168.102.0 sent to 192.168.250.34 (and 202 to 200.2) — the routes are there, the pings loop",
    network: { config: r4Net(), actions: r4Actions(["ip route 192.168.202.0 255.255.255.0 192.168.200.2", "ip route 192.168.102.0 255.255.255.0 192.168.250.34"]) }, fails: ["p102", "p202"] },
  { of: R4_STATIC, why: "the exam's lines typed right, but the two far networks placed the other way round (102 behind R3, 202 behind R2): both S routes are there, both pings loop",
    network: { config: r4Net(), actions: r4Actions(R4_ROUTES, ["202", "102"]) }, fails: ["p102", "p202"] },
  { of: R4_STATIC, why: "R4 without its route to 192.168.102.0",
    network: { config: r4Net(), actions: r4Actions(R4_ROUTES.slice(0, 1)) }, fails: ["r102", "p102"] },
  { of: OSPF200, why: "the mask instead of the wildcard: network 192.168.90.0 255.255.255.0 does not match R1 g0/0",
    network: { config: ospfNet(), actions: ospfActions(["network 192.168.90.0 255.255.255.0 area 0"]) }, fails: ["r2", "ping"] },
  { of: OSPF200, why: "R1 without the network command for 192.168.90.0",
    network: { config: ospfNet(), actions: ospfActions([]) }, fails: ["r2", "ping"] },
  { of: OSPF200, why: "the /16 wildcard 0.0.255.255: 192.168.91.0/24 joins OSPF too, R2 learns it and PC2 reaches PC3",
    network: { config: ospfNet(), actions: ospfActions(["network 192.168.90.0 0.0.255.255 area 0"]) }, fails: ["pc2pc91"] },
  { of: OSPF200, why: "the /22 wildcard 0.0.3.255 (192.168.88.0 – 192.168.91.255): 192.168.91.0/24 joins OSPF too",
    network: { config: ospfNet(), actions: ospfActions(["network 192.168.90.0 0.0.3.255 area 0"]) }, fails: ["pc2pc91"] },
  { of: OSPF200, why: "the /8 wildcard 0.255.255.255: every port of R1 joins OSPF",
    network: { config: ospfNet(), actions: ospfActions(["network 192.168.90.0 0.255.255.255 area 0"]) }, fails: ["pc2pc91"] },
  { of: OSPF200, why: "the wildcard 255.255.255.255 (any address): every port of R1 joins OSPF",
    network: { config: ospfNet(), actions: ospfActions(["network 192.168.90.0 255.255.255.255 area 0"]) }, fails: ["pc2pc91"] },
  { of: ACL_172, why: "the /24 wildcard 0.0.0.255: only 172.16.0.x is denied, PC1 (172.16.1.10) and PC4 (172.16.200.10) get through",
    network: { config: aclNet(), actions: aclActions(aclLines("172.16.0.0 0.0.0.255")) }, fails: ["blocked", "blocked4"] },
  { of: ACL_172, why: "the mask 255.255.0.0 instead of the wildcard: PC1 and PC4 are not matched and get through",
    network: { config: aclNet(), actions: aclActions(aclLines("172.16.0.0 255.255.0.0")) }, fails: ["blocked", "blocked4"] },
  { of: ACL_172, why: "the /8 wildcard 0.255.255.255: all of 172.x.x.x is denied, PC5 (172.17.0.10) loses PC3 too",
    network: { config: aclNet(), actions: aclActions(aclLines("172.16.0.0 0.255.255.255")) }, fails: ["pc5pc3"] },
  { of: ACL_172, why: "deny host 172.16.1.10: only PC1 is stopped, PC4 (172.16.200.10) of the same network gets through",
    network: { config: aclNet(), actions: aclActions(aclLines("host 172.16.1.10")) }, fails: ["blocked4"] },
  { of: ACL_172, why: "deny 172.16.1.0 0.0.0.255: only 172.16.1.x is stopped, PC4 (172.16.200.10) gets through",
    network: { config: aclNet(), actions: aclActions(aclLines("172.16.1.0 0.0.0.255")) }, fails: ["blocked4"] },
  { of: ACL_172, why: "no «permit any»: the implicit deny closes PC3's network to everyone",
    network: { config: aclNet(), actions: aclActions(aclLines(undefined, { permit: false })) }, fails: ["pc2pc3", "pc5pc3"] },
  { of: ACL_172, why: "an extended list number (101) for the standard line: the router refuses both lines, nothing is filtered",
    network: { config: aclNet(), actions: aclActions(aclLines(undefined, { n: 101 })) }, fails: ["blocked", "blocked4"] },
  { of: ACL_172, why: "the list on PC1's port, inbound: PC1 loses everything, not only PC3",
    network: { config: aclNet(), actions: aclActions(aclLines(undefined, { port: "g0/0", dir: "in" })) }, fails: ["pc1pc2"] },
];
