import type { LearningVisualProps } from "../../types";
import { Base, Box, Fade, Frame, Line, Title } from "../../kit";

/**
 * «Distance Vector / Link-State» (Book 791381, PDF 212) — WHEN updates are sent. The timer-driven behaviour is shown by the
 * protocol that really has it (RIP, every 30 seconds); EIGRP is named as the ADVANCED distance vector that updates only on a
 * change, as the page's «للطالب» box says («متطوّر»). Link-State (OSPF) sends one update, after a change, and builds a full map.
 * Motion: three periodic updates one after the other, and on the other side the change, then its single update; one-shot.
 * Reduced motion ⇒ everything lit.
 */
const DV = "var(--eb-primary-strong)", LS = "var(--eb-info-tx)";
export default function RoutingUpdateTypes({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 232">
      <Title>‏متى يرسل الراوتر تحديثًا؟</Title>
      <g data-update="periodic">
        <Box c="seg is-v4" x={8} y={34} w={178} h={188} />
        <Base x={97} y={54} s={15}>Distance Vector</Base>
        <Base x={97} y={76}>تحديثات دورية</Base>
        <Base x={97} y={96} style={{ fill: DV }}>‏RIP: كل 30 ثانية</Base>
        <path d="M 22 122 H 164 m 0 -5 v 10 l 9 -5 z" style={{ fill: DV, stroke: DV, strokeWidth: 2 }} />
        {[0, 1, 2].map(k => (
          <g key={k} opacity={reducedMotion ? 1 : 0}>
            <circle cx={42 + k * 46} cy={122} r={8} style={{ fill: DV }} />
            <Base x={42 + k * 46} y={146}>{(k + 1) * 30}</Base>
            {!reducedMotion && <Fade id={`dvPulse${k}`} begin={k === 0 ? "0.4s" : `dvPulse${k - 1}.end`} dur="0.8s" values="0;1" fill="freeze" />}
          </g>
        ))}
        <Line c="divider" x1={20} y1={162} x2={174} y2={162} />
        <Base x={97} y={184}>‏EIGRP متطوّر:</Base>
        <Base c="caption-svg" x={97} y={205}>يرسل عند التغيير فقط</Base>
      </g>
      <g data-update="on-change">
        <Box c="seg is-v6" x={194} y={34} w={178} h={188} />
        <Base x={283} y={54} s={15}>Link-State</Base>
        <Base x={283} y={76}>تحديث عند التغيير</Base>
        <Base x={283} y={96} style={{ fill: LS }}>‏مثال: OSPF</Base>
        <path d="M 208 122 H 350 m 0 -5 v 10 l 9 -5 z" style={{ fill: LS, stroke: LS, strokeWidth: 2 }} />
        <g opacity={reducedMotion ? 1 : 0}>
          <path d="M 246 111 l 11 11 l -11 11 l -11 -11 z" style={{ fill: "var(--eb-danger-tx)" }} />
          <Base x={246} y={146}>تغيير</Base>
          {!reducedMotion && <Fade id="lsChange" begin="0.8s" dur="0.6s" values="0;1" fill="freeze" />}
        </g>
        <g opacity={reducedMotion ? 1 : 0}>
          <circle cx={314} cy={122} r={8} style={{ fill: LS }} />
          <Base x={314} y={146}>تحديث</Base>
          {!reducedMotion && <Fade id="lsPulse" begin="lsChange.end" dur="0.8s" values="0;1;1" keyTimes="0;0.6;1" fill="freeze" />}
        </g>
        <Line c="divider" x1={206} y1={162} x2={360} y2={162} />
        <Base x={283} y={184}>كل راوتر يبني</Base>
        <Base c="caption-svg" x={283} y={205}>خريطة كاملة للشبكة</Base>
      </g>
    </Frame>
  );
}
