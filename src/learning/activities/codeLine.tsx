import { Fragment, type ReactNode } from "react";

// DS5 (docs/enterprise-ds5-ui.md) — one line of a C# listing. The listing reads left to right; an Arabic comment that holds a name or a
// number («نفحص x أو نجمعه») would then have its words in the wrong order. The words after `//` are isolated in a run of their own
// direction. The text of the line is unchanged, so a copy or a screen reader gets the program as it is.
const ARABIC = /[\u0600-\u06FF]/;

/** Where the comment's words start (after `//` and its blanks), or -1. A `//` inside a string or a character is not a comment. */
export function commentAt(line: string): number {
  let quote = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) { if (c === "\\") i++; else if (c === quote) quote = ""; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === "/" && line[i + 1] === "/") { i += 2; while (line[i] === " " || line[i] === "/") i++; return i < line.length ? i : -1; }
  }
  return -1;
}
/** DS6: in a narrow panel a long call breaks after a dot or a bracket, not inside a name. The text itself is unchanged. */
const softBreaks = (code: string): ReactNode => code.split(/(?<=\.)|(?<=\()(?!\))/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>);
/** A negative number among Arabic words keeps its sign on its left («ارتفاع شجرة فارغة -1»); `1-` typed for the page stays as typed,
 *  and so does a number that belongs to code («x = -1»), which must not be cut from it. */
const signed = (words: string): ReactNode => words.split(/((?<=^\(?|[\u0600-\u06FF]:?\s+\(?)-\d+)/).map((t, i) => (i % 2 ? <bdi key={i} dir="ltr">{t}</bdi> : t));
/** The words of an Arabic comment read right to left, also when they start with a name («k يعدّ الدورات»); a method's name before a colon
 *  («IsMagic: هل …») stays beside the `//`. A comment that is mostly code keeps the direction of its first letter. */
export function codeLine(line: string, soft = false): ReactNode {
  const at = commentAt(line);
  if (at < 0 || !ARABIC.test(line.slice(at))) return line ? (soft ? softBreaks(line) : line) : " ";
  const from = at + (/^\w+: +/.exec(line.slice(at))?.[0].length ?? 0), words = line.slice(from);
  const arabic = (words.match(/[\u0600-\u06FF]/g) ?? []).length > (words.match(/[A-Za-z]/g) ?? []).length;
  return <>{soft ? softBreaks(line.slice(0, from)) : line.slice(0, from)}<bdi dir={arabic ? "rtl" : undefined}>{signed(words)}</bdi></>;
}

/** The blanks a line starts with. A listing that draws them as a margin keeps them in the text (`.learning-trace-indent`, without width),
 *  so a copied program keeps its indentation. */
export const leading = (line: string) => line.slice(0, line.length - line.trimStart().length);
/**
 * DS6: the indentation of every line of a listing whose lines wrap. In a wide panel it is the program's own; in a narrow one the levels
 * share a third of the width, so the code keeps its room and a deeper line still always starts further in.
 */
export function lineIndents(lines: string[]): string[] {
  const depth = lines.map(l => (l.trim() ? leading(l).replace(/\t/g, "    ").length : 0));
  const levels = [...new Set(depth)].filter(d => d > 0).sort((a, b) => a - b);
  return depth.map(d => (d ? `min(${d}ch, ${Math.round(((levels.indexOf(d) + 1) / levels.length) * Math.min(35, levels.length * 8) * 10) / 10}%)` : "0"));
}
