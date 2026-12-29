import type { LearningVisualProps } from "../../types";

/**
 * «SSH / Telnet» (Book 791381, PDF 90) — both control a device from afar, but SSH encrypts the session while Telnet sends
 * everything as plain text. Two rows with the same user, device and message; what an eavesdropper reads on the line stands
 * under it: unreadable signs for SSH, the password itself for Telnet. Motion: the packet travels each line. Reduced motion
 * ⇒ still packets.
 */
export default function SshVsTelnet({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const row = (top: number, name: string, ar: string, seen: string, secure: boolean) => {
    const y = top + 54;
    return (
      <g>
        <text className="eb-visual-row-label" x="8" y={top + 18} textAnchor="start" style={{ fontSize: 17 }}>{name}</text>
        <text className="eb-visual-node-label" x="372" y={top + 18} textAnchor="end" style={{ fontSize: 15, fill: secure ? "var(--eb-success-tx)" : "var(--eb-danger-tx)" }}>{ar}</text>
        {secure && <rect className="eb-visual-seg is-v4" x="70" y={y - 14} width="232" height="28" rx="4" style={{ strokeWidth: 2.5 }} />}
        <path className="eb-visual-link is-strong" fill="none" d={`M 80 ${y} H 292`} strokeDasharray={secure ? undefined : "6 5"} />
        <path className="eb-visual-link is-strong" fill="none" d={`M 285 ${y - 5} l 9 5 l -9 5`} />
        {!reducedMotion ? (
          <g className={"eb-visual-packet" + (secure ? "" : " is-flood")}><rect x="-9" y="-7" width="18" height="14" rx="3" /><animateMotion dur="3s" repeatCount="indefinite" path={`M 72 ${y} L 308 ${y}`} /></g>
        ) : (
          <rect className="eb-visual-packet-static" x="181" y={y - 7} width="18" height="14" rx="3" />
        )}
        <rect className="eb-visual-node" x="6" y={y - 24} width="74" height="48" rx="8" />
        <text className="eb-visual-node-label" x="43" y={y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>المدير</text>
        <rect className="eb-visual-node" x="296" y={y - 24} width="78" height="48" rx="8" />
        <text className="eb-visual-node-label" x="335" y={y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>الجهاز</text>
        <text className="eb-visual-caption-svg" x="372" y={y + 48} textAnchor="end" style={{ fontSize: 14 }}>من يتنصّت على الخط يرى:</text>
        <text className="eb-visual-token" x="8" y={y + 48} textAnchor="start" style={{ fontSize: 16, fill: "var(--eb-text-heading)" }}>{seen}</text>
      </g>
    );
  };
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 240"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {row(0, "SSH", "قناة مشفّرة", "x7#Q!9vK2@", true)}
      <line className="eb-visual-divider" x1="4" y1="117" x2="376" y2="117" />
      {row(124, "Telnet", "نص صريح مكشوف", "password: 1234", false)}
    </svg>
  );
}
