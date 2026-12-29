import type { LearningVisualProps } from "../../types";
import { Base, Box, Frame, Mid, Title } from "../../kit";

/**
 * «ما هو CIDR؟» (Book 791381, PDF 41) — CIDR writes the subnet mask as the number of NETWORK bits after the "/": /8, /16,
 * /24 give 1, 2, 3 whole network octets (the remaining octets are «جهاز», the unit's own word). Motion TEACHES the prefix
 * GROWING: the highlight steps /8 → /16 → /24. Reduced motion ⇒ the three rows. Book scope only: whole octets, no VLSM.
 */
const ROWS = [
  { p: 8, net: 1, mask: "255.0.0.0" },
  { p: 16, net: 2, mask: "255.255.0.0" },
  { p: 24, net: 3, mask: "255.255.255.0" },
];
const octX = (o: number) => 60 + o * 50;
export default function CidrPrefix({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 214">
      <Title>‏العنوان = 32 بت = أربعة أقسام، في كل قسم 8 بتات</Title>
      <Base c="caption-svg" x={160} y={42}>‏أقسام العنوان</Base>
      <Base c="caption-svg" x={316} y={42}>‏القناع</Base>
      {ROWS.map((r, i) => {
        const y = 52 + i * 46;
        return (
          <g key={r.p} data-cidr={r.p}>
            <Base c="prefix" x={30} y={y + 12} s={16}>/{r.p}</Base>
            <Base c="meta" x={30} y={y + 29} s={12}>{r.p} بت</Base>
            {[0, 1, 2, 3].map(o => (
              <g key={o}>
                <Box c={"octet " + (o < r.net ? "is-network" : "is-host")} x={octX(o)} y={y} w={47} h={30} r={4} />
                <Mid x={octX(o) + 23.5} y={y + 15}>{o < r.net ? "شبكة" : "جهاز"}</Mid>
              </g>
            ))}
            <Mid c="token" data-mask={r.p} x={316} y={y + 15}>{r.mask}</Mid>
            {/* the growing-prefix highlight, chained in sequence /8 → /16 → /24 */}
            {!reducedMotion && (
              <Box data-grow={r.p} x={octX(0) - 3} y={y - 3} w={r.net * 50 + 3} h={36} r={6} fill="none" stroke="var(--eb-primary-strong)" strokeWidth={3} opacity="0">
                <animate id={`cidr${r.p}`} attributeName="opacity"
                  begin={i === 0 ? "0s;cidr24.end" : `cidr${ROWS[i - 1].p}.end`} dur="1.1s" values="0;1;1;0" keyTimes="0;0.2;0.8;1" />
              </Box>
            )}
          </g>
        );
      })}
      <Base c="caption-svg" x={190} y={202}>‏الرقم بعد الشرطة المائلة هو عدد بتات الشبكة</Base>
    </Frame>
  );
}
