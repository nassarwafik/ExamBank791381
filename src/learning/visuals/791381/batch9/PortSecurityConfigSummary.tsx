import type { LearningVisualProps } from "../../types";

/**
 * «تأمين المنافذ Port Security» (Book 791381, PDF 255) — the five configuration steps in the order of the page's
 * commands (Access, Port Security, Maximum 2, Sticky, Violation), then the three violation policies exactly as
 * printed: Shutdown closes the port (err-disabled), Restrict drops and alerts, Protect drops silently. Static. No
 * scenario hosts (PDF 181), no terminal output.
 */
const STEPS: [string, string][] = [
  ["Access", "مطلوب لتفعيل الأمان"],
  ["Port Security", "تفعيل الميزة"],
  ["Maximum 2", "جهازان على الأكثر"],
  ["Sticky", "‏تعلّم MAC تلقائيًّا"],
  ["Violation", "الإجراء عند المخالفة"],
];
const VIOLATIONS: [string, string, string][] = [
  ["Shutdown", "إغلاق المنفذ", "err-disabled"],
  ["Restrict", "إسقاط الإطارات", "مع تنبيه"],
  ["Protect", "إسقاط الإطارات", "بلا تنبيه"],
];
export default function PortSecurityConfigSummary({ ariaLabel, className }: LearningVisualProps) {
  return (
    <svg className={"eb-visual" + (className ? " " + className : "")} viewBox="0 0 360 250"
      role="img" aria-label={ariaLabel} xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      {STEPS.map(([k, d], i) => {
        const y = 4 + i * 30;
        return (
          <g key={k} data-step={k}>
            <rect className="eb-visual-seg" x="4" y={y} width="352" height="26" rx="6" />
            <rect className="eb-visual-router" x="4" y={y} width="26" height="26" rx="6" />
            <text className="eb-visual-node-label is-inverse" x="17" y={y + 13} textAnchor="middle" dominantBaseline="central">{i + 1}</text>
            <text className="eb-visual-node-label" x="40" y={y + 13} dominantBaseline="central" style={{ fontSize: 14 }}>{k}</text>
            <text className="eb-visual-caption-svg" x="346" y={y + 13} textAnchor="end" dominantBaseline="central">{d}</text>
          </g>
        );
      })}
      <text className="eb-visual-node-label" x="180" y="168" textAnchor="middle" dominantBaseline="central">عند المخالفة، نختار واحدة من ثلاث</text>
      {VIOLATIONS.map(([k, a, b], i) => {
        const x = 4 + i * 119;
        return (
          <g key={k} data-violation={k}>
            <rect className={"eb-visual-seg " + (i ? "is-v6" : "is-v4")} x={x} y="182" width="114" height="64" rx="7" />
            <text className="eb-visual-node-label" x={x + 57} y="197" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 }}>{k}</text>
            <text className="eb-visual-caption-svg" x={x + 57} y="216" textAnchor="middle" dominantBaseline="central">{a}</text>
            <text className="eb-visual-node-label" x={x + 57} y="233" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 12 }}>{b}</text>
          </g>
        );
      })}
    </svg>
  );
}
