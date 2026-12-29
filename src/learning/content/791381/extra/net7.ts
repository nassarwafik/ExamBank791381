// NET7 — «الشبكة المطلوبة»: the target network of every «ابنِ الشبكة» exercise (m29, m30), drawn before the exercise by the net-flow
// player, with one message that crosses the finished network and one fault to locate. Devices, ports and addresses are those of the
// exercise itself (net7.diagrams.test.ts compares them). What the exercise asks the learner to write is never written here: a fault ends
// with where to look, not with the commands. m25 gains the drawing of the CLI modes that the book already uses in m03.
import type { NetFlowConfig, NetFlowScenario } from "../../../activities/netFlow";
import type { ContentBlock } from "../../types";
import type { Extra } from "./enrich";
import { ask, BROADCAST, dstIp, dstMac, fields, flow, HOP, packet, srcIp, srcMac, table, ttl } from "./flows.kit";

const M1 = "AA:AA:AA:AA:00:01", M2 = "AA:AA:AA:AA:00:02", R0 = "BB:BB:BB:BB:00:00", R1M = "BB:BB:BB:BB:00:01";
const TAG = "علامة VLAN";
const ipf = (src: string, dst: string, t: number, changed: string[] = [], more: [string, string][] = []) => fields([[srcIp, src], [dstIp, dst], ...more, [ttl, String(t)]], changed);
const routes = (r: string, rows: string[][], mark?: number) => table("جدول التوجيه في " + r, ["النوع", "الشبكة", "عبر"], rows, mark);

/** The exercise page, its lab block, and the drawing that comes before it. */
const target = (page: string, lab: string, title: string, description: string, fallback: string, config: NetFlowConfig): Extra =>
  ({ page: "791381-" + page, before: `${page}-build-${lab}`, blocks: [flow(page + "-k01", "الشبكة المطلوبة: " + title, description, fallback, config)] });

// ── m29 ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const ARP_LAN = (who: string) => fields([[srcMac, M1], [dstMac, BROADCAST], ["ARP", "Who has " + who + "?"]]);
const lan = target("m29-l01-p01", "lan", "سويتش وثلاثة حواسيب",
  "هكذا تبدو الشبكة قبل أن تبدأ البناء. تتبّع أول ping فيها، ثم ابحث عن خلل.",
  "السويتش SW1 في الوسط، وثلاثة حواسيب موصولة به: PC1 بالعنوان 192.168.1.10، و PC2 بالعنوان 192.168.1.11، و PC3 بالعنوان 192.168.1.12، والقناع ‎/24 (أي 255.255.255.0). يسأل PC1 عن MAC الجهاز PC2 برسالة بث، فيردّ PC2، ثم يصل ping.",
  {
    height: 175,
    nodes: [
      { id: "sw", kind: "switch", label: "SW1", x: 180, y: 38 },
      { id: "p1", kind: "pc", label: "PC1", sub: ["192.168.1.10/24"], x: 56, y: 125 },
      { id: "p2", kind: "pc", label: "PC2", sub: ["192.168.1.11/24"], x: 180, y: 125 },
      { id: "p3", kind: "pc", label: "PC3", sub: ["192.168.1.12/24"], x: 304, y: 125 },
    ],
    links: [{ a: "sw", b: "p1" }, { a: "sw", b: "p2" }, { a: "sw", b: "p3" }],
    scenarios: [
      {
        id: "ok", label: "ping من PC1 إلى PC2",
        steps: [
          { at: "p1", to: ["sw"], message: "سؤال ARP", fields: ARP_LAN("192.168.1.11"), note: "الوجهة في الشبكة نفسها. PC1 لا يعرف MAC الجهاز PC2 بعد، فيسأل الجميع." },
          { at: "sw", to: ["p2", "p3"], note: "رسالة البث تخرج من كل المنافذ، إلا المنفذ الذي جاءت منه.", ask: ask("إلى من يرسل SW1 السؤال؟", ["إلى PC2 فقط", "إلى PC2 و PC3"], 1, "السؤال رسالة بث، والسويتش يرسل البث إلى كل المنافذ الأخرى.") },
          { at: "p2", to: ["sw"], message: "ردّ ARP", fields: fields([[srcMac, M2], [dstMac, M1], ["ARP", "192.168.1.11 is at " + M2]]), note: "PC3 يهمل السؤال لأن العنوان ليس له. PC2 يردّ على PC1 وحده." },
          { at: "sw", to: ["p1"], note: "تعلّم السويتش مكان PC1 من السؤال، فيرسل الردّ إلى منفذه فقط." },
          { at: "p1", to: ["sw"], message: "Echo Request", fields: packet(M1, M2, "192.168.1.10", "192.168.1.11", 128), note: "الآن يعرف PC1 عنوان MAC، فيرسل ping." },
          { at: "sw", to: ["p2"], note: "وصل الطلب مباشرةً بلا راوتر. ويعود الردّ بالطريق نفسها.", end: "delivered" },
        ],
      },
      {
        id: "bad", label: "خلل: PC3 بلا عنوان",
        steps: [
          { at: "p1", to: ["sw"], message: "سؤال ARP", fields: ARP_LAN("192.168.1.12"), note: "كُتب عنوان PC3 ولم يُحفظ. PC1 يسأل: من صاحب 192.168.1.12؟" },
          { at: "sw", to: ["p2", "p3"], note: "السؤال يصل إلى الجهازين، فالكوابل سليمة." },
          { at: "p3", note: "لا أحد يردّ: لا جهاز في الشبكة يحمل هذا العنوان. يفشل ping قبل أن يُرسل. افتح إعداد PC3 واقرأ العنوان المحفوظ.", ask: ask("ينجح ping من PC1 إلى PC2 ويفشل إلى PC3. أين نبدأ البحث؟", ["في عنوان PC3 وكابله", "في عنوان PC1", "نضيف راوترًا"], 0, "نجاح PC2 يثبت أن PC1 والسويتش سليمان، فيبقى طرف PC3."), end: "dropped" },
        ],
      },
    ],
    limits: "أرقام المنافذ لا تظهر، لأن أيّ منفذ في السويتش يصلح هنا. عناوين MAC للمثال.",
  });

const portsV = (rows: string[][], mark?: number) => table("منافذ SW1", ["المنفذ", "الجهاز", "VLAN"], rows, mark);
const VPORTS = [["f0/1", "PC1", "10"], ["f0/2", "PC2", "10"], ["f0/3", "PC3", "20"], ["f0/4", "PC4", "20"]];
const VBAD = [["f0/1", "PC1", "10"], ["f0/2", "PC2", "1"], ["f0/3", "PC3", "20"], ["f0/4", "PC4", "20"]];
const vlan = target("m29-l01-p02", "vlan", "قسمان على سويتش واحد",
  "جهازان في كل VLAN، وكل جهاز على منفذه. شاهد حدود كل قسم، ثم خللًا في منفذ واحد.",
  "السويتش SW1 في الوسط. في VLAN 10: الجهاز PC1 بالعنوان 192.168.10.1 على f0/1، والجهاز PC2 بالعنوان 192.168.10.2 على f0/2. في VLAN 20: الجهاز PC3 بالعنوان 192.168.10.3 على f0/3، والجهاز PC4 بالعنوان 192.168.10.4 على f0/4. القناع ‎/24. البث من PC1 يصل إلى PC2 فقط.",
  {
    height: 215,
    zones: [{ label: "VLAN 10", x: 4, y: 6, w: 112, h: 203 }, { label: "VLAN 20", x: 244, y: 6, w: 112, h: 203 }],
    nodes: [
      { id: "p1", kind: "pc", label: "PC1", sub: ["192.168.10.1/24"], x: 60, y: 62 },
      { id: "p2", kind: "pc", label: "PC2", sub: ["192.168.10.2/24"], x: 60, y: 160 },
      { id: "sw", kind: "switch", label: "SW1", x: 180, y: 104 },
      { id: "p3", kind: "pc", label: "PC3", sub: ["192.168.10.3/24"], x: 300, y: 62 },
      { id: "p4", kind: "pc", label: "PC4", sub: ["192.168.10.4/24"], x: 300, y: 160 },
    ],
    links: [{ a: "sw", b: "p1", aPort: "f0/1" }, { a: "sw", b: "p2", aPort: "f0/2" }, { a: "sw", b: "p3", aPort: "f0/3" }, { a: "sw", b: "p4", aPort: "f0/4" }],
    scenarios: [
      {
        id: "ok", label: "من PC1 إلى PC2",
        steps: [
          { at: "p1", to: ["sw"], message: "سؤال ARP", fields: ARP_LAN("192.168.10.2"), note: "PC1 يسأل عن PC2 برسالة بث. الإطار يدخل من f0/1، وهذا المنفذ في VLAN 10.", table: portsV(VPORTS, 0) },
          { at: "sw", to: ["p2"], note: "البث يخرج من منافذ VLAN 10 فقط. لا يصل شيء إلى PC3 و PC4، مع أن العناوين الأربعة من شبكة واحدة. هذا الفصل من أهداف التمرين.", table: portsV(VPORTS, 1), ask: ask("كل العناوين تبدأ بـ 192.168.10. إلى من يصل السؤال؟", ["إلى الأجهزة الثلاثة", "إلى PC2 فقط", "إلى PC3 و PC4"], 1, "السويتش ينظر إلى VLAN المنفذ، لا إلى عنوان IP.") },
          { at: "p2", to: ["sw"], message: "ردّ ARP", fields: fields([[srcMac, M2], [dstMac, M1]]), note: "PC2 يردّ، والإطار يدخل من f0/2 في VLAN 10.", table: portsV(VPORTS, 1) },
          { at: "sw", to: ["p1"], note: "عرف PC1 عنوان MAC، فينجح ping بين الجهازين.", end: "delivered" },
        ],
      },
      {
        id: "bad", label: "خلل: منفذ بقي في VLAN 1",
        steps: [
          { at: "p1", to: ["sw"], message: "سؤال ARP", fields: ARP_LAN("192.168.10.2"), note: "الكوابل والعناوين صحيحة. لكن المنفذ f0/2 نُسي وبقي في VLAN 1." },
          { at: "sw", note: "السؤال دخل في VLAN 10. يبحث SW1 عن منافذ أخرى في VLAN 10.", table: portsV(VBAD, 1), ask: ask("هل يصل السؤال إلى PC2؟", ["نعم، الكابل موصول", "لا، منفذه في VLAN أخرى"], 1, "f0/2 في VLAN 1، فلا يخرج منه بث VLAN 10.") },
          { at: "sw", note: "لا منفذ آخر في VLAN 10، فلا يخرج السؤال من أيّ منفذ. اعرض جدول VLAN في السويتش، وقارن كل منفذ بالرسم أعلاه.", table: portsV(VBAD), end: "dropped" },
        ],
      },
    ],
    limits: "عناوين MAC للمثال.",
  });

const R_OK = [["C", "192.168.1.0/24", "g0/0"], ["C", "192.168.2.0/24", "g0/1"]];
const RF = (changed: readonly string[] = []) => changed.length ? packet(R1M, M2, "192.168.1.10", "192.168.2.10", 127, changed) : packet(M1, R0, "192.168.1.10", "192.168.2.10", 128);
const routed = target("m29-l02-p01", "router", "راوتر بين شبكتين",
  "لكل شبكة سويتش ومنفذ في الراوتر. السطر GW تحت الحاسوب هو بوابته. تتبّع رزمة تعبر الراوتر، ثم ابحث عن خلل.",
  "R1 في الوسط: المنفذ g0/0 بالعنوان 192.168.1.1 إلى SW1، والمنفذ g0/1 بالعنوان 192.168.2.1 إلى SW2. PC1 على SW1 بالعنوان 192.168.1.10 وبوابته 192.168.1.1. PC2 على SW2 بالعنوان 192.168.2.10 وبوابته 192.168.2.1. القناع ‎/24. الراوتر ينقل الرزمة ويغيّر عنواني MAC ويُنقص TTL.",
  {
    height: 185,
    nodes: [
      { id: "r1", kind: "router", label: "R1", sub: ["g0/0 192.168.1.1/24", "g0/1 192.168.2.1/24"], x: 180, y: 38 },
      { id: "s1", kind: "switch", label: "SW1", x: 52, y: 38 },
      { id: "s2", kind: "switch", label: "SW2", x: 308, y: 38 },
      { id: "p1", kind: "pc", label: "PC1", sub: ["192.168.1.10/24", "GW 192.168.1.1"], x: 52, y: 125 },
      { id: "p2", kind: "pc", label: "PC2", sub: ["192.168.2.10/24", "GW 192.168.2.1"], x: 308, y: 125 },
    ],
    links: [{ a: "r1", b: "s1", aPort: "g0/0" }, { a: "r1", b: "s2", aPort: "g0/1" }, { a: "s1", b: "p1" }, { a: "s2", b: "p2" }],
    scenarios: [
      {
        id: "ok", label: "من PC1 إلى PC2",
        steps: [
          { at: "p1", to: ["s1"], message: "Echo Request", fields: RF(), note: "192.168.2.10 في شبكة أخرى، فيضع PC1 في الإطار MAC البوابة 192.168.1.1." },
          { at: "s1", to: ["r1"], note: "SW1 يمرّر الإطار إلى الراوتر ولا يغيّر فيه شيئًا." },
          { at: "r1", to: ["s2"], message: "Echo Request", fields: RF(HOP), note: "الشبكة 192.168.2.0 متصلة بالمنفذ g0/1. يُخرج R1 الرزمة بعنواني MAC جديدين، و TTL أقلّ بواحد.", table: routes("R1", R_OK, 1), ask: ask("ما الذي يبقى كما هو بعد الراوتر؟", ["عنوانا IP", "عنوانا MAC", "TTL"], 0, "عنوانا IP يبقيان من البداية إلى النهاية. MAC يتغيّر في كل شبكة.") },
          { at: "s2", to: ["p2"], note: "وصل الطلب. يعود الردّ عبر بوابة PC2، وهي 192.168.2.1.", end: "delivered" },
        ],
      },
      {
        id: "bad", label: "خلل: منفذ مطفأ",
        steps: [
          { at: "p1", to: ["s1"], message: "Echo Request", fields: RF(), note: "كُتب عنوان المنفذ g0/1 صحيحًا، لكن المنفذ بقي مطفأً." },
          { at: "s1", to: ["r1"], note: "الرزمة تصل إلى R1 كالمعتاد، فطرف PC1 سليم." },
          { at: "r1", note: "المنفذ المطفأ لا يضيف شبكته إلى جدول التوجيه. لا سطر للشبكة 192.168.2.0، فتُحذف الرزمة. افحص حالة منافذ R1.", table: routes("R1", [R_OK[0]]), ask: ask("ينجح ping من PC1 إلى 192.168.1.1 ويفشل إلى 192.168.2.1. أين نبحث؟", ["في بوابة PC1", "في المنفذ g0/1 على R1", "في كابل PC1"], 1, "الوصول إلى 192.168.1.1 يثبت أن PC1 و SW1 و g0/0 تعمل. العنوان الثاني على الراوتر نفسه."), end: "dropped" },
        ],
      },
    ],
    limits: "لا تظهر أسئلة ARP. منافذ السويتشين لا تظهر، لأن أيّ منفذ يصلح. عناوين MAC للمثال.",
  });

const S1 = "192.168.10.10", S2 = "192.168.20.10";
const stickF = (tagv: string, changed: string[] = [], out = false) => out ? packet(R0, M2, S1, S2, 127, changed, [[TAG, tagv]]) : packet(M1, R0, S1, S2, 128, changed, [[TAG, tagv]]);
const subifs = (mark?: number) => table("واجهات R1", ["الواجهة", "VLAN", "العنوان"], [["g0/0.10", "10", "192.168.10.1"], ["g0/0.20", "20", "192.168.20.1"]], mark);
const roas = target("m29-l02-p02", "roas", "Router on a Stick",
  "كابل واحد بين SW1 و R1 يحمل الشبكتين. راقب العلامة على الإطار، ثم ابحث عن خلل.",
  "PC1 في VLAN 10 على f0/1 بالعنوان 192.168.10.10 وبوابته 192.168.10.1. PC2 في VLAN 20 على f0/2 بالعنوان 192.168.20.10 وبوابته 192.168.20.1. المنفذ g0/1 في SW1 هو Trunk إلى g0/0 في R1. في R1 واجهتان: g0/0.10 بالعنوان 192.168.10.1 و g0/0.20 بالعنوان 192.168.20.1. القناع ‎/24. الرزمة تذهب إلى R1 بعلامة 10 وتعود على الكابل نفسه بعلامة 20.",
  {
    height: 210,
    zones: [{ label: "VLAN 10", x: 2, y: 4, w: 108, h: 98 }, { label: "VLAN 20", x: 2, y: 108, w: 108, h: 98 }],
    nodes: [
      { id: "p1", kind: "pc", label: "PC1", sub: ["192.168.10.10/24", "GW 192.168.10.1"], x: 56, y: 44 },
      { id: "p2", kind: "pc", label: "PC2", sub: ["192.168.20.10/24", "GW 192.168.20.1"], x: 56, y: 144 },
      { id: "sw", kind: "switch", label: "SW1", x: 176, y: 88 },
      { id: "r1", kind: "router", label: "R1", sub: ["g0/0.10", "192.168.10.1/24", "g0/0.20", "192.168.20.1/24"], x: 307, y: 88 },
    ],
    links: [{ a: "sw", b: "p1", aPort: "f0/1" }, { a: "sw", b: "p2", aPort: "f0/2" }, { a: "sw", b: "r1", kind: "trunk", aPort: "g0/1", bPort: "g0/0", label: "Trunk" }],
    scenarios: [
      {
        id: "ok", label: "من PC1 إلى PC2",
        steps: [
          { at: "p1", to: ["sw"], message: "Echo Request", fields: stickF("—"), note: "PC2 في شبكة أخرى، فيرسل PC1 الإطار إلى البوابة 192.168.10.1، بلا علامة." },
          { at: "sw", to: ["r1"], message: "Echo Request", fields: stickF("10", [TAG]), note: "دخل الإطار من f0/1 في VLAN 10، فيضيف SW1 علامة 10 قبل إرساله على Trunk." },
          { at: "r1", note: "العلامة 10 تدلّ على الواجهة g0/0.10. والوجهة 192.168.20.10 في شبكة الواجهة g0/0.20.", table: subifs(1), ask: ask("بأيّ علامة يعود الإطار إلى SW1؟", ["10", "20", "بلا علامة"], 1, "يخرج من g0/0.20، وهي واجهة VLAN 20.") },
          { at: "r1", to: ["sw"], message: "Echo Request", fields: stickF("20", [...HOP, TAG], true), note: "يخرج على الكابل نفسه بعلامة 20، وبعنواني MAC جديدين، و TTL أقلّ بواحد.", table: subifs(1) },
          { at: "sw", to: ["p2"], message: "Echo Request", fields: stickF("—", [TAG], true), note: "SW1 ينزع العلامة ويرسل الإطار من f0/2 إلى PC2.", end: "delivered" },
        ],
      },
      {
        id: "bad", label: "خلل: f0/2 في VLAN 1",
        steps: [
          { at: "p1", to: ["sw"], message: "Echo Request", fields: stickF("—"), note: "كل شيء صحيح، إلا المنفذ f0/2: بقي في VLAN 1." },
          { at: "sw", to: ["r1"], message: "Echo Request", fields: stickF("10", [TAG]), note: "تصل الرزمة إلى R1 بعلامة 10 كالمعتاد." },
          { at: "r1", to: ["sw"], message: "سؤال ARP", fields: fields([[srcMac, R0], [dstMac, BROADCAST], ["ARP", "Who has 192.168.20.10?"], [TAG, "20"]]), note: "قبل أن يرسل الرزمة، يسأل R1 عن MAC الجهاز PC2 برسالة بث في VLAN 20." },
          { at: "sw", note: "لا جهاز على منفذ في VLAN 20، فلا يصل السؤال إلى PC2 ولا يعود ردّ. اعرض جدول VLAN في SW1 وافحص مكان f0/2.", table: table("منافذ SW1", ["المنفذ", "الجهاز", "VLAN"], [["f0/1", "PC1", "10"], ["f0/2", "PC2", "1"], ["g0/1", "R1", "Trunk"]], 1), ask: ask("ينجح ping من PC1 إلى 192.168.20.1 ويفشل إلى PC2. أين نبحث؟", ["في طرف PC2: منفذه وعنوانه", "في واجهات R1", "في وصلة Trunk"], 0, "192.168.20.1 عنوان على R1. الوصول إليه يثبت أن Trunk والواجهتين تعمل."), end: "dropped" },
        ],
      },
    ],
    limits: "في الحالة الأولى لا تظهر أسئلة ARP. عناوين MAC للمثال.",
  });

const dhcpF = (type: string, more: [string, string][]) => fields([["DHCP", type], ...more]);
const dhcp = target("m29-l03-p01", "dhcp", "الراوتر يوزّع العناوين",
  "الحواسيب بلا عناوين مكتوبة: كلها على DHCP. شاهد كيف يأخذ PC1 عنوانه، ثم ابحث عن خلل.",
  "R1 موصول بـ SW1 من المنفذ g0/0 وعنوانه 192.168.1.1 بالقناع ‎/24. على SW1 ثلاثة حواسيب PC1 و PC2 و PC3 في وضع DHCP. المجموعة LAN في R1 توزّع من الشبكة 192.168.1.0 وتعطي البوابة 192.168.1.1. يطلب الحاسوب بـ Discover، ويعرض R1 بـ Offer، ثم Request و ACK.",
  {
    height: 180,
    nodes: [
      { id: "r1", kind: "router", label: "R1", sub: ["192.168.1.1/24", "Pool: LAN"], x: 56, y: 38 },
      { id: "sw", kind: "switch", label: "SW1", x: 200, y: 38 },
      { id: "p1", kind: "pc", label: "PC1", sub: ["DHCP"], x: 80, y: 135 },
      { id: "p2", kind: "pc", label: "PC2", sub: ["DHCP"], x: 200, y: 135 },
      { id: "p3", kind: "pc", label: "PC3", sub: ["DHCP"], x: 312, y: 135 },
    ],
    links: [{ a: "r1", b: "sw", aPort: "g0/0" }, { a: "sw", b: "p1" }, { a: "sw", b: "p2" }, { a: "sw", b: "p3" }],
    scenarios: [
      {
        id: "ok", label: "PC1 يأخذ عنوانًا",
        steps: [
          { at: "p1", to: ["sw"], message: "Discover", fields: dhcpF("Discover", [[srcIp, "0.0.0.0"], [dstIp, "255.255.255.255"]]), note: "PC1 لا يملك عنوانًا، فيسأل الجميع: هل يوجد خادم DHCP؟" },
          { at: "sw", to: ["r1", "p2", "p3"], note: "الرسالة بث، فتصل إلى R1 وإلى الحاسوبين. الحاسوبان يهملانها." },
          { at: "r1", to: ["sw"], message: "Offer", fields: dhcpF("Offer", [["Network", "192.168.1.0 /24"], ["Default Gateway", "192.168.1.1"]]), note: "R1 يختار عنوانًا غير مستعمل من المجموعة LAN ويعرضه مع القناع والبوابة.", ask: ask("ماذا يعرض R1 على PC1؟", ["عنوان IP فقط", "عنوانًا وقناعًا وبوابة", "عنوان MAC جديدًا"], 1, "المجموعة فيها الشبكة والبوابة، فيأخذ الحاسوب إعداده كاملًا.") },
          { at: "sw", to: ["p1"], note: "العرض وصل إلى PC1." },
          { at: "p1", to: ["sw"], message: "Request", fields: dhcpF("Request", [["Default Gateway", "192.168.1.1"]]), note: "PC1 يطلب العنوان المعروض. السويتش يمرّر الطلب إلى R1، فيردّ R1 بالموافقة." },
          { at: "sw", to: ["p1"], message: "ACK من R1", fields: dhcpF("ACK", [["Network", "192.168.1.0 /24"], ["Default Gateway", "192.168.1.1"]]), note: "وصلت الموافقة. صار لـ PC1 عنوان من الشبكة 192.168.1.0. وكل حاسوب يكرّر الخطوات لنفسه.", end: "delivered" },
        ],
      },
      {
        id: "bad", label: "خلل: شبكة المجموعة خاطئة",
        steps: [
          { at: "p1", to: ["sw"], message: "Discover", fields: dhcpF("Discover", [[srcIp, "0.0.0.0"], [dstIp, "255.255.255.255"]]), note: "كُتبت في المجموعة LAN شبكة لا ينتمي إليها المنفذ g0/0." },
          { at: "sw", to: ["r1", "p2", "p3"], note: "الطلب يصل إلى R1، فالكوابل والمنفذ سليمة." },
          { at: "r1", note: "جاء الطلب من g0/0 وعنوانه 192.168.1.1. لا مجموعة لهذه الشبكة، فلا يعرض R1 شيئًا. قارن شبكة المجموعة بعنوان المنفذ.", ask: ask("لم يصل عرض إلى PC1. ما العنوان الذي قد تراه فيه؟", ["عنوانًا يبدأ بـ 169.254", "192.168.1.1", "255.255.255.255"], 0, "الجهاز الذي لا يجد خادم DHCP يعطي نفسه عنوانًا يبدأ بـ 169.254، ولا بوابة له."), end: "dropped" },
        ],
      },
    ],
    limits: "طريق Request و ACK بين SW1 و R1 مختصر.",
  });

const wifiSteps = (note: string): NetFlowScenario["steps"] => [
  { at: "ap", to: ["l1"], message: "Beacon", fields: fields([["SSID", "SCHOOL"], ["Security", "WPA2"]]), note: "نقطة الوصول AP1 تعلن اسم الشبكة ونوع الحماية." },
  { at: "l1", to: ["ap"], message: "طلب اتصال", fields: fields([["SSID", "SCHOOL"], ["Security", "WPA2"]]), note },
];
const wifi = target("m29-l03-p02", "wifi", "نقطة وصول ولابتوب",
  "اللابتوب يصل بالهواء، والحاسوب بالكابل، والشبكة واحدة. تتبّع ping بينهما، ثم ابحث عن خلل.",
  "نقطة الوصول AP1 والحاسوب PC1 موصولان بـ SW1 بكابل. اللابتوب LAP1 يتصل لاسلكيًا بـ AP1. اسم الشبكة SCHOOL والأمان WPA2. عنوان LAP1 هو 192.168.1.20 وعنوان PC1 هو 192.168.1.10 والقناع ‎/24. نقطة الوصول تنقل الرسالة من الهواء إلى الكابل.",
  {
    height: 180,
    nodes: [
      { id: "l1", kind: "laptop", label: "LAP1", sub: ["192.168.1.20/24"], x: 52, y: 40 },
      { id: "ap", kind: "ap", label: "AP1", sub: ["SSID: SCHOOL", "WPA2"], x: 172, y: 40 },
      { id: "sw", kind: "switch", label: "SW1", x: 300, y: 40 },
      { id: "p1", kind: "pc", label: "PC1", sub: ["192.168.1.10/24"], x: 300, y: 130 },
    ],
    links: [{ a: "l1", b: "ap", kind: "wifi", label: "Wi-Fi" }, { a: "ap", b: "sw" }, { a: "sw", b: "p1" }],
    scenarios: [
      {
        id: "ok", label: "من LAP1 إلى PC1",
        steps: [
          ...wifiSteps("LAP1 يطلب الاتصال، ويثبت أنه يعرف كلمة المرور من دون أن يرسلها في الهواء."),
          { at: "l1", to: ["ap"], message: "Echo Request", fields: fields([[srcIp, "192.168.1.20"], [dstIp, "192.168.1.10"]]), note: "نجح الاتصال. الآن يرسل LAP1 طلب ping مشفّرًا في الهواء." },
          { at: "ap", to: ["sw"], note: "AP1 تفكّ تشفير Wi-Fi وتنقل الرسالة إلى الكابل.", ask: ask("هل تغيّر AP1 عنوان IP الذي في الرسالة؟", ["نعم، تضع عنوانها", "لا، تنقل الرسالة فقط"], 1, "نقطة الوصول تصل الهواء بالكابل في الشبكة نفسها، وليست راوترًا.") },
          { at: "sw", to: ["p1"], note: "وصل الطلب إلى PC1، ويعود الردّ بالطريق نفسها.", end: "delivered" },
        ],
      },
      {
        id: "bad", label: "خلل: لا عنوان على Wi-Fi",
        steps: [
          ...wifiSteps("كلمة المرور صحيحة، فينجح الاتصال اللاسلكي."),
          { at: "l1", note: "لم يُكتب العنوان 192.168.1.20 على محوّل Wi-Fi، فلا يعرف LAP1 أن PC1 في شبكته، ولا يستطيع أن يرسل إليه. افتح إعداد العناوين واختر محوّل Wi-Fi.", ask: ask("يظهر LAP1 متصلًا بـ SCHOOL، ويفشل ping إلى PC1. ماذا نفحص أوّلًا؟", ["كلمة المرور", "اسم الشبكة SSID", "عنوان IP على محوّل Wi-Fi"], 2, "الاتصال نجح، فالاسم وكلمة المرور صحيحان. الخطوة التالية هي العنوان."), end: "dropped" },
        ],
      },
    ],
    limits: "تبادل الرسائل في WPA2 مختصر في خطوة واحدة، ولا تظهر أسئلة ARP.",
  });

const app = (src: string, dst: string, port: string, more: [string, string][]) => fields([[srcIp, src], [dstIp, dst], ["Port", port], ...more]);
const PC = "192.168.1.10", SRV = "192.168.1.100";
const dnsSteps: NetFlowScenario["steps"] = [
  { at: "p1", to: ["sw"], message: "سؤال DNS", fields: app(PC, SRV, "UDP 53", [["Name", "www.school.local"]]), note: "PC1 يسأل خادم الأسماء المكتوب في إعداده: ما عنوان www.school.local؟" },
  { at: "sw", to: ["srv"], note: "SW1 يمرّر السؤال إلى SRV1." },
  { at: "srv", to: ["sw"], message: "جواب DNS", fields: app(SRV, PC, "UDP 53", [["Address", SRV]]), note: "في SRV1 سجلّ لهذا الاسم، فيردّ بالعنوان 192.168.1.100." },
];
const web = target("m29-l03-p03", "web", "خادم ويب وأسماء",
  "خادم واحد يقدّم خدمتين: DNS للاسم و HTTP للصفحة. تتبّع فتح الموقع، ثم ابحث عن خلل.",
  "PC1 و SRV1 موصولان بـ SW1. عنوان PC1 هو 192.168.1.10 وخادم DNS المكتوب فيه 192.168.1.100. عنوان SRV1 هو 192.168.1.100 وعليه خدمتا DNS و HTTP. القناع ‎/24. يسأل PC1 عن الاسم www.school.local أوّلًا، ثم يطلب الصفحة من العنوان الذي عرفه.",
  {
    height: 105,
    nodes: [
      { id: "p1", kind: "pc", label: "PC1", sub: ["192.168.1.10/24", "DNS 192.168.1.100"], x: 60, y: 38 },
      { id: "sw", kind: "switch", label: "SW1", x: 180, y: 38 },
      { id: "srv", kind: "server", label: "SRV1", sub: ["192.168.1.100/24", "DNS + HTTP"], x: 300, y: 38 },
    ],
    links: [{ a: "p1", b: "sw" }, { a: "sw", b: "srv" }],
    scenarios: [
      {
        id: "ok", label: "فتح الموقع باسمه",
        steps: [
          ...dnsSteps,
          { at: "sw", to: ["p1"], note: "عرف PC1 العنوان. لم تُطلب الصفحة بعد.", ask: ask("إلى أيّ عنوان يرسل PC1 طلب الصفحة؟", ["إلى الاسم www.school.local", "إلى 192.168.1.100", "إلى عنوان SW1"], 1, "الرزمة تحمل عنوان IP لا اسمًا. لذلك جاء DNS أوّلًا.") },
          { at: "p1", to: ["sw"], message: "طلب HTTP", fields: app(PC, SRV, "TCP 80", [["Host", "www.school.local"]]), note: "المتصفح يطلب الصفحة من الخادم على المنفذ 80." },
          { at: "sw", to: ["srv"], note: "وصل الطلب إلى خدمة HTTP، فيرسل SRV1 الصفحة ويعرضها المتصفح.", end: "delivered" },
        ],
      },
      {
        id: "bad", label: "خلل: خدمة HTTP متوقّفة",
        steps: [
          ...dnsSteps,
          { at: "sw", to: ["p1"], note: "الاسم تحوّل إلى عنوان، فخدمة DNS سليمة." },
          { at: "p1", to: ["sw"], message: "طلب HTTP", fields: app(PC, SRV, "TCP 80", [["Host", "www.school.local"]]), note: "المتصفح يحاول فتح اتصال على المنفذ 80، والسويتش يمرّر المحاولة إلى SRV1." },
          { at: "srv", note: "لا خدمة تعمل على المنفذ 80، فيرفض SRV1 الاتصال ولا تُفتح الصفحة. افحص الخدمات في SRV1.", ask: ask("هل ينجح ping من PC1 إلى 192.168.1.100 الآن؟", ["نعم", "لا"], 0, "الخادم يعمل وعنوانه صحيح. ping يفحص الطريق إلى الجهاز، ولا يفحص خدمة HTTP."), end: "dropped" },
        ],
      },
    ],
    limits: "فتح اتصال TCP مختصر، ومنفذ الحاسوب لا يظهر.",
  });

// ── m30: two sites and a serial link ────────────────────────────────────────────────────────────────────────────
const WAN: Pick<NetFlowConfig, "height" | "nodes" | "links"> = {
  height: 165,
  nodes: [
    { id: "p1", kind: "pc", label: "PC1", sub: ["192.168.1.10/24", "GW 192.168.1.1"], x: 52, y: 38 },
    { id: "r1", kind: "router", label: "R1", sub: ["192.168.1.1/24", "10.0.0.1/30"], x: 154, y: 38 },
    { id: "r2", kind: "router", label: "R2", sub: ["192.168.2.1/24", "10.0.0.2/30"], x: 312, y: 38 },
    { id: "p2", kind: "pc", label: "PC2", sub: ["192.168.2.10/24", "GW 192.168.2.1"], x: 150, y: 108 },
  ],
  links: [{ a: "p1", b: "r1", bPort: "g0/0" }, { a: "r1", b: "r2", aPort: "s0/0/0", bPort: "s0/0/0" }, { a: "r2", b: "p2", aPort: "g0/0" }],
};
const WAN_TEXT = "PC1 بالعنوان 192.168.1.10 موصول بالمنفذ g0/0 في R1، وعنوان المنفذ 192.168.1.1. PC2 بالعنوان 192.168.2.10 موصول بالمنفذ g0/0 في R2، وعنوان المنفذ 192.168.2.1. القناع ‎/24. بين الراوترين كابل تسلسلي من s0/0/0 بالعنوان 10.0.0.1 إلى s0/0/0 بالعنوان 10.0.0.2 والقناع ‎/30. ";
const WAN_LIMITS = "عنوان كل منفذ مكتوب تحت راوتره: 192.168 للمنفذ g0/0، و 10.0.0 للمنفذ s0/0/0. عناوين MAC لا تظهر، والوصلة التسلسلية لا تستعملها.";
const N1 = "192.168.1.10", N2 = "192.168.2.10";
const c1 = [["C", "192.168.1.0/24", "g0/0"], ["C", "10.0.0.0/30", "s0/0/0"]], c2 = [["C", "192.168.2.0/24", "g0/0"], ["C", "10.0.0.0/30", "s0/0/0"]];
const t1 = (code: string) => routes("R1", [...c1, [code, "192.168.2.0/24", "10.0.0.2"]], 2), t2 = (code: string) => routes("R2", [...c2, [code, "192.168.1.0/24", "10.0.0.1"]], 2);
const go = (at: string, to: string, t: number, note: string, more: Partial<NetFlowScenario["steps"][number]> = {}) => ({ at, to: [to], message: "Echo Request", fields: ipf(N1, N2, t, t < 128 ? [ttl] : []), note, ...more });
const back = (at: string, to: string, t: number, note: string, more: Partial<NetFlowScenario["steps"][number]> = {}) => ({ at, to: [to], message: "Echo Reply", fields: ipf(N2, N1, t, t < 128 ? [ttl] : []), note, ...more });

const statics = target("m30-l01-p01", "static", "شبكتان ورابط تسلسلي",
  "الرزمة تحتاج طريقًا في الذهاب وطريقًا في العودة. تتبّعها ذهابًا وإيابًا، ثم ابحث عن خلل.",
  WAN_TEXT + "R1 يصل إلى الشبكة البعيدة بمسار ثابت (S) عبر 10.0.0.2، و R2 بمسار ثابت عبر 10.0.0.1.",
  {
    ...WAN,
    scenarios: [
      {
        id: "ok", label: "ping ذهابًا وإيابًا",
        steps: [
          go("p1", "r1", 128, "PC2 في شبكة أخرى، فيرسل PC1 الرزمة إلى بوابته."),
          go("r1", "r2", 127, "R1 يجد سطرًا ثابتًا (S) للشبكة 192.168.2.0، فيرسل على الكابل التسلسلي.", { table: t1("S") }),
          go("r2", "p2", 126, "الشبكة متصلة بـ R2 مباشرةً، فيوصل الطلب.", { table: routes("R2", [...c2, ["S", "192.168.1.0/24", "10.0.0.1"]], 0) }),
          back("p2", "r2", 128, "PC2 يردّ. الردّ رزمة جديدة وجهتها 192.168.1.10."),
          back("r2", "r1", 127, "R2 يحتاج هو أيضًا سطرًا للشبكة البعيدة.", { table: t2("S"), ask: ask("أيّ سطر يستعمله R2 للردّ؟", ["S 192.168.1.0/24", "C 192.168.2.0/24", "C 10.0.0.0/30"], 0, "وجهة الردّ 192.168.1.10، وهي في الشبكة 192.168.1.0/24.") }),
          back("r1", "p1", 126, "وصل الردّ، فينجح ping.", { end: "delivered" }),
        ],
      },
      {
        id: "bad", label: "خلل: الرابط متوقّف",
        steps: [
          go("p1", "r1", 128, "المساران مكتوبان صحيحين على الراوترين، لكن المنفذ s0/0/0 في R2 بقي مطفأً."),
          { at: "r1", note: "الطرف الآخر مطفأ، فيتوقّف المنفذ s0/0/0 في R1 أيضًا، وتختفي شبكته من الجدول.", table: routes("R1", [c1[0]]), ask: ask("كُتب المسار الثابت صحيحًا. هل يظهر سطر S في جدول R1؟", ["نعم، كل ما نكتبه يظهر", "لا، الطريق إلى 10.0.0.2 غير موجود"], 1, "الراوتر يعرض المسار الثابت فقط حين يستطيع الوصول إلى الراوتر التالي.") },
          { at: "r1", note: "لا سطر للشبكة 192.168.2.0، فيحذف R1 الرزمة. افحص حالة المنفذين التسلسليين أوّلًا، ثم المسارات.", table: routes("R1", [c1[0]]), end: "dropped" },
        ],
      },
    ],
    limits: WAN_LIMITS,
  });

const rip = target("m30-l01-p02", "rip", "راوتران يتبادلان بـ RIP",
  "الشبكة نفسها، لكن الراوترين يتعلّمان الطريق وحدهما. شاهد ما يرسله كل راوتر، ثم ابحث عن خلل.",
  WAN_TEXT + "كل راوتر يخبر الآخر بشبكته المحلية في رسالة RIP الإصدار 2، فيظهر عند الآخر سطر R على بُعد قفزة واحدة.",
  {
    ...WAN,
    scenarios: [
      {
        id: "ok", label: "تبادل ثم ping",
        steps: [
          { at: "r1", to: ["r2"], message: "RIPv2 من R1", fields: fields([[dstIp, "224.0.0.9"], ["Network", "192.168.1.0/24"], ["Metric", "1"]]), note: "R1 يعلن شبكته المحلية. يعيد الإعلان كل 30 ثانية." },
          { at: "r2", to: ["r1"], message: "RIPv2 من R2", fields: fields([[dstIp, "224.0.0.9"], ["Network", "192.168.2.0/24"], ["Metric", "1"]]), note: "R2 يعلن شبكته أيضًا. وصار في جدوله سطر R للشبكة 192.168.1.0.", table: t2("R") },
          { at: "r1", note: "R1 يضيف سطر R للشبكة 192.168.2.0 عبر 10.0.0.2.", table: t1("R"), ask: ask("كم قفزة بين R1 والشبكة 192.168.2.0؟", ["0", "1", "2"], 1, "راوتر واحد على الطريق بعد R1، وهو R2.") },
          go("p1", "r1", 128, "الآن يرسل PC1 طلب ping إلى PC2."),
          go("r1", "r2", 127, "R1 يستعمل السطر الذي تعلّمه.", { table: t1("R") }),
          go("r2", "p2", 126, "وصل الطلب. ويعود الردّ لأن R2 تعلّم شبكة PC1.", { end: "delivered" }),
        ],
      },
      {
        id: "bad", label: "خلل: شبكة لم تُعلن",
        steps: [
          { at: "r1", to: ["r2"], message: "RIPv2 من R1", fields: fields([[dstIp, "224.0.0.9"], ["Network", "192.168.1.0/24"], ["Metric", "1"]]), note: "RIP يعمل على الراوترين، و R1 يعلن شبكته." },
          { at: "r2", note: "R2 أعلن شبكة الرابط فقط ونسي 192.168.2.0، فلا يخبر R1 بشيء جديد.", table: t2("R") },
          go("p1", "r1", 128, "PC1 يرسل ping إلى PC2."),
          { at: "r1", note: "لا سطر للشبكة 192.168.2.0، فيحذف R1 الرزمة. راجع الشبكات التي يعلنها كل راوتر.", table: routes("R1", c1), ask: ask("في R2 سطر R، وفي R1 لا سطر R. على أيّ راوتر ينقص الإعلان؟", ["على R1", "على R2"], 1, "كل راوتر يتعلّم ما يعلنه الآخر. R1 لم يتعلّم، فالنقص في إعلان R2."), end: "dropped" },
        ],
      },
    ],
    limits: WAN_LIMITS + " تظهر من رسائل RIP الحقول المهمّة فقط.",
  });

const hello = (at: string, to: string, name: string, more: [string, string][], note: string, extra: Partial<NetFlowScenario["steps"][number]> = {}) => ({ at, to: [to], message: "Hello من " + name, fields: fields(more), note, ...extra });
const ospf = target("m30-l01-p03", "ospf", "راوتران في المنطقة 0",
  "الشبكة نفسها مع OSPF: جيرة أوّلًا، ثم مسارات. تتبّع الترتيب، ثم ابحث عن خلل.",
  WAN_TEXT + "الراوتران في المنطقة 0. يتعارفان برسائل Hello على الرابط، ثم يتبادلان وصف شبكاتهما، فيظهر عند كل واحد سطر O للشبكة البعيدة.",
  {
    ...WAN,
    scenarios: [
      {
        id: "ok", label: "جيرة ثم ping",
        steps: [
          hello("r1", "r2", "R1", [[dstIp, "224.0.0.5"], ["Area", "0"]], "R1 يرسل Hello على الرابط التسلسلي."),
          hello("r2", "r1", "R2", [[dstIp, "224.0.0.5"], ["Area", "0"]], "R2 يرسل Hello من المنطقة نفسها. يصبحان جارين ويتبادلان وصف الشبكات.", { ask: ask("ماذا يحدث قبل أن يظهر سطر O؟", ["تنشأ الجيرة بين الراوترين", "يرسل PC1 طلب ping"], 0, "لا يتبادل الراوتران الشبكات قبل أن يصبحا جارين.") }),
          { at: "r1", note: "R1 يحسب أقصر طريق ويضيف سطر O للشبكة 192.168.2.0. و R2 يفعل مثله للشبكة 192.168.1.0.", table: t1("O") },
          go("p1", "r1", 128, "PC1 يرسل ping إلى PC2."),
          go("r1", "r2", 127, "R1 يستعمل سطر O.", { table: t1("O") }),
          go("r2", "p2", 126, "وصل الطلب، ويعود الردّ بسطر O في R2.", { end: "delivered" }),
        ],
      },
      {
        id: "bad", label: "خلل: الرابط غير معلن",
        steps: [
          hello("r2", "r1", "R2", [[dstIp, "224.0.0.5"], ["Area", "0"]], "R2 مضبوط كاملًا ويرسل Hello على الرابط."),
          { at: "r1", note: "R1 أعلن شبكته المحلية ونسي شبكة الرابط 10.0.0.0. لذلك لا يعمل OSPF على s0/0/0، ويهمل R1 رسالة Hello ولا يردّ.", ask: ask("ماذا يظهر في جدول الجيران على R2؟", ["R1 جار كامل", "لا جيران"], 1, "الجيرة تحتاج Hello من الطرفين على الرابط نفسه.") },
          go("p1", "r1", 128, "PC1 يرسل ping إلى PC2."),
          { at: "r1", note: "لا جيرة، فلا سطر O، وتُحذف الرزمة. افحص بالترتيب: الجيران، ثم الشبكات المعلنة، ثم جدول التوجيه.", table: routes("R1", c1), end: "dropped" },
        ],
      },
    ],
    limits: WAN_LIMITS + " تبادل قواعد البيانات في OSPF مختصر في خطوة.",
  });

const eigrp = target("m30-l01-p04", "eigrp", "راوتران برقم AS واحد",
  "الشبكة نفسها مع EIGRP والرقم 10 على الراوترين. تتبّع الجيرة والمسار، ثم ابحث عن خلل في العودة.",
  WAN_TEXT + "الراوتران يستعملان EIGRP بالرقم 10. يصبحان جارين، ويعلن كل واحد شبكته المحلية، فيظهر عند الآخر سطر D.",
  {
    ...WAN,
    scenarios: [
      {
        id: "ok", label: "جيرة ثم ping",
        steps: [
          hello("r1", "r2", "R1", [[dstIp, "224.0.0.10"], ["AS", "10"]], "R1 يرسل Hello وفيها الرقم 10."),
          hello("r2", "r1", "R2", [[dstIp, "224.0.0.10"], ["AS", "10"]], "الرقم نفسه عند R2، فيصبحان جارين ويتبادلان الشبكات.", { ask: ask("ما الشرط الذي تحقّق هنا؟", ["رقم AS نفسه", "العنوان نفسه", "اسم الراوتر نفسه"], 0, "لو اختلف رقم AS لبقي جدول الجيران فارغًا.") }),
          { at: "r1", note: "R1 يضيف سطر D للشبكة 192.168.2.0. و R2 يضيف سطر D للشبكة 192.168.1.0.", table: t1("D") },
          go("p1", "r1", 128, "PC1 يرسل ping إلى PC2."),
          go("r1", "r2", 127, "R1 يستعمل سطر D.", { table: t1("D") }),
          go("r2", "p2", 126, "وصل الطلب، ويعود الردّ بسطر D في R2.", { end: "delivered" }),
        ],
      },
      {
        id: "bad", label: "خلل: الردّ لا يعود",
        steps: [
          go("p1", "r1", 128, "الراوتران جاران. لكن R1 أعلن شبكة الرابط فقط ونسي 192.168.1.0."),
          go("r1", "r2", 127, "R1 تعلّم شبكة PC2 من R2، فيرسل الرزمة.", { table: t1("D") }),
          go("r2", "p2", 126, "وصل الطلب إلى PC2 فعلًا."),
          back("p2", "r2", 128, "PC2 يردّ إلى بوابته R2."),
          { at: "r2", note: "لا سطر في R2 للشبكة 192.168.1.0، فيحذف الردّ. اقرأ جدول التوجيه في الراوترين، لا في واحد.", table: routes("R2", c2), ask: ask("جدول R2 ينقصه سطر D للشبكة 192.168.1.0. على أيّ راوتر ينقص الإعلان؟", ["على R1، صاحب الشبكة", "على R2"], 0, "كل راوتر يعلن الشبكات المتصلة به، فيتعلّمها جاره."), end: "dropped" },
        ],
      },
    ],
    limits: WAN_LIMITS + " رسائل التحديث والتأكيد في EIGRP لا تظهر.",
  });

// ── m30: access lists ───────────────────────────────────────────────────────────────────────────────────────────
const ACL: Pick<NetFlowConfig, "height" | "nodes" | "links"> = {
  height: 185,
  nodes: [
    { id: "sw", kind: "switch", label: "SW1", x: 52, y: 38 },
    { id: "r1", kind: "router", label: "R1", sub: ["g0/0 192.168.1.1/24", "g0/1 192.168.2.1/24"], x: 172, y: 38 },
    { id: "srv", kind: "server", label: "SRV1", sub: ["192.168.2.100/24", "GW 192.168.2.1"], x: 302, y: 38 },
    { id: "p1", kind: "pc", label: "PC1", sub: ["192.168.1.10/24", "GW 192.168.1.1"], x: 52, y: 128 },
    { id: "p2", kind: "pc", label: "PC2", sub: ["192.168.1.20/24", "GW 192.168.1.1"], x: 170, y: 128 },
  ],
  links: [{ a: "sw", b: "r1", bPort: "g0/0" }, { a: "r1", b: "srv", aPort: "g0/1" }, { a: "sw", b: "p1" }, { a: "sw", b: "p2" }],
};
const ACL_TEXT = "SW1 موصول بالمنفذ g0/0 في R1 وعنوانه 192.168.1.1، و SRV1 موصول بالمنفذ g0/1 وعنوانه 192.168.2.1. على SW1 حاسوبان: PC1 بالعنوان 192.168.1.10 و PC2 بالعنوان 192.168.1.20، وبوابتهما 192.168.1.1. عنوان SRV1 هو 192.168.2.100 وبوابته 192.168.2.1. القناع ‎/24. ";
const A = "192.168.1.10", B = "192.168.1.20", S = "192.168.2.100";
const pkt = (src: string, proto: string) => fields([[srcIp, src], [dstIp, S], ["Protocol", proto]]);
const toR = (from: "p1" | "p2", proto: string, note: string): NetFlowScenario["steps"] => [
  { at: from, to: ["sw"], message: proto === "ICMP" ? "Echo Request" : "طلب HTTP", fields: pkt(from === "p1" ? A : B, proto), note },
  { at: "sw", to: ["r1"], note: "SW1 يمرّر الرزمة إلى المنفذ g0/0 في R1." },
];
const aclStd = target("m30-l02-p01", "acl-standard", "منع PC2 من الخادم",
  "PC1 يصل إلى الخادم و PC2 لا يصل. شاهد أين تُفحص الرزمة، ثم ابحث عن خلل في الاتجاه.",
  ACL_TEXT + "القائمة 1 على g0/1 في الاتجاه out: تمنع المصدر 192.168.1.20 وتسمح بالباقي. PC1 يصل إلى الخادم، و PC2 لا يصل.",
  {
    ...ACL,
    scenarios: [
      {
        id: "ok", label: "PC1 مسموح",
        steps: [
          ...toR("p1", "ICMP", "PC1 يرسل ping إلى الخادم."),
          { at: "r1", note: "الرزمة ستخرج من g0/1، وعليه القائمة 1 في الاتجاه out. المصدر 192.168.1.10 ليس ممنوعًا.", ask: ask("القائمة قياسية. ماذا تفحص في الرزمة؟", ["عنوان الوجهة", "عنوان المصدر فقط", "البروتوكول"], 1, "Standard ACL ترى المصدر وحده.") },
          { at: "r1", to: ["srv"], note: "الرزمة مسموحة، فتصل إلى الخادم.", end: "delivered" },
        ],
      },
      {
        id: "deny", label: "PC2 ممنوع كما نريد",
        steps: [
          ...toR("p2", "ICMP", "PC2 يرسل ping إلى الخادم."),
          { at: "r1", note: "المصدر 192.168.1.20 يطابق سطر المنع، فتُحذف الرزمة قبل g0/1. هذه نتيجة صحيحة، وهي هدف التمرين.", end: "dropped" },
        ],
      },
      {
        id: "bad", label: "خلل: PC2 ما زال يصل",
        steps: [
          ...toR("p2", "ICMP", "سطور القائمة صحيحة، لكنها وُضعت على g0/1 في الاتجاه in بدل out."),
          { at: "r1", note: "الرزمة تخرج من g0/1، والقائمة هناك تفحص الداخل إلى الراوتر فقط. لا أحد يفحص هذه الرزمة.", ask: ask("أيّ مصدر تراه القائمة على g0/1 في الاتجاه in؟", ["عنوان PC2", "عنوان الخادم 192.168.2.100"], 1, "الداخل من g0/1 يأتي من جهة الخادم. سطر المنع يخصّ PC2، فلا يطابق أبدًا.") },
          { at: "r1", to: ["srv"], note: "وصلت الرزمة وكان يجب أن تُمنع. إذا كانت السطور صحيحة ولا تمنع، فافحص المنفذ والاتجاه.", end: "delivered" },
        ],
      },
    ],
    limits: "عناوين MAC و TTL لا تظهر، لأن القائمة لا تفحصها.",
  });

const aclExt = target("m30-l02-p02", "acl-extended", "موقع مسموح و ping ممنوع",
  "الجهاز نفسه والخادم نفسه: الموقع يُفتح و ping يُمنع. شاهد الفرق، ثم ابحث عن خلل.",
  ACL_TEXT + "القائمة 100 على g0/0 في الاتجاه in: تمنع ICMP إلى الخادم وتسمح بالباقي. لذلك يفشل ping ويُفتح الموقع.",
  {
    ...ACL,
    scenarios: [
      {
        id: "ok", label: "HTTP مسموح",
        steps: [
          ...toR("p1", "TCP 80", "PC1 يطلب صفحة الخادم."),
          { at: "r1", note: "القائمة 100 تفحص الرزمة عند دخولها من g0/0. البروتوكول TCP وليس ICMP، فلا يطابق سطر المنع.", ask: ask("المصدر والوجهة نفسهما في ping وفي HTTP. كيف يفرّق R1 بينهما؟", ["من البروتوكول", "من عنوان MAC", "من سرعة الرزمة"], 0, "Extended ACL تفحص البروتوكول والمنفذ مع المصدر والوجهة.") },
          { at: "r1", to: ["srv"], note: "الرزمة مسموحة، فيرسل الخادم صفحته.", end: "delivered" },
        ],
      },
      {
        id: "deny", label: "ping ممنوع كما نريد",
        steps: [
          ...toR("p1", "ICMP", "PC1 يرسل ping إلى الخادم نفسه."),
          { at: "r1", note: "البروتوكول ICMP والوجهة 192.168.2.100: يطابقان سطر المنع، فتُحذف الرزمة عند الدخول. هذه نتيجة صحيحة، وهي هدف التمرين.", end: "dropped" },
        ],
      },
      {
        id: "bad", label: "خلل: الموقع لا يُفتح",
        steps: [
          ...toR("p2", "TCP 80", "سطر المنع كُتب للبروتوكول IP كلّه، لا لـ ICMP وحده."),
          { at: "r1", note: "TCP و ICMP كلاهما داخل IP، فيطابق طلب الصفحة سطر المنع ويُحذف. اقرأ البروتوكول في سطر المنع.", ask: ask("ping ممنوع كما نريد، والموقع لا يُفتح. ما السبب الأرجح؟", ["الخادم مطفأ", "كابل PC2 مفصول", "سطر المنع أوسع من المطلوب"], 2, "السطر منع كل ما يذهب إلى الخادم، والمطلوب منع ping وحده."), end: "dropped" },
        ],
      },
    ],
    limits: "عناوين MAC و TTL لا تظهر. فتح اتصال TCP مختصر في رزمة واحدة.",
  });

// ── m30: PAT and IPv6 ───────────────────────────────────────────────────────────────────────────────────────────
const natT = (rows: string[][], mark?: number) => table("جدول الترجمة في R1", ["Inside local", "Inside global"], rows, mark);
const NROW = [["192.168.1.10:1", "200.0.0.1:1"]];
const icmp = (src: string, dst: string, changed: string[] = []) => fields([[srcIp, src], [dstIp, dst], ["ICMP ID", "1"]], changed);
const pat = target("m30-l03-p01", "pat", "شبكة خاصة وإنترنت",
  "عنوان عام واحد لكل الشبكة. راقب عنوان المصدر عند R1، ثم ابحث عن خلل.",
  "الشبكة الخاصة: PC1 بالعنوان 192.168.1.10 و PC2 بالعنوان 192.168.1.11 على SW1، وبوابتهما 192.168.1.1 على g0/0 في R1، والقناع ‎/24. الرابط التسلسلي من s0/0/0 في R1 بالعنوان 200.0.0.1 إلى s0/0/0 في R2 بالعنوان 200.0.0.2 والقناع ‎/30. خلف R2 على g0/0 بالعنوان 8.8.8.1 الخادم SRV1 بالعنوان 8.8.8.8 وبوابته 8.8.8.1 والقناع ‎/24. R1 يبدّل العنوان الخاص بالعنوان 200.0.0.1 عند الخروج، ويعيده عند العودة.",
  {
    height: 250,
    nodes: [
      { id: "sw", kind: "switch", label: "SW1", x: 44, y: 38 },
      { id: "r1", kind: "router", label: "R1", sub: ["192.168.1.1/24", "200.0.0.1/30"], x: 154, y: 38 },
      { id: "r2", kind: "router", label: "R2", sub: ["200.0.0.2/30", "8.8.8.1/24"], x: 312, y: 38 },
      { id: "srv", kind: "server", label: "SRV1", sub: ["8.8.8.8/24", "GW 8.8.8.1"], x: 180, y: 105 },
      { id: "p1", kind: "pc", label: "PC1", sub: ["192.168.1.10/24", "GW 192.168.1.1"], x: 52, y: 195 },
      { id: "p2", kind: "pc", label: "PC2", sub: ["192.168.1.11/24", "GW 192.168.1.1"], x: 180, y: 195 },
    ],
    links: [{ a: "sw", b: "r1", bPort: "g0/0" }, { a: "r1", b: "r2", aPort: "s0/0/0", bPort: "s0/0/0" }, { a: "r2", b: "srv", aPort: "g0/0" }, { a: "sw", b: "p1" }, { a: "sw", b: "p2" }],
    scenarios: [
      {
        id: "ok", label: "PC1 إلى الإنترنت",
        steps: [
          { at: "p1", to: ["sw"], message: "Echo Request", fields: icmp("192.168.1.10", "8.8.8.8"), note: "PC1 يرسل ping إلى خادم الإنترنت. عنوان المصدر خاص." },
          { at: "sw", to: ["r1"], note: "SW1 يمرّر الرزمة إلى البوابة R1." },
          { at: "r1", to: ["r2"], message: "Echo Request", fields: icmp("200.0.0.1", "8.8.8.8", [srcIp]), note: "R1 يبدّل المصدر بعنوان المنفذ s0/0/0 ويسجّل التبديل. ثم يوصل R2 الرزمة إلى SRV1.", table: natT(NROW, 0), ask: ask("إلى أيّ عنوان يرسل SRV1 ردّه؟", ["192.168.1.10", "192.168.1.1", "200.0.0.1"], 2, "الخادم يرى عنوان المصدر بعد التبديل فقط.") },
          { at: "r2", to: ["r1"], message: "Echo Reply", fields: icmp("8.8.8.8", "200.0.0.1"), note: "عاد ردّ SRV1 عبر R2. هذا العنوان على الرابط المتصل بـ R2، فيعرف الطريق إليه." },
          { at: "r1", to: ["sw"], message: "Echo Reply", fields: icmp("8.8.8.8", "192.168.1.10", [dstIp]), note: "R1 يجد السطر في جدوله ويعيد العنوان الخاص.", table: natT(NROW, 0) },
          { at: "sw", to: ["p1"], note: "وصل الردّ إلى PC1. ولو أرسل PC2 معه لخرج بالعنوان العام نفسه وبرقم آخر.", end: "delivered" },
        ],
      },
      {
        id: "bad", label: "خلل: لا مسار افتراضي",
        steps: [
          { at: "p1", to: ["sw"], message: "Echo Request", fields: icmp("192.168.1.10", "8.8.8.8"), note: "أُعدّت الترجمة كاملة، ونُسي المسار الافتراضي في R1." },
          { at: "sw", to: ["r1"], note: "الرزمة تصل إلى R1." },
          { at: "r1", note: "لا سطر للعنوان 8.8.8.8، ولا سطر افتراضي 0.0.0.0/0، فيحذف R1 الرزمة. افحص جدول التوجيه قبل جدول الترجمة.", table: routes("R1", [["C", "192.168.1.0/24", "g0/0"], ["C", "200.0.0.0/30", "s0/0/0"]]), ask: ask("هل يسجّل R1 سطرًا جديدًا في جدول الترجمة لهذه الرزمة؟", ["نعم", "لا"], 1, "في الخروج يختار الراوتر المسار أوّلًا، ثم يترجم. بلا مسار لا تصل الرزمة إلى الترجمة."), end: "dropped" },
        ],
      },
    ],
    limits: "عنوان كل منفذ مكتوب تحت راوتره، والرابط التسلسلي هو الشبكة 200.0.0.0. طريق الرزمة بين R2 و SRV1 مختصر، و TTL لا يظهر.",
  });

const HL = "Hop Limit";
const v6 = (src: string, dst: string, hl: number, changed: string[] = []) => fields([[srcIp, src], [dstIp, dst], [HL, String(hl)]], changed);
const V1 = "2001:db8:1::10", V2 = "2001:db8:2::10";
const ipv6 = target("m30-l03-p02", "ipv6", "راوتر بين شبكتي IPv6",
  "الجزء الثالث من العنوان يفرّق بين الشبكتين: 1 عن اليسار و 2 عن اليمين. تتبّع ping، ثم ابحث عن خلل.",
  "PC1 بالعنوان 2001:db8:1::10/64 وبوابته 2001:db8:1::1 موصول بالمنفذ g0/0 في R1. PC2 بالعنوان 2001:db8:2::10/64 وبوابته 2001:db8:2::1 موصول بالمنفذ g0/1. عنوان g0/0 هو 2001:db8:1::1/64 وعنوان g0/1 هو 2001:db8:2::1/64. R1 يمرّر رزم IPv6 بين الشبكتين.",
  {
    height: 105,
    nodes: [
      { id: "p1", kind: "pc", label: "PC1", sub: ["2001:db8:1::10/64", "GW 2001:db8:1::1"], x: 57, y: 38 },
      { id: "r1", kind: "router", label: "R1", sub: ["2001:db8:1::1/64", "2001:db8:2::1/64"], x: 180, y: 38 },
      { id: "p2", kind: "pc", label: "PC2", sub: ["2001:db8:2::10/64", "GW 2001:db8:2::1"], x: 303, y: 38 },
    ],
    links: [{ a: "p1", b: "r1", bPort: "g0/0" }, { a: "r1", b: "p2", aPort: "g0/1" }],
    scenarios: [
      {
        id: "ok", label: "من PC1 إلى PC2",
        steps: [
          { at: "p1", to: ["r1"], message: "Echo Request", fields: v6(V1, V2, 128), note: "أول 64 بت مختلفة، فالوجهة في شبكة أخرى. يرسل PC1 الرزمة إلى بوابته." },
          { at: "r1", to: ["p2"], message: "Echo Request", fields: v6(V1, V2, 127, [HL]), note: "الشبكة 2001:db8:2::/64 متصلة بـ g0/1، فيمرّر R1 الرزمة وينقص Hop Limit بواحد.", ask: ask("ما الحقل الذي ينقصه الراوتر في IPv6؟", ["Hop Limit", "Destination IP", "البادئة ‎/64"], 0, "Hop Limit في IPv6 يعمل مثل TTL في IPv4.") },
          { at: "p2", to: ["r1"], message: "Echo Reply", fields: v6(V2, V1, 128), note: "PC2 يردّ عبر بوابته 2001:db8:2::1." },
          { at: "r1", to: ["p1"], message: "Echo Reply", fields: v6(V2, V1, 127, [HL]), note: "وصل الردّ، فينجح ping.", end: "delivered" },
        ],
      },
      {
        id: "bad", label: "خلل: عنوان PC2 خاطئ",
        steps: [
          { at: "p1", to: ["r1"], message: "Echo Request", fields: v6(V1, V2, 128), note: "في عنوان PC2 كُتب الجزء الثالث 1 بدل 2. PC1 يرسل إلى العنوان الصحيح 2001:db8:2::10." },
          { at: "r1", to: ["p2"], message: "سؤال عن الجار", fields: fields([["ICMPv6", "Neighbor Solicitation"], ["Target", V2]]), note: "قبل أن يوصل الرزمة، يسأل R1 على g0/1: من صاحب 2001:db8:2::10؟" },
          { at: "p2", note: "عنوان PC2 مختلف، فلا يردّ، ويحذف R1 الرزمة. قارن الجزء الثالث في عنوان كل حاسوب ببوابته.", ask: ask("ينجح ping من PC1 إلى 2001:db8:2::1 ويفشل إلى PC2. أين نبحث؟", ["في التوجيه على R1", "في عنوان PC2", "في بوابة PC1"], 1, "2001:db8:2::1 على الجهة الأخرى من R1. الوصول إليه يثبت أن بوابة PC1 صحيحة، فنبدأ من PC2."), end: "dropped" },
        ],
      },
    ],
    limits: "العنوان الأول تحت R1 للمنفذ g0/0 والثاني للمنفذ g0/1. الأسئلة عن الجيران لا تظهر في الحالة الأولى.",
  });

// ── m25: the modes of the command line, the book's own drawing of m03 ───────────────────────────────────────────
const modes: ContentBlock = {
  id: "m25-l01-p01-k01", type: "visual", origin: "teacher-enrichment", visualId: "791381/m03/cli-mode-ladder", motion: true,
  source: { kind: "book", sourceId: "791381", pdfPageStart: 201 },
  title: "مخطط: أيّ وضع أنت فيه؟",
  alt: "ثلاثة أوضاع من أعلى إلى أسفل. ‏\u2066Switch>\u2069 وضع المستخدم، ونكتب فيه \u2066enable\u2069. ثم \u2066Switch#\u2069 وضع الأوامر المتقدّم، ونكتب فيه \u2066configure terminal\u2069. ثم \u2066Switch(config)#\u2069 وضع الإعدادات، وفيه \u2066vlan 10\u2069 مثال على أمر إعداد.",
  caption: "الرسم لسويتش، والدرجات نفسها في الراوتر: يتغيّر الاسم فقط، مثل \u2066R1(config)#\u2069 بدل \u2066Switch(config)#\u2069.",
};

export const NET7: Extra[] = [
  lan, vlan, routed, roas, dhcp, wifi, web, statics, rip, ospf, eigrp, aclStd, aclExt, pat, ipv6,
  { page: "791381-m25-l01-p01", after: "m25-l01-p01-cmds", blocks: [modes] },
];
