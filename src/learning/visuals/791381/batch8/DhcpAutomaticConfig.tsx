import type { LearningVisualProps } from "../../types";
import { Box, Fade, Frame, Wire, Link, Mid, Tip } from "../../kit";

/**
 * «مقدمة DHCP» (Book 791381, PDF 169) — the two ways a network can provide DHCP (teacher-authorized, unit-level): the
 * router itself, or a dedicated server. Either way a new device receives the same settings by itself: IP address with
 * its mask, Gateway and DNS. Motion TEACHES «تلقائيًا»: the settings appear one after another (one-shot, freeze).
 * Still frame: all delivered. No DORA exchange, no address values and no commands — those are later pages.
 */
const SETTINGS: [string, string, string][] = [
  ["IP", "IP + Mask", "العنوان والقناع"],
  ["Gateway", "Gateway", "البوابة"],
  ["DNS", "DNS", "خادم الأسماء"],
];
const source = (key: string, y: number, cls: string, name: string, note: string) => (
  <g data-source={key}>
    <rect className={cls} x={4} y={y} width={100} height={52} rx={7} />
    <Mid c="node-label is-inverse" x={54} y={y + 18} s={14}>{name}</Mid>
    <Mid c="node-label is-inverse" x={54} y={y + 37} s={12}>{note}</Mid>
  </g>
);
export default function DhcpAutomaticConfig({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 196">
      {source("router", 30, "eb-visual-router", "الراوتر", "‏يعمل كخادم DHCP")}
      <Mid x={54} y={96}>أو</Mid>
      {source("server", 110, "eb-visual-server", "‏خادم DHCP", "جهاز مخصّص")}

      {/* one of the two → the settings → the new device */}
      <Link d="M 104 56 H 116 V 136 H 104 M 116 96 H 124" />
      <Tip x={132} y={96} />
      <Mid x={190} y={12}>الإعدادات تصل تلقائيًا</Mid>
      {SETTINGS.map(([key, token, label], i) => (
        <g key={key} data-setting={key} opacity={reducedMotion ? 1 : 0}>
          {!reducedMotion && <Fade id={`cfg${i}`} begin={i === 0 ? "0.4s" : `cfg${i - 1}.end`} dur="0.6s" values="0;1" fill="freeze" />}
          <Box c="seg is-v6" x={134} y={26 + i * 48} w={112} h={42} r={6} />
          <Mid c="token" x={190} y={39 + i * 48} s={13}>{token}</Mid>
          <Mid c="caption-svg" x={190} y={57 + i * 48}>{label}</Mid>
        </g>
      ))}
      <Wire x1={250} y1={96} x2={260} y2={96} />
      <Tip x={268} y={96} />
      <g data-node="client">
        <Box c="node is-target" x={270} y={66} w={86} h={60} r={7} />
        <Mid x={313} y={86} s={14}>جهاز جديد</Mid>
        <Mid c="caption-svg" x={313} y={107}>ينضمّ للشبكة</Mid>
      </g>
      <Mid c="caption-svg" x={180} y={184}>بلا إدخال يدوي على كل جهاز</Mid>
    </Frame>
  );
}
