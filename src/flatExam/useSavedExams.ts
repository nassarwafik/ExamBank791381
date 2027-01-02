// H2-4 (docs/enterprise-h2-4-saved-exams-templates.md) — «الامتحانات المحفوظة»: the list and its actions (read, open, delete, turn a flat
// exam into a structured one). Moved out of App.tsx as it was. What an opened exam replaces on the page is App's: openStructured / openFlat.
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { ExamDraft } from "../App";
import { newExamId } from "../examIds";
import { isStructuredExam } from "../examShape";
import type { StructuredExam } from "../examTypes";
import type { useExamStudioController } from "../studio/useExamStudioController";
import type { useDeferredConfirm } from "../ui/useDeferredConfirm";
import type { ApiRequest } from "./tools";

export type SavedExamListItem = {
  blobName: string;
  examId: string;
  title: string;
  savedAt: string;
  questionCount: number;
  totalMarks: number;
};

export type SavedExamsOptions = {
  apiRequest: ApiRequest;
  confirm: ReturnType<typeof useDeferredConfirm>["confirm"];
  setBuilderError: Dispatch<SetStateAction<string>>;
  setActionNotice: (notice: string) => void;
  /** Opens a structured exam in the builder. */
  openStructured: ReturnType<typeof useExamStudioController>["openExam"];
  /** A saved flat exam takes the place of whatever the page had open. */
  openFlat: (exam: ExamDraft) => void;
};

export function useSavedExams({ apiRequest, confirm, setBuilderError, setActionNotice, openStructured, openFlat }: SavedExamsOptions) {
  const [savedExams, setSavedExams] = useState<SavedExamListItem[]>([]);
  const [savedExamsOpen, setSavedExamsOpen] = useState(false);
  const [savedExamsBusy, setSavedExamsBusy] = useState(false);
  // TR1 — the scroll to an opened flat exam is due 80 ms later: a page that is gone by then (signed out, closed) never scrolls.
  const scrollTimer = useRef<number | undefined>(undefined);
  useEffect(() => { const timer = scrollTimer; return () => window.clearTimeout(timer.current); }, []);

  async function loadSavedExams() {
    setSavedExamsBusy(true);
    setBuilderError("");
    try {
      const result = await apiRequest<{ ok: true; exams: SavedExamListItem[] }>("/api/saved-exams", { method: "GET" });
      setSavedExams(result.exams || []);
    }
    catch (error) {
      setBuilderError(error instanceof Error ? error.message : "تعذر قراءة الامتحانات المحفوظة.");
    }
    finally {
      setSavedExamsBusy(false);
    }
  }

  async function toggleSavedExams() {
    if (savedExamsOpen) {
      setSavedExamsOpen(false);
      return;
    }
    setSavedExamsOpen(true);
    await loadSavedExams();
  }

  // Phase 21F.9 (D1) — «تحويل إلى منظّم» from «امتحاناتي»: the saved legacy exam is loaded and converted into a NEW structured exam
  // (fresh id, create-only on its first save); the legacy original stays exactly as it is on the server.
  async function convertSavedLegacyExam(item: SavedExamListItem) {
    setSavedExamsBusy(true);
    setBuilderError("");
    try {
      const result = await apiRequest<{ ok: true; exam: ExamDraft }>("/api/saved-exams", { method: "POST", body: JSON.stringify({ action: "load", blobName: item.blobName }) });
      const loaded = result.exam as unknown as Record<string, unknown>;
      if (isStructuredExam(loaded)) { await openSavedExam(item); return; }
      const { legacyToStructured } = await import("../examBuilderState");
      const converted = legacyToStructured(loaded);
      openStructured({ ...converted, examId: newExamId(), title: (converted.title?.trim() || "امتحان") + " (منظّم)", status: "draft" }, "unsaved", null,
        "✓ حُوّل الامتحان القديم إلى امتحان منظّم جديد — النسخة القديمة باقية كما هي. احفظه ليُحفظ على الخادم.");
    }
    catch (error) {
      setBuilderError(error instanceof Error ? error.message : "تعذر تحويل الامتحان القديم.");
    }
    finally {
      setSavedExamsBusy(false);
    }
  }

  async function openSavedExam(item: SavedExamListItem) {
    setSavedExamsBusy(true);
    setBuilderError("");
    try {
      // Phase 21F.0 — `etag`: the version a conditional save starts from.
      const result = await apiRequest<{ ok: true; exam: ExamDraft; savedAt?: string; etag?: string | null }>(
        "/api/saved-exams", { method: "POST", body: JSON.stringify({ action: "load", blobName: item.blobName }) });
      const loadedExam = result.exam;

      // A saved STRUCTURED exam (has sections[]) opens in the Structured Exam Builder; a legacy flat
      // exam continues to open in the existing editor exactly as before.
      if (isStructuredExam(loadedExam)) {
        openStructured(loadedExam as unknown as StructuredExam, "saved", typeof result.etag === "string" && result.etag ? result.etag : undefined);
        setSavedExamsOpen(false);
        setActionNotice("✓ تم فتح امتحان منظّم للتعديل.");
        return;
      }

      openFlat(loadedExam);
      setSavedExamsOpen(false);
      setActionNotice("✓ تم فتح الامتحان المحفوظ ويمكنك متابعة تعديله.");
      window.clearTimeout(scrollTimer.current);
      scrollTimer.current = window.setTimeout(() => {
        document.getElementById("generated-exam")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    }
    catch (error) {
      setBuilderError(error instanceof Error ? error.message : "تعذر فتح الامتحان.");
    }
    finally {
      setSavedExamsBusy(false);
    }
  }

  async function deleteSavedExam(item: SavedExamListItem) {
    const confirmed = await confirm({
      title: "حذف امتحان محفوظ", tone: "danger", confirmLabel: "حذف الامتحان", cancelLabel: "إبقاء الامتحان",
      message: "هل تريد حذف الامتحان المحفوظ:\n" + item.title + "؟"
    });
    if (!confirmed) return;

    setSavedExamsBusy(true);
    setBuilderError("");
    try {
      await apiRequest<{ ok: true; deleted: boolean }>("/api/saved-exams", { method: "POST", body: JSON.stringify({ action: "delete", blobName: item.blobName }) });
      setSavedExams(current => current.filter(saved => saved.blobName !== item.blobName));
      setActionNotice("✓ تم حذف الامتحان المحفوظ.");
    }
    catch (error) {
      setBuilderError(error instanceof Error ? error.message : "تعذر حذف الامتحان.");
    }
    finally {
      setSavedExamsBusy(false);
    }
  }

  return { savedExams, savedExamsOpen, savedExamsBusy, loadSavedExams, toggleSavedExams, openSavedExam, convertSavedLegacyExam, deleteSavedExam };
}
