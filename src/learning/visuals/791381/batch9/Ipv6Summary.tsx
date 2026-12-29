import type { LearningVisualProps } from "../../types";
import { Box, Cell, End, Frame, Mid, Start } from "../../kit";

/**
 * «العنوان IPv6 — البنية والتصغير» (Book 791381, PDF 244) — the page's three parts: the structure (128 bit = 8
 * groups, a /64 network half on the left and a device half on the right), the exact compression example in its three
 * steps, and the special addresses (no Broadcast in IPv6). Static. Exactly the information of PDF 244, no example of
 * PDF 167.
 */
const COMPRESS: [string, string][] = [
  ["العنوان الكامل", "2001:0DB8:0000:0000:0000:0000:0000:0001"],
  ["خطوة 1: نحذف الأصفار البادئة", "2001:DB8:0:0:0:0:0:1"],
  ["‏خطوة 2: نكتب :: مرة واحدة فقط", "2001:DB8::1"],
];
const SPECIAL: [string, string][] = [["::1", "Loopback"], ["::", "لا عنوان"], ["FE80::/10", "Link-Local"], ["FF00::/8", "Multicast"]];
const head = (y: number, label: string) => <End x={352} y={y}>{label}</End>;
export default function Ipv6Summary(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 336">
      {head(10, "أ · البنية: \u200E128 bit = 8 مجموعات (Hextet)")}
      <g data-struct="groups">
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i}>
            <Cell c={"seg " + (i < 4 ? "is-v4" : "is-v6")} x={4 + i * 43 + (i > 3 ? 8 : 0)} y={24} w={41} h={24} r={4} s={11}>16 bit</Cell>
          </g>
        ))}
        <line x1={179} y1={20} x2={179} y2={66} strokeDasharray="4 3" style={{ stroke: "var(--eb-primary)", strokeWidth: 2 }} />
        <Mid x={89} y={62}>{"جزء الشبكة: \u200E64 bit (/64)\u200E"}</Mid>
        <Mid x={269} y={62}>{"جزء الجهاز: \u200E64 bit"}</Mid>
      </g>

      {head(88, "ب · التصغير خطوة بخطوة")}
      {COMPRESS.map(([k, v], i) => (
        <g key={v} data-compress={v}>
          <Box c="seg" x={4} y={100 + i * 46} w={352} h={40} r={6} />
          <End c="caption-svg" x={346} y={111 + i * 46}>{k}</End>
          <Start c="token" x={14} y={128 + i * 46} s={13.5}>{v}</Start>
        </g>
      ))}

      {head(252, "‏ج · عناوين خاصة (لا Broadcast في IPv6)")}
      {SPECIAL.map(([k, v], i) => {
        const x = 4 + (i % 2) * 178, y = 266 + Math.floor(i / 2) * 34;
        return (
          <g key={k} data-special={k}>
            <Box c="seg is-v6" x={x} y={y} w={174} h={29} r={6} />
            <Start c="token" x={x + 10} y={y + 15} s={13}>{k}</Start>
            <End x={x + 164} y={y + 15} s={12}>{v}</End>
          </g>
        );
      })}
    </Frame>
  );
}
