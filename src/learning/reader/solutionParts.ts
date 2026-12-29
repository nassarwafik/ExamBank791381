// CS4 — the shape of a worked solution at the end of an explanation (written by scripts/bagrut-course/899371b/extra.mjs): «### title» lines, text,
// ```csharp fences and lines of cases. Pure.
/** `rows`: a table of cases, one line per case, its cells parted by a tab. */
export type SolutionPart = { kind: "title" | "text" | "code"; text: string } | { kind: "cases"; rows: string[][] };
export function solutionParts(solution: string): SolutionPart[] {
  const parts: SolutionPart[] = [];
  let text: string[] = [], code: string[] | null = null;
  const flush = () => { const t = text.join("\n").trim(); if (t) parts.push({ kind: "text", text: t }); text = []; };
  for (const line of solution.split("\n")) {
    if (code) { if (line === "```") { parts.push({ kind: "code", text: code.join("\n") }); code = null; } else code.push(line); }
    else if (line === "```csharp") { flush(); code = []; }
    else if (line.startsWith("### ")) { flush(); parts.push({ kind: "title", text: line.slice(4) }); }
    else if (line.includes("\t")) {
      flush();
      const last = parts[parts.length - 1], row = line.split("\t");
      if (last?.kind === "cases") last.rows.push(row); else parts.push({ kind: "cases", rows: [row] });
    }
    else text.push(line);
  }
  if (code) parts.push({ kind: "code", text: code.join("\n") });   // a fence never closed: its lines are still shown
  flush();
  return parts;
}
