// L4 — evaluated by monacoStudioEngine.ts AFTER the exam's engine (./monacoEngine) and BEFORE Monaco's suggest contribution: the
// editor contributions every editor gets (the exam's set), so that the studio engine can tell which ones the suggest list added.
import { Registry } from "monaco-editor/platform/registry/common/platform.js";

export type ContributionEntry = { id: string };
export const editorContributions = (Registry.as("editor.contributions") as { editorContributions: ContributionEntry[] }).editorContributions;
export const examContributionIds: ReadonlySet<string> = new Set(editorContributions.map(c => c.id));
