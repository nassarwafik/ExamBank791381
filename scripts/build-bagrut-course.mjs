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
          const blocks = merged.map(b => (b && b._teacher !== undefined && b.type === undefined ? null : b)).map((b, bi) => {
            if (b === null) return null;
            const id = pid + "-b" + pad(bi + 1);
            if (b._fig) {
              if (!/^[a-f0-9]{16}$/.test(b._fig)) throw new Error("a drawing names its image by sha256-16: " + b._fig);
              if (!existsSync(join(imageDir(COURSE.id), b._fig + ".png"))) throw new Error("missing image " + b._fig + ".png for " + COURSE.id);
              figures.add(b._fig + ".png");
              return clean({ id, ...b, src: "/learning-assets/" + COURSE.id + "/" + b._fig + ".png" });
            }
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
          return {
            id: COURSE.id + "-" + pid, title: plain(p.title), order: pi + 1,
            source: { kind: "book", sourceId: COURSE.id, pdfPageStart: p.pdf, sourceNote: COURSE.sourceNote + " — " + plain(u.title) },
            blocks,
          };
        }),
      };
    });
    modules.push({ id: COURSE.id + "-" + mid, title: plain(u.title), ...(u.short ? { shortTitle: plain(u.short) } : {}), ...(u.description ? { description: plain(u.description) } : {}), order: ui + 1, lessons });
  });
  return { modules, figures };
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
  const unused = existsSync(imageDir(COURSE.id)) ? readdirSync(imageDir(COURSE.id)).filter(f => !figures.has(f)) : [];
  if (unused.length) throw new Error("images no exam uses (remove them): " + unused.join(", "));
  const files = {};
  const dir = `src/learning/content/${COURSE.id}`;
  modules.forEach((m, i) => {
    const name = "m" + pad(UNITS[i].n);
    files[`${dir}/modules/${name}.ts`] = HEADER(COURSE, `exam «${m.title}»`)
      + `\nimport type { ContentModule } from "../../types";\n\nconst ${name}: ContentModule = ${JSON.stringify(m, null, 2)};\n\nexport default ${name};\n`;
  });
  const manifest = {
    schemaVersion: "__SCHEMA__", courseId: COURSE.id, title: COURSE.title, direction: "rtl",
    modules: modules.map(m => ({
      id: m.id, title: m.title, ...(m.shortTitle ? { shortTitle: m.shortTitle } : {}), order: m.order,
      lessons: m.lessons.map(l => ({ id: l.id, title: l.title, order: l.order, pages: l.pages.map(p => ({ id: p.id, title: p.title, order: p.order, source: p.source })) })),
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
    + JSON.stringify(manifest, null, 2).replace('"__SCHEMA__"', "LEARNING_CONTENT_SCHEMA_VERSION") + `;\n\nexport default manifest;\n`;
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
