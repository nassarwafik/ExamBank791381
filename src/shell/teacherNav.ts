// UX-2 — PRESENTATION metadata for the teacher shell, derived from the EXISTING navigation state in App.tsx
// (teacherView / workspaceTab / projectCode / projectList). This module never owns state: it maps the current
// values to the active destination, the page title and the breadcrumb, and names the destinations the shell can
// ask App to navigate to (App maps each id back onto its existing setters).

export type TeacherView = "home" | "builder" | "platform" | "import" | "project" | "reports" | "bank" | "learning" | "games" | "messages" | "reviews" | "bagrut" | "volunteer";
export type WorkspaceTab = "dashboard" | "students" | "assignments" | "audit";
export type TeacherNavId = "home" | "dashboard" | "learning" | "students" | "assignments" | "messages" | "projects" | "reports" | "games" | "bank" | "builder" | "import" | "reviews" | "audit" | "bagrut" | "volunteer";

export interface TeacherNavState {
  teacherView: TeacherView;
  workspaceTab: WorkspaceTab;
  projectCode: string;
  projectList: { projectCode: string; title: string }[];
}

export const NAV_LABELS: Record<TeacherNavId, string> = {
  home: "الرئيسية",
  dashboard: "لوحة المتابعة",
  learning: "المواد التعليمية",
  students: "الصفوف والطلاب",
  assignments: "الواجبات",
  messages: "الرسائل",
  projects: "المشاريع",
  reports: "التقارير",
  games: "الألعاب التعليمية",
  bank: "بنك الامتحانات",
  builder: "باني الامتحان",
  import: "استيراد من ملف",
  reviews: "مراجعات النشر",
  audit: "سجل النشاط",
  bagrut: "بجروتي+",
  volunteer: "تطوعي+"
};
export const EXAM_BANK_GROUP_LABEL = "بنك الامتحانات";
/** The welcome page (TeacherHome): where a teacher lands after signing in, opened by the top bar's «الرئيسية» — not a sidebar item. */
export const HOME_NAV: TeacherNavId = "home";

/** Primary destinations in sidebar order; the Exam Bank group is a real destination (UX-6c) whose children are builder + import; audit is footer/secondary. */
// Phase 5C — «الرسائل» (teacher ↔ student conversations + class announcements) sits right after «الواجبات».
export const PRIMARY_NAV: TeacherNavId[] = ["dashboard", "learning", "students", "assignments", "messages", "projects", "reports", "games"];
export const EXAM_BANK_HEAD: TeacherNavId = "bank";
// Phase 14B — «مراجعات النشر» (the Review Inbox: my review / approval / publishing tasks) is a child of the Exam Bank group.
export const EXAM_BANK_NAV: TeacherNavId[] = ["builder", "import", "reviews"];
export const FOOTER_NAV: TeacherNavId[] = ["audit"];
// BGR5 — «بجروتي+» (the Bagrut eligibility module): its own section, offered only to an account that has a layer or a homeroom class
// in it (the server's answer, shell/TeacherAppShell `bagrut`). Not one of PRIMARY_NAV: it is never arranged or put in the bottom bar.
export const BAGRUT_NAV: TeacherNavId = "bagrut";
export const BAGRUT_SECTION_LABEL = "البجروت";
// TV9 — «تطوعي+» (the volunteering module): its own section, offered only to an account that is an officer of a center, the homeroom
// teacher of a class in one, or a group project's supervisor (the server's answer, shell/TeacherAppShell `volunteer`). Never arranged.
export const VOLUNTEER_NAV: TeacherNavId = "volunteer";
export const VOLUNTEER_SECTION_LABEL = "التطوع";

/** Phase 21E main navigation — the sidebar's visible sections. A pure PARTITION of PRIMARY_NAV (which stays the single order
 *  authority): teaching work, then follow-up activities; the Exam Bank group and the footer (activity log + account) follow.
 *  Section labels are presentation only — no destination moves, hides or changes. */
export type TeacherNavSection = { id: string; label: string; items: TeacherNavId[] };
export const PRIMARY_SECTIONS: TeacherNavSection[] = [
  { id: "teaching", label: "التدريس", items: ["dashboard", "learning", "students", "assignments", "messages"] },
  { id: "activities", label: "المتابعة والأنشطة", items: ["projects", "reports", "games"] },
];
export const EXAM_SECTION_LABEL = "الامتحانات";
export const ACCOUNT_SECTION_LABEL = "الحساب";

export function activeNavId(state: TeacherNavState): TeacherNavId {
  switch (state.teacherView) {
    case "home": return "home";
    case "platform": return state.workspaceTab;
    case "learning": return "learning";
    case "games": return "games";
    case "messages": return "messages";
    case "project": return "projects";
    case "reports": return "reports";
    case "import": return "import";
    case "bank": return "bank";
    case "reviews": return "reviews";
    case "bagrut": return "bagrut";
    case "volunteer": return "volunteer";
    default: return "builder";
  }
}

export function projectTitle(state: TeacherNavState): string {
  const found = state.projectList.find(p => p.projectCode === state.projectCode);
  return found ? found.title : "مشروع " + state.projectCode;
}

export type CrumbModel = { label: string; navId?: TeacherNavId };

/** Breadcrumb model: ancestors carry the destination id they lead to; the last crumb is the current page. */
export function breadcrumbFor(state: TeacherNavState): CrumbModel[] {
  const active = activeNavId(state);
  if (active === "projects") {
    return state.projectCode
      ? [{ label: NAV_LABELS.projects, navId: "projects" }, { label: projectTitle(state) }]
      : [{ label: NAV_LABELS.projects }];
  }
  // UX-6c — the Exam Bank crumb leads to the management page; the page itself is a single crumb.
  if (active === "builder" || active === "import" || active === "reviews") return [{ label: EXAM_BANK_GROUP_LABEL, navId: "bank" }, { label: NAV_LABELS[active] }];
  return [{ label: NAV_LABELS[active] }];
}

export function pageTitleFor(state: TeacherNavState): string {
  const crumbs = breadcrumbFor(state);
  return crumbs[crumbs.length - 1].label;
}
