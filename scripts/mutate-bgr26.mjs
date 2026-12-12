#!/usr/bin/env node
// BGR26 — «بجروتي+»: mutation proof for the module's place in the URL (design record docs/enterprise-bagrut-bgr-plan.md §40). What is
// mutated: that the parser refuses a tab, a student id or extra parts it does not know; that a link's tab and card are honoured; that a
// card is a new history entry and its «رجوع» goes back; that Back is read into the page; and that leaving the page removes only its
// own fragment.
// The engine (green baseline first, sha256-verified restore, ledger) is scripts/lib/bagrut-mutation-runner.mjs.
//
//   node scripts/mutate-bgr26.mjs             # the whole campaign
//   node scripts/mutate-bgr26.mjs BGR26-M1    # chosen mutants (no baseline run)

import { isMain, runCampaign } from "./lib/bagrut-mutation-runner.mjs";   // BGR27: baseline first, sha256 restore, ledger

const TESTS = ["src/bagrutScreens/bagrutRoute.bgr26.test.ts", "src/bagrutScreens/bagrut.route.bgr26.test.tsx"];
const ROUTE = "src/bagrutScreens/bagrutRoute.ts";
const PAGE = "src/bagrutScreens/BagrutPage.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR26-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "the parser takes any tab", ROUTE, "if (!(TABS as readonly string[]).includes(tab) || more.length > 0) return null;", "if (more.length > 0) return null;"),
  one(2, "the parser takes any student id", ROUTE, "return verb === \"student\" && ID.test(studentId || \"\") ?", "return verb === \"student\" && Boolean(studentId) ?"),
  one(3, "the parser ignores extra parts", ROUTE, "if (!(TABS as readonly string[]).includes(tab) || more.length > 0) return null;", "if (!(TABS as readonly string[]).includes(tab)) return null;"),
  one(4, "leaving the page removes any fragment", ROUTE, "    if (readBagrutRoute() === null) return;\n", ""),
  one(5, "a link's tab is not honoured", PAGE, "const [tab, setTab] = useState(() => routeTab(initialRoute));", "const [tab, setTab] = useState(\"\");"),
  one(6, "opening a card replaces the entry (Back leaves the module)", PAGE, "opened ? \"push\" : \"replace\");", "\"replace\");"),
  one(7, "the card's «رجوع» leaves a duplicate entry instead of going back", PAGE, "if (pushedCard.current) { pushedCard.current = false; try { history.back(); return; }", "if (false) { pushedCard.current = false; try { history.back(); return; }"),
  one(8, "Back is not read into the page", PAGE, "    window.addEventListener(\"popstate\", back);\n", "    void back;\n"),
  one(9, "leaving the page keeps its fragment", PAGE, "return () => { window.removeEventListener(\"popstate\", back); clearBagrutRoute(); };", "return () => { window.removeEventListener(\"popstate\", back); };")
];

if (isMain(import.meta.url)) runCampaign({ name: "bgr26", title: "BGR26 the module in the URL", tests: TESTS, mutants: MUTANTS });
