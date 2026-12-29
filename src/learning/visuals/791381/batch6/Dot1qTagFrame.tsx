import type { LearningVisualProps } from "../../types";

/**
 * «ما هو Dot1Q؟» (Book 791381, PDF 152) — 802.1Q (Dot1Q) puts a Tag on the frame; the Tag carries the VLAN number, so several
 * VLANs share one Trunk. Both states are drawn: the plain frame, then the same frame on the Trunk with the Tag between its
 * fields. Motion reveals the Tag once (freeze). No `encapsulation dot1Q` command (PDF 154).
 */
const FIELD = (x: number, y: number, w: number, label: string) => (
  <g>
    <rect className="eb-visual-node" x={x} y={y} width={w} height="36" rx="6" />
    <text className="eb-visual-node-label" x={x + w / 2} y={y + 18} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{label}</text>
  </g>
);
export default function Dot1qTagFrame({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 204"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏Dot1Q يضع Tag يحمل رقم VLAN</text>
      <text className="eb-visual-caption-svg" x="190" y="44" textAnchor="middle">الإطار قبل الإضافة</text>
      {FIELD(84, 52, 104, "MAC")}
      {FIELD(192, 52, 104, "Data")}
      <path d="M 190 92 V 100 m -6 0 h 12 l -6 8 z" style={{ fill: "var(--eb-primary-strong)", stroke: "var(--eb-primary-strong)", strokeWidth: 2 }} />
      <text className="eb-visual-caption-svg" x="190" y="124" textAnchor="middle">‏الإطار نفسه على رابط Trunk</text>
      {FIELD(18, 132, 104, "MAC")}
      {FIELD(258, 132, 104, "Data")}
      <g data-tag="1" opacity={reducedMotion ? 1 : 0}>
        <rect className="eb-visual-node is-target" x="126" y="132" width="128" height="36" rx="6" style={{ strokeWidth: 3 }} />
        <text className="eb-visual-token" x="190" y="150" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Tag: VLAN 10</text>
        {!reducedMotion && <animate id="tagIn" attributeName="opacity" begin="0.6s" dur="0.9s" values="0;1;1" keyTimes="0;0.7;1" fill="freeze" />}
      </g>
      <text className="eb-visual-caption-svg" x="190" y="191" textAnchor="middle">‏يعرف الجهاز المستقبِل من Tag لأي VLAN هذه الحزمة</text>
    </svg>
  );
}
