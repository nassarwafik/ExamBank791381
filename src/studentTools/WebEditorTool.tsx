import { useEffect, useMemo, useRef, useState } from "react";
import { WebEditorPanel } from "../learning/webLab/WebEditorActivity";
import { WEB_MAX, type WebConfig } from "../learning/webLab/web/webExercise";
import type { WebFiles } from "../learning/webLab/web/webPreview";
import { clearDraft, readFilesDraft, WEB_DRAFT_KEY, writeFilesDraft } from "./webLabDrafts";
import { TemplatePicker } from "./TemplatePicker";
import { CSS_THEMES, EMPTY_CSS, HTML_PAGES } from "./webLabTemplates/webTemplates";

// WL (docs/enterprise-883589-web-languages-plan.md §14) — «محرّر HTML و CSS» in the tool bar: the course's web editor as a FREE editor
// with its two files (index.html, style.css). The page is drawn in the same sandboxed frame as in the lessons: no script runs, no
// form is sent, nothing is fetched. Its own lazy chunk. Nothing is sent, stored by the platform, graded or anyone's answer; a draft
// is kept on this device in a BOOK only.
// WL-T (§16) — «قوالب جاهزة», two kinds: a ready THEME replaces style.css only, so the learner's own page is styled at once (the
// editor opens style.css to show the rules); a ready PAGE is plain HTML with no styling, to practise on (style.css starts empty).
// «تراجع» brings back both files as they were. After a press the panel scrolls to the PREVIEW: in the tool's panel (and on a phone)
// it lies under the code, and the point of a theme is to see the page change.
const FIRST: WebFiles = {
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

export default function WebEditorTool({ full = false, draft = false, draftKey }: { full?: boolean; draft?: boolean; draftKey?: string }) {
  // B7 — the draft's name: the one the book's tool bar gives (a student's own; "" = none), else the device-wide one (CE5 / WL / RT1)
  const key = draft ? (draftKey ?? WEB_DRAFT_KEY) : "";
  const [round, setRound] = useState(0);
  const [start, setStart] = useState<{ files: WebFiles; file: "html" | "css" }>(() => ({ files: (key ? readFilesDraft(key, WEB_MAX) : null) ?? FIRST, file: "html" }));
  const current = useRef(start.files);
  const [applied, setApplied] = useState<{ title: string; before: WebFiles } | null>(null);
  const config = useMemo<WebConfig>(() => ({ mode: "example", hints: [], goals: [], fragment: false, height: 300, ...start.files }), [start]);
  const box = useRef<HTMLDivElement>(null);
  const [reveal, setReveal] = useState(0);
  useEffect(() => { if (reveal) box.current?.querySelector(".weblab-preview")?.scrollIntoView?.({ block: "start" }); }, [reveal]);
  const load = (files: WebFiles, file: "html" | "css") => { current.current = files; setStart({ files, file }); setRound(r => r + 1); if (key) writeFilesDraft(key, files, WEB_MAX); };
  return (
    <div className="stt-weblab" ref={box}>
      <p className="stt-hint">اكتب صفحة HTML وتنسيقها في style.css وشاهدها فورًا. اختر صفحة جاهزة بلا تنسيق للتمرين، أو قالب تنسيق يُطبَّق على صفحتك مباشرة. المعاينة لا تشغّل JavaScript ولا ترسل نماذج.{key ? " ما تكتبه يُحفظ على هذا الجهاز فقط." : ""}</p>
      <TemplatePicker
        lists={[
          { kind: "css", heading: "يُغيَّر style.css فقط، وتبقى صفحتك كما هي:", templates: CSS_THEMES },
          { kind: "page", heading: "صفحة جديدة بلا تنسيق (يُفرَّغ style.css):", templates: HTML_PAGES },
        ]}
        onPick={(kind, t) => {
          setApplied({ title: t.title, before: current.current });
          setReveal(n => n + 1);
          if (kind === "css") load({ html: current.current.html, css: t.text }, "css");
          else load({ html: t.text, css: EMPTY_CSS }, "html");
        }}
        applied={applied?.title ?? null} onUndo={() => { if (applied) { load(applied.before, start.file); setApplied(null); } }} />
      <WebEditorPanel key={round} config={config} startFile={start.file} title="محرّر HTML و CSS" fullscreen={full} onEvent={() => {}}
        onText={files => { current.current = files; if (key) writeFilesDraft(key, files, WEB_MAX); }} />
      <button type="button" className="stt-btn stt-weblab-reset" onClick={() => { if (key) clearDraft(key); current.current = FIRST; setStart({ files: FIRST, file: "html" }); setApplied(null); setRound(r => r + 1); }}>ابدأ من جديد</button>
    </div>
  );
}
