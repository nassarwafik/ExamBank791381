import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Tadris+ SK2 — the owner's school-isolation runbook (docs/operations-school-isolation.md) quotes the console's own words between «…»,
// the P9-B3 pattern (operations-runbook-p9b3.test.js): every quoted label must still exist in the app or the API, so the runbook never
// sends the owner looking for a button that was renamed. Its claims about the server are pinned against the code too.

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const RUNBOOK = readFileSync(join(ROOT, "docs/operations-school-isolation.md"), "utf8");
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => {
  const p = join(dir, e.name);
  if (e.isDirectory()) return e.name === "node_modules" ? [] : walk(p);
  return /\.(tsx?|c?js)$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
});
const squash = s => s.replace(/\s+/g, " ");
const CORPUS = squash([...walk(join(ROOT, "src")), ...walk(join(ROOT, "api", "src"))].map(f => readFileSync(f, "utf8")).join("\n"));
const QUOTED = [...new Set([...squash(RUNBOOK).matchAll(/«([^«»]+)»/g)].map(m => m[1].trim()).filter(Boolean))];

describe("SK2 the school-isolation runbook", () => {
  it("quotes the console's steps", () => {
    for (const step of ["عزل المدارس", "تشغيل مراقبة عزل المدارس", "تأكيد: تشغيل مراقبة عزل المدارس", "إيقاف مراقبة عزل المدارس", "تأكيد: إيقاف مراقبة عزل المدارس", "ما كان سيُرفض بين المدارس", "كان سيُرفض", "غير معروف"]) expect(QUOTED).toContain(step);
  });
  it("every label it quotes exists in the app or the API (two names of modes and modules are prose)", () => {
    const prose = new Set(["المراقبة", "بجروتي+"]);
    expect(QUOTED.filter(q => !prose.has(q) && !CORPUS.includes(q))).toEqual([]);
  });
  it("its claims hold: a recent step-up for every change, the change recorded before it happens, only off / observe settable, enforce is a later phase", () => {
    const route = readFileSync(join(ROOT, "api/src/functions/owner-schools.js"), "utf8");
    expect(route).toMatch(/const denial = stepUpDenial\(session, nowMs\);\s*if \(denial\) return denial;/);
    expect(route).toMatch(/return await recordOwnerChange\(container, \{ actor, action: "owner\.school-isolation\.mode"/);
    const lib = readFileSync(join(ROOT, "api/src/lib/school-isolation.js"), "utf8");
    expect(lib).toMatch(/const MODES = Object\.freeze\(\["off", "observe"\]\);/);
    expect(RUNBOOK).toContain("owner.school-isolation.mode");
    expect(RUNBOOK).toContain("الفرض مرحلة لاحقة");
    expect(RUNBOOK).toContain("AGENTS.md");
  });
});
