// DR1 Review Fix 1 — the DYNAMIC half of the storage inventory guard (docs/enterprise-dr1-restore-verifier.md §2.2). The static scanner
// (scan.mjs) reads the API's source text; this reads what the API actually WROTE during the root test run: every blob name the code under
// test passed to the in-memory storage double's upload() (api/tests/fixtures/memory-container.js records it when the run sets
// TADRIS_RECORD_BLOB_NAMES), and each name must be classified by an inventory entry. It covers every write path a test drives through
// that double, including names built at run time that no static scan can see. It sees nothing a test does not exercise, nothing written
// through another test double, and nothing outside the tests.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { INVENTORY, patternRegex } from "./inventory.mjs";

export const RECORD_ENV = "TADRIS_RECORD_BLOB_NAMES";

/**
 * Is a written name classified? The double does not know its container, so a name counts when an entry of ANY container covers it —
 * except a whole-container entry (pattern ""), which would cover every name and prove nothing.
 */
export function isClassifiedName(name, inventory = INVENTORY) {
  return inventory.some(entry => entry.pattern !== "" && patternRegex(entry.pattern).test(String(name)));
}

/** The names no entry classifies. → [name] (sorted, unique) */
export function unclassifiedNames(names, inventory = INVENTORY) {
  return [...new Set(names)].filter(name => !isClassifiedName(name, inventory)).sort();
}

/** Every name recorded in a directory (one JSON string per line, in files written-<pid>.jsonl). → [name] (unique, sorted) */
export function readRecordedNames(dir) {
  const names = new Set();
  for (const file of readdirSync(dir)) {
    if (!/^written-\d+\.jsonl$/.test(file)) continue;
    for (const line of readFileSync(path.join(dir, file), "utf8").split("\n")) if (line.trim()) names.add(JSON.parse(line));
  }
  return [...names].sort();
}
