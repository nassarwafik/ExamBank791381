import type { SaveIssue } from "./useExamStudioController";

// ES8 — what the Studio knows about saving beyond the history's own state (examHistory.ts), and the case it amounts to.
/** How the message of a failed autosave begins: where the failure itself is shown, the message is not repeated. */
export const QUIET_SAVE_FAILED = "تعذّر الحفظ التلقائي";
export type StudioSaveFacts = {
  issue: SaveIssue | null;
  /** A save was refused because the server holds a newer version, and the teacher has not chosen yet. */
  conflict: boolean;
  onOpenConflict?: () => void;
  /** The server has never held this exam: nothing is saved automatically before the first save. */
  neverSaved: boolean;
  /** The exam was created in this session and no assignment can have been made from it yet. Absent or false: not known. */
  unassigned?: boolean;
};
export type StudioSaveView = "never" | "failed" | "conflict" | null;
/** What replaces «تغييرات غير محفوظة» in the save status; null: the history's own state says it. */
export function saveView(facts: StudioSaveFacts | undefined, state: string | undefined): StudioSaveView {
  if (!facts || (state !== "dirty" && state !== "recovered")) return null;
  return facts.conflict ? "conflict" : facts.issue ? "failed" : facts.neverSaved && state === "dirty" ? "never" : null;
}
