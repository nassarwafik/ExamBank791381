import type { LearningVisualProps } from "../../types";

/**
 * «مثال DHCP على الراوتر» (Book 791381, PDF 171) — on 192.168.1.0/24 the example hands out ONLY 192.168.1.10 → 192.168.1.50;
 * .1–.9, .51–.253 and the gateway .254 are not handed out. The router itself plays both roles: DHCP server and Gateway. Static
 * diagram; no CLI command words (they arrive on the next pages). Bands are not to scale.
 */
const OK = "var(--eb-success-tx)", NO = "var(--eb-danger-tx)";
const OUTSIDE = [
  { id: "before", x: 8, w: 66, range: ".1 – .9", name: "✕ لا تُوزَّع" },
  { id: "after", x: 232, w: 82, range: ".51 – .253", name: "✕ لا تُوزَّع" },
  { id: "gateway", x: 318, w: 54, range: ".254", name: "البوابة" },
];
export default function DhcpPoolExcluded({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 224"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏توزيع عناوين الشبكة 192.168.1.0/24</text>
      {OUTSIDE.map(b => (
        <g key={b.id} data-band={b.id}>
          <rect className="eb-visual-node" x={b.x} y="36" width={b.w} height="56" rx="6" strokeDasharray="5 3" style={{ stroke: "var(--eb-muted)" }} />
          <text className="eb-visual-token" x={b.x + b.w / 2} y="64" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>{b.range}</text>
          <text className="eb-visual-node-label" x={b.x + b.w / 2} y="110" textAnchor="middle" style={{ fontSize: 12, fill: b.id === "gateway" ? undefined : NO }}>{b.name}</text>
        </g>
      ))}
      <g data-band="pool">
        <rect x="78" y="36" width="150" height="56" rx="6" style={{ fill: "var(--eb-success-bg)", stroke: OK, strokeWidth: 2.5 }} />
        <text className="eb-visual-token" x="153" y="54" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>192.168.1.10</text>
        <text className="eb-visual-node-label" x="153" y="110" textAnchor="middle" style={{ fontSize: 12.5, fill: OK }}>✓ نطاق التوزيع</text>
        <text className="eb-visual-token" x="153" y="76" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>192.168.1.50</text>
        <text className="eb-visual-node-label" x="220" y="54" textAnchor="end" dominantBaseline="central" style={{ fontSize: 12 }}>من</text>
        <text className="eb-visual-node-label" x="220" y="76" textAnchor="end" dominantBaseline="central" style={{ fontSize: 12 }}>إلى</text>
      </g>
      {/* the router plays both roles */}
      <g data-band="router">
        <line className="eb-visual-link is-strong" x1="102" y1="160" x2="278" y2="160" />
        <rect className="eb-visual-router" x="124" y="134" width="132" height="52" rx="7" />
        <text className="eb-visual-node-label is-inverse" x="190" y="150" textAnchor="middle" dominantBaseline="central">الراوتر</text>
        <text className="eb-visual-token is-inverse" x="190" y="171" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>192.168.1.254</text>
        <rect className="eb-visual-node is-target" x="8" y="145" width="96" height="30" rx="6" />
        <text className="eb-visual-node-label" x="56" y="160" textAnchor="middle" dominantBaseline="central">خادم DHCP</text>
        <rect className="eb-visual-node is-target" x="276" y="145" width="96" height="30" rx="6" />
        <text className="eb-visual-node-label" x="324" y="160" textAnchor="middle" dominantBaseline="central">البوابة</text>
      </g>
      <text className="eb-visual-caption-svg" x="190" y="210" textAnchor="middle">‏الراوتر نفسه يوزّع العناوين وهو بوابة الأجهزة</text>
    </svg>
  );
}
