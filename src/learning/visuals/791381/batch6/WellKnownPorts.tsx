import type { LearningVisualProps } from "../../types";
import { Box, Frame, Mid, Start, Title } from "../../kit";

/**
 * «Ports — المنافذ المهمة» (Book 791381, PDF 168; reused on PDF 238) — the page's nine services with their numbers and use: each card
 * holds its service name on the left, its number CENTRED in its own cell on the right, and the use below, so a name can never be
 * read with a neighbour's number. FTP is 21 as this page prints it. Static diagram.
 */
const PORTS = [
  { s: "HTTP", p: 80, u: "تصفّح" }, { s: "HTTPS", p: 443, u: "تصفّح آمن" }, { s: "DNS", p: 53, u: "اسم الموقع إلى IP" },
  { s: "SSH", p: 22, u: "اتصال آمن" }, { s: "Telnet", p: 23, u: "اتصال غير آمن" }, { s: "FTP", p: 21, u: "نقل ملفات" },
  { s: "SMTP", p: 25, u: "إرسال بريد" }, { s: "POP3", p: 110, u: "استقبال بريد" }, { s: "IMAP", p: 143, u: "استقبال بريد" },
];
const CW = 118, CH = 54, NUM_W = 44, NUM_H = 24;
export default function WellKnownPorts(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 214">
      <Title>‏لكل خدمة رقم منفذ (Port)</Title>
      {PORTS.map((it, i) => {
        const x = 7 + (i % 3) * 124, y = 32 + Math.floor(i / 3) * 60;
        const cellX = x + CW - 6 - NUM_W, cellY = y + 5;
        return (
          <g key={it.s} data-port={it.p}>
            <Box c="seg is-v4" x={x} y={y} w={CW} h={CH} r={6} />
            <Start x={x + 10} y={y + 17} s={14}>{it.s}</Start>
            <Box c="octet" data-portcell={it.p} x={cellX} y={cellY} w={NUM_W} h={NUM_H} r={5} />
            <Mid c="token is-octet" data-portnum={it.p} x={cellX + NUM_W / 2} y={cellY + NUM_H / 2}>{it.p}</Mid>
            <Mid c="caption-svg" x={x + CW / 2} y={y + 42}>{it.u}</Mid>
          </g>
        );
      })}
    </Frame>
  );
}
