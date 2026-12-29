import type { LearningVisualProps } from "../../types";

/**
 * «Distance Vector / Link-State» (Book 791381, PDF 212) — WHEN updates are sent. The timer-driven behaviour is shown by the
 * protocol that really has it (RIP, every 30 seconds); EIGRP is named as the ADVANCED distance vector that updates only on a
 * change, as the page's «للطالب» box says («متطوّر»). Link-State (OSPF) sends one update, after a change, and builds a full map.
 * Motion: three periodic updates one after the other, and on the other side the change, then its single update; one-shot.
 * Reduced motion ⇒ everything lit.
 */
const DV = "var(--eb-primary-strong)", LS = "var(--eb-info-tx)";
export default function RoutingUpdateTypes({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 232"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏متى يرسل الراوتر تحديثًا؟</text>
      <g data-update="periodic">
        <rect className="eb-visual-seg is-v4" x="8" y="34" width="178" height="188" rx="8" />
        <text className="eb-visual-node-label" x="97" y="54" textAnchor="middle" style={{ fontSize: 15 }}>Distance Vector</text>
        <text className="eb-visual-node-label" x="97" y="76" textAnchor="middle">تحديثات دورية</text>
        <text className="eb-visual-node-label" x="97" y="96" textAnchor="middle" style={{ fill: DV }}>‏RIP: كل 30 ثانية</text>
        <path d="M 22 122 H 164 m 0 -5 v 10 l 9 -5 z" style={{ fill: DV, stroke: DV, strokeWidth: 2 }} />
        {[0, 1, 2].map(k => (
          <g key={k} opacity={reducedMotion ? 1 : 0}>
            <circle cx={42 + k * 46} cy="122" r="8" style={{ fill: DV }} />
            <text className="eb-visual-node-label" x={42 + k * 46} y="146" textAnchor="middle">{(k + 1) * 30}</text>
            {!reducedMotion && <animate id={`dvPulse${k}`} attributeName="opacity" begin={k === 0 ? "0.4s" : `dvPulse${k - 1}.end`} dur="0.8s" values="0;1" fill="freeze" />}
          </g>
        ))}
        <line className="eb-visual-divider" x1="20" y1="162" x2="174" y2="162" />
        <text className="eb-visual-node-label" x="97" y="184" textAnchor="middle">‏EIGRP متطوّر:</text>
        <text className="eb-visual-caption-svg" x="97" y="205" textAnchor="middle">يرسل عند التغيير فقط</text>
      </g>
      <g data-update="on-change">
        <rect className="eb-visual-seg is-v6" x="194" y="34" width="178" height="188" rx="8" />
        <text className="eb-visual-node-label" x="283" y="54" textAnchor="middle" style={{ fontSize: 15 }}>Link-State</text>
        <text className="eb-visual-node-label" x="283" y="76" textAnchor="middle">تحديث عند التغيير</text>
        <text className="eb-visual-node-label" x="283" y="96" textAnchor="middle" style={{ fill: LS }}>‏مثال: OSPF</text>
        <path d="M 208 122 H 350 m 0 -5 v 10 l 9 -5 z" style={{ fill: LS, stroke: LS, strokeWidth: 2 }} />
        <g opacity={reducedMotion ? 1 : 0}>
          <path d="M 246 111 l 11 11 l -11 11 l -11 -11 z" style={{ fill: "var(--eb-danger-tx)" }} />
          <text className="eb-visual-node-label" x="246" y="146" textAnchor="middle">تغيير</text>
          {!reducedMotion && <animate id="lsChange" attributeName="opacity" begin="0.8s" dur="0.6s" values="0;1" fill="freeze" />}
        </g>
        <g opacity={reducedMotion ? 1 : 0}>
          <circle cx="314" cy="122" r="8" style={{ fill: LS }} />
          <text className="eb-visual-node-label" x="314" y="146" textAnchor="middle">تحديث</text>
          {!reducedMotion && <animate id="lsPulse" attributeName="opacity" begin="lsChange.end" dur="0.8s" values="0;1;1" keyTimes="0;0.6;1" fill="freeze" />}
        </g>
        <line className="eb-visual-divider" x1="206" y1="162" x2="360" y2="162" />
        <text className="eb-visual-node-label" x="283" y="184" textAnchor="middle">كل راوتر يبني</text>
        <text className="eb-visual-caption-svg" x="283" y="205" textAnchor="middle">خريطة كاملة للشبكة</text>
      </g>
    </svg>
  );
}
