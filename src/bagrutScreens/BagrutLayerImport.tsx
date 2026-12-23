import { useRef, useState, type ChangeEvent } from "react";
import { LAYER_TEMPLATE_CSV, parseLayerStudents, readImportFileText } from "../bulkStudentsParse";
import type { CredentialLite } from "../credentialBatch";
import { bagrutBuildApi, type BuildClass, type BuildPreviewRow } from "./bagrutApi";
import type { Run } from "./BagrutBuild";
import PreviewRefusals from "./BagrutPreviewRefusals";
import { download, rowName } from "./buildText";

/**
 * BGR45 — one file for the whole layer: its class column names EXISTING classes of the layer. The rows are sorted here and each class
 * goes through its own preview and its own requests, exactly as a file of one class; nothing is created before the approval.
 */
type Part = { room: BuildClass; importId: string; rows: BuildPreviewRow[] };
const plain = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

export default function BagrutLayerImport({ token, cohortId, rooms, busy, act, onPasswords, onChanged, onDone }: {
  token: string; cohortId: string; rooms: BuildClass[]; busy: boolean; act: Run; onPasswords: (room: BuildClass, list: CredentialLite[]) => void; onChanged: () => void; onDone: (text: string) => void;
}) {
  const [parts, setParts] = useState<Part[] | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const totals = useRef({ valid: 0, existing: 0 });   // over every attempt of this file
  const finished = useRef(new Set<string>());   // the requests of this file that already answered: a second factor asked midway repeats none
  const count = (status: BuildPreviewRow["status"]) => (parts || []).reduce((n, p) => n + p.rows.filter(r => r.status === status).length, 0);

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    setParts(null); setProblems([]);
    if (!file) return;
    const said: string[] = [], sorted = new Map<string, { room: BuildClass; rows: ReturnType<typeof parseLayerStudents> }>();
    let rows: ReturnType<typeof parseLayerStudents>;
    try { rows = parseLayerStudents(await readImportFileText(file)); } catch (err) { setProblems([err instanceof Error ? err.message : "الملف غير صالح."]); return; }
    if (!rows.length) { setProblems(["لم أجد بيانات طلاب في الملف."]); return; }
    // A number written in two classes is taken in neither: which class is right is the coordinator's to say.
    const classesOf = new Map<string, Set<string>>();
    for (const r of rows) if (r.identityNumber) classesOf.set(r.identityNumber, (classesOf.get(r.identityNumber) || new Set()).add(plain(r.className)));
    const unknown = new Map<string, number>();
    for (const r of rows) {
      const same = rooms.filter(c => !c.archived && plain(c.name) === plain(r.className));
      if (same.length !== 1) { const why = !r.className ? "بلا اسم صف" : same.length ? "«" + r.className + "»: في الطبقة أكثر من صف بهذا الاسم" : "«" + r.className + "»: لا صف بهذا الاسم في الطبقة"; unknown.set(why, (unknown.get(why) || 0) + 1); continue; }
      if ((classesOf.get(r.identityNumber)?.size || 0) > 1) { said.push(rowName(r) + " · " + r.identityNumber + ": مكتوب في أكثر من صف في الملف."); continue; }
      const part = sorted.get(same[0].classId) || { room: same[0], rows: [] };
      part.rows.push(r); sorted.set(same[0].classId, part);
    }
    setProblems([...[...unknown].map(([why, n]) => why + " (" + n + " من الصفوف في الملف)."), ...new Set(said)]);
    if (!sorted.size) return;
    await act(async () => {
      const out: Part[] = [];
      for (const { room, rows: list } of sorted.values()) {
        const d = await bagrutBuildApi.previewImport(token, cohortId, room.classId, list.map(({ firstName, familyName, identityNumber }) => ({ firstName, familyName, identityNumber })));
        out.push({ room, importId: "bgr45-" + crypto.randomUUID(), rows: d.preview });
      }
      return out;
    }, out => { finished.current = new Set(); totals.current = { valid: 0, existing: 0 }; setParts(out); }, "تعذّرت معاينة الملف.");
  }

  /** Class by class: what a class answered is shown at once, so a class that fails later loses nothing of the ones before it. */
  const send = (status: "valid" | "existing") => {
    const said: string[] = [], before = finished.current.size;
    let complete = false;
    return act(async () => {
      for (const p of parts || []) {
        const list = p.rows.filter(r => r.status === status), key = status + p.room.classId;
        if (!list.length || finished.current.has(key)) continue;
        if (status === "valid") {
          const d = await bagrutBuildApi.importStudents(token, cohortId, p.room.classId, list.map(({ firstName, familyName, identityNumber }) => ({ firstName, familyName, identityNumber })), p.importId);
          if (d.credentials.length) onPasswords(p.room, d.credentials);
          totals.current.valid += d.imported; said.push(...d.errors.map(x => p.room.name + " · " + x.displayName + ": " + x.error));
        } else {
          const d = await bagrutBuildApi.enrollStudents(token, cohortId, p.room.classId, list.map(r => r.identityNumber));
          totals.current.existing += d.enrolled; said.push(...d.errors.map(x => p.room.name + " · " + x.identityNumber + ": " + x.error));
        }
        finished.current.add(key);
        setParts(all => (all || []).map(x => (x.room.classId === p.room.classId ? { ...x, rows: x.rows.filter(r => r.status !== status) } : x)));
      }
      return true;
    }, () => { complete = true; onDone(status === "valid" ? "استُورد " + totals.current.valid + " طالبًا إلى صفوف الطبقة." : "أُضيف " + totals.current.existing + " طالبًا بحساباتهم نفسها."); },
    "توقف العمل قبل آخر صف. ما اكتمل محفوظ، وما بقي ظاهر في المعاينة: أعد المحاولة.", status === "valid").then(() => {
      if (said.length) setProblems(list => [...list, ...said]);   // what the file itself left out stays said
      if (!complete && finished.current.size > before) onChanged();   // the classes that did finish
    });
  };

  const fresh = count("valid"), existing = count("existing");
  return (
    <section className="eb-bg-section" aria-labelledby="eb-bg-build-layer-file">
      <h3 id="eb-bg-build-layer-file">ملف واحد لكل الطبقة</h3>
      <p className="eb-bg-hint">الأعمدة: الصف، الاسم، اسم العائلة، رقم الهوية. اسم الصف كما هو في القائمة أعلاه، والصفوف تُنشأ قبل الملف. تظهر معاينة لكل صف أولًا.</p>
      <div className="eb-bg-actions">
        <input type="file" accept=".csv,text/csv" aria-label="ملف الطبقة" disabled={busy} onChange={e => void pick(e)} />
        <button type="button" className="eb-button is-small" onClick={() => download(LAYER_TEMPLATE_CSV, "layer-import-template.csv")}>تنزيل نموذج الطبقة</button>
      </div>
      {problems.length > 0 && <div className="eb-bg-error" role="alert"><ul>{problems.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
      {parts && parts.some(p => p.rows.length > 0) && (
        <div role="group" aria-label="معاينة ملف الطبقة">
          <ul className="eb-bg-build-list">
            {parts.filter(p => p.rows.length > 0).map(p => {
              const n = (status: string) => p.rows.filter(r => r.status === status).length, refused = p.rows.filter(r => r.status === "duplicate" || r.status === "invalid");
              return (
                <li key={p.room.classId}>
                  <strong><bdi>{p.room.name}</bdi></strong> · جديد: {n("valid")} · له حساب سابق: {n("existing")} · لا يُضاف: {refused.length}
                  <PreviewRefusals existing={p.rows.filter(r => r.status === "existing")} refused={refused} />
                </li>
              );
            })}
          </ul>
          <div className="eb-bg-actions">
            {fresh > 0 && <button type="button" className="eb-button is-primary" disabled={busy} onClick={() => void send("valid")}>إنشاء {fresh} طالبًا جديدًا في صفوفهم</button>}
            {existing > 0 && <button type="button" className="eb-button is-primary" disabled={busy} onClick={() => void send("existing")}>إضافة {existing} بحساباتهم نفسها إلى صفوفهم</button>}
            <button type="button" className="eb-button" disabled={busy} onClick={() => setParts(null)}>إغلاق المعاينة</button>
          </div>
        </div>
      )}
    </section>
  );
}
