import type { LearningVisualProps } from "../../types";

/**
 * «البروتوكولات ونوع النقل» (Book 791381, PDF 92) — the rule: TCP for reliability (web, mail, files), UDP for speed (DNS,
 * DHCP). Two columns sort the page's table; DNS keeps the table's own qualifier «غالبًا». The pair of the page's solved
 * example (FTP on TCP, DHCP on UDP) is marked «مثال». Motion: the border of that pair swells. Reduced motion ⇒ still.
 */
const TCP: [string, string][] = [["HTTP / HTTPS", ""], ["SMTP / POP / IMAP", ""], ["FTP", "مثال"], ["SSH / Telnet", ""]];
const UDP: [string, string][] = [["DNS", "غالبًا"], ["DHCP", "مثال"], ["TFTP", ""]];
export default function ProtocolsByTransport({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const col = (ox: number, head: string, sub: string, list: [string, string][], cls: string) => (
    <g>
      <rect className={"eb-visual-seg " + cls} x={ox} y="6" width="180" height="54" rx="8" style={{ strokeWidth: 2.5 }} />
      <text className="eb-visual-row-label" x={ox + 90} y="23" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 18 }}>{head}</text>
      <text className="eb-visual-caption-svg" x={ox + 90} y="46" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{sub}</text>
      {list.map(([p, tag], i) => {
        const y = 70 + i * 42, eg = tag === "مثال";
        return (
          <g key={p}>
            <rect className={"eb-visual-node" + (eg ? " is-target" : "")} x={ox} y={y} width="180" height="36" rx="6">
              {eg && !reducedMotion && <animate attributeName="stroke-width" dur="2.6s" repeatCount="indefinite" values="2;5;2" />}
            </rect>
            <text className="eb-visual-token" x={tag ? ox + 14 : ox + 90} y={y + 18} textAnchor={tag ? "start" : "middle"} dominantBaseline="central" style={{ fontSize: 15 }}>{p}</text>
            {tag && <text className="eb-visual-caption-svg" x={ox + 166} y={y + 18} textAnchor="end" dominantBaseline="central" style={{ fontSize: 14 }}>{tag}</text>}
          </g>
        );
      })}
    </g>
  );
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 240"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {col(4, "TCP", "موثوق: يصل كاملًا", TCP, "is-v4")}
      {col(196, "UDP", "سريع: رسائل قصيرة", UDP, "is-v6")}
    </svg>
  );
}
