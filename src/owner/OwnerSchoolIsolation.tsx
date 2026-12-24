import { useEffect, useState } from "react";
import { IconWarning } from "../icons";
import { ownerSchoolIsolationApi, type SchoolIsolationMode, type SchoolIsolationObservation, type SchoolIsolationState } from "./ownerApi";
import StepUpPrompt from "./StepUpPrompt";
import Stepper from "../ui/Stepper";
import DataTable, { type DataColumn } from "../ui/DataTable";

/**
 * Tadris+ SK2 (H8-3) — «عزل المدارس» in «المدارس» of the Owner Console (GET /api/owner-schools/isolation, POST …/isolation-mode).
 * Its own lazy chunk (the console loads it only when «المدارس» is opened; teachers and students never download it).
 *   - the mode: «إيقاف» (today: nothing computed) or «مراقبة» (each cross-teacher operation's school decision is recorded; NOTHING is
 *     refused). Switching needs an inline confirmation and a recent second-factor check; the server records it before it happens.
 *   - what observe recorded, read only, in the style of «جاهزية التطبيق»: per operation and teacher pair, «كان سيُرفض» (two different
 *     schools) or «غير معروف» (a side without a known school), with the count and the last time.
 * «التطبيق» is a later phase (H8-5) and the owner's switch: there is no button for it here. The server decides everything; 401 signs out.
 */

const STAGES = [{ id: "off", label: "إيقاف" }, { id: "observe", label: "مراقبة" }, { id: "enforce", label: "تطبيق (مرحلة لاحقة)" }];

const MODE_TEXT: Record<SchoolIsolationMode, string> = {
  off: "إيقاف: لا يُحسب شيء ولا يُسجَّل. كل عملية تعمل كما اليوم.",
  observe: "مراقبة: يُسجَّل ما كان سيُرفض بين المدارس، دون أن يُرفض شيء."
};
const STATE_TEXT: Partial<Record<SchoolIsolationState, string>> = {
  invalid: "إعداد عزل المدارس على الخادم غير صالح، فيُعامل كأنه إيقاف ولا يُسجَّل شيء. اختر الوضع من جديد.",
  unavailable: "تعذّرت قراءة إعداد عزل المدارس، فيُعامل كأنه إيقاف ولا يُسجَّل شيء. حاول لاحقًا."
};
const OPERATION_LABEL: Record<SchoolIsolationObservation["operation"], string> = {
  "shared-enrollment": "تسجيل طالب في صف معلم آخر",
  "class-transfer": "نقل صف إلى معلم آخر",
  "student-transfer": "نقل طالب إلى صف معلم آخر"
};
const OUTCOME_LABEL: Record<SchoolIsolationObservation["outcome"], string> = { "would-refuse": "كان سيُرفض", unknown: "غير معروف" };

type Row = SchoolIsolationObservation & { key: string };

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" });
}

export default function OwnerSchoolIsolation({ token, onSignedOut }: { token: string; onSignedOut: () => void }) {
  const [mode, setMode] = useState<SchoolIsolationMode | null>(null);
  const [state, setState] = useState<SchoolIsolationState>("absent");
  const [rows, setRows] = useState<Row[]>([]);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<SchoolIsolationMode | null>(null);
  const [stepUpFor, setStepUpFor] = useState<SchoolIsolationMode | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let live = true;
    void ownerSchoolIsolationApi.get(token).then(r => {
      if (!live) return;
      if (!r.ok && r.status === 401) { onSignedOut(); return; }
      if (!r.ok) { setLoadError(r.error); return; }
      setLoadError("");
      setMode(r.data.mode);
      setState(r.data.state);
      setRows(r.data.observations.map((o, i) => ({ ...o, key: [o.operation, o.outcome, o.fromTeacher, o.toTeacher, o.fromSchool, o.toSchool, i].join("|") })));
    });
    return () => { live = false; };
  }, [token, nonce, onSignedOut]);

  async function switchTo(next: SchoolIsolationMode) {
    setBusy(true);
    setError("");
    const r = await ownerSchoolIsolationApi.setMode(token, next);
    setBusy(false);
    if (r.ok) { setStepUpFor(null); setConfirm(null); setMode(r.data.mode); setState("ok"); setNonce(n => n + 1); return; }
    if (r.status === 401) { onSignedOut(); return; }
    if (r.code === "STEP_UP_REQUIRED") { setStepUpFor(next); return; }
    setStepUpFor(null);
    setError(r.error);
  }

  // Two schools may share a name (names are never authority): a repeated name is told apart by the end of its id.
  const nameCount = new Map<string, Set<string>>();
  for (const r of rows) for (const [id, name] of [[r.fromSchool, r.fromSchoolName], [r.toSchool, r.toSchoolName]]) {
    if (!name) continue;
    if (!nameCount.has(name)) nameCount.set(name, new Set());
    nameCount.get(name)!.add(id);
  }
  const schoolLabel = (id: string, name: string) => {
    if (id === "unknown") return "بلا مدرسة معروفة";
    if (!name) return "مدرسة غير موجودة";
    return (nameCount.get(name)?.size || 0) > 1 ? name + " (" + id.slice(-4) + ")" : name;
  };
  const teacherLabel = (id: string, name: string) => (id === "unknown" ? "معلم غير معروف" : name || id);
  const side = (teacher: string, teacherName: string, school: string, schoolName: string) => (
    <span className="eb-owner-isolation-side"><strong><bdi>{teacherLabel(teacher, teacherName)}</bdi></strong><small><bdi>{schoolLabel(school, schoolName)}</bdi></small></span>
  );
  const columns: DataColumn<Row>[] = [
    { id: "operation", header: "العملية", cell: r => OPERATION_LABEL[r.operation] },
    { id: "from", header: "من", cell: r => side(r.fromTeacher, r.fromTeacherName, r.fromSchool, r.fromSchoolName) },
    { id: "to", header: "إلى", cell: r => side(r.toTeacher, r.toTeacherName, r.toSchool, r.toSchoolName) },
    { id: "outcome", header: "النتيجة", cell: r => <span className={"eb-owner-isolation-outcome is-" + r.outcome}>{OUTCOME_LABEL[r.outcome]}</span> },
    { id: "count", header: "المرات", cell: r => <bdi>{r.count + " مرة"}</bdi> },
    { id: "last", header: "آخرها", cell: r => <bdi>{formatDate(r.lastAt)}</bdi> }
  ];
  const total = (outcome: SchoolIsolationObservation["outcome"]) => rows.filter(r => r.outcome === outcome).reduce((n, r) => n + r.count, 0);
  const refused = total("would-refuse"), unknown = total("unknown");

  return (
    <section className="eb-owner-panel eb-owner-school-isolation" aria-labelledby="eb-owner-school-isolation-title">
      <div className="eb-owner-panel-head">
        <h2 id="eb-owner-school-isolation-title" className="eb-owner-h2">عزل المدارس</h2>
      </div>
      {mode && <div className="eb-owner-mode-steps"><Stepper label="مراحل عزل المدارس" steps={STAGES} currentId={mode} /></div>}
      {mode === null && !loadError && <p className="eb-owner-hint" role="status">جارٍ التحميل…</p>}
      {loadError && <p className="eb-owner-hint" role="status">تعذر تحميل عزل المدارس: {loadError}</p>}
      {mode && (STATE_TEXT[state]
        ? <p className="auth-error" data-mode={mode} data-state={state}><strong>{STATE_TEXT[state]}</strong></p>
        : <p className="eb-owner-hint" data-mode={mode}><strong>{MODE_TEXT[mode]}</strong></p>)}
      <p className="eb-owner-hint">في هذه المرحلة لا تُرفض أي عملية بسبب المدرسة. التطبيق مرحلة لاحقة، ويحوّله المالك وحده من لوحته.</p>

      {mode && (
        <div className="eb-owner-readiness" role="region" aria-label="ما سجّلته مراقبة عزل المدارس">
          <h3 className="eb-owner-h3">ما سجّلته المراقبة</h3>
          <ul className="eb-owner-checklist">
            <li>
              <span className={"eb-owner-check-mark " + (refused ? "is-info" : "is-ok")} aria-hidden="true">{refused ? "!" : "✓"}</span>
              <span className="eb-owner-check-text">
                <strong>{refused ? "كان سيُرفض: " + refused + " مرة بين مدرستين مختلفتين." : "لم يُسجَّل عبور بين مدرستين مختلفتين."}</strong>
              </span>
            </li>
            <li>
              <span className={"eb-owner-check-mark " + (unknown ? "is-info" : "is-ok")} aria-hidden="true">{unknown ? "?" : "✓"}</span>
              <span className="eb-owner-check-text">
                <strong>{unknown ? "غير معروف: " + unknown + " مرة." : "لا عمليات بمدرسة غير معروفة."}</strong>
                <small>غير معروف: صف أو طالب بلا مدرسة مختومة (أُنشئ قبل ختم المدرسة)، أو معلم بلا مدرسة. لا يُعدّ أبدًا مسموحًا.</small>
              </span>
            </li>
          </ul>
          <div className="eb-owner-mode-actions">
            {mode === "off" && !confirm && <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => setConfirm("observe")}>تشغيل مراقبة عزل المدارس</button>}
            {mode === "observe" && !confirm && <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => setConfirm("off")}>إيقاف مراقبة عزل المدارس</button>}
          </div>
        </div>
      )}

      {confirm && !stepUpFor && (
        <div className="eb-owner-confirm" role="group" aria-label="تأكيد تغيير وضع عزل المدارس">
          <p>{confirm === "observe"
            ? "من العملية التالية يُسجَّل كل تسجيل طالب في صف معلم آخر، وكل نقل صف أو طالب إلى معلم آخر، إذا كانت المدرستان مختلفتين أو كانت إحداهما غير معروفة. لا تُرفض أي عملية، ولا يتغير شيء عند المعلمين والطلاب."
            : "يتوقف التسجيل من العملية التالية. ما سُجّل يبقى في القائمة وفي سجل المالك."}</p>
          <div className="eb-owner-actions">
            <button type="button" className="eb-owner-secondary" disabled={busy} onClick={() => switchTo(confirm)}>
              {confirm === "observe" ? "تأكيد: تشغيل مراقبة عزل المدارس" : "تأكيد: إيقاف مراقبة عزل المدارس"}
            </button>
            <button type="button" className="eb-owner-secondary" onClick={() => setConfirm(null)}>إلغاء</button>
          </div>
        </div>
      )}
      {stepUpFor && <StepUpPrompt token={token} onSignedOut={onSignedOut} onCancel={() => { setStepUpFor(null); setConfirm(null); }} onConfirmed={() => switchTo(stepUpFor)} />}
      {error && <div className="auth-error" role="alert"><IconWarning size={16} aria-hidden="true" />{error}</div>}

      {mode && rows.length > 0 && (
        <div className="eb-owner-observed-table eb-owner-isolation-list">
          {/* On a phone the table scrolls inside this region, reachable by keyboard (axe scrollable-region-focusable). */}
          <div className="eb-owner-isolation-table" role="region" aria-label="جدول ما كان سيُرفض بين المدارس" tabIndex={0}>
            <DataTable caption="ما كان سيُرفض بين المدارس" columns={columns} rows={rows} rowKey={r => r.key} />
          </div>
          <p className="eb-owner-hint">للقراءة فقط. كل سطر عملية حدثت فعلًا ولم تُرفض. راجعها قبل أي تطبيق في مرحلة لاحقة.</p>
        </div>
      )}
    </section>
  );
}
