import type { LearningVisualProps } from "../../types";

/**
 * «Metro-Ethernet و VLAN» (Book 791381, PDF 250) — the PHYSICAL link and the LOGICAL separation in one picture: one
 * Metro-Ethernet fibre joins the two sites, and inside that same fibre each customer has a VLAN of its own, isolated
 * from the other. Static. Exactly the terms of PDF 250.
 */
const site = (key: string, x: number, n: number) => (
  <g data-node={key}>
    <rect className="eb-visual-node is-target" x={x} y="36" width="62" height="102" rx="7" />
    <text className="eb-visual-node-label" x={x + 31} y="78" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{`فرع ${n}`}</text>
    <text className="eb-visual-caption-svg" x={x + 31} y="98" textAnchor="middle" dominantBaseline="central">أو مدرسة</text>
  </g>
);
const lane = (id: string, y: number, dash?: string) => (
  <g data-vlan={id}>
    <line x1="78" y1={y + 15} x2="282" y2={y + 15} strokeDasharray={dash} style={{ stroke: "var(--eb-primary)", strokeWidth: 2.5 }} />
    <rect className="eb-visual-seg" x="104" y={y} width="152" height="30" rx="6" strokeDasharray={dash} style={{ stroke: "var(--eb-primary)" }} />
    <text className="eb-visual-node-label" x="180" y={y + 15} textAnchor="middle" dominantBaseline="central">{`‏VLAN ${id} للعميل ${id}`}</text>
  </g>
);
export default function MetroVlanSummary({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 196"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="180" y="14" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>‏ألياف Metro-Ethernet</text>
      <g data-infra="metro-ethernet">
        <rect className="eb-visual-seg is-v6" x="60" y="32" width="240" height="110" rx="16" style={{ strokeWidth: 2.5 }} />
      </g>
      {site("branchA", 4, 1)}
      {site("branchB", 294, 2)}
      {lane("A", 44)}
      <text className="eb-visual-caption-svg" x="180" y="87" textAnchor="middle" dominantBaseline="central">لا يرى أحدهما الآخر</text>
      {lane("B", 100, "6 4")}
      <text className="eb-visual-node-label" x="180" y="160" textAnchor="middle" dominantBaseline="central">الألياف: ربط فيزيائي واحد بين المواقع</text>
      <text className="eb-visual-node-label" x="180" y="182" textAnchor="middle" dominantBaseline="central">‏VLAN: عزل منطقي لكل عميل داخلها</text>
    </svg>
  );
}
