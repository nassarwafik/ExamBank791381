import type { LearningVisualProps } from "../../types";

/**
 * «Native / Tagged / Untagged VLAN» (Book 791381, PDF 135–137) — the page's three cases: TAGGED frames (VLAN 10, 20) cross the
 * Trunk F0/24 carrying their number; the NATIVE VLAN (99) crosses it WITHOUT a tag; an ACCESS port (F0/1) serves a normal
 * device, untagged. Motion: the three frames cross the trunk one behind the other, evenly spaced (negative begins, so no frame
 * waits outside the cable). Reduced motion ⇒ the three frames parked on the trunk.
 */
const X1 = 84, X2 = 296, Y = 86;
const FRAMES = [
  { id: "t10", vlan: "VLAN 10", tag: "Tag 10", tagged: true },
  { id: "t20", vlan: "VLAN 20", tag: "Tag 20", tagged: true },
  { id: "nat", vlan: "VLAN 99", tag: "بلا Tag", tagged: false },
];
export default function TaggedUntaggedNative({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 214"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏ثلاث حالات: Tagged و Native و Untagged</text>
      <text className="eb-visual-node-label" x="190" y="44" textAnchor="middle">‏Trunk بين السويتشين</text>
      <line data-trunk="1" className="eb-visual-link is-strong" x1={X1 - 14} y1={Y} x2={X2 + 14} y2={Y} style={{ strokeWidth: 4 }} />
      {FRAMES.map((f, i) => (
        <g key={f.id} data-frame={f.id} transform={reducedMotion ? `translate(${118 + i * 72} ${Y})` : undefined}>
          <text className="eb-visual-node-label" x="0" y="-18" textAnchor="middle" style={{ fontSize: 12 }}>{f.vlan}</text>
          <rect x="-26" y="-12" width="52" height="24" rx="4" className={f.tagged ? "eb-visual-node is-target" : "eb-visual-node"} strokeDasharray={f.tagged ? undefined : "4 3"} style={f.tagged ? undefined : { stroke: "var(--eb-success-tx)", strokeWidth: 2 }} />
          <text className="eb-visual-node-label" x="0" y="0" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>{f.tag}</text>
          {!reducedMotion && <animateMotion dur="6s" begin={`${i * 2 - 4}s`} repeatCount="indefinite" path={`M ${X1} ${Y} L ${X2} ${Y}`} />}
        </g>
      ))}
      {["SW1", "SW2"].map((l, i) => (
        <g key={l}>
          <rect className="eb-visual-switch-box" x={12 + i * 298} y={Y - 32} width="58" height="60" rx="6" />
          <text className="eb-visual-node-label is-inverse" x={41 + i * 298} y={Y - 2} textAnchor="middle" dominantBaseline="central">{l}</text>
        </g>
      ))}
      <text className="eb-visual-token" x="76" y="112">F0/24</text>
      {/* the access device — untagged */}
      <g data-access="1">
        <line className="eb-visual-link is-strong" x1="41" y1={Y + 28} x2="41" y2="160" />
        <text className="eb-visual-token" x="48" y="138" dominantBaseline="central">F0/1</text>
        <rect className="eb-visual-node" x="12" y="160" width="58" height="30" rx="5" />
        <text className="eb-visual-node-label" x="41" y="175" textAnchor="middle" dominantBaseline="central">PC</text>
      </g>
      {/* legend */}
      <text data-legend="tagged" className="eb-visual-node-label" x="368" y="146" textAnchor="end">‏Tagged: حزم VLAN 10 و 20 تحمل Tag</text>
      <text data-legend="native" className="eb-visual-node-label" x="368" y="170" textAnchor="end">‏Native: VLAN 99 تعبر Trunk بلا Tag</text>
      <text data-legend="access" className="eb-visual-node-label" x="368" y="194" textAnchor="end">‏Untagged: منفذ Access للجهاز بلا Tag</text>
    </svg>
  );
}
