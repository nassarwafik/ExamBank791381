import type { LearningVisualProps } from "../../types";

/**
 * «Frame / Packet / Segment» (Book 791381, PDF 117) — each unit's anatomy: Segment = ports + flow control around the data;
 * Packet = source/destination IP + routing around the Segment; Frame = source/destination MAC + error check around the Packet.
 * Motion highlights the added header of each unit in that order. Reduced motion ⇒ the three structures. Field FAMILIES only.
 */
const ROWS = [
  { id: "anaSeg", tag: "Segment", layer: "طبقة النقل", head: ["منافذ", "تحكّم بالتدفّق"], inner: "بيانات", extra: false },
  { id: "anaPkt", tag: "Packet", layer: "طبقة الشبكة", head: ["‏IP المصدر والهدف", "معلومات التوجيه"], inner: "Segment", extra: false },
  { id: "anaFrm", tag: "Frame", layer: "طبقة ربط البيانات", head: ["‏MAC المصدر", "‏MAC الهدف"], inner: "Packet", extra: true },
];
export default function PduAnatomy({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 254"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏كل وحدة تضيف حقولها حول الوحدة الأصغر</text>
      {ROWS.map((r, i) => {
        const y = 54 + i * 66, innerW = r.extra ? 118 : 216;
        return (
          <g key={r.id} data-pdu={r.tag}>
            <text className="eb-visual-token" x="14" y={y - 7} style={{ fontSize: 14 }}>{r.tag}</text>
            <text className="eb-visual-node-label" x="366" y={y - 7} textAnchor="end">{r.layer}</text>
            {/* the fields this layer adds */}
            <rect data-head="1" className="eb-visual-octet is-network" x="14" y={y} width="132" height="40" rx="5" />
            {r.head.map((t, k) => <text key={t} className="eb-visual-node-label" x="80" y={y + 12 + k * 17} textAnchor="middle" dominantBaseline="central">{t}</text>)}
            {/* the unit it wraps */}
            <rect className="eb-visual-node" x="150" y={y} width={innerW} height="40" rx="5" />
            <text className="eb-visual-node-label" x={150 + innerW / 2} y={y + 20} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{r.inner}</text>
            {r.extra && <>
              <rect className="eb-visual-octet is-network" x="272" y={y} width="94" height="40" rx="5" />
              <text className="eb-visual-node-label" x="319" y={y + 20} textAnchor="middle" dominantBaseline="central">فحص الأخطاء</text>
            </>}
            {/* chained emphasis: Segment header → Packet header → Frame header */}
            {!reducedMotion && (
              <rect x="11" y={y - 3} width="138" height="46" rx="7" fill="none" stroke="var(--eb-primary-strong)" strokeWidth="3" opacity="0">
                <animate id={r.id} attributeName="opacity" begin={i === 0 ? "0s;anaFrm.end" : `${ROWS[i - 1].id}.end`} dur="1.0s" values="0;1;1;0" keyTimes="0;0.2;0.8;1" />
              </rect>
            )}
          </g>
        );
      })}
      <text className="eb-visual-caption-svg" x="190" y="247" textAnchor="middle">‏Packet يغلّف Segment، و Frame يغلّف Packet</text>
    </svg>
  );
}
