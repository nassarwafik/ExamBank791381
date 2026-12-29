import type { ReactNode } from "react";
import type { LearningVisualProps } from "../../types";

/**
 * «Phishing / Spoofing» (Book 791381, PDF 111) — book-level concepts only. Phishing: a fake-looking message or site
 * deceives the USER into acting. Spoofing: an address/identity is FORGED so it appears to come from a trusted party.
 * Two rows keep it conceptual — no real brands, no realistic malicious links, no credential-harvesting mechanics.
 * Motion: in the Phishing row a fake message reaches the user; in the Spoofing row a message leaves a sender that wears a
 * forged identity. Reduced motion ⇒ still packets.
 */
const RED = { stroke: "var(--eb-danger)", strokeWidth: 2.5 };
export default function PhishingVsSpoofing({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const row = (top: number, name: string, ar: string, to: string, from: ReactNode) => {
    const y = top + 66;
    return (
      <g>
        <text className="eb-visual-row-label" x="8" y={top + 18} textAnchor="start" style={{ fontSize: 17 }}>{name}</text>
        <text className="eb-visual-caption-svg" x="372" y={top + 18} textAnchor="end" style={{ fontSize: 14 }}>{ar}</text>
        <path className="eb-visual-link is-strong" fill="none" d={`M 132 ${y} H 270 m -10 -6 l 10 6 l -10 6`} />
        {!reducedMotion ? <g className="eb-visual-packet"><rect x="-9" y="-7" width="18" height="14" rx="3" /><animateMotion dur="2.8s" repeatCount="indefinite" path={`M 120 ${y} L 286 ${y}`} /></g>
          : <rect className="eb-visual-packet-static" x="190" y={y - 7} width="18" height="14" rx="3" />}
        {from}
        <rect className="eb-visual-node is-target" x="274" y={y - 28} width="98" height="56" rx="8" />
        <text className="eb-visual-node-label" x="323" y={y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 16 }}>{to}</text>
      </g>
    );
  };
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 216"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* ── Phishing — a fake message (an envelope) deceives the user ── */}
      {row(0, "Phishing", "تخدع المستخدم ليثق بها", "المستخدم", (
        <g data-phish="1">
          <rect className="eb-visual-node" x="8" y="38" width="124" height="56" rx="8" style={RED} />
          <path className="eb-visual-link" d="M 12 42 L 70 62 L 128 42" fill="none" style={{ stroke: "var(--eb-danger)" }} />
          <text className="eb-visual-node-label" x="70" y="80" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>رسالة مزيّفة</text>
        </g>
      ))}
      <line className="eb-visual-divider" x1="4" y1="106" x2="376" y2="106" />
      {/* ── Spoofing — the sender wears a forged identity ── */}
      {row(112, "Spoofing", "تزييف الهوية لتبدو من جهة موثوقة", "المستقبِل", (
        <g>
          <rect className="eb-visual-node" x="8" y="150" width="124" height="56" rx="8" />
          <text className="eb-visual-node-label" x="70" y="163" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>المرسِل</text>
          <g data-forged="1">
            <rect className="eb-visual-node" x="14" y="176" width="112" height="25" rx="5" strokeDasharray="5 3" style={RED} />
            <text className="eb-visual-node-label" x="70" y="188.5" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14, fill: "var(--eb-danger-tx)" }}>هوية مزيّفة</text>
          </g>
        </g>
      ))}
    </svg>
  );
}
