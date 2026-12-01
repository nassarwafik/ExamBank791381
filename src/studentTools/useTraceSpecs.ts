import { useCallback, useState } from "react";
import { readDevicePref, writeDevicePref } from "../ui/devicePrefs";
import { programKey, readTraceTableStore, storeWith, type TraceTableSpec } from "./traceTableSpec";

// Visual lab V22 / V23 (docs/enterprise-csharp-trace-table-columns.md §7, §8) — the trace table's specs the user chose, per method:
// held while the editor (or the player) is open — so an edited program, re-recorded, keeps them — and kept ON THIS DEVICE ONLY
// (localStorage, «labTraceTables») under the program's fingerprint: a program opened again brings its own back. A spec equal to the
// automatic one is given as null and kept as nothing. Never sent anywhere; display only.

export type TraceSpecs = {
  specs: Readonly<Record<string, TraceTableSpec>>;
  /** `lines`: the program the spec is for (its fingerprint keys it on the device); null → the automatic table again. */
  onSpec: (lines: readonly string[], method: string, spec: TraceTableSpec | null) => void;
  /** V27c: specs held for the program now, NOT kept on the device (the teacher's columns of a book example, as a start). */
  seed?: (specs: readonly TraceTableSpec[]) => void;
};
/** V27c: whether this device keeps specs of the learner's own for this program. */
export const keptOnDevice = (lines: readonly string[]) => Object.keys(storedFor(programKey(lines))).length > 0;
const STORE = "labTraceTables";
const storedFor = (key: string): Record<string, TraceTableSpec> => {
  const found = readDevicePref(STORE, readTraceTableStore)?.programs.find(p => p.key === key);
  return Object.fromEntries((found?.specs ?? []).map(s => [s.method, s]));
};

export function useTraceSpecs(lines: readonly string[]): TraceSpecs {
  const key = programKey(lines);
  const [held, setHeld] = useState<{ key: string; specs: Record<string, TraceTableSpec> }>(() => ({ key, specs: storedFor(key) }));
  let specs = held.specs;
  if (held.key !== key) {   // another program: what it kept on this device comes back over what is held
    specs = { ...held.specs, ...storedFor(key) };
    setHeld({ key, specs });
  }
  const onSpec = useCallback((of: readonly string[], method: string, spec: TraceTableSpec | null) => {
    setHeld(h => {
      const next = { ...h.specs };
      if (spec) next[method] = spec; else delete next[method];
      writeDevicePref(STORE, storeWith(readDevicePref(STORE, readTraceTableStore), programKey(of), Object.values(next)));
      return { key: h.key, specs: next };
    });
  }, []);
  const seed = useCallback((list: readonly TraceTableSpec[]) => {
    setHeld(h => ({ key: h.key, specs: Object.fromEntries(list.map(s => [s.method, s])) }));
  }, []);
  return { specs, onSpec, seed };
}
