import type { BuilderQuestion } from "../examTypes";
import { newQuestion } from "../examBuilderState";
import { validateCodeStimulus, CODE_STIMULUS_LANGUAGES } from "../codeStimulus";
import { isValidQuestionMarks } from "../structuredExamProductivity";
import { toAsciiDigits } from "../students/rosterText";

// ES6 — a group of questions pasted as plain text. Pure and local: nothing leaves the browser.
//
//   text of the question            «- » an option · «* » the correct option · «العلامة: 5» its marks
//   a blank line, a number or the line after «العلامة:» starts the next question
//   ``` … ```                       code or device output, taken as it is: a star or a dash in it is not an option
//   \* or \- at the start           the sign itself
//
// The reader never guesses: no star, or two, leaves the key unset; a line it cannot place is reported with its number and its words, and
// holds the question back until the teacher deals with it.
export const PASTE_MAX_CHARS = 100_000, PASTE_MAX_QUESTIONS = 50;
/** `blocking`: the line is not in the question; the teacher moves it or drops it before the question can be added. */
export type PasteNote = { line: number; text: string; message: string; blocking: boolean };
export type PastedOption = { key: string; text: string };
export type PastedDraft = {
  key: string;
  /** The first line of the question in the pasted text. */
  line: number;
  text: string;
  code: { language: string; source: string } | null;
  options: PastedOption[];
  correct: string | null;
  /** As written; empty: no marks were written. */
  marks: string;
  notes: PasteNote[];
};
export type PasteResult = { drafts: PastedDraft[]; notes: PasteNote[] };

// Marks that Word and right-to-left editors leave at the start of a line.
const INVISIBLE = /^[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]+/;
// A sign and a space; or a sign right before an Arabic letter, which code does not write («*ربط الشبكات»), unless the star closes again («*مهم*»).
const OPTION = /^ {0,3}([-–—•*])(?:\s+(.*))?$/u, TIGHT = /^ {0,3}([-–—•*])(?=\p{Script=Arabic})(?!\*?[^*]*\*)(.*)$/u;
const ALMOST = /^(?: {0,3}[-*][^\s*-]|\s+[-–—•*]\s+\S)/;
const RULE = /^\s*([-=_*])\1{2,}\s*$/;
const FENCE = /^\s*```\s*([^\s`]*)\s*$/;
const MARKS = /^\s*(?:العلامة|العلامه|علامة|الدرجة|الدرجه)\s*[:：=]\s*(.*?)\s*$/;
const NUMBER = /^\s*(?:[\d٠-٩]{1,3}[.)-]|(?:س|سؤال|السؤال)\s*[\d٠-٩]{1,3}\s*[:.)-])\s+(?=\S)/;
const LETTERED = /^\s*[أابجدهـ]{1,2}\s*[.):-]\s+\S/;
const LANGUAGES: Readonly<Record<string, string>> = { python: "python", py: "python", java: "java", csharp: "csharp", "c#": "csharp", cs: "csharp", pseudocode: "pseudocode" };

/** Without the empty lines around it; the indentation of a first line of code stays. */
const tidy = (s: string) => s.replace(/^(?:[^\S\n]*\n)+/, "").trimEnd();
const clean = (s: string) => s.replace(INVISIBLE, "").trimEnd();
const marksOf = (raw: string): number => {
  const s = toAsciiDigits(raw).trim().replace(/[٫,،]/g, ".").replace(/\s*(?:علامات|علامة|درجات|درجة|نقاط|نقطة)$/, "");
  return /^\d{1,4}(?:\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
};
/** The marks a draft asks for, or null when what is written is not a number above zero. */
export function draftMarks(raw: string, fallback: string): number | null {
  const v = marksOf(raw.trim() === "" ? fallback : raw);
  return isValidQuestionMarks(v) ? v : null;
}

type Working = PastedDraft & { body: string[]; stars: number[]; marked: boolean };
export function readPastedQuestions(source: string): PasteResult {
  const lines = source.replace(/\r\n?/g, "\n").split("\n"), drafts: PastedDraft[] = [], notes: PasteNote[] = [];
  let cur = null as Working | null, gap = false, serial = 0;
  const open = (line: number) => { finish(); gap = false; return (cur = { key: "p" + line, line, text: "", code: null, options: [], correct: null, marks: "", notes: [], body: [], stars: [], marked: false }); };
  const finish = () => {
    if (!cur) return;
    const { body, stars, marked: _, ...d } = cur; void _;
    d.text = tidy(body.join("\n"));
    if (stars.length > 1) { d.correct = null; d.notes.push({ line: stars[0], text: "", message: "وُضعت نجمة على أكثر من بديل (الأسطر " + stars.join("، ") + "). اختر الإجابة الصحيحة بنفسك.", blocking: false }); }
    if (!d.options.length && body.filter(l => LETTERED.test(l)).length > 1) d.notes.push({ line: d.line, text: "", message: "تبدو فيه بدائل مرقّمة بحروف، وقد قُرئت جزءًا من النص. ابدأ كل بديل بشرطة، والصحيح بنجمة.", blocking: false });
    drafts.push(d); cur = null;
  };
  for (let i = 0; i < lines.length; i += 1) {
    const no = i + 1, raw = clean(lines[i]), answered = !!cur && (cur.options.length > 0 || cur.marked);
    if (raw === "" || (RULE.test(raw) && (!cur || answered))) { gap = true; continue; }   // a line of dashes between two questions
    const fence = FENCE.exec(raw);
    if (fence) {
      const end = lines.findIndex((l, j) => j > i && /^\s*```$/.test(clean(l))), block = lines.slice(i + 1, end < 0 ? lines.length : end);
      const q = !cur || (answered && gap) ? open(no) : cur;
      const refuse = (message: string) => q.notes.push({ line: no, text: [raw, ...block].join("\n"), message, blocking: true });
      const language = LANGUAGES[fence[1].toLowerCase()];
      if (end < 0) refuse("بدأ الكود في هذا السطر ولم يُغلق بعلامة ``` أخرى، فلم يُقرأ ما بعده.");
      else if (q.options.length || q.marked) refuse("كود بعد البدائل أو العلامة. ضعه قبل البدائل، أو اترك سطرًا فارغًا قبله إن كان سؤالًا جديدًا.");
      else if (!language) q.body.push(...block);                        // device output, a configuration: part of the text, as written
      else if (q.code) refuse("للسؤال كود مرفق واحد. هذا كود ثانٍ.");
      else q.code = { language, source: block.join("\n") };
      i = end < 0 ? lines.length : end; gap = false;
      continue;
    }
    const marks = MARKS.exec(raw);
    if (marks) {
      if (!cur) notes.push({ line: no, text: raw, message: "علامة قبل أي سؤال.", blocking: true });
      else if (cur.marked) cur.notes.push({ line: no, text: raw, message: "كُتبت العلامة مرة أخرى للسؤال نفسه.", blocking: true });
      else { cur.marks = marks[1]; cur.marked = true; if (marks[1] === "") cur.notes.push({ line: no, text: raw, message: "كُتبت كلمة العلامة دون رقم.", blocking: true }); }
      gap = false;
      continue;
    }
    const option = OPTION.exec(raw) ?? TIGHT.exec(raw);
    if (option) {
      const q = cur ?? open(no);
      if (q.marked && q.options.length) q.notes.push({ line: no, text: raw, message: "بديل بعد سطر العلامة. انقله قبلها، أو اكتب نص السؤال الذي يتبعه.", blocking: true });
      else {
        const o = { key: "o" + (serial += 1), text: (option[2] ?? "").trim() };
        q.options.push(o);
        if (option[1] === "*") { q.stars.push(no); q.correct = o.key; }
      }
      gap = false;
      continue;
    }
    const text = raw.replace(/^(\s*)\\([-*•])/, "$1$2");
    if (cur && answered && !gap && !cur.marked && !NUMBER.test(raw)) {
      cur.notes.push({ line: no, text: raw, message: "سطر بعد البدائل ليس بديلًا ولا علامة. ابدأه بشرطة إن كان بديلًا، أو اترك سطرًا فارغًا قبله إن كان سؤالًا جديدًا.", blocking: true });
      continue;
    }
    const q = !cur || answered || (gap && cur.body.length > 0) ? open(no) : cur;
    q.body.push(q.body.length ? text : text.replace(NUMBER, "")); gap = false;
    if (q.body.length > 1 && NUMBER.test(raw)) q.notes.push({ line: no, text: raw, message: "يبدأ برقم، وقد قُرئ جزءًا من السؤال نفسه. إن كان سؤالًا جديدًا فاترك سطرًا فارغًا قبله.", blocking: false });
    if (ALMOST.test(raw)) q.notes.push({ line: no, text: raw, message: "يبدأ بنجمة أو شرطة، لكنه قُرئ جزءًا من النص. إن كان بديلًا فاكتب العلامة في أول السطر وبعدها مسافة.", blocking: false });
  }
  finish();
  return { drafts, notes };
}

/** What keeps a draft from being added, in the teacher's words. Empty: it can be. */
export function draftProblems(d: PastedDraft, fallbackMarks: string): string[] {
  const out: string[] = [], seen = new Set<string>();
  if (!d.text.trim()) out.push("اكتب نص السؤال.");
  if (d.options.length === 1) out.push("بديل واحد فقط. أضف بديلًا ثانيًا على الأقل، أو احذفه ليصبح السؤال إجابة قصيرة.");
  d.options.forEach((o, i) => {
    const t = o.text.trim().replace(/\s+/g, " ");
    if (!t) out.push("البديل " + (i + 1) + " فارغ.");
    else if (seen.has(t)) out.push("البديل " + (i + 1) + " مكرر.");
    seen.add(t);
  });
  if (d.options.length > 1 && !d.options.some(o => o.key === d.correct)) out.push("اختر الإجابة الصحيحة.");
  if (draftMarks(d.marks, fallbackMarks) === null) out.push(d.marks.trim() === "" ? "لم تُكتب علامة لهذا السؤال، والعلامة العامة أسفل النافذة غير صالحة." : "العلامة «" + d.marks.trim() + "» ليست رقمًا أكبر من صفر.");
  if (d.code) { const r = validateCodeStimulus(d.code); if (!r.ok) out.push(r.issues[0].message); }
  const held = d.notes.filter(n => n.blocking).length;
  if (held) out.push(held === 1 ? "سطر لم يُقرأ: انقله إلى مكانه أو تجاهله." : "أسطر لم تُقرأ: انقلها إلى مكانها أو تجاهلها.");
  return out;
}

/** The question of a draft without problems: a new id, the two types this format writes. */
export function draftQuestion(d: PastedDraft, fallbackMarks: string): BuilderQuestion {
  const common = { text: tidy(d.text), marks: draftMarks(d.marks, fallbackMarks) ?? undefined, ...(d.code ? { codeStimulus: { ...d.code } } : {}) };
  return d.options.length
    ? newQuestion("multipleChoice", { ...common, options: d.options.map(o => ({ text: o.text.trim() })), answer: { correctOptionIndex: d.options.findIndex(o => o.key === d.correct) } })
    : newQuestion("shortAnswer", common);
}
export const codeLabel = (language: string): string => CODE_STIMULUS_LANGUAGES[language] ?? language;
