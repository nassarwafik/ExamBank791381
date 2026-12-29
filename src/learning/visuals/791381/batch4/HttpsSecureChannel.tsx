import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Mid, Msg, Stroke } from "../../kit";

/**
 * «SSL / TLS و HTTPS» (Book 791381, PDF 114) — SSL/TLS protects the communication between the browser and the server;
 * HTTPS is simply HTTP plus that security layer. The visual shows the browser↔server exchange crossing a protected
 * (locked/encrypted) channel, and the conceptual equation HTTP + security = HTTPS. Motion TEACHES it: the request crosses
 * the secure channel from browser to server and the answer comes back inside it. Reduced motion ⇒ a still packet in the
 * channel. No TLS handshake, certificate, cipher-suite or key detail (not on this page).
 */
const Y = 58;
export default function HttpsSecureChannel({ reducedMotion, ...svg }: LearningVisualProps) {
  const chip = (x: number, w: number, label: string, cls: string) => (
    <g><Cell c={"seg " + cls} x={x} y={104} w={w} h={40} r={7} t="token" s={17}>{label}</Cell></g>
  );
  const sign = (x: number, s: string) => <Mid c="row-label" x={x} y={124} s={20}>{s}</Mid>;
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 152">
      {/* secure channel */}
      <Base x={190} y={22} s={15}>قناة محميّة (SSL/TLS)</Base>
      <Box data-secure="1" c="seg is-v4" x={76} y={Y - 20} w={228} h={40} r={6} style={{ strokeWidth: 2.5 }} />
      {!reducedMotion ? (
        <Group c="packet"><Msg /><animateMotion dur="3.6s" repeatCount="indefinite" keyPoints="0;1;0" keyTimes="0;0.5;1" calcMode="linear" path={`M 78 ${Y} L 302 ${Y}`} /></Group>
      ) : (
        <Box c="packet-static" x={126} y={Y - 7} w={18} h={14} r={3} />
      )}
      {/* the lock of the channel */}
      <Stroke d={`M 183 ${Y - 2} v -5 a 7 7 0 0 1 14 0 v 5`} style={{ stroke: "var(--eb-primary)", strokeWidth: 3 }} />
      <Box c="router" x={178} y={Y - 3} w={24} h={16} r={3} />
      {([["المتصفّح", 48], ["الخادم", 332]] as const).map(([l, x]) => (
        <g key={l}>
          <Cell c="node" x={x - 42} y={Y - 26} w={84} h={52} s={16}>{l}</Cell>
        </g>
      ))}
      {/* the conceptual equation HTTP + security = HTTPS */}
      {chip(6, 92, "HTTP", "is-v6")}
      {sign(114, "+")}
      {chip(130, 108, "SSL/TLS", "is-v4")}
      {sign(254, "=")}
      {chip(270, 104, "HTTPS", "is-v4")}
    </Frame>
  );
}
