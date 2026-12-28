// H2-4 (docs/enterprise-h2-4-saved-exams-templates.md) — «القوالب»: the list of saved templates and its actions (read, a new exam from one,
// delete). Moved out of App.tsx as it was. What the new exam replaces on the page is App's: openGenerated.
import { useState, type Dispatch, type SetStateAction } from "react";
import type { ExamDraft } from "../App";
import type { useDeferredConfirm } from "../ui/useDeferredConfirm";
import { loadFlatExamTools } from "./loadTools";
import type { createExamFromTemplate } from "./templates";
import type { ApiRequest } from "./tools";

export type SavedTemplateListItem = {
  blobName: string;
  templateId: string;
  title: string;
  savedAt: string;
  totalMarks: number;
  totalQuestions: number;
};

export type ExamTemplatesOptions = {
  apiRequest: ApiRequest;
  confirm: ReturnType<typeof useDeferredConfirm>["confirm"];
  /** Another exam is being generated: no template is used meanwhile. */
  generateBusy: boolean;
  setBuilderError: Dispatch<SetStateAction<string>>;
  setActionNotice: (notice: string) => void;
  /** The exam made from a template takes the place of the open one, with the template's request. */
  openGenerated: (exam: ExamDraft, template: Awaited<ReturnType<typeof createExamFromTemplate>>["template"]) => void;
};

export function useExamTemplates({ apiRequest, confirm, generateBusy, setBuilderError, setActionNotice, openGenerated }: ExamTemplatesOptions) {
  const [templates, setTemplates] = useState<SavedTemplateListItem[]>([]);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templatesBusy, setTemplatesBusy] = useState(false);

  async function loadTemplates() {
    setTemplatesBusy(true);
    setBuilderError("");
    try {
      const result = await apiRequest<{ ok: true; templates: SavedTemplateListItem[] }>("/api/templates", { method: "GET" });
      setTemplates(result.templates || []);
    }
    catch (error) {
      setBuilderError(error instanceof Error ? error.message : "تعذر قراءة القوالب.");
    }
    finally {
      setTemplatesBusy(false);
    }
  }

  async function toggleTemplates() {
    if (templatesOpen) {
      setTemplatesOpen(false);
      return;
    }
    setTemplatesOpen(true);
    await loadTemplates();
  }

  async function applyTemplate(item: SavedTemplateListItem) {
    if (templatesBusy || generateBusy) return;
    setTemplatesBusy(true);
    setBuilderError("");
    try {
      const { createExamFromTemplate } = await loadFlatExamTools();
      const { template, freshExam } = await createExamFromTemplate(apiRequest, item.blobName);
      openGenerated(freshExam, template);
      setTemplatesOpen(false);
      setActionNotice("✓ تم إنشاء امتحان جديد من القالب.");
    }
    catch (error) {
      setBuilderError(error instanceof Error ? error.message : "تعذر استخدام القالب.");
    }
    finally {
      setTemplatesBusy(false);
    }
  }

  async function deleteTemplate(item: SavedTemplateListItem) {
    const confirmed = await confirm({
      title: "حذف قالب", tone: "danger", confirmLabel: "حذف القالب", cancelLabel: "إبقاء القالب",
      message: "هل تريد حذف القالب:\n" + item.title + "؟"
    });
    if (!confirmed) return;

    setTemplatesBusy(true);   // the error line is not cleared here (as before the move)
    try {
      await apiRequest<{ ok: true; deleted: boolean }>("/api/templates", { method: "POST", body: JSON.stringify({ action: "delete", blobName: item.blobName }) });
      setTemplates(current => current.filter(template => template.blobName !== item.blobName));
      setActionNotice("✓ تم حذف القالب.");
    }
    catch (error) {
      setBuilderError(error instanceof Error ? error.message : "تعذر حذف القالب.");
    }
    finally {
      setTemplatesBusy(false);
    }
  }

  return { templates, templatesOpen, templatesBusy, loadTemplates, toggleTemplates, applyTemplate, deleteTemplate };
}
