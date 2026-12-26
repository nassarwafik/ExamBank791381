import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, courseIds, courseIndex, readCourseModules, searchPassages, indexStats } from "../src/lib/assistant/retrieval-index.js";
import { foldText } from "../src/lib/assistant/retrieval-text.js";

// AI1 (H7-1) — the exit criterion of docs/enterprise-h7-ai-educational-assistant.md §7: reference questions whose correct passage is
// retrieved in the first three results for at least 90% of them. Method and the full tables: docs/enterprise-assistant-retrieval-ai1.md §6.
//   • DEVELOPMENT set (68 questions): written from pages picked by a fixed stride, used while the method was developed;
//   • HELD-OUT set (156 questions, at least 50): batch 1 (24) written after the AI1 method was frozen, batch 2 (33) after the RF1 method
//     was frozen, batch 3 (33) after the RF3 method was frozen, batch 4 (33) after CF1 round 1 froze its method and batch 5 (33) after
//     CF1 round 2 froze its method (both on the CF1 content), each from its own stride — never used to tune the method. The sets as they
//     stood before CF1 (all 158, held-out 90) are printed apart, so a later batch can never hide a drop on them.
// A question is answered when a returned passage contains one of its evidence strings (folded). STRICT = the evidence as first written;
// JUDGED = plus the passages accepted by a pooled judgement of a miss's top three (`judgedEvidence`, listed in the design record).
// `qtype`: "answer" (the book explains what is asked) or "locate" (find an exercise / exam question; its evidence is the statement).
// Scope = the question's whole course (a student entitled to that one book).
//
// THE FLOORS ARE RATIOS AT THE H7 CRITERION AND ARE NEVER LOWERED: strict top-3 ≥ 0.90 over all the questions, and ≥ 0.90 over the
// held-out set. When a change to the books (or to the method) makes a floor fail, the pull request that makes the change fixes
// retrieval, or re-targets the reference questions whose page moved or vanished — each one named, with the reason, in the design
// record. The threshold, the scope and the strict evidence rule are never changed to pass.

const H7_TOP3 = 0.9;
const load = f => JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", f), "utf8"));
const DEV = load("assistant-retrieval-ai1-eval.json").items;
const HELD = load("assistant-retrieval-ai1-heldout.json").items;
const MODULES = Object.fromEntries(courseIds().map(c => [c, readCourseModules(DATA_DIR, c).map(m => m.moduleId)]));

function evaluate(items, { judged }) {
  let top1 = 0, top3 = 0, rr = 0;
  const misses = [];
  for (const it of items) {
    const evidence = it.evidence.concat(judged ? it.judgedEvidence || [] : []).map(foldText);
    const results = searchPassages(it.q, [{ courseId: it.courseId, moduleIds: MODULES[it.courseId] }], { k: 10 });
    const rank = results.findIndex(p => evidence.some(e => foldText(p.text).includes(e)));
    if (rank === 0) top1 += 1;
    if (rank >= 0 && rank < 3) top3 += 1; else misses.push(it.id);
    if (rank >= 0) rr += 1 / (rank + 1);
  }
  return { n: items.length, top1, top3, mrr: rr / items.length, misses };
}
const ratio = r => r.top3 / r.n;
const report = (label, r) => console.log(`[AI1 eval] ${label}: n=${r.n} top-1 ${r.top1} (${(r.top1 / r.n).toFixed(3)}) · top-3 ${r.top3} (${(r.top3 / r.n).toFixed(3)}) · MRR@10 ${r.mrr.toFixed(3)} · top-3 misses: ${r.misses.join(", ") || "none"}`);

describe("AI1 reference questions — the sets themselves", () => {
  it("at least 50 held-out questions, unique ids, typed, Arabic with English / command / code ones, every course of the books", () => {
    const all = DEV.concat(HELD);
    expect(DEV.length).toBe(68);
    expect(HELD.length).toBeGreaterThanOrEqual(50);
    expect(HELD.length).toBe(156);
    expect(new Set(all.map(i => i.id)).size).toBe(all.length);
    for (const it of all) expect(["answer", "locate"], it.id).toContain(it.qtype);
    for (const it of HELD) expect([1, 2, 3, 4, 5], it.id).toContain(it.batch);
    expect(all.filter(i => i.lang === "en").length).toBeGreaterThanOrEqual(5);
    expect(new Set(all.map(i => i.courseId))).toEqual(new Set(courseIds()));
    for (const batch of [2, 3, 4, 5]) expect(new Set(HELD.filter(i => i.batch === batch).map(i => i.courseId))).toEqual(new Set(courseIds()));
    for (const batch of [3, 4, 5]) expect(HELD.filter(i => i.batch === batch).length).toBe(33);
  });

  it("every evidence string (strict and judged) is really in the index: on its question's page, or in the passage that was judged", () => {
    // The index holds no solution content (owner decision, 2026-12-26), so evidence can never point into a solution.
    for (const it of DEV.concat(HELD)) {
      const passages = courseIndex(it.courseId).passages;
      for (const e of it.evidence) expect(passages.some(p => p.pageId === it.pageId && foldText(p.text).includes(foldText(e))), it.id + ": " + e).toBe(true);
      for (const e of it.judgedEvidence || []) expect(passages.some(p => foldText(p.text).includes(foldText(e))), it.id + ": " + e).toBe(true);
      for (const e of it.evidence.concat(it.judgedEvidence || [])) expect(foldText(e).length, it.id).toBeGreaterThanOrEqual(5);
    }
  });
});

describe("AI1 retrieval quality — top-3 recall of the reference questions (ratio floors at the H7 criterion, never lowered)", () => {
  const ALL = DEV.concat(HELD);
  const answerOnly = items => items.filter(i => i.qtype === "answer");

  it("the H7 exit criterion over all the questions: strict top-3 ≥ 0.90", () => {
    const r = evaluate(ALL, { judged: false });
    report("all, strict", r);
    report("all, judged", evaluate(ALL, { judged: true }));
    expect(ratio(r)).toBeGreaterThanOrEqual(H7_TOP3);
  });

  it("the H7 exit criterion over the held-out set (≥ 50 questions never used to tune): strict top-3 ≥ 0.90", () => {
    const r = evaluate(HELD, { judged: false });
    report("held-out, strict", r);
    report("held-out, judged", evaluate(HELD, { judged: true }));
    report("held-out batch 1, strict", evaluate(HELD.filter(i => i.batch === 1), { judged: false }));
    report("held-out batch 2, strict", evaluate(HELD.filter(i => i.batch === 2), { judged: false }));
    report("held-out batch 3, strict", evaluate(HELD.filter(i => i.batch === 3), { judged: false }));
    report("held-out batch 4, strict", evaluate(HELD.filter(i => i.batch === 4), { judged: false }));
    report("held-out batch 5, strict", evaluate(HELD.filter(i => i.batch === 5), { judged: false }));
    expect(HELD.length).toBeGreaterThanOrEqual(50);
    expect(ratio(r)).toBeGreaterThanOrEqual(H7_TOP3);
  });

  it("no dilution: the sets as they stood before CF1 keep the same floors (all 158 ≥ 0.90, held-out 90 ≥ 0.90)", () => {
    const before = HELD.filter(i => i.batch <= 3);
    expect(DEV.length + before.length).toBe(158);
    expect(ratio(evaluate(DEV.concat(before), { judged: false }))).toBeGreaterThanOrEqual(H7_TOP3);
    expect(ratio(evaluate(before, { judged: false }))).toBeGreaterThanOrEqual(H7_TOP3);
  });

  it("reported, not gated: the development set, and every set without the 'locate' questions", () => {
    // Honest reporting: the development set alone and the answer-type slices sit just below or just above 0.90; they are printed so
    // a reviewer sees them, and the gate stays on the two criteria above.
    report("development, strict", evaluate(DEV, { judged: false }));
    // the sets as they stood before CF1: all 158 and held-out 90; and the original 125 (development + batches 1–2)
    report("all before CF1 (158), strict", evaluate(DEV.concat(HELD.filter(i => i.batch <= 3)), { judged: false }));
    report("held-out before CF1 (batches 1–3), strict", evaluate(HELD.filter(i => i.batch <= 3), { judged: false }));
    report("original 125, strict", evaluate(DEV.concat(HELD.filter(i => i.batch <= 2)), { judged: false }));
    report("development, judged", evaluate(DEV, { judged: true }));
    report("all, strict, answer-type only", evaluate(answerOnly(ALL), { judged: false }));
    report("held-out, strict, answer-type only", evaluate(answerOnly(HELD), { judged: false }));
    report("development, strict, answer-type only", evaluate(answerOnly(DEV), { judged: false }));
    expect(answerOnly(ALL).length).toBeGreaterThan(0);
  });
});

describe("AI1 index size budget", () => {
  // Measured over all 11 courses, without solution content (RF2): 2,561 passages, 1,999,391 bytes of passage text, 5,592,847 bytes
  // serialised (JSON of passages + postings); RF1 measured 2,581 / 2,021,721 / 5,710,714. The budget leaves ~15% for book growth, not room for a design change
  // (whole pages unbounded, solutions, practice blocks or configs indexed, a second copy of the text). RF1 tightened it from
  // 3,450 / 2,750,000 / 7,450,000 when the solutions left the index.
  const BUDGET = Object.freeze({ passages: 2_970, textBytes: 2_325_000, serialisedBytes: 6_570_000 });
  it("the index of all the books stays within its budget", () => {
    const total = { passages: 0, textBytes: 0, serialisedBytes: 0, terms: 0, postings: 0 };
    for (const c of courseIds()) { const s = indexStats(courseIndex(c)); for (const k of Object.keys(total)) total[k] += s[k]; }
    console.log(`[AI1 index size] passages ${total.passages} · text ${total.textBytes} B · serialised ${total.serialisedBytes} B · terms ${total.terms} · postings ${total.postings}`);
    expect(total.passages).toBeLessThanOrEqual(BUDGET.passages);
    expect(total.textBytes).toBeLessThanOrEqual(BUDGET.textBytes);
    expect(total.serialisedBytes).toBeLessThanOrEqual(BUDGET.serialisedBytes);
  });
});
