import type { BuilderQuestion, BuilderQuestionType } from "../examTypes";
import { newQuestion } from "../examBuilderState";
import { questionTypeDefinition } from "../questionTypeCatalog";
import { codingLanguage } from "../codingLanguages";
import { foldArabic } from "../students/rosterText";
import { cleanCodingQuestion } from "./sameType";

// ES5 — the types a teacher reaches first: the ones of the subject, the starred ones, the last ones used. Only an ORDER over the real
// catalog: every type stays under «جميع الأنواع» whatever the subject. A per-browser preference like the view; never exam data.
//
// An entry names exactly what it creates:  type:<key>  ·  type:coding:<language> (an empty program in that language)  ·
// preset:<preset>:<language>[:shortAnswer] (the palette's coding presets, src/codingPresets.ts).
export type ShelfSubject = "general" | "networks" | "computing" | "automata";
export const SHELF_SUBJECTS: readonly { key: ShelfSubject; label: string; first: readonly string[] }[] = [
  { key: "general", label: "عام", first: [] },
  { key: "networks", label: "الشبكات", first: ["type:cliFill", "type:networkCli", "type:smartSim"] },
  { key: "computing", label: "الحاسوب", first: ["type:coding:csharp", "preset:completeCode:csharp", "preset:traceExecution:csharp"] },
  { key: "automata", label: "الأوتومات", first: ["type:automatonDesign", "type:machineDesign", "type:machineTrace"] }
];
const COMMON = ["type:multipleChoice", "type:trueFalse", "type:shortAnswer", "type:fillBlank", "type:matching"];
export const SHELF_STARS_MAX = 12, SHELF_RECENT_MAX = 4;
const PRESET_WORDS: Readonly<Record<string, string>> = { writeProgram: "كتابة برنامج", fixBug: "إصلاح خطأ", completeCode: "إكمال كود", lockedTemplate: "إكمال كود بأجزاء مقفلة", predictOutput: "توقع ناتج", traceExecution: "تتبّع كود" };

export type ShelfEntry = { id: string; label: string; typeKey: string; preset?: { key: string; language: string; vehicle?: "shortAnswer" } };
/** The entry an id names, or null when this app does not have it (a removed plugin, a damaged preference): it is then not offered. */
export function shelfEntry(id: string): ShelfEntry | null {
  const [kind, key = "", language, vehicle, extra] = id.split(":");
  if (extra !== undefined) return null;
  const lang = language === undefined ? undefined : codingLanguage(language);
  if (kind === "type") {
    const def = questionTypeDefinition(key);
    if (!def || vehicle !== undefined) return null;
    if (language === undefined) return { id, label: def.label, typeKey: key };
    return key === "coding" && lang ? { id, label: "كتابة كود " + lang.label, typeKey: key } : null;
  }
  if (kind !== "preset" || !lang || !Object.hasOwn(PRESET_WORDS, key) || (vehicle !== undefined && !(vehicle === "shortAnswer" && key === "predictOutput"))) return null;
  return { id, label: PRESET_WORDS[key] + " " + lang.label + (vehicle ? " (إجابة قصيرة)" : ""), typeKey: "coding", preset: { key, language: lang.key, ...(vehicle ? { vehicle: "shortAnswer" as const } : {}) } };
}
export const presetEntryId = (key: string, language: string, vehicle?: string) => "preset:" + key + ":" + language + (key === "predictOutput" && vehicle === "shortAnswer" ? ":shortAnswer" : "");
/** The clean question of a `type:` entry; null for a preset (the palette builds it) or an unknown id. */
export function shelfQuestion(id: string): BuilderQuestion | null {
  const entry = shelfEntry(id);
  if (!entry || entry.preset) return null;
  const language = id.split(":")[2];
  return language ? cleanCodingQuestion(language) : newQuestion(entry.typeKey as BuilderQuestionType);
}

export type ShelfState = { subject: ShelfSubject | null; stars: string[]; recent: string[] };
export const SHELF_KEY = "tadris.studio.types";
let thisVisit: ShelfState | null = null;   // storage unavailable: the choice lasts for this visit
const ids = (v: unknown, max: number) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length <= 80))].slice(0, max) : []);
export function readShelf(): ShelfState {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SHELF_KEY) ?? "null");
    if (raw && typeof raw === "object") {
      const r = raw as Record<string, unknown>;
      return { subject: SHELF_SUBJECTS.find(s => s.key === r.subject)?.key ?? null, stars: ids(r.stars, SHELF_STARS_MAX), recent: ids(r.recent, SHELF_RECENT_MAX) };
    }
  } catch { /* unavailable or damaged */ }
  return thisVisit ?? { subject: null, stars: [], recent: [] };
}
export function writeShelf(next: ShelfState): void {
  try { localStorage.setItem(SHELF_KEY, JSON.stringify(next)); thisVisit = null; } catch { thisVisit = next; }
}
export const withUsed = (s: ShelfState, id: string): ShelfState => ({ ...s, recent: [id, ...s.recent.filter(x => x !== id)].slice(0, SHELF_RECENT_MAX) });
/** Stars or unstars. At the limit nothing is dropped silently: the state comes back unchanged. */
export const withStar = (s: ShelfState, id: string): ShelfState =>
  s.stars.includes(id) ? { ...s, stars: s.stars.filter(x => x !== id) } : s.stars.length >= SHELF_STARS_MAX ? s : { ...s, stars: [...s.stars, id] };

/** The subject the teacher wrote in this exam's blueprint, when it is one of these; it only decides what is shown before the teacher chooses. */
export function subjectOfBlueprint(label: unknown): ShelfSubject {
  const words = foldArabic(String(label ?? ""));
  return words.includes("شبكات") ? "networks" : /اوتومات|نماذج حسابيه/.test(words) ? "automata" : words.includes("حاسوب") ? "computing" : "general";
}
export type ShelfRows = { common: ShelfEntry[]; stars: ShelfEntry[]; recent: ShelfEntry[] };
export function shelfRows(s: ShelfState, subject: ShelfSubject): ShelfRows {
  const known = (list: readonly string[]) => list.map(shelfEntry).filter(e => e !== null);
  const common = [...(SHELF_SUBJECTS.find(x => x.key === subject)?.first ?? []), ...COMMON];
  return { common: known(common), stars: known(s.stars), recent: known(s.recent.filter(id => !common.includes(id) && !s.stars.includes(id))) };
}
/** For the «+» between two cards: the subject's own types that need no example content. */
export const shelfQuick = (subject: ShelfSubject): ShelfEntry[] =>
  (SHELF_SUBJECTS.find(x => x.key === subject)?.first ?? []).map(shelfEntry).filter(e => e !== null && !e.preset) as ShelfEntry[];
