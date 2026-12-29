import type { LearningVisualProps } from "../../types";

/**
 * «تقنيات WAN القديمة» (Book 791381, PDF 208) — the page's two older technologies between two remote sites: Frame
 * Relay carries the data as separate Frames (Packet Switching); ATM carries voice, video and data together on one
 * link. Static. ONLY the book's own facts — nothing modernised, nothing of PDF 209.
 */
/** An arrowhead whose tip is at (x, y), pointing right and turned by `deg`. */
const tip = (x: number, y: number, deg = 0, tone = "var(--eb-primary)") => (
  <path d="M0 0l-10 -5.5v11z" transform={`translate(${x} ${y}) rotate(${deg})`} style={{ fill: tone }} />
);
const box = (x: number, y: number, w: number, label: string, cls = "eb-visual-router", inverse = true) => (
  <g>
    <rect className={cls} x={x} y={y} width={w} height="30" rx="6" />
    <text className={"eb-visual-node-label" + (inverse ? " is-inverse" : "")} x={x + w / 2} y={y + 15} textAnchor="middle" dominantBaseline="central">{label}</text>
  </g>
);
const unit = (x: number, y: number, label: string, cls: string) => (
  <g key={x}>
    <rect className={"eb-visual-seg " + cls} x={x} y={y} width="50" height="24" rx="4" />
    <text className="eb-visual-node-label" x={x + 25} y={y + 12} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>{label}</text>
  </g>
);
const link = (y: number, units: string[], cls: string) => (
  <>
    <line className="eb-visual-link is-strong" x1="80" y1={y + 15} x2="270" y2={y + 15} />
    {tip(279, y + 15)}
    {box(14, y, 66, "موقع 1")}
    {box(280, y, 66, "موقع 2")}
    {units.map((u, i) => unit(92 + i * 58, y + 3, u, cls))}
  </>
);
export default function FrameRelayVsAtm({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 212"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <g data-tech="frame-relay">
        <rect className="eb-visual-seg" x="4" y="4" width="352" height="98" rx="8" />
        <text className="eb-visual-node-label" x="180" y="20" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Frame Relay</text>
        {link(36, ["Frame", "Frame", "Frame"], "is-v4")}
        <text className="eb-visual-caption-svg" x="180" y="86" textAnchor="middle" dominantBaseline="central">‏البيانات على شكل Frames، بطريقة Packet Switching</text>
      </g>
      <g data-tech="atm">
        <rect className="eb-visual-seg" x="4" y="110" width="352" height="98" rx="8" />
        <text className="eb-visual-node-label" x="180" y="126" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>ATM</text>
        {link(142, ["صوت", "فيديو", "بيانات"], "is-v6")}
        <text className="eb-visual-caption-svg" x="180" y="192" textAnchor="middle" dominantBaseline="central">الصوت والفيديو والبيانات معًا على الوصلة نفسها</text>
      </g>
    </svg>
  );
}
