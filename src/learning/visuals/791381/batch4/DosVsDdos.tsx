import type { LearningVisualProps } from "../../types";
import { Arrow, Base, Box, Cell, Frame, Group, Line, Msg } from "../../kit";

/**
 * «DoS / DDoS» (Book 791381, PDF 109) — DoS floods a server with many requests from ONE source; DDoS floods the same
 * server with many requests from MANY devices at once. The MOTION makes the distinction visible without relying on
 * labels: the DoS panel streams packets from a single source, the DDoS panel streams from several independent sources
 * simultaneously toward one server. Reduced motion ⇒ still packets. This does not teach any attack implementation.
 */
const Y = 100;
export default function DosVsDdos({ reducedMotion, ...svg }: LearningVisualProps) {
  // one panel: `ys` are the sources; `per` requests stream from each of them
  const panel = (ox: number, name: string, ys: number[], per: number, a: string, b: string) => {
    const x1 = ox + 28, x2 = ox + 122, end = (y: number) => Y + (y - Y) * 0.25;
    return (
      <g>
        <Base c="row-label" x={ox + 90} y={18} s={18}>{name}</Base>
        {ys.map(y => <Arrow key={y} x1={x1} y1={y} x2={x2} y2={end(y)} size={9} />)}
        {ys.map((y, i) => Array.from({ length: per }, (_, k) => {
          const sx = x1 + 28 + (x2 - x1 - 34) * (k + 1) / (per + 1), sy = y + (end(y) - y) * ((sx - x1) / (x2 - x1));
          return reducedMotion
            ? <Box key={y + "-" + k} c="packet-static" x={sx - 5} y={sy - 5} w={10} h={10} r={2} />
            : (
              <Group key={y + "-" + k} c="packet"><Msg w={10} h={10} r={2} />
                <animateMotion begin={`${-(k * (1.8 / per) + i * 0.25)}s`} dur="1.8s" repeatCount="indefinite" path={`M ${x1} ${y} L ${x2 + 12} ${end(y)}`} />
              </Group>
            );
        }))}
        {ys.map(y => (
          <g key={"s" + y} data-src="1">
            <Cell c="node" x={ox} y={y - 17} w={56} h={34} r={7} s={15}>جهاز</Cell>
          </g>
        ))}
        <Cell c="node is-target" x={ox + 124} y={Y - 34} w={56} h={68} s={15}>خادم</Cell>
        <Base c="caption-svg" x={ox + 90} y={194} s={14}>{a}</Base>
        <Base c="caption-svg" x={ox + 90} y={214} s={14}>{b}</Base>
      </g>
    );
  };
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 222">
      {panel(4, "DoS", [Y], 3, "مصدر واحد يُغرق الخادم", "بطلبات كثيرة")}
      <Line c="divider" x1={190} y1={8} x2={190} y2={214} />
      {panel(196, "DDoS", [48, Y, 152], 2, "أجهزة كثيرة تُغرقه معًا", "في الوقت نفسه")}
    </Frame>
  );
}
