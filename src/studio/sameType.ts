import type { BuilderQuestion } from "../examTypes";
import { newQuestion } from "../examBuilderState";
import { isKnownQuestionType } from "../questionTypeCatalog";
import { codingStarterTemplate, isCodingLanguage } from "../codingLanguages";

/** ES4 — a clean question of the same type: the type's own defaults and a new id, nothing of the question it follows (text, key, media,
 *  marks, classification). A coding question keeps the programming LANGUAGE, with that language's empty shell: a C# exam must not turn
 *  into Python on every new question. Null for a type this app does not know. */
export function sameTypeQuestion(q: BuilderQuestion): BuilderQuestion | null {
  if (!isKnownQuestionType(q.presentationType)) return null;
  const fresh = newQuestion(q.presentationType);
  const language = q.coding?.defaultLanguage;
  if (!fresh.coding || !language || !isCodingLanguage(language) || language === fresh.coding.defaultLanguage) return fresh;
  const shell = codingStarterTemplate(language);
  return { ...fresh, coding: { ...fresh.coding, allowedLanguages: [language], defaultLanguage: language, starterCode: shell ? { [language]: shell } : {} } };
}
