import { createContext } from "react";

/**
 * AUTO-I1 (docs/enterprise-automata-image-i1.md; owner decision 2026-12-11: «رفع أوتومات من صورة فقط للمعلم متاح») — «آلة من صورة»: who
 * may ask. The TEACHER's book reader provides a reader of pictures (its session's headers) when the teacher's access shows the paid
 * capability; the automata lab under it offers «آلة من صورة…» only then. A student's reader and an exam page never provide one, so their
 * lab never shows it. PRESENTATION ONLY: the server asks the session and the capability for every picture (api: automaton-image.js).
 */
/** What the server answered for one picture: its status and its JSON (UNTRUSTED until automataLabImage.ts reads it). */
export type LabImageReply = { status: number; body: unknown };
export type LabImageReader = (picture: Blob, signal?: AbortSignal) => Promise<LabImageReply>;

export const LabImageContext = createContext<LabImageReader | null>(null);

/** The capability the owner grants by name (api/src/lib/access/capabilities.js). */
export const LAB_IMAGE_CAPABILITY = "learning.automatonImage.use";

/** The teacher's reader: one request a picture, the picture itself as the body. Rejects only when the network does. */
export function teacherLabImageReader(headers: Record<string, string>): LabImageReader {
  return async (picture, signal) => {
    const response = await fetch("/api/automaton-image", { method: "POST", headers: { ...headers, "Content-Type": picture.type || "application/octet-stream" }, body: picture, cache: "no-store", signal });
    let body: unknown = null;
    try { body = await response.json(); } catch { body = null; }
    return { status: response.status, body };
  };
}
