// BGB3 — «جرّب في المختبر» for the 2022 special-sitting exam (docs/enterprise-bagrut-exam-books.md §12): the networks of السؤال
// 26 + 27 and 28 (topology 2) and السؤال 30 (the company XYZ), rebuilt at the exam's own addresses. The router ports are the lab's
// (g0/0, g0/1) where the exam prints Fa0/0, Gig6/0 and Gig7/0; the intro says so.
import { BUILD, dev, cable, net, routerCli, ip, ENTER, iface, linkGoal, labReach, labRoute } from "../netbuild.mjs";

// ── topology 2 (السؤال 26–28) ────────────────────────────────────────────────────────────────────────────────────────────────
// R1 (g0/0 = Fa0/0, g0/1 = Gig6/0) — SW1 with PC1 (f0/3) and PC2 (f0/2); R2 (g0/1 = Gig7/0, g0/0 = Fa0/0) with PC3 directly on
// g0/0 (Switch-S2 and PC4 of the drawing are left out: PC3 stands for the network 192.168.1.0/24).
const topo2Net = () => net([dev("r1", "router", 0.35, 0.12), dev("r2", "router", 0.75, 0.3), dev("sw1", "switch", 0.2, 0.5),
  dev("pc1", "pc", 0.08, 0.88), dev("pc2", "pc", 0.32, 0.88), dev("pc3", "pc", 0.75, 0.88)],
[cable(1, "r1", "g0/1", "r2", "g0/1"), cable(2, "r1", "g0/0", "sw1", "f0/1"), cable(3, "sw1", "f0/3", "pc1", "eth0"), cable(4, "sw1", "f0/2", "pc2", "eth0"),
  cable(5, "r2", "g0/0", "pc3", "eth0")]);
const OSPF_R1 = ["router ospf 1", "network 172.16.0.0 0.0.255.255 area 0", "network 192.168.23.0 0.0.0.255 area 0", "exit"];
// R2 names its two ports by address (wildcard 0.0.0.0). The exercise of السؤال 28 names R1's ports by address as well
// (OSPF_R1_ADDR), so no intro prints the network lines of R1 that السؤال 27 asks for (review RF3; RF1 covered R2 only).
const OSPF_R1_ADDR = ["router ospf 1", "network 172.16.1.254 0.0.0.0 area 0", "network 192.168.23.1 0.0.0.0 area 0", "exit"];
const OSPF_R2 = ["router ospf 1", "network 192.168.1.254 0.0.0.0 area 0", "network 192.168.23.2 0.0.0.0 area 0", "exit"];
const R1_FA = ["172.16.1.254", "255.255.0.0"];
const R2_GIG = ["192.168.23.2", "255.255.255.0"];
const topo2Base = ({ r1Fa = R1_FA, r2Gig = R2_GIG, r1Ospf = OSPF_R1, r1Acl = [], r2Acl = [] } = {}) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", r1Fa[0], r1Fa[1]), ...iface("g0/1", "192.168.23.1", "255.255.255.0"), ...r1Ospf, ...r1Acl, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "192.168.1.254", "255.255.255.0"), ...iface("g0/1", r2Gig[0], r2Gig[1]), ...OSPF_R2, ...r2Acl, "end"]),
  ip("pc1", "172.16.1.1", "172.16.1.254", "255.255.0.0"), ip("pc2", "172.16.1.2", "172.16.1.254", "255.255.0.0"), ip("pc3", "192.168.1.2", "192.168.1.254"),
];
const TOPO2_BUILD = "ابنِ راوترين ومفتاحًا وثلاثة حواسيب: أضف R1 أوّلًا ثم R2، ثم المفتاح SW1، ثم PC1 ثم PC2 ثم PC3. "
  + "صِل `R1 g0/0` بالمنفذ `f0/1` في SW1، وPC1 بالمنفذ `f0/3` في SW1، وPC2 بالمنفذ `f0/2` في SW1، و`R1 g0/1` بـ `R2 g0/1` (هذا الرابط هو الشبكة `192.168.23.0/24` من الرسم)، و`R2 g0/0` بـ PC3. "
  + "(في الامتحان أسماء المنافذ `Fa0/0` و`Gig6/0` و`Gig7/0`؛ في المختبر `R1 g0/0` مكان `Fa0/0`، و`R1 g0/1` مكان `Gig6/0`، و`R2 g0/1` مكان `Gig7/0`، و`R2 g0/0` مكان `Fa0/0`. "
  + "المفتاح Switch-S2 والحاسوب PC4 من الرسم لا نبنيهما: PC3 وحده يمثّل الشبكة `192.168.1.0/24`.) "
  + "كل قناع هنا قناع الشبكة كما في الرسم (`/16` أو `/24`)، مكتوبًا بالشكل العشري المنقّط (المختبر لا يقبل الشكل `/16`). "
  + "الحواسيب: `PC1 = 172.16.1.1` و`PC2 = 172.16.1.2` في الشبكة `/16` وبوّابتهما `172.16.1.254`؛ `PC3 = 192.168.1.2` في الشبكة `192.168.1.0/24` وبوّابته `192.168.1.254`. ";

// ── 26 + 27 — the port addresses of both routers, then OSPF in R1 ─────────────────────────────────────────────────────────────
// R2's OSPF is given (the exam says the admin already configured it); the student types the two addresses of السؤال 26 and R1's
// OSPF of السؤال 27. A «C» route proves each port's network and mask (not the address inside it), a ping to R2's own 192.168.23.2
// proves R2's address, an «O» route proves each OSPF network line, and a ping to PC3 proves it all (and R1's address: PC1's gateway).
export const ADDR_OSPF = BUILD({
  lab: true, kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: عناوين منافذ الراوترين وOSPF في R1",
  description: "ابنِ الطوبولوجيا رقم 2، واكتب العنوانين من السؤال 26 وأوامر OSPF في R1 من السؤال 27، ثم اضغط «تحقّق من شبكتي».",
  intro: TOPO2_BUILD
    + "في R1: `R1 g0/1 = 192.168.23.1` (الشبكة `192.168.23.0/24`). في R2: `R2 g0/0 = 192.168.1.254` (الشبكة `192.168.1.0/24`)، ثم OSPF في R2 (عرّفه المدير): الأمر نفسه الذي تكتبه في R1 (جوابك عن الفراغ (1) في السؤال 27)، ثم `network 192.168.1.254 0.0.0.0 area 0` ثم `network 192.168.23.2 0.0.0.0 area 0` (هنا يضمّ كل سطر منفذًا واحدًا بعنوانه، فالـ wildcard هو `0.0.0.0`). "
    + "لا تنسَ `no shutdown` في كل منفذ. "
    + "المطلوب منك: (1) عنوان المنفذ `g0/0` في R1 وقناعه (جواب الفراغين الأوّل والثاني في السؤال 26)؛ (2) عنوان المنفذ `g0/1` في R2 وقناعه (جواب الفراغين الثالث والرابع في السؤال 26)؛ (3) في R1: الأوامر الثلاثة التي أكملتها في السؤال 27.",
  checks: [
    linkGoal("link", "R1 وR2 موصولان (الشبكة `192.168.23.0/24`)", "r1", "r2"),
    labRoute("c1", "R1: شبكة PC1 وPC2 موصولة مباشرة (الحرف C) — الشبكة والقناع في `g0/0` صحيحان", "r1", "172.16.0.0/16", "C"),
    labRoute("c2", "R2: الشبكة `192.168.23.0/24` موصولة مباشرة (الحرف C) — الشبكة والقناع في `g0/1` صحيحان", "r2", "192.168.23.0/24", "C"),
    labReach("r2addr", "PC1 يصل إلى R2 على عنوانه `192.168.23.2` — عنوان `g0/1` في R2 صحيح", "pc1", "192.168.23.2"),
    labRoute("o2", "R2 تعلّم شبكة PC1 وPC2 بـ OSPF (الحرف O)", "r2", "172.16.0.0/16", "O"),
    labRoute("o1", "R1 تعلّم شبكة PC3 `192.168.1.0/24` بـ OSPF (الحرف O)", "r1", "192.168.1.0/24", "O"),
    labReach("ping", "PC1 يصل إلى PC3 (`192.168.1.2`)", "pc1", "192.168.1.2"),
  ],
  hints: [
    "العنوان مكتوب في الرسم بجانب المنفذ، وطول البادئة (مثل `/16` أو `/24`) يعطي القناع: كل 8 بتّات من البادئة تعطي خانة قيمتها 255. الأوامر: `interface` ثم اسم المنفذ، ثم `ip address` بالعنوان والقناع، ثم `no shutdown`.",
    "جرّب `show ip route`: الحرف C يعني شبكة موصولة مباشرة. ومن PC1 جرّب `ping 192.168.23.2`: هكذا تعرف أنّ العنوان نفسه صحيح.",
    "الـ wildcard عكس القناع: اطرح كل خانة في القناع من 255.",
    "في R1: بعد `router` اسم البروتوكول ورقم العملية، ثم سطر network لكل شبكة موصولة به: عنوان الشبكة (لا عنوان المنفذ)، ثم الـ wildcard، ثم `area 0`.",
  ],
  explanation: "عنوان المنفذ وقناعه يحدّدان الشبكة الموصولة بالراوتر (السطر C في جدول التوجيه). بعدها كل أمر network في OSPF يشغّل OSPF على المنافذ التي في تلك الشبكة ويعلن عنها: السطر الأول يعلن شبكة PC1 وPC2، والثاني يشغّل OSPF على الرابط إلى R2، فيتبادل الراوتران المسارات ويظهر الحرف O. "
    + "انتبه: المختبر يقبل أيضًا wildcard أضيق ما دام يضمّ عنوان المنفذ (مثل `172.16.1.0 0.0.0.255`)، ولا يميّز المناطق (area)؛ جواب السؤال هو `0.0.255.255` و`area 0`.",
  solution: { config: topo2Net(), actions: topo2Base() },
});

// ── 28 — standard ACL 5 in R2, on Fa0/0 (g0/0) out ────────────────────────────────────────────────────────────────────────────
// The network of 26–27 with OSPF already running (given). The answer is option د with the list's own number on the interface
// (`ip access-group 5 out`; the exam printed 14 — the page's note says it is a misprint).
const aclBase = o => topo2Base({ r1Ospf: OSPF_R1_ADDR, ...o });
const ACL5 = ["access-list 5 deny 172.16.1.2 0.0.0.0", "access-list 5 permit any", "interface g0/0", "ip access-group 5 out", "exit"];
export const ACL_R2 = BUILD({
  lab: true, kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: قائمة ACL معيارية في R2",
  description: "ابنِ الطوبولوجيا رقم 2 مع OSPF، واكتب في R2 قائمة الوصول المعيارية التي تمنع PC2 من دخول الشبكة المحلّيّة على `Fa0/0`، ثم اضغط «تحقّق من شبكتي».",
  intro: TOPO2_BUILD
    + "العناوين في الراوترين: `R1 g0/0 = 172.16.1.254`، `R1 g0/1 = 192.168.23.1`، `R2 g0/1 = 192.168.23.2`، `R2 g0/0 = 192.168.1.254`، كل واحد بقناع شبكته (كما أكملته في السؤال 26)، و`no shutdown` في كل منفذ. "
    + "OSPF في R1: أمر `router` الذي في جوابك عن الفراغ (1) في السؤال 27، ثم `network 172.16.1.254 0.0.0.0 area 0` ثم `network 192.168.23.1 0.0.0.0 area 0`. "
    + "OSPF في R2: الأمر نفسه، ثم `network 192.168.1.254 0.0.0.0 area 0` ثم `network 192.168.23.2 0.0.0.0 area 0` (في الراوترين يضمّ كل سطر منفذًا واحدًا بعنوانه). "
    + "المطلوب منك (جواب السؤال 28): في R2 قائمة وصول معيارية (رقمها من اختيارك) تمنع PC2 (`172.16.1.2`) وتسمح بالباقين، على المنفذ `g0/0` (مكان `Fa0/0`) للخارج (out).",
  checks: [
    linkGoal("link", "R1 وR2 موصولان (الشبكة `192.168.23.0/24`)", "r1", "r2"),
    labReach("blocked", "PC2 لا يصل إلى PC3 في الشبكة المحلّيّة لـ R2 (ممنوع بالقائمة)", "pc2", "192.168.1.2", false),
    labReach("pc1", "PC1 ما زال يصل إلى PC3 (`192.168.1.2`)", "pc1", "192.168.1.2"),
    labReach("pc2r2", "PC2 ما زال يصل إلى R2 نفسه (`192.168.1.254`)", "pc2", "192.168.1.254"),
  ],
  hints: [
    "القائمة المعيارية رقمها بين 1 و99، وتفحص عنوان المصدر فقط. الـ wildcard من أصفار يعني عنوانًا واحدًا بالضبط: أيّ عنوان يجب أن تمنع؟",
    "والترتيب مهمّ: الراوتر يتوقّف عند أوّل سطر يطابق، وفي آخر كل قائمة deny خفيّ يمنع كل ما لم يُسمح به.",
    "اربط القائمة بالمنفذ نحو الشبكة المحلّيّة باتّجاه الخروج، وانتبه أن يكون الرقم في `ip access-group` رقم القائمة التي كتبتها. جرّب `show access-lists`.",
    "إذا لم يصل PC1 إلى PC3: افحص OSPF في الراوترين (`show ip route` يعرض الحرف O): `router ospf 1` (أو رقم عملية آخر) ثم أسطر network كما في المقدّمة، والقناع في كل منفذ قناع شبكته (`/16` = `255.255.0.0`، `/24` = `255.255.255.0`).",
  ],
  explanation: "القائمة المعيارية تفحص المصدر فقط، لذلك نضعها قريبًا من الهدف: على منفذ R2 نحو الشبكة المحلّيّة، باتّجاه الخروج. هي تمنع ما مصدره PC2 من الخروج إلى تلك الشبكة وتسمح بكل ما عداه، لذلك ما زال PC1 يصل إلى PC3، وما زال PC2 يصل إلى R2 نفسه (قائمة الخروج لا تفحص رزمة ذاهبة إلى الراوتر نفسه). انتبه: المختبر لا يطبّق قائمة الدخول (in) على رزمة ذاهبة إلى عنوان المنفذ الذي دخلت منه، أمّا الراوتر الحقيقي فيطبّقها عليها أيضًا؛ جواب السؤال هو `g0/0` للخروج (out). وإذا ربطنا بالمنفذ رقم قائمة غير موجودة (مثل 14)، فلا شيء يُمنع.",
  solution: { config: topo2Net(), actions: aclBase({ r2Acl: ACL5 }) },
});

// ── 30 — a static route in ISP to the company XYZ ─────────────────────────────────────────────────────────────────────────────
// The builder names routers by creation order: R1 stands for ISP, R2 for RtrA. The serial ports are the exam's own (ISP s0/0/1,
// RtrA s0/0/0); the exam prints no address for the serial link, so it gets 10.0.0.0/30 here. «The World» is a computer PC1 on
// ISP's g0/0 (8.8.8.0/24), and the company's three servers serve WEB pages (HTTP). RtrA's default route toward ISP is given.
const xyzNet = () => net([dev("r1", "router", 0.15, 0.15), dev("r2", "router", 0.45, 0.4), dev("sw1", "switch", 0.72, 0.4), dev("pc1", "pc", 0.15, 0.85),
  dev("srv1", "server", 0.55, 0.88), dev("srv2", "server", 0.72, 0.88), dev("srv3", "server", 0.89, 0.88)],
[cable(1, "r1", "s0/0/1", "r2", "s0/0/0"), cable(2, "r1", "g0/0", "pc1", "eth0"), cable(3, "r2", "g0/0", "sw1", "f0/1"),
  cable(4, "sw1", "f0/2", "srv1", "eth0"), cable(5, "sw1", "f0/3", "srv2", "eth0"), cable(6, "sw1", "f0/4", "srv3", "eth0")]);
const XYZ_MASK = "255.255.255.248";
const xyzBase = ispRoutes => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "8.8.8.1", "255.255.255.0"), ...iface("s0/0/1", "10.0.0.1", "255.255.255.252", ["clock rate 64000"]), ...ispRoutes, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "192.135.250.6", XYZ_MASK), ...iface("s0/0/0", "10.0.0.2", "255.255.255.252"), "ip route 0.0.0.0 0.0.0.0 s0/0/0", "end"]),
  ip("pc1", "8.8.8.8", "8.8.8.1"),
  ...["1", "2", "3"].flatMap(n => [ip("srv" + n, "192.135.250." + n, "192.135.250.6", XYZ_MASK),
    { type: "server.setHttp", deviceId: "srv" + n, enabled: true, title: "XYZ", body: "XYZ Company" }]),
];
const ISP_ROUTE = ["ip route 192.135.250.0 255.255.255.248 s0/0/1"];
export const XYZ_ROUTE = BUILD({
  lab: true, kinds: ["router", "switch", "pc", "server"],
  title: "جرّب في المختبر: توجيه ثابت من ISP إلى الشركة XYZ",
  description: "ابنِ شبكة السؤال 30، واكتب في الراوتر ISP أمر التوجيه الثابت إلى شبكة الشركة XYZ، ثم اضغط «تحقّق من شبكتي».",
  intro: "ابنِ راوترين ومفتاحًا وحاسوبًا وثلاثة خوادم: أضف أوّلًا الراوتر R1 (هو ISP في الرسم)، ثم الراوتر R2 (هو RtrA)، ثم المفتاح SW1 (هو Sw-1)، ثم الحاسوب PC1 (هو «العالم» The World)، ثم الخوادم SRV1 ثم SRV2 ثم SRV3. "
    + "صِل R1 بـ R2 بكابل تسلسلي من `s0/0/1` في R1 إلى `s0/0/0` في R2 (كما في الرسم)، و`R1 g0/0` بـ PC1، و`R2 g0/0` (مكان `Fa0/0`) بالمنفذ `f0/1` في SW1، والخوادم بالمنافذ `f0/2` و`f0/3` و`f0/4` في SW1. "
    + "العناوين: `R2 g0/0 = 192.135.250.6/29` (كما في الرسم)؛ `SRV1 = 192.135.250.1` و`SRV2 = 192.135.250.2` و`SRV3 = 192.135.250.3` بنفس القناع وبوّابتها `192.135.250.6`. القناع هو الذي حسبته في البند (2)، واكتبه في المختبر بالشكل العشري المنقّط (المختبر لا يقبل `/29`)؛ وشغّل HTTP في كل خادم (خادم صفحات WEB). "
    + "الخطّ التسلسلي ليس له عنوان في الرسم، فنعطيه هنا: `R1 s0/0/1 = 10.0.0.1` ومعه `clock rate 64000`، و`R2 s0/0/0 = 10.0.0.2`، بالقناع `255.255.255.252`. "
    + "«العالم»: `R1 g0/0 = 8.8.8.1` بالقناع `255.255.255.0`، و`PC1 = 8.8.8.8` وبوّابته `8.8.8.1`. لا تنسَ `no shutdown` في كل منفذ. "
    + "في R2 (الشركة) طريق افتراضي نحو ISP: `ip route 0.0.0.0 0.0.0.0 s0/0/0`. "
    + "المطلوب منك (جواب السؤال 30): في R1 (هو ISP) أمر التوجيه الثابت إلى شبكة الشركة XYZ عبر المنفذ `s0/0/1`.",
  checks: [
    linkGoal("wan", "R1 (هو ISP) وR2 (هو RtrA) موصولان بالخطّ التسلسلي", "r1", "r2"),
    labRoute("route", "R1 (هو ISP) يعرف شبكة الشركة كلّها (`/29`) بتوجيه ثابت (S)", "r1", "192.135.250.0/29", "S"),
    { ...labReach("web", "PC1 («العالم») يفتح صفحة WEB في الخادم `192.135.250.1` (HTTP)", "pc1", "192.135.250.1"), proto: "http" },
    labReach("ping", "PC1 («العالم») يصل إلى الخادم `192.135.250.3`", "pc1", "192.135.250.3"),
  ],
  hints: [
    "`/29` تترك 3 بتّات للحواسيب: 8 عناوين في كل شبكة (0–7، 8–15، …). في أيّ مجموعة تقع الخوادم و`192.135.250.6`؟ أوّل عنوان فيها هو عنوان الشبكة.",
    "قناع `/29`: ثلاث خانات 255، والخانة الأخيرة مجموع البتّات الخمس الأولى: `128 + 64 + 32 + 16 + 8`.",
    "في R1: `ip route` ثم الشبكة، ثم قناعها، ثم المنفذ الذي تخرج منه الرزم نحو الشركة (`s0/0/1`). جرّب `show ip route`.",
  ],
  explanation: "الراوتر ISP لا يعرف وحده أين شبكة الشركة XYZ. التوجيه الثابت يقول له: كل رزمة إلى `192.135.250.0/29` أرسلها من المنفذ `s0/0/1` نحو RtrA. عندها تصل طلبات «العالم» إلى الخوادم، والردود تعود عبر الطريق الافتراضي في RtrA.",
  solution: { config: xyzNet(), actions: xyzBase(ISP_ROUTE) },
});

// ── negative proofs (src/learning/content/791381b/course791381b.test.ts judges each with the real judge): a near-miss network
// reaches every goal EXCEPT exactly `fails` — so each goal really tests what its label says.
export const PROOFS = [
  { of: ADDR_OSPF, why: "R1 g0/0 with the mask 255.255.255.0 (/24 instead of /16): R1's connected network and R2's OSPF route are 172.16.1.0/24",
    network: { config: topo2Net(), actions: topo2Base({ r1Fa: ["172.16.1.254", "255.255.255.0"] }) }, fails: ["c1", "o2"] },
  { of: ADDR_OSPF, why: "R2 g0/1 with the mask 255.255.0.0: R2's connected network is 192.168.0.0/16, and the mask mismatch keeps R1 and R2 from becoming OSPF neighbours",
    network: { config: topo2Net(), actions: topo2Base({ r2Gig: ["192.168.23.2", "255.255.0.0"] }) }, fails: ["c2", "r2addr", "o1", "o2", "ping"] },
  { of: ADDR_OSPF, why: "R2 g0/1 = 192.168.23.3 (a wrong address in the right network): the C route is right, but 192.168.23.2 answers nobody (and R2's given OSPF line, by that address, matches no port)",
    network: { config: topo2Net(), actions: topo2Base({ r2Gig: ["192.168.23.3", "255.255.255.0"] }) }, fails: ["r2addr", "o2", "o1", "ping"] },
  { of: ADDR_OSPF, why: "R2 g0/1 = 192.168.23.1 (R1's own address copied): the C route is right, but 192.168.23.2 answers nobody (and R2's given OSPF line, by that address, matches no port)",
    network: { config: topo2Net(), actions: topo2Base({ r2Gig: ["192.168.23.1", "255.255.255.0"] }) }, fails: ["r2addr", "o2", "o1", "ping"] },
  { of: ADDR_OSPF, why: "R1 without the network line of the link 192.168.23.0: no adjacency, nothing learned (R2 has no way back to PC1 either)",
    network: { config: topo2Net(), actions: topo2Base({ r1Ospf: OSPF_R1.filter(l => !l.includes("192.168.23.0")) }) }, fails: ["r2addr", "o1", "o2", "ping"] },
  { of: ACL_R2, why: "option D exactly as printed: list 5 but «ip access-group 14 out» — a list that does not exist filters nothing",
    network: { config: topo2Net(), actions: aclBase({ r2Acl: ACL5.map(l => l.replace("access-group 5", "access-group 14")) }) }, fails: ["blocked"] },
  { of: ACL_R2, why: "option B: «permit any» before the deny, so the deny is never reached",
    network: { config: topo2Net(), actions: aclBase({ r2Acl: [ACL5[1], ACL5[0], ...ACL5.slice(2)] }) }, fails: ["blocked"] },
  { of: ACL_R2, why: "option C: deny 172.16.0.0 0.0.0.0 matches only that one address, not PC2",
    network: { config: topo2Net(), actions: aclBase({ r2Acl: ACL5.map(l => l.replace("172.16.1.2", "172.16.0.0")) }) }, fails: ["blocked"] },
  { of: ACL_R2, why: "no «permit any»: the implicit deny closes R2's LAN to PC1 as well",
    network: { config: topo2Net(), actions: aclBase({ r2Acl: ACL5.filter(l => !l.includes("permit")) }) }, fails: ["pc1"] },
  // pc2r2 aims at R2 g0/0 (192.168.1.254), not at the port the packet enters by: the lab skips an inbound list only for a packet
  // addressed to the receiving port's own address (an engine limitation; the explanation says so), so a list on R2 g0/1 in is caught.
  { of: ACL_R2, why: "the same list in R1 on its link port g0/1 out (near the source): PC2 loses R2 itself too",
    network: { config: topo2Net(), actions: aclBase({ r1Acl: ACL5.map(l => l.replace("interface g0/0", "interface g0/1")) }) }, fails: ["pc2r2"] },
  { of: ACL_R2, why: "the same list in R2 on its link port g0/1 in: PC2 loses R2's LAN port 192.168.1.254 too",
    network: { config: topo2Net(), actions: aclBase({ r2Acl: ACL5.map(l => l.replace("interface g0/0", "interface g0/1").replace(" out", " in")) }) }, fails: ["pc2r2"] },
  { of: XYZ_ROUTE, why: "no static route in ISP: the company's network is unknown",
    network: { config: xyzNet(), actions: xyzBase([]) }, fails: ["route", "web", "ping"] },
  { of: XYZ_ROUTE, why: "the mask 255.255.255.0 instead of /29: the servers answer, but the route is 192.135.250.0/24",
    network: { config: xyzNet(), actions: xyzBase(["ip route 192.135.250.0 255.255.255.0 s0/0/1"]) }, fails: ["route"] },
];
