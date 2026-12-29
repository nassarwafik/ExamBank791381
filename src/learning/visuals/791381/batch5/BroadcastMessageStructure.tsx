import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, End, Fade, Frame, Group, Line, Mid, Msg, Show, Start, Stroke, Title } from "../../kit";

/**
 * «مبنى رسالة Broadcast» (Book 791381, PDF 74) — a Broadcast is "for everyone" because its DESTINATION MAC is
 * FF:FF:FF:FF:FF:FF; the source fields do not change (the page's comparison with the unicast B4:11:C2:07:9E:31). Motion is
 * causal and one-shot: the destination MAC becomes all-F, and ONLY THEN the frame goes from the sender through the switch to
 * every device of the same Broadcast Domain; the router does not pass it. Reduced motion ⇒ the broadcast frame + delivery.
 */
const RECV = [150, 184, 218];   // y of the three receiving devices
const FIELDS = [
  { y: 32, label: "‏IP المصدر", value: "192.168.1.10" },
  { y: 57, label: "‏MAC المصدر", value: "A0:02:AF:2D:10:22" },
];
export default function BroadcastMessageStructure({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 290">
      <Title>‏MAC الهدف في رسالة Broadcast</Title>
      {FIELDS.map(f => (
        <g key={f.y}>
          <Box c="seg" x={12} y={f.y} w={356} h={23} r={5} />
          <Start c="token" x={22} y={f.y + 12} s={12.5}>{f.value}</Start>
          <Mid c="meta" x={212} y={f.y + 12}>لا يتغيّر</Mid>
          <End x={358} y={f.y + 12}>{f.label}</End>
        </g>
      ))}
      <g data-dest="1">
        <Box c="node is-target" x={12} y={82} w={356} h={26} r={5} />
        {!reducedMotion && (
          <Start c="token" data-unicast="1" x={22} y={95} s={12.5}>
            B4:11:C2:07:9E:31
            {/* one-shot: the unicast MAC fades out once and never comes back */}
            <Fade id="bcUni" begin="0s" dur="1.0s" values="1;1;0" keyTimes="0;0.55;1" fill="freeze" />
          </Start>
        )}
        <g opacity={reducedMotion ? 1 : 0}>
          <Start c="token" data-bcast="1" x={22} y={95} s={12.5}>FF:FF:FF:FF:FF:FF</Start>
          <Mid x={212} y={95} s={12}>أي: للجميع</Mid>
          {!reducedMotion && <Fade id="bcChange" begin="bcUni.end" dur="0.9s" values="0;1;1" keyTimes="0;0.5;1" fill="freeze" />}
        </g>
        <End x={358} y={95}>‏MAC الهدف</End>
      </g>

      {/* one Broadcast Domain: sender → switch → every device */}
      <Box c="zone" x={12} y={118} w={254} h={138} r={12} />
      <Base c="zone-label" x={100} y={136} s={12.5}>‏Broadcast Domain واحد</Base>
      <Stroke d="M 142 198 L 142 244 L 330 244 L 330 206" style={{ stroke: "var(--eb-muted)", strokeWidth: 2 }} />
      <Line x1={80} y1={184} x2={114} y2={184} />
      {RECV.map(y => <Line key={y} x1={142} y1={184} x2={204} y2={y} />)}
      {RECV.map((y, i) => reducedMotion ? (
        <Box key={y} data-recv="1" c="packet-static" x={184} y={184 + (y - 184) * 0.76 - 5} w={10} h={10} r={2} />
      ) : (
        <Group key={y} data-recv="1" c="packet" opacity="0">
          <Msg w={10} h={10} r={2} />
          <Show begin="bcChange.end" fill="freeze" />
          <animateMotion id={i === 0 ? "bcDeliver" : undefined} begin="bcChange.end" dur="1.4s" fill="freeze" path={`M 80 184 L 142 184 L 198 ${184 + (y - 184) * 0.9}`} />
        </Group>
      ))}
      <Cell c="switch-box" x={114} y={170} w={56} h={28} r={6} t="node-label is-inverse">Switch</Cell>
      <Cell c="node" x={20} y={170} w={60} h={28} r={5}>المرسل</Cell>
      {RECV.map(y => (
        <g key={y}>
          <Cell c="node is-target" x={204} y={y - 12} w={52} h={24} r={5}>جهاز</Cell>
        </g>
      ))}
      {/* the router is the border: the broadcast stops here */}
      <Line data-boundary="1" c="divider" x1={280} y1={118} x2={280} y2={256} style={{ stroke: "var(--eb-danger-tx)", strokeWidth: 2 }} />
      <Stroke d="M 274 238 l 12 12 m 0 -12 l -12 12" style={{ stroke: "var(--eb-danger-tx)", strokeWidth: 3 }} />
      <Cell c="router" x={298} y={178} w={64} h={28} r={6} t="node-label is-inverse">راوتر</Cell>
      <Base x={330} y={166} s={12} f="danger-tx">يستقبلها ولا يمرّرها</Base>
      <Base c="caption-svg" x={190} y={277}>‏تصل الرسالة إلى كل الأجهزة في الشبكة المحلية نفسها</Base>
    </Frame>
  );
}
