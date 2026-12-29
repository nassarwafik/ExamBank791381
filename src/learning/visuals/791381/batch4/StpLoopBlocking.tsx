import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Group, Wire, Msg, Stroke } from "../../kit";

/**
 * «بروتوكول STP» (Book 791381, PDF 102) — three switches (SW1·SW2·SW3) wired with redundant links would form a LOOP;
 * STP disables one redundant link for the time being — in the book's own drawing the link between SW2 and SW3 — so one way
 * only is left and the endless circulation stops. Motion TEACHES it: a packet from SW2 to SW3 goes over SW1 and never
 * crosses the disabled link, which is drawn broken with a clear ✗ and its name. Reduced motion ⇒ a still packet on the
 * active way. (No root-election / BPDU detail — not on this page.)
 */
const SW1 = { x: 190, y: 42 };
const SW2 = { x: 66, y: 156 };
const SW3 = { x: 314, y: 156 };
export default function StpLoopBlocking({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 222">
      {/* the active links */}
      {[SW2, SW3].map(p => <Wire key={p.x} x1={SW1.x} y1={SW1.y} x2={p.x} y2={p.y} style={{ strokeWidth: 3.5 }} />)}
      <Base c="caption-svg" x={190} y={112} s={14}>الطريق الفعّال</Base>
      {/* the redundant link STP disables */}
      <Wire data-blocked="1" c="divider" x1={SW2.x} y1={SW2.y} x2={SW3.x} y2={SW3.y} style={{ stroke: "var(--eb-danger)", strokeWidth: 3 }} />
      <g data-blockmark="1">
        <circle className="eb-visual-pin" cx={190} cy={SW2.y} r={15} />
        <Stroke d={`M 184 ${SW2.y - 6} l 12 12 M 196 ${SW2.y - 6} l -12 12`} style={{ stroke: "var(--eb-surface)", strokeWidth: 3.5 }} />
      </g>
      <Base x={190} y={196} s={15} f="danger-tx">رابط معطّل مؤقّتًا</Base>
      <Base c="caption-svg" x={190} y={216} s={14}>منفذ محظور، والكابل في مكانه</Base>
      {/* packet travels ONLY the active way, never the disabled link */}
      {!reducedMotion ? (
        <Group c="packet">
          <Msg h={16} />
          <animateMotion dur="4s" repeatCount="indefinite" keyPoints="0;0.5;1" keyTimes="0;0.5;1" calcMode="linear"
            path={`M ${SW2.x} ${SW2.y} L ${SW1.x} ${SW1.y} L ${SW3.x} ${SW3.y}`} />
        </Group>
      ) : (
        <Box c="packet-static" x={(SW1.x + SW2.x) / 2 - 9} y={(SW1.y + SW2.y) / 2 - 8} w={18} h={16} r={3} />
      )}
      {[SW1, SW2, SW3].map((p, i) => (
        <g key={i}>
          <Cell c="switch-box" x={p.x - 42} y={p.y - 24} w={84} h={48} t="node-label is-inverse" s={18}>{`SW${i + 1}`}</Cell>
        </g>
      ))}
    </Frame>
  );
}
