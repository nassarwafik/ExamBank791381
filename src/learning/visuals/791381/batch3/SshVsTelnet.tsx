import type { LearningVisualProps } from "../../types";
import { Box, Cell, Frame, Wire, Link, Msg, Txt } from "../../kit";

/**
 * «SSH / Telnet» (Book 791381, PDF 90) — both control a device from afar, but SSH encrypts the session while Telnet sends
 * everything as plain text. Two rows with the same user, device and message; what an eavesdropper reads on the line stands
 * under it: unreadable signs for SSH, the password itself for Telnet. Motion: the packet travels each line. Reduced motion
 * ⇒ still packets.
 */
export default function SshVsTelnet({ reducedMotion, ...svg }: LearningVisualProps) {
  const row = (top: number, name: string, ar: string, seen: string, secure: boolean) => {
    const y = top + 54;
    return (
      <g>
        <Txt c="row-label" x={8} y={top + 18} textAnchor="start" s={17}>{name}</Txt>
        <Txt x={372} y={top + 18} textAnchor="end" s={15} style={{ fill: secure ? "var(--eb-success-tx)" : "var(--eb-danger-tx)" }}>{ar}</Txt>
        {secure && <Box c="seg is-v4" x={70} y={y - 14} w={232} h={28} r={4} style={{ strokeWidth: 2.5 }} />}
        <Link d={`M 80 ${y} H 292`} strokeDasharray={secure ? undefined : "6 5"} />
        <Link d={`M 285 ${y - 5} l 9 5 l -9 5`} />
        {!reducedMotion ? (
          <g className={"eb-visual-packet" + (secure ? "" : " is-flood")}><Msg /><animateMotion dur="3s" repeatCount="indefinite" path={`M 72 ${y} L 308 ${y}`} /></g>
        ) : (
          <Box c="packet-static" x={181} y={y - 7} w={18} h={14} r={3} />
        )}
        <Cell c="node" x={6} y={y - 24} w={74} h={48} s={15}>المدير</Cell>
        <Cell c="node" x={296} y={y - 24} w={78} h={48} s={15}>الجهاز</Cell>
        <Txt c="caption-svg" x={372} y={y + 48} textAnchor="end" s={14}>من يتنصّت على الخط يرى:</Txt>
        <Txt c="token" x={8} y={y + 48} textAnchor="start" s={16} f="text-heading">{seen}</Txt>
      </g>
    );
  };
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 380 240">
      {row(0, "SSH", "قناة مشفّرة", "x7#Q!9vK2@", true)}
      <Wire c="divider" x1={4} y1={117} x2={376} y2={117} />
      {row(124, "Telnet", "نص صريح مكشوف", "password: 1234", false)}
    </Frame>
  );
}
