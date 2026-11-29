// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { render, cleanup, within } from "@testing-library/react";
import {
  ASSESSMENT_ACTIVITY_POLICY, ASSESSMENT_ACTIVITY_CONTEXT_USES, assessmentActivityAllowed, assessmentActivityEntry,
  assessmentActivityUse, examActivityContext, normalizeActivityContext
} from "./assessmentActivityPolicy";
import { assessmentActivityConfigReadable } from "./assessmentActivityConfig";
import { ASSESSMENT_SAFE_ACTIVITIES } from "./assessmentActivity";
import { AssessmentActivityContext, AssessmentActivityRegistryProvider } from "./AssessmentActivityContext";
import { assessmentDemoRegistry, statefulDescriptor } from "./assessmentActivityFixtures";
import { productionActivityRegistry } from "./learning/activities/engine";
import { validateStructuredExam } from "./examQuality";
import type { StructuredExam } from "./examTypes";

// Phase SIM-1 (docs/enterprise-learn-then-solve-simulations-sim.md) — the shared WHICH / WHERE policy of exam-context activities.
afterEach(cleanup);
const d = (kind: string, key: string, version: unknown = 1, extra: Record<string, unknown> = {}) => ({ id: "a1", kind, key, version, title: "نشاط", ...extra });

describe("SIM-1 — the code-owned activity policy (which identity, which class, which context)", () => {
  it("P1 — the client's exam-safe list and the policy table hold the SAME identities, with the learning registry's chunks and capabilities", () => {
    expect(ASSESSMENT_SAFE_ACTIVITIES.map(a => [a.kind, a.key, a.versions])).toEqual(ASSESSMENT_ACTIVITY_POLICY.map(e => [e.kind, e.key, [...e.versions]]));
    const engine = readFileSync("src/learning/activities/engine.ts", "utf8");
    const own = readFileSync("src/assessmentActivity.ts", "utf8");
    const flags = (text: string) => Object.fromEntries([...text.matchAll(/(\w+): true/g)].map(m => [m[1], true]));
    for (const a of ASSESSMENT_SAFE_ACTIVITIES) {
      const learning = productionActivityRegistry.list().find(l => l.kind === a.kind && l.key === a.key);
      expect(learning, a.key).toBeTruthy();
      expect([...a.versions], a.key).toEqual([...learning!.versions]);
      // the learning registry's own entry: the same lazy chunk and the same capabilities
      const m = engine.match(new RegExp('kind: "' + a.kind + '",\\s*key: "' + a.key + '",\\s*versions: \\[1\\],\\s*load: \\(\\) => import\\("\\./(\\w+)"\\),\\s*capabilities: (\\{[^}]*\\})'));
      expect(m, a.key).toBeTruthy();
      expect(own, a.key).toContain('key: "' + a.key + '", versions: [1], load: () => import("./learning/activities/' + m![1] + '")');
      expect(a.capabilities, a.key).toEqual(flags(m![2]));
    }
    expect(Object.isFrozen(ASSESSMENT_ACTIVITY_POLICY)).toBe(true);
    for (const e of ASSESSMENT_ACTIVITY_POLICY) expect(Object.isFrozen(e)).toBe(true);
  });

  it("P2 — classes per context (D1 / D2): every class in training, explainer and replay in homework, none in an official exam", () => {
    expect([...ASSESSMENT_ACTIVITY_CONTEXT_USES.training]).toEqual(["explainer", "replay", "sandbox"]);
    expect([...ASSESSMENT_ACTIVITY_CONTEXT_USES.homework]).toEqual(["explainer", "replay"]);
    expect([...ASSESSMENT_ACTIVITY_CONTEXT_USES.exam]).toEqual([]);
    expect(Object.keys(ASSESSMENT_ACTIVITY_CONTEXT_USES).sort()).toEqual(["exam", "homework", "training"]);
    expect(assessmentActivityAllowed(d("simulation", "ds-trace"), "homework")).toBe(true);
    expect(assessmentActivityAllowed(d("interactive-diagram", "osi-layers"), "homework")).toBe(true);
    expect(assessmentActivityAllowed(d("simulation", "ds-trace"), "exam")).toBe(false);
    expect(assessmentActivityAllowed(d("interactive-diagram", "osi-layers"), "exam")).toBe(false);
    expect(assessmentActivityAllowed(d("simulation", "automaton-trace"), "homework")).toBe(false);
    expect(assessmentActivityAllowed(d("simulation", "automaton-trace"), "exam")).toBe(false);
    expect(assessmentActivityAllowed(d("simulation", "automaton-trace"), "training")).toBe(true);
    expect(assessmentActivityUse(d("simulation", "automaton-trace"))).toBe("sandbox");
  });

  it("P3 — fails closed: unknown identity / wrong kind / version / a solution window / trust claims / unknown context", () => {
    for (const bad of [
      d("simulation", "does-not-exist"), d("interactive-diagram", "ds-trace"), d("simulation", "ds-trace", 2), d("simulation", "ds-trace", "1"),
      d("simulation", "ds-trace", 1.5), d("guided", "ds-solution"), d("guided", "reveal"), null, [], "ds-trace",
      Object.create({ kind: "simulation", key: "ds-trace", version: 1 })
    ]) {
      expect(assessmentActivityEntry(bad)).toBeUndefined();
      expect(assessmentActivityAllowed(bad, "training")).toBe(false);
    }
    // a descriptor cannot claim its own class or context
    expect(assessmentActivityAllowed(d("simulation", "automaton-trace", 1, { use: "explainer", assessmentUse: "replay", context: "training" }), "homework")).toBe(false);
    expect(normalizeActivityContext("training")).toBe("training");
    expect(normalizeActivityContext("homework")).toBe("homework");
    for (const c of [undefined, null, "", "Training", "TRAINING", " training", "Homework", "assessment", "exam", 1, { activityContext: "training" }]) {
      expect(normalizeActivityContext(c)).toBe("exam");
      expect(assessmentActivityAllowed(d("simulation", "ds-trace"), c)).toBe(false);
    }
  });

  it("P4 — the exam context: an explicit server context wins; else the cover: «تدريب» training, no type homework, «امتحان» or unreadable exam", () => {
    expect(examActivityContext({}, "training")).toBe("training");
    expect(examActivityContext({ coverPage: { activityType: "training" } }, "exam")).toBe("exam");
    expect(examActivityContext({ coverPage: { activityType: "exam" } }, "training")).toBe("training");
    expect(examActivityContext({ coverPage: { activityType: "exam" } }, "homework")).toBe("exam");   // "homework" cannot loosen
    expect(examActivityContext({})).toBe("homework");
    expect(examActivityContext({ coverPage: { enabled: true } })).toBe("homework");
    expect(examActivityContext({ coverPage: { activityType: "training" } })).toBe("training");
    expect(examActivityContext({ coverPage: { activityType: "exam" } })).toBe("exam");
    for (const cover of [{ activityType: "Training" }, { activityType: "quiz" }, { activityType: null }, "training", []]) expect(examActivityContext({ coverPage: cover })).toBe("exam");
    expect(examActivityContext({ activityType: "training" })).toBe("homework");     // only the cover's own field counts
    expect(examActivityContext(null)).toBe("homework");
  });

  it("P5 — config readability uses the renderer's own strict reader; identities without a pure reader say undefined", () => {
    const trace = { code: "int x = 1;", steps: [{ line: 1, note: "x يأخذ 1", out: "", frames: [{ name: "Main", vars: [["x", { t: "v", s: "1" }]] }] }] };
    expect(assessmentActivityConfigReadable(d("simulation", "csharp-trace", 1, { config: trace }))).toBe(true);
    expect(assessmentActivityConfigReadable(d("simulation", "csharp-trace", 1, { config: { lines: "x" } }))).toBe(false);
    expect(assessmentActivityConfigReadable(d("simulation", "ds-trace", 1, { config: {} }))).toBe(false);
    expect(assessmentActivityConfigReadable(d("interactive-diagram", "osi-layers", 1, { config: {} }))).toBeUndefined();
    expect(assessmentActivityConfigReadable(d("simulation", "nope", 1, { config: {} }))).toBeUndefined();
  });

  it("P6 — finalization warns (never blocks) when an approved activity's config cannot be drawn", () => {
    const exam = (activity: unknown) => ({ examId: "e", title: "t", sections: [{ id: "s1", title: "ق", questions: [{ id: "q1", presentationType: "shortAnswer", text: "س", marks: 1, answer: { correct: "1" }, activity }] }] }) as unknown as StructuredExam;
    const bad = validateStructuredExam(exam(d("simulation", "ds-trace", 1, { config: { nope: 1 } }))).filter(i => i.code === "ACTIVITY_CONFIG_UNREADABLE");
    expect(bad).toHaveLength(1);
    expect(bad[0].severity).toBe("warning");
    expect(validateStructuredExam(exam(d("interactive-diagram", "osi-layers", 1, { config: {} }))).some(i => i.code === "ACTIVITY_CONFIG_UNREADABLE")).toBe(false);
    expect(validateStructuredExam(exam(d("simulation", "unknown-thing", 1, { config: {} }))).some(i => i.code === "ACTIVITY_CONFIG_UNREADABLE")).toBe(false);
  });
});

describe("SIM-1 — the student surface of a withheld activity", () => {
  it("P7 — an activity the server marked withheld shows the static fallback, never the live renderer", async () => {
    const { container } = render(<AssessmentActivityContext descriptor={d("simulation", "automaton-trace", 1, { description: "جرّب كلمات على الآلة", withheld: true })} scope="question" />);
    expect(await within(container).findByText(/عرض بديل ثابت|سيتوفر هذا النشاط/)).toBeTruthy();
    expect(within(container).getByText("جرّب كلمات على الآلة")).toBeTruthy();
    expect(container.querySelector(".iex-activity-status")).toBeNull();
  });
  it("P8 — the mark is the switch: the same descriptor renders live without it and as the fallback with it", async () => {
    const live = render(<AssessmentActivityRegistryProvider registry={assessmentDemoRegistry}><AssessmentActivityContext descriptor={statefulDescriptor} scope="question" /></AssessmentActivityRegistryProvider>);
    expect(await within(live.container).findByTestId("demo-activity")).toBeTruthy();
    live.unmount();
    const off = render(<AssessmentActivityRegistryProvider registry={assessmentDemoRegistry}><AssessmentActivityContext descriptor={{ ...statefulDescriptor, withheld: true }} scope="question" /></AssessmentActivityRegistryProvider>);
    expect(await within(off.container).findByText(/عرض بديل ثابت|سيتوفر هذا النشاط/)).toBeTruthy();
    expect(within(off.container).queryByTestId("demo-activity")).toBeNull();
    // only the exact boolean true counts (anything else cannot be mistaken for the mark)
    for (const v of ["true", 1, {}]) {
      const r = render(<AssessmentActivityRegistryProvider registry={assessmentDemoRegistry}><AssessmentActivityContext descriptor={{ ...statefulDescriptor, withheld: v }} scope="question" /></AssessmentActivityRegistryProvider>);
      expect(await within(r.container).findByTestId("demo-activity")).toBeTruthy();
      r.unmount();
    }
  });
});
