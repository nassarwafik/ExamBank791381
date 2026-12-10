// L3 (docs/enterprise-csharp-lab-live-plan.md §4; owner decisions 2026-12-10) — the C# editor's INTERACTIVE console, by replay: the
// pure rules (no React). The on-device lab runs the program from its start with the lines given so far and stops it where it asks for
// a line not given yet («awaiting-input», tools/csharp-lab/Lab.cs Interactive); the page shows an input line there, and the next line
// typed runs it again from its start with one line more. Practice only, on this device: never in an exam, never for grading.

/** An interactive run as the editor keeps it: the input box's text when the run began, the lines typed in the console since, whether
 *  the program waits for another line, where each line it read was read (how much it had printed then: the page echoes the line
 *  there, as a terminal does), and whether its output before the new line differs from the previous replay's (randomness, time). */
export type ConsoleRun = { box: string; typed: readonly string[]; waiting: boolean; at: readonly number[]; changed: boolean };

/** Most lines one console takes (each one is a replay of the whole program). */
export const CONSOLE_LINES_MAX = 200;
/** Longest line typed in the console. */
export const CONSOLE_LINE_MAX = 1000;

/** The program's input for a replay: the box's lines, then the lines typed — each line ended. */
export function consoleInput(box: string, typed: readonly string[]): string {
  const head = box === "" || box.endsWith("\n") ? box : box + "\n";
  return head + typed.map(l => l + "\n").join("");
}

/** The lines the program can read, in order: the box's lines (as ReadLine splits them), then the ones typed. */
export function consoleLines(box: string, typed: readonly string[]): string[] {
  const fromBox = box === "" ? [] : box.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
  return [...fromBox, ...typed];
}

/** The lab's `at` (how much had been printed when each line was read), or [] when it is not exactly that: whole numbers, never
 *  going back, within the output, one per line read. */
export function readAt(v: unknown, stdoutLength: number, read: number): number[] {
  if (!Array.isArray(v) || v.length !== read) return [];
  let last = 0;
  for (const x of v) {
    if (typeof x !== "number" || !Number.isInteger(x) || x < last || x > stdoutLength) return [];
    last = x;
  }
  return v as number[];
}

/** The console's text: the output, with each line the program read shown where it read it (`typed: true`). Without `at`, the output. */
export function echoSegments(stdout: string, at: readonly number[], lines: readonly string[]): { text: string; typed: boolean }[] {
  if (at.length === 0 || at.length > lines.length) return stdout ? [{ text: stdout, typed: false }] : [];
  const out: { text: string; typed: boolean }[] = [];
  let from = 0;
  at.forEach((to, i) => {
    if (to > from) out.push({ text: stdout.slice(from, to), typed: false });
    out.push({ text: lines[i] + "\n", typed: true });
    from = to;
  });
  if (from < stdout.length) out.push({ text: stdout.slice(from), typed: false });
  return out;
}

/** A replay printed something else before it reached the new line: the program is not the same from one run to the next. */
export const outputChanged = (before: string, after: string): boolean => !after.startsWith(before);
