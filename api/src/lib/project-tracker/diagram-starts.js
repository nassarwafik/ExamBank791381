// Phase DG19 — «نقطة البداية في محرّر المخططات» (docs/enterprise-diagram-editor-design.md §32; DG20 §33: up to three per question): the teacher picks, for an image
// question of a class's exam form, one of the editor's ready-made templates («نماذج جاهزة») as where the student starts drawing the
// diagram the question asks for. The student's editor opens that template; the picture is then attached to the question through the
// form's own image request (DG8 / F4), which this phase does not change.
//
// A template is named by its id («library.erd»): its project and its diagram kind. The templates themselves are public teaching
// material of the student's diagram editor (src/studentTools/diagramTemplates.ts), not protected content: the server stores only the
// id the teacher chose and checks it against this closed list (a drift test pins it to the editor's own list). Nothing here marks or
// grades: a start is a convenience, the answer stays the student's picture, reviewed by the teacher as before.
const PROJECTS = Object.freeze(["library", "store", "clinic", "school", "hotel"]);
const KINDS = Object.freeze(["useCase", "class", "erd", "dsd", "dfd", "sequence", "activity", "state", "orgChart", "flowchart", "floorPlan", "object", "deployment", "topology"]);
const TEMPLATE_IDS = Object.freeze(PROJECTS.flatMap(p => KINDS.map(k => p + "." + k)));
const KNOWN = new Set(TEMPLATE_IDS);
// DG20 — a question may ask for more than one diagram («أرفق صورة مخطط ERD وصورة مخطط DFD»): up to three templates, in the teacher's
// order. One template is stored as its id (the DG19 shape, kept as is); two or three as a list.
const MAX_PER_QUESTION = 3;

function fail(message, httpStatus, code) {
  const err = new Error(message);
  err.httpStatus = httpStatus;
  err.code = code;
  throw err;
}

const isPlainObject = v => !!v && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

/** The image questions of a (frozen, valid) form template, by id. */
function imageQuestionIds(template) {
  return new Set(template.sections.flatMap(s => s.questions.filter(q => q.kind === "image").map(q => q.questionId)));
}

/**
 * The teacher's choice, checked against the class's frozen form: a plain object { questionId: templateId } whose every key is an
 * image question of that form and every value a known template. Returns a fresh object with its keys sorted (the stored shape),
 * or throws 400 with an Arabic message. An empty object clears every start.
 */
function normalizeDiagramStarts(starts, template) {
  if (!isPlainObject(starts)) fail("طلب غير صحيح.", 400, "BAD_DIAGRAM_STARTS");
  const images = imageQuestionIds(template);
  const keys = Object.keys(starts);
  if (keys.length > images.size) fail("طلب غير صحيح.", 400, "BAD_DIAGRAM_STARTS");
  const out = {};
  for (const questionId of keys.sort()) {
    const value = starts[questionId];
    if (!images.has(questionId)) fail("ليس سؤال صورة في استمارة هذا الصف: " + questionId, 400, "NOT_IMAGE_QUESTION");
    // DG20: one id, or a list of one to three different ids
    const ids = Array.isArray(value) ? value : [value];
    if (!ids.length || ids.length > MAX_PER_QUESTION) fail("لكل سؤال من نموذج واحد إلى " + MAX_PER_QUESTION + " نماذج.", 400, "BAD_DIAGRAM_STARTS");
    for (const id of ids) if (typeof id !== "string" || !KNOWN.has(id)) fail("نموذج غير معروف في محرّر المخططات.", 400, "UNKNOWN_DIAGRAM_TEMPLATE");
    if (new Set(ids).size !== ids.length) fail("النموذج نفسه مكرّر في السؤال.", 400, "DUPLICATE_DIAGRAM_TEMPLATE");
    out[questionId] = ids.length === 1 ? ids[0] : ids.slice();
  }
  return out;
}

/** DG20 — a stored or chosen start as a list of template ids (one id, or a list). */
const startIds = value => (Array.isArray(value) ? value.slice() : typeof value === "string" ? [value] : []);

/**
 * What a stored class form says, as the teacher and the student are shown it: only the starts of image questions still in its form,
 * naming a known template. Anything else in storage (edited by hand, an id from a later list) is left out, never passed on.
 */
function diagramStartsOf(classForm, template) {
  const stored = classForm && classForm.diagramStarts;
  if (!isPlainObject(stored)) return {};
  const images = imageQuestionIds(template);
  const out = {};
  for (const questionId of Object.keys(stored).sort()) {
    if (!images.has(questionId)) continue;
    // DG20: a list keeps its known ids in order, without repeats and at most three; one left is stored as one id
    const ids = [...new Set(startIds(stored[questionId]).filter(id => typeof id === "string" && KNOWN.has(id)))].slice(0, MAX_PER_QUESTION);
    if (ids.length) out[questionId] = ids.length === 1 ? ids[0] : ids;
  }
  return out;
}

const sameStarts = (a, b) => JSON.stringify(a) === JSON.stringify(b);

module.exports = { PROJECTS, KINDS, TEMPLATE_IDS, MAX_PER_QUESTION, normalizeDiagramStarts, diagramStartsOf, sameStarts, startIds };
