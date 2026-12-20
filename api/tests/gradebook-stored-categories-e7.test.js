import { test } from "vitest";
import assert from "node:assert/strict";
import { computeGradebook } from "../src/lib/gradebook/compute.js";
import { validateScheme } from "../src/lib/gradebook/scheme.js";

function fixture(weights = [30, 50, 10, 10], scores = [80, 90, 100, 90]) {
  const entries = {};
  const categories = weights.map((weight, index) => {
    const itemId = "item" + index;
    entries[itemId] = { student: { score: scores[index] } };
    return {
      categoryId: "category" + index, title: "Part " + index, weight,
      items: [{ itemId, weight: 100, source: { kind: "manual", maxScore: 100, title: "Mark " + index } }]
    };
  });
  return { scheme: { categories }, studentIds: ["student"], entries, evidenceOf: () => assert.fail("manual column") };
}

for (const [first, second] of [[0, 1], [0, 3], [2, 3]]) {
  test("reject stored category collision " + first + "/" + second + " before computing any mark", () => {
    const input = fixture();
    input.scheme.categories[second].categoryId = input.scheme.categories[first].categoryId;
    const validation = validateScheme(input.scheme);
    assert.ok(!validation.ok && validation.errors.some(e => e.code === "CATEGORY_ID_DUPLICATE"));
    assert.deepEqual(computeGradebook(input), { ok: false, code: "SCHEME_INVALID" });
  });
}

test("distinct category and item namespaces still allow the same ID and the reference grade of 88", () => {
  const input = fixture();
  input.scheme.categories[0].categoryId = "item0";
  assert.equal(validateScheme(input.scheme).ok, true);
  const result = computeGradebook(input);
  assert.deepEqual(result.rows[0].final, { value: 88, status: "complete" });
});

test("the stored scheme is checked even with no students and draft weights", () => {
  const input = fixture();
  input.studentIds = [];
  input.scheme.categories[0].items[0].weight = 75;
  assert.equal(computeGradebook(input).status, "draft");
  input.scheme.categories[3].categoryId = input.scheme.categories[0].categoryId;
  assert.deepEqual(computeGradebook(input), { ok: false, code: "SCHEME_INVALID" });
});

test("valid weighted grades match independent integer arithmetic without intermediate rounding", () => {
  for (const weights of [[30, 50, 10, 10], [12.5, 37.5, 25, 25], [1, 1, 1, 97]]) {
    for (let seed = 0; seed <= 100; seed++) {
      const scores = weights.map((_, i) => (seed * (i + 1) + i * 17) % 101);
      const expected = scores.reduce((sum, score, i) => sum + score * Math.round(weights[i] * 100), 0) / 10000;
      const final = computeGradebook(fixture(weights, scores)).rows[0].final;
      assert.equal(final.status, "complete");
      assert.ok(Math.abs(final.value - expected) < 1e-10);
    }
  }
});

// E7 Review Fix 2 — the computation keeps its own guard for inherited object keys, so a caller that skips the validator (any future
// caller of computeGradebook) can never key a category's marks by a prototype name.
for (const id of ["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf"]) {
  test("the computation alone refuses the inherited key " + id + " as a category ID", () => {
    const input = fixture();
    input.scheme.categories[1].categoryId = id;
    assert.deepEqual(computeGradebook(input), { ok: false, code: "SCHEME_INVALID" });
  });
}
