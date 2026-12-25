import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import "../ui/kit.css";
import "./owner.css";
import { BRAND_NAME } from "../brand";
import BrandMark from "../ui/BrandMark";
import ThemeSwitch from "../ui/ThemeSwitch";
import { DARK_MODE_RELEASED } from "../ui/themePreference";
import { IconKey, IconLock, IconLogout, IconUser, IconWarning, IconRefresh, IconPlus } from "../icons";
import { ownerApi, readOwnerToken, writeOwnerToken, clearOwnerToken, type BootstrapState, type OwnerSessionView } from "./ownerApi";
import { ownerViewFromHash, ownerTeacherFromHash, ownerDashboardFromHash, ownerSectionHash, ownerTeacherHash, ownerTeacherDashboardHash, OWNER_HOME_HASH, OWNER_SETUP_HASH, type OwnerSection, type OwnerView } from "./ownerRoute";
import { lazyWithRetry } from "../lazyWithRetry";
import SubNav from "../ui/SubNav";
import OwnerSetup from "./OwnerSetup";
import RecoveryCodes from "./RecoveryCodes";
import OwnerTeachers from "./OwnerTeachers";
import OwnerTeacherDetails from "./OwnerTeacherDetails";
import OwnerAccessMode from "./OwnerAccessMode";
import OwnerSchools from "./OwnerSchools";
import OwnerBagrut from "./OwnerBagrut";
import OwnerVolunteer from "./OwnerVolunteer";
import OwnerCourses from "./OwnerCourses";
import OwnerLibrary from "./OwnerLibrary";   // Tadris+ P6-D
import OwnerLegacyClasses from "./OwnerLegacyClasses";   // Tadris+ P9-A2
import OwnerTeacherWorkspace from "./OwnerTeacherWorkspace";
import OwnerLoginHero from "./OwnerLoginHero";   // Tadris+ P10-B
import OwnerCredentials from "./OwnerCredentials";   // Tadris+ P10-C
import OwnerOverview from "./OwnerOverview";         // UX-O1
import OwnerAccountMenu from "./OwnerAccountMenu";   // UX-O3
import QrSignInEntry from "../qrLogin/QrSignInEntry";   // Tadris+ QR-2 — the owner's own QR sign-in (owner namespace)
import InstallSignInEntry from "../pwa/InstallSignInEntry";   // PWA-INSTALL-ALL — «تثبيت التطبيق» on the owner sign-in page
import AccountTypeSwitch from "../signin/AccountTypeSwitch";   // Tadris+ SIGN-IN-1
// Owner teacher dashboard — «لوحة البيانات» (full screen) is its own lazy chunk: the console never downloads it until it is opened.
const OwnerTeacherDashboard = lazy(lazyWithRetry(() => import("./OwnerTeacherDashboard"), "owner-teacher-dashboard"));
// Tadris+ SK2 (H8-3) — «عزل المدارس» (the school-isolation mode and what observe recorded) is its own lazy chunk under «المدارس».
const OwnerSchoolIsolation = lazy(lazyWithRetry(() => import("./OwnerSchoolIsolation"), "owner-school-isolation"));

/**
 * Tadris+ P1-A2 — the platform owner's area (lazy chunk, `#/owner`). Owner decisions D3–D5.
 *   - Sign-in: username + password + the authenticator code (or a recovery code) → a 2-hour owner session.
 *   - Setup (`#/owner/setup`): offered only while the server says the one-time bootstrap is open.
 *   - Home: who is signed in, session expiry, recovery codes left, sign out, end every session, new recovery codes.
 *   - Tadris+ P4-A — the Owner Console: a side menu of sections, each at its own address (#/owner, #/owner/teachers,
 *     #/owner/access), so a reload or a shared link opens the same section.
 *   - Tadris+ P4-B1 — one teacher's page at #/owner/teachers/<accountId> (inside «المعلمون»).
 *   - Tadris+ P4-C — «المدارس» at #/owner/schools: school identities (name + logo) and which teachers belong to each.
 *   - Tadris+ P6-D — «بنك الامتحانات» at #/owner/exams: who sees each library exam (every teacher, or a chosen group).
 * The browser never decides access: every view comes from the server's answer, and a 401 always returns to sign-in.
 */
type Boot = { kind: "loading" } | { kind: "error"; message: string } | { kind: "signed-out"; bootstrap: BootstrapState } | { kind: "signed-in"; token: string; view: OwnerSessionView };

/** The server decides what this page shows: a stored token is re-validated; 401 drops it; any other failure is an error. */
async function resolveBoot(): Promise<Boot> {
  const token = readOwnerToken();
  if (token) {
    const s = await ownerApi.session(token);
    if (s.ok) return { kind: "signed-in", token, view: s.data };
    if (s.status === 401) clearOwnerToken();
    else return { kind: "error", message: s.error };
  }
  const b = await ownerApi.bootstrapState();
  if (!b.ok) return { kind: "error", message: b.error };
  return { kind: "signed-out", bootstrap: b.data.state };
}

export default function OwnerApp() {
  const [boot, setBoot] = useState<Boot>({ kind: "loading" });
  const [route, setRouteView] = useState<{ view: OwnerView; teacherId: string | null; dashboard: boolean }>(() => ({ view: ownerViewFromHash(), teacherId: ownerTeacherFromHash(), dashboard: ownerDashboardFromHash() }));
  const setRoute = (view: OwnerView, teacherId: string | null = null, dashboard = false) => setRouteView({ view, teacherId, dashboard });

  useEffect(() => {
    const onHash = () => setRouteView({ view: ownerViewFromHash(), teacherId: ownerTeacherFromHash(), dashboard: ownerDashboardFromHash() });
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const load = useCallback(() => {
    setBoot({ kind: "loading" });
    void resolveBoot().then(setBoot);
  }, []);

  useEffect(() => {
    let live = true;
    void resolveBoot().then(next => { if (live) setBoot(next); });
    return () => { live = false; };
  }, []);

  const goHome = () => { if (window.location.hash !== OWNER_HOME_HASH) window.location.hash = OWNER_HOME_HASH; setRoute("home"); };

  let body;
  let account: ReactNode = null;   // UX-O3 — the header account menu, once signed in
  if (boot.kind === "loading") body = <section className="auth-card eb-owner-card"><p className="auth-sub" role="status">جارٍ التحميل…</p></section>;
  else if (boot.kind === "error") body = (
    <section className="auth-card eb-owner-card">
      <h1 className="auth-welcome">تعذر الوصول إلى الخادم</h1>
      <div className="auth-error" role="alert"><IconWarning size={16} aria-hidden="true" />{boot.message}</div>
      <button type="button" className="auth-submit" onClick={load}><IconRefresh size={16} aria-hidden="true" /> إعادة المحاولة</button>
    </section>
  );
  else if (boot.kind === "signed-in") {
    const section: OwnerSection = route.view === "teachers" || route.view === "access" || route.view === "schools" || route.view === "courses" || route.view === "exams" || route.view === "legacy" || route.view === "bagrut" || route.view === "volunteer" ? route.view : "home";   // P9-A2: legacy
    const go = (h: string, view: OwnerView, teacherId: string | null = null, dashboard = false) => { if (window.location.hash !== h) window.location.hash = h; setRoute(view, teacherId, dashboard); };
    const signedOut = () => { clearOwnerToken(); load(); };
    account = <OwnerAccountMenu token={boot.token} view={boot.view} onAccount={() => go(ownerSectionHash("home"), "home")} onSignedOut={signedOut} />;
    body = section === "teachers" && route.teacherId && route.dashboard ? (
      <Suspense fallback={<p className="eb-owner-hint" role="status">جارٍ تحميل لوحة البيانات…</p>}>
        <OwnerTeacherDashboard key={route.teacherId} token={boot.token} accountId={route.teacherId} onSignedOut={signedOut} onBack={() => go(ownerSectionHash("teachers"), "teachers")} />
      </Suspense>
    ) : <OwnerConsole token={boot.token} view={boot.view} section={section} teacherId={section === "teachers" ? route.teacherId : null}
      onSection={next => go(ownerSectionHash(next), next)} onTeacher={id => go(ownerTeacherHash(id), "teachers", id)} onDashboard={id => go(ownerTeacherDashboardHash(id), "teachers", id, true)}
      onSignedOut={signedOut} onView={view => setBoot({ kind: "signed-in", token: boot.token, view })}
      onToken={async next => {   // Tadris+ P10-C — this device's new session after a credential change
        writeOwnerToken(next);
        const s = await ownerApi.session(next);
        if (s.ok) setBoot({ kind: "signed-in", token: next, view: s.data });
        else { clearOwnerToken(); load(); }
      }} />;
  }
  else if (route.view === "setup" && boot.bootstrap === "open") body = <OwnerSetup onDone={() => { goHome(); load(); }} />;
  else {
    // Tadris+ P10-B — the sign-in page takes the main sign-in page's split layout: the owner's illustrated brand panel beside
    // the form (the form, its fields and what the server checks are unchanged).
    return (
      <main className="eb-owner-page" dir="rtl">
        <div className="auth eb-owner-auth">
          <OwnerLoginHero />
          <div className="auth-form-wrap eb-owner-auth-form">
            {DARK_MODE_RELEASED && <div className="eb-owner-auth-tools"><ThemeSwitch /></div>}
            <OwnerLogin bootstrap={boot.bootstrap} onSignedIn={(token) => { writeOwnerToken(token); goHome(); load(); }} />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="eb-owner-page" dir="rtl">
      <header className="eb-owner-top">
        <span className="eb-owner-brand"><BrandMark size={32} /><bdi dir="ltr">{BRAND_NAME}</bdi><span className="eb-owner-tag">مالك المنصة</span></span>
        <span className="eb-owner-top-tools">
          {DARK_MODE_RELEASED && <ThemeSwitch />}
          {account}
        </span>
      </header>
      <div className="eb-owner-body">{body}</div>
    </main>
  );
}

function OwnerLogin({ bootstrap, onSignedIn }: { bootstrap: BootstrapState; onSignedIn: (token: string) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const second = code.trim();
    if (!username.trim() || !password || !second) { setError("اسم المستخدم وكلمة المرور ورمز التحقق مطلوبة."); return; }
    setBusy(true);
    setError("");
    const r = await ownerApi.login(useRecovery ? { username: username.trim(), password, recoveryCode: second } : { username: username.trim(), password, code: second.replace(/\s/g, "") });
    setBusy(false);
    if (!r.ok) { setError(r.error); setCode(""); return; }
    setPassword("");
    onSignedIn(r.data.token);
  }

  return (
    <section className="auth-card eb-owner-card" aria-labelledby="eb-owner-login-title">
      <AccountTypeSwitch current="owner" />   {/* Tadris+ SIGN-IN-1 — the same «نوع الحساب» switch as the main sign-in page */}
      <h1 id="eb-owner-login-title" className="auth-welcome">دخول مالك المنصة</h1>
      <p className="auth-sub">دخول حساب مالك المنصة. المعلمون والطلاب يختارون «معلم أو طالب» أعلاه.</p>
      <form className="auth-form" onSubmit={submit} noValidate>
        <label className="auth-field">
          <span>اسم المستخدم</span>
          <div className="auth-input"><IconUser size={18} />
            <input type="text" value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" spellCheck={false} dir="ltr" aria-describedby={error ? "eb-owner-login-error" : undefined} />
          </div>
        </label>
        <label className="auth-field">
          <span>كلمة المرور</span>
          <div className="auth-input"><IconLock size={18} />
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" />
          </div>
        </label>
        <label className="auth-field">
          <span>{useRecovery ? "رمز الاسترداد" : "رمز التحقق من التطبيق"}</span>
          <div className="auth-input"><IconKey size={18} />
            {useRecovery
              ? <input type="text" value={code} onChange={e => setCode(e.target.value)} autoComplete="off" spellCheck={false} dir="ltr" placeholder="XXXX-XXXX-XXXX" />
              : <input type="text" value={code} onChange={e => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={7} dir="ltr" />}
          </div>
        </label>
        <button type="button" className="eb-owner-link" onClick={() => { setUseRecovery(v => !v); setCode(""); }}>
          {useRecovery ? "استخدم رمز تطبيق المصادقة" : "فقدت الهاتف؟ استخدم رمز استرداد"}
        </button>
        {error && <div id="eb-owner-login-error" className="auth-error" role="alert"><IconWarning size={16} aria-hidden="true" />{error}</div>}
        <button type="submit" className="auth-submit" disabled={busy}>{busy ? "جارٍ الدخول…" : "دخول"}</button>
      </form>
      <QrSignInEntry ns="owner" onSignedIn={s => onSignedIn(s.token)} />
      <InstallSignInEntry />
      {bootstrap === "open" && <p className="auth-note"><a className="eb-owner-link" href={OWNER_SETUP_HASH}>تأسيس حساب المالك لأول مرة</a></p>}
    </section>
  );
}

type Pending = "revoke-all" | "recovery-codes" | null;

const SECTIONS: { id: OwnerSection; label: string }[] = [
  { id: "home", label: "نظرة عامة" },
  { id: "teachers", label: "المعلمون" },
  { id: "access", label: "الصلاحيات" },
  { id: "schools", label: "المدارس" },
  { id: "courses", label: "المقررات" },
  { id: "exams", label: "بنك الامتحانات" },
  { id: "legacy", label: "البيانات القديمة" },   // Tadris+ P9-A2
  { id: "bagrut", label: "بجروتي+" },             // BGR5
  { id: "volunteer", label: "تطوعي+" }            // TV1
];

/** Tadris+ P4-A — the console layout: the side menu (a named <nav>, the current section marked) and the section itself. */
function OwnerConsole({ token, view, section, teacherId, onSection, onTeacher, onDashboard, onSignedOut, onView, onToken }: { token: string; view: OwnerSessionView; section: OwnerSection; teacherId: string | null; onSection: (s: OwnerSection) => void; onTeacher: (accountId: string) => void; onDashboard: (accountId: string) => void; onSignedOut: () => void; onView: (v: OwnerSessionView) => void; onToken: (token: string) => Promise<void> }) {
  // UX-O1 — «إضافة معلم» / «معلم تجريبي» on «نظرة عامة» open the same wizard of «المعلمون» (one hand-off, then cleared).
  const [createIntent, setCreateIntent] = useState<"permanent" | "trial" | null>(null);
  const addTeacher = (kind: "permanent" | "trial") => { setCreateIntent(kind); onSection("teachers"); };
  // UX-O1 — on a phone the section menu is a horizontal bar: keep the current section in view by scrolling the BAR only (never
  // the page). On a wider screen the menu does not overflow and nothing moves.
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = navRef.current?.querySelector<HTMLElement>(".eb-subnav");
    const current = bar?.querySelector<HTMLElement>("[aria-current='page']");
    if (!bar || !current || bar.scrollWidth <= bar.clientWidth || typeof bar.scrollBy !== "function") return;
    const b = bar.getBoundingClientRect(), c = current.getBoundingClientRect();
    if (c.left < b.left) bar.scrollBy({ left: c.left - b.left - 12 });
    else if (c.right > b.right) bar.scrollBy({ left: c.right - b.right + 12 });
  }, [section]);
  return (
    <div className="eb-owner-console">
      <aside className="eb-owner-console-nav" ref={navRef}>
        <SubNav label="أقسام لوحة المالك" groups={[{ items: SECTIONS.map(s => ({ id: s.id, label: s.label })) }]} currentId={section} onSelect={id => onSection(id as OwnerSection)} />
      </aside>
      <div className="eb-owner-console-main">
        {section === "home" && <OwnerHome token={token} view={view} onSignedOut={onSignedOut} onView={onView} onSection={onSection} onToken={onToken} onAddTeacher={addTeacher} />}
        {section === "teachers" && !teacherId && <OwnerTeachers token={token} onSignedOut={onSignedOut} onOpen={onTeacher} onDashboard={onDashboard} startCreate={createIntent} onCreateStarted={() => setCreateIntent(null)} />}
        {section === "teachers" && teacherId && <OwnerTeacherDetails key={teacherId} token={token} accountId={teacherId} onSignedOut={onSignedOut} onBack={() => onSection("teachers")} />}
        {section === "access" && <OwnerAccessMode token={token} onSignedOut={onSignedOut} />}
        {section === "schools" && <OwnerSchools token={token} onSignedOut={onSignedOut} />}
        {section === "schools" && <Suspense fallback={null}><OwnerSchoolIsolation token={token} onSignedOut={onSignedOut} /></Suspense>}
        {section === "courses" && <OwnerCourses token={token} onSignedOut={onSignedOut} />}
        {section === "exams" && <OwnerLibrary token={token} onSignedOut={onSignedOut} />}
        {section === "legacy" && <OwnerLegacyClasses token={token} onSignedOut={onSignedOut} />}
        {section === "bagrut" && <OwnerBagrut token={token} onSignedOut={onSignedOut} />}
        {section === "volunteer" && <OwnerVolunteer token={token} onSignedOut={onSignedOut} />}
      </div>
    </div>
  );
}

function OwnerHome({ token, view, onSignedOut, onView, onSection, onToken, onAddTeacher }: { token: string; view: OwnerSessionView; onSignedOut: () => void; onView: (v: OwnerSessionView) => void; onSection: (s: OwnerSection) => void; onToken: (token: string) => Promise<void>; onAddTeacher: (kind: "permanent" | "trial") => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stepUpFor, setStepUpFor] = useState<Pending>(null);
  const [stepCode, setStepCode] = useState("");
  const [newCodes, setNewCodes] = useState<string[] | null>(null);
  const stepInput = useRef<HTMLInputElement>(null);
  useEffect(() => { if (stepUpFor) stepInput.current?.focus(); }, [stepUpFor]);

  const expires = new Date(view.session.expiresAt);
  const expiresText = Number.isNaN(expires.getTime()) ? "" : expires.toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" });

  async function signOut() {
    setBusy(true);
    await ownerApi.logout(token);          // the session ends on the server; locally it ends either way
    setBusy(false);
    onSignedOut();
  }

  async function run(action: Exclude<Pending, null>) {
    setBusy(true);
    setError("");
    const r = action === "revoke-all" ? await ownerApi.revokeAll(token) : await ownerApi.regenerateRecoveryCodes(token);
    setBusy(false);
    if (r.ok) {
      setStepUpFor(null);
      if (action === "revoke-all") { onSignedOut(); return; }
      const codes = (r.data as { recoveryCodes?: string[] }).recoveryCodes || [];
      setNewCodes(codes);
      const s = await ownerApi.session(token);
      if (s.ok) onView(s.data);
      return;
    }
    if (r.status === 401) { onSignedOut(); return; }
    if (r.code === "STEP_UP_REQUIRED") { setStepUpFor(action); return; }
    setError(r.error);
  }

  async function confirmStepUp(event: FormEvent) {
    event.preventDefault();
    if (!stepUpFor || busy) return;
    const digits = stepCode.replace(/\s/g, "");
    if (!/^\d{6}$/.test(digits)) { setError("أدخل الرمز المكوّن من 6 أرقام."); return; }
    setBusy(true);
    setError("");
    const r = await ownerApi.stepUp(token, { code: digits });
    setBusy(false);
    setStepCode("");
    if (!r.ok) { if (r.status === 401 && r.code !== "TOTP_INVALID") { onSignedOut(); return; } setError(r.error); return; }
    onView(r.data);
    await run(stepUpFor);
  }

  const [today] = useState(() => new Date().toLocaleDateString("ar", { weekday: "long", day: "numeric", month: "long", year: "numeric" }));

  // UX-O1 — «نظرة عامة»: the numbers and «يحتاج انتباهك» (OwnerOverview), with the owner's own account beside them. Every control of
  // the account is the one it was (sign-out, recovery codes, ending every session, password and authenticator, the teacher workspace).
  const account = (
    <>
      <section className="eb-owner-panel" aria-labelledby="eb-owner-quick-title">
        <h2 id="eb-owner-quick-title" className="eb-owner-h2">إجراءات سريعة</h2>
        <div className="eb-owner-quick">
          <button type="button" className="eb-owner-secondary" onClick={() => onSection("schools")}><IconPlus size={16} aria-hidden="true" /> إضافة مدرسة</button>
          <button type="button" className="eb-owner-secondary" onClick={() => onSection("access")}>الصلاحيات</button>
          <button type="button" className="eb-owner-secondary" onClick={() => onSection("exams")}>بنك الامتحانات</button>
        </div>
      </section>

      <section className="eb-owner-panel eb-owner-account" aria-labelledby="eb-owner-account-title">
        <h2 id="eb-owner-account-title" className="eb-owner-h2">حسابك وأمانه</h2>
        <p className="eb-owner-hint">أنت داخل بحساب مالك المنصة (<bdi dir="ltr">{view.owner.username}</bdi>).{expiresText && <> تنتهي الجلسة عند الساعة <bdi>{expiresText}</bdi>.</>}</p>
        <p className="eb-owner-hint">رموز الاسترداد المتبقية: <strong>{view.recoveryCodesRemaining}</strong> من 10.</p>
        {newCodes && (
          <div className="eb-owner-notice">
            <p>رموز الاسترداد الجديدة (القديمة لم تعد صالحة). احفظها الآن — لن تُعرض مرة أخرى:</p>
            <RecoveryCodes codes={newCodes} ownerLabel={view.owner.username} />
          </div>
        )}
        <div className="eb-owner-actions">
          <button type="button" className="eb-owner-secondary" onClick={() => run("recovery-codes")} disabled={busy}>توليد رموز استرداد جديدة</button>
          <button type="button" className="eb-owner-secondary eb-owner-danger" onClick={() => run("revoke-all")} disabled={busy}>إنهاء كل الجلسات على كل الأجهزة</button>
        </div>
        {stepUpFor && (
          <form className="eb-owner-stepup" onSubmit={confirmStepUp} noValidate>
            <label className="auth-field">
              <span>هذا الإجراء حساس. أدخل رمز التحقق من التطبيق للمتابعة:</span>
              <div className="auth-input"><IconKey size={18} />
                <input ref={stepInput} type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={7} value={stepCode} onChange={e => setStepCode(e.target.value)} dir="ltr" />
              </div>
            </label>
            <div className="eb-owner-actions">
              <button type="submit" className="auth-submit" disabled={busy}>تأكيد</button>
              <button type="button" className="eb-owner-secondary" onClick={() => { setStepUpFor(null); setStepCode(""); setError(""); }}>إلغاء</button>
            </div>
          </form>
        )}
        {error && <div className="auth-error" role="alert"><IconWarning size={16} aria-hidden="true" />{error}</div>}
        <OwnerCredentials token={token} username={view.owner.username} onToken={onToken} onSignedOut={onSignedOut} />
        <button type="button" className="eb-owner-secondary" onClick={signOut} disabled={busy}><IconLogout size={16} aria-hidden="true" /> تسجيل الخروج</button>
      </section>

      {/* Tadris+ P4-D — owner decision D19: the owner's own teacher workspace, one click away. */}
      <OwnerTeacherWorkspace token={token} onSignedOut={onSignedOut} />
    </>
  );

  return (
    <section className="eb-owner-home" aria-labelledby="eb-owner-home-title">
      <header className="eb-owner-home-head">
        <div>
          <h1 id="eb-owner-home-title" className="eb-owner-page-title">أهلًا، <bdi>{view.owner.displayName}</bdi></h1>
          <p className="eb-owner-hint">نظرة عامة على المنصة · {today}</p>
        </div>
        <div className="eb-owner-actions">
          <button type="button" className="eb-owner-secondary" onClick={() => onAddTeacher("trial")}><IconPlus size={16} aria-hidden="true" /> معلم تجريبي</button>
          <button type="button" className="eb-owner-primary" onClick={() => onAddTeacher("permanent")}><IconPlus size={16} aria-hidden="true" /> إضافة معلم</button>
        </div>
      </header>
      <OwnerOverview token={token} onSignedOut={onSignedOut} onSection={onSection} aside={account} />
    </section>
  );
}
