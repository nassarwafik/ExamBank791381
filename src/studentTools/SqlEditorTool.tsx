import { useMemo, useRef, useState } from "react";
import { SqlEditorPanel } from "../learning/webLab/SqlEditorActivity";
import { SQL_MAX, type SqlConfig } from "../learning/webLab/sql/sqlExercise";
import { clearDraft, readTextDraft, SQL_DRAFT_KEY, writeTextDraft } from "./webLabDrafts";
import { TemplatePicker } from "./TemplatePicker";
import { SQL_TEMPLATES } from "./webLabTemplates/sqlTemplates";

// WL (docs/enterprise-883589-web-languages-plan.md §14) — «محرّر SQL» in the tool bar: the course's SQL editor as a FREE editor (no
// task, no goals). The learner writes SQL and sees the result at once on the training database «ChequeDB», in the teaching engine,
// on this device. Its own lazy chunk. Nothing is sent, stored by the platform, graded or anyone's answer. In a BOOK (`draft`) the
// text is kept on this device and restored when the tool opens again; in an exam nothing is kept.
// WL-T (§16) — «قوالب جاهزة»: ready scripts (query, compute and count, join, with a parameter, insert / update / delete, create a
// table). A press loads one and its result shows at once; «تراجع» brings back what was there.
const FIRST = "SELECT *\nFROM Persons";

export default function SqlEditorTool({ full = false, draft = false, draftKey }: { full?: boolean; draft?: boolean; draftKey?: string }) {
  // B7 — the draft's name: the one the book's tool bar gives (a student's own; "" = none), else the device-wide one (CE5 / WL / RT1)
  const key = draft ? (draftKey ?? SQL_DRAFT_KEY) : "";
  // a new text (a template, «تراجع», «ابدأ من جديد») mounts a new panel with it
  const [round, setRound] = useState(0);
  const [start, setStart] = useState<string>(() => (key ? readTextDraft(key, SQL_MAX) : null) ?? FIRST);
  const current = useRef(start);
  const [applied, setApplied] = useState<{ title: string; before: string } | null>(null);
  const config = useMemo<SqlConfig>(() => ({ mode: "example", hints: [], goals: [], schema: true, starter: start }), [start]);
  const load = (text: string) => { current.current = text; setStart(text); setRound(r => r + 1); if (key) writeTextDraft(key, text, SQL_MAX); };
  return (
    <div className="stt-weblab">
      <p className="stt-hint">اكتب أمر SQL وشاهد نتيجته فورًا، أو اختر قالبًا جاهزًا. قاعدة البيانات تبدأ من جديد مع كل تغيير في النص، فلا شيء ينكسر.{key ? " ما تكتبه يُحفظ على هذا الجهاز فقط." : ""}</p>
      <TemplatePicker lists={[{ kind: "sql", templates: SQL_TEMPLATES }]} label="قوالب ChequeDB الجاهزة" onPick={(_, t) => { setApplied({ title: t.title, before: current.current }); load(t.text); }}
        applied={applied?.title ?? null} onUndo={() => { if (applied) { load(applied.before); setApplied(null); } }} />
      <SqlEditorPanel key={round} config={config} title="محرّر SQL" fullscreen={full} onEvent={() => {}}
        onText={text => { current.current = text; if (key) writeTextDraft(key, text, SQL_MAX); }} />
      <button type="button" className="stt-btn stt-weblab-reset" onClick={() => { if (key) clearDraft(key); current.current = FIRST; setStart(FIRST); setApplied(null); setRound(r => r + 1); }}>ابدأ من جديد</button>
    </div>
  );
}
