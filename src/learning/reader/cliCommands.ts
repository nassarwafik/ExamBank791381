// SNET3 (docs/enterprise-snet3-cisco-reference.md) — what «نسخ الأوامر» copies from a CLI listing: the COMMANDS alone. The listing shows the prompt
// («R1(config)# »), a printed line number («① ») and comment lines («! …»); pasted into a real CLI those are errors, so they are left out. Pure.

const NUMBER = /^[\u2460-\u2473]\s*/;
const PROMPT = /^(?:[A-Za-z][\w.-]*(?:\([\w-]+\))?[#>]|\([\w-]+\)#|[A-Z]:\\>)\s*/;

/** The commands of a listing, one per line, without prompts, line numbers, comments and empty lines. */
export function commandsOnly(code: string): string {
  return code.split("\n")
    .map(line => line.replace(/[\u200e\u200f\u2066-\u2069]/g, "").trim().replace(NUMBER, "").replace(PROMPT, "").trim())
    .filter(line => line !== "" && !line.startsWith("!"))
    .join("\n");
}
