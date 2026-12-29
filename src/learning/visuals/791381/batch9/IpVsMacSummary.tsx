import type { LearningVisualProps } from "../../types";

/**
 * «IP مقابل MAC — مستوى الملخّص» (Book 791381, PDF 231) — IP is a LOGICAL address (32 bit, four parts) that changes
 * with the network; MAC is a PHYSICAL address (48 bit, six Hex pairs) fixed in the card. The blocks draw both lengths
 * to the same scale. Static. Scope: the logical / physical and 32 / 48 bit distinction only — no address-resolution
 * mechanics.
 */
const SIDES = [
  { key: "ip", name: "IP", kind: "عنوان منطقي", bits: "32 bit", parts: 4, split: "أربع خانات", rows: ["يتغيّر بتغيّر الشبكة", "يحدّد الجهاز على الشبكة"], cls: "is-v4" },
  { key: "mac", name: "MAC", kind: "عنوان فيزيائي", bits: "48 bit", parts: 6, split: "‏ستة أزواج Hex", rows: ["ثابت في بطاقة الشبكة", "يحدّد البطاقة نفسها"], cls: "is-v6" },
];
export default function IpVsMacSummary({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 202"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {SIDES.map((s, i) => {
        const x = 4 + i * 180, c = x + 86;
        return (
          <g key={s.key} data-side={s.key}>
            <rect className="eb-visual-seg" x={x} y="4" width="172" height="194" rx="9" />
            <text className="eb-visual-node-label" x={c} y="24" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 18 }}>{s.name}</text>
            <text className="eb-visual-node-label" x={c} y="47" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{s.kind}</text>
            {Array.from({ length: s.parts }, (_, k) => (
              <rect key={k} className={"eb-visual-seg " + s.cls} x={c - s.parts * 13 + k * 26 + 1} y="64" width="24" height="20" rx="3" />
            ))}
            <text className="eb-visual-token" x={c} y="102" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{s.bits}</text>
            <text className="eb-visual-caption-svg" x={c} y="122" textAnchor="middle" dominantBaseline="central">{s.split}</text>
            <line className="eb-visual-link" x1={x + 14} y1="138" x2={x + 158} y2="138" />
            {s.rows.map((r, j) => <text key={r} className="eb-visual-node-label" x={c} y={156 + j * 24} textAnchor="middle" dominantBaseline="central">{r}</text>)}
          </g>
        );
      })}
    </svg>
  );
}
