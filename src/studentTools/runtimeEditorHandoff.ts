import { useSyncExternalStore } from "react";

/**
 * RT2 (docs/enterprise-data-structures-course.md §12) — «حلّل زمن التشغيل»: a C# example of the chapter «تحليل نجاعة الألغوريثمات»
 * hands a COPY of its code to the tool bar's «محرّر زمن التشغيل», on the same page, where it is analysed at once. As V27a
 * (csharpEditorHandoff.ts):
 *   • the book reader's tool bar (CourseToolDock → StudentToolDock with `labHandoff`) PROVIDES the opener while its tool set holds the
 *     runtime editor; an exam's tool bar never provides one;
 *   • the example offers the button only while an opener exists AND its page belongs to a chapter listed here (owner request
 *     2026-12-02: «أضف رابطًا للمحرر في فصل تحليل النجاعة»).
 * Nothing leaves the page: no storage, no network. The book does not change. This module holds no editor code.
 */
export type RuntimeOpener = (source: string) => void;

/** The chapters whose C# examples offer «حلّل زمن التشغيل» (a page id starts with its module id and «-»). */
export const RUNTIME_CHAPTERS: readonly string[] = Object.freeze(["899271d-m02"]);
export const inRuntimeChapter = (pageId: string | undefined): boolean => !!pageId && RUNTIME_CHAPTERS.some(m => pageId.startsWith(m + "-"));

let current: RuntimeOpener | null = null;
const listeners = new Set<() => void>();
const notify = () => { for (const l of listeners) l(); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Provides the opener; the returned function withdraws it (only if it is still the current one). */
export function provideRuntimeOpener(opener: RuntimeOpener): () => void {
  current = opener;
  notify();
  return () => { if (current === opener) { current = null; notify(); } };
}

/** The opener for an example on this page, or null (no runtime editor on the tool bar, or a page outside the listed chapters). */
export function useRuntimeOpener(pageId: string | undefined): RuntimeOpener | null {
  const o = useSyncExternalStore(subscribe, () => current, () => null);
  return o && inRuntimeChapter(pageId) ? o : null;
}
