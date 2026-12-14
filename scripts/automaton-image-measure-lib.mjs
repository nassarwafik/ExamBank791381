// AUTO-I1 (docs/enterprise-automata-image-i1.md §8) — measuring how well «آلة من صورة» reads: the PURE part (no network, no key).
//   • the expected machine of a picture: a picture the lab saved carries its machine as text (one iTXt chunk, AUTO-J1) — that machine is
//     the answer the reading is compared with, and the chunk is REMOVED from the copy that is read (the reading sees pixels only);
//     a photo has its machine in a lab file of the same name beside it (photo.jpg + photo.json);
//   • the comparison: states by name, the start state, the accepting states, the arrows as (from, symbol, to) — what was read
//     rightly, what was missed, what was read and is not in the picture.
// scripts/measure-automaton-image.mjs is the command that asks the provider (the owner's, with the owner's key; never in CI).
// AUTO-I2 (docs/enterprise-automata-image-i2.md §8) — the same for a push-down automaton and a Turing machine (their moves compared as
// moves), and two more measures: whether the states were placed in the picture's order (against the places the lab file keeps), and
// whether the marks «راجِع هذه أولًا» fall on what was read wrongly (how much of the wrong they catch, how much of the right they flag).
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const KEYWORD = Buffer.from("exambank-automaton\0\0\0\0\0", "latin1");   // the lab's iTXt chunk: keyword, uncompressed, no language, no translated keyword

/** A lab-saved PNG → { text: the lab file it carries ("" when none), picture: the PNG without that chunk }. null: not a sound PNG. */
export function splitCarried(bytes) {
  const b = Buffer.from(bytes);
  if (b.length < 20 || !b.subarray(0, 8).equals(PNG)) return null;
  const kept = [PNG];
  let text = "", ended = false;
  for (let at = 8; at < b.length;) {
    if (at + 12 > b.length) return null;
    const length = b.readUInt32BE(at), end = at + 12 + length;
    if (end > b.length) return null;
    const type = b.toString("latin1", at + 4, at + 8), data = b.subarray(at + 8, at + 8 + length);
    if (type === "iTXt" && data.subarray(0, KEYWORD.length).equals(KEYWORD)) text = data.subarray(KEYWORD.length).toString("utf8");
    else kept.push(b.subarray(at, end));
    at = end;
    if (type === "IEND") { ended = at === b.length; break; }
  }
  return ended ? { text, picture: Buffer.concat(kept) } : null;
}

/** The machine of a lab file's text ({ format: "exambank-automaton", automaton }) — null when the text is not one. */
export function expectedOf(text) {
  try {
    const file = JSON.parse(text);
    const a = file && file.format === "exambank-automaton" ? file.automaton : null;
    return a && Array.isArray(a.states) && Array.isArray(a.transitions) && ["DFA", "NFA", "PDA", "TM"].includes(a.kind) ? a : null;
  } catch { return null; }
}
/** The places a lab file keeps for its states ({ state: [column, row] }: those the learner placed) — null when it keeps none. */
export function expectedLayoutOf(text) {
  try {
    const file = JSON.parse(text);
    const l = file && file.format === "exambank-automaton" ? file.layout : null;
    return l && typeof l === "object" && !Array.isArray(l) && Object.keys(l).length ? l : null;
  } catch { return null; }
}

const EPS = new Set(["ε", "λ"]);
/** One transition as what it DOES: a finite automaton's triple; a push-down automaton's move (a pop is a pop, whether or not the popped
 *  symbol is written again); a Turing machine's move. */
const arrowKey = t => JSON.stringify(Array.isArray(t) ? [t[0], EPS.has(t[1]) ? "ε" : t[1], t[2]]
  : "top" in t ? [t.from, t.read, t.top, t.op, t.op === "push" ? String(t.write ?? "") : "", t.to]
  : [t.from, t.read, t.write, t.move, t.to]);
const endsOf = t => (Array.isArray(t) ? [t[0], t[2]] : [t.from, t.to]);
const tally = (expected, got) => {
  const e = new Set(expected), g = new Set(got);
  const right = [...e].filter(x => g.has(x)).length;
  return { expected: e.size, read: g.size, right, missed: e.size - right, extra: g.size - right };
};

/** One picture: the machine read against the machine drawn. `got` null: nothing was read. */
export function compareMachines(expected, got) {
  const none = { kind: "", states: [], start: null, accept: [], transitions: [] };
  const g = got ?? none;
  const states = tally(expected.states, g.states), accepting = tally(expected.accept ?? [], g.accept ?? []);
  const arrows = tally(expected.transitions.map(arrowKey), (g.transitions ?? []).map(arrowKey));
  const start = !!got && g.start === expected.start;
  const whole = (t) => t.missed === 0 && t.extra === 0;
  return { read: !!got, states, accepting, arrows, start, kind: !!got && g.kind === expected.kind, exact: !!got && start && whole(states) && whole(accepting) && whole(arrows) };
}

/** All pictures: how many were read exactly, and the shares over every state and every arrow drawn. */
export function summarize(rows) {
  const sum = (pick) => rows.reduce((n, r) => n + pick(r), 0);
  const share = (right, of) => (of === 0 ? null : Math.round((right / of) * 1000) / 10);
  const drawn = { states: sum(r => r.states.expected), arrows: sum(r => r.arrows.expected) };
  const readCount = { states: sum(r => r.states.read), arrows: sum(r => r.arrows.read) };
  const right = { states: sum(r => r.states.right), arrows: sum(r => r.arrows.right) };
  return {
    pictures: rows.length, read: rows.filter(r => r.read).length, exact: rows.filter(r => r.exact).length, startRight: rows.filter(r => r.start).length,
    statesFound: share(right.states, drawn.states), statesSound: share(right.states, readCount.states),      // of the drawn, found · of the read, in the picture
    arrowsFound: share(right.arrows, drawn.arrows), arrowsSound: share(right.arrows, readCount.arrows),
  };
}

// ── AUTO-I2: the places and the marks ──────────────────────────────────────────────────────────────────────────────────────────
const side = d => (Math.abs(d) < 0.5 ? 0 : Math.sign(d));
/**
 * The states' places read against the places the lab file keeps: over every pair of states placed in both, whether the reading has
 * them in the same order left-to-right AND top-to-bottom (within half a cell is «the same column / row»). null: nothing to compare.
 */
export function comparePlaces(expected, got) {
  if (!expected || !got) return null;
  const both = Object.keys(expected).filter(q => Array.isArray(expected[q]) && Array.isArray(got[q]));
  let pairs = 0, agree = 0;
  for (let i = 0; i < both.length; i++) for (let j = i + 1; j < both.length; j++) {
    const [a, b] = [both[i], both[j]];
    pairs++;
    if (side(expected[a][0] - expected[b][0]) === side(got[a][0] - got[b][0]) && side(expected[a][1] - expected[b][1]) === side(got[a][1] - got[b][1])) agree++;
  }
  return pairs ? { pairs, agree } : null;
}

/**
 * The marks against what was really read wrongly. A state read is wrong when it is not a state of the machine drawn. A drawn arrow
 * (from → to) read is wrong when what it carries is not what the machine drawn has between those two states. For each: how many were
 * wrong and how many of those were marked; how many were right and how many of those were marked all the same.
 */
export function compareMarks(expected, got, review) {
  const none = { wrong: 0, wrongMarked: 0, right: 0, rightMarked: 0 };
  if (!got) return { states: { ...none }, arrows: { ...none } };
  const marks = { states: new Set(review?.states ?? []), arrows: new Set((review?.arrows ?? []).map(a => a.join(" "))) };
  const count = (items, isWrong, marked) => {
    const out = { ...none };
    for (const x of items) { const w = isWrong(x), m = marked(x); if (w) { out.wrong++; if (m) out.wrongMarked++; } else { out.right++; if (m) out.rightMarked++; } }
    return out;
  };
  const carried = m => { const by = new Map(); for (const t of m.transitions ?? []) { const k = endsOf(t).join(" "); by.set(k, [...(by.get(k) ?? []), arrowKey(t)].sort()); } return by; };
  const drawn = carried(expected), read = carried(got);
  return {
    states: count(got.states ?? [], q => !expected.states.includes(q), q => marks.states.has(q)),
    arrows: count([...read.keys()], k => JSON.stringify(read.get(k)) !== JSON.stringify(drawn.get(k) ?? []), k => marks.arrows.has(k)),
  };
}

/** All pictures, by what the second phase adds: by kind, the places, the marks. `rows`: { expectedKind, kind, exact, places, marks }. */
export function summarizeReading(rows) {
  const share = (n, of) => (of === 0 ? null : Math.round((n / of) * 1000) / 10);
  const byKind = {};
  for (const r of rows) { const k = (byKind[r.expectedKind] ??= { pictures: 0, exact: 0, kindRight: 0 }); k.pictures++; if (r.exact) k.exact++; if (r.kind) k.kindRight++; }
  const placed = rows.filter(r => r.places);
  const sum = pick => rows.reduce((n, r) => n + pick(r.marks ?? { states: {}, arrows: {} }), 0);
  const wrong = sum(m => (m.states.wrong ?? 0) + (m.arrows.wrong ?? 0)), wrongMarked = sum(m => (m.states.wrongMarked ?? 0) + (m.arrows.wrongMarked ?? 0));
  const right = sum(m => (m.states.right ?? 0) + (m.arrows.right ?? 0)), rightMarked = sum(m => (m.states.rightMarked ?? 0) + (m.arrows.rightMarked ?? 0));
  return {
    byKind,
    placesCompared: placed.length, placesAgree: share(placed.reduce((n, r) => n + r.places.agree, 0), placed.reduce((n, r) => n + r.places.pairs, 0)),
    wrongRead: wrong, wrongMarked: share(wrongMarked, wrong),          // of what was read wrongly, the share that carried a mark
    rightRead: right, rightMarked: share(rightMarked, right),          // of what was read rightly, the share that carried one all the same
  };
}
