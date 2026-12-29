import type { LearningVisualProps } from "../../types";

/**
 * «مقارنة سريعة: OSI و TCP/IP» (Book 791381, PDF 83) — the mapping the book stresses: OSI has 7 layers, TCP/IP has 4,
 * and the OSI top three (Application, Presentation, Session) collapse into TCP/IP's single Application layer; then
 * Transport↔Transport, Network↔Internet, and Data Link + Physical↔Link. Two aligned columns; each TCP/IP box spans its OSI
 * rows and has a line to EVERY one of them. Motion: the border of the two grouped boxes swells. Reduced motion ⇒ a still mapping.
 */
// OSI is numbered 7→1 top-to-bottom per the book (7 Application … 1 Physical); n carries the book's layer number.
const OSI = [
  { n: 7, en: "Application" }, { n: 6, en: "Presentation" }, { n: 5, en: "Session" },
  { n: 4, en: "Transport" }, { n: 3, en: "Network" }, { n: 2, en: "Data Link" }, { n: 1, en: "Physical" },
];
// TCP/IP is numbered 4→1 (4 Application … 1 Link); each box spans the OSI rows (by array index) it maps onto.
const MAP = [
  { n: 4, en: "Application", from: 0, to: 2 },
  { n: 3, en: "Transport", from: 3, to: 3 },
  { n: 2, en: "Internet", from: 4, to: 4 },
  { n: 1, en: "Link", from: 5, to: 6 },
];
const Y0 = 34, RH = 30, GAP = 5, OX = 212, CW = 162, TX = 6;
export default function OsiVsTcpIp({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const rowY = (i: number) => Y0 + i * (RH + GAP);
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 282"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-row-label" x={TX + CW / 2} y="20" textAnchor="middle" style={{ fontSize: 16 }}>TCP/IP · 4</text>
      <text className="eb-visual-row-label" x={OX + CW / 2} y="20" textAnchor="middle" style={{ fontSize: 16 }}>OSI · 7</text>
      {/* TCP/IP 4 boxes spanning matching OSI rows, joined to each of them */}
      {MAP.map(m => {
        const y = rowY(m.from), hgt = rowY(m.to) + RH - y, grouped = m.to > m.from;
        return (
          <g key={m.en}>
            {OSI.slice(m.from, m.to + 1).map((l, k) => <line key={l.n} className="eb-visual-link is-strong" x1={TX + CW} y1={y + hgt / 2} x2={OX} y2={rowY(m.from + k) + RH / 2} />)}
            <rect className="eb-visual-seg is-v4" x={TX} y={y} width={CW} height={hgt} rx="6" strokeWidth={grouped ? 2.5 : 1.5}>
              {grouped && !reducedMotion && <animate attributeName="stroke-width" dur="2.6s" repeatCount="indefinite" values="2;5;2" />}
            </rect>
            <text className="eb-visual-token" x={TX + CW / 2} y={y + hgt / 2} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{m.n}. {m.en}</text>
          </g>
        );
      })}
      {OSI.map((l, i) => (
        <g key={l.en}>
          <rect className="eb-visual-seg is-v6" x={OX} y={rowY(i)} width={CW} height={RH} rx="5" />
          <text className="eb-visual-token" x={OX + CW / 2} y={rowY(i) + RH / 2} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15, fill: "var(--eb-text-heading)" }}>{l.n}. {l.en}</text>
        </g>
      ))}
    </svg>
  );
}
