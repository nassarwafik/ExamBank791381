/// <reference types="node" />
// BGR5 — «بجروتي+»: the test server of the screens' tests. The REAL handlers of the module on the in-memory blob store (the platform
// of the API's own tests: api/tests/fixtures/bagrut-platform.js — synthetic names only), with the browser's fetch routed to them, so a
// screen under test is answered by the server's own decisions. TEST code only: nothing here ships.
import { createRequire } from "node:module";
import { vi } from "vitest";
import * as fixture from "../../../api/tests/fixtures/bagrut-platform.js";
import type { BagrutPlatform, BagrutReply } from "../../../api/tests/fixtures/bagrut-platform.js";

export type Json = Record<string, unknown>;
export type Reply = BagrutReply;
export type Platform = BagrutPlatform;
type ApiRequest = { method: string; url: string; params: { action: string }; query: URLSearchParams; headers: { get: (k: string) => string | null }; json: () => Promise<unknown> };
type Handler = (request: ApiRequest, deps: unknown) => Promise<Reply>;

// The platform is the API tests' own module (it awaits its handlers, so it is imported); the handlers are loaded with Node's own
// require, as the other screens' tests that drive real handlers do. Both reach the same library modules, so the handlers, the fixture
// and the tests share one in-memory platform. Every path is written out in full on purpose.
export const fx = fixture;
const nodeRequire = createRequire(import.meta.url);
export const { totpAt, base32Decode } = nodeRequire("../../../api/src/lib/identity/totp.js") as { totpAt: (secret: Uint8Array, ms: number) => string; base32Decode: (text: string) => Uint8Array };
type Route = { handler: Handler };
const ROUTES: Record<string, Handler> = {
  "bagrut-scope": (nodeRequire("../../../api/src/functions/bagrut-scope.js") as Route).handler,
  "bagrut-mfa": (nodeRequire("../../../api/src/functions/bagrut-mfa.js") as Route).handler,
  "bagrut-records": (nodeRequire("../../../api/src/functions/bagrut-records.js") as Route).handler,
  // BGR52 — the tasks' responsible people, the exams ahead and the caller's own numbers.
  "bagrut-tasks": (nodeRequire("../../../api/src/functions/bagrut-tasks.js") as Route).handler,
  // BGR57 — the students' review requests, and (below) the student's own side of them.
  "bagrut-reviews": (nodeRequire("../../../api/src/functions/bagrut-reviews.js") as Route).handler,
  // BGR58 — the learning materials for a student.
  "bagrut-materials": (nodeRequire("../../../api/src/functions/bagrut-materials.js") as Route).handler,
  "bagrut-history": (nodeRequire("../../../api/src/functions/bagrut-history.js") as Route).handler,
  "bagrut-rules": (nodeRequire("../../../api/src/functions/bagrut-rules.js") as Route).handler,
  "bagrut-import": (nodeRequire("../../../api/src/functions/bagrut-import.js") as Route).handler,
  "bagrut-build": (nodeRequire("../../../api/src/functions/bagrut-build.js") as Route).handler,
  // BGR7 — the reports of a layer and of a class, and the coordinator's export.
  "bagrut-reports": (nodeRequire("../../../api/src/functions/bagrut-reports.js") as Route).handler,
  "owner-bagrut": (nodeRequire("../../../api/src/functions/owner-bagrut.js") as Route).handler,
  // BGR6 — the student's own card: what a STUDENT session reaches of the module.
  "student-bagrut": (nodeRequire("../../../api/src/functions/student-bagrut.js") as Route).handler,
  // BGR50 — the student's «ماذا لو؟»: computes on the student's own record, writes nothing.
  "student-bagrut-what-if": (nodeRequire("../../../api/src/functions/student-bagrut-what-if.js") as Route).handler,
  "student-bagrut-review": (nodeRequire("../../../api/src/functions/student-bagrut-review.js") as Route).handler
};
const { createStudentToken } = nodeRequire("../../../api/src/lib/student-auth.js") as { createStudentToken: (student: Json) => string };
/** A student session's token, as the sign-in gives it (the fixture's students: s101, s102 in cA; s201 in cB). */
export function studentToken(p: Platform, studentId: string): string {
  const u = p.mem.getJson("platform/users/" + studentId + ".json") || {};
  return createStudentToken({ userId: studentId, authVersion: u.authVersion, code: u.code, displayName: u.displayName, classId: u.classId });
}

export const MINUTE = 60e3;
export type Call = { method: string; path: string; status: number; code: string; body: Json | null };

/** One request to the real handler, as the browser would send it. `owner`: an owner session's token instead of a teacher's; `"student"`: a student's. */
export async function request(p: Platform, token: string, path: string, body?: unknown, owner: boolean | "student" = false): Promise<Reply> {
  const u = new URL(path, "https://x.invalid");
  const m = /^\/api\/([a-z-]+)(?:\/([a-z-]+))?$/.exec(u.pathname);
  const handler = m ? ROUTES[m[1]] : undefined;
  if (!m || !handler) return { status: 404, jsonBody: { ok: false, error: "no route " + u.pathname } };
  const headers: Record<string, string> = owner === "student" ? { "x-student-token": token, authorization: "Bearer " + token } : owner ? { "x-owner-token": token } : { "x-builder-token": token, authorization: "Bearer " + token };
  return handler({ method: body === undefined ? "GET" : "POST", url: u.href, params: { action: m[2] || "" }, query: u.searchParams, headers: { get: k => headers[String(k).toLowerCase()] ?? null }, json: async () => body ?? {} }, p.deps);
}

/** Routes the browser's fetch to the real handlers of `current()`; returns the list every request is recorded in. */
export function routeFetch(current: () => Platform): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const sent = new Headers(init?.headers || {});
    const method = (init?.method || "GET").toUpperCase();
    const body = method === "POST" ? (JSON.parse(String(init?.body || "{}")) as Json) : null;
    const ownerToken = sent.get("x-owner-token"), studentSession = ownerToken ? null : sent.get("x-student-token");
    const r = await request(current(), ownerToken || studentSession || sent.get("x-builder-token") || "", String(input), body === null ? undefined : body, studentSession ? "student" : Boolean(ownerToken));
    calls.push({ method, path: String(input).split("?")[0], status: r.status, code: String(r.jsonBody?.code || ""), body });
    return { status: r.status, ok: r.status >= 200 && r.status < 300, json: async () => JSON.parse(JSON.stringify(r.jsonBody)), headers: new Headers() } as unknown as Response;
  }) as unknown as typeof fetch;
  return calls;
}

/** The stored record of a student (null: none yet). */
export const storedRecord = (p: Platform, cohortId: string, studentId: string) => p.mem.getJson("platform/bagrut/data/" + cohortId + "/students/" + studentId + ".json");
/** A grade entered through the real route, by `who` in `scope`. */
export const enterGrade = (p: Platform, who: string, cohortId: string, scope: Json, studentId: string, questionnaire: string, exam: number, expectedRev = 0) =>
  request(p, p.token[who], "/api/bagrut-records/save", { cohortId, ...scope, students: [{ studentId, expectedRev, ops: [{ kind: "grade.set", questionnaire, status: "graded", exam, magen: null, sessionId: null }] }] });
