import { useEffect, useState } from "react";
import { errorText } from "../userFacingErrors";
import { nameOf } from "../student/studentBagrutView";
import { typedGrade } from "./bagrutSubjectGrade";
import { bagrutApi, needsSecondFactor, type BagrutAttempt, type BagrutSubjectSheet as Sheet, type SaveItem } from "./bagrutApi";

/** The attempt a cell shows and edits: the latest one kept (the server leaves deleted ones out). */
const latest = (attempts: BagrutAttempt[] | undefined): BagrutAttempt | null => (attempts && attempts.length ? attempts[attempts.length - 1] : null);
const cellId = (studentId: string, key: string) => studentId + "|" + key;

/**
 * BGR36 — «بجروتي+»: a SUBJECT TEACHER's sheet (design record §50). Every student of the layer, one column per questionnaire of his
 * subjects, as the server sends it (lib/bagrut/subject-scope.js): the grade kept, and a field to type a new one. «حفظ» sends one
 * `grade.set` per typed cell — the server checks each one is his subject's, and refuses a student whose record moved meanwhile. No plan,
 * no status, no card, nothing of another subject. An archived layer is shown and not written.
 */
export default function BagrutSubjectSheet({ token, cohortId, archived, onFactorNeeded }: {
  token: string; cohortId: string; archived: boolean; onFactorNeeded: () => void;
}) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    let live = true;
    bagrutApi.subjectSheet(token, cohortId).then(s => { if (live) { setSheet(s); setError(""); } }, e => {
      if (!live) return;
      if (needsSecondFactor(e)) onFactorNeeded(); else setError(errorText(e, "تعذّر تحميل علامات موادك."));
    });
    return () => { live = false; };
  }, [token, cohortId, nonce, onFactorNeeded]);

  if (error && !sheet) return <div className="eb-bg-state" role="alert"><p>{error}</p><button type="button" className="eb-button" onClick={() => { setError(""); setNonce(n => n + 1); }}>إعادة المحاولة</button></div>;
  if (!sheet) return <p className="eb-muted" role="status">جارٍ التحميل...</p>;

  const typed = Object.entries(drafts).filter(([, v]) => v.trim() !== "");
  const invalid = typed.filter(([, v]) => typedGrade(v) === null).length;

  async function save() {
    if (!sheet || busy || typed.length === 0) return;
    if (invalid) { setError("العلامة عدد صحيح من 0 إلى 100."); return; }
    const byStudent = new Map<string, SaveItem>();
    for (const room of sheet.homerooms) for (const s of room.students) {
      for (const q of sheet.questionnaires) {
        const text = drafts[cellId(s.userId, q.key)];
        if (text === undefined || text.trim() === "") continue;
        const before = latest(s.record.grades[q.key]);
        const item = byStudent.get(s.userId) || { studentId: s.userId, expectedRev: s.record.rev, ops: [] };
        item.ops.push({ kind: "grade.set", questionnaire: q.key, ...(before ? { attemptId: before.attemptId } : {}), status: "graded", exam: typedGrade(text), magen: before && typeof before.magen === "number" ? before.magen : null, sessionId: before && before.sessionId ? before.sessionId : null });
        byStudent.set(s.userId, item);
      }
    }
    setBusy(true); setError(""); setNote("");
    try {
      const r = await bagrutApi.save(token, { cohortId, scope: "subject" }, [...byStudent.values()]);
      const refused = r.results.filter(x => !x.ok);
      setDrafts(d => Object.fromEntries(Object.entries(d).filter(([k]) => refused.some(x => k.startsWith(x.studentId + "|")))));
      setNote(refused.length ? "حُفظت علامات " + (r.results.length - refused.length) + " طلاب، ولم تُحفظ علامات " + refused.length + " (تغيّر سجلّهم أو ليست من موادك). حدّث وأعد المحاولة." : "حُفظت العلامات.");
      setNonce(n => n + 1);
    } catch (e) {
      if (needsSecondFactor(e)) onFactorNeeded(); else setError(errorText(e, "تعذّر حفظ العلامات."));
    } finally { setBusy(false); }
  }

  const names = sheet.subjects.map(s => nameOf(s.labels, s.subjectId)).join("، ");
  return (
    <div className="eb-bg-report eb-bg-subject-sheet">
      <h2>علامات موادي</h2>
      <p className="eb-muted">{names ? <>المواد: <bdi>{names}</bdi>. </> : null}ترى وتُدخل علامات استمارات موادك فقط، لكل طلاب الطبقة.</p>
      {sheet.questionnaires.length === 0 && <p className="eb-muted">لا استمارات لموادك في القواعد الفعّالة لهذه الطبقة.</p>}
      {error && <p className="eb-bg-error" role="alert">{error}</p>}
      {note && <p className="eb-muted" role="status">{note}</p>}
      {sheet.questionnaires.length > 0 && (
        <div className="eb-bg-scroll" role="region" aria-label="علامات موادي" tabIndex={0}>
          <table className="eb-bg-table is-cards is-entry">
            <caption className="eb-visually-hidden">علامات استمارات موادك لكل طالب في الطبقة</caption>
            <thead><tr><th scope="col" className="eb-bg-sticky">الطالب</th><th scope="col">الصف</th>{sheet.questionnaires.map(q => <th key={q.key} scope="col"><bdi>{nameOf(q.labels, q.key)}</bdi></th>)}</tr></thead>
            <tbody>
              {sheet.homerooms.flatMap(room => room.students.map(s => (
                <tr key={s.userId}>
                  <th scope="row" className="eb-bg-sticky"><bdi>{s.displayName}</bdi></th>
                  <td data-label="الصف"><bdi>{room.name}</bdi></td>
                  {sheet.questionnaires.map(q => {
                    const kept = latest(s.record.grades[q.key]);
                    const id = cellId(s.userId, q.key);
                    const label = "علامة " + s.displayName + " في " + nameOf(q.labels, q.key);
                    return (
                      <td key={q.key} data-label={nameOf(q.labels, q.key)} className="eb-bg-cell is-edit">
                        {archived
                          ? <span>{kept && typeof kept.exam === "number" ? kept.exam : "—"}</span>
                          : <input type="text" className="eb-bg-input" dir="auto" inputMode="numeric" autoComplete="off" aria-label={label} placeholder={kept && typeof kept.exam === "number" ? String(kept.exam) : ""} value={drafts[id] ?? ""}
                              aria-invalid={(drafts[id] !== undefined && drafts[id].trim() !== "" && typedGrade(drafts[id]) === null) || undefined}
                              onChange={e => setDrafts(d => ({ ...d, [id]: e.target.value }))} />}
                      </td>
                    );
                  })}
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      )}
      {!archived && sheet.questionnaires.length > 0 && (
        <p className="eb-bg-actions">
          <button type="button" className="eb-button" disabled={busy || typed.length === 0} onClick={() => void save()}>حفظ ({typed.length})</button>
        </p>
      )}
    </div>
  );
}
