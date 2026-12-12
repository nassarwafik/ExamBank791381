// AUTO-I1 (docs/enterprise-automata-image-i1.md §8) — measuring how well «آلة من صورة» reads: the PURE part (no network, no key).
//   • the expected machine of a picture: a picture the lab saved carries its machine as text (one iTXt chunk, AUTO-J1) — that machine is
//     the answer the reading is compared with, and the chunk is REMOVED from the copy that is read (the reading sees pixels only);
//     a photo has its machine in a lab file of the same name beside it (photo.jpg + photo.json);
//   • the comparison: states by name, the start state, the accepting states, the arrows as (from, symbol, to) — what was read
//     rightly, what was missed, what was read and is not in the picture.
// scripts/measure-automaton-image.mjs is the command that asks the provider (the owner's, with the owner's key; never in CI).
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
    return a && Array.isArray(a.states) && Array.isArray(a.transitions) && (a.kind === "DFA" || a.kind === "NFA") ? a : null;
  } catch { return null; }
}

const EPS = new Set(["ε", "λ"]);
const arrowKey = t => JSON.stringify([t[0], EPS.has(t[1]) ? "ε" : t[1], t[2]]);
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
