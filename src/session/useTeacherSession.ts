// H2-2 (docs/enterprise-h2-2-teacher-session.md) — the platform's session: signing in, validating a stored one, its role, name, access and
// school, the authenticated request helper, and signing out. Moved out of App.tsx as it was. App renders one instance of it per session
// (see App's wrapper), so nothing here is ever reset by hand. Authority stays on the server: what is kept here only shapes the page.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { isBagrutLocation } from "../bagrutScreens/bagrutRoute";
import { isLearningLocation } from "../learning/learningRoute";
import { removeRecoveryDraft } from "../legacyRecoveryDraft";
import { withTrackingCode } from "../lib/requestTrace";
import { parseSchoolIdentity, SCHOOL_LOGO_URL, type SchoolIdentity } from "../shell/schoolIdentity";
import { parseTeacherAccess, type TeacherAccessView } from "../shell/teacherAccess";
import { preloadTeacherAppShell, subscribeTeacherAppShellPreload, teacherAppShellPreloadSettled, withinTeacherShellWait, TEACHER_SHELL_WAIT_MS } from "../shell/teacherAppShellPreload";
import { parseTeacherTrial, type TeacherTrialView } from "../shell/TrialNotice";
import { teacherProfileApi, type TeacherProfile } from "../teacher/teacherProfile";
import { TEACHER_SESSION_EXPIRED_EVENT, expiredSessionToken } from "../teacherFetch";
import { useProfilePhoto } from "../ui/useProfilePhoto";
import { NETWORK_ERROR_TEXT, UNEXPECTED_RESPONSE_TEXT, userFacingMessage } from "../userFacingErrors";
import { getStoredDisplayName, getStoredRole, getStoredToken } from "./storedSession";

type ApiError = {
  ok?: boolean;
  error?: string;
};

export type TeacherSessionOptions = {
  /** Only the page's first session may continue a stored one; after a sign-out the next starts signed out, whatever the storage holds. */
  resumeStored: boolean;
  /** The session is over and its storage is cleared: the caller replaces the whole instance. */
  onSessionEnded: () => void;
  /** A sign-in was accepted: the caller chooses the page it lands on, in the same update. */
  onSignedIn: () => void;
};

// P2 review fix 1 — a stored teacher session starts loading the teacher's app shell as soon as this module runs, before React's first
// render (the useEffect below starts it otherwise): the shell then arrives as early as it can. Code only: nothing is sent to the API
// and nothing is rendered from the (still unverified) stored role.
if (typeof window !== "undefined" && getStoredToken() && getStoredRole() === "teacher") void preloadTeacherAppShell();

export function useTeacherSession({ resumeStored, onSessionEnded, onSignedIn }: TeacherSessionOptions) {
  const [token, setToken] = useState(() => (resumeStored ? getStoredToken() : ""));
  // Teacher self-profile (name / preset icon / photo metadata) — loaded once per teacher session; the sidebar and
  // the display-name authority (profile → session → "المعلم") read it. Failures leave the fallback name.
  const [teacherProfile, setTeacherProfile] = useState<TeacherProfile | null>(null);

  const [
    sessionRole,
    setSessionRole
  ] =
    useState<
      "teacher" |
      "student" |
      ""
    >(
      getStoredRole
    );

  const [
    sessionDisplayName,
    setSessionDisplayName
  ] =
    useState(
      getStoredDisplayName
    );

  // Roadmap #8 §13 — validate a stored session against the server BEFORE rendering an authenticated app,
  // so a stale/expired/revoked token in sessionStorage never briefly renders the teacher/student UI. Only
  // starts in the "checking" state when a token is already stored (a fresh visitor sees the login form
  // immediately). sessionStorage remains the token store — nothing moves to localStorage.
  const [sessionChecking, setSessionChecking] = useState(() => Boolean(token));
  // P2 — the teacher's app shell is its own chunk. It starts loading as soon as a teacher session is known (a stored one while the
  // server validates it), on the sign-in screen once the browser is idle (the bytes the initial JavaScript carried before P2, now
  // after the first paint), and at the sign-in submit, so the shell renders directly, without a loading step. Loading the shell's
  // code is not a teacher request: nothing is sent to the API and nothing is rendered from the (still unverified) stored role.
  // The preload's changes re-render App as a normal update (a subscription, not useSyncExternalStore, whose synchronous render would
  // commit the home page's own Suspense fallback before its chunk can answer, then hold the page for React's reveal throttle).
  const [, setTeacherShellPreloadTick] = useState(0);
  useEffect(() => subscribeTeacherAppShellPreload(() => setTeacherShellPreloadTick(n => n + 1)), []);
  useEffect(() => {
    if (!token || sessionRole !== "teacher") return;
    void preloadTeacherAppShell();
    // The home page's chunk comes with it when home is the landing view (teacherView's own default): the shell and the home page then
    // appear together, as when the shell was in the initial JavaScript. A warm-up only: a failure is ignored (TeacherHome's lazy
    // component loads it again, with its one-shot recovery).
    if (!isLearningLocation() && !isBagrutLocation()) import("../teacher/TeacherHome").catch(() => undefined);
  }, [token, sessionRole]);
  useEffect(() => {
    if (token) return undefined;                                   // the sign-in screen only (App renders nothing else without a token)
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(() => { void preloadTeacherAppShell(); }, { timeout: 3000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(() => { void preloadTeacherAppShell(); }, 1500);
    return () => window.clearTimeout(t);
  }, [token]);

  // PROD HOTFIX §2 — a session is "validated" ONLY once /api/platform-session has AUTHORITATIVELY returned a role
  // (a 200 with ok:true + role), or a fresh login just established one. A stored token whose validation is currently
  // unavailable (transient 5xx/429/network/malformed 200) is deliberately NOT validated: we must never launch a
  // role-specific UI or fire a role-specific request from an UNVERIFIED (possibly stale) stored role, because the
  // stored role can disagree with the token (e.g. stored "teacher" + a valid student token → a teacher request with
  // a student token → 401 → logout → the valid student session is destroyed). Until an authoritative role is
  // established we hold a controlled retry state (see the render branch) instead of entering the app on a stale role.
  const [sessionValidated, setSessionValidated] = useState(false);
  // P2 — the session-check hold for the teacher's shell (see teacherShellPending below) lasts at most TEACHER_SHELL_WAIT_MS.
  const [teacherShellHoldTimedOut, setTeacherShellHoldTimedOut] = useState(false);
  const teacherShellHoldWanted = Boolean(token) && sessionValidated && sessionRole === "teacher" && !teacherAppShellPreloadSettled();
  useEffect(() => {
    if (!teacherShellHoldWanted || teacherShellHoldTimedOut) return undefined;
    const timer = window.setTimeout(() => setTeacherShellHoldTimedOut(true), TEACHER_SHELL_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [teacherShellHoldWanted, teacherShellHoldTimedOut]);
  // Bumped by the manual "retry" action to re-run the boot validation probe below.
  const [sessionProbeNonce, setSessionProbeNonce] = useState(0);
  const [teacherAccess, setTeacherAccess] = useState<TeacherAccessView | null>(null);   // Tadris+ P3-C
  const [teacherAccessNonce, setTeacherAccessNonce] = useState(0);
  const [teacherTrial, setTeacherTrial] = useState<TeacherTrialView | null>(null);   // Trial accounts (display only)
  // Tadris+ P4-C — the school identity (presentation only) from the sign-in answer / the session probe; null = none (as before).
  const [sessionSchool, setSessionSchool] = useState<SchoolIdentity | null>(null);
  const schoolLogoUrl = useProfilePhoto(sessionSchool && sessionSchool.logoVersion ? SCHOOL_LOGO_URL : null,
    sessionRole === "student" ? { "x-student-token": token, Authorization: "Bearer " + token } : { "x-builder-token": token, Authorization: "Bearer " + token },
    sessionSchool ? sessionSchool.logoVersion : null);
  const schoolBadge = sessionSchool ? { name: sessionSchool.name, logoUrl: schoolLogoUrl } : null;
  function retrySessionValidation() { setSessionChecking(true); setSessionProbeNonce(n => n + 1); }
  function retryTeacherAccess() { setTeacherAccessNonce(n => n + 1); }

  const [userCode, setUserCode] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  // UX-8b — field-specific flags set ONLY by the local empty-field check; an authentication failure is form-level and never marks a field.
  const [loginFieldErrors, setLoginFieldErrors] = useState<{ userCode: boolean; password: boolean }>({ userCode: false, password: false });
  const [loginBusy, setLoginBusy] = useState(false);

  // Roadmap #8 §13/§14 (+ prod hotfix) — one-time startup session validation. If a token is stored, validate it
  // against the authoritative /api/platform-session before trusting the stale sessionStorage metadata. ONLY an
  // authoritative 401 clears the session; a transient failure (5xx / 429 / other non-2xx / network error) leaves
  // it intact (ordinary API calls handle any later 401 per role), so a deployment cold-start or a momentary
  // server blip can never silently log a valid student out on reload. This does NOT
  // Teacher self-profile: one read per teacher session (name / icon / photo metadata). Absent or failing → fallback.
  useEffect(() => {
    // §2 — a teacher-only request must never fire from an UNVERIFIED role: gate on sessionValidated, not just role.
    if (!sessionValidated || sessionRole !== "teacher" || !token) { setTeacherProfile(null); return; }
    let cancelled = false;
    teacherProfileApi.load(token).then(p => { if (!cancelled) setTeacherProfile(p); }).catch(() => { /* fallback name */ });
    return () => { cancelled = true; };
  }, [sessionValidated, sessionRole, token]);
  // Tadris+ P3-C — the teacher's server-resolved access arrives with the sign-in answer and the boot probe (no extra request);
  // «إعادة المحاولة» re-reads it from /api/platform-session. Presentation only: the shell hides tools the server would refuse
  // (only while it enforces). Unknown → nothing hidden (every route is enforced on the server anyway); «unavailable» fails closed.
  useEffect(() => {
    if (!sessionValidated || sessionRole !== "teacher" || !token) { setTeacherAccess(null); setTeacherTrial(null); return; }
    if (teacherAccessNonce === 0) return;                                     // only a retry reads it again
    let cancelled = false;
    fetch("/api/platform-session", { headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, "x-builder-token": token } })
      .then(async response => {
        if (cancelled || !response.ok) return;
        const data = (await response.json().catch(() => null)) as { ok?: boolean; role?: string; access?: unknown; trial?: unknown } | null;
        if (!cancelled && data && data.ok && data.role === "teacher") { setTeacherAccess(parseTeacherAccess(data.access)); setTeacherTrial(parseTeacherTrial(data.trial)); }
      })
      .catch(() => { /* unknown: nothing hidden */ });
    return () => { cancelled = true; };
  }, [sessionValidated, sessionRole, token, teacherAccessNonce]);
  // reintroduce the PR #56/#57 global-logout bug: only THIS authoritative check clears a session at boot.
  useEffect(() => {
    const storedToken = resumeStored ? getStoredToken() : "";
    if (!storedToken) { setSessionChecking(false); return; }
    let cancelled = false;
    // PR#67 review §6 — probe with the Bearer token ONLY (no role-specific header) so platform-session can
    // recover the AUTHORITATIVE role even when the stored role is stale or missing (valid student + stale
    // "teacher", valid teacher + stale "student", or token with no stored role). We then trust the server's
    // role, never the stale sessionStorage metadata.
    const headers: Record<string, string> = { "Content-Type": "application/json", Authorization: `Bearer ${storedToken}` };
    fetch("/api/platform-session", { headers })
      .then(async response => {
        if (cancelled) return;
        // AUTHORITATIVE invalid session: the /api/platform-session contract returns 401 (and only 401) to say
        // "this token is not a valid session" — that is the ONLY status that clears the stored session.
        if (response.status === 401) { handleLogout(); return; }
        // TRANSIENT / server failure (5xx, 429, deployment cold-start, any other non-2xx): the API/hosting is
        // momentarily unavailable — this is NOT proof the session is invalid, so KEEP the stored session and let
        // ordinary API calls re-validate later. Never convert a temporary server problem into a logout.
        if (!response.ok) { return; }
        const data = (await response.json().catch(() => null)) as { ok?: boolean; role?: "teacher" | "student"; displayName?: string; access?: unknown; trial?: unknown; school?: unknown } | null;
        // A 200 that is not a well-formed positive session is treated as transient (a working API only returns 200
        // with ok:true), never as an authoritative revocation — the retained session is left untouched and UNVALIDATED
        // (the retry state handles it) so we never enter the app on a stale role.
        if (!data || !data.ok || !data.role) { return; }
        // Valid — refresh the role + display name from the SERVER (authoritative), never stale metadata, and mark the
        // session VALIDATED so role-specific UI and requests are now allowed to launch.
        setSessionRole(data.role);
        setSessionDisplayName(data.displayName || "");
        setTeacherAccess(data.role === "teacher" ? parseTeacherAccess(data.access) : null);   // Tadris+ P3-C
        setTeacherTrial(data.role === "teacher" ? parseTeacherTrial(data.trial) : null);       // Trial accounts
        setSessionSchool(parseSchoolIdentity(data.school));                                   // Tadris+ P4-C
        try {
          sessionStorage.setItem("examBankSessionRole", data.role);
          sessionStorage.setItem("examBankSessionDisplayName", data.displayName || "");
        } catch { /* storage may be unavailable */ }
        setSessionValidated(true);
      })
      .catch(() => { /* network error: keep the stored session (not proven invalid), but leave it UNVALIDATED */ })
      .finally(() => { if (!cancelled) setSessionChecking(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionProbeNonce]);

  // Batch 5 (F1): a teacher page that is not under TeacherPlatform reports an expired session (401) through teacherFetch's
  // event; only a confirmed TEACHER session is signed out by it (never a student session).
  useEffect(() => {
    const onExpired = (event: Event) => {
      const ended = expiredSessionToken(event);
      if (ended && ended !== token) return;                        // a late answer to a session that has already ended
      if (sessionRole === "teacher") handleLogout();
    };
    window.addEventListener(TEACHER_SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(TEACHER_SESSION_EXPIRED_EVENT, onExpired);
  });

  const recoveryTeacherId = teacherProfile?.teacherId || "";

  async function apiRequest<T>(
    url: string,
    options: RequestInit = {}
  ): Promise<T> {
    const headers = new Headers(options.headers || {});
    headers.set("Content-Type", "application/json");

    if (token) {
      // Azure Static Web Apps may handle Authorization specially.
      // Send our builder session in a dedicated custom header as well.
      headers.set("x-builder-token", token);
      headers.set("Authorization", `Bearer ${token}`);
    }

    // Batch 5 (F2): a dropped connection or a non-JSON body (a gateway HTML page) is never shown as browser / parser text.
    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        headers
      });
    }
    catch {
      throw new Error(NETWORK_ERROR_TEXT);
    }

    let data = null as (T & ApiError) | null;
    try {
      data = (await response.json()) as T & ApiError;
    }
    catch {
      data = null;
    }

    if (!response.ok) {
      // apiRequest is the TEACHER (builder-auth) helper: it sends x-builder-token. Only a confirmed
      // TEACHER session may be logged out by its 401 — never a student session (StudentPortal owns and
      // validates the student session via /api/student-dashboard). Defense-in-depth: the teacher-only
      // effects above are already gated by sessionRole, so this should not fire for a student at all.
      if (response.status === 401 && sessionRole === "teacher") {
        handleLogout();
      }

      // Phase 14A — callers that need the HTTP status / server payload (the governance client maps 409 / 422 / 403 to
      // authoritative-state handling) read them from the thrown error; the message contract is unchanged.
      const requestError = new Error(
        data?.error || userFacingMessage(undefined, response.status, "حدث خطأ.")
      ) as Error & { status?: number; payload?: unknown };
      requestError.status = response.status;
      requestError.payload = data;
      throw requestError;
    }

    if (data === null) {
      throw new Error(UNEXPECTED_RESPONSE_TEXT);
    }

    return data;
  }

  async function handleLogin(event: FormEvent) {
    event.preventDefault();

    if (!userCode.trim() || !password.trim()) {
      setLoginFieldErrors({ userCode: !userCode.trim(), password: !password.trim() });
      setLoginError("أدخل كود المستخدم وكلمة المرور.");
      return;
    }

    setLoginFieldErrors({ userCode: false, password: false });
    setLoginBusy(true);
    setLoginError("");
    // P2 — if the sign-in screen's idle preload has not started yet, the teacher's app shell chunk loads WHILE the sign-in request is
    // answered (the role is not known yet; for a student it is public code that is never rendered: the shell, and since H2-5 the builder page), so a teacher enters
    // without waiting for one more round trip afterwards. A no-op when it is already loading or loaded.
    const shellPreload = preloadTeacherAppShell();

    try {
      const response = await fetch("/api/platform-login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          userCode: userCode.trim(),
          password
        })
      });

      const data = (await response.json()) as {
        ok?: boolean;
        token?: string;
        role?:
          "teacher" |
          "student";
        displayName?: string;
        error?: string;
        access?: unknown;
        trial?: unknown;
        school?: unknown;
      };

      if (!response.ok || !data.token) {
        // Roadmap #9: keep the existing Arabic message; append a subtle tracking code ONLY for an
        // unexpected server error (5xx) so the user can quote it — never for a 400/401 bad-credentials reply.
        throw new Error(
          withTrackingCode(data.error || "تعذر تسجيل الدخول.", response.status, response)
        );
      }

      sessionStorage.setItem(
        "examBankBuilderToken",
        data.token
      );

      const resolvedRole =
        data.role ||
        "teacher";

      sessionStorage.setItem(
        "examBankSessionRole",
        resolvedRole
      );

      sessionStorage.setItem(
        "examBankSessionDisplayName",
        data.displayName ||
        ""
      );

      // P2 — a teacher enters once the shell's chunk has loaded, so the workspace appears directly (the button keeps «جارٍ الدخول...»
      // meanwhile) — but never waits longer than TEACHER_SHELL_WAIT_MS: a slow, hung or failed chunk goes on exactly as without the
      // preload (the gate's lazy path, with its status line and one-shot recovery). The session is stored before this wait.
      if (resolvedRole === "teacher") { await withinTeacherShellWait(shellPreload); setTeacherShellHoldTimedOut(true); }   // waited once: no hold after it

      setSessionRole(
        resolvedRole
      );

      setSessionDisplayName(
        data.displayName ||
        ""
      );

      // Tadris+ P3-C — the access the sign-in answer carries shapes the shell (the welcome page offers only what it opens).
      const signedInAccess = resolvedRole === "teacher" ? parseTeacherAccess(data.access) : null;
      setTeacherAccess(signedInAccess);
      setTeacherTrial(resolvedRole === "teacher" ? parseTeacherTrial(data.trial) : null);   // Trial accounts
      setSessionSchool(parseSchoolIdentity(data.school));                                     // Tadris+ P4-C
      // The landing page is the caller's (see TeacherSessionOptions.onSignedIn).
      onSignedIn();

      // A fresh login is itself an authoritative role establishment — mark the session validated so the role app
      // renders immediately (no boot re-probe / retry state needed).
      setSessionValidated(true);
      setSessionChecking(false);
      setToken(data.token);
      setPassword("");
    }
    catch (error) {
      setLoginError(
        error instanceof Error
          ? error.message
          : "تعذر تسجيل الدخول."
      );
    }
    finally {
      setLoginBusy(false);
    }
  }

  const sessionEndedRef = useRef(false);
  function handleLogout() {
    // A late 401 of a session that has already ended must not end the one that followed it.
    if (sessionEndedRef.current) return;

    // Batch-4 fix (D2): the teacher's local recovery draft (answer keys included) never outlives the session.
    removeRecoveryDraft(
      recoveryTeacherId
    );

    try {
      sessionStorage.removeItem("examBankBuilderToken");
      sessionStorage.removeItem("examBankSessionRole");
      sessionStorage.removeItem("examBankSessionDisplayName");
    }
    catch {
      // Ignore storage failures.
    }

    sessionEndedRef.current = true;
    onSessionEnded();
  }

  return {
    token, loggedIn: Boolean(token), sessionRole, sessionDisplayName, sessionChecking, sessionValidated, retrySessionValidation,
    /** A validated teacher session is ready for teacher-only requests. */
    teacherSessionReady: sessionValidated && !!token && sessionRole === "teacher",
    /** The session-check screen stays while the teacher's shell is on its way (at most TEACHER_SHELL_WAIT_MS). */
    teacherShellPending: teacherShellHoldWanted && !teacherShellHoldTimedOut,
    teacherAccess, retryTeacherAccess, teacherTrial, sessionSchool, schoolBadge, teacherProfile, setTeacherProfile, recoveryTeacherId,
    signInForm: { userCode, setUserCode, password, setPassword, loginError, loginFieldErrors, setLoginFieldErrors, loginBusy },
    apiRequest, handleLogin, handleLogout
  };
}
