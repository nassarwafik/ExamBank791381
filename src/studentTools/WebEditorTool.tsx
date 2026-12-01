import { useMemo, useState } from "react";
import { WebEditorPanel } from "../learning/webLab/WebEditorActivity";
import { WEB_MAX, type WebConfig } from "../learning/webLab/web/webExercise";
import { clearDraft, readFilesDraft, WEB_DRAFT_KEY, writeFilesDraft } from "./webLabDrafts";

// WL (docs/enterprise-883589-web-languages-plan.md §14) — «محرّر HTML و CSS» in the tool bar: the course's web editor as a FREE editor
// with its two files (index.html, style.css). The page is drawn in the same sandboxed frame as in the lessons: no script runs, no
// form is sent, nothing is fetched. Its own lazy chunk. Nothing is sent, stored by the platform, graded or anyone's answer; a draft
// is kept on this device in a BOOK only.
const FIRST = {
  html: `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>صفحتي</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <h1>مرحبًا</h1>
  <p>اكتب صفحتك هنا.</p>
</body>
</html>`,
  css: `body {
  font-family: Arial, sans-serif;
}
h1 {
  color: navy;
}`,
};

export default function WebEditorTool({ full = false, draft = false }: { full?: boolean; draft?: boolean }) {
  const [round, setRound] = useState(0);
  const [config] = useState<WebConfig>(() => ({ mode: "example", hints: [], goals: [], fragment: false, height: 300, ...((draft ? readFilesDraft(WEB_DRAFT_KEY, WEB_MAX) : null) ?? FIRST) }));
  const fresh = useMemo<WebConfig>(() => (round === 0 ? config : { ...config, ...FIRST }), [round, config]);
  return (
    <div className="stt-weblab">
      <p className="stt-hint">اكتب صفحة HTML وتنسيقها في style.css وشاهدها فورًا. المعاينة لا تشغّل JavaScript ولا ترسل نماذج.{draft ? " ما تكتبه يُحفظ على هذا الجهاز فقط." : ""}</p>
      <WebEditorPanel key={round} config={fresh} title="محرّر HTML و CSS" fullscreen={full} onEvent={() => {}} onText={draft ? files => writeFilesDraft(WEB_DRAFT_KEY, files, WEB_MAX) : undefined} />
      <button type="button" className="stt-btn stt-weblab-reset" onClick={() => { if (draft) clearDraft(WEB_DRAFT_KEY); setRound(r => r + 1); }}>ابدأ من جديد</button>
    </div>
  );
}
