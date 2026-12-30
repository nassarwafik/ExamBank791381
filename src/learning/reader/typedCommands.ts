const PROMPT = /^\s*(?:[\u2460-\u2473✓]\s*|\d+\.\s*)?(?:[A-Za-z]:\\[^>]*|[A-Za-z][\w.-]*)?\s?(?:\([\w-]+\)\s?)?[>#]\s?(\S.*)$/;

/**
 * NET6 (docs/enterprise-net6a-copy-commands.md) — what a learner types from a command listing: the lines the book prints after a prompt
 * («② Switch(config)# vlan 10» → «vlan 10»), never the device's output between them. Empty when there is nothing worth a button: a listing
 * without a prompt (it may be an output),
 * one command shown for its output, or one that is not
 * typed as it stands: a blank to fill in, the book's shorthand of several commands on a line («vlan 10 / name SALES»), or a question's
 * numbered options («1. … 2. …»).
 */
export function typedCommands(code: string): string {
  const lines = code.split("\n").filter(l => l.trim());
  const typed = lines.flatMap(l => PROMPT.exec(l)?.[1].trimEnd() ?? []);
  if (/_{3}| \/ |^\s*[2-9]\./m.test(code) || (typed.length < 2 && typed.length < lines.length)) return "";
  return typed.join("\n");
}
