// TV9 — «تطوعي+»: the teacher screens' calls to the module's routes (docs/enterprise-volunteer-tv-plan.md §6). The server decides every
// access and every number; this file only carries the request. Errors are TeacherHttpError (status + the server's code) from the shared
// teacher fetch: 403 VOLUNTEER_STEP_UP_REQUIRED means «pass the second factor, then ask again» (VolunteerSecondFactor.tsx).
import { teacherFetchJson, TeacherHttpError, announceTeacherSessionExpired, SESSION_EXPIRED_TEXT } from "../teacherFetch";
import { NETWORK_ERROR_TEXT, UNEXPECTED_RESPONSE_TEXT, userFacingMessage } from "../userFacingErrors";

export type VolunteerScopeKind = "center" | "class" | "project";
/** What a request is asked for: the whole center (its officer), one class (its homeroom teacher) or one project (its supervisor). */
export type VolunteerScopeRef = { centerId: string; scope: VolunteerScopeKind; classId?: string; projectId?: string };
export type VolunteerYear = { label: string; startsOn: string; endsOn: string };
export type VolunteerEntry = {
  centerId: string; label: string; year: VolunteerYear;
  officer: { steppedUp: boolean } | null;
  classes: { classId: string; name: string; gradeLevel: number }[];
  projects: { projectId: string; title: string; status: string }[];
};

export type RosterStudent = { userId: string; displayName: string; classId: string; gradeLevel: number };
export type RosterClass = { classId: string; name: string; gradeLevel: number; students: RosterStudent[] };
export type ScopeRoster = { ok: true; via: VolunteerScopeKind; center: { centerId: string; label: string; year: VolunteerYear }; classes: RosterClass[] };

export type Check = { checkId: string; requirementId: string; method: string; note: string; at: string; by: string; revokedAt?: string };
export type Requirement = { requirementId: string; appliesTo: "place" | "application"; title: string; active: boolean };
export type Org = { orgId: string; name: string; category: string; city: string; contactName: string; contactPhone: string; contactEmail: string };
export type PlaceEvent = { at: string; by: string; from: string; to: string; note: string };
export type StaffPlace = {
  placeId: string; orgId: string; orgName: string; name: string; description: string; category: string; city: string; minGrade: number; capacity: number;
  supervisorName: string; supervisorPhone: string; status: string; checks: Check[]; events: PlaceEvent[]; seatsTaken: number; hasCode: boolean; codeIssuedAt: string;
};
export type StudentPlace = { placeId: string; name: string; description: string; category: string; categoryLabel: string; city: string; minGrade: number; orgName: string; status: string; full: boolean };
export type PlacesView = { ok: true; orgs: Org[]; places: StaffPlace[]; requirements: Requirement[]; allowProvisional: boolean; categories: Record<string, string>; checkMethods: Record<string, string> };

type Who = { studentId: string; studentName: string; classId: string; className?: string; gradeLevel: number };
export type ApplicationRow = Who & { applicationId: string; placeId: string; placeName: string; status: string; note: string; decisionNote?: string; createdAt: string; checks: Check[]; missing: string[] };
export type PlacementRow = Who & { placementId: string; placeId: string; placeName: string; applicationId: string; kind: "Official" | "Provisional"; status: string; startedOn: string; endedOn?: string; endReason?: string };
export type ApplicationsView = { ok: true; applications: ApplicationRow[]; placements: PlacementRow[]; requirements: Requirement[]; checkMethods: Record<string, string> };

export type Attestation = { method: string; supervisorName: string; at: string; drawn: boolean };
export type SessionRow = Who & {
  sessionId: string; kind: "place" | "project"; placeId: string; placeName: string; projectId: string; categoryCode: string;
  date: string; start: string; end: string; minutes: number; description: string; status: string; version: number; revisionNo: number;
  attestation: Attestation | null; hints?: string[]; updatedAt: string;
};
export type SessionDetail = SessionRow & {
  attestations?: Array<{ method: string; supervisorName?: string; at: string; drawing?: string; revisionNo: number; current: boolean; by?: string }>;
  placeSupervisor?: { name: string; phone: string; hasCode: boolean } | null;
};
export type StudentSessions = { ok: true; via: VolunteerScopeKind; student: Who; sessions: SessionDetail[]; placements: PlacementRow[] };

export type Criterion = { id: string; label: string; type: "scale" | "text"; max: number | null; required: boolean };
export type FormContent = { title: string; criteria: Criterion[] };
export type PolicyCategory = { code: string; label: string; kind: "place" | "project" };
export type PolicyRequirement = { gradeLevel: number; code: string; hours: number; mandatory: boolean };
export type PolicyContent = { categories: PolicyCategory[]; requirements: PolicyRequirement[] };
type Draft<T> = T & { rev: number; updatedAt: string };
export type Slot<T> = { version: number; published: (T & { version: number; publishedAt?: string }) | null; draft?: Draft<T> | null; label?: string };
export type PolicyView = { ok: true; policy: Slot<PolicyContent>; forms: Record<"supervisor" | "project" | "reflection" | "reflectionEval", Slot<FormContent> & { label: string }> };
export type FormTarget = "policy" | "supervisor" | "project" | "reflection" | "reflectionEval";

export type ProjectMember = { userId: string; studentName: string; className: string; addedAt?: string; removedAt?: string };
export type Project = { projectId: string; title: string; description: string; supervisorId: string; supervisorName?: string; status: string; members: ProjectMember[] };

export type Answer = { id: string; score: number | null; text: string | null };
export type Evaluation = { evaluationId: string; kind: string; formVersion?: number; answers: Answer[]; result: { total: number; max: number; band: string } | null; at: string; projectId?: string; reflectionId?: string };
export type Reflection = { reflectionId: string; formVersion?: number; answers: Answer[]; at: string };
export type EvaluationRow = { studentId: string; studentName: string; classId: string; className: string; reflection?: Reflection | null; reflectionEval?: Evaluation | null; supervisor?: Evaluation | null; project: Evaluation | null };
export type EvaluationsView = { ok: true; via: VolunteerScopeKind; forms: Record<string, (FormContent & { version: number }) | null>; students: EvaluationRow[] };

export type HoursCategory = { code: string; label: string; kind: string; requiredHours: number | null; mandatory: boolean; complete: boolean | null; studentHours: number; supervisorHours: number; schoolHours: number; verifiedHours: number; closedHours: number };
export type HoursSummary = {
  gradeLevel: number; policyVersion: number | null; categories: HoursCategory[];
  totals: { studentHours: number; supervisorHours: number; schoolHours: number; verifiedHours: number; closedHours: number; requiredMandatoryHours: number; verifiedMandatoryHours: number };
  mandatoryComplete: boolean; excellence: boolean | null;
};
export type ReportRow = {
  studentId: string; studentName: string; classId: string; className: string; gradeLevel: number; identityNumber?: string; summary: HoursSummary;
  placements: { placementId: string; placeName: string; kind: string }[];
  waiting: { student: number; supervisor: number; school: number; applications: number };
  evaluations: { supervisor: string | null; project: string | null; reflectionEval: string | null }; reflected: boolean;
};
export type ReportCounts = { students: number; complete: number; excellence: number; withoutPlacement: number; waitingSchool: number; waitingApplications: number; verifiedHours: number };
export type ReportView = { ok: true; via: VolunteerScopeKind; center: { centerId: string; label: string; year: VolunteerYear }; policy: { version: number; categories: PolicyCategory[]; requirements: PolicyRequirement[] } | null; counts: ReportCounts; rows: ReportRow[] };
export type StudentSheet = {
  studentId: string; studentName: string; classId: string; gradeLevel: number; summary: HoursSummary;
  sessions: { sessionId: string; kind: string; placeName: string; categoryCode: string; date: string; start: string; end: string; minutes: number; description: string }[];
  placements: { placementId: string; placeName: string; kind: string; status: string; startedOn: string; endedOn: string }[];
  evaluations: { supervisor: Evaluation | null; project: Evaluation | null; reflectionEval: Evaluation | null }; reflection: Reflection | null;
};
export type SheetView = { ok: true; via: VolunteerScopeKind; center: { centerId: string; label: string; year: VolunteerYear }; policyVersion: number | null; sheet: StudentSheet };

export type MfaStatus = { enrolled: boolean; enrolmentOpen: boolean; steppedUp: boolean; stepUpUntil: string; recoveryCodesLeft: number; locked: boolean };

/** True for the server's «pass the second factor first» (an officer whose session has no step-up, or none recent enough). */
export const needsSecondFactor = (e: unknown): boolean => e instanceof TeacherHttpError && e.status === 403 && e.code === "VOLUNTEER_STEP_UP_REQUIRED";
/** A sensitive action the officer gave up at the second-factor dialog: not a failure, nothing to show. */
export class SecondFactorCancelled extends Error { constructor() { super("cancelled"); this.name = "SecondFactorCancelled"; } }
/** True when the server says the module holds nothing for this account: shown as «not available». */
export const notInModule = (e: unknown): boolean => e instanceof TeacherHttpError && ((e.status === 403 && e.code === "VOLUNTEER_ACCOUNT_REQUIRED") || e.status === 404);

const scopeQuery = (ref: VolunteerScopeRef, extra: Record<string, string> = {}) => "?" + new URLSearchParams({
  centerId: ref.centerId, scope: ref.scope,
  ...(ref.scope === "class" && ref.classId ? { classId: ref.classId } : {}),
  ...(ref.scope === "project" && ref.projectId ? { projectId: ref.projectId } : {}),
  ...extra
}).toString();
const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

/** The second-factor POSTs: a 401 MFA_CODE_REJECTED is only a wrong code (the teacher stays signed in); any other 401 is the session's. */
async function mfaPost<T>(token: string, action: string, body: unknown, fallback: string): Promise<T> {
  let response: Response;
  try { response = await fetch("/api/volunteer-mfa/" + action, { method: "POST", headers: { "Content-Type": "application/json", "x-builder-token": token, Authorization: "Bearer " + token }, body: JSON.stringify(body) }); }
  catch { throw new TeacherHttpError(NETWORK_ERROR_TEXT, 0); }
  let json: (T & { error?: unknown; code?: unknown }) | null = null;
  try { json = (await response.json()) as T & { error?: unknown; code?: unknown }; } catch { json = null; }
  const code = json && typeof json.code === "string" ? json.code : "";
  if (response.status === 401 && code !== "MFA_CODE_REJECTED") { announceTeacherSessionExpired(token); throw new TeacherHttpError(SESSION_EXPIRED_TEXT, 401); }
  if (!response.ok) throw new TeacherHttpError(userFacingMessage(json?.error, response.status, fallback), response.status, code);
  if (json === null) throw new TeacherHttpError(UNEXPECTED_RESPONSE_TEXT, response.status);
  return json;
}

const get = <T>(token: string, path: string, fallback: string) => teacherFetchJson<T>(token, path, {}, fallback);
const send = <T>(token: string, path: string, body: unknown, fallback: string) => teacherFetchJson<T>(token, path, post(body), fallback);

export const volunteerApi = {
  entries: (token: string) => get<{ ok: true; centers: VolunteerEntry[] }>(token, "/api/volunteer-scope", "تعذّر تحميل «التطوع»."),
  roster: (token: string, ref: VolunteerScopeRef) => get<ScopeRoster>(token, "/api/volunteer-scope" + scopeQuery(ref), "تعذّر تحميل الطلاب."),

  mfa: (token: string) => get<MfaStatus & { ok: true }>(token, "/api/volunteer-mfa", "تعذّر تحميل حالة التحقق بخطوتين."),
  enrolStart: (token: string, enrolmentCode: string) => mfaPost<{ ok: true; otpauthUri: string; secret: string }>(token, "enrol-start", { enrolmentCode }, "تعذّر بدء التسجيل."),
  enrolConfirm: (token: string, code: string) => mfaPost<MfaStatus & { ok: true; recoveryCodes: string[] }>(token, "enrol-confirm", { code }, "تعذّر تأكيد الرمز."),
  stepUp: (token: string, body: { code?: string; recoveryCode?: string }) => mfaPost<MfaStatus & { ok: true }>(token, "stepup", body, "تعذّر التحقق."),

  places: (token: string, centerId: string) => get<PlacesView>(token, "/api/volunteer-places" + scopeQuery({ centerId, scope: "center" }), "تعذّر تحميل أماكن التطوع."),
  classPlaces: (token: string, ref: VolunteerScopeRef) => get<{ ok: true; places: StudentPlace[] }>(token, "/api/volunteer-places" + scopeQuery(ref), "تعذّر تحميل أماكن التطوع."),
  saveOrg: (token: string, centerId: string, org: Partial<Org>) => send<{ ok: true; orgId: string }>(token, "/api/volunteer-places/save-org", { centerId, ...org }, "تعذّر حفظ الجهة."),
  savePlace: (token: string, centerId: string, place: Partial<StaffPlace>) => send<{ ok: true; placeId: string }>(token, "/api/volunteer-places/save-place", { centerId, ...place }, "تعذّر حفظ المكان."),
  placeStep: (token: string, centerId: string, placeId: string, to: string, note: string) => send<{ ok: true; placeId: string; status: string; ended: number }>(token, "/api/volunteer-places/place-step", { centerId, placeId, to, note }, "تعذّر تغيير حالة المكان."),
  placeCheck: (token: string, centerId: string, body: { placeId: string; requirementId: string; method: string; note: string; revoke?: string }) => send<{ ok: true }>(token, "/api/volunteer-places/check", { centerId, ...body }, "تعذّر تسجيل الفحص."),
  issueCode: (token: string, centerId: string, placeId: string) => send<{ ok: true; placeId: string; code: string; placeName: string; version: number }>(token, "/api/volunteer-places/issue-code", { centerId, placeId }, "تعذّر إصدار الرمز."),
  settings: (token: string, centerId: string, allowProvisional: boolean) => send<{ ok: true; allowProvisional: boolean }>(token, "/api/volunteer-places/settings", { centerId, allowProvisional }, "تعذّر حفظ الإعداد."),
  requirement: (token: string, centerId: string, body: { requirementId?: string; appliesTo: "place" | "application"; title: string; active: boolean }) => send<{ ok: true; requirementId: string }>(token, "/api/volunteer-places/requirement", { centerId, ...body }, "تعذّر حفظ المتطلب."),

  applications: (token: string, centerId: string) => get<ApplicationsView>(token, "/api/volunteer-applications?" + new URLSearchParams({ centerId }).toString(), "تعذّر تحميل الطلبات."),
  decide: (token: string, centerId: string, body: { studentId: string; applicationId: string; decision: "approve" | "reject" | "request-info"; note: string }) => send<{ ok: true }>(token, "/api/volunteer-applications/decide", { centerId, ...body }, "تعذّر تسجيل القرار."),
  applicationCheck: (token: string, centerId: string, body: { studentId: string; applicationId: string; requirementId: string; method: string; note: string; revoke?: string }) => send<{ ok: true }>(token, "/api/volunteer-applications/check", { centerId, ...body }, "تعذّر تسجيل الفحص."),
  confirmPlacement: (token: string, centerId: string, studentId: string, placementId: string) => send<{ ok: true }>(token, "/api/volunteer-applications/confirm", { centerId, studentId, placementId }, "تعذّر تثبيت التنسيب."),
  endPlacement: (token: string, centerId: string, studentId: string, placementId: string, reason: string) => send<{ ok: true }>(token, "/api/volunteer-applications/end", { centerId, studentId, placementId, reason }, "تعذّر إنهاء التنسيب."),

  sessions: (token: string, ref: VolunteerScopeRef) => get<{ ok: true; via: VolunteerScopeKind; sessions: SessionRow[] }>(token, "/api/volunteer-sessions" + scopeQuery(ref), "تعذّر تحميل الساعات."),
  studentSessions: (token: string, ref: VolunteerScopeRef, studentId: string) => get<StudentSessions>(token, "/api/volunteer-sessions" + scopeQuery(ref, { studentId }), "تعذّر تحميل ساعات الطالب."),
  sessionStep: (token: string, centerId: string, body: { studentId: string; sessionId: string; version: number; step: "hold" | "verify" | "reject" | "return"; note: string }) => send<{ ok: true }>(token, "/api/volunteer-sessions/step", { centerId, ...body }, "تعذّر تنفيذ الخطوة."),
  bulkVerify: (token: string, centerId: string, items: { studentId: string; sessionId: string; version: number }[]) => send<{ ok: true; verified: number; results: { studentId: string; sessionId: string; ok: boolean; code?: string }[] }>(token, "/api/volunteer-sessions/bulk-verify", { centerId, items }, "تعذّر الاعتماد."),
  attest: (token: string, centerId: string, body: { projectId: string; studentId: string; sessionId: string; version: number }) => send<{ ok: true }>(token, "/api/volunteer-sessions/attest", { centerId, ...body }, "تعذّر التأكيد."),

  policy: (token: string, ref: VolunteerScopeRef) => get<PolicyView>(token, "/api/volunteer-policy" + scopeQuery(ref), "تعذّر تحميل سياسة الساعات."),
  draftCreate: (token: string, centerId: string, target: FormTarget, from: "template" | "published") => send<{ ok: true }>(token, "/api/volunteer-policy/draft-create", { centerId, target, from }, "تعذّر إنشاء المسودة."),
  draftSave: (token: string, centerId: string, target: FormTarget, rev: number, content: PolicyContent | FormContent) => send<{ ok: true }>(token, "/api/volunteer-policy/draft-save", { centerId, target, rev, content }, "تعذّر حفظ المسودة."),
  draftDiscard: (token: string, centerId: string, target: FormTarget, rev: number) => send<{ ok: true }>(token, "/api/volunteer-policy/draft-discard", { centerId, target, rev }, "تعذّر حذف المسودة."),
  publish: (token: string, centerId: string, target: FormTarget, rev: number) => send<{ ok: true; version: number }>(token, "/api/volunteer-policy/publish", { centerId, target, rev }, "تعذّر النشر."),

  projects: (token: string, centerId: string) => get<{ ok: true; projects: Project[]; supervisors: { accountId: string; displayName: string }[] }>(token, "/api/volunteer-projects" + scopeQuery({ centerId, scope: "center" }), "تعذّر تحميل المشاريع."),
  project: (token: string, ref: VolunteerScopeRef) => get<{ ok: true; project: Project }>(token, "/api/volunteer-projects" + scopeQuery(ref), "تعذّر تحميل المشروع."),
  createProject: (token: string, centerId: string, body: { title: string; description: string; supervisorId: string }) => send<{ ok: true; projectId: string }>(token, "/api/volunteer-projects/create", { centerId, ...body }, "تعذّر إنشاء المشروع."),
  updateProject: (token: string, centerId: string, body: { projectId: string; title: string; description: string; supervisorId: string }) => send<{ ok: true }>(token, "/api/volunteer-projects/update", { centerId, ...body }, "تعذّر حفظ المشروع."),
  addMembers: (token: string, centerId: string, projectId: string, studentIds: string[]) => send<{ ok: true }>(token, "/api/volunteer-projects/add-members", { centerId, projectId, studentIds }, "تعذّر إضافة الطلاب."),
  removeMember: (token: string, centerId: string, projectId: string, studentId: string) => send<{ ok: true }>(token, "/api/volunteer-projects/remove-member", { centerId, projectId, studentId }, "تعذّر إزالة الطالب."),
  closeProject: (token: string, centerId: string, projectId: string) => send<{ ok: true }>(token, "/api/volunteer-projects/close", { centerId, projectId }, "تعذّر إغلاق المشروع."),

  evaluations: (token: string, ref: VolunteerScopeRef) => get<EvaluationsView>(token, "/api/volunteer-evaluations" + scopeQuery(ref), "تعذّر تحميل التقييمات."),
  evaluateReflection: (token: string, centerId: string, classId: string, studentId: string, answers: Array<{ id: string; score?: number; text?: string }>) =>
    send<{ ok: true }>(token, "/api/volunteer-evaluations/evaluate-reflection", { centerId, classId, studentId, answers }, "تعذّر حفظ التقييم."),

  report: (token: string, ref: VolunteerScopeRef) => get<ReportView>(token, "/api/volunteer-reports" + scopeQuery(ref), "تعذّر تحميل التقرير."),
  sheet: (token: string, ref: VolunteerScopeRef, studentId: string) => get<SheetView>(token, "/api/volunteer-reports" + scopeQuery(ref, { studentId }), "تعذّر تحميل بطاقة الطالب."),
  /** The officer's ministry file: identity numbers, a second factor of the last ten minutes, recorded by the server before it is read. */
  ministry: (token: string, centerId: string) => send<ReportView>(token, "/api/volunteer-reports/ministry", { centerId }, "تعذّر تجهيز تقرير الوزارة.")
};
