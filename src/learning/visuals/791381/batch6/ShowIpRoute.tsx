import type { LearningVisualProps } from "../../types";
import { Base, Box, Cell, Frame, Wire, Start, Title, Txt } from "../../kit";

/**
 * «show ip route» (Book 791381, PDF 222) — how to READ the page's own line `R 192.168.2.0/24 [120/1] via 192.168.1.1`, field by
 * field: the code (source), the destination network, [AD/Metric], and the next hop. Then the four codes of the page and its two
 * other lines. Static diagram; nothing beyond the book's sample output.
 */
const FIELDS = [
  { id: "code", x: 8, w: 32, t: "R", a: "الرمز", b: "RIP" },
  { id: "network", x: 44, w: 120, t: "192.168.2.0/24", a: "الشبكة الهدف", b: "" },
  { id: "admetric", x: 168, w: 74, t: "[120/1]", a: "AD = 120", b: "Metric = 1" },
  { id: "nexthop", x: 246, w: 126, t: "via 192.168.1.1", a: "القفزة التالية:", b: "الراوتر المجاور" },
];
const CODES: [string, string][] = [["C", "directly connected"], ["R", "RIP"], ["O", "OSPF"], ["D", "EIGRP"]];
export default function ShowIpRoute(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 250">
      <Title>‏قراءة سطر من جدول التوجيه</Title>
      {FIELDS.map(f => (
        <g key={f.id} data-field={f.id}>
          <Cell c="node is-target" x={f.x} y={34} w={f.w} h={32} r={5} t="token" s={13}>{f.t}</Cell>
          <Wire x1={f.x + f.w / 2} y1={66} x2={f.x + f.w / 2} y2={78} />
          <Base x={f.x + f.w / 2} y={92} s={12.5}>{f.a}</Base>
          <Base x={f.x + f.w / 2} y={109} s={12.5}>{f.b}</Base>
        </g>
      ))}
      <Txt x={370} y={136} textAnchor="end">الرمز يدلّ على مصدر المسار:</Txt>
      {CODES.map(([c, src], i) => {
        const x = [8, 172, 232, 302][i], w = [160, 56, 66, 70][i];
        return (
          <g key={c}>
            <Cell c="seg is-v6" x={x} y={146} w={w} h={26} r={5} s={12}>{c} = {src}</Cell>
          </g>
        );
      })}
      <Box c="node" x={8} y={184} w={364} h={56} r={6} />
      <Start c="token" x={18} y={203} s={12.3}>C 192.168.1.0/24 is directly connected, G0/0</Start>
      <Start c="token" x={18} y={223} s={12.3}>O 10.0.0.0/24 [110/2] via 192.168.1.1</Start>
    </Frame>
  );
}
