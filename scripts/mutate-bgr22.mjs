#!/usr/bin/env node
// BGR22 — «بجروتي+»: mutation proof for the change feed (AUTHORITY and DURABILITY invariants, AGENTS.md §9 and §10; design record
// docs/enterprise-bagrut-bgr-plan.md §36). What is mutated: that a change is «applied» exactly when the student's record lists it;
// that the feed shows only the scope's students and reads past the other classes' changes (page by page, up to its scan bound);
// that «unchanged» is answered only for a well-formed `since` that is still the newest AND settled for a minute, never for an older
// page; that a cursor the storage refuses is a 400; and that the screen's refresh sends `since`, keeps its list on «unchanged» and the
// manual refresh reads the whole first page. Each mutant plants ONE defect and runs the phase's test files.
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr22.mjs             # the whole campaign
//   node scripts/mutate-bgr22.mjs BGR22-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";   // BGR27: baseline first, sha256 restore, ledger

const TESTS = ["api/tests/bagrut-feed-bgr22.test.js", "api/tests/bagrut-records-bgr3.test.js", "src/bagrutScreens/bagrut.changes.bgr22.test.tsx", "src/bagrutScreens/bagrut.acceptance.bgr5.test.tsx"];
const RECORDS = "api/src/lib/bagrut/records.js";
const ROUTE = "api/src/functions/bagrut-history.js";
const UI = "src/bagrutScreens/BagrutChanges.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR22-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  // «applied» is what the student's record says.
  one(1, "every change of the feed is shown applied", RECORDS, "applied: applied.get(d.studentId).has(d.key) }", "applied: true }"),
  one(2, "a change is applied when ANY record of the page lists it (the wrong student's list)", RECORDS,
    "applied: applied.get(d.studentId).has(d.key) }", "applied: [...applied.values()].some(s => s.has(d.key)) }"),
  // Only the scope's students; past the other classes' changes.
  one(3, "the feed keeps every student's change (no scope filter)", RECORDS, "if (await inScope(d.studentId)) out.push(d);", "out.push(d);"),
  one(4, "the feed reads one page only (a fixed window again)", RECORDS, "if (!next || out.length >= limit) break;", "break;"),
  one(5, "a homeroom teacher's scope is the whole layer", ROUTE, "inScope = async id => ids.has(id);", "inScope = async () => true;"),
  one(6, "the feed starts from the beginning whatever the cursor", RECORDS, "let token = after, next = null;", "let token = null, next = null;"),
  // «unchanged» only for a settled, well-formed, still-newest `since`, never with a cursor.
  one(7, "«unchanged» does not wait for the newest change to settle", ROUTE, "const sinceOk = !after && CHANGE_KEY_RE.test(since) && settled(since);", "const sinceOk = !after && CHANGE_KEY_RE.test(since);"),
  one(8, "a malformed `since` is trusted", ROUTE, "const sinceOk = !after && CHANGE_KEY_RE.test(since) && settled(since);", "const sinceOk = !after && Boolean(since) && settled(since);"),
  one(9, "«unchanged» when ANY change is newer than nothing (the newest key not compared)", ROUTE,
    "if (sinceOk && (await newestChangeKey(container, cohortId)) === since) return unchanged();", "if (sinceOk && (await newestChangeKey(container, cohortId)) !== null) return unchanged();"),
  one(10, "the scope's own newest is not compared: another class's change shows the homeroom teacher a full page", ROUTE,
    "if (sinceOk && newest === since) return unchanged();", ""),
  one(11, "a cursor the storage refuses is a 500", ROUTE, "if (e instanceof InvalidContinuationTokenError) return", "if (false) return"),
  // The screen.
  one(12, "the refresh never sends `since`", UI, "quiet && newest.current ? { since: newest.current } : {}", "{}"),
  one(13, "«unchanged» empties the list", UI, "if (!r.unchanged) { setChanges(r.changes);", "if (true) { setChanges(r.changes ?? []);"),
  one(14, "«تحديث الآن» sends `since` (a manual refresh that may read nothing)", UI, "onClick={() => void load()}>تحديث الآن", "onClick={() => void load(true)}>تحديث الآن"),
  one(15, "«عرض الأقدم» replaces the list instead of adding to it", UI,
    "return [...(list || []), ...r.changes.filter(c => !seen.has(c.key))];", "void seen; return r.changes;")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr22", title: "BGR22 change feed", tests: TESTS, mutants: MUTANTS });
