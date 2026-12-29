import type { LearningVisualProps } from "../../types";
import { Box, Frame, Group, Line, Mid, Msg, Tip } from "../../kit";

/**
 * «DMZ — المنطقة العازلة» (Book 791381, PDF 159) — three zones in order: Internet, DMZ (Web / Mail / DNS), internal
 * network, with a firewall on each border. Motion TEACHES the isolation: the visitor crosses firewall 1 and stops
 * inside the DMZ (one-shot); its way on is cut (✕) at firewall 2. Still frame: the visitor already standing in the
 * DMZ. Scope: the zones, the services, the firewalls.
 */
const zone = (key: string, x: number, w: number, cls: string, lines: string[]) => (
  <g data-zone={key}>
    <Box c={"seg " + cls} x={x} y={6} w={w} h={138} />
    <Mid x={x + w / 2} y={26} s={13.5}>{lines[0]}</Mid>
    <Mid c="caption-svg" x={x + w / 2} y={102}>{lines[1]}</Mid>
    <Mid x={x + w / 2} y={124} s={12}>{lines[2]}</Mid>
  </g>
);
const firewall = (n: number, x: number) => (
  <g data-firewall={n}>
    <Box x={x - 4} y={2} w={8} h={146} r={2} f="danger-tx" />
    <Mid x={x} y={163} s={12} f="danger-tx">{`جدار حماية ${n}`}</Mid>
  </g>
);
export default function DmzThreeZone({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 176">
      {zone("internet", 6, 106, "", ["الإنترنت", "خارج الشبكة", "الزائر يبدأ هنا"])}
      {zone("dmz", 136, 108, "is-v4", ["DMZ", "خدمات عامة", "Web · Mail · DNS"])}
      {zone("internal", 268, 106, "", ["الشبكة الداخلية", "محمية", "لا يصلها الزائر"])}

      {/* the visitor's way: through firewall 1 into the DMZ, cut at firewall 2 */}
      <Line x1={59} y1={64} x2={172} y2={64} />
      <Tip x={180} y={64} />
      <Line c="link" x1={204} y1={64} x2={240} y2={64} strokeDasharray="4 4" style={{ stroke: "var(--eb-danger-tx)" }} />
      {firewall(1, 124)}
      {firewall(2, 256)}
      <circle cx={256} cy={64} r={11} style={{ fill: "var(--eb-surface)", stroke: "var(--eb-danger-tx)", strokeWidth: 2 }} />
      <Mid x={256} y={64} f="danger-tx">✕</Mid>
      <Mid c="caption-svg" x={59} y={82}>الزائر</Mid>
      <circle className="eb-visual-node is-target" cx={59} cy={64} r={6} />

      {!reducedMotion ? (
        <Group c="packet" data-stop="1">
          <Msg w={14} />
          <animateMotion id="dmzVisit" begin="0s" dur="1.8s" fill="freeze" calcMode="linear" keyPoints="0;0;1" keyTimes="0;0.25;1" path="M 59 64 L 190 64" />
        </Group>
      ) : <Box c="packet-static" data-stop="1" x={183} y={57} w={14} h={14} r={3} />}
    </Frame>
  );
}
