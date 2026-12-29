import type { LearningVisualProps } from "../../types";
import { Box, Cell, Fade, Frame, Mid, Stroke, Tip } from "../../kit";

/**
 * «Port Security» (Book 791381, PDF 180) — the CONCEPT: the switch port decides by the device's MAC address. The
 * known device passes (✓, solid line, on to the network); the unknown one is stopped at the port (✕, dashed line that
 * ends there). Motion: the deny outcome appears once, after the allowed one. Scope of THIS page: no scenario hosts
 * (PDF 181) and no configuration keywords (PDF 182+).
 */
const device = (y: number, tone: string, name: string, mac: string) => (
  <>
    <Box x={4} y={y} w={104} h={48} r={7} style={{ fill: `var(--eb-${tone}-bg)`, stroke: `var(--eb-${tone}-tx)`, strokeWidth: 2 }} />
    <Mid x={56} y={y + 16} s={14}>{name}</Mid>
    <Mid c="caption-svg" x={56} y={y + 34}>{mac}</Mid>
  </>
);
const verdict = (y: number, tone: string, word: string) => (
  <Mid x={160} y={y} s={14} style={{ fill: `var(--eb-${tone}-tx)` }}>{word}</Mid>
);
export default function PortSecurityConcept({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 184">
      <Mid c="caption-svg" x={180} y={10} s={13}>‏المنفذ يقرّر حسب عنوان MAC</Mid>
      <g data-node="switch">
        <Box c="switch-box" x={202} y={62} w={72} h={72} r={7} />
        <Mid c="node-label is-inverse" x={241} y={98} s={14}>Switch</Mid>
        <Box c="seg" x={194} y={84} w={16} h={28} r={3} style={{ stroke: "var(--eb-primary)", strokeWidth: 2.5 }} />
        <Mid c="caption-svg" x={238} y={148}>منفذ محمي</Mid>
      </g>

      <g data-outcome="allow">
        {device(28, "success", "جهاز معروف", "‏MAC مسموح")}
        <line x1={108} y1={56} x2={184} y2={88} style={{ stroke: "var(--eb-success-tx)", strokeWidth: 3 }} />
        <Tip x={192} y={91} deg={23} tone="var(--eb-success-tx)" />
        {verdict(47, "success", "✓ يُسمح")}
        <line x1={274} y1={98} x2={284} y2={98} style={{ stroke: "var(--eb-success-tx)", strokeWidth: 3 }} />
        <Tip x={293} y={98} deg={0} tone="var(--eb-success-tx)" />
      </g>
      <g data-outcome="deny" opacity={reducedMotion ? 1 : 0}>
        {!reducedMotion && <Fade id="deny" begin="0.7s" dur="0.6s" values="0;1" fill="freeze" />}
        {device(120, "danger", "جهاز مجهول", "‏MAC غير مسموح")}
        <line x1={108} y1={140} x2={172} y2={113} strokeDasharray="6 4" style={{ stroke: "var(--eb-danger-tx)", strokeWidth: 3 }} />
        <Stroke d="M 173 105 l 12 12 m 0 -12 l -12 12" style={{ stroke: "var(--eb-danger-tx)", strokeWidth: 3.5, strokeLinecap: "round" }} />
        {verdict(149, "danger", "✕ يُمنع")}
      </g>

      <Cell c="seg is-v4" x={296} y={78} w={60} h={40} r={7}>الشبكة</Cell>
    </Frame>
  );
}
