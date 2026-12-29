// H2-5 (docs/enterprise-h2-5-page-components.md) — the open flat exam: its details, marks, questions, quality report, previews and actions. Moved
// out of App.tsx as it was; the exam and every action on it are useLegacyExamEditor's.
import { lazy, Suspense } from "react";
import { createPortal } from "react-dom";
import type { ExamDraft, ExamQuestion } from "../App";
import { EXAM_THEMES, normalizeExamTheme, THEME_LABELS } from "../examTheme";
import { IconChevronDown, IconImage, IconLock, IconSparkles } from "../icons";
import { findGeneralInstructionTemplate, GENERAL_INSTRUCTION_TEMPLATES } from "../instructionTemplates";
import { lazyWithRetry } from "../lazyWithRetry";
import { QuestionTextBlock } from "../questionContent";
import { SAVE_LABELS } from "../teacher/saveLabels";
import ThemeMiniPreview from "../ThemeMiniPreview";
import { defaultExamMetadata, difficultyNames, extractIpRanges, getHistory, getRedoStack, getWordBank, typeNames } from "./flatExamModel";
import type { LegacyExamEditorOptions, useLegacyExamEditor } from "./useLegacyExamEditor";

// Phase 21D-B.3 bundle relief — the flat-exam theme preview is a user-opened dialog, so it loads on demand (one-shot deployment recovery).
const ExamPreview = lazy(lazyWithRetry(() => import("../ExamPreview"), "teacher-theme-preview"));

export type FlatExamViewProps = {
  exam: ExamDraft;
  editor: ReturnType<typeof useLegacyExamEditor>;
  confirm: LegacyExamEditorOptions["confirm"];
  actionNotice: string;
  themePreviewOpen: boolean;
  setThemePreviewOpen: (open: boolean) => void;
  openStructuredFromLegacy: () => Promise<void>;
};

function scrollToQuestion(
  examQuestionId:
    string
) {
  document
    .getElementById(
      "question-" +
      examQuestionId
    )
    ?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
}

function renderAnswer(answer: Record<string, unknown>) {
  return (
    <pre className="answer-box">
      {JSON.stringify(answer, null, 2)}
    </pre>
  );
}

export default function FlatExamView({ exam, editor, confirm, actionNotice, themePreviewOpen, setThemePreviewOpen, openStructuredFromLegacy }: FlatExamViewProps) {
  const {
    globalInstruction, setGlobalInstruction, questionBusy, imageBusy, imageNotice, answerVisibility, setAnswerVisibility, previewMode, saveBusy,
    qualityReport, setQualityReport, preAutoFixSnapshot, autoFixBusy, autoFixProgress, exportBusy, globalAiBusy, hasUnsavedChanges, lastCloudSaveAt,
    recoveryAvailable, totalCurrentMarks, toggleLock, toggleImage, changeMarks, changeTeacherNote, changeAiInstruction, runBankQuestionAction,
    runAiQuestionAction, convertQuestionType, undoQuestion, redoQuestion, restoreOriginalQuestion, deleteQuestionImage, uploadQuestionImage,
    generateQuestionImage, saveExamArtifact, runQualityCheck, runAutoFix, undoAutoFix, showStudentCopy, showTeacherCopy, exitPreviewMode,
    downloadExamForAI, updateExamMetadata, moveQuestion, duplicateQuestion, deleteExamQuestion, autoDistributeMarks, saveExamAsCopy, setExamTheme,
    applyGlobalAiInstruction
  } = editor;
  return (
    <section
      className={
        "generated-exam preview-" +
        previewMode
      }
      id="generated-exam"
    >
      {previewMode !== "edit" && (
        <div className="preview-mode-bar">
          <div>
            <strong>
              {previewMode === "student"
                ? "👨‍🎓 نسخة الطالب"
                : "👨‍🏫 نسخة المعلم"}
            </strong>

            <span>
              {previewMode === "student"
                ? "هذه هي النسخة النظيفة التي يراها الطالب."
                : "نسخة المعلم مع نموذج الإجابة."}
            </span>
          </div>

          <div className="preview-mode-actions">
            <button
              onClick={exitPreviewMode}
            >
              العودة للتحرير
            </button>

            <button
              className="preview-download-button"
              onClick={
                downloadExamForAI
              }
              disabled={
                exportBusy
              }
            >
              {exportBusy
                ? "⏳ جارٍ تجهيز ملف AI..."
                : "⬇️ تنزيل للـ AI"}
            </button>
          </div>
        </div>
      )}

      <div className="exam-preview-heading">
        <div>
          <span>
            معاينة الامتحان
          </span>

          <strong>
            نسخة العمل الخاصة بالمعلم
          </strong>
        </div>

        <small>
          عدّل الأسئلة من الأدوات أسفل كل سؤال
        </small>
      </div>

      <div className="builder-workspace">
      <aside className="builder-side">
      <div className="exam-toolbar-card">
        <div className="section-title-row">
          <div>
            <span className="eyebrow">مسودة الامتحان</span>
            <h2>{exam.title}</h2>
            <p className="exam-id">{exam.examId}</p>
          </div>

          <div className="exam-total">
            <strong>{totalCurrentMarks}</strong>
            <span>/ {exam.totalMarks} علامة</span>
          </div>
        </div>

        <button
          className="convert-structured-btn"
          onClick={() => { void openStructuredFromLegacy(); }}
          title="حوّل هذا الامتحان إلى امتحان منظّم بأقسام دون فقدان الأسئلة"
        >
          🧱 تحويل إلى امتحان منظّم
        </button>

        <div className="stat-grid compact-grid">
          <div className="stat-box">
            <strong>{exam.questions.length}</strong>
            <span>الأسئلة</span>
          </div>
          <div className="stat-box">
            <strong>{exam.summary.sections.BASIC || 0}</strong>
            <span>BASIC</span>
          </div>
          <div className="stat-box">
            <strong>
              {exam.summary.sections.INFRASTRUCTURE || 0}
            </strong>
            <span>INFRASTRUCTURE</span>
          </div>
          <div className="stat-box">
            <strong>{exam.summary.images}</strong>
            <span>صور</span>
          </div>
        </div>

        {exam.warnings.length > 0 && (
          <div className="warning-panel">
            <strong>ملاحظات على المطابقة:</strong>
            <ul>
              {exam.warnings.map((warning, index) => (
                <li key={`${warning}-${index}`}>
                  {warning}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="global-ai-box">
          <label>
            تعليمات للامتحان كاملًا
            <textarea
              value={globalInstruction}
              onChange={event =>
                setGlobalInstruction(event.target.value)
              }
              placeholder="مثال: اجعل الامتحان أسهل قليلًا، ولا تغيّر الأسئلة المقفلة، واستبدل سؤالين DHCP بسؤالين VLAN..."
            />
          </label>

          <button
            className="secondary-primary-button"
            onClick={applyGlobalAiInstruction}
            disabled={
              !globalInstruction.trim() ||
              globalAiBusy
            }
          >
            {globalAiBusy
              ? "⏳ جارٍ تحليل وتنفيذ التغييرات..."
              : "🤖 تطبيق على الامتحان بالذكاء الاصطناعي"}
          </button>
        </div>
      </div>

      <div className="save-status-line">
        <span
          className={
            hasUnsavedChanges
              ? "save-dot unsaved"
              : "save-dot saved"
          }
        />

        <strong>
          {hasUnsavedChanges
            ? SAVE_LABELS.dirty
            : SAVE_LABELS.saved}
        </strong>

        {lastCloudSaveAt && (
          <small>
            آخر حفظ سحابي:{" "}
            {new Date(
              lastCloudSaveAt
            ).toLocaleString(
              "ar"
            )}
          </small>
        )}

        {recoveryAvailable &&
          hasUnsavedChanges && (
            <small>
              · توجد نسخة استرجاع محلية
            </small>
          )}
      </div>

      <details
        className="exam-metadata-card"
      >
        <summary>
          📝 بيانات ورأس الامتحان
        </summary>

        <div className="exam-metadata-grid">
          <label>
            اسم المدرسة
            <input
              value={
                exam.metadata
                  ?.school ||
                ""
              }
              onChange={event =>
                updateExamMetadata(
                  "school",
                  event.target.value
                )
              }
              placeholder="مثال: المدرسة الثانوية"
            />
          </label>

          <label>
            الموضوع
            <input
              value={
                exam.metadata
                  ?.subject ||
                "شبكات الاتصال"
              }
              onChange={event =>
                updateExamMetadata(
                  "subject",
                  event.target.value
                )
              }
            />
          </label>

          <label>
            الصف
            <input
              value={
                exam.metadata
                  ?.grade ||
                ""
              }
              onChange={event =>
                updateExamMetadata(
                  "grade",
                  event.target.value
                )
              }
              placeholder="مثال: العاشر"
            />
          </label>

          <label>
            الشعبة
            <input
              value={
                exam.metadata
                  ?.className ||
                ""
              }
              onChange={event =>
                updateExamMetadata(
                  "className",
                  event.target.value
                )
              }
            />
          </label>

          <label>
            اسم المعلم
            <input
              value={
                exam.metadata
                  ?.teacherName ||
                ""
              }
              onChange={event =>
                updateExamMetadata(
                  "teacherName",
                  event.target.value
                )
              }
            />
          </label>

          <label>
            التاريخ
            <input
              type="date"
              value={
                exam.metadata
                  ?.date ||
                ""
              }
              onChange={event =>
                updateExamMetadata(
                  "date",
                  event.target.value
                )
              }
            />
          </label>

          <label>
            مدة الامتحان
            <input
              value={
                exam.metadata
                  ?.duration ||
                ""
              }
              onChange={event =>
                updateExamMetadata(
                  "duration",
                  event.target.value
                )
              }
              placeholder="مثال: 90 دقيقة"
            />
          </label>

          <label>
            الفصل الدراسي
            <input
              value={
                exam.metadata
                  ?.semester ||
                ""
              }
              onChange={event =>
                updateExamMetadata(
                  "semester",
                  event.target.value
                )
              }
            />
          </label>

          <label className="metadata-full">
            تعليمات عامة للطلاب
            <div className="sb-template-controls">
              <select
                className="sb-input sb-input-sm"
                value=""
                aria-label="قوالب التعليمات العامة"
                onChange={async event => {
                  // Roadmap #17 — general instruction template = plain TEXT starting point. Sets only
                  // metadata.generalInstructions; never affects grading rules. Confirms before replace.
                  const t = findGeneralInstructionTemplate(event.target.value);
                  event.target.value = "";
                  if (!t) return;
                  if (
                    (exam.metadata?.generalInstructions || "").trim() &&
                    !(await confirm({ title: "استبدال التعليمات العامة", message: "سيستبدل هذا القالب نص التعليمات العامة الحالي. هل تريد المتابعة؟", confirmLabel: "استبدال التعليمات", cancelLabel: "إبقاء التعليمات", initialFocus: "cancel" }))
                  )
                    return;
                  updateExamMetadata("generalInstructions", t.text);
                }}
              >
                <option value="">قوالب التعليمات العامة…</option>
                {GENERAL_INSTRUCTION_TEMPLATES.map(t => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </div>
            <textarea
              value={
                exam.metadata
                  ?.generalInstructions ||
                defaultExamMetadata()
                  .generalInstructions
              }
              onChange={event =>
                updateExamMetadata(
                  "generalInstructions",
                  event.target.value
                )
              }
            />
          </label>
        </div>
      </details>

      <nav className="question-jump-bar builder-navigator">
        <div className="builder-navigator-head">
          <strong>
            الانتقال إلى سؤال
          </strong>
          <span className="builder-navigator-count">
            {exam.questions.length}
          </span>
        </div>

        <div className="builder-navigator-grid">
          {exam.questions.map(
            (
              question,
              index
            ) => (
              <button
                className="builder-navigator-item"
                key={
                  "jump-" +
                  question.examQuestionId
                }
                onClick={() =>
                  scrollToQuestion(
                    question
                      .examQuestionId
                  )
                }
                title={
                  "السؤال " +
                  String(
                    index + 1
                  ) +
                  (
                    question.locked
                      ? " · مثبت"
                      : ""
                  )
                }
              >
                <span className="builder-navigator-number">
                  {index + 1}
                </span>

                <span className="builder-navigator-meta">
                  <span className="builder-navigator-difficulty">
                    {difficultyNames[question.difficulty] || question.difficulty}
                  </span>
                  <span className="builder-navigator-marks">
                    {question.marks}
                  </span>
                </span>

                <span className="builder-navigator-badges">
                  {question.locked && (
                    <IconLock size={11} />
                  )}

                  {question.image
                    ?.exists && (
                    <IconImage size={11} />
                  )}

                  {question.origin ===
                    "ai-generated" && (
                    <IconSparkles size={11} />
                  )}
                </span>
              </button>
            )
          )}
        </div>
      </nav>
      </aside>

      <div className="builder-main">
      <div className="questions-list">
        {exam.questions.map((question, index) => {
          const answerShown =
            answerVisibility[question.examQuestionId] === true;

          return (
            <article
              id={"question-" + question.examQuestionId}
              className={`question-card difficulty-${question.difficulty} ${
                question.locked ? "question-locked" : ""
              }`}
              key={question.examQuestionId}
            >
            <div className="question-header">
              <div className="question-top-row">
                <div className="question-number">
                  السؤال {index + 1}
                </div>

                <div className="question-top-actions">
                  <div className="question-order-actions">
                    <button
                      title="نقل للأعلى"
                      aria-label="نقل للأعلى"
                      onClick={() =>
                        moveQuestion(
                          index,
                          -1
                        )
                      }
                      disabled={
                        index === 0
                      }
                    >
                      ↑
                    </button>

                    <button
                      title="نقل للأسفل"
                      aria-label="نقل للأسفل"
                      onClick={() =>
                        moveQuestion(
                          index,
                          1
                        )
                      }
                      disabled={
                        index ===
                        exam.questions.length -
                          1
                      }
                    >
                      ↓
                    </button>

                    <button
                      title="نسخ السؤال"
                      aria-label="نسخ السؤال"
                      onClick={() =>
                        duplicateQuestion(
                          question,
                          index
                        )
                      }
                    >
                      ⧉
                    </button>

                    <button
                      className="question-delete-mini"
                      title="حذف السؤال"
                      aria-label="حذف السؤال"
                      onClick={() =>
                        deleteExamQuestion(
                          question,
                          index
                        )
                      }
                    >
                      🗑
                    </button>
                  </div>

                  <label className="marks-field">
                    العلامة
                    <input
                      type="number"
                      min="0"
                      value={question.marks}
                      onChange={event =>
                        changeMarks(
                          question,
                          Number(event.target.value)
                        )
                      }
                    />
                  </label>

                  <button
                    className={`lock-button ${
                      question.locked ? "active" : ""
                    }`}
                    onClick={() => toggleLock(question)}
                  >
                    {question.locked
                      ? "🔒 مثبت"
                      : "🔓 تثبيت"}
                  </button>
                </div>
              </div>
              <div className="question-header-badges">
                <span className="question-type-badge">
                  {typeNames[question.presentationType]}
                </span>
                <span className="question-difficulty-badge">
                  {difficultyNames[question.difficulty] || question.difficulty}
                </span>
              </div>
            </div>

              <div className="question-meta">
                <span>{question.section}</span>
                <span>{question.topic}</span>
                <span>
                  {difficultyNames[question.difficulty] ||
                    `Level ${question.difficulty}`}
                </span>
                <span>{typeNames[question.presentationType]}</span>
                <span>
                  {question.origin === "bank"
                    ? `المصدر: ${question.sourceId}`
                    : "✨ سؤال خارجي"}
                </span>
              </div>

              <div className="question-content">
              <div className="question-text-panel">
                <div className="question-text">
                  <QuestionTextBlock text={question.text} stored={question} />
                </div>
              </div>

              {extractIpRanges(
                question.text
              ).length >= 2 && (
                <div className="structured-data-block">
                  <div className="structured-data-title">
                    المعطيات مرتبة
                  </div>

                  <div className="exam-table-wrap">
                    <table className="exam-data-table">
                      <thead>
                        <tr>
                          <th>
                            الخيار
                          </th>

                          <th>
                            بداية النطاق
                          </th>

                          <th>
                            نهاية النطاق
                          </th>

                          <th>
                            إجابة الطالب
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {extractIpRanges(
                          question.text
                        ).map(
                          (
                            row,
                            rowIndex
                          ) => (
                            <tr
                              key={
                                question.examQuestionId +
                                "-range-" +
                                rowIndex
                              }
                            >
                              <td className="choice-letter">
                                {
                                  [
                                    "أ",
                                    "ب",
                                    "ج",
                                    "د",
                                    "هـ",
                                    "و"
                                  ][
                                    rowIndex
                                  ] ||
                                  rowIndex +
                                    1
                                }
                              </td>

                              <td dir="ltr">
                                {row.start}
                              </td>

                              <td dir="ltr">
                                {row.end}
                              </td>

                              <td className="student-answer-cell">
                                <span className="answer-square" />
                              </td>
                            </tr>
                          )
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {getWordBank(
                question
              ).length > 0 && (
                <div className="word-bank-box">
                  <div className="word-bank-title">
                    مخزن الكلمات
                  </div>

                  <div className="word-bank-items">
                    {getWordBank(
                      question
                    ).map(
                      (
                        word,
                        wordIndex
                      ) => (
                        <span
                          key={
                            question.examQuestionId +
                            "-word-" +
                            wordIndex
                          }
                        >
                          {word}
                        </span>
                      )
                    )}
                  </div>
                </div>
              )}

              {question.options.length > 0 && (
                <ol className="question-options">
                  {question.options.map((option, optionIndex) => (
                    <li key={`${question.examQuestionId}-o-${optionIndex}`}>
                      {option.text || option.value || ""}
                    </li>
                  ))}
                </ol>
              )}

              {question.fields.length > 0 && (
                <div className="question-fields-preview">
                  {question.fields.map((field, fieldIndex) => (
                    <div
                      className="field-preview"
                      key={`${question.examQuestionId}-f-${fieldIndex}`}
                    >
                      <span>
                        {field.label || `حقل ${fieldIndex + 1}`}
                      </span>
                      <div className="blank-line" />
                    </div>
                  ))}
                </div>
              )}

              <div
                className={`question-image-slot ${
                  question.image.exists && question.image.visible
                    ? "image-visible"
                    : ""
                }`}
              >
                {question.image.exists && question.image.visible ? (
                  <>
                    {question.image.assets.map((asset, assetIndex) => (
                      <img
                        key={`${question.examQuestionId}-img-${assetIndex}`}
                        src={asset.dataUrl}
                        alt={`صورة توضيحية للسؤال ${index + 1}`}
                      />
                    ))}

                    <div className="image-controls">
                      <button onClick={() => toggleImage(question)}>
                        إخفاء الصورة
                      </button>
                      <input
                        id={`question-image-upload-${question.examQuestionId}`}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={event => {
                          const file =
                            event.currentTarget.files?.[0];

                          if (file) {
                            void uploadQuestionImage(
                              question,
                              file
                            );
                          }

                          event.currentTarget.value = "";
                        }}
                        disabled={
                          question.locked ||
                          Boolean(
                            imageBusy[
                              question.examQuestionId
                            ]
                          )
                        }
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const input =
                            document.getElementById(
                              `question-image-upload-${question.examQuestionId}`
                            ) as HTMLInputElement | null;

                          input?.click();
                        }}
                        disabled={
                          question.locked ||
                          Boolean(
                            imageBusy[
                              question.examQuestionId
                            ]
                          )
                        }
                      >
                        ⬆ رفع صورة
                      </button>
                      <button
                        className={
                          imageBusy[
                            question.examQuestionId
                          ]
                            ? "image-generate-button is-loading"
                            : "image-generate-button"
                        }
                        onClick={() =>
                          generateQuestionImage(
                            question
                          )
                        }
                        disabled={
                          question.locked ||
                          Boolean(
                            imageBusy[
                              question.examQuestionId
                            ]
                          )
                        }
                      >
                        {imageBusy[
                          question.examQuestionId
                        ]
                          ? "جاري إنشاء الصورة..."
                          : "إعادة بناء الصورة"}
                      </button>
                      <button onClick={() =>
                        deleteQuestionImage(
                          question
                        )
                      }
                      disabled={
                        question.locked
                      }>
                        حذف الصورة
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="hidden-image-placeholder">
                    <span>🖼</span>
                    <strong>صورة السؤال مخفية / غير موجودة</strong>
                    <p>
                      يمكن للذكاء الاصطناعي إنشاء صورة توضيحية ملائمة لهذا السؤال.
                    </p>

                    {imageNotice[
                      question.examQuestionId
                    ] && (
                      <div
                        className={
                          imageBusy[
                            question.examQuestionId
                          ]
                            ? "image-status-line is-working"
                            : "image-status-line"
                        }
                      >
                        {imageBusy[
                          question.examQuestionId
                        ] && (
                          <span className="mini-spinner" />
                        )}

                        <span>
                          {
                            imageNotice[
                              question.examQuestionId
                            ]
                          }
                        </span>
                      </div>
                    )}
                    <div className="image-controls">
                      {question.image.exists && (
                        <button onClick={() => toggleImage(question)}>
                          إظهار الصورة
                        </button>
                      )}
                      <input
                        id={`question-image-upload-${question.examQuestionId}`}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={event => {
                          const file =
                            event.currentTarget.files?.[0];

                          if (file) {
                            void uploadQuestionImage(
                              question,
                              file
                            );
                          }

                          event.currentTarget.value = "";
                        }}
                        disabled={
                          question.locked ||
                          Boolean(
                            imageBusy[
                              question.examQuestionId
                            ]
                          )
                        }
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const input =
                            document.getElementById(
                              `question-image-upload-${question.examQuestionId}`
                            ) as HTMLInputElement | null;

                          input?.click();
                        }}
                        disabled={
                          question.locked ||
                          Boolean(
                            imageBusy[
                              question.examQuestionId
                            ]
                          )
                        }
                      >
                        ⬆ رفع صورة
                      </button>
                      <button
                        className={
                          imageBusy[
                            question.examQuestionId
                          ]
                            ? "image-generate-button is-loading"
                            : "image-generate-button"
                        }
                        onClick={() =>
                          generateQuestionImage(
                            question
                          )
                        }
                        disabled={
                          question.locked ||
                          Boolean(
                            imageBusy[
                              question.examQuestionId
                            ]
                          )
                        }
                      >
                        {imageBusy[
                          question.examQuestionId
                        ]
                          ? "جاري إنشاء الصورة..."
                          : "إنشاء صورة بالذكاء الاصطناعي"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
              </div>

              <details className="question-advanced-tools">
                <summary>
                  <IconChevronDown size={14} className="details-chevron" />
                  <span>أدوات متقدمة</span>
                </summary>
                <div className="question-advanced-body">
              <div className="question-action-bar">
                <button onClick={() =>
                    runBankQuestionAction(
                      question
                    )
                  }
                  disabled={
                    question.locked ||
                    Boolean(
                      questionBusy[
                        question.examQuestionId
                      ]
                    )
                  }>
                  🔄 تغيير السؤال
                </button>

                <label className="select-action">
                  🎚 الصعوبة
                  <select
                    value={question.difficulty}
                    onChange={event =>
                      runBankQuestionAction(
                        question,
                        {
                          difficulty:
                            Number(
                              event.target.value
                            )
                        }
                      )
                    }
                    disabled={
                      question.locked ||
                      Boolean(
                        questionBusy[
                          question.examQuestionId
                        ]
                      )
                    }
                  >
                    <option value={1}>Easy</option>
                    <option value={2}>Easy-Medium</option>
                    <option value={3}>Medium</option>
                    <option value={4}>Harder</option>
                    <option value={5}>Advanced</option>
                  </select>
                </label>

                <label className="select-action">
                  🧩 النوع
                  <select
                    value={question.presentationType}
                    onChange={event =>
                      convertQuestionType(
                        question,
                        event.target.value as
                          ExamQuestion["presentationType"]
                      )
                    }
                    disabled={
                      question.locked ||
                      Boolean(
                        questionBusy[
                          question.examQuestionId
                        ]
                      )
                    }
                  >
                    <option value="multipleChoice">أمريكي</option>
                    <option value="fillBlank">أكمل الناقص</option>
                    <option value="wordBank">مخزن كلمات</option>
                    <option value="open">مفتوح</option>
                    <option value="matching">طابق</option>
                    <option value="ordering">رتّب</option>
                  </select>
                </label>

                <button onClick={() =>
                    runAiQuestionAction(
                      question,
                      "external"
                    )
                  }
                  disabled={
                    question.locked ||
                    Boolean(
                      questionBusy[
                        question.examQuestionId
                      ]
                    )
                  }>
                  ✨ بناء سؤال خارجي
                </button>

                <button
                  onClick={() =>
                    generateQuestionImage(
                      question
                    )
                  }
                  disabled={
                    question.locked ||
                    Boolean(
                      imageBusy[
                        question.examQuestionId
                      ]
                    )
                  }
                >
                  {imageBusy[
                    question.examQuestionId
                  ]
                    ? "⏳ جاري إنشاء الصورة..."
                    : "🖼 إنشاء / تغيير صورة"}
                </button>
              </div>

              <div className="per-question-ai">
                <label>
                  ✍ تعليمات خاصة لهذا السؤال
                  <textarea
                    value={question.aiInstruction}
                    onChange={event =>
                      changeAiInstruction(
                        question,
                        event.target.value
                      )
                    }
                    placeholder="مثال: اجعل السؤال أسهل، غيّر الأرقام وحافظ على الفكرة، حوّله إلى سيناريو عملي، أو أنشئ له رسمة توضيحية..."
                  />
                </label>

                <button
                  className="secondary-primary-button"
                  onClick={() =>
                    runAiQuestionAction(
                      question,
                      "modify"
                    )
                  }
                  disabled={
                    !question.aiInstruction.trim() ||
                    question.locked ||
                    Boolean(
                      questionBusy[
                        question.examQuestionId
                      ]
                    )
                  }
                >
                  🤖 تطبيق التعديل
                </button>
              </div>

              <details className="teacher-note-panel">
                <summary>ملاحظة خاصة للمعلم</summary>
                <textarea
                  value={question.teacherNote}
                  onChange={event =>
                    changeTeacherNote(
                      question,
                      event.target.value
                    )
                  }
                  placeholder="هذه الملاحظة لا تظهر في نسخة الطالب."
                />
              </details>

              <div className="question-footer-actions">
                <button
                  onClick={() =>
                    setAnswerVisibility(current => ({
                      ...current,
                      [question.examQuestionId]: !answerShown
                    }))
                  }
                >
                  👁 {answerShown ? "إخفاء الإجابة" : "نموذج الإجابة"}
                </button>
                <button onClick={() =>
                    undoQuestion(
                      question
                    )
                  }
                  disabled={
                    getHistory(
                      question
                    ).length === 0
                  }>↩ تراجع</button>
                <button onClick={() =>
                    redoQuestion(
                      question
                    )
                  }
                  disabled={
                    getRedoStack(
                      question
                    ).length === 0
                  }>↪ إعادة</button>
                <button onClick={() =>
                    restoreOriginalQuestion(
                      question
                    )
                  }
                  disabled={
                    getHistory(
                      question
                    ).length === 0
                  }>↩ الرجوع للأصل</button>
              </div>

              {answerShown && renderAnswer(question.answer)}
                </div>
              </details>
            </article>
          );
        })}
      </div>

      {qualityReport !== null && (
        <div
          className={
            qualityReport.length === 0
              ? "quality-report quality-good"
              : "quality-report quality-warning"
          }
        >
          <div className="quality-report-heading">
            <strong>
              {qualityReport.length === 0
                ? "✓ الامتحان جاهز"
                : "⚠ تقرير فحص الجودة"}
            </strong>

            <button
              onClick={() =>
                setQualityReport(null)
              }
            >
              ×
            </button>
          </div>

          {qualityReport.length === 0 ? (
            <p>
              لم يتم العثور على مشاكل أساسية في الامتحان.
            </p>
          ) : (
            <>
              <ul>
                {qualityReport.map(issue => (
                  <li key={issue.id}>
                    {issue.message}
                  </li>
                ))}
              </ul>

              {qualityReport.some(issue => issue.autoFixable) && (
                <div className="quality-autofix-actions">
                  <button onClick={runAutoFix} disabled={autoFixBusy}>
                    {autoFixBusy
                      ? (autoFixProgress
                        ? "⏳ جارٍ إصلاح الامتحان... السؤال " + autoFixProgress.current + " من " + autoFixProgress.total
                        : "⏳ جارٍ إصلاح الامتحان...")
                      : "✨ تصحيح جميع الأخطاء"}
                  </button>
                </div>
              )}
            </>
          )}

          {preAutoFixSnapshot && !autoFixBusy && (
            <div className="quality-autofix-actions">
              <button onClick={undoAutoFix}>↩ التراجع عن الإصلاح التلقائي</button>
            </div>
          )}
        </div>
      )}

      {actionNotice && (
        <div className="bottom-action-notice">
          {actionNotice}
        </div>
      )}

      {/* previewMode==="edit" gate is the ONLY thing hiding this section during the
          نسخة الطالب/نسخة المعلم overlay - App.css's .preview-student/.preview-teacher
          hide-list does NOT include .theme-picker-card, so do not remove this guard. */}
      {previewMode === "edit" && exam && (
        <section className="theme-picker-card">
          <div className="section-title-row">
            <strong>🎨 اختر تنسيق الامتحان</strong>
          </div>
          <div className="theme-picker-grid">
            {EXAM_THEMES.map(themeOption => {
              const active = normalizeExamTheme(exam.presentationTheme) === themeOption;
              return (
                <button
                  type="button"
                  key={themeOption}
                  className={"theme-card" + (active ? " selected" : "")}
                  onClick={() => setExamTheme(themeOption)}
                >
                  <ThemeMiniPreview theme={themeOption} />
                  <strong>{THEME_LABELS[themeOption].name}</strong>
                  <span>{THEME_LABELS[themeOption].description}</span>
                  {active && <em className="theme-card-check">✓ تم الاختيار</em>}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="theme-preview-open-btn"
            onClick={() => setThemePreviewOpen(true)}
          >
            👁 معاينة هذا التنسيق
          </button>
        </section>
      )}

      {themePreviewOpen && previewMode === "edit" && exam &&
        createPortal(
          <Suspense fallback={null}><ExamPreview exam={exam} onClose={() => setThemePreviewOpen(false)} /></Suspense>,
          document.body
        )}

      <div className="bottom-actions-card">
        <button
          onClick={() =>
            saveExamArtifact(
              "exam"
            )
          }
          disabled={
            saveBusy !== null
          }
        >
          {saveBusy === "exam"
            ? SAVE_LABELS.saving
            : SAVE_LABELS.saveExam}
        </button>

        <button
          onClick={
            saveExamAsCopy
          }
          disabled={
            saveBusy !== null
          }
        >
          💾 حفظ نسخة جديدة
        </button>

        <button
          onClick={() =>
            saveExamArtifact(
              "template"
            )
          }
          disabled={
            saveBusy !== null
          }
        >
          {saveBusy === "template"
            ? "⏳ جارٍ حفظ القالب..."
            : "📋 حفظ كقالب"}
        </button>

        <button
          onClick={
            runQualityCheck
          }
        >
          ✅ فحص جودة الامتحان
        </button>

        <button
          onClick={
            autoDistributeMarks
          }
        >
          ⚖️ توزيع العلامات
        </button>

        <button
          onClick={
            showStudentCopy
          }
        >
          👨‍🎓 نسخة الطالب
        </button>

        <button
          onClick={
            showTeacherCopy
          }
        >
          👨‍🏫 نسخة المعلم
        </button>

        <button
          className="export-ai-button"
          onClick={
            downloadExamForAI
          }
          disabled={
            exportBusy
          }
        >
          {exportBusy
            ? "⏳ جارٍ تجهيز الملف..."
            : "⬇️ تنزيل ملف للـ AI"}
        </button>
      </div>
      </div>
      </div>
    </section>
  );
}
