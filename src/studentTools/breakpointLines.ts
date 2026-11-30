// CE8b (docs/enterprise-csharp-editor-review-ce.md §18) — a breakpoint belongs to its LINE OF CODE, not to a number: when the program
// is edited, each breakpoint follows its line. Pure (no React): the editor calls it on every change of the program.
//   The lines before the first changed line and after the last changed line are the same lines: one before keeps its number, one
//   after moves by the number of lines added or removed. One in the changed part stays while that part still reaches it (a line
//   typed into; a line split in two keeps it on its first part) and goes when its line was removed.

export function followLines(before: string, after: string, lines: ReadonlySet<number>): ReadonlySet<number> {
  if (before === after || lines.size === 0) return lines;
  const a = before.split("\n"), b = after.split("\n");
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const shift = b.length - a.length;
  const next = new Set<number>();
  for (const line of lines) {
    const moved = line <= head ? line : line > a.length - tail ? line + shift : line <= b.length - tail ? line : null;
    if (moved !== null && moved >= 1 && moved <= b.length) next.add(moved);
  }
  return next.size === lines.size && [...next].every(l => lines.has(l)) ? lines : next;
}
