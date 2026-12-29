import type { LearningVisualProps } from "../../types";

/**
 * «ACL» (Book 791381, PDF 223; PDF 257) — an ACL at a router interface is a gate: BOTH lanes meet it; the first device's packet is
 * permitted and reaches the destination, the second device's packet is denied and stops at the gate. Below: the placement rule
 * (Standard = source only, near the destination; Extended = source + destination + protocol + port, near the source). One-shot
 * motion (fixed begins, freeze). Reduced motion ⇒ one packet past the router, one stopped. No access-list command lines.
 */
const OK = "var(--eb-success-tx)", NO = "var(--eb-danger-tx)";
export default function AclGate({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 262"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏ACL: بوابة على واجهة الراوتر</text>

      <g data-decision="permit">
        <text className="eb-visual-node-label" x="122" y="62" textAnchor="middle" style={{ fontSize: 12.5, fill: OK }}>Permit ✓</text>
        <path d="M 88 74 H 292 m 0 -5 v 10 l 9 -5 z" style={{ fill: OK, stroke: OK, strokeWidth: 2.5 }} />
        <rect className="eb-visual-node" x="8" y="59" width="80" height="30" rx="5" style={{ stroke: OK }} />
        <text className="eb-visual-node-label" x="48" y="74" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>الجهاز الأول</text>
      </g>
      <g data-decision="deny">
        <text className="eb-visual-node-label" x="122" y="146" textAnchor="middle" style={{ fontSize: 12.5, fill: NO }}>Deny ✕</text>
        <line className="eb-visual-link" x1="88" y1="124" x2="156" y2="124" strokeDasharray="5 4" style={{ stroke: NO, strokeWidth: 2.5 }} />
        <rect className="eb-visual-node" x="8" y="109" width="80" height="30" rx="5" style={{ stroke: NO }} />
        <text className="eb-visual-node-label" x="48" y="124" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>الجهاز الثاني</text>
      </g>
      {/* the gate cuts both lanes at the interface, just before the router */}
      <rect className="eb-visual-node is-target" x="156" y="44" width="40" height="108" rx="6" style={{ strokeWidth: 3 }} />
      <text className="eb-visual-node-label" x="176" y="99" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>ACL</text>
      <rect className="eb-visual-router" x="196" y="52" width="72" height="92" rx="7" />
      <text className="eb-visual-node-label is-inverse" x="232" y="99" textAnchor="middle" dominantBaseline="central">Router</text>
      <rect className="eb-visual-node" x="302" y="59" width="70" height="30" rx="5" />
      <text className="eb-visual-node-label" x="337" y="74" textAnchor="middle" dominantBaseline="central">الوجهة</text>
      {!reducedMotion ? <>
        <g className="eb-visual-packet" opacity="0"><rect x="-6" y="-6" width="12" height="12" rx="2" style={{ fill: OK }} />
          <set attributeName="opacity" to="1" begin="0.4s" fill="freeze" />
          <animateMotion id="aclPermit" begin="0.4s" dur="1.6s" fill="freeze" path="M 94 74 H 284" /></g>
        <g className="eb-visual-packet" opacity="0"><rect x="-6" y="-6" width="12" height="12" rx="2" style={{ fill: NO }} />
          <set attributeName="opacity" to="1" begin="0.4s" fill="freeze" />
          <animateMotion id="aclDeny" begin="0.4s" dur="0.8s" fill="freeze" path="M 94 124 H 148" /></g>
      </> : <>
        <rect className="eb-visual-packet-static" x="273" y="68" width="12" height="12" rx="2" style={{ fill: OK }} />
        <rect className="eb-visual-packet-static" x="142" y="118" width="12" height="12" rx="2" style={{ fill: NO }} />
      </>}

      {/* placement rule */}
      {[{ t: "Standard", a: "قريبة من الوجهة", b: ["تفحص المصدر فقط"], x: 8 }, { t: "Extended", a: "قريبة من المصدر", b: ["تفحص المصدر والوجهة", "والبروتوكول والمنفذ"], x: 194 }].map(r => (
        <g key={r.t}>
          <rect className="eb-visual-seg is-v4" x={r.x} y="166" width="178" height="88" rx="8" />
          <text className="eb-visual-node-label" x={r.x + 89} y="184" textAnchor="middle" style={{ fontSize: 14 }}>{r.t}</text>
          <text className="eb-visual-node-label" x={r.x + 89} y="204" textAnchor="middle" style={{ fill: "var(--eb-primary-strong)" }}>{r.a}</text>
          {r.b.map((l, i) => <text key={l} className="eb-visual-caption-svg" x={r.x + 89} y={224 + i * 18} textAnchor="middle">{l}</text>)}
        </g>
      ))}
    </svg>
  );
}
