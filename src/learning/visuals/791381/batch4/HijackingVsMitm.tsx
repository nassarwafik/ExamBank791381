import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Fade, Frame, Group, Wire, Link, Msg, Stroke, Txt } from "../../kit";

/**
 * «Session Hijacking / MitM» (Book 791381, PDF 110) — book-level distinction only. اختطاف الجلسة: the attacker
 * takes control of an ALREADY-OPEN session between two parties. الرجل في الوسط: the attacker sits BETWEEN the two
 * parties so all traffic passes through them (readable/alterable). Two panels make the topology difference explicit:
 * hijacking shows a direct user↔server session that the attacker seizes from the side; MitM shows user→attacker→server
 * in a line. Motion is causal (session first, then takeover). No operational attack instructions. Reduced motion ⇒ still.
 */
const RED = { stroke: "var(--eb-danger)", strokeWidth: 2.5 };
export default function HijackingVsMitm({ reducedMotion, ...svg }: LearningVisualProps) {
  const node = (x: number, y: number, label: string, extra: Record<string, string> = {}) => (
    <g {...extra}>
      <Cell c="node" x={x - 42} y={y - 21} w={84} h={42} r={7} style={label === "مهاجم" ? RED : undefined} s={15}>{label}</Cell>
    </g>
  );
  const title = (y: number, en: string, ar: string) => (
    <>
      <Txt c="row-label" x={8} y={y} textAnchor="start" s={15}>{en}</Txt>
      <Txt x={372} y={y} textAnchor="end" s={15}>{ar}</Txt>
    </>
  );
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 250">
      {/* ── Session Hijacking — direct session, attacker seizes it from the side ── */}
      {title(16, "Session Hijacking", "اختطاف الجلسة")}
      <Wire data-session="1" x1={60} y1={50} x2={320} y2={50} />
      {/* the session runs FIRST; only after it is established does the attacker's takeover appear and move into it —
          so the MOTION teaches that an ALREADY-OPEN session is being seized. Reduced motion shows the takeover statically. */}
      {!reducedMotion ? (
        <Group c="packet"><Msg w={16} /><animateMotion id="hjSession" begin="0s;hjTakeover.end" dur="2s" fill="freeze" keyPoints="0;1;0" keyTimes="0;0.5;1" calcMode="linear" path="M 80 50 L 300 50" /></Group>
      ) : <Box c="packet-static" x={128} y={43} w={16} h={14} r={3} />}
      {node(52, 50, "المستخدم")}
      {node(328, 50, "الخادم")}
      {/* attacker takeover — hidden until the session is established (begins on hjSession.end), then seizes the open session */}
      <g data-hijack="1" opacity={reducedMotion ? 1 : 0}>
        <Stroke c="link" d="M 190 82 V 56 m -7 9 l 7 -9 l 7 9" style={RED} />
        {node(190, 101, "مهاجم")}
        <Txt c="caption-svg" x={372} y={96} textAnchor="end" s={13.5}>يسيطر على</Txt>
        <Txt c="caption-svg" x={372} y={114} textAnchor="end" s={13.5}>جلسة مفتوحة</Txt>
        {!reducedMotion && <Fade id="hjTakeover" begin="hjSession.end" dur="2s" values="0;1;1;0" keyTimes="0;0.15;0.85;1" />}
      </g>

      {/* ── MitM — attacker BETWEEN the two parties ── */}
      <Wire c="divider" x1={4} y1={134} x2={376} y2={134} />
      {title(156, "MitM", "الرجل في الوسط")}
      <Link d="M 96 194 H 146 m -9 -5 l 9 5 l -9 5 M 105 189 l -9 5 l 9 5" />
      <Link d="M 234 194 H 284 m -9 -5 l 9 5 l -9 5 M 243 189 l -9 5 l 9 5" />
      {!reducedMotion ? (
        <Group c="packet"><Msg w={16} /><animateMotion dur="3.6s" repeatCount="indefinite" keyPoints="0;0.5;1;0.5;0" keyTimes="0;0.25;0.5;0.75;1" calcMode="linear" path="M 86 194 L 190 194 L 294 194" /></Group>
      ) : [113, 251].map(x => <Box key={x} c="packet-static" x={x} y={187} w={16} h={14} r={3} />)}
      {node(52, 194, "المستخدم", { "data-role": "user", "data-x": "52" })}
      {node(190, 194, "مهاجم", { "data-mitm": "1", "data-role": "attacker", "data-x": "190" })}
      {node(328, 194, "الخادم", { "data-role": "server", "data-x": "328" })}
      <Base c="caption-svg" x={190} y={240} s={13.5}>كل البيانات تمرّ عبره، فيقرؤها وقد يغيّرها</Base>
    </Frame>
  );
}
