import { useContext, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { AutomataLabToolV1 } from "./studentToolsSpec";
import { buildScene } from "../learning/activities/automatonScene";
import { AutomatonPlayer } from "../learning/activities/AutomatonPlayer";
import { Diagram } from "../learning/activities/automatonDiagram";
import {
  BLANK, BOTTOM, EPS, KIND_LABEL, LEFT_END, MAX_STATES, addState, addTrapState, cellKey, checkDraft, initialDraft, labLayout, languageMaxLength,
  languageUpTo, missingArrows, nondeterminism, nothingBuilt, parseAlphabet, parseWords, removeState, runBatch, setAlphabet, startDraft, unreachableStates,
  type AutomatonKind, type BatchRow, type LabDraft, type LanguageListing, type PdaRow, type TmRow,
} from "./automataLab";
import { LAB_EXAMPLES } from "./automataLabExamples";
import AutomataLabAlgorithms, { type Shelf } from "./AutomataLabAlgorithms";
import AutomataWordTools from "./AutomataWordTools";
import SaveDrawing from "./SaveDrawing";
import AutomataLabFiles, { AutomataLabFileChooser, AutomataLabImageChooser, type FileSaid } from "./AutomataLabFiles";
import { LAB_FILE_NAME, bookDraft, bookWordsText, labFileOf, pngWithLabText } from "./automataLabFile";
import { backgroundOf, saveDrawing } from "./drawingExport";
import AutomataLabCanvas, { finePointer } from "./AutomataLabCanvas";
import AutomataLabRun, { LabRunStack, playOf, type LabRun } from "./AutomataLabRun";
import { PdaRows, TmRows } from "./AutomataLabRows";
import { copyDraft, type LabIncoming } from "./automataLabHandoff";
import { LabImageContext } from "./labImageContext";
import AutomataLabImage from "./AutomataLabImage";
import { useLabPicture } from "./useLabPicture";
import { reviewOf } from "./automataLabImage";
import { clampLabSplit, clampLabZoom, fitLabZoom, useLabStudioPrefs, DEFAULT_LAB_STUDIO_PREFS, LAB_SPLIT_MAX, LAB_SPLIT_MIN, LAB_ZOOM_MAX, LAB_ZOOM_MIN, LAB_ZOOM_STEP, type LabPanel } from "./automataLabStudioPrefs";
import "../learning/activities/activities.css";
import "../learning/activities/automatonDesign.css";
import "./automataLab.css";

/**
 * AUTO-A4 (docs/enterprise-automata-lab-a4.md) — «مختبر الآلات», the automata lab tool of the course book (and of an exam whose teacher
 * allows it). The learner builds a machine of one of the teacher's kinds and works with it:
 *   ١ the machine: its kind and its alphabet (and a starting example per kind);
 *   ٢ the states (start, accepting, add / remove);
 *   ٣ the transitions: a table for a finite automaton (one target for a deterministic one, any set and ε for a non-deterministic one),
 *     a list of moves in the course's notation for a push-down automaton («ادفع a,⏊/S») and a Turing machine («a/A,R»);
 *   ٤ the checks: what keeps the draft from being a machine (in Arabic), then the course's checks — complete? (and «أضف حالة مصيدة»),
 *     deterministic?, states no path reaches;
 *   ٥ the drawing and a word step by step — the book's own player (AutomatonPlayer), so a machine runs exactly as the book's do;
 *   ٦ many words at once; ٧ «لغة آلتي»: every word up to a length the machine accepts.
 * Everything stays in this panel: nothing is stored, sent or graded. A result belongs to the machine it ran on: any edit clears it.
 * AUTO-A7 — `incoming`: a COPY of a book activity's machine («افتح في مختبر الآلات», automataLabHandoff.ts) replaces the lab's machine
 * when it arrives (each new `seq` once), if the lab allows its kind; the activity's own machine never changes from here.
 * AUTO-B1 (§35) — `incoming` may instead carry a machine of the BOOK (a simulator's, `book`): the lab makes its own draft of it — only
 * when it can edit that machine without loss — with the places of the simulator's drawing, and its example words in «كلمات كثيرة».
 * AUTO-B2 (§36) — or a TASK of the book to build from nothing (`start`: its kind and alphabet): the lab starts that empty machine —
 * unless a machine is being built here: then that machine stays, and the empty one is OFFERED (one press), never forced.
 * AUTO-J1 (§34) — `files` (a course BOOK only, never an exam): the machine is saved as a JSON file or as a PNG picture that carries
 * it, and opened again from either (AutomataLabFiles.tsx, automataLabFile.ts) — on this device only.
 * AUTO-I1 (docs/enterprise-automata-image-i1.md) — «آلة من صورة…», for a TEACHER only: when the page above provides a reader of pictures
 * (LabImageContext: the teacher's book reader, with the paid capability) and this is a book's lab (`files`), «ملف» offers it; the
 * machine read from the picture arrives as a DRAFT, reviewed beside the picture (AutomataLabImage.tsx). AUTO-I2
 * (docs/enterprise-automata-image-i2.md): of any kind this lab opens, drawn where the picture has its states, with what to look at first.
 */

type Stamped<T> = { stamp: string; value: T };
const shown = (w: string) => (w === "" ? "ε" : w);
const FROM_ACTIVITY = "فُتحت هنا نسخة من آلتك في التمرين. ما تغيّره في المختبر لا يغيّر التمرين، والتحقق من الحل يبقى في التمرين.";
const FROM_BOOK = "فُتحت هنا نسخة من آلة المحاكاة في الكتاب. غيّرها وجرّب عليها ما تشاء: محاكاة الكتاب لا تتغيّر.";

const FROM_TASK = "مختبر فارغ لمسألة الكتاب: ابنِ آلتك هنا وجرّبها على كلماتك. ما تبنيه لا يُرسل ولا يُصحَّح؛ احفظه ملفًّا إن أردت الرجوع إليه.";

type Arrival = { draft: LabDraft; notice: string; words: string };
/** The lab's own machine for what arrived — null when this lab does not allow its kind, or cannot edit that machine as it is. */
function arrival(i: LabIncoming | undefined, kinds: readonly AutomatonKind[]): Arrival | null {
  if (!i) return null;
  if ("draft" in i) return kinds.includes(i.draft.kind) ? { draft: copyDraft(i.draft), notice: FROM_ACTIVITY, words: "" } : null;
  if ("start" in i) {
    const draft = kinds.includes(i.start.kind) ? startDraft(i.start.kind, i.start.alphabet) : null;
    return draft ? { draft, notice: FROM_TASK, words: "" } : null;
  }
  if (!kinds.includes(i.book.machine.kind)) return null;
  const draft = bookDraft(i.book);
  return draft ? { draft, notice: FROM_BOOK, words: bookWordsText(i.book.words) } : null;
}

/** AUTO-S1 — the studio rail's icons (drawn here: no icon font, no image request). */
const icon = (d: string) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
/** AUTO-I1 — the studio's panels, and the picture's own while a picture is being read or reviewed. */
type Pane = LabPanel | "picture";
const RAIL_ICONS: Record<Pane, ReactNode> = {
  picture: icon("M4 6h16v12H4zM4 15l4.5-4.5 3.5 3.5 2.5-2.5L20 17M15.5 9.5h.01"),
  build: icon("M4 5h16M4 12h16M4 19h16M9 5v14M15 5v14"),
  checks: icon("M5 12.5l4.5 4.5L19 7.5"),
  batch: icon("M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"),
  language: icon("M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4zM9 9h6M9 13h4"),
  algos: icon("M6 6h4v4H6zM14 14h4v4h-4zM10 8h5a1 1 0 0 1 1 1v5M8 10v5a1 1 0 0 0 1 1h5"),
  words: icon("M4 17l4-10 4 10M5.5 13.5h5M15 11.5a2.5 2.5 0 0 1 5 0V17M20 14.5c-3 0-5 .5-5 1.5s2 1.5 5 0"),
};

export default function AutomataLabTool({ config, incoming, full = false, files = false }: {
  config: AutomataLabToolV1; incoming?: LabIncoming;
  /** Phase E1 — the panel fills the screen («ملء الشاشة»): on a desktop the lab is laid out as a studio (AUTO-S1). */
  full?: boolean;
  /** AUTO-J1 — the machine as a file («ملف»): a course book's lab only. */
  files?: boolean;
}) {
  const ids = useId().replace(/:/g, "");
  const kinds = config.kinds.length ? config.kinds : (["DFA"] as AutomatonKind[]);
  const [first] = useState(() => arrival(incoming, kinds));   // what was handed over before the lab opened
  const [draft, setDraft] = useState<LabDraft>(() => first?.draft ?? initialDraft(kinds[0]));
  const [seenIncoming, setSeenIncoming] = useState(() => incoming?.seq ?? 0);
  const [notice, setNotice] = useState(() => first?.notice ?? "");
  const [alphabetText, setAlphabetText] = useState(() => draft.alphabet.join(", "));
  const [alphabetError, setAlphabetError] = useState("");
  const [fileSaid, setFileSaid] = useState<FileSaid | null>(null);   // AUTO-J1: what «ملف» last did, or why it refused
  const [offer, setOffer] = useState<LabDraft | null>(null);          // AUTO-B2: a book task's empty machine, offered while a machine is being built here
  // AUTO-I1 — «آلة من صورة»: whether this lab reads pictures, and the machine a reading replaced
  const imageReader = useContext(LabImageContext);
  const readsPictures = files && imageReader !== null;   // AUTO-I2: every kind the lab opens is read (I1: a finite automaton only)
  const [beforePicture, setBeforePicture] = useState<LabDraft | null>(null);
  const [pictureAhead, setPictureAhead] = useState(false);            // the studio: the picture's panel is the one shown
  const [batchText, setBatchText] = useState(() => first?.words ?? "");
  const [batch, setBatch] = useState<Stamped<BatchRow[]> | null>(null);
  const [lengthWanted, setLengthWanted] = useState(4);
  const [listing, setListing] = useState<Stamped<LanguageListing> | null>(null);
  const [shelf, setShelf] = useState<Shelf>([]);
  // AUTO-S1 — the studio layout's own choices: the side panel and the divider (this device only)
  const [prefs, setPrefs] = useLabStudioPrefs();
  // AUTO-S2 — the word run step by step on the studio's drawing: it belongs to the machine it ran on (an edit ends it)
  const [run, setRun] = useState<Stamped<LabRun> | null>(null);
  // AUTO-S3 — a state chosen in «الفحوص» is chosen on the drawing (each press once)
  const [pick, setPick] = useState<{ state: string; seq: number } | null>(null);
  const pickState = (state: string) => setPick(p => ({ state, seq: (p?.seq ?? 0) + 1 }));
  const splitBox = useRef<HTMLDivElement>(null);
  const sideBox = useRef<HTMLElement>(null);
  const rootBox = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);   // AUTO-J1: the lab's one file chooser
  const imageInput = useRef<HTMLInputElement>(null);  // AUTO-I1: the lab's one chooser of pictures
  // AUTO-A7 — a new copy from a book activity (React's "adjusting state on a prop change" pattern: once per seq)
  if (incoming && incoming.seq !== seenIncoming) {
    setSeenIncoming(incoming.seq);
    const a = arrival(incoming, kinds);
    if (a && "start" in incoming && !nothingBuilt(draft)) {
      // AUTO-B2 — a machine is being built here: it stays; the task's empty machine waits for one press
      setOffer(a.draft);
      setNotice("");
      setFileSaid(null);
    } else if (a) {
      setDraft(a.draft);
      setAlphabetText(a.draft.alphabet.join(", "));
      setAlphabetError("");
      setNotice(a.notice);
      setFileSaid(null);
      setOffer(null);
      if ("book" in incoming) setBatchText(a.words);   // a simulator's example words, ready for «شغّل الكل» (a copy of the learner's own machine keeps the learner's words)
    }
  }
  const takeOffer = () => {
    if (!offer) return;
    setDraft(offer);
    setAlphabetText(offer.alphabet.join(", "));
    setAlphabetError("");
    setNotice(FROM_TASK);
    setFileSaid(null);
    setOffer(null);
  };
  const offerLine = (studioLine: boolean) => offer && (
    <p className={"stt-hint alab-notice alab-offer" + (studioLine ? " alab-line" : "")} role="status" data-testid="alab-task-offer">
      <span>في المختبر آلة تعمل عليها، وبقيت كما هي.</span>{" "}
      <button type="button" className="stt-btn" onClick={takeOffer}>
        ابدأ آلة فارغة لمسألة الكتاب ({KIND_LABEL[offer.kind]}، <bdi dir="ltr">Σ = {"{" + offer.alphabet.join(", ") + "}"}</bdi>)
      </button>
    </p>
  );

  const checked = useMemo(() => checkDraft(draft), [draft]);
  const machine = checked.machine;
  const stamp = useMemo(() => (machine ? JSON.stringify(machine) : ""), [machine]);
  // AUTO-A6b — the layout: the course's automatic one, with the cells the learner chose by mouse; the editor and the player share it
  const layout = useMemo(() => (machine ? labLayout(machine, draft.layout) : null), [machine, draft.layout]);
  const scene = useMemo(() => (machine && layout ? buildScene(machine, layout, draft.bends) : null), [machine, layout, draft.bends]);
  const fine = useMemo(finePointer, []);
  const studio = full && fine;   // AUTO-S1: a desktop in full screen; a phone, a tablet and the floating panel keep the stacked layout
  const batchNow = batch && batch.stamp === stamp ? batch.value : null;
  const runNow = studio && run && run.stamp === stamp ? run.value : null;
  const play = useMemo(() => (machine && runNow ? playOf(machine, runNow) : null), [machine, runNow]);
  const listingNow = listing && listing.stamp === stamp ? listing.value : null;
  const isFa = draft.kind === "DFA" || draft.kind === "NFA";

  // (A16c: «تراجع» on the drawing may bring back another alphabet — its text field follows)
  const edit = (next: LabDraft) => { setDraft(next); if (next.alphabet.join() !== draft.alphabet.join()) setAlphabetText(next.alphabet.join(", ")); };
  const chooseKind = (kind: AutomatonKind) => edit({ ...draft, kind });
  const applyAlphabet = () => {
    const r = parseAlphabet(alphabetText);
    if (!r.ok) { setAlphabetError(r.message); return; }
    setAlphabetError("");
    setAlphabetText(r.alphabet.join(", "));
    edit(setAlphabet(draft, r.alphabet));
  };
  const loadExample = () => {
    const ex = LAB_EXAMPLES[draft.kind].draft;
    setDraft({ ...ex, cells: { ...ex.cells }, pda: ex.pda.map(r => ({ ...r })), tm: ex.tm.map(r => ({ ...r })) });
    setAlphabetText(ex.alphabet.join(", "));
    setAlphabetError("");
    setNotice("");
    setFileSaid(null);
    setOffer(null);
  };
  const clearAll = () => { const d = initialDraft(draft.kind); setDraft(d); setAlphabetText(d.alphabet.join(", ")); setAlphabetError(""); setNotice(""); setFileSaid(null); setOffer(null); };
  // AUTO-J1 — a machine opened from a file replaces the lab's (the file was read and checked in automataLabFile.ts)
  const openFile = (d: LabDraft, name: string) => {
    setDraft(d);
    setAlphabetText(d.alphabet.join(", "));
    setAlphabetError("");
    setNotice("");
    setOffer(null);
    setFileSaid({ ok: true, text: "فُتحت الآلة من الملف «" + name.slice(0, 80) + "»: " + KIND_LABEL[d.kind] + "، " + d.states.length.toLocaleString("ar-EG") + (d.states.length === 1 ? " حالة" : d.states.length <= 10 ? " حالات" : " حالة") + "." });
  };
  // AUTO-I1 — a machine read from a picture replaces the lab's, as a file's does (read and checked in automataLabImage.ts); the machine
  // that was being built is kept for «أعد آلتي السابقة» until the picture's panel closes
  const fromPicture = (d: LabDraft) => {
    setBeforePicture(nothingBuilt(draft) ? null : draft);
    setDraft(d);
    setAlphabetText(d.alphabet.join(", "));
    setAlphabetError("");
    setNotice("");
    setOffer(null);
    setFileSaid(null);
  };
  const picture = useLabPicture(readsPictures ? imageReader : null, kinds, fromPicture);
  const closePicture = () => { picture.close(); setBeforePicture(null); setPictureAhead(false); };
  const restoreBeforePicture = () => {
    if (!beforePicture) return;
    setDraft(beforePicture);
    setAlphabetText(beforePicture.alphabet.join(", "));
    setAlphabetError("");
    closePicture();
    setFileSaid({ ok: true, text: "أُعيدت آلتك السابقة كما كانت." });
  };
  const choosePicture = (file: File) => { setBeforePicture(null); setFileSaid(null); setPictureAhead(true); void picture.choose(file); };
  // AUTO-I2 — what to look at first is of the machine as it is NOW (a state or an arrow the teacher removed is no longer named), and a
  // name is a button only where the drawing is beside the panel (the studio, with a mouse): the press chooses the state there
  const imagePanel = (studioPanel: boolean) => readsPictures && picture.state && (
    <AutomataLabImage key={picture.state.seq} state={picture.state} kinds={kinds} built={!nothingBuilt(draft)} studio={studioPanel}
      marks={reviewOf(picture.state.phase.at === "review" ? picture.state.phase.review : null, draft)}
      onPick={studioPanel && canvas ? pickState : undefined}
      onRead={p => void picture.read(p)} onRestore={beforePicture ? restoreBeforePicture : undefined} onClose={closePicture} />
  );
  /** What a saved picture carries besides the drawing: the machine (null when the draft is not one — the picture is saved plain). */
  const carry = files ? (png: Uint8Array) => { const f = labFileOf(draft); return f.ok ? pngWithLabText(png, f.text) : null; } : undefined;
  /** «احفظ صورة PNG» of «ملف»: the lab's own drawing (the studio's clean copy; the player's in the stacked layout), the machine inside. */
  const savePicture = async () => {
    const f = labFileOf(draft);
    const svg = rootBox.current?.querySelector<SVGSVGElement>(".lab-drawing svg");
    if (!f.ok || !svg) { setFileSaid({ ok: false, text: f.ok ? "تُحفظ الصورة حين يظهر الرسم." : f.message }); return; }
    try {
      const kind = await saveDrawing(svg, LAB_FILE_NAME, backgroundOf(svg), carry);
      setFileSaid(kind === "png+" ? { ok: true, text: "حُفظت الصورة machine.png في مجلد التنزيلات، والآلة داخلها: «افتح من ملف» يعيدها إلى المختبر." }
        : { ok: false, text: kind === "png" ? "حُفظت الصورة، لكن تعذّر وضع الآلة داخلها. احفظ ملف JSON لتفتحها لاحقًا." : "حُفظت الصورة بصيغة SVG، وهي لا تحمل الآلة. احفظ ملف JSON لتفتحها لاحقًا." });
    } catch { setFileSaid({ ok: false, text: "تعذّر حفظ الصورة." }); }
  };
  // The file chooser: ONE element, the first child of the lab's root in both layouts (same key), so it is the same element when the
  // layout changes while the browser's file window is open (a browser leaves its own full screen for that window) — the file chosen
  // there is heard. «ملف»'s buttons (in the bar or in the first section) only open it.
  // AUTO-I1 — the chooser of pictures of «آلة من صورة…» is mounted the same way, beside it, and only where the lab reads pictures.
  const fileChooser = files && <AutomataLabFileChooser key="file-chooser" inputRef={fileInput} kinds={kinds} onOpen={openFile} say={setFileSaid} />;
  const imageChooser = readsPictures && <AutomataLabImageChooser key="image-chooser" inputRef={imageInput} onImage={choosePicture} />;
  const fileTools = (compact: boolean) => files && <AutomataLabFiles draft={draft} compact={compact} chooser={fileInput} imageChooser={readsPictures ? imageInput : undefined} onPicture={savePicture} say={setFileSaid} />;
  const fileLine = (studioLine: boolean) => files && fileSaid && (
    <p className={(fileSaid.ok ? "stt-hint alab-notice" : "stt-error") + (studioLine ? " alab-line" : "")} role={fileSaid.ok ? "status" : "alert"} data-testid="alab-file-said">{fileSaid.text}</p>
  );

  const setCell = (q: string, s: string, to: string) => edit({ ...draft, cells: { ...draft.cells, [cellKey(q, s)]: to ? [to] : [] } });
  const toggleCell = (q: string, s: string, to: string) => {
    const now = draft.cells[cellKey(q, s)] ?? [];
    edit({ ...draft, cells: { ...draft.cells, [cellKey(q, s)]: now.includes(to) ? now.filter(t => t !== to) : [...now, to] } });
  };
  const setPda = (i: number, patch: Partial<PdaRow>) => edit({ ...draft, pda: draft.pda.map((r, k) => (k === i ? { ...r, ...patch } : r)) });
  const setTm = (i: number, patch: Partial<TmRow>) => edit({ ...draft, tm: draft.tm.map((r, k) => (k === i ? { ...r, ...patch } : r)) });
  const addPda = () => edit({ ...draft, pda: [...draft.pda, { from: draft.start, read: draft.alphabet[0] ?? "", top: BOTTOM, op: "push", write: "", to: draft.start }] });
  const addTm = () => edit({ ...draft, tm: [...draft.tm, { from: draft.start, read: draft.alphabet[0] ?? BLANK, write: draft.alphabet[0] ?? BLANK, move: "R", to: draft.start }] });

  // AUTO-A6 — the teacher's level (an exam): what the lab offers. The headings are numbered in order, so a hidden section leaves no gap.
  const level = config.level;
  const showChecks = level !== "runOnly", showLanguage = level !== "runOnly", showExtras = level === undefined;
  const order = ["m", "s", "t", "c", "r", "b", ...(showLanguage ? ["l"] : []), ...(showExtras ? ["k", "g", "w"] : [])];
  const num = (key: string) => (studio ? "" : (order.indexOf(key) + 1).toLocaleString("ar-EG") + ". ");   // the studio's panels are named on its rail
  const missing = missingArrows(draft);
  const nondet = draft.kind === "NFA" ? nondeterminism(draft) : [];
  const unreachable = machine ? unreachableStates(machine) : [];
  const maxLength = machine ? languageMaxLength(machine) : 0;
  const symbolsFor = (kind: "pda" | "tm") => {
    const used = new Set<string>([...draft.alphabet, ...(kind === "pda" ? [BOTTOM] : [BLANK, ...(draft.leftEnd ? [LEFT_END] : [])])]);
    for (const r of kind === "pda" ? draft.pda : draft.tm) { for (const c of [...r.write]) used.add(c); if ("top" in r) used.add(r.top); else used.add(r.read); }
    return [...used];
  };

  // ——— the pieces both layouts place (AUTO-S1: the stacked layout below is exactly as before) ———
  const sStates = (
      <section className="learning-autodesign-section" aria-labelledby={ids + "-s"}>
        <h3 id={ids + "-s"} className="learning-autodesign-heading">{num("s")}الحالات</h3>
        <ul className="learning-autodesign-states">
          {draft.states.map(q => (
            <li key={q} className="learning-autodesign-staterow">
              <span className="learning-autodesign-statename" dir="ltr">{q}</span>
              {draft.labels[q] && <span className="stt-hint">({draft.labels[q]})</span>}
              <label className="learning-autodesign-toggle">
                <input type="radio" name={ids + "-start"} checked={draft.start === q} onChange={() => edit({ ...draft, start: q })} />
                <span>بداية</span>
              </label>
              <label className="learning-autodesign-toggle">
                <input type="checkbox" checked={draft.accept.includes(q)} onChange={() => edit({ ...draft, accept: draft.accept.includes(q) ? draft.accept.filter(s => s !== q) : [...draft.accept, q] })} />
                <span>قبول</span>
              </label>
              <button type="button" className="learning-autodesign-btn is-quiet" onClick={() => edit(removeState(draft, q))} disabled={draft.states.length <= 1} aria-label={"احذف الحالة " + q}>حذف</button>
            </li>
          ))}
        </ul>
        <button type="button" className="stt-btn" onClick={() => edit(addState(draft))} disabled={draft.states.length >= MAX_STATES}>
          إضافة حالة{draft.states.length >= MAX_STATES ? " (بلغت الحد " + MAX_STATES + ")" : ""}
        </button>
      </section>
  );
  const canvas = fine && machine && scene && layout ? <AutomataLabCanvas ids={ids} draft={draft} machine={machine} scene={scene} layout={layout} edit={edit} step={play?.step}
    {...(studio ? { select: pick ?? undefined, zoom: prefs.zoom / 100 } : {})} /> : null;
  const canvasWaits = fine && !machine ? <p className="stt-hint">الرسم بالفأرة يعود حين تصبح الآلة جاهزة (انظر «الفحوص»).</p> : null;
  const sTransitions = (
      <section className="learning-autodesign-section" aria-labelledby={ids + "-t"}>
        <h3 id={ids + "-t"} className="learning-autodesign-heading">{num("t")}الانتقالات</h3>
        {!studio && canvas}
        {!studio && canvasWaits}
        {isFa ? <FaTable draft={draft} ids={ids} setCell={setCell} toggleCell={toggleCell} />
          : draft.kind === "PDA" ? <PdaRows draft={draft} ids={ids} symbols={symbolsFor("pda")} set={setPda} remove={i => edit({ ...draft, pda: draft.pda.filter((_, k) => k !== i) })} add={addPda} />
          : <TmRows draft={draft} ids={ids} symbols={symbolsFor("tm")} set={setTm} remove={i => edit({ ...draft, tm: draft.tm.filter((_, k) => k !== i) })} add={addTm} />}
      </section>
  );
  // AUTO-S3 (§29) — in the studio a check's states are buttons too: a press chooses the state on the drawing beside the panel
  const picks = (states: string[], what: string) => studio && canvas && states.length > 0 && (
    <span className="alab-picks" role="group" aria-label={what + ": اخترها على الرسم"}>
      <span className="alab-picks-label">اخترها على الرسم:</span>
      {states.slice(0, 12).map(q => <button key={q} type="button" dir="ltr" className="learning-autodesign-target" aria-label={"اختر " + q + " على الرسم"} onClick={() => pickState(q)}>{q}</button>)}
    </span>
  );
  const sChecks = (
      <section className="learning-autodesign-section" aria-labelledby={ids + "-c"}>
        <h3 id={ids + "-c"} className="learning-autodesign-heading">{num("c")}الفحوص</h3>
        {checked.issues.length > 0 ? (
          <div role="status">
            <p className="stt-error">الآلة غير جاهزة بعد:</p>
            <ul className="alab-list">{checked.issues.map((i, k) => <li key={k}>{i.text}</li>)}</ul>
          </div>
        ) : !showChecks ? <p className="stt-hint" role="status">✓ الآلة جاهزة للتشغيل.</p> : (
          <ul className="alab-list" role="status">
            {draft.kind === "DFA" && (missing.length === 0
              ? <li>✓ الأوتومات كامل: سهم من كل حالة بكل رمز.</li>
              : <li>
                  الأوتومات غير كامل: {missing.length === 1 ? "ينقص سهم" : "تنقص " + missing.length + " أسهم"} —{" "}
                  <span dir="ltr">{missing.slice(0, 6).map(m => "(" + m.state + ", " + m.symbol + ")").join(" ")}{missing.length > 6 ? " …" : ""}</span>.
                  {" "}كلمة تصل إلى سهم ناقص تُرفض.{" "}
                  <button type="button" className="stt-btn" onClick={() => edit(addTrapState(draft))} disabled={draft.states.length >= MAX_STATES}>أضف حالة مصيدة</button>
                  {picks([...new Set(missing.map(m => m.state))], "حالات ينقصها سهم")}
                </li>)}
            {draft.kind === "NFA" && (nondet.length
              ? <li>الآلة غير حتمية: {nondet.slice(0, 4).join("؛ ")}{nondet.length > 4 ? " …" : ""}.</li>
              : <li>لا ε ولا أكثر من سهم لحالة ورمز: الآلة حتمية فعليًا.</li>)}
            {unreachable.length > 0 ? <li>حالات لا نصلها من البداية: <span dir="ltr">{unreachable.join("، ")}</span>.{picks(unreachable, "حالات لا نصلها")}</li> : <li>✓ كل الحالات نصلها من البداية.</li>}
            {machine && machine.accept.length === 0 && <li>لا حالة قبول: الآلة ترفض كل كلمة.</li>}
          </ul>
        )}
      </section>
  );
  const sRun = (
      <section className="learning-autodesign-section" aria-labelledby={ids + "-r"}>
        <h3 id={ids + "-r"} className="learning-autodesign-heading">{num("r")}الرسم والتشغيل خطوة خطوة</h3>
        {machine && scene
          ? <div className="lab-drawing"><SaveDrawing fileName="machine" carry={carry} /><AutomatonPlayer key={stamp} machine={machine} scene={scene} words={[]} initialWord="" /></div>
          : <p className="stt-hint">تظهر الآلة هنا حين تصبح جاهزة (انظر «الفحوص»).</p>}
      </section>
  );
  const sBatch = (
      <section className="learning-autodesign-section" aria-labelledby={ids + "-b"}>
        <h3 id={ids + "-b"} className="learning-autodesign-heading">{num("b")}كلمات كثيرة معًا</h3>
        <label className="stt-label" htmlFor={ids + "-batch"}>الكلمات (كلمة في كل سطر، أو بينها مسافات أو فواصل؛ ε للكلمة الفارغة)</label>
        {draft.kind === "TM" && <p className="stt-hint">لآلة تورنغ يظهر أيضًا الشريط عند التوقف، والجواب بين علامتي $ إن وُجدتا (كما في «حساب دوال»).</p>}
        <textarea id={ids + "-batch"} className="stt-input alab-batch" dir="ltr" rows={3} value={batchText} spellCheck={false} onChange={e => setBatchText(e.target.value)} />
        <button type="button" className="stt-btn is-primary" disabled={!machine} onClick={() => machine && setBatch({ stamp, value: runBatch(machine, parseWords(batchText)) })}>شغّل الكل</button>
        {batchNow && (batchNow.length === 0 ? <p className="stt-hint" role="status">اكتب كلمة واحدة على الأقل.</p> : (
          <div className="learning-autodesign-tablewrap" role="region" aria-label="نتائج الكلمات" tabIndex={0}>
            <p className="alab-sr" role="status">شُغّلت {batchNow.length} {batchNow.length === 1 ? "كلمة" : "كلمات"}: تُقبل {batchNow.filter(r => r.verdict === "accept").length}.</p>
            <table className="learning-autodesign-table">
              <thead><tr><th scope="col">الكلمة</th><th scope="col">النتيجة</th>
                {draft.kind === "TM" && <><th scope="col">الشريط عند التوقف</th>{batchNow.some(r => r.answer !== undefined) && <th scope="col">الجواب (بين $)</th>}</>}</tr></thead>
              <tbody>
                {batchNow.map(r => (
                  <tr key={r.word}>
                    <td dir="ltr">{shown(r.word)}</td>
                    <td>{r.tooLong ? "طويلة: 40 رمزًا على الأكثر" : r.bad !== undefined ? "الرمز " + r.bad + " ليس في الأبجدية"
                      : r.verdict === "accept" ? "✓ تُقبل" : r.verdict === "nohalt" ? "لم تتوقف (1000 خطوة)" : "✗ تُرفض"}</td>
                    {draft.kind === "TM" && <>
                      <td dir="ltr" className="alab-notation">{r.tape === undefined ? "—" : r.tape === "" ? BLANK : r.tape}</td>
                      {batchNow.some(x => x.answer !== undefined) && <td dir="ltr" className="alab-notation">{r.answer === undefined ? "—" : r.answer === "" ? "ε" : r.answer}</td>}
                    </>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>
  );
  const sLanguage = showLanguage && (
      <section className="learning-autodesign-section" aria-labelledby={ids + "-l"}>
        <h3 id={ids + "-l"} className="learning-autodesign-heading">{num("l")}لغة آلتي</h3>
        <div className="stt-row">
          <label className="stt-label" htmlFor={ids + "-len"}>كل الكلمات حتى الطول</label>
          <select id={ids + "-len"} className="stt-input alab-short" value={Math.min(lengthWanted, maxLength)} disabled={!machine} onChange={e => setLengthWanted(Number(e.target.value))}>
            {Array.from({ length: maxLength + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <button type="button" className="stt-btn is-primary" disabled={!machine} onClick={() => machine && setListing({ stamp, value: languageUpTo(machine, Math.min(lengthWanted, maxLength)) })}>اعرض الكلمات التي تقبلها</button>
        </div>
        {listingNow && <Listing listing={listingNow} />}
      </section>
  );
  const sAlgos = showExtras && (
        <AutomataLabAlgorithms ids={ids} draft={draft} machine={machine} stamp={stamp} shelf={shelf} setShelf={setShelf} kinds={kinds} num={num}
          load={d => { setDraft(d); setAlphabetText(d.alphabet.join(", ")); setAlphabetError(""); }} />
  );
  const sWords = showExtras && <AutomataWordTools ids={ids} heading={num("w") + "أدوات الكلمات"} />;

  // AUTO-S1 (docs/enterprise-automata-lab-a4.md §27; owner request 2026-12-10) — the STUDIO layout, on a desktop (a fine pointer) in
  // full screen: one tool bar (the machine's kind and alphabet, the example, «آلة جديدة», whether the machine is ready), the drawing
  // at the left — edited by mouse, and (AUTO-S2) a word run step by step on that same drawing — a divider that moves, and at the right a panel chosen on a side rail
  // («البناء»: the states and the transitions; «الفحوص»; «كلمات كثيرة»; «لغة آلتي»; «الخوارزميات»; «أدوات الكلمات»). The same state,
  // sections and rules as the stacked layout below (a teacher's level hides the same things): only their places change.
  // AUTO-I1 — while a picture is read or reviewed it has its own panel on the rail («من صورة»), shown when the picture is chosen: the
  // picture is then BESIDE the sheet, which keeps its whole width; the other panels stay a press away, and the picture stays in its own.
  if (studio) {
    const picturePane = imagePanel(true);
    const tabs: { id: Pane; label: string }[] = [
      { id: "build", label: "البناء" }, { id: "checks", label: "الفحوص" }, { id: "batch", label: "كلمات كثيرة" },
      ...(showLanguage ? [{ id: "language" as const, label: "لغة آلتي" }] : []),
      ...(showExtras ? [{ id: "algos" as const, label: "الخوارزميات" }, { id: "words" as const, label: "أدوات الكلمات" }] : []),
      ...(picturePane ? [{ id: "picture" as const, label: "من صورة" }] : []),
    ];
    const panel: Pane = picturePane && pictureAhead ? "picture" : tabs.some(t => t.id === prefs.panel) ? prefs.panel : "build";
    const choose = (p: Pane) => { setPictureAhead(p === "picture"); if (p !== "picture") setPrefs({ panel: p }); };
    const railKeys = (e: ReactKeyboardEvent<HTMLDivElement>) => {   // the rail's tabs: arrows move between them (a vertical tab list)
      const at = tabs.findIndex(t => t.id === panel);
      const next = e.key === "ArrowDown" ? tabs[(at + 1) % tabs.length] : e.key === "ArrowUp" ? tabs[(at - 1 + tabs.length) % tabs.length] : null;
      if (!next) return;
      e.preventDefault(); choose(next.id);
      (e.currentTarget.querySelector("#" + CSS.escape(ids + "-tab-" + next.id)) as HTMLElement | null)?.focus();
    };
    /** The side panel's share of the width from a pointer's place (the panel starts at the rail: on the right in RTL). */
    const splitAt = (clientX: number) => {
      const box = splitBox.current?.getBoundingClientRect(), side = sideBox.current?.getBoundingClientRect();
      if (!box || !side || box.width <= 0) return;
      const rtl = getComputedStyle(splitBox.current!).direction === "rtl";
      setPrefs({ split: clampLabSplit(((rtl ? side.right - clientX : clientX - side.left) / box.width) * 100) });
    };
    const dragSplit = (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const handle = e.currentTarget;
      try { handle.setPointerCapture(e.pointerId); } catch { /* not supported: the moves still reach the handle */ }
      const move = (m: PointerEvent) => splitAt(m.clientX);
      const end = () => { handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", end); handle.removeEventListener("pointercancel", end); };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", end);
      handle.addEventListener("pointercancel", end);
    };
    const splitKeys = (e: ReactKeyboardEvent<HTMLDivElement>) => {   // arrows move the divider the way they point; Home / End: the limits
      const rtl = splitBox.current ? getComputedStyle(splitBox.current).direction === "rtl" : true;
      const step = e.key === "ArrowLeft" ? (rtl ? 4 : -4) : e.key === "ArrowRight" ? (rtl ? -4 : 4) : 0;
      const next = step ? prefs.split + step : e.key === "Home" ? LAB_SPLIT_MIN : e.key === "End" ? LAB_SPLIT_MAX : null;
      if (next === null) return;
      e.preventDefault();
      setPrefs({ split: clampLabSplit(next) });
    };
    const pane = (id: Pane, body: ReactNode) => (
      <div role="tabpanel" id={ids + "-pane-" + id} aria-labelledby={ids + "-tab-" + id} className="alab-pane-body" hidden={panel !== id} data-testid={"alab-pane-" + id}>{body}</div>
    );
    const issues = checked.issues.length;
    const ready = issues === 0;
    // AUTO-S4 — a machine not begun: its first state only, no arrow
    const fresh = draft.states.length === 1 && !Object.values(draft.cells).some(t => t.length > 0) && draft.pda.length === 0 && draft.tm.length === 0;
    /** «لائم الرسم»: the size at which the whole drawing shows in the sheet (measured now; kept as the chosen size). */
    const fit = () => {
      const sheet = rootBox.current?.querySelector<HTMLElement>(".alab-canvas-box"), svg = sheet?.querySelector<SVGSVGElement>("svg.learning-automaton-svg");
      const view = svg?.viewBox?.baseVal;
      if (!sheet || !view) return;
      setPrefs({ zoom: fitLabZoom({ w: view.width, h: view.height }, { w: sheet.clientWidth - 8, h: sheet.clientHeight - 8 }) });
    };
    const readyText = ready ? "✓ الآلة جاهزة" : issues === 1 ? "ملاحظة واحدة" : issues === 2 ? "ملاحظتان" : issues + " ملاحظات";
    return (
      <div ref={rootBox} className={"alab is-studio" + (play ? " is-running" : "") + (prefs.hint ? "" : " no-hint")} data-testid="tool-automataLab" data-layout="studio" dir="rtl">
        {fileChooser}
        {imageChooser}
        <div className="alab-bar" role="toolbar" aria-label="أدوات المختبر">
          <div className="alab-bar-group">
            {kinds.length > 1 ? (
              <label className="alab-bar-field">
                <span>نوع الآلة</span>
                <select value={draft.kind} onChange={e => chooseKind(e.target.value as AutomatonKind)} data-testid="alab-kind">
                  {kinds.map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </select>
              </label>
            ) : <span className="alab-bar-kind">{KIND_LABEL[kinds[0]]}</span>}
            <label className="alab-bar-field" htmlFor={ids + "-alpha"}><span>الأبجدية Σ</span></label>
            <input id={ids + "-alpha"} className="stt-input alab-short" dir="ltr" value={alphabetText} maxLength={60} autoComplete="off" spellCheck={false}
              onChange={e => setAlphabetText(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); applyAlphabet(); } }}
              aria-invalid={alphabetError ? true : undefined} aria-describedby={alphabetError ? ids + "-alpha-err" : undefined} />
            <button type="button" className="stt-btn" onClick={applyAlphabet}>اعتمد الأبجدية</button>
            {draft.kind === "TM" && (
              <label className="learning-autodesign-toggle">
                <input type="checkbox" checked={draft.leftEnd} onChange={e => edit({ ...draft, leftEnd: e.target.checked })} />
                <span title={"علامة بداية الشريط " + LEFT_END + " قبل الكلمة (كما في المادة)"}>علامة بداية الشريط {LEFT_END}<span className="alab-more"> قبل الكلمة (كما في المادة)</span></span>
              </label>
            )}
          </div>
          <div className="alab-bar-group">
            {/* AUTO-S5: on a narrow studio the bar keeps one row — the tail of a long label leaves the screen, never its name */}
            <button type="button" className="stt-btn" onClick={loadExample} aria-label={"افتح مثالًا: " + LAB_EXAMPLES[draft.kind].title} title={"افتح مثالًا: " + LAB_EXAMPLES[draft.kind].title}>افتح مثالًا<span className="alab-more">: {LAB_EXAMPLES[draft.kind].title}</span></button>
            <button type="button" className="stt-btn" onClick={clearAll}>آلة جديدة</button>
            {fileTools(true)}
            <button type="button" className={"stt-btn alab-ready " + (ready ? "is-ok" : "is-warn")} onClick={() => choose("checks")} title="افتح «الفحوص»" data-testid="alab-ready">
              {ready ? readyText : "الآلة غير جاهزة: " + readyText}
            </button>
          </div>
        </div>
        {notice && <p className="stt-hint alab-notice alab-line" role="status" data-testid="alab-from-activity">{notice}</p>}
        {offerLine(true)}
        {alphabetError && <p id={ids + "-alpha-err"} className="stt-error alab-line" role="alert">{alphabetError}</p>}
        {fileLine(true)}
        <div ref={splitBox} className="alab-split" style={{ "--alab-split": prefs.split + "%" } as CSSProperties}>
          <nav className="alab-rail" aria-label="اللوحات">
            <div role="tablist" aria-orientation="vertical" aria-label="اللوحات" onKeyDown={railKeys}>
              {tabs.map(t => (
                <button key={t.id} type="button" role="tab" id={ids + "-tab-" + t.id} aria-selected={panel === t.id} aria-controls={ids + "-pane-" + t.id} tabIndex={panel === t.id ? 0 : -1}
                  className={"alab-rail-tab" + (panel === t.id ? " is-active" : "")} onClick={() => choose(t.id)} data-testid={"alab-rail-" + t.id}>
                  <span className="alab-rail-icon" aria-hidden="true">{RAIL_ICONS[t.id]}</span>{t.label}
                  {t.id === "checks" && !ready && <span className="alab-rail-dot" aria-hidden="true" />}
                </button>
              ))}
            </div>
          </nav>
          <section ref={sideBox} className="alab-side" aria-label="اللوحة">
            {pane("build", <>{sStates}{sTransitions}</>)}
            {pane("checks", sChecks)}
            {pane("batch", sBatch)}
            {showLanguage && pane("language", sLanguage)}
            {showExtras && pane("algos", sAlgos)}
            {showExtras && pane("words", sWords)}
            {picturePane && pane("picture", picturePane)}
          </section>
          <div className="alab-splitter" role="separator" aria-orientation="vertical" aria-label="الحدّ بين اللوحة والرسم" tabIndex={0}
            aria-valuemin={LAB_SPLIT_MIN} aria-valuemax={LAB_SPLIT_MAX} aria-valuenow={prefs.split} onPointerDown={dragSplit} onKeyDown={splitKeys}
            onDoubleClick={() => setPrefs({ split: DEFAULT_LAB_STUDIO_PREFS.split })} title="اسحب لتغيير عرض اللوحة؛ نقرتان للعرض الأصلي" data-testid="alab-splitter" />
          <section className="alab-stage" aria-label="الرسم والتشغيل">
            <div className="alab-stage-body">
              {machine && scene && (
                <AutomataLabRun ids={ids} machine={machine} play={play} word={runNow?.word ?? ""} onRun={r => setRun(r && { stamp, value: r })}
                  extra={   // «حفظ صورة»: a clean copy of the drawing (no handles), with the run's step when a word is running
                    <div className="lab-drawing alab-save">
                      <SaveDrawing fileName="machine" carry={carry} />
                      <div className="alab-export" aria-hidden="true" inert><Diagram machine={machine} scene={scene} step={play?.step ?? { active: [], used: [] }} ids={ids + "-save"} live={false} /></div>
                    </div>
                  } />
              )}
              <div className="alab-stage-row">
                {canvas ?? <p className="stt-hint">يظهر الرسم هنا حين تصبح الآلة جاهزة (انظر «الفحوص»).</p>}
                {play && <LabRunStack step={play.step} />}
                {canvas && fresh && !play && (   // AUTO-S4: a machine not begun yet — how to begin, on the sheet (presses pass through it)
                  <div className="alab-start" data-testid="alab-start">
                    <p className="alab-start-title">ابدأ آلتك</p>
                    <ol>
                      <li>انقر نقرتين على مكان فارغ من الورقة لإضافة حالة.</li>
                      <li>اسحب إحدى النقاط حول الحالة إلى حالة أخرى لرسم سهم.</li>
                      <li>اكتب كلمة في «جرّب كلمة» وشغّلها خطوة خطوة.</li>
                    </ol>
                    <button type="button" className="stt-btn" onClick={loadExample}>أو افتح مثالًا جاهزًا</button>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
        <div className="alab-statusbar">
          <p className="alab-status" data-testid="alab-status">
            <span>{KIND_LABEL[draft.kind]}</span>
            <span>الحالات: {draft.states.length}</span>
            <span>الأبجدية <bdi dir="ltr">{"Σ = {" + draft.alphabet.join(", ") + "}"}</bdi></span>
            {showChecks && ready && draft.kind === "DFA" && <span>{missing.length === 0 ? "أوتومات كامل" : "أوتومات غير كامل"}</span>}
            <span className={ready ? "alab-status-ok" : "alab-status-warn"}>{ready ? "جاهزة للتشغيل" : "غير جاهزة بعد"}</span>
          </p>
          <div className="alab-view" role="group" aria-label="عرض الرسم">
            <button type="button" className="alab-view-btn" aria-pressed={prefs.hint} onClick={() => setPrefs({ hint: !prefs.hint })} title="إظهار سطر «كيف ترسم» فوق الورقة أو إخفاؤه" data-testid="alab-hint">؟ إرشاد الرسم</button>
            <button type="button" className="alab-view-btn" onClick={fit} disabled={!canvas} title="حجم يُظهر الرسم كله في الورقة" data-testid="alab-fit">لائم الرسم</button>
            <button type="button" className="alab-view-btn is-square" onClick={() => setPrefs({ zoom: clampLabZoom(prefs.zoom - LAB_ZOOM_STEP) })} disabled={prefs.zoom <= LAB_ZOOM_MIN} aria-label="تصغير الرسم">−</button>
            <button type="button" className="alab-view-btn alab-view-size" onClick={() => setPrefs({ zoom: 100 })} title="الحجم الطبيعي (100٪)" aria-label={"حجم الرسم " + prefs.zoom + "٪؛ اضغط للحجم الطبيعي"} data-testid="alab-zoom"><bdi dir="ltr">{prefs.zoom}%</bdi></button>
            <button type="button" className="alab-view-btn is-square" onClick={() => setPrefs({ zoom: clampLabZoom(prefs.zoom + LAB_ZOOM_STEP) })} disabled={prefs.zoom >= LAB_ZOOM_MAX} aria-label="تكبير الرسم">+</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={rootBox} className="alab" data-testid="tool-automataLab" dir="rtl">
      {fileChooser}
      {imageChooser}
      <section className="learning-autodesign-section" aria-labelledby={ids + "-m"}>
        <h3 id={ids + "-m"} className="learning-autodesign-heading">{num("m")}الآلة</h3>
        {notice && <p className="stt-hint alab-notice" role="status" data-testid="alab-from-activity">{notice}</p>}
        {offerLine(false)}
        {kinds.length > 1 ? (
          <fieldset className="alab-kinds">
            <legend className="stt-label">نوع الآلة</legend>
            {kinds.map(k => (
              <label key={k} className="learning-autodesign-toggle">
                <input type="radio" name={ids + "-kind"} checked={draft.kind === k} onChange={() => chooseKind(k)} />
                <span>{KIND_LABEL[k]}</span>
              </label>
            ))}
          </fieldset>
        ) : <p className="stt-hint">{KIND_LABEL[kinds[0]]}</p>}
        <div className="stt-row">
          <label className="stt-label" htmlFor={ids + "-alpha"}>الأبجدية Σ</label>
          <input id={ids + "-alpha"} className="stt-input alab-short" dir="ltr" value={alphabetText} maxLength={60} autoComplete="off" spellCheck={false}
            onChange={e => setAlphabetText(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); applyAlphabet(); } }}
            aria-invalid={alphabetError ? true : undefined} aria-describedby={alphabetError ? ids + "-alpha-err" : undefined} />
          <button type="button" className="stt-btn" onClick={applyAlphabet}>اعتمد الأبجدية</button>
        </div>
        {alphabetError && <p id={ids + "-alpha-err"} className="stt-error" role="alert">{alphabetError}</p>}
        {draft.kind === "TM" && (
          <label className="learning-autodesign-toggle">
            <input type="checkbox" checked={draft.leftEnd} onChange={e => edit({ ...draft, leftEnd: e.target.checked })} />
            <span>علامة بداية الشريط {LEFT_END} قبل الكلمة (كما في المادة)</span>
          </label>
        )}
        <div className="stt-row">
          <button type="button" className="stt-btn" onClick={loadExample}>افتح مثالًا: {LAB_EXAMPLES[draft.kind].title}</button>
          <button type="button" className="stt-btn" onClick={clearAll}>آلة جديدة</button>
        </div>
        {fileTools(false)}
        {fileLine(false)}
        {imagePanel(false)}
      </section>
      {sStates}
      {sTransitions}
      {sChecks}
      {sRun}
      {sBatch}
      {sLanguage}
      {sAlgos}
      {sWords}
    </div>
  );
}

function Listing({ listing }: { listing: LanguageListing }) {
  return (
    <div role="status">
      <p className="stt-hint">
        تقبل الآلة {listing.acceptedCount} {listing.acceptedCount === 1 ? "كلمة" : "كلمات"} من {listing.tried} حتى الطول {listing.maxLength}
        {listing.acceptedCount > listing.accepted.length ? " (تظهر أول " + listing.accepted.length + ")" : ""}، من الأقصر إلى الأطول.
      </p>
      {listing.accepted.length > 0
        ? <p className="alab-words" dir="ltr">{listing.accepted.map(w => <span key={w} className="learning-autodesign-word">{shown(w)}</span>)}</p>
        : <p className="stt-hint">لا كلمة مقبولة حتى هذا الطول.</p>}
      {listing.nohalt.length > 0 && (
        <p className="stt-hint">لم تتوقف الآلة (1000 خطوة) على: <span dir="ltr">{listing.nohalt.slice(0, 12).map(shown).join("، ")}{listing.nohalt.length > 12 ? " …" : ""}</span></p>
      )}
    </div>
  );
}

function FaTable({ draft, ids, setCell, toggleCell }: { draft: LabDraft; ids: string; setCell: (q: string, s: string, to: string) => void; toggleCell: (q: string, s: string, to: string) => void }) {
  // a deterministic draft shows the ε column only while it still has ε arrows (left from a non-deterministic one), so they can be cleared
  const epsLeft = draft.states.some(q => (draft.cells[cellKey(q, EPS)] ?? []).some(t => draft.states.includes(t)));
  const symbols = draft.kind === "NFA" || epsLeft ? [...draft.alphabet, EPS] : draft.alphabet;
  return (
    <>
      <p className="stt-hint">{draft.kind === "DFA" ? "اختر لكل حالة ولكل رمز الحالة التي ننتقل إليها («—»: لا سهم)." : "اختر لكل حالة ولكل رمز كل الحالات التي يمكن الانتقال إليها، وعمود ε للانتقال الفارغ."}</p>
      <div className="learning-autodesign-tablewrap" tabIndex={0} role="region" aria-label="جدول الانتقالات" id={ids + "-fa"}>
        <table className="learning-autodesign-table">
          <thead><tr><th scope="col">الحالة</th>{symbols.map(s => <th key={s} scope="col" dir="ltr">{s}</th>)}</tr></thead>
          <tbody>
            {draft.states.map(q => (
              <tr key={q}>
                <th scope="row" dir="ltr">{q}</th>
                {symbols.map(s => {
                  const now = (draft.cells[cellKey(q, s)] ?? []).filter(t => draft.states.includes(t));
                  const label = "من " + q + " بالرمز " + s;
                  return (
                    <td key={s}>
                      {draft.kind === "DFA" && now.length <= 1 && s !== EPS
                        ? (
                          <select className="learning-autodesign-select" value={now[0] ?? ""} onChange={e => setCell(q, s, e.target.value)} aria-label={label + " إلى"} dir="ltr">
                            <option value="">—</option>
                            {draft.states.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                        )
                        : (
                          <div className="learning-autodesign-targets" role="group" aria-label={label + " إلى"}>
                            {draft.states.map(t => (
                              <button key={t} type="button" dir="ltr" className={"learning-autodesign-target" + (now.includes(t) ? " is-on" : "")} aria-pressed={now.includes(t)} onClick={() => toggleCell(q, s, t)}>{t}</button>
                            ))}
                          </div>
                        )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}


