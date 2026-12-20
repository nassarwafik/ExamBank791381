import { promptText } from "./questionContent";
import { isCheckboxTableText, parseTable } from "./legacyTableSemantics";

type Advice = { line: number; replacement: string | null };

// Inspect the plain fallback only. Never write to a draft or change the legacy renderer.
export function promptVisibility(text: string): Advice | null {
  if (typeof text !== "string" || !text.includes("\n|") || promptText(text) === text) return null;
  const lines = text.split(/\r?\n/);
  const cut = lines.findIndex((line, i) => i > 0 && line.startsWith("|"));
  const table = parseTable(text);
  const row = (line: string) => line.trim().startsWith("|") && line.trim().endsWith("|");
  const manual = { line: cut + 1, replacement: null };
  let replacement: string;
  let line = cut + 1;

  if (!table) {
    // Join just one continuation, with its preceding line visible for teacher review.
    const part = lines[cut];
    // Joining a line after a comment can silently turn the continuation into a comment.
    const previous = lines[cut - 1];
    if (previous.includes("//") || previous.includes("#") || previous.trimStart().startsWith("!")) return manual;
    if (!previous.trim() || lines.slice(cut + 1).some(s => s.startsWith("|"))) return manual;
    if (!/^\|(?:\||[ \t]*(?:include|exclude|section|begin)\b)/i.test(part) && !row(part)) return manual;
    replacement = text.replace(/\r?\n\|/, " |");
  } else {
    // Preserve a complete contiguous table byte-for-byte. Never reorder interleaved rows.
    const first = lines.findIndex(row);
    if (first > cut || !row(lines[cut])) return manual;
    const extra = lines.findIndex((s, i) => i > first && s.trim() && !row(s));
    if (extra < 0) return null;
    line = extra + 1;
    if (lines.slice(extra).some(s => row(s) || s.trim().startsWith("|"))) return { line, replacement: null };
    const newline = text.includes("\r\n") ? "\r\n" : "\n";
    if (lines.join(newline) !== text || !lines[first].startsWith("|")) return { line, replacement: null };
    const tail = lines.slice(extra);
    replacement = [...lines.slice(0, first), ...tail, ...lines.slice(first, extra)].join(newline);
    if (!promptText(replacement).includes(tail.join(newline).trim())) return { line, replacement: null };
  }

  if (JSON.stringify(parseTable(replacement)) !== JSON.stringify(table) ||
      isCheckboxTableText(text) !== isCheckboxTableText(replacement) ||
      (!table && promptText(replacement) !== replacement)) return { line, replacement: null };
  return { line, replacement };
}
