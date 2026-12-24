// B3 — shared-device protection at the student's own sign-out and at the start of a student's session (StudentShell). See
// docs/enterprise-shared-device-protection-b3.md §3.3. The student is identified only to find their own copies on this device (the
// opaque owner of deviceBinding.ts); the server is not asked and decides nothing here.
// B4 (docs/enterprise-student-device-data-b4.md) — the same two moments now cover the student's OTHER data on the device (deviceData.ts):
// the project diagram drafts, the «✓ حُلَّ» marks, the visited marks and the reader position leave with their student's own sign-out
// (the sign-out asks first when a project diagram draft holds a drawing, as for unsent answers), and the housekeeping moves the
// entries written before B4 out of the names that held a student id.
// B5 (docs/enterprise-student-network-lab-draft-b5.md) — the student's network-lab draft (kept by a book's «مختبر الشبكات» under the
// student's opaque owner) leaves with their own sign-out too; when it holds a network the sign-out asks first, as for a drawing.
// B6 (docs/enterprise-student-book-drafts-b6.md) — so do the student's book diagram draft (the book's «محرّر المخططات») and «ابنِ الشبكة»
// drafts; the sign-out asks first when the diagram draft holds a drawing or an exercise draft holds a network.
// B7 (docs/enterprise-student-code-editor-drafts-b7.md) — and the student's code editors' drafts in the books (C# and «أمثلتي», SQL, XML,
// HTML + CSS, Regex, runtime; the C# trace table's columns): the sign-out asks first, in one line naming the editors that hold some.
// O4 (docs/enterprise-school-lab-mode-o4.md) — «وضع مختبر المدرسة»: when some of the student's unsent answers are kept in this tab only, the
// question says so (they also leave when the tab closes). What the sign-out removes is unchanged.
// O4 Review Fix 1 — when they are kept in this tab only, the question opens with that (not «على هذا الجهاز»); and when ANOTHER open tab
// says it keeps unsent answers of this student (its presence marker, answerJournal.ts), the question says so too (L1): this tab cannot
// send or remove them; they stay in that tab and leave when it closes.
import { studentIdFromToken, unsentJournalCount, unsentOtherTabCount, unsentTabCopyCount, clearJournalsAtSignOut } from "./answerJournal";
import { pruneDeviceCopies } from "./strictExitMarker";
import {
  bookCSharpDraftPrefix, bookCSharpExtras, bookDiagramDraftKey, clearStudentDeviceData, PROJECT_DIAGRAM_DRAFT_PREFIX, PROJECT_DIAGRAMS_BUTTON, solvedMarkCount, tidyLegacyDeviceData, unsavedBookDiagram,
  unsavedBookCodeEditors, unsavedNetworkBuildCount, unsavedNetworkLab, unsavedProjectDiagramCount, type BookCodeEditor,
} from "../deviceData";
import { dropPendingDrafts, flushPendingDrafts } from "../../studentTools/pendingDrafts";

// The student of the signed-in session: the portal's token, else this tab's stored session (the same token).
const sessionStudentId = (token = ""): string => {
  if (token) return studentIdFromToken(token);
  try { return studentIdFromToken(sessionStorage.getItem("examBankBuilderToken") || ""); } catch { return ""; }
};

/** Housekeeping when a student's pages open (after a sign-in, a reload): every exam copy that can no longer be sent leaves the device;
 *  B4: the other data written before B4 leaves the names that held a student id. */
export function pruneSharedDeviceCopies(): void { pruneDeviceCopies(); tidyLegacyDeviceData(); }

/** How many of the signed-in student's copies still hold answers the server has not received (the sign-out asks first). */
export function unsentCopiesOfSession(token = ""): number { return unsentJournalCount(sessionStudentId(token)); }
/** B4 — how many of the signed-in student's project diagram drafts on this device hold a drawing (the sign-out asks first). */
export function unsavedDraftsOfSession(token = ""): number { return unsavedProjectDiagramCount(sessionStudentId(token)); }

/** B5 — whether the signed-in student's network-lab draft on this device holds a network (the sign-out asks first). */
export function unsavedNetworkOfSession(token = ""): boolean { return unsavedNetworkLab(sessionStudentId(token)); }
/** B6 — whether the signed-in student's book diagram draft on this device holds a drawing (the sign-out asks first). */
export function unsavedBookDiagramOfSession(token = ""): boolean { return unsavedBookDiagram(sessionStudentId(token)); }
/** B6 — whether any of the signed-in student's «ابنِ الشبكة» drafts on this device holds a network (the sign-out asks first). */
export function unsavedNetworkBuildsOfSession(token = ""): boolean { return unsavedNetworkBuildCount(sessionStudentId(token)) > 0; }
/** B6 — the signed-in student's own book diagram draft name ("" without a readable student: nothing to write or drop, ever). */
const ownBookDiagramDraft = (token = ""): string => bookDiagramDraftKey(sessionStudentId(token));
/** B7 — which of the book's code editors hold a draft of the signed-in student on this device (the sign-out asks first). */
export function unsavedCodeEditorsOfSession(token = ""): BookCodeEditor[] { return unsavedBookCodeEditors(sessionStudentId(token)); }
/** B7 — whether the signed-in student's «أمثلتي» and C# trace-table columns hold something (the question names them). */
export function csharpExtrasOfSession(token = ""): CSharpExtras { return bookCSharpExtras(sessionStudentId(token)); }
/** B7 — the start of the signed-in student's own C# draft names ("" without a readable student: nothing to write or drop, ever). */
const ownBookCSharpDrafts = (token = ""): string => bookCSharpDraftPrefix(sessionStudentId(token));

/**
 * At the student's own sign-out: their answer copies leave with them, with every copy no longer needed; another student's copy that
 * may still be sent stays for that student. The strict-exit markers are not removed (B2: they keep an exited strict attempt from being
 * continued; they hold no answers and no id), only pruned when their attempt is over.
 */
export function clearCopiesAtSignOut(token = ""): void {
  const studentId = sessionStudentId(token);
  // B4 — an open project editor's change not yet written is dropped, never written after this clean-up (pendingDrafts.ts)
  dropPendingDrafts(PROJECT_DIAGRAM_DRAFT_PREFIX);
  // B6 — the same for the student's own book diagram draft (only theirs; no student → nothing, never every pending draft)
  const book = ownBookDiagramDraft(token);
  if (book) dropPendingDrafts(book);
  // B7 — and for the student's own C# drafts (only theirs; no student → nothing)
  const code = ownBookCSharpDrafts(token);
  if (code) dropPendingDrafts(code);
  clearJournalsAtSignOut(studentId); pruneDeviceCopies();
  // B4 — the student's other data on the device leaves with them (own data only; another learner's is never touched).
  tidyLegacyDeviceData(); clearStudentDeviceData(studentId);
}

/** O4 — one more line when some of the unsent answers are kept in this tab only (the class's «وضع مختبر المدرسة»). */
export const SIGN_OUT_LAB_LINE = "وفي وضع مختبر المدرسة تبقى إجاباتك هذه في هذا التبويب فقط، وتُحذف أيضًا إذا أغلقته.";
/** O4 Review Fix 1 — the student's unsent answers are kept in this tab only (none on the device): the question opens with that. */
export const SIGN_OUT_UNSENT_TAB_TEXT = "في هذا التبويب إجابات لك لم تصل إلى الخادم بعد (وضع مختبر المدرسة). افتح الواجب واتصل بالإنترنت ليُرسلها. إذا خرجت الآن فستُحذف، وتُحذف أيضًا إذا أغلقت هذا التبويب.";
/** O4 Review Fix 1 (L1) — another open tab says it keeps unsent answers of this student; nothing else of theirs is unsent here. Its tab may
 *  have been closed meanwhile, so «قد». */
export const SIGN_OUT_UNSENT_OTHER_TAB_TEXT = "قد تكون في تبويب آخر مفتوح على هذا الجهاز إجابات لك لم تصل إلى الخادم بعد (وضع مختبر المدرسة). إن كان مفتوحًا فارجع إليه واتصل بالإنترنت ليُرسلها قبل أن تخرج؛ فهي في ذلك التبويب وحده وتُحذف بإغلاقه.";
/** O4 Review Fix 1 (L1) — the same, as one more line of a question about unsent answers here. */
export const SIGN_OUT_OTHER_TAB_LINE = "وقد تكون في تبويب آخر مفتوح على هذا الجهاز إجابات أخرى لك لم تصل إلى الخادم بعد؛ إن كان مفتوحًا فارجع إليه ليُرسلها، فهي في ذلك التبويب وحده وتُحذف بإغلاقه.";
export const SIGN_OUT_UNSENT_TEXT = "على هذا الجهاز إجابات لك لم تصل إلى الخادم بعد. افتح الواجب واتصل بالإنترنت ليُرسلها. إذا خرجت الآن فستُحذف من هذا الجهاز.";
// B4 — how to keep the drawing, by the buttons' own labels: the project page's (deviceData.ts) and the editor's «المزيد» menu
// (DiagramEditorTool.tsx; a test ties each label to the button the student sees).
export const DIAGRAM_MORE_MENU = "المزيد", DIAGRAM_SAVE_FILE_BUTTON = "احفظ المخطط في ملف";
const KEEP_DIAGRAM = `اضغط «${PROJECT_DIAGRAMS_BUTTON}» في صفحة المشروع، ثم «${DIAGRAM_MORE_MENU}» ثم «${DIAGRAM_SAVE_FILE_BUTTON}»`;
/** B4 — a project diagram draft holds a drawing (it exists on this device only). */
export const SIGN_OUT_DIAGRAM_TEXT = `على هذا الجهاز مسودة مخطط مشروع لك. إن أردت الاحتفاظ بها ف${KEEP_DIAGRAM}. إذا خرجت الآن فستُحذف من هذا الجهاز.`;
/** B4 — both at once. */
export const SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT = "على هذا الجهاز إجابات لك لم تصل إلى الخادم بعد، ومسودة مخطط مشروع لك. افتح الواجب واتصل بالإنترنت ليُرسل الإجابات."
  + ` وإن أردت الاحتفاظ بالمخطط ف${KEEP_DIAGRAM}. إذا خرجت الآن فستُحذف كلها من هذا الجهاز.`;

/** B5 — how to keep the lab's network, by the labels the student sees: the book's tool bar button, the tool's name in its menu, and
 *  the lab's own button (StudentToolDock.tsx, studentToolsCatalog.ts, NetworkLabTool.tsx; a test ties each to the rendered label). */
export const BOOK_TOOLS_BUTTON = "الأدوات", NETWORK_LAB_TOOL = "مختبر الشبكات", NETWORK_SAVE_FILE_BUTTON = "احفظ في ملف";
const KEEP_NETWORK = `افتح «${BOOK_TOOLS_BUTTON}» في الكتاب، ثم «${NETWORK_LAB_TOOL}»، واضغط «${NETWORK_SAVE_FILE_BUTTON}»`;
/** B5 — the student's network-lab draft holds a network (on this device only), and nothing else is asked about. */
export const SIGN_OUT_NETWORK_TEXT = `على هذا الجهاز شبكة لك في «${NETWORK_LAB_TOOL}». إن أردت الاحتفاظ بها ف${KEEP_NETWORK}. إذا خرجت الآن فستُحذف من هذا الجهاز.`;
/** B5 — the same, as one more line of a question asked anyway (unsent answers, a project drawing). */
export const SIGN_OUT_NETWORK_LINE = `وستُحذف أيضًا شبكتك في «${NETWORK_LAB_TOOL}»؛ إن أردت الاحتفاظ بها ف${KEEP_NETWORK} قبل الخروج.`;

/** B6 — how to keep the book's drawing, by the labels the student sees: the book's tool bar button, the tool's name in its menu, and the
 *  editor's «المزيد» → «احفظ المخطط في ملف» (StudentToolDock.tsx, studentToolsCatalog.ts, DiagramEditorTool.tsx; a test ties each to
 *  the rendered label). */
export const DIAGRAM_EDITOR_TOOL = "محرّر المخططات";
const KEEP_BOOK_DIAGRAM = `افتح «${BOOK_TOOLS_BUTTON}» في الكتاب، ثم «${DIAGRAM_EDITOR_TOOL}»، ثم «${DIAGRAM_MORE_MENU}» واضغط «${DIAGRAM_SAVE_FILE_BUTTON}»`;
/** B6 — the student's book diagram draft holds a drawing (on this device only), and nothing before it is asked about. */
export const SIGN_OUT_BOOK_DIAGRAM_TEXT = `على هذا الجهاز مسودة لك في «${DIAGRAM_EDITOR_TOOL}» في الكتاب. إن أردت الاحتفاظ بها ف${KEEP_BOOK_DIAGRAM}. إذا خرجت الآن فستُحذف من هذا الجهاز.`;
/** B6 — the same, as one more line of a question asked anyway. */
export const SIGN_OUT_BOOK_DIAGRAM_LINE = `وستُحذف أيضًا مسودتك في «${DIAGRAM_EDITOR_TOOL}» في الكتاب؛ إن أردت الاحتفاظ بها ف${KEEP_BOOK_DIAGRAM} قبل الخروج.`;
/** B6 — the exercises' name as the book shows it (each exercise's title starts with it). */
export const NETWORK_BUILD_EXERCISES = "ابنِ الشبكة";
/** B6 — a «ابنِ الشبكة» draft holds a network (on this device only; an exercise has no file to save to), and nothing before it is
 *  asked about. What the server recorded of the student's work (Strength) is not on the device and stays. */
export const SIGN_OUT_NETWORK_BUILD_TEXT = `على هذا الجهاز ما بنيته في تمارين «${NETWORK_BUILD_EXERCISES}» في الكتاب، ولا يُحفظ إلا في هذا المتصفح. إذا خرجت الآن فسيُحذف من هذا الجهاز؛ وما سُجِّل من إنجازك في نقاط القوة يبقى.`;
/** B6 — the same, as one more line of a question asked anyway. */
export const SIGN_OUT_NETWORK_BUILD_LINE = `وسيُحذف أيضًا ما بنيته في تمارين «${NETWORK_BUILD_EXERCISES}» في الكتاب؛ وما سُجِّل من إنجازك في نقاط القوة يبقى.`;

/** B7 — the book's code editors as the tool bar's menu names them (studentToolsCatalog.ts; a test ties each to the rendered label), in
 *  the tool bar's order. In the question «C#» is isolated left to right (U+2066 … U+2069), so its «#» stays after the «C» in a right to
 *  left line. */
const LTR = (text: string) => "\u2066" + text + "\u2069";
export const BOOK_CODE_EDITOR_TOOLS: Readonly<Record<BookCodeEditor, string>> = {
  csharp: "محرر C#", sql: "محرّر SQL", xml: "محرّر XML", web: "محرّر HTML و CSS", regex: "محرّر Regex", runtime: "محرّر زمن التشغيل",
};
const toolName = (editor: BookCodeEditor) => "«" + BOOK_CODE_EDITOR_TOOLS[editor].replace("C#", LTR("C#")) + "»";
/** B7 — how to keep a C# program, by the labels the student sees: the book's tool bar button, the editor's name in its menu, its
 *  «الملفات والمسودّة» and its «حفظ ملف ‎.cs» (CSharpEditorTool.tsx; a test ties each to the rendered label). The other editors have no
 *  file to save to: what is written there exists in this browser only. */
export const CSHARP_FILES_PANEL = "الملفات والمسودّة", CSHARP_SAVE_FILE_BUTTON = "حفظ ملف \u200e.cs";
const KEEP_CSHARP = `افتح «${BOOK_TOOLS_BUTTON}» في الكتاب، ثم ${toolName("csharp")}، ثم «${CSHARP_FILES_PANEL}» واضغط «${CSHARP_SAVE_FILE_BUTTON}»`;
/** B7 — owner decision of 2026-12-24: «الخروج وحذفها» removes the C# editor's «أمثلتي» and the trace table's columns too, so the
 *  question names them, by the labels the student sees (CSharpEditorTool.tsx «أمثلتي», LabTraceView.tsx «جدول التتبّع»; a test ties each
 *  to the rendered label), and only when they hold something of the student's: in the C# editor's entry of the list, or — columns kept
 *  with no program and no «أمثلتي» — as that editor's own entry in its tool bar place (the columns alone never ask: B7 §6). */
export type CSharpExtras = { examples?: boolean; traceColumns?: boolean };
export const CSHARP_EXAMPLES_LABEL = "أمثلتي", TRACE_TABLE_LABEL = "جدول التتبّع";
function editorList(editors: readonly BookCodeEditor[], extras: CSharpExtras): string {
  const columnsOnly = !editors.includes("csharp") && !!extras.traceColumns;
  const parts = [editors.includes("csharp") && extras.examples ? `«${CSHARP_EXAMPLES_LABEL}»` : "", extras.traceColumns ? `أعمدة «${TRACE_TABLE_LABEL}»` : ""].filter(Boolean);
  const csharp = toolName("csharp") + (parts.length ? ` (${columnsOnly ? "" : "بما فيه "}${parts.join(" و")})` : "");
  return (columnsOnly ? ["csharp" as const, ...editors] : editors).map(e => (e === "csharp" ? csharp : toolName(e))).join("، ");
}
/** B7 — the student's code editors' drafts (on this device only), and nothing before them is asked about: one sentence naming the
 *  editors that hold some, how to keep a C# program when C# is among them. */
export function signOutCodeDraftsText(editors: readonly BookCodeEditor[], extras: CSharpExtras = {}): string {
  return `على هذا الجهاز ما كتبته في محرّرات الكتاب: ${editorList(editors, extras)}، ولا يُحفظ إلا في هذا المتصفح.`
    + (editors.includes("csharp") ? ` إن أردت الاحتفاظ ببرنامج ${LTR("C#")} ف${KEEP_CSHARP}.` : "") + " إذا خرجت الآن فسيُحذف من هذا الجهاز.";
}
/** B7 — the same, as one more line of a question asked anyway. */
export function signOutCodeDraftsLine(editors: readonly BookCodeEditor[], extras: CSharpExtras = {}): string {
  return `وسيُحذف أيضًا ما كتبته في محرّرات الكتاب: ${editorList(editors, extras)}`
    + (editors.includes("csharp") ? `؛ إن أردت الاحتفاظ ببرنامج ${LTR("C#")} ف${KEEP_CSHARP} قبل الخروج.` : ".");
}

// O4 — the B3 question (answers on the device), with one line for those kept in this tab only and one for another open tab.
const labAsked = (text: string, inTab: boolean, elsewhere: boolean) =>
  text + (inTab ? " " + SIGN_OUT_LAB_LINE : "") + (elsewhere ? " " + SIGN_OUT_OTHER_TAB_LINE : "");
// O4 Review Fix 1 — a project diagram draft is on the device: its own B4 sentence follows the answers kept in a tab.
const withDiagram = (text: string, drafts: boolean) => (drafts ? text + " " + SIGN_OUT_DIAGRAM_TEXT : text);

/** B4 — owner decision of 2026-12-23 (B4-Q3): the sign-out removes the student's «✓ حُلَّ» marks on this device, their own device
 *  included (the marks exist only there). When a question is asked anyway, it says so; it never makes a question of its own. */
export const SIGN_OUT_MARKS_LINE = "وستُحذف أيضًا علامات «✓ حُلَّ» التي لك على هذا الجهاز.";

/** The sign-out's question for the signed-in student ("" = nothing unsent of theirs: they sign out at once, as before). B4 — an open
 *  project editor first writes the change it has not written yet (0.4 s after a change), so a drawing made a moment ago is asked about;
 *  B6 — the student's own book diagram editor too; B7 — and the student's own C# editor (0.4 s too). (The network lab, in the tool bar
 *  and in «ابنِ الشبكة», and the other code editors write their drafts at every change: nothing of them is pending.) */
export function signOutQuestionOfSession(token = ""): string {
  flushPendingDrafts(PROJECT_DIAGRAM_DRAFT_PREFIX);
  // B6 — the student's own book diagram draft too (only theirs; no student → nothing)
  const book = ownBookDiagramDraft(token);
  if (book) flushPendingDrafts(book);
  // B7 — the student's own C# drafts too (only theirs; no student → nothing). The other code editors write at every change.
  const code = ownBookCSharpDrafts(token);
  if (code) flushPendingDrafts(code);
  const sid = sessionStudentId(token), here = unsentCopiesOfSession(token), drafts = unsavedDraftsOfSession(token) > 0;
  // O4 — where the student's unsent answers are: on the device, in this tab only (lab mode), in another open tab (Review Fix 1, L1)
  const inTab = here > 0 ? unsentTabCopyCount(sid) : 0, onDevice = here > inTab, elsewhere = unsentOtherTabCount(sid) > 0;
  const asked = onDevice ? labAsked(drafts ? SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT : SIGN_OUT_UNSENT_TEXT, inTab > 0, elsewhere)
    : inTab > 0 ? withDiagram(elsewhere ? SIGN_OUT_UNSENT_TAB_TEXT + " " + SIGN_OUT_OTHER_TAB_LINE : SIGN_OUT_UNSENT_TAB_TEXT, drafts)
    : elsewhere ? withDiagram(SIGN_OUT_UNSENT_OTHER_TAB_TEXT, drafts)
    : drafts ? SIGN_OUT_DIAGRAM_TEXT : "";
  // B5, B6, B7 — the book's own work (a lab network, a book drawing, «ابنِ الشبكة» networks, the code editors' drafts), in this order:
  // the first asked about gets its own question when nothing before it is asked, every other one is one more line of the same question
  const editors = unsavedCodeEditorsOfSession(token), extras = csharpExtrasOfSession(token);
  const more: [boolean, string, string][] = [
    [unsavedNetworkOfSession(token), SIGN_OUT_NETWORK_TEXT, SIGN_OUT_NETWORK_LINE],
    [unsavedBookDiagramOfSession(token), SIGN_OUT_BOOK_DIAGRAM_TEXT, SIGN_OUT_BOOK_DIAGRAM_LINE],
    [unsavedNetworkBuildsOfSession(token), SIGN_OUT_NETWORK_BUILD_TEXT, SIGN_OUT_NETWORK_BUILD_LINE],
    [editors.length > 0, signOutCodeDraftsText(editors, extras), signOutCodeDraftsLine(editors, extras)],
  ];
  let question = asked;
  for (const [unsaved, text, line] of more) if (unsaved) question = question ? question + " " + line : text;
  // B7 — the trace-table columns alone never ask; in a question asked anyway they are named too (owner decision of 2026-12-24)
  if (question && !editors.length && extras.traceColumns) question = question + " " + signOutCodeDraftsLine([], extras);
  return question && solvedMarkCount(sessionStudentId(token)) > 0 ? question + " " + SIGN_OUT_MARKS_LINE : question;
}
