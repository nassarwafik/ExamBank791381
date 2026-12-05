// TV6–TV8 — «تطوعي+»: the student's own tab, the forms and the reflection, the homeroom teacher's evaluation, the reports and the
// ministry report with identity numbers (docs/enterprise-volunteer-tv-plan.md §5.8, §5.9, §5.11; owner decision ق4). Real handlers, an
// in-memory container, TEST data only (synthetic names and numbers).
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { OFFI, ALIA, BASIL, EMAD, platform, call, centerWithOfficer, approvedPlace, publishTemplates, asStudent, stepUp } from "./fixtures/volunteer-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: reportsRoute } = await import("../src/functions/volunteer-reports.js");
const { handler: evaluationsRoute } = await import("../src/functions/volunteer-evaluations.js");
const { handler: applicationsRoute } = await import("../src/functions/volunteer-applications.js");
const { handler: sessionsRoute } = await import("../src/functions/volunteer-sessions.js");
const { handler: projectsRoute } = await import("../src/functions/volunteer-projects.js");
const { AUDIT_PREFIX } = cjs("../src/lib/audit-log.js");
const { templateContent } = cjs("../src/lib/volunteer/forms.js");

const auditEvents = p => [...p.mem.store.keys()].filter(n => n.startsWith(AUDIT_PREFIX) && !n.includes("/index/")).map(n => p.mem.getJson(n)).filter(Boolean);
const officer = (route, action, body) => call(route, p, OFFI, { action, body });
/** Answers that fill every criterion of a form: the top score of each scale, a text where a text is asked. */
const answersFor = form => form.criteria.map(c => (c.type === "scale" ? { id: c.id, score: c.max } : { id: c.id, text: "إجابة تجريبية" }));

let p, centerId, secret, place;
/** s101 with `hours` verified Personal hours at the place (one session per day) and 9 verified Project hours. */
async function verifiedHours(studentId, hours) {
  const a = await asStudent(p, studentId, "apply", { placeId: place.placeId });
  const placementId = (await officer(applicationsRoute, "decide", { centerId, studentId, applicationId: a.jsonBody.application.applicationId, decision: "approve" })).jsonBody.placement.placementId;
  for (let d = 0; d < hours / 5; d++) {
    const date = "2026-11-" + String(d + 1).padStart(2, "0");
    const s = (await asStudent(p, studentId, "session-create", { placementId, content: { date, start: "08:00", end: "13:00", categoryCode: "Personal" }, submit: true })).jsonBody.session;
    const signed = (await asStudent(p, studentId, "sign", { sessionId: s.sessionId, version: s.version, code: place.code, supervisorName: "مشرفة" })).jsonBody.session;
    const v = await officer(sessionsRoute, "step", { centerId, studentId, sessionId: s.sessionId, version: signed.version, step: "verify" });
    expect(v.status).toBe(200);
  }
}

beforeEach(async () => {
  p = platform();
  ({ centerId, secret } = await centerWithOfficer(p));
  await publishTemplates(p, centerId);
  place = await approvedPlace(p, centerId, { capacity: 10 });
});

describe("TV6 — the student's own «تطوعي» tab", () => {
  it("shows the next step, the policy of the student's grade and the summary; names no other student", async () => {
    const r = (await asStudent(p, "s101")).jsonBody;
    expect(r.nextStep.key).toBe("choose-place");
    expect(r.policy.requirements.every(x => x.gradeLevel === 10)).toBe(true);
    expect(r.summary.mandatoryComplete).toBe(false);
    expect(JSON.stringify(r)).not.toMatch(/s102|s201|identityNumber|HASH-CANARY/);
    const b = (await asStudent(p, "s201")).jsonBody;
    expect([b.gradeLevel, b.policy.requirements.map(x => x.code).sort()]).toEqual([11, ["Additional", "Personal", "Project"]]);
  });

  it("the next step follows the student's state: wait for the decision, then the first session, then the signature", async () => {
    const a = await asStudent(p, "s101", "apply", { placeId: place.placeId });
    expect((await asStudent(p, "s101")).jsonBody.nextStep.key).toBe("wait-application");
    await officer(applicationsRoute, "decide", { centerId, studentId: "s101", applicationId: a.jsonBody.application.applicationId, decision: "approve" });
    const me = (await asStudent(p, "s101")).jsonBody;
    expect(me.nextStep.key).toBe("first-session");
    await asStudent(p, "s101", "session-create", { placementId: me.placements[0].placementId, content: { date: "2026-11-02", start: "08:00", end: "09:00", categoryCode: "Personal" }, submit: true });
    expect((await asStudent(p, "s101")).jsonBody.nextStep.key).toBe("sign");
  });

  it("a teacher's or an owner's token is not a student's: 401", async () => {
    const { handler } = await import("../src/functions/student-volunteer.js");
    const { req } = await import("./fixtures/volunteer-platform.js");
    expect((await handler(req({ token: p.token[ALIA] }), p.deps)).status).toBe(401);
    expect((await handler(req({ owner: p.owner.fresh }), p.deps)).status).toBe(401);
  });
});

describe("TV7 — forms, the reflection and its evaluation", () => {
  it("the student writes a reflection; ONLY the homeroom teacher of the student's class evaluates it; the band follows the logbook", async () => {
    const forms = (await asStudent(p, "s101")).jsonBody.forms;
    expect((await asStudent(p, "s101", "reflect", { answers: [] })).jsonBody.code).toBe("VOLUNTEER_ANSWERS_INVALID");
    expect((await asStudent(p, "s101", "reflect", { answers: answersFor(forms.reflection) })).status).toBe(200);
    const evalForm = (await call(evaluationsRoute, p, ALIA, { query: { centerId, scope: "class", classId: "cA" } })).jsonBody.forms.reflectionEval;
    const body = { centerId, classId: "cA", studentId: "s101", answers: answersFor(evalForm) };
    expect((await call(evaluationsRoute, p, BASIL, { action: "evaluate-reflection", body: { ...body, classId: "cB" } })).jsonBody.code).toBe("VOLUNTEER_STUDENT_NOT_IN_CENTER");
    expect((await call(evaluationsRoute, p, BASIL, { action: "evaluate-reflection", body })).status).toBe(404);
    expect((await call(evaluationsRoute, p, OFFI, { action: "evaluate-reflection", body })).status).toBe(404);
    const ok = await call(evaluationsRoute, p, ALIA, { action: "evaluate-reflection", body });
    expect(ok.jsonBody.evaluation.result.band).toBe("Excellence");
    expect((await asStudent(p, "s101")).jsonBody.evaluations.reflectionEval.result.band).toBe("Excellence");
    // Nothing to evaluate for a student who has not reflected.
    expect((await call(evaluationsRoute, p, ALIA, { action: "evaluate-reflection", body: { ...body, studentId: "s102" } })).jsonBody.code).toBe("VOLUNTEER_NO_REFLECTION");
  });

  it("the supervisor's evaluation is fixed by the place's code on the student's phone; a wrong code saves nothing", async () => {
    const a = await asStudent(p, "s101", "apply", { placeId: place.placeId });
    const placementId = (await officer(applicationsRoute, "decide", { centerId, studentId: "s101", applicationId: a.jsonBody.application.applicationId, decision: "approve" })).jsonBody.placement.placementId;
    const form = (await asStudent(p, "s101")).jsonBody.forms.supervisor;
    const wrong = place.code === "0000" ? "1111" : "0000";
    expect((await asStudent(p, "s101", "supervisor-evaluate", { placementId, code: wrong, supervisorName: "مشرفة", answers: answersFor(form) })).jsonBody.code).toBe("VOLUNTEER_WRONG_CODE");
    expect((await asStudent(p, "s101")).jsonBody.evaluations.supervisor).toBeNull();
    const ok = await asStudent(p, "s101", "supervisor-evaluate", { placementId, code: place.code, supervisorName: "مشرفة", answers: answersFor(form) });
    expect([ok.status, ok.jsonBody.saved.kind]).toEqual([200, "supervisor"]);
  });

  it("the project self-evaluation is a member's; the supervisor reads it for THEIR project only", async () => {
    const projectId = (await officer(projectsRoute, "create", { centerId, title: "مشروع", supervisorId: EMAD })).jsonBody.projectId;
    await officer(projectsRoute, "add-members", { centerId, projectId, studentIds: ["s101"] });
    const form = (await asStudent(p, "s101")).jsonBody.forms.project;
    expect((await asStudent(p, "s102", "self-evaluate", { projectId, answers: answersFor(form) })).jsonBody.code).toBe("VOLUNTEER_PROJECT_NOT_FOUND");
    expect((await asStudent(p, "s101", "self-evaluate", { projectId, answers: answersFor(form) })).status).toBe(200);
    const read = (await call(evaluationsRoute, p, EMAD, { query: { centerId, scope: "project", projectId } })).jsonBody.students;
    expect(read.map(s => [s.studentId, Boolean(s.project), "reflection" in s])).toEqual([["s101", true, false]]);
  });

  it("the templates carry the logbook's criteria", () => {
    const t = templateContent("supervisor");
    expect(t.criteria.length).toBeGreaterThan(2);
    expect(t.criteria.every(c => c.id && c.label)).toBe(true);
  });
});

describe("TV8 — reports and the ministry report", () => {
  it("the class report and the student's tab show ONE number; the homeroom teacher reads their class only, without identity numbers", async () => {
    await verifiedHours("s101", 10);
    const center = (await call(reportsRoute, p, OFFI, { query: { centerId, scope: "center" } })).jsonBody;
    const row = center.rows.find(r => r.studentId === "s101");
    expect(row.summary.totals.verifiedHours).toBe(10);
    expect((await asStudent(p, "s101")).jsonBody.summary).toEqual(row.summary);
    expect(center.counts).toMatchObject({ students: 3, verifiedHours: 10 });
    const home = (await call(reportsRoute, p, ALIA, { query: { centerId, scope: "class", classId: "cA" } })).jsonBody;
    expect(home.rows.map(r => r.studentId).sort()).toEqual(["s101", "s102"]);
    expect(JSON.stringify(home)).not.toMatch(/identityNumber|012345/);
    expect(JSON.stringify(center)).not.toMatch(/identityNumber|012345/);
    expect((await call(reportsRoute, p, ALIA, { query: { centerId, scope: "class", classId: "cA", studentId: "s201" } })).status).toBe(404);
    const sheet = (await call(reportsRoute, p, ALIA, { query: { centerId, scope: "class", classId: "cA", studentId: "s101" } })).jsonBody.sheet;
    expect(sheet.sessions.length).toBe(2);
    expect(sheet.summary).toEqual(row.summary);
  });

  it("the ministry report: the OFFICER only, a second factor of the last 10 minutes, a strict audit BEFORE any student is read", async () => {
    expect((await call(reportsRoute, p, ALIA, { action: "ministry", body: { centerId } })).status).toBe(404);
    p.clock.t += 11 * 60e3;
    expect((await call(reportsRoute, p, OFFI, { action: "ministry", body: { centerId } })).jsonBody.code).toBe("VOLUNTEER_STEP_UP_REQUIRED");
    expect((await stepUp(p, secret)).status).toBe(200);
    const r = await call(reportsRoute, p, OFFI, { action: "ministry", body: { centerId } });
    expect(r.status).toBe(200);
    expect(r.headers["Cache-Control"]).toBe("no-store");
    expect(r.jsonBody.rows.map(x => [x.studentId, x.identityNumber]).sort()).toEqual([["s101", "012345101"], ["s102", "012345102"], ["s201", "012345201"]]);
    const events = auditEvents(p).filter(e => e.action === "volunteer.report.ministry");
    expect(events.length).toBe(1);
    expect(JSON.stringify(events)).not.toMatch(/012345/);
  });

  it("the ministry report is never served when its audit cannot be written: 503, no identity number", async () => {
    let reads = 0;
    const deps = { ...p.deps, recordAuditEventStrict: async () => { throw new Error("audit down"); }, downloadJsonOrNull: async (...a) => { if (String(a[1]).startsWith("platform/users/")) reads++; const { downloadJsonOrNull } = cjs("../src/lib/platform-storage.js"); return downloadJsonOrNull(...a); } };
    const { req } = await import("./fixtures/volunteer-platform.js");
    const r = await reportsRoute(req({ method: "POST", action: "ministry", body: { centerId }, token: p.token[OFFI] }), deps);
    expect([r.status, r.jsonBody.code]).toEqual([503, "AUDIT_UNAVAILABLE"]);
    expect(JSON.stringify(r.jsonBody)).not.toMatch(/012345|rows/);
    expect(reads).toBe(0);
  });

  it("a project supervisor gets no report of hours", async () => {
    const projectId = (await officer(projectsRoute, "create", { centerId, title: "مشروع", supervisorId: EMAD })).jsonBody.projectId;
    expect((await call(reportsRoute, p, EMAD, { query: { centerId, scope: "project", projectId } })).status).toBe(404);
  });
});
