// BNET (docs/enterprise-bnet-excellence.md) — what the book adds around every question of the networks exams, kept apart from the exam files:
//   • a one-line card (level, topic, skill) at the head of the page;
//   • «مساعدة على مراحل» before the first answer: the idea, what is asked and the rule that fits it, the first step. They tell no answer
//     (help.bnet3.test.ts compares them with the page's key). The fourth stage is the server's: the worked solution, sent only after an answer;
//   • `after`: a common mistake and a way to verify, joined to ONE answer's explanation, so the server sends them with that answer only;
//   • where the two teaching books explain it (topics.mjs), by the pages' published titles.
// Nothing here moves a published id: an added block takes an id of its own (`-t01`, `-h01`), and `after` joins a text that is already there.
import { plain } from "../../dsl.mjs";
import { TOPICS, TEACH, SHEETS, LEVELS } from "./topics.mjs";

const pad = n => String(n).padStart(2, "0");
const isAnswer = b => b?.type === "practice";
const at = ([unit, title]) => "«" + title + "»، في وحدة «" + unit + "»";
const inTeach = id => "كتاب 791381: " + at(TEACH[id]), inSheets = id => "أوراق التلخيص 791381s: " + at(SHEETS[id]);

/** `read` of a question on something the teaching book has no page on (CSMA/CD). */
export const NOTEBOOK = "notebook";

/** The pages of the two books for a topic, in the order to use them; empty for a topic the books have no page on. */
export function pathOf(topic, read, only = false, sheetOf) {
  const [, , concept, d, s, train, lab] = TOPICS[topic], [detail, sheet] = only ? [] : [d, sheetOf ?? s];   // `only`: the topic's other pages teach another command; `sheet`: the summary sheet of THIS question
  return [
    read !== NOTEBOOK && (read ?? concept) && ["افهم الفكرة", inTeach(read ?? concept)], detail && detail !== read && ["التفاصيل أو مثال", inTeach(detail)], sheet && ["راجع بسرعة", inSheets(sheet)],
    train && ["تدرّب", inSheets(train)], lab && ["جرّب في المختبر", inTeach(lab)],
  ].filter(Boolean).map(([label, text]) => ({ label, text }));
}
export const afterText = ({ trap, check }) => [trap && "خطأ شائع: " + trap, check && "كيف تتحقّق؟ " + check].filter(Boolean).map(s => "\n\n" + plain(s)).join("");

export const cardOf = e => ({ _own: "t", type: "text", origin: "teacher-enrichment", revision: true, spans: [
  { text: "الموضوع: ", style: "strong" }, { text: plain(TOPICS[e.topic][0]) + ". " }, { text: "المستوى: ", style: "strong" }, { text: LEVELS[e.level] + ". " },
  { text: "المهارة: ", style: "strong" }, { text: plain(e.skill) + "." }] });

export function helpBlock(e) {
  const concept = e.read === NOTEBOOK ? null : e.read ?? TOPICS[e.topic][2];   // `read`: the page of 791381 that teaches THIS question, where the topic's first page does not
  return {
    _own: "h", type: "guided", revision: true, guidedType: "staged-help", version: 1, origin: "teacher-enrichment", title: "مساعدة على مراحل",
    steps: [{ id: "s1", text: [{ text: "تلميح" }] }], capabilities: { reset: true, interactive: true },
    config: { kind: "short", stages: [e.hint, e.asked, e.first].map(t => ({ text: plain(t) })), why: { text: plain(e.why) },
      lesson: { text: concept ? inTeach(concept) : "دفتر الصفّ: هذا الموضوع ليس في كتاب 791381" }, path: pathOf(e.topic, e.read, e.only, e.sheet), book: "شبكات الاتصال 791381» أو «أوراق تلخيص شبكات الاتصال" },
    fallback: { text: "المساعدة غير متوفرة الآن." },
  };
}

const FIELDS = ["topic", "level", "skill", "hint", "asked", "first", "why"];
/** `extra`: by the exam's module («m03»), { "l02-p01": entry }. A question page without its entry, or an entry without its page, stops the build. */
export function withPremium(units, extra, { stages = true } = {}) {
  return units.map(u => {
    const mod = "m" + pad(u.n), entries = { ...extra[mod] };
    const lessons = u.lessons.map((l, li) => ({ ...l, pages: l.pages.map((p, pi) => {
      const id = "l" + pad(li + 1) + "-p" + pad(pi + 1), where = mod + "-" + id + " «" + p.title + "»", e = entries[id];
      if (!p.blocks.some(isAnswer)) return p;
      if (!e) throw new Error("a question page without its help: " + where);
      delete entries[id];
      for (const k of FIELDS) if (!e[k]) throw new Error(where + ": «" + k + "» is missing");
      if (!TOPICS[e.topic] || !LEVELS[e.level]) throw new Error(where + ": unknown topic or level");
      if (e.read && e.read !== NOTEBOOK && !TEACH[e.read]) throw new Error(where + ": unknown page to read: " + e.read);
      const after = { ...e.after };
      let n = 0;
      const blocks = p.blocks.map(b => {
        if (b?._net || b?._own) return b;
        const no = "b" + pad(++n), add = after[no];
        if (!add) return b;
        delete after[no];
        if (!isAnswer(b)) throw new Error(where + ": no answer to join: " + no);
        return { ...b, question: { ...b.question, feedback: { ...b.question.feedback, explanation: b.question.feedback.explanation + afterText(add) } } };
      });
      if (Object.keys(after).length) throw new Error(where + ": no such answer: " + Object.keys(after));
      if (stages) { blocks.splice(blocks.findIndex(isAnswer), 0, helpBlock(e)); blocks.unshift(cardOf(e)); }
      return { ...p, blocks };
    }) }));
    if (Object.keys(entries).length) throw new Error("help of no question page: " + mod + " " + Object.keys(entries));
    return { ...u, lessons };
  });
}
