// BGR51 — «بجروتي+»: the shortest route to the certificate (src/bagrutScreens/bagrutShortestRoute.ts; design record §66). Pure tests on the SEED rule
// set, synthetic records only. The route is compared with a search of every combination, and every route is checked by the engine.
import { describe, it, expect } from "vitest";
import { certificateStatus, compileRuleSet, subjectResult, type Attempt, type RuleSet, type StudentGrades, type StudentPlan } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import { questionnairesOf } from "./bagrutView";
import { shortestRoute, sitExam, type Route } from "./bagrutShortestRoute";

const C = compileRuleSet(SEED_RULE_SET);
const with_ = (over: Partial<RuleSet>) => compileRuleSet({ ...SEED_RULE_SET, ...over });
const FULL = ["history", "civics", "heritage", "hebrew", "english3", "math3", "arabic3", "ict", "physicalEducation"];
const plan = (subjects: string[] = FULL, over: Partial<StudentPlan> = {}): StudentPlan => ({ trackId: "main", subjects, schoolItemsDone: ["socialInvolvement"], ...over });
let n = 0;
const graded = (exam: number, magen: number | null = null): Attempt => ({ attemptId: "a" + ++n, status: "graded", exam, magen, sessionId: null });
/** Every questionnaire of these subjects at `x`. */
const all = (subjects: string[], x = 80): StudentGrades => Object.fromEntries(subjects.flatMap(id => questionnairesOf(C, id)).map(k => [k, [graded(x)]]));
const without = (g: StudentGrades, ...keys: string[]) => Object.fromEntries(Object.entries(g).filter(([k]) => !keys.includes(k)));
const short = (r: Route) => r.exams.map(e => [e.questionnaire, e.grade, e.retake]);
const sit = (c: typeof C, g: StudentGrades, r: Route, less = 0) => r.exams.reduce((acc, e) => sitExam(c, acc, e.questionnaire, Math.max(0, e.grade - less)), g);

describe("BGR51 the shortest route", () => {
  it("nothing is missing: no exam at all", () => {
    expect(shortestRoute(C, plan(), all(FULL))).toEqual({ kind: "done", exams: [], remaining: [], shortest: true });
  });

  it("an exam not sat yet: the lowest grade that passes the subject, and one less does not", () => {
    const g = without({ ...all(FULL), "history.ext1": [graded(50)], "history.alt": [graded(50)] }, "history.ext2");
    const r = shortestRoute(C, plan(), g);
    expect([r.kind, short(r), r.remaining, r.shortest]).toEqual(["exams", [["history.ext2", 63, false]], [], true]);   // 17.5 + 15 + 0.35 × 63 = 54.55 → 55
    expect(certificateStatus(C, plan(), sit(C, g, r)).status).toBe("eligible");
    expect(certificateStatus(C, plan(), sit(C, g, r, 1)).status).not.toBe("eligible");
  });

  it("a failed subject: the fewest retakes, then the one that asks for the lowest grade", () => {
    const g = { ...all(FULL), "math.35183": [graded(40)], "math.35381": [graded(40)], "math.35382": [graded(40)] };   // 40: one retake is enough
    const r = shortestRoute(C, plan(), g);
    expect(short(r)).toEqual([["math.35382", 77, true]]);                                       // the heaviest: 24 + 0.4 × 77 = 54.8 → 55
    expect(r.exams[0].now).toBe(40000);
    const low = { ...g, "math.35183": [graded(5)], "math.35381": [graded(5)], "math.35382": [graded(5)] };
    expect(short(shortestRoute(C, plan(), low)).map(x => x[0])).toEqual(["math.35381", "math.35382"]);
  });

  it("two ways to a requirement: the one with fewer exams, and with as many the one with lower grades", () => {
    const both = [...FULL.filter(s => s !== "ict"), "ict", "physics"];
    const g = without(all(both), "ict.ext", "physics.lab", "physics.alt");
    expect(short(shortestRoute(C, plan(both), g)).map(x => x[0])).toEqual(["ict.ext"]);
    const same = without({ ...all(both), "ict.alt": [graded(10)] }, "ict.ext", "physics.alt");
    expect(short(shortestRoute(C, plan(both), same)).map(x => x[0])).toEqual(["physics.alt"]);
  });

  it("units: an open subject the units do not need is left out; one they need is asked for", () => {
    const more = [...FULL, "cs"];
    expect(shortestRoute(C, plan(more), without(all(more), "cs.ext")).kind).toBe("done");
    const c = with_({ eligibility: { ...SEED_RULE_SET.eligibility, minUnits: 26 } });              // FULL holds 23
    expect(short(shortestRoute(c, plan(more), without(all(more), "cs.ext"))).map(x => x[0])).toEqual(["cs.ext"]);
    const extra = [...FULL, "cs", "cs.project"];
    const r = shortestRoute(c, plan(extra), without(all(extra), "cs.ext", "cs.alt", "cs.project"));
    expect(short(r).map(x => x[0])).toEqual(["cs.project"]);                                       // 5 units with one exam, not 3 with two
  });

  it("the 5-unit subjects the rules ask for are counted too", () => {
    const c = with_({ eligibility: { ...SEED_RULE_SET.eligibility, minUnits: 21, minFiveUnitSubjects: 2 } });
    const extra = [...FULL, "cs", "cs.project"];
    expect(short(shortestRoute(c, plan(extra), without(all(extra), "cs.ext", "cs.project"))).map(x => x[0])).toEqual(["cs.project"]);
  });

  it("a 4-unit subject is not a 5-unit one", () => {
    const c = with_({ eligibility: { ...SEED_RULE_SET.eligibility, minUnits: 21, minFiveUnitSubjects: 2 } }), own = [...FULL, "math4", "cs.project"];
    expect(short(shortestRoute(c, plan(own), without(all(own), "math.35482", "cs.project"))).map(x => x[0])).toEqual(["cs.project"]);
  });

  it("three retakes in one subject are searched; past four, the papers that add most, and it is not called the shortest", () => {
    const three = shortestRoute(C, plan(), { ...all(FULL), "history.ext1": [graded(0)], "history.ext2": [graded(0)], "history.alt": [graded(0)] });
    expect([three.exams.length, three.shortest]).toEqual([2, true]);
    const parts = (n: number) => with_({
      questionnaires: [...SEED_RULE_SET.questionnaires, ...Array.from({ length: 10 }, (_, i) => ({ key: "big." + i, labels: { he: "x" }, codes: [], kind: "external" as const, magen: null }))],
      subjects: SEED_RULE_SET.subjects.map(s => (s.subjectId === "history" ? { ...s, components: Array.from({ length: n }, (_, i) => ({ weightPermille: 1000 / n, questionnaire: "big." + i })) } : s))
    });
    const zero = Object.fromEntries(Array.from({ length: 10 }, (_, i) => ["big." + i, [graded(0)]]));
    const five = shortestRoute(parts(5), plan(), { ...all(FULL), ...zero });
    expect([five.exams.length, five.shortest]).toEqual([3, true]);
    const ten = shortestRoute(parts(10), plan(), { ...all(FULL), ...zero });
    expect([ten.kind, ten.exams.length, ten.exams[0].grade, ten.shortest]).toEqual(["exams", 6, 91, false]);   // 6 × 91 = 546 → 54.6 → 55
  });

  it("two subjects that could retake the same paper: the route holds, and is not called the shortest", () => {
    const c = with_({ eligibility: { ...SEED_RULE_SET.eligibility, minUnits: 26 } }), own = [...FULL.filter(s => s !== "ict"), "cs5", "cs"];
    const g = { ...all(own), "cs.ext": [graded(50)], "cs.alt": [graded(40)], "cs.ext5": [graded(40)] };
    const r = shortestRoute(c, plan(own), g);
    expect([r.kind, r.shortest]).toEqual(["exams", false]);
    expect(certificateStatus(c, plan(own), sit(c, g, r)).status).toBe("eligible");
  });

  it("a requirement that waits for a decision asks for no exam of another subject", () => {
    const own = [...FULL, "physics"];
    const g = { ...without(all(own), "ict.ext"), "ict.ext": [{ attemptId: "x", status: "exempt" as const }], "physics.mechanics": [graded(0)], "physics.electricity": [graded(0)] };
    const r = shortestRoute(with_({ eligibility: { ...SEED_RULE_SET.eligibility, minUnits: 18, minFiveUnitSubjects: 0 } }), plan(own), g);
    expect([r.kind, r.exams, r.remaining.map(x => x.kind)]).toEqual(["stuck", [], ["subjectNeedsDecision"]]);
  });

  it("an exam that completes two subjects is one exam", () => {
    const c = with_({ eligibility: { ...SEED_RULE_SET.eligibility, minUnits: 29 } });
    const two = [...FULL.filter(s => s !== "ict"), "cs5", "cs", "ict.project", "health.project"];  // 18 passed; cs.ext completes cs5 and cs: 26
    const r = shortestRoute(c, plan(two), without(all(two), "cs.ext", "ict.project", "health.project"));
    expect([r.kind, r.exams.length]).toEqual(["exams", 2]);
    expect(short(r).map(x => x[0])).toContain("cs.ext");
  });

  it("two levels of one requirement count once: the second is no way to more units", () => {
    const c = with_({ eligibility: { ...SEED_RULE_SET.eligibility, minUnits: 26 } });
    const levels = [...FULL, "math4", "math5"];
    const g = without(all(levels), "math.35481", "math.35482", "math.35582");
    expect(short(shortestRoute(c, plan(levels), g)).map(x => x[0])).toEqual(["math.35582"]);      // 3 → 5 units with one exam; 4 needs two
  });

  it("what no exam solves is said, never hidden: a school requirement, an exemption, a requirement without a subject, units out of reach", () => {
    const g = without(all(FULL), "history.ext2");
    const item = shortestRoute(C, plan(FULL, { schoolItemsDone: [] }), g);
    expect([item.kind, item.exams.length, item.remaining.map(r => r.kind)]).toEqual(["partial", 1, ["schoolItemMissing"]]);
    const exempt = shortestRoute(C, plan(), { ...g, "civics.ext": [{ attemptId: "x", status: "exempt" }] });
    expect([exempt.kind, short(exempt).map(x => x[0]), exempt.remaining.map(r => r.kind)]).toEqual(["partial", ["history.ext2"], ["subjectNeedsDecision"]]);
    const none = shortestRoute(C, plan(FULL.filter(s => s !== "heritage")), g);
    expect([none.kind, none.remaining.map(r => r.kind)]).toEqual(["partial", ["slotNotChosen"]]);
    const c = with_({ eligibility: { ...SEED_RULE_SET.eligibility, minUnits: 60 } });
    const far = shortestRoute(c, plan(), g);
    expect([far.kind, far.remaining.map(r => r.kind)]).toEqual(["partial", ["unitsShort"]]);
    expect(shortestRoute(C, plan([], { trackId: null }), {})).toMatchObject({ kind: "stuck", exams: [] });
    const broken = shortestRoute(C, plan(), { ...all(FULL), "history.ext1": [{ attemptId: "x", status: "graded", exam: 900 }] });
    expect([broken.kind, broken.remaining.map(r => r.kind)]).toEqual(["stuck", ["subjectInvalid"]]);
  });

  it("a recorded school grade is kept; without one the grade stands for the whole questionnaire", () => {
    const g = without({ ...all(FULL), "ict.alt": [graded(55)] }, "ict.ext");
    const whole = shortestRoute(C, plan(), g).exams[0];
    expect([whole.grade, whole.wholeQuestionnaire]).toEqual([55, true]);
    const kept = shortestRoute(C, plan(), { ...g, "ict.ext": [{ attemptId: "m", status: "not_taken", magen: 90 }] }).exams[0];
    expect([kept.grade, kept.wholeQuestionnaire]).toEqual([39, false]);                            // 0.7 × 39 + 0.3 × 90 = 54.3; 0.7 × that + 16.5 → 54.5 → 55
    const blocked = shortestRoute(C, plan(), { ...g, "ict.ext": [{ attemptId: "b", status: "blocked" }] }).exams[0];
    expect(blocked.missingReason).toBe("blocked");
  });

  it("an exam that must be sat but whose grade does not matter asks for 0, not for nothing", () => {
    const r = shortestRoute(C, plan(), without(all(FULL, 100), "history.alt"));
    expect(short(r)).toEqual([["history.alt", 0, false]]);
  });

  it("«the last one counts»: a retake replaces the grade, and the route still holds", () => {
    const c = with_({ retakePolicy: "latest" });
    const g = { ...all(FULL), "math.35183": [graded(40)], "math.35381": [graded(40)], "math.35382": [graded(40)] };
    const r = shortestRoute(c, plan(), g);
    expect(r.exams).toHaveLength(1);
    expect(certificateStatus(c, plan(), sit(c, g, r)).status).toBe("eligible");
  });

  it("the search is bounded: at its bound the route still holds, and is not called the shortest", () => {
    const more = [...FULL, "cs", "cs.project", "ict.project"];
    const g = without(all(more), "cs.ext", "cs.project", "ict.project", "history.ext2");
    const c = with_({ eligibility: { ...SEED_RULE_SET.eligibility, minUnits: 28 } });
    const cut = shortestRoute(c, plan(more), g, 1), whole = shortestRoute(c, plan(more), g);
    expect([cut.shortest, whole.shortest]).toEqual([false, true]);
    expect(certificateStatus(c, plan(more), sit(c, g, cut)).status).toBe("eligible");
    expect(cut.exams.length).toBeGreaterThan(whole.exams.length);
  });

  it("300 random records: the engine confirms every route, and no other choice of subjects needs fewer exams or lower grades", () => {
    let seed = 51;
    const rnd = (k: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * k); };
    const c = with_({ eligibility: { ...SEED_RULE_SET.eligibility, minUnits: 27 } });
    const kinds = new Set<string>();
    for (let round = 0; round < 300; round++) {
      const subjects = [...FULL, "biology", "cs", "cs.project", ...(rnd(2) ? ["math4"] : [])];
      const g: Record<string, Attempt[]> = {};
      for (const k of new Set(subjects.flatMap(id => questionnairesOf(c, id)))) if (rnd(8) > 0) g[k] = [graded(rnd(10) === 0 ? 20 + rnd(30) : 55 + rnd(45))];
      const p = plan(subjects), r = shortestRoute(c, p, g);
      kinds.add(r.kind);
      const after = certificateStatus(c, p, sit(c, g, r));
      expect(after.reasons).toEqual(r.remaining);
      if (r.kind !== "exams") continue;
      expect(after.status).toBe("eligible");
      // one exam less, or every exam a grade lower, is not enough
      for (const e of r.exams) expect(certificateStatus(c, p, sit(c, g, { ...r, exams: r.exams.filter(x => x !== e) })).status).not.toBe("eligible");
      // every other set of open subjects, each passed by its own missing exams
      const open = subjects.filter(id => subjectResult(c, id, g).passed !== true);
      const ways = open.map(id => questionnairesOf(c, id).filter(k => !g[k]));
      for (let mask = 0; mask < 1 << open.length; mask++) {
        const exams = new Set(ways.filter((_, i) => mask & (1 << i)).flat());
        if (exams.size >= r.exams.length) continue;
        let g2: StudentGrades = g;
        for (const k of exams) g2 = sitExam(c, g2, k, 100);
        expect(certificateStatus(c, p, g2).status).not.toBe("eligible");
      }
    }
    expect(kinds.has("exams")).toBe(true);
  });
});
