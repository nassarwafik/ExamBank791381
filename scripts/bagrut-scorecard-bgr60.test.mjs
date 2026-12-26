// BGR60 — «بجروتي+»: the 200-criteria scorecard of the final review (docs/development/bagrut-scorecard-bgr60.json, design record
// docs/enterprise-bagrut-bgr-plan.md §71). It fails BY NAME when a criterion loses its evidence: every PASS points at a file of the
// repository AND at a text that is still in it (a test's title, a check, a measured section). «NOT TESTED» says why, and is never counted.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const card = JSON.parse(read("docs/development/bagrut-scorecard-bgr60.json"));
const plan = read("docs/enterprise-bagrut-bgr-plan.md");
const files = new Map();
const text = rel => { if (!files.has(rel)) files.set(rel, fs.existsSync(path.join(ROOT, rel)) ? read(rel) : ""); return files.get(rel); };
const bad = check => card.rows.filter(r => !check(r)).map(r => r.id);

describe("BGR60 the scorecard of «بجروتي+»", () => {
  it("200 different criteria, forty in each of the five areas, numbered in order", () => {
    expect([card.rows.length, new Set(card.rows.map(r => r.id)).size, new Set(card.rows.map(r => r.criterion)).size]).toEqual([200, 200, 200]);
    for (const { id } of card.areas) expect(card.rows.filter(r => r.area === id).map(r => r.id)).toEqual(Array.from({ length: 40 }, (_, i) => id + "-" + String(i + 1).padStart(2, "0")));
    expect(bad(r => ["حرجة", "عالية", "متوسطة", "منخفضة"].includes(r.severity) && ["PASS", "PARTIAL", "FAIL", "NOT TESTED"].includes(r.status))).toEqual([]);
  });

  it("every evidence is a file of the repository and a text still in it; every criterion has one", () => {
    expect(bad(r => r.evidence.length > 0 && r.evidence.every(e => e.find.length >= 6 && text(e.file).includes(e.find)))).toEqual([]);
  });

  it("what did not pass says why, and no critical criterion is among it", () => {
    expect(bad(r => r.status === "PASS" || (r.note.length > 10 && r.severity !== "حرجة"))).toEqual([]);
  });

  it("the totals the design record states are the table's, and reach the owner's target", () => {
    const count = status => card.rows.filter(r => r.status === status).length;
    expect([count("PASS"), count("NOT TESTED"), count("FAIL") + count("PARTIAL")]).toEqual([194, 6, 0]);
    expect(count("PASS")).toBeGreaterThanOrEqual(card.target);
    expect(plan).toContain("**النتيجة: 194 من 200 `PASS`، و6 `NOT TESTED`، ولا `FAIL`.**");
  });
});
