// L4 (docs/enterprise-csharp-lab-live-plan.md §3; owner decisions 2026-12-10) — the C# STUDIO's Monaco engine: the exam's engine
// (monacoEngine.ts: the same Monaco, contributions, languages and worker, loaded first and unchanged) PLUS Monaco's suggest
// contribution, made into an engine whose editors take a completer (createMonacoEngine's `completion`). Reached ONLY through the
// dynamic import() in src/studentTools/studioEngineLoader.ts, which only the C# editor's studio passes to CodingEditor — never the
// coding question's chunks of an exam (the production bundle guard, scripts/check-bundle-budget.mjs, proves both). Names from the
// on-device compiler only: no word-based list, no snippet, no ghost text, no signature help, no hover.
import * as monaco from "monaco-editor/editor/editor.api.js";
import "./monacoEngine";
import { editorContributions, examContributionIds, type ContributionEntry } from "./monacoStudioBaseline";   // AFTER the exam's engine, BEFORE suggest
import "monaco-editor/editor/contrib/suggest/browser/suggestController.js";
import { ISuggestMemoryService, SuggestMemoryService } from "monaco-editor/editor/contrib/suggest/browser/suggestMemory.js";
import { StandaloneServices } from "monaco-editor/editor/standalone/browser/standaloneServices.js";
import { StandaloneEditor } from "monaco-editor/editor/standalone/browser/standaloneCodeEditor.js";
import { ServiceCollection } from "monaco-editor/platform/instantiation/common/serviceCollection.js";
import { SyncDescriptor } from "monaco-editor/platform/instantiation/common/descriptors.js";
import { createMonacoEngine, type MonacoLike } from "./monacoAdapter";

// Monaco's editor contributions are GLOBAL: once the suggest module is loaded, every editor created afterwards would get its
// controller (and the snippet controller it brings) — an exam's editor created later on the same page included. So what the suggest
// module added is taken out of the global list at once, and given back ONLY while a studio editor is being constructed (the
// constructor reads the list synchronously): every other editor — an exam's above all — keeps exactly the exam engine's set
// (CI run 48613652897: a tool bar editor made after the studio failed on the suggest controller).
export const STUDIO_ONLY_CONTRIBUTIONS: readonly ContributionEntry[] = editorContributions.filter(c => !examContributionIds.has(c.id));
for (const c of STUDIO_ONLY_CONTRIBUTIONS) editorContributions.splice(editorContributions.indexOf(c), 1);
if (!STUDIO_ONLY_CONTRIBUTIONS.some(c => c.id === "editor.contrib.suggestController")) throw new Error("the suggest contribution was not found");

// Monaco's standalone services are set up ONCE, by the page's first editor, from the services registered by then; the suggest
// controller needs one more (ISuggestMemoryService). The studio's editors are made as monaco.editor.create makes them, but by a child
// of the page's services that adds that one service (CI run 48601746866: a page whose first editor was an exam's).
let studioServices: { createInstance(ctor: unknown, ...args: unknown[]): unknown } | null = null;
function createStudioEditor(host: HTMLElement, options: Record<string, unknown>) {
  studioServices ??= StandaloneServices.initialize({}).createChild(new ServiceCollection([ISuggestMemoryService, new SyncDescriptor(SuggestMemoryService)]));
  editorContributions.push(...STUDIO_ONLY_CONTRIBUTIONS);
  try { return studioServices.createInstance(StandaloneEditor, host, options); }
  finally { for (const c of STUDIO_ONLY_CONTRIBUTIONS) { const i = editorContributions.indexOf(c); if (i >= 0) editorContributions.splice(i, 1); } }
}

const studioMonaco = { ...monaco, editor: { ...monaco.editor, create: createStudioEditor } };
export const monacoStudioEngine = createMonacoEngine(studioMonaco as unknown as MonacoLike, { completion: true });
