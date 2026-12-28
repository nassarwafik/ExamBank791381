// EDU-06 (docs/enterprise-edu06-simulators.md) — what each state of a simulator's machine MEANS, for the simulators whose drawing does not say
// it: { block id: { state: [text, when] } }. `when(word)` is the meaning as a condition on the word read so far; meanings.edu06.test.ts runs
// the machine on every short word and checks that it is in a state exactly when that state's condition holds. Only the text is published.
// Not given on purpose: an exercise that asks what the machine does, a machine with a planted mistake, and a product of two machines.
const count = (w, s) => [...w].filter(c => c === s).length;
const has = (w, part) => w.includes(part), ends = (w, s) => w.endsWith(s), starts = (w, s) => w.startsWith(s);
const ways = (w, part) => [...w].filter((_, i) => w.startsWith(part, i)).length;
const named = (names, list) => Object.fromEntries(names.map((n, i) => [n, list[i]]));

const PARITY = [["عدد الرموز المقروءة زوجي", w => w.length % 2 === 0], ["عدد الرموز المقروءة فردي", w => w.length % 2 === 1]];
const HAS_AB = [["لم نقرأ a بعد", w => !has(w, "a")], ["قرأنا a، ولم يظهر ab", w => has(w, "a") && !has(w, "ab")], ["ظهر ab", w => has(w, "ab")]];
const HAS_AA = [["لم يظهر aa، والرمز الأخير ليس a", w => !has(w, "aa") && !ends(w, "a")], ["لم يظهر aa، والرمز الأخير a", w => !has(w, "aa") && ends(w, "a")], ["ظهر aa", w => has(w, "aa")]];
const AA_END = [...HAS_AA.slice(0, 2), ["ظهر aa، والرمز الأخير a", w => has(w, "aa") && ends(w, "a")], ["ظهر aa، والرمز الأخير ليس a", w => has(w, "aa") && !ends(w, "a")]];
const TWO_A = [["لا توجد a حتى الآن", w => count(w, "a") === 0], ["a مرة واحدة", w => count(w, "a") === 1], ["a مرتين أو أكثر", w => count(w, "a") >= 2]];
const TWO_CC = [["لم يظهر cc، والرمز الأخير ليس c", w => ways(w, "cc") === 0 && !ends(w, "c")], ["لم يظهر cc، والرمز الأخير c", w => ways(w, "cc") === 0 && ends(w, "c")],
  ["ظهر cc مرة، والرمز الأخير c", w => ways(w, "cc") === 1 && ends(w, "c")], ["ظهر cc مرتين أو أكثر", w => ways(w, "cc") >= 2], ["ظهر cc مرة، والرمز الأخير ليس c", w => ways(w, "cc") === 1 && !ends(w, "c")]];
const ENDS_AB = [["الكلمة حتى الآن لا تنتهي بـ a ولا بـ ab", w => !ends(w, "a") && !ends(w, "ab")], ["الرمز الأخير a", w => ends(w, "a")], ["الكلمة حتى الآن تنتهي بـ ab", w => ends(w, "ab")]];
const STARTS_AB = [["لم نقرأ شيئًا بعد", w => w === ""], ["قرأنا a فقط", w => w === "a"], ["بدأت الكلمة بـ ab", w => starts(w, "ab")], ["بداية الكلمة ليست ab", w => w !== "" && w !== "a" && !starts(w, "ab")]];
const NO_AA = [["الرمز الأخير ليس a", w => !ends(w, "a")], ["الرمز الأخير a", w => ends(w, "a")]];
const FIRST = [["لم نقرأ شيئًا بعد", w => w === ""], ["بدأت الكلمة بـ b", w => starts(w, "b")], ["بدأت الكلمة بـ a", w => starts(w, "a")]];
const PAIRS = [["قرأنا أزواج ab كاملة، أو لا شيء", w => /^(ab)*$/.test(w)], ["أزواج كاملة وبعدها a", w => /^(ab)*a$/.test(w)], ["ليست الكلمة أزواج ab", w => !/^(ab)*a?$/.test(w)]];

const a = w => count(w, "a"), b = w => count(w, "b");
const AN_BN = [["لم نقرأ شيئًا بعد", w => w === ""], ["نقرأ a، ولكل a رمز في المكدّس", w => w !== "" && b(w) === 0], ["عدد b يساوي عدد a، والمكدّس فارغ", w => b(w) > 0 && a(w) === b(w)], ["نقرأ b، وبقي في المكدّس رمز لكل a بلا b", w => b(w) > 0 && a(w) > b(w)]];
const AN1_BN = [["لم نقرأ شيئًا بعد", w => w === ""], ["قرأنا a واحدة: هي الزائدة", w => w === "a"], ["نقرأ a، ولكل a رمز في المكدّس", w => a(w) > 1 && b(w) === 0], ["نقرأ b، وما زال عدد a أكبر بأكثر من 1", w => b(w) > 0 && a(w) > b(w) + 1], ["عدد a أكبر من عدد b بـ 1 بالضبط", w => b(w) > 0 && a(w) === b(w) + 1]];
const AN_B2N = [["لم نقرأ شيئًا بعد", w => w === ""], ["نقرأ a، ولكل a رمزان في المكدّس", w => w !== "" && b(w) === 0], ["نقرأ b، وبقيت رموز في المكدّس", w => b(w) > 0 && b(w) < 2 * a(w)], ["عدد b ضعف عدد a، والمكدّس فارغ", w => b(w) > 0 && b(w) === 2 * a(w)]];
const mirrored = w => { const [x, y] = w.split("c"); return y !== undefined && y.length === x.length; };
const MIRROR = [["نقرأ w وندفع كل رمز", w => !has(w, "c")], ["بعد c: نقارن كل رمز بقمة المكدّس", w => has(w, "c") && !mirrored(w)], ["قرأنا المرآة كاملة، والمكدّس فارغ", w => has(w, "c") && mirrored(w)]];

const Q = n => Array.from({ length: n }, (_, i) => "q" + i), P = n => Array.from({ length: n }, (_, i) => "p" + i), TT = n => Array.from({ length: n }, (_, i) => "t" + i);
export const MEANINGS = {
  "m02-l03-p02-b04": named(Q(2), PARITY), "m02-l05-p02-b02": named(Q(2), PARITY), "m04-l02-p03-b03": named(P(2), PARITY), "m07-l02-p02-b05": named(P(2), PARITY),
  "m02-l05-p01-b03": named(Q(3), HAS_AB),
  "m03-l02-p01-b02": named(Q(3), HAS_AA), "m04-l02-p03-b04": named(TT(3), HAS_AA), "m07-l02-p03-b04": named(Q(3), HAS_AA), "m07-l02-p03-b05": named(Q(3), HAS_AA),
  "m03-l02-p02-b02": named(Q(4), AA_END), "m03-l02-p02-b04": named(Q(4), AA_END),
  "m03-l03-p01-b02": named(Q(3), TWO_A), "m03-l05-p02-b02": named(Q(5), TWO_CC), "m03-l08-p01-b02": named(Q(3), ENDS_AB),
  "m04-l02-p03-b02": named(Q(4), STARTS_AB), "m07-l02-p02-b04": named(Q(4), STARTS_AB), "m07-l02-p05-b04": named(Q(4), STARTS_AB),
  "m04-l03-p01-b03": named(Q(2), NO_AA), "m07-l02-p04-b04": named(Q(2), NO_AA), "m07-l02-p04-b05": named(P(3), FIRST), "m07-l02-p11-b08": named(Q(3), PAIRS),
  "m08-l02-p01-b02": named(Q(4), AN_BN), "m08-l02-p02-b04": named(Q(4), AN_BN), "m09-l02-p02-b04": named(Q(4), AN_BN),
  "m08-l02-p04-b05": named(Q(5), AN1_BN), "m08-l05-p01-b02": named(Q(4), AN_B2N), "m09-l04-p01-b02": named(Q(3), MIRROR),
};
