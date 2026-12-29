import type { LearningVisualProps } from "../../types";

/**
 * «Wi-Fi — الشبكة اللاسلكية» (Book 791381, PDF 160) — a connection with NO cable: inside the coverage area (dashed
 * frame) the device's signal crosses to the network as radio waves. Motion: the three arcs light up from the device
 * towards the network (one-shot). Still frame: all three drawn. Scope of PDF 160 only: no SSID (PDF 162) and no
 * security terms (PDF 163+).
 */
export default function WifiRadioLink({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 166"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <rect className="eb-visual-zone" x="6" y="22" width="348" height="112" rx="14" />
      <rect x="126" y="12" width="108" height="20" style={{ fill: "var(--eb-surface-2)" }} />
      <text className="eb-visual-node-label" x="180" y="22" textAnchor="middle" dominantBaseline="central">مدى التغطية</text>

      <rect className="eb-visual-node is-target" x="22" y="58" width="78" height="44" rx="7" />
      <text className="eb-visual-node-label" x="61" y="80" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>الجهاز</text>
      <rect className="eb-visual-server" x="256" y="58" width="82" height="44" rx="7" />
      <text className="eb-visual-node-label is-inverse" x="297" y="80" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>‏شبكة Wi-Fi</text>

      {/* the waves spread from the device towards the network, one after another */}
      {[0, 1, 2].map(k => {
        const r = 34 + k * 42, dx = r * 0.86, dy = r * 0.36;
        return (
          <path key={k} data-wave={k} d={`M ${104 + dx} ${80 - dy} A ${r} ${r} 0 0 1 ${104 + dx} ${80 + dy}`} fill="none"
            opacity={reducedMotion ? 1 : 0} style={{ stroke: "var(--eb-primary)", strokeWidth: 4, strokeLinecap: "round" }}>
            {!reducedMotion && <animate id={`wave${k}`} attributeName="opacity" begin={k === 0 ? "0.4s" : `wave${k - 1}.end`} dur="0.5s" values="0;1" fill="freeze" />}
          </path>
        );
      })}
      <text className="eb-visual-caption-svg" x="180" y="152" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 13 }}>بدون كابلات: موجات الراديو تحمل البيانات</text>
    </svg>
  );
}
