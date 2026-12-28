// H2-5 (docs/enterprise-h2-5-page-components.md) — the student's side of the app. Moved out of App.tsx as it was.
import { lazy, Suspense } from "react";
import { lazyWithRetry } from "../lazyWithRetry";
import { SchoolBadgeContext } from "../shell/schoolContext";
import type { useTeacherSession } from "./useTeacherSession";

// Phase 8E-5 — the STUDENT PORTAL is a LAZY chunk: the login page, the session-validation boot and every teacher
// session never download it. It is rendered — and therefore fetched — only once the session is AUTHORITATIVELY
// validated as a student (sessionValidated && sessionRole === "student"); a stored/stale role never decides this.
// lazyWithRetry keeps the one-shot stale-chunk deployment recovery. Guarded by scripts/check-bundle-budget.mjs.
const StudentPortal = lazy(lazyWithRetry(() => import("../StudentPortal"), "student-portal"));

type Session = ReturnType<typeof useTeacherSession>;

export default function StudentEntry({ token, displayName, onLogout, school }: { token: string; displayName: string; onLogout: () => void; school: Session["schoolBadge"] }) {
  // Phase 8E-5 — the boundary wraps ONLY the authenticated student portal body (this branch is reached only after
  // the authoritative session validation above); the fallback is a local status line, never an app-level takeover.
  // Tadris+ P4-C — the school of the student's teacher reaches the portal through context (null = nothing shown).
  return (
    <SchoolBadgeContext.Provider value={school}>
    <Suspense fallback={<p className="eb-muted" role="status" dir="rtl">جارٍ تحميل بوابة الطالب...</p>}>
      <StudentPortal
        token={token}
        displayName={displayName}
        onLogout={onLogout}
      />
    </Suspense>
    </SchoolBadgeContext.Provider>
  );
}
