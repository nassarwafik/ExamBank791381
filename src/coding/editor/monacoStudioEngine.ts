// L4 (docs/enterprise-csharp-lab-live-plan.md §3; owner decisions 2026-12-10) — the C# STUDIO's Monaco engine: the exam's engine
// (monacoEngine.ts: the same Monaco, contributions, languages and worker, loaded first and unchanged) PLUS Monaco's suggest
// contribution, made into an engine whose editors take a completer (createMonacoEngine's `completion`). Reached ONLY through the
// dynamic import() in src/studentTools/studioEngineLoader.ts, which only the C# editor's studio passes to CodingEditor — never the
// coding question's chunks of an exam (the production bundle guard, scripts/check-bundle-budget.mjs, proves both). Names from the
// on-device compiler only: no word-based list, no snippet, no ghost text, no signature help, no hover.
import * as monaco from "monaco-editor/editor/editor.api.js";
import "./monacoEngine";
import "monaco-editor/editor/contrib/suggest/browser/suggestController.js";
import { ISuggestMemoryService, SuggestMemoryService } from "monaco-editor/editor/contrib/suggest/browser/suggestMemory.js";
import { StandaloneServices } from "monaco-editor/editor/standalone/browser/standaloneServices.js";
import { StandaloneEditor } from "monaco-editor/editor/standalone/browser/standaloneCodeEditor.js";
import { ServiceCollection } from "monaco-editor/platform/instantiation/common/serviceCollection.js";
import { SyncDescriptor } from "monaco-editor/platform/instantiation/common/descriptors.js";
import { createMonacoEngine, type MonacoLike } from "./monacoAdapter";

// Monaco's standalone services are set up ONCE, by the page's first editor, from the services registered by then. The suggest
// contribution needs one more (ISuggestMemoryService, registered when its module loads). A page whose first editor was the exam
// engine's (the tool bar's editor, a coding question) set them up before this module loaded, and the studio's editor then failed
// to start ("SuggestController depends on UNKNOWN service ISuggestMemories"; CI run 48601746866). So the studio's editors are made
// as monaco.editor.create makes them, but by a child of the page's services that adds that one service. Every other editor,
// an exam's above all, is untouched.
let studioServices: { createInstance(ctor: unknown, ...args: unknown[]): unknown } | null = null;
function createStudioEditor(host: HTMLElement, options: Record<string, unknown>) {
  studioServices ??= StandaloneServices.initialize({}).createChild(new ServiceCollection([ISuggestMemoryService, new SyncDescriptor(SuggestMemoryService)]));
  return studioServices.createInstance(StandaloneEditor, host, options);
}

const studioMonaco = { ...monaco, editor: { ...monaco.editor, create: createStudioEditor } };
export const monacoStudioEngine = createMonacoEngine(studioMonaco as unknown as MonacoLike, { completion: true });
