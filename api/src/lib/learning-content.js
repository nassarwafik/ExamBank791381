// Phase L.6a — the learning-book MODULE BODIES as the API serves them: api/src/data/learning-content/<courseId>/<moduleId>.json,
// generated from the authored content (scripts/build-learning-content.mjs, pinned by src/learning/content/contentData.sync.test.ts).
// Read-only data, loaded once per process and cached with a strong ETag of the exact bytes.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const { readTraceConfig } = require("./shared-finalization/learning/activities/csharpTrace");
const { readDsTrace, readDsLab, readDsSolution } = require("./shared-finalization/learning/activities/ds");

const DATA_DIR = path.join(__dirname, "../data/learning-content");
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const CACHE = new Map();

/** { module, etag } for a module of a course, or null for an id the book does not have (never a path outside the data dir). */
function loadModuleBody(courseId, moduleId) {
  const c = String(courseId || "").trim(), m = String(moduleId || "").trim();
  if (!ID.test(c) || !ID.test(m)) return null;
  const key = c + "/" + m;
  if (CACHE.has(key)) return CACHE.get(key);
  let entry = null;
  try {
    const text = fs.readFileSync(path.join(DATA_DIR, c, m + ".json"), "utf8");
    const module = JSON.parse(text);
    if (module && typeof module === "object" && module.id === m && Array.isArray(module.lessons)) {
      entry = { module, etag: '"' + crypto.createHash("sha256").update(text).digest("base64url").slice(0, 22) + '"' };
    }
  } catch { entry = null; }
  CACHE.set(key, entry);
  return entry;
}

const EXAMPLES = new Map();   // courseId -> Map("<pageId>/<blockId>" -> moduleId) of the blocks «افتح في محرر C#» opens a program from
/**
 * Whether «افتح في محرر C#» opens a program from this block of a book's page — the blocks a class's teacher may keep trace-table columns
 * with (V27b):
 *   • a `code` block in `csharp` (V27);
 *   • CS-B4 (docs/enterprise-csharp-simulator-to-editor-csb.md §11) — a SIMULATOR that hands a program to the editor, decided by the very
 *     strict reader its activity reads its config with (the shared build of the page's own code), version 1 as the page's registry:
 *     «تتبّع البرنامج خطوة خطوة» (simulation / csharp-trace) whose trace is readable; «تتبّع البرنامج على مبنى المعطيات»
 *     (simulation / ds-trace) and a «الحل» window's trace (guided / ds-solution) that carry their whole `program`; a «مختبر المبنى»
 *     (simulation / ds-lab) that carries its starter `program`.
 * Anything else — another language, another activity, a config its reader refuses, a simulator without a program — is not one.
 */
function opensInEditor(node) {
  if (node.type === "code") return node.language === "csharp";
  if (node.version !== 1) return false;
  try {
    if (node.type === "simulation" && node.simulationType === "csharp-trace") return readTraceConfig(node.config) !== null;
    if (node.type === "simulation" && node.simulationType === "ds-trace") return !!readDsTrace(node.config)?.program;
    if (node.type === "simulation" && node.simulationType === "ds-lab") return !!readDsLab(node.config)?.program;
    if (node.type === "guided" && node.guidedType === "ds-solution") { const s = readDsSolution(node.config); return !!(s?.runs || s?.trace?.program); }   // DS4: or a whole program
  } catch { return false; }
  return false;
}
/**
 * Visual lab V27 — the module that holds a C# example of a course (`key` = "<pageId>/<blockId>", ids of the generated content), or null:
 * the course's module bodies (`moduleIds`, the registry's) are read once, and every block of a page that «افتح في محرر C#» opens a
 * program from (`opensInEditor`: a `code` block in `csharp`; CS-B4: a simulator that hands one) is indexed. A key that is not such a
 * block — another language, another course, an invented id, a drawing — is null.
 */
function csharpExampleModule(courseId, moduleIds, key) {
  const c = String(courseId || "").trim();
  if (!ID.test(c) || typeof key !== "string") return null;
  if (!EXAMPLES.has(c)) {
    const index = new Map();
    for (const m of moduleIds || []) {
      const body = loadModuleBody(c, m);
      if (!body) continue;
      for (const lesson of body.module.lessons) {
        for (const page of (lesson && Array.isArray(lesson.pages) ? lesson.pages : [])) {
          const pageId = page && typeof page.id === "string" ? page.id : null;
          if (!pageId) continue;
          const walk = node => {
            if (Array.isArray(node)) { node.forEach(walk); return; }
            if (!node || typeof node !== "object") return;
            if (typeof node.id === "string" && opensInEditor(node)) index.set(pageId + "/" + node.id, m);
            for (const v of Object.values(node)) if (v && typeof v === "object") walk(v);
          };
          walk(page.blocks);
        }
      }
    }
    EXAMPLES.set(c, index);
  }
  return EXAMPLES.get(c).get(key) ?? null;
}

module.exports = { loadModuleBody, csharpExampleModule, opensInEditor };
