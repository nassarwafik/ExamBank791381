// P2 (initial bundle headroom, docs/performance-initial-bundle-p2.md) — the bundle guard keeps the teacher's app shell and the Question
// Type Catalog out of the initial graph (startupHeadroomFailures, pure). Fail-first: the guard run on the dist of main 907658d6 reported
// "no TeacherAppShell-*.js lazy chunk", the shell's class names in index-*.js and 32/32 catalog labels in registerServiceWorker-*.js.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startupHeadroomFailures, catalogLabelsOf, TEACHER_SHELL_SIGNATURES } from "./check-bundle-budget.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const LABELS = catalogLabelsOf(fs.readFileSync(path.join(ROOT, "src", "questionTypeCatalog.ts"), "utf8"));
const SHELL = `export function S(){return "${TEACHER_SHELL_SIGNATURES.join(" ")}"}`;
const CATALOG = `export const C=${JSON.stringify(LABELS)};`;

function run(chunks, initial) {
  return startupHeadroomFailures({ initial, all: Object.keys(chunks), read: f => chunks[f], catalogLabels: LABELS });
}
/** A chunk text that carries exactly `k` catalog labels (a short label can sit inside a longer one, so it is counted, not assumed). */
function carrying(k) {
  const picked = [];
  for (const label of [...LABELS].sort((a, b) => b.length - a.length)) {
    const text = JSON.stringify([...picked, label]);
    if (LABELS.filter(l => text.includes(l)).length <= k) picked.push(label);
    if (LABELS.filter(l => JSON.stringify(picked).includes(l)).length === k) break;
  }
  const text = `const t=${JSON.stringify(picked)};`;
  expect(LABELS.filter(l => text.includes(l)).length).toBe(k);
  return text;
}
const good = () => ({
  "index-aaaaaaaa.js": `import"./react-bbbbbbbb.js";const t={a:"${LABELS[0]}",b:"${LABELS[1]}"};`,   // a few labels of its own (App's typeNames)
  "react-bbbbbbbb.js": "export const r=1;",
  "TeacherAppShell-cccccccc.js": SHELL,
  "questionTypeCatalog-dddddddd.js": CATALOG,
});

describe("P2 — startupHeadroomFailures", () => {
  it("reads every production label of the real catalog (the reader is not stale)", () => {
    expect(LABELS.length).toBeGreaterThanOrEqual(30);
    expect(LABELS).toContain("اختيار من متعدد");
    expect(LABELS).toContain("سؤال مركّب متقدّم");
  });

  it("passes when the shell and the catalog are lazy chunks", () => {
    expect(run(good(), ["index-aaaaaaaa.js", "react-bbbbbbbb.js"])).toEqual([]);
  });

  it("fails when the shell chunk is in the initial graph, or when no shell chunk is emitted and an initial file carries it", () => {
    expect(run(good(), ["index-aaaaaaaa.js", "TeacherAppShell-cccccccc.js"]).join("\n")).toMatch(/TeacherAppShell-cccccccc\.js \(the teacher's app shell\) is part of the initial graph/);
    const inlined = good();
    delete inlined["TeacherAppShell-cccccccc.js"];
    inlined["index-aaaaaaaa.js"] += SHELL;
    const out = run(inlined, ["index-aaaaaaaa.js"]).join("\n");
    expect(out).toMatch(/no TeacherAppShell-\*\.js lazy chunk was emitted/);
    expect(out).toMatch(/index-aaaaaaaa\.js \(initial\) contains the teacher's app shell \(eb-bottom-bar, eb-drawer-backdrop, app-sidebar-logout\)/);
  });

  it("fails when any ONE shell class name reaches an initial file, and when a signature is in no chunk (stale list)", () => {
    const one = good();
    one["react-bbbbbbbb.js"] += `const x="${TEACHER_SHELL_SIGNATURES[1]}";`;
    expect(run(one, ["index-aaaaaaaa.js", "react-bbbbbbbb.js"]).join("\n")).toMatch(/react-bbbbbbbb\.js \(initial\) contains the teacher's app shell \(eb-drawer-backdrop\)/);
    const stale = good();
    stale["TeacherAppShell-cccccccc.js"] = `export function S(){return "${TEACHER_SHELL_SIGNATURES.slice(1).join(" ")}"}`;
    expect(run(stale, ["index-aaaaaaaa.js"])).toEqual([`the teacher shell signature "${TEACHER_SHELL_SIGNATURES[0]}" was not found in any chunk — the signature list is stale`]);
  });

  it("fails when an initial file carries more than half of the catalog's labels, not when it carries half or fewer", () => {
    const merged = good();
    merged["react-bbbbbbbb.js"] += CATALOG;
    expect(run(merged, ["index-aaaaaaaa.js", "react-bbbbbbbb.js"]).join("\n")).toMatch(new RegExp(`react-bbbbbbbb\\.js \\(initial\\) contains the Question Type Catalog \\(${LABELS.length}/${LABELS.length} production labels\\)`));
    const half = Math.floor(LABELS.length / 2);
    const atHalf = good();
    atHalf["index-aaaaaaaa.js"] = carrying(half);
    expect(run(atHalf, ["index-aaaaaaaa.js"])).toEqual([]);
    const overHalf = good();
    overHalf["index-aaaaaaaa.js"] = carrying(half + 1);
    expect(run(overHalf, ["index-aaaaaaaa.js"])).toEqual([`index-aaaaaaaa.js (initial) contains the Question Type Catalog (${half + 1}/${LABELS.length} production labels) — startup modules import isStructuredExam from src/examShape.ts, never examTypes`]);
  });

  it("fails when no chunk carries the whole catalog, or when the label reader finds almost nothing", () => {
    const missing = good();
    missing["questionTypeCatalog-dddddddd.js"] = `export const C=${JSON.stringify(LABELS.slice(1))};`;
    expect(run(missing, ["index-aaaaaaaa.js"])).toEqual(["no chunk carries every Question Type Catalog label — the label reader is stale"]);
    const out = startupHeadroomFailures({ initial: ["index-aaaaaaaa.js"], all: Object.keys(good()), read: f => good()[f], catalogLabels: LABELS.slice(0, 3) });
    expect(out).toEqual(["only 3 Question Type Catalog labels could be read from src/questionTypeCatalog.ts — the label reader is stale"]);
  });
});
