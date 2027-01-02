import type { BuilderQuestion, BuilderSection, StructuredExam } from "../examTypes";
import { computeTotalMarks, questionMaxMarks, sectionMaxMarks } from "../examBuilderState";
import { marksComeFromParts } from "../structuredExamProductivity";
import { validateStructuredExam } from "../examQuality";
import { questionLabelOf } from "../builder/issueIndex";
import { questionTypeLabel } from "../questionTypeCatalog";
import { fmtMarks } from "./studioMarks";

// ES7 — a total the teacher chooses, shared out over the questions. Pure: it reads the exam and returns a plan; applying it is the builder's one
// update. Every total is the ONE authority's (questionMaxMarks / sectionMaxMarks / computeTotalMarks); nothing is scored here.
//
//   · a section with a maximum keeps it: in the whole exam it counts as that maximum and its questions are not touched. Chosen on its own, its
//     questions are shared out against it.
//   · «أول عدد محدد»: the student picks which questions count, so each answer must carry the same mark, maximum ÷ required.
//   · a question whose marks come from its parts is never changed.
//   · what cannot be shared out exactly is refused in words; nothing is rounded silently.
export type MarksStep = 1 | 0.5 | 0.25;
export type MarksMode = "equal" | "section" | "type";
export type MarksRequest = {
  /** A section id; empty: the whole exam. */
  scope: string;
  total: number | null;
  mode: MarksMode;
  /** The total the teacher gave a group (a section or a type), its fixed questions included; a group without one shares what is left. */
  shares: Readonly<Record<string, number | null>>;
  pinned: ReadonlySet<string>;
  step: MarksStep;
};
export type MarksRow = { id: string; sectionId: string; sectionIndex: number; label: string; text: string; type: string; before: number; after: number; fixed: "" | "pinned" | "parts" };
export type MarksGroup = { key: string; label: string; count: number; total: number };
export type MarksPlan = {
  rows: MarksRow[]; groups: MarksGroup[];
  /** Sections that count as their maximum, in the whole exam. */
  capped: { index: number; title: string; max: number }[];
  kind: "total" | "perAnswer";
  /** What the fixed questions and sections take, and what no question received. */
  fixed: number; remaining: number;
  /** The exam's official total. */
  before: number; after: number;
  notes: string[]; problems: string[];
  /** Question id → its new marks; only what changes. */
  changes: ReadonlyMap<string, number>;
};

const UNIT = 1000;                                                      // whole thousandths, so that 0.1 + 0.2 never decides anything
const units = (n: number) => Math.round(n * UNIT);
const exact = (n: number) => Math.abs(n * UNIT - units(n)) < 1e-6;
const questions = (n: number) => (n === 1 ? "سؤال واحد" : n === 2 ? "سؤالان" : n <= 10 ? n + " أسئلة" : n + " سؤالًا");
const sectionName = (s: BuilderSection, i: number) => "القسم " + (i + 1) + (s.title?.trim() ? " («" + s.title.trim() + "»)" : "");
const fixedBy = (q: BuilderQuestion, pinned: ReadonlySet<string>): MarksRow["fixed"] => (marksComeFromParts(q) ? "parts" : pinned.has(q.examQuestionId) ? "pinned" : "");
const answersIn = (q: BuilderQuestion, s: BuilderSection) => (s.answerUnit === "part" && q.parts?.length ? q.parts.length : 1);
const errorKeys = (exam: StructuredExam) => new Map(validateStructuredExam(exam).filter(i => i.severity === "error").map(i => [[i.code, i.sectionId, i.questionId].join("|"), i.message]));

/** Where the dialog opens: the whole exam, or the first section with questions when every one of them stands in a section with a maximum. */
export function firstScope(exam: StructuredExam): string {
  return exam.sections.some(s => s.gradingPolicy === "all" && s.questions.length) ? "" : exam.sections.find(s => s.questions.length)?.id ?? "";
}
/** The total the dialog starts from: what the scope is worth now, and not less than a section's maximum. */
export function currentMarks(exam: StructuredExam, scope: string): number {
  const s = exam.sections.find(x => x.id === scope);
  if (!s) return computeTotalMarks(exam);
  const sum = s.questions.reduce((n, q) => n + questionMaxMarks(q), 0);
  return s.gradingPolicy === "capScore" ? Math.max(sum, Number(s.maxMarks) || 0) : sum;
}

export function applyMarks(sections: BuilderSection[], changes: ReadonlyMap<string, number>): BuilderSection[] {
  return sections.map(s => (s.questions.some(q => changes.has(q.examQuestionId)) ? { ...s, questions: s.questions.map(q => (changes.has(q.examQuestionId) ? { ...q, marks: changes.get(q.examQuestionId)! } : q)) } : s));
}

export function planMarks(exam: StructuredExam, r: MarksRequest): MarksPlan {
  const at = exam.sections.findIndex(s => s.id === r.scope), only = at >= 0 ? exam.sections[at] : null;
  const open = exam.sections.map((s, i) => ({ s, i })).filter(({ s }) => (only ? s === only : s.gradingPolicy === "all"));
  const problems: string[] = [], notes: string[] = [];
  const rows: MarksRow[] = open.flatMap(({ s, i }) => s.questions.map((q, qi) => {
    const before = questionMaxMarks(q);
    return { id: q.examQuestionId, sectionId: s.id, sectionIndex: i, label: questionLabelOf(q.displayNumber, qi), text: (q.text ?? "").trim(), type: String(q.presentationType), before, after: before, fixed: fixedBy(q, r.pinned) };
  }));
  const capped = only ? [] : exam.sections.flatMap((s, i) => (s.gradingPolicy === "all" ? [] : [{ index: i, title: s.title ?? "", max: sectionMaxMarks(s) }]));
  const perAnswer = only?.gradingPolicy === "firstNAnswered";
  for (const { s, i } of only ? open : exam.sections.map((s, i) => ({ s, i }))) {
    if (s.gradingPolicy !== "all" && !(Number(s.maxMarks) > 0)) problems.push(sectionName(s, i) + ": اكتب العلامة القصوى للقسم أولًا.");
  }
  if (!rows.length) problems.push(only ? "لا توجد أسئلة في هذا القسم." : "لا توجد أسئلة توزَّع عليها العلامات. القسم الذي له علامة قصوى توزَّع أسئلته باختياره وحده.");
  for (const x of rows) if (x.fixed && !(x.before > 0)) problems.push("السؤال " + x.label + " مثبّت وعلامته ليست أكبر من صفر.");

  let fixed = 0, remaining = 0;
  if (perAnswer && only) {
    const n = Number(only.requiredAnswers), max = Number(only.maxMarks), byId = new Map(only.questions.map(q => [q.examQuestionId, q]));
    const available = only.questions.reduce((c, q) => c + answersIn(q, only), 0);
    if (!Number.isInteger(n) || n <= 0) problems.push("اكتب عدد الإجابات المطلوبة في القسم أولًا.");
    else if (max > 0) {
      const each = max / n;
      if (available < n) problems.push("يطلب القسم " + n + " إجابات وفيه " + available + " فقط. أضف أسئلة أو غيّر العدد.");
      if (!exact(each) || units(each) % units(r.step) !== 0) problems.push("لا تنقسم العلامة القصوى " + fmtMarks(max) + " على " + n + " إجابات بأجزاء " + r.step + ". غيّر العلامة القصوى أو العدد أو أصغر جزء.");
      else {
        notes.push("يختار الطالب ما يجيب عنه، فتكون العلامة نفسها لكل إجابة: " + fmtMarks(max) + " ÷ " + n + " = " + fmtMarks(each) + ".");
        for (const x of rows) {
          const q = byId.get(x.id)!, count = answersIn(q, only);
          if (x.fixed === "") x.after = each * count;
          else if (x.fixed === "pinned" ? units(x.before) !== units(each * count) : count > 1 ? (q.parts ?? []).some(p => units(Number(p.marks)) !== units(each)) : units(x.before) !== units(each)) problems.push("السؤال " + x.label + (x.fixed === "pinned" ? " مثبّت على " + fmtMarks(x.before) : " علاماته من أجزائه") + "، وهي لا توافق " + fmtMarks(each) + " لكل إجابة.");
        }
      }
    }
    fixed = rows.filter(x => x.fixed).reduce((a, x) => a + x.before, 0);
  } else {
    const cap = capped.reduce((a, c) => a + c.max, 0);
    fixed = cap + rows.filter(x => x.fixed).reduce((a, x) => a + x.before, 0);
    const step = units(r.step), total = r.total;
    const keyOf = (x: MarksRow) => (r.mode === "type" ? x.type : x.sectionId);
    /** One pool, shared out equally in whole steps; the first questions take the steps that are left over. */
    const share = (pool: MarksRow[], amount: number, name: string) => {
      const free = pool.filter(x => !x.fixed), rest = units(amount) - pool.filter(x => x.fixed).reduce((a, x) => a + units(x.before), 0);
      if (!free.length) { if (rest !== 0) problems.push(name + ": كل الأسئلة مثبّتة، ومجموعها يختلف عن المطلوب بمقدار " + fmtMarks(Math.abs(rest) / UNIT) + "."); return; }
      if (rest < free.length * step) { problems.push(name + ": يبقى " + fmtMarks(rest / UNIT) + " على " + questions(free.length) + "، وهذا لا يكفي لإعطاء كل سؤال " + r.step + " على الأقل."); return; }
      if (rest % step !== 0) { problems.push(name + ": لا يمكن توزيع " + fmtMarks(rest / UNIT) + " بأجزاء " + r.step + ". اختر جزءًا أصغر أو مجموعًا آخر."); return; }
      const n = rest / step, base = Math.floor(n / free.length), extra = n % free.length;
      free.forEach((x, k) => { x.after = ((base + (k < extra ? 1 : 0)) * step) / UNIT; });
      if (extra) notes.push(name + ": لا ينقسم " + fmtMarks(rest / UNIT) + " بالتساوي على " + questions(free.length) + "، فأخذت الأسئلة الأولى (" + extra + ") " + fmtMarks(((base + 1) * step) / UNIT) + "، والباقي (" + (free.length - extra) + ") " + fmtMarks((base * step) / UNIT) + ".");
    };
    if (total === null || !(total > 0) || !exact(total)) problems.push("اكتب المجموع المطلوب رقمًا أكبر من صفر.");
    else if (rows.length && cap >= total && !only) problems.push("الأقسام ذات العلامة القصوى تأخذ " + fmtMarks(cap) + "، فلا يبقى للأسئلة الأخرى شيء من " + fmtMarks(total) + ".");
    else if (only && only.gradingPolicy === "capScore" && total < Number(only.maxMarks)) problems.push("سقف القسم " + fmtMarks(Number(only.maxMarks)) + "، ومجموع أقل منه يمنع الطالب من بلوغه. اكتب " + fmtMarks(Number(only.maxMarks)) + " أو أكثر.");
    else if (rows.length) {
      const grouped = new Map<string, MarksRow[]>();
      if (r.mode !== "equal") for (const x of rows) if (r.shares[keyOf(x)] !== undefined) grouped.set(keyOf(x), [...(grouped.get(keyOf(x)) ?? []), x]);
      const rest = rows.filter(x => r.mode === "equal" || r.shares[keyOf(x)] === undefined);
      let given = 0, sound = true;
      for (const [key, pool] of grouped) {
        const amount = r.shares[key], name = "«" + groupLabel(exam, r.mode, key) + "»";
        if (amount === null || !(amount > 0) || !exact(amount)) { problems.push(name + ": اكتب المجموع رقمًا أكبر من صفر."); sound = false; continue; }
        given += amount; share(pool, amount, name);
      }
      if (sound && rest.length) share(rest, total - cap - given, grouped.size ? "بقية الأسئلة" : only ? "القسم" : "الأسئلة");
      if (sound && only?.gradingPolicy === "capScore" && total > Number(only.maxMarks)) notes.push("مجموع الأسئلة أكبر من سقف القسم، فلا يُحتسب للطالب أكثر من " + fmtMarks(Number(only.maxMarks)) + ".");
      remaining = total - cap - (rest.length ? rows.reduce((a, x) => a + x.after, 0) : given);
      if (sound && !rest.length && units(remaining) !== 0) problems.push((remaining > 0 ? "بقي " + fmtMarks(remaining) + " دون توزيع" : "وُزّع أكثر من المطلوب بمقدار " + fmtMarks(-remaining)) + ". عدّل مجموع أحد الصفوف أو اتركه فارغًا ليأخذ الباقي.");
    }
  }
  const byId = new Map(exam.sections.flatMap(s => s.questions).map(q => [q.examQuestionId, q]));
  const changes = new Map(rows.filter(x => !x.fixed && units(x.after) !== units(Number(byId.get(x.id)!.marks))).map(x => [x.id, x.after]));
  const next = { ...exam, sections: applyMarks(exam.sections, changes) }, before = computeTotalMarks(exam), after = computeTotalMarks(next);
  if (!problems.length) {
    if (!only && r.total !== null && Math.abs(after - r.total) > 1e-6) problems.push("المجموع المعتمد بعد التوزيع " + fmtMarks(after) + " وليس " + fmtMarks(r.total) + ".");
    const was = errorKeys(exam);                                        // a type's own rule about its marks is never broken by a plan
    for (const [k, m] of errorKeys(next)) if (!was.has(k)) problems.push(m);
  }
  const groups: MarksGroup[] = [];
  if (!perAnswer && r.mode !== "equal") for (const x of rows) {
    const key = r.mode === "type" ? x.type : x.sectionId, g = groups.find(y => y.key === key);
    if (g) { g.count += 1; g.total += x.after; } else groups.push({ key, label: groupLabel(exam, r.mode, key), count: 1, total: x.after });
  }
  return { rows, groups, capped, kind: perAnswer ? "perAnswer" : "total", fixed, remaining, before, after, notes, problems, changes };
}

function groupLabel(exam: StructuredExam, mode: MarksMode, key: string): string {
  if (mode === "type") return questionTypeLabel(key) || key;
  const i = exam.sections.findIndex(s => s.id === key);
  return exam.sections[i]?.title?.trim() || "القسم " + (i + 1);
}
