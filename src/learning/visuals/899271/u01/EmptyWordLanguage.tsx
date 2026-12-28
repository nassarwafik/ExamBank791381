import type { LearningVisualProps } from "../../types";
import { line, say } from "../parts";

/** EDU-04 unit 1 — ε is a word of length 0, {ε} a language with one word, ∅ a language with no word. Static. */
export default function EmptyWordLanguage({ ariaLabel, className = "" }: LearningVisualProps) {
  return (
    <svg className={"eb-visual " + className} viewBox="0 0 380 146" role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {line("M288 44h44v44h-44Z", "link", { strokeDasharray: "5 5" })}
      {["", "ε"].map((w, i) => <g key={i}><ellipse className="eb-visual-zone is-inner" cx={70 + i * 120} cy="66" rx="50" ry="30" />{say("token", 70 + i * 120, 72, w, 18)}</g>)}
      {["∅", "{ε}", "ε"].map((w, i) => say("row-label", 70 + i * 120, 28, w))}
      {["لغة بلا كلمات", "لغة فيها كلمة واحدة", "كلمة بلا رموز"].map((w, i) => say("part-label", 70 + i * 120, 116, w))}
      {["ولا حتى ε", "هي ε", "طولها 0"].map((w, i) => say("meta", 70 + i * 120, 136, w))}
    </svg>
  );
}
