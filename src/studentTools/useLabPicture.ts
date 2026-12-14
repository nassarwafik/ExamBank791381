import { useEffect, useRef, useState } from "react";
import type { AutomatonKind, LabDraft } from "./automataLab";
import { prepareLabPicture, readImageReply, readSummary, type LabReview } from "./automataLabImage";
import type { LabImageReader } from "./labImageContext";

/**
 * AUTO-I1 (docs/enterprise-automata-image-i1.md) — «آلة من صورة»: the state of the ONE picture a teacher chose, held by the LAB (so it
 * survives the lab's change of layout); AutomataLabImage.tsx only shows it. Choosing a picture prepares its copy and sends NOTHING;
 * `read` (the teacher's press) sends the copy once; `close` abandons a request that is out and releases the copy.
 */
export type LabPicturePhase =
  | { at: "preparing" }
  | { at: "confirm" | "reading"; picture: Blob }
  /** AUTO-I2 — `review`: what to look at first, as it was read; `placed`: the states are where the picture has them. */
  | { at: "review"; kind: AutomatonKind; summary: string; notes: string[]; review: LabReview; placed: boolean; states: number }
  | { at: "failed"; message: string; again?: Blob };   // `again`: the picture, when sending it again may help
/** `seq`: each chosen picture once. `url`: the copy, for the screen. */
export type LabPictureState = { seq: number; phase: LabPicturePhase; url: string };

const NETWORK = "تعذّر الاتصال بالخادم. تحقّق من الشبكة ثم أعد المحاولة.";

/** The lab's picture: none until one is chosen. `onDraft` gets the machine read (already checked), as the lab is when it arrives. */
export function useLabPicture(reader: LabImageReader | null, kinds: readonly AutomatonKind[], onDraft: (draft: LabDraft) => void) {
  const [state, setState] = useState<LabPictureState | null>(null);
  const seq = useRef(0);
  const held = useRef<{ url: string; asked: AbortController | null }>({ url: "", asked: null });
  const hand = useRef(onDraft);
  useEffect(() => { hand.current = onDraft; });
  /** Lets go of the picture: its request (if one is out) is abandoned, its copy released. */
  const release = () => {
    held.current.asked?.abort();
    if (held.current.url) URL.revokeObjectURL(held.current.url);
    held.current = { url: "", asked: null };
  };
  useEffect(() => release, []);   // the lab closes: nothing of the picture stays

  const choose = async (file: File) => {
    release();
    const mine = ++seq.current;
    setState({ seq: mine, phase: { at: "preparing" }, url: "" });
    const p = await prepareLabPicture(file);
    if (seq.current !== mine) return;
    if (!p.ok) { setState({ seq: mine, phase: { at: "failed", message: p.message }, url: "" }); return; }
    const url = URL.createObjectURL(p.picture);
    held.current.url = url;
    setState({ seq: mine, phase: { at: "confirm", picture: p.picture }, url });
  };
  const read = async (picture: Blob) => {
    if (!reader || held.current.asked) return;   // one request a press
    const mine = seq.current, asked = new AbortController(), url = held.current.url;
    held.current.asked = asked;
    const show = (phase: LabPicturePhase) => { if (seq.current === mine && !asked.signal.aborted) setState({ seq: mine, phase, url }); };
    show({ at: "reading", picture });
    try {
      const result = readImageReply(await reader(picture, asked.signal), kinds);
      if (seq.current !== mine || asked.signal.aborted) return;
      if (!result.ok) { show({ at: "failed", message: result.message, again: result.again ? picture : undefined }); return; }
      hand.current(result.draft);
      show({ at: "review", kind: result.draft.kind, summary: readSummary(result.draft), notes: result.notes, review: result.review, placed: result.placed, states: result.draft.states.length });
    } catch {
      show({ at: "failed", message: NETWORK, again: picture });
    } finally { if (held.current.asked === asked) held.current.asked = null; }
  };
  const close = () => { release(); seq.current++; setState(null); };
  return { state, choose, read, close };
}
