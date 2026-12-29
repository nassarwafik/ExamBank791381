import type { LearningVisualProps } from "../../types";

/**
 * «HDLC و Metro Ethernet» (Book 791381, PDF 209) — what each one links: HDLC runs on a serial WAN line between two
 * routers; Metro Ethernet joins several branches inside one city through the provider's network (speed, stability,
 * easy to extend). Static. It makes no claim about which is newer, and names nothing of PDF 208.
 */
const box = (x: number, y: number, w: number, label: string, cls = "eb-visual-router", inverse = true) => (
  <g>
    <rect className={cls} x={x} y={y} width={w} height="30" rx="6" />
    <text className={"eb-visual-node-label" + (inverse ? " is-inverse" : "")} x={x + w / 2} y={y + 15} textAnchor="middle" dominantBaseline="central">{label}</text>
  </g>
);
export default function HdlcVsMetro({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 258"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <g data-tech="hdlc">
        <rect className="eb-visual-seg" x="4" y="4" width="352" height="96" rx="8" />
        <text className="eb-visual-node-label" x="180" y="20" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>HDLC</text>
        <path className="eb-visual-link is-strong" d="M 90 53 H 170 l 10 -9 v 18 l 10 -9 H 270" fill="none" />
        {box(14, 38, 76, "راوتر 1")}
        {box(270, 38, 76, "راوتر 2")}
        <text className="eb-visual-caption-svg" x="130" y="42" textAnchor="middle" dominantBaseline="central">Serial</text>
        <text className="eb-visual-caption-svg" x="230" y="42" textAnchor="middle" dominantBaseline="central">‏خط WAN</text>
        <text className="eb-visual-caption-svg" x="180" y="84" textAnchor="middle" dominantBaseline="central">‏بروتوكول يربط جهازين عبر خط WAN</text>
      </g>
      <g data-tech="metro-ethernet">
        <rect className="eb-visual-seg" x="4" y="108" width="352" height="146" rx="8" />
        <text className="eb-visual-node-label" x="180" y="124" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>Metro Ethernet</text>
        {[58, 180, 302].map(x => <line key={x} className="eb-visual-link is-strong" x1={180 + (x - 180) * 0.55} y1="166" x2={x} y2="188" />)}
        {box(100, 138, 160, "شبكة المزوّد في المدينة", "eb-visual-seg is-v6", false)}
        {box(14, 186, 88, "فرع 1")}
        {box(136, 186, 88, "فرع 2")}
        {box(258, 186, 88, "فرع 3")}
        <text className="eb-visual-caption-svg" x="180" y="236" textAnchor="middle" dominantBaseline="central">عدة مواقع في مدينة: سرعة واستقرار وسهولة توسعة</text>
      </g>
    </svg>
  );
}
