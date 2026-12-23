// P2 (initial bundle headroom) — the teacher's app shell (sidebar, header, identity, bottom bar) is its own LAZY chunk: the sign-in
// page and every student session never download it (scripts/check-bundle-budget.mjs refuses it in the initial graph).
//
// A plain React.lazy component suspends on its first render even when its module is already in the browser's module map, and React
// then holds the reveal for its fallback throttle (~300 ms, measured in Chromium; see ../ui/confirmPrefetch.ts). So the shell is
// PRELOADED as soon as a teacher is known (./teacherAppShellPreload: a stored teacher session while it is validated, the sign-in answer),
// and this gate renders the loaded component DIRECTLY when it is ready: the same element tree as the former static import, no Suspense,
// no fallback. Only when it is not ready yet does the gate render the lazy component under a local Suspense with a status line; that
// path keeps the one-shot stale-chunk recovery (lazyWithRetry, inventoried in ../deploymentRecovery.inventory.11d.test.ts).
//
// The choice is made ONCE per mount (useState initializer): switching between the direct and the lazy component later would change
// the element type and remount the whole teacher workspace (its state would be lost).
import { createElement, lazy, Suspense, useState } from "react";
import { lazyWithRetry } from "../lazyWithRetry";
import { loadedTeacherAppShell, type TeacherAppShellProps } from "./teacherAppShellPreload";

const TeacherAppShell = lazy(lazyWithRetry(() => import("./TeacherAppShell"), "teacher-app-shell"));

export default function TeacherAppShellGate(props: TeacherAppShellProps) {
  const [ready] = useState(loadedTeacherAppShell);
  if (ready) return createElement(ready, props);
  return (
    <Suspense fallback={<p className="eb-muted" role="status" dir="rtl">جارٍ تحميل مساحة المعلم...</p>}>
      <TeacherAppShell {...props} />
    </Suspense>
  );
}
