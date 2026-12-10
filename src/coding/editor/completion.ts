// L4 (docs/enterprise-csharp-lab-live-plan.md §3; owner decisions 2026-12-10) — the shape of COMPLETION in the C# studio, with no
// imports at all (the on-device lab's client and the studio engine share it; neither pulls the other in). An exam never completes:
// its engine (monacoEngine.ts) has no completion machinery and is never given a completer.

/** One name completion offers: the name, its kind, and how the compiler shows it. */
export const COMPLETION_KINDS = ["local", "parameter", "field", "constant", "enumMember", "property", "event", "method", "typeParameter", "class", "struct", "interface", "enum", "delegate", "namespace", "other"] as const;
export type CompletionKind = (typeof COMPLETION_KINDS)[number];
export type CompletionEntry = { label: string; kind: CompletionKind; detail: string };
/** The names at a place of the text (1-based line and column of `text`, the editor's text at that moment), or null (none to offer). */
export type Completer = (line: number, column: number, text: string) => Promise<readonly CompletionEntry[] | null>;
