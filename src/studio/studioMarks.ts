import type { BuilderSection, StructuredExam } from "../examTypes";
import { computeTotalMarks, questionMaxMarks, sectionMaxMarks } from "../examBuilderState";

// ES1 — the exam's marks as the Studio states them. The official total is the ONE authority's (computeTotalMarks: section caps and part
// marks applied, as the grader does); «قبل تطبيق سقف القسم» is the plain sum of the same per-question maxima. Nothing is scored here:
// when the two differ, each section that makes the difference says why, in the teacher's words.

export type MarksSummary = { official: number; beforeCap: number; reasons: string[] };

const EPS = 1e-9;
export const fmtMarks = (n: number): string => String(Math.round(n * 100) / 100);

function reasonOf(section: BuilderSection, index: number, official: number, beforeCap: number): string {
  const sum = "، ومجموع علامات أسئلته " + fmtMarks(beforeCap) + ".";
  if (section.gradingPolicy === "firstNAnswered") {
    const unit = section.answerUnit === "part" ? "بنود" : "أسئلة";
    return "القسم " + (index + 1) + ": تُحتسب أول " + (section.requiredAnswers ?? "؟") + " " + unit + " يجيب عنها الطالب، والعلامة القصوى للقسم " + fmtMarks(official) + sum;
  }
  return "القسم " + (index + 1) + ": سقف العلامة " + fmtMarks(official) + sum;
}

export function marksSummary(sections: readonly BuilderSection[]): MarksSummary {
  let beforeCap = 0;
  const reasons: string[] = [];
  sections.forEach((s, i) => {
    const sum = (s.questions ?? []).reduce((n, q) => n + questionMaxMarks(q), 0), official = sectionMaxMarks(s);
    beforeCap += sum;
    if (Math.abs(sum - official) > EPS) reasons.push(reasonOf(s, i, official, sum));
  });
  return { official: computeTotalMarks({ sections } as StructuredExam), beforeCap, reasons };
}
