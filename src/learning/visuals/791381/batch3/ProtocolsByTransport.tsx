import type { LearningVisualProps } from "../../types";
import { Box, End, Frame, Mid, Txt } from "../../kit";

/**
 * «البروتوكولات ونوع النقل» (Book 791381, PDF 92) — the rule: TCP for reliability (web, mail, files), UDP for speed (DNS,
 * DHCP). Two columns sort the page's table; DNS keeps the table's own qualifier «غالبًا». The pair of the page's solved
 * example (FTP on TCP, DHCP on UDP) is marked «مثال». Motion: the border of that pair swells. Reduced motion ⇒ still.
 */
const TCP: [string, string][] = [["HTTP / HTTPS", ""], ["SMTP / POP / IMAP", ""], ["FTP", "مثال"], ["SSH / Telnet", ""]];
const UDP: [string, string][] = [["DNS", "غالبًا"], ["DHCP", "مثال"], ["TFTP", ""]];
export default function ProtocolsByTransport({ reducedMotion, ...svg }: LearningVisualProps) {
  const col = (ox: number, head: string, sub: string, list: [string, string][], cls: string) => (
    <g>
      <Box c={"seg " + cls} x={ox} y={6} w={180} h={54} style={{ strokeWidth: 2.5 }} />
      <Mid c="row-label" x={ox + 90} y={23} s={18}>{head}</Mid>
      <Mid c="caption-svg" x={ox + 90} y={46} s={14}>{sub}</Mid>
      {list.map(([p, tag], i) => {
        const y = 70 + i * 42, eg = tag === "مثال";
        return (
          <g key={p}>
            <Box c={"node" + (eg ? " is-target" : "")} x={ox} y={y} w={180} h={36} r={6}>
              {eg && !reducedMotion && <animate attributeName="stroke-width" dur="2.6s" repeatCount="indefinite" values="2;5;2" />}
            </Box>
            <Txt c="token" x={tag ? ox + 14 : ox + 90} y={y + 18} textAnchor={tag ? "start" : "middle"} dominantBaseline="central" s={15}>{p}</Txt>
            {tag && <End c="caption-svg" x={ox + 166} y={y + 18} s={14}>{tag}</End>}
          </g>
        );
      })}
    </g>
  );
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 240">
      {col(4, "TCP", "موثوق: يصل كاملًا", TCP, "is-v4")}
      {col(196, "UDP", "سريع: رسائل قصيرة", UDP, "is-v6")}
    </Frame>
  );
}
