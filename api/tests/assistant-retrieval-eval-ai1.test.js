import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, courseIds, courseIndex, readCourseModules, searchPassages, indexStats } from "../src/lib/assistant/retrieval-index.js";
import { foldText } from "../src/lib/assistant/retrieval-text.js";

// AI1 (H7-1) — the exit criterion of docs/enterprise-h7-ai-educational-assistant.md §7: reference questions whose correct passage is
// retrieved in the first three results for at least 90% of them. Method and the full tables: docs/enterprise-assistant-retrieval-ai1.md §6.
//   • DEVELOPMENT set (68 questions): written from pages picked by a fixed stride, used while the method was developed;
//   • HELD-OUT set (24 questions): written after the method was frozen, from a second stride, evaluated once.
// A question is answered when a returned passage contains one of its evidence strings (folded). STRICT = the evidence as first written;
// JUDGED = plus the passages accepted by a pooled judgement of a miss's top three (`judgedEvidence`, listed in the design record).
// Scope = the question's whole course (a student entitled to that one book). Every floor below is the count ACTUALLY achieved on this
// head — never lower it to pass; a change that improves retrieval raises it.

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
const report = (label, r) => console.log(`[AI1 eval] ${label}: n=${r.n} top-1 ${r.top1} (${(r.top1 / r.n).toFixed(3)}) · top-3 ${r.top3} (${(r.top3 / r.n).toFixed(3)}) · MRR@10 ${r.mrr.toFixed(3)} · top-3 misses: ${r.misses.join(", ") || "none"}`);

describe("AI1 reference questions — the sets themselves", () => {
  it("at least 50 questions, unique ids, Arabic with English / command / code ones, every course of the books", () => {
    const all = DEV.concat(HELD);
    expect(DEV.length).toBe(68);
    expect(HELD.length).toBe(24);
    expect(new Set(all.map(i => i.id)).size).toBe(all.length);
    expect(all.filter(i => i.lang === "en").length).toBeGreaterThanOrEqual(5);
    expect(new Set(all.map(i => i.courseId))).toEqual(new Set(courseIds()));
  });

  it("every evidence string (strict and judged) is really in the book: on its question's page, or in the passage that was judged", () => {
    for (const it of DEV.concat(HELD)) {
      const passages = courseIndex(it.courseId).passages;
      for (const e of it.evidence) expect(passages.some(p => p.pageId === it.pageId && foldText(p.text).includes(foldText(e))), it.id + ": " + e).toBe(true);
      for (const e of it.judgedEvidence || []) expect(passages.some(p => foldText(p.text).includes(foldText(e))), it.id + ": " + e).toBe(true);
      for (const e of it.evidence.concat(it.judgedEvidence || [])) expect(foldText(e).length, it.id).toBeGreaterThanOrEqual(5);
    }
  });
});

describe("AI1 retrieval quality — top-3 recall of the reference questions (floors = achieved on this head)", () => {
  const devStrict = evaluate(DEV, { judged: false });
  const devJudged = evaluate(DEV, { judged: true });
  const heldStrict = evaluate(HELD, { judged: false });
  const heldJudged = evaluate(HELD, { judged: true });
  const allStrict = evaluate(DEV.concat(HELD), { judged: false });
  const allJudged = evaluate(DEV.concat(HELD), { judged: true });

  it("the H7 exit criterion: ≥ 90% of all 92 questions find their passage in the first three results (strict evidence)", () => {
    report("all, strict", allStrict);
    expect(allStrict.top3).toBeGreaterThanOrEqual(84);                       // 84 / 92 = 0.913
    expect(allStrict.top3 / allStrict.n).toBeGreaterThanOrEqual(0.9);
  });

  it("with the pooled judgement: 88 of 92", () => {
    report("all, judged", allJudged);
    expect(allJudged.top3).toBeGreaterThanOrEqual(88);                       // 88 / 92 = 0.957
    expect(allJudged.top3 / allJudged.n).toBeGreaterThanOrEqual(0.9);
  });

  it("each set on its own (reported honestly: the development set alone is below 90% on strict evidence)", () => {
    report("development, strict", devStrict);
    report("development, judged", devJudged);
    report("held-out, strict", heldStrict);
    report("held-out, judged", heldJudged);
    expect(devStrict.top3).toBeGreaterThanOrEqual(61);                       // 61 / 68 = 0.897
    expect(devJudged.top3).toBeGreaterThanOrEqual(64);                       // 64 / 68 = 0.941
    expect(heldStrict.top3).toBeGreaterThanOrEqual(23);                      // 23 / 24 = 0.958
    expect(heldJudged.top3).toBeGreaterThanOrEqual(24);                      // 24 / 24
  });
});

describe("AI1 index size budget", () => {
  // Measured on this head over all 11 courses: 2,972 passages, 2,386,658 bytes of passage text, 6,478,235 bytes serialised
  // (JSON of passages + postings), ~36 MB of heap once every course is built. The budget leaves ~15% for book growth, not room for a
  // design change (whole pages unbounded, practice blocks or configs indexed, a second copy of the text).
  const BUDGET = Object.freeze({ passages: 3_450, textBytes: 2_750_000, serialisedBytes: 7_450_000 });
  it("the index of all the books stays within its budget", () => {
    const total = { passages: 0, textBytes: 0, serialisedBytes: 0, terms: 0, postings: 0 };
    for (const c of courseIds()) { const s = indexStats(courseIndex(c)); for (const k of Object.keys(total)) total[k] += s[k]; }
    console.log(`[AI1 index size] passages ${total.passages} · text ${total.textBytes} B · serialised ${total.serialisedBytes} B · terms ${total.terms} · postings ${total.postings}`);
    expect(total.passages).toBeLessThanOrEqual(BUDGET.passages);
    expect(total.textBytes).toBeLessThanOrEqual(BUDGET.textBytes);
    expect(total.serialisedBytes).toBeLessThanOrEqual(BUDGET.serialisedBytes);
  });
});
