// H2-1 — the flat editor's on-demand tools, as ONE chunk: App loads it through ./loadTools only (a teacher with an exam or the templates
// open), so the sign-in page and the student never download it. The bundle guard and src/flatExam/lazyTools.h21.test.tsx check both.
export type ApiRequest = <T>(url: string, options?: RequestInit) => Promise<T>;
export type AiProvider = "glm" | "qwen" | "qwenplus" | "openai";

export { downloadAiExport } from "./exportForAi";
export { requestAiQuestion, requestBankQuestion, requestTypeConversion } from "./questionActions";
export { repairExam } from "./autoFix";
export { createExamFromTemplate } from "./templates";
export { analyzeExamInstruction, applyExamOperations } from "./examInstruction";
