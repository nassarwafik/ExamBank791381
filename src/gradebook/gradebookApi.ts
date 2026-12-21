// Class gradebook — the teacher UI's calls to /api/class-gradebook. Errors are TeacherHttpError (status + server code) from the shared
// teacher fetch; the caller decides what a 409 STALE_SCHEME means for the page.
import { teacherFetchJson } from "../teacherFetch";
import type { GbGradebook, GbSchemeSaved, GbSources, GbCategory, GbEntryItem, GbEntriesSaved, GbApprovalSaved, GbCopyClasses, GbCopyProposal, GbAiProposalReply, GbAiEditReply, GbAiCurrent } from "./types";

const URL_BASE = "/api/class-gradebook";

export function loadGradebook(token: string, classId: string): Promise<GbGradebook> {
  return teacherFetchJson<GbGradebook>(token, URL_BASE + "?classId=" + encodeURIComponent(classId), {}, "تعذر تحميل سجل العلامات.");
}

export function loadSources(token: string, classId: string): Promise<GbSources> {
  return teacherFetchJson<GbSources>(token, URL_BASE + "?classId=" + encodeURIComponent(classId) + "&resource=sources", {}, "تعذر تحميل الواجبات والمشاريع.");
}

/** Saves the scheme over the version it was opened from (`etag`; null for a new scheme). A different stored version is a 409. */
export function saveScheme(token: string, classId: string, etag: string | null, scheme: { categories: GbCategory[] }): Promise<GbSchemeSaved> {
  return teacherFetchJson<GbSchemeSaved>(token, URL_BASE, { method: "POST", body: JSON.stringify({ action: "scheme.save", classId, etag, scheme }) }, "تعذر حفظ مخطط العلامات.");
}

/** GB5 — saves manual scores and excused / zero decisions. Each item carries the value the teacher saw (`expected`): a cell changed
 *  elsewhere meanwhile is returned in `stale` and kept on the server; a 409 STALE_ENTRIES means none applied. */
export function saveEntries(token: string, classId: string, items: GbEntryItem[]): Promise<GbEntriesSaved> {
  return teacherFetchJson<GbEntriesSaved>(token, URL_BASE, { method: "POST", body: JSON.stringify({ action: "entries.save", classId, items }) }, "تعذر حفظ العلامات.");
}

/** GB6 — approve one part (categoryId) or, with null, the final mark, over the scheme revision the teacher saw. The server refuses an
 *  incomplete or unreleased part (409 PART_NOT_READY / FINAL_NOT_READY, with the reasons) and a stale revision (409 STALE_SCHEME). */
export function approve(token: string, classId: string, categoryId: string | null, schemeRevision: number): Promise<GbApprovalSaved> {
  const body = categoryId === null ? { action: "final.approve", classId, schemeRevision } : { action: "part.approve", classId, categoryId, schemeRevision };
  return teacherFetchJson<GbApprovalSaved>(token, URL_BASE, { method: "POST", body: JSON.stringify(body) }, "تعذر الاعتماد.");
}

/** GB6 — reopen an approved part (categoryId) or, with null, the final mark; the reason is recorded in the history and the audit. */
export function reopen(token: string, classId: string, categoryId: string | null, reason: string): Promise<GbApprovalSaved> {
  const body = categoryId === null ? { action: "final.reopen", classId, reason } : { action: "part.reopen", classId, categoryId, reason };
  return teacherFetchJson<GbApprovalSaved>(token, URL_BASE, { method: "POST", body: JSON.stringify(body) }, "تعذرت إعادة الفتح.");
}

/** GB8 — this teacher's other classes that have a scheme (archived ones too). */
export function loadCopyClasses(token: string, classId: string): Promise<GbCopyClasses> {
  return teacherFetchJson<GbCopyClasses>(token, URL_BASE + "?classId=" + encodeURIComponent(classId) + "&resource=copy-classes", {}, "تعذر تحميل الصفوف.");
}
/** GB8 — another class's scheme proposed for this class (nothing is saved). */
export function loadCopy(token: string, classId: string, fromClassId: string): Promise<GbCopyProposal> {
  return teacherFetchJson<GbCopyProposal>(token, URL_BASE + "?classId=" + encodeURIComponent(classId) + "&resource=copy&from=" + encodeURIComponent(fromClassId), {}, "تعذر نسخ المخطط.");
}

/** GB10 — the AI's proposal of a scheme from the teacher's description (nothing is saved). `ok: false` = the description held no scheme. */
export function proposeSchemeWithAi(token: string, classId: string, description: string): Promise<GbAiProposalReply> {
  return teacherFetchJson<GbAiProposalReply>(token, "/api/gradebook-scheme-ai", { method: "POST", body: JSON.stringify({ classId, description }) }, "تعذر بناء المخطط بالذكاء الاصطناعي.");
}

/** GB10c — the AI's changes to the current draft from the teacher's description (nothing is saved; the page applies them). */
export function editSchemeWithAi(token: string, classId: string, description: string, current: GbAiCurrent): Promise<GbAiEditReply> {
  return teacherFetchJson<GbAiEditReply>(token, "/api/gradebook-scheme-ai", { method: "POST", body: JSON.stringify({ classId, description, mode: "edit", current }) }, "تعذر تعديل المخطط بالذكاء الاصطناعي.");
}

export type GbSchemeRepair = {
  classId: string;
  etag: string;
  changes: { index: number; code: "CATEGORY_ID_DUPLICATE" }[];
  scheme: { categories: GbCategory[] };
};

export function previewSchemeRepair(token: string, classId: string): Promise<GbSchemeRepair> {
  return teacherFetchJson<GbSchemeRepair>(token, URL_BASE + "?classId=" + encodeURIComponent(classId) + "&resource=scheme-repair", {}, "تعذّرت معاينة الإصلاح.");
}
