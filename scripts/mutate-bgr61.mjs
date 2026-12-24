#!/usr/bin/env node
// BGR61 — «بجروتي+»: mutation proof for «what the account lacks» (design record docs/enterprise-bagrut-bgr-plan.md §68). What is mutated:
// what each role needs; when it is told and when it is not; that an unreadable access is never «nothing is missing»; that telling never
// closes a screen; and the two screens' own words.
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr61.mjs             # the whole campaign
//   node scripts/mutate-bgr61.mjs BGR61-M1    # one mutant (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";

const TESTS = ["api/tests/bagrut-staff-access-bgr61.test.js", "src/bagrutScreens/bagrut.access.bgr61.test.tsx"];
const LIB = "api/src/lib/bagrut/staff-access.js", SCOPE = "api/src/lib/bagrut/scope.js", OWNER = "api/src/functions/owner-bagrut.js";
const PAGE = "src/bagrutScreens/BagrutPage.tsx", WHY = "src/bagrutScreens/BagrutNoBuild.tsx", CARD = "src/owner/OwnerBagrut.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR61-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "the coordinator is asked for less than his screens reach", LIB, "  coordinator: EVERY,", '  coordinator: Object.freeze(["bagrut.rules.manage"]),'),
  one(2, "what is held is told as missing", LIB, "!capabilities.includes(c)", "capabilities.includes(c)"),
  one(3, "told while permissions decide nothing", LIB, 'if (mode === "legacy" || !accountId) return {};', "if (!accountId) return {};"),
  one(4, "an access that cannot be trusted is «nothing missing»", LIB, "return missing === null || missing.length ?", "return missing && missing.length ?"),
  one(5, "a broken access closes the owner's list", LIB, "} catch { return null; }", "} catch (e) { throw e; }"),
  one(6, "a deleted account is told as unreadable", LIB, "if (!account) return undefined;", "if (!account) return null;"),
  one(7, "the coordinator is told before anything is refused", LIB, '!== "enforce") return [];', '=== "legacy") return [];'),
  one(8, "a failure to tell closes the coordinator's screen", LIB, "} catch { return []; }", "} catch (e) { throw e; }"),
  one(9, "the owner's list says nothing of a coordinator", OWNER, '...await access.told(c.accountId, "coordinator")', "...{}"),
  one(10, "a homeroom teacher is asked for the coordinator's tools", OWNER, ': "", "homeroom")', ': "", "coordinator")'),
  one(11, "a principal is asked for the coordinator's tools", OWNER, 'access.told(c.accountId, "principal")', 'access.told(c.accountId, "coordinator")'),
  one(12, "a subject teacher is asked for the principal's only", OWNER, 'access.told(c.accountId, "subject")', 'access.told(c.accountId, "principal")'),
  one(13, "the owner is not told the mode", OWNER, "accessMode: access.mode", "accessMode: null"),
  one(14, "the coordinator's answer says nothing", SCOPE, "...(missing.length ? { missing } : {})", ""),
  one(15, "the building opens for an account without the permission", PAGE, "noBuild = !door.build || lacksBuild !== \"\"", "noBuild = !door.build"),
  one(16, "the building opens with the owner's switch off", PAGE, "noBuild = !door.build || lacksBuild !== \"\"", "noBuild = lacksBuild !== \"\""),
  one(17, "an archived layer offers its building", PAGE, '...(door.archived ? [] : [{ id: "build"', '...(!layer ? [] : [{ id: "build"'),
  one(18, "an empty layer does not open on its building", PAGE, 'roster.homerooms.length === 0 ? "build"', 'roster.homerooms.length < 0 ? "build"'),
  one(19, "the page does not name what is missing", PAGE, "{layer && missing.length > 0 && <p", "{layer && missing.length > 99 && <p"),
  one(20, "the switch is blamed for a missing permission", WHY, "{switchedOff && <li>", "{(switchedOff || missing) && <li>"),
  one(21, "the permission is blamed for the switch", WHY, "{missing && <li>", "{(missing || switchedOff) && <li>"),
  one(22, "a complete account carries a note", CARD, "if (missing === undefined || (missing && missing.length === 0)) return null;", "if (missing && missing.length === 0) return null;"),
  one(23, "refused now and refused later are one", CARD, '{enforced ? "ما ينقص', '{!enforced ? "ما ينقص'),
  one(24, "the link opens no teacher", CARD, "href={ownerTeacherHash(accountId)}", 'href={"#/owner/teachers"}'),
  one(25, "the principal's page is not among his needs", LIB, 'principal: Object.freeze(["bagrut.grades.view", "bagrut.reports.view"])', 'principal: Object.freeze(["bagrut.grades.view"])'),
  one(26, "an unreadable mode is told as if it were known", LIB, "      if (mode === null) return { missingAccess: null };\n", ""),
  one(27, "an unreadable mode closes the owner's list", LIB, "} catch { /* told", "} catch (e) { throw e; /* told")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr61", title: "BGR61 what the account lacks", tests: TESTS, mutants: MUTANTS });
