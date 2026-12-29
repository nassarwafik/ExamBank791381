import type { LearningVisualProps } from "../../types";
import { Base, Box, End, Frame, Group, Mid, Msg, Show, Start, Stroke } from "../../kit";

/**
 * «طبقات OSI السبع» (Book 791381, PDF 78; PDF 237) — the seven-layer stack, TOP = 7 Application, BOTTOM = 1 Physical (never
 * reversed). Sending goes down from 7 to 1 (right lane), receiving goes up from 1 to 7 (left lane); each lane has its own
 * arrow, so the still frame says it too. Motion is causal: the receive marker climbs ONLY AFTER the send marker is down, then
 * it repeats. No TCP/IP mapping here (that is 791381/m13/osi-vs-tcpip).
 */
const LAYERS = [
  { n: 7, name: "التطبيق Application", ab: "App" },
  { n: 6, name: "العرض Presentation", ab: "Pres" },
  { n: 5, name: "الجلسة Session", ab: "Sess" },
  { n: 4, name: "النقل Transport", ab: "TCP/UDP" },
  { n: 3, name: "الشبكة Network", ab: "IP" },
  { n: 2, name: "ربط البيانات Data Link", ab: "MAC" },
  { n: 1, name: "الفيزيائية Physical", ab: "Cable" },
];
const rowY = (i: number) => 46 + i * 33;
const cy = (i: number) => rowY(i) + 14;
const TOP = cy(0), BOTTOM = cy(6);
const SEND = "var(--eb-primary-strong)", RECV = "var(--eb-success-tx)";
export default function OsiSevenLayers({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 282">
      <Base x={345} y={17} style={{ fill: SEND }}>إرسال</Base>
      <Base x={345} y={34} s={12}>من 7 إلى 1</Base>
      <Base x={35} y={17} style={{ fill: RECV }}>استقبال</Base>
      <Base x={35} y={34} s={12}>من 1 إلى 7</Base>
      <path d={`M 345 ${TOP - 10} V ${BOTTOM} m -7 0 h 14 l -7 12 z`} style={{ fill: SEND, stroke: SEND, strokeWidth: 2 }} />
      <Stroke d={`M 35 ${BOTTOM + 10} V ${TOP}`} strokeDasharray="6 4" style={{ stroke: RECV, strokeWidth: 2 }} />
      <path d={`M 28 ${TOP} h 14 l -7 -12 z`} style={{ fill: RECV }} />
      {LAYERS.map((l, i) => {
        const y = rowY(i);
        return (
          <g key={l.n} data-layer={l.n}>
            <Box c={"seg " + (i === 0 || i === 6 ? "is-v4" : "")} x={58} y={y} w={264} h={28} r={6} />
            <circle className="eb-visual-hub" cx={306} cy={y + 14} r={11} />
            <Mid c="node-label is-inverse" x={306} y={y + 14}>{l.n}</Mid>
            <End x={288} y={y + 14}>‏{l.name}</End>
            <Start c="token" x={68} y={y + 14}>{l.ab}</Start>
          </g>
        );
      })}
      {/* causal motion: send DOWN 7→1 (right lane), then receive UP 1→7 (left lane); each marker rests where it arrived */}
      {!reducedMotion && (
        <>
          <Group c="packet"><Msg w={14} />
            <animateMotion id="osiSend" begin="0s;osiRecv.end" dur="2.1s" fill="freeze" path={`M 345 ${TOP} L 345 ${BOTTOM}`} /></Group>
          <g opacity="0"><circle r={7} style={{ fill: RECV }} />
            <Show begin="osiSend.end" fill="freeze" />
            <animateMotion id="osiRecv" begin="osiSend.end" dur="2.1s" fill="freeze" path={`M 35 ${BOTTOM} L 35 ${TOP}`} /></g>
        </>
      )}
    </Frame>
  );
}
