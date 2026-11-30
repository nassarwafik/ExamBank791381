// DG20 «معاينة النموذج» (docs/enterprise-diagram-editor-design.md §33) — the template a teacher picks for a form question, drawn small
// beside the choice, as the student's editor will open it. Loaded lazily by the teacher's panel (ExamFormDiagramStarts): the templates
// and the drawing code stay out of the teacher page's first load. Hidden from screen readers: the choice's own text names it.
import { useMemo } from "react";
import DocPicture from "../../studentTools/DiagramPicture";
import { TEMPLATES } from "../../studentTools/diagramTemplates";

export default function TemplatePreview({ id }: { id: string }) {
  const doc = useMemo(() => TEMPLATES.find(t => t.id === id)?.build() ?? null, [id]);
  if (!doc) return null;
  return <DocPicture doc={doc} className="eb-project-form-start-preview eb-light-island" testId={"diagram-start-preview-" + id} />;
}
