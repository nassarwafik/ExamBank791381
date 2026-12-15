// BGB-P1 — «جرّب في المختبر» for the second PRACTICE exam (docs/enterprise-bagrut-exam-books.md §15): static routing between two
// routers. The page's question (built on بجروت صيف موعد خاص 2022، السؤال 17 — what static routing is good for) asks when a static route
// is the right choice; here the student writes the two static routes of a small network that never changes, and SEES them work: the
// letter S in both routing tables, and a ping that crosses both routers. Its addresses are not those of the exam's written answer
// (السؤال 18), so the task never prints an answer of the exam.
import { BUILD, dev, cable, net, routerCli, ip, ENTER, iface, linkGoal, labReach, labRoute, reachGoal, check } from "../netbuild.mjs";

const staticNet = () => net([dev("r1", "router", 0.3, 0.2), dev("r2", "router", 0.7, 0.2), dev("pc1", "pc", 0.3, 0.85), dev("pc2", "pc", 0.7, 0.85)],
  [cable(1, "r1", "s0/0/0", "r2", "s0/0/0"), cable(2, "r1", "g0/0", "pc1", "eth0"), cable(3, "r2", "g0/0", "pc2", "eth0")]);
const staticBase = (r1Routes, r2Routes) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "172.16.1.1", "255.255.255.0"), ...iface("s0/0/0", "10.10.10.1", "255.255.255.252", ["clock rate 64000"]), ...r1Routes, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "172.16.2.1", "255.255.255.0"), ...iface("s0/0/0", "10.10.10.2", "255.255.255.252"), ...r2Routes, "end"]),
  ip("pc1", "172.16.1.10", "172.16.1.1"), ip("pc2", "172.16.2.10", "172.16.2.1"),
];
const R1_ROUTE = ["ip route 172.16.2.0 255.255.255.0 10.10.10.2"];
const R2_ROUTE = ["ip route 172.16.1.0 255.255.255.0 10.10.10.1"];

export const STATIC_TWO_ROUTERS = BUILD({
  lab: true, kinds: ["router", "pc"],
  title: "جرّب في المختبر: توجيه ثابت بين راوترين",
  description: "ابنِ راوترين وحاسوبين، واكتب في كل راوتر مسارًا ثابتًا إلى شبكة الراوتر الآخر، ثم اضغط «تحقّق من شبكتي».",
  intro: "ابنِ راوترين وحاسوبين: أضف R1 أوّلًا ثم R2، ثم PC1 ثم PC2. صِل الراوترين بكابل تسلسلي من `s0/0/0` إلى `s0/0/0`، و`R1 g0/0` بـ PC1، و`R2 g0/0` بـ PC2. "
    + "العناوين: `R1 g0/0 = 172.16.1.1` و`R2 g0/0 = 172.16.2.1` بالقناع `255.255.255.0`؛ على الخطّ التسلسلي `R1 s0/0/0 = 10.10.10.1` ومعه `clock rate 64000`، و`R2 s0/0/0 = 10.10.10.2`، بالقناع `255.255.255.252`. "
    + "`PC1 = 172.16.1.10` وبوّابته `172.16.1.1`، و`PC2 = 172.16.2.10` وبوّابته `172.16.2.1` (القناع `255.255.255.0`). لا تنسَ `no shutdown` في كل منفذ. "
    + "المطلوب: في R1 مسار ثابت إلى شبكة PC2، وفي R2 مسار ثابت إلى شبكة PC1 — كل واحد منهما عن طريق الراوتر الآخر على الخطّ التسلسلي. لا تستعمل مسارًا افتراضيًّا.",
  checks: [
    linkGoal("wan", "R1 وR2 موصولان بالخطّ التسلسلي", "r1", "r2"),
    labRoute("r1", "R1 يعرف شبكة PC2 `172.16.2.0/24` بمسار ثابت (S) عن طريق R2", "r1", "172.16.2.0/24", "S", "10.10.10.2"),
    labRoute("r2", "R2 يعرف شبكة PC1 `172.16.1.0/24` بمسار ثابت (S) عن طريق R1", "r2", "172.16.1.0/24", "S", "10.10.10.1"),
    labReach("ping", "PC1 يصل إلى PC2 (`172.16.2.10`)", "pc1", "172.16.2.10"),
  ],
  hints: [
    "مسار ثابت: `ip route` ثم عنوان الشبكة البعيدة (لا عنوان حاسوب فيها) وقناعها، ثم عنوان الجار الذي تمرّ عبره على الخطّ بينهما.",
    "في R1: `ip route 172.16.2.0 255.255.255.0 10.10.10.2`. في R2: `ip route 172.16.1.0 255.255.255.0 10.10.10.1`.",
    "إذا وصل الطلب ولم يعد الجواب، فالمسار في الاتّجاه المعاكس ناقص: كل راوتر يحتاج مسارًا إلى الشبكة البعيدة عنه. جرّب `show ip route` في الراوترين.",
  ],
  explanation: "الراوتر يعرف وحده الشبكات الموصولة بمنافذه مباشرة (الحرف C). الشبكة البعيدة يتعلّمها من مسار ثابت يكتبه المدير (الحرف S) أو من بروتوكول توجيه. "
    + "R1 يحتاج مسارًا إلى `172.16.2.0/24` عن طريق `10.10.10.2`، وR2 يحتاج مسارًا إلى `172.16.1.0/24` عن طريق `10.10.10.1`: ping يحتاج الطريقين، الذهاب والعودة. "
    + "في شبكة صغيرة لا تتغيّر يكفي التوجيه الثابت: لا رسائل توجيه على الخطوط، ولا حسابات في الراوتر. لكنّه لا يجد طريقًا بديلًا وحده عند عطل، ويجب تعديله يدويًّا عند كل تغيير.",
  solution: { config: staticNet(), actions: staticBase(R1_ROUTE, R2_ROUTE) },
});

// ── السؤال 15 — a PC's own settings (address, mask, gateway) ─────────────────────────────────────────────────────────────
// The page's question (بجروت 2023، السؤال 13) asks for PC3's settings in the exam's drawing; here the student sets them for PC2 in a
// network of its own (other addresses, so the task never prints the exam's answer) and SEES why each one matters: with a wrong mask or
// no gateway, the ping to the other network fails.
const hostNet = () => net([dev("r1", "router", 0.5, 0.2), dev("pc1", "pc", 0.2, 0.8), dev("pc2", "pc", 0.8, 0.8)],
  [cable(1, "r1", "g0/0", "pc1", "eth0"), cable(2, "r1", "g0/1", "pc2", "eth0")]);
const hostBase = pc2 => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.50.1", "255.255.255.0"), ...iface("g0/1", "192.168.60.1", "255.255.255.0"), "end"]),
  ip("pc1", "192.168.50.10", "192.168.50.1"), ...pc2,
];
const PC2_OK = [ip("pc2", "192.168.60.20", "192.168.60.1")];
export const PC_SETTINGS = BUILD({
  kinds: ["router", "pc"],
  title: "جرّب في المختبر: إعدادات حاسوب في شبكة خلف راوتر",
  description: "ابنِ راوترًا وحاسوبين، وأعطِ PC2 عنوانه وقناعه وبوّابته، ثم اضغط «تحقّق من شبكتي»: هل يصل إلى الحاسوب في الشبكة الأخرى؟",
  intro: "ابنِ راوترًا وحاسوبين: أضف R1 أوّلًا، ثم PC1 ثم PC2. صِل `R1 g0/0` بـ PC1، و`R1 g0/1` بـ PC2. "
    + "في R1: `R1 g0/0 = 192.168.50.1` و`R1 g0/1 = 192.168.60.1`، بالقناع `255.255.255.0`، ولا تنسَ `no shutdown` في المنفذين. "
    + "`PC1 = 192.168.50.10` بالقناع `255.255.255.0` وبوّابته `192.168.50.1`. "
    + "المطلوب: أعطِ PC2 العنوان `192.168.60.20` في شبكة `R1 g0/1` (الشبكة `192.168.60.0/24`)، والقناع والبوّابة الافتراضيّة الملائمين لهذه الشبكة.",
  checks: [
    check("addr", "عنوان PC2 هو `192.168.60.20`", "host.address", { deviceId: "pc2", adapter: "eth0", value: "192.168.60.20" }),
    check("mask", "قناع PC2 ملائم للشبكة `192.168.60.0/24`", "host.mask", { deviceId: "pc2", adapter: "eth0", value: "255.255.255.0" }),
    check("gw", "بوّابة PC2 هي منفذ الراوتر في شبكته", "host.gateway", { deviceId: "pc2", adapter: "eth0", value: "192.168.60.1" }),
    reachGoal("ping", "PC2 يصل إلى PC1 (`192.168.50.10`) في الشبكة الأخرى", "pc2", "pc1"),
  ],
  hints: [
    "القناع يقول للحاسوب أيّ العناوين في شبكته: `/24` معناه أنّ الخانات الثلاث الأولى هي الشبكة.",
    "البوّابة الافتراضيّة هي عنوان منفذ الراوتر الموصول بشبكة الحاسوب نفسها، لا منفذ في شبكة أخرى.",
    "إذا لم يصل ping: تحقّق أنّ القناع ليس أوسع من الشبكة (مثل `255.255.0.0`)، وأنّ البوّابة مكتوبة.",
  ],
  explanation: "الحاسوب يقارن عنوان الهدف بشبكته حسب القناع. إذا كان الهدف في شبكة أخرى، يرسل الرزمة إلى البوّابة الافتراضيّة، وهي منفذ الراوتر في شبكته (`192.168.60.1`). "
    + "بقناع أوسع، مثل `255.255.0.0`، يظنّ PC2 أنّ PC1 في شبكته فيبحث عنه بـ ARP مباشرة ولا يجده؛ وبلا بوّابة لا يعرف إلى أين يرسل رزمة إلى شبكة أخرى.",
  solution: { config: hostNet(), actions: hostBase(PC2_OK) },
});

// ── السؤال 19 — OSPF between two routers ─────────────────────────────────────────────────────────────────────────────────
// The page's question completes a paragraph about OSPF and RIP; here the student runs OSPF on both routers and SEES the letter O in
// both routing tables. The near misses are the classic mistakes: a mask for the wildcard, and the link in two different areas.
const ospfNet = () => net([dev("r1", "router", 0.3, 0.2), dev("r2", "router", 0.7, 0.2), dev("pc1", "pc", 0.3, 0.85), dev("pc2", "pc", 0.7, 0.85)],
  [cable(1, "r1", "g0/1", "r2", "g0/1"), cable(2, "r1", "g0/0", "pc1", "eth0"), cable(3, "r2", "g0/0", "pc2", "eth0")]);
const ospfBase = (r1Ospf, r2Ospf) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.11.1", "255.255.255.0"), ...iface("g0/1", "10.0.12.1", "255.255.255.252"), "router ospf 1", ...r1Ospf, "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "192.168.22.1", "255.255.255.0"), ...iface("g0/1", "10.0.12.2", "255.255.255.252"), "router ospf 1", ...r2Ospf, "end"]),
  ip("pc1", "192.168.11.10", "192.168.11.1"), ip("pc2", "192.168.22.10", "192.168.22.1"),
];
const R1_OSPF = ["network 192.168.11.0 0.0.0.255 area 0", "network 10.0.12.0 0.0.0.3 area 0"];
const R2_OSPF = ["network 192.168.22.0 0.0.0.255 area 0", "network 10.0.12.0 0.0.0.3 area 0"];
export const OSPF_TWO_ROUTERS = BUILD({
  lab: true, kinds: ["router", "pc"],
  title: "جرّب في المختبر: OSPF بين راوترين",
  description: "ابنِ راوترين وحاسوبين، وشغّل OSPF في الراوترين، ثم اضغط «تحقّق من شبكتي»: هل تعلّم كل راوتر شبكة الآخر؟",
  intro: "ابنِ راوترين وحاسوبين: أضف R1 أوّلًا ثم R2، ثم PC1 ثم PC2. صِل `R1 g0/1` بـ `R2 g0/1`، و`R1 g0/0` بـ PC1، و`R2 g0/0` بـ PC2. "
    + "العناوين: `R1 g0/0 = 192.168.11.1` و`R2 g0/0 = 192.168.22.1` بالقناع `255.255.255.0`؛ على الرابط بين الراوترين `R1 g0/1 = 10.0.12.1` و`R2 g0/1 = 10.0.12.2` بالقناع `255.255.255.252`. "
    + "`PC1 = 192.168.11.10` وبوّابته `192.168.11.1`، و`PC2 = 192.168.22.10` وبوّابته `192.168.22.1` (القناع `255.255.255.0`). لا تنسَ `no shutdown` في كل منفذ. "
    + "المطلوب: في كل راوتر `router ospf 1`، ثم أمر network لكل شبكة موصولة به — شبكة الحاسوب والرابط بين الراوترين — كلّها في المنطقة 0. لا تكتب مسارًا ثابتًا.",
  checks: [
    linkGoal("link", "R1 وR2 موصولان (الشبكة `10.0.12.0/30`)", "r1", "r2"),
    labRoute("r1", "R1 تعلّم شبكة PC2 `192.168.22.0/24` بـ OSPF (الحرف O)", "r1", "192.168.22.0/24", "O"),
    labRoute("r2", "R2 تعلّم شبكة PC1 `192.168.11.0/24` بـ OSPF (الحرف O)", "r2", "192.168.11.0/24", "O"),
    labReach("ping", "PC1 يصل إلى PC2 (`192.168.22.10`)", "pc1", "192.168.22.10"),
  ],
  hints: [
    "بعد عنوان الشبكة في أمر network يأتي الـ wildcard: اطرح كل خانة في القناع من 255. للقناع `255.255.255.252` الـ wildcard هو `0.0.0.3`.",
    "الراوتران يصبحان جارين فقط إذا كان الرابط بينهما في المنطقة نفسها عند الاثنين.",
    "جرّب `show ip route` في كل راوتر: شبكة الراوتر الآخر يجب أن تظهر بالحرف O. إن لم تظهر، فتّش عن سطر network للرابط بين الراوترين.",
  ],
  explanation: "كل أمر network في OSPF يشغّل البروتوكول على المنافذ التي في الشبكة المكتوبة، ويعلن عنها للجيران. "
    + "سطر الرابط `10.0.12.0 0.0.0.3` يجعل R1 وR2 جارين، وسطر شبكة الحاسوب يجعل كل راوتر يعلن عن شبكته. عندها يتعلّم كل راوتر شبكة الآخر بالحرف O، دون أن يكتب المدير أيّ مسار. "
    + "لو كتبنا القناع بدل الـ wildcard لما طابق السطر أيّ منفذ في المختبر، ولو وضعنا طرفي الرابط في منطقتين مختلفتين لما أصبح الراوتران جارين.",
  solution: { config: ospfNet(), actions: ospfBase(R1_OSPF, R2_OSPF) },
});

// ── السؤال 20 — a standard ACL that stops one PC ─────────────────────────────────────────────────────────────────────────
// The page's true / false statements are about standard ACLs, the implicit deny and the wildcard; here the student writes a standard
// list that stops PC2 alone and SEES each rule at work. The task never says which wildcard or whether a permit line is needed (those are
// the page's statements); the goals do: PC2 stopped, PC1 and PC3 still through.
const aclNet = () => net([dev("r1", "router", 0.35, 0.15), dev("sw1", "switch", 0.35, 0.5), dev("srv1", "server", 0.85, 0.15),
  dev("pc1", "pc", 0.1, 0.88), dev("pc2", "pc", 0.35, 0.88), dev("pc3", "pc", 0.6, 0.88)],
  [cable(1, "r1", "g0/1", "srv1", "eth0"), cable(2, "r1", "g0/0", "sw1", "g0/1"), cable(3, "sw1", "f0/1", "pc1", "eth0"),
    cable(4, "sw1", "f0/2", "pc2", "eth0"), cable(5, "sw1", "f0/3", "pc3", "eth0")]);
const APPLY = ["interface g0/1", "ip access-group 10 out", "exit"];
const aclBase = (acl, apply = APPLY) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.5.1", "255.255.255.0"), ...iface("g0/1", "10.20.0.1", "255.255.255.0"), ...acl, ...apply, "end"]),
  ip("pc1", "192.168.5.11", "192.168.5.1"), ip("pc2", "192.168.5.12", "192.168.5.1"), ip("pc3", "192.168.5.13", "192.168.5.1"),
  ip("srv1", "10.20.0.100", "10.20.0.1"),
];
const ACL10 = ["access-list 10 deny 192.168.5.12 0.0.0.0", "access-list 10 permit any"];
export const ACL_ONE_PC = BUILD({
  lab: true, kinds: ["router", "switch", "pc", "server"],
  title: "جرّب في المختبر: قائمة وصول معياريّة تمنع حاسوبًا واحدًا",
  description: "ابنِ الشبكة، واكتب في R1 القائمة 10 التي تمنع PC2 وحده من الوصول إلى الخادم، ثم اضغط «تحقّق من شبكتي».",
  intro: "ابنِ راوترًا ومفتاحًا وخادمًا وثلاثة حواسيب: أضف R1 أوّلًا، ثم SW1، ثم الخادم SRV1، ثم PC1 ثم PC2 ثم PC3. "
    + "صِل `R1 g0/0` بالمنفذ `g0/1` في SW1، وPC1 بـ `f0/1` وPC2 بـ `f0/2` وPC3 بـ `f0/3` في SW1، و`R1 g0/1` بالخادم SRV1. "
    + "العناوين (القناع `255.255.255.0` في كل مكان): `R1 g0/0 = 192.168.5.1`، `R1 g0/1 = 10.20.0.1`؛ `PC1 = 192.168.5.11` و`PC2 = 192.168.5.12` و`PC3 = 192.168.5.13` وبوّابتها `192.168.5.1`؛ "
    + "`SRV1 = 10.20.0.100` وبوّابته `10.20.0.1`. لا تنسَ `no shutdown` في كل منفذ. "
    + "المطلوب في R1: القائمة المعياريّة رقم 10 التي تمنع PC2 وحده من الوصول إلى الخادم، وكل الحواسيب الأخرى تصل. طبّقها على المنفذ نحو الخادم: `interface g0/1` ثم `ip access-group 10 out`.",
  checks: [
    labReach("blocked", "PC2 (`192.168.5.12`) لا يصل إلى الخادم `10.20.0.100`", "pc2", "10.20.0.100", false),
    labReach("pc1", "PC1 (`192.168.5.11`) يصل إلى الخادم", "pc1", "10.20.0.100"),
    labReach("pc3", "PC3 (`192.168.5.13`) يصل إلى الخادم", "pc3", "10.20.0.100"),
    labReach("pc2r1", "PC2 ما زال يصل إلى الراوتر R1 نفسه (`10.20.0.1`): القائمة تفحص ما يخرج نحو الخادم فقط", "pc2", "10.20.0.1"),
  ],
  hints: [
    "القائمة المعياريّة تفحص عنوان المصدر فقط. المصدر الممنوع هو PC2، بعنوانه وحده.",
    "الـ wildcard الذي يطابق عنوانًا واحدًا بالضبط هو `0.0.0.0` (أو الكلمة host قبل العنوان). الـ wildcard `0.0.0.255` يطابق الشبكة كلّها، ومعها PC1 وPC3.",
    "إذا مُنع PC1 وPC3 أيضًا: في نهاية كل قائمة منع خفيّ، فأضف بعد سطر المنع سطرًا يسمح بكل الباقي. جرّب `show access-lists`.",
  ],
  explanation: "القائمة 10 معياريّة، فهي تفحص المصدر فقط. السطر الأول يمنع ما مصدره `192.168.5.12` وحده (الـ wildcard `0.0.0.0`)، والسطر الثاني `permit any` يسمح بكل ما عداه، لأنّ في نهاية القائمة منعًا خفيًّا لكل شيء. "
    + "القائمة على منفذ الخادم للخارج (out)، فتفحص فقط ما يخرج نحو الخادم: PC2 ما زال يصل إلى R1 نفسه، حتى إلى عنوانه `10.20.0.1`. ولأنّها تفحص المصدر فقط، نضعها قريبًا من الهدف، فلا تمنع PC2 من شبكات أخرى.",
  solution: { config: aclNet(), actions: aclBase(ACL10) },
});

// ── near-miss networks (course791381b.test.ts judges each with the real judge) ──────────────────────────────────────────────
export const PROOFS = [
  { of: PC_SETTINGS, why: "no default gateway on PC2: it has its address, but nothing to send another network's traffic to",
    network: { config: hostNet(), actions: hostBase([ip("pc2", "192.168.60.20", "")]) }, fails: ["gw", "ping"] },
  { of: PC_SETTINGS, why: "a mask too wide (255.255.0.0): PC2 thinks PC1 is in its own network and ARPs for it directly",
    network: { config: hostNet(), actions: hostBase([ip("pc2", "192.168.60.20", "192.168.60.1", "255.255.0.0")]) }, fails: ["mask", "ping"] },
  { of: PC_SETTINGS, why: "the gateway of the other network (192.168.50.1): not an address on PC2's own link",
    network: { config: hostNet(), actions: hostBase([ip("pc2", "192.168.60.20", "192.168.50.1")]) }, fails: ["gw", "ping"] },
  { of: OSPF_TWO_ROUTERS, why: "a mask instead of the wildcard in R2: no line matches a port of R2, so the routers never become neighbours",
    network: { config: ospfNet(), actions: ospfBase(R1_OSPF, ["network 192.168.22.0 255.255.255.0 area 0", "network 10.0.12.0 255.255.255.252 area 0"]) }, fails: ["r1", "r2", "ping"] },
  { of: OSPF_TWO_ROUTERS, why: "the link in area 1 on R2 and area 0 on R1: no adjacency",
    network: { config: ospfNet(), actions: ospfBase(R1_OSPF, ["network 192.168.22.0 0.0.0.255 area 0", "network 10.0.12.0 0.0.0.3 area 1"]) }, fails: ["r1", "r2", "ping"] },
  { of: OSPF_TWO_ROUTERS, why: "R1 does not announce its LAN: R1 learns PC2's network, R2 never learns PC1's",
    network: { config: ospfNet(), actions: ospfBase(R1_OSPF.slice(1), R2_OSPF) }, fails: ["r2", "ping"] },
  { of: ACL_ONE_PC, why: "no «permit any»: the implicit deny stops PC1 and PC3 too",
    network: { config: aclNet(), actions: aclBase(ACL10.slice(0, 1)) }, fails: ["pc1", "pc3"] },
  { of: ACL_ONE_PC, why: "wildcard 0.0.0.255: the whole network 192.168.5.0/24 is denied",
    network: { config: aclNet(), actions: aclBase(["access-list 10 deny 192.168.5.12 0.0.0.255", "access-list 10 permit any"]) }, fails: ["pc1", "pc3"] },
  { of: ACL_ONE_PC, why: "the list written but never applied: PC2 reaches the server",
    network: { config: aclNet(), actions: aclBase(ACL10, []) }, fails: ["blocked"] },
  { of: ACL_ONE_PC, why: "the list applied inbound on the LAN port: PC2 cannot even reach R1 itself",
    network: { config: aclNet(), actions: aclBase(ACL10, ["interface g0/0", "ip access-group 10 in", "exit"]) }, fails: ["pc2r1"] },
  { of: STATIC_TWO_ROUTERS, why: "no route in R2: the echo reaches PC2 but its reply has no way back",
    network: { config: staticNet(), actions: staticBase(R1_ROUTE, []) }, fails: ["r2", "ping"] },
  { of: STATIC_TWO_ROUTERS, why: "no route in R1: PC1's packets to PC2's network are dropped at R1",
    network: { config: staticNet(), actions: staticBase([], R2_ROUTE) }, fails: ["r1", "ping"] },
  { of: STATIC_TWO_ROUTERS, why: "default routes instead of routes to the networks: the ping works, but neither router has a route to the far network itself",
    network: { config: staticNet(), actions: staticBase(["ip route 0.0.0.0 0.0.0.0 10.10.10.2"], ["ip route 0.0.0.0 0.0.0.0 10.10.10.1"]) }, fails: ["r1", "r2"] },
];
