import type { EditorEngineLoader } from "../coding/editor/editorEngine";

// L4 (docs/enterprise-csharp-lab-live-plan.md §3) — the ONE dynamic edge to the C# studio's engine (the one with completion). Only
// the C# editor's studio passes it to CodingEditor, and only where its runner can complete; an exam's editor never sees it.
export const studioEngineLoader: EditorEngineLoader = () => import("../coding/editor/monacoStudioEngine").then(m => m.monacoStudioEngine);
