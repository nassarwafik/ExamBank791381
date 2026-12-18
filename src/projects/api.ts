import { teacherFetchBlob, teacherFetchJson } from "../teacherFetch";

// Teacher-side fetch wrapper for the generic Project Tracker API (route /api/project-tracker): x-builder-token + Bearer,
// JSON in/out, throw on !ok. Batch 5 (F1): built on teacherFetch (an expired session signs the teacher out; Arabic text only).
export function projectApi<T>(token: string, url: string, options: RequestInit = {}): Promise<T> {
  return teacherFetchJson<T>(token, url, options);
}

// GET helper: /api/project-tracker?projectCode=..&resource=..&...extra
export function trackerGet<T>(token: string, projectCode: string, resource: string, params: Record<string, string> = {}): Promise<T> {
  const qs = new URLSearchParams({ projectCode, resource, ...params });
  return projectApi<T>(token, "/api/project-tracker?" + qs.toString());
}

// GET helper for a protected file (a student's exam-form image): the bytes, read with the teacher's session.
export function trackerGetBlob(token: string, projectCode: string, resource: string, params: Record<string, string> = {}): Promise<Blob> {
  const qs = new URLSearchParams({ projectCode, resource, ...params });
  return teacherFetchBlob(token, "/api/project-tracker?" + qs.toString(), "تعذر تحميل الصورة.");
}

// POST helper: body always carries projectCode.
export function trackerPost<T>(token: string, projectCode: string, body: Record<string, unknown>): Promise<T> {
  return projectApi<T>(token, "/api/project-tracker", { method: "POST", body: JSON.stringify({ projectCode, ...body }) });
}

// Phase PN1 — the teacher's project reminder (docs/enterprise-project-notices-pn1.md): no list = the whole class; the answer
// carries counts only. One helper for the class toolbar's «ذكّر الطلاب» and the profile's «ذكّر بالمشروع».
export type RemindCounts = { sent?: number; nothing?: number; alreadySent?: number; notMember?: number; failed?: number };
export function remindStudents(token: string, projectCode: string, classId: string, studentIds?: string[] | null): Promise<RemindCounts> {
  return trackerPost<RemindCounts>(token, projectCode, { action: "students.remind", classId, ...(studentIds ? { studentIds } : {}) });
}
