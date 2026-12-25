import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { errorText } from "../userFacingErrors";
import { MAX_FILE_BYTES, readXlsxWorkbook, type XlsxGrid } from "../reports/xlsxRead";
import type { CompiledRules } from "../bagrut/engine";
import { analyzeWorkbook, gridProblems, type WorkbookAnalysis } from "../bagrut/import/workbook";
import { SecondFactorCancelled, bagrutApi, type ImportApplied, type ImportApproval, type ImportBatch, type ImportPreview, type ImportReverted, type ImportRevertCounts, type ImportRowState } from "./bagrutApi";
import { useSecondFactorRetry } from "./useSecondFactorRetry";
import { IMPORT_STATE_LABEL, findingText, questionnaireName, subjectName, whenText } from "./bagrutText";

/**
 * BGR5 — «بجروتي+»: importing a class workbook from Excel (design record §6, §18, §19). The layer coordinator only.
 *
 *   1. the FILE is read here, in the browser: it is never uploaded or stored. What is sent is its grid of cells;
 *   2. the coordinator says which homeroom class each sheet is (a class name is free text: nothing is guessed from it);
 *   3. «معاينة»: the SERVER's report — every defect of the workbook, every final it shows that is not the engine's, and what each
 *      line would do. Nothing of a student is written yet;
 *   4. «تطبيق»: the report the coordinator saw, with a fresh second factor. A line of another homeroom class and a value that
 *      contradicts a manual entry are imported only when ticked here. Applying the same file again changes nothing.
 *
 * BGR41 — on a layer where the owner turned on a second coordinator's approval, «تطبيق» only sends a REQUEST (nothing is written);
 * another coordinator sees it under «الاستيرادات السابقة» and approves it (fresh second factor) or declines it; its author can withdraw
 * it. The approval applies the acceptances of the request; the server decides every step (the buttons only reflect it).
 *
 * BGR42 — «تراجع عن هذا الاستيراد» on an applied batch puts back every value it wrote that is still the student's (new changes in
 * the log); a value changed since is kept and counted. Confirmed here first; on a two-person layer it is a request like an application.
 *
 * The student's name beside a line comes from the file on this screen; the server's report and its batch hold neither a name nor an
 * identity number.
 */
const STATE_ORDER: ImportRowState[] = ["ready", "otherClass", "noStudentInLayer", "duplicateIdentity", "identityInvalid", "sheetNotMapped"];
const BATCH_STATUS: Record<ImportBatch["status"], string> = { previewed: "معاينة فقط", applying: "قيد التطبيق", applied: "طُبِّق" };
/** BGR21: at most this many requests for one application (2000 lines at the server's smallest slice is far below it). */
const MAX_SLICES = 200;
/** BGR41 — what a request says, for the coordinator who sees it. */
const approvalText = (a: ImportApproval) => (a.expired
  ? "انتهت مدة طلب التطبيق (" + whenText(a.expiresAt) + ")."
  : "بانتظار موافقة مركّز ثانٍ حتى " + whenText(a.expiresAt) + ": " + a.students + " طالب" + (a.otherClass ? "، منهم " + a.otherClass + " من صف آخر" : "") + (a.conflicts ? "، و" + a.conflicts + " قيمة تخالف إدخالًا يدويًّا" : "") + ".");
/** BGR42 — what a revert did (or is doing). */
const revertText = (status: "reverting" | "reverted", c: ImportRevertCounts) => (status === "reverted" ? "تُرُوجع عن الاستيراد: " : "التراجع جارٍ: ")
  + c.reverted + " قيمة أُعيدت كما كانت" + (c.kept ? "، و" + c.kept + " قيمة بقيت لأنها عُدّلت بعد الاستيراد" : "") + (c.already ? "، و" + c.already + " كانت كما قبله" : "")
  + (c.gone ? "، و" + c.gone + " طالب لم يعد في الطبقة" : "") + ".";
const appliedText = (a: ImportApplied, busy: boolean) => {
  const counts = a.students.applied + " طالب تغيّرت علاماته (" + a.changes + " تغيير)، " + a.students.unchanged + " بلا تغيير، " + a.students.skipped + " لم يُستورد";
  if (a.requested && a.approval) return "أُرسل طلب التطبيق ولم يُستورد شيء بعد. " + approvalText(a.approval) + " يوافق عليه مركّز آخر من «الاستيرادات السابقة».";
  if (a.status === "applied") return "طُبِّق الاستيراد: " + counts + ".";
  if (busy) return "جارٍ التطبيق… بقي " + a.remaining + " سطر. " + counts + " حتى الآن.";
  return "طُبِّق جزء من الاستيراد، وبقي " + a.remaining + " سطر: أعد التطبيق لإكماله. " + counts + ".";
};

export default function BagrutImport({ token, cohortId, compiled, onChanged }: { token: string; cohortId: string; compiled: CompiledRules | null; onChanged: () => void }) {
  const [home, setHome] = useState<{ batches: ImportBatch[]; homerooms: { classId: string; name: string; students: number }[]; twoPersonImport?: boolean } | null>(null);
  const [nonce, setNonce] = useState(0);
  const [file, setFile] = useState<{ name: string; grid: XlsxGrid; analysis: WorkbookAnalysis } | null>(null);
  const [sheetClasses, setSheetClasses] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [acceptRows, setAcceptRows] = useState<string[]>([]);
  const [acceptCells, setAcceptCells] = useState<string[]>([]);
  const [applied, setApplied] = useState<ImportApplied | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRevert, setConfirmRevert] = useState<string | null>(null);   // BGR42: the batch whose revert awaits confirmation
  const [reverted, setReverted] = useState<string>("");
  const [error, setError] = useState("");
  const { run, prompt } = useSecondFactorRetry(token);

  useEffect(() => {
    let live = true;
    bagrutApi.importHome(token, cohortId).then(h => { if (live) setHome(h); }, e => { if (live) setError(errorText(e, "تعذّر تحميل الاستيراد.")); });
    return () => { live = false; };
  }, [token, cohortId, nonce]);
  const names = useMemo(() => new Map((file ? file.analysis.rows : []).map(r => [r.sheetIndex + ":" + r.row, r.name])), [file]);

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!chosen || !compiled) return;
    setError(""); setPreview(null); setApplied(null); setFile(null); setAcceptRows([]); setAcceptCells([]);
    if (chosen.size > MAX_FILE_BYTES) { setError("الملف أكبر من الحد المسموح."); return; }
    try {
      const grid = await readXlsxWorkbook(await chosen.arrayBuffer());
      if (gridProblems(grid).length) { setError("تعذّرت قراءة المصنّف: بنيته أكبر أو أعقد من المسموح."); return; }
      setFile({ name: chosen.name, grid, analysis: analyzeWorkbook(grid, compiled) });
      setSheetClasses({});
    } catch { setError("تعذّرت قراءة الملف. اختر مصنّف Excel بصيغة xlsx."); }
  }
  async function doPreview() {
    if (!file || busy) return;
    setBusy(true); setError(""); setApplied(null);
    try { setPreview(await bagrutApi.importPreview(token, cohortId, file.grid, sheetClasses)); setAcceptRows([]); setAcceptCells([]); }
    catch (e) { setError(errorText(e, "تعذّرت معاينة المصنّف.")); }
    finally { setBusy(false); }
  }
  // BGR21: the server applies a SLICE per request (a whole layer does not fit in one request's time). Ask again while lines remain and
  // the last slice made progress; each request is decided again on the server (scope, second factor, the report seen, the rules).
  async function apply() {
    if (!preview || busy) return;
    const body = { batchId: preview.batchId, reportDigest: preview.reportDigest, acceptOtherClass: acceptRows, acceptConflicts: acceptCells };
    await applySlices(() => bagrutApi.importApply(token, cohortId, body), body, "تعذّر تطبيق الاستيراد.");
  }
  /** The first request (an application, or BGR41 an approval), then «apply» again for each remaining slice. */
  async function applySlices(first: () => Promise<ImportApplied>, body: { batchId: string; reportDigest: string; acceptOtherClass: string[]; acceptConflicts: string[] }, failed: string) {
    setBusy(true); setError(""); setApplied(null);
    let wrote = false;
    try {
      let r = await run(first);
      wrote = true;
      for (let slice = 1; r.status !== "applied" && r.remaining > 0 && r.progressed > 0 && slice < MAX_SLICES; slice++) {
        setApplied(r);
        r = await run(() => bagrutApi.importApply(token, cohortId, body));
      }
      setApplied(r);
    } catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, failed)); }
    finally {
      setBusy(false);
      if (wrote) { setNonce(n => n + 1); onChanged(); }
    }
  }
  // BGR41 — another coordinator's approval applies the request; the remaining slices are resumed with «apply» (the batch is applying).
  async function approveRequest(batch: ImportBatch, approval: ImportApproval) {
    if (busy) return;
    const body = { batchId: batch.batchId, reportDigest: approval.reportDigest, acceptOtherClass: [], acceptConflicts: [] };   // the request's acceptances apply
    await applySlices(() => bagrutApi.importApprove(token, cohortId, { batchId: batch.batchId, reportDigest: approval.reportDigest }), body, "تعذّرت الموافقة على الاستيراد.");
  }
  // BGR42 — the revert, a slice per request like the application; the first request may only ask (two-person), or be an approval.
  async function revertSlices(first: () => Promise<ImportReverted>, batchId: string, failed: string) {
    if (busy) return;
    setBusy(true); setError(""); setReverted(""); setConfirmRevert(null);
    let sent = false;
    try {
      let r = await run(first);
      sent = true;
      for (let slice = 1; !r.requested && r.status === "reverting" && (r.remaining || 0) > 0 && (r.progressed || 0) > 0 && slice < MAX_SLICES; slice++) {
        if (r.counts) setReverted(revertText("reverting", r.counts));
        r = await run(() => bagrutApi.importRevert(token, cohortId, batchId));
      }
      setReverted(r.requested ? "أُرسل طلب التراجع ولم يتغيّر شيء بعد. يوافق عليه مركّز آخر من «الاستيرادات السابقة»."
        : r.counts && r.status ? revertText(r.status, r.counts) + (r.status === "reverting" ? " أعد «تراجع» لإكماله." : "") : "");
    } catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, failed)); }
    finally {
      setBusy(false);
      if (sent) { setNonce(n => n + 1); onChanged(); }
    }
  }
  async function cancelRevert(batch: ImportBatch) {
    if (busy) return;
    setBusy(true); setError("");
    try { await bagrutApi.importRevertCancel(token, cohortId, batch.batchId); }
    catch (e) { setError(errorText(e, "تعذّر إلغاء طلب التراجع.")); }
    finally { setBusy(false); setNonce(n => n + 1); }
  }
  async function cancelRequest(batch: ImportBatch) {
    if (busy) return;
    setBusy(true); setError("");
    try { await bagrutApi.importCancel(token, cohortId, batch.batchId); }
    catch (e) { setError(errorText(e, "تعذّر إلغاء طلب التطبيق.")); }
    finally { setBusy(false); setNonce(n => n + 1); }
  }
  const toggle = (list: string[], set: (next: string[]) => void, id: string) => set(list.includes(id) ? list.filter(x => x !== id) : [...list, id]);

  if (!compiled) return <p className="eb-bg-warning" role="status">لم تُفعَّل قواعد لهذه الطبقة بعد. الاستيراد يحتاج قواعد مفعَّلة ليعرف أعمدة المصنّف.</p>;
  const report = preview ? preview.report : null;
  const attention = report ? report.rows.filter(r => r.state !== "ready" || r.conflicts.length > 0) : [];
  const willImport = report ? report.rows.filter(r => r.state === "ready" || (r.state === "otherClass" && acceptRows.includes(r.key))).length : 0;
  const findingGroups = report ? [...report.findings.reduce((m, f) => m.set(f.kind, [...(m.get(f.kind) || []), f]), new Map<string, typeof report.findings>())] : [];

  return (
    <div className="eb-bg-import">
      {error && <p className="eb-bg-error" role="alert">{error}</p>}
      <section className="eb-bg-section" aria-labelledby="eb-bg-import-file">
        <h3 id="eb-bg-import-file">1. اختر مصنّف الصف</h3>
        <p className="eb-bg-hint">يُقرأ الملف في متصفحك ولا يُرفع ولا يُخزَّن. تُرسَل خاناته فقط لتُعدّ المنصة تقريرًا قبل أي استيراد.</p>
        <label className={"eb-button" + (busy ? " is-disabled" : "")}>اختيار ملف Excel
          <input className="eb-visually-hidden" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={busy} onChange={e => void pick(e)} aria-label="اختيار ملف Excel" />
        </label>
        {file && <p role="status">الملف: <bdi>{file.name}</bdi> · {file.analysis.sheets.length} ورقة · {file.analysis.rows.length} سطر طالب</p>}
      </section>

      {file && home && (
        <section className="eb-bg-section" aria-labelledby="eb-bg-import-sheets">
          <h3 id="eb-bg-import-sheets">2. أيّ صف تربوي لكل ورقة؟</h3>
          <ul className="eb-bg-components">
            {file.analysis.sheets.map(sheet => (
              <li key={sheet.name}>
                <span><bdi>{sheet.name}</bdi>{sheet.titleText ? <> · <bdi>{sheet.titleText}</bdi></> : null}</span>
                <select aria-label={"صف الورقة «" + sheet.name + "»"} value={sheetClasses[sheet.name] || ""} disabled={busy} onChange={e => { const next = { ...sheetClasses }; if (e.target.value) next[sheet.name] = e.target.value; else delete next[sheet.name]; setSheetClasses(next); setPreview(null); setApplied(null); }}>
                  <option value="">لا تُستورد</option>
                  {home.homerooms.map(h => <option key={h.classId} value={h.classId}>{h.name} ({h.students})</option>)}
                </select>
              </li>
            ))}
          </ul>
          <div className="eb-bg-actions"><button type="button" className="eb-button is-primary" disabled={busy || Object.keys(sheetClasses).length === 0} onClick={() => void doPreview()}>معاينة</button></div>
        </section>
      )}

      {report && preview && (
        <section className="eb-bg-section" aria-labelledby="eb-bg-import-report">
          <h3 id="eb-bg-import-report">3. التقرير قبل الاستيراد</h3>
          {preview.alreadyApplied.length > 0 && <p className="eb-bg-warning" role="status">هذا الملف نفسه طُبِّق من قبل. تطبيقه ثانية لا يغيّر شيئًا.</p>}
          <ul className="eb-bg-counts" aria-label="حالة أسطر المصنّف">
            {STATE_ORDER.map(state => <li key={state}><strong>{report.counts[state] || 0}</strong><span>{IMPORT_STATE_LABEL[state]}</span></li>)}
          </ul>
          <p>أعمدة «نهائي» في المصنّف: {report.finals}، منها <strong>{report.differences.length}</strong> تخالف حساب المنصة. تُستورد العلامات الخام فقط، والنهائي يحسبه المحرّك.</p>
          {report.differences.length > 0 && (
            <details><summary>النهائيات المخالفة ({report.differences.length})</summary>
              <ul className="eb-bg-findings">{report.differences.slice(0, 60).map((d, i) => <li key={i}><bdi dir="ltr">{d.sheet}!{d.cell}</bdi> · <bdi>{subjectName(compiled, d.subjectId)}</bdi>: في المصنّف {d.shown === null ? "فارغ" : String(d.shown)}، وبحساب المنصة {typeof d.engine === "number" ? d.engine : d.engine === "incomplete" ? "ناقص" : "يحتاج قرارًا"}</li>)}{report.differences.length > 60 && <li>و{report.differences.length - 60} أخرى</li>}</ul>
            </details>
          )}
          {findingGroups.length > 0 && (
            <details open><summary>ملاحظات على المصنّف ({report.findings.length})</summary>
              <ul className="eb-bg-findings">
                {findingGroups.map(([kind, list]) => {
                  const cells = list.flatMap(f => f.cells.map(cell => (cell.includes("!") ? cell : f.sheet + "!" + cell)));
                  return <li key={kind}><strong>{findingText(kind)}</strong> ({cells.length || list.length}): <bdi dir="ltr">{cells.slice(0, 8).join(", ")}</bdi>{cells.length > 8 ? " …" : ""}</li>;
                })}
              </ul>
            </details>
          )}
          {attention.length > 0 && (
            <div className="eb-bg-scroll" role="region" aria-label="أسطر تحتاج قرارك" tabIndex={0}>
              <table className="eb-bg-table is-cards is-changes">
                <caption className="eb-visually-hidden">أسطر لا تُستورد تلقائيًّا أو فيها تعارض</caption>
                <thead><tr><th scope="col">السطر</th><th scope="col">الاسم في الملف</th><th scope="col">الحالة</th><th scope="col">قرارك</th></tr></thead>
                <tbody>
                  {attention.map(r => (
                    <tr key={r.key}>
                      <td data-label="السطر"><bdi dir="ltr">{r.sheet}!{r.row}</bdi></td>
                      <td data-label="الاسم في الملف"><bdi>{names.get(r.key) || "—"}</bdi></td>
                      <td data-label="الحالة">{IMPORT_STATE_LABEL[r.state]}</td>
                      <td data-label="قرارك">
                        {r.state === "otherClass" && <label className="eb-bg-check"><input type="checkbox" checked={acceptRows.includes(r.key)} onChange={() => toggle(acceptRows, setAcceptRows, r.key)} /> استورد هذا السطر مع أنه في صف آخر</label>}
                        {(r.state === "ready" || r.state === "otherClass") && r.conflicts.map(q => (
                          <label key={q} className="eb-bg-check"><input type="checkbox" checked={acceptCells.includes(r.key + ":" + q)} onChange={() => toggle(acceptCells, setAcceptCells, r.key + ":" + q)} /> قيمة المصنّف تخالف إدخالًا يدويًّا في «<bdi>{q === "estimate" ? "التقدير اليدوي" : questionnaireName(compiled, q)}</bdi>»: أضِفها</label>
                        ))}
                        {r.state !== "ready" && r.state !== "otherClass" && <span className="eb-muted">لا يُستورد</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="eb-bg-actions">
            <button type="button" className="eb-button is-primary" disabled={busy || willImport === 0} onClick={() => void apply()}>{home?.twoPersonImport ? "اطلب تطبيق الاستيراد" : "تطبيق الاستيراد"} ({willImport} طالب)</button>
          </div>
          {home?.twoPersonImport && <p className="eb-bg-hint">في هذه الطبقة يوافق مركّز ثانٍ على تطبيق الاستيراد قبل أن يُكتب شيء.</p>}
          {applied && <p className="eb-bg-done" role="status">{appliedText(applied, busy)}</p>}
        </section>
      )}
      {!preview && applied && <p className="eb-bg-done" role="status">{appliedText(applied, busy)}</p>}

      <section className="eb-bg-section" aria-labelledby="eb-bg-import-past">
        <h3 id="eb-bg-import-past">الاستيرادات السابقة</h3>
        {!home ? <p className="eb-muted" role="status">جارٍ التحميل...</p> : home.batches.length === 0 ? <p className="eb-muted">لا استيراد بعد.</p> : (
          <ul className="eb-bg-sets">{home.batches.slice(0, 20).map(b => (
            <li key={b.batchId} aria-label={"استيراد " + whenText(b.createdAt)}><bdi dir="ltr">{whenText(b.createdAt)}</bdi><span>{BATCH_STATUS[b.status]}</span><span>{b.applied} من {b.rows} سطر</span>
              {b.approval && <span role="status">{approvalText(b.approval)}{b.approval.mine && !b.approval.expired ? " (طلبك)" : ""}</span>}
              {b.approval && !b.approval.expired && !b.approval.mine && <button type="button" className="eb-button is-small is-primary" disabled={busy} onClick={() => void approveRequest(b, b.approval!)}>وافق وطبّق</button>}
              {b.approval && <button type="button" className="eb-button is-small" disabled={busy} onClick={() => void cancelRequest(b)}>{b.approval.mine ? "اسحب الطلب" : "ارفض الطلب"}</button>}
              {b.revert && <span role="status">{revertText(b.revert.status, b.revert)}</span>}
              {b.revert && b.revert.status === "reverting" && <button type="button" className="eb-button is-small" disabled={busy} onClick={() => void revertSlices(() => bagrutApi.importRevert(token, cohortId, b.batchId), b.batchId, "تعذّر التراجع عن الاستيراد.")}>أكمل التراجع</button>}
              {b.revertApproval && <span role="status">{b.revertApproval.expired ? "انتهت مدة طلب التراجع (" + whenText(b.revertApproval.expiresAt) + ")." : "طلب تراجع بانتظار موافقة مركّز ثانٍ حتى " + whenText(b.revertApproval.expiresAt) + "."}{b.revertApproval.mine && !b.revertApproval.expired ? " (طلبك)" : ""}</span>}
              {b.revertApproval && !b.revertApproval.expired && !b.revertApproval.mine && <button type="button" className="eb-button is-small is-primary" disabled={busy} onClick={() => void revertSlices(() => bagrutApi.importRevertApprove(token, cohortId, b.batchId), b.batchId, "تعذّرت الموافقة على التراجع.")}>وافق وتراجع</button>}
              {b.revertApproval && <button type="button" className="eb-button is-small" disabled={busy} onClick={() => void cancelRevert(b)}>{b.revertApproval.mine ? "اسحب طلب التراجع" : "ارفض طلب التراجع"}</button>}
              {b.status === "applied" && !b.revert && !b.revertApproval && confirmRevert !== b.batchId && <button type="button" className="eb-button is-small" disabled={busy} onClick={() => setConfirmRevert(b.batchId)}>تراجع عن هذا الاستيراد</button>}
              {confirmRevert === b.batchId && (
                <span className="eb-bg-confirm" role="group" aria-label="تأكيد التراجع عن الاستيراد">
                  <span>تُعاد كل قيمة كتبها هذا الاستيراد إلى ما كانت عليه قبله، ما لم تُعدَّل بعده (تبقى كما هي). يبقى كل ذلك في سجلّ التغييرات.{home.twoPersonImport ? " في هذه الطبقة يوافق مركّز ثانٍ على التراجع." : ""}</span>
                  <button type="button" className="eb-button is-small is-primary" disabled={busy} onClick={() => void revertSlices(() => bagrutApi.importRevert(token, cohortId, b.batchId), b.batchId, "تعذّر التراجع عن الاستيراد.")}>{home.twoPersonImport ? "اطلب التراجع" : "تأكيد التراجع"}</button>
                  <button type="button" className="eb-button is-small" onClick={() => setConfirmRevert(null)}>إلغاء</button>
                </span>
              )}
            </li>
          ))}</ul>
        )}
      </section>
      {reverted && <p className="eb-bg-done" role="status">{reverted}</p>}
      {prompt}
    </div>
  );
}
