// RT1 — «محرّر زمن التشغيل»: from COUNTS to a FORMULA. The counter gives exact numbers of operations for many input sizes n; this
// module finds the exact running-time function that produced them (T(n) = 4n + 2, 5n²/2 + 17n/2 + 3, 3⌊log₂n⌋ + 4 …) with exact
// fractions, accepts it only when it predicts EVERY other sample too, and reads the order of growth O(…) from its leading term.
// When no exact formula fits (a recursion like Fibonacci, a loop that counts digits …), the order is ESTIMATED from the growth and said
// to be an estimate — never presented as exact.

export type Basis = "exp" | "n3" | "n2" | "nlog" | "n" | "sqrt" | "log" | "1";
export type Domain = "all" | "even" | "pow2" | "square" | "consecutive";
export type OrderClass = "1" | "log" | "sqrt" | "n" | "nlog" | "n2" | "n3" | "exp";

/** A fraction of big integers (exact: no rounding in a fit). */
export type Q = { p: bigint; q: bigint };
const absB = (a: bigint) => (a < 0n ? -a : a);
function gcd(a: bigint, b: bigint): bigint { a = absB(a); b = absB(b); while (b) { [a, b] = [b, a % b]; } return a || 1n; }
export function q(p: bigint | number, d: bigint | number = 1n): Q {
  let P = BigInt(p), D = BigInt(d);
  if (D < 0n) { P = -P; D = -D; }
  const g = gcd(P, D);
  return { p: P / g, q: D / g };
}
const add = (a: Q, b: Q) => q(a.p * b.q + b.p * a.q, a.q * b.q);
const sub = (a: Q, b: Q) => q(a.p * b.q - b.p * a.q, a.q * b.q);
const mul = (a: Q, b: Q) => q(a.p * b.p, a.q * b.q);
const div = (a: Q, b: Q) => q(a.p * b.q, a.q * b.p);
const isZero = (a: Q) => a.p === 0n;

export type Term = { basis: Basis; c: Q };
export type Formula = { terms: Term[]; domain: Domain; from: number };

const ilog2 = (n: number) => Math.floor(Math.log2(n) + 1e-9);
const isPow2 = (n: number) => n >= 1 && (n & (n - 1)) === 0;
const isqrt = (n: number) => Math.floor(Math.sqrt(n) + 1e-9);
const isSquare = (n: number) => isqrt(n) ** 2 === n;

/** The value of a basis at n (exact only where its domain holds: log at powers of 2, sqrt at squares). */
function basisAt(b: Basis, n: number): Q {
  switch (b) {
    case "1": return q(1);
    case "n": return q(n);
    case "n2": return q(BigInt(n) * BigInt(n));
    case "n3": return q(BigInt(n) ** 3n);
    case "log": return q(ilog2(n));
    case "nlog": return q(BigInt(n) * BigInt(ilog2(n)));
    case "sqrt": return q(isqrt(n));
    case "exp": return q(2n ** BigInt(n));
  }
}

export type Sample = { n: number; v: number };

/** Solve the square system exactly (Gauss), or null when it is singular. */
function solve(rows: Q[][], rhs: Q[]): Q[] | null {
  const m = rows.length;
  const a = rows.map((r, i) => [...r, rhs[i]]);
  for (let c = 0; c < m; c++) {
    const p = a.findIndex((r, i) => i >= c && !isZero(r[c]));
    if (p < 0) return null;
    [a[c], a[p]] = [a[p], a[c]];
    for (let r = 0; r < m; r++) {
      if (r === c || isZero(a[r][c])) continue;
      const f = div(a[r][c], a[c][c]);
      for (let k = c; k <= m; k++) a[r][k] = sub(a[r][k], mul(f, a[c][k]));
    }
  }
  return a.map((r, i) => div(r[m], r[i]));
}

function evalAt(terms: Term[], n: number): Q {
  return terms.reduce((s, t) => add(s, mul(t.c, basisAt(t.basis, n))), q(0));
}
const eqNum = (a: Q, v: number) => a.q === 1n && a.p === BigInt(v);

/** Try one family: fit on `fitAt`, check on `check` (the other samples of its domain). */
function tryFit(bases: Basis[], pts: Sample[], fitAt: Sample[], check: Sample[], minChecks: number): Term[] | null {
  if (fitAt.length < bases.length || check.length < minChecks) return null;
  const use = fitAt.slice(0, bases.length);
  const sol = solve(use.map(s => bases.map(b => basisAt(b, s.n))), use.map(s => q(s.v)));
  if (!sol) return null;
  const terms = bases.map((basis, i) => ({ basis, c: sol[i] })).filter(t => !isZero(t.c));
  for (const s of pts) if (!eqNum(evalAt(terms, s.n), s.v)) return null;
  // a fit whose fractions are wild is a coincidence, not the program's formula
  if (terms.some(t => t.c.q > 64n)) return null;
  return terms;
}

/** The exact formula of the samples, or null. Samples are counts at sizes n ≥ 1. */
export function fitFormula(all: readonly Sample[]): Formula | null {
  const pts = [...all].filter(s => s.n >= 1).sort((a, b) => a.n - b.n);
  if (pts.length === 0) return null;
  if (pts.every(s => s.v === pts[0].v)) return { terms: pts[0].v ? [{ basis: "1", c: q(pts[0].v) }] : [], domain: "all", from: 1 };
  // polynomials of degree 1…3: fitted on n = 4, 5, 6, 7 and checked on every n ≥ 4 (the small sizes may differ: «لكل n ≥ …»)
  const big = pts.filter(s => s.n >= 4);
  for (const bases of [["n", "1"], ["n2", "n", "1"], ["n3", "n2", "n", "1"]] as Basis[][]) {
    const terms = tryFit(bases, big, big, big.slice(bases.length), 3);
    if (terms) return { terms, domain: "all", from: firstFrom(pts, terms) };
  }
  // n / 2 rounded down (a loop to the middle): the same polynomials on the even sizes
  const even = pts.filter(s => s.n >= 4 && s.n % 2 === 0);
  for (const bases of [["n", "1"], ["n2", "n", "1"]] as Basis[][]) {
    const terms = tryFit(bases, even, even, even.slice(bases.length), 3);
    if (terms) return { terms, domain: "even", from: 1 };
  }
  // logarithmic families at the powers of 2 (n = 2, 4, 8, 16 …)
  const p2 = pts.filter(s => isPow2(s.n) && s.n >= 2);
  for (const bases of [["log", "1"], ["nlog", "n", "1"], ["nlog", "n", "log", "1"]] as Basis[][]) {
    const terms = tryFit(bases, p2, p2, p2.slice(bases.length), 2);
    if (terms) {
      const everywhere = pts.filter(s => s.n >= 2).every(s => eqNum(evalAt(terms, s.n), s.v));
      const at1 = pts.find(s => s.n === 1);
      return { terms, domain: everywhere ? "all" : "pow2", from: at1 && eqNum(evalAt(terms, 1), at1.v) ? 1 : 2 };
    }
  }
  // the square root at the perfect squares (n = 4, 9, 16, 64 …)
  const sq = pts.filter(s => isSquare(s.n) && s.n >= 4);
  {
    const terms = tryFit(["sqrt", "1"], sq, sq, sq.slice(2), 2);
    if (terms) {
      const everywhere = pts.filter(s => s.n >= 4).every(s => eqNum(evalAt(terms, s.n), s.v));
      return { terms, domain: everywhere ? "all" : "square", from: firstFrom(pts, terms) };
    }
  }
  // 2ⁿ (the towers of Hanoi): on consecutive n
  const run = pts.filter(s => s.n <= 40);
  for (const bases of [["exp", "1"], ["exp", "n", "1"]] as Basis[][]) {
    const terms = tryFit(bases, run, run, run.slice(bases.length), 3);
    if (terms && terms.some(t => t.basis === "exp")) return { terms, domain: "consecutive", from: 1 };
  }
  return null;
}

function firstFrom(pts: Sample[], terms: Term[]): number {
  let from = 1;
  for (const s of pts) if (!eqNum(evalAt(terms, s.n), s.v)) from = s.n + 1;
  return from;
}

const ORDER_OF: Record<Basis, OrderClass> = { exp: "exp", n3: "n3", n2: "n2", nlog: "nlog", n: "n", sqrt: "sqrt", log: "log", "1": "1" };
const BASIS_RANK: Basis[] = ["exp", "n3", "n2", "nlog", "n", "sqrt", "log", "1"];

/** The order of growth of an exact formula: its leading term (an empty formula — no operation at all — is O(1)). */
export function orderOf(f: Formula): OrderClass {
  for (const b of BASIS_RANK) if (f.terms.some(t => t.basis === b && !isZero(t.c))) return ORDER_OF[b];
  return "1";
}

/** The order ESTIMATED from the samples when no exact formula was found. */
export function estimateOrder(all: readonly Sample[]): { order: OrderClass; ratio: number | null } {
  const pts = [...all].filter(s => s.n >= 1).sort((a, b) => a.n - b.n);
  if (pts.length < 2 || pts.every(s => s.v === pts[0].v)) return { order: "1", ratio: null };
  // exponential: the consecutive sizes (up to 12) end with each step multiplying the count by about the same factor > 1.3, and the
  // next size measured (if the budget reached it) is far beyond what a polynomial gives
  const small = pts.filter(s => s.n <= 12);
  const tail = small.slice(-4);
  if (tail.length === 4 && tail[0].n >= 6 && tail.every((s, i) => i === 0 || s.n === tail[i - 1].n + 1)) {
    const rs = tail.slice(1).map((s, i) => s.v / Math.max(1, tail[i].v));
    const after = pts.find(s => s.n === 16);
    const jump = after ? after.v / Math.max(1, tail[3].v) : Infinity;
    if (rs.every(r => r > 1.3) && jump > 1.3 ** 4) return { order: "exp", ratio: rs[rs.length - 1] };
  }
  // otherwise: T ≈ a·f(n) + b on the sizes ≥ 8 — the family that fits best
  const use = pts.filter(s => s.n >= 8);
  const sample = use.length >= 3 ? use : pts;
  const fns: [OrderClass, (n: number) => number][] = [
    ["log", n => Math.log2(n)], ["sqrt", n => Math.sqrt(n)], ["n", n => n], ["nlog", n => n * Math.log2(n)], ["n2", n => n * n], ["n3", n => n ** 3],
  ];
  let best: { order: OrderClass; err: number } = { order: "1", err: Infinity };
  for (const [order, f] of fns) {
    const xs = sample.map(s => f(s.n)), ys = sample.map(s => s.v);
    const mx = avg(xs), my = avg(ys);
    const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    if (sxx === 0) continue;
    const a = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / sxx;
    if (a <= 0) continue;
    const b = my - a * mx;
    const err = Math.max(...ys.map((y, i) => Math.abs(y - (a * xs[i] + b)) / Math.max(1, y)));
    if (err < best.err - 1e-6) best = { order, err };
  }
  const last = pts[pts.length - 1], half = pts.find(s => s.n * 2 === last.n);
  return { order: best.order, ratio: half ? last.v / Math.max(1, half.v) : null };
}
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

// ── how a formula is written ──────────────────────────────────────────────────────────────────────────────────────────────
const BASIS_TEXT: Record<Basis, string> = { exp: "2ⁿ", n3: "n³", n2: "n²", nlog: "n·log₂n", n: "n", sqrt: "√n", log: "log₂n", "1": "" };

/** «5n²/2 + 17n/2 + 3» — the terms from the largest, fractions as the book writes them. */
export function formulaText(f: Formula): string {
  const terms = BASIS_RANK.flatMap(b => f.terms.filter(t => t.basis === b && !isZero(t.c)));
  if (terms.length === 0) return "0";
  return terms.map((t, i) => {
    const p = absB(t.c.p), d = t.c.q;
    const base = BASIS_TEXT[t.basis];
    let body = !base ? String(p) : p === 1n ? base : base === "2ⁿ" ? p + "·2ⁿ" : p + base;
    if (d !== 1n) body += "/" + d;
    const sign = t.c.p < 0n ? (i === 0 ? "−" : " − ") : i === 0 ? "" : " + ";
    return sign + body;
  }).join("");
}

/** The formula's value at n (for the table of large sizes); exact for the polynomial ones. */
export function formulaAt(f: Formula, n: number): number {
  return f.terms.reduce((s, t) => {
    const c = Number(t.c.p) / Number(t.c.q);
    const x = t.basis === "1" ? 1 : t.basis === "n" ? n : t.basis === "n2" ? n * n : t.basis === "n3" ? n ** 3 : t.basis === "log" ? Math.log2(n)
      : t.basis === "nlog" ? n * Math.log2(n) : t.basis === "sqrt" ? Math.sqrt(n) : 2 ** n;
    return s + c * x;
  }, 0);
}

export const ORDER_TEXT: Record<OrderClass, { o: string; name: string }> = {
  "1": { o: "O(1)", name: "ثابتة" },
  log: { o: "O(log n)", name: "لوغاريثمية" },
  sqrt: { o: "O(√n)", name: "جذرية" },
  n: { o: "O(n)", name: "خطية" },
  nlog: { o: "O(n log n)", name: "خطية لوغاريثمية" },
  n2: { o: "O(n²)", name: "تربيعية" },
  n3: { o: "O(n³)", name: "تكعيبية" },
  exp: { o: "O(2ⁿ)", name: "أُسّية" },
};
/** From the most efficient to the least (the book's comparison of the orders). */
export const ORDER_RANK: readonly OrderClass[] = ["1", "log", "sqrt", "n", "nlog", "n2", "n3", "exp"];

export const DOMAIN_TEXT: Record<Domain, string> = {
  all: "",
  even: "عندما n زوجي",
  pow2: "عندما n قوّة للعدد 2 (1، 2، 4، 8 …)",
  square: "عندما n مربّع كامل (1، 4، 9، 16 …)",
  consecutive: "",
};
