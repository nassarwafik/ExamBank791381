import type { LearningVisualProps } from "../../types";
import { Cell, Frame, Wire, Mid, Tip } from "../../kit";

/**
 * «EIGRP» (Book 791381, PDF 218) — the concept page only: an advanced Distance Vector protocol from Cisco that
 * chooses the path by a metric of Bandwidth + Delay and adapts quickly to a change. Static: the metric feeding the
 * choice, then a change and the quick new path. No neighbours, no example of PDF 219 and no command of PDF 220–221.
 */
const card = (x: number, y: number, w: number, label: string, cls: string, inverse = false) => (
  <g>
    <rect className={cls} x={x} y={y} width={w} height={32} rx={6} />
    <Mid c={"node-label" + (inverse ? " is-inverse" : "")} x={x + w / 2} y={y + 16}>{label}</Mid>
  </g>
);
export default function EigrpMetricAdaptation(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 226">
      <Mid x={180} y={12} s={16}>EIGRP</Mid>
      <Mid c="caption-svg" x={180} y={31}>Enhanced Interior Gateway Routing Protocol</Mid>
      <g data-badge="distance-vector">
        <Cell c="router" x={58} y={43} w={136} h={24} r={12} t="node-label is-inverse">Distance Vector</Cell>
      </g>
      <g data-badge="cisco">
        <Cell c="router" x={204} y={43} w={98} h={24} r={12} t="node-label is-inverse">‏من Cisco</Cell>
      </g>

      <g data-metric="1">
        <Mid x={180} y={88}>‏المقياس (Metric) = Bandwidth + Delay</Mid>
        {card(4, 102, 92, "Bandwidth", "eb-visual-seg is-v6")}
        <Mid x={106} y={118} s={17}>+</Mid>
        {card(116, 102, 66, "Delay", "eb-visual-seg is-v6")}
        <Wire x1={182} y1={118} x2={212} y2={118} />
        <Tip x={222} y={118} />
        {card(224, 102, 132, "اختيار المسار", "eb-visual-router", true)}
      </g>

      <Wire c="divider" x1={4} y1={150} x2={356} y2={150} />
      <g data-adapt="1">
        {card(4, 164, 132, "تغيّر في الشبكة", "eb-visual-seg is-v4")}
        <Wire x1={136} y1={180} x2={212} y2={180} />
        <Tip x={222} y={180} />
        <Mid x={176} y={169}>سريع</Mid>
        {card(224, 164, 132, "اختيار مسار جديد", "eb-visual-router", true)}
        <Mid c="caption-svg" x={180} y={214}>سريع في التكيّف مع التغييرات</Mid>
      </g>
    </Frame>
  );
}
