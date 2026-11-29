// Phase SIM-1 (docs/enterprise-learn-then-solve-simulations-sim.md) — can an approved activity's config actually be drawn? The
// SAME strict readers its renderer uses (pure modules, shared with the server build), so finalization refuses a question whose
// activity would only say «غير متوفر» to the student. Identities whose reader lives inside its component (the network explainers,
// which degrade to their own defaults) have no entry here: undefined = "no pure reader", never "unreadable".
import { assessmentActivityEntry } from "./assessmentActivityPolicy";
import { readDsTrace, readDsFigure } from "./learning/activities/ds";
import { readTraceConfig } from "./learning/activities/csharpTrace";
import { readAutomatonConfig } from "./learning/activities/automaton";

const READERS: Readonly<Record<string, (config: unknown) => unknown>> = Object.freeze({
  "simulation/ds-trace": readDsTrace,
  "interactive-diagram/ds-figure": readDsFigure,
  "simulation/csharp-trace": readTraceConfig,
  "simulation/automaton-trace": readAutomatonConfig
});

/** true / false when the approved identity has a pure reader (readable or not); undefined when it has none or is not approved. */
export function assessmentActivityConfigReadable(descriptor: unknown): boolean | undefined {
  const entry = assessmentActivityEntry(descriptor);
  if (!entry) return undefined;
  const read = Object.prototype.hasOwnProperty.call(READERS, entry.kind + "/" + entry.key) ? READERS[entry.kind + "/" + entry.key] : undefined;
  if (!read) return undefined;
  try { return read((descriptor as Record<string, unknown>).config) !== null; } catch { return false; }
}
