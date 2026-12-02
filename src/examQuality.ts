// Quality validation for structured exams. Pure and unit-testable. Produces a flat list of issues,
// each classified as "error" (a serious structural problem that blocks FINAL save) or "warning" (a
// draft may still be saved). It never silently fixes content — it only tells the teacher what is
// wrong and where. Legacy flat exams keep App.tsx's existing buildQualityIssues(); this module covers
// the structured format the builder produces.
//
// A single reusable validateBody() runs the type-specific structural rules, so a COMPOUND PART is
// validated exactly like a standalone question of the same type (a malformed CLI/tableFill/etc. part
// can no longer slip through to final status).

import type { BuilderQuestion, BuilderSection, QuestionBody, StructuredExam, BuilderPartType, BuilderQuestionType } from "./examTypes";
import { validateQuestionTypeNode } from "./questionTypeValidation";
import { codeStimulusIssues } from "./codeStimulus";
import { assessmentActivityConfigReadable } from "./assessmentActivityConfig";
import { assessmentActivityUse, examActivityContext } from "./assessmentActivityPolicy";
import { solutionReplayIssues, practiceSameAsSolution } from "./solutionReplay";
import { scenarioSectionIssues } from "./scenarioSource";
import { questionTypeDefinition } from "./questionTypeCatalog";
import { cliPlaceholders, partMarksInfo } from "./examBuilderState";
import { validateCompositeQuestion, compositeStructure, compositeChildNode, isSupportedCompositeChild, isCompositeQuestionId, COMPOSITE_CHILD_SEPARATOR } from "./compositeQuestion";
import { validatePresentation, validateSectionPresentation, validateQuestionPresentation } from "./presentation/presentationModel";
import { validateRichContent, richContentPlainText } from "./richContent/richContentModel";
import { validateStudentTools, studentToolsUnknownSectionIssues, isExamExcludedTool } from "./studentTools/studentToolsSpec";

export type Severity = "error" | "warning";
export type StructuredIssue = {
  id: string;
  severity: Severity;
  code: string;
  message: string;
  sectionId?: string;
  questionId?: string;
};

// WL-X — the names of the tools that are not for an exam, in the gate's message (this module is compiled into the server build, where the
// display catalog is not: the three names are repeated here, and a test pins them equal to the catalog's labels).
const EXAM_EXCLUDED_TOOL_LABELS: Record<string, string> = { sqlEditor: "محرّر SQL", xmlEditor: "محرّر XML", webEditor: "محرّر HTML و CSS", regexEditor: "محرّر Regex", runtimeEditor: "محرّر زمن التشغيل" };

type Add = (severity: Severity, code: string, message: string, extra?: { sectionId?: string; questionId?: string }) => void;
type Where = { sectionId?: string; questionId?: string };

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
};

export function validateStructuredExam(exam: StructuredExam): StructuredIssue[] {
  const issues: StructuredIssue[] = [];
  let n = 0;
  const add: Add = (severity, code, message, extra = {}) => {
    n += 1;
    issues.push({ id: "sq-" + n, severity, code, message, ...extra });
  };

  const sections = Array.isArray(exam.sections) ? exam.sections : [];
  if (!sections.length) {
    add("error", "NO_SECTIONS", "الامتحان لا يحتوي على أي قسم.");
    return issues;
  }

  // Phase 20D.1 — the OPTIONAL exam presentation and the cover's rich instructions: strict, versioned, data-only; every violation BLOCKS
  // (a published exam never carries a malformed / unreadable presentation — the runtime would silently fall back to the default design).
  if (exam.presentation !== undefined && exam.presentation !== null) for (const i of validatePresentation(exam.presentation).issues) add("error", i.code, "إعدادات العرض: " + i.message);
  const cover = exam.coverPage as Record<string, unknown> | undefined;
  if (cover && typeof cover === "object" && cover.instructionsRichContent !== undefined) for (const i of validateRichContent(cover.instructionsRichContent, "coverPage.instructionsRichContent").issues) add("error", i.code, "تعليمات الغلاف المنسقة: " + i.message);

  // Phase T1 — the OPTIONAL student tools: strict, versioned, data only. Every violation BLOCKS (the student projection would withhold a
  // malformed spec, so publishing it would silently remove the tools the teacher announced). A section override naming a section the
  // exam does not have blocks too: the teacher's intent for that section could not be applied.
  if (exam.studentTools !== undefined && exam.studentTools !== null) {
    const tools = validateStudentTools(exam.studentTools);
    if (!tools.ok) for (const i of tools.issues) add("error", i.code, "أدوات الطالب: " + i.message);
    else {
      for (const i of studentToolsUnknownSectionIssues(tools.value, sections.map(s => String(s.id ?? "")))) add("error", i.code, "أدوات الطالب: " + i.message);
      // WL-X — a tool that is not for an exam, switched on in an official exam: the server withholds it from the students, so the
      // teacher is told (a warning: nothing is wrong with the exam, the tool simply will not be there).
      if (examActivityContext(exam) === "exam") for (const t of tools.value.tools) {
        if (isExamExcludedTool(t.id)) add("warning", "STUDENT_TOOLS_NOT_IN_EXAM", "أدوات الطالب: «" + EXAM_EXCLUDED_TOOL_LABELS[t.id] + "» ليست للامتحانات، ولن تظهر للطلاب في هذا الامتحان. تظهر في التدريب والوظيفة: غيّر نوع النشاط في الغلاف إلى «تدريب».");
      }
    }
  }

  const seenQuestionIds = new Set<string>();
  // Phase 19G — the exam-wide question ids let a scenario reference be classified as CROSS-SECTION (exists elsewhere) rather than missing.
  const allQuestionIds = new Set<string>();
  for (const s of sections) for (const q of Array.isArray(s.questions) ? s.questions : []) if (q && q.examQuestionId != null) allQuestionIds.add(String(q.examQuestionId));

  sections.forEach((section, si) => {
    const label = section.title || "القسم " + (si + 1);
    validateSection(section, label, add);
    // Phase 20D.1 — bounded section presentation override and rich section instructions (plain `instructions` stays the fallback).
    const sec = section as unknown as Record<string, unknown>;
    if (sec.presentation !== undefined) for (const i of validateSectionPresentation(sec.presentation).issues) add("error", i.code, "إعدادات عرض القسم «" + label + "»: " + i.message, { sectionId: section.id });
    if (sec.instructionsRichContent !== undefined) for (const i of validateRichContent(sec.instructionsRichContent, "section.instructionsRichContent").issues) add("error", i.code, "تعليمات القسم «" + label + "» المنسقة: " + i.message, { sectionId: section.id });
    // Phase 19G — every scenario rule (structure, source contract, same-section membership, one scenario per question, contiguity,
    // required image alt) is a BLOCKING structural error: the student projection would withhold the scenario, so publishing it would
    // silently lose the shared sources. The legacy `stimuli` / `groupId` model below is untouched (still a warning).
    for (const i of scenarioSectionIssues(section, allQuestionIds)) add("error", i.code, "القسم «" + label + "»: " + i.message, { sectionId: section.id, ...(i.questionId ? { questionId: i.questionId } : {}) });

    const stimuli = section.stimuli || {};
    section.questions.forEach(q => {
      if (q.groupId && !stimuli[q.groupId]) {
        add("warning", "STIMULUS_MISSING", "السؤال يشير إلى مادة مشتركة «" + q.groupId + "» غير موجودة في «" + label + "».", { sectionId: section.id, questionId: q.examQuestionId });
      }
    });

    if (!section.questions.length) {
      add("warning", "EMPTY_SECTION", "القسم «" + label + "» لا يحتوي على أسئلة.", { sectionId: section.id });
    }

    section.questions.forEach(q => {
      if (seenQuestionIds.has(q.examQuestionId)) {
        add("error", "DUPLICATE_ID", "معرّف داخلي مكرّر للسؤال: " + q.examQuestionId + ".", { sectionId: section.id, questionId: q.examQuestionId });
      }
      seenQuestionIds.add(q.examQuestionId);
      validateQuestion(q, label, section, add);
    });
  });

  for (const x of compositeEffectiveIdIssues(exam)) add("error", "COMPOSITE_QUESTION_ID_INVALID", "معرّف السؤال المركّب «" + x.questionId + "» غير صالح: يجب أن يكون من حروف لاتينية وأرقام و . _ : - فقط، دون الفاصل ::part::.", x);
  for (const x of compositeTargetKeyIssues(exam)) add("error", "COMPOSITE_TARGET_KEY_AMBIGUOUS", "معرّف السؤال «" + x.questionId + "» يحتوي الفاصل ::part::، وهو محجوز لهويات بنود الأسئلة المركّبة.", x);
  return issues;
}

function validateSection(section: BuilderSection, label: string, add: Add): void {
  // Grading policy and answer unit are NEVER guessed (e.g. on import) — a wrong default would silently
  // change the exam's academic meaning. Both must be explicitly one of the known values. `as` widening
  // is intentional: the static type is a closed union, but a loaded/imported section may carry anything.
  const unit = section.answerUnit as string | null | undefined;
  if (unit != null && unit !== "question" && unit !== "part") {
    add("error", "ANSWER_UNIT_INVALID", "وحدة الإجابة في القسم «" + label + "» غير صالحة (يجب أن تكون «سؤال» أو «بند»).", { sectionId: section.id });
  }
  const policy = section.gradingPolicy as string | null | undefined;
  if (policy == null || policy === "") {
    add("error", "GRADING_POLICY_REQUIRED", "القسم «" + label + "» بلا قاعدة تصحيح — اختر «تصحيح جميع الأسئلة» أو «سقف للعلامة» أو «أول عدد محدد».", { sectionId: section.id });
    return; // policy-dependent checks below are meaningless without a valid policy
  }
  if (policy !== "all" && policy !== "capScore" && policy !== "firstNAnswered") {
    add("error", "GRADING_POLICY_INVALID", "قاعدة تصحيح غير معروفة «" + policy + "» في القسم «" + label + "» — اختر قاعدة صالحة.", { sectionId: section.id });
    return;
  }
  // capScore and firstNAnswered both require an explicit positive section maximum — the real 791381
  // sections always state one, and a missing cap would let "all"-style raw totals leak past the
  // intended maximum. "all" must have NO cap. A present-but-invalid value is always an error.
  if (section.gradingPolicy === "all") {
    // "all" never uses a cap; changeSectionPolicy clears it, but guard a hand-edited/loaded exam too.
    if (section.maxMarks != null) {
      add("error", "ALL_HAS_MAXMARKS", "قسم «" + label + "» بقاعدة «تصحيح جميع الأسئلة» لا يجوز أن يحمل حدًّا أقصى للعلامة.", { sectionId: section.id });
    }
  } else if (section.maxMarks == null) {
    add("error", "MAXMARKS_REQUIRED", "قسم «" + label + "» يحتاج علامة قصوى موجبة للقسم.", { sectionId: section.id });
  } else if (!Number.isFinite(num(section.maxMarks)) || num(section.maxMarks) <= 0) {
    add("error", "INVALID_MAXMARKS", "العلامة القصوى للقسم «" + label + "» غير صالحة.", { sectionId: section.id });
  }
  if (section.gradingPolicy === "firstNAnswered") {
    // firstNAnswered grades a specific NUMBER of answered UNITS, so the unit (question vs part) is
    // academically load-bearing and must be stated explicitly — never inferred. A missing unit blocks
    // finalization (so selectGradedUnits is never run on an ambiguous firstN exam) but still opens as a
    // draft. (An invalid value is caught by ANSWER_UNIT_INVALID above.)
    const unitResolved = unit === "question" || unit === "part";
    if (unit == null) {
      add("error", "ANSWER_UNIT_REQUIRED", "القسم «" + label + "» يستخدم «تصحيح أول عدد محدد» دون تحديد وحدة الإجابة (سؤال أو بند).", { sectionId: section.id });
    }
    const req = section.requiredAnswers;
    if (req == null) {
      add("error", "FIRSTN_NO_REQUIRED", "القسم «" + label + "» يستخدم «تصحيح أول عدد محدد» دون تحديد عدد الإجابات المطلوبة.", { sectionId: section.id });
    } else if (!Number.isInteger(num(req)) || num(req) <= 0) {
      add("error", "FIRSTN_BAD_REQUIRED", "عدد الإجابات المطلوبة في «" + label + "» يجب أن يكون أكبر من صفر.", { sectionId: section.id });
    } else if (unitResolved) {
      // Only compare against available units when the unit is unambiguous — otherwise ANSWER_UNIT_*
      // already flags it and the count would be a guess.
      const available = section.answerUnit === "part"
        ? section.questions.reduce((c, q) => c + ((q.parts && q.parts.length) ? q.parts.length : 1), 0)
        : section.questions.length;
      if (num(req) > available) {
        // Blocking: a section that requires more answers than it has units can never be graded as
        // intended. It can still be saved as a DRAFT (draft saves skip validation).
        add("error", "FIRSTN_EXCEEDS", "عدد الإجابات المطلوبة (" + req + ") في «" + label + "» يتجاوز عدد " + (section.answerUnit === "part" ? "البنود" : "الأسئلة") + " المتاحة (" + available + ").", { sectionId: section.id });
      }
    }
  }
}

function validateQuestion(q: BuilderQuestion, sectionLabel: string, section: BuilderSection, add: Add): void {
  const where: Where = { sectionId: section.id, questionId: q.examQuestionId };
  const disp = q.displayNumber ? "«" + q.displayNumber + "»" : "";
  // Phase 20D.1 (review fix 1) — the plain `text` stays REQUIRED even with a rich stem: teacher grading / review, item analysis,
  // revisions, training review, search and AI requests read `text`; a rich stem replaces only the student's visual stem.
  if ((!q.text || !q.text.trim()) && q.presentationType !== "compound") {
    const richStem = (q as unknown as Record<string, unknown>).richContent;
    const hasRichStem = richStem !== undefined && validateRichContent(richStem).ok && richContentPlainText(richStem).trim() !== "";
    add("error", "EMPTY_TEXT", "سؤال " + disp + " في «" + sectionLabel + "» بلا نص." + (hasRichStem ? " للسؤال محتوى منسق: استخدم «استخدام نص المحتوى كنص بديل» ليبقى نص عادي تقرؤه صفحات التصحيح والمراجعة." : ""), where);
  }
  validatePresentationFields(q as unknown as Record<string, unknown>, String(q.presentationType ?? ""), "سؤال " + disp + " في «" + sectionLabel + "»", where, add, true);
  if (!Number.isFinite(num(q.marks)) || num(q.marks) <= 0) {
    add("error", "MARKS_PROBLEM", "سؤال " + disp + " في «" + sectionLabel + "» علامته غير صالحة.", where);
  }
  // Phase 19F — the optional read-only code stimulus (any top-level type, compound included) is strict: a malformed one blocks
  // finalization (the student projection would withhold it, so the question would silently lose its code).
  for (const i of codeStimulusIssues(q)) add("error", i.code, "سؤال " + disp + " في «" + sectionLabel + "»: " + i.message, where);
  // Phase SIM-1 — an APPROVED activity whose config its own strict reader refuses would only show the static fallback: say so
  // (a warning — the question stays fully answerable without it).
  if (assessmentActivityConfigReadable((q as unknown as Record<string, unknown>).activity) === false) add("warning", "ACTIVITY_CONFIG_UNREADABLE", "سؤال " + disp + " في «" + sectionLabel + "»: إعدادات النشاط التفاعلي لا تُقرأ — سيرى الطالب بديلًا ثابتًا بدل المحاكاة.", where);
  // Phase SIM-2 — the PRIVATE moving solution («شاهد الحل يتحرك»): one that cannot be delivered blocks (it would silently vanish from
  // the review), and a «تدرّب أولًا» activity that IS the moving solution blocks (the practice would hand out the answer). A replay
  // practice without a moving solution to compare is only a reminder.
  const raw = q as unknown as Record<string, unknown>;
  if (raw.solutionReplay !== undefined) {
    for (const i of solutionReplayIssues(raw.solutionReplay)) add("error", i.code, "سؤال " + disp + " في «" + sectionLabel + "»: " + i.message, where);
    if (practiceSameAsSolution(raw.activity, raw.solutionReplay)) add("error", "PRACTICE_SAME_AS_SOLUTION", "سؤال " + disp + " في «" + sectionLabel + "»: نشاط «تدرّب أولًا» هو الحل المتحرك نفسه (البرنامج نفسه من الحالة نفسها). غيّر معطيات التدريب.", where);
  } else if (assessmentActivityUse(raw.activity) === "replay") {
    add("warning", "PRACTICE_DATA_UNCHECKED", "سؤال " + disp + " في «" + sectionLabel + "»: تأكّد أن مثال «تدرّب أولًا» بمعطيات مختلفة عن معطيات السؤال (لا يوجد حل متحرك للمقارنة).", where);
  }
  // Phase 20F — an AI composer image request is a teacher TODO: it blocks finalization until the teacher resolves (removes) it.
  if (q.assetRequest !== undefined) add("error", "AI_ASSET_REQUEST_UNRESOLVED", "سؤال " + disp + " في «" + sectionLabel + "» يحتاج إلى صورة لم تُرفق بعد" + (q.assetRequest && typeof q.assetRequest.description === "string" ? ": " + q.assetRequest.description.slice(0, 300) : "") + ". أرفق الصورة ثم أزل طلب الصورة.", where);
  if (q.presentationType === "compound") {
    validateCompound(q, disp, sectionLabel, where, add);
  } else if (q.presentationType === "composite") {
    validateComposite(q, disp, sectionLabel, where, add);
  } else {
    validateBody(q, q.presentationType, disp, where, add);
  }
}

// Type-specific structural validation for ONE answer body — used for both a top-level question and a
// compound part. `label` is a human hint (question display number, or part label) for messages.
function validateBody(node: QuestionBody, type: BuilderQuestionType | BuilderPartType, label: string, where: Where, add: Add, part = false): void {
  // Phase 16A — the canonical question-type seam runs FIRST: unknown key / unsupported version / non-compound-capable part /
  // executable field names and every registered type's configuration + answer-key checks are BLOCKING (finalization refuses
  // them; a draft still opens). The legacy 11 then keep their exact structural checks below; registered non-legacy types are
  // fully validated by the seam (no per-type branch here).
  const typeIssues = validateQuestionTypeNode(node as unknown as Record<string, unknown>, type, node.questionTypeVersion, { part });
  for (const i of typeIssues) add(i.severity, i.code, "«" + label + "»: " + i.message, where);
  if (typeIssues.some(i => i.code === "UNKNOWN_QUESTION_TYPE" || i.code === "UNSUPPORTED_QUESTION_TYPE_VERSION")) return;
  if (!questionTypeDefinition(type)?.legacy) return;
  switch (type) {
    case "multipleChoice": {
      const opts = node.options || [];
      if (opts.length < 2) add("error", "MISSING_OPTIONS", "«" + label + "» اختيار من متعدد بأقل من خيارين.", where);
      const ci = num((node.answer as { correctOptionIndex?: unknown })?.correctOptionIndex);
      if (!Number.isInteger(ci) || ci < 0 || ci >= opts.length) add("error", "MISSING_ANSWER", "«" + label + "» اختيار من متعدد بلا إجابة صحيحة محددة.", where);
      break;
    }
    case "trueFalse": {
      const a = node.answer as { correct?: unknown; correctOptionIndex?: unknown } | undefined;
      const ok = a && (typeof a.correct === "boolean" || a.correctOptionIndex === 0 || a.correctOptionIndex === 1);
      if (!ok) add("error", "MISSING_ANSWER", "«" + label + "» صح/خطأ بلا إجابة صحيحة.", where);
      break;
    }
    case "multiTrueFalse": {
      const fields = node.fields || [];
      if (!fields.length) add("error", "MISSING_FIELDS", "«" + label + "» صح/خطأ متعدد بلا بنود.", where);
      fields.forEach((f, i) => {
        if (typeof f.correct !== "boolean") add("error", "FIELD_NO_CORRECT", "البند " + (i + 1) + " في «" + label + "» بلا إجابة صحيحة محددة.", where);
      });
      break;
    }
    case "tableFill":
      validateTableFill(node, label, where, add);
      break;
    case "cliFill":
      validateCliFill(node, label, where, add);
      break;
    case "fillBlank":
    case "wordBank":
    case "ordering": {
      // Auto-graded: every blank needs a reachable correct value, and the canonical answer.values must
      // line up with the fields. Missing keys are BLOCKING errors (draft still allowed), NOT warnings —
      // an auto-gradeable type must never silently fall into manual review at final status.
      const fields = node.fields || [];
      const bank = Array.isArray(node.wordBank) ? node.wordBank.filter(w => String(w ?? "").trim() !== "") : [];
      if (!fields.length) { add("error", "MISSING_FIELDS", "«" + label + "» يحتاج حقول إجابة.", where); break; }
      fields.forEach((f, i) => {
        const correct = String(f.correct ?? "").trim();
        if (correct === "") { add("error", "FIELD_NO_CORRECT", "الفراغ " + (i + 1) + " في «" + label + "» بلا إجابة صحيحة.", where); return; }
        // reachability: a word-bank / select correct value must be one of the offered choices
        const choices = f.kind === "select" && Array.isArray(f.options) && f.options.length ? f.options.map(o => String(o.text ?? o.value ?? o.label ?? "").trim()) : bank;
        if (choices.length && !choices.map(c => c).includes(correct)) {
          add("error", "CORRECT_NOT_IN_CHOICES", "الإجابة الصحيحة للفراغ " + (i + 1) + " في «" + label + "» غير موجودة ضمن الخيارات المتاحة.", where);
        }
      });
      const values = (node.answer as { values?: unknown })?.values;
      if (!Array.isArray(values) || values.length !== fields.length) {
        add("error", "ANSWER_SEQUENCE_MISMATCH", "قيم الإجابة في «" + label + "» لا تطابق عدد الفراغات.", where);
      }
      break;
    }
    case "matching": {
      // Auto-graded: at least one pair, every pair fully filled, each correct reachable from options.
      const fields = node.fields || [];
      if (!fields.length) { add("error", "MISSING_FIELDS", "«" + label + "» مطابقة بلا أزواج.", where); break; }
      fields.forEach((f, i) => {
        const left = String(f.label ?? "").trim();
        const right = String(f.correct ?? "").trim();
        if (left === "" || right === "") { add("error", "MATCH_INCOMPLETE_PAIR", "الزوج " + (i + 1) + " في «" + label + "» غير مكتمل (يلزم عنصر وإجابته).", where); return; }
        const opts = Array.isArray(f.options) ? f.options.map(o => String(o.text ?? o.value ?? o.label ?? "").trim()) : [];
        if (opts.length && !opts.includes(right)) add("error", "CORRECT_NOT_IN_CHOICES", "الإجابة الصحيحة للزوج " + (i + 1) + " في «" + label + "» غير موجودة ضمن الخيارات.", where);
      });
      const text = (node.answer as { text?: unknown })?.text;
      if (typeof text !== "string" || !text.includes("=")) add("error", "MISSING_ANSWER", "«" + label + "» مطابقة بلا مفتاح إجابة صالح.", where);
      break;
    }
    case "shortAnswer":
      // open question: a model answer is optional; without it the engine sends it to manual review.
      // This is the ONLY structured type where a missing key is allowed at final status.
      break;
    default:
      break;
  }
}

function validateTableFill(node: QuestionBody, label: string, where: Where, add: Add): void {
  const rows = node.tableRows || [];
  const cols = (node.tableHeaders || []).length || Math.max(0, ...rows.map(r => r.length));
  const fields = node.fields || [];
  if (!fields.length) { add("error", "MISSING_FIELDS", "«" + label + "» جدول بلا أي خلية قابلة للإجابة.", where); return; }
  const seenCells = new Set<string>();
  fields.forEach((f, i) => {
    const r = Number(f.row), c = Number(f.column);
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r >= rows.length || c >= cols) {
      add("error", "TABLE_BAD_CELL", "خلية جواب رقم " + (i + 1) + " في «" + label + "» تشير إلى موقع غير صالح.", where);
      return;
    }
    const key = r + ":" + c;
    if (seenCells.has(key)) add("error", "TABLE_DUP_CELL", "خليتان قابلتان للإجابة تشيران إلى الموقع نفسه في «" + label + "».", where);
    seenCells.add(key);
    if (f.correct === undefined || f.correct === "") add("error", "FIELD_NO_CORRECT", "خلية جواب في «" + label + "» بلا إجابة صحيحة.", where);
    if (f.kind === "select" && !(Array.isArray(f.options) && f.options.length)) add("error", "TABLE_SELECT_NO_OPTIONS", "خلية قائمة في «" + label + "» بلا خيارات.", where);
  });
}

function validateCliFill(node: QuestionBody, label: string, where: Where, add: Add): void {
  const placeholders = cliPlaceholders(node.cli || "");
  const fieldIds = new Set((node.fields || []).map(f => f.id));
  if (!(node.cli || "").trim()) { add("error", "CLI_EMPTY", "«" + label + "» أوامر CLI بلا نص.", where); return; }
  placeholders.forEach(ph => { if (!fieldIds.has(ph)) add("error", "CLI_PLACEHOLDER_NO_FIELD", "الفراغ [[" + ph + "]] في «" + label + "» لا يقابله حقل معرّف.", where); });
  (node.fields || []).forEach(f => {
    if (!placeholders.includes(f.id)) add("warning", "CLI_FIELD_UNUSED", "الحقل «" + (f.label || f.id) + "» في «" + label + "» غير مستخدم داخل نص الأوامر.", where);
    if (f.correct === undefined || f.correct === "") add("error", "FIELD_NO_CORRECT", "حقل CLI في «" + label + "» بلا إجابة صحيحة.", where);
  });
}

function validateCompound(q: BuilderQuestion, disp: string, sectionLabel: string, where: Where, add: Add): void {
  const parts = q.parts || [];
  if (!parts.length) { add("error", "COMPOUND_NO_PARTS", "السؤال المركّب " + disp + " في «" + sectionLabel + "» بلا بنود.", where); return; }
  const seen = new Set<string>();
  parts.forEach((p, i) => {
    if (seen.has(p.id)) add("error", "COMPOUND_DUP_PART", "معرّف بند مكرّر في السؤال المركّب " + disp + ".", where);
    seen.add(p.id);
    // Each part runs the SAME type-specific structural validation a standalone question of that type
    // would, so a malformed compound part is caught before finalization.
    validateBody(p, p.type, "البند " + (p.label || i + 1) + " من " + disp, where, add, true);
  });
  const info = partMarksInfo(q);
  if (info.mismatch) {
    add("warning", "MARKS_MISMATCH", "مجموع علامات البنود (" + info.total + ") لا يساوي علامة السؤال المركّب " + disp + " (" + info.questionMarks + ").", where);
  }
}

// Phase 20D.1 — the presentation-only fields of a question (or a composite part): the rich stem and (top-level only) the bounded
// question override. Both are academically inert; a malformed value BLOCKS (the runtime would fall back to plain text / the default).
// A parametric stem never carries rich content: the generated instance replaces `text`, so a rich twin would leak the {{id}} template.
function validatePresentationFields(node: Record<string, unknown>, type: string, label: string, where: Where, add: Add, topLevel: boolean): void {
  if (node.richContent !== undefined) {
    if (type === "parametricNumeric" || "parametric" in node) add("error", "PARAMETRIC_RICH_CONTENT_FORBIDDEN", label + ": السؤال المولّد بمعاملات لا يقبل محتوى منسقًا (القالب يُولَّد من النص).", where);
    else for (const i of validateRichContent(node.richContent).issues) add("error", i.code, label + " — المحتوى المنسق: " + i.message, where);
  }
  if (topLevel && node.presentation !== undefined) for (const i of validateQuestionPresentation(node.presentation).issues) add("error", i.code, label + " — إعدادات العرض: " + i.message, where);
}

// Phase 20D — composite@1: the identity seam (version, executable fields), then the ONE strict composite authority (structure, contexts,
// sources, linked SmartSim keys, exact child identities, marks), then EVERY child body through the SAME validateBody a standalone question of
// its type runs — never a second set of child rules. A linked SmartSim part has no body of its own (its envelope is the context's; its
// private checks were validated against that envelope above). Every issue BLOCKS finalization; nothing is repaired.
function validateComposite(q: BuilderQuestion, disp: string, sectionLabel: string, where: Where, add: Add): void {
  const label = "السؤال المركّب " + disp + " في «" + sectionLabel + "»";
  const typeIssues = validateQuestionTypeNode(q as unknown as Record<string, unknown>, "composite", q.questionTypeVersion);
  for (const i of typeIssues) add(i.severity, i.code, label + ": " + i.message, where);
  if (typeIssues.some(i => i.code === "UNKNOWN_QUESTION_TYPE" || i.code === "UNSUPPORTED_QUESTION_TYPE_VERSION")) return;
  for (const i of validateCompositeQuestion(q as unknown as Record<string, unknown>)) add("error", i.code, label + ": " + i.message, where);
  const st = compositeStructure(q);
  if (!st.ok) return;
  for (const g of st.model.groups) for (const p of g.parts) validatePresentationFields(p.raw as unknown as Record<string, unknown>, p.type, "البند " + p.label + " من " + disp, where, add, false);
  for (const g of st.model.groups) for (const p of g.parts) {
    if (p.linkedSmartSim || !isSupportedCompositeChild(p.type, p.raw.questionTypeVersion)) continue;
    validateBody(compositeChildNode(p.raw) as unknown as QuestionBody, p.type as BuilderPartType, "البند " + p.label + " من " + disp, where, add);
  }
}

// Phase 20D — exam-level: the composite child identity <questionId>::part::<partId> is the coding target / review / parametric key. In an
// exam that contains a composite, no OTHER question id may contain the separator (a literal "x::part::y" id would make that key ambiguous).
// 20D RF1 — every rule is applied to the EFFECTIVE runtime id (examQuestionId ?? id ?? "<section>::qN" — the mirror of the server's
// sectionQuestionId, which keys answers, grades, overrides and coding targets), never to examQuestionId alone: a top-level question whose
// `id` or derived id carries the separator is refused, and so is a composite whose effective id is not a safe composite id (its child
// keys could never be parsed — coding children would never be planned, part overrides would be dropped).
// RF2 — EXACT mirror of the server identity: normalizeSection gives an id-less section "section-<n>" (1-based), then sectionQuestionId.
const effectiveQuestionId = (section: { id?: string }, si: number, q: Record<string, unknown>, i: number): string => {
  if (q.examQuestionId != null && q.examQuestionId !== "") return String(q.examQuestionId);
  if (q.id != null && q.id !== "") return String(q.id);
  const sectionId = String(section?.id ?? "section-" + (si + 1));
  if (sectionId && sectionId !== "__default__") return sectionId + "::q" + (i + 1);
  return String(q.number || i + 1);
};
export function compositeTargetKeyIssues(exam: StructuredExam): { questionId: string; sectionId: string }[] {
  const sections = Array.isArray(exam.sections) ? exam.sections : [];
  const hasComposite = sections.some(s => (s.questions || []).some(q => q && q.presentationType === "composite"));
  if (!hasComposite) return [];
  const out: { questionId: string; sectionId: string }[] = [];
  sections.forEach((s, si) => (s.questions || []).forEach((q, i) => {
    if (!q || q.presentationType === "composite") return;
    const id = effectiveQuestionId(s, si, q as unknown as Record<string, unknown>, i);
    if (id.includes(COMPOSITE_CHILD_SEPARATOR)) out.push({ questionId: id, sectionId: s.id });
  }));
  return out;
}
/** Composites whose EFFECTIVE id is not a safe composite id (the examQuestionId case is reported by validateCompositeQuestion itself). */
export function compositeEffectiveIdIssues(exam: StructuredExam): { questionId: string; sectionId: string }[] {
  const out: { questionId: string; sectionId: string }[] = [];
  (Array.isArray(exam.sections) ? exam.sections : []).forEach((s, si) => (s.questions || []).forEach((q, i) => {
    if (!q || q.presentationType !== "composite" || (q.examQuestionId != null && q.examQuestionId !== "")) return;
    const id = effectiveQuestionId(s, si, q as unknown as Record<string, unknown>, i);
    if (!isCompositeQuestionId(id)) out.push({ questionId: id, sectionId: s.id });
  }));
  return out;
}

export const hasBlockingErrors = (issues: StructuredIssue[]): boolean => issues.some(i => i.severity === "error");
