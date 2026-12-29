import type { LearningVisualProps } from "../../types";

/**
 * «أجهزة الشبكة — الوظيفة والطبقة» (Book 791381, PDF 234) — the exact five devices of the summary table, each with
 * its role and the OSI layer it works at (name and number). Static. No device is added.
 */
const DEVICES: { key: string; role: string; layer: string; n: number }[] = [
  { key: "Hub", role: "يرسل للجميع (قديم)", layer: "Physical", n: 1 },
  { key: "Switch", role: "‏يرسل للمقصود فقط ويحفظ MAC", layer: "Data Link", n: 2 },
  { key: "Router", role: "‏يربط شبكات مختلفة ويفهم IP", layer: "Network", n: 3 },
  { key: "Access Point", role: "‏نقطة وصول Wi-Fi لاسلكية", layer: "Data Link", n: 2 },
  { key: "Modem", role: "يحوّل الإشارة: رقمي وتناظري", layer: "Physical", n: 1 },
];
export default function NetworkDeviceRoles({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 228"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {DEVICES.map((d, i) => {
        const y = 4 + i * 45;
        return (
          <g key={d.key} data-device={d.key} data-layer={d.layer}>
            <rect className="eb-visual-seg" x="4" y={y} width="352" height="40" rx="7" />
            <text className="eb-visual-node-label" x="14" y={y + 20} dominantBaseline="central" style={{ fontSize: 14 }}>{d.key}</text>
            <text className="eb-visual-node-label" x="346" y={y + 12} textAnchor="end" dominantBaseline="central">{d.role}</text>
            <text className="eb-visual-caption-svg" x="346" y={y + 29} textAnchor="end" dominantBaseline="central">{`‏الطبقة ${d.n}: ${d.layer}`}</text>
            {/* the layer as a height: 1, 2 or 3 steps */}
            {[1, 2, 3].map(k => <rect key={k} className={k <= d.n ? "eb-visual-router" : "eb-visual-bit"} x="116" y={y + 36 - k * 11} width="26" height="8" rx="2" />)}
          </g>
        );
      })}
    </svg>
  );
}
