import type { LearningVisualProps } from "../../types";

/**
 * «ربط المنافذ مع VLAN» / «توضيح Access Ports» / «إعداد Untagged / Access» (Book 791381, PDF 131, 132, 138) — an access
 * port belongs to exactly ONE VLAN. The steps: `interface f0/1` (or `interface range f0/1-10` for several ports) →
 * `switchport mode access` → `switchport access vlan 10`. Motion is causal and one-shot: each command appears in turn and
 * the device becomes a VLAN 10 member ONLY after the last one. Reduced motion ⇒ the member end state.
 */
const STEPS = ["interface f0/1", "switchport mode access", "switchport access vlan 10"];
export default function AccessPortToVlan({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 226"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏المنفذ يدخل VLAN 10 بعد الأمر الثالث</text>
      {STEPS.map((s, i) => {
        const y = 38 + i * 38;
        return (
          <g key={s} data-step={i} opacity={reducedMotion ? 1 : 0}>
            <rect className="eb-visual-seg is-v4" x="12" y={y} width="216" height="30" rx="6" />
            <circle className="eb-visual-hub" cx="27" cy={y + 15} r="9" />
            <text className="eb-visual-node-label is-inverse" x="27" y={y + 15} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>{i + 1}</text>
            <text className="eb-visual-token" x="41" y={y + 15} dominantBaseline="central" style={{ fontSize: 11.5 }}>{s}</text>
            {!reducedMotion && <animate id={`ap${i}`} attributeName="opacity" begin={i === 0 ? "0.2s" : `ap${i - 1}.end`} dur="0.9s" values="0;1;1" keyTimes="0;0.4;1" fill="freeze" />}
          </g>
        );
      })}
      <text className="eb-visual-meta" x="228" y="166" textAnchor="end" style={{ fontSize: 12 }}>‏لعدة منافذ معًا يكون الأمر الأول:</text>
      <text className="eb-visual-token" x="41" y="185" style={{ fontSize: 11.5 }}>interface range f0/1-10</text>
      <g data-vlan="10">
        <rect className="eb-visual-zone" x="242" y="38" width="126" height="150" rx="12" />
        <text className="eb-visual-zone-label" x="305" y="56" textAnchor="middle" style={{ fontSize: 13 }}>VLAN 10</text>
      </g>
      <line className="eb-visual-link is-strong" x1="305" y1="92" x2="305" y2="124" />
      <rect className="eb-visual-switch-box" x="265" y="64" width="80" height="28" rx="6" />
      <text className="eb-visual-node-label is-inverse" x="305" y="78" textAnchor="middle" dominantBaseline="central">Switch</text>
      <text className="eb-visual-token" x="312" y="108" dominantBaseline="central">F0/1</text>
      <g data-device="1">
        <rect className="eb-visual-node" x="265" y="124" width="80" height="28" rx="5" />
        <g opacity={reducedMotion ? 1 : 0}>
          <rect data-member="1" className="eb-visual-node is-target" x="265" y="124" width="80" height="28" rx="5" />
          <text x="305" y="172" textAnchor="middle" className="eb-visual-node-label" style={{ fontSize: 12, fill: "var(--eb-success-tx)" }}>‏✓ عضو في VLAN 10</text>
          {!reducedMotion && <animate id="apJoin" attributeName="opacity" begin="ap2.end" dur="0.8s" values="0;1;1" keyTimes="0;0.6;1" fill="freeze" />}
        </g>
        <text className="eb-visual-node-label" x="305" y="138" textAnchor="middle" dominantBaseline="central">حاسوب</text>
      </g>
      <text className="eb-visual-caption-svg" x="190" y="214" textAnchor="middle">‏Access Port = جهاز واحد في VLAN واحدة، بلا Tag</text>
    </svg>
  );
}
