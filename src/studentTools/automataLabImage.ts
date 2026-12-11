// AUTO-I1 (docs/enterprise-automata-image-i1.md) — «آلة من صورة»: the lab's side of a machine read from a picture. No React.
//   • the picture the teacher chose is COPIED before it is sent: decoded by the browser, its longer side reduced, drawn on white and
//     encoded again as JPEG — so what leaves the device is the drawing's pixels only (no file name, no camera or place data), small;
//   • the server's answer is UNTRUSTED: the machine in it goes through the lab's own file reader (the course's strict reader, then the
//     lab's check — automataLabFile.ts), exactly as a file the teacher opens; the notes are plain text, a few short lines.
// The result is a DRAFT the teacher reviews beside the picture: nothing here saves, sends or grades anything.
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
export type LabImageResult = { ok: true; draft: LabDraft; notes: string[] } | { ok: false; message: string; again: boolean };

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
  // the machine is read as a file is: the course's strict reader, then the lab's own check — never taken as it came
  const read = readLabFile(JSON.stringify(body.automaton), kinds);
  if (!read.ok) return { ok: false, message: "ما قُرئ من الصورة ليس آلة يفتحها هذا المختبر: " + read.message, again: false };
  const notes = (Array.isArray(body.notes) ? body.notes : []).map(n => line(n, NOTE_CHARS)).filter(Boolean).slice(0, NOTES_MAX);
  return { ok: true, draft: read.draft, notes };
}

/** «3 حالات و6 انتقالات» of a draft read from a picture (finite automata only). */
export function readSummary(d: LabDraft): string {
  const arrows = Object.values(d.cells).reduce((n, to) => n + to.length, 0);
  const count = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : n <= 10 ? n.toLocaleString("ar-EG") + " " + few : n.toLocaleString("ar-EG") + " " + many);
  return count(d.states.length, "حالة واحدة", "حالتان", "حالات", "حالة") + " و" + (arrows === 0 ? "لا انتقال" : count(arrows, "انتقال واحد", "انتقالان", "انتقالات", "انتقالًا"));
}
