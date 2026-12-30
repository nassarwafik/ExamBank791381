// BNET5 (docs/enterprise-bnet-excellence.md) — «تدريب حسب النمط» (m12): for every pattern the nine exams ask, three new questions of the book's
// own (basic, like the exam, challenge), with other numbers and another network, each with its own help and worked solution. They are never
// called Bagrut questions: a page names the exam question whose PATTERN it follows (`from`), and the build checks that the question exists.
// One file per topic: export default [{ from, title, level, blocks, help }, …]. Pages are never moved or removed: a new one is added at the end
// of its topic's lesson, because its id is its place. `near: true` — the exam has no question of this pattern: `from` is the closest one, and
// the page says «قريب من»; no exam question leads to it by its pattern.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TABLE, STEM, FIG, AGAIN, plain } from "../../../dsl.mjs";
import { TOPICS, LEVELS } from "../topics.mjs";
import { DRAWINGS } from "../training-drawings/specs.mjs";


const pad = n => String(n).padStart(2, "0");
/** The topics of the module: a lesson each, in the order a learner should meet them. */
export const ORDER_OF_TOPICS = [
  "topology", "media", "devices", "ethernet-mac", "os", "osi", "arp-icmp", "tcp-udp", "ports-services", "binary", "ip-class", "subnet", "ipv6",
  "dhcp", "dns", "ping-troubleshoot", "router-cli", "passwords-ssh", "vlan", "trunk", "vtp", "stp", "port-security",
  "routing-general", "static-route", "rip", "ospf", "eigrp", "wan", "acl", "nat", "wireless", "security",
];
/** BNET6 — the drawing of a question (topic/number), after its first text; an id of its own, so no block number moves. */
const IMAGES = JSON.parse(readFileSync(new URL("../training-drawings/images.json", import.meta.url), "utf8"));
const drawn = (key, blocks) => (DRAWINGS[key] ? [blocks[0], AGAIN(FIG(IMAGES[key], DRAWINGS[key].alt)), ...blocks.slice(1)] : blocks);
const here = fileURLToPath(new URL(".", import.meta.url));
export const TRAIN = Object.fromEntries(await Promise.all(readdirSync(here).filter(f => f.endsWith(".mjs") && f !== "index.mjs").map(async f => [f.slice(0, -4), (await import("./" + f)).default])));

/** The exam page a `from` names («بجروت صيف 2025، السؤال 7»): its unit, place and PDF page. */
export function examPage(units, from) {
  const cut = from.lastIndexOf("، "), unit = units.find(u => u.title === from.slice(0, cut)), item = from.slice(cut + 2);
  for (const [li, l] of (unit?.lessons ?? []).entries()) for (const [pi, p] of l.pages.entries()) if (p.title === item || p.title.startsWith(item + " — ")) return { id: "m" + pad(unit.n) + "-l" + pad(li + 1) + "-p" + pad(pi + 1), pdf: p.pdf, page: p };
  throw new Error("a training question follows no exam question: " + from);
}
const levelOf = (exams, help, from) => { const { id } = examPage(exams, from); return help[id.slice(0, 3)]?.[id.slice(4)]?.level ?? 2; };
export const TRAIN_UNIT = 12;
export const trainPageId = (topic, i = 0) => "m" + TRAIN_UNIT + "-l" + pad(ORDER_OF_TOPICS.filter(t => TRAIN[t]).indexOf(topic) + 2) + "-p" + pad(i + 1);

/** The training module and its help. `exams`: the nine exams' units; `help`: their help by module (it names the topic and level of every exam page). */
export function trainUnit(exams, help) {
  for (const t of Object.keys(TRAIN)) if (!ORDER_OF_TOPICS.includes(t)) throw new Error("training for an unknown topic: " + t);
  const topics = ORDER_OF_TOPICS.filter(t => TRAIN[t]), entries = {};
  const lessons = topics.map((t, li) => ({ title: TOPICS[t][0], pages: TRAIN[t].map((q0, i) => {
    const q = { ...q0, blocks: drawn(t + "/" + (i + 1), q0.blocks) }, src = examPage(exams, q.from);
    entries["l" + pad(li + 2) + "-p" + pad(i + 1)] = { topic: t, level: q.level, ...q.help };
    const last = q.blocks.findLastIndex(b => b.type === "practice");
    if (last < 0) throw new Error("a training page without an answer: " + q.title);
    return { title: "تدريب " + (i + 1) + " — " + q.title, pdf: src.pdf, from: q.from, ...(q.near ? { near: true } : {}), own: true, revision: true, keywords: keywordsOf(t),
      blocks: q.blocks.map((b, k) => ({ ...b, origin: "teacher-enrichment", ...(b.type === "practice" ? { studyEligible: false } : {}), ...(k === last ? { reviewPageId: "791381b-" + src.id, reviewAfter: true } : {}) })) };
  }) }));
  // the guide: which exam questions ask each topic, by year, and where its training is
  const byTopic = {};
  for (const u of exams) for (const [id, e] of Object.entries(help["m" + pad(u.n)] ?? {})) {
    const [l, p] = id.split("-").map(x => Number(x.slice(1)) - 1), title = u.lessons[l].pages[p].title;
    ((byTopic[e.topic] ??= new Map()).get(u.title) ?? byTopic[e.topic].set(u.title, []).get(u.title)).push({ no: title.split(" — ")[0].replace(/^السؤال /, ""), level: e.level });
  }
  const year = t => t.replace(/^بجروت /, "");
  // EIGRP and RIP: no exam page has one of them as its topic, so the guide names the questions they are part of
  for (const t of topics) if (!byTopic[t]) for (const q of TRAIN[t]) {
    if (GUIDE_SKIPS.has(examPage(exams, q.from).id)) continue;
    const cut = q.from.lastIndexOf("، "), u = q.from.slice(0, cut), m = byTopic[t] ??= new Map();
    m.set(u, [...(m.get(u) ?? []), { no: q.from.slice(cut + 2).replace(/^السؤال /, ""), level: levelOf(exams, help, q.from) }]);
  }
  const guide = topics.map(t => ({ t, exams: byTopic[t] ?? new Map() }));
  return { help: entries, unit: {
    n: TRAIN_UNIT, title: "تدريب حسب النمط — من إعداد الكتاب", practice: true, map: false,
    lessons: [{ title: "دليل التدريب", pages: [
      { title: "كيف تتدرّب؟", pdf: 1, own: true, revision: true, blocks: [
        STEM("هذه الأسئلة **ليست من امتحان بجروت**. كتبها الكتاب على نمط أسئلة البجروت، بأرقام وشبكات جديدة."),
        STEM("لكل موضوع ثلاثة أسئلة: تدريب 1 " + LEVELS[1] + "، وتدريب 2 مثل سؤال البجروت، وتدريب 3 " + LEVELS[3] + "."),
        STEM("**متى تأتي إلى هنا؟** بعد سؤال بجروت أخطأت فيه، أو قبل الامتحان لموضوع ضعيف عندك. حُلّ تدريب 1. إذا نجحت فانتقل إلى 2 ثم 3. إذا أخطأت مرّتين فارجع إلى صفحة الشرح المذكورة في «مساعدة على مراحل». إذا كُتب هناك أنّ الموضوع ليس في الكتاب، فارجع إلى دفتر الصفّ."),
      ] },
      { title: "أين يظهر كل موضوع في الامتحانات؟", pdf: 1, own: true, revision: true, blocks: [
        TABLE(["الموضوع", "أسئلة البجروت", "المستوى فيها"], guide.map(({ t, exams: m }) => [TOPICS[t][0],
          [...m].map(([u, qs]) => year(u) + ": " + (nos => (nos.length > 1 ? "الأسئلة " : "السؤال ") + nos.join("، "))([...new Set(qs.map(q => q.no))])).join("؛ ") || "—",
          [...new Set([...m.values()].flat().map(q => q.level))].sort().map(x => LEVELS[x]).join("، ") || "—"]), { solver: true }),
        STEM("المستوى تقدير الكتاب، وليس تصنيفًا رسميًّا."),
      ] },
    ] }, ...lessons],
  } };
}
/** What the course search finds a page by, besides its title: the topic, and the year of an exam question. In ONE string, and without the level (the
 *  page's card and the guide say it): the keywords ship in the course manifest, which has a gzip budget. */
export const keywordsOf = (topic, year) => [plain(TOPICS[topic][0]) + (year ? " " + year : "")];

/** Each exam's question page leads to the training that follows its own pattern (`from`; of two, the one of its topic), else to the first of its
 *  topic: the last answer without a review page takes it. */
export const trainingFor = (exams, help) => {
  const own = new Map();
  for (const t of ORDER_OF_TOPICS) for (const [i, q] of (TRAIN[t] ?? []).entries()) {
    if (q.near) continue;
    const { id } = examPage(exams, q.from), topic = help[id.slice(0, 3)]?.[id.slice(4)]?.topic;
    if (!own.has(id) || (own.get(id).t !== topic && t === topic)) own.set(id, { t, i });
  }
  return (id, topic) => { const at = own.get(id); if (SENT_TO[id]) return sentTo(id); return at ? trainPageId(at.t, at.i) : trainPageId(topic); };
};
/** Exam questions without a training on their own pattern for which another one is closer than the first of the topic on their card: that training
 *  (topic/number) → the questions, by exam. */
const SENT = {
  "topology/1": "m01-l02-p14", "devices/2": "m01-l02-p21 m02-l03-p04 m01-l03-p05 m06-l03-p13 m10-l03-p06", "devices/3": "m03-l02-p06 m01-l02-p24 m07-l02-p09 m09-l02-p07 m10-l02-p10",
  "ethernet-mac/1": "m03-l02-p14", "ethernet-mac/3": "m03-l03-p13",
  "osi/2": "m04-l03-p02 m06-l03-p07 m11-l02-p07", "arp-icmp/1": "m03-l02-p02 m07-l02-p11 m09-l02-p05", "arp-icmp/2": "m07-l03-p12 m08-l02-p02",
  "tcp-udp/2": "m05-l04-p01 m09-l03-p20 m06-l03-p06 m07-l03-p10 m10-l02-p12", "ports-services/2": "m09-l03-p14 m11-l02-p11",
  "dns/1": "m01-l02-p08 m05-l02-p03 m07-l02-p01", "binary/2": "m05-l02-p12 m06-l03-p08 m10-l02-p09", "binary/3": "m03-l02-p10 m01-l02-p07 m09-l03-p04 m01-l03-p02 m06-l02-p09",
  "ip-class/2": "m01-l02-p12 m03-l02-p07 m03-l02-p21 m02-l02-p09 m01-l02-p10 m01-l03-p03 m04-l02-p10 m04-l03-p05 m05-l02-p02 m07-l02-p04 m08-l02-p09 m09-l03-p02 m10-l02-p03",
  "ip-class/3": "m02-l02-p06 m01-l02-p04 m04-l03-p07 m06-l02-p04 m07-l02-p02 m07-l03-p05 m09-l03-p08 m10-l02-p06",
  "subnet/2": "m01-l02-p22 m01-l03-p14 m09-l03-p11 m10-l02-p13 m11-l02-p12", "subnet/3": "m03-l02-p18", "ipv6/2": "m07-l03-p13 m08-l03-p06 m11-l02-p06",
  "dhcp/2": "m03-l03-p08 m06-l03-p11", "ping-troubleshoot/1": "m05-l02-p11 m07-l02-p08 m07-l03-p01 m08-l03-p01 m09-l02-p02 m09-l02-p04",
  "ping-troubleshoot/2": "m05-l02-p08 m05-l02-p09 m08-l02-p06 m11-l02-p09",
  "router-cli/2": "m07-l04-p02 m08-l03-p03 m10-l03-p04", "router-cli/3": "m03-l02-p19 m02-l02-p05 m09-l03-p12 m10-l02-p14",
  "passwords-ssh/2": "m02-l03-p03 m04-l03-p08 m01-l03-p07 m06-l02-p01 m07-l04-p05 m07-l04-p06", "vlan/2": "m10-l03-p01",
  "trunk/1": "m02-l03-p02 m05-l03-p11 m06-l03-p12 m06-l03-p15 m10-l03-p05", "vtp/1": "m06-l02-p08", "stp/1": "m03-l02-p20 m02-l02-p19 m04-l02-p11 m11-l02-p08 m11-l02-p10",
  "routing-general/1": "m09-l02-p06 m10-l02-p01", "routing-general/2": "m11-l03-p03", "static-route/2": "m02-l03-p11",
  "rip/2": "m03-l03-p09 m07-l03-p02 m11-l03-p05", "ospf/2": "m03-l03-p11 m04-l04-p02 m05-l04-p03", "eigrp/2": "m05-l03-p12 m06-l03-p21", "wan/3": "m07-l03-p16",
  "acl/2": "m04-l04-p01 m05-l04-p04 m06-l04-p04", "acl/3": "m04-l04-p07 m08-l04-p02 m08-l04-p03",
  "dns/3": "m07-l02-p10",
  "vlan/3": "m07-l03-p23",
  "static-route/1": "m06-l03-p22",
  "ping-troubleshoot/3": "m11-l03-p01",
  "ports-services/1": "m10-l02-p04",
};
export const SENT_TO = Object.fromEntries(Object.entries(SENT).flatMap(([to, ids]) => ids.split(" ").map(id => [id, to])));
export const sentTo = id => { const [topic, n] = SENT_TO[id].split("/"); return trainPageId(topic, n - 1); };
/** Exam questions that the guide does not name under EIGRP: the first asks for that name, the second is about OSPF. */
const GUIDE_SKIPS = new Set(["m09-l03-p17", "m06-l03-p19"]);
export const withTrainingLinks = (exams, help, to = trainingFor(exams, help)) => exams.map(u => ({ ...u, lessons: u.lessons.map((l, li) => ({ ...l, pages: l.pages.map((p, pi) => {
  const e = help["m" + pad(u.n)]?.["l" + pad(li + 1) + "-p" + pad(pi + 1)];
  if (!e) return p;
  const last = p.blocks.findLastIndex(b => b.type === "practice");
  return { ...p, keywords: keywordsOf(e.topic, u.title.match(/20\d\d/)?.[0]), blocks: TRAIN[e.topic] ? p.blocks.map((b, k) => (k === last && !b.reviewPageId ? { ...b, reviewPageId: "791381b-" + to("m" + pad(u.n) + "-l" + pad(li + 1) + "-p" + pad(pi + 1), e.topic), reviewAfter: true } : b)) : p.blocks };
}) })) }));
