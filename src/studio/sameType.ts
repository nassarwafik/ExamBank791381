import type { BuilderQuestion } from "../examTypes";
import { newQuestion } from "../examBuilderState";
import { isKnownQuestionType } from "../questionTypeCatalog";
import { codingStarterTemplate, isCodingLanguage } from "../codingLanguages";

/** A clean coding question in one language, with that language's empty shell. Null for a language this app does not have. */
export function cleanCodingQuestion(language: string): BuilderQuestion | null {
  const fresh = newQuestion("coding");
  if (!fresh.coding || !isCodingLanguage(language)) return null;
  if (language === fresh.coding.defaultLanguage) return fresh;
  const shell = codingStarterTemplate(language);
  return { ...fresh, coding: { ...fresh.coding, allowedLanguages: [language], defaultLanguage: language, starterCode: shell ? { [language]: shell } : {} } };
}

/** ES4 — a clean question of the same type: the type's own defaults and a new id, nothing of the question it follows (text, key, media,
 *  marks, classification). A coding question keeps the programming LANGUAGE, with that language's empty shell: a C# exam must not turn
 *  into Python on every new question. Null for a type this app does not know. */
export function sameTypeQuestion(q: BuilderQuestion): BuilderQuestion | null {
  if (!isKnownQuestionType(q.presentationType)) return null;
  return (q.coding?.defaultLanguage && q.presentationType === "coding" ? cleanCodingQuestion(q.coding.defaultLanguage) : null) ?? newQuestion(q.presentationType);
}
