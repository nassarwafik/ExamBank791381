// BNET5 (docs/enterprise-bnet-excellence.md) — «تدريب حسب النمط» (m12): for every pattern the nine exams ask, three new questions of the book's
// own (basic, like the exam, challenge), with other numbers and another network, each with its own help and worked solution. They are never
// called Bagrut questions: a page names the exam question whose PATTERN it follows (`from`), and the build checks that the question exists.
// One file per topic: export default [{ from, title, level, blocks, help }, …]. Pages are never moved or removed: a new one is added at the end
// of its topic's lesson, because its id is its place.
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TABLE, STEM, plain } from "../../../dsl.mjs";
import { TOPICS, LEVELS } from "../topics.mjs";

const pad = n => String(n).padStart(2, "0");
/** The topics of the module: a lesson each, in the order a learner should meet them. */
export const ORDER_OF_TOPICS = [
  "topology", "media", "devices", "ethernet-mac", "os", "osi", "arp-icmp", "tcp-udp", "ports-services", "binary", "ip-class", "subnet", "ipv6",
  "dhcp", "dns", "ping-troubleshoot", "router-cli", "passwords-ssh", "vlan", "trunk", "vtp", "stp", "port-security",
  "routing-general", "static-route", "rip", "ospf", "eigrp", "wan", "acl", "nat", "wireless", "security",
];
const here = fileURLToPath(new URL(".", import.meta.url));
export const TRAIN = Object.fromEntries(await Promise.all(readdirSync(here).filter(f => f.endsWith(".mjs") && f !== "index.mjs").map(async f => [f.slice(0, -4), (await import("./" + f)).default])));

/** The exam page a `from` names («بجروت صيف 2025، السؤال 7»): its unit, place and PDF page. */
export function examPage(units, from) {
  const cut = from.lastIndexOf("، "), unit = units.find(u => u.title === from.slice(0, cut)), item = from.slice(cut + 2);
  for (const [li, l] of (unit?.lessons ?? []).entries()) for (const [pi, p] of l.pages.entries()) if (p.title === item || p.title.startsWith(item + " — ")) return { id: "m" + pad(unit.n) + "-l" + pad(li + 1) + "-p" + pad(pi + 1), pdf: p.pdf, page: p };
  throw new Error("a training question follows no exam question: " + from);
}
/** Exam pages whose own title says what a training page asks («السؤال 9 — الأمر ipconfig /all»): the button «راجع في الكتاب» prints the title before
 *  the answer, so these pages only name the exam question (its number) in their source line. help.bnet3.test.ts finds the printed
 *  answer in a title; a title that only describes it was found by reading. */
export const TITLE_TELLS = new Set(["m12-l02-p02", "m12-l09-p01", "m12-l12-p03", "m12-l17-p02", "m12-l18-p03", "m12-l22-p02", "m12-l24-p01", "m12-l29-p03", "m12-l30-p02", "m12-l33-p03"]);
const levelOf = (exams, help, from) => { const { id } = examPage(exams, from); return help[id.slice(0, 3)]?.[id.slice(4)]?.level ?? 2; };
export const TRAIN_UNIT = 12;
export const trainPageId = (topic, i = 0) => "m" + TRAIN_UNIT + "-l" + pad(ORDER_OF_TOPICS.filter(t => TRAIN[t]).indexOf(topic) + 2) + "-p" + pad(i + 1);

/** The training module and its help. `exams`: the nine exams' units; `help`: their help by module (it names the topic and level of every exam page). */
export function trainUnit(exams, help) {
  for (const t of Object.keys(TRAIN)) if (!ORDER_OF_TOPICS.includes(t)) throw new Error("training for an unknown topic: " + t);
  const topics = ORDER_OF_TOPICS.filter(t => TRAIN[t]), entries = {};
  const lessons = topics.map((t, li) => ({ title: TOPICS[t][0], pages: TRAIN[t].map((q, i) => {
    const src = examPage(exams, q.from);
    entries["l" + pad(li + 2) + "-p" + pad(i + 1)] = { topic: t, level: q.level, ...q.help };
    const last = q.blocks.findLastIndex(b => b.type === "practice");
    if (last < 0) throw new Error("a training page without an answer: " + q.title);
    return { title: "تدريب " + (i + 1) + " — " + q.title, pdf: src.pdf, from: q.from, own: true, revision: true, keywords: keywordsOf(t),
      blocks: q.blocks.map((b, k) => ({ ...b, origin: "teacher-enrichment", ...(b.type === "practice" ? { studyEligible: false } : {}), ...(k === last && !TITLE_TELLS.has(trainPageId(t, i)) ? { reviewPageId: "791381b-" + src.id } : {}) })) };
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
        STEM("**متى تأتي إلى هنا؟** بعد سؤال بجروت أخطأت فيه، أو قبل الامتحان لموضوع ضعيف عندك. حُلّ تدريب 1. إذا نجحت فانتقل إلى 2 ثم 3. إذا أخطأت مرّتين فارجع إلى صفحة الشرح المذكورة في «مساعدة على مراحل»."),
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
    const { id } = examPage(exams, q.from), topic = help[id.slice(0, 3)]?.[id.slice(4)]?.topic;
    if (!own.has(id) || (own.get(id).t !== topic && t === topic)) own.set(id, { t, i });
  }
  return (id, topic) => { const at = own.get(id); if (SENT_TO[id]) return trainPageId(SENT_TO[id]); return at ? trainPageId(at.t, TRAINING_TITLE_TELLS.has(id) ? 0 : at.i) : trainPageId(topic); };
};
/** Exam questions that the title of their own training page would help to answer: they lead to the first page of that training's topic. */
export const TRAINING_TITLE_TELLS = new Set(["m04-l03-p06", "m04-l04-p04", "m07-l03-p24", "m08-l03-p08", "m08-l03-p12", "m09-l03-p18"]);
/** Exam questions sent to the first training of a topic chosen by hand: the topic (or title) of the training on their pattern IS the answer or half of it
 *  («أيّ بروتوكول توجيه عُرِّف» under «بروتوكول EIGRP»), or another topic is closer than the one on their card. */
export const SENT_TO = { "m09-l03-p17": "routing-general", "m09-l03-p15": "topology", "m09-l02-p10": "vlan", "m08-l02-p07": "trunk", "m07-l03-p06": "ports-services",
  "m02-l03-p02": "trunk", "m05-l02-p11": "ping-troubleshoot", "m07-l03-p23": "vlan" };
/** Exam questions that the guide does not name under EIGRP: the first asks for that name, the second is about OSPF. */
const GUIDE_SKIPS = new Set(["m09-l03-p17", "m06-l03-p19"]);
export const withTrainingLinks = (exams, help, to = trainingFor(exams, help)) => exams.map(u => ({ ...u, lessons: u.lessons.map((l, li) => ({ ...l, pages: l.pages.map((p, pi) => {
  const e = help["m" + pad(u.n)]?.["l" + pad(li + 1) + "-p" + pad(pi + 1)];
  if (!e) return p;
  const last = p.blocks.findLastIndex(b => b.type === "practice");
  return { ...p, keywords: keywordsOf(e.topic, u.title.match(/20\d\d/)?.[0]), blocks: TRAIN[e.topic] ? p.blocks.map((b, k) => (k === last && !b.reviewPageId ? { ...b, reviewPageId: "791381b-" + to("m" + pad(u.n) + "-l" + pad(li + 1) + "-p" + pad(pi + 1), e.topic) } : b)) : p.blocks };
}) })) }));
