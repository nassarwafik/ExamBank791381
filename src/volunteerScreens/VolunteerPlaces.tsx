import { useEffect, useState, type FormEvent } from "react";
import { errorText } from "../userFacingErrors";
import { SecondFactorCancelled, volunteerApi, type Org, type PlacesView, type Requirement, type StaffPlace } from "./volunteerApi";
import { GRADE, PLACE_STATUS, PLACE_STEPS, PLACE_STEP_LABEL, codeMessage, label, shortDate, whatsappLink } from "./volunteerText";

/**
 * TV9 — «تطوعي+»: the officer's organizations and places (GET /api/volunteer-places; design record §5.5.1, §5.6).
 *   - a place follows its path (مقترح → مقدَّم → قيد الفحص → معتمد …); a student applies only to an approved place (or, under the
 *     center's provisional policy, one under review); rejecting or suspending a place ends its placements;
 *   - the place's requirements are checked and recorded (who, how, when);
 *   - the supervisor's 4-digit code (owner decision ق1: no supervisor account) is shown ONCE after it is issued — only a keyed hash is
 *     stored — with a WhatsApp link the officer sends from their own phone. Issuing a new code replaces the old one at once.
 */
const NOTE_STEPS = new Set(["Rejected", "NeedsInformation", "Suspended"]);
type Issued = { placeName: string; code: string; phone: string };
const EMPTY_ORG: Partial<Org> = { name: "", category: "community", city: "", contactName: "", contactPhone: "", contactEmail: "" };
const EMPTY_PLACE: Partial<StaffPlace> = { name: "", description: "", category: "community", city: "", minGrade: 10, capacity: 5, supervisorName: "", supervisorPhone: "", orgId: "" };

export default function VolunteerPlaces({ token, centerId, run }: { token: string; centerId: string; run: <T>(action: () => Promise<T>) => Promise<T> }) {
  const [view, setView] = useState<PlacesView | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [nonce, setNonce] = useState(0);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [editOrg, setEditOrg] = useState<Partial<Org> | null>(null);
  const [editPlace, setEditPlace] = useState<Partial<StaffPlace> | null>(null);
  const [newReq, setNewReq] = useState<{ title: string; appliesTo: "place" | "application" }>({ title: "", appliesTo: "place" });

  useEffect(() => {
    let live = true;
    volunteerApi.places(token, centerId).then(r => { if (live) { setView(r); setError(""); } }, e => { if (live) setError(errorText(e, "تعذّر تحميل أماكن التطوع.")); });
    return () => { live = false; };
  }, [token, centerId, nonce]);

  async function act<T>(call: () => Promise<T>, done: string | ((r: T) => void)): Promise<boolean> {
    if (busy) return false;
    setBusy(true); setError(""); setNotice("");
    try { const r = await run(call); if (typeof done === "string") setNotice(done); else done(r); setNonce(n => n + 1); return true; }
    catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, "تعذّر تنفيذ الإجراء.")); return false; }
    finally { setBusy(false); }
  }

  if (error && !view) return <div className="eb-vt-state" role="alert"><p>{error}</p><button type="button" className="eb-button" onClick={() => setNonce(n => n + 1)}>إعادة المحاولة</button></div>;
  if (!view) return <p className="eb-muted" role="status">جارٍ التحميل...</p>;
  const cats = Object.entries(view.categories);
  const placeReqs = view.requirements.filter(r => r.appliesTo === "place" && r.active);

  function saveOrg(event: FormEvent) {
    event.preventDefault();
    if (!editOrg || !String(editOrg.name || "").trim()) { setError("اكتب اسم الجهة."); return; }
    void act(() => volunteerApi.saveOrg(token, centerId, editOrg), "حُفظت الجهة.").then(ok => { if (ok) setEditOrg(null); });
  }
  function savePlace(event: FormEvent) {
    event.preventDefault();
    if (!editPlace) return;
    if (!editPlace.orgId) { setError("اختر الجهة التي يتبع لها المكان."); return; }
    if (!String(editPlace.name || "").trim()) { setError("اكتب اسم المكان."); return; }
    const { placeId, orgId, name, description, category, city, minGrade, capacity, supervisorName, supervisorPhone } = editPlace;
    void act(() => volunteerApi.savePlace(token, centerId, { ...(placeId ? { placeId } : {}), orgId, name, description, category, city, minGrade: Number(minGrade), capacity: Number(capacity), supervisorName, supervisorPhone }),
      placeId ? "حُفظ المكان." : "أُضيف المكان وهو الآن «مقدَّم»: افحصه ثم اعتمده.").then(ok => { if (ok) setEditPlace(null); });
  }

  return (
    <div className="eb-vt-page">
      {error && <p className="eb-vt-error" role="alert">{error}</p>}
      {notice && <p className="eb-vt-done" role="status">{notice}</p>}
      {issued && (
        <div className="eb-vt-secret" role="group" aria-label="رمز المشرف">
          <strong>رمز التوقيع لمكان «<bdi>{issued.placeName}</bdi>»</strong>
          <code dir="ltr">{issued.code}</code>
          <span>يظهر الرمز الآن فقط ولا يُحفظ في المنصة. أرسله لمشرف المكان وحده، ولا تعطه لأي طالب. إصدار رمز جديد يُلغي هذا فورًا.</span>
          <div className="eb-vt-actions">
            {issued.phone && <a className="eb-button is-primary" href={whatsappLink(issued.phone, codeMessage(issued.placeName, issued.code))} target="_blank" rel="noopener noreferrer">إرسال للمشرف عبر واتساب</a>}
            <button type="button" className="eb-button" onClick={() => setIssued(null)}>أرسلتُه، أخفِه</button>
          </div>
        </div>
      )}

      <section className="eb-vt-section" aria-labelledby="eb-vt-places-title">
        <div className="eb-vt-tools">
          <h3 id="eb-vt-places-title">أماكن التطوع</h3>
          {!editPlace && <button type="button" className="eb-button" disabled={!view.orgs.length} onClick={() => setEditPlace({ ...EMPTY_PLACE, orgId: view.orgs[0]?.orgId || "" })}>مكان جديد</button>}
        </div>
        {!view.orgs.length && <p className="eb-vt-hint">أضف جهة أولًا (أسفل الصفحة): كل مكان يتبع لجهة.</p>}
        {editPlace && (
          <form className="eb-vt-page" onSubmit={savePlace} aria-label={editPlace.placeId ? "تعديل المكان" : "مكان جديد"} noValidate>
            <div className="eb-vt-grid">
              <label className="eb-vt-field"><span>الجهة</span><select value={editPlace.orgId || ""} onChange={e => setEditPlace({ ...editPlace, orgId: e.target.value })}>{view.orgs.map(o => <option key={o.orgId} value={o.orgId}>{o.name}</option>)}</select></label>
              <label className="eb-vt-field"><span>اسم المكان</span><input type="text" maxLength={120} value={editPlace.name || ""} onChange={e => setEditPlace({ ...editPlace, name: e.target.value })} /></label>
              <label className="eb-vt-field"><span>المجال</span><select value={editPlace.category || "other"} onChange={e => setEditPlace({ ...editPlace, category: e.target.value })}>{cats.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className="eb-vt-field"><span>البلدة</span><input type="text" maxLength={60} value={editPlace.city || ""} onChange={e => setEditPlace({ ...editPlace, city: e.target.value })} /></label>
              <label className="eb-vt-field"><span>أدنى صف</span><select value={editPlace.minGrade || 10} onChange={e => setEditPlace({ ...editPlace, minGrade: Number(e.target.value) })}>{[10, 11, 12].map(g => <option key={g} value={g}>{GRADE[g]}</option>)}</select></label>
              <label className="eb-vt-field"><span>عدد الطلاب</span><input type="number" min={1} max={1000} dir="ltr" value={editPlace.capacity ?? 1} onChange={e => setEditPlace({ ...editPlace, capacity: Number(e.target.value) })} /></label>
              <label className="eb-vt-field"><span>اسم المشرف</span><input type="text" maxLength={80} value={editPlace.supervisorName || ""} onChange={e => setEditPlace({ ...editPlace, supervisorName: e.target.value })} /></label>
              <label className="eb-vt-field"><span>هاتف المشرف</span><input type="tel" dir="ltr" maxLength={20} value={editPlace.supervisorPhone || ""} onChange={e => setEditPlace({ ...editPlace, supervisorPhone: e.target.value })} /></label>
            </div>
            <label className="eb-vt-field"><span>وصف (يراه الطلاب)</span><textarea maxLength={500} value={editPlace.description || ""} onChange={e => setEditPlace({ ...editPlace, description: e.target.value })} /></label>
            <div className="eb-vt-actions">
              <button type="submit" className="eb-button is-primary" disabled={busy}>حفظ المكان</button>
              <button type="button" className="eb-button is-quiet" onClick={() => setEditPlace(null)}>إلغاء</button>
            </div>
          </form>
        )}
        {view.places.length === 0 ? <p className="eb-vt-hint">لا أماكن بعد.</p> : (
          <ul className="eb-vt-list">
            {view.places.map(p => <PlaceCard key={p.placeId} p={p} busy={busy} placeReqs={placeReqs} methods={view.checkMethods} categories={view.categories}
              onEdit={() => setEditPlace({ ...p })}
              onStep={(to, note) => act(() => volunteerApi.placeStep(token, centerId, p.placeId, to, note), r => setNotice("تغيّرت حالة المكان إلى «" + label(PLACE_STATUS, r.status) + "»." + (r.ended ? " أُنهي " + r.ended + " تنسيب." : "")))}
              onCheck={(requirementId, method, note) => act(() => volunteerApi.placeCheck(token, centerId, { placeId: p.placeId, requirementId, method, note }), "سُجّل الفحص.")}
              onIssue={() => act(() => volunteerApi.issueCode(token, centerId, p.placeId), r => setIssued({ placeName: r.placeName, code: r.code, phone: p.supervisorPhone }))} />)}
          </ul>
        )}
      </section>

      <section className="eb-vt-section" aria-labelledby="eb-vt-orgs-title">
        <div className="eb-vt-tools">
          <h3 id="eb-vt-orgs-title">الجهات</h3>
          {!editOrg && <button type="button" className="eb-button" onClick={() => setEditOrg({ ...EMPTY_ORG })}>جهة جديدة</button>}
        </div>
        {editOrg && (
          <form className="eb-vt-page" onSubmit={saveOrg} aria-label={editOrg.orgId ? "تعديل الجهة" : "جهة جديدة"} noValidate>
            <div className="eb-vt-grid">
              <label className="eb-vt-field"><span>اسم الجهة</span><input type="text" maxLength={120} value={editOrg.name || ""} onChange={e => setEditOrg({ ...editOrg, name: e.target.value })} /></label>
              <label className="eb-vt-field"><span>المجال</span><select value={editOrg.category || "other"} onChange={e => setEditOrg({ ...editOrg, category: e.target.value })}>{cats.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className="eb-vt-field"><span>البلدة</span><input type="text" maxLength={60} value={editOrg.city || ""} onChange={e => setEditOrg({ ...editOrg, city: e.target.value })} /></label>
              <label className="eb-vt-field"><span>جهة الاتصال</span><input type="text" maxLength={80} value={editOrg.contactName || ""} onChange={e => setEditOrg({ ...editOrg, contactName: e.target.value })} /></label>
              <label className="eb-vt-field"><span>الهاتف</span><input type="tel" dir="ltr" maxLength={20} value={editOrg.contactPhone || ""} onChange={e => setEditOrg({ ...editOrg, contactPhone: e.target.value })} /></label>
              <label className="eb-vt-field"><span>البريد الإلكتروني</span><input type="email" dir="ltr" maxLength={120} value={editOrg.contactEmail || ""} onChange={e => setEditOrg({ ...editOrg, contactEmail: e.target.value })} /></label>
            </div>
            <div className="eb-vt-actions">
              <button type="submit" className="eb-button is-primary" disabled={busy}>حفظ الجهة</button>
              <button type="button" className="eb-button is-quiet" onClick={() => setEditOrg(null)}>إلغاء</button>
            </div>
          </form>
        )}
        {view.orgs.length === 0 ? <p className="eb-vt-hint">لا جهات بعد.</p> : (
          <ul className="eb-vt-list">
            {view.orgs.map(o => (
              <li key={o.orgId} className="eb-vt-item">
                <div className="eb-vt-item-head"><strong><bdi>{o.name}</bdi></strong><span className="eb-vt-badge">{view.categories[o.category] || o.category}</span></div>
                <p className="eb-vt-hint"><bdi>{[o.city, o.contactName].filter(Boolean).join(" — ")}</bdi>{o.contactPhone && <> — <bdi dir="ltr">{o.contactPhone}</bdi></>}</p>
                <div className="eb-vt-actions"><button type="button" className="eb-vt-link" onClick={() => setEditOrg({ ...o })} aria-label={"تعديل " + o.name}>تعديل</button></div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="eb-vt-section" aria-labelledby="eb-vt-reqs-title">
        <h3 id="eb-vt-reqs-title">المتطلبات والإعدادات</h3>
        <label className="eb-vt-field">
          <span><input type="checkbox" checked={view.allowProvisional} disabled={busy} onChange={e => { const v = e.target.checked; void act(() => volunteerApi.settings(token, centerId, v), v ? "يُسمح الآن بتنسيب مؤقت في مكان قيد الفحص." : "لا تنسيب إلا في مكان معتمد."); }} />
            {" "}السماح بتنسيب مؤقت في مكان مقدَّم أو قيد الفحص (لا تُعتمد ساعاته قبل اعتماد المكان)</span>
        </label>
        <RequirementList title="متطلبات المكان (تُفحص قبل اعتماده)" list={view.requirements.filter(r => r.appliesTo === "place")} busy={busy}
          onToggle={r => act(() => volunteerApi.requirement(token, centerId, { requirementId: r.requirementId, appliesTo: r.appliesTo, title: r.title, active: !r.active }), "حُفظ المتطلب.")} />
        <RequirementList title="متطلبات طلب الطالب (تُفحص قبل قبوله)" list={view.requirements.filter(r => r.appliesTo === "application")} busy={busy}
          onToggle={r => act(() => volunteerApi.requirement(token, centerId, { requirementId: r.requirementId, appliesTo: r.appliesTo, title: r.title, active: !r.active }), "حُفظ المتطلب.")} />
        <form className="eb-vt-tools" aria-label="متطلب جديد" onSubmit={e => { e.preventDefault(); const title = newReq.title.trim(); if (!title) return; void act(() => volunteerApi.requirement(token, centerId, { appliesTo: newReq.appliesTo, title, active: true }), "أُضيف المتطلب.").then(ok => { if (ok) setNewReq({ ...newReq, title: "" }); }); }}>
          <label className="eb-vt-field is-inline"><span>متطلب جديد</span><input type="text" maxLength={120} value={newReq.title} onChange={e => setNewReq({ ...newReq, title: e.target.value })} /></label>
          <label className="eb-vt-field is-inline"><span>يخصّ</span><select value={newReq.appliesTo} onChange={e => setNewReq({ ...newReq, appliesTo: e.target.value as "place" | "application" })}><option value="place">المكان</option><option value="application">طلب الطالب</option></select></label>
          <button type="submit" className="eb-button" disabled={busy || !newReq.title.trim()}>إضافة</button>
        </form>
      </section>
    </div>
  );
}

function RequirementList({ title, list, busy, onToggle }: { title: string; list: Requirement[]; busy: boolean; onToggle: (r: Requirement) => void }) {
  return (
    <div>
      <h4>{title}</h4>
      {list.length === 0 ? <p className="eb-vt-hint">لا متطلبات.</p> : (
        <ul className="eb-vt-list">{list.map(r => (
          <li key={r.requirementId} className="eb-vt-item-head"><span><bdi>{r.title}</bdi> <span className={"eb-vt-badge" + (r.active ? " is-good" : "")}>{r.active ? "فعّال" : "موقوف"}</span></span>
            <button type="button" className="eb-vt-link" disabled={busy} onClick={() => onToggle(r)}>{r.active ? "إيقاف" : "تفعيل"}</button></li>
        ))}</ul>
      )}
    </div>
  );
}

function PlaceCard({ p, busy, placeReqs, methods, categories, onEdit, onStep, onCheck, onIssue }: {
  p: StaffPlace; busy: boolean; placeReqs: Requirement[]; methods: Record<string, string>; categories: Record<string, string>;
  onEdit: () => void; onStep: (to: string, note: string) => void; onCheck: (requirementId: string, method: string, note: string) => void; onIssue: () => void;
}) {
  const [note, setNote] = useState("");
  const [checking, setChecking] = useState("");
  const [method, setMethod] = useState(Object.keys(methods)[0] || "inPerson");
  const [checkNote, setCheckNote] = useState("");
  const done = new Set(p.checks.filter(c => !c.revokedAt).map(c => c.requirementId));
  const missing = placeReqs.filter(r => !done.has(r.requirementId));
  const steps = PLACE_STEPS[p.status] || [];
  return (
    <li className="eb-vt-item" aria-label={"مكان " + p.name}>
      <div className="eb-vt-item-head">
        <strong><bdi>{p.name}</bdi> <small className="eb-vt-hint">— <bdi>{p.orgName}</bdi></small></strong>
        <span className={"eb-vt-badge" + (p.status === "Approved" ? " is-good" : p.status === "Rejected" || p.status === "Suspended" ? " is-bad" : "")}>{label(PLACE_STATUS, p.status)}</span>
      </div>
      <p className="eb-vt-hint">{categories[p.category] || p.category} — <bdi>{p.city || "—"}</bdi> — من الصف {GRADE[p.minGrade]} — {p.seatsTaken}/{p.capacity} طلاب — المشرف: <bdi>{p.supervisorName || "—"}</bdi>{p.supervisorPhone && <> <bdi dir="ltr">{p.supervisorPhone}</bdi></>}</p>
      <p className="eb-vt-hint">{p.hasCode ? "للمكان رمز توقيع (صدر " + shortDate(p.codeIssuedAt) + ")." : "لا رمز توقيع بعد: لا يمكن للمشرف تأكيد الساعات."}</p>
      {placeReqs.length > 0 && (
        <div>
          <span>متطلبات المكان: </span>
          <ul>{placeReqs.map(r => <li key={r.requirementId}><bdi>{r.title}</bdi> — {done.has(r.requirementId) ? "فُحص" : <>لم يُفحص {checking !== r.requirementId && <button type="button" className="eb-vt-link" disabled={busy} onClick={() => { setChecking(r.requirementId); setCheckNote(""); }}>تسجيل الفحص</button>}</>}</li>)}</ul>
        </div>
      )}
      {checking && (
        <form className="eb-vt-tools" aria-label="تسجيل فحص المتطلب" onSubmit={e => { e.preventDefault(); onCheck(checking, method, checkNote.trim()); setChecking(""); }}>
          <label className="eb-vt-field is-inline"><span>طريقة الفحص</span><select value={method} onChange={e => setMethod(e.target.value)}>{Object.entries(methods).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="eb-vt-field is-inline"><span>ملاحظة</span><input type="text" maxLength={300} value={checkNote} onChange={e => setCheckNote(e.target.value)} /></label>
          <button type="submit" className="eb-button" disabled={busy}>حفظ الفحص</button>
          <button type="button" className="eb-button is-quiet" onClick={() => setChecking("")}>إلغاء</button>
        </form>
      )}
      {p.status === "UnderReview" && missing.length > 0 && <p className="eb-vt-warning">لا يُعتمد المكان قبل فحص متطلباته.</p>}
      <div className="eb-vt-tools">
        {steps.length > 0 && <label className="eb-vt-field is-inline"><span>ملاحظة الخطوة (مطلوبة للرفض والإيقاف وطلب المعلومات)</span><input type="text" maxLength={300} value={note} onChange={e => setNote(e.target.value)} /></label>}
        {steps.map(to => <button key={to} type="button" className={"eb-button" + (to === "Approved" ? " is-primary" : "")} disabled={busy || (to === "Approved" && missing.length > 0) || (NOTE_STEPS.has(to) && !note.trim())} onClick={() => { onStep(to, note.trim()); setNote(""); }}>{PLACE_STEP_LABEL[to] || to}</button>)}
      </div>
      <div className="eb-vt-actions">
        <button type="button" className="eb-button" disabled={busy} onClick={onEdit}>تعديل التفاصيل</button>
        {(p.status === "Approved" || p.status === "UnderReview" || p.status === "Submitted") && <button type="button" className="eb-button" disabled={busy} onClick={onIssue}>{p.hasCode ? "رمز جديد للمشرف" : "إصدار رمز للمشرف"}</button>}
      </div>
    </li>
  );
}
