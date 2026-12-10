import { useLayoutEffect, type RefObject } from "react";
import type { Tween } from "./dsTransitions";

// CE4a (docs/enterprise-csharp-editor-review-ce.md §4.3) — PLAYS the tweens of one move of the player: each part keyed
// `data-tween="…"` inside `root` starts where it was one step before and slides to where it is now, with the Web Animations API, on
// `transform` only (no layout work). The part is ALREADY drawn at its new place; the animation is an offset that runs back to zero
// and keeps nothing (no fill), so when it ends — or is cancelled by the next move — the drawing is exactly the still drawing.
// Nothing happens without Element.animate (an older browser, the unit tests' DOM): the drawing is the same, only still. A key found
// twice in `root` is ambiguous and does not move.

/** The motion of one move: `id` changes with every move to animate; `of` gives its tweens (asked only when it is played). */
export type TweenPlan = { id: string; ms: number; of: () => Tween[] };

export const TWEEN_EASING = "cubic-bezier(.2,.7,.2,1)";

const at = (dx: number, dy: number) => `translate(${dx}px, ${dy}px)`;
const HOME = "translate(0px, 0px)";
/** CE4b: the keyframes of one tween — every kind ENDS at the part's own place, whole and opaque (the still drawing). */
export function keyframesOf(t: Tween): Keyframe[] {
  if (t.kind === "grow") return [{ transform: "scaleX(0)", transformOrigin: "0% 50%" }, { transform: "scaleX(1)", transformOrigin: "0% 50%" }];
  if (t.kind === "fade") return [{ opacity: 0 }, { opacity: 1 }];
  if (t.kind === "rise") return [{ transform: at(t.dx, t.dy), opacity: 0 }, { transform: HOME, opacity: 1 }];   // CE4c: a new value
  if (t.kind === "enter") return [{ transform: at(t.dx, t.dy) + " scale(0.4)", opacity: 0 }, { transform: HOME + " scale(1)", opacity: 1 }];
  if (t.arc) return [{ transform: at(t.dx, t.dy) }, { transform: at(t.dx / 2, t.dy / 2 - t.arc), offset: 0.5 }, { transform: HOME }];   // arc > 0: over the top
  return [{ transform: at(t.dx, t.dy) }, { transform: HOME }];
}

/** CE4c M18 «the camera»: when the first part that moves is wholly out of the window (a long program scrolled away), it is brought
 *  into view — smoothly, the nearest way; a part already (even partly) in view is left where it is. */
export function followFirst(el: Element | undefined) {
  if (!el || typeof (el as HTMLElement).scrollIntoView !== "function" || typeof window === "undefined") return false;
  const r = el.getBoundingClientRect();
  if (r.bottom > 0 && r.top < window.innerHeight) return false;
  (el as HTMLElement).scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  return true;
}

/** Starts the tweens inside `root`; returns the animations started (to cancel them). */
export function playTweens(root: Element, tweens: Tween[], ms: number): Animation[] {
  if (!tweens.length || !(ms > 0)) return [];
  const parts = new Map<string, Element | null>();
  root.querySelectorAll("[data-tween]").forEach(el => {
    const k = el.getAttribute("data-tween") ?? "";
    parts.set(k, parts.has(k) ? null : el);
  });
  const out: Animation[] = [];
  for (const t of tweens) {
    const el = parts.get(t.k);
    if (!el || typeof (el as Element & { animate?: unknown }).animate !== "function") continue;
    const a = el.animate(keyframesOf(t), { duration: ms, easing: TWEEN_EASING });
    // cancelling (the next move, leaving) rejects `finished` with an AbortError by the standard: an expected end, never an error
    a.finished?.catch(() => {});
    if (!out.length) followFirst(el);
    out.push(a);
  }
  return out;
}

/** Plays `plan` after the step it belongs to is drawn (before it is painted); the next move, or leaving, cancels what still runs. */
export function useStepTweens(root: RefObject<Element | null>, plan: TweenPlan | null) {
  const id = plan?.id ?? null;
  useLayoutEffect(() => {
    const el = root.current;
    if (!plan || !el) return;
    const running = playTweens(el, plan.of(), plan.ms);
    return () => { for (const a of running) a.cancel(); };
    // the plan is new with every render; only a new move (its id) plays again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
}

/** CE4c M15 «the program counter»: the marker of the current line (`.lab-pc`, inside it) glides from the line that ran before. The
 *  lines are HTML (no layout of ours), so this one is measured: both lines are in the list already; only their offsets are read. */
export function glideLine(list: HTMLElement | null, fromLine: number, ms: number): Animation | null {
  const marker = list?.querySelector<HTMLElement>(".learning-trace-line.is-current .lab-pc");
  const was = list?.querySelectorAll<HTMLElement>(":scope > .learning-trace-line")[fromLine - 1], now = marker?.parentElement;   // CE10b: not a file's head
  if (!marker || !was || !now || was === now || typeof marker.animate !== "function" || !(ms > 0)) return null;
  const dy = was.offsetTop - now.offsetTop;
  if (!dy) return null;
  const a = marker.animate([{ transform: `translate(0px, ${dy}px)` }, { transform: HOME }], { duration: ms, easing: TWEEN_EASING });
  a.finished?.catch(() => {});
  return a;
}
