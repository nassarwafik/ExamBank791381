import type { LearningVisualProps } from "../../types";

/**
 * «مبنى الرسائل في الشبكات» (Book 791381, PDF 73) — a network message carries addressing fields BEFORE its data. The
 * page's worked Unicast example PC1 → PC2: the MAC header (الهدف ثم المصدر), then the IP header (المصدر ثم الهدف), then
 * the data. The fields are numbered in the order they stand in the message and stacked, so every full address is readable.
 * Motion: a highlight goes through the fields in that order. Reduced motion ⇒ a static message.
 */
const FIELDS = [
  { ar: "MAC الهدف", v: "B4:11:C2:07:9E:31", who: "كرت PC2" },
  { ar: "MAC المصدر", v: "A0:02:AF:2D:10:22", who: "كرت PC1" },
  { ar: "IP المصدر", v: "192.168.1.10", who: "PC1" },
  { ar: "IP الهدف", v: "192.168.1.20", who: "PC2" },
];
const H = 34, GAP = 5, Y0 = 32;
export default function MessageStructure({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const yOf = (i: number) => Y0 + i * (H + GAP);
  const row = (i: number, cls: string) => (
    <rect className={"eb-visual-seg " + cls} x="34" y={yOf(i)} width="338" height={H} rx="6">
      {/* one field at a time takes a thick border: 5 fields, 0.8 s each */}
      {!reducedMotion && <animate attributeName="stroke-width" dur="4s" begin={`${i * 0.8}s`} repeatCount="indefinite" values="4;4;1.2;1.2" keyTimes="0;0.18;0.22;1" />}
    </rect>
  );
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 230"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="372" y="20" textAnchor="end" style={{ fontSize: 15 }}>رسالة Unicast من PC1 إلى PC2</text>
      {FIELDS.map((f, i) => (
        <g key={i}>
          {row(i, "is-v4")}
          <text className="eb-visual-caption-svg" x="362" y={yOf(i) + H / 2} textAnchor="end" dominantBaseline="central" style={{ fontSize: 14 }}>{f.ar}</text>
          <text className="eb-visual-token" x="44" y={yOf(i) + H / 2} textAnchor="start" dominantBaseline="central" style={{ fontSize: 15 }}>{f.v}</text>
          <text className="eb-visual-caption-svg" x="238" y={yOf(i) + H / 2} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>{f.who}</text>
        </g>
      ))}
      {row(4, "is-v6")}
      <text className="eb-visual-node-label" x="203" y={yOf(4) + H / 2} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>البيانات</text>
      {[0, 1, 2, 3, 4].map(i => <text key={i} className="eb-visual-token" x="17" y={yOf(i) + H / 2} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{i + 1}</text>)}
    </svg>
  );
}
