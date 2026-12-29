// CS4 — in the Reader's first load, so only this: the explanation's own text, and the worked solution after it (its view is SolutionText, loaded when needed).
export function splitSolution(explanation: string): { text: string; solution: string } {
  const at = explanation.includes("\n```csharp\n") ? explanation.indexOf("\n\n### ") : -1;
  return at < 0 ? { text: explanation, solution: "" } : { text: explanation.slice(0, at), solution: explanation.slice(at + 2) };
}
