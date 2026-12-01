import { useSyncExternalStore } from "react";

/**
 * Visual lab V27a (docs/enterprise-csharp-book-trace-columns.md §1) — «افتح في محرر C#»: a book's C# example hands a COPY of its program
 * to the tool bar's C# editor, on the same page, where «تشغيل مرئي» and «جدول التتبّع» work on it. As AUTO-A7 (automataLabHandoff.ts):
 *   • the book reader's tool bar (CourseToolDock → StudentToolDock with `labHandoff`) PROVIDES the opener while its tool set holds the
 *     C# editor WITH running allowed (the decision that shows the editor's run today); an exam's tool bar never provides one;
 *   • the example offers the button only while an opener exists.
 * Nothing leaves the page: no storage, no network. The code was already on the page (the API sent it); the book does not change.
 * This module holds no editor code, so the example's chunk does not grow with it.
 */
export type BookExample = { pageId: string; blockId: string };
export type BookProgram = { source: string; example: BookExample };
export type CSharpOpener = (program: BookProgram) => void;

let current: CSharpOpener | null = null;
const listeners = new Set<() => void>();
const notify = () => { for (const l of listeners) l(); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Provides the opener; the returned function withdraws it (only if it is still the current one). */
export function provideCSharpOpener(opener: CSharpOpener): () => void {
  current = opener;
  notify();
  return () => { if (current === opener) { current = null; notify(); } };
}

/** The opener, or null (no C# editor that runs on this page's tool bar). */
export function useCSharpOpener(): CSharpOpener | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}

/** The key of a book example: its page and its block (stable ids of the generated content). */
export const exampleKey = (e: BookExample) => e.pageId + "/" + e.blockId;
