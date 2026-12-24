import { Component, Suspense, lazy, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { projectStudentToolsForStudent, enabledToolsForSection, csharpRunAllowedInBook, type StudentToolConfigV1, type StudentToolId } from "./studentToolsSpec";
import type { LabDraft } from "./automataLab";
import type { NetLab } from "./networkLab";
import { provideLabOpener, type LabIncoming } from "./automataLabHandoff";
import { provideCSharpOpener, type BookProgram } from "./csharpEditorHandoff";
import { provideRuntimeOpener } from "./runtimeEditorHandoff";
import type { RuntimeIncoming } from "./RuntimeEditorTool";
import type { ColumnsKeeper } from "./bookTraceColumnsClient";
import type { BookTraceColumns } from "./traceTableSpec";
import type { CSharpToolRunner } from "./csharpToolRun";
import { studentToolCatalogEntry, studentToolHasUi } from "./studentToolsCatalog";
import CalculatorTool from "./CalculatorTool";
import Ipv4CalculatorTool from "./Ipv4CalculatorTool";
import BaseConverterTool from "./BaseConverterTool";
import ScratchPadTool from "./ScratchPadTool";
import AsciiTableTool from "./AsciiTableTool";
import BitwiseTool from "./BitwiseTool";
import TruthTableTool from "./TruthTableTool";
import UnitConverterTool from "./UnitConverterTool";
import PlaceValueBoxesTool from "./PlaceValueBoxesTool";
import HexBinaryTableTool from "./HexBinaryTableTool";
import { useFullscreenOverlay } from "../ui/useFullscreenOverlay";
import { IconMaximize, IconMinimize } from "../icons";
import { toolBarNetworkLabDraftKey } from "./networkLabDraftName";
import { toolBarDiagramDraftKey } from "./bookDiagramDraftName";
import { toolBarCodeDraftKeys, type ToolBarCodeDraftKeys } from "./bookCodeDraftNames";
import "./studentTools.css";
// Phase T4 — the plotter carries the graph engine: its own chunk, fetched the first time the student opens it.
const GraphPlotterTool = lazy(() => import("./GraphPlotterTool"));
// Phase T5 — the formula sheet carries the rich-content renderer (maths): its own chunk as well.
const FormulaSheetTool = lazy(() => import("./FormulaSheetTool"));
// Phase T6 — the periodic table carries the chemistry catalog: its own chunk.
const PeriodicTableTool = lazy(() => import("./PeriodicTableTool"));
// Phase T14 — the C# editor carries the code editor (and, on demand, its rich engine): its own chunk.
const CSharpEditorTool = lazy(() => import("./CSharpEditorTool"));
// AUTO-A4 — the automata lab carries the book's machine player and drawing: its own chunk.
const AutomataLabTool = lazy(() => import("./AutomataLabTool"));
// N1 — the network lab carries the network simulator's engines and device surfaces: its own chunk.
const NetworkLabTool = lazy(() => import("./NetworkLabTool"));
// DG1 — the diagram editor carries its shapes and its picture export: its own chunk.
const DiagramEditorTool = lazy(() => import("./DiagramEditorTool"));
// WL — the SQL, XML and HTML + CSS editors of the course «883589W» carry their engines (and the training database): a chunk each.
const SqlEditorTool = lazy(() => import("./SqlEditorTool"));
const XmlEditorTool = lazy(() => import("./XmlEditorTool"));
const WebEditorTool = lazy(() => import("./WebEditorTool"));
const RegexEditorTool = lazy(() => import("./RegexEditorTool"));
const RuntimeEditorTool = lazy(() => import("./RuntimeEditorTool"));
// DG21 — «أرفق بالاستمارة» from the book's diagram editor (a student's book only): its own chunk, fetched on the first attach.
const BookDiagramAttach = lazy(() => import("../projects/examForm/BookDiagramAttach"));
// DG1 — the diagram editor keeps a draft (the last diagram of each kind) in a BOOK only. B6 — which name: bookDiagramDraftName.ts.
// N1 — the network lab keeps a draft in the browser only in a BOOK (an exam page never keeps one). B5 — which name: networkLabDraftName.ts.

// Phase T2 — the student's tool bar inside a running exam.
//
// • It receives the exam's raw `studentTools` value and projects it again (the server already sent the canonical copy; re-projecting
//   here means a malformed value can never render anything).
// • Only tools enabled for the CURRENT section and with a shipped UI are offered.
// • A tool, once opened, stays MOUNTED (hidden when closed) so its state — expression, history, last result — survives closing the
//   panel and moving between questions, for the whole attempt. Leaving the exam page discards it; nothing is stored or sent.
// • The panel is non-modal (the student keeps reading and answering the question). Escape closes it and returns focus to the button.
// • A failure inside a tool stays inside the tool (its own error boundary): it never reaches the exam's answer / render-failure state.

/** `onToolOpen` (Phase T8) is told each time the student opens a tool, for the attempt's usage record; the book reader passes nothing. */
/** `csharpRunner` (Phase T14): the BOOK reader's run transport for the C# editor. An exam page never passes one (owner decision: in an exam
 *  the editor is a writing aid only); absent → write only. */
/** `labHandoff` (AUTO-A7): the BOOK reader's tool bar lets the book's «صمّم الآلة» activities open a copy of the learner's machine in its
 *  automata lab (automataLabHandoff.ts). An exam page never passes it. */
/** `csharpDraftKey` (CE5, docs/enterprise-csharp-editor-review-ce.md §14): the BOOK reader's key for the C# editor's draft on this device
 *  (one per book). Used only together with `labHandoff` (the book's bar); an exam page never passes either, so nothing is kept there. */
/** `formAttachToken` (DG21, docs/enterprise-diagram-editor-design.md §34): a STUDENT's book reader passes the student's session, so the
 *  book's diagram editor offers «أرفق بالاستمارة» (the picture to an image question of one of the student's project forms; the server
 *  decides). Used only together with `labHandoff` (the book's bar); a teacher's reader and an exam page never pass it. */
/** V27 — `csharpKeeper` (the teacher's book reader): keep a book example's trace columns for a class; `csharpBookColumns` (a student's book
 *  reader): the columns the class's teacher kept with the book's examples. Both only with `labHandoff` (the book's bar). */
/** `networkLabDraftKey` (B5, docs/enterprise-student-network-lab-draft-b5.md): a STUDENT's book reader passes the student's own name for
 *  the network lab's draft (deviceData.ts), which the book's diagram editor «من مختبر الشبكات» reads too; "" (no readable student) →
 *  neither keeps nor reads one. Absent (the teacher's reader) → the device-wide name, as before. Used only with `labHandoff`. */
/** `bookDraftOwner` (B6, docs/enterprise-student-book-drafts-b6.md): a STUDENT's book reader passes the student's opaque owner, under
 *  which the book's «محرّر المخططات» keeps the student's own draft; "" (no readable student) → none kept or read. Absent (the teacher's
 *  reader) → the device-wide draft, as before. Used only with `labHandoff`. B7 (docs/enterprise-student-code-editor-drafts-b7.md): the
 *  same owner names the student's own drafts of the code editors (SQL, XML, HTML + CSS, Regex, runtime) and the C# trace table's
 *  columns (bookCodeDraftNames.ts); the C# draft's name comes in `csharpDraftKey` (CourseToolDock, from the same owner). */
type Props = { studentTools: unknown; sectionId?: string; onToolOpen?: (id: StudentToolId) => void; csharpRunner?: CSharpToolRunner; labHandoff?: boolean; csharpDraftKey?: string; formAttachToken?: string;
  csharpKeeper?: ColumnsKeeper; csharpBookColumns?: BookTraceColumns; networkLabDraftKey?: string; bookDraftOwner?: string };
type Incoming = LabIncoming;
/** V27a: a book example handed to the C# editor (a new number each time). */
type CSharpIncoming = BookProgram & { seq: number };
type CSharpRun = { runner?: CSharpToolRunner; draftKey?: string; keeper?: ColumnsKeeper; bookColumns?: BookTraceColumns; ownDraft?: boolean; traceStore?: string };
const XWIDE_TOOLS: ReadonlySet<StudentToolId> = new Set(["csharpEditor", "automataLab", "networkLab", "diagramEditor", "sqlEditor", "xmlEditor", "webEditor", "regexEditor", "runtimeEditor"]);
/** Phase E1 (owner request) — the tools whose panel can fill the screen («ملء الشاشة»), as the course's «وضع العرض» does. */
/** Whiteboard (owner request): the scratch pad too, its board then fills the screen (a stylus on a touch screen). */
const FULLSCREEN_TOOLS: ReadonlySet<StudentToolId> = new Set(["scratchPad", "csharpEditor", "automataLab", "networkLab", "diagramEditor", "sqlEditor", "xmlEditor", "webEditor", "regexEditor", "runtimeEditor"]);
const WIDE_TOOLS: ReadonlySet<StudentToolId> = new Set(["graphPlotter", "scratchPad", "formulaSheet", "asciiTable", "truthTable", "periodicTable", "csharpEditor", "automataLab", "networkLab", "diagramEditor", "sqlEditor", "xmlEditor", "webEditor", "regexEditor", "runtimeEditor"]);

class ToolBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { /* contained on purpose: a tool failure never affects the exam */ }
  render() {
    return this.state.failed ? <p className="stt-error" role="alert">تعذّر تشغيل هذه الأداة. يمكنك متابعة الامتحان بشكل طبيعي.</p> : this.props.children;
  }
}

/** DG7 — a network «مختبر الشبكات» hands to «محرّر المخططات» (a new number each time). */
type LabToDiagram = { lab: NetLab; seq: number };
/** DG21 — the book's diagram editor, and (for a student) its «أرفق بالاستمارة» panel above it. */
function BookDiagramTool({ book, labDiagram, formAttachToken, labDraftKey, draftKey, ownDraft }: { book: boolean; labDiagram?: LabToDiagram | null; formAttachToken?: string; labDraftKey?: string;
  draftKey?: string; ownDraft: boolean }) {
  const [attach, setAttach] = useState<{ picture: Blob; title: string; seq: number } | null>(null);
  const canAttach = book && !!formAttachToken;
  return (
    <>
      {canAttach && attach && (
        <Suspense fallback={<p className="stt-hint" role="status">جارٍ التحميل…</p>}>
          <BookDiagramAttach key={attach.seq} token={formAttachToken!} picture={attach.picture} title={attach.title} onClose={() => setAttach(null)} />
        </Suspense>
      )}
      <Suspense fallback={<p className="stt-hint" role="status">جارٍ تحميل محرّر المخططات…</p>}>
        {/* B6 — a student's own draft (ownDraft) is kept like a project's (keepOnClose: written when the editor closes, at once before
            the sign-out asks, dropped by its clean-up); the teacher's book (CE5) keeps its earlier behaviour. The whole tool is remounted per
            draft name (ToolBody's key). */}
        <DiagramEditorTool draftKey={book ? draftKey : undefined} keepOnClose={book && ownDraft} labDraftKey={book ? labDraftKey : undefined} incomingLab={labDiagram}
          onAttachPicture={canAttach ? (picture, title) => setAttach(a => ({ picture, title, seq: (a?.seq ?? 0) + 1 })) : undefined} />
      </Suspense>
    </>
  );
}

function ToolBody({ tool, csharp, full = false, incoming, csIncoming, rtIncoming, book = false, toDiagram, labDiagram, formAttachToken, labDraftKey, diagramDraftKey, ownDiagramDraft = false, codeKeys = {} }: {
  tool: StudentToolConfigV1; csharp: CSharpRun; full?: boolean; incoming?: Incoming | null; csIncoming?: CSharpIncoming | null; rtIncoming?: RuntimeIncoming | null; book?: boolean;
  toDiagram?: (lab: NetLab) => void; labDiagram?: LabToDiagram | null; formAttachToken?: string; labDraftKey?: string; diagramDraftKey?: string; ownDiagramDraft?: boolean; codeKeys?: ToolBarCodeDraftKeys;
}) {
  switch (tool.id) {
    case "calculator": return <CalculatorTool config={tool} />;
    case "ipv4Calculator": return <Ipv4CalculatorTool config={tool} />;
    case "baseConverter": return <BaseConverterTool config={tool} />;
    case "formulaSheet": return <Suspense fallback={<p className="stt-hint" role="status">جارٍ تحميل ورقة القوانين…</p>}><FormulaSheetTool config={tool} /></Suspense>;
    case "scratchPad": return <ScratchPadTool config={tool} full={full} />;
    case "asciiTable": return <AsciiTableTool config={tool} />;
    case "bitwiseCalculator": return <BitwiseTool config={tool} />;
    case "truthTable": return <TruthTableTool config={tool} />;
    case "unitConverter": return <UnitConverterTool config={tool} />;
    case "placeValueBoxes": return <PlaceValueBoxesTool config={tool} />;
    case "hexBinaryTable": return <HexBinaryTableTool config={tool} />;
    case "periodicTable": return <Suspense fallback={<p className="stt-hint" role="status">جارٍ تحميل الجدول الدوري…</p>}><PeriodicTableTool config={tool} /></Suspense>;
    case "graphPlotter": return <Suspense fallback={<p className="stt-hint" role="status">جارٍ تحميل راسم الدوال…</p>}><GraphPlotterTool config={tool} /></Suspense>;
    // B7 — every code editor is keyed by its draft name: what it shows (a program, «أمثلتي», a text) belongs to the student it was opened
    // for. A student's own C# draft is kept like a project's (ownDraft: written before the sign-out asks, dropped by its clean-up).
    case "csharpEditor": return <Suspense fallback={<p className="stt-hint" role="status">جارٍ تحميل محرر C#…</p>}><CSharpEditorTool key={(book && csharp.draftKey) || ""} runner={csharp.runner} full={full} draftKey={book ? csharp.draftKey : undefined} incoming={book ? csIncoming ?? undefined : undefined}
      keeper={book ? csharp.keeper : undefined} bookColumns={book ? csharp.bookColumns : undefined} keepOnClose={book && !!csharp.ownDraft} traceStore={book ? csharp.traceStore ?? "" : ""} /></Suspense>;
    case "automataLab": return <Suspense fallback={<p className="stt-hint" role="status">جارٍ تحميل مختبر الآلات…</p>}><AutomataLabTool config={tool} incoming={incoming ?? undefined} full={full} files={book} /></Suspense>;
    case "networkLab": return <Suspense fallback={<p className="stt-hint" role="status">جارٍ تحميل مختبر الشبكات…</p>}><NetworkLabTool key={labDraftKey ?? ""} draftKey={book ? labDraftKey : undefined} onDiagram={toDiagram} /></Suspense>;
    // B6 Review Fix 1 — keyed by the draft name: an open «أرفق بالاستمارة» panel (its picture) belongs to the student who drew it
    case "diagramEditor": return <BookDiagramTool key={diagramDraftKey ?? ""} book={book} labDiagram={labDiagram} formAttachToken={formAttachToken} labDraftKey={labDraftKey} draftKey={diagramDraftKey} ownDraft={ownDiagramDraft} />;
    // WL — the three editors keep a draft on this device in a BOOK only (an exam page never keeps one). B7 — under the name the source
    // decides (codeKeys: the student's own, the teacher's device-wide one, or "" = none), each editor keyed by it
    case "sqlEditor": return <Suspense fallback={<p className="stt-hint" role="status">جارٍ تحميل محرّر SQL…</p>}><SqlEditorTool key={codeKeys.sql ?? ""} full={full} draft={book} draftKey={codeKeys.sql ?? ""} /></Suspense>;
    case "xmlEditor": return <Suspense fallback={<p className="stt-hint" role="status">جارٍ تحميل محرّر XML…</p>}><XmlEditorTool key={codeKeys.xml ?? ""} full={full} draft={book} draftKey={codeKeys.xml ?? ""} /></Suspense>;
    case "webEditor": return <Suspense fallback={<p className="stt-hint" role="status">جارٍ تحميل محرّر HTML و CSS…</p>}><WebEditorTool key={codeKeys.web ?? ""} full={full} draft={book} draftKey={codeKeys.web ?? ""} /></Suspense>;
    case "regexEditor": return <Suspense fallback={<p className="stt-hint" role="status">جارٍ تحميل محرّر Regex…</p>}><RegexEditorTool key={codeKeys.regex ?? ""} full={full} draft={book} draftKey={codeKeys.regex ?? ""} /></Suspense>;
    // RT1 — «محرّر زمن التشغيل» keeps its code on this device in a BOOK only, as the editors above
    case "runtimeEditor": return <Suspense fallback={<p className="stt-hint" role="status">جارٍ تحميل محرّر زمن التشغيل…</p>}><RuntimeEditorTool key={codeKeys.runtime ?? ""} full={full} draft={book} draftKey={codeKeys.runtime ?? ""} incoming={book ? rtIncoming ?? undefined : undefined} /></Suspense>;
    default: return null;
  }
}

const toolTitle = (t: StudentToolConfigV1): string =>
  t.id === "calculator" ? (t.variant === "basic" ? "آلة حاسبة" : "آلة حاسبة علمية") : t.id === "formulaSheet" ? t.title : studentToolCatalogEntry(t.id).label;

export default function StudentToolDock({ studentTools, sectionId, onToolOpen, csharpRunner, labHandoff = false, csharpDraftKey, formAttachToken, csharpKeeper, csharpBookColumns, networkLabDraftKey, bookDraftOwner }: Props) {
  const baseId = useId();
  const spec = useMemo(() => projectStudentToolsForStudent(studentTools), [studentTools]);
  // B7 — the code editors' drafts and the C# trace table's columns: in a book only (an exam holds no name at all); the student's own (by
  // the opaque owner), none without one, the device-wide names in a teacher's book (bookCodeDraftNames.ts)
  const codeKeys = useMemo(() => toolBarCodeDraftKeys(labHandoff, bookDraftOwner), [labHandoff, bookDraftOwner]);
  // T14 — running from the C# editor: books only, by the same rule the server applies (it checks again on every run).
  // B7 — a student's book (an owner given) keeps the student's own C# draft like a project's (ownDraft)
  const csharp = useMemo<CSharpRun>(() => ({ ...(csharpRunner && csharpRunAllowedInBook(spec) ? { runner: csharpRunner } : {}), ...(labHandoff && csharpDraftKey ? { draftKey: csharpDraftKey, ownDraft: bookDraftOwner !== undefined } : {}),
    ...(labHandoff && csharpKeeper ? { keeper: csharpKeeper } : {}), ...(labHandoff && csharpBookColumns ? { bookColumns: csharpBookColumns } : {}), ...(codeKeys.trace ? { traceStore: codeKeys.trace } : {}) }),
    [csharpRunner, spec, labHandoff, csharpDraftKey, csharpKeeper, csharpBookColumns, bookDraftOwner, codeKeys]);
  // B5 — the network lab's draft: in a book only (an exam holds no name at all); the student's own name, none without one (""),
  // the device-wide name in a teacher's book. The `book ?` guards below stay as a second line.
  const labDraftKey = toolBarNetworkLabDraftKey(labHandoff, networkLabDraftKey);
  // B6 — the book diagram editor's draft, the same way: in a book only; the student's own (by the opaque owner), none without one,
  // the device-wide draft in a teacher's book. A student's own draft is kept like a project's (ownDiagramDraft).
  const diagramDraftKey = toolBarDiagramDraftKey(labHandoff, bookDraftOwner);
  const ownDiagramDraft = !!diagramDraftKey && bookDraftOwner !== undefined;
  const all = useMemo(() => (spec ? spec.tools.filter(t => studentToolHasUi(t.id)) : []), [spec]);
  const enabled = useMemo(() => enabledToolsForSection(spec, sectionId).filter(t => studentToolHasUi(t.id)), [spec, sectionId]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openTool, setOpenTool] = useState<StudentToolId | null>(null);
  const [mounted, setMounted] = useState<ReadonlySet<StudentToolId>>(() => new Set());
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const [csIncoming, setCsIncoming] = useState<CSharpIncoming | null>(null);   // V27a
  const [rtIncoming, setRtIncoming] = useState<RuntimeIncoming | null>(null);   // RT2
  const [labDiagram, setLabDiagram] = useState<LabToDiagram | null>(null);
  // B7 — another student's book in the same tab (the owner changed without a remount by the host): nothing handed to a tool for the
  // previous student is handed again to the next one's editors (each remounted per draft name above) — a book example, a machine, a
  // network to draw
  const [seenOwner, setSeenOwner] = useState(bookDraftOwner);
  if (seenOwner !== bookDraftOwner) {
    setSeenOwner(bookDraftOwner);
    setIncoming(null); setCsIncoming(null); setRtIncoming(null); setLabDiagram(null);
  }
  const fabRef = useRef<HTMLButtonElement>(null);
  // Phase T3 — the open panel can be dragged by its header on wide screens (on a phone it is a bottom sheet). One offset for the dock:
  // only one panel is visible at a time. «إعادة الموضع» is the non-drag alternative (WCAG 2.5.7).
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ pointer: number; startX: number; startY: number; base: { x: number; y: number }; bounds: { minX: number; maxX: number; minY: number; maxY: number } } | null>(null);
  const onHeadPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button") || full.active) return;   // a full-screen panel does not move
    if (typeof window !== "undefined" && window.matchMedia?.("(max-width: 640px)").matches) return;
    const panel = (e.currentTarget as HTMLElement).closest(".stt-panel") as HTMLElement | null;
    const r = panel?.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    drag.current = {
      pointer: e.pointerId, startX: e.clientX, startY: e.clientY, base: offset,
      // keep the whole header on screen: the panel may move left/up by its distance to the edge, right/down likewise
      bounds: r ? { minX: offset.x - r.left, maxX: offset.x + (vw - r.right), minY: offset.y - r.top, maxY: offset.y + (vh - r.top - 48) } : { minX: -Infinity, maxX: Infinity, minY: -Infinity, maxY: Infinity }
    };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    e.preventDefault();
  };
  const onHeadPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    setOffset({ x: clamp(d.base.x + e.clientX - d.startX, d.bounds.minX, d.bounds.maxX), y: clamp(d.base.y + e.clientY - d.startY, d.bounds.minY, d.bounds.maxY) });
  };
  const endDrag = (e: React.PointerEvent<HTMLElement>) => { if (drag.current?.pointer === e.pointerId) drag.current = null; };
  const moved = offset.x !== 0 || offset.y !== 0;
  // A viewport that becomes phone-width shows the bottom sheet: a desktop drag offset no longer applies.
  useEffect(() => {
    if (!moved || typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(max-width: 640px)");
    const reset = () => { if (mq.matches) setOffset({ x: 0, y: 0 }); };
    reset();
    mq.addEventListener?.("change", reset);
    return () => mq.removeEventListener?.("change", reset);
  }, [moved]);
  const panelRefs = useRef<Partial<Record<StudentToolId, HTMLElement | null>>>({});
  // Phase E1 — «ملء الشاشة»: the open panel itself becomes the app-level overlay (useFullscreenOverlay, as the Reader's «وضع العرض»):
  // the page behind does not scroll, Tab stays in the panel, Escape leaves full screen first (a second Escape closes the panel), and
  // the browser's own full screen is asked for best-effort only — an exam that is already full screen is left as it is.
  const fullRef = useRef<HTMLElement | null>(null);
  const full = useFullscreenOverlay(fullRef);

  // A section that disables the open tool closes its panel (its state is kept for the sections that allow it). Adjusted during render
  // when the section changes (React's "adjusting state on a prop change" pattern), so returning to an allowing section does not reopen it.
  const openAllowed = openTool !== null && enabled.some(t => t.id === openTool);
  const [seenSection, setSeenSection] = useState(sectionId);
  if (seenSection !== sectionId) {
    setSeenSection(sectionId);
    if (openTool !== null && !openAllowed) setOpenTool(null);
  }

  useEffect(() => {
    if (!openTool) return;
    const panel = panelRefs.current[openTool];
    const first = panel?.querySelector<HTMLElement>("input, button:not(.stt-close)");
    (first || panel)?.focus();
  }, [openTool]);

  // a full-screen panel that closes, or that a section disables, leaves full screen with it
  const fullTool = full.active && openTool && openAllowed && FULLSCREEN_TOOLS.has(openTool) ? openTool : null;
  useEffect(() => { if (full.active && !fullTool) full.exit(); }, [full, fullTool]);

  const open = (id: StudentToolId) => {
    setMounted(prev => (prev.has(id) ? prev : new Set([...prev, id])));
    if (openTool !== id) onToolOpen?.(id);   // T8: re-selecting the tool already open is not a new opening
    setOpenTool(id);
    setMenuOpen(false);
  };
  // AUTO-A7 — the book's «صمّم الآلة» activities may open a copy of their machine here, while this bar offers the automata lab
  const openRef = useRef(open);
  useEffect(() => { openRef.current = open; });
  const lab = labHandoff ? enabled.find(t => t.id === "automataLab") : undefined;
  const labKinds = lab && lab.id === "automataLab" ? (lab.kinds.length ? lab.kinds : ["DFA" as const]).join(",") : "";
  useEffect(() => {
    if (!labKinds) return;
    return provideLabOpener({
      kinds: labKinds.split(",") as LabDraft["kind"][],
      open: draft => { setIncoming(prev => ({ draft, seq: (prev?.seq ?? 0) + 1 })); openRef.current("automataLab"); },
      // AUTO-B1 — a book simulator's machine: the lab makes its own draft of it
      openMachine: book => { setIncoming(prev => ({ book, seq: (prev?.seq ?? 0) + 1 })); openRef.current("automataLab"); },
      // AUTO-B2 — a task of the book to build from nothing: its kind and alphabet (the lab keeps a machine being built, and offers the empty one)
      openStart: start => { setIncoming(prev => ({ start, seq: (prev?.seq ?? 0) + 1 })); openRef.current("automataLab"); },
    });
  }, [labKinds]);

  // V27a — the book's C# examples may open a copy of their program in the C# editor, while this bar offers it WITH running
  const csharpOpens = labHandoff && !!csharp.runner && enabled.some(t => t.id === "csharpEditor");
  useEffect(() => {
    if (!csharpOpens) return;
    return provideCSharpOpener(program => { setCsIncoming(prev => ({ ...program, seq: (prev?.seq ?? 0) + 1 })); openRef.current("csharpEditor"); });
  }, [csharpOpens]);

  // RT2 — the C# examples of the chapter «تحليل نجاعة الألغوريثمات» may open a copy of their code in «محرّر زمن التشغيل», while this
  // BOOK bar offers it (an exam's bar never provides the opener)
  const runtimeOpens = labHandoff && enabled.some(t => t.id === "runtimeEditor");
  useEffect(() => {
    if (!runtimeOpens) return;
    return provideRuntimeOpener(source => { setRtIncoming(prev => ({ source, seq: (prev?.seq ?? 0) + 1 })); openRef.current("runtimeEditor"); });
  }, [runtimeOpens]);

  // DG7 — the network lab hands its network to the diagram editor, when this bar offers both
  const toDiagram = enabled.some(t => t.id === "diagramEditor")
    ? (lab: NetLab) => { setLabDiagram(prev => ({ lab, seq: (prev?.seq ?? 0) + 1 })); openRef.current("diagramEditor"); }
    : undefined;

  if (!all.length) return null;
  const close = () => { setOpenTool(null); fabRef.current?.focus(); };   // a full-screen panel that closes leaves full screen (the effect above)
  const toggleFull = (id: StudentToolId) => { fullRef.current = panelRefs.current[id] ?? null; full.toggle(); };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "Escape" || full.active) return;   // in full screen, Escape leaves full screen (the overlay's own key) — the panel stays
    if (openTool) { e.stopPropagation(); close(); } else if (menuOpen) { e.stopPropagation(); setMenuOpen(false); fabRef.current?.focus(); }
  };

  return (
    <div className={"stt-dock" + (fullTool ? " has-fullscreen" : "")} dir="rtl" onKeyDown={onKeyDown} data-testid="student-tool-dock">
      {all.filter(t => mounted.has(t.id)).map(t => {
        const titleId = baseId + "-" + t.id + "-title";
        const visible = openTool === t.id && openAllowed;
        const isFull = fullTool === t.id;
        return (
          <section key={t.id} ref={el => { panelRefs.current[t.id] = el; }} className={"stt-panel" + (WIDE_TOOLS.has(t.id) ? " is-wide" : "") + (XWIDE_TOOLS.has(t.id) ? " is-xwide" : "") + (isFull ? " is-fullscreen" : "")} role="dialog" aria-modal="false" aria-labelledby={titleId}
            hidden={!visible} tabIndex={-1} data-testid={"tool-panel-" + t.id}
            style={moved && !isFull ? { transform: "translate(" + offset.x + "px, " + offset.y + "px)" } : undefined}>
            <header className="stt-panel-head" onPointerDown={onHeadPointerDown} onPointerMove={onHeadPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}
              title="اسحب لتحريك النافذة">
              <h2 id={titleId} className="stt-panel-title">{toolTitle(t)}</h2>
              <span className="stt-head-actions">
                {FULLSCREEN_TOOLS.has(t.id) && (
                  <button type="button" className="stt-close stt-full-toggle" onClick={() => toggleFull(t.id)} aria-pressed={isFull}
                    aria-label={isFull ? "الخروج من ملء الشاشة" : "ملء الشاشة"} title={isFull ? "الخروج من ملء الشاشة (Esc)" : "ملء الشاشة"} data-testid="tool-fullscreen">
                    {isFull ? <IconMinimize /> : <IconMaximize />}
                  </button>
                )}
                {moved && !isFull && <button type="button" className="stt-close" onClick={() => setOffset({ x: 0, y: 0 })} aria-label="إعادة النافذة إلى موضعها">↺</button>}
                <button type="button" className="stt-close" onClick={close} aria-label={"إغلاق " + toolTitle(t)}>✕</button>
              </span>
            </header>
            <div className="stt-panel-body"><ToolBoundary><ToolBody tool={t} csharp={csharp} full={isFull} incoming={t.id === "automataLab" ? incoming : null} csIncoming={t.id === "csharpEditor" ? csIncoming : null} rtIncoming={t.id === "runtimeEditor" ? rtIncoming : null} book={labHandoff}
              toDiagram={toDiagram} labDiagram={t.id === "diagramEditor" ? labDiagram : null} formAttachToken={formAttachToken} labDraftKey={labDraftKey}
              diagramDraftKey={diagramDraftKey} ownDiagramDraft={ownDiagramDraft} codeKeys={codeKeys} /></ToolBoundary></div>
          </section>
        );
      })}
      {menuOpen && (
        <div id={baseId + "-menu"} className="stt-menu" role="group" aria-label="الأدوات المسموحة">
          {enabled.length
            ? enabled.map(t => (
              <button key={t.id} type="button" className={"stt-menu-item" + (openTool === t.id ? " is-active" : "")} onClick={() => open(t.id)} aria-pressed={openTool === t.id}>
                {toolTitle(t)}
              </button>
            ))
            : <p className="stt-hint">لا توجد أدوات متاحة في هذا القسم.</p>}
        </div>
      )}
      <button ref={fabRef} type="button" className="stt-fab" aria-expanded={menuOpen} aria-controls={menuOpen ? baseId + "-menu" : undefined}
        onClick={() => setMenuOpen(o => !o)} data-testid="student-tools-button">
        <span aria-hidden="true">🧰</span> الأدوات
      </button>
    </div>
  );
}
