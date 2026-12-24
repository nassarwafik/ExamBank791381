// BGR26 — «بجروتي+»: where the teacher is in the module, in the URL (docs/enterprise-bagrut-bgr-plan.md §40), so a reload keeps the
// scope, the tab and an open student card, a link opens them, and the browser's Back closes a card. The app has no router: like
// Learning Materials (learning/learningRoute.ts) this is a URL FRAGMENT owned by the module's page alone.
//
//   #/bagrut                                                        the module (its first scope, its first tab)
//   #/bagrut/<cohortId>/layer[/<tab>[/student/<studentId>]]         the coordinator's layer
//   #/bagrut/<cohortId>/class/<classId>[/<tab>[/student/<studentId>]] a homeroom class
//   #/bagrut/<cohortId>/summary                                     BGR35 — the principal's counts of a layer (no tab, no card)
//   #/bagrut/<cohortId>/subject                                     BGR36 — a subject teacher's sheet (no tab, no card)
//
// THE URL GRANTS NOTHING. It only says which of the doors the SERVER listed to open (a scope it did not list falls back to the first
// one), which of the page's own tabs to show (an unknown tab is the first tab), and which student's card to ask for — the card is the
// server's answer, refused like any other request. Ids are validated; anything malformed is «no route», never a crash. No name and
// no identity number is ever written: internal ids only.

export type BagrutTab = "dashboard" | "tasks" | "warnings" | "table" | "reports" | "changes" | "rules" | "import" | "build";
type RouteScope = "layer" | "homeroom" | "principal" | "subject";
export type BagrutRoute = { cohortId: string; scope: RouteScope; classId?: string; tab?: BagrutTab; studentId?: string } | { module: true };

const PREFIX = "#/bagrut";
const COHORT = /^bc_[a-f0-9]{16}$/;
const ID = /^[A-Za-z0-9_-]{1,80}$/;
const TABS: readonly BagrutTab[] = ["dashboard", "tasks", "warnings", "table", "reports", "changes", "rules", "import", "build"];

/** The route a fragment names, or null when the fragment is not a (well-formed) «بجروتي+» route. */
export function parseBagrutRoute(hash: string): BagrutRoute | null {
  if (typeof hash !== "string" || !(hash === PREFIX || hash.startsWith(PREFIX + "/"))) return null;
  const parts = hash.slice(PREFIX.length).split("/").filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch { return "\u0000"; } });
  if (parts.length === 0) return { module: true };
  const [cohortId, kind] = parts;
  if (!COHORT.test(cohortId)) return null;
  if (kind === "summary") return parts.length === 2 ? { cohortId, scope: "principal" } : null;
  if (kind === "subject") return parts.length === 2 ? { cohortId, scope: "subject" } : null;
  let rest: string[], base: { cohortId: string; scope: RouteScope; classId?: string };
  if (kind === "layer") { base = { cohortId, scope: "layer" }; rest = parts.slice(2); }
  else if (kind === "class" && ID.test(parts[2] || "")) { base = { cohortId, scope: "homeroom", classId: parts[2] }; rest = parts.slice(3); }
  else return null;
  if (rest.length === 0) return base;
  const [tab, verb, studentId, ...more] = rest;
  if (!(TABS as readonly string[]).includes(tab) || more.length > 0) return null;
  if (verb === undefined) return { ...base, tab: tab as BagrutTab };
  return verb === "student" && ID.test(studentId || "") ? { ...base, tab: tab as BagrutTab, studentId } : null;
}

/** The fragment for a place in the module (always well-formed; a malformed part is left out, never written). */
export function formatBagrutRoute(route: { cohortId: string; scope: RouteScope; classId?: string; tab?: string; studentId?: string }): string {
  if (!COHORT.test(route.cohortId)) return PREFIX;
  if (route.scope === "principal") return PREFIX + "/" + route.cohortId + "/summary";
  if (route.scope === "subject") return PREFIX + "/" + route.cohortId + "/subject";
  const base = PREFIX + "/" + route.cohortId + (route.scope === "layer" ? "/layer" : route.classId && ID.test(route.classId) ? "/class/" + encodeURIComponent(route.classId) : "");
  if (route.scope !== "layer" && !(route.classId && ID.test(route.classId))) return PREFIX;
  if (!route.tab || !(TABS as readonly string[]).includes(route.tab)) return base;
  return base + "/" + route.tab + (route.studentId && ID.test(route.studentId) ? "/student/" + encodeURIComponent(route.studentId) : "");
}

const currentHash = () => { try { return typeof location !== "undefined" ? location.hash : ""; } catch { return ""; } };

/** The route of the current URL, or null. */
export const readBagrutRoute = (): BagrutRoute | null => parseBagrutRoute(currentHash());
/** True when the current URL opens «بجروتي+» (the teacher app starts on that page). */
export const isBagrutLocation = (): boolean => readBagrutRoute() !== null;

/** Write the place into the URL: a new history entry (`push`) or the current one replaced. Never throws. */
export function writeBagrutRoute(route: Parameters<typeof formatBagrutRoute>[0], mode: "push" | "replace"): void {
  try {
    const hash = formatBagrutRoute(route);
    if (location.hash === hash) return;
    const url = location.pathname + location.search + hash;
    if (mode === "push") history.pushState(null, "", url); else history.replaceState(null, "", url);
  } catch { /* history unavailable (sandboxed frame): the page keeps working without a URL */ }
}

/** Remove the module's fragment (the teacher left the page). Leaves any other fragment alone. */
export function clearBagrutRoute(): void {
  try {
    if (readBagrutRoute() === null) return;
    history.replaceState(null, "", location.pathname + location.search);
  } catch { /* ignore */ }
}
