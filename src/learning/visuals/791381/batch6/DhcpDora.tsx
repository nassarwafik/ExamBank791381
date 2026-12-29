import type { LearningVisualProps } from "../../types";
import { Base, Box, Frame, Group, Line, Mid, Show, Title } from "../../kit";

/**
 * «مراحل عمل DHCP» (Book 791381, PDF 170; PDF 259) — the DORA exchange: Discover and Request go from the device to the server,
 * Offer and ACK come back; every lane has an arrowhead in the direction of its message, so the still frame is complete. Motion:
 * one message per stage, each only after the previous one, one-shot (freeze). No addresses or commands (PDF 171+).
 */
const A = 54, B = 326;
// [stage, y, device → server?, what happens]
const STAGES: [string, number, boolean, string][] = [
  ["Discover", 90, true, "الجهاز يبحث عن خادم"],
  ["Offer", 136, false, "الخادم يعرض عنوانًا"],
  ["Request", 182, true, "الجهاز يطلب العنوان المعروض"],
  ["ACK", 228, false, "الخادم يؤكّد"],
];
const OUT = "var(--eb-primary-strong)", BACK = "var(--eb-success-tx)";
export default function DhcpDora({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 252">
      <Title>DORA: Discover · Offer · Request · ACK</Title>
      <Line c="divider" x1={A} y1={62} x2={A} y2={244} />
      <Line c="divider" x1={B} y1={62} x2={B} y2={244} />
      <Box c="node is-target" x={8} y={32} w={92} h={30} r={6} />
      <Mid x={A} y={47}>الجهاز</Mid>
      <Box c="server" x={280} y={32} w={92} h={30} r={6} />
      <Mid c="node-label is-inverse" x={B} y={47}>خادم DHCP</Mid>
      {STAGES.map(([key, y, out, what], i) => (
        <g key={key} data-step={key}>
          <Base x={190} y={y - 8}>{i + 1}. {key}</Base>
          <line x1={out ? A : B} y1={y} x2={out ? B - 12 : A + 12} y2={y} strokeDasharray={out ? undefined : "7 4"} style={{ stroke: out ? OUT : BACK, strokeWidth: 2 }} />
          <path d={out ? `M ${B - 12} ${y - 6} v 12 l 11 -6 z` : `M ${A + 12} ${y - 6} v 12 l -11 -6 z`} style={{ fill: out ? OUT : BACK }} />
          <Base c="caption-svg" x={190} y={y + 15}>{what}</Base>
          {!reducedMotion && (
            <Group c="packet" opacity="0">
              <Box x={-6} y={-6} w={12} h={12} r={2} style={{ fill: out ? OUT : BACK }} />
              <Show begin={i === 0 ? "0.3s" : `dora${i - 1}.end`} fill="freeze" />
              <animateMotion id={`dora${i}`} begin={i === 0 ? "0.3s" : `dora${i - 1}.end`} dur="1.1s" fill="freeze"
                path={out ? `M ${A + 8} ${y} L ${B - 8} ${y}` : `M ${B - 8} ${y} L ${A + 8} ${y}`} />
            </Group>
          )}
        </g>
      ))}
    </Frame>
  );
}
