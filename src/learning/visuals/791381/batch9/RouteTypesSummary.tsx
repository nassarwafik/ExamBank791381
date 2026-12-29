import type { LearningVisualProps } from "../../types";

/**
 * «أنواع المسارات والمسار الثابت» (Book 791381, PDF 251) — the three route types, then the book's exact command ip
 * route 192.168.2.0 255.255.255.0 10.0.0.2 cut into its parts, each part named under it, and the default route
 * 0.0.0.0/0. Static. A decoding, not a terminal: no prompt and no output.
 */
const TYPES: [string, string, string][] = [
  ["Static", "يدوي، يكتبه المدير", "لا يتغيّر تلقائيًّا"],
  ["Dynamic", "تلقائي بالبروتوكولات", "OSPF · EIGRP"],
  ["Default", "لكل وجهة غير معروفة", "0.0.0.0/0"],
];
const PARTS: [string, string, number, number][] = [
  ["الأمر", "ip route", 4, 68],
  ["الشبكة الهدف", "192.168.2.0", 78, 88],
  ["القناع", "255.255.255.0", 172, 102],
  ["القفزة التالية", "10.0.0.2", 280, 76],
];
export default function RouteTypesSummary({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 210"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {TYPES.map(([k, a, b], i) => {
        const x = 4 + i * 119;
        return (
          <g key={k} data-route={k}>
            <rect className="eb-visual-seg is-v6" x={x} y="4" width="114" height="68" rx="7" />
            <text className="eb-visual-node-label" x={x + 57} y="19" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{k}</text>
            <text className="eb-visual-caption-svg" x={x + 57} y="39" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 11.5 }}>{a}</text>
            <text className="eb-visual-node-label" x={x + 57} y="58" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>{b}</text>
          </g>
        );
      })}

      <text className="eb-visual-node-label" x="180" y="92" textAnchor="middle" dominantBaseline="central">نقرأ أمر المسار الثابت جزءًا بعد جزء</text>
      <g data-example="static">
        {PARTS.map(([label, v, x, w]) => (
          <g key={v} data-part={label}>
            <rect className={"eb-visual-seg" + (x > 4 ? " is-v4" : "")} x={x} y="106" width={w} height="26" rx="5" />
            <text className="eb-visual-token" x={x + w / 2} y="119" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 11.5 }}>{v}</text>
            <line className="eb-visual-link is-strong" x1={x + w / 2} y1="132" x2={x + w / 2} y2="140" />
            <text className="eb-visual-node-label" x={x + w / 2} y="149" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>{label}</text>
          </g>
        ))}
      </g>
      <g data-part="default">
        <rect className="eb-visual-seg" x="4" y="174" width="352" height="32" rx="6" style={{ stroke: "var(--eb-primary)", strokeWidth: 1.5 }} />
        <text className="eb-visual-token" x="14" y="190" dominantBaseline="central" style={{ fontSize: 13 }}>0.0.0.0 0.0.0.0</text>
        <text className="eb-visual-node-label" x="346" y="190" textAnchor="end" dominantBaseline="central">المسار الافتراضي: الشبكة والقناع أصفار</text>
      </g>
    </svg>
  );
}
