// UX-S2 (approved design docs/enterprise-ux-student-s2.md) — the student portal's five views and their links. Pure functions only
// (no React, no storage): the portal owns the state; a view's link is `#/s/<view>`. The prefix keeps the student's links apart from
// the other surfaces' hashes (#/owner, #/invite/…, #/handoff/…), so main.tsx never reloads for them.
import { IconAssignments, IconBook, IconDashboard, IconGraduation, IconHeart, IconProjects, IconReports } from "../icons";

export type StudentView = "today" | "learning" | "tasks" | "progress" | "bagrut" | "projects" | "volunteer";
export type StudentViewDef = { key: StudentView; label: string; ariaLabel: string; heading: string; Icon: typeof IconBook };

/** The five views in reading order. `heading` is the id of the heading that receives focus when the student opens the view. */
export const STUDENT_VIEWS: readonly StudentViewDef[] = [
  { key: "today", label: "اليوم", ariaLabel: "انتقل إلى اليوم", heading: "eb-sp-welcome", Icon: IconDashboard },
  { key: "learning", label: "المواد", ariaLabel: "انتقل إلى موادي التعليمية", heading: "eb-sp-learning-title", Icon: IconBook },
  { key: "tasks", label: "الواجبات", ariaLabel: "انتقل إلى المهام والواجبات", heading: "eb-sp-tasks-title", Icon: IconAssignments },
  { key: "progress", label: "التقدم", ariaLabel: "انتقل إلى تقدّمي وقوتي", heading: "eb-sp-progress-title", Icon: IconReports },
  { key: "projects", label: "المشاريع", ariaLabel: "انتقل إلى مشاريعي", heading: "eb-sp-projects-title", Icon: IconProjects }
];

/**
 * TV6 — «تطوعي» (owner decision ق15, docs/enterprise-volunteer-tv-plan.md §5.11): a SIXTH view after «المشاريع», offered only to a
 * student whose home class is in a volunteer center (the server's answer, GET /api/student-volunteer). It is kept apart from the five
 * so every place that lists the five keeps them; the portal adds it when the server says so (studentViews).
 */
export const VOLUNTEER_VIEW: StudentViewDef = { key: "volunteer", label: "تطوعي", ariaLabel: "انتقل إلى تطوعي", heading: "eb-sp-volunteer-title", Icon: IconHeart };

/**
 * BGR19 — «بجروتي+» (owner decision 2026-12-09, docs/enterprise-bagrut-bgr-plan.md §33): the student's Bagrut card as a view of its
 * own, RIGHT AFTER «التقدم», offered only to a student who has a card (the server's answer, GET /api/student-bagrut). Like «تطوعي» it
 * is kept apart from the five; `emphasis` marks it as the portal's highlighted destination (presentation only).
 */
export const BAGRUT_VIEW: StudentViewDef = { key: "bagrut", label: "بجروتي+", ariaLabel: "انتقل إلى بجروتي+", heading: "eb-sbg-title", Icon: IconGraduation };

/** The views to offer: the five; «بجروتي+» after «التقدم» when the student has a Bagrut card; «تطوعي» last with a volunteer center. */
export function studentViews(withVolunteer: boolean, withBagrut = false): readonly StudentViewDef[] {
  if (!withVolunteer && !withBagrut) return STUDENT_VIEWS;
  const out: StudentViewDef[] = [];
  for (const v of STUDENT_VIEWS) { out.push(v); if (v.key === "progress" && withBagrut) out.push(BAGRUT_VIEW); }
  if (withVolunteer) out.push(VOLUNTEER_VIEW);
  return out;
}

const PREFIX = "#/s/";
const ALL_VIEWS: readonly StudentViewDef[] = [...STUDENT_VIEWS, BAGRUT_VIEW, VOLUNTEER_VIEW];
const KEYS = new Set<string>(ALL_VIEWS.map(v => v.key));

/** The link of a view. */
export const viewHash = (view: StudentView): string => PREFIX + view;

/** Whether a hash is a student-view link at all (any other hash belongs to someone else and is left alone). */
export const isStudentViewHash = (hash: string): boolean => String(hash || "").startsWith(PREFIX);

/**
 * The view a hash opens. No link, an unknown view, or «المشاريع» when the student has no project → «اليوم» (never an empty page).
 * `hasProjects` is the project panel's own answer (its read decides; the portal never guesses); `hasVolunteer` the same for «تطوعي».
 */
export function viewFromHash(hash: string, hasProjects: boolean, hasVolunteer = false, hasBagrut = false): StudentView {
  if (!isStudentViewHash(hash)) return "today";
  const key = String(hash).slice(PREFIX.length).split(/[/?#]/)[0];
  if (!KEYS.has(key)) return "today";
  if (key === "projects" && !hasProjects) return "today";
  if (key === "volunteer" && !hasVolunteer) return "today";
  if (key === "bagrut" && !hasBagrut) return "today";
  return key as StudentView;
}

/** The heading id that receives focus for a view. */
export const viewHeading = (view: StudentView): string => (ALL_VIEWS.find(v => v.key === view) || STUDENT_VIEWS[0]).heading;
