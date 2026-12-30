// BGB-P1 — «جرّب في المختبر» for the first PRACTICE exam (docs/enterprise-bagrut-exam-books.md §15): two VLANs on one switch.
// The page's question (built on بجروت صيف 2020، السؤال 5 أ — PC0 and PC5 on one switch, in different VLANs, do not talk) asks what two
// computers in different VLANs need; here the student SEES it: three computers in ONE subnet on ONE switch, two of them in VLAN 10 and
// one in VLAN 20 — only the VLAN keeps PC3 apart.
import { BUILD, dev, cable, net, switchCli, routerCli, ip, ENTER, iface, reachGoal, check } from "../netbuild.mjs";

const vlanNet = () => net([dev("sw1", "switch", 0.5, 0.3), dev("pc1", "pc", 0.2, 0.85), dev("pc2", "pc", 0.5, 0.85), dev("pc3", "pc", 0.8, 0.85)],
  [cable(1, "sw1", "f0/1", "pc1", "eth0"), cable(2, "sw1", "f0/2", "pc2", "eth0"), cable(3, "sw1", "f0/3", "pc3", "eth0")]);
const port = (name, vlan) => ["interface " + name, "switchport mode access", "switchport access vlan " + vlan, "exit"];
const vlanActions = ports => [
  ...switchCli("sw1", [...ENTER, "vlan 10", "exit", "vlan 20", "exit", ...ports, "end"]),
  ip("pc1", "192.168.10.1", ""), ip("pc2", "192.168.10.2", ""), ip("pc3", "192.168.10.3", ""),
];
const RIGHT = [...port("f0/1", 10), ...port("f0/2", 10), ...port("f0/3", 20)];

export const VLAN_ONE_SWITCH = BUILD({
  kinds: ["switch", "pc"],
  title: "جرّب في المختبر: VLAN 10 وVLAN 20 في مفتاح واحد",
  description: "ابنِ مفتاحًا وثلاثة حواسيب، وافصل بينها بالـ VLANs، ثم اضغط «تحقّق من شبكتي».",
  intro: "ابنِ مفتاحًا وثلاثة حواسيب: أضف SW1 أوّلًا، ثم PC1 ثم PC2 ثم PC3. صِل PC1 بالمنفذ `f0/1` في SW1، وPC2 بالمنفذ `f0/2`، وPC3 بالمنفذ `f0/3`. "
    + "العناوين (القناع `255.255.255.0`، بلا بوّابة): `PC1 = 192.168.10.1`، `PC2 = 192.168.10.2`، `PC3 = 192.168.10.3`. الحواسيب الثلاثة في الشبكة نفسها عمدًا: هكذا ترى أنّ الـ VLAN وحدها تفصل بينها. "
    + "المطلوب: في SW1 أنشئ VLAN 10 وVLAN 20، وضع PC1 وPC2 في VLAN 10، وPC3 في VLAN 20 (منافذ الحواسيب في الوضع access). "
    + "إن لم تعرف الأوامر، تظهر في التلميحات بعد «تحقّق من شبكتي».",
  checks: [
    check("a1", "SW1: المنفذ `f0/1` (PC1) في VLAN 10", "switch.accessVlan", { deviceId: "sw1", interface: "f0/1", value: 10 }),
    check("a2", "SW1: المنفذ `f0/2` (PC2) في VLAN 10", "switch.accessVlan", { deviceId: "sw1", interface: "f0/2", value: 10 }),
    check("a3", "SW1: المنفذ `f0/3` (PC3) في VLAN 20", "switch.accessVlan", { deviceId: "sw1", interface: "f0/3", value: 20 }),
    reachGoal("same", "PC1 يصل إلى PC2 — كلاهما في VLAN 10", "pc1", "pc2"),
    reachGoal("sep", "PC1 لا يصل إلى PC3 في VLAN 20، مع أنّهما على المفتاح نفسه وفي الشبكة نفسها", "pc1", "pc3", false),
  ],
  hints: [
    "في SW1: `vlan 10` ثم `exit`، و`vlan 20` ثم `exit`.",
    "لكل منفذ حاسوب: `interface f0/1` ثم `switchport mode access` ثم `switchport access vlan 10` ثم `exit` — وكذلك `f0/2` في VLAN 10، و`f0/3` في VLAN 20.",
    "جرّب ping من PC1 إلى PC3 قبل الـ VLANs وبعدها: قبلها كل المنافذ في VLAN 1 فيصل، وبعدها لا يصل.",
  ],
  explanation: "كل VLAN شبكة منطقيّة منفصلة ومجال بثّ منفصل، حتى على المفتاح نفسه. PC1 وPC2 في VLAN 10 فيتواصلان مباشرة عبر المفتاح. "
    + "PC3 في VLAN 20: المفتاح لا يمرّر إليه إطارات VLAN 10 أبدًا، ولا حتى طلب ARP (بثّ)، لذلك لا يصل إليه PC1 مع أنّ عناوينهم في الشبكة نفسها. "
    + "ليتواصل حاسوبان في VLANين مختلفين يلزم راوتر (أو مفتاح من الطبقة 3) يوجّه الرزم بين الـ VLANs، وعندها تكون لكل VLAN شبكة IP خاصّة بها وبوّابة.",
  solution: { config: vlanNet(), actions: vlanActions(RIGHT) },
});

// ── السؤال 7 — DHCP: the router gives the PCs their addresses ─────────────────────────────────────────────────────────────
// The page's question orders the four DHCP messages (D-O-R-A); here the student writes a DHCP pool in the router and SEES two PCs take
// an address, a mask and a gateway from it. The pool's name, network and gateway are not those of any exam answer.
const dhcpNet = () => net([dev("r1", "router", 0.5, 0.1), dev("sw1", "switch", 0.5, 0.45), dev("pc1", "pc", 0.25, 0.88), dev("pc2", "pc", 0.75, 0.88)],
  [cable(1, "r1", "g0/0", "sw1", "g0/1"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "sw1", "f0/2", "pc2", "eth0")]);
const DHCP_MODE = ["pc1", "pc2"].map(deviceId => ({ type: "host.setMode", deviceId, adapter: "eth0", mode: "dhcp" }));
const dhcpActions = (pool, hosts = DHCP_MODE) => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "10.1.1.1", "255.255.255.0"), "ip dhcp pool CLASS", ...pool, "exit", "end"]),
  ...hosts,
];
const POOL = ["network 10.1.1.0 255.255.255.0", "default-router 10.1.1.1"];
export const DHCP_POOL = BUILD({
  kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: الراوتر خادم DHCP",
  description: "ابنِ راوترًا ومفتاحًا وحاسوبين، واكتب في الراوتر مجموعة عناوين DHCP، ثم اجعل الحاسوبين يأخذان عنوانيهما منها واضغط «تحقّق من شبكتي».",
  intro: "ابنِ راوترًا ومفتاحًا وحاسوبين: أضف R1 أوّلًا، ثم SW1، ثم PC1 ثم PC2. صِل `R1 g0/0` بالمنفذ `g0/1` في SW1، وPC1 بـ `f0/1` وPC2 بـ `f0/2`. "
    + "في R1: `interface g0/0` ثم `ip address 10.1.1.1 255.255.255.0` ثم `no shutdown` ثم `exit`. "
    + "المطلوب: في R1 مجموعة DHCP اسمها `CLASS` (الأمر `ip dhcp pool CLASS`) توزّع عناوين من الشبكة `10.1.1.0/24`، وتعطي كل حاسوب البوّابة `10.1.1.1`. "
    + "ثم اجعل PC1 وPC2 يأخذان عنوانيهما بـ DHCP (في IP Configuration اختر DHCP بدل Static).",
  checks: [
    check("net", "المجموعة CLASS توزّع عناوين من الشبكة `10.1.1.0/24`", "router.dhcpNetwork", { deviceId: "r1", pool: "CLASS", value: "10.1.1.0 255.255.255.0" }),
    check("gw", "المجموعة CLASS تعطي البوّابة `10.1.1.1`", "router.dhcpDefaultRouter", { deviceId: "r1", pool: "CLASS", value: "10.1.1.1" }),
    check("lease1", "PC1 أخذ عنوانه من DHCP", "host.dhcpLease", { deviceId: "pc1", adapter: "eth0", value: true }),
    check("lease2", "PC2 أخذ عنوانه من DHCP", "host.dhcpLease", { deviceId: "pc2", adapter: "eth0", value: true }),
    check("hostgw", "PC1 حصل من DHCP على البوّابة `10.1.1.1`", "host.gateway", { deviceId: "pc1", adapter: "eth0", value: "10.1.1.1" }),
    reachGoal("ping", "PC1 يصل إلى PC2", "pc1", "pc2"),
  ],
  hints: [
    "بعد `ip dhcp pool CLASS` يأتي سطر network: عنوان الشبكة (لا عنوان الراوتر) ثم قناعها بالشكل المنقّط.",
    "البوّابة التي يوزّعها الراوتر تُكتب بالأمر `default-router` ثم عنوان منفذه في هذه الشبكة.",
    "إذا لم يأخذ الحاسوب عنوانًا: تأكّد أنّه في وضع DHCP لا Static، وأنّ منفذ الراوتر يعمل (`no shutdown`). جرّب `show running-config` في R1.",
  ],
  explanation: "الحاسوب في وضع DHCP بلا عنوان، فيرسل Discover بثًّا؛ الراوتر يعرض عليه عنوانًا من المجموعة `CLASS` في رسالة Offer؛ الحاسوب يطلبه في رسالة Request؛ والراوتر يؤكّد في رسالة Acknowledge. "
    + "مع العنوان يأخذ الحاسوب القناع والبوّابة `10.1.1.1` من سطر default-router. بلا هذا السطر يأخذ الحاسوب عنوانًا، لكنّه لا يعرف إلى أين يرسل رزمة إلى شبكة أخرى.",
  solution: { config: dhcpNet(), actions: dhcpActions(POOL) },
});

// ── السؤال 16 — two switches that carry both VLANs ─────────────────────────────────────────────────────────────────────
// The page's question completes the switch commands (access port, its VLAN, the port between the switches); here the student builds
// them on two switches and SEES each VLAN cross from one switch to the other. The intro and the goals never print a command: they are
// the page's answers; the goals judge the ports' VLANs and the pings.
const trunkNet = () => net([dev("sw1", "switch", 0.25, 0.3), dev("sw2", "switch", 0.75, 0.3),
  dev("pc1", "pc", 0.1, 0.88), dev("pc2", "pc", 0.4, 0.88), dev("pc3", "pc", 0.6, 0.88), dev("pc4", "pc", 0.9, 0.88)],
  [cable(1, "sw1", "g0/1", "sw2", "g0/1"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "sw1", "f0/2", "pc2", "eth0"),
    cable(4, "sw2", "f0/1", "pc3", "eth0"), cable(5, "sw2", "f0/2", "pc4", "eth0")]);
const access = (name, vlan) => ["interface " + name, "switchport mode access", "switchport access vlan " + vlan, "exit"];
const UPLINK = ["interface g0/1", "switchport mode trunk", "exit"];
const trunkActions = (sw1Up, sw2Up, ports = [[...access("f0/1", 10), ...access("f0/2", 20)], [...access("f0/1", 10), ...access("f0/2", 20)]]) => [
  ...switchCli("sw1", [...ENTER, "vlan 10", "exit", "vlan 20", "exit", ...ports[0], ...sw1Up, "end"]),
  ...switchCli("sw2", [...ENTER, "vlan 10", "exit", "vlan 20", "exit", ...ports[1], ...sw2Up, "end"]),
  ip("pc1", "172.20.10.1", ""), ip("pc2", "172.20.20.1", ""), ip("pc3", "172.20.10.2", ""), ip("pc4", "172.20.20.2", ""),
];
export const TWO_SWITCH_VLANS = BUILD({
  kinds: ["switch", "pc"],
  title: "جرّب في المختبر: VLAN 10 وVLAN 20 تعبران بين مفتاحين",
  description: "ابنِ مفتاحين وأربعة حواسيب، وضع كل حاسوب في الـ VLAN الخاصّة به، واجعل المنفذ بين المفتاحين يحمل الـ VLANين، ثم اضغط «تحقّق من شبكتي».",
  intro: "ابنِ مفتاحين وأربعة حواسيب: أضف SW1 أوّلًا ثم SW2، ثم PC1 ثم PC2 ثم PC3 ثم PC4. صِل المنفذ `g0/1` في SW1 بالمنفذ `g0/1` في SW2. "
    + "صِل PC1 بـ `f0/1` وPC2 بـ `f0/2` في SW1، وPC3 بـ `f0/1` وPC4 بـ `f0/2` في SW2. "
    + "العناوين (القناع `255.255.255.0`، بلا بوّابة): `PC1 = 172.20.10.1` و`PC3 = 172.20.10.2` في VLAN 10؛ `PC2 = 172.20.20.1` و`PC4 = 172.20.20.2` في VLAN 20. "
    + "المطلوب: في كل مفتاح أنشئ VLAN 10 وVLAN 20، وضع منفذ كل حاسوب في الـ VLAN الخاصّة به، وعرّف المنفذ `g0/1` بين المفتاحين بحيث يحمل الـ VLANين معًا.",
  checks: [
    check("s1a", "SW1: منفذ PC1 (`f0/1`) في VLAN 10", "switch.accessVlan", { deviceId: "sw1", interface: "f0/1", value: 10 }),
    check("s1b", "SW1: منفذ PC2 (`f0/2`) في VLAN 20", "switch.accessVlan", { deviceId: "sw1", interface: "f0/2", value: 20 }),
    check("s2a", "SW2: منفذ PC3 (`f0/1`) في VLAN 10", "switch.accessVlan", { deviceId: "sw2", interface: "f0/1", value: 10 }),
    check("s2b", "SW2: منفذ PC4 (`f0/2`) في VLAN 20", "switch.accessVlan", { deviceId: "sw2", interface: "f0/2", value: 20 }),
    reachGoal("v10", "PC1 يصل إلى PC3 في VLAN 10 على المفتاح الآخر", "pc1", "pc3"),
    reachGoal("v20", "PC2 يصل إلى PC4 في VLAN 20 على المفتاح الآخر", "pc2", "pc4"),
  ],
  hints: [
    "منفذ الحاسوب: وضع لحاسوب واحد، ثم رقم الـ VLAN. أكمل السؤال فوق هذا التمرين، فأوامره هي أوامر هذا التمرين.",
    "المنفذ بين المفتاحين يجب أن يحمل إطارات الـ VLANين معًا، في المفتاحين كليهما — لا في واحد منهما فقط.",
    "إذا وصلت VLAN واحدة فقط: انظر إلى المنفذ `g0/1` في المفتاحين. جرّب `show vlan brief` في كل مفتاح.",
  ],
  explanation: "منفذ في الوضع access ينقل VLAN واحدة فقط. على المنفذ `g0/1` بين المفتاحين الوضع trunk: إطارات VLAN 10 وVLAN 20 تخرج منه بعلامة تحمل رقم الـ VLAN حسب المعيار `802.1Q`، "
    + "فيعرف المفتاح الآخر إلى أيّ VLAN يسلّم كل إطار (إطارات الـ native VLAN وحدها، وهي VLAN 1 ما لم يغيّرها المدير، تمرّ بلا علامة). هكذا يمرّ الـ VLANان على كابل واحد، وPC1 يصل إلى PC3 وPC2 إلى PC4. الـ trunk يلزم في الطرفين.",
  solution: { config: trunkNet(), actions: trunkActions(UPLINK, UPLINK) },
});

// ── السؤال 17 — a router port, step by step ─────────────────────────────────────────────────────────────────────────────
// The page's question orders the commands that give a router port its address; here the student gives R1's second port its address
// and turns it on, and SEES two networks talk through the router. Other addresses than the question's.
const ifaceNet = () => net([dev("r1", "router", 0.5, 0.2), dev("pc1", "pc", 0.2, 0.85), dev("pc2", "pc", 0.8, 0.85)],
  [cable(1, "r1", "g0/0", "pc1", "eth0"), cable(2, "r1", "g0/1", "pc2", "eth0")]);
const ifaceActions = g01 => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.30.254", "255.255.255.0"), ...g01, "end"]),
  ip("pc1", "192.168.30.1", "192.168.30.254"), ip("pc2", "192.168.40.1", "192.168.40.254"),
];
const G01 = iface("g0/1", "192.168.40.254", "255.255.255.0");
export const ROUTER_PORT = BUILD({
  kinds: ["router", "pc"],
  title: "جرّب في المختبر: منفذ ثانٍ في الراوتر",
  description: "ابنِ راوترًا وحاسوبين في شبكتين، وعرّف المنفذ الثاني في الراوتر، ثم اضغط «تحقّق من شبكتي»: هل يصل الحاسوبان أحدهما إلى الآخر؟",
  intro: "ابنِ راوترًا وحاسوبين: أضف R1 أوّلًا، ثم PC1 ثم PC2. صِل `R1 g0/0` بـ PC1، و`R1 g0/1` بـ PC2. "
    + "في R1 عرّف المنفذ الأوّل: `R1 g0/0 = 192.168.30.254` بالقناع `255.255.255.0`، ولا تنسَ `no shutdown`. "
    + "`PC1 = 192.168.30.1` وبوّابته `192.168.30.254`؛ `PC2 = 192.168.40.1` وبوّابته `192.168.40.254` (القناع `255.255.255.0`). "
    + "المطلوب: عرّف المنفذ `g0/1` في R1 بالعنوان `192.168.40.254/24` — بالأوامر التي رتّبتها في السؤال — وشغّله.",
  checks: [
    check("addr", "R1: عنوان `g0/1` هو `192.168.40.254`", "router.ipAddress", { deviceId: "r1", interface: "g0/1", value: "192.168.40.254" }),
    check("mask", "R1: قناع `g0/1` ملائم لـ `/24`", "router.subnetMask", { deviceId: "r1", interface: "g0/1", value: "255.255.255.0" }),
    reachGoal("ping", "PC1 يصل إلى PC2 في الشبكة الأخرى (عبر R1)", "pc1", "pc2"),
  ],
  hints: [
    "من `R1>` إلى وضع المنفذ: ثلاثة أوامر، ثم أمر العنوان والقناع بالشكل المنقّط.",
    "`/24` معناه القناع `255.255.255.0`.",
    "المنفذ في الراوتر مطفأ حتى تكتب `no shutdown` في وضع المنفذ. جرّب `show ip interface brief`: يجب أن يكون `g0/1` في الحالة up.",
  ],
  explanation: "لكل منفذ في الراوتر عنوان في شبكته: `g0/0` في `192.168.30.0/24` و`g0/1` في `192.168.40.0/24`. "
    + "بعد `ip address` و`no shutdown` في `g0/1` يعرف R1 الشبكتين (C في جدول التوجيه)، وكل حاسوب يرسل إلى بوّابته، فيصل PC1 إلى PC2. "
    + "بلا `no shutdown` يبقى المنفذ مطفأً: العنوان مكتوب، لكنّ الشبكة الثانية لا تعمل.",
  solution: { config: ifaceNet(), actions: ifaceActions(G01) },
});

// ── near-miss networks (course791381b.test.ts judges each with the real judge): each reaches every goal but exactly `fails` ──
export const PROOFS = [
  { of: VLAN_ONE_SWITCH, why: "no port moved: all three stay in VLAN 1, so PC1 reaches PC3",
    network: { config: vlanNet(), actions: vlanActions([]) }, fails: ["a1", "a2", "a3", "sep"] },
  { of: VLAN_ONE_SWITCH, why: "PC3 put in VLAN 10 too: nothing keeps it apart",
    network: { config: vlanNet(), actions: vlanActions([...port("f0/1", 10), ...port("f0/2", 10), ...port("f0/3", 10)]) }, fails: ["a3", "sep"] },
  { of: VLAN_ONE_SWITCH, why: "PC2 put in VLAN 20 instead of PC3's VLAN: PC1 is alone in VLAN 10 and cannot reach PC2",
    network: { config: vlanNet(), actions: vlanActions([...port("f0/1", 10), ...port("f0/2", 20), ...port("f0/3", 20)]) }, fails: ["a2", "same"] },
  { of: DHCP_POOL, why: "the PCs left on Static (no address at all): no lease, no gateway, no ping",
    network: { config: dhcpNet(), actions: dhcpActions(POOL, []) }, fails: ["lease1", "lease2", "hostgw", "ping"] },
  { of: DHCP_POOL, why: "a pool without default-router: the PCs get an address but no gateway",
    network: { config: dhcpNet(), actions: dhcpActions(POOL.slice(0, 1)) }, fails: ["gw", "hostgw"] },
  { of: TWO_SWITCH_VLANS, why: "the trunk on SW1 only: SW2's uplink stays an access port",
    network: { config: trunkNet(), actions: trunkActions(UPLINK, []) }, fails: ["v10", "v20"] },
  { of: TWO_SWITCH_VLANS, why: "no trunk at all: the link carries VLAN 1 only",
    network: { config: trunkNet(), actions: trunkActions([], []) }, fails: ["v10", "v20"] },
  { of: TWO_SWITCH_VLANS, why: "PC4's port left in VLAN 10 on SW2: VLAN 20 has no one on the far side",
    network: { config: trunkNet(), actions: trunkActions(UPLINK, UPLINK, [[...access("f0/1", 10), ...access("f0/2", 20)], [...access("f0/1", 10), ...access("f0/2", 10)]]) }, fails: ["s2b", "v20"] },
  { of: ROUTER_PORT, why: "g0/1 addressed but never turned on (no «no shutdown»): the second network is down",
    network: { config: ifaceNet(), actions: ifaceActions(["interface g0/1", "ip address 192.168.40.254 255.255.255.0", "exit"]) }, fails: ["ping"] },
  { of: ROUTER_PORT, why: "a /16 mask written for /24: 192.168.0.0/16 overlaps g0/0's network, so the router refuses the address (as IOS does)",
    network: { config: ifaceNet(), actions: ifaceActions(iface("g0/1", "192.168.40.254", "255.255.0.0")) }, fails: ["addr", "mask", "ping"] },
  { of: ROUTER_PORT, why: "g0/1 never configured",
    network: { config: ifaceNet(), actions: ifaceActions([]) }, fails: ["addr", "mask", "ping"] },
];
