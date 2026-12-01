// Phase L.6a — the learning-book MODULE BODIES as the API serves them: api/src/data/learning-content/<courseId>/<moduleId>.json,
// generated from the authored content (scripts/build-learning-content.mjs, pinned by src/learning/content/contentData.sync.test.ts).
// Read-only data, loaded once per process and cached with a strong ETag of the exact bytes.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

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

const EXAMPLES = new Map();   // courseId -> Map("<pageId>/<blockId>" -> moduleId) of its C# code blocks
/**
 * Visual lab V27 — the module that holds a C# example of a course (`key` = "<pageId>/<blockId>", ids of the generated content), or null:
 * the course's module bodies (`moduleIds`, the registry's) are read once, and every `code` block in `csharp` on a page is indexed. A key
 * that is not such a block — another language, another course, an invented id — is null.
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
            if (node.type === "code" && node.language === "csharp" && typeof node.id === "string") index.set(pageId + "/" + node.id, m);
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

module.exports = { loadModuleBody, csharpExampleModule };
