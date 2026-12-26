// @vitest-environment happy-dom
// BGR60 — «بجروتي+»: the class table of a layer in which one student is in TWO classes (design record §71): what is typed for him is
// sent once. Before, he was sent twice: saved the first time, refused as «changed» the second, and shown as both.
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { compileRuleSet } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import BagrutClassTable from "./BagrutClassTable";
import type { BagrutHomeroom } from "./bagrutApi";

const SEED = compileRuleSet(SEED_RULE_SET);
const student = (userId: string, displayName: string) => ({ userId, displayName, record: { rev: 0, plan: { trackId: null, subjects: ["history"], schoolItemsDone: [] }, grades: {}, estimate: null, staffNote: "", interventions: [] }, results: null });
const ROOMS = [{ classId: "cA", name: "يب 1", students: [student("s1", "طالب تجريبي 1"), student("s2", "طالب تجريبي 2")] }, { classId: "cB", name: "يب 2", students: [student("s1", "طالب تجريبي 1")] }] as unknown as BagrutHomeroom[];

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function Table() {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  return <BagrutClassTable token="t" scopeRef={{ cohortId: "bc_1", scope: "layer" }} compiled={SEED} homerooms={ROOMS} drafts={drafts} onDrafts={setDrafts} onSaved={async () => {}} onOpenStudent={() => {}} />;
}

it("a student in two classes of the layer is saved once, and counted once", async () => {
  const sent: { studentId: string }[][] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const { students } = JSON.parse(String(init.body)) as { students: { studentId: string }[] };
    sent.push(students);
    // as the server answers: the second save of one student follows a revision that has moved
    const seen = new Set<string>();
    const results = students.map(x => { const again = seen.has(x.studentId); seen.add(x.studentId); return again ? { studentId: x.studentId, ok: false, code: "BAGRUT_STALE", rev: 1 } : { studentId: x.studentId, ok: true, rev: 1, changed: 1 }; });
    return new Response(JSON.stringify({ ok: true, results }), { status: 200, headers: { "Content-Type": "application/json" } });
  });
  render(<Table />);
  fireEvent.change(screen.getAllByLabelText(/^علامة طالب تجريبي 1 في /)[0], { target: { value: "80" } });
  fireEvent.click(screen.getByRole("button", { name: /^حفظ العلامات/ }));
  await screen.findByText("حُفظت علامات 1 طالب.");
  expect(sent.map(x => x.map(i => i.studentId))).toEqual([["s1"]]);
});
