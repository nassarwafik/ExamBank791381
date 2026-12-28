// H2-1 — a new exam from a saved template: its plan is generated again, its details and theme are kept. On demand (./tools).
import type { ExamDraft, ExamMetadata, ExamPlan } from "../App";
import type { ExamTheme } from "../examTheme";
import { mergeTemplateIntoGeneratedExam } from "./flatExamModel";
import type { ApiRequest } from "./tools";

export async function createExamFromTemplate(apiRequest: ApiRequest, blobName: string) {
  const loaded =
    await apiRequest<{
      ok: true;

      template: {
        title:
          string;
        originalRequest:
          string;
        plan:
          ExamPlan;
        metadata?:
          ExamMetadata;
        presentationTheme?:
          ExamTheme;
      };
    }>(
      "/api/templates",

      {
        method:
          "POST",

        body:
          JSON.stringify({
            action:
              "load",

            blobName
          })
      }
    );

  const template =
    loaded.template;

  if (!template.plan) {
    throw new Error(
      "القالب لا يحتوي على خطة امتحان."
    );
  }

  const generated =
    await apiRequest<{
      ok: true;
      exam:
        ExamDraft;
    }>(
      "/api/generate-exam",

      {
        method:
          "POST",

        body:
          JSON.stringify({
            plan:
              template.plan
          })
      }
    );

  const freshExam =
    mergeTemplateIntoGeneratedExam(
      generated.exam,
      template
    );

  return { template, freshExam };
}
