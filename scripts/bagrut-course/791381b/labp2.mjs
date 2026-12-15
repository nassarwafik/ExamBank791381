// BGB-P1 — «جرّب في المختبر» for the second PRACTICE exam (docs/enterprise-bagrut-exam-books.md §15): static routing between two
// routers. The page's question (built on بجروت صيف موعد خاص 2022، السؤال 17 — what static routing is good for) asks when a static route
// is the right choice; here the student writes the two static routes of a small network that never changes, and SEES them work: the
// letter S in both routing tables, and a ping that crosses both routers. Its addresses are not those of the exam's written answer
// (السؤال 18), so the task never prints an answer of the exam.
import { BUILD, dev, cable, net, routerCli, ip, ENTER, iface, linkGoal, labReach, labRoute } from "../netbuild.mjs";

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

// ── near-miss networks (course791381b.test.ts judges each with the real judge) ──────────────────────────────────────────────
export const PROOFS = [
  { of: STATIC_TWO_ROUTERS, why: "no route in R2: the echo reaches PC2 but its reply has no way back",
    network: { config: staticNet(), actions: staticBase(R1_ROUTE, []) }, fails: ["r2", "ping"] },
  { of: STATIC_TWO_ROUTERS, why: "no route in R1: PC1's packets to PC2's network are dropped at R1",
    network: { config: staticNet(), actions: staticBase([], R2_ROUTE) }, fails: ["r1", "ping"] },
  { of: STATIC_TWO_ROUTERS, why: "default routes instead of routes to the networks: the ping works, but neither router has a route to the far network itself",
    network: { config: staticNet(), actions: staticBase(["ip route 0.0.0.0 0.0.0.0 10.10.10.2"], ["ip route 0.0.0.0 0.0.0.0 10.10.10.1"]) }, fails: ["r1", "r2"] },
];
