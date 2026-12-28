// H2-3 (docs/enterprise-h2-3-legacy-exam-editor.md) — the flat («القديم») exam editor: the open exam, its questions with their versions, marks,
// pictures, saving, quality check and repair, preview, export and local recovery draft. Moved out of App.tsx as it was. The edits themselves are
// pure (./examEdits); the heavy tools load on demand (./loadTools). What the page shares with other work stays in App and is passed in: the
// request the exam was made from, the error line, the notice, and which exam replaces this one.
import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { ExamDraft, ExamMetadata, ExamPlan, ExamQuestion, QuestionImageAsset } from "../App";
import { buildQualityIssues, type QualityIssue } from "../examDraftQualityChecks";
import type { ExamTheme } from "../examTheme";
import { hasRecoveryDraft, purgeLegacyRecoveryDraft, readRecoveryDraft, removeRecoveryDraft, writeRecoveryDraft } from "../legacyRecoveryDraft";
import type { useDeferredConfirm } from "../ui/useDeferredConfirm";
import { buildExamCopy, distributedMarks, exportRemarks, noImage, originalQuestion, recoveryExam, redoneQuestion, replacingImage, undoneQuestion, withDuplicatedQuestion, withMarks, withMetadata, withMovedQuestion, withQuestions, withUpdatedQuestion, withoutQuestion } from "./examEdits";
import { buildReplacementWithHistory, typeNames } from "./flatExamModel";
import { FLAT_TOOLS_ERROR_TEXT, loadFlatExamTools } from "./loadTools";
import type { AiProvider, ApiRequest } from "./tools";

export type LegacyExamEditorOptions = {
  apiRequest: ApiRequest;
  confirm: ReturnType<typeof useDeferredConfirm>["confirm"];
  loggedIn: boolean;
  /** Whose local recovery draft it is; "" until the teacher is known (none is read or written then). */
  recoveryTeacherId: string;
  aiProvider: AiProvider;
  /** The request the exam was made from: the recovery draft keeps it with the exam. */
  plan: ExamPlan | null;
  setPlan: (plan: ExamPlan | null) => void;
  examPrompt: string;
  setExamPrompt: (prompt: string) => void;
  templatesOpen: boolean;
  setBuilderError: Dispatch<SetStateAction<string>>;
  setActionNotice: (notice: string) => void;
  /** «حفظ كنسخة» succeeded: the open list of saved exams is read again. */
  afterCopySaved: () => Promise<void>;
};

export function useLegacyExamEditor({
  apiRequest, confirm, loggedIn, recoveryTeacherId, aiProvider, plan, setPlan, examPrompt, setExamPrompt, templatesOpen, setBuilderError, setActionNotice, afterCopySaved
}: LegacyExamEditorOptions) {
  const [exam, setExam] = useState<ExamDraft | null>(null);
  const [marksDistributionOpen, setMarksDistributionOpen] = useState(false);
  const [marksDistributionUsed, setMarksDistributionUsed] = useState(false);   // once opened, the lazy Dialog stays mounted
  const [globalInstruction, setGlobalInstruction] = useState("");
  const [questionBusy, setQuestionBusy] = useState<
    Record<string, boolean>
  >({});
  const [imageBusy, setImageBusy] = useState<
    Record<string, boolean>
  >({});
  const [imageNotice, setImageNotice] = useState<
    Record<string, string>
  >({});
  const [answerVisibility, setAnswerVisibility] = useState<
    Record<string, boolean>
  >({});

  const [previewMode, setPreviewMode] = useState<
    "edit" | "student" | "teacher"
  >("edit");

  const [saveBusy, setSaveBusy] = useState<
    "exam" | "template" | null
  >(null);

  const [qualityReport, setQualityReport] = useState<
    QualityIssue[] | null
  >(null);

  const [preAutoFixSnapshot, setPreAutoFixSnapshot] = useState<
    ExamDraft | null
  >(null);

  const [autoFixBusy, setAutoFixBusy] = useState(false);

  const [autoFixProgress, setAutoFixProgress] = useState<
    { current: number; total: number } | null
  >(null);

  const [exportBusy, setExportBusy] =
    useState(false);

  const [globalAiBusy, setGlobalAiBusy] =
    useState(false);

  const [hasUnsavedChanges, setHasUnsavedChanges] =
    useState(false);

  useEffect(() => {
    if (!hasUnsavedChanges) {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [hasUnsavedChanges]);

  const [lastCloudSaveAt, setLastCloudSaveAt] =
    useState("");

  const [recoveryAvailable, setRecoveryAvailable] =
    useState(false);
  // Batch-4 fix (D2): the local recovery draft belongs to the signed-in teacher (legacyRecoveryDraft); none is read or
  // written before the teacher is known, and the old draft under the shared key is deleted.
  useEffect(() => {
    purgeLegacyRecoveryDraft();
    setRecoveryAvailable(
      hasRecoveryDraft(
        recoveryTeacherId
      )
    );
  }, [recoveryTeacherId]);

  // H2-1 — the editor's tools load as soon as there is an exam to edit (or the templates are open), so the first click finds them ready.
  const flatToolsWanted = Boolean(exam) || templatesOpen;
  useEffect(() => {
    if (flatToolsWanted) loadFlatExamTools().catch(() => undefined);   // a warm-up only: the click that needs them tries again and says why
  }, [flatToolsWanted]);

  const totalCurrentMarks = useMemo(() => {
    if (!exam) {
      return 0;
    }

    return exam.questions.reduce(
      (sum, question) => sum + Number(question.marks || 0),
      0
    );
  }, [exam]);

  // FINAL_BUILDER_PHASE_6_AUTOSAVE
  useEffect(() => {
    if (
      !loggedIn ||
      !exam ||
      !hasUnsavedChanges
    ) {
      return;
    }

    const timer =
      window.setTimeout(
        () => {
          try {
            const payload = {
              exam:
                recoveryExam(
                  exam
                ),

              plan,

              examPrompt,

              savedAt:
                new Date()
                  .toISOString()
            };

            if (
              writeRecoveryDraft(
                recoveryTeacherId,
                JSON.stringify(
                  payload
                )
              )
            ) {
              setRecoveryAvailable(
                true
              );
            }
          }
          catch {
            // Recovery is best-effort.
          }
        },
        1800
      );

    return () =>
      window.clearTimeout(
        timer
      );
  }, [
    loggedIn,
    exam,
    plan,
    examPrompt,
    hasUnsavedChanges,
    recoveryTeacherId
  ]);

  function updateQuestion(
    examQuestionId: string,
    updater: (question: ExamQuestion) => ExamQuestion
  ) {
    setHasUnsavedChanges(
      true
    );

    setExam(current => current && withUpdatedQuestion(current, examQuestionId, updater));
  }

  function toggleLock(question: ExamQuestion) {
    updateQuestion(
      question.examQuestionId,
      current => ({
        ...current,
        locked: !current.locked
      })
    );
  }

  function toggleImage(question: ExamQuestion) {
    updateQuestion(
      question.examQuestionId,
      current => ({
        ...current,
        image: {
          ...current.image,
          visible: !current.image.visible
        }
      })
    );
  }

  function changeMarks(
    question: ExamQuestion,
    marks: number
  ) {
    updateQuestion(
      question.examQuestionId,
      current => ({
        ...current,
        marks: Math.max(0, marks)
      })
    );
  }

  function changeTeacherNote(
    question: ExamQuestion,
    note: string
  ) {
    updateQuestion(
      question.examQuestionId,
      current => ({
        ...current,
        teacherNote: note
      })
    );
  }

  function changeAiInstruction(
    question: ExamQuestion,
    instruction: string
  ) {
    updateQuestion(
      question.examQuestionId,
      current => ({
        ...current,
        aiInstruction: instruction
      })
    );
  }

  function setQuestionLoading(
    examQuestionId: string,
    value: boolean
  ) {
    setQuestionBusy(
      current => ({
        ...current,
        [examQuestionId]:
          value
      })
    );
  }

  function applyQuestionReplacement(
    currentQuestion: ExamQuestion,
    replacement: ExamQuestion
  ) {
    updateQuestion(
      currentQuestion
        .examQuestionId,

      () =>
        buildReplacementWithHistory(
          currentQuestion,
          replacement
        )
    );
  }

  async function runBankQuestionAction(
    question: ExamQuestion,
    options: {
      difficulty?: number;
      presentationType?:
        ExamQuestion["presentationType"];
      topic?: string;
    } = {}
  ) {
    if (
      question.locked ||
      questionBusy[
        question.examQuestionId
      ]
    ) {
      return;
    }

    setBuilderError("");

    setQuestionLoading(
      question.examQuestionId,
      true
    );

    try {
      const { requestBankQuestion } = await loadFlatExamTools();
      const result =
        await requestBankQuestion(apiRequest, exam, question, options);

      applyQuestionReplacement(
        question,
        result.question
      );
    }
    catch (error) {
      setBuilderError(
        error instanceof Error
          ? error.message
          : "Question bank action failed."
      );
    }
    finally {
      setQuestionLoading(
        question.examQuestionId,
        false
      );
    }
  }

  async function runAiQuestionAction(
    question: ExamQuestion,
    action:
      "modify" |
      "external"
  ) {
    if (
      question.locked ||
      questionBusy[
        question.examQuestionId
      ]
    ) {
      return;
    }

    const instruction =
      action === "modify"
        ? question
            .aiInstruction
            .trim()
        : "";

    if (
      action === "modify" &&
      !instruction
    ) {
      return;
    }

    setBuilderError("");

    setQuestionLoading(
      question.examQuestionId,
      true
    );

    try {
      const { requestAiQuestion } = await loadFlatExamTools();
      const result =
        await requestAiQuestion(apiRequest, question, action, instruction, aiProvider);

      applyQuestionReplacement(
        question,
        result.question
      );
    }
    catch (error) {
      setBuilderError(
        error instanceof Error
          ? error.message
          : "Question AI action failed."
      );
    }
    finally {
      setQuestionLoading(
        question.examQuestionId,
        false
      );
    }
  }


  async function convertQuestionType(
    question: ExamQuestion,
    targetType: ExamQuestion["presentationType"]
  ) {
    if (
      targetType === question.presentationType ||
      question.locked ||
      questionBusy[
        question.examQuestionId
      ]
    ) {
      return;
    }

    setBuilderError("");

    setQuestionLoading(
      question.examQuestionId,
      true
    );

    try {
      const { requestTypeConversion } = await loadFlatExamTools();
      applyQuestionReplacement(
        question,
        await requestTypeConversion(apiRequest, question, targetType, aiProvider)
      );

      setActionNotice(
        `✓ تم تحويل السؤال إلى ${typeNames[targetType]} مع الحفاظ على نفس السؤال.`
      );
    }
    catch (error) {
      setBuilderError(
        error instanceof Error
          ? error.message
          : "تعذر تحويل نوع السؤال."
      );
    }
    finally {
      setQuestionLoading(
        question.examQuestionId,
        false
      );
    }
  }


  function undoQuestion(
    question: ExamQuestion
  ) {
    const previous = undoneQuestion(question);
    if (previous) updateQuestion(question.examQuestionId, () => previous);
  }

  function redoQuestion(
    question: ExamQuestion
  ) {
    const next = redoneQuestion(question);
    if (next) updateQuestion(question.examQuestionId, () => next);
  }

  function restoreOriginalQuestion(
    question: ExamQuestion
  ) {
    const original = originalQuestion(question);
    if (original) updateQuestion(question.examQuestionId, () => original);
  }

  function deleteQuestionImage(
    question: ExamQuestion
  ) {
    if (question.locked) {
      return;
    }

    updateQuestion(question.examQuestionId, replacingImage(question, noImage()));
  }

  async function uploadQuestionImage(
    question: ExamQuestion,
    file: File
  ) {
    if (
      question.locked ||
      imageBusy[
        question.examQuestionId
      ]
    ) {
      return;
    }

    const allowedTypes =
      new Set([
        "image/png",
        "image/jpeg",
        "image/webp"
      ]);

    const contentType =
      String(
        file.type || ""
      )
        .toLowerCase();

    if (
      !allowedTypes.has(
        contentType
      )
    ) {
      const message =
        "يمكن رفع صور PNG أو JPG أو WEBP فقط.";

      setBuilderError(
        message
      );

      setImageNotice(
        current => ({
          ...current,
          [
            question.examQuestionId
          ]:
            message
        })
      );

      return;
    }

    /*
      Keep the exam JSON manageable because uploaded images
      are stored as portable data URLs inside the draft.
    */
    const maxBytes =
      3 * 1024 * 1024;

    if (
      file.size >
      maxBytes
    ) {
      const message =
        "حجم الصورة كبير جدًا. الحد الأقصى 3 MB.";

      setBuilderError(
        message
      );

      setImageNotice(
        current => ({
          ...current,
          [
            question.examQuestionId
          ]:
            message
        })
      );

      return;
    }

    setBuilderError("");

    setImageBusy(
      current => ({
        ...current,
        [
          question.examQuestionId
        ]:
          true
      })
    );

    setImageNotice(
      current => ({
        ...current,
        [
          question.examQuestionId
        ]:
          "جاري رفع الصورة من الحاسوب..."
      })
    );

    try {
      const dataUrl =
        await new Promise<string>(
          (
            resolve,
            reject
          ) => {
            const reader =
              new FileReader();

            reader.onload =
              () => {
                if (
                  typeof reader.result ===
                  "string"
                ) {
                  resolve(
                    reader.result
                  );
                }
                else {
                  reject(
                    new Error(
                      "تعذر قراءة الصورة."
                    )
                  );
                }
              };

            reader.onerror =
              () =>
                reject(
                  new Error(
                    "تعذر قراءة الصورة."
                  )
                );

            reader.readAsDataURL(
              file
            );
          }
        );

      const asset:
        QuestionImageAsset = {
          id:
            "uploaded-" +
            Date.now(),
          origin:
            "uploaded",
          contentType,
          dataUrl
        };

      updateQuestion(question.examQuestionId, replacingImage(question, { exists: true, visible: true, origin: "uploaded", assets: [asset], prompt: null }));

      setImageNotice(
        current => ({
          ...current,
          [
            question.examQuestionId
          ]:
            "تم رفع الصورة من الحاسوب بنجاح."
        })
      );
    }
    catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "تعذر رفع الصورة.";

      setBuilderError(
        message
      );

      setImageNotice(
        current => ({
          ...current,
          [
            question.examQuestionId
          ]:
            message
        })
      );
    }
    finally {
      setImageBusy(
        current => ({
          ...current,
          [
            question.examQuestionId
          ]:
            false
        })
      );
    }
  }


  async function generateQuestionImage(
    question:
      ExamQuestion
  ) {
    if (
      question.locked ||
      imageBusy[
        question
          .examQuestionId
      ]
    ) {
      return;
    }

    setBuilderError("");

    setImageBusy(
      current => ({
        ...current,

        [
          question
            .examQuestionId
        ]:
          true
      })
    );

    setImageNotice(
      current => ({
        ...current,

        [
          question
            .examQuestionId
        ]:
          "جاري إنشاء الصورة... قد يستغرق ذلك عدة ثوانٍ."
      })
    );

    try {
      const result =
        await apiRequest<{
          ok: true;

          model:
            string;

          prompt:
            string;

          asset:
            QuestionImageAsset;
        }>(
          "/api/generate-question-image",

          {
            method:
              "POST",

            body:
              JSON.stringify({
                question
              })
          }
        );

      updateQuestion(question.examQuestionId, replacingImage(question, { exists: true, visible: true, origin: "ai-generated", assets: [result.asset], prompt: result.prompt }));

      setImageNotice(
        current => ({
          ...current,

          [
            question
              .examQuestionId
          ]:
            "تم إنشاء الصورة بنجاح."
        })
      );
    }
    catch (error) {
      const message =
        error
        instanceof Error
          ? error.message
          : "تعذر إنشاء الصورة.";

      setImageNotice(
        current => ({
          ...current,

          [
            question
              .examQuestionId
          ]:
            "تعذر إنشاء الصورة: " +
            message
        })
      );

      setBuilderError(
        message
      );
    }
    finally {
      setImageBusy(
        current => ({
          ...current,

          [
            question
              .examQuestionId
          ]:
            false
        })
      );
    }
  }

  async function saveExamArtifact(
    kind:
      "exam" |
      "template"
  ) {
    if (
      !exam ||
      saveBusy
    ) {
      return;
    }

    setBuilderError("");

    setActionNotice("");

    setSaveBusy(
      kind
    );

    try {
      const result =
        await apiRequest<{
          ok: true;

          kind:
            string;

          blobName:
            string;

          savedAt:
            string;
        }>(
          "/api/save-exam-artifact",

          {
            method:
              "POST",

            body:
              JSON.stringify({
                kind,
                exam
              })
          }
        );

      if (
        kind ===
        "template"
      ) {
        setActionNotice(
          "✓ تم حفظ القالب بنجاح."
        );
      }
      else {
        setActionNotice(
          "✓ تم حفظ الامتحان بنجاح."
        );
      }

      console.log(
        "Saved:",
        result.blobName
      );
    }
    catch (error) {
      const message =
        error
        instanceof Error
          ? error.message
          : "تعذر الحفظ.";

      setBuilderError(
        message
      );
    }
    finally {
      setSaveBusy(
        null
      );
    }
  }

  function runQualityCheck() {
    if (!exam) {
      return;
    }

    const issues = buildQualityIssues(exam);
    setQualityReport(issues);

    if (issues.length === 0) {
      setActionNotice("✓ فحص الجودة اكتمل: لم يتم العثور على مشاكل.");
    }
    else {
      setActionNotice("⚠ فحص الجودة وجد " + issues.length + " ملاحظة.");
    }
  }

  // H2-1 — the exam as it is now, for a repair that had to wait for its tool.
  const latestExamRef = useRef(exam);
  useEffect(() => { latestExamRef.current = exam; });

  async function runAutoFix() {
    if (!exam || autoFixBusy) {
      return;
    }

    setAutoFixBusy(true);

    try {
      const { repairExam } = await loadFlatExamTools();
      // What the teacher changed while the tool was loading is part of what is repaired; an exam opened meanwhile is not.
      const current = latestExamRef.current;
      if (!current || current.examId !== exam.examId) {
        return;
      }
      setBuilderError(shown => shown === FLAT_TOOLS_ERROR_TEXT ? "" : shown);
      setPreAutoFixSnapshot(JSON.parse(JSON.stringify(current)) as ExamDraft);
      const { finalExam, finalIssues, fixedCount } = await repairExam(apiRequest, current, setAutoFixProgress);

      setAutoFixProgress(null);

      setHasUnsavedChanges(true);
      setExam(finalExam);

      setQualityReport(finalIssues);

      if (finalIssues.length === 0) {
        setActionNotice("✅ الامتحان جاهز — لم يتم العثور على مشاكل أساسية في الامتحان.");
      }
      else {
        setActionNotice("✅ تم إصلاح " + fixedCount + " مشاكل — ⚠ " + finalIssues.length + " مشكلة تحتاج مراجعة يدوية.");
      }
    }
    catch (error) {
      // The tool did not load, so nothing was repaired (a failed request never comes here: it is one question's remark).
      setBuilderError(error instanceof Error ? error.message : "تعذر الإصلاح التلقائي.");
    }
    finally {
      setAutoFixBusy(false);
      setAutoFixProgress(null);
    }
  }

  function undoAutoFix() {
    if (!preAutoFixSnapshot) {
      return;
    }
    setExam(preAutoFixSnapshot);
    setPreAutoFixSnapshot(null);
    setQualityReport(null);
    setActionNotice("↩ تم التراجع عن الإصلاح التلقائي.");
  }

  function showStudentCopy() {
    if (
      !exam
    ) {
      return;
    }

    setPreviewMode(
      "student"
    );

    setAnswerVisibility(
      {}
    );

    setActionNotice(
      "أنت الآن في معاينة نسخة الطالب."
    );

    window.setTimeout(
      () => {
        document
          .getElementById(
            "generated-exam"
          )
          ?.scrollIntoView({
            behavior:
              "smooth",

            block:
              "start"
          });
      },
      40
    );
  }

  function showTeacherCopy() {
    if (
      !exam
    ) {
      return;
    }

    const allAnswers:
      Record<string, boolean> =
      {};

    for (
      const question
      of exam.questions
    ) {
      allAnswers[
        question.examQuestionId
      ] = true;
    }

    setAnswerVisibility(
      allAnswers
    );

    setPreviewMode(
      "teacher"
    );

    setActionNotice(
      "أنت الآن في معاينة نسخة المعلم مع نموذج الإجابة."
    );

    window.setTimeout(
      () => {
        document
          .getElementById(
            "generated-exam"
          )
          ?.scrollIntoView({
            behavior:
              "smooth",

            block:
              "start"
          });
      },
      40
    );
  }

  function exitPreviewMode() {
    setPreviewMode(
      "edit"
    );

    setActionNotice(
      "تم الرجوع إلى وضع تحرير الامتحان."
    );
  }

  async function downloadExamForAI() {
    if (
      !exam ||
      exportBusy
    ) {
      return;
    }

    const preflightIssues =
      exportRemarks(
        exam,
        imageBusy
      );

    if (
      preflightIssues.length >
      0
    ) {
      setQualityReport(
        preflightIssues.map((message, index) => ({
          id: "export-preflight-" + index,
          code: "EXPORT_PREFLIGHT",
          autoFixable: false,
          message
        }))
      );

      const continueExport =
        await confirm({ title: "ملاحظات قبل التصدير", confirmLabel: "التصدير رغم ذلك", cancelLabel: "العودة للمراجعة", message:
          "وجد الفحص " +
          preflightIssues.length +
          " ملاحظة قبل التصدير.\n\n" +
          preflightIssues
            .slice(
              0,
              6
            )
            .join("\n") +
          (
            preflightIssues.length >
            6
              ? "\n..."
              : ""
          ) +
          "\n\nهل تريد التصدير رغم ذلك؟"
        });

      if (!continueExport) {
        setActionNotice(
          "تم إيقاف التصدير حتى تراجع الملاحظات."
        );

        return;
      }
    }

    setBuilderError("");

    setExportBusy(
      true
    );

    setActionNotice(
      "⏳ جارٍ تجهيز ملف AI وتنزيل الصور..."
    );

    try {
      const { downloadAiExport } = await loadFlatExamTools();
      await downloadAiExport(exam);

      setActionNotice(
        "✓ تم تنزيل ملف Tadris+ AI Export إلى الحاسوب."
      );
    }
    catch (error) {
      const message =
        error
        instanceof Error
          ? error.message
          : "تعذر تجهيز ملف AI.";

      setBuilderError(
        message
      );

      setActionNotice(
        "⚠ تعذر تنزيل ملف AI."
      );
    }
    finally {
      setExportBusy(
        false
      );
    }
  }

  function updateExamMetadata(
    field:
      keyof ExamMetadata,
    value:
      string
  ) {
    setHasUnsavedChanges(
      true
    );

    setExam(current => current && withMetadata(current, field, value));
  }

  function moveQuestion(
    index:
      number,
    direction:
      -1 | 1
  ) {
    setHasUnsavedChanges(
      true
    );

    setExam(current => current && withMovedQuestion(current, index, direction));
  }

  function duplicateQuestion(
    question:
      ExamQuestion,
    index:
      number
  ) {
    setHasUnsavedChanges(
      true
    );

    setExam(current => current && withDuplicatedQuestion(current, question, index));
  }

  async function deleteExamQuestion(
    question:
      ExamQuestion,
    index:
      number
  ) {
    const confirmed =
      await confirm({ title: "حذف سؤال من الامتحان", tone: "danger", confirmLabel: "حذف السؤال", cancelLabel: "إبقاء السؤال", message:
        "هل تريد حذف السؤال " +
        String(
          index + 1
        ) +
        " من الامتحان؟"
      });

    if (!confirmed) {
      return;
    }

    setHasUnsavedChanges(
      true
    );

    setExam(current => current && withoutQuestion(current, question.examQuestionId));
  }

  function autoDistributeMarks() {
    if (!exam || exam.questions.length === 0) {
      return;
    }
    setMarksDistributionUsed(true);
    setMarksDistributionOpen(true);
  }

  function applyMarksDistribution(mode: "1" | "2") {
    setMarksDistributionOpen(false);
    if (!exam || exam.questions.length === 0) {
      return;
    }

    const marks = distributedMarks(exam, mode);

    setExam(current => current && withMarks(current, marks));

    setHasUnsavedChanges(
      true
    );

    setActionNotice(
      mode === "1"
        ? "✓ تم توزيع العلامات بالتساوي."
        : "✓ تم توزيع العلامات حسب الصعوبة."
    );
  }

  function restoreRecoveryDraft() {
    try {
      const raw =
        readRecoveryDraft(
          recoveryTeacherId
        );

      if (!raw) {
        setRecoveryAvailable(
          false
        );

        return;
      }

      const payload =
        JSON.parse(
          raw
        ) as {
          exam:
            ExamDraft;
          plan:
            ExamPlan | null;
          examPrompt:
            string;
        };

      if (!payload.exam) {
        throw new Error(
          "Recovery draft is invalid."
        );
      }

      setExam(
        payload.exam
      );

      setPlan(
        payload.plan ||
        payload.exam.plan ||
        null
      );

      setExamPrompt(
        payload.examPrompt ||
        payload.exam
          .originalRequest ||
        ""
      );

      setPreviewMode(
        "edit"
      );

      setHasUnsavedChanges(
        true
      );

      setRecoveryAvailable(
        false
      );

      setActionNotice(
        "✓ تم استعادة المسودة المحلية. الصور الكبيرة المولدة بالذكاء الاصطناعي قد تحتاج إلى إعادة إنشاء."
      );
    }
    catch (error) {
      setBuilderError(
        error
        instanceof Error
          ? error.message
          : "تعذر استعادة المسودة."
      );
    }
  }

  function discardRecoveryDraft() {
    removeRecoveryDraft(
      recoveryTeacherId
    );

    setRecoveryAvailable(
      false
    );
  }

  async function saveExamAsCopy() {
    if (
      !exam ||
      saveBusy
    ) {
      return;
    }

    const now =
      new Date()
        .toISOString();

    const copy:
      ExamDraft =
        buildExamCopy(
          exam
        );

    setSaveBusy(
      "exam"
    );

    setBuilderError("");

    try {
      const result =
        await apiRequest<{
          ok: true;
          savedAt:
            string;
          blobName:
            string;
        }>(
          "/api/save-exam-artifact",

          {
            method:
              "POST",

            body:
              JSON.stringify({
                kind:
                  "exam",

                exam:
                  copy
              })
          }
        );

      setExam(
        copy
      );

      setHasUnsavedChanges(
        false
      );

      setLastCloudSaveAt(
        result.savedAt ||
        now
      );

      removeRecoveryDraft(
        recoveryTeacherId
      );

      setRecoveryAvailable(
        false
      );

      setActionNotice(
        "✓ تم حفظ نسخة جديدة، وأنت الآن تعمل على النسخة الجديدة."
      );

      await afterCopySaved();
    }
    catch (error) {
      setBuilderError(
        error
        instanceof Error
          ? error.message
          : "تعذر حفظ نسخة جديدة."
      );
    }
    finally {
      setSaveBusy(
        null
      );
    }
  }

  function setExamTheme(theme: ExamTheme) {
    setExam(current =>
      current
        ? { ...current, presentationTheme: theme, updatedAt: new Date().toISOString() }
        : current
    );
    setHasUnsavedChanges(true);
  }

  async function applyGlobalAiInstruction() {
    if (
      !exam ||
      !globalInstruction
        .trim() ||
      globalAiBusy
    ) {
      return;
    }

    setGlobalAiBusy(
      true
    );

    setBuilderError("");

    setActionNotice(
      "⏳ الذكاء الاصطناعي يحلل التعليمات العامة..."
    );

    try {
      const { analyzeExamInstruction, applyExamOperations } = await loadFlatExamTools();
      const analysis =
        await analyzeExamInstruction(apiRequest, exam, globalInstruction, aiProvider);

      const operations =
        analysis.operations ||
        [];

      if (
        operations.length ===
        0
      ) {
        setActionNotice(
          "لم يجد الذكاء الاصطناعي تغييرات ضرورية لتنفيذها."
        );

        return;
      }

      const confirmed =
        await confirm({ title: "تطبيق التعليمات العامة على الامتحان", confirmLabel: "تطبيق التعديلات", cancelLabel: "إلغاء", message:
          (
            analysis.summary ||
            "سيتم تعديل الامتحان."
          ) +
          "\n\nعدد العمليات: " +
          operations.length +
          "\n\nمتابعة؟"
        });

      if (!confirmed) {
        setActionNotice(
          "تم إلغاء تطبيق التعليمات العامة."
        );

        return;
      }

      const nextQuestions =
        await applyExamOperations(apiRequest, exam, operations, globalInstruction, aiProvider, setActionNotice);

      setExam(current => current && withQuestions(current, nextQuestions));

      setHasUnsavedChanges(
        true
      );

      setGlobalInstruction(
        ""
      );

      setActionNotice(
        "✓ تم تطبيق التعليمات العامة على " +
        operations.length +
        " عملية. الأسئلة المثبتة لم تتغير."
      );
    }
    catch (error) {
      setBuilderError(
        error
        instanceof Error
          ? error.message
          : "تعذر تطبيق التعليمات العامة."
      );
    }
    finally {
      setGlobalAiBusy(
        false
      );
    }
  }

  return {
    exam, setExam, marksDistributionOpen, setMarksDistributionOpen, marksDistributionUsed, globalInstruction, setGlobalInstruction,
    questionBusy, imageBusy, imageNotice, answerVisibility, setAnswerVisibility, previewMode, setPreviewMode, saveBusy, qualityReport,
    setQualityReport, preAutoFixSnapshot, autoFixBusy, autoFixProgress, exportBusy, globalAiBusy, hasUnsavedChanges, setHasUnsavedChanges,
    lastCloudSaveAt, recoveryAvailable, totalCurrentMarks, toggleLock, toggleImage, changeMarks, changeTeacherNote, changeAiInstruction,
    runBankQuestionAction, runAiQuestionAction, convertQuestionType, undoQuestion, redoQuestion, restoreOriginalQuestion, deleteQuestionImage,
    uploadQuestionImage, generateQuestionImage, saveExamArtifact, runQualityCheck, runAutoFix, undoAutoFix, showStudentCopy, showTeacherCopy,
    exitPreviewMode, downloadExamForAI, updateExamMetadata, moveQuestion, duplicateQuestion, deleteExamQuestion, autoDistributeMarks,
    applyMarksDistribution, restoreRecoveryDraft, discardRecoveryDraft, saveExamAsCopy, setExamTheme, applyGlobalAiInstruction
  };
}
