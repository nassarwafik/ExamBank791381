#!/usr/bin/env node
// BGB1 (docs/enterprise-bagrut-exam-books.md) — builds a Bagrut exam-solution book «حلول امتحانات بجروت» from its authored exams.
//
//   node scripts/build-bagrut-course.mjs 791381b          write src/learning/content/<id>/manifest.ts and modules/mNN.ts (+ the per-course lists)
//   node scripts/build-bagrut-course.mjs 791381b --check  exit 1 when the committed files differ from what the exams produce
//
// Every exam is authored once in scripts/bagrut-course/<id>/eYYYY….mjs (helpers: scripts/bagrut-course/dsl.mjs). This script numbers
// everything (stable ids from the exam's `n` and the authored order: `<id>-mNN-lNN-pNN`, block ids `mNN-lNN-pNN-bNN`), gives each
// page its source (the exam PDF page), points every drawing at its PROTECTED image (api/src/data/content-assets/learning/<id>/<sha16>.png,
// served only through signed /api/content-asset URLs) and writes TypeScript modules in the JSON-literal style of the other generated
// courses. The course test runs `render()` and compares it with the files.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { plain } from "./bagrut-course/dsl.mjs";
import { sourceJson } from "./ds-course/source-json.mjs";
import { escapeMarks, isolate, isolateBlock } from "./automata-course/rtl.mjs";
import { SYNONYM_PAGE_ID, SYNONYM_PAGE_TITLE, synonymRows, withSynonymKeywords } from "./automata-course/synonyms.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const pad = n => String(n).padStart(2, "0");
export const BAGRUT_COURSES = Object.freeze(["791381b", "899371b", "899271b", "9899271"]);

/** Drops authoring-only fields (names starting with "_") and functions, recursively. */
function clean(v) {
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === "object") {
    const out = {};
    for (const [k, x] of Object.entries(v)) if (!k.startsWith("_") && typeof x !== "function" && x !== undefined) out[k] = clean(x);
    return out;
  }
  return v;
}

export async function loadCourse(courseId) {
  if (!BAGRUT_COURSES.includes(courseId)) throw new Error("unknown Bagrut course: " + courseId);
  return import(pathToFileURL(join(ROOT, "scripts/bagrut-course", courseId, "index.mjs")).href);
}

/** The protected images of a course (file names), and the folder they live in. */
export function imageDir(courseId) { return join(ROOT, "api/src/data/content-assets/learning", courseId); }

/** EDU-01 — a course that asks for it (`COURSE.isolateNotation`, the automata exams) is served with its notation isolated (rtl.mjs). */
function isolated(modules) {
  for (const m of modules) for (const l of m.lessons) {
    l.title = isolate(l.title);
    for (const p of l.pages) { p.title = isolate(p.title); p.blocks = p.blocks.map(isolateBlock); }
  }
  return modules;
}

/** The whole course: modules with numbered ids, and the image names the drawings use. */
export function buildCourse({ COURSE, UNITS }) {
  const modules = [], figures = new Set();
  const seen = new Set();
  UNITS.forEach((u, ui) => {
    if (seen.has(u.n)) throw new Error("two exams share module number " + u.n);
    seen.add(u.n);
    const mid = "m" + pad(u.n);
    const lessons = u.lessons.map((l, li) => {
      const lid = mid + "-l" + pad(li + 1);
      return {
        id: COURSE.id + "-" + lid, title: plain(l.title), order: li + 1,
        pages: l.pages.map((p, pi) => {
          const pid = lid + "-p" + pad(pi + 1);
          if (!Number.isInteger(p.pdf) || p.pdf < 1) throw new Error("page without its exam PDF page: " + p.title);
          // BGB3 RF4 — a TEACHER note joins the worked solution of the practice block before it, and is not a block of its own. The
          // block ids keep their place (a note's number is skipped), so no activity id — and no learner's recorded answer — moves.
          // The authored block is never changed: the one that takes a note is copied along its path to the explanation (a block may
          // hold a function, e.g. a language's membership test, which a deep clone refuses).
          const merged = [...p.blocks];
          // Review Fix 5 — a note aimed at an answer (`to`, the start of its prompt) joins that answer, before or after it on the page
          // TN1 — or the worked solution of a design activity the server checks (`reveal`: its explanation is the server's, sent only
          // after a check), so a note about a machine to build is never a callout beside it
          const explained = x => !!x && (x.type === "practice" || (x.type === "simulation" && x.reveal === true && typeof x.config?.feedback?.explanation === "string"));
          merged.forEach((b, bi) => {
            if (!b || b._teacher === undefined) return;
            for (const note of b._teacher) {
              let at;
              if (note.to !== undefined) {
                const hits = merged.flatMap((x, xi) => (x && x.type === "practice" && x.question.prompt.startsWith(note.to) ? [xi] : []));
                if (hits.length !== 1) throw new Error("a teacher note aims at " + hits.length + " answers («" + note.to + "»): " + p.title);
                at = hits[0];
              } else at = merged.slice(0, bi).findLastIndex(explained);
              if (at < 0) throw new Error("a teacher note follows no practice block: " + p.title);
              const add = fb => ({ ...fb, explanation: fb.explanation + "\n\nملاحظة للمعلم: " + plain(note.md) });
              const t = merged[at];
              merged[at] = t.type === "practice" ? { ...t, question: { ...t.question, feedback: add(t.question.feedback) } } : { ...t, config: { ...t.config, feedback: add(t.config.feedback) } };
            }
          });
          // TN1 — a page block that also carries a note (`TEACHER_TOO`) keeps its slot; a note of its own (`TEACHER`) leaves its number empty
          // BGB-D1 — a network drawing added to a published page takes an id of its own (`-dNN`) and no block number: the blocks after
          // it keep their ids, so what a learner already saved under them (a lab's draft on the device, an answer) still finds them
          // EDU-10 — «اكتب تعليلك أولًا» likewise (`_own: "w"` → `-wNN`)
          // EDU-17 — and the reminder of the givens (`-gNN`); CS4 — a card, a trace table (`-tNN`)
          const drawings = [], own = { w: 0, h: 0, g: 0, t: 0, k: 0 };   // EDU-11 — the staged help too (`-hNN`); DS6 — a check program (`-kNN`)
          const blocks = merged.map(b => (b && b._teacher !== undefined && b.type === undefined ? null : b)).map((b, bi) => {
            if (b === null) return null;
            if (b._net === true) { drawings.push(b); const { _net, ...d } = b; return clean({ id: pid + "-d" + pad(drawings.length), ...d }); }
            // BNET1 — a drawing of the exam printed again as a reminder of the givens (`AGAIN`) is an own block (`-gNN`) and still a drawing
            const id = own[b._own] !== undefined ? pid + "-" + b._own + pad(++own[b._own]) : pid + "-b" + pad(bi + 1 - drawings.length - own.w - own.h - own.g - own.t - own.k);
            if (b._fig) {
              if (!/^[a-f0-9]{16}$/.test(b._fig)) throw new Error("a drawing names its image by sha256-16: " + b._fig);
              if (!existsSync(join(imageDir(COURSE.id), b._fig + ".png"))) throw new Error("missing image " + b._fig + ".png for " + COURSE.id);
              figures.add(b._fig + ".png");
              return clean({ id, ...b, src: "/learning-assets/" + COURSE.id + "/" + b._fig + ".png" });
            }
            if (own[b._own] !== undefined) return clean({ id, ...b });
            // BGB3 Review Fix 4 — an exercise that follows the exam's questions waits for EVERY earlier page of its lesson too (one part
            // of the exam): its hints, explanation and judge may answer a question of an earlier page (§12.8)
            // Review Fix 5 — and the later pages or other lessons of the same exam it names (`waitAlso`: "p08", "l03-p12"), when its hints
            // must give an answer of theirs to let a weak student finish (§12.9)
            if (b.afterQuestions === true) {
              const also = (b._waitAlso ?? []).map(ref => {
                const m = /^(?:l(\d{2})-)?p(\d{2})$/.exec(ref);
                const li2 = m ? (m[1] ? Number(m[1]) - 1 : li) : -1, pi2 = m ? Number(m[2]) - 1 : -1;
                if (!u.lessons[li2]?.pages[pi2] || (li2 === li && pi2 <= pi)) throw new Error("an exercise waits for a page that is not a later or other page of its exam: " + ref + " in " + p.title);
                return COURSE.id + "-" + mid + "-l" + pad(li2 + 1) + "-p" + pad(pi2 + 1);
              });
              return clean({ id, ...b, afterPages: [...l.pages.slice(0, pi).map((_, k) => COURSE.id + "-" + lid + "-p" + pad(k + 1)), ...also] });
            }
            return clean({ id, ...b });
          }).filter(b => b !== null);
          // BGB-P1 — a page of a practice exam names the Bagrut question it builds on (`from`), and the practice exam it belongs to
          const note = p.from !== undefined ? plain(p.from) + " — " + plain(u.title) : plain(u.title);
          // EDU-17 — a course that asks for it (`COURSE.synonyms`, 899271b) is found by the teaching book's name of a term too
          // BNET5 — or by the words the authored page names (its topic, level, year)
          const keywords = COURSE.synonyms ? withSynonymKeywords(plain(p.title)) : (p.keywords ?? []);
          return {
            id: COURSE.id + "-" + pid, title: plain(p.title), order: pi + 1, ...(p.revision ? { revision: true } : {}),
            source: { kind: "book", sourceId: COURSE.id, pdfPageStart: p.pdf, ...(COURSE.examSources ? examSource(u, p, blocks) : { sourceNote: COURSE.sourceNote + " — " + note }) },
            ...(keywords.length ? { keywords } : {}), blocks,
          };
        }),
      };
    });
    if (COURSE.examMap && u.map !== false) addExamMap(lessons);   // BNET5 — a training module is no exam: it has a guide of its own
    if (COURSE.examSources && COURSE.examSources !== "pages") addSourceMap(u, lessons);   // CS4 — "pages": the source of every page only, no map
    if (COURSE.synonyms) addSynonyms(lessons);
    modules.push({ id: COURSE.id + "-" + mid, title: plain(u.title), ...(u.short ? { shortTitle: plain(u.short) } : {}), ...(u.description ? { description: plain(u.description) } : {}), order: ui + 1, lessons });
  });
  return { modules: COURSE.isolateNotation ? isolated(modules) : modules, figures };
}

// ── BGB-P1 (docs/enterprise-bagrut-exam-books.md §15) — «ما في هذا الامتحان» and «خريطة الأسئلة» ──────────────────────────────
// For a course that asks for it (`COURSE.examMap`), the exam's first page («عن الامتحان») ends with what is in the exam — how many
// answers of each kind, how many lab exercises — and a map of its question pages: the question, its topic (the page title after « — »),
// and how it is answered. Both are DERIVED from the pages themselves (never written by hand, so they cannot drift), added after the
// page's own blocks (no block id moves), and carry no answer: only the kinds of the questions.
const KIND_NAMES = {
  multipleChoice: "اختيار من متعدد", trueFalse: "صح / خطأ", shortInput: "إجابة مكتوبة", wordBank: "اختيار من مخزن",
  matching: "قوائم منسدلة", ordering: "ترتيب", classify: "تصنيف", lab: "مختبر الشبكات",
};
const kindsOf = blocks => {
  const counts = new Map();
  for (const b of blocks) {
    const k = b.type === "practice" ? b.question.kind : b.type === "simulation" && b.simulationType === "network-build" ? "lab" : null;
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts;
};
const kindsText = counts => [...counts].map(([k, n]) => KIND_NAMES[k] + (n > 1 ? " (" + n + ")" : "")).join(" · ");
function addExamMap(lessons) {
  if (lessons[0]?.title !== "عن الامتحان") throw new Error("an exam map goes on the page «عن الامتحان», the exam's first lesson");
  const about = lessons[0].pages[0];
  const pages = lessons.slice(1).flatMap(l => l.pages);
  const total = new Map();
  for (const p of pages) for (const [k, n] of kindsOf(p.blocks)) total.set(k, (total.get(k) ?? 0) + n);
  const answers = [...total].filter(([k]) => k !== "lab").reduce((s, [, n]) => s + n, 0);
  const parts = [...total].filter(([k]) => k !== "lab").map(([k, n]) => KIND_NAMES[k] + ": " + n);
  const labs = total.get("lab") ?? 0;
  // after the page's last block number (a dropped teacher note keeps its number, so the count of blocks may be lower)
  const at = Math.max(0, ...about.blocks.map(b => Number(b.id.slice(b.id.lastIndexOf("-b") + 2))));
  const id = n => about.id.slice(about.id.indexOf("-") + 1) + "-b" + pad(at + n);
  about.blocks.push(
    { id: id(1), type: "callout", origin: "teacher-enrichment", kind: "summary", title: "ما في هذا الامتحان", spans: [
      { text: "في هذا الامتحان " }, { text: pages.length + " صفحة أسئلة و" + answers + " إجابة تُفحص فورًا", style: "strong" },
      { text: " — " + parts.join("، ") + (labs ? "؛ و" + (labs === 1 ? "تمرين واحد" : labs === 2 ? "تمرينان" : labs + (labs <= 10 ? " تمارين" : " تمرينًا")) + " في مختبر الشبكات" : "") + ". " },
      { text: "في «خريطة الأسئلة» تحت هذا الصندوق تجد موضوع كل سؤال وطريقة الإجابة عنه؛ اختر موضوعًا تريد التدرّب عليه، وافتحه من فهرس الامتحان." },
    ] },
    { id: id(2), type: "table", origin: "teacher-enrichment", caption: "خريطة الأسئلة", headers: ["السؤال", "الموضوع", "طريقة الإجابة"],
      rows: pages.map(p => {
        const cut = p.title.indexOf(" — ");
        const counts = kindsOf(p.blocks);
        return [cut < 0 ? p.title : p.title.slice(0, cut), cut < 0 ? "—" : p.title.slice(cut + 3), counts.size ? kindsText(counts) : "تعليمات"];
      }) },
  );
}

// ── EDU-09 (docs/enterprise-edu09-exam-sources.md) — where a page comes from, said on the page ─────────────────────────────────
// For a course that asks for it (`COURSE.examSources`), every exam names its kind and its source (`exam: { kind, source }`): a page that
// prints a question of the exam is sourced to it — never a mock exam as a Bagrut one — and a page written for the book (`own: true`) says
// so and prints nothing as the exam's. The exam's first page ends with two derived blocks of ids of their own (`-sNN`): what is the
// exam's and what is the book's, and the map «what the exam asks → how it is answered here». Neither tells an answer.
function examSource(u, p, blocks) {
  if (u.practice === true) { if (!p.own) throw new Error("a page of a practice exam is the book's own: " + p.title); if (p.from === undefined) return { sourceNote: "امتحان تدريبي من إعداد الكتاب، وليس امتحان بجروت" }; }
  else if (!["official", "mock"].includes(u.exam?.kind) || !u.exam.source?.trim()) throw new Error("an exam names its kind and its source: " + u.title);
  if (!p.own) return { sourceNote: plain(u.exam.source), exam: u.exam.kind };
  const printed = blocks.find(b => b.origin === "book");
  if (printed) throw new Error("a page of the book's own prints a block as the exam's: " + p.title + " " + printed.id);
  // BNET1 — a question of a practice exam (`from`): written for the book, on the pattern of one Bagrut question; never called a question of the exam
  if (p.from !== undefined) return { sourceNote: "سؤال تدريبي من إعداد الكتاب، " + (p.near ? "قريب من: " : "على نمط: ") + plain(p.from) };
  return { sourceNote: "صفحة من إعداد الكتاب، على سؤال من: " + plain(u.exam.source) };
}
const ASKED = {
  claim: "قرار، مع تعليل أو مثال مناقض", words: "قرار لكل كلمة، مع تعليل", regular: "قرار: نظاميّة أم لا، مع تعليل", nonregular: "برهان مكتوب",
  closure: "برهان مكتوب", trace: "متابعة الآلة وكتابة الشريط الأخير", cases: "قرار لكل حالة، مع تفسير", example: "كتابة كلمات مناسبة",
};
const isBuild = b => b.type === "simulation" && (b.simulationType === "automaton-design" || b.simulationType === "machine-design");
/** [what the exam asks, how the page is answered], from the page's own blocks. A page may say `asks` itself where the blocks cannot. */
function askedAndAnswered(p, own) {
  const kinds = new Set(p.blocks.map(b => (b.type === "practice" ? b.question.kind : isBuild(b) ? "build" : b.simulationType === "automaton-lab-start" ? "lab" : b.type === "simulation" ? "run" : b.guidedType === "write-reasoning" ? "write" : null)).filter(Boolean));
  const asked = [], here = [];
  const written = p.blocks.find(b => b.guidedType === "write-reasoning");
  const complete = /أكمِلوا/.test(p.title);   // the exam prints a part of the machine; the book's editor starts empty
  if (written) asked.push(ASKED[written.config.kind]);
  else if (kinds.has("multipleChoice") || kinds.has("shortInput")) asked.push("كتابة الجواب");
  else if (kinds.has("trueFalse")) asked.push("قرار");
  if (kinds.has("build")) asked.push(complete ? "إكمال آلة معطاة" : "بناء آلة");
  if (kinds.has("write")) here.push("تكتب أوّلًا وتراجع بنفسك (بلا فحص آليّ)");
  if (kinds.has("multipleChoice")) here.push("اختيار من متعدد");
  if (kinds.has("trueFalse")) here.push("صحيح / غير صحيح");
  if (kinds.has("shortInput")) here.push("كتابة جواب قصير");
  if (kinds.has("build")) here.push((complete ? "تبني الآلة كاملة" : "تبني الآلة") + " ويفحصها الخادم");
  if (kinds.has("lab")) here.push("تبني الآلة في المختبر (بلا فحص آليّ)");
  if (kinds.has("run")) here.push("تشغّل الآلة خطوة بخطوة");
  if (!here.length) throw new Error("a question page without a way to answer: " + p.title);
  return [own ? "ليس من الامتحان: من إعداد الكتاب" : asked.join("؛ "), here.join("؛ ")];
}
function addSourceMap(u, lessons) {
  if (lessons[0]?.title !== "عن الامتحان") throw new Error("the source map goes on the page «عن الامتحان», the exam's first lesson");
  const about = lessons[0].pages[0], pid = about.id.slice(about.id.indexOf("-") + 1), official = u.exam.kind === "official";
  about.blocks.push(
    { id: pid + "-s01", type: "table", origin: "teacher-enrichment", caption: "ما الذي من الامتحان، وما الذي من الكتاب؟", headers: ["ما تراه", "مصدره"], rows: [
      ["نصّ الأسئلة والرسومات والترقيم", official ? "امتحان بجروت رسمي" : "امتحان تجريبي، ليس بجروت رسميًّا. النصّ هنا ترجمة"],
      ["خيارات الإجابة، وصناديق الكتابة، والملاحظات", "الكتاب. في الامتحان تكتب الجواب بنفسك"],
      ["الحلول", "الكتاب. حلول مقترحة، وقد يوجد حل آخر صحيح"],
      ["العلامات", "لا يعرض الكتاب سلّم تصحيح رسميًّا"],
      ["فرق بين النصّ هنا وملف الامتحان", "ملف الامتحان هو المعتمد"],
    ] },
    { id: pid + "-s02", type: "table", origin: "teacher-enrichment", caption: "ماذا يطلب الامتحان، وكيف تجيب هنا؟", headers: ["السؤال", "ما يطلبه الامتحان", "كيف تجيب هنا"],
      rows: lessons.slice(1).flatMap((l, li) => l.pages.map((p, pi) => {
        const src = u.lessons[li + 1].pages[pi];
        const [asked, here] = askedAndAnswered(p, src.own === true);
        const cut = p.title.indexOf(" — ");
        return [cut < 0 ? p.title : p.title.slice(0, cut), src.asks ? plain(src.asks) : asked, here];
      })) },
  );
}

// ── EDU-17 (docs/enterprise-edu17-books-quick-fixes.md §2) — the table of the terms, on every exam's first page ────────────────────────
// Owner decision (2026-12-28): the exam's wording stays, and each book has a table of the terms the two books write differently. A learner
// enters this book by any exam, so the table is on every «عن الامتحان» page, after the page's own blocks and before the two tables of EDU-09,
// with an id of its own (`-t01`); it is the list of the teaching book's page of the same name (scripts/automata-course/synonyms.mjs), so
// the two tables cannot differ.
function addSynonyms(lessons) {
  if (lessons[0]?.title !== "عن الامتحان") throw new Error("the table of the terms goes on the page «عن الامتحان», the exam's first lesson");
  const about = lessons[0].pages[0], pid = about.id.slice(about.id.indexOf("-") + 1);
  const at = about.blocks.findIndex(b => b.id === pid + "-s01");
  about.blocks.splice(at < 0 ? about.blocks.length : at, 0, { id: pid + "-t01", type: "table", origin: "teacher-enrichment",
    caption: "مصطلحات الامتحان ومصطلحات كتاب الشرح: المعنى واحد. في كتاب الشرح الجدول نفسه في الوحدة " + Number(SYNONYM_PAGE_ID.slice(1, 3)) + "، صفحة «" + SYNONYM_PAGE_TITLE + "»",
    headers: ["في الامتحان", "في كتاب الشرح", "بالإنجليزية"], rows: synonymRows("exam"), columnDirs: ["rtl", "rtl", "ltr"] });
}

const HEADER = (COURSE, what) => `// Learning Materials — «${COURSE.title}» (course ${COURSE.id}), ${what}.
//
// GENERATED by scripts/build-bagrut-course.mjs from scripts/bagrut-course/${COURSE.id}/ (do not edit by hand: change the exam and re-run it).
// The exam's own words, drawings and listings are origin "book" (sourced to the exam PDF page); every answer and worked solution was
// written for this book (origin "teacher-enrichment", reveal mode: the key and the solution stay on the server until the student answers).
`;

/** The files the course consists of: path → text. */
export async function render(courseId) {
  const course = await loadCourse(courseId);
  const { COURSE, UNITS } = course;
  const { modules, figures } = buildCourse(course);
  const marks = COURSE.isolateNotation ? escapeMarks : t => t;
  const unused = existsSync(imageDir(COURSE.id)) ? readdirSync(imageDir(COURSE.id)).filter(f => !figures.has(f)) : [];
  if (unused.length) throw new Error("images no exam uses (remove them): " + unused.join(", "));
  const files = {};
  const dir = `src/learning/content/${COURSE.id}`;
  modules.forEach((m, i) => {
    const name = "m" + pad(UNITS[i].n);
    files[`${dir}/modules/${name}.ts`] = HEADER(COURSE, `exam «${m.title}»`)
      + `\nimport type { ContentModule } from "../../types";\n\nconst ${name}: ContentModule = ${marks(sourceJson(m, 2, { isolates: false }))};\n\nexport default ${name};\n`;
  });
  const manifest = {
    schemaVersion: "__SCHEMA__", courseId: COURSE.id, title: COURSE.title, direction: "rtl",
    modules: modules.map(m => ({
      id: m.id, title: m.title, ...(m.shortTitle ? { shortTitle: m.shortTitle } : {}), order: m.order,
      lessons: m.lessons.map(l => ({ id: l.id, title: l.title, order: l.order, pages: l.pages.map(p => ({ id: p.id, title: p.title, order: p.order, source: p.source, ...(p.keywords ? { keywords: p.keywords } : {}) })) })),
    })),
    batches: COURSE.batches.map(b => ({ id: b.id, label: b.label, moduleIds: b.units.map(n => COURSE.id + "-m" + pad(n)) })),
  };
  // the per-course lists elsewhere in the repository, between «BEGIN <id>» / «END <id>» marker lines (so they never drift)
  const ids = modules.map(m => m.id);
  const region = (rel, indent, body) => {
    const text = files[rel] ?? readFileSync(join(ROOT, rel), "utf8");
    const re = new RegExp("(\\n" + indent + "// BEGIN " + COURSE.id + "(?![A-Za-z0-9])[^\\n]*\\n)[\\s\\S]*?(" + indent + "// END " + COURSE.id + "(?![A-Za-z0-9]))");
    if (!re.test(text)) throw new Error("no BEGIN/END " + COURSE.id + " markers in " + rel);
    files[rel] = text.replace(re, (_, a, b) => a + body.map(l => indent + l + "\n").join("") + b);
  };
  region("src/learning/content/registry.ts", "  ", [`"${COURSE.id}": [`, ...ids.map(id => `  "${id}",`), "],"]);
  region("src/learning/content/bundledModules.ts", "  ", [`"${COURSE.id}": {`, ...ids.map(id => `  "${id}": () => import("./${COURSE.id}/modules/${id.slice(COURSE.id.length + 1)}"),`), "},"]);
  region("api/src/lib/learning-materials-registry.js", "  ", ["{", `  courseId: "${COURSE.id}",`, `  title: "${COURSE.title}",`, `  subject: "${COURSE.subject}",`, "  modules: [",
    ...modules.map((m, i) => `    { moduleId: "${m.id}", title: "${m.title}", order: ${m.order} }${i < modules.length - 1 ? "," : ""}`), "  ]", "},"]);
  region("src/learning/catalog.ts", "      ", COURSE.batches.map(b => `{ id: "${b.id}", label: "${b.label}" },`));
  files[`${dir}/manifest.ts`] = HEADER(COURSE, "content MANIFEST")
    + `//\n// ID policy: \`${COURSE.id}\` · \`${COURSE.id}-mNN\` · \`${COURSE.id}-mNN-lNN\` · \`${COURSE.id}-mNN-lNN-pNN\` — stable, never regenerated at runtime.\n`
    + `\nimport { LEARNING_CONTENT_SCHEMA_VERSION, type LearningCourseManifest } from "../types";\n\nconst manifest: LearningCourseManifest = `
    + marks(JSON.stringify(manifest, null, 2)).replace('"__SCHEMA__"', "LEARNING_CONTENT_SCHEMA_VERSION") + `;\n\nexport default manifest;\n`;
  return files;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const ids = process.argv.slice(2).filter(a => !a.startsWith("--"));
  const check = process.argv.includes("--check");
  let stale = 0, total = 0;
  for (const id of ids.length ? ids : BAGRUT_COURSES) {
    const files = await render(id);
    for (const [rel, text] of Object.entries(files)) {
      total++;
      const abs = join(ROOT, rel);
      const now = existsSync(abs) ? readFileSync(abs, "utf8") : null;
      if (now === text) continue;
      stale++;
      if (check) { console.error("stale: " + rel); continue; }
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, text);
      console.log("wrote " + rel);
    }
  }
  if (check && stale) process.exit(1);
  console.log(check ? "up to date" : `${total} files, ${stale} written`);
}
