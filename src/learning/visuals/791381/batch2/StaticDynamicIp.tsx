import type { LearningVisualProps } from "../../types";
import { Base, Box, Frame, Group, Line, Link, Mid, Msg, Show, Txt } from "../../kit";

/**
 * «Static IP و Dynamic IP» (Book 791381, PDF 33) — a static address is set by hand and stays fixed; a dynamic address is
 * handed out by a DHCP server and changes from time to time. Dynamic side (right, read first): the device asks, the server
 * answers with an address, and two example addresses show that it may change. Static side: a pinned device whose address
 * is the same both times. Motion: the request, then the answer. Reduced motion ⇒ the arrows alone.
 */
export default function StaticDynamicIp({ reducedMotion, ...svg }: LearningVisualProps) {
  const times = (cx: number, a: string, b: string) => [["اليوم", a], ["لاحقًا", b]].map(([when, ip], i) => (
    <g key={when}>
      <Txt c="token" x={cx - 78} y={158 + i * 24} textAnchor="start" s={14}>{ip}</Txt>
      <Txt c="caption-svg" x={cx + 78} y={158 + i * 24} textAnchor="end" s={13}>{when}</Txt>
    </g>
  ));
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 216">
      <Line c="divider" x1={188} y1={8} x2={188} y2={208} />
      {/* Static side: one device, its address pinned by hand */}
      <Base c="row-label" x={92} y={22} s={16}>Static</Base>
      <Base c="caption-svg" x={92} y={42} s={13}>ثابت، نضبطه يدويًا</Base>
      <Box c="node" x={50} y={78} w={84} h={48} />
      <Mid x={92} y={103} s={15}>طابعة</Mid>
      <path className={"eb-visual-pin" + (reducedMotion ? "" : " eb-visual-pin-anim")} d="M 92 80 l -7 -14 a 8 8 0 1 1 14 0 Z" />
      {times(92, "10.0.0.5", "10.0.0.5")}
      {/* Dynamic side: the DHCP server answers the device */}
      <Base c="row-label" x={286} y={22} s={16}>Dynamic</Base>
      <Base c="caption-svg" x={286} y={42} s={13}>متغيّر، يوزّعه DHCP</Base>
      <Link d="M 256 92 H 310 m -8 -5 l 8 5 l -8 5" />
      <Link d="M 312 114 H 258 m 8 -5 l -8 5 l 8 5" />
      <Base c="caption-svg" x={284} y={82}>طلب</Base>
      <Base c="caption-svg" x={284} y={132}>عنوان</Base>
      {!reducedMotion && (<>
        <circle className="eb-visual-dot" r={6} opacity="0"><Show begin="0s;sdRes.end" dur="1.3s" /><animateMotion id="sdReq" begin="0s;sdRes.end" dur="1.3s" path="M 256 92 L 316 92" /></circle>
        <Group c="dot is-response" opacity="0">
          <Show begin="sdReq.end" dur="1.3s" />
          <Msg w={12} h={12} r={2} /><animateMotion id="sdRes" begin="sdReq.end" dur="1.3s" path="M 312 114 L 250 114" />
        </Group>
      </>)}
      <Box c="node" x={196} y={78} w={60} h={48} />
      <Mid x={226} y={103} s={15}>جهاز</Mid>
      <Box c="server" x={314} y={78} w={60} h={48} />
      <Mid c="node-label is-inverse" x={344} y={103} s={15}>DHCP</Mid>
      {times(286, "10.0.0.23", "10.0.0.41")}
      <Base c="caption-svg" x={92} y={206} s={13}>العنوان نفسه</Base>
      <Base c="caption-svg" x={286} y={206} s={13}>قد يتغيّر</Base>
    </Frame>
  );
}
