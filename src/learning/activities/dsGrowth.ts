// DS2 (docs/enterprise-ds2-visualizers.md) — the strict reader of `simulation / ds-growth / v1` and its plain arithmetic. The counts are
// data: each was printed by a program that counts its own operations, proven with the real C# compiler. Unreadable → null.
export type GrowthSeries = { name: string; order: string; lines: string[]; counts: number[] };
export type Growth = { what: string; ns: number[]; series: GrowthSeries[]; note?: string };
const text = (v: unknown, max: number): v is string => typeof v === "string" && v.trim() !== "" && v.length <= max;
const count = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const up = (a: number[]) => a.every((v, i) => i === 0 || v > a[i - 1]);

export function readGrowth(config: unknown): Growth | null {
  const c = (config && typeof config === "object" ? config : {}) as Record<string, unknown>;
  if (!text(c.what, 80) || !Array.isArray(c.ns) || c.ns.length < 3 || c.ns.length > 16 || !c.ns.every(count) || !up(c.ns)) return null;
  if (!Array.isArray(c.series) || !c.series.length || c.series.length > 4 || (c.note !== undefined && !text(c.note, 400))) return null;
  const series: GrowthSeries[] = [];
  for (const raw of c.series) {
    const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    if (!text(s.name, 60) || !text(s.order, 24) || !text(s.code, 2000) || !Array.isArray(s.counts) || s.counts.length !== c.ns.length || !s.counts.every(count)) return null;
    series.push({ name: s.name, order: s.order, lines: s.code.split("\n"), counts: s.counts });
  }
  return { what: c.what, ns: c.ns, series, ...(c.note ? { note: c.note as string } : {}) };
}

/** A round top of an axis that holds `max` (1, 2 or 5 times a power of ten). */
export function niceTop(max: number): number {
  if (max <= 1) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 5, 10].map(k => k * p).find(v => v >= max)!;
}
/** «4.0 أضعاف»: how many times `b` is `a`, one decimal (null when `a` is 0). */
export const ratio = (a: number, b: number): string | null => (a > 0 ? String(Math.round((b / a) * 10) / 10) : null);
/** Digits in groups, left to right. */
export const digits = (v: number) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
