// CS4 — in the Reader's first load, so only this: the explanation's own text, and the worked solution after it (its view is SolutionText, loaded when needed).
const START = "\n\n### ";

/** The explanation's own text, and the worked solution after it (empty when it has none, or when what follows holds no program). */
export function splitSolution(explanation: string): { text: string; solution: string } {
  const at = explanation.indexOf(START);
  if (at < 0 || !explanation.includes("\n```csharp\n", at)) return { text: explanation, solution: "" };
  return { text: explanation.slice(0, at), solution: explanation.slice(at + 2) };
}
