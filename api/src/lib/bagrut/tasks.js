const storage = require("../platform-storage");
const { readTeacherAccount, trialEnded } = require("../identity/teacher-accounts");
const { activeRules, readSettings } = require("./rulesets");
const { readRosterRecords, responsibleOf } = require("./records");
const { readScopeRoster, ownsClassroom } = require("./scope");
const { studentCardView } = require("./student-card");
const { readReviewsOf } = require("./reviews");

// BGR52 — «بجروتي+»: tasks and alerts (docs/enterprise-bagrut-bgr-plan.md §64). A task is an intervention of a student's record
// (lib/bagrut/records.js) with somebody responsible for it. This file says WHO may be responsible, which exams of a scope are ahead, and
// the NUMBERS on the «بجروتي+» button. It decides no access: every caller resolved the scope first (lib/bagrut/scope.js).

/** An exam this many days ahead or fewer is alerted about. */
const EXAM_ALERT_DAYS = 7;
const DAY_MS = 86_400_000;
const addDays = (day, n) => new Date(Date.parse(day + "T00:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);

/** An OPEN task whose day has come or passed. */
const isDue = (iv, today) => Boolean(iv) && iv.status === "open" && typeof iv.followUp === "string" && iv.followUp !== "" && iv.followUp <= today;

/**
 * Who may be responsible for a task in these classes (owner decision 2026-12-24: whoever reads the student's card already): the
 * layer's coordinators, and each class's own teacher — for that class only. An account that cannot sign in is not offered.
 * → [{ accountId, displayName, coordinator, classIds }]. NAMES only, never a username or a contact.
 */
async function readTaskStaff(container, cohort, classIds, { nowMs, deps = {} }) {
  const dl = deps.downloadJsonOrNull || storage.downloadJsonOrNull;
  const rooms = await storage.mapConcurrent(classIds, storage.getReadConcurrency(), id => dl(container, "platform/classes/" + id + ".json"));
  const staff = new Map(cohort.coordinators.map(c => [c.accountId, { accountId: c.accountId, coordinator: true, classIds: [] }]));
  classIds.forEach((classId, i) => {
    const owner = rooms[i] && rooms[i].ownerId;
    if (typeof owner !== "string" || !ownsClassroom(rooms[i], classId, owner)) return;
    if (!staff.has(owner)) staff.set(owner, { accountId: owner, coordinator: false, classIds: [] });
    staff.get(owner).classIds.push(classId);
  });
  const list = [...staff.values()];
  const accounts = await storage.mapConcurrent(list, storage.getReadConcurrency(), s => readTeacherAccount(container, s.accountId, deps));
  return list.flatMap((s, i) => (accounts[i] && accounts[i].status !== "suspended" && !trialEnded(accounts[i], nowMs) ? [{ accountId: s.accountId, displayName: String(accounts[i].displayName || ""), coordinator: s.coordinator, classIds: s.classIds }] : []))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "ar") || a.accountId.localeCompare(b.accountId));
}
/** The accounts a task of a student of these classes may be given to. */
const assignableIn = (staff, classIds) => staff.filter(s => s.coordinator || classIds.some(id => s.classIds.includes(id))).map(s => s.accountId);

/**
 * The exams ahead in a scope — today's included, up to `until` — that at least one of its students still waits for, by the very reading
 * of the student's own card. → [{ date, session, questionnaire, labels, codes, waiting }]: `waiting` is a number, never who.
 */
function examsAhead({ compiled, settings, homerooms, today, until = null }) {
  const sessions = (Array.isArray(settings.sessions) ? settings.sessions : []).map(s => ({ ...s, exams: (Array.isArray(s.exams) ? s.exams : []).filter(e => typeof e.date === "string" && e.date >= today && (until === null || e.date <= until)) })).filter(s => s.exams.length);
  if (!compiled || !sessions.length) return [];
  const found = new Map(), counted = new Set();
  for (const room of homerooms) for (const s of room.students) {
    if (counted.has(s.userId)) continue;   // a student in two classes of the layer waits once
    counted.add(s.userId);
    const seen = new Set();
    for (const exam of studentCardView({ compiled, settings: { ...settings, sessions }, record: s.record, today }).exams) {
      const id = exam.date + "|" + exam.questionnaire;
      if (seen.has(id)) continue;
      seen.add(id);
      if (!found.has(id)) found.set(id, { date: exam.date, session: exam.session, questionnaire: exam.questionnaire, labels: exam.labels, codes: exam.codes, waiting: 0 });
      found.get(id).waiting += 1;
    }
  }
  return [...found.values()].sort((a, b) => a.date.localeCompare(b.date) || a.questionnaire.localeCompare(b.questionnaire));
}

/**
 * The numbers of an account's OWN scopes (lib/bagrut/scope.js listAlertScopes: the active layers it coordinates and its homeroom
 * classes): its due tasks, the students' open review requests (BGR57, §65), and the exams of the next days. NUMBERS ONLY — no student, no name, no grade, no exam's name: this is
 * answered before the coordinator's second factor (owner decision 2026-12-24: «a number on the button, no names»).
 * → { due, reviews, exams, scopes: [{ cohortId, scope, classId?, due, reviews, exams }] }; the totals count a task, a request or an exam once, however many of the
 * account's scopes hold it.
 */
async function accountAlerts(container, account, scopes, { today, deps = {} }) {
  const due = new Set(), reviews = new Set(), exams = new Set(), out = [];
  const layers = new Map();   // a layer is read once, also when a class of it is asked for beside it
  for (const scope of [...scopes].sort((a, b) => (a.via === "layer" ? 0 : 1) - (b.via === "layer" ? 0 : 1))) {
    const { cohortId } = scope.cohort;
    let read = layers.get(cohortId);
    if (!read || !scope.classIds.every(id => read.classIds.includes(id))) {
      const homerooms = await readRosterRecords(container, cohortId, await readScopeRoster(container, scope, deps));
      const rules = await activeRules(container, cohortId, deps);
      read = { classIds: scope.classIds, homerooms, compiled: rules ? rules.compiled : null, settings: await readSettings(container, cohortId, deps),
        asked: await readReviewsOf(container, cohortId, homerooms.flatMap(h => h.students.map(s => s.userId))) };
      if (scope.via === "layer") layers.set(cohortId, read);
    }
    const homerooms = read.homerooms.filter(h => scope.classIds.includes(h.classId)), mine = new Set();
    for (const room of homerooms) for (const s of room.students) for (const iv of Array.isArray(s.record.interventions) ? s.record.interventions : []) {
      if (isDue(iv, today) && responsibleOf(iv) === account) mine.add(cohortId + "|" + s.userId + "|" + iv.interventionId);
    }
    const near = examsAhead({ compiled: read.compiled, settings: read.settings, homerooms, today, until: addDays(today, EXAM_ALERT_DAYS) }).map(e => cohortId + "|" + e.date + "|" + e.questionnaire);
    const here = new Set(homerooms.flatMap(h => h.students.map(s => s.userId)));
    const waiting = read.asked.filter(a => here.has(a.studentId)).flatMap(a => a.reviews.filter(r => r.status === "open").map(r => cohortId + "|" + a.studentId + "|" + r.reviewId));
    for (const id of mine) due.add(id);
    for (const id of waiting) reviews.add(id);
    for (const id of near) exams.add(id);
    out.push({ cohortId, scope: scope.via, ...(scope.via === "homeroom" ? { classId: scope.classIds[0] } : {}), due: mine.size, reviews: waiting.length, exams: near.length });
  }
  return { due: due.size, reviews: reviews.size, exams: exams.size, scopes: out };
}

module.exports = { EXAM_ALERT_DAYS, isDue, readTaskStaff, assignableIn, examsAhead, accountAlerts };
