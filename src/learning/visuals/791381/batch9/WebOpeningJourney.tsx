import type { LearningVisualProps } from "../../types";
import { Box, End, Fade, Frame, Line, Mid, Start, Tip } from "../../kit";

/**
 * «سيناريو تكاملي: فتح موقع» (Book 791381, PDF 261) — the four stages in the printed order, from top to bottom with
 * arrows: DNS, ARP, TCP Handshake, HTTP/HTTPS; each one with the question it answers. Motion: each stage appears
 * after the previous one (one-shot, freeze). Still frame: the whole journey.
 */
const STAGES: [string, string, string][] = [
  ["DNS", "UDP 53", "‏ما عنوان IP للموقع؟"],
  ["ARP", "Broadcast", "‏ما عنوان MAC للبوابة؟"],
  ["TCP Handshake", "SYN · SYN-ACK · ACK", "هل الخادم مستعدّ؟"],
  ["HTTP/HTTPS", "GET · 80/443", "أعطني الصفحة"],
];
export default function WebOpeningJourney({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 240">
      {STAGES.map(([title, note, ask], i) => {
        const y = 4 + i * 62;
        return (
          <g key={title} data-stage={title} opacity={reducedMotion ? 1 : 0}>
            {!reducedMotion && <Fade id={`j${i}`} from="0" to="1" dur="0.6s" begin={i === 0 ? "0.3s" : `j${i - 1}.end`} fill="freeze" />}
            {i > 0 && <Line x1={180} y1={y - 16} x2={180} y2={y - 9} />}
            {i > 0 && <Tip x={180} y={y - 1} deg={90} />}
            <Box c={"seg " + (i % 2 ? "is-v6" : "is-v4")} x={4} y={y} w={352} h={46} />
            <circle className="eb-visual-router" cx={27} cy={y + 23} r={14} />
            <Mid c="node-label is-inverse" x={27} y={y + 23} s={15}>{i + 1}</Mid>
            <Start x={50} y={y + 15} s={14}>{title}</Start>
            <Start c="caption-svg" x={50} y={y + 33}>{note}</Start>
            <End x={346} y={y + 23}>{ask}</End>
          </g>
        );
      })}
    </Frame>
  );
}
