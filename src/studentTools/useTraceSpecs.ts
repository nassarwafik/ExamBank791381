import { useCallback, useState } from "react";
import { readDevicePref, writeDevicePref } from "../ui/devicePrefs";
import { programKey, readTraceTableStore, storeWith, type TraceTableSpec } from "./traceTableSpec";
import { DEVICE_TRACE_STORE } from "./bookCodeDraftNames";

// Visual lab V22 / V23 (docs/enterprise-csharp-trace-table-columns.md §7, §8) — the trace table's specs the user chose, per method:
// held while the editor (or the player) is open — so an edited program, re-recorded, keeps them — and kept ON THIS DEVICE ONLY
// (localStorage, «labTraceTables») under the program's fingerprint: a program opened again brings its own back. A spec equal to the
// automatic one is given as null and kept as nothing. Never sent anywhere; display only.
// B7 (docs/enterprise-student-code-editor-drafts-b7.md) — `store` says under which name: the device-wide «labTraceTables» (the teacher's
// book, the offline lab page; the default), a student's own name in a student's book (bookCodeDraftNames.ts), or "" — kept nowhere and
// nothing read (an exam, a student's book without a readable student): the specs are then held for this page only.

export type TraceSpecs = {
  specs: Readonly<Record<string, TraceTableSpec>>;
  /** `lines`: the program the spec is for (its fingerprint keys it on the device); null → the automatic table again. */
  onSpec: (lines: readonly string[], method: string, spec: TraceTableSpec | null) => void;
  /** V27c: specs held for the program now, NOT kept on the device (the teacher's columns of a book example, as a start). */
  seed?: (specs: readonly TraceTableSpec[]) => void;
};
/** V27c: whether this device keeps specs of the learner's own for this program (B7: under `store`). */
export const keptOnDevice = (lines: readonly string[], store: string = DEVICE_TRACE_STORE) => Object.keys(storedFor(store, programKey(lines))).length > 0;
const storedFor = (store: string, key: string): Record<string, TraceTableSpec> => {
  if (!store) return {};                                                   // B7: kept nowhere — nothing is read
  const found = readDevicePref(store, readTraceTableStore)?.programs.find(p => p.key === key);
  return Object.fromEntries((found?.specs ?? []).map(s => [s.method, s]));
};

export function useTraceSpecs(lines: readonly string[], store: string = DEVICE_TRACE_STORE): TraceSpecs {
  const key = programKey(lines);
  const [held, setHeld] = useState<{ key: string; specs: Record<string, TraceTableSpec> }>(() => ({ key, specs: storedFor(store, key) }));
  let specs = held.specs;
  if (held.key !== key) {   // another program: what it kept on this device comes back over what is held
    specs = { ...held.specs, ...storedFor(store, key) };
    setHeld({ key, specs });
  }
  const onSpec = useCallback((of: readonly string[], method: string, spec: TraceTableSpec | null) => {
    setHeld(h => {
      const next = { ...h.specs };
      if (spec) next[method] = spec; else delete next[method];
      if (store) writeDevicePref(store, storeWith(readDevicePref(store, readTraceTableStore), programKey(of), Object.values(next)));
      return { key: h.key, specs: next };
    });
  }, [store]);
  const seed = useCallback((list: readonly TraceTableSpec[]) => {
    setHeld(h => ({ key: h.key, specs: Object.fromEntries(list.map(s => [s.method, s])) }));
  }, []);
  return { specs, onSpec, seed };
}
