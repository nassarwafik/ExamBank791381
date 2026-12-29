import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Fade, Frame, Group, Link, Mid, Msg, Stroke, Txt } from "../../kit";

/**
 * «APIPA» (Book 791381, PDF 105) — when a client asks for automatic configuration but finds NO DHCP server to answer,
 * it falls back and gives ITSELF an APIPA address 169.254.x.x, which works only inside the local network. Motion
 * TEACHES it: the client sends a DHCP request toward the server, which does not answer (marked ✗), so no reply
 * returns; then the fallback address appears under the client. Reduced motion ⇒ a still frame with all three stages.
 * It deliberately does NOT claim normal internet connectivity.
 */
const Y = 64;
export default function ApipaFallback({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 190">
      <Base c="caption-svg" x={190} y={42} s={14}>أريد عنوان IP</Base>
      <Link d={`M 96 ${Y} H 280 m -10 -6 l 10 6 l -10 6`} />
      {/* bounded causal cycle: the request goes out (nothing returns — no DHCP reply); on arrival the no-response mark
          appears; ONLY THEN the APIPA fallback is revealed; the next request waits for the fallback stage to finish. */}
      {!reducedMotion ? (
        <Group c="packet"><Msg /><animateMotion id="apipaReq" begin="0s;apipaFallback.end" dur="1.4s" fill="freeze" path={`M 84 ${Y} L 300 ${Y}`} /></Group>
      ) : (
        <Box c="packet-static" x={181} y={Y - 7} w={18} h={14} r={3} />
      )}
      <Cell c="node is-target" x={8} y={Y - 26} w={88} h={52} s={16}>جهازك</Cell>
      {/* DHCP server that does NOT answer */}
      <Box c="node" x={284} y={Y - 26} w={88} h={52} strokeDasharray="6 5" style={{ stroke: "var(--eb-muted)" }} />
      <Mid x={328} y={Y - 9} s={14}>خادم</Mid>
      <Mid x={328} y={Y + 11} s={15}>DHCP</Mid>
      {/* the "no response" mark is HIDDEN until the request reaches the server (begins on apipaReq.end) */}
      <g data-noresp="1" opacity={reducedMotion ? 1 : 0}>
        <circle className="eb-visual-pin" cx={328} cy={Y - 38} r={12} />
        <Stroke d={`M 323 ${Y - 43} l 10 10 M 333 ${Y - 43} l -10 10`} style={{ stroke: "var(--eb-surface)", strokeWidth: 3 }} />
        <Base x={328} y={Y + 48} s={15} f="danger-tx">لا استجابة</Base>
        {/* the no-response flash appears then RESETS to 0 (no fill=freeze), so it does not linger into the next request */}
        {!reducedMotion && <Fade id="apipaNoResp" begin="apipaReq.end" dur="1.4s" values="0;1;1;0" keyTimes="0;0.15;0.85;1" />}
      </g>
      {/* the APIPA fallback address is HIDDEN until the request has failed — revealed only after the no-response stage,
          never glowing from time zero. Reduced motion shows it statically. */}
      <g data-fallback="1" opacity={reducedMotion ? 1 : 0}>
        <Txt x={8} y={Y + 48} textAnchor="start" s={15}>يختار لنفسه عنوانًا:</Txt>
        <Cell data-apipa="1" c="octet is-host" x={8} y={Y + 58} w={146} h={32} r={6} style={{ strokeWidth: 2.5 }} t="token is-octet" s={17}>169.254.10.7</Cell>
        {!reducedMotion && <Fade id="apipaFallback" begin="apipaNoResp.end" dur="2.4s" values="0;1;1;0" keyTimes="0;0.1;0.92;1" />}
      </g>
      <Base c="caption-svg" x={190} y={180} s={14}>حل مؤقت، يعمل داخل الشبكة المحلية فقط</Base>
    </Frame>
  );
}
