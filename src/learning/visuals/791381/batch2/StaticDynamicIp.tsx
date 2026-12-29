import type { LearningVisualProps } from "../../types";

/**
 * «Static IP و Dynamic IP» (Book 791381, PDF 33) — a static address is set by hand and stays fixed; a dynamic address is
 * handed out by a DHCP server and changes from time to time. Dynamic side (right, read first): the device asks, the server
 * answers with an address, and two example addresses show that it may change. Static side: a pinned device whose address
 * is the same both times. Motion: the request, then the answer. Reduced motion ⇒ the arrows alone.
 */
export default function StaticDynamicIp({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  const times = (cx: number, a: string, b: string) => [["اليوم", a], ["لاحقًا", b]].map(([when, ip], i) => (
    <g key={when}>
      <text className="eb-visual-token" x={cx - 78} y={158 + i * 24} textAnchor="start" style={{ fontSize: 14 }}>{ip}</text>
      <text className="eb-visual-caption-svg" x={cx + 78} y={158 + i * 24} textAnchor="end" style={{ fontSize: 13 }}>{when}</text>
    </g>
  ));
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 216"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <line className="eb-visual-divider" x1="188" y1="8" x2="188" y2="208" />
      {/* Static side: one device, its address pinned by hand */}
      <text className="eb-visual-row-label" x="92" y="22" textAnchor="middle" style={{ fontSize: 16 }}>Static</text>
      <text className="eb-visual-caption-svg" x="92" y="42" textAnchor="middle" style={{ fontSize: 13 }}>ثابت، نضبطه يدويًا</text>
      <rect className="eb-visual-node" x="50" y="78" width="84" height="48" rx="8" />
      <text className="eb-visual-node-label" x="92" y="103" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>طابعة</text>
      <path className={"eb-visual-pin" + (reducedMotion ? "" : " eb-visual-pin-anim")} d="M 92 80 l -7 -14 a 8 8 0 1 1 14 0 Z" />
      {times(92, "10.0.0.5", "10.0.0.5")}
      {/* Dynamic side: the DHCP server answers the device */}
      <text className="eb-visual-row-label" x="286" y="22" textAnchor="middle" style={{ fontSize: 16 }}>Dynamic</text>
      <text className="eb-visual-caption-svg" x="286" y="42" textAnchor="middle" style={{ fontSize: 13 }}>متغيّر، يوزّعه DHCP</text>
      <path className="eb-visual-link is-strong" fill="none" d="M 256 92 H 310 m -8 -5 l 8 5 l -8 5" />
      <path className="eb-visual-link is-strong" fill="none" d="M 312 114 H 258 m 8 -5 l -8 5 l 8 5" />
      <text className="eb-visual-caption-svg" x="284" y="82" textAnchor="middle">طلب</text>
      <text className="eb-visual-caption-svg" x="284" y="132" textAnchor="middle">عنوان</text>
      {!reducedMotion && (<>
        <circle className="eb-visual-dot" r="6" opacity="0"><set attributeName="opacity" to="1" begin="0s;sdRes.end" dur="1.3s" /><animateMotion id="sdReq" begin="0s;sdRes.end" dur="1.3s" path="M 256 92 L 316 92" /></circle>
        <g className="eb-visual-dot is-response" opacity="0">
          <set attributeName="opacity" to="1" begin="sdReq.end" dur="1.3s" />
          <rect x="-6" y="-6" width="12" height="12" rx="2" /><animateMotion id="sdRes" begin="sdReq.end" dur="1.3s" path="M 312 114 L 250 114" />
        </g>
      </>)}
      <rect className="eb-visual-node" x="196" y="78" width="60" height="48" rx="8" />
      <text className="eb-visual-node-label" x="226" y="103" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>جهاز</text>
      <rect className="eb-visual-server" x="314" y="78" width="60" height="48" rx="8" />
      <text className="eb-visual-node-label is-inverse" x="344" y="103" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 15 }}>DHCP</text>
      {times(286, "10.0.0.23", "10.0.0.41")}
      <text className="eb-visual-caption-svg" x="92" y="206" textAnchor="middle" style={{ fontSize: 13 }}>العنوان نفسه</text>
      <text className="eb-visual-caption-svg" x="286" y="206" textAnchor="middle" style={{ fontSize: 13 }}>قد يتغيّر</text>
    </svg>
  );
}
