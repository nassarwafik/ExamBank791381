// Batch 5 (F1/F2) — the ONE JSON request helper of the teacher pages that are not under TeacherPlatform / App (assignments,
// review, bank, projects, dashboard, import, audit, smart import). Before, each page had its own copy that parsed the body
// before looking at the status and showed whatever the server or the browser said: an expired session left the teacher in
// the app with the English "Unauthorized", a gateway HTML page surfaced "Unexpected token '<'", a dropped connection
// "Failed to fetch". Now:
//   • a network failure, a non-JSON body and an English (or missing) server message become Arabic text;
//   • a 401 announces the expired session once (TEACHER_SESSION_EXPIRED_EVENT, handled by App: the teacher is signed out)
//     and fails with the Arabic session-expired text;
//   • an unexpected status keeps its tracking code (lib/requestTrace).
import { withTrackingCode } from "./lib/requestTrace";
import { NETWORK_ERROR_TEXT, UNEXPECTED_RESPONSE_TEXT, userFacingMessage } from "./userFacingErrors";

export const TEACHER_SESSION_EXPIRED_EVENT = "eb:teacher-session-expired";
export const SESSION_EXPIRED_TEXT = "انتهت صلاحية الجلسة. سجّل الدخول من جديد ثم أعد المحاولة.";

export class TeacherHttpError extends Error {
  readonly status: number;
  /** The server's machine-readable error code when it sends one (QA-7: "REVIEW_STALE", "STUDENT_STALE", …), else "". */
  readonly code: string;
  constructor(message: string, status: number, code = "") {
    super(message);
    this.name = "TeacherHttpError";
    this.status = status;
    this.code = code;
  }
}
/** QA-7 — true for a 409 the server refused because the edited document changed since this page loaded it. */
export const isStaleEdit = (e: unknown, code: string): boolean => e instanceof TeacherHttpError && e.status === 409 && e.code === code;

/**
 * Tells the app shell that the session of this token ended (App signs the teacher out, unless another session has replaced it since: a
 * late 401 must not end the next teacher's). Never throws.
 */
export function announceTeacherSessionExpired(token: string): void {
  try { window.dispatchEvent(new CustomEvent(TEACHER_SESSION_EXPIRED_EVENT, { detail: { token } })); } catch { /* no window (tests / SSR) */ }
}

/** The token whose session the event reports as ended; "" when it does not say. */
export const expiredSessionToken = (event: Event): string => (event as CustomEvent<{ token?: string } | null>).detail?.token || "";

const isBinaryBody = (body: BodyInit | null | undefined) =>
  body instanceof ArrayBuffer || (typeof Blob !== "undefined" && body instanceof Blob) || (typeof FormData !== "undefined" && body instanceof FormData);

export async function teacherFetchJson<T>(token: string, url: string, options: RequestInit = {}, fallback = "حدث خطأ."): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!isBinaryBody(options.body) && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  headers.set("x-builder-token", token);
  headers.set("Authorization", "Bearer " + token);
  let response: Response;
  try { response = await fetch(url, { ...options, headers }); }
  catch (e) {
    if (e instanceof Error && e.name === "AbortError") throw e;                 // a cancelled request is not a failure
    throw new TeacherHttpError(NETWORK_ERROR_TEXT, 0);
  }
  let body: (T & { error?: unknown; code?: unknown }) | null = null;
  try { body = (await response.json()) as T & { error?: unknown; code?: unknown }; } catch { body = null; }
  if (response.status === 401) {
    announceTeacherSessionExpired(token);
    throw new TeacherHttpError(SESSION_EXPIRED_TEXT, 401);
  }
  if (!response.ok) {
    throw new TeacherHttpError(withTrackingCode(userFacingMessage(body?.error, response.status, fallback), response.status, response), response.status, typeof body?.code === "string" ? body.code : "");
  }
  if (body === null) throw new TeacherHttpError(UNEXPECTED_RESPONSE_TEXT, response.status);
  return body;
}

/**
 * Project exam form (F4-UI) — the bytes of a protected file the teacher may read (a student's image). The same session
 * headers and the same 401 handling as the JSON helper; a refusal is an Arabic message, never the body shown as a file.
 */
export async function teacherFetchBlob(token: string, url: string, fallback = "تعذر تحميل الملف."): Promise<Blob> {
  let response: Response;
  try { response = await fetch(url, { headers: { "x-builder-token": token, Authorization: "Bearer " + token } }); }
  catch (e) {
    if (e instanceof Error && e.name === "AbortError") throw e;
    throw new TeacherHttpError(NETWORK_ERROR_TEXT, 0);
  }
  if (response.status === 401) {
    announceTeacherSessionExpired(token);
    throw new TeacherHttpError(SESSION_EXPIRED_TEXT, 401);
  }
  if (!response.ok) throw new TeacherHttpError(fallback, response.status);
  return response.blob();
}
