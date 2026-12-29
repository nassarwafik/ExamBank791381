import type { LearningVisualProps } from "../../types";

/**
 * «الشبكة الواسعة WAN» (Book 791381, PDF 207) — scope contrast: a LAN is inside one building and owned by the organisation; a WAN
 * crosses large distances over the telecom companies' lines, for example a branch and the headquarters in two cities. Static
 * diagram. No WAN technologies here (PDF 208–209).
 */
const BOX = (x: number, y: number, w: number, label: string) => (
  <g>
    <rect className="eb-visual-node is-target" x={x} y={y} width={w} height="28" rx="5" />
    <text className="eb-visual-node-label" x={x + w / 2} y={y + 14} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12.5 }}>{label}</text>
  </g>
);
export default function WanVsLanScope({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 208"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏LAN داخل المبنى، و WAN بين المدن</text>
      <g data-scope="lan">
        <rect className="eb-visual-seg is-v4" x="8" y="34" width="134" height="164" rx="8" />
        <text className="eb-visual-node-label" x="75" y="54" textAnchor="middle" style={{ fontSize: 15 }}>LAN</text>
        <text className="eb-visual-node-label" x="75" y="73" textAnchor="middle">شبكة محلية</text>
        <rect className="eb-visual-node" x="18" y="84" width="114" height="78" rx="4" />
        <text className="eb-visual-caption-svg" x="75" y="100" textAnchor="middle">مبنى واحد</text>
        <path className="eb-visual-link is-strong" fill="none" d="M 46 122 H 104" />
        {[46, 104].map(x => (
          <g key={x}>
            <rect className="eb-visual-node is-target" x={x - 18} y="110" width="36" height="24" rx="3" />
            <path className="eb-visual-link is-strong" d={`M ${x} 134 v 8 m -10 0 h 20`} />
          </g>
        ))}
        <text className="eb-visual-node-label" x="75" y="184" textAnchor="middle">تملكها المؤسسة</text>
      </g>
      <g data-scope="wan">
        <rect className="eb-visual-seg is-v6" x="150" y="34" width="222" height="164" rx="8" />
        <text className="eb-visual-node-label" x="261" y="54" textAnchor="middle" style={{ fontSize: 15 }}>WAN</text>
        <text className="eb-visual-node-label" x="261" y="73" textAnchor="middle">مدن أو دول أو قارات</text>
        <text className="eb-visual-caption-svg" x="184" y="100" textAnchor="middle">مدينة أولى</text>
        <text className="eb-visual-caption-svg" x="324" y="100" textAnchor="middle">مدينة ثانية</text>
        <line className="eb-visual-link is-strong" x1="212" y1="124" x2="284" y2="124" strokeDasharray="6 4" />
        {BOX(158, 110, 54, "الفرع")}
        {BOX(280, 110, 86, "المقر الرئيسي")}
        <text className="eb-visual-node-label" x="261" y="162" textAnchor="middle">الربط عبر خطوط</text>
        <text className="eb-visual-node-label" x="261" y="182" textAnchor="middle">شركات الاتصالات</text>
      </g>
    </svg>
  );
}
