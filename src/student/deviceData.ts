// B4 — a student's OTHER data on a shared device (docs/enterprise-student-device-data-b4.md; owner decision O7 of B3, 2026-12-23).
// B3 bound the exam copies to their student (deviceBinding.ts). The same device also keeps, outside the exam:
//   • the PROJECT diagram draft (StudentProjectPanel → «محرّر المخططات»), the student's own unsent work;
//   • the «✓ حُلَّ» marks of «حلّ وافحص» in the book (SolvePanel; nothing on the server, decision D3);
//   • the reader's «أكمل من حيث توقفت» position (readerPosition.ts) and the index's "visited" marks (visitedPages.ts).
// Each is now stored under an OPAQUE name: the owner (a SHA-256 digest of the learner's server-issued id) and, for a project draft
// and a «✓ حُلَّ» mark, a digest of what it belongs to (the project; the course and question). No name holds a student id, a project
// code or a question; a visited marks' name holds its course, which its value lists in clear anyway (deviceDataNames.ts). So the next
// person using the device neither reads whose data it is nor ever sees it in the app; the student's own explicit sign-out
// removes all of it (StudentShell, sharedDevice.ts — after asking when a project diagram draft holds a drawing). The course-book tool
// drafts stay per device (owner decision CE5 §6-2) and are not touched here — except, since B5, the network lab's draft in a student's
// book, which the project editor's «من مختبر الشبكات» reads: it is the student's own (networkLabDraftKey), and, since B6, the book's
// «محرّر المخططات» draft and the «ابنِ الشبكة» exercise drafts in a student's book (bookDiagramDraftKey, networkBuildDraftKeyOf), and,
// since B7, the code editors' drafts in a student's book (C#, SQL, XML, HTML + CSS, Regex, runtime; the C# trace table's columns).
//
// It is a binding and a privacy measure, not encryption (as B3): the values stay readable in the browser storage, and the server
// decides nothing from them.
import { sha256Hex } from "./exam/deviceBinding";

const memo = new Map<string, string>();
const digest = (text: string): string => {
  let v = memo.get(text);
  if (v === undefined) { v = sha256Hex(text).slice(0, 32); if (memo.size > 128) memo.clear(); memo.set(text, v); }
  return v;
};
// Every id is written with its length, so two different pairs of ids can never give the same text to digest.
const part = (id: string) => id.length + ":" + id;

/** The opaque owner of ONE learner's device data ("" without an id, or a blank one: nothing is kept then). Never the id itself. */
export const deviceDataOwner = (learnerId: string): string =>
  (String(learnerId || "").trim() ? digest("tadris-device-data-owner|v1|" + part(learnerId)) : "");
const itemName = (owner: string, kind: string, ids: string[]) => digest("tadris-device-data|v1|" + kind + "|" + part(owner) + "|" + ids.map(part).join("|"));

export const PROJECT_DIAGRAM_DRAFT_PREFIX = "eb.projectDiagram.draft.v1:";
export const SOLVED_MARK_PREFIX = "eb.learning.solved.v2:";
// The visited marks' name, as deviceDataNames.ts writes it for the Reader (kept apart there so that the Reader's first load carries
// no digest code; a test pins the two equal).
export const VISITED_PREFIX = "eb.learning.visited.v2:";
export const READER_POSITION_PREFIX = "examBankReaderPosition:v2:";
// The names before B4: the solved marks of every learner of the device under one name per question; the reader position and the
// visited marks with the student id in clear.
export const LEGACY_SOLVED_MARK_PREFIX = "eb.learning.solved.v1.";
export const LEGACY_VISITED_PREFIX = "eb.learning.visited.v1:";
export const LEGACY_READER_POSITION_PREFIX = "examBankReaderPosition:v1:";
/** The project page's button that opens the project's diagram editor; the sign-out's question names it (sharedDevice.ts). */
export const PROJECT_DIAGRAMS_BUTTON = "افتح محرّر المخططات";
/** The diagram draft of the books' tool bar (per device, CE5 §6-2). Before B4 the project page used it too; B4 never reads it there. */
export const BOOK_DIAGRAM_DRAFT_KEY = "eb.diagramEditor.draft.v1";
// B5 (docs/enterprise-student-network-lab-draft-b5.md) — «مختبر الشبكات» in a STUDENT's book keeps its draft under the student's opaque
// owner, and the project editor's «من مختبر الشبكات» reads only that one. The device-wide name stays the TEACHER's book tool bar's (CE5,
// unchanged) and, before B5, every learner's of the device: its owner cannot be known, so a student's pages never read, move or remove it.
export const NETWORK_LAB_DRAFT_PREFIX = "eb.networkLab.draft.v2:";
/** The network lab's device-wide draft (CE5): the teacher's book tool bar; before B5 also the students'. Never read for a student. */
export const BOOK_NETWORK_LAB_DRAFT_KEY = "eb.networkLab.draft.v1";
// B6 (docs/enterprise-student-book-drafts-b6.md) — in a STUDENT's book, «محرّر المخططات» keeps its draft under the student's opaque owner
// (one per student, as the book had one per device), and each «ابنِ الشبكة» exercise its network under the owner and a digest of the
// exercise. The device-wide names (BOOK_DIAGRAM_DRAFT_KEY above, LEGACY_NETWORK_BUILD_DRAFT_PREFIX below) stay the TEACHER's book (CE5,
// unchanged) and, before B6, every learner's of the device: their owner cannot be known, so a student's pages never read, move or
// remove them. The tool bar writes the same diagram name from the owner it is given (bookDiagramDraftName.ts, no import; a test pins
// the two equal).
export const STUDENT_BOOK_DIAGRAM_DRAFT_PREFIX = "eb.diagramEditor.draft.v2:";
export const NETWORK_BUILD_DRAFT_PREFIX = "eb.networkBuild.v2:";
/** An exercise's device-wide draft (labConfig.ts `networkBuildDraftKey`): the teacher's book; before B6 also the students'. */
export const LEGACY_NETWORK_BUILD_DRAFT_PREFIX = "eb.networkBuild.v1.";
// B7 (docs/enterprise-student-code-editor-drafts-b7.md) — in a STUDENT's book the code editors keep their drafts under the student's
// opaque owner: «محرر C#» one per book (the course id in clear, as the visited marks' name: a course of the catalog, nothing of the
// student's) with its «أمثلتي» (the same name + ":examples"), the other editors one per student, as the book had one per device, and the
// C# visual run's trace-table columns (a device preference name, devicePrefs.ts). The tool bar writes the same names from the owner it
// is given (bookCodeDraftNames.ts, no import; a test pins each pair equal). The device-wide names stay the TEACHER's book (CE5, WL, RT1,
// V23, unchanged) and, before B7, every learner's of the device: their owner cannot be known, so a student's pages never read, move or
// remove them; the offline lab page's «eb.csharpEditor.draft.v1:offline-lab» (no sign-in there) is not a book's and is left too.
export const STUDENT_CSHARP_DRAFT_PREFIX = "eb.csharpEditor.draft.v2:";
export type BookCodeEditor = "csharp" | "sql" | "xml" | "web" | "regex" | "runtime";
export const STUDENT_CODE_DRAFT_PREFIXES: Readonly<Record<Exclude<BookCodeEditor, "csharp">, string>> = {
  sql: "eb.sqlEditor.draft.v2:", xml: "eb.xmlEditor.draft.v2:", web: "eb.webEditor.draft.v2:", regex: "eb.regexEditor.draft.v2:", runtime: "eb.runtimeEditor.draft.v2:",
};
/** The full storage name of a student's trace-table columns: devicePrefs.ts's prefix, then bookCodeDraftNames.ts's store and the owner. */
export const STUDENT_TRACE_STORE_KEY_PREFIX = "examBankViewPref:labTraceTables.v2:";
/** An opaque owner as deviceDataOwner writes it; anything else (an id, a blank) names no draft. */
export const isDeviceDataOwner = (owner: unknown): owner is string => typeof owner === "string" && /^[0-9a-f]{32}$/.test(owner);

/** The draft of ONE student's diagrams for ONE project ("" without either: the editor then keeps no draft). */
export function projectDiagramDraftKey(studentId: string, projectCode: string): string {
  const owner = deviceDataOwner(studentId);
  return owner && projectCode ? PROJECT_DIAGRAM_DRAFT_PREFIX + owner + ":" + itemName(owner, "project-diagram", [projectCode]) : "";
}
/** The network lab's draft of ONE student ("" without an id, or a blank one: the lab then keeps no draft and nothing is read). */
export function networkLabDraftKey(studentId: string): string {
  const owner = deviceDataOwner(studentId);
  return owner ? NETWORK_LAB_DRAFT_PREFIX + owner : "";
}
/** B6 — the book diagram editor's draft of ONE student ("" without an id, or a blank one: the editor then keeps and reads none). */
export function bookDiagramDraftKey(studentId: string): string {
  const owner = deviceDataOwner(studentId);
  return owner ? STUDENT_BOOK_DIAGRAM_DRAFT_PREFIX + owner : "";
}
/** B6 — the draft of ONE «ابنِ الشبكة» exercise (its block id) of ONE learner (the opaque owner the Reader hands to the exercise); ""
 *  without either, or for anything that is not an opaque owner: the exercise then keeps and reads none. Neither the id nor the
 *  exercise is in the name. */
export const networkBuildDraftKeyOf = (owner: string, blockId: string): string =>
  isDeviceDataOwner(owner) && blockId ? NETWORK_BUILD_DRAFT_PREFIX + owner + ":" + itemName(owner, "network-build", [blockId]) : "";
/** B7 — the start of every C# draft name of ONE student (each book's draft and «أمثلتي»): "" without an id, or a blank one. Only this
 *  student's own names start with it (the owner ends with ":"), never another's or a device-wide one. */
export function bookCSharpDraftPrefix(studentId: string): string {
  const owner = deviceDataOwner(studentId);
  return owner ? STUDENT_CSHARP_DRAFT_PREFIX + owner + ":" : "";
}
/** The visited marks of ONE learner (opaque owner) in one course ("" without either); the course in clear (deviceDataNames.ts). */
export const visitedKey = (owner: string, courseId: string): string => (owner && courseId ? VISITED_PREFIX + owner + ":" + courseId : "");
/** The reader position of ONE learner (opaque owner). */
export const readerPositionKey = (owner: string): string => (owner ? READER_POSITION_PREFIX + owner : "");
/** The «✓ حُلَّ» mark of ONE learner (opaque owner) for one question of one course ("" without any of them: nothing is kept). */
export const solvedMarkKey = (owner: string, courseId: string, questionId: string): string =>
  owner && courseId && questionId ? SOLVED_MARK_PREFIX + owner + ":" + itemName(owner, "solved", [courseId, questionId]) : "";

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const store = (): Storage | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };
const keysWith = (s: Storage, prefix: string): string[] => {
  const keys: string[] = [];
  for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && k.startsWith(prefix)) keys.push(k); }
  return keys;
};

/** Whether a stored diagram draft holds a drawing (a component on any of its sheets). Unreadable → no drawing. */
function holdsDrawing(raw: string | null): boolean {
  try {
    const d = JSON.parse(raw || "null") as unknown;
    return isRecord(d) && isRecord(d.docs) && Object.values(d.docs).some(doc => isRecord(doc) && Array.isArray(doc.nodes) && doc.nodes.length > 0);
  } catch { return false; }
}

/** How many of this student's project diagram drafts on the device hold a drawing (the sign-out asks before removing them). */
export function unsavedProjectDiagramCount(studentId: string): number {
  const owner = deviceDataOwner(studentId), s = store();
  if (!owner || !s) return 0;
  try { return keysWith(s, PROJECT_DIAGRAM_DRAFT_PREFIX + owner + ":").filter(k => holdsDrawing(s.getItem(k))).length; } catch { return 0; }
}

/** Whether a stored lab network (the network lab's file shape) holds a device. Unreadable → no. */
function holdsNetwork(raw: string | null): boolean {
  try {
    const d = JSON.parse(raw || "null") as unknown;
    return isRecord(d) && isRecord(d.config) && Array.isArray(d.config.devices) && d.config.devices.length > 0;
  } catch { return false; }
}

/** B5 — whether this student's network-lab draft on the device holds a network (a device; «احفظ في ملف» needs one). Unreadable → no. */
export function unsavedNetworkLab(studentId: string): boolean {
  const key = networkLabDraftKey(studentId), s = store();
  if (!key || !s) return false;
  try { return holdsNetwork(s.getItem(key)); } catch { return false; }
}

/** B6 — whether this student's book diagram draft on the device holds a drawing (the sign-out asks first). Unreadable → no. */
export function unsavedBookDiagram(studentId: string): boolean {
  const key = bookDiagramDraftKey(studentId), s = store();
  if (!key || !s) return false;
  try { return holdsDrawing(s.getItem(key)); } catch { return false; }
}

/** B6 — how many of this student's «ابنِ الشبكة» drafts on the device hold a network (a device). Unreadable → none. */
export function unsavedNetworkBuildCount(studentId: string): number {
  const owner = deviceDataOwner(studentId), s = store();
  if (!owner || !s) return 0;
  try { return keysWith(s, NETWORK_BUILD_DRAFT_PREFIX + owner + ":").filter(k => holdsNetwork(s.getItem(k))).length; } catch { return 0; }
}

const nonEmpty = (v: unknown): boolean => typeof v === "string" && v.length > 0;
/** Whether a stored code draft holds something of the learner's (unreadable → nothing): a text, a page, a regex's work, a C# program
 *  or a non-empty «أمثلتي». */
function holdsCode(editor: BookCodeEditor, raw: string | null, examples = false): boolean {
  try {
    const d = JSON.parse(raw || "null") as unknown;
    if (editor === "csharp") return examples ? Array.isArray(d) && d.length > 0 : isRecord(d) && d.v === 1 && nonEmpty(d.source);
    if (editor === "web") return isRecord(d) && (nonEmpty(d.html) || nonEmpty(d.css));
    if (editor === "regex") return isRecord(d) && (nonEmpty(d.pattern) || nonEmpty(d.accept) || nonEmpty(d.reject));
    return nonEmpty(d);
  } catch { return false; }
}
/** B7 — which of the book's code editors hold a draft of THIS student on the device (the sign-out asks first), in the tool bar's order:
 *  C# (any book's draft or «أمثلتي»), SQL, XML, HTML + CSS, Regex, runtime. Another student's and the device-wide drafts never count. */
export function unsavedBookCodeEditors(studentId: string): BookCodeEditor[] {
  const owner = deviceDataOwner(studentId), s = store();
  if (!owner || !s) return [];
  try {
    const out: BookCodeEditor[] = [];
    if (keysWith(s, STUDENT_CSHARP_DRAFT_PREFIX + owner + ":").some(k => holdsCode("csharp", s.getItem(k), k.endsWith(":examples")))) out.push("csharp");
    for (const [editor, prefix] of Object.entries(STUDENT_CODE_DRAFT_PREFIXES) as [Exclude<BookCodeEditor, "csharp">, string][]) {
      if (holdsCode(editor, s.getItem(prefix + owner))) out.push(editor);
    }
    return out;
  } catch { return []; }
}

/** B7 — owner decision of 2026-12-24: what else of THIS student's «محرر C#» the sign-out removes, so its question names it when it holds
 *  something: a non-empty «أمثلتي» (any book) and trace-table columns kept for a program. Unreadable, B's, the device-wide ones: no. */
export function bookCSharpExtras(studentId: string): { examples: boolean; traceColumns: boolean } {
  const owner = deviceDataOwner(studentId), s = store();
  if (!owner || !s) return { examples: false, traceColumns: false };
  try {
    const examples = keysWith(s, STUDENT_CSHARP_DRAFT_PREFIX + owner + ":").some(k => k.endsWith(":examples") && holdsCode("csharp", s.getItem(k), true));
    let traceColumns = false;
    try {
      const d = JSON.parse(s.getItem(STUDENT_TRACE_STORE_KEY_PREFIX + owner) || "null") as unknown;
      traceColumns = isRecord(d) && Array.isArray(d.programs) && d.programs.some(p => isRecord(p) && Array.isArray(p.specs) && p.specs.length > 0);
    } catch { /* unreadable: nothing to name */ }
    return { examples, traceColumns };
  } catch { return { examples: false, traceColumns: false }; }
}

/** How many «✓ حُلَّ» marks of this student are on the device (the sign-out's question says they go too; owner decision B4-Q3). */
export function solvedMarkCount(studentId: string): number {
  const owner = deviceDataOwner(studentId), s = store();
  if (!owner || !s) return 0;
  try { return keysWith(s, SOLVED_MARK_PREFIX + owner + ":").length; } catch { return 0; }
}

/**
 * At the student's own sign-out: their project diagram drafts, «✓ حُلَّ» marks, visited marks and reader position leave the device
 * with them (with any copy of them still under a name from before B4), (B5) their network-lab draft, (B6) their book diagram draft
 * and «ابنِ الشبكة» drafts, and (B7) their code editors' drafts (every book's C# draft and «أمثلتي», SQL, XML, HTML + CSS, Regex, runtime)
 * and C# trace-table columns. Another learner's data is never touched, nor the device-wide drafts of the books (their owner cannot be
 * known; B5 §3, B6, B7).
 */
export function clearStudentDeviceData(studentId: string): void {
  const owner = deviceDataOwner(studentId), s = store();
  if (!owner || !s) return;
  try {
    const own = [PROJECT_DIAGRAM_DRAFT_PREFIX, SOLVED_MARK_PREFIX, VISITED_PREFIX, NETWORK_BUILD_DRAFT_PREFIX, STUDENT_CSHARP_DRAFT_PREFIX].flatMap(p => keysWith(s, p + owner + ":"))
      .concat(keysWith(s, LEGACY_VISITED_PREFIX + "student:" + studentId + ":"));
    for (const k of own) s.removeItem(k);
    s.removeItem(readerPositionKey(owner));
    s.removeItem(LEGACY_READER_POSITION_PREFIX + studentId);
    s.removeItem(NETWORK_LAB_DRAFT_PREFIX + owner);                            // B5 — the student's own network-lab draft
    s.removeItem(STUDENT_BOOK_DIAGRAM_DRAFT_PREFIX + owner);                   // B6 — the student's own book diagram draft
    for (const prefix of Object.values(STUDENT_CODE_DRAFT_PREFIXES)) s.removeItem(prefix + owner);   // B7 — the code editors' own drafts
    s.removeItem(STUDENT_TRACE_STORE_KEY_PREFIX + owner);                      // B7 — the student's own trace-table columns
  } catch { /* storage blocked: nothing more to do */ }
}

/** Writes `value` under `key` and, only once it reads back exactly as written, removes `legacy` (never a loss on a full storage). */
function moveTo(s: Storage, key: string, value: string, legacy: string): void {
  try {
    s.setItem(key, value);
    if (s.getItem(key) === value) s.removeItem(legacy);
  } catch { /* full or blocked: the earlier entry stays where it is */ }
}
const stringList = (raw: string | null): string[] => {
  try { const v = JSON.parse(raw || "null") as unknown; return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length > 0) : []; } catch { return []; }
};
const MAX_VISITED = 2000;   // visitedPages.ts keeps at most this many ids per course

/**
 * Housekeeping (any learner of the device; when a student's pages open and at every sign-out): the entries written before B4 leave
 * their names. A reader position or visited marks named by a student id move to that student's opaque name (nothing lost: an entry
 * moves only once its new copy reads back, and visited marks already there are joined, not replaced). The «✓ حُلَّ» marks before B4
 * were one per question for every learner of the device: they cannot be given back to their learner, so they are removed (a mark is
 * a convenience only, never a score — decision D3 of «حلّ وافحص»). The book's own diagram draft (CE5) is left as it is, and so are the
 * network lab's device-wide draft (B5: it may be a teacher's, or any learner's before B5; no student's page reads it) and the
 * «ابنِ الشبكة» device-wide drafts (B6: the same reasons), the code editors' device-wide drafts and trace-table columns (B7: the same).
 */
export function tidyLegacyDeviceData(): void {
  const s = store();
  if (!s) return;
  try {
    for (const k of keysWith(s, LEGACY_SOLVED_MARK_PREFIX)) s.removeItem(k);
    for (const k of keysWith(s, LEGACY_READER_POSITION_PREFIX)) {
      const id = k.slice(LEGACY_READER_POSITION_PREFIX.length).trim(), raw = s.getItem(k);
      let v: unknown = null;
      try { v = JSON.parse(raw || "null"); } catch { v = null; }
      const readable = isRecord(v) && typeof v.courseId === "string" && !!v.courseId && typeof v.pageId === "string" && !!v.pageId;
      if (!id || !readable) { s.removeItem(k); continue; }                       // names no one, or nothing to reopen
      const key = readerPositionKey(deviceDataOwner(id));
      if (s.getItem(key) !== null) s.removeItem(k);                              // the position written since B4 is the newer one
      else moveTo(s, key, raw as string, k);
    }
    for (const k of keysWith(s, LEGACY_VISITED_PREFIX)) {
      const m = /^student:([^:]+):(.+)$/.exec(k.slice(LEGACY_VISITED_PREFIX.length));
      if (!m) continue;                                                         // not a student's scope: not ours to move
      const key = visitedKey(deviceDataOwner(m[1]), m[2]);
      const ids = [...new Set([...stringList(s.getItem(key)), ...stringList(s.getItem(k))])].slice(-MAX_VISITED);
      moveTo(s, key, JSON.stringify(ids), k);
    }
  } catch { /* storage blocked: tried again at the next sign-in */ }
}
