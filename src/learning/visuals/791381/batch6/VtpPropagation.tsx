import type { LearningVisualProps } from "../../types";
import { Base, Box, Fade, Frame, Group, Mid, Msg, Show, Start, Stroke, Title } from "../../kit";

/**
 * «كيف يعمل VTP؟» (Book 791381, PDF 141) — one switch is the Server, the others are Clients; a VLAN defined on the Server reaches
 * the Clients automatically over the Trunk links. Motion: the update leaves the Server on every link and each Client then shows
 * the VLAN it received; one-shot (freeze). Reduced motion ⇒ the delivered state. No VTP commands here (PDF 142).
 */
const LINKS = [
  { x: 62, d: "M 140 78 V 104 H 62 V" },
  { x: 190, d: "M 190 78 V" },
  { x: 318, d: "M 240 78 V 104 H 318 V" },
];
export default function VtpPropagation({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 232">
      <Title>‏VTP: نعرّف VLAN مرّة واحدة</Title>
      <g data-role="server">
        <Box c="server" x={110} y={32} w={160} h={46} r={7} />
        <Mid c="node-label is-inverse" x={190} y={46} s={14}>Server</Mid>
        <Mid c="node-label is-inverse" x={190} y={65}>‏هنا نعرّف VLAN 10</Mid>
      </g>
      {LINKS.map((l, i) => (
        <g key={l.x} data-role="client" data-recv={i + 1}>
          <Stroke d={l.d + " 144"} style={{ stroke: "var(--eb-primary-strong)", strokeWidth: 2.5 }} />
          <path d={`M ${l.x - 6} 144 h 12 l -6 10 z`} style={{ fill: "var(--eb-primary-strong)" }} />
          <Start x={l.x + 10} y={126} s={12}>Trunk</Start>
          <Box c="switch-box" x={l.x - 54} y={156} w={108} h={50} r={7} />
          <Mid c="node-label is-inverse" x={l.x} y={171} s={14}>Client</Mid>
          <g opacity={reducedMotion ? 1 : 0}>
            <Mid c="node-label is-inverse" x={l.x} y={191}>VLAN 10 ✓</Mid>
            {!reducedMotion && <Fade begin="vtpSend.end" dur="0.5s" values="0;1" fill="freeze" />}
          </g>
          {reducedMotion ? <Box c="packet-static" x={l.x - 6} y={120} w={12} h={12} r={2} /> : (
            <Group c="packet" opacity="0">
              <Msg w={12} h={12} r={2} />
              <Show begin="0.4s" fill="freeze" />
              <animateMotion id={i === 0 ? "vtpSend" : undefined} begin="0.4s" dur="1.6s" fill="freeze" path={l.d + " 144"} />
            </Group>
          )}
        </g>
      ))}
      <Base c="caption-svg" x={190} y={224}>‏تصل VLAN تلقائيًا إلى كل Client</Base>
    </Frame>
  );
}
