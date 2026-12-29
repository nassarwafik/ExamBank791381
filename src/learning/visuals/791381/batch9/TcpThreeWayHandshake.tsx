import type { LearningVisualProps } from "../../types";
import { Box, Cell, Frame, Group, Line, Mid, Msg, Show, Tip } from "../../kit";

/**
 * «مصافحة TCP الثلاثية» (Book 791381, PDF 260) — SYN from the client, SYN-ACK from the server, ACK from the client,
 * then the data. Every message is an arrow from its sender to its receiver, with the page's concept under it (no
 * invented sequence values). Motion: one packet per step, each after the previous one, in the arrow's direction
 * (one-shot). Still frame: all three arrows.
 */
const CLIENT = 42, SERVER = 318;
const STEPS: [string, number, boolean, string][] = [
  ["SYN", 68, true, "طلب اتصال + رقم تسلسل"],
  ["SYN-ACK", 118, false, "‏موافقة + رقم تسلسل + تأكيد SYN"],
  ["ACK", 168, true, "تأكيد الرد"],
];
export default function TcpThreeWayHandshake({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 232">
      <Line c="divider" x1={CLIENT} y1={34} x2={CLIENT} y2={198} style={{ stroke: "var(--eb-muted)" }} />
      <Line c="divider" x1={SERVER} y1={34} x2={SERVER} y2={198} style={{ stroke: "var(--eb-muted)" }} />
      <Box c="node is-target" x={4} y={4} w={76} h={32} r={7} />
      <Mid x={CLIENT} y={20} s={14}>العميل</Mid>
      <Box c="server" x={280} y={4} w={76} h={32} r={7} />
      <Mid c="node-label is-inverse" x={SERVER} y={20} s={14}>الخادم</Mid>

      {STEPS.map(([label, y, out, concept], i) => (
        <g key={label} data-step={label}>
          <Mid c="token" x={180} y={y - 15} s={14}>{`${i + 1} · ${label}`}</Mid>
          <Line x1={out ? CLIENT + 4 : CLIENT + 14} y1={y} x2={out ? SERVER - 14 : SERVER - 4} y2={y} />
          <Tip x={out ? SERVER - 3 : CLIENT + 3} y={y} deg={out ? 0 : 180} />
          <Mid c="caption-svg" x={180} y={y + 16}>{concept}</Mid>
        </g>
      ))}

      {/* one message per step, hidden until its turn; one-shot (freeze) */}
      {!reducedMotion && STEPS.map(([label, y, out], i) => {
        const begin = i === 0 ? "0.3s" : `hs${i - 1}.end`, ends = out ? [CLIENT, SERVER] : [SERVER, CLIENT];
        return (
          <Group key={label} c="packet" opacity="0">
            <Msg w={14} h={10} />
            <Show begin={begin} fill="freeze" />
            <animateMotion id={`hs${i}`} begin={begin} dur="1.1s" fill="freeze" path={`M ${ends[0]} ${y} L ${ends[1]} ${y}`} />
          </Group>
        );
      })}
      <Cell x={4} y={200} w={352} h={28} r={7} style={{ fill: "var(--eb-success-bg)", stroke: "var(--eb-success-tx)" }}>الاتصال جاهز، ويبدأ تبادل البيانات</Cell>
    </Frame>
  );
}
