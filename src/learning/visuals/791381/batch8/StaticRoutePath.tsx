import type { LearningVisualProps } from "../../types";
import { Box, Frame, Group, Line, Mid, Msg, Tip } from "../../kit";

/**
 * «Static Route — التوجيه الثابت» (Book 791381, PDF 211) — the administrator writes ONE fixed path by hand on the
 * router (the example is the book's own command of PDF 251), and the packets follow it, through the next router, to
 * the destination network. Motion: one packet runs the route once and stays at the destination (one-shot). No
 * protocol behaviour of any kind on this page.
 */
export default function StaticRoutePath({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 204">
      <g data-role="admin">
        <Box c="node is-target" x={4} y={4} w={352} h={52} />
        <Mid x={180} y={19}>مدير الشبكة يكتب المسار يدويًا على الراوتر:</Mid>
        <Mid c="token" x={180} y={40} s={12.5}>ip route 192.168.2.0 255.255.255.0 10.0.0.2</Mid>
      </g>
      <Line x1={48} y1={56} x2={48} y2={80} />
      <Tip x={48} y={90} deg={90} />

      <g data-role="router">
        <Box c="router" x={4} y={92} w={88} h={56} r={7} />
        <Mid c="node-label is-inverse" x={48} y={112} s={14}>Router</Mid>
      </g>
      <g data-route="static">
        <line x1={92} y1={136} x2={134} y2={136} style={{ stroke: "var(--eb-success-tx)", strokeWidth: 3.5 }} />
        <Tip x={143} y={136} deg={0} tone="var(--eb-success-tx)" />
        <line x1={219} y1={136} x2={254} y2={136} style={{ stroke: "var(--eb-success-tx)", strokeWidth: 3.5 }} />
        <Tip x={263} y={136} deg={0} tone="var(--eb-success-tx)" />
        <Mid x={180} y={80} f="success-tx">مسار ثابت واحد</Mid>
      </g>
      <g data-role="next-hop">
        <Box c="node is-target" x={145} y={92} w={74} h={56} r={7} />
        <Mid x={182} y={107} s={12}>راوتر مجاور</Mid>
        <Mid c="token" x={182} y={123} s={11}>10.0.0.2</Mid>
      </g>
      <g data-role="destination">
        <Box c="seg is-v6" x={265} y={92} w={91} h={56} r={7} />
        <Mid x={310} y={107} s={12}>الشبكة الهدف</Mid>
        <Mid c="token" x={310} y={123} s={11}>192.168.2.0</Mid>
      </g>
      {!reducedMotion ? (
        <Group c="packet">
          <Msg w={12} h={10} r={2} />
          <animateMotion id="stroll" begin="0s" dur="2s" fill="freeze" calcMode="linear" keyPoints="0;0;1" keyTimes="0;0.2;1" path="M 98 137 L 310 137" />
        </Group>
      ) : <Box c="packet-static" x={304} y={132} w={12} h={10} r={2} />}

      <Mid x={180} y={168} s={12}>يناسب الشبكات الصغيرة، ولا يستهلك موارد كثيرة</Mid>
      <Mid c="caption-svg" x={180} y={190}>أي تغيير في الشبكة يحتاج تعديلًا يدويًا من المدير</Mid>
    </Frame>
  );
}
