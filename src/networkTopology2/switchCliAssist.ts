// CLI-R1 — Tab completion and context help («?») for the switch CLI (grammar 2). The engine is the generic, view-only cliAssist.ts
// (CLI-R2); these two names are the switch instance, kept for the switch terminal's tests.
import { switchAssist, type TabResult } from "./cliAssist";

export type { TabResult };
export const completeSwitchLine = (line: string, mode: string): TabResult => switchAssist.complete(line, mode);
export const switchContextHelp = (line: string, mode: string): string[] => switchAssist.help(line, mode);
