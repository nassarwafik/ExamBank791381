import type { LearningVisualProps } from "../../types";
import { Box, Cell, End, Fade, Frame, Mid, Start } from "../../kit";

/**
 * «مثال التجزئة 192.168.1.25/24» (Book 791381, PDF 242) — the book's own example: /24 cuts the address after the
 * third octet (three network octets, one host octet), and the four results follow, each with the rule that gives it.
 * Motion: the results appear in order, one-shot (freeze). Still frame: all four shown. No other example.
 */
const OCTETS = ["192", "168", "1", "25"];
const RESULTS: [string, string, string][] = [
  ["الشبكة", "192.168.1.0", "جزء الجهاز كلّه 0"],
  ["أول جهاز", "192.168.1.1", "الشبكة + 1"],
  ["آخر جهاز", "192.168.1.254", "البث − 1"],
  ["البث", "192.168.1.255", "جزء الجهاز 255"],
];
export default function SubnettingWalkthrough({ reducedMotion, ...svg }: LearningVisualProps) {
  return (
    <Frame {...svg} role="img" preserveAspectRatio="xMidYMid meet" viewBox="0 0 360 214">
      <Mid c="token" x={180} y={11} s={15}>192.168.1.25/24</Mid>
      <g data-part="ip">
        {OCTETS.map((v, i) => {
          const network = i < 3, x = (network ? 4 : 16) + i * 84;
          return (
            <g key={i} data-band={network ? "network" : "host"}>
              <Cell c={"octet " + (network ? "is-network" : "is-host")} x={x} y={26} w={80} h={34} r={6} t="token is-octet" s={17}>{v}</Cell>
            </g>
          );
        })}
      </g>
      {/* the prefix boundary: 24 network bits on its left, 8 host bits on its right */}
      <g data-part="prefix">
        <line x1={260} y1={22} x2={260} y2={86} strokeDasharray="4 3" style={{ stroke: "var(--eb-primary)", strokeWidth: 2 }} />
        <Mid x={128} y={75}>‏جزء الشبكة: 24 بت</Mid>
        <Mid x={310} y={75} f="success-tx">جزء الجهاز</Mid>
      </g>
      <g data-part="result">
        {RESULTS.map(([label, val, rule], i) => {
          const y = 92 + i * 30;
          return (
            <g key={label} data-result={label} opacity={reducedMotion ? 1 : 0}>
              {!reducedMotion && <Fade id={`sub${i}`} from="0" to="1" dur="0.5s" begin={i === 0 ? "0.5s" : `sub${i - 1}.end`} fill="freeze" />}
              <Box c="seg" x={4} y={y} w={352} h={26} r={5} />
              <Start c="token" x={14} y={y + 13} s={14}>{val}</Start>
              <End c="caption-svg" x={268} y={y + 13}>{rule}</End>
              <End x={346} y={y + 13}>{label}</End>
            </g>
          );
        })}
      </g>
    </Frame>
  );
}
