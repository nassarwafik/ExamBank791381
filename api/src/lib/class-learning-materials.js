// SINGLE NORMALIZATION AUTHORITY for a classroom's learning materials (class assignment + module publication).
//
// Two distinct concepts live in ONE field so a class document stays small and self-describing:
//   * COURSE ASSIGNMENT  — the class uses book/course X          → an entry { courseId } exists
//   * MODULE PUBLICATION — which of X's modules students may see  → that entry's visibleModuleIds
//   * SOLUTIONS RELEASE  — (899371 enrichment P13, decision D1) the modules whose BOOK solutions and output tracers the teacher has
//     opened to this class → that entry's releasedModuleIds (only a course that has them: registry `courseHasSolutionRelease`);
//     stored only when non-empty, so a class that never released anything keeps its exact earlier shape
//
// Canonical storage shape (authorization/delivery METADATA only — never lesson bodies, pages, blocks or PDF text):
//   classroom.learningMaterials = [ { courseId: "791381", visibleModuleIds: ["791381-m01", "791381-m02"] },
//                                   { courseId: "899371", visibleModuleIds: ["899371-m01"], releasedModuleIds: ["899371-m01"] } ]
//
// DEFAULT-DENY: a missing / malformed field normalizes to [] (no course, nothing published). Nothing is ever
// assigned or published automatically — not by deploying new book content, not by registering a new module.
// Every consumer (class list, mutations, the student endpoint) goes through these helpers; nothing re-implements
// the normalization. `registry` is an injectable seam for tests (production callers pass nothing).
//
// This domain is INDEPENDENT of project membership (programCodes) and of exam assignments: the helpers here never
// read or write any other classroom field.

const defaultRegistry = require("./learning-materials-registry");
// Phase T11 — STUDENT TOOLS of the book: the tools the class's teacher chose for this course (entry.studentTools, a canonical version-1
// spec checked by validateBookStudentTools; an empty list = tools off). Stored only when the teacher chose; absent ⇒ the book's
// built-in set (src/studentTools/courseTools.ts). A stored value that is no longer valid is read as absent (the built-in set), never
// as a partial spec. The tools grade, store and send nothing, so this is a convenience, never a protection.
const { validateBookStudentTools } = require("./shared-finalization/studentTools/studentToolsSpec");
const bookTools = raw => { if (raw === undefined) return undefined; let r; try { r = validateBookStudentTools(raw); } catch { return undefined; } return r.ok ? r.value : undefined; };
// Visual lab V27 (docs/enterprise-csharp-book-trace-columns.md §2) — the trace-table columns the class's teacher kept with the book's C#
// examples (entry.traceColumns: { "<pageId>/<blockId>": TraceTableSpec[] }), read by the SAME strict reader as the page. Stored only when
// the teacher kept some; a stored value that is no longer valid reads as absent (no columns kept), never as a part. Display only: the
// visual run grades, stores and sends nothing, so this is a convenience, never a protection.
const { readBookTraceColumns, readExampleSpecs, okExampleKey } = require("./shared-finalization/studentTools/traceTableSpec");
const { csharpExampleModule } = require("./learning-content");
const traceColumns = raw => { if (raw === undefined) return undefined; try { return readBookTraceColumns(raw) || undefined; } catch { return undefined; } };

const FIELD = "learningMaterials";
const cleanId = value => String(value || "").trim();

/** The RAW stored entries (untrusted shape) — internal; consumers use the normalized getters. */
function rawEntries(classroom) {
  const raw = classroom && typeof classroom === "object" ? classroom[FIELD] : undefined;
  return Array.isArray(raw) ? raw : [];
}

/**
 * Normalized, canonical view: one entry per REGISTERED course (unknown courses are default-denied), duplicate
 * course entries merged (their published ids united — a teacher's publication is never silently lost by a
 * malformed document), visibleModuleIds trimmed / de-duplicated / filtered to the registry / in canonical order.
 * Entry order follows the registry's course order. Pure; never mutates the classroom.
 */
function getClassLearningMaterials(classroom, registry = defaultRegistry) {
  const merged = new Map();   // courseId -> Set(rawModuleIds)
  const released = new Map();   // courseId -> Set(rawModuleIds) — the solutions release (P13 D1)
  const tools = new Map();      // courseId -> canonical book tools (T11): the first valid stored value wins
  const columns = new Map();    // courseId -> the trace columns kept with its examples (V27): the first valid stored value wins
  for (const entry of rawEntries(classroom)) {
    if (!entry || typeof entry !== "object") continue;
    const courseId = cleanId(entry.courseId);
    if (!courseId || !registry.findLearningCourse(courseId)) continue;
    if (!merged.has(courseId)) { merged.set(courseId, new Set()); released.set(courseId, new Set()); }
    const ids = Array.isArray(entry.visibleModuleIds) ? entry.visibleModuleIds : [];
    for (const id of ids) { const clean = cleanId(id); if (clean) merged.get(courseId).add(clean); }
    const rel = Array.isArray(entry.releasedModuleIds) ? entry.releasedModuleIds : [];
    for (const id of rel) { const clean = cleanId(id); if (clean) released.get(courseId).add(clean); }
    if (!tools.has(courseId)) { const t = bookTools(entry.studentTools); if (t) tools.set(courseId, t); }
    if (!columns.has(courseId)) { const c = traceColumns(entry.traceColumns); if (c) columns.set(courseId, c); }
  }
  const out = [];
  for (const course of registry.listLearningCourses()) {
    if (!merged.has(course.courseId)) continue;
    // a release counts only for a course that has one; an unknown / stale id never surfaces
    const rel = releasesSolutions(registry, course.courseId) ? registry.canonicalizeLearningModuleIds(course.courseId, [...released.get(course.courseId)]) : [];
    out.push({ courseId: course.courseId, visibleModuleIds: registry.canonicalizeLearningModuleIds(course.courseId, [...merged.get(course.courseId)]), ...(rel.length ? { releasedModuleIds: rel } : {}), ...(tools.has(course.courseId) ? { studentTools: tools.get(course.courseId) } : {}),
      ...(columns.has(course.courseId) ? { traceColumns: columns.get(course.courseId) } : {}) });   // V27
  }
  return out;
}
const releasesSolutions = (registry, courseId) => typeof registry.courseHasSolutionRelease === "function" && registry.courseHasSolutionRelease(courseId);

/** The normalized entry for one course, or null when the class does not use that course. */
function getClassLearningCourse(classroom, courseId, registry = defaultRegistry) {
  const id = cleanId(courseId);
  return getClassLearningMaterials(classroom, registry).find(e => e.courseId === id) || null;
}

/** Whether the course is attached to the class (even with zero published modules). */
function classHasLearningCourse(classroom, courseId, registry = defaultRegistry) {
  return getClassLearningCourse(classroom, courseId, registry) !== null;
}

/** The module ids of a course that are CURRENTLY student-visible, canonical order ([] when not attached). */
function getVisibleLearningModuleIds(classroom, courseId, registry = defaultRegistry) {
  const entry = getClassLearningCourse(classroom, courseId, registry);
  return entry ? entry.visibleModuleIds.slice() : [];
}

/** Whether students of this class may see one specific module (attached course + published + registry-known). */
function classCanSeeLearningModule(classroom, courseId, moduleId, registry = defaultRegistry) {
  return getVisibleLearningModuleIds(classroom, courseId, registry).includes(cleanId(moduleId));
}

/** 899371 P13 (D1) — the module ids whose book solutions / output tracers the teacher released to this class ([] when none). */
function getReleasedLearningModuleIds(classroom, courseId, registry = defaultRegistry) {
  const entry = getClassLearningCourse(classroom, courseId, registry);
  return entry && entry.releasedModuleIds ? entry.releasedModuleIds.slice() : [];
}

/**
 * 899371 P13 (D1) — whether students of this class may open the BOOK solutions and output tracers of one module: the module is
 * published to them AND the teacher released its solutions. Default-deny: a course without release, an unattached course, a hidden
 * module or no release → false.
 */
function classSolutionsReleased(classroom, courseId, moduleId, registry = defaultRegistry) {
  const id = cleanId(moduleId);
  return classCanSeeLearningModule(classroom, courseId, id, registry) && getReleasedLearningModuleIds(classroom, courseId, registry).includes(id);
}

/**
 * Pure mutation: attach the course if needed and set its published modules (already VALIDATED + canonical ids —
 * callers validate through the registry first). Returns a NEW classroom object; every other field, including any
 * other course entry, is preserved untouched. The stored field is rewritten in canonical shape.
 */
function setClassLearningCourseModules(classroom, courseId, canonicalModuleIds, registry = defaultRegistry) {
  const id = cleanId(courseId);
  const all = getClassLearningMaterials(classroom, registry);
  const others = all.filter(e => e.courseId !== id);
  const prev = all.find(e => e.courseId === id) || {};
  const released = prev.releasedModuleIds;   // publication never drops a release (P13)
  const next = [...others, { courseId: id, visibleModuleIds: registry.canonicalizeLearningModuleIds(id, canonicalModuleIds), ...(released && released.length ? { releasedModuleIds: released } : {}), ...(prev.studentTools ? { studentTools: prev.studentTools } : {}), ...(prev.traceColumns ? { traceColumns: prev.traceColumns } : {}) }];   // …nor the book's tools (T11), nor its examples' columns (V27)
  // keep registry course order in storage too (deterministic documents)
  const rank = new Map(registry.listLearningCourses().map((c, i) => [c.courseId, i]));
  next.sort((a, b) => (rank.get(a.courseId) ?? 1e9) - (rank.get(b.courseId) ?? 1e9));
  return { ...classroom, [FIELD]: next };
}

/**
 * 899371 P13 (D1) — pure mutation: set EXACTLY which modules of an ATTACHED course have their book solutions released (already
 * VALIDATED + canonical ids; [] = nothing released). Returns a NEW classroom; the publication and every other field and course entry
 * are untouched. Throws when the course is not attached or has no solutions release (callers check first).
 */
function setClassLearningCourseReleases(classroom, courseId, canonicalModuleIds, registry = defaultRegistry) {
  const id = cleanId(courseId);
  if (!releasesSolutions(registry, id)) throw new Error("course " + id + " has no solutions release");
  const all = getClassLearningMaterials(classroom, registry);
  if (!all.some(e => e.courseId === id)) throw new Error("course " + id + " is not attached to the class");
  const rel = registry.canonicalizeLearningModuleIds(id, canonicalModuleIds);
  const next = all.map(e => {
    if (e.courseId !== id) return e;
    const { releasedModuleIds: _drop, ...rest } = e;
    return rel.length ? { ...rest, releasedModuleIds: rel } : rest;
  });
  return { ...classroom, [FIELD]: next };
}

/**
 * Phase T11 — pure mutation: set the book tools of an ATTACHED course (`spec` already checked by validateBookStudentTools, canonical), or
 * `null` to go back to the book's built-in set. Returns a NEW classroom; the publication, the release and every other field and course
 * entry are untouched. Throws when the course is not attached (callers check first).
 */
function setClassLearningCourseTools(classroom, courseId, spec, registry = defaultRegistry) {
  const id = cleanId(courseId);
  const all = getClassLearningMaterials(classroom, registry);
  if (!all.some(e => e.courseId === id)) throw new Error("course " + id + " is not attached to the class");
  const canonical = spec === null ? null : bookTools(spec);
  if (spec !== null && !canonical) throw new Error("invalid book tools");
  const next = all.map(e => {
    if (e.courseId !== id) return e;
    const { studentTools: _drop, ...rest } = e;
    return canonical ? { ...rest, studentTools: canonical } : rest;
  });
  return { ...classroom, [FIELD]: next };
}
/**
 * V27 — pure mutation: keep (`specs`, already read by readExampleSpecs) or drop (`null`) the trace columns of ONE example of an ATTACHED
 * course. Returns a NEW classroom; every other example, field and course entry is untouched; the last example dropped drops the field.
 * Throws when the course is not attached, the key or the specs are not valid, or the limit of examples would be passed (callers check).
 */
function setClassLearningTraceColumns(classroom, courseId, exampleKey, specs, registry = defaultRegistry) {
  const id = cleanId(courseId);
  const all = getClassLearningMaterials(classroom, registry);
  if (!all.some(e => e.courseId === id)) throw new Error("course " + id + " is not attached to the class");
  if (!okExampleKey(exampleKey)) throw new Error("invalid example");
  const canonical = specs === null ? null : readExampleSpecs(specs);
  if (specs !== null && !canonical) throw new Error("invalid trace columns");
  const next = all.map(e => {
    if (e.courseId !== id) return e;
    const { traceColumns: prev, ...rest } = e;
    const kept = { ...(prev || {}) };
    if (canonical) kept[exampleKey] = canonical; else delete kept[exampleKey];
    const read = Object.keys(kept).length ? readBookTraceColumns(kept) : null;
    if (Object.keys(kept).length && !read) throw new Error("too many examples");
    return read ? { ...rest, traceColumns: read } : rest;
  });
  return { ...classroom, [FIELD]: next };
}
/** V27 — the trace columns the class's teacher kept with a course's examples, or undefined (none). */
function getClassLearningTraceColumns(classroom, courseId, registry = defaultRegistry) {
  const e = getClassLearningMaterials(classroom, registry).find(x => x.courseId === cleanId(courseId));
  return e ? e.traceColumns : undefined;
}

/** The book tools the class's teacher chose for a course (canonical), or undefined (the built-in set). */
function getClassLearningCourseTools(classroom, courseId, registry = defaultRegistry) {
  const e = getClassLearningMaterials(classroom, registry).find(x => x.courseId === cleanId(courseId));
  return e ? e.studentTools : undefined;
}

/**
 * Pure mutation: detach a course from the class (its publication list goes with it). Idempotent — removing a
 * course that is not attached returns an equal document with `changed:false`. Stale/unknown stored entries for
 * that courseId are cleaned as well. Nothing else on the classroom is touched.
 */
function removeClassLearningCourse(classroom, courseId, registry = defaultRegistry) {
  const id = cleanId(courseId);
  const before = rawEntries(classroom);
  const hadAny = before.some(e => e && typeof e === "object" && cleanId(e.courseId) === id);
  const next = getClassLearningMaterials({ [FIELD]: before.filter(e => !(e && typeof e === "object" && cleanId(e.courseId) === id)) }, registry);
  return { classroom: { ...classroom, [FIELD]: next }, changed: hadAny };
}

/** V27 — the kept trace columns a student may receive: only those of examples in a PUBLISHED module (an unpublished module's page and
 *  block ids never reach a student), as { traceColumns } or nothing. */
function studentTraceColumns(entry, course, visible) {
  if (!entry.traceColumns) return {};
  const all = course.modules.map(m => m.moduleId);
  const shown = Object.entries(entry.traceColumns).filter(([key]) => { const m = csharpExampleModule(course.courseId, all, key); return m !== null && visible.has(m); });
  return shown.length ? { traceColumns: Object.fromEntries(shown) } : {};
}

/**
 * The SAFE student catalog for a class: only attached courses with at least one published module, each carrying
 * ONLY its published modules (id, title, order) in canonical order. Hidden modules, their titles, their count and
 * skeleton modules never appear. Pure registry filtering — no storage, no bodies.
 */
function buildStudentLearningMaterials(classroom, registry = defaultRegistry) {
  const out = [];
  for (const entry of getClassLearningMaterials(classroom, registry)) {
    if (!entry.visibleModuleIds.length) continue;
    const course = registry.findLearningCourse(entry.courseId);
    if (!course) continue;
    const visible = new Set(entry.visibleModuleIds);
    out.push({ courseId: course.courseId, title: course.title, modules: course.modules.filter(m => visible.has(m.moduleId)).map(m => ({ moduleId: m.moduleId, title: m.title, order: m.order })), ...(entry.studentTools ? { studentTools: entry.studentTools } : {}),   // T11
      ...studentTraceColumns(entry, course, visible) });   // V27
  }
  return out;
}

module.exports = {
  LEARNING_MATERIALS_FIELD: FIELD,
  getClassLearningMaterials, getClassLearningCourse, classHasLearningCourse, getVisibleLearningModuleIds, classCanSeeLearningModule,
  getReleasedLearningModuleIds, classSolutionsReleased, setClassLearningCourseReleases,
  setClassLearningCourseModules, removeClassLearningCourse, buildStudentLearningMaterials,
  setClassLearningCourseTools, getClassLearningCourseTools,
  setClassLearningTraceColumns, getClassLearningTraceColumns   // V27
};
