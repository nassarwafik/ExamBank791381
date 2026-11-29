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
  if (t.kind === "enter") return [{ transform: at(t.dx, t.dy) + " scale(0.4)", opacity: 0 }, { transform: HOME + " scale(1)", opacity: 1 }];
  if (t.arc) return [{ transform: at(t.dx, t.dy) }, { transform: at(t.dx / 2, t.dy / 2 - t.arc), offset: 0.5 }, { transform: HOME }];   // arc > 0: over the top
  return [{ transform: at(t.dx, t.dy) }, { transform: HOME }];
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
