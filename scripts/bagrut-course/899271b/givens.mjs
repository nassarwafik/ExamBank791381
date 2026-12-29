// EDU-17 (docs/enterprise-edu17-books-quick-fixes.md §5) — the givens on every question page. Sixteen pages (the audit's list) asked «(3) L₁ · L₆ =»
// or «تتبّعوا عمل الآلة» with the languages or the drawing only on the first page of the question, so a learner on a phone went back and forth
// for every item; the rule of quick-fixes.edu17.test.ts found fourteen more of the same kind, and four more once it read a language named
// «L» (the last two groups below).
// Each of them now opens with «تذكير بالمعطى»: the exam's own blocks of that first page, COPIED from the source (never retyped, so the words
// are the exam's, letter for letter), after a short line that says where they come from; a drawing is shown by its figure, the book's
// drawing of the same machine (EDU-12), so the exam's image stays once in the book. The copies take ids of their own (`-gNN`,
// build-bagrut-course.mjs), so no published block id moves; they carry no answer.

/** Question page → the numbers of the blocks of its question's first page that state what is given (b02 → 2). */
export const GIVENS = {
  "m01-l02-p02": [2],                                                          // the two claims on L₁, L₂
  "m01-l03-p02": [2, 3], "m01-l03-p03": [2, 3], "m01-l03-p04": [2, 3], "m01-l03-p05": [2, 3],   // the six languages
  "m02-l03-p02": [2, 3, 4, 5], "m02-l03-p03": [2, 3, 4, 5],                     // L1, L2, L3 = L1 ∩ L2
  "m03-l03-p02": [1, 2],                                                       // L1, L2, L3
  "m03-l04-p03": [1, 2],                                                       // L of item ب (Review Fix 2: see ITEM_STEM)
  "m04-l02-p02": [2],                                                          // the two claims
  "m05-l02-p02": [2, 3],                                                       // L1, L2, L3
  "m06-l04-p02": [1, 2], "m06-l04-p03": [1, 2], "m06-l04-p04": [1, 2],          // the Turing machine and its drawing
  "m08-l04-p03": [1, 2, 3, 4], "m09-l04-p03": [1, 2, 3, 4],                     // the machine, its drawing, its notation and its input
  // found by the test's rule: a page that names a language of the first page and does not define it, or asks on its machine without a drawing
  "m01-l04-p03": [1, 2, 3], "m01-l04-p04": [1, 2, 3],                           // the Turing machine of question 11, its drawing, its input
  "m02-l02-p02": [1, 2], "m02-l02-p03": [1, 2],                                 // L1, L2
  "m02-l03-p04": [2, 3, 4, 5],                                                 // L1, L2, L3 = L1 ∩ L2
  "m03-l03-p03": [1, 2],                                                       // L1, L2, L3
  "m04-l04-p02": [1, 2], "m04-l04-p03": [1, 2], "m07-l02-p02": [1, 2], "m07-l02-p03": [1, 2],   // L1
  "m08-l02-p02": [2, 3], "m09-l02-p02": [2, 3],                                 // L1, L2, L3, of which L4–L6 are made
  "m08-l04-p04": [1, 2, 3, 4], "m09-l04-p04": [1, 2, 3, 4],                     // the machine, its drawing, its notation and its input
  // Review Fix 1: the rule reads a language named «L» too (not only L1, L2 …)
  "m04-l03-p02": [1, 2, 3], "m04-l03-p03": [1, 2, 3],                           // L and what its two cases mean
  "m08-l03-p02": [1, 2], "m08-l03-p03": [1, 2],                                 // L
};

/** EDU-17 Review Fix 2 — a page of an item whose givens are not on the question's first page: the exam says «لا علاقة بينهما», and item ب
 * opens with a language of its own. Its reminder copies the stem of its own item (the numbers in GIVENS are of that page). */
export const ITEM_STEM = { "m03-l04-p03": "m03-l04-p02" };

const pad = n => String(n).padStart(2, "0");
/** The blocks of a page with the number each is published under (a block of its own, `_own` / `_net`, takes none; see build-bagrut-course.mjs). */
const numbered = blocks => {
  let n = 0;
  return blocks.flatMap((b, at) => (b && (b._own || b._net) ? [] : [{ no: ++n, block: b, next: blocks[at + 1] }]));
};

export function withGivens(units) {
  const used = new Set();
  const out = units.map(u => ({ ...u, lessons: u.lessons.map((l, li) => ({ ...l, pages: l.pages.map((p, pi) => {
    const id = "m" + pad(u.n) + "-l" + pad(li + 1) + "-p" + pad(pi + 1), want = GIVENS[id];
    if (!want) return p;
    if (pi === 0) throw new Error("the givens are on this page already: " + id);
    used.add(id);
    const from = ITEM_STEM[id] ? l.pages.findIndex((_, k) => "m" + pad(u.n) + "-l" + pad(li + 1) + "-p" + pad(k + 1) === ITEM_STEM[id]) : 0;
    if (from < 0 || from >= pi) throw new Error("the stem of an item comes before it, in its lesson: " + id + " ← " + ITEM_STEM[id]);
    const first = numbered(l.pages[from].blocks);
    const copies = want.map(no => {
      const { block: b, next } = first.find(x => x.no === no) ?? {};
      if (!b || b.origin !== "book" || !["text", "code", "diagram", "table"].includes(b.type)) throw new Error("not a given of the exam: " + id + " b" + pad(no));
      // a drawing: its figure (EDU-12, figures.mjs) — the same machine drawn again in Arabic, large, its arrows listed. The exam's image
      // stays once in the book, on the question's first page, with its figure under it.
      if (b._fig) {
        if (next?.interactionType !== "machine-figure") throw new Error("a drawing without its figure: " + id + " b" + pad(no));
        const { _net, ...figure } = next;
        return { ...figure, _own: "g" };
      }
      const { _teacher, ...given } = b;
      return { ...given, _own: "g" };
    });
    const question = l.title.includes(": ") ? l.title.slice(l.title.indexOf(": ") + 2) : "السؤال";
    const band = from ? (first[0]?.block?.spans?.[0]?.text ?? "").match(/^([أ-ي])\.$/)?.[1] : undefined;
    if (from && !band) throw new Error("an item's stem opens with its letter: " + ITEM_STEM[id]);
    const item = band ? "البند " + band + " من " + question : question;
    const head = { _own: "g", type: "callout", origin: "teacher-enrichment", kind: "remember", title: "تذكير بالمعطى",
      spans: [{ text: "المعطى من بداية " + item + "، كما في الامتحان:" }] };
    return { ...p, blocks: [head, ...copies, ...p.blocks] };
  }) })) }));
  const left = Object.keys(GIVENS).filter(id => !used.has(id));
  if (left.length) throw new Error("givens for no page: " + left);
  return out;
}
