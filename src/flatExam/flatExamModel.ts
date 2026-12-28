// H2-1 — the flat exam's pure rules: no React, no request. App (the editor's page) and the on-demand tools (./tools) share them, so this
// module stays in the initial JavaScript. Moved out of App.tsx as they were (docs/enterprise-h2-1-lazy-editor-modules.md).
import type { ExamDraft, ExamMetadata, ExamQuestion } from "../App";
import type { ExamTheme } from "../examTheme";

export const difficultyNames: Record<number, string> = {
  1: "Easy",
  2: "Easy-Medium",
  3: "Medium",
  4: "Harder",
  5: "Advanced"
};

export const typeNames: Record<ExamQuestion["presentationType"], string> = {
  multipleChoice: "أمريكي",
  fillBlank: "أكمل الناقص",
  wordBank: "مخزن كلمات",
  open: "مفتوح",
  matching: "طابق",
  ordering: "رتّب"
};

export function defaultExamMetadata(): ExamMetadata {
  return {
    school: "",
    subject:
      "شبكات الاتصال",
    grade: "",
    className: "",
    teacherName: "",
    date: "",
    duration: "",
    semester: "",
    generalInstructions:
      "أجب عن جميع الأسئلة، واقرأ السؤال جيدًا قبل الإجابة."
  };
}

export function mergeTemplateIntoGeneratedExam(
  generated: ExamDraft,
  template: { metadata?: ExamMetadata; presentationTheme?: ExamTheme }
): ExamDraft {
  return {
    ...generated,
    metadata: {
      ...defaultExamMetadata(),
      ...(template.metadata || {})
    },
    presentationTheme: template.presentationTheme
  };
}

export function rebuildSummary(
  questions:
    ExamQuestion[]
): ExamDraft["summary"] {
  const sections:
    Record<string, number> =
    {};

  const difficulty:
    ExamDraft["summary"]["difficulty"] = {
      "1": 0,
      "2": 0,
      "3": 0,
      "4": 0,
      "5": 0
    };

  const topics:
    Record<string, number> =
    {};

  const types:
    Record<string, number> =
    {};

  let images = 0;
  let cli = 0;
  let calculations = 0;

  for (
    const question
    of questions
  ) {
    sections[
      question.section
    ] =
      (
        sections[
          question.section
        ] ||
        0
      ) + 1;

    const difficultyKey =
      String(
        question.difficulty
      ) as
        keyof ExamDraft["summary"]["difficulty"];

    if (
      difficultyKey in
      difficulty
    ) {
      difficulty[
        difficultyKey
      ] += 1;
    }

    topics[
      question.topic
    ] =
      (
        topics[
          question.topic
        ] ||
        0
      ) + 1;

    types[
      question
        .presentationType
    ] =
      (
        types[
          question
            .presentationType
        ] ||
        0
      ) + 1;

    if (
      question.image
        ?.exists
    ) {
      images += 1;
    }

    if (
      question.hasCLI
    ) {
      cli += 1;
    }

    if (
      question
        .requiresCalculation
    ) {
      calculations += 1;
    }
  }

  return {
    sections,
    difficulty,
    topics,
    types,
    images,
    cli,
    calculations
  };
}

export function cloneQuestion(
  question: ExamQuestion
): ExamQuestion {
  const copy =
    JSON.parse(
      JSON.stringify(question)
    ) as ExamQuestion;

  copy.history = [];
  copy.redoStack = [];

  return copy;
}

export function getHistory(
  question: ExamQuestion
): ExamQuestion[] {
  return question.history as ExamQuestion[];
}

export function getRedoStack(
  question: ExamQuestion
): ExamQuestion[] {
  return question.redoStack as ExamQuestion[];
}

export function buildReplacementWithHistory(
  currentQuestion:
    ExamQuestion,
  replacement:
    ExamQuestion
): ExamQuestion {
  const history = [
    ...getHistory(
      currentQuestion
    ),

    cloneQuestion(
      currentQuestion
    )
  ].slice(-30);

  return {
    ...replacement,

    examQuestionId:
      currentQuestion
        .examQuestionId,

    marks:
      currentQuestion.marks,

    locked:
      currentQuestion.locked,

    teacherNote:
      currentQuestion
        .teacherNote,

    history,

    redoStack: []
  };
}

export function extractIpRanges(
  text: string
): Array<{
  start: string;
  end: string;
}> {
  const ranges: Array<{
    start: string;
    end: string;
  }> = [];

  const regex =
    /\\b((?:\\d{1,3}\\.){3}\\d{1,3})\\s*[–—-]\\s*((?:\\d{1,3}\\.){3}\\d{1,3})\\b/g;

  let match:
    RegExpExecArray |
    null;

  while (
    (
      match =
        regex.exec(
          text
        )
    ) !== null
  ) {
    ranges.push({
      start:
        match[1],

      end:
        match[2]
    });
  }

  return ranges;
}

export function getWordBank(
  question:
    ExamQuestion
): string[] {
  const values:
    string[] = [];

  if (
    Array.isArray(
      question.wordBank
    )
  ) {
    values.push(
      ...question.wordBank
    );
  }

  for (
    const field
    of question.fields ||
    []
  ) {
    for (
      const option
      of field.options ||
      []
    ) {
      const value =
        String(
          option.text ||
          option.label ||
          option.value ||
          ""
        ).trim();

      if (
        value
      ) {
        values.push(
          value
        );
      }
    }
  }

  return Array.from(
    new Set(
      values
        .map(
          value =>
            value.trim()
        )
        .filter(
          Boolean
        )
    )
  );
}
