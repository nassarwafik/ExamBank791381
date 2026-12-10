// L4 (docs/enterprise-csharp-lab-live-plan.md §3; owner decisions 2026-12-10) — the C# STUDIO's Monaco engine: the exam's engine
// (monacoEngine.ts: the same Monaco, contributions, languages and worker, loaded first and unchanged) PLUS Monaco's suggest
// contribution, made into an engine whose editors take a completer (createMonacoEngine's `completion`). Reached ONLY through the
// dynamic import() in src/studentTools/studioEngineLoader.ts, which only the C# editor's studio passes to CodingEditor — never the
// coding question's chunks of an exam (the production bundle guard, scripts/check-bundle-budget.mjs, proves both). Names from the
// on-device compiler only: no word-based list, no snippet, no ghost text, no signature help, no hover.
import * as monaco from "monaco-editor/editor/editor.api.js";
import "./monacoEngine";
import "monaco-editor/editor/contrib/suggest/browser/suggestController.js";
import { createMonacoEngine, type MonacoLike } from "./monacoAdapter";

export const monacoStudioEngine = createMonacoEngine(monaco as unknown as MonacoLike, { completion: true });
