import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { encodeQr, qrPath } from "../owner/qrcode";
import { errorText } from "../userFacingErrors";
import { volunteerApi, type MfaStatus } from "./volunteerApi";

/**
 * TV9 — «تطوعي+»: the volunteer officer's second factor on the screen (design record §5.3; the SAME teacher factor as «بجروتي+»).
 *
 *   SecondFactorGate      before an officer opens the center: the first time, the enrolment (the one-time code the OWNER issued → the
 *                         authenticator's secret → a code → the recovery codes, shown once); afterwards a code per session (4 hours).
 *   SecondFactorCode      the code form itself, also asked in a dialog before a sensitive action (useSecondFactorRetry.tsx).
 *
 * Presentation only: the server alone decides whether a session passed the factor. A code is never kept: the field is cleared after
 * every attempt. A wrong code leaves the teacher signed in (volunteerApi's mfaPost).
 */
const groupSecret = (secret: string) => String(secret || "").replace(/\s+/g, "").replace(/(.{4})/g, "$1 ").trim();

export function SecondFactorCode({ token, onPassed, onCancel, intro }: { token: string; onPassed: () => void; onCancel?: () => void; intro: string }) {
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, [recovery]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const value = code.replace(/\s/g, "");
    if (!recovery && !/^\d{6}$/.test(value)) { setError("أدخل الرمز المكوّن من 6 أرقام."); return; }
    if (recovery && !value) { setError("أدخل رمز الاسترداد."); return; }
    setBusy(true); setError("");
    try {
      await volunteerApi.stepUp(token, recovery ? { recoveryCode: code.trim() } : { code: value });
      setCode("");
      onPassed();
    } catch (e) {
      setCode("");
      setError(errorText(e, "تعذّر التحقق."));
    } finally { setBusy(false); }
  }

  return (
    <form className="eb-vt-factor-form" onSubmit={submit} noValidate aria-label="التحقق بخطوتين">
      <p className="eb-vt-factor-intro">{intro}</p>
      <label className="eb-vt-field">
        <span>{recovery ? "رمز الاسترداد" : "الرمز من تطبيق المصادقة (6 أرقام)"}</span>
        <input ref={input} type="text" dir="ltr" inputMode={recovery ? "text" : "numeric"} autoComplete="one-time-code" maxLength={recovery ? 40 : 7} value={code} onChange={e => setCode(e.target.value)} />
      </label>
      <p className="eb-vt-hint">الرمز الواحد يُقبل مرة واحدة: إن استعملته قبل لحظات فانتظر الرمز التالي.</p>
      {error && <p className="eb-vt-error" role="alert">{error}</p>}
      <div className="eb-vt-actions">
        <button type="submit" className="eb-button is-primary" disabled={busy}>تأكيد</button>
        <button type="button" className="eb-button is-quiet" onClick={() => { setRecovery(r => !r); setCode(""); setError(""); }}>{recovery ? "استعمال رمز التطبيق" : "لا أملك التطبيق الآن: رمز استرداد"}</button>
        {onCancel && <button type="button" className="eb-button" onClick={onCancel}>إلغاء</button>}
      </div>
    </form>
  );
}

function Enrolment({ token, onPassed }: { token: string; onPassed: () => void }) {
  const [enrolmentCode, setEnrolmentCode] = useState("");
  const [secret, setSecret] = useState<{ otpauthUri: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const qr = useMemo(() => { if (!secret) return null; const m = encodeQr(secret.otpauthUri); return { size: m.size + 8, d: qrPath(m, 4) }; }, [secret]);

  async function start(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!enrolmentCode.trim()) { setError("أدخل رمز التسجيل الذي أعطاك إياه مالك المنصة."); return; }
    setBusy(true); setError("");
    try { setSecret(await volunteerApi.enrolStart(token, enrolmentCode.trim())); setEnrolmentCode(""); }
    catch (e) { setError(errorText(e, "تعذّر بدء التسجيل.")); }
    finally { setBusy(false); }
  }
  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const digits = code.replace(/\s/g, "");
    if (!/^\d{6}$/.test(digits)) { setError("أدخل الرمز المكوّن من 6 أرقام."); return; }
    setBusy(true); setError("");
    try { const r = await volunteerApi.enrolConfirm(token, digits); setCode(""); setSecret(null); setRecoveryCodes(r.recoveryCodes); }
    catch (e) { setCode(""); setError(errorText(e, "تعذّر تأكيد الرمز.")); }
    finally { setBusy(false); }
  }

  if (recoveryCodes) {
    return (
      <div className="eb-vt-factor-form" role="group" aria-label="رموز الاسترداد">
        <p className="eb-vt-factor-intro">فُعِّل التحقق بخطوتين. هذه رموز الاسترداد: كل رمز يُستعمل مرة واحدة إن فقدت هاتفك. <strong>تظهر الآن فقط</strong>، فاحفظها في مكان آمن.</p>
        <ol className="eb-vt-recovery" dir="ltr" aria-label="رموز الاسترداد">{recoveryCodes.map(c => <li key={c}><code>{c}</code></li>)}</ol>
        <div className="eb-vt-actions">
          <button type="button" className="eb-button" onClick={() => { void navigator.clipboard?.writeText(recoveryCodes.join("\n")).then(() => setCopied(true), () => setCopied(false)); }}>{copied ? "تم النسخ" : "نسخ الرموز"}</button>
          <button type="button" className="eb-button is-primary" onClick={onPassed}>حفظتها، متابعة</button>
        </div>
      </div>
    );
  }
  if (secret && qr) {
    return (
      <form className="eb-vt-factor-form" onSubmit={confirm} noValidate aria-label="تأكيد تطبيق المصادقة">
        <p className="eb-vt-factor-intro">امسح الرمز بتطبيق المصادقة في هاتفك (أو أدخل المفتاح يدويًّا)، ثم اكتب الرمز الذي يعرضه التطبيق.</p>
        <figure className="eb-vt-qr eb-light-island">
          <svg viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label="رمز QR لتطبيق المصادقة" shapeRendering="crispEdges" focusable="false">
            <rect className="eb-vt-qr-ground" width={qr.size} height={qr.size} /><path className="eb-vt-qr-ink" d={qr.d} />
          </svg>
        </figure>
        <p className="eb-vt-hint">المفتاح: <code dir="ltr">{groupSecret(secret.secret)}</code></p>
        <label className="eb-vt-field">
          <span>الرمز من التطبيق (6 أرقام)</span>
          <input type="text" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={e => setCode(e.target.value)} />
        </label>
        {error && <p className="eb-vt-error" role="alert">{error}</p>}
        <div className="eb-vt-actions"><button type="submit" className="eb-button is-primary" disabled={busy}>تفعيل</button></div>
      </form>
    );
  }
  return (
    <form className="eb-vt-factor-form" onSubmit={start} noValidate aria-label="تسجيل التحقق بخطوتين">
      <p className="eb-vt-factor-intro">مسؤول التطوع يفتح بيانات طلاب المدرسة كلها، لذلك يُطلب منه تحقق بخطوتين (هو نفسه التحقق في «بجروتي+» إن كان مفعَّلًا لك). أدخل <strong>رمز التسجيل</strong> الذي أعطاك إياه مالك المنصة (يُستعمل مرة واحدة).</p>
      <label className="eb-vt-field">
        <span>رمز التسجيل</span>
        <input type="text" dir="ltr" autoComplete="off" maxLength={80} value={enrolmentCode} onChange={e => setEnrolmentCode(e.target.value)} />
      </label>
      {error && <p className="eb-vt-error" role="alert">{error}</p>}
      <div className="eb-vt-actions"><button type="submit" className="eb-button is-primary" disabled={busy}>متابعة</button></div>
    </form>
  );
}

/** Shown instead of a layer until this session passed the factor. `onPassed` reloads what the page may open. */
export function SecondFactorGate({ token, onPassed }: { token: string; onPassed: () => void }) {
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let live = true;
    volunteerApi.mfa(token).then(s => { if (live) { setStatus(s); setError(""); } }, e => { if (live) setError(errorText(e, "تعذّر تحميل حالة التحقق بخطوتين.")); });
    return () => { live = false; };
  }, [token, nonce]);

  if (error) return <div className="eb-vt-state" role="alert"><p>{error}</p><button type="button" className="eb-button" onClick={() => setNonce(n => n + 1)}>إعادة المحاولة</button></div>;
  if (!status) return <p className="eb-muted" role="status">جارٍ التحميل...</p>;
  if (status.locked) return <div className="eb-vt-state" role="alert"><p>محاولات كثيرة خاطئة. أُوقف التحقق ربع ساعة، ثم حاول من جديد.</p><button type="button" className="eb-button" onClick={() => setNonce(n => n + 1)}>تحديث</button></div>;
  return (
    <section className="eb-vt-factor" aria-labelledby="eb-vt-factor-title">
      <h2 id="eb-vt-factor-title">التحقق بخطوتين</h2>
      {status.enrolled
        ? <SecondFactorCode token={token} onPassed={onPassed} intro="لفتح مركز التطوع، أدخل الرمز من تطبيق المصادقة. يبقى التحقق صالحًا لهذه الجلسة أربع ساعات." />
        : <Enrolment token={token} onPassed={onPassed} />}
    </section>
  );
}
