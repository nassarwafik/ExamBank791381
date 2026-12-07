// @vitest-environment happy-dom
/// <reference types="node" />
// BGR16 — «بجروتي+»: the physics final in its parts, as the owner's table gives it (2026-12-07, design record §30): mechanics 36361
// 30 %, electricity 36371 25 %, lab 36376 / 36386 15 %, school assessment 36283 30 %, final 36580. The class sheet heads a column by the
// PART its questionnaire's name names (מכניקה / חשמל / …), and by its kind only when the name says nothing more than its subject.
// Synthetic names and data only.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import { compileRuleSet, subjectResult } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import BagrutPage from "./BagrutPage";
import { partName } from "./bagrutView";
import { fx, request, routeFetch, storedRecord, type Json, type Platform } from "./testing/bagrutServer";

const SEED = compileRuleSet(SEED_RULE_SET);

describe("BGR16 the physics final in its parts", () => {
  it("the seed: four parts with the owner's weights, numbers and names; the final is 36580", () => {
    const physics = SEED.subject.get("physics")!;
    expect([physics.mainCode, physics.units]).toEqual(["36580", 5]);
    expect(physics.components.map(part => {
      const q = SEED.questionnaire.get((part as { questionnaire: string }).questionnaire)!;
      return [q.labels.he, q.codes, part.weightPermille];
    })).toEqual([
      ["פיזיקה מכניקה (הערכה חיצונית)", ["36361"], 300],
      ["פיזיקה חשמל (הערכה חיצונית)", ["36371"], 250],
      ["פיזיקה מעבדה רגילה או מעבדת חקר (הערכה חיצונית)", ["36376", "36386"], 150],
      ["פיזיקה קרינה וחומר או חלופה מאושרת (הערכה בית ספרית)", ["36283", "36282"], 300]]);
  });

  it("the final is the parts weighed: 0.3·80 + 0.25·70 + 0.15·90 + 0.3·100 = 85", () => {
    const g = (exam: number) => [{ attemptId: "a", status: "graded" as const, exam }];
    const grades = { "physics.mechanics": g(80), "physics.electricity": g(70), "physics.lab": g(90), "physics.alt": g(100) };
    expect([subjectResult(SEED, "physics", grades).final, subjectResult(SEED, "physics", grades).passed]).toEqual([85, true]);
  });

  it("partName: the part a questionnaire's name names, without its subject's words, its «(…)» note or its units note", () => {
    expect(partName("פיזיקה מכניקה (הערכה חיצונית)", "פיזיקה")).toBe("מכניקה");
    expect(partName("ערבית דקדוק (הערכה חיצונית)", "ערבית 5 יח\"ל")).toBe("דקדוק");               // the words shared from the start
    expect(partName("עברית - לשון (הערכה חיצונית)", "עברית")).toBe("לשון");                        // a dash left at the start
    expect(partName("אנגלית בחינה בעל פה - 3 יח\"ל", "אנגלית 3 יח\"ל")).toBe("בחינה בעל פה");        // a units note
    // nothing but the subject, a number or a units note: "" — the column is headed by its kind
    expect(partName("היסטוריה (הערכה חיצונית) 1", "היסטוריה")).toBe("");
    expect(partName("מדעי המחשב (הערכה חיצונית)", "מדעי המחשב 5 יח\"ל")).toBe("");
    expect(partName("פרויקט מדעי המחשב - 5 יח\"ל", "פרויקט מדעי המחשב")).toBe("");
  });
});

const { ALIA } = fx;
const HOMEROOM = { scope: "homeroom", classId: "cA" };
let p: Platform, cohortId: string;
const save = (studentId: string, expectedRev: number, ops: Json[]) =>
  request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, ...HOMEROOM, students: [{ studentId, expectedRev, ops }] });

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  routeFetch(() => p);
  await save("s101", 0, [{ kind: "plan.set", trackId: null, subjects: ["physics", "history"], schoolItemsDone: [] }]);
  await save("s102", 0, [{ kind: "plan.set", trackId: null, subjects: ["physics"], schoolItemsDone: [] }]);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("BGR16 the class sheet heads physics by its parts", () => {
  it("מכניקה / חשמל / the lab / the school assessment, each with its number and weight; typed parts give the engine's final", async () => {
    render(<BagrutPage token={p.token[ALIA]} />);
    const sheet = await screen.findByRole("region", { name: /^إدخال علامات كل المواد: / });
    const heads = within(sheet).getAllByRole("columnheader").filter(th => /^פיזיקה /.test(th.getAttribute("title") || ""));
    expect(heads.map(th => [(th.querySelector("[aria-hidden='true']") as HTMLElement).textContent, th.getAttribute("title")])).toEqual([
      ["מכניקה", "פיזיקה מכניקה (הערכה חיצונית) · 36361 · 30%"],
      ["חשמל", "פיזיקה חשמל (הערכה חיצונית) · 36371 · 25%"],
      ["מעבדה רגילה או מעבדת חקר", "פיזיקה מעבדה רגילה או מעבדת חקר (הערכה חיצונית) · 36376 · 15%"],
      ["קרינה וחומר או חלופה מאושרת", "פיזיקה קרינה וחומר או חלופה מאושרת (הערכה בית ספרית) · 36283 · 30%"]]);
    // history keeps its kind words: its names say nothing more than «היסטוריה»
    const history = within(sheet).getAllByRole("columnheader").filter(th => /^היסטוריה /.test(th.getAttribute("title") || ""));
    expect(history.map(th => (th.querySelector("[aria-hidden='true']") as HTMLElement).textContent)).toEqual(["خارجي 1", "خارجي 2", "بديل"]);

    const cell = (name: string) => within(sheet).getByLabelText("علامة طالب تجريبي 102 في «" + name + "»") as HTMLInputElement;
    fireEvent.change(cell("פיזיקה מכניקה (הערכה חיצונית)"), { target: { value: "80" } });
    fireEvent.change(cell("פיזיקה חשמל (הערכה חיצונית)"), { target: { value: "70" } });
    fireEvent.change(cell("פיזיקה מעבדה רגילה או מעבדת חקר (הערכה חיצונית)"), { target: { value: "90" } });
    fireEvent.change(cell("פיזיקה קרינה וחומר או חלופה מאושרת (הערכה בית ספרית)"), { target: { value: "100" } });
    const row = cell("פיזיקה מכניקה (הערכה חיצונית)").closest("tr") as HTMLElement;
    expect(row.querySelector("td.is-final")?.textContent).toBe("ناقصبعد الحفظ: 85");
    fireEvent.click(screen.getByRole("button", { name: "حفظ العلامات (4)" }));
    expect(await screen.findByText("حُفظت علامات 1 طالب.")).toBeTruthy();
    const stored = storedRecord(p, cohortId, "s102") as Json & { grades: Record<string, { exam: number }[]> };
    expect(["physics.mechanics", "physics.electricity", "physics.lab", "physics.alt"].map(k => stored.grades[k][0].exam)).toEqual([80, 70, 90, 100]);
  });
});
