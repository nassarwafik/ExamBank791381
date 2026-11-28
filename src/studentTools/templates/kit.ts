// DG14 / DG15 «نماذج جاهزة» (docs/enterprise-diagram-editor-design.md §26, §28) — what every template file shares: the projects, the
// template's shape, and `T`, which names a template by its project and kind. Pure data; no React.

import type { DiagramKind } from "../diagramCatalog";
import type { DiagramDoc } from "../diagramDoc";

export type TemplateProject = "library" | "store" | "clinic" | "school" | "hotel";
export const TEMPLATE_PROJECTS: Readonly<Record<TemplateProject, { label: string; about: string }>> = Object.freeze({
  library: { label: "نظام مكتبة", about: "أعضاء يستعيرون الكتب ويعيدونها، وأمين مكتبة يدير الكتب" },
  store: { label: "متجر إلكتروني", about: "زبائن يطلبون المنتجات ويدفعون، ومدير يدير المنتجات، وشركة شحن توصل الطلبات" },
  clinic: { label: "عيادة طبية", about: "مرضى يحجزون مواعيد، وأطباء يفحصون ويكتبون الوصفات، وموظف استقبال" },
  // DG15
  school: { label: "نظام مدرسة", about: "طلاب يُسجَّلون في الصفوف، ومعلّمون يُدخلون العلامات، وإدارة تُصدر الشهادات" },
  hotel: { label: "فندق", about: "نزلاء يحجزون الغرف ويدفعون، وموظف استقبال يسجّل الدخول والخروج، وإدارة الفندق" },
});
export type DiagramTemplate = { id: string; kind: DiagramKind; project: TemplateProject; build: () => DiagramDoc };

/** A template: its id is its project and kind («library.erd»); `make` builds a fresh copy each time. */
export const T = (kind: DiagramKind, project: TemplateProject, make: () => DiagramDoc): DiagramTemplate => ({ id: project + "." + kind, kind, project, build: make });
