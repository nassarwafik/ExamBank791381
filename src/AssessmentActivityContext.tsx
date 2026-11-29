import { createContext, Suspense, useContext, type ReactNode } from "react";
import { recoverableLazy } from "./recoverableLazy";
import type { LearningActivityRegistry } from "./learning/activities/engine";
import { assessmentActivityRegistry, emptyActivityRegistry, normalizeActivityDescriptor } from "./assessmentActivity";

// Phase 13C-A — the student / preview surface for an interactive CONTEXT attached to a question or a shared stimulus.
// Content supplies a data descriptor only; the trusted host chunk is reached through this literal lazy import (never a
// path from content), and an unknown / unsupported / malformed / unapproved descriptor degrades to a static fallback —
// the surrounding question stays fully answerable.
// Phase SIM-1 — the server forwards an activity's config only where its delivery context allows it, and marks a withheld one
// `withheld: true` (the server's own mark; the descriptor allowlist drops it from stored content). A withheld activity is shown as
// its static title / description, never as an empty simulation. The mark can only take a renderer away, never grant one.
const withheld = (raw: unknown): boolean => !!raw && typeof raw === "object" && (raw as Record<string, unknown>).withheld === true;
const RegistryContext = createContext<LearningActivityRegistry>(assessmentActivityRegistry);
// Phase 21E.3 — recoverable in place after a chunk-load failure (the exam page boundary shows the recovery card).
const AssessmentActivityHost = recoverableLazy("AssessmentActivityHost", () => import("./AssessmentActivityHost"));

/** Test / integration seam: inject a registry (production uses the code-owned assessment-safe registry). */
export function AssessmentActivityRegistryProvider({ registry, children }: { registry: LearningActivityRegistry; children: ReactNode }) {
  return <RegistryContext.Provider value={registry}>{children}</RegistryContext.Provider>;
}

export function AssessmentActivityContext({ descriptor, scope }: { descriptor: unknown; scope: "question" | "stimulus" }) {
  const registry = useContext(RegistryContext);
  const d = normalizeActivityDescriptor(descriptor);
  const label = d?.title || "نشاط تفاعلي";
  return (
    <div className={"iex-activity iex-activity-" + scope} data-activity-scope={scope} data-activity-placement={d?.placement === "after" ? "after" : "before"} role="group" aria-label={label}>
      {d ? (
        <Suspense fallback={<p className="iex-activity-status" role="status">جارٍ تحضير النشاط التفاعلي…</p>}>
          {/* SIM-1: withheld by the server for this delivery context ⇒ the static fallback. */}
          <AssessmentActivityHost descriptor={d} registry={withheld(descriptor) ? emptyActivityRegistry : registry} />
        </Suspense>
      ) : (
        <p className="iex-activity-fallback">نشاط تفاعلي غير متاح — عرض بديل ثابت. يمكنك الإجابة عن السؤال كالمعتاد.</p>
      )}
    </div>
  );
}
