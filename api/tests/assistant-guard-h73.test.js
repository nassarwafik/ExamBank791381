import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import ts from "typescript";

// H7-3a — the static guard of the assistant modules (plan §4 row 2: «المسار لا يملك أي استدعاء لكتابة تسليم أو علامة»), extending the
// H7-2 approach (AST + runtime). Two independent readings of what each module loads: (1) STATIC, from the TypeScript syntax tree of each
// file (require in any quoting, module.require, import / export from, import(); a non-literal argument or createRequire is a finding);
// (2) RUNTIME, a fresh node process that intercepts Module._load. Then:
//   - each module's direct imports are an exact list, and what it can reach is an exact set (a new dependency must be reviewed here);
//   - nothing reached is a grading, submission, attempt, coding, audit-writing, notification or provider module;
//   - the ONLY storage writers named in api/src/lib/assistant/ are the explicitly allowed ones: the school-consent store's single
//     mutateJsonWithRetry (its own document), and the exam lock's always-refusing write function. The class switch is written by the
//     teacher's class route (manage-classrooms.js), never by an assistant module;
//   - no file of the web app reaches an assistant module (nothing of the assistant can enter an exam bundle), and only the two routes
//     that own a step (the teacher's switch, the owner's consent) import one; no route reaches the exam lock or the class gate yet (H7-3b).
// H7-3b — the student route (student-assistant.js) is the THIRD and only other route that imports assistant modules; it is the only
// importer of the exam lock, the class gate, the retrieval index and the provider module. Its new modules are pinned here too:
//   - ask-limits.js (buckets and the monthly cost ledger) and ask-usage.js (the counters) write their own documents only, each with
//     mutateJsonWithRetry; ask-prompt.js is pure;
//   - provider-call.js is the ONE assistant module that reaches a provider: exactly the platform's existing AI client
//     (quality-fix-ai-client.js) and that client's own package — compared with the client's own imports, not named here.

const ROOT = path.resolve(__dirname, "../..");
const LIB = path.join(ROOT, "api/src/lib");
const ASSISTANT = path.join(LIB, "assistant");
const rel = f => path.relative(LIB, f).split(path.sep).join("/");

function importsOf(file) {
  const sf = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const out = [];
  const literal = n => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : "<non-literal>");
  const visit = node => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const isRequire = (ts.isIdentifier(callee) && callee.text === "require") || (ts.isPropertyAccessExpression(callee) && callee.name.text === "require");
      if (isRequire || callee.kind === ts.SyntaxKind.ImportKeyword) out.push(literal(node.arguments[0]));
    }
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) out.push(literal(node.moduleSpecifier));
    if (ts.isIdentifier(node) && node.text === "createRequire") out.push("<createRequire>");
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}
const resolveSpec = (from, spec) => { const base = path.resolve(path.dirname(from), spec); return fs.existsSync(base + ".js") ? base + ".js" : base; };
function closure(entry) {
  const files = new Set(), externals = new Set(), queue = [entry];
  while (queue.length) {
    const f = queue.shift();
    if (files.has(f)) continue;
    files.add(f);
    for (const spec of importsOf(f)) { if (spec.startsWith(".")) queue.push(resolveSpec(f, spec)); else externals.add(spec); }
  }
  return { files: [...files].map(rel).sort(), externals: [...externals].sort() };
}
function runtimeGraph(entry) {
  const script = [
    "const M = require('module'); const path = require('path'); const entry = " + JSON.stringify(entry) + "; const direct = [];",
    "const load = M._load; M._load = function (request, parent) { if (parent && parent.filename === entry) direct.push(request); return load.apply(this, arguments); };",
    "require(entry);",
    "const lib = " + JSON.stringify(LIB + path.sep) + ";",
    "const files = Object.keys(require.cache).filter(f => f.startsWith(lib)).map(f => path.relative(" + JSON.stringify(LIB) + ", f).split(path.sep).join('/')).sort();",
    "process.stdout.write(JSON.stringify({ direct: direct.slice().sort(), files }));"
  ].join("\n");
  const r = spawnSync(process.execPath, ["-e", script], { cwd: ROOT, encoding: "utf8" });
  expect(r.status, r.stderr).toBe(0);
  return JSON.parse(r.stdout);
}

const SCHOOLS_CLOSURE = ["blob-names.js", "builder-auth.js", "builder-users.js", "identity/owner-store.js", "identity/qr-login.js", "identity/teacher-accounts.js", "identity/teacher-token.js", "platform-storage.js", "profile-image.js", "profile-photo-store.js", "schools.js", "teacher-tenancy.js"];
// the storage client, the hash module and the image library (profile photos, through the schools registry) — nothing else
const SCHOOLS_EXTERNALS = ["@azure/storage-blob", "crypto", "sharp"];
const CLASS_ACCESS_EXTERNALS = SCHOOLS_EXTERNALS;
const MODULES = {
  "class-setting.js": { direct: [], closure: ["assistant/class-setting.js"], externals: [] },
  "school-consent.js": { direct: ["../platform-storage", "../schools"], closure: ["assistant/school-consent.js", ...SCHOOLS_CLOSURE].sort(), externals: SCHOOLS_EXTERNALS },
  "class-access.js": {
    direct: ["../access/access-mode", "../access/resolver", "../class-lifecycle", "../identity/teacher-accounts", "../identity/teacher-token", "../platform-storage", "../teacher-tenancy", "./class-setting", "./school-consent"],
    externals: CLASS_ACCESS_EXTERNALS,
    closure: ["access/access-mode.js", "access/capabilities.js", "access/presets.js", "access/resolver.js", "access/revisions.js", "appearance-registry.js", "assistant/class-access.js", "assistant/class-setting.js", "assistant/school-consent.js", "class-lifecycle.js", "dashboard-widgets.js", "game-catalog.js", "identity/owner-presence.js", "learning-materials-registry.js", "teacher-session.js", ...SCHOOLS_CLOSURE].sort()
  }
};
const STORAGE_CLOSURE = ["blob-names.js", "platform-storage.js"];
Object.assign(MODULES, {
  "ask-limits.js": { direct: ["../platform-storage", "crypto"], closure: ["assistant/ask-limits.js", ...STORAGE_CLOSURE], externals: ["@azure/storage-blob", "crypto"] },
  "ask-usage.js": { direct: ["../platform-storage"], closure: ["assistant/ask-usage.js", ...STORAGE_CLOSURE], externals: ["@azure/storage-blob"] },
  "ask-prompt.js": { direct: ["./similarity-text"], closure: ["assistant/ask-prompt.js", "assistant/similarity-text.js"], externals: [] },   // H7-3b-2b: the instruction-echo check uses the pure normalization
  // the one provider module: the existing client, and that client's own package (taken from the client's imports below)
  "provider-call.js": { direct: ["../quality-fix-ai-client"], closure: ["assistant/provider-call.js", "quality-fix-ai-client.js"], externals: null, providerModule: true }
});
// H7-3b-2: the similarity check. Its text side is pure; its read side reaches exactly what the exam lock reaches (it reads the student's
// classes with the lock's own rules) plus the text side. The one FORBIDDEN-looking file is the exam form TEMPLATE module the lock reads
// (project-tracker/exam-form.js: pure, never the service that writes), pinned by the H7-2 guard.
const EXAM_LOCK_CLOSURE = ["assignment-availability.js", "assignment-lifecycle.js", "assignment-type.js", "assistant/exam-lock.js", "blob-names.js", "class-assignment-index.js",
  "class-lifecycle.js", "late-policy.js", "platform-storage.js", "project-794589-template.js", "project-tracker/class-programs.js", "project-tracker/exam-form.js",
  "project-tracker/registry.js", "shared-finalization/assessmentActivityPolicy.js"];
// H7-3b-2 RF3: the similarity check reads ONLY the student's copy of each question, so it imports the student sanitizer itself
// (student-exam-sanitize.js, the projection the student's assignment route delivers). Its closure is pure — the type projections and
// validators it shares with the graders, no storage, no network, no package — and pinned here file by file, so a new dependency of the
// sanitizer is reviewed here too. Four of its files look FORBIDDEN by name and are explicitly allowed: the sanitizer itself, and the
// three pure rule modules its exam-structure validators register (automaton / machine design, machine trace): functions of a question
// and an answer, no storage (the guard below checks the sanitizer reaches neither platform-storage.js nor any package).
const SANITIZER_TOP = [
  "automaton-design-grading.js", "exam-structure.js", "learning-automaton-design.js", "learning-machine-design.js",
  "machine-design-grading.js", "machine-trace-grading.js", "question-type-graders.js", "secret-key-policy.js",
  "student-exam-sanitize.js"
];
const SANITIZER_SHARED = [
  "answerState.js", "assessmentActivityPolicy.js", "automatonDesignQuestion.js", "chartSelectionQuestion.js",
  "charts/chartData.js", "charts/chartSpec.js", "chemistry/electrons.js", "chemistry/elements.js", "chemistry/formula.js",
  "chemistry/lab/acidBase.js", "chemistry/lab/exact.js", "chemistry/lab/kinetics.js", "chemistry/lab/precision.js",
  "chemistry/lab/solutions.js", "chemistry/lab/titration.js", "chemistry/lab/units.js", "chemistry/molecules.js",
  "chemistry/reactionCatalog.js", "chemistry/reactions.js", "chemistryLabModel.js", "chemistryLabPlugin.js",
  "chemistryReactionsModel.js", "chemistryReactionsPlugin.js", "chemistryStructureModel.js", "chemistryStructurePlugin.js",
  "codeStimulus.js", "codingLanguages.js", "codingQuestion.js", "codingTemplate.js", "compositeModel.js", "compositeQuestion.js",
  "functionGraphSelectionQuestion.js", "functionGraphs/functionGraphSpec.js", "functionGraphs/graphExpression.js",
  "functionGraphs/graphSampling.js", "functionGraphs/graphTargets.js", "functionStudyModel.js", "functionStudyPlugin.js",
  "functionSurfaces/surfacePlotSpec.js", "functionSurfaces/surfaceSpec.js", "hotspotQuestion.js", "imageAsset.js",
  "inlineClozeQuestion.js", "interactive3d/sceneSpec.js", "labelDiagramQuestion.js", "learning/activities/automaton.js",
  "legacyTableSemantics.js", "machineDesignQuestion.js", "machineTraceQuestion.js", "meshModels/glbAsset.js",
  "meshModels/meshAssetCatalog.js", "meshModels/meshModelSpec.js", "meshPartSelectionQuestion.js", "net2CliCommon.js",
  "net2Common.js", "net2Host.js", "net2Model.js", "net2Network.js", "net2Plugin.js", "net2RouterCli.js", "net2SwitchCli.js",
  "networkCliEngine.js", "networkCliQuestion.js", "networkConnectivity.js", "networkTopologyModel.js",
  "networkTopologyPlugin.js", "openResponseQuestion.js", "parametricEngine.js", "parametricExpression.js",
  "parametricNumericQuestion.js", "physics/labCore.js", "physics/measurementTasks.js", "physics/motionCore.js",
  "physicsFreeFallModel.js", "physicsFreeFallPlugin.js", "physicsLabModel.js", "physicsLabPlugin.js", "physicsMotionModel.js",
  "physicsMotionPlugin.js", "presentation/presentationModel.js", "questionTypeAliases.js", "questionTypeCatalog.js",
  "questionTypeScoring.js", "richContent/proseGuard.js", "richContent/richContentModel.js", "richContent/richMath.js",
  "routerCliEngine.js", "rubricEngine.js", "scenarioSource.js", "scene3DSelectionQuestion.js", "smartsimState.js",
  "studentTools/studentToolsSpec.js", "trustedSimDescriptor.js", "trustedSimPlugins.js", "trustedSimQuestion.js",
  "trustedSimRegistry.js", "trustedSimRules.js", "trustedSimVocabulary.js", "visualGeometry.js"
].map(f => "shared-finalization/" + f);
const SANITIZER_CLOSURE = [...SANITIZER_TOP, ...SANITIZER_SHARED].sort();
const SANITIZER_ALLOWED = ["student-exam-sanitize.js", "automaton-design-grading.js", "machine-design-grading.js", "machine-trace-grading.js"];
Object.assign(MODULES, {
  "similarity-text.js": { direct: [], closure: ["assistant/similarity-text.js"], externals: [] },
  "assignment-similarity.js": {
    // H7-3b-2 RF2: + the student sanitizer's secret-key policy (pure, no imports), so no answer-key family is ever read
    // H7-3b-2 RF3: + the student sanitizer itself (its closure pinned above), so only what the student is shown is compared
    direct: ["../assignment-availability", "../assignment-lifecycle", "../class-assignment-index", "../late-policy", "../secret-key-policy", "../student-exam-sanitize", "./exam-lock", "./similarity-text"],
    closure: [...new Set([...EXAM_LOCK_CLOSURE, ...SANITIZER_CLOSURE, "assistant/assignment-similarity.js", "assistant/similarity-text.js"])].sort(),
    externals: ["@azure/storage-blob", "fs", "node:crypto", "path"],
    allowed: ["project-tracker/exam-form.js", ...SANITIZER_ALLOWED]
  }
});
const FORBIDDEN = /grading|submission|attempt|draft-answers|coding\/|import-ai|quality-fix-ai|ai-rate|ai-composer|ai-pseudonyms|provider|notification|event-push|exam-form|audit|results-release|student-exam/;
/** What the provider module alone may reach of FORBIDDEN: itself and the platform's existing AI client — nothing else. */
const PROVIDER_ALLOWED = ["assistant/provider-call.js", "quality-fix-ai-client.js"];

describe("H7-3a assistant guard — what each new module loads (static and runtime)", () => {
  for (const [name, expected] of Object.entries(MODULES)) {
    const entry = path.join(ASSISTANT, name);
    it(name + ": its direct imports are exactly the expected list, statically and at runtime", () => {
      expect(importsOf(entry).slice().sort()).toEqual(expected.direct);
      expect(runtimeGraph(entry).direct).toEqual(expected.direct);
    });
    it(name + ": everything it reaches is this exact set — no grading, submission, attempt, audit-writing, notification or provider module", () => {
      const { files, externals } = closure(entry);
      expect(files).toEqual(expected.closure);
      expect(runtimeGraph(entry).files).toEqual(expected.closure);
      for (const f of files) if (!(expected.providerModule && PROVIDER_ALLOWED.includes(f)) && !(expected.allowed || []).includes(f)) expect(f).not.toMatch(FORBIDDEN);
      // an exact allow-list: a new package (a network client, a provider's library) must be reviewed here. The provider module's one
      // package is the existing client's own (the same list as the client's imports), so no new provider or SDK can arrive through it.
      const allowed = expected.providerModule ? closure(path.join(LIB, "quality-fix-ai-client.js")).externals : expected.externals;
      expect(externals).toEqual(allowed);
      if (expected.providerModule) expect(allowed.length).toBe(1);
    });
  }
});

describe("H7-3b-2 RF3 assistant guard — the student sanitizer the similarity check reads through", () => {
  const entry = path.join(LIB, "student-exam-sanitize.js");
  it("reaches exactly SANITIZER_CLOSURE (static and runtime), no package and no storage module", () => {
    const { files, externals } = closure(entry);
    expect(files).toEqual(SANITIZER_CLOSURE);
    expect(runtimeGraph(entry).files).toEqual(SANITIZER_CLOSURE);
    expect(externals).toEqual([]);
    for (const f of files) expect(f).not.toMatch(/platform-storage|blob-names|storage|identity\/|access\//);
  });
  it("of what looks FORBIDDEN by name, only the four explicitly allowed files — each reaching no package and no storage either", () => {
    expect(SANITIZER_CLOSURE.filter(f => FORBIDDEN.test(f)).sort()).toEqual(SANITIZER_ALLOWED.slice().sort());
    for (const f of SANITIZER_ALLOWED) {
      const c = closure(path.join(LIB, f));
      expect(c.externals).toEqual([]);
      for (const g of c.files) expect(SANITIZER_CLOSURE).toContain(g);
    }
  });
});

describe("H7-3a assistant guard — the allowed writers, by name", () => {
  const WRITERS = /\b(uploadJson|uploadBinary|uploadJsonConditional|deleteBlob|deleteBlobConditional|mutateJsonWithRetry|recordAuditEvent\w*|recordOwnerAuditEvent\w*|recordOwnerChange\w*|getBlockBlobClient|deleteIfExists|createOnly)\b/g;
  const code = text => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\/\/[^\n"]*$/gm, "");
  const ALLOWED = {
    "school-consent.js": ["mutateJsonWithRetry", "mutateJsonWithRetry"],   // (deps.mutateJsonWithRetry || storage.mutateJsonWithRetry) on its own document
    "exam-lock.js": ["mutateJsonWithRetry"],                                // the key of the always-refusing write function given to the index reader
    "assignment-similarity.js": ["mutateJsonWithRetry"],                    // H7-3b-2: the same refusing write function, for the same reader
    // H7-3b: the buckets and the monthly ledger (reserve, settle), and the counters — each `deps.mutateJsonWithRetry || storage.…`
    "ask-limits.js": ["mutateJsonWithRetry", "mutateJsonWithRetry", "mutateJsonWithRetry", "mutateJsonWithRetry", "mutateJsonWithRetry", "mutateJsonWithRetry"],
    "ask-usage.js": ["mutateJsonWithRetry", "mutateJsonWithRetry"]
  };
  it("every file of api/src/lib/assistant names exactly its allowed writers, and nothing else", () => {
    const files = fs.readdirSync(ASSISTANT).filter(f => f.endsWith(".js")).sort();
    expect(files).toEqual(["ask-limits.js", "ask-prompt.js", "ask-usage.js", "assignment-similarity.js", "class-access.js", "class-setting.js", "exam-lock.js", "provider-call.js", "retrieval-index.js", "retrieval-text.js", "school-consent.js", "similarity-text.js"]);
    for (const f of files) expect({ f, writers: code(fs.readFileSync(path.join(ASSISTANT, f), "utf8")).match(WRITERS) || [] }).toEqual({ f, writers: ALLOWED[f] || [] });
  });
  it("the consent store writes only its own document, through the consent document name", () => {
    const src = code(fs.readFileSync(path.join(ASSISTANT, "school-consent.js"), "utf8"));
    expect(src).toMatch(/\(deps\.mutateJsonWithRetry \|\| storage\.mutateJsonWithRetry\)\(container, consentDocName\(schoolId\), \(\) => doc\)/);
    expect(src).toMatch(/const CONSENT_PREFIX = "platform\/assistant\/school-consent\/";/);
  });
  it("H7-3b — the limits and the counters write only their own documents: the hashed buckets, the month's ledger, the month's counters", () => {
    const limits = code(fs.readFileSync(path.join(ASSISTANT, "ask-limits.js"), "utf8"));
    expect(limits.match(/const mut = deps\.mutateJsonWithRetry \|\| storage\.mutateJsonWithRetry;/g)).toHaveLength(3);
    expect(limits).toMatch(/await mut\(container, bucketName\(scope, id\), current =>/);
    expect(limits).toMatch(/if \(!r\.allowed\) throw new BucketEmpty\(r\);/);   // H7-3b-2 (L2): a refused bucket writes nothing
    expect(limits.match(/await mut\(container, costDocName\(month\), current =>/g)).toHaveLength(2);
    expect(limits).toMatch(/const BUCKET_PREFIX = "platform\/throttle\/assistant-";/);
    expect(limits).toMatch(/const COST_PREFIX = "platform\/assistant\/cost\/";/);
    const usage = code(fs.readFileSync(path.join(ASSISTANT, "ask-usage.js"), "utf8"));
    expect(usage).toMatch(/await mut\(container, usageDocName\(month\), current =>/);
    expect(usage).toMatch(/const USAGE_PREFIX = "platform\/assistant\/usage\/";/);
  });
});

describe("H7-3a assistant guard — who reaches the assistant modules", () => {
  const code = text => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? (e.name === "node_modules" ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]));
  it("no file of the web app imports or names an assistant server module (nothing of it can enter an exam bundle)", () => {
    for (const f of walk(path.join(ROOT, "src")).filter(f => /\.(ts|tsx|js|mjs|cjs)$/.test(f))) expect(code(fs.readFileSync(f, "utf8")), f).not.toMatch(/lib\/assistant\/|decideClassAssistantAccess|classConsentGap|decideAssistantExamLock/);
  });
  it("exactly three routes import an assistant module — the teacher's class switch, the owner's consent and the student's question (H7-3b)", () => {
    const users = {};
    for (const f of walk(path.join(ROOT, "api/src/functions"))) {
      const specs = importsOf(f).filter(s => s.includes("/assistant/"));
      if (specs.length) users[path.basename(f)] = specs.sort();
    }
    expect(users).toEqual({
      "manage-classrooms.js": ["../lib/assistant/class-setting", "../lib/assistant/school-consent"],
      "owner-schools.js": ["../lib/assistant/school-consent"],
      "student-assistant.js": ["../lib/assistant/ask-limits", "../lib/assistant/ask-prompt", "../lib/assistant/ask-usage", "../lib/assistant/assignment-similarity", "../lib/assistant/class-access", "../lib/assistant/exam-lock", "../lib/assistant/provider-call", "../lib/assistant/retrieval-index"]
    });
  });
  it("H7-3b — the provider module is imported by the student route alone, and by no other module of the API", () => {
    const importers = [];
    for (const f of walk(path.join(ROOT, "api/src")).filter(f => f.endsWith(".js"))) if (importsOf(f).some(s => /(^|\/)provider-call$/.test(s))) importers.push(path.relative(ROOT, f).split(path.sep).join("/"));
    expect(importers).toEqual(["api/src/functions/student-assistant.js"]);
  });
});
