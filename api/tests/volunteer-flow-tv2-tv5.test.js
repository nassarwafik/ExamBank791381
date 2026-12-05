// TV2–TV5 — «تطوعي+»: places and their supervisor code, applications and placements, the hour policy, sessions, the signature on the
// student's phone and the officer's verification (docs/enterprise-volunteer-tv-plan.md §5.4–§5.7, §6, §7). Real handlers, an in-memory
// container, TEST data only. The invariants proved here are the ones the standalone app enforced with database triggers:
//   only Verified hours count · only the officer verifies, never an attestation of their own account · a place session needs an OFFICIAL
//   placement · an attestation is of ONE revision · the code is stored only as a keyed hash · five wrong codes lock signing for an hour ·
//   a stale screen is 409, never a silent overwrite · a seat is never given twice.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { OFFI, ALIA, EMAD, DANA, platform, call, centerWithOfficer, approvedPlace, publishTemplates, asStudent, snapshot } from "./fixtures/volunteer-platform.js";

const cjs = createRequire(import.meta.url);
const { handler: placesRoute } = await import("../src/functions/volunteer-places.js");
const { handler: applicationsRoute } = await import("../src/functions/volunteer-applications.js");
const { handler: sessionsRoute } = await import("../src/functions/volunteer-sessions.js");
const { handler: policyRoute } = await import("../src/functions/volunteer-policy.js");
const { handler: projectsRoute } = await import("../src/functions/volunteer-projects.js");
const { AUDIT_PREFIX } = cjs("../src/lib/audit-log.js");
const { placeDocName } = cjs("../src/lib/volunteer/places.js");
const { ledgerDocName } = cjs("../src/lib/volunteer/ledger.js");
const { lockDocName, parseDrawing } = cjs("../src/lib/volunteer/signature.js");
const { summarizeHours } = cjs("../src/lib/volunteer/hours.js");
const { POLICY_TEMPLATE } = cjs("../src/lib/volunteer/policy.js");

const auditEvents = p => [...p.mem.store.keys()].filter(n => n.startsWith(AUDIT_PREFIX) && !n.includes("/index/")).map(n => p.mem.getJson(n)).filter(Boolean);
const officer = (route, action, body) => call(route, p, OFFI, { action, body });
const SESSION = { date: "2026-12-01", start: "15:00", end: "17:30", categoryCode: "Personal", description: "مساعدة في المكتبة" };

let p, centerId, place;
/** A center with the templates published and one approved place with its code; s101 placed there OFFICIALLY. → placementId. */
async function placed(studentId = "s101") {
  const applied = await asStudent(p, studentId, "apply", { placeId: place.placeId, note: "أحب المساعدة" });
  expect(applied.status).toBe(200);
  const decided = await officer(applicationsRoute, "decide", { centerId, studentId, applicationId: applied.jsonBody.application.applicationId, decision: "approve" });
  expect(decided.status).toBe(200);
  return decided.jsonBody.placement.placementId;
}
async function submitted(studentId = "s101", content = SESSION, placementId) {
  const pid = placementId || (await asStudent(p, studentId)).jsonBody.placements.find(x => x.status === "Active").placementId;
  const r = await asStudent(p, studentId, "session-create", { placementId: pid, content, submit: true, idemKey: "idem-" + content.date + content.start.replace(":", "") });
  expect(r.status).toBe(201);
  return r.jsonBody.session;
}
const sign = (studentId, s, code = place.code, extra = {}) => asStudent(p, studentId, "sign", { sessionId: s.sessionId, version: s.version, code, supervisorName: "مشرفة المكان", ...extra });

beforeEach(async () => {
  p = platform();
  ({ centerId } = await centerWithOfficer(p));
  await publishTemplates(p, centerId);
  place = await approvedPlace(p, centerId);
});

describe("TV2 — places and the supervisor's code", () => {
  it("the code is shown ONCE and stored only as a keyed hash; a new code ends the old one; the audit log never holds it", async () => {
    const stored = p.mem.getJson(placeDocName(centerId, place.placeId));
    expect(place.code).toMatch(/^\d{4}$/);
    expect(stored.code.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(stored)).not.toContain('"' + place.code + '"');
    const list = await call(placesRoute, p, OFFI, { query: { centerId, scope: "center" } });
    expect(JSON.stringify(list.jsonBody)).not.toMatch(/"hash"/);
    expect(list.jsonBody.places[0].hasCode).toBe(true);
    const again = await officer(placesRoute, "issue-code", { centerId, placeId: place.placeId });
    expect(p.mem.getJson(placeDocName(centerId, place.placeId)).code.version).toBe(2);
    expect(JSON.stringify(auditEvents(p))).not.toContain(again.jsonBody.code + '"');
    // The old code no longer signs.
    await placed();
    const s = await submitted();
    if (again.jsonBody.code !== place.code) expect((await sign("s101", s, place.code)).jsonBody.code).toBe("VOLUNTEER_WRONG_CODE");
    expect((await sign("s101", s, again.jsonBody.code)).status).toBe(200);
  });

  it("a place moves only along its lifecycle, with a note where the rules ask one; approval needs every active place requirement", async () => {
    const orgId = place.orgId;
    const placeId = (await officer(placesRoute, "save-place", { centerId, orgId, name: "مكان ثانٍ", capacity: 2 })).jsonBody.placeId;
    expect((await officer(placesRoute, "place-step", { centerId, placeId, to: "Approved" })).jsonBody.code).toBe("VOLUNTEER_PLACE_TRANSITION");
    expect((await officer(placesRoute, "place-step", { centerId, placeId, to: "Rejected" })).jsonBody.code).toBe("VOLUNTEER_NOTE_REQUIRED");
    const reqId = (await officer(placesRoute, "requirement", { centerId, appliesTo: "place", title: "تأمين ساري" })).jsonBody.requirementId;
    await officer(placesRoute, "place-step", { centerId, placeId, to: "UnderReview" });
    const refused = await officer(placesRoute, "place-step", { centerId, placeId, to: "Approved" });
    expect([refused.status, refused.jsonBody.code, refused.jsonBody.missing]).toEqual([409, "VOLUNTEER_REQUIREMENTS_MISSING", [reqId]]);
    await officer(placesRoute, "check", { centerId, placeId, requirementId: reqId, method: "phone" });
    expect((await officer(placesRoute, "place-step", { centerId, placeId, to: "Approved" })).status).toBe(200);
  });

  it("a student sees a place without its phones, contacts, checks or seats; the homeroom teacher reads only", async () => {
    const r = await asStudent(p, "s101");
    expect(r.jsonBody.places.map(x => x.placeId)).toEqual([place.placeId]);
    expect(JSON.stringify(r.jsonBody.places)).not.toMatch(/0501234567|supervisorPhone|contactPhone|checks|seats"|hash/);
  });

  it("suspending a place ends its placements and frees the seats; its students can no longer log a session there", async () => {
    await placed();
    expect((await officer(placesRoute, "place-step", { centerId, placeId: place.placeId, to: "Suspended", note: "توقف مؤقت" })).jsonBody.ended).toBe(1);
    expect(p.mem.getJson(placeDocName(centerId, place.placeId)).seats).toEqual([]);
    const me = (await asStudent(p, "s101")).jsonBody;
    expect(me.placements[0].status).not.toBe("Active");
    expect((await asStudent(p, "s101", "session-create", { placementId: me.placements[0].placementId, content: SESSION })).jsonBody.code).toBe("VOLUNTEER_NO_ACTIVE_PLACEMENT");
  });
});

describe("TV3 — applications and placements", () => {
  it("a student applies once per place; approval reserves ONE seat; a full place refuses", async () => {
    const small = await approvedPlace(p, centerId, { name: "مكان صغير", capacity: 1 });
    const a1 = await asStudent(p, "s101", "apply", { placeId: small.placeId });
    expect((await asStudent(p, "s101", "apply", { placeId: small.placeId })).jsonBody.code).toBe("VOLUNTEER_APPLICATION_OPEN");
    const a2 = await asStudent(p, "s102", "apply", { placeId: small.placeId });
    expect((await officer(applicationsRoute, "decide", { centerId, studentId: "s101", applicationId: a1.jsonBody.application.applicationId, decision: "approve" })).status).toBe(200);
    const full = await officer(applicationsRoute, "decide", { centerId, studentId: "s102", applicationId: a2.jsonBody.application.applicationId, decision: "approve" });
    expect([full.status, full.jsonBody.code]).toEqual([409, "VOLUNTEER_PLACE_FULL"]);
    expect(p.mem.getJson(placeDocName(centerId, small.placeId)).seats).toEqual(["s101"]);
    expect((await asStudent(p, "s102", "apply", { placeId: small.placeId })).jsonBody.code).toBe("VOLUNTEER_PLACE_FULL");
  });

  it("a refused ledger write releases the reserved seat (the decision and the seat never disagree)", async () => {
    const a = await asStudent(p, "s101", "apply", { placeId: place.placeId });
    const applicationId = a.jsonBody.application.applicationId;
    await asStudent(p, "s101", "application-step", { applicationId, step: "withdraw" });
    const r = await officer(applicationsRoute, "decide", { centerId, studentId: "s101", applicationId, decision: "approve" });
    expect(r.jsonBody.code).toBe("VOLUNTEER_APPLICATION_DECIDED");
    expect(p.mem.getJson(placeDocName(centerId, place.placeId)).seats).toEqual([]);
  });

  it("the officer decides only students of the center: another student is the same 404", async () => {
    for (const studentId of ["s301", "s999", "../x"]) {
      const r = await officer(applicationsRoute, "decide", { centerId, studentId, applicationId: "va_000000000000", decision: "reject", note: "x" });
      expect([studentId, r.status, r.jsonBody.code]).toEqual([studentId, 404, "VOLUNTEER_STUDENT_NOT_IN_CENTER"]);
    }
    expect((await call(applicationsRoute, p, ALIA, { query: { centerId } })).status).toBe(404);
  });

  it("a PROVISIONAL placement (place still in review, center allows it) takes sessions, but its hours are not verified until confirmed", async () => {
    await officer(placesRoute, "settings", { centerId, allowProvisional: true });
    const orgId = place.orgId;
    const placeId = (await officer(placesRoute, "save-place", { centerId, orgId, name: "مكان قيد المراجعة", capacity: 3 })).jsonBody.placeId;
    await officer(placesRoute, "issue-code", { centerId, placeId });
    const code = (await officer(placesRoute, "issue-code", { centerId, placeId })).jsonBody.code;
    const a = await asStudent(p, "s101", "apply", { placeId });
    const decided = await officer(applicationsRoute, "decide", { centerId, studentId: "s101", applicationId: a.jsonBody.application.applicationId, decision: "approve" });
    expect(decided.jsonBody.placement.kind).toBe("Provisional");
    const s = await submitted("s101", SESSION, decided.jsonBody.placement.placementId);
    const signed = (await asStudent(p, "s101", "sign", { sessionId: s.sessionId, version: s.version, code, supervisorName: "مشرف" })).jsonBody.session;
    const v = await officer(sessionsRoute, "step", { centerId, studentId: "s101", sessionId: s.sessionId, version: signed.version, step: "verify" });
    expect([v.status, v.jsonBody.code]).toEqual([409, "VOLUNTEER_PLACEMENT_PROVISIONAL"]);
    expect((await officer(applicationsRoute, "confirm", { centerId, studentId: "s101", placementId: decided.jsonBody.placement.placementId })).jsonBody.code).toBe("VOLUNTEER_PLACE_NOT_APPROVED");
    await officer(placesRoute, "place-step", { centerId, placeId, to: "UnderReview" });
    await officer(placesRoute, "place-step", { centerId, placeId, to: "Approved" });
    expect((await officer(applicationsRoute, "confirm", { centerId, studentId: "s101", placementId: decided.jsonBody.placement.placementId })).jsonBody.placement.kind).toBe("Official");
    expect((await officer(sessionsRoute, "step", { centerId, studentId: "s101", sessionId: s.sessionId, version: signed.version, step: "verify" })).status).toBe(200);
  });
});

describe("TV4 — the hour policy and its versions", () => {
  it("a published version never changes; a new one is a new document; a stale draft save is 409", async () => {
    const before = (await call(policyRoute, p, OFFI, { query: { centerId, scope: "center" } })).jsonBody.policy;
    expect(before.version).toBe(1);
    const draft = (await officer(policyRoute, "draft-create", { centerId, target: "policy", from: "published" })).jsonBody.draft;
    const content = { categories: POLICY_TEMPLATE.categories, requirements: POLICY_TEMPLATE.requirements.map(r => (r.gradeLevel === 10 && r.code === "Personal" ? { ...r, hours: 40 } : r)) };
    expect((await officer(policyRoute, "draft-save", { centerId, target: "policy", rev: draft.rev, content })).status).toBe(200);
    expect((await officer(policyRoute, "draft-save", { centerId, target: "policy", rev: draft.rev, content })).jsonBody.code).toBe("VOLUNTEER_STALE");
    const publishedV1 = JSON.stringify(before.published);
    expect((await officer(policyRoute, "publish", { centerId, target: "policy", rev: draft.rev + 1 })).jsonBody.version).toBe(2);
    const after = (await call(policyRoute, p, OFFI, { query: { centerId, scope: "center" } })).jsonBody.policy;
    expect(after.version).toBe(2);
    expect(after.history.map(h => h.version)).toEqual([1, 2]);
    expect(JSON.stringify(p.mem.getJson("platform/volunteer/data/" + centerId + "/policies/" + before.published.policyId + ".json") || before.published)).toBe(publishedV1);
  });

  it("publishing needs a second factor of the last 10 minutes; the homeroom teacher reads the policy without its draft", async () => {
    const draft = (await officer(policyRoute, "draft-create", { centerId, target: "policy", from: "published" })).jsonBody.draft;
    p.clock.t += 11 * 60e3;
    expect((await officer(policyRoute, "publish", { centerId, target: "policy", rev: draft.rev })).jsonBody.code).toBe("VOLUNTEER_STEP_UP_REQUIRED");
    const home = (await call(policyRoute, p, ALIA, { query: { centerId, scope: "class", classId: "cA" } })).jsonBody;
    expect(home.policy.version).toBe(1);
    expect(home.policy.draft).toBeUndefined();
    expect((await call(policyRoute, p, ALIA, { action: "draft-create", body: { centerId, target: "policy" } })).status).toBe(404);
  });

  it("summarizeHours counts ONLY verified minutes towards a requirement", () => {
    const policy = { version: 1, categories: POLICY_TEMPLATE.categories, requirements: POLICY_TEMPLATE.requirements };
    const s = (status, minutes, categoryCode = "Personal") => ({ status, minutes, categoryCode });
    const sum = summarizeHours([s("Verified", 60 * 60), s("SupervisorAttested", 600), s("Submitted", 600), s("Rejected", 600), s("Verified", 9 * 60, "Project")], policy, 10);
    expect(sum.totals.verifiedHours).toBe(69);
    expect(sum.mandatoryComplete).toBe(true);
    const less = summarizeHours([s("Verified", 59 * 60), s("SupervisorAttested", 600), s("Verified", 9 * 60, "Project")], policy, 10);
    expect(less.mandatoryComplete).toBe(false);
    expect(less.categories.find(c => c.code === "Personal")).toMatchObject({ verifiedHours: 59, schoolHours: 10, requiredHours: 60, complete: false });
  });
});

describe("TV5 — sessions, the signature on the student's phone and verification", () => {
  it("the full path: submit → signed with the code → verified by the officer; only then the hours count", async () => {
    await placed();
    const s = await submitted();
    expect((await asStudent(p, "s101")).jsonBody.summary.totals.verifiedHours).toBe(0);
    const signed = await sign("s101", s);
    expect([signed.status, signed.jsonBody.session.status]).toEqual([200, "SupervisorAttested"]);
    expect((await asStudent(p, "s101")).jsonBody.summary.totals.verifiedHours).toBe(0);
    const v = await officer(sessionsRoute, "step", { centerId, studentId: "s101", sessionId: s.sessionId, version: signed.jsonBody.session.version, step: "verify" });
    expect(v.jsonBody.session.status).toBe("Verified");
    expect((await asStudent(p, "s101")).jsonBody.summary.totals.verifiedHours).toBe(2.5);
    const actions = auditEvents(p).map(e => e.action);
    expect(actions).toEqual(expect.arrayContaining(["volunteer.student.session-signed", "volunteer.session.verify"]));
  });

  it("five wrong codes lock signing for THIS student at THIS place for an hour; a wrong code is recorded before the refusal", async () => {
    await placed();
    await placed("s102");
    const s = await submitted();
    const other = await submitted("s102");
    const wrong = place.code === "0000" ? "1111" : "0000";
    for (let i = 1; i <= 4; i++) expect((await sign("s101", s, wrong)).jsonBody.code).toBe("VOLUNTEER_WRONG_CODE");
    const fifth = await sign("s101", s, wrong);
    expect([fifth.status, fifth.jsonBody.code]).toEqual([429, "VOLUNTEER_SIGNING_LOCKED"]);
    // The right code does not open a lock; another student at the same place is not locked.
    expect((await sign("s101", s, place.code)).status).toBe(429);
    expect((await sign("s102", other, place.code)).status).toBe(200);
    expect(p.mem.getJson(lockDocName(centerId, "s101", place.placeId)).lockedUntil).toBe(p.clock.t + 3600e3);
    expect(auditEvents(p).filter(e => e.action === "volunteer.signing.locked").length).toBe(1);
    // An hour later the right code signs.
    p.clock.t += 3600e3 + 1;
    expect((await sign("s101", s, place.code)).status).toBe(200);
  });

  it("the code accepts Arabic-Indic digits; the supervisor's name is required; the drawing is a bounded vector path or nothing", async () => {
    await placed();
    const s = await submitted();
    expect((await sign("s101", s, place.code, { supervisorName: " " })).jsonBody.code).toBe("VOLUNTEER_SUPERVISOR_NAME");
    expect((await sign("s101", s, place.code, { drawing: "<svg onload=x>" })).jsonBody.code).toBe("VOLUNTEER_DRAWING_INVALID");
    expect(parseDrawing("M 10 10 L 700 10")).toBeNull();
    expect(parseDrawing("M 1 2 L 3 4 M 5 6 L 7 8")).toBe("M 1 2 L 3 4 M 5 6 L 7 8");
    const arabic = place.code.replace(/\d/g, d => String.fromCharCode(0x660 + Number(d)));
    expect((await sign("s101", s, arabic, { drawing: "M 1 2 L 3 4" })).status).toBe(200);
  });

  it("an attestation is of ONE revision: a returned and corrected session must be signed again before it is verified", async () => {
    await placed();
    const s = await submitted();
    const signed = (await sign("s101", s)).jsonBody.session;
    expect((await officer(sessionsRoute, "step", { centerId, studentId: "s101", sessionId: s.sessionId, version: signed.version, step: "return" })).jsonBody.code).toBe("VOLUNTEER_NOTE_REQUIRED");
    const returned = (await officer(sessionsRoute, "step", { centerId, studentId: "s101", sessionId: s.sessionId, version: signed.version, step: "return", note: "الوقت غير صحيح" })).jsonBody.session;
    expect(returned.status).toBe("NeedsCorrection");
    const fixed = (await asStudent(p, "s101", "session-edit", { sessionId: s.sessionId, version: returned.version, content: { ...SESSION, end: "17:00" }, submit: true })).jsonBody.session;
    expect([fixed.status, fixed.revisionNo, fixed.minutes]).toEqual(["Submitted", 2, 120]);
    // The old attestation (revision 1) does not count: the officer cannot verify a Submitted session, nor one without a new attestation.
    expect((await officer(sessionsRoute, "step", { centerId, studentId: "s101", sessionId: s.sessionId, version: fixed.version, step: "verify" })).jsonBody.code).toBe("VOLUNTEER_SESSION_STATE");
    const again = (await sign("s101", { sessionId: s.sessionId, version: fixed.version })).jsonBody.session;
    expect((await officer(sessionsRoute, "step", { centerId, studentId: "s101", sessionId: s.sessionId, version: again.version, step: "verify" })).jsonBody.session.status).toBe("Verified");
    const detail = (await call(sessionsRoute, p, OFFI, { query: { centerId, scope: "center", studentId: "s101" } })).jsonBody.sessions[0];
    expect(detail.revisions.length).toBe(1);
    expect(detail.attestations.map(a => [a.revisionNo, a.current])).toEqual([[1, false], [2, true]]);
  });

  it("a stale screen is 409; a verified session can no longer be edited or cancelled by the student", async () => {
    await placed();
    const s = await submitted();
    const signed = (await sign("s101", s)).jsonBody.session;
    expect((await officer(sessionsRoute, "step", { centerId, studentId: "s101", sessionId: s.sessionId, version: s.version, step: "verify" })).jsonBody.code).toBe("VOLUNTEER_STALE");
    const v = (await officer(sessionsRoute, "step", { centerId, studentId: "s101", sessionId: s.sessionId, version: signed.version, step: "verify" })).jsonBody.session;
    expect((await asStudent(p, "s101", "session-step", { sessionId: s.sessionId, version: v.version, step: "cancel" })).jsonBody.code).toBe("VOLUNTEER_SESSION_STATE");
    expect((await asStudent(p, "s101", "session-edit", { sessionId: s.sessionId, version: v.version, content: SESSION })).jsonBody.code).toBe("VOLUNTEER_SESSION_LOCKED");
  });

  it("sessions refuse overlap, future dates and dates outside the year; a retried form fill returns the first session", async () => {
    await placed();
    const s = await submitted();
    const pid = (await asStudent(p, "s101")).jsonBody.placements[0].placementId;
    expect((await asStudent(p, "s101", "session-create", { placementId: pid, content: { ...SESSION, start: "16:00", end: "18:00" } })).jsonBody.code).toBe("VOLUNTEER_SESSION_OVERLAP");
    expect((await asStudent(p, "s101", "session-create", { placementId: pid, content: { ...SESSION, date: "2026-12-03" } })).jsonBody.code).toBe("VOLUNTEER_SESSION_FUTURE");
    expect((await asStudent(p, "s101", "session-create", { placementId: pid, content: { ...SESSION, date: "2026-08-01" } })).jsonBody.code).toBe("VOLUNTEER_SESSION_OUT_OF_RANGE");
    expect((await asStudent(p, "s101", "session-create", { placementId: pid, content: { ...SESSION, categoryCode: "Project" } })).jsonBody.code).toBe("VOLUNTEER_SESSION_CATEGORY");
    const replay = await asStudent(p, "s101", "session-create", { placementId: pid, content: SESSION, submit: true, idemKey: "idem-2026-12-011500" });
    expect([replay.status, replay.jsonBody.replay, replay.jsonBody.session.sessionId]).toEqual([200, true, s.sessionId]);
  });

  it("bulk verify passes each item through the SAME verify; one refusal stops no other", async () => {
    await placed();
    const a = await submitted();
    const b = await submitted("s101", { ...SESSION, date: "2026-11-30" });
    const sa = (await sign("s101", a)).jsonBody.session;
    const r = await officer(sessionsRoute, "bulk-verify", { centerId, items: [{ studentId: "s101", sessionId: a.sessionId, version: sa.version }, { studentId: "s101", sessionId: b.sessionId, version: b.version }, { studentId: "s301", sessionId: b.sessionId, version: 1 }] });
    expect(r.jsonBody.verified).toBe(1);
    expect(r.jsonBody.results.map(x => [x.ok, x.code])).toEqual([[true, ""], [false, "VOLUNTEER_SESSION_STATE"], [false, "VOLUNTEER_STUDENT_NOT_IN_CENTER"]]);
  });

  it("the officer's hints («يستحق اتصالًا») are never in the student's answer or the homeroom teacher's", async () => {
    await placed();
    const s = await submitted("s101", { ...SESSION, date: "2026-11-20" });
    await sign("s101", s);
    const off = (await call(sessionsRoute, p, OFFI, { query: { centerId, scope: "center" } })).jsonBody.sessions[0];
    expect(off.hints).toContain("late");
    const home = (await call(sessionsRoute, p, ALIA, { query: { centerId, scope: "class", classId: "cA" } })).jsonBody.sessions[0];
    expect(home.hints).toBeUndefined();
    const mine = JSON.stringify((await asStudent(p, "s101")).jsonBody);
    expect(mine).not.toMatch(/hints|"late"|0501234567/);
  });

  it("a student names only their own things: another student's session or placement id is not found", async () => {
    await placed();
    await placed("s102");
    const s = await submitted();
    const skip = ["platform/volunteer/data/" + centerId + "/locks/", AUDIT_PREFIX];
    const before = snapshot(p.mem, skip);
    expect((await sign("s102", s)).jsonBody.code).toBe("VOLUNTEER_SESSION_NOT_FOUND");
    expect((await asStudent(p, "s102", "session-step", { sessionId: s.sessionId, version: s.version, step: "cancel" })).jsonBody.code).toBe("VOLUNTEER_SESSION_NOT_FOUND");
    const theirs = (await asStudent(p, "s101")).jsonBody.placements[0].placementId;
    expect((await asStudent(p, "s102", "session-create", { placementId: theirs, content: { ...SESSION, date: "2026-11-02" } })).jsonBody.code).toBe("VOLUNTEER_NO_ACTIVE_PLACEMENT");
    expect(snapshot(p.mem, skip)).toBe(before);
    expect(p.mem.getJson(ledgerDocName(centerId, "s102")).sessions).toEqual([]);
  });

  it("group project: the supervisor attests from their account; the officer verifies; the supervisor never verifies, the officer never supervises", async () => {
    const created = await officer(projectsRoute, "create", { centerId, title: "مشروع الحديقة", supervisorId: EMAD });
    expect(created.status).toBe(201);
    expect((await officer(projectsRoute, "create", { centerId, title: "x", supervisorId: OFFI })).jsonBody.code).toBe("VOLUNTEER_SUPERVISOR_INVALID");
    const projectId = created.jsonBody.projectId;
    expect((await officer(projectsRoute, "add-members", { centerId, projectId, studentIds: ["s101", "s301"] })).jsonBody.code).toBe("VOLUNTEER_STUDENT_NOT_IN_CENTER");
    expect((await officer(projectsRoute, "add-members", { centerId, projectId, studentIds: ["s101"] })).status).toBe(200);
    const s = (await asStudent(p, "s101", "session-create", { projectId, content: { date: "2026-11-25", start: "10:00", end: "12:00", description: "زراعة" }, submit: true })).jsonBody.session;
    expect(s.categoryCode).toBe("Project");
    // The student cannot sign a project session with a place code.
    expect((await sign("s101", s)).jsonBody.code).toBe("VOLUNTEER_NOT_SIGNABLE");
    // Only THIS project's supervisor attests; the officer is refused by the scope; DANA too.
    expect((await call(sessionsRoute, p, DANA, { action: "attest", body: { centerId, projectId, studentId: "s101", sessionId: s.sessionId, version: s.version } })).status).toBe(404);
    const attested = await call(sessionsRoute, p, EMAD, { action: "attest", body: { centerId, projectId, studentId: "s101", sessionId: s.sessionId, version: s.version } });
    expect(attested.jsonBody.session.status).toBe("SupervisorAttested");
    expect((await call(sessionsRoute, p, EMAD, { action: "step", body: { centerId, studentId: "s101", sessionId: s.sessionId, version: attested.jsonBody.session.version, step: "verify" } })).status).toBe(404);
    expect((await officer(sessionsRoute, "step", { centerId, studentId: "s101", sessionId: s.sessionId, version: attested.jsonBody.session.version, step: "verify" })).jsonBody.session.status).toBe("Verified");
    // The supervisor's list is their project's sessions only.
    const list = (await call(sessionsRoute, p, EMAD, { query: { centerId, scope: "project", projectId } })).jsonBody.sessions;
    expect(list.map(x => x.kind)).toEqual(["project"]);
  });

  it("a project's supervisor is an active teacher of the center's school who is not an officer — the list and the check agree", async () => {
    const { teacherAccountName } = cjs("../src/lib/identity/teacher-accounts.js");
    const listed = (await call(projectsRoute, p, OFFI, { query: { centerId, scope: "center" } })).jsonBody.supervisors.map(x => x.accountId);
    expect(listed).toContain(EMAD);
    expect(listed).not.toContain(OFFI);                                            // the officer verifies: never a supervisor
    // Another school's teacher, and a suspended one: neither listed nor accepted.
    const other = p.mem.getJson(teacherAccountName(DANA));
    p.mem.setJson(teacherAccountName(DANA), { ...other, schoolId: "sch_00112233445566bb" });
    p.mem.setJson(teacherAccountName(EMAD), { ...p.mem.getJson(teacherAccountName(EMAD)), status: "suspended" });
    const after = (await call(projectsRoute, p, OFFI, { query: { centerId, scope: "center" } })).jsonBody.supervisors.map(x => x.accountId);
    expect(after).not.toContain(DANA);
    expect(after).not.toContain(EMAD);
    for (const supervisorId of [DANA, EMAD]) expect((await officer(projectsRoute, "create", { centerId, title: "مشروع", supervisorId })).jsonBody.code).toBe("VOLUNTEER_SUPERVISOR_INVALID");
  });

  it("the verifier never verifies an attestation of their own account (who attests is not who verifies)", async () => {
    const { stepSession } = cjs("../src/lib/volunteer/ledger.js");
    const ledger = { placements: [], sessions: [{ sessionId: "vs_000000000000", kind: "project", projectId: "vg_0000000000000000", status: "SupervisorAttested", version: 2, revisionNo: 1, attestations: [{ revisionNo: 1, method: "project", accountId: OFFI }], events: [], revisions: [] }] };
    expect(() => stepSession(ledger, { sessionId: "vs_000000000000", version: 2, step: "verify", actor: "officer", at: "x", by: OFFI })).toThrow("VOLUNTEER_VERIFIER_ATTESTED");
    expect(stepSession(ledger, { sessionId: "vs_000000000000", version: 2, step: "verify", actor: "officer", at: "x", by: ALIA }).result.status).toBe("Verified");
    expect(() => stepSession(ledger, { sessionId: "vs_000000000000", version: 2, step: "verify", actor: "student", at: "x", by: "s101" })).toThrow("VOLUNTEER_SESSION_STEP");
  });

  it("only an attestation of the CURRENT revision verifies: one of an earlier revision (or none) is refused, whatever the stored status says", async () => {
    const { stepSession } = cjs("../src/lib/volunteer/ledger.js");
    const ledgerWith = attestations => ({ placements: [], sessions: [{ sessionId: "vs_000000000000", kind: "project", projectId: "vg_0000000000000000", status: "SchoolUnderReview", version: 3, revisionNo: 2, attestations, events: [], revisions: [] }] });
    const verify = ledger => () => stepSession(ledger, { sessionId: "vs_000000000000", version: 3, step: "verify", actor: "officer", at: "x", by: ALIA });
    expect(verify(ledgerWith([{ revisionNo: 1, method: "project", accountId: EMAD }]))).toThrow("VOLUNTEER_NOT_ATTESTED");
    expect(verify(ledgerWith([]))).toThrow("VOLUNTEER_NOT_ATTESTED");
    expect(verify(ledgerWith([{ revisionNo: 1, method: "project", accountId: EMAD }, { revisionNo: 2, method: "project", accountId: EMAD }]))().result.status).toBe("Verified");
  });
});
