// EDU-17 (docs/enterprise-edu17-books-quick-fixes.md §2) — the terms the two automata books write differently. Owner decision (2026-12-28): the exam's
// wording stays, the teaching book keeps its own (naming both where a term is defined), and EACH book has a table of the pairs. The pairs are
// those the books actually use: quick-fixes.edu17.test.ts finds every book term in 899271 and every exam term in 899271b. The same list gives
// the search its synonyms: a page whose title or keywords hold one side of a pair gets the other side as a keyword, so «نظاميّة» finds the
// teaching page on «منتظمة» and «منتظمة» the exam page on «نظاميّة». Only the manifest's search terms change; no page body is made public.
import { createRequire } from "node:module";
import { ADDED, P, TABLE, TIP } from "./dsl.mjs";

const require = createRequire(import.meta.url);
const { normalizeSearchText } = require("../../api/src/lib/shared-finalization/learning/content/searchNormalize.js");

/**
 * book / exam: the term as each book writes it (shown in the tables) · en: the English term · bookKey / examKey: the short form added to the
 * search terms of a page · bookStems / examStems: what a title or a keyword holds when it uses that side (normalized as the search does) ·
 * unless: a title that holds this is about something else (a non-deterministic automaton is not the exam's «نهائيّ محدود»; «التسلسل aa» is a
 * piece of a word, not a concatenation; «يقبل القسمة» is divisible; «لا يُعكس» is a claim that does not turn round).
 */
export const SYNONYMS = [
  { book: "مكدّس (أوتومات المكدّس)", exam: "راصّة (أوتومات راصّة)", en: "stack, pushdown automaton", bookKey: "مكدّس", examKey: "راصّة", bookStems: ["مكدس"], examStems: ["راصه"] },
  { book: "لغة منتظمة", exam: "لغة نظاميّة", en: "regular language", bookKey: "منتظمة", examKey: "نظاميّة", bookStems: ["منتظم"], examStems: ["نظامي"] },
  { book: "يقبل الكلمة", exam: "يتلقّى الكلمة", en: "accepts", bookKey: "يقبل", examKey: "يتلقّى", bookStems: ["يقبل", "تقبل"], examStems: ["يتلقي", "تتلقي"], unless: ["يقبل القسمه"] },
  { book: "حالة قبول", exam: "حالة متلقّية", en: "accepting state", bookKey: "حالة قبول", examKey: "حالة متلقّية", bookStems: ["قبول"], examStems: ["متلقيه"] },
  { book: "تسلسل اللغات L1 · L2", exam: "ربط اللغات", en: "concatenation", bookKey: "تسلسل", examKey: "ربط", bookStems: ["تسلسل"], examStems: ["ربط"], unless: [/تسلسل [a-z]/] },
  { book: "عكس اللغة R(L)", exam: "اللغة المقلوبة Lᴿ", en: "reversal", bookKey: "عكس", examKey: "مقلوبة", bookStems: ["عكس"], examStems: ["مقلوب"], unless: ["لا يعكس"] },
  { book: "النجمة L*", exam: "انغلاق كلين (عملية النجمة)", en: "Kleene star", bookKey: "النجمة", examKey: "انغلاق كلين", bookStems: ["نجمه"], examStems: ["كلين"] },
  { book: "أوتومات منتهٍ حتمي", exam: "أوتومات نهائيّ محدود", en: "deterministic finite automaton", bookKey: "أوتومات حتمي", examKey: "نهائي محدود", bookStems: ["حتمي"], examStems: ["نهائي محدود"], unless: ["غير حتمي", "غير الحتمي"] },
  { book: "آلة تورنغ", exam: "آلة تيورينج", en: "Turing machine", bookKey: "تورنغ", examKey: "تيورينج", bookStems: ["تورنغ"], examStems: ["تيورينج"] },
  { book: "رمز (رموز الأبجدية)", exam: "إشارة (إشارات إدخال)", en: "symbol", bookKey: "رمز", examKey: "إشارة", bookStems: ["رمز", "رموز"], examStems: ["اشاره", "اشارات"] },
  { book: "عدد بالتمثيل الأحادي", exam: "عدد أوناريّ", en: "unary number", bookKey: "أحادي", examKey: "أوناري", bookStems: ["احادي"], examStems: ["اوناري"] },
  { book: "اللغة الخالية ∅", exam: "اللغة الفارغة Ø", en: "empty language", bookKey: "اللغة الخالية", examKey: "اللغة الفارغة", bookStems: ["اللغه الخاليه"], examStems: ["اللغه الفارغه"] },
  { book: "مثال مضاد", exam: "مثال مناقض", en: "counterexample", bookKey: "مثال مضاد", examKey: "مثال مناقض", bookStems: ["مضاد"], examStems: ["مناقض"] },
  { book: "النماذج الحسابية (الأتمتة)", exam: "الموديلات الحسابية", en: "models of computation", bookKey: "النماذج الحسابية", examKey: "موديلات حسابية", bookStems: ["النماذج الحسابيه", "نموذج حسابي"], examStems: ["موديلات"] },
];
for (const s of SYNONYMS) for (const stem of [...s.bookStems, ...s.examStems]) if (normalizeSearchText(stem) !== stem) throw new Error("a stem is not normalized: " + stem);

/** The page's keywords with the other side of every pair its title or keywords use (none added twice, the authored ones first). */
export function withSynonymKeywords(title, keywords = []) {
  const said = normalizeSearchText([title, ...keywords].join(" "));
  const add = [];
  for (const s of SYNONYMS) {
    if (s.unless?.some(x => (typeof x === "string" ? said.includes(x) : x.test(said)))) continue;
    const book = s.bookStems.some(x => said.includes(x)), exam = s.examStems.some(x => said.includes(x));
    if (book && !exam) add.push(s.examKey);
    if (exam && !book) add.push(s.bookKey);
  }
  return [...new Set([...keywords, ...add])];
}

/** The rows of a table of the pairs: the reader's own book first. */
export const synonymRows = first => SYNONYMS.map(s => (first === "exam" ? [s.exam, s.book, s.en] : [s.book, s.exam, s.en]));
export const SYNONYM_PAGE_TITLE = "مصطلحات الكتاب ومصطلحات الامتحان";

/** The page of the teaching book (899271): the last page of the book's first lesson, as its own number (p04), so no published id moves. */
export const SYNONYM_PAGE_ID = "m01-l01-p04";
export const isSynonymBlock = id => id.startsWith(SYNONYM_PAGE_ID + "-");
const PAGE = {
  title: SYNONYM_PAGE_TITLE,
  keywords: ["مصطلحات", "مرادفات", ...SYNONYMS.flatMap(s => [s.bookKey, s.examKey])],
  blocks: [
    ADDED(P("امتحان البجروت، وكتاب «حلول امتحانات بجروت»، يكتبان بعض المفاهيم بأسماء أخرى غير أسماء هذا الكتاب. **المعنى واحد.** في هذا الكتاب نبقي أسماءه، وفي الامتحان تقرأ أسماء الامتحان. الجدول يصل بين الاسمين، ومعهما الاسم بالإنجليزية.")),
    ADDED(TABLE(["في هذا الكتاب", "في الامتحان", "بالإنجليزية"], synonymRows("book"), { caption: "الاسم نفسه في الكتابين", ltr: [2] })),
    ADDED(TIP("البحث يعرف الاسمين", "إذا بحثت في الكتاب عن اسم الامتحان، مثل «نظاميّة» أو «راصّة» أو «يتلقّى»، تجد صفحات الشرح التي تسمّيه باسم هذا الكتاب.")),
  ],
};
/** The units with the page of the pairs closing the first lesson (experience.mjs put the guide before it, as p03). */
export function withSynonyms(units) {
  const [first, ...rest] = units, [lesson, ...lessons] = first.lessons;
  const no = Math.max(...lesson.pages.map((p, i) => p.no ?? i)) + 1;
  if (no !== 4) throw new Error("a new number for the page of the terms: " + no);
  return [{ ...first, lessons: [{ ...lesson, pages: [...lesson.pages, { ...PAGE, no }] }, ...lessons] }, ...rest];
}
