// DG19 «نقطة البداية في محرّر المخططات» (docs/enterprise-diagram-editor-design.md §32) — the names of the diagram editor's ready-made
// templates, for the TEACHER's page that chooses one per image question, without loading the editor (its templates and drawing code
// stay in the student's editor chunk). The ids, the projects' names and the kinds' names are the editor's own: a drift test
// (diagramStarts.dg19.test.ts) pins this list to src/studentTools/diagramTemplates.ts, to the catalog's labels, and to the server's
// closed list (api/src/lib/project-tracker/diagram-starts.js). The server decides what is accepted; this file only names.
import { TEMPLATE_PROJECTS, type TemplateProject } from "../../studentTools/templates/kit";

/** The kinds, in the editor's template order, with the editor's own label. */
export const START_KINDS: readonly { kind: string; label: string }[] = Object.freeze([
  { kind: "useCase", label: "حالات الاستخدام (Use Case)" }, { kind: "class", label: "الأصناف (Class)" },
  { kind: "erd", label: "الكيانات والعلاقات (ERD)" }, { kind: "dsd", label: "علاقات الجداول (DSD)" }, { kind: "dfd", label: "تدفّق البيانات (DFD)" },
  { kind: "sequence", label: "التسلسل (Sequence)" }, { kind: "activity", label: "النشاط (Activity)" }, { kind: "state", label: "الحالة (State Machine)" },
  { kind: "orgChart", label: "الهيكل التنظيمي" }, { kind: "flowchart", label: "مخطط التدفّق (Flowchart)" }, { kind: "floorPlan", label: "مخطط مبنى إداري" },
  { kind: "object", label: "الكائنات (Object)" }, { kind: "deployment", label: "المكوّنات والنشر (Component / Deployment)" }, { kind: "topology", label: "طوبولوجيا الشبكة" },
]);
export const START_PROJECTS = Object.keys(TEMPLATE_PROJECTS) as TemplateProject[];
/** Every template id («library.erd»): each project in each kind. */
export const START_IDS: readonly string[] = Object.freeze(START_PROJECTS.flatMap(p => START_KINDS.map(k => p + "." + k.kind)));

/** «نظام مكتبة — الكيانات والعلاقات (ERD)», or "" for an id this list does not know. */
export function diagramStartLabel(id: string): string {
  const [project, kind] = id.split(".");
  const p = (TEMPLATE_PROJECTS as Record<string, { label: string }>)[project];
  const k = START_KINDS.find(x => x.kind === kind);
  return p && k && START_IDS.includes(id) ? p.label + " — " + k.label : "";
}

/** DG20 — up to three templates for one question (a question may ask for an ERD and a DFD), as the server allows. */
export const MAX_STARTS_PER_QUESTION = 3;
/** DG20 — a start as the server sends it (one id, or a list of ids) as a list. */
export function startIds(value: string | readonly string[] | undefined): string[] {
  return Array.isArray(value) ? [...value] : typeof value === "string" ? [value] : [];
}
