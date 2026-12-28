// H2-7 — the exam import and the batch classification stay divided: reading and deciding apart from storage, and no file that only grows.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";

const load = createRequire(import.meta.url);
const src = new URL("../src/", import.meta.url);
const read = file => readFileSync(new URL(file, src), "utf8");
const modules = ["lib/bank-import", "lib/bank-classify"].flatMap(dir => readdirSync(new URL(dir + "/", src)).map(f => `${dir}/${f}`));
const TOOLS = ["functions/import-html-exam.js", "functions/classify-bank-batch.js"];
/** Every local module a file loads, itself included, following its requires. */
const reach = (file, seen = new Set()) => {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, to] of read(file).matchAll(/require\(\s*["'`](\.[^"'`]+)["'`]\s*\)/g)) reach(new URL(to + ".js", new URL(file, src)).href.slice(src.href.length), seen);
  return seen;
};

describe("H2-7 — the bank tools' modules", () => {
  it.each([...TOOLS, ...modules])("%s is under 800 lines", file => { expect(read(file).split("\n").length).toBeLessThan(800); });

  it("reading an exam page and the classification's decisions reach no storage", () => {
    for (const file of ["lib/bank-import/exam-page.js", "lib/bank-import/embedded-images.js", "lib/bank-import/bank-documents.js", "lib/bank-classify/classification.js", "lib/bank-classify/model-contract.js"]) {
      const files = [...reach(file)];
      expect(files.every(f => modules.includes(f)), files.join(", ")).toBe(true);
      for (const f of files) expect(read(f), f).not.toMatch(/@azure|getBlobClient|getBlockBlobClient|uploadData|process\.env/);
    }
  });

  it("every module is one a tool uses", () => {
    const used = new Set(TOOLS.flatMap(t => [...reach(t)]));
    expect(modules.filter(f => !used.has(f))).toEqual([]);
  });
});

// What no answer of the two routes shows (a refusal's reason is not sent out, a preview's documents are not returned), asked of the modules themselves.
describe("H2-7 — decisions the routes do not show", () => {
  const { readClassifications } = load("../src/lib/bank-classify/model-contract.js");
  const { applyDerivedAnswers } = load("../src/lib/bank-import/derived-answers.js");
  const { toBankQuestions } = load("../src/lib/bank-import/bank-documents.js");
  const answered = (...ids) => ({ output_text: JSON.stringify({ classifications: ids.map(questionId => ({ questionId })) }) });

  it("the model's answer must hold each question asked about, once, and no other", () => {
    const read = (...ids) => readClassifications(answered(...ids), [{ id: "a" }, { id: "b" }], ["a", "b"]);
    expect([...read("b", "a").keys()]).toEqual(["b", "a"]);
    expect(() => read("a")).toThrow("Classification count mismatch: expected 2, got 1");
    expect(() => read("a", "z")).toThrow("Unexpected questionId from model: z");
    expect(() => read("a", "a")).toThrow("Duplicate questionId from model: a");
  });

  it("a derived answer that is not ready is only suggested, never the question's answer", () => {
    const question = { ordinal: 1, answer: { mode: "manual", values: [] } }, answer = { mode: "anyAccepted", values: ["x"] };
    expect(applyDerivedAnswers([question], { answers: { 1: { status: "needsReview", answer } } })).toEqual({ mapFound: true, applied: 0, suggested: 1, missing: 0 });
    expect(question.answer.mode).toBe("manual");
    expect(question.suggestedAnswer).toBe(answer);
  });

  it("a picture that was not stored says so", () => {
    const [question] = toBankQuestions([{ sourceQuestionId: "1", options: [], answer: { mode: "manual" }, imageSources: ["data:image/png;base64,iVBORw0KGgo="] }], { sourceId: "s", save: false, assetLookup: new Map() });
    expect(question.assets).toEqual([expect.objectContaining({ previewOnly: true, contentType: "image/png", sizeBytes: 8 })]);
    expect(question.assets[0].blobName).toBeUndefined();
  });
});
