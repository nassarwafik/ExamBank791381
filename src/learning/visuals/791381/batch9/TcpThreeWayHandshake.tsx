import type { LearningVisualProps } from "../../types";

/**
 * «مصافحة TCP الثلاثية» (Book 791381, PDF 260) — SYN from the client, SYN-ACK from the server, ACK from the client,
 * then the data. Every message is an arrow from its sender to its receiver, with the page's concept under it (no
 * invented sequence values). Motion: one packet per step, each after the previous one, in the arrow's direction
 * (one-shot). Still frame: all three arrows.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const CLIENT = 42, SERVER = 318;
const STEPS: [string, number, boolean, string][] = [
  ["SYN", 68, true, "طلب اتصال + رقم تسلسل"],
  ["SYN-ACK", 118, false, "‏موافقة + رقم تسلسل + تأكيد SYN"],
  ["ACK", 168, true, "تأكيد الرد"],
];
export default function TcpThreeWayHandshake({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 232"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <line className="eb-visual-divider" x1={CLIENT} y1="34" x2={CLIENT} y2="198" style={{ stroke: "var(--eb-muted)" }} />
      <line className="eb-visual-divider" x1={SERVER} y1="34" x2={SERVER} y2="198" style={{ stroke: "var(--eb-muted)" }} />
      <rect className="eb-visual-node is-target" x="4" y="4" width="76" height="32" rx="7" />
      <text className="eb-visual-node-label" x={CLIENT} y="20" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>العميل</text>
      <rect className="eb-visual-server" x="280" y="4" width="76" height="32" rx="7" />
      <text className="eb-visual-node-label is-inverse" x={SERVER} y="20" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>الخادم</text>

      {STEPS.map(([label, y, out, concept], i) => (
        <g key={label} data-step={label}>
          <text className="eb-visual-token" x="180" y={y - 15} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{`${i + 1} · ${label}`}</text>
          <line className="eb-visual-link is-strong" x1={out ? CLIENT + 4 : CLIENT + 14} y1={y} x2={out ? SERVER - 14 : SERVER - 4} y2={y} />
          {tip(out ? SERVER - 3 : CLIENT + 3, y, out ? 0 : 180)}
          <text className="eb-visual-caption-svg" x="180" y={y + 16} textAnchor="middle" dominantBaseline="central">{concept}</text>
        </g>
      ))}

      {/* one message per step, hidden until its turn; one-shot (freeze) */}
      {!reducedMotion && STEPS.map(([label, y, out], i) => {
        const begin = i === 0 ? "0.3s" : `hs${i - 1}.end`, ends = out ? [CLIENT, SERVER] : [SERVER, CLIENT];
        return (
          <g key={label} className="eb-visual-packet" opacity="0">
            <rect x="-7" y="-5" width="14" height="10" rx="3" />
            <set attributeName="opacity" to="1" begin={begin} fill="freeze" />
            <animateMotion id={`hs${i}`} begin={begin} dur="1.1s" fill="freeze" path={`M ${ends[0]} ${y} L ${ends[1]} ${y}`} />
          </g>
        );
      })}
      <rect x="4" y="200" width="352" height="28" rx="7" style={{ fill: "var(--eb-success-bg)", stroke: "var(--eb-success-tx)" }} />
      <text className="eb-visual-node-label" x="180" y="214" textAnchor="middle" dominantBaseline="central">الاتصال جاهز، ويبدأ تبادل البيانات</text>
    </svg>
  );
}
