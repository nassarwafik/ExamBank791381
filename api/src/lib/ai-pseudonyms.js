"use strict";

// Phase I1 (owner decision 2026-12-22, docs/enterprise-ai-analytics-pseudonyms-i1.md) — pseudonymous names in the text an AI
// feature sends to the external provider. No student name and no class name leaves the server: each one is replaced by a code
// («طالب ١», «صف أ») built for ONE request, and the codes in the provider's answer are turned back into the real names before
// the teacher sees it.
//
// The map lives only in the closures of one createPseudonyms() call: it is never logged, stored, returned or sent. Steps:
//   1. the prompt is drafted with a private placeholder for every name field (student(), cls()) and every free-text value
//      (titles, topics, reasons — text()) is searched for every known name of the request's scope and masked the same way;
//   2. seal() masks the whole draft once more, reads which code-like words the teacher's own text already holds (a title
//      «طالب 1»), gives each named entity the next code that does not collide with them (in the order the entities were
//      registered, i.e. the existing order of the data) and returns the outgoing text and a restore() for the answer;
//   3. restore() replaces each code of THIS request by the stored name, in ONE pass (an inserted name is never read again).
//      It is tolerant of Latin / Arabic / Persian digits, spacing, diacritics, tatweel and an article or a glued preposition,
//      but only where the code cannot be ordinary text (Review Fix 1): a student code inside «», or with the article or a
//      glued preposition («الطالب ١», «لطالب ١») — never a bare «طالب 3»; a class code inside «» or separated from its
//      letter by a space — never «صفر» or «الصفا». Anything else, and a code it does not know, is left exactly as written:
//      a code may show, a wrong name never.

const MARKS = "\\u064B-\\u065F\\u0670\\u0640\\u06D6-\\u06ED\\u0300-\\u036F";   // Arabic diacritics, tatweel, Quranic marks, Latin combining marks
const MARK_RUN = "[" + MARKS + "]*";
const JOINERS = "\\u200B-\\u200F\\u061C\\u2066-\\u2069\\uFEFF";
const NAME_GAP = "[\\s\\u00A0" + JOINERS + "]+";
const CODE_GAP = "[ \\t\\u00A0" + JOINERS + "_\\-\\u0640]*";
const CODE_SPACE = "[ \\t\\u00A0_\\-]" + CODE_GAP;   // at least one visible separator (an un-bracketed class code)
const NAME_GAP_OPT = "[\\s\\u00A0" + JOINERS + "]*";
const BEFORE = "(?<![\\p{L}\\p{M}\\p{N}])";
const AFTER = "(?![\\p{L}\\p{M}\\p{N}])";
const DIGITS = "0-9\\u0660-\\u0669\\u06F0-\\u06F9";
const PRIVATE_USE = /[\uE000-\uF8FF]/g;
const STRIP_MARKS = new RegExp("[" + MARKS + "]", "g");

// Characters the provider (or a teacher) may write interchangeably: the forms of alef, ta marbuta / ha, alef maqsura / ya, and
// the three digit families. The name pattern and the lookup key use the SAME classes, so a match always finds its entity.
const EQUIVALENT = ["اأإآٱ", "هة", "يى"];
for (let d = 0; d <= 9; d += 1) EQUIVALENT.push(String(d) + String.fromCharCode(0x0660 + d) + String.fromCharCode(0x06F0 + d));
const CANONICAL = new Map();
for (const group of EQUIVALENT) for (const ch of group) CANONICAL.set(ch, group[0]);

const STUDENT_LABEL = "طالب";
const CLASS_LABEL = "صف";
// Class codes: the Arabic letters in alphabet order, without و and ه (a spaced «و» or «ه» is ordinary Arabic text).
const CLASS_LETTERS = [..."أبتثجحخدذرزسشصضطظعغفقكلمني"];
const GENERIC_NAMES = new Set(["طالب", "كل الصفوف"]);   // the fallbacks the analytics core writes when a record has no name

const escapeRegExp = ch => ch.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
const sanitize = value => String(value ?? "").replace(PRIVATE_USE, "");
const toArabicDigits = n => String(n).replace(/[0-9]/g, d => String.fromCharCode(0x0660 + Number(d)));

function canonicalKey(text) {
  return [...String(text).normalize("NFC").replace(STRIP_MARKS, "")]
    .map(ch => CANONICAL.get(ch) || ch)
    .join("")
    .replace(new RegExp(NAME_GAP, "gu"), " ")
    .trim()
    .toLowerCase();
}

// Review Fix 1 (N4): the words of a name may be written with or without the space between them, and «عبد» / «أبو» may be
// glued to the next word («عبدالرحمن» = «عبد الرحمن»); the lookup key ignores spaces (compactKey) so both find the entity.
const COMPOUND_HEADS = new Set(["عبد", "ابو"]);
const compactKey = key => key.replace(/ /g, "");
function namePattern(key) {
  let out = "", word = "";
  for (const ch of key) {
    if (ch === " ") { if (word) out += NAME_GAP_OPT; word = ""; continue; }
    if (COMPOUND_HEADS.has(word)) out += NAME_GAP_OPT;
    word += ch;
    const group = EQUIVALENT.find(g => g.includes(ch));
    out += (group ? "[" + group + "]" : escapeRegExp(ch)) + MARK_RUN;
  }
  return out;
}

// A name is searched inside free text only when it holds a letter and is not a generic fallback: a name made only of digits
// (a class called «١٠٣») is replaced in its own field but not searched, so the figures of the analysis are never touched.
const searchable = key => key && /\p{L}/u.test(key) && !GENERIC_NAMES.has(key);

function labelPattern(label) {
  return [...label].map(ch => escapeRegExp(ch) + MARK_RUN).join("");
}

// One code-like word: an optional «, a glued conjunction / preposition (group 1, kept), an optional «, an article (dropped: the
// name replaces «الطالب ١» whole; in «للطالب» the second lam is the article's), the label, the id (group 2), an optional ».
function codePattern(label, id) {
  const open = "(?:«" + CODE_GAP + ")?";
  return new RegExp(BEFORE + open + "([وف]?[بكل]?)" + open + "(?:ال|ل)?" + labelPattern(label) + CODE_GAP + "(" + id + ")" + AFTER + "(?:" + CODE_GAP + "»)?", "gu");
}
const STUDENT_ID = "[" + DIGITS + "]+";
const CLASS_ID = "[\\u0621-\\u063A\\u0641-\\u064A\\u0671][" + MARKS + "]*[" + DIGITS + "]*";
// These LOOSE patterns only READ the outgoing text (the collision guard): any code-like word the teacher wrote takes its number
// or letter out of use, even where restore() would not touch it.
const STUDENT_CODE = () => codePattern(STUDENT_LABEL, STUDENT_ID);
const CLASS_CODE = () => codePattern(CLASS_LABEL, CLASS_ID);

// Review Fix 1 — the STRICT pattern restore() uses: one alternation for both kinds, read in one pass. Each alternative has two
// groups: the glued conjunction / preposition kept before the name, and the id. The article («ال», or the second lam of «لل»)
// is dropped. Alternatives 0–3 are student codes, 4–5 class codes.
function restorePattern() {
  const S = labelPattern(STUDENT_LABEL), C = labelPattern(CLASS_LABEL);
  const open = "«" + CODE_GAP, close = CODE_GAP + "»", optOpen = "(?:" + open + ")?", optClose = "(?:" + close + ")?";
  const alternatives = [
    "([وف]?[بكل]?)" + open + "(?:ال)?" + S + CODE_GAP + "(" + STUDENT_ID + ")" + AFTER + close,           // «طالب ١»، ل«الطالب ١»
    optOpen + "([وف]?[بك]?)ال" + S + CODE_GAP + "(" + STUDENT_ID + ")" + AFTER + optClose,                // الطالب ١، والطالب ١
    optOpen + "([وف]?ل)ل" + S + CODE_GAP + "(" + STUDENT_ID + ")" + AFTER + optClose,                    // للطالب ١
    "([وف]?[بكل])" + S + CODE_GAP + "(" + STUDENT_ID + ")" + AFTER + optClose,                            // لطالب ١، بطالب ١
    "([وف]?[بكل]?)" + open + "(?:ال)?" + C + CODE_GAP + "(" + CLASS_ID + ")" + AFTER + close,             // «صف أ»
    optOpen + "([وف]?[بكل]?)(?:ال|ل)?" + C + CODE_SPACE + "(" + CLASS_ID + ")" + AFTER + optClose        // صف أ، الصف أ (space required)
  ];
  return new RegExp(BEFORE + "(?:" + alternatives.join("|") + ")", "gu");
}
const RESTORE_KINDS = ["student", "student", "student", "student", "class", "class"];

const studentId = raw => String(Number(canonicalKey(raw)));
const classId = raw => canonicalKey(raw);

function classLetter(index) {
  const letter = CLASS_LETTERS[index % CLASS_LETTERS.length];
  const round = Math.floor(index / CLASS_LETTERS.length);
  return round ? letter + toArabicDigits(round + 1) : letter;
}

function placeholder(index) {
  return "\uE000" + String.fromCharCode(0xE100 + Math.floor(index / 0x700)) + String.fromCharCode(0xE100 + (index % 0x700)) + "\uE001";
}
const PLACEHOLDER = /\uE000([\uE100-\uE7FF])([\uE100-\uE7FF])\uE001/g;
const placeholderIndex = (hi, lo) => (hi.charCodeAt(0) - 0xE100) * 0x700 + (lo.charCodeAt(0) - 0xE100);

/**
 * @param {{ students?: Array<{ key: string, name: string }>, classes?: Array<{ key: string, name: string }> }} scope
 *   every student and class of the request's scope, in the order their codes are given.
 */
function createPseudonyms({ students = [], classes = [] } = {}) {
  const entities = [];
  const byKind = { student: new Map(), class: new Map() };
  const byName = new Map();
  const register = (kind, key, name) => {
    const id = kind + "|" + String(key ?? "");
    if (byKind[kind].has(id)) return byKind[kind].get(id);
    const entity = { kind, name: String(name ?? ""), index: entities.length };
    entities.push(entity);
    byKind[kind].set(id, entity);
    const nameKey = canonicalKey(sanitize(entity.name));
    if (searchable(nameKey) && !byName.has(compactKey(nameKey))) byName.set(compactKey(nameKey), { entity, key: nameKey });
    return entity;
  };
  for (const s of students) register("student", s.key, s.name);
  for (const c of classes) register("class", c.key, c.name);

  let matcher = null;
  const nameMatcher = () => {
    if (matcher) return matcher;
    const keys = [...byName.values()].map(v => v.key).sort((a, b) => compactKey(b).length - compactKey(a).length);
    matcher = keys.length ? new RegExp(BEFORE + "([وف]?[بلك]?)(" + keys.map(namePattern).join("|") + ")" + AFTER, "giu") : null;
    return matcher;
  };
  const mask = text => {
    const re = nameMatcher();
    return re ? text.replace(re, (whole, pre, name) => { const e = byName.get(compactKey(canonicalKey(name))); return e ? pre + placeholder(e.entity.index) : whole; }) : text;
  };

  return {
    /** The placeholder of a student's name field (registered on first use). */
    student: (key, name) => placeholder(register("student", key, name).index),
    /** The placeholder of a class's name field (registered on first use). */
    cls: (key, name) => placeholder(register("class", key, name).index),
    /** Any free text typed by a teacher (titles, topics, reasons): every known name of the scope is masked. */
    text: value => mask(sanitize(value)),
    /** Finish the draft: the outgoing text holds codes only, and restore() turns this request's codes back into names. */
    seal(draft) {
      const masked = mask(String(draft));
      const taken = { student: new Set(), class: new Set() };
      for (const m of masked.matchAll(STUDENT_CODE())) taken.student.add(studentId(m[2]));
      for (const m of masked.matchAll(CLASS_CODE())) taken.class.add(classId(m[2]));

      const used = new Set();
      for (const m of masked.matchAll(PLACEHOLDER)) used.add(placeholderIndex(m[1], m[2]));
      const codeOf = new Map(), nameOf = { student: new Map(), class: new Map() };
      let nextStudent = 1, nextClass = 0;
      for (const entity of entities) {
        if (!used.has(entity.index)) continue;
        if (entity.kind === "student") {
          while (taken.student.has(String(nextStudent))) nextStudent += 1;
          codeOf.set(entity.index, "«" + STUDENT_LABEL + " " + toArabicDigits(nextStudent) + "»");
          nameOf.student.set(String(nextStudent), entity.name);
          nextStudent += 1;
        } else {
          while (taken.class.has(classId(classLetter(nextClass)))) nextClass += 1;
          const letter = classLetter(nextClass);
          codeOf.set(entity.index, "«" + CLASS_LABEL + " " + letter + "»");
          nameOf.class.set(classId(letter), entity.name);
          nextClass += 1;
        }
      }
      const text = masked.replace(PLACEHOLDER, (_, hi, lo) => codeOf.get(placeholderIndex(hi, lo)) || "").replace(PRIVATE_USE, "");

      return {
        text,
        restore: answer => String(answer).replace(restorePattern(), (whole, ...groups) => {
          const at = RESTORE_KINDS.findIndex((_, i) => groups[2 * i + 1] !== undefined);
          if (at < 0) return whole;
          const kind = RESTORE_KINDS[at];
          const name = nameOf[kind].get(kind === "student" ? studentId(groups[2 * at + 1]) : classId(groups[2 * at + 1]));
          return name === undefined ? whole : (groups[2 * at] ?? "") + name;
        })
      };
    }
  };
}

module.exports = { createPseudonyms };
