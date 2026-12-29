import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, End, Fade, Frame, Group, Line, Msg, Stroke } from "../../kit";

/**
 * «الاتصالات الآمنة» (Book 791381, PDF 112) — the page defines security as TWO things together: (1) protecting the
 * data (encryption) AND (2) verifying the identity of the other party. The visual has both pillars: the data crosses
 * a protected/encrypted channel, and the receiver carries an identity-verification check. The two pillars are shown
 * TOGETHER (both begin at 0s) — neither is a chronological consequence of the other; the book states no order, only
 * that security requires both. Reduced motion ⇒ a still frame with both pillars shown. No certificate/key mechanics.
 */
const Y = 62;
export default function SecureTwoPillars({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 190">
      {/* pillar 1 — protected/encrypted channel band */}
      <Base x={190} y={26} s={15}>قناة مشفّرة</Base>
      <Box data-encrypted="1" c="seg is-v4" x={76} y={Y - 20} w={228} h={40} r={6} style={{ strokeWidth: 2.5 }} />
      {/* TWO PILLARS shown TOGETHER — NOT a protocol sequence. The book (PDF112) defines security as protecting the
          data AND verifying the other party's identity, both at once; it does not say the data is sent first and the
          identity checked afterward. So the data crosses the encrypted channel while the identity check runs — both
          begin at 0s, neither is a consequence of the other. Reduced motion shows both pillars statically. */}
      {!reducedMotion ? (
        <Group c="packet"><Msg /><animateMotion id="secData" begin="0s" dur="2.6s" repeatCount="indefinite" path={`M 78 ${Y} L 302 ${Y}`} /></Group>
      ) : (
        <Box c="packet-static" x={126} y={Y - 7} w={18} h={14} r={3} />
      )}
      {/* lock in the middle of the channel */}
      <Stroke d={`M 183 ${Y - 2} v -5 a 7 7 0 0 1 14 0 v 5`} style={{ stroke: "var(--eb-primary)", strokeWidth: 3 }} />
      <Box c="router" x={178} y={Y - 3} w={24} h={16} r={3} />
      {([["المرسِل", 48], ["المستقبِل", 332]] as const).map(([l, x]) => (
        <g key={l}>
          <Cell c="node" x={x - 42} y={Y - 26} w={84} h={52} s={16}>{l}</Cell>
        </g>
      ))}
      {/* pillar 2 — identity-verification check on the receiver */}
      <g data-identity="1">
        <Line x1={332} y1={Y + 26} x2={332} y2={106} />
        <path className="eb-visual-node is-target" d="M 332 100 l 20 8 v 14 a 20 23 0 0 1 -20 23 a 20 23 0 0 1 -20 -23 v -14 Z" style={{ stroke: "var(--eb-success-tx)" }} />
        <Stroke d="M 323 122 l 7 8 l 12 -15" style={{ stroke: "var(--eb-success-tx)", strokeWidth: 4 }} />
        <End x={294} y={124} s={15}>التحقق من الهوية</End>
      </g>
      {!reducedMotion && (
        <circle data-identity-anim="1" cx={332} cy={122} r={28} fill="none" opacity="0" style={{ stroke: "var(--eb-success-tx)", strokeWidth: 3 }}>
          <Fade id="secCheck" begin="0s" dur="2.6s" repeatCount="indefinite" values="0;1;1;0" keyTimes="0;0.3;0.7;1" />
        </circle>
      )}
      <Base c="caption-svg" x={190} y={178} s={14}>الأمان = تشفير البيانات + التحقق من هوية الطرف الآخر</Base>
    </Frame>
  );
}
