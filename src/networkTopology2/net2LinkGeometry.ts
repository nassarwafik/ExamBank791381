// N3 (docs/enterprise-network-lab-tool-design.md §13) — the network lab's cable paths, in the diagram's units (viewBox 1000 × 640).
// Pure geometry: no DOM, no state. Used by Net2Diagram only when a host passes `linkStyle`.
import type { Net2Link } from "../net2Model";

type Pt = { x: number; y: number };
export type Net2LinkStyle = "straight" | "elbow" | "curve";
export const NET2_LINK_STYLES: readonly Net2LinkStyle[] = Object.freeze(["straight", "elbow", "curve"]);
/** A device's box around its centre, in diagram units (the glyph and its name below it): a port label is placed just outside it. */
const BOX = { left: -62, right: 62, top: -54, bottom: 76 };
const outside = (p: Pt, c: Pt) => p.x < c.x + BOX.left || p.x > c.x + BOX.right || p.y < c.y + BOX.top || p.y > c.y + BOX.bottom;
/** The point `d` units along a polyline (clamped to its ends). */
function along(ps: readonly Pt[], d: number): Pt {
  let left = Math.max(0, d);
  for (let i = 1; i < ps.length; i++) {
    const a = ps[i - 1], b = ps[i], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len >= left && len > 0) return { x: a.x + ((b.x - a.x) * left) / len, y: a.y + ((b.y - a.y) * left) / len };
    left -= len;
  }
  return ps[ps.length - 1];
}
const lengthOf = (ps: readonly Pt[]) => ps.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - ps[i].x, p.y - ps[i].y), 0);
/** Where a port label goes: the first point along the cable outside its device's box (+ a margin), never past 42 % of the cable. */
/** N4 — the port's status light sits where the cable leaves its device's box; the label a little further out. */
function endPoints(ps: readonly Pt[], centre: Pt, extra = 0): { light: Pt; label: Pt } {
  const total = lengthOf(ps), step = 6;
  let d = 0;
  while (d < total * 0.42 && !outside(along(ps, d), centre)) d += step;
  return { light: along(ps, Math.min(d, total * 0.3)), label: along(ps, Math.min(d + 22 + extra, total * 0.42)) };
}
/** Where one end of a right-angled cable leaves its device: shifted along the device's edge, and how much further out its label goes. */
export type Net2LinkEnd = { dx: number; dy: number; extra: number };
export const r1 = (n: number) => Math.round(n * 10) / 10;
/**
 * A cable's path between two device centres (diagram units). `offset` spreads parallel cables apart (perpendicular to the chord).
 * Returns the SVG path, the polyline it follows (for the labels), and the two port-label points (a's end, b's end).
 */
export function linkGeometry(a: Pt, b: Pt, style: Net2LinkStyle, offset = 0, ends?: { a: Net2LinkEnd; b: Net2LinkEnd }): { d: string; points: Pt[]; la: Pt; lb: Pt; ea: Pt; eb: Pt } {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  const n = ends ? { x: 0, y: 0 } : { x: (-dy / len) * offset, y: (dx / len) * offset };
  const A = { x: a.x + n.x + (ends?.a.dx ?? 0), y: a.y + n.y + (ends?.a.dy ?? 0) }, B = { x: b.x + n.x + (ends?.b.dx ?? 0), y: b.y + n.y + (ends?.b.dy ?? 0) };
  const wide = isWide(a, b);
  let points: Pt[], d: string;
  if (style === "elbow") {
    if (wide) { const mx = (A.x + B.x) / 2 + n.x; points = [A, { x: mx, y: A.y }, { x: mx, y: B.y }, B]; }
    else { const my = (A.y + B.y) / 2 + n.y; points = [A, { x: A.x, y: my }, { x: B.x, y: my }, B]; }
    d = "M" + points.map(p => r1(p.x) + " " + r1(p.y)).join(" L");
  } else if (style === "curve") {
    const c1 = wide ? { x: A.x + (B.x - A.x) / 2, y: A.y } : { x: A.x, y: A.y + (B.y - A.y) / 2 };
    const c2 = wide ? { x: B.x - (B.x - A.x) / 2, y: B.y } : { x: B.x, y: B.y - (B.y - A.y) / 2 };
    points = Array.from({ length: 25 }, (_, i) => {
      const t = i / 24, u = 1 - t;
      return { x: u * u * u * A.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * B.x, y: u * u * u * A.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * B.y };
    });
    d = "M" + r1(A.x) + " " + r1(A.y) + " C" + [c1, c2, B].map(p => r1(p.x) + " " + r1(p.y)).join(" ");
  } else {
    points = [A, B];
    d = "M" + r1(A.x) + " " + r1(A.y) + " L" + r1(B.x) + " " + r1(B.y);
  }
  const A2 = endPoints(points, a, ends?.a.extra), B2 = endPoints([...points].reverse(), b, ends?.b.extra);
  return { d, points, la: A2.label, lb: B2.label, ea: A2.light, eb: B2.light };
}
/** A right-angled cable leaves sideways when the other device is more to the side than above / below it. */
const isWide = (a: Pt, b: Pt) => Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
/**
 * Right-angled cables leaving the same side of a device are fanned out along that side (ordered by where they go, so they do not
 * cross), and every other label is pushed further out, so their port labels never sit on top of each other.
 */
export function elbowEnds(links: readonly Net2Link[], at: (id: string) => Pt | undefined): Map<string, { a: Net2LinkEnd; b: Net2LinkEnd }> {
  const groups = new Map<string, { link: string; side: "a" | "b"; key: number; vertical: boolean }[]>();
  for (const l of links) {
    const pa = at(l.a.deviceId), pb = at(l.b.deviceId);
    if (!pa || !pb) continue;
    const vertical = !isWide(pa, pb);
    for (const [side, me, other] of [["a", pa, pb], ["b", pb, pa]] as const) {
      const dir = vertical ? (other.y >= me.y ? "down" : "up") : (other.x >= me.x ? "right" : "left");
      const k = (side === "a" ? l.a.deviceId : l.b.deviceId) + "|" + dir;
      groups.set(k, [...(groups.get(k) ?? []), { link: l.id, side, key: vertical ? other.x : other.y, vertical }]);
    }
  }
  const out = new Map<string, { a: Net2LinkEnd; b: Net2LinkEnd }>();
  for (const g of groups.values()) {
    g.sort((p, q) => p.key - q.key);
    const half = g[0].vertical ? 46 : 30, gap = g.length > 1 ? Math.min(34, (2 * half) / (g.length - 1)) : 0;
    g.forEach((e, i) => {
      const o = (i - (g.length - 1) / 2) * gap, end = { dx: e.vertical ? o : 0, dy: e.vertical ? 0 : o, extra: g.length > 1 && i % 2 ? 20 : 0 };
      const cur = out.get(e.link) ?? { a: { dx: 0, dy: 0, extra: 0 }, b: { dx: 0, dy: 0, extra: 0 } };
      cur[e.side] = end;
      out.set(e.link, cur);
    });
  }
  return out;
}
/** Each cable's offset among the cables joining the same two devices (0 for a single one; ±18 units apart otherwise). */
export function parallelOffsets(links: readonly Net2Link[]): Map<string, number> {
  const groups = new Map<string, Net2Link[]>();
  for (const l of links) { const k = [l.a.deviceId, l.b.deviceId].sort().join("|"); groups.set(k, [...(groups.get(k) ?? []), l]); }
  const out = new Map<string, number>();
  for (const g of groups.values()) g.forEach((l, i) => {
    // the same side for both directions: a cable drawn b→a has its perpendicular reversed
    const sign = l.a.deviceId <= l.b.deviceId ? 1 : -1;
    out.set(l.id, (i - (g.length - 1) / 2) * 36 * sign);
  });
  return out;
}
