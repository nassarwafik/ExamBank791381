import type { LearningVisualProps } from "../../types";
import { Box, Cell, End, Frame, Mid, Start } from "../../kit";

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
export default function PortSecurityConfigSummary(svg: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 250">
      {STEPS.map(([k, d], i) => {
        const y = 4 + i * 30;
        return (
          <g key={k} data-step={k}>
            <Box c="seg" x={4} y={y} w={352} h={26} r={6} />
            <Cell c="router" x={4} y={y} w={26} h={26} r={6} t="node-label is-inverse">{i + 1}</Cell>
            <Start x={40} y={y + 13} s={14}>{k}</Start>
            <End c="caption-svg" x={346} y={y + 13}>{d}</End>
          </g>
        );
      })}
      <Mid x={180} y={168}>عند المخالفة، نختار واحدة من ثلاث</Mid>
      {VIOLATIONS.map(([k, a, b], i) => {
        const x = 4 + i * 119;
        return (
          <g key={k} data-violation={k}>
            <Box c={"seg " + (i ? "is-v6" : "is-v4")} x={x} y={182} w={114} h={64} r={7} />
            <Mid x={x + 57} y={197} s={14}>{k}</Mid>
            <Mid c="caption-svg" x={x + 57} y={216}>{a}</Mid>
            <Mid x={x + 57} y={233} s={12}>{b}</Mid>
          </g>
        );
      })}
    </Frame>
  );
}
