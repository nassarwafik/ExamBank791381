import type { LearningVisualProps } from "../../types";
import { Base, Box, Frame, Group, Mid, Msg, Stroke } from "../../kit";

/**
 * «VPN» (Book 791381, PDF 113) — a VPN creates a secure connection over the internet and encrypts the data while it
 * is in transit; it suits remote work and public/untrusted Wi-Fi. Motion TEACHES it: the data travels from the remote
 * device through an ENCRYPTED TUNNEL that crosses the public/untrusted zone and reaches the trusted network — the
 * packet visibly stays inside the tunnel the whole way across the untrusted area. Reduced motion ⇒ a still packet
 * inside the tunnel. The book says the real IP is only partially hidden, so no claim of complete anonymity is made.
 */
const Y = 83;
export default function VpnTunnel({ reducedMotion, ...svg }: LearningVisualProps) {
  const end = (x: number, lines: string[]) => (
    <g>
      <Box c="node" x={x - 38} y={Y - 28} w={76} h={56} />
      {lines.map((l, i) => <Mid key={l} x={x} y={Y + (lines.length > 1 ? -10 + i * 20 : 0)} s={15}>{l}</Mid>)}
    </g>
  );
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 186">
      {/* public / untrusted zone the traffic must cross */}
      <Box data-untrusted="1" c="zone" x={92} y={6} w={196} h={134} r={12} style={{ stroke: "var(--eb-danger)" }} />
      <Base c="zone-label" x={190} y={28} s={14} f="danger-tx">شبكة عامة غير موثوقة</Base>
      {/* the encrypted tunnel crossing the untrusted zone */}
      <Base x={190} y={56} s={15}>نفق مشفّر</Base>
      <Box data-tunnel="1" c="seg is-v4" x={70} y={Y - 17} w={240} h={34} r={6} style={{ strokeWidth: 2.5 }} />
      {/* data stays INSIDE the tunnel across the untrusted zone */}
      {!reducedMotion ? (
        <Group c="packet"><Msg /><animateMotion dur="3.4s" repeatCount="indefinite" path="M 74 83 L 306 83" /></Group>
      ) : (
        <Box c="packet-static" x={124} y={Y - 7} w={18} h={14} r={3} />
      )}
      <Stroke d={`M 184 ${Y - 1} v -4 a 6 6 0 0 1 12 0 v 4`} style={{ stroke: "var(--eb-primary)", strokeWidth: 3 }} />
      <Box c="router" x={179} y={Y - 2} w={22} h={14} r={3} />
      <Base c="caption-svg" x={190} y={124} s={13.5}>البيانات مشفّرة هنا</Base>
      {end(44, ["جهازك"])}
      {end(336, ["وجهة", "موثوقة"])}
      <Base c="caption-svg" x={190} y={160} s={13.5}>مناسب للعمل عن بُعد وشبكات Wi-Fi العامة</Base>
      <Base c="caption-svg" x={190} y={180} s={13.5}>يخفي عنوان IP الحقيقي جزئيًا</Base>
    </Frame>
  );
}
