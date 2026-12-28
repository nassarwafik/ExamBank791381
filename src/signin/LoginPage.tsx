// H2-5 (docs/enterprise-h2-5-page-components.md) — what the page shows before a session: the sign-in page of teachers and students, and the two
// states of a stored session (being checked, could not be checked). Moved out of App.tsx as they were; the session itself is useTeacherSession.
import type { FormEvent } from "react";
import { BRAND_NAME, BRAND_TAGLINE } from "../brand";
import { IconAssignments, IconBook, IconGraduation, IconHeart, IconLock, IconProjects, IconUser, IconWarning } from "../icons";
import type { useTeacherSession } from "../session/useTeacherSession";
import BrandMark from "../ui/BrandMark";
import QrSignInEntry from "../qrLogin/QrSignInEntry";   // Tadris+ QR-2
import InstallSignInEntry from "../pwa/InstallSignInEntry";   // PWA-INSTALL-ALL — «تثبيت التطبيق» on the sign-in page
import AccountTypeSwitch from "./AccountTypeSwitch";   // Tadris+ SIGN-IN-1
import { signInPlatformAndReload } from "../qrLogin/qrSession";

export function SessionCheckPage() {
  return (
    <main className="auth" dir="rtl">
      <div className="auth-form-wrap">
        <section className="auth-card login-card" style={{ margin: "auto", textAlign: "center" }}>
          <h1 className="auth-welcome"><bdi dir="ltr">{BRAND_NAME}</bdi></h1>
          <p className="auth-sub subtitle">جارٍ التحقق من الجلسة…</p>
        </section>
      </div>
    </main>
  );
}

export function SessionRetryPage({ onRetry, checking }: { onRetry: () => void; checking: boolean }) {
  return (
    <main className="auth" dir="rtl">
      <div className="auth-form-wrap">
        <section className="auth-card login-card" style={{ margin: "auto", textAlign: "center" }}>
          <h1 className="auth-welcome"><bdi dir="ltr">{BRAND_NAME}</bdi></h1>
          <p className="auth-sub subtitle">تعذّر التحقق من الجلسة مؤقتًا. جلستك محفوظة، حاول مرة أخرى.</p>
          <button
            type="button"
            className="auth-submit primary-button"
            onClick={onRetry}
            disabled={checking}
          >
            {checking ? "جارٍ التحقق من الجلسة…" : "إعادة المحاولة"}
          </button>
        </section>
      </div>
    </main>
  );
}

export function LoginPage({ form, onSubmit }: { form: ReturnType<typeof useTeacherSession>["signInForm"]; onSubmit: (event: FormEvent) => void }) {
  const { userCode, setUserCode, password, setPassword, loginError, loginFieldErrors, setLoginFieldErrors, loginBusy } = form;
  return (
    <main className="auth" dir="rtl">
      <section className="auth-brand">
        {/* Tadris+ HERO-2 — hero illustration: the platform's MODULES (a report, a book, code, a checked task, the heart of
            «تطوعي+», the cap of «بجروتي+») as soft tiles joined by one path: a column at the far edge and an arc along the top,
            away from the logo's caption and above the kicker at every desktop width (HERO-2.1), under the same glow and rings; it FADES OUT before the lower
            third (mask), so nothing draws across the bottom of the panel; decorative only. Sized by CSS (width 100%, intrinsic
            aspect, clipped by the panel) — deliberately NO preserveAspectRatio: that attribute is the bundle guard's signature for
            lazy learning visuals and must never appear in the initial chunk. UX-R16: the colours come from login-pro.css (the
            purple tokens), never from attributes; the mask's white is luminance, not a colour. */}
        <svg className="auth-net" viewBox="0 0 640 800" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id="auth-net-fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="1" />
              <stop offset=".5" stopColor="#fff" stopOpacity=".6" />
              <stop offset=".82" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <mask id="auth-net-mask"><rect width="640" height="800" fill="url(#auth-net-fade)" /></mask>
            <radialGradient id="auth-net-glow" className="auth-net-glow"><stop offset="0" stopOpacity=".5" /><stop offset="1" stopOpacity="0" /></radialGradient>
          </defs>
          <circle cx="520" cy="110" r="280" fill="url(#auth-net-glow)" />
          <g mask="url(#auth-net-mask)">
            <g className="auth-net-rings" fill="none" strokeOpacity=".07" strokeWidth="1.25">
              <circle cx="520" cy="110" r="90" /><circle cx="520" cy="110" r="165" /><circle cx="520" cy="110" r="240" />
            </g>
            <g className="auth-net-links" fill="none" strokeOpacity=".38" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="2 7">
              <path d="M48 276 Q74 230 48 184" />
              <path d="M48 184 Q22 138 48 92" />
              <path d="M48 92 Q100 36 164 60" />
              <path d="M164 60 Q222 110 272 96" />
              <path d="M272 96 Q324 40 380 60" />
            </g>
            <g className="auth-net-halos" fillOpacity=".16">
              <rect x="16" y="244" width="64" height="64" rx="18" /><rect x="16" y="152" width="64" height="64" rx="18" /><rect x="16" y="60" width="64" height="64" rx="18" />
              <rect x="132" y="28" width="64" height="64" rx="18" /><rect x="240" y="64" width="64" height="64" rx="18" /><rect x="348" y="28" width="64" height="64" rx="18" />
            </g>
            <g className="auth-net-glyphs" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M33 292 V280 M43 292 V268 M53 292 V274 M63 292 V260" />
              <path d="M32 173 Q40 169 48 175 Q56 169 64 173 V197 Q56 193 48 199 Q40 193 32 197 Z M48 175 V199" />
              <path d="M38 82 L28 92 L38 102 M58 82 L68 92 L58 102 M52 78 L44 106" />
              <path d="M151 61 L160 70 L177 51" />
              <path d="M272 109 C260 101 255 93 258 86 C261 79 269 79 272 86 C275 79 283 79 286 86 C289 93 284 101 272 109 Z" />
              <path d="M356 54 L380 42 L404 54 L380 66 Z M366 59 V72 Q380 80 394 72 V59" />
            </g>
            <g className="auth-net-nodes"><circle cx="61" cy="230" r="4" /><circle cx="103" cy="56" r="4" /><circle cx="325" cy="59" r="4" /></g>
            <g className="auth-net-hubs"><circle cx="35" cy="138" r="5.5" /><circle cx="220" cy="94" r="5.5" /></g>
          </g>
        </svg>

        <div className="auth-brand-top">
          <span className="auth-logo" aria-hidden="true"><BrandMark size={52} /></span>
          <div className="auth-logo-text">
            <bdi dir="ltr">{BRAND_NAME}</bdi>
            <small>{BRAND_TAGLINE}</small>
          </div>
        </div>

        <div className="auth-hero">
          <p className="auth-kicker">تعليم · تقييم · متابعة — للمعلم والطالب والمدرسة</p>
          <h2>التعليم المتكامل في منصة واحدة</h2>
          <p className="auth-lead">امتحانات وواجبات، كتب ودروس تفاعلية، مختبرات برمجة، مشاريع صفية وتطوّع، ومتابعة تقدّم كل طالب حتى شهادة البجروت.</p>
          <ul className="auth-points" aria-label="ما تقدّمه المنصة">
            <li><IconAssignments size={16} aria-hidden="true" /><span>امتحانات وواجبات بتصحيح فوري</span></li>
            <li><IconBook size={16} aria-hidden="true" /><span>كتب ودروس تفاعلية ومختبرات برمجة</span></li>
            <li><IconProjects size={16} aria-hidden="true" /><span>مشاريع صفية وتقارير تتابع تقدّم كل طالب</span></li>
            <li><IconHeart size={16} aria-hidden="true" /><span>تطوعي+: ساعات التطوع وأماكنه ومشاريعه المجتمعية</span></li>
            <li><IconGraduation size={16} aria-hidden="true" /><span>بجروتي+: متابعة استحقاق شهادة البجروت</span></li>
          </ul>
          <div className="auth-features login-role-note">
            <span className="auth-feature">
              <IconUser size={16} aria-hidden="true" /> معلم
            </span>

            <span className="auth-feature">
              <IconGraduation size={16} aria-hidden="true" /> طالب
            </span>
          </div>
        </div>
      </section>

      <div className="auth-form-wrap">
        <section className="auth-card login-card">
          <AccountTypeSwitch current="platform" />   {/* Tadris+ SIGN-IN-1 — one sign-in screen for every account */}
          <h1 className="auth-welcome"><bdi dir="ltr">{BRAND_NAME}</bdi></h1>
          <p className="auth-sub subtitle">
            منصة التعليم المتكامل للمعلم والطالب
          </p>

          <form className="auth-form" onSubmit={onSubmit}>
            <label className="auth-field">
              <span>كود المستخدم</span>
              <div className="auth-input">
                <IconUser size={18} />
                <input
                  type="text"
                  value={userCode}
                  onChange={event => {
                    setUserCode(event.target.value);
                    if (loginFieldErrors.userCode) setLoginFieldErrors(f => ({ ...f, userCode: false }));
                  }}
                  placeholder="أدخل كود المستخدم"
                  autoComplete="username"
                  aria-invalid={loginFieldErrors.userCode && loginError ? true : undefined}
                  aria-describedby={loginFieldErrors.userCode && loginError ? "auth-login-error" : undefined}
                />
              </div>
            </label>

            <label className="auth-field">
              <span>كلمة المرور</span>
              <div className="auth-input">
                <IconLock size={18} />
                <input
                  type="password"
                  value={password}
                  onChange={event => {
                    setPassword(event.target.value);
                    if (loginFieldErrors.password) setLoginFieldErrors(f => ({ ...f, password: false }));
                  }}
                  placeholder="أدخل كلمة المرور"
                  autoComplete="current-password"
                  aria-invalid={loginFieldErrors.password && loginError ? true : undefined}
                  aria-describedby={loginFieldErrors.password && loginError ? "auth-login-error" : undefined}
                />
              </div>
            </label>

            {loginError && (
              <div id="auth-login-error" className="auth-error error-message" role="alert">
                <IconWarning size={16} aria-hidden="true" />
                {loginError}
              </div>
            )}

            <button
              type="submit"
              className="auth-submit primary-button"
              disabled={loginBusy}
            >
              {loginBusy ? "جارٍ الدخول..." : "دخول"}
            </button>
          </form>

          <QrSignInEntry ns="platform" onSignedIn={signInPlatformAndReload} />
          {/* PWA-INSTALL-ALL — every account type can install from here (teachers and the owner had no install control). */}
          <InstallSignInEntry />

          <p className="auth-note login-note">
            نفس شاشة الدخول للمعلم والطالب
          </p>
        </section>
      </div>
    </main>
  );
}
