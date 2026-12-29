import type { LearningVisualProps } from "../../types";

/**
 * «IPv4 و IPv6» (Book 791381, PDF 26) — a comparison: IPv4 is 32 bits in 4 numeric octets (192.168.1.5) while IPv6
 * is 128 bits in 8 hex groups (2001:db8::1). Each box of a row holds its own part of the page's example address, so the
 * student counts 4 parts against 8. Motion: a soft emphasis sweeps the boxes. Reduced motion ⇒ both rows static.
 */
function Row({ label, parts, gap, cls, token, meta, reducedMotion, delay }:
  { label: string; parts: string[]; gap: number; cls: string; token: string; meta: string; reducedMotion: boolean; delay: number }) {
  const w = (364 - (parts.length - 1) * gap) / parts.length;
  return (
    <>
      <text className="eb-visual-row-label" x="8" y="0" textAnchor="start" style={{ fontSize: 17 }}>{label}</text>
      <text className="eb-visual-token" x="372" y="0" textAnchor="end" style={{ fontSize: 16 }}>{token}</text>
      {parts.map((p, i) => {
        const x = 8 + i * (w + gap);
        return (
          <g key={i}>
            <rect className={"eb-visual-seg " + cls + (reducedMotion ? "" : " eb-visual-glow-anim")} x={x} y="12" width={w} height="36" rx="4" style={reducedMotion ? undefined : { animationDelay: `${delay + i * 0.15}s` }} />
            <text className="eb-visual-token" x={x + w / 2} y="30" textAnchor="middle" dominantBaseline="central" style={{ fontSize: parts.length > 4 ? 14 : 17, fill: "var(--eb-text-heading)" }}>{p}</text>
          </g>
        );
      })}
      <text className="eb-visual-caption-svg" x="190" y="68" textAnchor="middle" style={{ fontSize: 13.5 }}>{meta}</text>
    </>
  );
}

export default function Ipv4VsIpv6({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 212"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <g transform="translate(0 24)"><Row label="IPv4" parts={["192", "168", "1", "5"]} gap={10} cls="is-v4" token="192.168.1.5" meta="4 مقاطع من الأرقام فقط، طولها 32 بت" reducedMotion={reducedMotion} delay={0} /></g>
      <line className="eb-visual-divider" x1="8" y1="106" x2="372" y2="106" />
      <g transform="translate(0 134)"><Row label="IPv6" parts={["2001", "0db8", "0", "0", "0", "0", "0", "1"]} gap={6} cls="is-v6" token="2001:db8::1" meta="8 مجموعات من أرقام وحروف، طولها 128 بت" reducedMotion={reducedMotion} delay={0.6} /></g>
    </svg>
  );
}
