import type { LearningVisualProps } from "../../types";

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
export default function WellKnownPorts({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 214"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏لكل خدمة رقم منفذ (Port)</text>
      {PORTS.map((it, i) => {
        const x = 7 + (i % 3) * 124, y = 32 + Math.floor(i / 3) * 60;
        const cellX = x + CW - 6 - NUM_W, cellY = y + 5;
        return (
          <g key={it.s} data-port={it.p}>
            <rect className="eb-visual-seg is-v4" x={x} y={y} width={CW} height={CH} rx="6" />
            <text className="eb-visual-node-label" x={x + 10} y={y + 17} dominantBaseline="central" style={{ fontSize: 14 }}>{it.s}</text>
            <rect className="eb-visual-octet" data-portcell={it.p} x={cellX} y={cellY} width={NUM_W} height={NUM_H} rx="5" />
            <text className="eb-visual-token is-octet" data-portnum={it.p} x={cellX + NUM_W / 2} y={cellY + NUM_H / 2} textAnchor="middle" dominantBaseline="central">{it.p}</text>
            <text className="eb-visual-caption-svg" x={x + CW / 2} y={y + 42} textAnchor="middle" dominantBaseline="central">{it.u}</text>
          </g>
        );
      })}
    </svg>
  );
}
