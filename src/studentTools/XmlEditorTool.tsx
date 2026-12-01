import { useMemo, useState } from "react";
import { XmlEditorPanel } from "../learning/webLab/XmlEditorActivity";
import { XML_MAX, type XmlConfig } from "../learning/webLab/xml/xmlExercise";
import { clearDraft, readTextDraft, writeTextDraft, XML_DRAFT_KEY } from "./webLabDrafts";

// WL (docs/enterprise-883589-web-languages-plan.md §14) — «محرّر XML» in the tool bar: the course's XML editor as a FREE editor. The
// learner writes a document and sees at once whether it is well-formed, its tree, and its table when it is a list of records. Its
// own lazy chunk. Nothing is sent, stored by the platform, graded or anyone's answer; a draft is kept on this device in a BOOK only.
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

export default function XmlEditorTool({ full = false, draft = false }: { full?: boolean; draft?: boolean }) {
  const [round, setRound] = useState(0);
  const [config] = useState<XmlConfig>(() => ({ mode: "example", hints: [], goals: [], starter: (draft ? readTextDraft(XML_DRAFT_KEY, XML_MAX) : null) ?? FIRST }));
  const fresh = useMemo<XmlConfig>(() => (round === 0 ? config : { ...config, starter: FIRST }), [round, config]);
  return (
    <div className="stt-weblab">
      <p className="stt-hint">اكتب وثيقة XML وشاهد فورًا هل هي سليمة، وشجرتها.{draft ? " ما تكتبه يُحفظ على هذا الجهاز فقط." : ""}</p>
      <XmlEditorPanel key={round} config={fresh} title="محرّر XML" fullscreen={full} onEvent={() => {}} onText={draft ? text => writeTextDraft(XML_DRAFT_KEY, text, XML_MAX) : undefined} />
      <button type="button" className="stt-btn stt-weblab-reset" onClick={() => { if (draft) clearDraft(XML_DRAFT_KEY); setRound(r => r + 1); }}>ابدأ من جديد</button>
    </div>
  );
}
