import type { LearningVisualProps } from "../../types";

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
const head = (y: number, label: string) => <text className="eb-visual-node-label" x="352" y={y} textAnchor="end" dominantBaseline="central">{label}</text>;
export default function Ipv6Summary({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 336"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {head(10, "أ · البنية: \u200E128 bit = 8 مجموعات (Hextet)")}
      <g data-struct="groups">
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i}>
            <rect className={"eb-visual-seg " + (i < 4 ? "is-v4" : "is-v6")} x={4 + i * 43 + (i > 3 ? 8 : 0)} y="24" width="41" height="24" rx="4" />
            <text className="eb-visual-node-label" x={24.5 + i * 43 + (i > 3 ? 8 : 0)} y="36" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 11 }}>16 bit</text>
          </g>
        ))}
        <line x1="179" y1="20" x2="179" y2="66" strokeDasharray="4 3" style={{ stroke: "var(--eb-primary)", strokeWidth: 2 }} />
        <text className="eb-visual-node-label" x="89" y="62" textAnchor="middle" dominantBaseline="central">{"جزء الشبكة: \u200E64 bit (/64)\u200E"}</text>
        <text className="eb-visual-node-label" x="269" y="62" textAnchor="middle" dominantBaseline="central">{"جزء الجهاز: \u200E64 bit"}</text>
      </g>

      {head(88, "ب · التصغير خطوة بخطوة")}
      {COMPRESS.map(([k, v], i) => (
        <g key={v} data-compress={v}>
          <rect className="eb-visual-seg" x="4" y={100 + i * 46} width="352" height="40" rx="6" />
          <text className="eb-visual-caption-svg" x="346" y={111 + i * 46} textAnchor="end" dominantBaseline="central">{k}</text>
          <text className="eb-visual-token" x="14" y={128 + i * 46} dominantBaseline="central" style={{ fontSize: 13.5 }}>{v}</text>
        </g>
      ))}

      {head(252, "‏ج · عناوين خاصة (لا Broadcast في IPv6)")}
      {SPECIAL.map(([k, v], i) => {
        const x = 4 + (i % 2) * 178, y = 266 + Math.floor(i / 2) * 34;
        return (
          <g key={k} data-special={k}>
            <rect className="eb-visual-seg is-v6" x={x} y={y} width="174" height="29" rx="6" />
            <text className="eb-visual-token" x={x + 10} y={y + 15} dominantBaseline="central" style={{ fontSize: 13 }}>{k}</text>
            <text className="eb-visual-node-label" x={x + 164} y={y + 15} textAnchor="end" dominantBaseline="central" style={{ fontSize: 12 }}>{v}</text>
          </g>
        );
      })}
    </svg>
  );
}
