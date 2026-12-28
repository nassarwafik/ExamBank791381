// H2-1 — the only door to the flat editor's tools (./tools). A failed load is an Arabic message in the editor's own error line, never a
// reload of the page (lazyWithRetry's recovery): the open exam may hold unsaved work.
export const FLAT_TOOLS_ERROR_TEXT = "تعذر تحميل أداة التحرير. تحقق من الاتصال وأعد المحاولة، أو احفظ عملك ثم أعد تحميل الصفحة.";

export async function loadFlatExamTools() {
  try { return await import("./tools"); }
  catch { throw new Error(FLAT_TOOLS_ERROR_TEXT); }
}
