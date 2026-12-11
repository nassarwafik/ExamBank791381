import { useSyncExternalStore } from "react";
import type { AutomatonKind, LabDraft } from "./automataLab";
import type { Machine } from "../learning/activities/automaton";

/**
 * AUTO-A7 (docs/enterprise-automata-lab-a4.md §10) — «افتح في مختبر الآلات»: a book's «صمّم الآلة» activity hands a COPY of the learner's
 * machine to the tool bar's automata lab, on the same page.
 *   • The book reader's tool bar (CourseToolDock → StudentToolDock with `labHandoff`) PROVIDES the opener while its tool set holds the
 *     automata lab; it names the kinds that lab allows. An exam's tool bar never provides one: an exam has no such bridge.
 *   • The activity offers the button only while an opener exists for its machine's kind.
 * Nothing leaves the page: no storage, no network. The lab works on its own copy; the activity's machine (the one «تحقّق» sends) does
 * not change. This module holds no lab code, so the activity's chunk does not grow with it.
 *
 * AUTO-B1 (docs/enterprise-automata-lab-a4.md §35; owner request 2026-12-11) — «افتح في مختبر الآلات» under every SIMULATOR of the book
 * («تتبّع الآلة خطوة بخطوة», automaton-trace): the simulator hands the machine it shows — as the course's reader read it, with the
 * places its drawing gives the states and its example words — and the lab makes its own draft of it (the simulator's chunk holds no
 * lab code: types only). The simulator never changes from there.
 *
 * AUTO-B2 (docs/enterprise-automata-lab-a4.md §36; owner decision 2026-12-11) — «ابنِها في مختبر الآلات» on a page whose task asks to
 * build a machine and shows none (`simulation` / `automaton-lab-start`): the block hands the task's KIND and ALPHABET only, and the lab
 * starts an empty machine of them — or, when it already holds a machine being built, keeps it and offers the empty one.
 */
/** A machine of the book: what a simulator shows. */
export type BookMachine = { machine: Machine; layout?: Record<string, [number, number]>; words?: readonly string[] };
/** A task of the book to build in the lab from nothing: the machine's kind and its input alphabet. */
export type LabStart = { kind: AutomatonKind; alphabet: readonly string[] };
export type LabOpener = { kinds: readonly AutomatonKind[]; open: (draft: LabDraft) => void; openMachine?: (book: BookMachine) => void; openStart?: (start: LabStart) => void };
/** What arrives in the lab from the book (each new `seq` once): a copy of a «صمّم الآلة» draft (A7), a simulator's machine (B1), or a
 *  task to build from nothing (B2). */
export type LabIncoming = { seq: number } & ({ draft: LabDraft } | { book: BookMachine } | { start: LabStart });

let current: LabOpener | null = null;
const listeners = new Set<() => void>();
const notify = () => { for (const l of listeners) l(); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Provides the opener; the returned function withdraws it (only if it is still the current one). */
export function provideLabOpener(opener: LabOpener): () => void {
  current = opener;
  notify();
  return () => { if (current === opener) { current = null; notify(); } };
}

/** The opener for a machine of this kind, or null (no lab on this page, or the lab does not allow that kind). */
export function useLabOpener(kind: AutomatonKind): ((draft: LabDraft) => void) | null {
  const o = useSyncExternalStore(subscribe, () => current, () => null);
  return o && o.kinds.includes(kind) ? o.open : null;
}

/** AUTO-B1 — the opener for a book simulator's machine of this kind, or null (no lab on this page, or the lab does not allow that kind). */
export function useLabMachineOpener(kind: AutomatonKind | undefined): ((book: BookMachine) => void) | null {
  const o = useSyncExternalStore(subscribe, () => current, () => null);
  return o && o.openMachine && kind !== undefined && o.kinds.includes(kind) ? o.openMachine : null;
}

/** AUTO-B2 — the opener of an empty lab for a task of this kind, or null (no lab on this page, or the lab does not allow that kind). */
export function useLabStartOpener(kind: AutomatonKind | undefined): ((start: LabStart) => void) | null {
  const o = useSyncExternalStore(subscribe, () => current, () => null);
  return o && o.openStart && kind !== undefined && o.kinds.includes(kind) ? o.openStart : null;
}

/** A deep copy of a draft (the lab and the activity never share arrays). */
export function copyDraft(d: LabDraft): LabDraft {
  const cells: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(d.cells)) cells[k] = [...v];
  const layout = d.layout ? Object.fromEntries(Object.entries(d.layout).map(([q, c]) => [q, [c[0], c[1]] as [number, number]])) : undefined;
  return {
    ...d, alphabet: [...d.alphabet], states: [...d.states], accept: [...d.accept], labels: { ...d.labels }, cells,
    pda: d.pda.map(r => ({ ...r })), tm: d.tm.map(r => ({ ...r })), ...(layout ? { layout } : {}), ...(d.bends ? { bends: { ...d.bends } } : {}),
  };
}
