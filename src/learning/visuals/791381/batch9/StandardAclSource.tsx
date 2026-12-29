import type { LearningVisualProps } from "../../types";
import { Box, Frame, Group, Line, Mid, Msg, Tip } from "../../kit";

/**
 * «Standard ACL» (Book 791381, PDF 224) — a Standard ACL (numbers 1–99) asks ONE question, «من المصدر؟», and then
 * permits (✓, solid) or denies (✕, dashed). Motion: the packet travels once from the source to the list and stops
 * there to be checked (one-shot). Still frame: the packet at the list. None of the criteria of the Extended list
 * appears here.
 */
/** One outcome: the arrow leaves the list (x1, y1) and its tip touches the outcome's box. */
const outcome = (key: string, y1: number, y: number, tone: string, label: string, dash?: string) => {
  const x1 = 238, a = Math.atan2(y - y1, 289 - x1);
  return (
    <g data-decision={key}>
      <line x1={x1} y1={y1} x2={289 - 8 * Math.cos(a)} y2={y - 8 * Math.sin(a)} strokeDasharray={dash} style={{ stroke: `var(--eb-${tone}-tx)`, strokeWidth: 2.5 }} />
      <Tip x={289} y={y} deg={a * 180 / Math.PI} tone={`var(--eb-${tone}-tx)`} />
      <Box x={290} y={y - 15} w={66} h={30} r={6} style={{ fill: `var(--eb-${tone}-bg)`, stroke: `var(--eb-${tone}-tx)`, strokeWidth: 1.5 }} />
      <Mid x={323} y={y} style={{ fill: `var(--eb-${tone}-tx)` }}>{label}</Mid>
    </g>
  );
};
export default function StandardAclSource({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 166">
      <g data-node="source">
        <Box c="node is-target" x={4} y={74} w={100} h={52} r={7} />
        <Mid x={54} y={90} s={14}>المصدر</Mid>
        <Mid c="token" x={54} y={110}>192.168.1.0</Mid>
      </g>
      <Line x1={104} y1={100} x2={158} y2={100} />
      <Tip x={168} y={100} />
      <Box c="router" x={170} y={70} w={68} h={60} />
      <Mid c="node-label is-inverse" x={204} y={90} s={17}>ACL</Mid>
      <Mid c="token is-inverse" x={204} y={112} s={14}>1–99</Mid>
      <Mid x={204} y={54}>Standard</Mid>
      <g data-reads="source">
        <Mid x={180} y={16} s={14}>‏سؤال واحد: ما عنوان IP المصدر؟</Mid>
      </g>
      {outcome("permit", 88, 58, "success", "✓ Permit")}
      {outcome("deny", 112, 142, "danger", "✕ Deny", "6 4")}
      {!reducedMotion ? (
        <Group c="packet"><Msg w={14} />
          <animateMotion id="stdIn" begin="0s" dur="1.6s" fill="freeze" calcMode="linear" keyPoints="0;0;1" keyTimes="0;0.25;1" path="M 112 100 L 148 100" /></Group>
      ) : <Box c="packet-static" x={141} y={93} w={14} h={14} r={3} />}
    </Frame>
  );
}
