import { useMemo, useRef, useState } from "react";
import { XmlEditorPanel } from "../learning/webLab/XmlEditorActivity";
import { XML_MAX, type XmlConfig } from "../learning/webLab/xml/xmlExercise";
import { clearDraft, readTextDraft, writeTextDraft, XML_DRAFT_KEY } from "./webLabDrafts";
import { TemplatePicker } from "./TemplatePicker";
import { XML_TEMPLATES } from "./webLabTemplates/xmlTemplates";

// WL (docs/enterprise-883589-web-languages-plan.md §14) — «محرّر XML» in the tool bar: the course's XML editor as a FREE editor. The
// learner writes a document and sees at once whether it is well-formed, its tree, and its table when it is a list of records. Its
// own lazy chunk. Nothing is sent, stored by the platform, graded or anyone's answer; a draft is kept on this device in a BOOK only.
// WL-T (§16) — «قوالب جاهزة»: documents of different shapes (records, attributes, nesting, comments, CDATA, entities) and one with
// mistakes to fix. A press loads one; «تراجع» brings back what was there.
const FIRST = `<?xml version="1.0" encoding="utf-8"?>
<Banks>
  <Bank>
    <bankCode>10</bankCode>
    <bankName>بنك لئومي</bankName>
  </Bank>
  <Bank>
    <bankCode>12</bankCode>
    <bankName>بنك هبوعليم</bankName>
  </Bank>
</Banks>`;

export default function XmlEditorTool({ full = false, draft = false, draftKey }: { full?: boolean; draft?: boolean; draftKey?: string }) {
  // B7 — the draft's name: the one the book's tool bar gives (a student's own; "" = none), else the device-wide one (CE5 / WL / RT1)
  const key = draft ? (draftKey ?? XML_DRAFT_KEY) : "";
  const [round, setRound] = useState(0);
  const [start, setStart] = useState<string>(() => (key ? readTextDraft(key, XML_MAX) : null) ?? FIRST);
  const current = useRef(start);
  const [applied, setApplied] = useState<{ title: string; before: string } | null>(null);
  const config = useMemo<XmlConfig>(() => ({ mode: "example", hints: [], goals: [], starter: start }), [start]);
  const load = (text: string) => { current.current = text; setStart(text); setRound(r => r + 1); if (key) writeTextDraft(key, text, XML_MAX); };
  return (
    <div className="stt-weblab">
      <p className="stt-hint">اكتب وثيقة XML وشاهد فورًا هل هي سليمة، وما شجرتها، أو اختر مثالًا جاهزًا.{key ? " ما تكتبه يُحفظ على هذا الجهاز فقط." : ""}</p>
      <TemplatePicker lists={[{ kind: "xml", templates: XML_TEMPLATES }]} label="أمثلة جاهزة" onPick={(_, t) => { setApplied({ title: t.title, before: current.current }); load(t.text); }}
        applied={applied?.title ?? null} onUndo={() => { if (applied) { load(applied.before); setApplied(null); } }} />
      <XmlEditorPanel key={round} config={config} title="محرّر XML" fullscreen={full} onEvent={() => {}}
        onText={text => { current.current = text; if (key) writeTextDraft(key, text, XML_MAX); }} />
      <button type="button" className="stt-btn stt-weblab-reset" onClick={() => { if (key) clearDraft(key); current.current = FIRST; setStart(FIRST); setApplied(null); setRound(r => r + 1); }}>ابدأ من جديد</button>
    </div>
  );
}
