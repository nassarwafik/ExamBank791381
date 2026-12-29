// H2-5 (docs/enterprise-h2-5-page-components.md) — «باني الامتحان»: the page itself. Its state lives in App and its hooks, so it survives leaving the
// page; it is a chunk of its own, loaded with the teacher's shell (./builderPagePreload, ./TeacherBuilderPageGate).
import { difficultyNames } from "./flatExamModel";
import BuilderSetup, { type BuilderSetupProps } from "./BuilderSetup";
import FlatExamView, { type FlatExamViewProps } from "./FlatExamView";

type TeacherBuilderPageProps = BuilderSetupProps & Omit<FlatExamViewProps, "exam" | "openStructuredFromLegacy"> & { builderError: string };

export default function TeacherBuilderPage({ request, saved, templates, editor, structured, builderError, confirm, actionNotice, themePreviewOpen, setThemePreviewOpen }: TeacherBuilderPageProps) {
  const { plan } = request;
  const { exam } = editor;
  return (
    <section className="builder-content">
      <BuilderSetup request={request} saved={saved} templates={templates} editor={editor} structured={structured} />

      {builderError && (
        <div className="builder-error">
          {builderError}
        </div>
      )}

      {plan && (
        <section className="plan-card">
          <div className="section-title-row">
            <div>
              <span className="eyebrow">فهم الذكاء الاصطناعي</span>
              <h3>{plan.title}</h3>
            </div>
            <span className="status-chip success-chip">
              تم تحليل الطلب
            </span>
          </div>

          <p className="plan-explanation">
            {plan.explanation}
          </p>
          {plan.aiModel && (
            <div className="active-model-line">
              <span className="info-chip model-chip">
                AI: {
                  plan.aiProvider === "glm"
                    ? "GLM"
                    : plan.aiProvider === "qwen"
                      ? "Qwen 3.5 Flash"
                      : plan.aiProvider === "qwenplus"
                        ? "Qwen 3.7 Plus"
                        : "OpenAI"
                } - {plan.aiModel}
              </span>
            </div>
          )}

          <div className="stat-grid">
            <div className="stat-box">
              <strong>{plan.totalQuestions}</strong>
              <span>سؤالًا</span>
            </div>
            <div className="stat-box">
              <strong>{plan.totalMarks}</strong>
              <span>علامة</span>
            </div>
            <div className="stat-box">
              <strong>{plan.sectionTargets.BASIC}</strong>
              <span>BASIC</span>
            </div>
            <div className="stat-box">
              <strong>{plan.sectionTargets.INFRASTRUCTURE}</strong>
              <span>INFRASTRUCTURE</span>
            </div>
          </div>

          <div className="chips-row">
            {Object.entries(plan.difficultyTargets).map(
              ([level, count]) => (
                <span className="info-chip" key={level}>
                  {difficultyNames[Number(level)]}: {count}
                </span>
              )
            )}

            {plan.topicTargets.map(item => (
              <span
                className="info-chip topic-chip"
                key={item.topic}
              >
                {item.topic}: {item.count}
              </span>
            ))}
          </div>
        </section>
      )}

      {exam && (
        <FlatExamView exam={exam} editor={editor} confirm={confirm} actionNotice={actionNotice} themePreviewOpen={themePreviewOpen}
          setThemePreviewOpen={setThemePreviewOpen} openStructuredFromLegacy={structured.openStructuredFromLegacy} />
      )}
    </section>
  );
}
