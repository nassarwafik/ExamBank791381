// AUTO-I1 (docs/enterprise-automata-image-i1.md) — «آلة من صورة»: the lab's side of a machine read from a picture. No React.
//   • the picture the teacher chose is COPIED before it is sent: decoded by the browser, its longer side reduced, drawn on white and
//     encoded again as JPEG — so what leaves the device is the drawing's pixels only (no file name, no camera or place data), small;
//   • the server's answer is UNTRUSTED: the machine in it goes through the lab's own file reader (the course's strict reader, then the
//     lab's check — automataLabFile.ts), exactly as a file the teacher opens; the notes are plain text, a few short lines.
// The result is a DRAFT the teacher reviews beside the picture: nothing here saves, sends or grades anything.
// AUTO-I2 (docs/enterprise-automata-image-i2.md) — the reply may also carry the states' places (`layout`: read with the machine as a
// file's are; places the lab refuses are left out, never the machine with them) and what to look at first (`review`: names only, each
// checked against the draft — a state or an arrow that is not in it is not shown).
import type { AutomatonKind, LabDraft } from "./automataLab";
import { readLabFile } from "./automataLabFile";
import type { LabImageReply } from "./labImageContext";

/** The largest file chosen (a phone's photo); what is sent is the reduced copy. */
export const LAB_PICTURE_FILE_MAX = 15 * 1024 * 1024;
/** The longer side of the copy that is sent. */
export const LAB_PICTURE_SIDE = 1600;
/** The server's own limit for the copy (api/src/lib/automaton-image.js). */
export const LAB_PICTURE_SENT_MAX = 3 * 1024 * 1024;
const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const LAB_PICTURE_ACCEPT = PICTURE_TYPES.join(",");
const NOTES_MAX = 8, NOTE_CHARS = 200, MESSAGE_CHARS = 300;

export type LabPicture = { ok: true; picture: Blob; width: number; height: number } | { ok: false; message: string };

/** The size of the copy: the picture's own when it is small enough, else its longer side reduced to LAB_PICTURE_SIDE. */
export function pictureSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, LAB_PICTURE_SIDE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

type Decoded = { width: number; height: number; close?: () => void };
export type PictureTools = {
  decode: (file: Blob) => Promise<Decoded & CanvasImageSource>;
  canvas: (width: number, height: number) => HTMLCanvasElement;
};
const browserTools: PictureTools = {
  decode: file => createImageBitmap(file),
  canvas: (width, height) => { const c = document.createElement("canvas"); c.width = width; c.height = height; return c; },
};

/** The copy of a chosen picture that is sent — or why this file is not read. */
export async function prepareLabPicture(file: Blob, tools: PictureTools = browserTools): Promise<LabPicture> {
  const no = (message: string): LabPicture => ({ ok: false, message });
  if (!PICTURE_TYPES.includes(file.type)) return no("اختر صورة PNG أو JPEG.");
  if (file.size > LAB_PICTURE_FILE_MAX) return no("الصورة أكبر من 15 ميغابايت. اختر صورة أصغر.");
  let decoded: Decoded & CanvasImageSource;
  try { decoded = await tools.decode(file); } catch { return no("تعذّر فتح هذه الصورة على هذا الجهاز."); }
  try {
    if (!(decoded.width >= 64 && decoded.height >= 64)) return no("الصورة صغيرة جدًّا: لا يُقرأ منها رسم.");
    const { width, height } = pictureSize(decoded.width, decoded.height);
    const canvas = tools.canvas(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return no("تعذّر تجهيز الصورة على هذا الجهاز.");
    ctx.fillStyle = "#ffffff";                       // a transparent drawing is read on white, as it is seen
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(decoded, 0, 0, width, height);
    const picture = await new Promise<Blob | null>(done => canvas.toBlob(done, "image/jpeg", 0.92));
    if (!picture || picture.size === 0) return no("تعذّر تجهيز الصورة على هذا الجهاز.");
    if (picture.size > LAB_PICTURE_SENT_MAX) return no("الصورة أكبر من أن تُقرأ. قصّها حول الرسم وحده.");
    return { ok: true, picture, width, height };
  } catch { return no("تعذّر تجهيز الصورة على هذا الجهاز."); } finally { decoded.close?.(); }
}

/** `again`: the same picture may be sent again (the service failed) — never after a refusal, which another press would not change. */
export type LabImageResult = { ok: true; draft: LabDraft; notes: string[]; review: LabReview; placed: boolean } | { ok: false; message: string; again: boolean };
/** AUTO-I2 — what to look at first in a draft read from a picture: states by name, arrows by their two states. */
export type LabReview = { states: string[]; arrows: [string, string][] };
const REVIEW_STATES_MAX = 24, REVIEW_ARROWS_MAX = 60;

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const line = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const BY_STATUS: Record<number, string> = {
  401: "انتهت جلستك. سجّل الدخول من جديد ثم أعد المحاولة.",
  403: "قراءة الآلة من صورة غير مفعّلة لحسابك. يفعّلها مالك المنصة من صلاحياتك.",
  429: "بلغت حدّ قراءة الصور لهذه الساعة. أعد المحاولة لاحقًا.",
};
const FAILED = "تعذّرت قراءة الصورة. أعد المحاولة.";

/** The draft of a reply — or what to tell the teacher. `kinds`: the kinds this lab allows. */
export function readImageReply(reply: LabImageReply, kinds: readonly AutomatonKind[]): LabImageResult {
  const body = isPlain(reply.body) ? reply.body : {};
  if (reply.status !== 200) return { ok: false, message: BY_STATUS[reply.status] ?? (line(body.error, MESSAGE_CHARS) || FAILED), again: reply.status >= 500 };
  if (body.ok !== true) return { ok: false, message: line(body.message, MESSAGE_CHARS) || "لم تُقرأ آلة من هذه الصورة.", again: false };
  if (!isPlain(body.automaton)) return { ok: false, message: FAILED, again: false };
  // the machine is read as a file is: the course's strict reader, then the lab's own check — never taken as it came.
  // AUTO-I2: with the states' places when the reply has them and the lab accepts them; places it refuses never cost the machine
  const withPlaces = isPlain(body.layout) ? readLabFile(JSON.stringify({ automaton: body.automaton, layout: body.layout }), kinds) : null;
  const read = withPlaces?.ok ? withPlaces : readLabFile(JSON.stringify(body.automaton), kinds);
  if (!read.ok) return { ok: false, message: "ما قُرئ من الصورة ليس آلة يفتحها هذا المختبر: " + read.message, again: false };
  const notes = (Array.isArray(body.notes) ? body.notes : []).map(n => line(n, NOTE_CHARS)).filter(Boolean).slice(0, NOTES_MAX);
  return { ok: true, draft: read.draft, notes, review: reviewOf(body.review, read.draft), placed: !!read.draft.layout };
}

/** Whether the draft has an arrow from one state to another (any kind of machine). */
function hasArrow(d: LabDraft, from: string, to: string): boolean {
  if (d.kind === "PDA") return d.pda.some(r => r.from === from && r.to === to);
  if (d.kind === "TM") return d.tm.some(r => r.from === from && r.to === to);
  return Object.entries(d.cells).some(([key, targets]) => key.startsWith(from + "|") && targets.includes(to));
}
/**
 * AUTO-I2 — what to look at first, of a reply's `review` (UNTRUSTED) or of an earlier one, for THIS draft: only states that are in it
 * and arrows it has, each once, a bounded number. Anything else is left out — a mark never names what the teacher cannot find.
 */
export function reviewOf(raw: unknown, d: LabDraft): LabReview {
  const body = isPlain(raw) ? raw : {};
  const states: string[] = [], arrows: [string, string][] = [];
  for (const q of Array.isArray(body.states) ? body.states : []) {
    if (states.length >= REVIEW_STATES_MAX) break;
    if (typeof q === "string" && d.states.includes(q) && !states.includes(q)) states.push(q);
  }
  for (const pair of Array.isArray(body.arrows) ? body.arrows : []) {
    if (arrows.length >= REVIEW_ARROWS_MAX) break;
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== "string" || typeof pair[1] !== "string") continue;
    const [from, to] = pair as [string, string];
    if (d.states.includes(from) && d.states.includes(to) && hasArrow(d, from, to) && !arrows.some(a => a[0] === from && a[1] === to)) arrows.push([from, to]);
  }
  return { states, arrows };
}

/** «3 حالات و6 انتقالات» of a draft read from a picture. */
export function readSummary(d: LabDraft): string {
  const arrows = d.kind === "PDA" ? d.pda.length : d.kind === "TM" ? d.tm.length : Object.values(d.cells).reduce((n, to) => n + to.length, 0);
  const count = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : n <= 10 ? n.toLocaleString("ar-EG") + " " + few : n.toLocaleString("ar-EG") + " " + many);
  return count(d.states.length, "حالة واحدة", "حالتان", "حالات", "حالة") + " و" + (arrows === 0 ? "لا انتقال" : count(arrows, "انتقال واحد", "انتقالان", "انتقالات", "انتقالًا"));
}
