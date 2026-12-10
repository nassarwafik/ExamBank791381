// @vitest-environment happy-dom
/// <reference types="node" />
// BGR14 — «بجروتي+»: a WHOLE trial class of the 12th grade with varied grades, through the REAL handlers on the in-memory store, checked
// against an INDEPENDENT calculation (owner request 2026-12-07: «ادخل علامات عشوائية… طلاب تنقصهم مواضيع أو فشلوا بجزء من الوحدات… الهدف
// فحص النظام»). The grades are drawn from a fixed seed, so every run is the same class and a failure names a student that can be replayed.
//   • 24 synthetic students; each learns history, civics, «מורשת ודת» (BGR17), Hebrew, an English and a mathematics level, Arabic 3 or 5, and a major:
//     Computer Science 3 or 5 (one level each), ICT, or Computer Science 5 with its project;
//   • per component: a passing grade, a failed part, nothing yet, an absence, a retake, a magen where the questionnaire has one, an
//     exemption (a decision, never a grade);
//   • the oracle below is written from the brief (weights, magen, highest attempt, round half up, 55) and NOT from the engine;
//   • the class is on the base weights' ready track (BGR14.1) — one requirement per compulsory subject and the major — because the
//     brief's certificate (5.4) asks the TRACK's requirements: a subject outside every requirement only adds units. (Found here: with
//     no such requirement a failed History left a student «eligible» if the units sufficed — hence the ready track, design record §28.)
//   • every final, standing and status of the report must equal it; the overview must show exactly the class's subjects and the same
//     cells; nothing is ever a zero that was not typed as one.
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import BagrutPage from "./BagrutPage";
import { fx, request, routeFetch, type Json, type Platform } from "./testing/bagrutServer";

const { ALIA } = fx;
const HOMEROOM = { scope: "homeroom", classId: "cA" };
const N = 24;
const ids = Array.from({ length: N }, (_, i) => "s" + (301 + i));
const nameOf = (id: string) => "طالب تجريبي " + id.slice(1);

// ── a fixed-seed generator (mulberry32) ───────────────────────────────────────────────────────────────────────────────────────────
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rand = rng(20271207);
const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];

// ── the rules as data (the seed), read by the oracle only for its weights and ratios ──────────────────────────────────────────────
type Part = { questionnaire: string; weightPermille: number } | { fromSubject: string; weightPermille: number };
const SUBJECTS = new Map(SEED_RULE_SET.subjects.map(s => [s.subjectId, s.components as readonly Part[]]));
const RATIO = new Map(SEED_RULE_SET.questionnaires.map(q => [q.key, q.magen ? (q.magen.ratioPermille ?? SEED_RULE_SET.defaultMagenRatioPermille) : null]));
const questionnairesOf = (id: string): string[] => (SUBJECTS.get(id) || []).flatMap(p => ("questionnaire" in p ? [p.questionnaire] : questionnairesOf(p.fromSubject)));

// ── the class ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
type Op = { questionnaire: string; status: string; exam: number | null; magen: number | null };
type Student = { id: string; subjects: string[]; ops: Op[]; profile: string };
const MAJORS = [["cs"], ["cs5"], ["ict"], ["cs5", "cs.project"], ["ict", "ict.project"]];
const PROFILES = ["strong", "strong", "mixed", "mixed", "failingPart", "missingSubject", "absent", "retake", "exempt", "empty"] as const;
function makeStudent(id: string, i: number): Student {
  const profile = i < PROFILES.length ? PROFILES[i] : pick(PROFILES);
  const subjects = ["history", "civics", "heritage", "hebrew", pick(["english3", "english4", "english5"]), pick(["math3", "math4", "math5"]), pick(["arabic3", "arabic5"]), ...MAJORS[i % MAJORS.length]];
  const ops: Op[] = [];
  // owner request 2026-12-09/10: physical education is a graded requirement of the ready track (1 unit). It is added AFTER the random
  // draws, passed, so the class the generator makes is the same as before it.
  const withPe = (): Student => ({ id, subjects: [...subjects, "physicalEducation"], ops: profile === "empty" ? ops : [...ops, { questionnaire: "pe.school", status: "graded", exam: 90, magen: null }], profile });
  if (profile === "empty") return withPe();
  // the subject a «missingSubject» student has nothing in at all
  const skipped = profile === "missingSubject" ? pick(subjects) : null;
  const seen = new Set<string>();
  let failedOne = false, absentOne = false, retookOne = false, exemptOne = false;
  for (const subjectId of subjects) {
    if (subjectId === skipped) continue;
    for (const key of questionnairesOf(subjectId)) {
      if (seen.has(key)) continue;                               // a questionnaire shared by two planned subjects is entered once
      seen.add(key);
      const magen = RATIO.get(key) !== null && rand() < 0.7 ? int(55, 100) : null;
      const exam = (lo: number, hi: number) => ({ questionnaire: key, status: "graded", exam: int(lo, hi), magen });
      if (profile === "mixed" && rand() < 0.25) continue;         // a component not taken yet
      if (profile === "failingPart" && !failedOne) { failedOne = true; ops.push({ ...exam(15, 45), magen: null }); continue; }
      if (profile === "absent" && !absentOne) { absentOne = true; ops.push({ questionnaire: key, status: "absent", exam: null, magen: null }); continue; }
      if (profile === "retake" && !retookOne) { retookOne = true; ops.push(exam(30, 50)); ops.push(exam(60, 95)); continue; }
      if (profile === "exempt" && !exemptOne) { exemptOne = true; ops.push({ questionnaire: key, status: "exempt", exam: null, magen: null }); continue; }
      ops.push(profile === "strong" ? exam(70, 100) : exam(40, 100));
    }
  }
  return withPe();
}
const CLASS = ids.map(makeStudent);

// ── the oracle: written from the brief, not from the engine ───────────────────────────────────────────────────────────────────────
type Grades = Record<string, Op[]>;
const gradesOf = (s: Student): Grades => s.ops.reduce<Grades>((g, op) => ({ ...g, [op.questionnaire]: [...(g[op.questionnaire] || []), op] }), {});
/** The questionnaire grade ×1000 (highest attempt), «exempt» when only an exemption is recorded, or null. */
function questionnaireMilli(key: string, g: Grades, assume?: number): number | "exempt" | null {
  const counted = (g[key] || []).filter(a => a.status === "graded").map(a => {
    const r = RATIO.get(key);
    return a.magen !== null && r !== null && r !== undefined ? (1000 - r) * a.exam! + r * a.magen : a.exam! * 1000;
  });
  if (counted.length) return Math.max(...counted);
  if ((g[key] || []).some(a => a.status === "exempt")) return "exempt";
  return assume === undefined ? null : assume * 1000;
}
/** The subject's final, «exempt» (a decision) or null (incomplete); `assume` fills every missing questionnaire. */
function finalOf(subjectId: string, g: Grades, assume?: number): number | "exempt" | null {
  let sum = 0, missing = false, exempt = false;
  for (const part of SUBJECTS.get(subjectId)!) {
    const v = "questionnaire" in part ? questionnaireMilli(part.questionnaire, g, assume) : ((f => (typeof f === "number" ? f * 1000 : f))(finalOf(part.fromSubject, g, assume)));
    if (v === "exempt") exempt = true; else if (v === null) missing = true; else sum += part.weightPermille * v;
  }
  if (exempt) return "exempt";
  return missing ? null : Math.floor((sum + 500_000) / 1_000_000);
}
function standingOf(subjectId: string, g: Grades): { standing: string; final: number | null } {
  const f = finalOf(subjectId, g);
  if (f === "exempt") return { standing: "needsDecision", final: null };
  if (f !== null) return { standing: f >= 55 ? "passed" : "failed", final: f };
  const best = finalOf(subjectId, g, 100);
  return { standing: typeof best === "number" && best < 55 ? "unreachable" : "open", final: null };
}
// The base weights' own ready track (BGR14.1): one requirement per compulsory subject, and the major (a 5-unit subject).
const SLOTS: { slotId: string; anyOf: readonly string[] }[] = SEED_RULE_SET.tracks[0].slots.map(x => ({ slotId: x.slotId, anyOf: x.anyOf }));
const UNITS = new Map(SEED_RULE_SET.subjects.map(sub => [sub.subjectId, sub.units]));
const ITEMS = SEED_RULE_SET.eligibility.schoolItems.map(i => i.itemId);
/** The student whose school items are not done (a «strong» one, so that is all he lacks). */
const NO_ITEMS = "s302";
/** The certificate status, from the brief (5.4): the track's requirements, 21 units, one 5-unit subject, the school items. */
function statusOf(s: Student): string {
  const g = gradesOf(s), standing = new Map(s.subjects.map(id => [id, standingOf(id, g).standing]));
  const RANK: Record<string, number> = { passed: 5, open: 4, needsDecision: 3, unreachable: 1, failed: 0 };
  let blocked = false, open = false;
  const group = new Map<string, string>();
  for (const slot of SLOTS) {
    const taken = slot.anyOf.filter(id => standing.has(id));
    for (const id of slot.anyOf) group.set(id, slot.slotId);
    if (!taken.length) { open = true; continue; }
    const best = taken.map(id => standing.get(id)!).sort((a, b) => RANK[b] - RANK[a])[0];
    if (best === "failed" || best === "unreachable") blocked = true;
    else if (best !== "passed") open = true;
  }
  if (blocked) return "impossible";
  if ([...standing.values()].includes("needsDecision")) return "needs_decision";
  const earned = new Map<string, number>();
  for (const [id, st] of standing) if (st === "passed") { const k = group.get(id) || id; earned.set(k, Math.max(earned.get(k) || 0, UNITS.get(id)!)); }
  const units = [...earned.values()].reduce((a, b) => a + b, 0), five = [...earned.values()].filter(u => u >= 5).length;
  return !open && units >= 21 && five >= 1 && s.id !== NO_ITEMS ? "eligible" : "missing";
}
const CELL_TEXT: Record<string, (final: number | null) => string> = { passed: f => String(f), failed: f => String(f), open: () => "ناقص", unreachable: () => "لا يبلغ النجاح", needsDecision: () => "قرار" };

// ── the platform ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
let p: Platform, cohortId: string;
type ReportRow = { studentId: string; status: string; subjects: { subjectId: string; standing: string; final: number | null }[]; grades: Record<string, { state: string; gradeMilli: number | null }> };
let report: { students: ReportRow[]; totals: { students: number; byStatus: Record<string, number> } };
const saves: number[] = [];

beforeAll(async () => {
  p = fx.platform();
  p.mem.setJson("platform/classes/cA.json", { schemaVersion: 1, classId: "cA", name: "يب 01 تجريبي", ownerId: ALIA, studentIds: ids });
  for (const id of ids) p.mem.setJson("platform/users/" + id + ".json", { schemaVersion: 3, role: "student", userId: id, displayName: nameOf(id), classId: "cA", ownerId: ALIA, identityNumber: "000000" + id.slice(-3), code: "000000" + id.slice(-3), passwordHash: "HASH-CANARY" });
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId, rules => ({ ...rules, tracks: SEED_RULE_SET.tracks }));
  // the plans of the whole class in ONE save, then every student's grades in one more
  const plan = await request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, ...HOMEROOM, students: CLASS.map(s => ({ studentId: s.id, expectedRev: 0, ops: [{ kind: "plan.set", trackId: "main", subjects: s.subjects, schoolItemsDone: s.id === NO_ITEMS ? [] : ITEMS }] })) });
  saves.push(plan.status);
  const withGrades = CLASS.filter(s => s.ops.length);
  const graded = await request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, ...HOMEROOM, students: withGrades.map(s => ({ studentId: s.id, expectedRev: 1, ops: s.ops.map(op => ({ kind: "grade.set", ...op, sessionId: null })) })) });
  saves.push(graded.status);
  const r = await request(p, p.token[ALIA], "/api/bagrut-reports?cohortId=" + cohortId + "&scope=homeroom&classId=cA");
  report = (r.jsonBody as Json).report as typeof report;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("BGR14 — a whole trial class with varied grades, against an independent calculation", () => {
  it("the class is what was asked for: every profile, both Computer Science levels, a project, nothing saved twice", () => {
    expect(saves).toEqual([200, 200]);
    const profiles = new Set(CLASS.map(s => s.profile));
    for (const want of PROFILES) expect(profiles.has(want), want).toBe(true);
    for (const major of ["cs", "cs5", "cs.project", "ict", "ict.project", "arabic3", "arabic5"]) expect(CLASS.some(s => s.subjects.includes(major)), major).toBe(true);
    expect(CLASS.some(s => s.subjects.includes("cs") && s.subjects.includes("cs5"))).toBe(false);
    expect(report.totals.students).toBe(N);
  });

  it("every planned subject's final and standing equal the oracle — student by student", () => {
    const wrong: string[] = [];
    for (const s of CLASS) {
      const row = report.students.find(x => x.studentId === s.id)!;
      expect(row.subjects.map(x => x.subjectId).sort(), s.id).toEqual([...s.subjects].sort());
      for (const subjectId of s.subjects) {
        const want = standingOf(subjectId, gradesOf(s)), got = row.subjects.find(x => x.subjectId === subjectId)!;
        if (got.standing !== want.standing || got.final !== want.final) wrong.push(s.id + " " + s.profile + " " + subjectId + ": got " + got.standing + "/" + got.final + ", oracle " + want.standing + "/" + want.final);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("no zero is made: an absence, an exemption or nothing entered is never a grade; a typed grade is the highest attempt", () => {
    for (const s of CLASS) {
      const row = report.students.find(x => x.studentId === s.id)!, g = gradesOf(s);
      for (const [key, value] of Object.entries(row.grades)) {
        const want = questionnaireMilli(key, g);
        if (typeof want === "number") expect([s.id, key, value.state, value.gradeMilli]).toEqual([s.id, key, "counted", want]);
        else expect([s.id, key, value.gradeMilli]).toEqual([s.id, key, null]);
      }
    }
  });

  it("every certificate status equals the oracle's — and the class holds each of them; the counts add up", () => {
    const wrong = CLASS.map(s => [s.id, s.profile, report.students.find(x => x.studentId === s.id)!.status, statusOf(s)]).filter(([, , got, want]) => got !== want);
    expect(wrong).toEqual([]);
    expect(new Set(CLASS.map(statusOf))).toEqual(new Set(["eligible", "missing", "impossible", "needs_decision"]));
    expect(Object.values(report.totals.byStatus).reduce((a, b) => a + b, 0)).toBe(N);
  });

  it("the overview shows exactly the class's subjects — one Computer Science level per student — and the oracle's cell for each", async () => {
    routeFetch(() => p);
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    render(<BagrutPage token={p.token[ALIA]} />);
    fireEvent.click(await screen.findByRole("button", { name: "عرض النهائيات فقط" }, { timeout: 5000 }));   // BGR15: the class opens on the sheet
    const overview = await screen.findByRole("region", { name: /^نظرة عامة: / }, { timeout: 5000 });
    const headers = within(overview).getAllByRole("columnheader").map(th => th.textContent || "");
    const used = SEED_RULE_SET.subjects.filter(sub => CLASS.some(s => s.subjects.includes(sub.subjectId)));
    expect(headers).toEqual(["الطالب", "الشهادة", ...used.map(sub => sub.labels.he + (sub.mainCode || ""))]);
    const wrong: string[] = [];
    for (const s of CLASS) {
      const tr = within(overview).getByRole("button", { name: nameOf(s.id) }).closest("tr") as HTMLElement;
      const cells = Array.from(tr.children).slice(2).map(td => (td.textContent || "").trim());
      used.forEach((sub, i) => {
        if (!s.subjects.includes(sub.subjectId)) return;
        const want = standingOf(sub.subjectId, gradesOf(s));
        if (!cells[i].startsWith(CELL_TEXT[want.standing](want.final))) wrong.push(s.id + " " + sub.subjectId + ": «" + cells[i] + "», oracle «" + CELL_TEXT[want.standing](want.final) + "»");
      });
    }
    expect(wrong).toEqual([]);
  });
});
