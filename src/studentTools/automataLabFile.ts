// AUTO-J1 (docs/enterprise-automata-lab-a4.md §34) — «مختبر الآلات»: the learner's machine as a FILE, on this device only. Pure: no
// React, no DOM, no network, no storage.
//
//   • a JSON file: the machine in the course's own automaton format (the one `readAutomatonConfig` reads and every simulator of the
//     book uses), with the places the learner gave the states and the bends of the arrows — the drawing's, never the machine's;
//   • a PNG picture saved by the lab carries that same JSON inside it (one iTXt chunk), so the picture itself can be opened again.
//
// A file is UNTRUSTED text. It becomes a machine only through the course's strict reader, then through the lab's own check of the
// draft it gives (`checkDraft`): a file the lab could not have written, or could not edit without losing something, is refused with
// the reason — never repaired, never guessed. Nothing in a file is evaluated.

import { readAutomatonConfig, type Machine } from "../learning/activities/automaton";
import { BEND_MAX, GRID_MAX, KIND_LABEL, checkDraft, draftFromMachine, type AutomatonKind, type LabDraft } from "./automataLab";
import type { BookMachine } from "./automataLabHandoff";

export const LAB_FILE_FORMAT = "exambank-automaton";
export const LAB_FILE_VERSION = 1;
/** The largest file read (a machine of the course's limits is a few kilobytes; a picture of it well under this). */
export const LAB_FILE_MAX_BYTES = 4 * 1024 * 1024;
/** The largest machine text read, in a JSON file or inside a picture. */
export const LAB_TEXT_MAX_CHARS = 256 * 1024;
export const LAB_FILE_NAME = "machine";

export type LabFile = {
  format: typeof LAB_FILE_FORMAT; version: typeof LAB_FILE_VERSION;
  automaton: Record<string, unknown>;
  layout?: Record<string, [number, number]>;
  bends?: Record<string, number>;
};
export type LabFileResult = { ok: true; draft: LabDraft } | { ok: false; message: string };

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/** A state name that is also a name every object has («constructor», «__proto__» …) is never read as a key of a table. */
const safeName = (s: string) => !(s in Object.prototype);

// ────────────────────────────────────────────────────────────────────────────
// Saving
// ────────────────────────────────────────────────────────────────────────────

/** The draft as a file: the machine it describes (never a draft that is not a machine yet) with the drawing's places and bends. */
export function labFileOf(d: LabDraft): { ok: true; file: LabFile; text: string } | { ok: false; message: string } {
  const c = checkDraft(d);
  if (!c.raw) return { ok: false, message: "تُحفظ الآلة حين تصبح جاهزة. " + (c.issues[0]?.text ?? "راجع «الفحوص».") };
  const has = (q: string) => d.states.includes(q);
  const layout: Record<string, [number, number]> = {};
  for (const [q, cell] of Object.entries(d.layout ?? {})) if (has(q)) layout[q] = [cell[0], cell[1]];
  const bends: Record<string, number> = {};
  for (const [k, v] of Object.entries(d.bends ?? {})) if (k.split(" ").every(has) && Number.isFinite(v)) bends[k] = v;
  const file: LabFile = {
    format: LAB_FILE_FORMAT, version: LAB_FILE_VERSION, automaton: c.raw,
    ...(Object.keys(layout).length ? { layout } : {}),
    ...(Object.keys(bends).length ? { bends } : {}),
  };
  return { ok: true, file, text: JSON.stringify(file, null, 2) + "\n" };
}

// ────────────────────────────────────────────────────────────────────────────
// Opening
// ────────────────────────────────────────────────────────────────────────────

/** What a machine IS, whatever order its file lists things in: its kind, states, alphabet, start, accepting states, the words beside
 *  its states, its marks and its transitions. (The stack and tape alphabets follow from the transitions.) */
function essence(m: Machine): string {
  const marks = m.kind === "PDA" ? [m.bottom] : m.kind === "TM" ? [m.blank, m.leftEnd ?? null] : [];
  const labels = Object.entries(m.stateLabels).filter(([, l]) => l).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return JSON.stringify([m.kind, m.states, m.alphabet, m.start, [...m.accept].sort(), labels, marks, m.transitions.map(t => JSON.stringify(t)).sort()]);
}
const sameMachine = (a: Machine, b: Machine): boolean => essence(a) === essence(b);

/**
 * The lab's draft of a machine the course's reader read — only when the lab can edit it WITHOUT LOSS: the draft, checked by the lab,
 * is that same machine again. Otherwise why not (never a draft that is a little different). Used for a file (below) and for a book
 * simulator's machine (AUTO-B1).
 */
export function editableDraft(machine: Machine): { ok: true; draft: LabDraft } | { ok: false; message: string } {
  if (!machine.states.every(safeName)) return { ok: false, message: "اسم حالة لا يقبله المختبر." };
  const draft = draftFromMachine(machine);
  const again = checkDraft(draft);
  if (!again.machine) return { ok: false, message: "آلة لا يحرّرها المختبر: " + (again.issues[0]?.text ?? "راجع الانتقالات.") };
  if (sameMachine(again.machine, machine) === false) return { ok: false, message: "آلة لا يحرّرها المختبر كما هي." };
  return { ok: true, draft };
}
/** A place of the drawing's grid the lab accepts. */
const soundCell = (cell: unknown): cell is [number, number] =>
  Array.isArray(cell) && cell.length === 2 && cell.every(n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= GRID_MAX);

/**
 * AUTO-B1 (§35) — the lab's draft of a machine of the BOOK (a simulator's): the same machine (or null when the lab cannot edit it as it
 * is), with the places the simulator's drawing gives the states — when it gives every one of them soundly; else the lab's own layout.
 */
export function bookDraft(book: BookMachine): LabDraft | null {
  const made = editableDraft(book.machine);
  if (!made.ok) return null;
  const { layout } = book, { states } = book.machine;
  if (layout && states.every(q => Object.prototype.hasOwnProperty.call(layout, q) && soundCell(layout[q]))) made.draft.layout = Object.fromEntries(states.map(q => [q, [layout[q][0], layout[q][1]] as [number, number]]));
  return made.draft;
}
/** A simulator's example words as the text of «كلمات كثيرة» (one a line; ε for the empty word). */
export const bookWordsText = (words: readonly string[] | undefined): string => (words ?? []).slice(0, 40).map(w => (w === "" ? "ε" : w)).join("\n");

const NOT_A_MACHINE = "الملف ليس آلة يقرؤها المختبر. يُفتح هنا ملف حُفظ من «مختبر الآلات»، أو آلة بصيغة المادة.";

/**
 * The machine of a file's text, as a draft of this lab — or why it is not opened. `kinds`: the kinds this lab allows.
 * Read: a file the lab saved ({ format, version, automaton, layout?, bends? }), the course's block ({ automaton, layout? }), or the
 * automaton alone ({ kind, states, … }).
 */
export function readLabFile(text: string, kinds: readonly AutomatonKind[]): LabFileResult {
  const no = (message: string): LabFileResult => ({ ok: false, message });
  if (typeof text !== "string" || text.length > LAB_TEXT_MAX_CHARS) return no("الملف أكبر من أن يكون آلة من المختبر.");
  let parsed: unknown;
  try { parsed = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text); } catch { return no("الملف ليس JSON سليمًا."); }
  if (!isPlain(parsed)) return no(NOT_A_MACHINE);

  let automaton: unknown, layoutRaw: unknown, bendsRaw: unknown;
  if ("format" in parsed) {
    if (parsed.format !== LAB_FILE_FORMAT) return no(NOT_A_MACHINE);
    if (parsed.version !== LAB_FILE_VERSION) return no("هذا الملف من إصدار لا يقرؤه هذا المختبر (الإصدار " + String(parsed.version) + ").");
    if (Object.keys(parsed).some(k => !["format", "version", "automaton", "layout", "bends"].includes(k))) return no(NOT_A_MACHINE);
    ({ automaton, layout: layoutRaw, bends: bendsRaw } = parsed);
  } else if (isPlain(parsed.automaton)) {
    ({ automaton, layout: layoutRaw } = parsed);
  } else if ("kind" in parsed && "states" in parsed) {
    automaton = parsed;
  } else return no(NOT_A_MACHINE);
  if (!isPlain(automaton)) return no(NOT_A_MACHINE);

  const read = readAutomatonConfig({ automaton });
  if (!read) return no("في الملف آلة لا تقبلها المادة: راجع الحالات والأبجدية والانتقالات.");
  const machine = read.machine;
  if (!kinds.includes(machine.kind)) return no("في الملف «" + KIND_LABEL[machine.kind] + "»، وهذا المختبر لا يفتح هذا النوع.");

  // The lab must be able to edit it without losing anything: the draft of the machine is the same machine again.
  const editable = editableDraft(machine);
  if (!editable.ok) return no("في الملف " + editable.message);
  const draft = editable.draft;

  // The drawing's own: a place or a bend that is not sound is refused with the file (it could only come from a file made by hand).
  const has = (q: string) => machine.states.includes(q);
  if (layoutRaw !== undefined) {
    if (!isPlain(layoutRaw)) return no("أماكن الحالات في الملف غير سليمة.");
    const layout: Record<string, [number, number]> = {};
    for (const [q, cell] of Object.entries(layoutRaw)) {
      if (!has(q) || !soundCell(cell)) return no("أماكن الحالات في الملف غير سليمة.");
      layout[q] = [cell[0], cell[1]];
    }
    if (Object.keys(layout).length) draft.layout = layout;
  }
  if (bendsRaw !== undefined) {
    if (!isPlain(bendsRaw)) return no("انحناءات الأسهم في الملف غير سليمة.");
    const bends: Record<string, number> = {};
    for (const [k, v] of Object.entries(bendsRaw)) {
      const ends = k.split(" ");
      if (ends.length !== 2 || !ends.every(has) || typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > BEND_MAX) return no("انحناءات الأسهم في الملف غير سليمة.");
      bends[k] = v;
    }
    if (Object.keys(bends).length) draft.bends = bends;
  }
  return { ok: true, draft };
}

// ────────────────────────────────────────────────────────────────────────────
// The machine inside a PNG picture (one iTXt chunk; nothing else of the picture is touched)
// ────────────────────────────────────────────────────────────────────────────

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
/** The CRC-32 a PNG chunk carries (over its type and its data). */
export function crc32(bytes: Uint8Array, from = 0, to = bytes.length): number {
  let c = 0xffffffff;
  for (let i = from; i < to; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const isPng = (b: Uint8Array) => b.length >= 8 && PNG_SIGNATURE.every((v, i) => b[i] === v);
const u32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const typeAt = (b: Uint8Array, at: number) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);

/** The chunks of a PNG ({ type, start of the chunk, start of its data, length of its data }), or null when the bytes are not a sound PNG. */
function chunksOf(b: Uint8Array): { type: string; at: number; data: number; length: number }[] | null {
  if (!isPng(b)) return null;
  const out: { type: string; at: number; data: number; length: number }[] = [];
  let at = 8;
  while (at + 12 <= b.length) {
    const length = u32(b, at);
    if (length > b.length - at - 12) return null;
    const type = typeAt(b, at + 4);
    out.push({ type, at, data: at + 8, length });
    at += 12 + length;
    if (type === "IEND") return out;
  }
  return null;   // no end chunk
}

/** The picture with `text` in one iTXt chunk named after the lab's format, placed before the picture's end. Null when it is not a PNG. */
export function pngWithLabText(png: Uint8Array, text: string): Uint8Array | null {
  const chunks = chunksOf(png);
  const end = chunks?.find(c => c.type === "IEND");
  if (!chunks || !end) return null;
  const enc = new TextEncoder();
  const keyword = enc.encode(LAB_FILE_FORMAT), body = enc.encode(text);
  // iTXt: keyword, 0, compression flag 0, compression method 0, language tag (empty), 0, translated keyword (empty), 0, the text (UTF-8)
  const data = new Uint8Array(keyword.length + 5 + body.length);
  data.set(keyword, 0);
  data.set(body, keyword.length + 5);
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set([105, 84, 88, 116], 4);   // "iTXt"
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk, 4, 8 + data.length));
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, end.at), 0);
  out.set(chunk, end.at);
  out.set(png.subarray(end.at), end.at + chunk.length);
  return out;
}

/** The lab's text inside a PNG it saved: the text, "" when the picture carries none, null when the bytes are not a sound PNG (or the
 *  lab's chunk is damaged). */
export function labTextOfPng(png: Uint8Array): string | null {
  const chunks = chunksOf(png);
  if (!chunks) return null;
  const keyword = new TextEncoder().encode(LAB_FILE_FORMAT);
  for (const c of chunks) {
    if (c.type !== "iTXt" || c.length < keyword.length + 5) continue;
    if (!keyword.every((v, i) => png[c.data + i] === v) || png[c.data + keyword.length] !== 0) continue;
    const head = c.data + keyword.length;
    if (png[head + 1] !== 0 || png[head + 3] !== 0 || png[head + 4] !== 0) return null;   // compressed, or a language / translated keyword: not the lab's
    if (u32(png, c.data + c.length) !== crc32(png, c.at + 4, c.data + c.length)) return null;
    if (c.length - keyword.length - 5 > LAB_TEXT_MAX_CHARS * 4) return null;
    try { return new TextDecoder("utf-8", { fatal: true }).decode(png.subarray(head + 5, c.data + c.length)); } catch { return null; }
  }
  return "";
}

/** A file the learner chose, as a draft: a JSON file, or a PNG picture saved by the lab. */
export function readLabBytes(bytes: Uint8Array, kinds: readonly AutomatonKind[]): LabFileResult {
  if (bytes.length > LAB_FILE_MAX_BYTES) return { ok: false, message: "الملف أكبر من أن يكون آلة من المختبر." };
  if (isPng(bytes)) {
    const text = labTextOfPng(bytes);
    if (text === null) return { ok: false, message: "الصورة تالفة، فلا تُقرأ الآلة منها." };
    if (text === "") return { ok: false, message: "هذه الصورة لا تحمل آلة. تُفتح هنا الصورة كما حفظها «مختبر الآلات» (لقطة الشاشة، أو صورة مرّت بتطبيق مراسلة، لا تحملها)." };
    return readLabFile(text, kinds);
  }
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return { ok: false, message: "الملف ليس JSON سليمًا." }; }
  return readLabFile(text, kinds);
}
