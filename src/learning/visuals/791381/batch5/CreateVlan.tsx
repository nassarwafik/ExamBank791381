import type { LearningVisualProps } from "../../types";

/**
 * «إنشاء VLAN على السويتش» (Book 791381, PDF 130) — `vlan <id>` creates a VLAN and `name <x>` names it; the page's example
 * is vlan 10 / name MNG and vlan 20 / name GAZ, with its own prompts. Motion is causal and one-shot: a VLAN appears in the
 * switch ONLY AFTER its command pair. Reduced motion ⇒ both VLANs present.
 */
const CMDS = [
  { vlan: "VLAN 10", id: 10, name: "MNG" },
  { vlan: "VLAN 20", id: 20, name: "GAZ" },
];
export default function CreateVlan({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 210"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏كل أمر vlan يُنشئ VLAN داخل السويتش</text>
      <rect className="eb-visual-switch-box" x="246" y="34" width="122" height="146" rx="8" />
      <text className="eb-visual-node-label is-inverse" x="307" y="167" textAnchor="middle" dominantBaseline="central">Switch</text>
      {CMDS.map((c, i) => {
        const y = 40 + i * 60;
        return (
          <g key={c.id}>
            <g data-cmd={i} opacity={reducedMotion ? 1 : 0}>
              <rect className="eb-visual-seg is-v4" x="10" y={y} width="212" height="52" rx="6" />
              <text className="eb-visual-token" x="18" y={y + 20} style={{ fontSize: 11.3 }}>Switch(config)# vlan {c.id}</text>
              <text className="eb-visual-token" x="18" y={y + 40} style={{ fontSize: 11.3 }}>Switch(config-vlan)# name {c.name}</text>
              {!reducedMotion && <animate id={`mk${i}`} attributeName="opacity" begin={i === 0 ? "0.2s" : `mk${i - 1}.end`} dur="1.0s" values="0;1;1" keyTimes="0;0.4;1" fill="freeze" />}
            </g>
            <g data-created={c.vlan} opacity={reducedMotion ? 1 : 0}>
              <path d={`M 224 ${y + 26} h 14 m 0 -5 v 10 l 8 -5 z`} style={{ fill: "var(--eb-primary-strong)", stroke: "var(--eb-primary-strong)", strokeWidth: 2 }} />
              <rect className="eb-visual-node" x="256" y={y + 8} width="102" height="36" rx="5" />
              <text className="eb-visual-node-label" x="307" y={y + 26} textAnchor="middle" dominantBaseline="central">{c.vlan} · {c.name}</text>
              {!reducedMotion && <animate id={`vl${i}`} attributeName="opacity" begin={`mk${i}.end`} dur="0.8s" values="0;1;1" keyTimes="0;0.5;1" fill="freeze" />}
            </g>
          </g>
        );
      })}
      <text className="eb-visual-caption-svg" x="190" y="200" textAnchor="middle">‏الاسم يسهّل الإدارة، ولا يغيّر عمل الشبكة</text>
    </svg>
  );
}
