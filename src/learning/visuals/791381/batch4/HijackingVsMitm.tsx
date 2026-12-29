import type { LearningVisualProps } from "../../types";

/**
 * «Session Hijacking / MitM» (Book 791381, PDF 110) — book-level distinction only. اختطاف الجلسة: the attacker
 * takes control of an ALREADY-OPEN session between two parties. الرجل في الوسط: the attacker sits BETWEEN the two
 * parties so all traffic passes through them (readable/alterable). Two panels make the topology difference explicit:
 * hijacking shows a direct user↔server session that the attacker seizes from the side; MitM shows user→attacker→server
 * in a line. Motion is causal (session first, then takeover). No operational attack instructions. Reduced motion ⇒ still.
 */
const RED = { stroke: "var(--eb-danger)", strokeWidth: 2.5 };
export default function HijackingVsMitm({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const node = (x: number, y: number, label: string, extra: Record<string, string> = {}) => (
    <g {...extra}>
      <rect className="eb-visual-node" x={x - 42} y={y - 21} width="84" height="42" rx="7" style={label === "مهاجم" ? RED : undefined} />
      <text className="eb-visual-node-label" x={x} y={y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>{label}</text>
    </g>
  );
  const title = (y: number, en: string, ar: string) => (
    <>
      <text className="eb-visual-row-label" x="8" y={y} textAnchor="start" style={{ fontSize: 15 }}>{en}</text>
      <text className="eb-visual-node-label" x="372" y={y} textAnchor="end" style={{ fontSize: 15 }}>{ar}</text>
    </>
  );
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 250"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {/* ── Session Hijacking — direct session, attacker seizes it from the side ── */}
      {title(16, "Session Hijacking", "اختطاف الجلسة")}
      <line data-session="1" className="eb-visual-link is-strong" x1="60" y1="50" x2="320" y2="50" />
      {/* the session runs FIRST; only after it is established does the attacker's takeover appear and move into it —
          so the MOTION teaches that an ALREADY-OPEN session is being seized. Reduced motion shows the takeover statically. */}
      {!reducedMotion ? (
        <g className="eb-visual-packet"><rect x="-8" y="-7" width="16" height="14" rx="3" /><animateMotion id="hjSession" begin="0s;hjTakeover.end" dur="2s" fill="freeze" keyPoints="0;1;0" keyTimes="0;0.5;1" calcMode="linear" path="M 80 50 L 300 50" /></g>
      ) : <rect className="eb-visual-packet-static" x="128" y="43" width="16" height="14" rx="3" />}
      {node(52, 50, "المستخدم")}
      {node(328, 50, "الخادم")}
      {/* attacker takeover — hidden until the session is established (begins on hjSession.end), then seizes the open session */}
      <g data-hijack="1" opacity={reducedMotion ? 1 : 0}>
        <path className="eb-visual-link" fill="none" d="M 190 82 V 56 m -7 9 l 7 -9 l 7 9" style={RED} />
        {node(190, 101, "مهاجم")}
        <text className="eb-visual-caption-svg" x="372" y="96" textAnchor="end" style={{ fontSize: 13.5 }}>يسيطر على</text>
        <text className="eb-visual-caption-svg" x="372" y="114" textAnchor="end" style={{ fontSize: 13.5 }}>جلسة مفتوحة</text>
        {!reducedMotion && <animate id="hjTakeover" attributeName="opacity" begin="hjSession.end" dur="2s" values="0;1;1;0" keyTimes="0;0.15;0.85;1" />}
      </g>

      {/* ── MitM — attacker BETWEEN the two parties ── */}
      <line className="eb-visual-divider" x1="4" y1="134" x2="376" y2="134" />
      {title(156, "MitM", "الرجل في الوسط")}
      <path className="eb-visual-link is-strong" fill="none" d="M 96 194 H 146 m -9 -5 l 9 5 l -9 5 M 105 189 l -9 5 l 9 5" />
      <path className="eb-visual-link is-strong" fill="none" d="M 234 194 H 284 m -9 -5 l 9 5 l -9 5 M 243 189 l -9 5 l 9 5" />
      {!reducedMotion ? (
        <g className="eb-visual-packet"><rect x="-8" y="-7" width="16" height="14" rx="3" /><animateMotion dur="3.6s" repeatCount="indefinite" keyPoints="0;0.5;1;0.5;0" keyTimes="0;0.25;0.5;0.75;1" calcMode="linear" path="M 86 194 L 190 194 L 294 194" /></g>
      ) : [113, 251].map(x => <rect key={x} className="eb-visual-packet-static" x={x} y="187" width="16" height="14" rx="3" />)}
      {node(52, 194, "المستخدم", { "data-role": "user", "data-x": "52" })}
      {node(190, 194, "مهاجم", { "data-mitm": "1", "data-role": "attacker", "data-x": "190" })}
      {node(328, 194, "الخادم", { "data-role": "server", "data-x": "328" })}
      <text className="eb-visual-caption-svg" x="190" y="240" textAnchor="middle" style={{ fontSize: 13.5 }}>كل البيانات تمرّ عبره، فيقرؤها وقد يغيّرها</text>
    </svg>
  );
}
