import type { BuilderQuestion, BuilderQuestionType } from "../examTypes";
import { codingStarterTemplate } from "../codingLanguages";
import { codeStimulusLanguageLabel } from "../codeStimulus";
import { questionTypeLabel } from "../questionTypeCatalog";
import { typeSpecificContentPresent } from "./typeContent";

// ES4 — what a change of type would throw away, in the teacher's words, read from the question itself (changeQuestionType drops every
// type-specific value). Empty: nothing the teacher wrote or chose is lost, so the change needs no question. Pure, builder-only.
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown) => String(v ?? "").trim();
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const count = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : n + " " + (n <= 10 ? few : many));

export function typeChangeLosses(q: BuilderQuestion): string[] {
  const node = q as unknown as Obj, answer = isObj(node.answer) ? node.answer : {}, out: string[] = [];
  const options = list(node.options).filter(o => isObj(o) && (text(o.text) || text(o.label) || text(o.value))).length;
  if (options) out.push(count(options, "خيار مكتوب واحد", "خياران مكتوبان", "خيارات مكتوبة", "خيارًا مكتوبًا"), "الإجابة الصحيحة المحددة");
  // The one key a teacher sets without writing anything.
  if (q.presentationType === "trueFalse" && answer.correct === false) out.push("الإجابة الصحيحة المحددة («خطأ»)");
  const fields = list(node.fields).filter(f => isObj(f) && (text(f.label) || text(f.statement) || text(f.correct) || list(f.options).length)).length;
  if (fields) out.push(count(fields, "حقل إجابة واحد ومفتاحه", "حقلا إجابة ومفتاحهما", "حقول إجابة ومفاتيحها", "حقل إجابة ومفاتيحها"));
  if (list(node.wordBank).some(w => text(w))) out.push("بنك الكلمات");
  if (list(node.tableHeaders).some(h => text(h)) || list(node.tableRows).some(r => list(r).some(c => text(c)))) out.push("الجدول");
  if (text(node.cli)) out.push("نص الأوامر");
  if (q.presentationType === "compound" && typeSpecificContentPresent(node)) out.push("بنود السؤال المركّب وعلاماتها");
  if (q.presentationType === "shortAnswer" && text(answer.text)) out.push("الإجابة النموذجية");
  if (isObj(node.coding)) {
    const c = node.coding, language = text(c.defaultLanguage), starter = isObj(c.starterCode) ? c.starterCode : {};
    if (language && language !== "python") out.push("لغة البرمجة المختارة (" + codeStimulusLanguageLabel(language) + ")");
    if (Object.entries(starter).some(([l, v]) => text(v) && v !== codingStarterTemplate(l)) || c.template !== undefined) out.push("كود البداية");
    if (list(c.publicTests).length) out.push("الأمثلة الظاهرة");
    if (list(answer.hiddenTests).length) out.push("الاختبارات المخفية وأوزانها");
    if (isObj(answer.referenceSolutions) && Object.values(answer.referenceSolutions).some(v => text(v))) out.push("الحلول المرجعية");
  }
  if (isObj(node.simulation) && text(node.simulation.packageId)) out.push("المحاكاة المختارة");
  // Every other type: its own content and key, by the type's name.
  if (!out.length && typeSpecificContentPresent(node)) out.push("محتوى «" + (questionTypeLabel(q.presentationType) ?? String(q.presentationType)) + "» ومفتاح إجابته");
  return out;
}

/** What stays (changeQuestionType carries it), naming only what this question has. */
export function typeChangeMessage(q: BuilderQuestion, next: BuilderQuestionType, losses: readonly string[], undoable: boolean): string {
  const from = questionTypeLabel(q.presentationType) ?? String(q.presentationType), to = questionTypeLabel(next) ?? next;
  const kept = ["النص", "العلامة", "الرقم", "التصنيف", ...(q.image ? ["الصورة"] : []), ...(q.codeStimulus ? ["الكود المرفق"] : []), ...(q.richContent && next !== "parametricNumeric" ? ["المحتوى المنسق"] : [])];
  return "التغيير من «" + from + "» إلى «" + to + "» سيحذف:\n" + losses.map(l => "• " + l).join("\n") + "\nسيبقى: " + kept.join("، ") + "." + (undoable ? "\nيمكنك التراجع بعد التغيير بزر «تراجع»." : "");
}
