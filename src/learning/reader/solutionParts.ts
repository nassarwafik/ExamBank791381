// CS4 — the shape of a worked solution at the end of an explanation (written by scripts/bagrut-course/899371b/extra.mjs): «### title» lines, text,
// and ```csharp fences. Pure.
export interface SolutionPart { kind: "title" | "text" | "code"; text: string }
const START = "\n\n### ";

/** The explanation's own text, and the worked solution after it (empty when it has none, or when what follows holds no program). */
export function splitSolution(explanation: string): { text: string; solution: string } {
  const at = explanation.indexOf(START);
  if (at < 0 || !explanation.includes("\n```csharp\n", at)) return { text: explanation, solution: "" };
  return { text: explanation.slice(0, at), solution: explanation.slice(at + 2) };
}
export function solutionParts(solution: string): SolutionPart[] {
  const parts: SolutionPart[] = [];
  let text: string[] = [], code: string[] | null = null;
  const flush = () => { const t = text.join("\n").trim(); if (t) parts.push({ kind: "text", text: t }); text = []; };
  for (const line of solution.split("\n")) {
    if (code) { if (line === "```") { parts.push({ kind: "code", text: code.join("\n") }); code = null; } else code.push(line); }
    else if (line === "```csharp") { flush(); code = []; }
    else if (line.startsWith("### ")) { flush(); parts.push({ kind: "title", text: line.slice(4) }); }
    else text.push(line);
  }
  if (code) parts.push({ kind: "code", text: code.join("\n") });   // a fence never closed: its lines are still shown
  flush();
  return parts;
}
