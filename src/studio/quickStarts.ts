import type { BuilderSection, StructuredExam } from "../examTypes";
import { newSection, SECTION_PRESETS } from "../examBuilderState";

// ES7 — ready ways to start, on «امتحاناتي». Each is an ordinary new draft with its sections named; no question is written and everything can be
// changed. The networks exam takes the two existing 2026 section presets as they are: their rules live in examBuilderState.ts only.
export type QuickStart = { key: string; label: string; note: string; title: string; sections: () => Partial<BuilderSection>[] };
const preset = (id: string): Partial<BuilderSection> => { const p = SECTION_PRESETS.find(x => x.id === id); if (!p) throw new Error("section preset " + id); return p.apply(); };
export const QUICK_STARTS: readonly QuickStart[] = [
  { key: "short", label: "امتحان قصير", note: "قسم واحد تُصحَّح كل أسئلته", title: "امتحان قصير", sections: () => [{ title: "الأسئلة" }] },
  { key: "networks", label: "شبكات 60 و40", note: "قسمان بقواعد 2026", title: "امتحان شبكات", sections: () => [preset("core-2026"), preset("infra-2026")] },
  { key: "csharp", label: "امتحان C#", note: "قراءة الكود ثم كتابته", title: "امتحان C#", sections: () => [{ title: "قراءة الكود وتتبعه" }, { title: "كتابة الكود" }] },
  { key: "practice", label: "تدريب", note: "أسئلة أساسية ثم أسئلة تحدٍّ", title: "تدريب", sections: () => [{ title: "أسئلة أساسية" }, { title: "أسئلة تحدٍّ" }] }
];
export const quickStartExam = (q: QuickStart, examId: string): StructuredExam => ({ examId, title: q.title, status: "draft", sections: q.sections().map(s => newSection(s)) });
