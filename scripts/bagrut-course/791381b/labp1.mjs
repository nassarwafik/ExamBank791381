// BGB-P1 — «جرّب في المختبر» for the first PRACTICE exam (docs/enterprise-bagrut-exam-books.md §15): two VLANs on one switch.
// The page's question (built on بجروت صيف 2020، السؤال 5 أ — PC0 and PC5 on one switch, in different VLANs, do not talk) asks what two
// computers in different VLANs need; here the student SEES it: three computers in ONE subnet on ONE switch, two of them in VLAN 10 and
// one in VLAN 20 — only the VLAN keeps PC3 apart.
import { BUILD, dev, cable, net, switchCli, ip, ENTER, reachGoal, check } from "../netbuild.mjs";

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

// ── near-miss networks (course791381b.test.ts judges each with the real judge): each reaches every goal but exactly `fails` ──
export const PROOFS = [
  { of: VLAN_ONE_SWITCH, why: "no port moved: all three stay in VLAN 1, so PC1 reaches PC3",
    network: { config: vlanNet(), actions: vlanActions([]) }, fails: ["a1", "a2", "a3", "sep"] },
  { of: VLAN_ONE_SWITCH, why: "PC3 put in VLAN 10 too: nothing keeps it apart",
    network: { config: vlanNet(), actions: vlanActions([...port("f0/1", 10), ...port("f0/2", 10), ...port("f0/3", 10)]) }, fails: ["a3", "sep"] },
  { of: VLAN_ONE_SWITCH, why: "PC2 put in VLAN 20 instead of PC3's VLAN: PC1 is alone in VLAN 10 and cannot reach PC2",
    network: { config: vlanNet(), actions: vlanActions([...port("f0/1", 10), ...port("f0/2", 20), ...port("f0/3", 20)]) }, fails: ["a2", "same"] },
];
