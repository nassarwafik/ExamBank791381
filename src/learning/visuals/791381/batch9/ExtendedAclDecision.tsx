import type { LearningVisualProps } from "../../types";
import { Box, Fade, Frame, Wire, Link, Mid, Tip } from "../../kit";

/**
 * «Extended ACL» (Book 791381, PDF 227) — an Extended ACL (numbers 100–199) checks four fields together: source,
 * destination, protocol, port; only then it permits (✓, solid) or denies (✕, dashed). Motion: the four fields light
 * up in order (one-shot, freeze). Still frame: all four lit. The raw command line is not drawn.
 */
const FIELDS: [string, string, string][] = [
  ["source", "المصدر", "Source IP"],
  ["destination", "الوجهة", "Destination IP"],
  ["protocol", "البروتوكول", "TCP · UDP · ICMP"],
  ["port", "المنفذ", "Port 80 · 443"],
];
/** One outcome: the arrow leaves the list (x1, y1) and its tip touches the outcome's box. */
const outcome = (key: string, y1: number, y: number, tone: string, label: string, dash?: string) => {
  const x1 = 258, a = Math.atan2(y - y1, 289 - x1);
  return (
    <g data-decision={key}>
      <line x1={x1} y1={y1} x2={289 - 8 * Math.cos(a)} y2={y - 8 * Math.sin(a)} strokeDasharray={dash} style={{ stroke: `var(--eb-${tone}-tx)`, strokeWidth: 2.5 }} />
      <Tip x={289} y={y} deg={a * 180 / Math.PI} tone={`var(--eb-${tone}-tx)`} />
      <Box x={290} y={y - 15} w={66} h={30} r={6} style={{ fill: `var(--eb-${tone}-bg)`, stroke: `var(--eb-${tone}-tx)`, strokeWidth: 1.5 }} />
      <Mid x={323} y={y} style={{ fill: `var(--eb-${tone}-tx)` }}>{label}</Mid>
    </g>
  );
};
export default function ExtendedAclDecision({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 192">
      {FIELDS.map(([key, label, detail], i) => {
        const y = 4 + i * 47;
        return (
          <g key={key} data-field={key}>
            <Box c="seg" x={4} y={y} w={140} h={42} r={7} />
            <Box c="seg is-v4" x={4} y={y} w={140} h={42} r={7} style={{ strokeWidth: 2.5 }} opacity={reducedMotion ? 1 : 0}>
              {!reducedMotion && <Fade id={`ext${i}`} from="0" to="1" dur="0.6s" begin={i === 0 ? "0.3s" : `ext${i - 1}.end`} fill="freeze" />}
            </Box>
            <Mid x={74} y={y + 13} s={14}>{label}</Mid>
            <Mid x={74} y={y + 31} s={12}>{detail}</Mid>
            <Wire x1={144} y1={y + 21} x2={166} y2={y + 21} />
          </g>
        );
      })}
      {/* the four fields are read together */}
      <Link d="M 166 25 V 166 M 166 100 H 172" />
      <Tip x={182} y={100} />
      <Box c="router" x={184} y={70} w={74} h={60} />
      <Mid c="node-label is-inverse" x={221} y={90} s={17}>ACL</Mid>
      <Mid c="token is-inverse" x={221} y={112} s={13}>100–199</Mid>
      <Mid x={221} y={54}>Extended</Mid>
      {outcome("permit", 88, 58, "success", "✓ Permit")}
      {outcome("deny", 112, 142, "danger", "✕ Deny", "6 4")}
      <Mid x={268} y={182}>تفحص الأربعة معًا ثم تقرّر</Mid>
    </Frame>
  );
}
