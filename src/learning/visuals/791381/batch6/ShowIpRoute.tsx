import type { LearningVisualProps } from "../../types";

/**
 * «show ip route» (Book 791381, PDF 222) — how to READ the page's own line `R 192.168.2.0/24 [120/1] via 192.168.1.1`, field by
 * field: the code (source), the destination network, [AD/Metric], and the next hop. Then the four codes of the page and its two
 * other lines. Static diagram; nothing beyond the book's sample output.
 */
const FIELDS = [
  { id: "code", x: 8, w: 32, t: "R", a: "الرمز", b: "RIP" },
  { id: "network", x: 44, w: 120, t: "192.168.2.0/24", a: "الشبكة الهدف", b: "" },
  { id: "admetric", x: 168, w: 74, t: "[120/1]", a: "AD = 120", b: "Metric = 1" },
  { id: "nexthop", x: 246, w: 126, t: "via 192.168.1.1", a: "القفزة التالية:", b: "الراوتر المجاور" },
];
const CODES: [string, string][] = [["C", "directly connected"], ["R", "RIP"], ["O", "OSPF"], ["D", "EIGRP"]];
export default function ShowIpRoute({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 250"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏قراءة سطر من جدول التوجيه</text>
      {FIELDS.map(f => (
        <g key={f.id} data-field={f.id}>
          <rect className="eb-visual-node is-target" x={f.x} y="34" width={f.w} height="32" rx="5" />
          <text className="eb-visual-token" x={f.x + f.w / 2} y="50" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>{f.t}</text>
          <line className="eb-visual-link is-strong" x1={f.x + f.w / 2} y1="66" x2={f.x + f.w / 2} y2="78" />
          <text className="eb-visual-node-label" x={f.x + f.w / 2} y="92" textAnchor="middle" style={{ fontSize: 12.5 }}>{f.a}</text>
          <text className="eb-visual-node-label" x={f.x + f.w / 2} y="109" textAnchor="middle" style={{ fontSize: 12.5 }}>{f.b}</text>
        </g>
      ))}
      <text className="eb-visual-node-label" x="370" y="136" textAnchor="end">الرمز يدلّ على مصدر المسار:</text>
      {CODES.map(([c, src], i) => {
        const x = [8, 172, 232, 302][i], w = [160, 56, 66, 70][i];
        return (
          <g key={c}>
            <rect className="eb-visual-seg is-v6" x={x} y="146" width={w} height="26" rx="5" />
            <text className="eb-visual-node-label" x={x + w / 2} y="159" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>{c} = {src}</text>
          </g>
        );
      })}
      <rect className="eb-visual-node" x="8" y="184" width="364" height="56" rx="6" />
      <text className="eb-visual-token" x="18" y="203" dominantBaseline="central" style={{ fontSize: 12.3 }}>C 192.168.1.0/24 is directly connected, G0/0</text>
      <text className="eb-visual-token" x="18" y="223" dominantBaseline="central" style={{ fontSize: 12.3 }}>O 10.0.0.0/24 [110/2] via 192.168.1.1</text>
    </svg>
  );
}
