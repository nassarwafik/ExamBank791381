// H2-5 (docs/enterprise-h2-5-page-components.md) — the builder page's setup zone: the request and its filters, the recovery draft, the saved exams
// and the templates. Moved out of App.tsx as it was; it shows and asks, and owns no state.
import { lazy, Suspense, type RefObject } from "react";
import type { ComposerPrefill } from "../examRequestRouting";
import type { StructuredExam } from "../examTypes";
import { IconChevronDown, IconSparkles } from "../icons";
import { lazyWithRetry } from "../lazyWithRetry";
import type { AssessmentPresetService } from "../presets/assessmentPresetClient";
import { QuestionTextBlock } from "../questionContent";
import type { BuilderLayout } from "../studio/studioPreference";
import { difficultyNames, typeNames } from "./flatExamModel";
import type { useExamRequest } from "./useExamRequest";
import type { useExamTemplates } from "./useExamTemplates";
import type { useLegacyExamEditor } from "./useLegacyExamEditor";
import type { useSavedExams } from "./useSavedExams";

// Phase 21F.7 — «امتحاناتي» (the Studio home) and its «من قالب أكاديمي» library load on demand, with the same stale-chunk recovery.
const StudioExamsHome = lazy(lazyWithRetry(() => import("../studio/StudioExamsHome"), "studio-exams-home"));
const HomePresetLibrary = lazy(lazyWithRetry(() => import("../presets/PresetLibraryPanel"), "studio-home-presets"));
// Phase 21I — the request's route card and the routing contract load on demand (after an analysis), outside the initial bundle.
const ExamRouteCard = lazy(lazyWithRetry(() => import("../ExamRouteCard"), "exam-route-card"));

export type StructuredEntry = {
  structuredExam: StructuredExam | null;
  structuredBuilderOpen: boolean;
  setStructuredBuilderOpen: (open: boolean) => void;
  setStructuredImportOpen: (open: boolean) => void;
  builderLayout: BuilderLayout;
  changeBuilderLayout: (next: BuilderLayout) => void;
  continueStructuredRef: RefObject<HTMLButtonElement | null>;
  savedExamsToggleRef: RefObject<HTMLButtonElement | null>;
  structuredPresets: AssessmentPresetService;
  homePresetsOpen: boolean;
  setHomePresetsOpen: (open: boolean) => void;
  openExamFromPreset: (next: StructuredExam, notice?: string) => void;
  openNewStructuredExam: (title?: string) => Promise<string>;
  composeNewStructuredExam: (prefill?: ComposerPrefill | null, title?: string) => Promise<void>;
  openComposerFromRequest: () => Promise<void>;
  openStructuredFromLegacy: () => Promise<void>;
};

export type BuilderSetupProps = {
  request: ReturnType<typeof useExamRequest>;
  saved: ReturnType<typeof useSavedExams>;
  templates: ReturnType<typeof useExamTemplates>;
  editor: ReturnType<typeof useLegacyExamEditor>;
  structured: StructuredEntry;
};

export default function BuilderSetup({ request, saved, templates: examTemplates, editor, structured }: BuilderSetupProps) {
  const {
    examPrompt, setExamPrompt, aiProvider, setAiProvider, plan, examRoute, composerPrefill, activeRoute, generateBusy, analyzeBusy, topicsCatalog,
    availability, availabilityBusy, selectedTopics, selectedDifficulties, selectedTypes, manualQuestionCount, setManualQuestionCount, previewBusy,
    handleAnalyzeRequest, toggleTopic, toggleDifficulty, toggleType, changeExamRoute, handlePreviewQuestions, handleCreateExam
  } = request;
  const { savedExams, savedExamsOpen, savedExamsBusy, loadSavedExams, toggleSavedExams, openSavedExam, convertSavedLegacyExam, deleteSavedExam } = saved;
  const { templates, templatesOpen, templatesBusy, loadTemplates, toggleTemplates, applyTemplate, deleteTemplate } = examTemplates;
  const {
    structuredExam, structuredBuilderOpen, setStructuredBuilderOpen, setStructuredImportOpen, builderLayout, changeBuilderLayout, continueStructuredRef,
    savedExamsToggleRef, structuredPresets, homePresetsOpen, setHomePresetsOpen, openExamFromPreset, openNewStructuredExam, composeNewStructuredExam,
    openComposerFromRequest
  } = structured;
  const { exam, recoveryAvailable, restoreRecoveryDraft, discardRecoveryDraft } = editor;
  // The request in free words, its route, the availability filters and the recovery bar: on top of the classic page; ES3 — in the Studio
  // layout inside «امتحاناتي», after the ways to start directly.
  const requestPanel = (<>
    <div className="builder-card prompt-card">
      <div className="builder-heading">
        <span className="ai-badge">AI</span>
        <div>
          <h2>ماذا تريد في الامتحان؟</h2>
          <p>
            اكتب طلبك بحرية لأي موضوع. الذكاء الاصطناعي يحلل المطلوب ويحدد موضوعه:
            طلبات شبكات الاتصال تُبنى من مخزن الأسئلة المصنف، وباقي المواضيع (برمجة، فيزياء،
            كيمياء، رياضيات…) يؤلفها المؤلف الذكي كامتحان منظّم تراجعه قبل الحفظ.
          </p>
        </div>
      </div>

      <textarea
        value={examPrompt}
        onChange={event =>
          setExamPrompt(event.target.value)
        }
        aria-label="وصف الامتحان المطلوب"
        placeholder={"أمثلة:\n• أنشئ امتحان شبكات من 20 سؤالًا، 12 BASIC و8 INFRASTRUCTURE، ركز على IPv4 وDHCP وOSPF، وأضف سؤالين CLI...\n• امتحان برمجة Python للصف العاشر من 10 أسئلة عن الحلقات والمصفوفات، منها 3 أسئلة كتابة كود...\n• امتحان فيزياء عن السقوط الحر والمقذوفات مع محاكاة، علامته 50..."}
      />

      <div className="builder-actions">
        <span className="helper-text">
          التحليل لا يؤلف أسئلة ولا يحفظ شيئًا: سترى أولًا موضوع الطلب ومصدر الأسئلة المقترح، وتختار أنت المتابعة.
        </span>

        <div className="model-and-generate">
          <label className="model-picker">
            <span>&#1575;&#1604;&#1605;&#1608;&#1583;&#1610;&#1604;</span>
            <select
              value={aiProvider}
              onChange={event =>
                setAiProvider(
                  event.target.value as
                    | "glm" | "qwen" | "qwenplus" | "openai"
                )
              }
              disabled={generateBusy}
            >
              <option value="glm">
                GLM-5.3-Flash &mdash; &#1575;&#1601;&#1578;&#1585;&#1575;&#1590;&#1610;
              </option>
              <option value="qwen">
                Qwen3.5-Flash
              </option>
              <option value="qwenplus">
                Qwen3.7-Plus
              </option>
              <option value="openai">
                OpenAI GPT-5.6 Luna
              </option>
            </select>
          </label>

          <button
          className="generate-button"
          onClick={handleAnalyzeRequest}
          disabled={!examPrompt.trim() || analyzeBusy}
        >
          {analyzeBusy
            ? "جارٍ تحليل الطلب..."
            : "تحليل الطلب"}
        </button>
        </div>
      </div>
    </div>

    {plan && examRoute && (
      <Suspense fallback={<p className="eb-muted" role="status">جارٍ التحميل...</p>}>
        <ExamRouteCard
          decision={examRoute}
          prefill={composerPrefill}
          activeRoute={activeRoute}
          onChangeRoute={changeExamRoute}
          onOpenComposer={() => { void openComposerFromRequest(); }}
          busy={analyzeBusy || generateBusy}
        />
      </Suspense>
    )}

    {plan && activeRoute === "bank" && (
      <div id="exam-availability-panel" className="builder-card exam-availability-card">
        <div className="builder-heading">
          <div>
            <h2>الأسئلة المتاحة لهذا الطلب</h2>
            <p>
              راجع الفلاتر أدناه قبل إنشاء الامتحان. الأسئلة لن تتوسع تلقائيًا خارج المواضيع
              التي تختارها.
            </p>
          </div>
        </div>

        <div className="availability-summary">
          <span>
            المطلوب: <strong>{plan.requestedQuestionCount}</strong>
          </span>
          <span>
            المعتمد:{" "}
            <input
              type="number"
              min={1}
              max={40}
              value={manualQuestionCount}
              onChange={event =>
                setManualQuestionCount(
                  Math.min(40, Math.max(1, Number(event.target.value) || 1))
                )
              }
            />{" "}
            / 40
          </span>
          <span>
            الحد الأقصى: <strong>40</strong>
          </span>
          <span>
            المتوفر حاليًا:{" "}
            <strong>{availabilityBusy ? "…" : availability?.availableCount ?? "—"}</strong>
          </span>
        </div>

        {plan.requestedQuestionCount > 40 && (
          <p className="platform-notice">
            لقد طلبت {plan.requestedQuestionCount} سؤالًا. الحد الأقصى المسموح به هو 40
            سؤالًا، لذلك سيتم اعتماد 40 سؤالًا فقط (أو العدد الذي تحدده أعلاه).
          </p>
        )}

        <div className="availability-filters">
          <fieldset>
            <legend>المواضيع</legend>
            {topicsCatalog.map(topic => (
              <label key={topic.code} className="availability-checkbox">
                <input
                  type="checkbox"
                  checked={selectedTopics.includes(topic.code)}
                  onChange={() => toggleTopic(topic.code)}
                />
                {topic.name}
                {" "}
                <span className="availability-facet-count">
                  (
                  {availability?.topicFacets.find(f => f.topic === topic.code)?.count ?? 0}
                  )
                </span>
              </label>
            ))}
          </fieldset>

          <fieldset>
            <legend>الصعوبة</legend>
            {[1, 2, 3, 4, 5].map(level => (
              <label key={level} className="availability-checkbox">
                <input
                  type="checkbox"
                  checked={selectedDifficulties.includes(level)}
                  onChange={() => toggleDifficulty(level)}
                />
                {difficultyNames[level] || `Level ${level}`}
              </label>
            ))}
          </fieldset>

          <fieldset>
            <legend>نوع السؤال</legend>
            {(Object.keys(typeNames) as Array<keyof typeof typeNames>).map(type => (
              <label key={type} className="availability-checkbox">
                <input
                  type="checkbox"
                  checked={selectedTypes.includes(type)}
                  onChange={() => toggleType(type)}
                />
                {typeNames[type]}
              </label>
            ))}
          </fieldset>
        </div>

        <div className="builder-actions">
          <button onClick={handlePreviewQuestions} disabled={previewBusy}>
            {previewBusy ? "⏳ جارٍ التحميل..." : "معاينة الأسئلة المطابقة"}
          </button>

          <button
            className="generate-button"
            onClick={handleCreateExam}
            disabled={
              generateBusy ||
              availabilityBusy ||
              !availability ||
              availability.availableCount < manualQuestionCount
            }
          >
            {generateBusy ? "جارٍ إنشاء الامتحان..." : "إنشاء الامتحان"}
          </button>
        </div>

        {topicsCatalog.length > 0 && selectedTopics.length === 0 && (
          <p className="platform-error">
            اختر موضوعًا واحدًا على الأقل لعرض الأسئلة المتاحة وتفعيل زر الإنشاء.
          </p>
        )}

        {selectedTopics.length > 0 &&
          availability &&
          availability.availableCount < manualQuestionCount && (
          <p className="platform-error">
            المتوفر ({availability.availableCount}) أقل من المعتمد ({manualQuestionCount}).
            عدّل الفلاتر أو قلّل عدد الأسئلة المطلوب أعلاه.
          </p>
        )}

        {availability?.preview && (
          <div className="availability-preview-list">
            {availability.preview.map(item => (
              <article key={item.id} className="availability-preview-item">
                <QuestionTextBlock text={item.text} question={{ type: item.type }} />
                <small>
                  {topicsCatalog.find(t => t.code === item.topic)?.name || item.topic}
                  {" · "}
                  {difficultyNames[item.difficulty] || `Level ${item.difficulty}`}
                  {" · "}
                  {typeNames[item.type as keyof typeof typeNames] || item.type}
                </small>
              </article>
            ))}
            {!availability.preview.length && (
              <p className="platform-notice">لا توجد أسئلة مطابقة للفلاتر الحالية.</p>
            )}
          </div>
        )}
      </div>
    )}

    {recoveryAvailable && (
      <div className="recovery-draft-bar">
        <div>
          <strong>
            ↻ توجد مسودة محلية غير محفوظة
          </strong>

          <span>
            يمكنك استعادتها إذا أغلقت الصفحة أو حدث تحديث للمتصفح.
          </span>
        </div>

        <div>
          <button
            className="recovery-restore"
            onClick={
              restoreRecoveryDraft
            }
          >
            استعادة
          </button>

          <button
            className="recovery-discard"
            onClick={
              discardRecoveryDraft
            }
          >
            تجاهل
          </button>
        </div>
      </div>
    )}
  </>);
  return (
    <details className="builder-setup-zone" open={!exam}>
      <summary>
        <IconSparkles size={16} />
        <span>إعداد الامتحان — الذكاء الاصطناعي، الامتحانات المحفوظة، القوالب</span>
        <IconChevronDown size={14} className="details-chevron" />
      </summary>
      <div className="builder-setup-body">
    {builderLayout !== "studio" && requestPanel}
    {builderLayout === "studio" ? (
      <Suspense fallback={<><div className="platform-loading" role="status">جارٍ تحميل امتحاناتي…</div>{requestPanel}</>}>
        <StudioExamsHome
          exams={savedExams}
          loading={savedExamsBusy}
          onRefresh={() => { void loadSavedExams(); }}
          onOpen={item => { void openSavedExam(item); }}
          onDelete={item => { void deleteSavedExam(item); }}
          onCreateBlank={() => { void openNewStructuredExam(); }}
          onCreateFromPreset={() => setHomePresetsOpen(true)}
          onQuickStart={next => openExamFromPreset(next, "✓ أُنشئ امتحان جديد بأقسام جاهزة — أضف أسئلتك، وغيّر ما تريد.")}
          onImport={() => setStructuredImportOpen(true)}
          onCompose={() => { void composeNewStructuredExam(); }}
          onContinue={structuredExam && !structuredBuilderOpen ? () => setStructuredBuilderOpen(true) : undefined}
          continueTitle={structuredExam?.title}
          onConvertLegacy={item => { void convertSavedLegacyExam(item); }}
          onClassic={() => changeBuilderLayout("classic")}
          request={requestPanel}
        />
        {homePresetsOpen && (
          <HomePresetLibrary open onClose={() => setHomePresetsOpen(false)} service={structuredPresets}
            onCreateExam={next => { setHomePresetsOpen(false); openExamFromPreset(next); return true; }} />
        )}
      </Suspense>
    ) : (<>
    <div className="saved-exams-access">
      <button
        ref={savedExamsToggleRef}
        onClick={
          toggleSavedExams
        }
        disabled={
          savedExamsBusy
        }
      >
        {savedExamsBusy
          ? "⏳ جارٍ تحميل المحفوظة..."
          : savedExamsOpen
            ? "✕ إغلاق الامتحانات المحفوظة"
            : "📚 الامتحانات المحفوظة"}
      </button>

      <button
        onClick={
          toggleTemplates
        }
        disabled={
          templatesBusy
        }
      >
        {templatesBusy
          ? "⏳ جارٍ تحميل القوالب..."
          : templatesOpen
            ? "✕ إغلاق القوالب"
            : "🗂 القوالب"}
      </button>

      <button onClick={() => { void openNewStructuredExam(); }}>
        🧱 امتحان منظّم جديد
      </button>

      <button onClick={() => setStructuredImportOpen(true)}>
        📥 استيراد امتحان منظّم
      </button>

      {structuredExam && !structuredBuilderOpen && (
        <button ref={continueStructuredRef} onClick={() => setStructuredBuilderOpen(true)}>
          🧱 متابعة تحرير الامتحان المنظّم
        </button>
      )}

      {/* The way back to the Exam Studio (and its exams list) from the classic page itself: before, the only one sat inside
          the open builder's tools menu, so a teacher who pressed «الواجهة الكلاسيكية» found no visible return. */}
      <button onClick={() => changeBuilderLayout("studio")}>
        ✨ العودة إلى استوديو الامتحان
      </button>

      <span>
        افتح امتحانًا محفوظًا أو استخدم قالبًا لبناء امتحان جديد من نفس الصفحة.
      </span>
    </div>

    {savedExamsOpen && (
      <section className="saved-exams-panel">
        <div className="saved-exams-heading">
          <div>
            <span className="eyebrow">
              Azure Storage
            </span>

            <h3>
              الامتحانات المحفوظة
            </h3>
          </div>

          <button
            onClick={
              loadSavedExams
            }
            disabled={
              savedExamsBusy
            }
          >
            ↻ تحديث
          </button>
        </div>

        {savedExamsBusy ? (
          <div className="saved-exams-empty">
            ⏳ جارٍ تحميل الامتحانات...
          </div>
        ) : savedExams.length === 0 ? (
          <div className="saved-exams-empty">
            لا توجد امتحانات محفوظة حتى الآن.
          </div>
        ) : (
          <div className="saved-exams-list">
            {savedExams.map(
              item => (
                <article
                  className="saved-exam-item"
                  key={
                    item.blobName
                  }
                >
                  <div className="saved-exam-main">
                    <strong>
                      {item.title}
                    </strong>

                    <span>
                      {item.questionCount} سؤال
                      {" · "}
                      {item.totalMarks} علامة
                    </span>

                    <small>
                      آخر حفظ:{" "}
                      {item.savedAt
                        ? new Date(
                            item.savedAt
                          ).toLocaleString(
                            "ar"
                          )
                        : "غير معروف"}
                    </small>
                  </div>

                  <div className="saved-exam-actions">
                    <button
                      className="saved-open-button"
                      onClick={() =>
                        openSavedExam(
                          item
                        )
                      }
                    >
                      فتح وتعديل
                    </button>

                    <button
                      className="saved-delete-button"
                      onClick={() =>
                        deleteSavedExam(
                          item
                        )
                      }
                    >
                      حذف
                    </button>
                  </div>
                </article>
              )
            )}
          </div>
        )}
      </section>
    )}

    </>)}

    {templatesOpen && (
      <section className="templates-panel">
        <div className="saved-exams-heading">
          <div>
            <span className="eyebrow">
              Exam Templates
            </span>

            <h3>
              القوالب المحفوظة
            </h3>
          </div>

          <button
            onClick={
              loadTemplates
            }
            disabled={
              templatesBusy
            }
          >
            ↻ تحديث
          </button>
        </div>

        {templatesBusy ? (
          <div className="saved-exams-empty">
            ⏳ جارٍ تحميل القوالب...
          </div>
        ) : templates.length === 0 ? (
          <div className="saved-exams-empty">
            لا توجد قوالب محفوظة حتى الآن.
          </div>
        ) : (
          <div className="saved-exams-list">
            {templates.map(
              item => (
                <article
                  className="saved-exam-item"
                  key={
                    item.blobName
                  }
                >
                  <div className="saved-exam-main">
                    <strong>
                      {item.title}
                    </strong>

                    <span>
                      {item.totalQuestions} سؤال
                      {" · "}
                      {item.totalMarks} علامة
                    </span>

                    <small>
                      الحفظ:{" "}
                      {item.savedAt
                        ? new Date(
                            item.savedAt
                          ).toLocaleString(
                            "ar"
                          )
                        : "غير معروف"}
                    </small>
                  </div>

                  <div className="saved-exam-actions">
                    <button
                      className="saved-open-button"
                      onClick={() =>
                        applyTemplate(
                          item
                        )
                      }
                    >
                      استخدام القالب
                    </button>

                    <button
                      className="saved-delete-button"
                      onClick={() =>
                        deleteTemplate(
                          item
                        )
                      }
                    >
                      حذف
                    </button>
                  </div>
                </article>
              )
            )}
          </div>
        )}
      </section>
    )}
      </div>
    </details>
  );
}
