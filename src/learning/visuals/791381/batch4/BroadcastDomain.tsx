import type { LearningVisualProps } from "../../types";
import { Arrow, Box, Cell, Frame, Group, Mid, Msg, Show, Txt } from "../../kit";

/**
 * «Broadcast Domain» (Book 791381, PDF 100) — a broadcast sent inside a switch domain reaches ALL devices in that
 * same broadcast domain. Motion TEACHES the fan-out and is causal: the broadcast first travels from the source up to
 * the switch, and ONLY THEN fans out to every device at once (each device is reached). Reduced motion ⇒ a still frame
 * with a copy on each of the four arrows. (Router splitting is NOT shown — that is the PDF-101 interactive.)
 */
const SW = { x: 190, y: 136 };
const SRC = { x: 190, y: 212 };
const TARGETS = [{ x: 55, y: 60 }, { x: 145, y: 60 }, { x: 235, y: 60 }, { x: 325, y: 60 }];
export default function BroadcastDomain({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 250">
      <Box c="zone" x={4} y={4} w={372} h={242} r={16} />
      <Txt c="zone-label" x={362} y={26} textAnchor="end" s={16}>مجال بث واحد</Txt>
      {TARGETS.map((t, i) => <Arrow key={i} x1={SW.x} y1={SW.y} x2={t.x + (SW.x - t.x) * 0.32} y2={t.y + 24} />)}
      <Arrow x1={SRC.x} y1={SRC.y} x2={SW.x} y2={SW.y + 24} />
      {/* causal motion: source → switch first, then fan-out to ALL devices; a copy is shown only while it travels */}
      {!reducedMotion ? (
        <>
          <Group c="packet" opacity="0"><Show begin="0s;bcFan0.end" dur="1s" /><Msg w={16} /><animateMotion id="bcUp" begin="0s;bcFan0.end" dur="1s" path={`M ${SRC.x} ${SRC.y} L ${SW.x} ${SW.y}`} /></Group>
          {TARGETS.map((t, i) => (
            <Group key={i} data-recv="1" c="packet" opacity="0">
              <Show begin="bcUp.end" dur="1.4s" />
              <Msg w={16} />
              <animateMotion id={i === 0 ? "bcFan0" : undefined} begin="bcUp.end" dur="1.4s" path={`M ${SW.x} ${SW.y} L ${t.x} ${t.y}`} />
            </Group>
          ))}
        </>
      ) : (
        TARGETS.map((t, i) => <Box key={i} data-recv="1" c="packet-static" x={SW.x + (t.x - SW.x) * 0.45 - 8} y={SW.y + (t.y - SW.y) * 0.45 - 7} w={16} h={14} r={3} />)
      )}
      {TARGETS.map((t, i) => (
        <g key={"t" + i}>
          <Box c="node is-target" x={t.x - 40} y={t.y - 22} w={80} h={44} r={7} />
          <Mid x={t.x} y={t.y - 9} s={15}>{`PC${i + 2}`}</Mid>
          <Mid c="caption-svg" x={t.x} y={t.y + 10} s={13}>يستقبل</Mid>
        </g>
      ))}
      <Cell c="switch-box" x={SW.x - 40} y={SW.y - 21} w={80} h={42} r={7} t="node-label is-inverse" s={17}>Switch</Cell>
      <Box c="node" x={SRC.x - 40} y={SRC.y - 24} w={80} h={48} r={7} />
      <Mid x={SRC.x} y={SRC.y - 9} s={15}>PC1</Mid>
      <Mid c="caption-svg" x={SRC.x} y={SRC.y + 11} s={13}>المرسِل</Mid>
    </Frame>
  );
}
