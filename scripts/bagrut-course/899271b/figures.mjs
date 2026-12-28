// EDU-12 (docs/enterprise-edu12-exam-figures.md) — the ten machine drawings of the exams, each read from its image arrow by arrow and drawn again
// under it: large, in Arabic and in the book's notation, with a list of its arrows. The image stays the exam's. What the image leaves out
// (a label, the accepting states) is left out here too: completing it is the question. figures.edu12.test.ts compares every figure with the
// machine of the solution page, or with the reference the server judges by.
//
// An arrow is [from, to, ...labels]; none: the image shows no writing. Turing «1/∆,R»; push-down «ادفع a,⏊/S»; «b (3)» is a numbered arrow
// with its reading symbol only.
const kind = { TM: "TM", PDA: "PDA", DFA: "DFA" };
const PUSH_EVEN_ODD = [["q0", "q1", "ادفع a,⏊/S", "ادفع a,A/A"], ["q1", "q0", "ادفع a,S/A", "ادفع a,A/A"]];
export const FIGURES = {
  "cf9d76ff84ba5503": {
    kind: kind.TM, start: "q0", accept: ["q7"],
    layout: { q0: [0, 0], q1: [1, 0], q2: [2, 0], q3: [3, 0], q4: [4, 0], q5: [3, 1], q6: [3, 2], q7: [2, 2], q8: [0, 2] },
    edges: [["q0", "q1", "1/∆,R"], ["q1", "q1", "1/1,R"], ["q1", "q2", "#/#,R"], ["q2", "q2", "1/1,R"], ["q2", "q3", "∆/∆,L"], ["q3", "q4", "1/∆,L"], ["q4", "q4", "#/#,L", "1/1,L"], ["q4", "q0", "∆/∆,R"],
      ["q3", "q5", "#/$,L"], ["q5", "q5", "1/1,L"], ["q5", "q6", "∆/1,L"], ["q6", "q7", "∆/$,R"], ["q0", "q8", "#/$,R"], ["q8", "q8", "1/1,R"], ["q8", "q7", "∆/$,R"]],
  },
  "b1983bca76c94e67": {
    kind: kind.PDA, start: "q0", accept: ["q6"],
    layout: { q0: [0, 0], q1: [2, 0], q2: [4, 0], q3: [2, 1], q4: [3, 1], q5: [4, 1], q6: [4, 2] },
    edges: [["q0", "q1", "بلا تغيير a,⏊/"], ["q1", "q2", "بلا تغيير a,⏊/"], ["q1", "q3"], ["q3", "q4"], ["q4", "q5"], ["q5", "q6", "بلا تغيير d,⏊/"]],
  },
  "e7acfffc879ae6e8": {
    kind: kind.TM, start: "q0", accept: ["q2"],
    layout: { q0: [0, 1], q1: [1, 0], q2: [0, 2], q3: [2, 0], q4: [3, 0], q5: [2, 1], q6: [4, 1], q7: [2, 2] },
    edges: [["q0", "q1", "a/X,R"], ["q0", "q2", "∆/∆,R"], ["q1", "q3", "b/Y,R"], ["q3", "q4", "b/Y,R"], ["q4", "q6", "a/Z,L"], ["q6", "q5"], ["q5", "q7"]],
  },
  "064a0cc8d03ea25b": {
    kind: kind.DFA, start: "q0", accept: null,
    layout: { q0: [0, 1], q1: [1, 0], q2: [2, 0], q3: [3, 0], q4: [2, 1], q5: [4, 1], q6: [1, 2], q7: [2, 2], q8: [3, 2] },
    edges: [["q0", "q1"], ["q1", "q2"], ["q2", "q3"], ["q0", "q6"], ["q6", "q7"], ["q7", "q8"], ["q8", "q5"]],
  },
  "53fd542cc73fec3f": {
    kind: kind.PDA, start: "q0", accept: null, bends: { "q1 q8": -75 },
    layout: { q0: [0, 0], q2: [1, 0], q3: [2, 0], q4: [3, 0], q1: [0, 2], q5: [1, 2], q6: [2, 2], q8: [3, 2], q7: [2, 4] },
    edges: [...PUSH_EVEN_ODD, ["q0", "q2", "b (1)"], ["q2", "q2", "b (2)"], ["q2", "q3", "b (3)"], ["q3", "q4", "c (4)"], ["q4", "q3", "c (5)"], ["q1", "q5", "b (6)"], ["q5", "q6", "b (7)"], ["q6", "q5", "b (8)"],
      ["q1", "q7", "c (9)"], ["q6", "q7", "c (10)"], ["q7", "q7", "c (11)"], ["q1", "q8", "c (12)"], ["q6", "q8", "c (13)"], ["q7", "q8", "c (14)"]],
  },
  "380730fdb3d13dbc": {
    kind: kind.DFA, start: "q0", accept: null,
    layout: { q0: [0, 1], q1: [1, 1], q3: [1, 0], q4: [2, 0], q2: [2, 1], q5: [3, 1], q7: [4, 1], q6: [3, 2], q8: [4, 2] },
    edges: [["q0", "q1", "a"], ["q1", "q3", "b"], ["q3", "q3"], ["q3", "q4"], ["q4", "q4"], ["q1", "q2"], ["q2", "q2"], ["q2", "q5", "b"], ["q5", "q7", "c"], ["q5", "q6"], ["q6", "q5"], ["q6", "q8"], ["q7", "q8"], ["q8", "q7"]],
  },
  "0898a4d75afeb2ad": {
    kind: kind.PDA, start: "q0", accept: null, bends: { "q1 q9": 62, "q1 q10": 110 },
    layout: { q6: [4, 0], q0: [0, 1], q2: [1, 1], q3: [2, 1], q4: [3, 1], q5: [4, 1], q7: [5, 1], q1: [0, 3], q8: [1, 3], q9: [2, 3], q10: [3, 3] },
    edges: [...PUSH_EVEN_ODD, ["q0", "q2", "b (1)"], ["q2", "q2", "b (2)"], ["q2", "q3", "b (3)"], ["q3", "q4", "b (4)"], ["q4", "q5", "b (5)"], ["q5", "q5", "b (6)"], ["q4", "q6", "c (7)"], ["q5", "q7", "c (8)"], ["q7", "q7", "c (9)"], ["q7", "q6", "c (10)"],
      ["q1", "q8", "b (11)"], ["q8", "q8", "b (12)"], ["q8", "q9", "c (13)"], ["q1", "q9", "c (14)"], ["q1", "q10", "c (15)"], ["q9", "q9", "c (16)"], ["q9", "q10", "c (17)"]],
  },
  "6dd1576d6570e87e": {
    kind: kind.TM, start: "q0", accept: ["q4"],
    layout: { q0: [0, 0], q1: [2, 0], q2: [4, 0], q3: [2, 2], q4: [2, 3] },
    edges: [["q0", "q0", "a/a,R"], ["q0", "q1", "b/a,R"], ["q1", "q1", "b/b,R"], ["q1", "q2", "a/b,R"], ["q2", "q1", "b/a,R"], ["q2", "q2", "a/a,R"], ["q0", "q3", "∆/∆,L"], ["q1", "q3", "∆/b,L"], ["q2", "q3", "∆/a,L"], ["q3", "q3", "a/a,L", "b/b,L"], ["q3", "q4", "├/├,R"]],
  },
  "94f42783b3a94a47": {
    kind: kind.TM, start: "q0", accept: ["q9"],
    layout: { q0: [0, 0], q1: [1, 0], q2: [2, 0], q3: [3, 0], q4: [4, 0], q5: [0, 2], q7: [1, 2], q6: [2, 2], q8: [0, 4], q9: [2, 4] },
    edges: [["q0", "q1", "1/∆,R"], ["q1", "q1", "1/1,R"], ["q1", "q2", "#/#,R"], ["q2", "q2", "X/X,R"], ["q2", "q3", "1/X,L"], ["q3", "q3", "X/X,L"], ["q3", "q4", "#/#,L"], ["q4", "q4", "1/1,L"], ["q4", "q0", "∆/∆,R"],
      ["q0", "q5", "#/#,R"], ["q5", "q5", "X/X,R"], ["q5", "q7", "1/1,L"], ["q7", "q7", "X/X,L"], ["q7", "q9", "#/<,L"], ["q5", "q8", "∆/∆,L"], ["q8", "q8", "X/X,L"], ["q8", "q9", "#/=,L"], ["q2", "q6", "∆/∆,L"], ["q6", "q6", "X/X,L"], ["q6", "q9", "#/>,L"]],
  },
  "a28c7276b725cff6": {
    kind: kind.TM, start: "q0", accept: ["q10"],
    layout: { q0: [0, 0], q1: [1, 0], q2: [2, 0], q3: [3, 0], q4: [4, 0], q5: [0, 2], q8: [2, 2], q9: [3, 2], q6: [0, 4], q7: [1, 4], q10: [2, 4] },
    edges: [["q0", "q1", "1/a,R"], ["q1", "q1", "1/1,R"], ["q1", "q2", "#/#,R"], ["q2", "q2", "b/b,R"], ["q2", "q3", "1/b,L"], ["q3", "q3", "b/b,L"], ["q3", "q4", "#/#,L"], ["q4", "q4", "1/1,L"], ["q4", "q0", "a/a,R"],
      ["q0", "q5", "#/∆,L"], ["q5", "q5", "a/∆,L"], ["q5", "q6", "├/├,R"], ["q6", "q6", "∆/∆,R"], ["q6", "q7", "b/1,R", "1/1,R"], ["q7", "q7", "b/1,R", "1/1,R"], ["q7", "q10", "∆/∆,L"],
      ["q2", "q8", "∆/∆,L"], ["q8", "q8", "b/∆,L"], ["q8", "q9", "#/∆,L"], ["q9", "q9", "a/1,L", "1/1,L"], ["q9", "q10", "├/├,R"]],
  },
};

const isPartial = f => f.accept === null || f.edges.some(e => e.length === 2 || /\(\d+\)$/.test(e[2]));
/** The block of one figure. `_net`: an id of its own (`-d01`), so no published block id moves. */
function figureBlock(sha) {
  const { kind: k, start, accept, layout, bends, edges } = FIGURES[sha], partial = isPartial({ accept, edges });
  const about = [
    "رسمه الكتاب من رسم الامتحان: نفس الحالات ونفس الأسهم.",
    k === "TM" ? "`R` = يمين، `L` = يسار." : k === "PDA" ? "`⏊` = لا شيء فوق القاع." : "",
    partial ? "ما ينقص في الامتحان ينقص هنا أيضًا، وإكماله هو السؤال." : "لتشغيل الآلة خطوة بخطوة، افتح صفحة «جرّب بنفسك» بعد الحل.",
  ].filter(Boolean).join(" ").replaceAll("`", "");
  return {
    _net: true, type: "interactive-diagram", interactionType: "machine-figure", version: 1, origin: "teacher-enrichment",
    title: "الرسم نفسه بالعربية: كبّره وتتبّع الأسهم", description: about,
    capabilities: { fullscreen: true, reset: true, interactive: true },
    config: { figure: { kind: k, states: Object.keys(layout).sort((a, b) => a.slice(1) - b.slice(1)), start, ...(accept ? { accept } : {}), edges, layout, ...(bends ? { bends } : {}) } },
    fallback: { text: "رسم الآلة كما في صورة الامتحان، بالعربية." },
  };
}
/** The exams with each drawing named as the exam's, and the book's own beside it. A drawing without a figure stops the build. */
export function withFigures(units) {
  return units.map(u => ({ ...u, lessons: u.lessons.map(l => ({ ...l, pages: l.pages.map(p => ({ ...p, blocks: p.blocks.flatMap(b => {
    if (!b?._fig) return [b];
    if (!FIGURES[b._fig]) throw new Error("an exam drawing without its figure: " + b._fig + " in " + p.title);
    return [{ ...b, caption: "رسم الامتحان" }, figureBlock(b._fig)];
  }) })) })) }));
}
