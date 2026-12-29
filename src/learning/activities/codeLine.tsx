import type { ReactNode } from "react";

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
/** A negative number among Arabic words keeps its sign on its left («ارتفاع شجرة فارغة -1»); `1-` typed for the page stays as typed. */
const signed = (words: string): ReactNode => words.split(/((?<![^\s(=،:])-\d+)/).map((t, i) => (i % 2 ? <bdi key={i} dir="ltr">{t}</bdi> : t));
/** The words of an Arabic comment read right to left, also when they start with a name («k يعدّ الدورات»); a method's name before a colon
 *  («IsMagic: هل …») stays beside the `//`. A comment that is mostly code keeps the direction of its first letter. */
export function codeLine(line: string): ReactNode {
  const at = commentAt(line);
  if (at < 0 || !ARABIC.test(line.slice(at))) return line || " ";
  const from = at + (/^\w+: +/.exec(line.slice(at))?.[0].length ?? 0), words = line.slice(from);
  const arabic = (words.match(/[\u0600-\u06FF]/g) ?? []).length > (words.match(/[A-Za-z]/g) ?? []).length;
  return <>{line.slice(0, from)}<bdi dir={arabic ? "rtl" : undefined}>{signed(words)}</bdi></>;
}
