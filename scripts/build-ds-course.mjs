#!/usr/bin/env node
// DS-A2 (docs/enterprise-data-structures-course.md) — builds the course «مبنى المعطيات» from its authored units.
//
//   node scripts/build-ds-course.mjs          write src/learning/content/<id>/manifest.ts and modules/mNN.ts
//   node scripts/build-ds-course.mjs --check  exit 1 when the committed files differ from what the units produce
//
// Every unit is authored once in scripts/ds-course/uNN.mjs (helpers: dsl.mjs). This script numbers everything (stable ids from the
// authored order: `<id>-mNN-lNN-pNN`, block ids `mNN-lNN-pNN-bNN`), fills each page's source (the book pages it comes from, or
// «إثراء» for an added page), drops the authoring-only fields (`_prog`, `_prove` …) and writes TypeScript modules in the same
// JSON-literal style as the other generated courses. course899271d.test.ts runs `render()` and compares it with the files.
import { sourceJson } from "./ds-course/source-json.mjs";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { COURSE, UNITS, CHAPTERS } from "./ds-course/index.mjs";
import { iso } from "./ds-course/dsl.mjs";
import { EXTRA } from "./ds-course/extra/index.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const pad = n => String(n).padStart(2, "0");

/** The book chapter a printed page belongs to. */
export const chapterOf = page => CHAPTERS.find(c => page >= c.from && page <= c.to);
/** "180–181" (the book's printed pages) → a page source. A page without `src` is added enrichment (it follows the unit's first page). */
function sourceOf(src, unitSrc) {
  const m = /^(\d+)(?:[–-](\d+))?$/.exec(src ?? unitSrc);
  if (!m) throw new Error("bad source: " + (src ?? unitSrc));
  const a = Number(m[1]), b = m[2] ? Number(m[2]) : undefined;
  const ch = chapterOf(a);
  if (!ch || (b !== undefined && (b < a || chapterOf(b) !== ch))) throw new Error("source pages outside one chapter: " + (src ?? unitSrc));
  const note = ch.label + " · " + (b ? "ص " + a + "–" + b : "ص " + a);
  return { kind: "book", sourceId: COURSE.id, pdfPageStart: a, ...(b ? { pdfPageEnd: b } : {}), sourceNote: src ? note : "إثراء (ليس من الكتاب) · يتبع " + ch.label };
}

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

// DS0 — what is ADDED to a published page or unit takes an id of its own and no number: the blocks, pages and lessons after it keep
// their ids, so what a learner already saved under them still finds them (scripts/ds-course/stable-ids.test.ts).
//   a block  ADD("c01", block)  → `…-pNN-c01`   (letters other than b, then two digits; unique on its page)
//   a page   { num: 91, … }     → `…-lNN-p91`   (90–99)
//   a lesson { num: 91, … }     → `mNN-l91`     (90–99)
const OWN_ID = /^[ac-z]\d{2}$/;
/** The id suffixes of siblings: `key(x)` is an own id, or undefined for a numbered sibling. */
function numbering(list, prefix, own, where) {
  let n = 0;
  const ids = list.map(x => own(x) ?? prefix + pad(++n));
  if (new Set(ids).size !== ids.length) throw new Error("two siblings share an id in " + where);
  if (n > 89 && prefix !== "b") throw new Error("too many numbered siblings in " + where);
  return ids;
}
const numOf = prefix => x => {
  if (x.num === undefined) return undefined;
  if (!Number.isInteger(x.num) || x.num < 90 || x.num > 99) throw new Error("an added page or lesson is numbered 90–99: " + x.num);
  return prefix + x.num;
};
const ownOf = b => {
  if (b._own !== undefined && !OWN_ID.test(b._own)) throw new Error("an added block's own id is a letter (not b) and two digits: " + b._own);
  return b._own;
};

/**
 * DS2 — the enrichment of a unit is authored beside it (scripts/ds-course/extra/uNN.mjs), never inside the book's text. A unit's list:
 *   { lesson: { num: 9X, … } }                      a lesson, before the unit's last one («أسئلة وتمارين»)
 *   { lesson: { num: 9X, … }, first: true }         a lesson before the first
 *   { page: { num: 9X, … }, in: 4 }                 a page at the end of the unit's 4th published lesson (before «تدريبات الوحدة»)
 *   { blocks: [ADD("d01", …)], in: [4, 1], after: "b07" }   blocks after a published block (or `after: "start"` / "end") of lesson 4 page 1
 * Everything named here is a published number: it never changes, whatever is added.
 */
function withExtra(u) {
  const items = EXTRA[u.n];
  if (!items?.length) return u;
  const lessons = u.lessons.map(l => ({ ...l, pages: l.pages.map(p => ({ ...p, blocks: [...p.blocks] })) }));
  const published = lessons.map(l => ({ lesson: l, pages: [...l.pages] }));
  const pageAt = ([l, p]) => { const page = published[l - 1]?.pages[p - 1]; if (!page) throw new Error("unit " + u.n + ": no published page " + l + "/" + p); return page; };
  for (const x of items) {
    if (x.lesson) lessons.splice(x.first ? 0 : lessons.length - 1, 0, x.lesson);
    else if (x.page) {
      const l = published[x.in - 1]?.lesson;
      if (!l) throw new Error("unit " + u.n + ": no published lesson " + x.in);
      l.pages.splice(l === published.at(-1).lesson ? l.pages.length - 1 : l.pages.length, 0, x.page);
    } else {
      const { blocks } = pageAt(x.in);
      let at = x.after === "start" ? 0 : x.after === "end" ? blocks.length : -1;
      if (at < 0) {
        let n = 0;
        at = blocks.findIndex(b => (b._own ?? "b" + pad(++n)) === x.after) + 1;
        if (!at) throw new Error("unit " + u.n + ": no block " + x.after + " on page " + x.in.join("/"));
      }
      if (!x.blocks.every(b => b._own)) throw new Error("unit " + u.n + ": added blocks take ADD(\"d01\", …)");
      blocks.splice(at, 0, ...x.blocks);
    }
  }
  return { ...u, lessons };
}

/**
 * DS6 — where the right option of a multiple-choice question stands. The authors wrote it second more than half the time; here each
 * question's options are turned so that the right one stands at the place its id picks. An option keeps its OWN id, so the answer key and
 * anything saved stay as they were. Left as written: numbers in order, options that speak of others («كل ما سبق»), and a question
 * whose explanation names an option by its place.
 */
const PLACED = /كل ما سبق|ما ذُكر|لا شيء مما|كلتا|كلاهما|الخيار|الإجابة (?:الأولى|الثانية|الثالثة|الرابعة)/;
const NUMERIC = /^[\s\u2066-\u2069\d.,\-−]+$/;
export function placeAnswer(b) {
  const q = b.question;
  if (b.type !== "practice" || q?.kind !== "multipleChoice") return b;
  const right = q.options.findIndex(o => o.correct);
  if (right < 0 || q.options.filter(o => o.correct).length !== 1 || q.options.every(o => NUMERIC.test(o.text))) return b;
  if (PLACED.test([q.prompt, ...q.options.map(o => o.text), JSON.stringify(q.feedback ?? "")].join("\n"))) return b;
  const to = createHash("sha256").update(b.id).digest()[0] % q.options.length;
  const options = [...q.options], [one] = options.splice(right, 1);
  options.splice(to, 0, one);
  return { ...b, question: { ...q, options } };
}

/** The whole course: modules with numbered ids, plus the raw blocks (authoring fields kept) for the proof test. */
export function buildCourse(authored = UNITS) {
  const units = authored.map(withExtra);
  const modules = [], raw = [];
  units.forEach((u, ui) => {
    const mid = "m" + pad(u.n);
    // a unit's title is listed by the server registry and the library: plain words only (code such as Stack<T> would be reordered)
    for (const t of [u.title, u.short, u.description]) if (/[`<>]/.test(t ?? "")) throw new Error("unit " + u.n + ": no code in a unit's title / description: " + t);
    const lids = numbering(u.lessons, "l", numOf("l"), mid);
    const lessons = u.lessons.map((l, li) => {
      const lid = mid + "-" + lids[li];
      const pids = numbering(l.pages, "p", numOf("p"), lid);
      return {
        id: COURSE.id + "-" + lid, title: iso(l.title), order: li + 1,
        pages: l.pages.map((p, pi) => {
          const pid = lid + "-" + pids[pi];
          // DS6: the check program of a written exercise (`_own: "k"`) is numbered apart, so no other id of the page moves
          let k = 0;
          const list = p.blocks.map(b => (b._own === "k" ? { ...b, _own: "k" + pad(++k) } : b));
          const bids = numbering(list, "b", ownOf, pid);
          const blocks = list.map((b, bi) => {
            const id = pid + "-" + bids[bi];
            const placed = placeAnswer({ id, ...b });
            raw.push({ unit: u.n, pageId: COURSE.id + "-" + pid, enrichmentPage: !p.src, block: placed });
            return clean(placed);
          });
          return {
            id: COURSE.id + "-" + pid, title: iso(p.title), order: pi + 1, source: sourceOf(p.src, u.src),
            ...(p.layout ? { layout: p.layout } : {}), ...(p.objective ? { learningObjective: iso(p.objective) } : {}),
            ...(p.keywords ? { keywords: p.keywords } : {}), ...(p.note ? { conversionNote: p.note } : {}), blocks,
          };
        }),
      };
    });
    modules.push({ id: COURSE.id + "-" + mid, title: u.title, ...(u.short ? { shortTitle: u.short } : {}), ...(u.description ? { description: u.description } : {}), order: ui + 1, lessons });
  });
  return { modules, raw };
}

const HEADER = (what) => `// Learning Materials — «${COURSE.title}» (course ${COURSE.id}), ${what}.
//
// GENERATED by scripts/build-ds-course.mjs from scripts/ds-course/ (do not edit by hand: change the unit and re-run it).
// Source: the book «مقدّمة في مباني المعلومات بلغة C#»; a page's source names the chapter and the book pages it comes from. What the
// book says is origin "book"; everything added (the traces, the lab, the drawings, exercises, «نحلّ معًا», clarifications) is origin
// "teacher-enrichment".
`;

/** The files the course consists of: path → text. */
export function render() {
  const { modules } = buildCourse();
  const files = {};
  const dir = `src/learning/content/${COURSE.id}`;
  modules.forEach((m, i) => {
    const name = "m" + pad(UNITS[i].n);
    files[`${dir}/modules/${name}.ts`] = HEADER(`unit ${UNITS[i].n} «${m.title}»`)
      + `\nimport type { ContentModule } from "../../types";\n\nconst ${name}: ContentModule = ${sourceJson(m, 1)};\n\nexport default ${name};\n`;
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
    const text = readFileSync(join(ROOT, rel), "utf8");
    const re = new RegExp("(\\n" + indent + "// BEGIN " + COURSE.id + "(?![A-Za-z0-9])[^\\n]*\\n)[\\s\\S]*?(" + indent + "// END " + COURSE.id + "(?![A-Za-z0-9]))");
    if (!re.test(text)) throw new Error("no BEGIN/END " + COURSE.id + " markers in " + rel);
    files[rel] = text.replace(re, (_, a, b) => a + body.map(l => indent + l + "\n").join("") + b);
  };
  region("src/learning/content/registry.ts", "  ", [`"${COURSE.id}": [`, ...ids.map(id => `  "${id}",`), "],"]);
  region("src/learning/content/bundledModules.ts", "  ", [`"${COURSE.id}": {`, ...ids.map(id => `  "${id}": () => import("./${COURSE.id}/modules/${id.slice(COURSE.id.length + 1)}"),`), "},"]);
  region("api/src/lib/learning-materials-registry.js", "  ", ["{", `  courseId: "${COURSE.id}",`, `  title: "${COURSE.title}",`, `  subject: "${COURSE.subject}",`, "  modules: [",
    ...modules.map((m, i) => `    { moduleId: "${m.id}", title: "${m.title}", order: ${m.order} }${i < modules.length - 1 ? "," : ""}`), "  ]", "},"]);
  region("src/learning/catalog.ts", "      ", COURSE.batches.map(b => `{ id: "${b.id}", label: "${b.label}" },`));
  files[`${dir}/manifest.ts`] = HEADER("content MANIFEST")
    + `//\n// ID policy: \`${COURSE.id}\` · \`${COURSE.id}-mNN\` · \`${COURSE.id}-mNN-lNN\` · \`${COURSE.id}-mNN-lNN-pNN\` — stable, never regenerated at runtime.\n`
    + `\nimport { LEARNING_CONTENT_SCHEMA_VERSION, type LearningCourseManifest } from "../types";\n\nconst manifest: LearningCourseManifest = `
    + sourceJson(manifest, 2).replace('"__SCHEMA__"', "LEARNING_CONTENT_SCHEMA_VERSION") + `;\n\nexport default manifest;\n`;
  return files;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = render();
  const check = process.argv.includes("--check");
  let stale = 0;
  for (const [rel, text] of Object.entries(files)) {
    const abs = join(ROOT, rel);
    const now = existsSync(abs) ? readFileSync(abs, "utf8") : null;
    if (now === text) continue;
    stale++;
    if (check) { console.error("stale: " + rel); continue; }
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, text);
    console.log("wrote " + rel);
  }
  if (check && stale) process.exit(1);
  console.log(check ? "up to date" : `${Object.keys(files).length} files, ${stale} written`);
}
