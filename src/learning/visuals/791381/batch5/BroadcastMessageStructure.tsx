import type { LearningVisualProps } from "../../types";

/**
 * «مبنى رسالة Broadcast» (Book 791381, PDF 74) — a Broadcast is "for everyone" because its DESTINATION MAC is
 * FF:FF:FF:FF:FF:FF; the source fields do not change (the page's comparison with the unicast B4:11:C2:07:9E:31). Motion is
 * causal and one-shot: the destination MAC becomes all-F, and ONLY THEN the frame goes from the sender through the switch to
 * every device of the same Broadcast Domain; the router does not pass it. Reduced motion ⇒ the broadcast frame + delivery.
 */
const RECV = [150, 184, 218];   // y of the three receiving devices
const FIELDS = [
  { y: 32, label: "‏IP المصدر", value: "192.168.1.10" },
  { y: 57, label: "‏MAC المصدر", value: "A0:02:AF:2D:10:22" },
];
export default function BroadcastMessageStructure({ ariaLabel, reducedMotion, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 380 290"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <text className="eb-visual-node-label" x="190" y="20" textAnchor="middle" style={{ fontSize: 14.5 }}>‏حقول رسالة Broadcast</text>
      {FIELDS.map(f => (
        <g key={f.y}>
          <rect className="eb-visual-seg" x="12" y={f.y} width="356" height="23" rx="5" />
          <text className="eb-visual-token" x="22" y={f.y + 12} dominantBaseline="central" style={{ fontSize: 12.5 }}>{f.value}</text>
          <text className="eb-visual-meta" x="212" y={f.y + 12} textAnchor="middle" dominantBaseline="central">لا يتغيّر</text>
          <text className="eb-visual-node-label" x="358" y={f.y + 12} textAnchor="end" dominantBaseline="central">{f.label}</text>
        </g>
      ))}
      <g data-dest="1">
        <rect className="eb-visual-node is-target" x="12" y="82" width="356" height="26" rx="5" />
        {!reducedMotion && (
          <text className="eb-visual-token" data-unicast="1" x="22" y="95" dominantBaseline="central" style={{ fontSize: 12.5 }}>
            B4:11:C2:07:9E:31
            {/* one-shot: the unicast MAC fades out once and never comes back */}
            <animate id="bcUni" attributeName="opacity" begin="0s" dur="1.0s" values="1;1;0" keyTimes="0;0.55;1" fill="freeze" />
          </text>
        )}
        <g opacity={reducedMotion ? 1 : 0}>
          <text className="eb-visual-token" data-bcast="1" x="22" y="95" dominantBaseline="central" style={{ fontSize: 12.5 }}>FF:FF:FF:FF:FF:FF</text>
          <text className="eb-visual-node-label" x="212" y="95" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>أي: للجميع</text>
          {!reducedMotion && <animate id="bcChange" attributeName="opacity" begin="bcUni.end" dur="0.9s" values="0;1;1" keyTimes="0;0.5;1" fill="freeze" />}
        </g>
        <text className="eb-visual-node-label" x="358" y="95" textAnchor="end" dominantBaseline="central">‏MAC الهدف</text>
      </g>

      {/* one Broadcast Domain: sender → switch → every device */}
      <rect className="eb-visual-zone" x="12" y="118" width="254" height="138" rx="12" />
      <text className="eb-visual-zone-label" x="100" y="136" textAnchor="middle" style={{ fontSize: 12.5 }}>‏Broadcast Domain واحد</text>
      <path d="M 142 198 L 142 244 L 330 244 L 330 206" fill="none" style={{ stroke: "var(--eb-muted)", strokeWidth: 2 }} />
      <line className="eb-visual-link is-strong" x1="80" y1="184" x2="114" y2="184" />
      {RECV.map(y => <line key={y} className="eb-visual-link is-strong" x1="142" y1="184" x2="204" y2={y} />)}
      {RECV.map((y, i) => reducedMotion ? (
        <rect key={y} data-recv="1" className="eb-visual-packet-static" x="184" y={184 + (y - 184) * 0.76 - 5} width="10" height="10" rx="2" />
      ) : (
        <g key={y} data-recv="1" className="eb-visual-packet" opacity="0">
          <rect x="-5" y="-5" width="10" height="10" rx="2" />
          <set attributeName="opacity" to="1" begin="bcChange.end" fill="freeze" />
          <animateMotion id={i === 0 ? "bcDeliver" : undefined} begin="bcChange.end" dur="1.4s" fill="freeze" path={`M 80 184 L 142 184 L 198 ${184 + (y - 184) * 0.9}`} />
        </g>
      ))}
      <rect className="eb-visual-switch-box" x="114" y="170" width="56" height="28" rx="6" />
      <text className="eb-visual-node-label is-inverse" x="142" y="184" textAnchor="middle" dominantBaseline="central">Switch</text>
      <rect className="eb-visual-node" x="20" y="170" width="60" height="28" rx="5" />
      <text className="eb-visual-node-label" x="50" y="184" textAnchor="middle" dominantBaseline="central">المرسل</text>
      {RECV.map(y => (
        <g key={y}>
          <rect className="eb-visual-node is-target" x="204" y={y - 12} width="52" height="24" rx="5" />
          <text className="eb-visual-node-label" x="230" y={y} textAnchor="middle" dominantBaseline="central">جهاز</text>
        </g>
      ))}
      {/* the router is the border: the broadcast stops here */}
      <line data-boundary="1" className="eb-visual-divider" x1="280" y1="118" x2="280" y2="256" style={{ stroke: "var(--eb-danger-tx)", strokeWidth: 2 }} />
      <path d="M 274 238 l 12 12 m 0 -12 l -12 12" fill="none" style={{ stroke: "var(--eb-danger-tx)", strokeWidth: 3 }} />
      <rect className="eb-visual-router" x="298" y="178" width="64" height="28" rx="6" />
      <text className="eb-visual-node-label is-inverse" x="330" y="192" textAnchor="middle" dominantBaseline="central">راوتر</text>
      <text className="eb-visual-node-label" x="330" y="166" textAnchor="middle" style={{ fontSize: 12, fill: "var(--eb-danger-tx)" }}>لا يمرّرها</text>
      <text className="eb-visual-caption-svg" x="190" y="277" textAnchor="middle">‏تصل الرسالة إلى كل الأجهزة في الشبكة المحلية نفسها</text>
    </svg>
  );
}
