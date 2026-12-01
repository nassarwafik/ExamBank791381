import { useMemo, useState } from "react";
import { SqlEditorPanel } from "../learning/webLab/SqlEditorActivity";
import { SQL_MAX, type SqlConfig } from "../learning/webLab/sql/sqlExercise";
import { clearDraft, readTextDraft, SQL_DRAFT_KEY, writeTextDraft } from "./webLabDrafts";

// WL (docs/enterprise-883589-web-languages-plan.md §14) — «محرّر SQL» in the tool bar: the course's SQL editor as a FREE editor (no
// task, no goals). The learner writes SQL and sees the result at once on the training database «ChequeDB», in the teaching engine,
// on this device. Its own lazy chunk. Nothing is sent, stored by the platform, graded or anyone's answer. In a BOOK (`draft`) the
// text is kept on this device and restored when the tool opens again; in an exam nothing is kept.
const FIRST = "SELECT *\nFROM Persons";

export default function SqlEditorTool({ full = false, draft = false }: { full?: boolean; draft?: boolean }) {
  // «ابدأ من جديد» mounts a new panel with the first text (and forgets the draft)
  const [round, setRound] = useState(0);
  const [config] = useState<SqlConfig>(() => ({ mode: "example", hints: [], goals: [], schema: true, starter: (draft ? readTextDraft(SQL_DRAFT_KEY, SQL_MAX) : null) ?? FIRST }));
  const fresh = useMemo<SqlConfig>(() => (round === 0 ? config : { ...config, starter: FIRST }), [round, config]);
  return (
    <div className="stt-weblab">
      <p className="stt-hint">اكتب أمر SQL وشاهد نتيجته فورًا. القاعدة تبدأ من جديد مع كل تغيير في النص، فلا شيء ينكسر.{draft ? " ما تكتبه يُحفظ على هذا الجهاز فقط." : ""}</p>
      <SqlEditorPanel key={round} config={fresh} title="محرّر SQL" fullscreen={full} onEvent={() => {}} onText={draft ? text => writeTextDraft(SQL_DRAFT_KEY, text, SQL_MAX) : undefined} />
      <button type="button" className="stt-btn stt-weblab-reset" onClick={() => { if (draft) clearDraft(SQL_DRAFT_KEY); setRound(r => r + 1); }}>ابدأ من جديد</button>
    </div>
  );
}
