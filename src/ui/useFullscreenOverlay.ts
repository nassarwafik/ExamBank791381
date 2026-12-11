import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import useFocusTrap from "./useFocusTrap";

/**
 * Full-screen view of one region of a page, the way the learning Reader's «وضع العرض» works: the region itself becomes an
 * app-level overlay (the caller styles it `position: fixed; inset: 0` while `active`), so it works everywhere; native
 * browser fullscreen is requested BEST-EFFORT on entry and released on exit, never required — a refusal (unsupported,
 * iframe policy) leaves the overlay exactly as usable.
 *
 * While active: the page behind does not scroll, Tab stays inside the region, Escape leaves, and when the browser leaves
 * its own fullscreen (its Escape / UI) the overlay closes too, so one gesture never leaves a half state.
 *
 * One exception: a FILE WINDOW opened from inside the region. A browser leaves its own fullscreen by itself when a page opens its file
 * window (a safety rule of the browser, not the person's gesture). The overlay then STAYS — it fills the window instead of the screen,
 * which it never required — so the person who chose «افتح من ملف…» is still where they were when the file arrives.
 */
/** How long after a file window closed a lost native session is still taken as that window's doing. */
export const FILE_WINDOW_GRACE_MS = 2000;

export function useFullscreenOverlay(ref: RefObject<HTMLElement | null>): { active: boolean; toggle: () => void; exit: () => void } {
  const [active, setActive] = useState(false);
  const nativeRef = useRef(false);        // true while THIS overlay owns a native fullscreen session
  // Until when a lost native session is the browser's own doing for a file window opened inside the region (0: not at all;
  // Infinity: that window is open now).
  const fileWindowRef = useRef(0);

  const enter = useCallback(() => {
    fileWindowRef.current = 0;                                               // a file window of an earlier full screen is not this one's
    setActive(true);
    if (typeof document === "undefined") return;
    if (document.fullscreenElement) return;                                   // someone else's session: leave it alone
    const el = document.documentElement as HTMLElement & { requestFullscreen?: () => Promise<void> | void };
    if (typeof el.requestFullscreen !== "function") return;
    try {
      const p = el.requestFullscreen();
      if (p && typeof (p as Promise<void>).then === "function") (p as Promise<void>).then(() => { nativeRef.current = true; }, () => { nativeRef.current = false; });
    } catch { nativeRef.current = false; }
  }, []);
  const exit = useCallback(() => {
    setActive(false);
    if (typeof document === "undefined" || !nativeRef.current) return;
    nativeRef.current = false;
    const doc = document as Document & { exitFullscreen?: () => Promise<void> | void };
    if (document.fullscreenElement && typeof doc.exitFullscreen === "function") {
      try { const p = doc.exitFullscreen(); if (p && typeof (p as Promise<void>).catch === "function") (p as Promise<void>).catch(() => {}); } catch { /* best effort */ }
    }
  }, []);
  const toggle = useCallback(() => { if (active) exit(); else enter(); }, [active, enter, exit]);

  useEffect(() => {
    if (!active) return;
    const onChange = () => {
      if (document.fullscreenElement || !nativeRef.current) return;
      nativeRef.current = false;
      const forFileWindow = Date.now() <= fileWindowRef.current;
      fileWindowRef.current = 0;
      if (!forFileWindow) setActive(false);   // (for a file window: the overlay stays, without the native session)
    };
    // A file window opens with a click on a file chooser (a press, or the page's own `click()` — both are a click event on it), and
    // has closed when the chooser answers (`change`, `cancel`) or the window has the focus again.
    const fileChooser = (e: Event) => { const t = e.target; return t instanceof HTMLInputElement && t.type === "file" && !!ref.current?.contains(t); };
    const onClick = (e: Event) => { if (fileChooser(e)) fileWindowRef.current = Infinity; };
    const closed = () => { if (fileWindowRef.current === Infinity) fileWindowRef.current = Date.now() + FILE_WINDOW_GRACE_MS; };
    const onAnswer = (e: Event) => { if (fileChooser(e)) closed(); };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("click", onClick, true);
    document.addEventListener("change", onAnswer, true);
    document.addEventListener("cancel", onAnswer, true);
    window.addEventListener("focus", closed);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("change", onAnswer, true);
      document.removeEventListener("cancel", onAnswer, true);
      window.removeEventListener("focus", closed);
      document.body.style.overflow = prev;
    };
  }, [active, ref]);
  // Leaving the page while full screen (the view unmounts) releases a native session this overlay owns.
  useEffect(() => () => {
    if (!nativeRef.current || typeof document === "undefined") return;
    nativeRef.current = false;
    const doc = document as Document & { exitFullscreen?: () => Promise<void> | void };
    if (document.fullscreenElement && typeof doc.exitFullscreen === "function") { try { const p = doc.exitFullscreen(); if (p && typeof (p as Promise<void>).catch === "function") (p as Promise<void>).catch(() => {}); } catch { /* best effort */ } }
  }, []);
  // A dialog opened from inside the region owns Escape while it is open.
  const onEscape = useCallback(() => {
    if ([...document.querySelectorAll('[aria-modal="true"]')].some(el => el !== ref.current)) return;
    exit();
  }, [ref, exit]);
  useFocusTrap(ref, active, onEscape, { restoreFocus: false });

  return { active, toggle, exit };
}
