// BGR5 — «بجروتي+»: the teacher screens' calls to the module's routes (docs/enterprise-bagrut-bgr-plan.md §7, §19). The server decides
// every access and every result; this file only carries the request. Errors are TeacherHttpError (status + the server's code) from the
// shared teacher fetch: 403 BAGRUT_STEP_UP_REQUIRED means «pass the second factor, then ask again» (BagrutSecondFactor.tsx).
import { teacherFetchJson, TeacherHttpError, announceTeacherSessionExpired, SESSION_EXPIRED_TEXT } from "../teacherFetch";
import { NETWORK_ERROR_TEXT, UNEXPECTED_RESPONSE_TEXT, userFacingMessage } from "../userFacingErrors";
import type { Attempt, CertificateReason, CertificateStatus, GradeStatus, ManualEstimate, RequiredGrade, RuleProblem, RuleSet, SubjectStanding } from "../bagrut/engine";
import type { Finding, FinalDifference, WorkbookGrid } from "../bagrut/import/workbook";
import type { SbCount, SbLabels, SbReason, SbRequired, StudentBagrutCard } from "../student/studentBagrutView";

export type BagrutScopeKind = "layer" | "homeroom" | "principal" | "subject";
/** What a request is asked for: a whole layer (its coordinator), one homeroom class (its teacher), or (BGR35) a layer's counts only
 *  (its principal — the server answers that one on the reports route only, and a 404 everywhere else). */
export type BagrutScopeRef = { cohortId: string; scope: BagrutScopeKind; classId?: string };
export type BagrutEntry = { cohortId: string; label: string; graduationYear: number; archived?: boolean; layer: { steppedUp: boolean; build?: boolean; missing?: { id: string; label: string }[] } | null; principal?: { steppedUp: boolean }; subjects?: { subjectIds: string[]; steppedUp: boolean }; homerooms: { classId: string; name: string }[] };

export type BagrutAttempt = Attempt & { source?: string; enteredAt?: string; enteredBy?: string };
export type BagrutPlan = { trackId: string | null; subjects: string[]; schoolItemsDone: string[] };
/** BGR34 — what the staff did for a student: a fixed type, its day, an optional follow-up day. Never shown to the student. */
export type InterventionType = "meeting" | "parents" | "tutoring" | "counselor" | "plan";
export type BagrutIntervention = { interventionId: string; type: InterventionType; date: string; followUp: string | null; status: "open" | "done"; createdAt: string; createdBy: string; closedAt?: string; closedBy?: string; assignee?: string; priority?: TaskPriority; outcome?: TaskOutcome | null };
/** BGR52 — a task: who holds it (absent: who recorded it), how urgent, how it ended. Fixed lists, no free text. */
export type TaskPriority = "normal" | "high";
export type TaskOutcome = "improved" | "unchanged" | "more" | "notDone";
/** Who may be responsible for a task: the layer's coordinators, and a class's own teacher for that class (names only). */
export type TaskStaff = { accountId: string; displayName: string; coordinator: boolean; classIds: string[] };
export type TaskExam = { date: string; session: string; questionnaire: string; labels: SbLabels; codes: string[]; waiting: number };
// BGR57 — a student's request to check a questionnaire's grade, as the staff see it. `was` / `now`: its marks when asked and as they stand.
export type ReviewReason = "exam" | "magen" | "missing" | "status";
export type ReviewAnswer = "corrected" | "confirmed" | "seeTeacher";
export type ReviewMark = { status: GradeStatus; exam: number | null; magen: number | null };
type ReviewRow = { studentId: string; displayName: string; className: string; reviewId: string; questionnaire: string; labels: SbLabels; codes: string[]; reason: ReviewReason; expected: number | null; askedAt: string };
export type OpenReview = ReviewRow & { was: ReviewMark[]; now: ReviewMark[]; changed: boolean };
export type AnsweredReview = ReviewRow & { answer: ReviewAnswer; answeredAt: string; answeredByName: string };
/** BGR58 — learning materials for what the student misses: what fits each paper, with what of it is open to the student now, and what was sent. */
export type MaterialModule = { moduleId: string; title: string; open: boolean };
export type MaterialCourse = { courseId: string; title: string; state: "open" | "closed" | "notEntitled"; modules: MaterialModule[] };
export type MaterialPaper = { questionnaire: string; labels: SbLabels; codes: string[]; why: "missing" | "low"; date: string | null; courses: MaterialCourse[] };
export type SentMaterial = { sendId: string; questionnaire: string; labels: SbLabels; courseId: string; title: string; modules: { title: string; open: boolean }[]; note: string; sentAt: string; sentByName: string; hidden: "done" | "closed" | "archived" | "notEntitled" | null };
export type BagrutMaterialsAnswer = { ok: true; planned: boolean; papers: MaterialPaper[]; sent: SentMaterial[]; writable: boolean; notified?: boolean };
export type MaterialSend = { questionnaire: string; courseId: string; moduleIds: string[]; note: string };
export type BagrutReviewList = { ok: true; open: OpenReview[]; answered: AnsweredReview[]; days: number };
export type BagrutRecord = { rev: number; plan: BagrutPlan; grades: Record<string, BagrutAttempt[]>; estimate: ManualEstimate | null; staffNote: string; interventions?: BagrutIntervention[] };
export type BagrutSubjectSummary = { standing: SubjectStanding; state: string; final: number | null; passed: boolean | null; missing: string[]; required: RequiredGrade };
export type BagrutResults = {
  subjects: Record<string, BagrutSubjectSummary>;
  certificate: { status: CertificateStatus; reasons: CertificateReason[]; risks: { subjectId: string; kind: "flagged" | "highRequiredGrade" }[]; units: { earned: number; reachable: number; min: number }; fiveUnitSubjects: { earned: number; reachable: number; min: number } };
  estimateDisagrees: boolean;
};
export type BagrutStudent = { userId: string; displayName: string; classId: string; record: BagrutRecord; results: BagrutResults | null };
export type BagrutHomeroom = { classId: string; name: string; students: BagrutStudent[] };
export type BagrutRoster = { ok: true; via: BagrutScopeKind; ruleSetId: string | null; cohort: { cohortId: string; label: string; graduationYear: number }; homerooms: BagrutHomeroom[] };

export type BagrutChange = {
  key: string; changeId: string; studentId: string; kind: string; questionnaire: string; attemptId: string; before: unknown; after: unknown;
  actor: string; actorName: string; at: string; source: string; applied: boolean;
};
/** BGR22 — one page of the change feed (`next`: the older changes' cursor, null at the end), or «unchanged since `since`». */
export type BagrutFeed =
  | { ok: true; via: BagrutScopeKind; changes: BagrutChange[]; next: string | null; newest?: string | null; unchanged?: undefined }
  | { ok: true; via: BagrutScopeKind; unchanged: true; newest: string };
export type BagrutCard = {
  ok: true; via: BagrutScopeKind; ruleSetId: string | null;
  student: { userId: string; displayName: string; classId: string; identityNumber?: string };
  record: BagrutRecord; results: BagrutResults | null; history: BagrutChange[];
};

export type GradeOp = { kind: "grade.set"; questionnaire: string; attemptId?: string; status: GradeStatus; exam: number | null; magen: number | null; sessionId: string | null };
export type RecordOp = GradeOp
  | { kind: "estimate.set"; estimate: ManualEstimate | null }
  | { kind: "note.set"; staffNote: string }
  | { kind: "plan.set"; trackId: string | null; subjects: string[]; schoolItemsDone: string[] }
  | { kind: "intervention.add"; type: InterventionType; date: string; followUp: string | null; assignee?: string; priority?: TaskPriority }
  | { kind: "intervention.update"; interventionId: string; assignee?: string; followUp?: string | null; priority?: TaskPriority }
  | { kind: "intervention.close"; interventionId: string; outcome?: TaskOutcome };
export type SaveItem = { studentId: string; expectedRev: number; ops: RecordOp[] };
export type SaveResult = { studentId: string; ok: boolean; rev?: number | null; changed?: number; code?: string };

export type BagrutSession = { sessionId: string; label: string; exams: { questionnaire: string; date: string }[] };
export type BagrutSettings = { rev: number; ruleSetId: string | null; sessions: BagrutSession[] };
export type RuleSetSummary = { ruleSetId: string; label: string; state: "draft" | "published"; rev: number; basedOn: string | null; updatedAt: string; publishedAt: string };
export type RuleSetDoc = RuleSetSummary & { rules: RuleSet };
/** BGR24 — what activating a rule set would do to the layer (the server's reading; nothing is written). */
export type ActivationImpact = {
  students: number; changedTotal: number;
  transitions: { from: CertificateStatus | null; to: CertificateStatus; count: number }[];
  changed: { studentId: string; classId: string; from: CertificateStatus | null; to: CertificateStatus }[];
  orphanGrades: { questionnaire: string; students: number }[];
  unknownPlans: { subjects: { subjectId: string; students: number }[]; tracks: { trackId: string; students: number }[] };
  exams: { sessionId: string; questionnaire: string; date: string }[];
};
/** BGR37 — a request to activate a rule set, waiting for ANOTHER coordinator (the layer's coordinators see it; never who asked). */
export type PendingActivation = { ruleSetId: string; requestedAt: string; expiresAt: string; mine: boolean; expired: boolean };
export type BagrutRulesView = { ok: true; via: BagrutScopeKind; settings: BagrutSettings; active: RuleSetDoc | null; ruleSets: RuleSetSummary[]; twoPerson?: boolean; pending?: PendingActivation | null };

export type MfaStatus = { enrolled: boolean; enrolmentOpen: boolean; steppedUp: boolean; stepUpUntil: string; recoveryCodesLeft: number; locked: boolean };

export type ImportRowState = "ready" | "otherClass" | "noStudentInLayer" | "identityInvalid" | "duplicateIdentity" | "sheetNotMapped";
export type ImportFinding = Omit<Finding, "kind"> & { kind: Finding["kind"] | "duplicateIdentity" };
export type ImportReport = {
  sheets: { name: string; classId: string | null; headerRow: number; titleText: string | null; rows: number }[];
  findings: ImportFinding[]; differences: FinalDifference[]; finals: number;
  rows: { key: string; sheet: string; row: number; state: ImportRowState; changes: number; conflicts: string[] }[];
  counts: Record<ImportRowState, number>;
};
export type ImportPreview = { ok: true; batchId: string; contentHash: string; reportDigest: string; alreadyApplied: string[]; report: ImportReport };
/** BGR21: one request applies a slice; `remaining` lines are left for the next request, `progressed` were applied by this one. */
/** BGR41 — an open (or expired) request to apply a batch, on a layer where a second coordinator approves: counts only. */
export type ImportApproval = { requestedAt: string; expiresAt: string; mine: boolean; expired: boolean; reportDigest: string; students: number; otherClass: number; conflicts: number };
export type ImportApplied = { ok: true; batchId: string; status: "previewed" | "applying" | "applied"; students: { applied: number; unchanged: number; skipped: number }; changes: number; remaining: number; progressed: number; requested?: boolean; approval?: ImportApproval | null };
/** BGR42 — a batch's revert: students done, values put back, already as before, kept because changed since, students who left. */
export type ImportRevertCounts = { students: number; reverted: number; already: number; kept: number; gone: number };
export type ImportBatch = { batchId: string; status: "previewed" | "applying" | "applied"; createdAt: string; createdBy: string; appliedAt: string; contentHash: string; rows: number; applied: number; approval?: ImportApproval | null;
  revert?: (ImportRevertCounts & { status: "reverting" | "reverted"; finishedAt: string }) | null; revertApproval?: { requestedAt: string; expiresAt: string; mine: boolean; expired: boolean } | null };
export type ImportReverted = { ok: true; batchId: string; status?: "reverting" | "reverted"; counts?: ImportRevertCounts; remaining?: number; progressed?: number; requested?: boolean; batch?: ImportBatch };

// BGR7 — the report of a scope (GET /api/bagrut-reports): every number is the server's engine, a student's row is built from the
// student's own card. `identityNumber` only in the layer coordinator's export; `card` only when asked (`cards`) — the student's own.
export type ReportGrade = { state: string; gradeMilli: number | null; missingReason: string | null };
export type ReportStudent = {
  studentId: string; displayName: string; classId: string; track: StudentBagrutCard["track"];
  status: string; reasons: SbReason[]; units: SbCount; fiveUnitSubjects: SbCount; estimate: ManualEstimate | null; estimateDisagrees: boolean;
  subjects: { subjectId: string; standing: string; final: number | null; required: SbRequired }[];
  grades: Record<string, ReportGrade>; schoolItemsOpen: string[];
  identityNumber?: string; card?: Omit<StudentBagrutCard, "cohort" | "className">;
};
export type ReportExam = { date: string; session: string; questionnaire: string; labels: SbLabels; codes: string[]; students: { studentId: string; magen: number | null; subjects: { subjectId: string; required: SbRequired }[] }[] };
export type BagrutReport = {
  passMark: number; today: string;
  totals: { students: number; byStatus: Record<string, number> };
  classes: { classId: string; name: string; students: number; byStatus: Record<string, number> }[];
  students: ReportStudent[];
  subjects: { subjectId: string; labels: SbLabels; units: number | null; taking: number; byStanding: Record<string, number> }[];
  questionnaires: { key: string; labels: SbLabels; codes: string[] }[];
  schoolItems: { itemId: string; labels: SbLabels }[];
  exams: ReportExam[];
};
// BGR31 — the layer's kept snapshots (counts only), oldest day first; a homeroom teacher reads her class only.
export type BagrutStatusCounts = { eligible: number; missing: number; at_risk: number; impossible: number; needs_decision: number; other: number };
// BGR39: for the principal, a day of fewer than 5 students has `byStatus: null` (small-count suppression).
export type BagrutTrendDay = { day: string; takenAt: string; totals: { students: number; byStatus: BagrutStatusCounts | null; suppressed?: boolean }; classes: { classId: string; students: number; byStatus: BagrutStatusCounts }[] };
export type BagrutTrend = { ok: true; via: BagrutScopeKind; days: BagrutTrendDay[]; unreadable: number };
/** BGR35 — the principal's reading of a layer: counts only (no student, no name, no grade). */
/** BGR39: a group of fewer than `minGroup` students has its breakdown null (`suppressed`); its size is still shown. */
export type BagrutSummary = {
  passMark: number; today: string; minGroup?: number;
  totals: { students: number; byStatus: Record<string, number> | null; suppressed?: boolean };
  classes: { classId: string; name: string; students: number; byStatus: Record<string, number> | null; suppressed?: boolean }[];
  subjects: { subjectId: string; labels: SbLabels; units: number | null; taking: number; byStanding: Record<string, number> | null; suppressed?: boolean }[];
  /** BGR53: the reasons that hold back `minGroup` students or more (`moreHolds`: there are others), and the exams ahead (`students` null: fewer). */
  holds: { kind: string; labels: SbLabels | null; waiting: boolean; students: number }[]; moreHolds: boolean;
  exams: { date: string; session: string; questionnaire: string; labels: SbLabels; codes: string[]; students: number | null }[];
};
export type BagrutSummaryAnswer = { ok: true; via: "principal"; ruleSetId: string | null; cohort: { cohortId: string; label: string; graduationYear: number }; summary: BagrutSummary | null;
  /** The layer's totals in the latest snapshot at least a week old. */
  previous?: { day: string; totals: { students: number; byStatus: Record<string, number> } } | null };
/** BGR36 — a subject teacher's sheet: every student of the layer, the grades of HIS subjects' questionnaires only. */
export type BagrutSubjectStudent = { userId: string; displayName: string; classId: string; record: { rev: number; grades: Record<string, BagrutAttempt[]> } };
export type BagrutSubjectSheet = {
  ok: true; via: "subject"; ruleSetId: string | null; cohort: { cohortId: string; label: string; graduationYear: number };
  subjects: { subjectId: string; labels: SbLabels; units: number | null }[];
  questionnaires: { key: string; labels: SbLabels; codes: string[] }[];
  homerooms: { classId: string; name: string; students: BagrutSubjectStudent[] }[];
};
export type BagrutReportAnswer = { ok: true; via: BagrutScopeKind | "owner"; ruleSetId: string | null; cohort: { cohortId: string; label: string; graduationYear: number }; report: BagrutReport | null; snapshotDue?: boolean };

const query = (ref: BagrutScopeRef, extra: Record<string, string> = {}) =>
  "?" + new URLSearchParams({ cohortId: ref.cohortId, scope: ref.scope, ...(ref.scope === "homeroom" && ref.classId ? { classId: ref.classId } : {}), ...extra }).toString();
const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

/** True for the server's «pass the second factor first» (a coordinator whose session has no step-up, or none recent enough). */
export const needsSecondFactor = (e: unknown): boolean => e instanceof TeacherHttpError && e.status === 403 && e.code === "BAGRUT_STEP_UP_REQUIRED";
/** A sensitive action the coordinator gave up at the second-factor dialog: not a failure, nothing to show. */
export class SecondFactorCancelled extends Error { constructor() { super("cancelled"); this.name = "SecondFactorCancelled"; } }
/** True when the server says the module holds nothing for this account (not a console account, or no scope): shown as «not available». */
export const notInModule = (e: unknown): boolean => e instanceof TeacherHttpError && ((e.status === 403 && e.code === "BAGRUT_ACCOUNT_REQUIRED") || e.status === 404);

/**
 * The second-factor POSTs. The shared teacher fetch reads every 401 as «the session ended» and signs the teacher out; here a 401 with
 * MFA_CODE_REJECTED is only a wrong code — the teacher stays signed in and types it again. Any other 401 is the session's.
 */
async function mfaPost<T>(token: string, action: string, body: unknown, fallback: string): Promise<T> {
  let response: Response;
  try { response = await fetch("/api/bagrut-mfa/" + action, { method: "POST", headers: { "Content-Type": "application/json", "x-builder-token": token, Authorization: "Bearer " + token }, body: JSON.stringify(body) }); }
  catch { throw new TeacherHttpError(NETWORK_ERROR_TEXT, 0); }
  let json: (T & { error?: unknown; code?: unknown }) | null = null;
  try { json = (await response.json()) as T & { error?: unknown; code?: unknown }; } catch { json = null; }
  const code = json && typeof json.code === "string" ? json.code : "";
  if (response.status === 401 && code !== "MFA_CODE_REJECTED") { announceTeacherSessionExpired(token); throw new TeacherHttpError(SESSION_EXPIRED_TEXT, 401); }
  if (!response.ok) throw new TeacherHttpError(userFacingMessage(json?.error, response.status, fallback), response.status, code);
  if (json === null) throw new TeacherHttpError(UNEXPECTED_RESPONSE_TEXT, response.status);
  return json;
}

export const bagrutApi = {
  entries: (token: string) => teacherFetchJson<{ ok: true; cohorts: BagrutEntry[] }>(token, "/api/bagrut-scope", {}, "تعذّر تحميل «بجروتي+»."),
  roster: (token: string, ref: BagrutScopeRef) => teacherFetchJson<BagrutRoster>(token, "/api/bagrut-records" + query(ref), {}, "تعذّر تحميل سجلات الطلاب."),
  card: (token: string, ref: BagrutScopeRef, studentId: string) => teacherFetchJson<BagrutCard>(token, "/api/bagrut-records" + query(ref, { studentId }), {}, "تعذّر تحميل بطاقة الطالب."),
  save: (token: string, ref: BagrutScopeRef, students: SaveItem[]) =>
    teacherFetchJson<{ ok: true; results: SaveResult[] }>(token, "/api/bagrut-records/save", post({ cohortId: ref.cohortId, scope: ref.scope, classId: ref.classId || "", students }), "تعذّر حفظ العلامات."),
  // BGR52 — who may be given a task in the scope (and who is asking), and the exams ahead there.
  taskStaff: (token: string, ref: BagrutScopeRef) => teacherFetchJson<{ ok: true; me: string; staff: TaskStaff[] }>(token, "/api/bagrut-tasks" + query(ref, { view: "staff" }), {}, "تعذّر تحميل أسماء المسؤولين."),
  taskExams: (token: string, ref: BagrutScopeRef) => teacherFetchJson<{ ok: true; today: string; days: number; exams: TaskExam[] }>(token, "/api/bagrut-tasks" + query(ref, { view: "exams" }), {}, "تعذّر تحميل مواعيد الامتحانات."),
  // BGR58 — the learning materials for a student; `send` never opens anything for the class.
  materials: (token: string, ref: BagrutScopeRef, studentId: string) => teacherFetchJson<BagrutMaterialsAnswer>(token, "/api/bagrut-materials" + query(ref, { studentId }), {}, "تعذّر تحميل المواد المقترحة."),
  sendMaterial: (token: string, ref: BagrutScopeRef, studentId: string, body: MaterialSend) =>
    teacherFetchJson<BagrutMaterialsAnswer>(token, "/api/bagrut-materials/send", post({ cohortId: ref.cohortId, scope: ref.scope, classId: ref.classId || "", studentId, ...body }), "تعذّر إرسال المادة."),
  withdrawMaterial: (token: string, ref: BagrutScopeRef, studentId: string, sendId: string) =>
    teacherFetchJson<BagrutMaterialsAnswer>(token, "/api/bagrut-materials/withdraw", post({ cohortId: ref.cohortId, scope: ref.scope, classId: ref.classId || "", studentId, sendId }), "تعذّر سحب المادة."),
  // BGR57 — the review requests of the scope, and the staff's answer to one (it changes no grade).
  reviews: (token: string, ref: BagrutScopeRef) => teacherFetchJson<BagrutReviewList>(token, "/api/bagrut-reviews" + query(ref), {}, "تعذّر تحميل طلبات المراجعة."),
  answerReview: (token: string, ref: BagrutScopeRef, body: { studentId: string; reviewId: string; answer: ReviewAnswer; seen: ReviewMark[] }) =>
    teacherFetchJson<{ ok: true }>(token, "/api/bagrut-reviews/answer", post({ cohortId: ref.cohortId, scope: ref.scope, classId: ref.classId || "", ...body }), "تعذّر إرسال الردّ."),
  deleteGrade: (token: string, cohortId: string, body: { studentId: string; expectedRev: number; questionnaire: string; attemptId: string }) =>
    teacherFetchJson<{ ok: true; studentId: string; rev: number }>(token, "/api/bagrut-records/delete-grade", post({ cohortId, ...body }), "تعذّر حذف العلامة."),
  changes: (token: string, ref: BagrutScopeRef, at: { since?: string; after?: string } = {}) =>
    teacherFetchJson<BagrutFeed>(token, "/api/bagrut-history" + query(ref, { ...(at.since ? { since: at.since } : {}), ...(at.after ? { after: at.after } : {}) }), {}, "تعذّر تحميل سجل التغييرات."),
  revert: (token: string, cohortId: string, changeKey: string) =>
    teacherFetchJson<{ ok: true; studentId: string; rev: number; changed: number }>(token, "/api/bagrut-history/revert", post({ cohortId, changeKey }), "تعذّر التراجع عن التغيير."),
  rules: (token: string, ref: BagrutScopeRef) => teacherFetchJson<BagrutRulesView>(token, "/api/bagrut-rules" + query(ref), {}, "تعذّر تحميل قواعد الطبقة."),
  ruleSet: (token: string, ref: BagrutScopeRef, ruleSetId: string) => teacherFetchJson<{ ok: true; ruleSet: RuleSetDoc }>(token, "/api/bagrut-rules" + query(ref, { ruleSetId }), {}, "تعذّر تحميل مجموعة القواعد."),
  draftCreate: (token: string, cohortId: string, fromRuleSetId: string | null) =>
    teacherFetchJson<{ ok: true; ruleSet: RuleSetDoc; unconfirmed: RuleProblem[] }>(token, "/api/bagrut-rules/draft-create", post({ cohortId, fromRuleSetId }), "تعذّر إنشاء المسودة."),
  draftSave: (token: string, cohortId: string, ruleSetId: string, expectedRev: number, rules: RuleSet) =>
    teacherFetchJson<{ ok: true; ruleSet: RuleSetSummary; unconfirmed: RuleProblem[] }>(token, "/api/bagrut-rules/draft-save", post({ cohortId, ruleSetId, expectedRev, rules }), "تعذّر حفظ المسودة."),
  publish: (token: string, cohortId: string, ruleSetId: string, expectedRev: number) =>
    teacherFetchJson<{ ok: true; ruleSet: RuleSetSummary }>(token, "/api/bagrut-rules/publish", post({ cohortId, ruleSetId, expectedRev }), "تعذّر نشر مجموعة القواعد."),
  impact: (token: string, cohortId: string, ruleSetId: string) =>
    teacherFetchJson<{ ok: true; ruleSetId: string; activeRuleSetId: string | null; impact: ActivationImpact }>(token, "/api/bagrut-rules/impact", post({ cohortId, ruleSetId }), "تعذّر حساب أثر التفعيل."),
  activate: (token: string, cohortId: string, ruleSetId: string, expectedRev: number) =>
    teacherFetchJson<{ ok: true; settings: BagrutSettings; requested?: boolean }>(token, "/api/bagrut-rules/activate", post({ cohortId, ruleSetId, expectedRev }), "تعذّر تفعيل مجموعة القواعد."),
  // BGR37 — another coordinator approves the open request (a fresh second factor), or any coordinator withdraws / declines it.
  approve: (token: string, cohortId: string, ruleSetId: string, expectedRev: number) =>
    teacherFetchJson<{ ok: true; settings: BagrutSettings }>(token, "/api/bagrut-rules/approve", post({ cohortId, ruleSetId, expectedRev }), "تعذّرت الموافقة على طلب التفعيل."),
  cancelActivation: (token: string, cohortId: string, expectedRev: number) =>
    teacherFetchJson<{ ok: true; settings: BagrutSettings }>(token, "/api/bagrut-rules/cancel", post({ cohortId, expectedRev }), "تعذّر إلغاء طلب التفعيل."),
  sessionsSave: (token: string, cohortId: string, expectedRev: number, sessions: BagrutSession[]) =>
    teacherFetchJson<{ ok: true; settings: BagrutSettings }>(token, "/api/bagrut-rules/sessions-save", post({ cohortId, expectedRev, sessions }), "تعذّر حفظ المواعيد."),
  mfa: (token: string) => teacherFetchJson<MfaStatus & { ok: true }>(token, "/api/bagrut-mfa", {}, "تعذّر تحميل حالة التحقق بخطوتين."),
  enrolStart: (token: string, enrolmentCode: string) => mfaPost<{ ok: true; otpauthUri: string; secret: string }>(token, "enrol-start", { enrolmentCode }, "تعذّر بدء التسجيل."),
  enrolConfirm: (token: string, code: string) => mfaPost<MfaStatus & { ok: true; recoveryCodes: string[] }>(token, "enrol-confirm", { code }, "تعذّر تأكيد الرمز."),
  stepUp: (token: string, body: { code?: string; recoveryCode?: string }) => mfaPost<MfaStatus & { ok: true }>(token, "stepup", body, "تعذّر التحقق."),
  report: (token: string, ref: BagrutScopeRef, extra: { onlyClass?: string; cards?: boolean } = {}) =>
    teacherFetchJson<BagrutReportAnswer>(token, "/api/bagrut-reports" + query(ref, { ...(extra.onlyClass ? { onlyClass: extra.onlyClass } : {}), ...(extra.cards ? { cards: "1" } : {}) }), {}, "تعذّر تحميل التقرير."),
  /** The layer coordinator's export with the identity numbers: a second factor of the last ten minutes, recorded by the server. */
  exportReport: (token: string, cohortId: string) => teacherFetchJson<BagrutReportAnswer>(token, "/api/bagrut-reports/export", post({ cohortId }), "تعذّر تصدير التقرير."),
  /** BGR36 — a subject teacher's sheet (his subjects' grades only). */
  subjectSheet: (token: string, cohortId: string) =>
    teacherFetchJson<BagrutSubjectSheet>(token, "/api/bagrut-records" + query({ cohortId, scope: "subject" }), {}, "تعذّر تحميل علامات موادك."),
  /** BGR35 — the principal's counts of a layer. */
  summary: (token: string, cohortId: string) =>
    teacherFetchJson<BagrutSummaryAnswer>(token, "/api/bagrut-reports" + query({ cohortId, scope: "principal" }), {}, "تعذّر تحميل ملخّص الطبقة."),
  trend: (token: string, ref: BagrutScopeRef) => teacherFetchJson<BagrutTrend>(token, "/api/bagrut-reports" + query(ref, { view: "trend" }), {}, "تعذّر تحميل الاتجاه."),
  /** BGR31 — the layer coordinator keeps today's counts (again today replaces them). */
  takeSnapshot: (token: string, cohortId: string) =>
    teacherFetchJson<{ ok: true; snapshot: { day: string; takenAt: string; totals: BagrutTrendDay["totals"] } }>(token, "/api/bagrut-reports/snapshot", post({ cohortId }), "تعذّر حفظ اللقطة."),
  /** BGR53: this week's counts, kept only when none was in the last seven days (the server decides). */
  keepWeek: (token: string, cohortId: string) =>
    teacherFetchJson<{ ok: true; snapshot: { day: string } | null }>(token, "/api/bagrut-reports/snapshot", post({ cohortId, weekly: true }), "تعذّر حفظ اللقطة."),
  importHome: (token: string, cohortId: string) =>
    teacherFetchJson<{ ok: true; batches: ImportBatch[]; homerooms: { classId: string; name: string; students: number }[]; twoPersonImport?: boolean }>(token, "/api/bagrut-import?" + new URLSearchParams({ cohortId }).toString(), {}, "تعذّر تحميل الاستيراد."),
  importPreview: (token: string, cohortId: string, grid: WorkbookGrid, sheetClasses: Record<string, string>) =>
    teacherFetchJson<ImportPreview>(token, "/api/bagrut-import/preview", post({ cohortId, grid, sheetClasses }), "تعذّرت معاينة المصنّف."),
  importApply: (token: string, cohortId: string, body: { batchId: string; reportDigest: string; acceptOtherClass: string[]; acceptConflicts: string[] }) =>
    teacherFetchJson<ImportApplied>(token, "/api/bagrut-import/apply", post({ cohortId, ...body }), "تعذّر تطبيق الاستيراد."),
  /** BGR41 — ANOTHER coordinator approves the open request (fresh second factor); the batch applies its first slice. */
  importApprove: (token: string, cohortId: string, body: { batchId: string; reportDigest: string }) =>
    teacherFetchJson<ImportApplied>(token, "/api/bagrut-import/approve", post({ cohortId, ...body }), "تعذّرت الموافقة على الاستيراد."),
  /** BGR42 — revert a whole applied batch (a slice per request; on a two-person layer the first one only asks). */
  importRevert: (token: string, cohortId: string, batchId: string) =>
    teacherFetchJson<ImportReverted>(token, "/api/bagrut-import/revert", post({ cohortId, batchId }), "تعذّر التراجع عن الاستيراد."),
  importRevertApprove: (token: string, cohortId: string, batchId: string) =>
    teacherFetchJson<ImportReverted>(token, "/api/bagrut-import/revert-approve", post({ cohortId, batchId }), "تعذّرت الموافقة على التراجع."),
  importRevertCancel: (token: string, cohortId: string, batchId: string) =>
    teacherFetchJson<{ ok: true; batch: ImportBatch }>(token, "/api/bagrut-import/revert-cancel", post({ cohortId, batchId }), "تعذّر إلغاء طلب التراجع."),
  /** BGR41 — the request is withdrawn (its author) or declined (another coordinator). */
  importCancel: (token: string, cohortId: string, batchId: string) =>
    teacherFetchJson<{ ok: true; batch: ImportBatch }>(token, "/api/bagrut-import/cancel", post({ cohortId, batchId }), "تعذّر إلغاء طلب التطبيق.")
};

// BGR44 — «بناء الطبقة» (/api/bagrut-build): the coordinator's own route, only on a layer the owner opened for it.
export type BuildClass = { classId: string; name: string; grade: string; schoolYear: string; archived: boolean; teacherId: string; teacherName: string; teacherPending: boolean; students: number; mine: boolean };
export type BuildView = { ok: true; homerooms: BuildClass[]; teachers: { accountId: string; displayName: string; reinvite?: boolean }[]; classRequests: { requestId: string; teacherName: string; className: string; declined: boolean }[]; subjectTeachers: { accountId: string; displayName: string; subjectIds: string[] }[]; subjects: { subjectId: string; label: string }[] };
export type BuildStudent = { userId: string; displayName: string; shared: boolean; firstName?: string; familyName?: string; profileRevision?: number };
export type BuildInvitation = { ok: true; teacher: { accountId: string; username: string; displayName: string }; invitation: { invitationPath: string; expiresAt: string } };
export type BuildStudentRow = { firstName: string; familyName: string; identityNumber: string };
export type BuildPreviewRow = BuildStudentRow & { status: "valid" | "existing" | "duplicate" | "invalid"; error?: string; message?: string };
type BuildCredential = { userId: string; displayName: string; firstName: string; familyName: string; identityNumber: string; code: string };
const buildQuery = (params: Record<string, string>) => "?" + new URLSearchParams(params).toString();
const buildPost = <T>(token: string, action: string, body: unknown, fallback: string) => teacherFetchJson<T>(token, "/api/bagrut-build/" + action, post(body), fallback);
export const bagrutBuildApi = {
  // BGR45
  reinviteTeacher: (token: string, cohortId: string, accountId: string) => buildPost<BuildInvitation>(token, "reinvite-teacher", { cohortId, accountId }, "تعذّر إصدار رابط جديد."),
  requestClass: (token: string, cohortId: string, accountId: string, className: string) => buildPost<{ ok: true }>(token, "request-class", { cohortId, accountId, className }, "تعذّر إرسال الطلب."),
  cancelClassRequest: (token: string, cohortId: string, requestId: string) => buildPost<{ ok: true }>(token, "cancel-class-request", { cohortId, requestId }, "تعذّر إلغاء الطلب."),
  cancelClass: (token: string, cohortId: string, classId: string) => buildPost<{ ok: true }>(token, "cancel-class", { cohortId, classId }, "تعذّر إلغاء الصف."),
  movePreview: (token: string, cohortId: string, classId: string, toClassId: string, userId: string) => teacherFetchJson<{ ok: true; displayName: string; pendingGrading: number }>(token, "/api/bagrut-build/move-preview" + buildQuery({ cohortId, classId, toClassId, userId }), {}, "تعذّرت معاينة النقل."),
  moveStudent: (token: string, cohortId: string, classId: string, toClassId: string, userId: string) => buildPost<{ ok: true }>(token, "move-student", { cohortId, classId, toClassId, userId }, "تعذّر نقل الطالب."),
  renameStudent: (token: string, cohortId: string, classId: string, body: { userId: string; firstName: string; familyName: string; expectedProfileRevision: number }) => buildPost<{ ok: true }>(token, "rename-student", { cohortId, classId, ...body }, "تعذّر تصحيح الاسم."),
  view: (token: string, cohortId: string) => teacherFetchJson<BuildView>(token, "/api/bagrut-build" + buildQuery({ cohortId }), {}, "تعذّر تحميل بناء الطبقة."),
  students: (token: string, cohortId: string, classId: string) => teacherFetchJson<{ ok: true; students: BuildStudent[] }>(token, "/api/bagrut-build/students" + buildQuery({ cohortId, classId }), {}, "تعذّر تحميل طلاب الصف."),
  createTeacher: (token: string, cohortId: string, body: { displayName: string; username: string }) =>
    buildPost<BuildInvitation>(token, "create-teacher", { cohortId, ...body }, "تعذّر إنشاء حساب المعلم."),
  createClass: (token: string, cohortId: string, body: { accountId: string; name: string; grade: string; schoolYear: string; requestKey: string }) => buildPost<{ ok: true; classId: string; name: string }>(token, "create-class", { cohortId, ...body }, "تعذّر إنشاء الصف."),
  updateClass: (token: string, cohortId: string, classId: string, body: { name: string; grade: string; schoolYear: string }) => buildPost<{ ok: true }>(token, "update-class", { cohortId, classId, ...body }, "تعذّر حفظ بيانات الصف."),
  addStudent: (token: string, cohortId: string, classId: string, body: BuildStudentRow) => buildPost<{ ok: true; student: BuildCredential; temporaryPassword: string }>(token, "add-student", { cohortId, classId, ...body }, "تعذّرت إضافة الطالب."),
  previewImport: (token: string, cohortId: string, classId: string, students: BuildStudentRow[]) => buildPost<{ ok: true; preview: BuildPreviewRow[] }>(token, "preview-import", { cohortId, classId, students }, "تعذّرت معاينة القائمة."),
  importStudents: (token: string, cohortId: string, classId: string, students: BuildStudentRow[], importId: string) =>
    buildPost<{ ok: true; imported: number; failed: number; credentials: (BuildCredential & { password: string })[]; errors: { displayName: string; error: string }[] }>(token, "import-students", { cohortId, classId, students, importId }, "تعذّر استيراد الطلاب."),
  enrollStudents: (token: string, cohortId: string, classId: string, identityNumbers: string[]) => buildPost<{ ok: true; enrolled: number; errors: { identityNumber: string; error: string }[] }>(token, "enroll-students", { cohortId, classId, identityNumbers }, "تعذّرت إضافة الطلاب."),
  unenrollStudent: (token: string, cohortId: string, classId: string, userId: string) => buildPost<{ ok: true }>(token, "unenroll-student", { cohortId, classId, userId }, "تعذّرت إزالة الطالب."),
  setSubjectTeacher: (token: string, cohortId: string, accountId: string, subjectIds: string[]) => buildPost<{ ok: true; enrolmentCode: string | null }>(token, "set-subject-teacher", { cohortId, accountId, subjectIds }, "تعذّر حفظ معلّم المادة."),
  removeSubjectTeacher: (token: string, cohortId: string, accountId: string) => buildPost<{ ok: true }>(token, "remove-subject-teacher", { cohortId, accountId }, "تعذّرت إزالة معلّم المادة.")
};
