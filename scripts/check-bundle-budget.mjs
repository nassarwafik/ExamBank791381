#!/usr/bin/env node
// Phase 8E-2 — production bundle guard. Run AFTER `vite build` (npm run check:bundle) against the real dist output.
//
// It reconstructs the INITIAL JavaScript graph exactly as the browser will load it — the entry <script> of
// dist/index.html plus every chunk it reaches through STATIC `import` statements, transitively (dynamic `import()`
// edges are lazy and excluded) — and fails the build when:
//   1. the gzip size of that initial graph exceeds the agreed budget (INITIAL_JS_GZIP_BUDGET_KB);
//   2. the Teacher Dashboard is not emitted as its own lazy chunk (TeacherDashboard-*.js outside the initial graph);
//   3. any initial file carries the Dashboard or the Chart.js payload (content signatures, not filenames);
//   4. (Phase 8E-4) the Teacher Platform is not emitted as its own lazy chunk (TeacherPlatform-*.js outside the
//      initial graph), or any initial file carries the Platform payload;
//   5. (Phase 8E-5) the Student Portal is not emitted as its own lazy chunk (StudentPortal-*.js outside the initial
//      graph), or any initial file carries the Portal payload;
//   6. (Phase 8E-6) the Learning Reader's first chunk graph (LearningReaderWithTraining-*.js + its static imports) or
//      the initial graph carries any registered SVG visual implementation, the visuals are not emitted behind lazy
//      edges of the Reader in several small trusted group chunks, or fewer than the registered 122 implementations
//      are shipped (signature: the `preserveAspectRatio:` prop every registered visual sets on its root <svg>);
//  10. (Phase 18C) the network CLI simulator terminal / renderer / authoring editor reaches the initial graph (content signatures);
//  11. (Phase 19A) the inline cloze renderer / token editor / review or the AI authoring dialog reaches the initial graph (signatures);
//  12. (Phase 19B) the parametric engine, the parametric renderer / editor or the parametric review reaches the initial graph (signatures);
//  14. (Phase 20A+20B) the trusted SmartSim renderer / editor / review, the network topology workspace / editor / review or the
//      connectivity engine reaches the initial graph (signatures);
//  13. (Phase 19D) the visual canvas (hotspot / labelDiagram renderers), the region editor / visual editors or the visual review reaches
//      the initial graph (signatures);
//   8. (Phase 17A) the coding editor / coding panels reach the initial graph (content signatures of CodingEditor and the
//      coding renderer / authoring editor: they must ship only behind the registries' lazy edges);
//   9. (Phase 17F-C1) the Monaco engine of the professional code editor is missing, reaches the initial graph, is STATICALLY
//      reachable from the coding question chunks (it must stay behind the editor's own dynamic edge so a coding question paints
//      before the engine downloads), its editor worker is not a separate lazy file, any chunk carries completion / suggestion
//      machinery (the exam invariant: the editor must never help solve the question), or any chunk references a CDN;
//  15. (Phase 20F) the AI Full Exam Composer (dialog, staged pipeline, capability catalog, diff view) reaches the initial graph, or any of
//      its signatures is missing from every chunk (signatures);
//  16. (Phase 21A.1) the data-chart platform (chart figure / selection list / data table, chart editor, key picker, chartSelection
//      authority) or the ECharts runtime reaches the initial graph or the Student Portal's static closure, the ECharts runtime is
//      statically reachable from the DataChart chunk (it must load through DataChart's own import() edges), the lazy runtime exceeds
//      its gzip budgets (signatures + measured chunk sizes), or the common engine lacks the label layout that hides overlapping value
//      labels (Review Fix 4: ECharts' core installs it only as an import side effect, which the production build drops);
//  17. (Phase 21D-D.1) the chemistry simulation UI (workspace / 3D molecule / periodic table / editor / review) reaches the initial graph or the
//      Student Portal's static closure, or the trusted chemistry core reaches the initial graph (signatures, each required to exist);
//      (Phase 21D-D.2) the same for the reactions simulation (equation / conservation table / particle picture / editor / review) and the
//      reaction engine; and the trusted chemistry core is emitted anywhere but the lazy `trustedSimPlugins` chunk (a separate chunk is
//      listed in the entry's preload map — the initial graph grows — and fetched as an extra request with every SmartSim);
//      (Phase 21D-D.3) the same for the virtual laboratory (benches / editor / review) and its lab models (solutions, pH, titration, rate);
//  18. (Phase L.7) the learning CONTENT chunks exceed their gzip budgets (LEARNING_BUDGETS_KB): the Reader's first-load graph, the
//      course manifest chunk(s) (the table of contents: course page ids), each learning visual group chunk and all visuals together;
//  19. (React 19.3) the Structured Exam Builder's conversion / preset helpers (examBuilderState) reach the initial graph (signatures,
//      each required to exist): they load with the builder; the shell keeps only examIds / structuredExamReconcile.
//  20. (P2, initial bundle headroom) the teacher's app shell is not emitted as its own lazy chunk (TeacherAppShell-*.js outside the
//      initial graph) or any initial file carries its class names; or an initial file carries the Question Type Catalog (more than half
//      of its production labels, read from src/questionTypeCatalog.ts) — see startupHeadroomFailures.
//  21. (H2-1) the flat exam editor's tools (src/flatExam/tools.ts) reach the initial graph or anything the Student Portal can load, or are
//      not one chunk behind a dynamic edge — see flatExamToolsFailures.
//   7. (Phase 11C) the student rank / stage artwork breaks its image-weight guard (scripts/check-student-visual-assets.mjs):
//      a missing / oversized / stale sized derivative, a source import of an owner master, or a master shipped in dist.
// No hashed filename is hard-coded: chunks are recognised by their un-hashed stem and by content signatures that
// are stable across minification (Chart.js registry ids, dashboard-only / platform-only class names and copy).
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { checkStudentVisualAssets } from "./check-student-visual-assets.mjs";

// Phase 8E-2 measured 193.5 KB (budget 205); Phase 8E-4 measured 159.2 KB (budget 175); Phase 8E-5 measured 111.5 KB →
// budget tightened to 125 (≈ +13 KB regression tolerance).
export const INITIAL_JS_GZIP_BUDGET_KB = 125;
const CHART_SIGNATURES = ["radialLinear", "doughnut", "getDatasetMeta", "skipNull"]; // Chart.js registry / option ids
const DASHBOARD_SIGNATURES = ["analytics-chart-canvas", "analytics-insight"];      // TeacherDashboard-only class names
// TeacherPlatform-only: its students-workspace layout class names (used nowhere else in src/) and the Phase 8E-2
// Dashboard fallback copy that lives in TeacherPlatform.tsx. Two of three are required (no single-string false positive).
const PLATFORM_SIGNATURES = ["eb-students-workspace", "eb-students-layout", "جارٍ تحميل لوحة المتابعة"];
// StudentPortal-only: its task-list / notice / assignment-list class names and the task-filter group label (each
// occurs in no other source file and, in the real build, in no other chunk). Two of four are required.
const PORTAL_SIGNATURES = ["eb-sp-tasks", "eb-sp-notice", "student-assignment-list", "تصفية المهام"];
// Tadris+ P1-A2 — the platform owner's screens (setup / sign-in / home) and the QR encoder: class names and the encoder's error text
// used nowhere else. ANY one in an initial file fails; every one must exist in some chunk (no stale list).
// Tadris+ SK2 — «عزل المدارس» (its own lazy chunk inside the owner area): its class name joins the list.
const OWNER_SIGNATURES = ["eb-owner-recovery-list", "eb-owner-stepup", "eb-owner-qr-ink", "Text is too long for a QR code.", "eb-owner-school-isolation"];
// Tadris+ P2-A2b — the teacher invitation / reset page: its endpoint path and copy, used nowhere else. ANY one in an initial file
// fails; every one must exist in some chunk.
const INVITE_SIGNATURES = ["/api/teacher-invitation/", "رابط الدعوة غير مكتمل"];
// Tadris+ P4-D — the owner → own-teacher-workspace handoff page: its endpoint and copy, used nowhere else. ANY one in an initial file
// fails; every one must exist in some chunk.
const HANDOFF_SIGNATURES = ["/api/owner-handoff/redeem", "جارٍ فتح مساحة المعلم الخاصة بك"];
// Phase 17A — CodingEditor / coding renderer / authoring editor class names (used nowhere else). ANY one in an initial file fails.
// Phase 18B — the enterprise coding workspace (toolbar / focus mode) carries its own signature: the workspace UI ships with the
// coding chunks only.
const CODING_SIGNATURES = ["cx-code-input", "cx-code-gutter", "coding-run-unavailable", "qt-editor-coding", "cx-ws-toolbar"];
// Phase 18C — network CLI terminal / renderer / authoring editor class names (used nowhere else). ANY one in an initial file fails.
const NETCLI_SIGNATURES = ["ncli-terminal", "ncli-inputrow", "qt-editor-networkCli", "ncli-tryout"];
// Phase 19A — inline cloze renderer / token editor / review / AI authoring dialog class names (used nowhere else). ANY one in an initial file fails.
const CLOZE_SIGNATURES = ["cloze-passage", "qt-editor-inlineCloze", "cloze-review-list", "ai-author-dialog"];
// Phase 19B — parametric numeric renderer / editor / review class names and the generator's seed namespace (used nowhere else). ANY
// one in an initial file fails: the engine, the editor and the per-attempt renderer stay out of the initial graph.
// Phase 19C adds the teacher-only sample inspector and the review constraint list.
const PARAMETRIC_SIGNATURES = ["param-response", "qt-editor-parametricNumeric", "param-review-audit", "smartassess.parametric", "param-inspector", "param-review-constraints"];
// Phase 19D — visual canvas / region editor / visual editors / visual review class names (used nowhere else). ANY one in an initial file fails.
const VISUAL_SIGNATURES = ["vq-canvas", "vq-region-editor", "qt-editor-hotspot", "qt-editor-labelDiagram", "vq-review"];
// Phase 19E — the open-response editor / rubric editor / rubric grading panel / student view class names and the rubric engine's award
// code (used nowhere else). ANY one in an initial file fails: the whole open-response + rubric payload must stay lazy.
// Phase 20A+20B — the trusted SmartSim renderer / editor / review and the networkTopology@1 workspace / editor / review class names and the
// connectivity engine's reason code (used nowhere else). ANY one in an initial file fails: the plugin UI and its engines stay lazy.
// Phase 20A.2 adds the two pilots' workspaces / editors / reviews (physicsFreeFall@1, functionStudy2d@1): each stays in its own lazy chunk.
const SMARTSIM_SIGNATURES = ["nettopo-workspace", "nettopo-editor", "qt-editor-smartSim", "smartsim-review", "GATEWAY_NOT_IN_LOCAL_SUBNET",
  "freefall-workspace", "freefall-editor", "freefall-review", "fnstudy-workspace", "fnstudy-editor", "fnstudy-review",
  // Phase 20C — the networkTopology@2 surfaces (curriculum network simulator) stay lazy too.
  "net2-workspace", "net2-editor", "net2-desktop", "net2-ap-config", "net2-review",
  // … and so do its engines (Review Fix 1: an engine signature, not only UI ones).
  "NET2_WIFI_ACTIONS_TOO_MANY", "NET2_SECURE_PORTS_TOO_MANY"];
// Phase 20D — the composite@1 student renderer / enterprise editor / teacher review tree class names and the STRICT composite authority's
// refusal code (the strict validator, its source / SmartSim dependencies and every child surface it reaches stay lazy; only the light ids /
// marks module may sit in the initial graph). ANY one in an initial file fails; none in any chunk means the list is stale.
const COMPOSITE_SIGNATURES = ["cmp-response", "cmp-editor", "cmp-review", "COMPOSITE_CHILD_TYPE_REFUSED"];
// Phase 20D.1 — the enterprise presentation / rich-content engine: the Presentation Studio and the block editor class names, the strict
// rich-content authority's raw-HTML refusal code, the Markdown converter's HTML-refusal code, the MathML renderer's element name and the
// presentation contrast code. The initial graph may carry ONLY the tiny presentation context (StudentQuestionCard reads it); ANY one of
// these in an initial file fails; EACH must exist in some chunk (a missing one means the list is stale).
// Phase 21A — Scientific Math v2 adds the grid renderer's aligned-table class, the builder snippet palette class and a v2-only parser
// symbol name: the same rule (never initial, each present in some chunk).
const PRESENTATION_SIGNATURES = ["xp-studio", "rc-editor", "RICH_CONTENT_RAW_HTML", "MARKDOWN_HTML_REFUSED", "mfrac", "PRESENTATION_CONTRAST",
  "xp-math-aligned", "rc-math-palette", "rightleftharpoons"];
// Phase 20E — the dynamic SmartSim runtime: the presentation clock's version marker, the trusted plot class, the network flow overlay class
// and the function-probe class. They live ONLY in the lazy plugin workspace chunks: ANY one in an initial file fails; EACH must exist in
// some chunk (a missing one means the list is stale).
const DYNAMIC_SIGNATURES = ["SIMULATION_CLOCK_V1", "xp-dyn-plot", "dyn-flow", "fnstudy-probe"];
// Phase 20F — the AI Full Exam Composer: the dialog class name, the capability catalog version marker and the diff list class name. They
// live ONLY in the lazy composer chunk(s): ANY one in an initial file fails; EACH must exist in some chunk (a missing one means the list is stale).
// (Phase 21A: the catalog marker became AI_COMPOSER_CATALOG_V2 — Scientific Math v2; Phase 21A.1: AI_COMPOSER_CATALOG_V3 — data charts.)
// Phase 21A.2 advances ONLY the additive function-graph catalog marker to V4; the UI stays lazy.
// Phase 21J advanced the marker to V5 (the chemistry simulators), 21K to V6 (the virtual lab), 21L to V7 (advanced physics), 21N to V8 (structured kinds), 21O to V9 (four more structured kinds), 21P to V10 (chart questions), 21R to V11 (CLI fill); the UI stays lazy.
const COMPOSER_SIGNATURES = ["ai-composer-dialog", "AI_COMPOSER_CATALOG_V11", "ai-composer-diff"];
// React 19.3 — examBuilderState's section presets (ids / titles survive minification); moving it out made room for React 19.3.
const BUILDER_STATE_SIGNATURES = ["core-2026", "أنظمة حوسبة — أساس"];
// Phase 21A.1 — the data-chart platform: ExamBank's chart surface (the selection list and data table class names of the lazy DataChart,
// the teacher's chart editor and key picker, the chartSelection authority's refusal code) and the ECharts runtime (the markers of our two
// engine modules and ECharts' own DOM instance attribute). ANY one in an initial file — or in the Student Portal's static closure (a student whose exam has no
// chart never downloads chart code) — fails; EACH must exist in some chunk (a missing one means the list is stale).
const DATA_CHART_SIGNATURES = ["xp-chart-table", "xp-chart-select", "data-xp-chart-editor", "chart-key-picker", "CHART_SELECTION_CHART_MISMATCH", "xp-chart-engine-v1", "xp-chart-advanced-v1", "_echarts_instance_"];
// The ECharts runtime chunks (any of these): never statically reachable from the DataChart chunk (the figure, its accessible list and
// data table paint first; the engine arrives through DataChart's import() edges), and budgeted in gzip — the common kinds (ECharts core
// shared chunk + the common engine module) and the advanced kinds module (radar / box plot / heat map). Measured in 21A.1: 182.1 KB
// (131.7 + 50.4) and 17.8 KB.
const ECHARTS_SIGNATURES = ["_echarts_instance_", "xp-chart-engine-v1", "xp-chart-advanced-v1"];
// Phase 21A.2: the owned graph SVG, authoring editor and teacher review stay behind lazy edges.
// These CSS/UI class tokens are deliberately distinct from the shared graph validation authority,
// which can legitimately load on the student path without loading any graph UI.
const FUNCTION_GRAPH_UI_SIGNATURES = ["fg-stage", "ge-field-expr", "fg-review"];
// Phase 21B: the 3D SVG viewer, persisted-surface editor and teacher laboratory are UI/runtime payloads.
// The strict SurfaceSpec validator may be pulled in transitively by RichContent validation, but these UI signatures must stay lazy.
// Phase 21D-A.4: the multi-surface plot viewer (SurfacePlotSpecV2) and its editor are covered by the same lazy rule.
const SURFACE_3D_UI_SIGNATURES = ["ex3d-scene", "ex3d-editor", "ex3d-lab", "sp3d-scene", "sp3d-editor"];
// Phase 21C — general interactive 3D runtime/editor/semantic-selection UI must remain lazy; the small data validators may be shared.
const INTERACTIVE_3D_UI_SIGNATURES = ["i3d-scene", "i3d-editor", "qt-editor-scene3DSelection"];
// Phase 21D-B — the WebGL mesh renderer / viewer (shader sources, viewer class names) and the B.2 authoring editor must never reach the
// initial graph or the Student Portal's static closure. Phase 21D-B.3 wires them into the product (the meshPartSelection@1 student
// renderer, teacher review and question editor), so — like the interactive 3D guard — every signature must now be FOUND in a lazy chunk:
// a renamed class name or test id fails the build instead of silently emptying this guard.
const MESH_3D_UI_SIGNATURES = ["mm3d-scene", "mm3d-parts", "uOcclusionStrength", "mm3d-part-rows", "mesh-model-editor", "qt-editor-meshPartSelection", "mesh-selection-response", "mesh-review"];
// Phase 21D-D.1 — chemistryStructure@1: the student workspace (atom builder, 3D molecule scene, periodic table), the teacher editor and the
// review (class names / test ids used nowhere else) never reach the initial graph or the Student Portal's static closure; the trusted
// chemistry core (its config and formula refusal codes) never reaches the initial graph. EVERY signature must be found in some chunk (a
// renamed class or code fails the build instead of silently emptying the guard).
// Phase 21D-D.2 — chemistryReactions@1 joins the same guard: its workspace (equation, conservation table, particle picture), editor and
// review, and the trusted reaction engine / config authority (their refusal codes), each required to exist and to stay lazy.
const CHEMISTRY_UI_SIGNATURES = ["chem-workspace", "chem-mol-scene", "chem-ptable-grid", "chem-editor", "chem-review", "rxn-workspace", "rxn-equation", "rxn-conservation", "rxn-particles", "rxn-editor", "rxn-review",
  "clab-bench", "clab-editor", "clab-review"];
const CHEMISTRY_CORE_SIGNATURES = ["CHEM_CONFIG_INVALID", "FORMULA_ELEMENT_UNKNOWN", "RXN_CONFIG_INVALID", "REACTION_TERM_DUPLICATE",
  "LAB_TITRATION_SPECIES_UNKNOWN", "LAB_PH_UNSUPPORTED", "LAB_RATE_INVALID", "LAB_ACTION_INVALID"];
export const CHART_ENGINE_GZIP_BUDGET_KB = 195;
export const CHART_ADVANCED_GZIP_BUDGET_KB = 22;
// the label layout's manager (a method name kept by minification): present only when the engine module registers the feature itself
const CHART_LABEL_LAYOUT_SIGNATURE = "addLabelsOfSeries";
const OPEN_RESPONSE_SIGNATURES = ["qt-editor-openResponse", "or-rubric-editor", "or-grade-criteria", "or-student-answer", "open-response-input", "RUBRIC_AWARD_UNKNOWN_LEVEL"];
// Phase 17F-C1 — the Monaco engine payload (its own DOM class names / global): two of three identify a Monaco chunk. It must exist
// (the professional editor ships), stay out of the initial graph AND out of the static closure of the coding question chunks.
const MONACO_SIGNATURES = ["monaco-editor", "MonacoEnvironment", "monaco-mouse-cursor-text"];
// The completion machinery Monaco would ship if the suggest / parameter-hint / inline-completion contributions were imported
// (widget class names and action ids). No autocomplete in an exam editor: see completionFailures below — since L4 the suggest list
// may ship ONLY in the C# studio's own engine chunk, which nothing of an exam's coding question can reach.
const COMPLETION_SIGNATURES = ["suggest-widget", "parameter-hints-widget", "editor.action.triggerSuggest", "editor.action.triggerParameterHints", "editor.action.inlineSuggest.trigger"];
// L4 (docs/enterprise-csharp-lab-live-plan.md §3; owner decisions 2026-12-10) — the ONE kind of completion the studio may ship: the
// suggest list. Parameter hints and inline (ghost-text) suggestions stay forbidden in EVERY chunk, the studio's included.
const STUDIO_COMPLETION_SIGNATURES = ["suggest-widget", "editor.action.triggerSuggest"];
// Editor assets are served by the SmartAssess deployment only: no chunk may reference a public CDN host.
const EXTERNAL_ASSET_SIGNATURES = ["cdn.jsdelivr.net", "unpkg.com", "cdnjs.cloudflare.com"];
// Phase 8E-6 — learning visuals. Every registered SVG visual root sets `preserveAspectRatio`, so the count of that prop in
// a chunk is the number of visual implementations it carries (0 everywhere on the startup + first-Reader path).
const VISUAL_IMPL_SIGNATURE = /preserveAspectRatio:/g;
const REGISTERED_VISUALS_MIN = 122;            // registry.test.ts pins the exact count; the guard only refuses to ship fewer
const VISUAL_GROUP_MAX_IMPLS = 40;             // a single chunk carrying (nearly) every visual would be the eager design again
const VISUAL_GROUP_MIN_CHUNKS = 10;
// Phase L.6a — learning module BODIES are served by the API after the publication check and must never ship as public assets: no
// emitted chunk may carry the id of a block of a book page (`m01-l01-p01-def`, …). The manifest that does ship carries page ids
// only (`791381-m01-l01-p01`, course-prefixed), never block ids.
const MODULE_BODY_SIGNATURE = /[`"']m\d\d-l\d\d-p\d\d-[A-Za-z]/;
// Phase L.7 — learning content budgets, gzip KB. Measured on the L.6b build (main 5d308329): Reader first-load graph 33.7, manifest
// 12.2, largest visual group chunk 6.5, all 27 visual chunks 64.4 — each budget leaves room for normal growth, not for a design
// change (a body bundled again, the visuals packed into one chunk, the table of contents carrying page bodies).
// readerFirstLoad 40 → 41 KB by the owner (AUTO-A2, 2026-11-13): main stood at 40,942 / 40,960 B and every new activity / course adds
// its registry lines to the Reader's first load (docs/enterprise-automata-course-a2.md §7).
// readerFirstLoad 41 → 42 KB by the owner (DS-A4, 2026-11-14, «رفع الحد موافق عليه»): after the data-structures course (four activity
// registry entries) and the result-line fix, main stood at 41,916 / 41,984 B — 68 bytes of room, so the next Reader change of any
// phase would have failed for its size alone (docs/enterprise-data-structures-course.md §10).
// readerFirstLoad 42 → 43 KB by the owner (AUTO-A10a, 2026-11-25, «Raise it to 43 KB»): the push-down «صمّم الآلة» exercise type
// (one registry entry with its preload list, and its study key) put main + A10a at 43,093 / 43,008 B; a redundant CSS import was
// removed first, and sharing the key code with the A3 key made the gzip larger, not smaller (docs/enterprise-automata-lab-a4.md §14).
// readerFirstLoad 43 → 44 KB by the owner (EDU-10, 2026-12-28, «ارفع الحد إلى 44»): «اكتب تعليلك أولًا» (one registry entry) put the
// graph at 44,038 / 44,032 B after its stylesheet joined the activities' own; sharing the registry's repeated lines made the gzip
// larger, not smaller (docs/enterprise-edu10-written-reasoning.md §5).
export const LEARNING_BUDGETS_KB = Object.freeze({ readerFirstLoad: 44, manifest: 15, visualGroup: 9, visualsTotal: 75 });
// 899371 enrichment P11 (docs/enterprise-899371-enrichment-plan.md §7.3) — the scene engine's own lazy chunk, gzip KB (measured 4.0).
export const SCENE_ENGINE_GZIP_BUDGET_KB = 8;
// The manifest is the only chunk that carries the book's course-prefixed page ids (`"791381-m01-l01-p01"`, and for the summary
// booklet course `"791381s-m01-l01-p01"` — a course id is the 6-digit book number with an optional letter suffix).
const MANIFEST_SIGNATURE = /[`"']\d{6}[a-z]?-m\d\d-l\d\d-p\d\d[`"']/;

const dist = process.argv[2] || "dist";
const assets = path.join(dist, "assets");
const kb = n => (n / 1024).toFixed(1);
const read = f => fs.readFileSync(path.join(assets, f), "utf8");

export function initialGraph(distDir) {
  const html = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
  const entries = [...html.matchAll(/<script[^>]+type="module"[^>]+src="\/assets\/([^"]+\.js)"/g)].map(m => m[1]);
  if (!entries.length) throw new Error("no module entry script found in " + path.join(distDir, "index.html"));
  return staticClosure(distDir, entries);
}

// The chunks reached from `roots` through STATIC import edges (the files a browser fetches together with the roots).
export function staticClosure(distDir, roots) {
  const reached = new Set(roots), queue = [...roots];
  while (queue.length) {
    const file = queue.pop();
    const source = fs.readFileSync(path.join(distDir, "assets", file), "utf8");
    // Static edges only: `import x from"./a.js"`, `import{a}from"./a.js"`, `import"./a.js"`, `export{x}from"./a.js"`.
    // A dynamic `import("./a.js")` is a lazy edge and is deliberately NOT followed.
    for (const m of source.matchAll(/(?:^|[;{}\s)])(?:import|export)\s*(?:[^;"'()]*?\bfrom\s*)?["']\.\/([^"']+\.js)["']/g)) {
      if (!reached.has(m[1])) { reached.add(m[1]); queue.push(m[1]); }
    }
  }
  return [...reached];
}

// The chunks a file reaches through DYNAMIC `import()` edges (Vite emits them as import("./x.js") / import(`./x.js`)).
/** Phase L.7 — the emitted JS chunks of `distDir` that carry a course manifest (the book's course-prefixed page ids). */
export function findManifestChunks(distDir) {
  const dir = path.join(distDir, "assets");
  return fs.readdirSync(dir).filter(f => f.endsWith(".js") && MANIFEST_SIGNATURE.test(fs.readFileSync(path.join(dir, f), "utf8"))).sort();
}

/**
 * Phase L.7 — the learning content budget failures (pure). `m` holds gzip KB: `readerFirstLoad`, `manifest` and `visuals` as
 * [{ file, kb }]. A missing manifest chunk is a failure too (the guard would otherwise measure nothing).
 */
export function learningContentFailures(m, budgets = LEARNING_BUDGETS_KB) {
  const out = [];
  if (m.readerFirstLoad > budgets.readerFirstLoad) out.push(`the Learning Reader's first-load graph is ${m.readerFirstLoad.toFixed(1)} KB gzip — over its ${budgets.readerFirstLoad} KB budget`);
  if (!m.manifest.length) out.push("no course manifest chunk was found (the table of contents must ship as its own lazy chunk)");
  for (const c of m.manifest) if (c.kb > budgets.manifest) out.push(`the course manifest chunk ${c.file} is ${c.kb.toFixed(1)} KB gzip — over its ${budgets.manifest} KB budget`);
  for (const c of m.visuals) if (c.kb > budgets.visualGroup) out.push(`the learning visual chunk ${c.file} is ${c.kb.toFixed(1)} KB gzip — over its ${budgets.visualGroup} KB budget`);
  const total = m.visuals.reduce((n, c) => n + c.kb, 0);
  if (total > budgets.visualsTotal) out.push(`the learning visuals are ${total.toFixed(1)} KB gzip together — over their ${budgets.visualsTotal} KB budget`);
  return out;
}

/** Phase L.6a — the emitted JS chunks of `distDir` that carry a learning module body (a block id of a book page). */
export function findModuleBodyChunks(distDir) {
  const dir = path.join(distDir, "assets");
  return fs.readdirSync(dir).filter(f => f.endsWith(".js") && MODULE_BODY_SIGNATURE.test(fs.readFileSync(path.join(dir, f), "utf8"))).sort();
}

// P2 (initial bundle headroom, docs/performance-initial-bundle-p2.md) — two startup modules left the initial graph and must stay out:
//  (a) the teacher's app shell (sidebar, header, bottom bar): its own lazy TeacherAppShell-*.js chunk, loaded through
//      src/shell/TeacherAppShellGate.tsx — never in the initial graph, its class names (used nowhere else in src/) in no initial file, and
//      each found in some chunk (a missing one means the list is stale);
//  (b) the Question Type Catalog (src/questionTypeCatalog.ts; examTypes builds its frozen snapshots from it at module load, so one
//      startup import of examTypes kept it all): no initial file carries more than half of its production labels (App.tsx imports
//      isStructuredExam from src/examShape.ts), and some chunk carries every one (the labels are read from the source, so a renamed or
//      added row can never empty the check).
export const TEACHER_SHELL_SIGNATURES = ["eb-bottom-bar", "eb-drawer-backdrop", "app-sidebar-logout"];
/** The labels of the catalog's production rows (`["key", "label", …]`) in the source of src/questionTypeCatalog.ts. */
export const catalogLabelsOf = source => [...source.matchAll(/^\s*\["[A-Za-z0-9]+", "([^"]+)"/gm)].map(m => m[1]);
/** The P2 failures (pure): `initial` / `all` are chunk file names, `read(file)` their text, `catalogLabels` from catalogLabelsOf. */
export function startupHeadroomFailures({ initial, all, read, catalogLabels }) {
  const out = [];
  const shellChunks = all.filter(f => /^TeacherAppShell-[^.]+\.js$/.test(f));
  if (!shellChunks.length) out.push("no TeacherAppShell-*.js lazy chunk was emitted (is the teacher's app shell imported statically again? App.tsx loads it through src/shell/TeacherAppShellGate.tsx)");
  for (const f of shellChunks) if (initial.includes(f)) out.push(`${f} (the teacher's app shell) is part of the initial graph`);
  for (const sig of TEACHER_SHELL_SIGNATURES) if (!all.some(f => read(f).includes(sig))) out.push(`the teacher shell signature "${sig}" was not found in any chunk — the signature list is stale`);
  for (const f of initial) {
    const hit = TEACHER_SHELL_SIGNATURES.filter(sig => read(f).includes(sig));
    if (hit.length) out.push(`${f} (initial) contains the teacher's app shell (${hit.join(", ")}) — it must stay lazy`);
  }
  if (catalogLabels.length < 10) { out.push(`only ${catalogLabels.length} Question Type Catalog labels could be read from src/questionTypeCatalog.ts — the label reader is stale`); return out; }
  const carried = f => catalogLabels.filter(label => read(f).includes(label)).length;
  if (!all.some(f => carried(f) === catalogLabels.length)) out.push("no chunk carries every Question Type Catalog label — the label reader is stale");
  for (const f of initial) {
    const n = carried(f);
    if (n * 2 > catalogLabels.length) out.push(`${f} (initial) contains the Question Type Catalog (${n}/${catalogLabels.length} production labels) — startup modules import isStructuredExam from src/examShape.ts, never examTypes`);
  }
  return out;
}

// H2-1 — the flat exam editor's tools: the requests only they send and the format of the file they export. Each must exist (no stale
// list), all in one chunk that is loaded on demand: never in an initial file, and never in a chunk a student's page can load.
export const FLAT_EXAM_TOOLS_SIGNATURES = ["/api/question-ai-action", "/api/question-bank-action", "/api/exam-quality-fix", "/api/analyze-global-exam-instruction", "TadrisPlus-AI-Export"];
/** Pure: `studentReach` = every chunk the Student Portal can load beyond the initial graph; `dynamicTargets` = every import() target. */
export function flatExamToolsFailures({ initial, all, read, studentReach, dynamicTargets }) {
  const out = [];
  const holders = new Set();
  for (const sig of FLAT_EXAM_TOOLS_SIGNATURES) {
    const found = all.filter(f => read(f).includes(sig));
    if (!found.length) out.push(`the flat exam tools signature "${sig}" was not found in any chunk — the signature list is stale`);
    for (const f of found) holders.add(f);
  }
  for (const f of holders) {
    if (initial.includes(f)) out.push(`${f} (initial) carries the flat exam editor's tools — App.tsx loads them through src/flatExam/loadTools.ts only`);
    else if (!dynamicTargets.includes(f)) out.push(`${f} carries the flat exam editor's tools but is not loaded on demand`);
    if (studentReach.includes(f)) out.push(`${f} carries the flat exam editor's tools and a student's page can load it`);
  }
  if (holders.size > 1) out.push(`the flat exam editor's tools are spread over ${holders.size} chunks (${[...holders].join(", ")}) — they are one`);
  return out;
}

export function dynamicEdges(distDir, file) {
  const source = fs.readFileSync(path.join(distDir, "assets", file), "utf8");
  return [...new Set([...source.matchAll(/import\([`"']\.\/([^`"']+\.js)[`"']\)/g)].map(m => m[1]))];
}

/**
 * L4 — every chunk `roots` can load THEMSELVES: their static imports and their `import()` edges, to any depth, but never
 * expanding a `shell` chunk (the app's initial graph: already loaded before any question, and checked on its own). Without that
 * stop every chunk is "reachable" — a coding chunk imports a shared helper that imports the entry, which can load every screen.
 */
export function everythingReachable(distDir, roots, shell = []) {
  const stop = new Set(shell), reached = new Set(), queue = roots.filter(r => !stop.has(r));
  while (queue.length) {
    const file = queue.pop();
    if (reached.has(file)) continue;
    reached.add(file);
    const source = fs.readFileSync(path.join(distDir, "assets", file), "utf8");
    const statics = [...source.matchAll(/(?:^|[;{}\s)])(?:import|export)\s*(?:[^;"'()]*?\bfrom\s*)?["']\.\/([^"']+\.js)["']/g)].map(m => m[1]);
    for (const next of [...statics, ...dynamicEdges(distDir, file)]) if (!stop.has(next) && !reached.has(next)) queue.push(next);
  }
  return [...reached];
}

/**
 * L4 (docs/enterprise-csharp-lab-live-plan.md §3; owner decisions 2026-12-10) — the completion rule of the production build (pure).
 * `carriers`: [{ file, signatures }] — every chunk with a completion signature and which ones. Completion may ship ONLY as the C#
 * studio's suggest list: only its signatures (STUDIO_COMPLETION_SIGNATURES; parameter hints / inline suggestions: nowhere), in
 * chunks that are NOT in the initial graph, NOT anywhere an exam's coding question chunks can reach (static or dynamic, any depth:
 * `codingReach`), and ARE behind a dynamic edge (`dynamicTargets`). And it must exist (`expectStudio`): the studio's completion ships.
 */
export function completionFailures({ carriers, initial, codingReach, dynamicTargets, expectStudio = true }) {
  const out = [];
  for (const { file, signatures } of carriers) {
    const other = signatures.filter(sig => !STUDIO_COMPLETION_SIGNATURES.includes(sig));
    if (other.length) out.push(`${file} carries completion machinery no editor may have (${other.join(", ")}) — only the C# studio's suggest list is allowed`);
    if (initial.includes(file)) out.push(`${file} (initial) carries completion machinery — it must load only behind the C# studio's dynamic edge`);
    if (codingReach.includes(file)) out.push(`${file} carries completion machinery and an exam's coding question chunks can reach it — the exam editor must not help solve the question`);
    if (!dynamicTargets.has(file)) out.push(`${file} carries completion machinery but is not behind a dynamic edge`);
  }
  if (expectStudio && !carriers.length) out.push("no chunk carries the C# studio's completion (src/coding/editor/monacoStudioEngine.ts behind src/studentTools/studioEngineLoader.ts) — the signature list is stale or the studio lost it");
  return out;
}

// Phase 21E.3 — the in-place chunk recovery (src/recoverableLazy.ts) relies on these facts of the production build, checked here
// (review fix 1 made 1, 3 and 4 strict):
//  1. every production declaration has the exact shape recoverableLazy|recoverableSharedLazy("<Name>", () => import("<path>")) with
//     <Name> equal to the imported file's base name (the runtime accepts only a failure that names <Name>-<hash>.js), in either
//     quote style; any other call shape fails, and fewer than MIN_RECOVERABLE_DECLARATIONS declarations fail (a vacuous guard);
//  2. each declared chunk is emitted exactly once as <Name>-<8 base36>.js; a recoverableLazy chunk exports `default` (the
//     recovered module is used as the component), a recoverableSharedLazy chunk is a shared chunk WITHOUT default;
//  3. the chunk-header parser below — the same source as STATIC_IMPORT_HEADER_SOURCE in src/recoverableLazy.ts (pinned by a unit
//     test) — finds every static import edge of every chunk, so the recovery always knows the static graph it remaps;
//  4. every NEVER_REMAP name exists as a chunk of this build (the deny-list stays true to the build) and no recoverable component
//     is declared for one of them.
export const MIN_RECOVERABLE_DECLARATIONS = 50;
export const STATIC_IMPORT_HEADER_SOURCE = String.raw`(?:\s|\/\*[\s\S]*?\*\/)*(import|export)\s*(?:([\w$*{][^;"']*?)\s*from\s*)?(["'])(\.\/[^"']+?\.js)\3\s*;?`;
export function headerImports(src) {
  const out = [];
  let i = /^const __vite__mapDeps=[^\n]*\n/.exec(src)?.[0].length ?? 0;
  const re = new RegExp(STATIC_IMPORT_HEADER_SOURCE, "y");
  for (;;) {
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m || (m[1] === "export" && !m[2])) break;
    out.push(m[4]);
    i = re.lastIndex;
  }
  return out;
}
const RECOVERY_CALL = /\b(recoverableLazy|recoverableSharedLazy)\s*\(/g;
const RECOVERY_REFERENCE = /\b(recoverableLazy|recoverableSharedLazy)\b(?!\s*\()/g;
const RECOVERY_DECL = /^(recoverableLazy|recoverableSharedLazy)\s*\(\s*(["'])([A-Za-z0-9_-]+)\2\s*,\s*\(\)\s*=>\s*import\(\s*(["'])([^"']+)\4\s*\)\s*\)/;
/** The production declarations of src/ (tests and the runtime module itself excluded). */
export function recoveryDeclarations(srcDir) {
  const decls = [], failures = [];
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!/\.(ts|tsx)$/.test(e.name) || /\.test\./.test(e.name) || e.name === "recoverableLazy.ts") continue;
      const text = fs.readFileSync(p, "utf8"), file = path.relative(srcDir, p);
      // Review fix 2: the loaders may only be imported or called in the literal shape; any other reference (an alias such as
      // `const rl = recoverableLazy`) would declare chunks this guard cannot see.
      text.split("\n").forEach((line, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(line) || /^\s*import\b/.test(line)) return;
        for (const r of line.matchAll(RECOVERY_REFERENCE)) failures.push(`${file}:${i + 1}: ${r[1]} is referenced without a call — only ${r[1]}("<Name>", () => import("<path>")) is allowed`);
      });
      for (const m of text.matchAll(RECOVERY_CALL)) {
        const d = RECOVERY_DECL.exec(text.slice(m.index));
        if (!d) { failures.push(`${file}: ${m[1]}( is not the literal shape ${m[1]}("<Name>", () => import("<path>"))`); continue; }
        const base = path.basename(d[5]).replace(/\.(tsx?|jsx?)$/, "");
        if (base !== d[3]) failures.push(`${file}: ${m[1]}("${d[3]}") imports "${d[5]}" — the name must be the imported file's base name ("${base}")`);
        decls.push({ name: d[3], file, shared: d[1] === "recoverableSharedLazy" });
      }
    }
  };
  walk(srcDir);
  return { decls, failures };
}
export function checkChunkRecovery(distDir, srcDir) {
  const report = [], failures = [];
  const assetsDir = path.join(distDir, "assets");
  const js = fs.readdirSync(assetsDir).filter(f => f.endsWith(".js"));
  const { decls, failures: shapeFailures } = recoveryDeclarations(srcDir);
  failures.push(...shapeFailures);
  if (decls.length < MIN_RECOVERABLE_DECLARATIONS) failures.push(`only ${decls.length} recoverable declarations found (at least ${MIN_RECOVERABLE_DECLARATIONS} expected) — the guard would be vacuous`);
  const runtime = fs.readFileSync(path.join(srcDir, "recoverableLazy.ts"), "utf8");
  const neverRemap = [...(/export const NEVER_REMAP[^=]*=\s*new Set\(\[([^\]]*)\]/.exec(runtime)?.[1] || "").matchAll(/"([A-Za-z0-9_-]+)"/g)].map(m => m[1]);
  if (!neverRemap.length) failures.push("NEVER_REMAP could not be read from src/recoverableLazy.ts");
  for (const name of neverRemap) if (!js.some(f => new RegExp("^" + name + "-[0-9a-z]{8}\\.js$").test(f))) failures.push(`NEVER_REMAP name "${name}" is not a chunk of this build (update the deny-list)`);
  const byName = new Map();
  for (const d of decls) { const prev = byName.get(d.name); if (prev && prev.shared !== d.shared) failures.push(`"${d.name}" is declared both shared and not shared`); byName.set(d.name, d); }
  for (const [name, d] of byName) {
    if (neverRemap.includes(name)) failures.push(`${d.file}: "${name}" is on NEVER_REMAP and cannot be a recoverable component`);
    const hits = js.filter(f => new RegExp("^" + name + "-[0-9a-z]{8}\\.js$").test(f));
    if (hits.length !== 1) { failures.push(`${d.file}: "${name}": ${hits.length} emitted chunks named ${name}-<hash>.js (exactly 1 required)`); continue; }
    const text = fs.readFileSync(path.join(assetsDir, hits[0]), "utf8");
    const exported = [...text.matchAll(/export\s*\{([^}]*)\}/g)].map(m => m[1]).join(",");
    const hasDefault = /(^|,)\s*(?:[\w$]+\s+as\s+)?default\s*(,|$)/.test(exported) || /export\s+default\b/.test(text);
    if (!d.shared && !hasDefault) failures.push(`recoverableLazy("${name}"): ${hits[0]} does not export default — declare it with recoverableSharedLazy (a shared chunk)`);
    if (d.shared && (hasDefault || !exported.trim())) failures.push(`recoverableSharedLazy("${name}"): ${hits[0]} is not a shared chunk exporting a namespace — declare it with recoverableLazy`);
  }
  let edges = 0, mismatched = 0;
  for (const f of js) {
    const text = fs.readFileSync(path.join(assetsDir, f), "utf8");
    const header = new Set(headerImports(text));
    const all = new Set([...[...text.matchAll(/from\s*["'](\.\/[^"']+\.js)["']/g)].map(m => m[1]), ...[...text.matchAll(/(?:^|[;/\n])\s*import\s*["'](\.\/[^"']+\.js)["']/g)].map(m => m[1])]);
    edges += header.size;
    if (header.size !== all.size || [...all].some(x => !header.has(x))) { mismatched += 1; failures.push(`chunk-header parser missed static imports of ${f}`); }
  }
  report.push(`Chunk recovery: ${decls.length} declarations / ${byName.size} recoverable chunk(s) emitted once (${[...byName.values()].filter(d => d.shared).length} shared); NEVER_REMAP ${neverRemap.length} names all present; header parser matched ${js.length - mismatched}/${js.length} chunks (${edges} static edges)`);
  return { report, failures };
}

function main() {
  const initial = initialGraph(dist);
  const failures = [];
  let gz = 0;
  for (const f of initial) gz += zlib.gzipSync(fs.readFileSync(path.join(assets, f)), { level: 9 }).length;
  const gzKb = gz / 1024;
  console.log(`initial JS graph: ${initial.length} files, ${kb(gz)} KB gzip (budget ${INITIAL_JS_GZIP_BUDGET_KB} KB)`);
  if (gzKb > INITIAL_JS_GZIP_BUDGET_KB) failures.push(`initial JS gzip ${kb(gz)} KB exceeds the ${INITIAL_JS_GZIP_BUDGET_KB} KB budget`);

  const all = fs.readdirSync(assets).filter(f => f.endsWith(".js"));
  const dashboardChunks = all.filter(f => /^TeacherDashboard-[^.]+\.js$/.test(f));
  if (!dashboardChunks.length) failures.push("no TeacherDashboard-*.js lazy chunk was emitted (is the Dashboard imported statically again?)");
  for (const f of dashboardChunks) if (initial.includes(f)) failures.push(`${f} is part of the initial graph`);
  const platformChunks = all.filter(f => /^TeacherPlatform-[^.]+\.js$/.test(f));
  if (!platformChunks.length) failures.push("no TeacherPlatform-*.js lazy chunk was emitted (is TeacherPlatform imported statically again in App.tsx?)");
  for (const f of platformChunks) if (initial.includes(f)) failures.push(`${f} is part of the initial graph`);
  // P2 — the teacher's app shell and the Question Type Catalog stay out of the initial graph.
  const catalogLabels = catalogLabelsOf(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "questionTypeCatalog.ts"), "utf8"));
  const startupFailures = startupHeadroomFailures({ initial, all, read, catalogLabels });
  failures.push(...startupFailures);
  console.log(`Teacher app shell chunk: ${all.filter(f => /^TeacherAppShell-[^.]+\.js$/.test(f)).join(", ") || "(none)"}; Question Type Catalog (${catalogLabels.length} labels): ${startupFailures.length ? "SEE FAILURES" : "outside the initial graph"}`);
  const ownerChunks = all.filter(f => /^OwnerApp-[^.]+\.js$/.test(f));
  if (!ownerChunks.length) failures.push("no OwnerApp-*.js lazy chunk was emitted (is the owner area imported statically in main.tsx?)");
  for (const f of ownerChunks) if (initial.includes(f)) failures.push(`${f} is part of the initial graph`);
  for (const sig of OWNER_SIGNATURES) if (!all.some(f => read(f).includes(sig))) failures.push(`the owner signature "${sig}" was not found in any chunk — the signature list is stale`);
  // Tadris+ SK2 — «عزل المدارس» lives in its OWN lazy chunk (OwnerSchoolIsolation-*.js), never in the owner area's chunk itself.
  const isolationHolders = all.filter(f => read(f).includes("eb-owner-school-isolation"));
  for (const f of isolationHolders) if (!/^OwnerSchoolIsolation-[^.]+\.js$/.test(f)) failures.push(`${f} carries the owner's «عزل المدارس» panel — it must stay in its own lazy chunk`);
  const inviteChunks = all.filter(f => /^InviteApp-[^.]+\.js$/.test(f));
  if (!inviteChunks.length) failures.push("no InviteApp-*.js lazy chunk was emitted (is the invitation page imported statically in main.tsx?)");
  for (const f of inviteChunks) if (initial.includes(f)) failures.push(`${f} is part of the initial graph`);
  for (const sig of INVITE_SIGNATURES) if (!all.some(f => read(f).includes(sig))) failures.push(`the invite signature "${sig}" was not found in any chunk — the signature list is stale`);
  const handoffChunks = all.filter(f => /^HandoffApp-[^.]+\.js$/.test(f));
  if (!handoffChunks.length) failures.push("no HandoffApp-*.js lazy chunk was emitted (is the handoff page imported statically in main.tsx?)");
  for (const f of handoffChunks) if (initial.includes(f)) failures.push(`${f} is part of the initial graph`);
  for (const sig of HANDOFF_SIGNATURES) if (!all.some(f => read(f).includes(sig))) failures.push(`the handoff signature "${sig}" was not found in any chunk — the signature list is stale`);
  const portalChunks = all.filter(f => /^StudentPortal-[^.]+\.js$/.test(f));
  if (!portalChunks.length) failures.push("no StudentPortal-*.js lazy chunk was emitted (is StudentPortal imported statically again in App.tsx?)");
  for (const f of portalChunks) if (initial.includes(f)) failures.push(`${f} is part of the initial graph`);
  // 21E.1 — the shared dialog layer (Dialog / ConfirmDialog / focus trap) opens on demand. Startup modules (App.tsx) confirm through
  // useDeferredConfirm and load their own dialogs lazily, so no initial-graph file may carry the dialog primitive's markup.
  for (const f of initial) if (read(f).includes("eb-dialog-backdrop")) failures.push(`${f} (initial) contains the dialog layer (eb-dialog-backdrop) — confirm through useDeferredConfirm / a lazy Dialog in startup modules`);
  // 21E.1 slice 2 — the toast (src/ui/Toast.tsx + toast.css) ships with its first consumer (the lazy structured builder), never at startup.
  for (const f of initial) if (read(f).includes("eb-toast-layer")) failures.push(`${f} (initial) contains the toast layer (eb-toast-layer) — import src/ui/Toast only from lazily loaded surfaces`);

  for (const f of initial) {
    const src = read(f);
    const chart = CHART_SIGNATURES.filter(s => src.includes(s));
    const dash = DASHBOARD_SIGNATURES.filter(s => src.includes(s));
    const platform = PLATFORM_SIGNATURES.filter(s => src.includes(s));
    const portal = PORTAL_SIGNATURES.filter(s => src.includes(s));
    if (chart.length >= 3) failures.push(`${f} (initial) contains the Chart.js payload (${chart.join(", ")})`);
    if (dash.length) failures.push(`${f} (initial) contains the Teacher Dashboard payload (${dash.join(", ")})`);
    if (platform.length >= 2) failures.push(`${f} (initial) contains the Teacher Platform payload (${platform.join(", ")})`);
    if (portal.length >= 2) failures.push(`${f} (initial) contains the Student Portal payload (${portal.join(", ")})`);
    const owner = OWNER_SIGNATURES.filter(s => src.includes(s));
    if (owner.length) failures.push(`${f} (initial) contains the platform-owner screens (${owner.join(", ")}) — they must stay lazy`);
    const invite = INVITE_SIGNATURES.filter(s => src.includes(s));
    if (invite.length) failures.push(`${f} (initial) contains the teacher invitation page (${invite.join(", ")}) — it must stay lazy`);
    const handoff = HANDOFF_SIGNATURES.filter(s => src.includes(s));
    if (handoff.length) failures.push(`${f} (initial) contains the owner handoff page (${handoff.join(", ")}) — it must stay lazy`);
    const coding = CODING_SIGNATURES.filter(s => src.includes(s));
    if (coding.length) failures.push(`${f} (initial) contains the coding editor payload (${coding.join(", ")}) — it must stay lazy`);
    const netcli = NETCLI_SIGNATURES.filter(s => src.includes(s));
    if (netcli.length) failures.push(`${f} (initial) contains the network CLI simulator payload (${netcli.join(", ")}) — it must stay lazy`);
    const cloze = CLOZE_SIGNATURES.filter(s => src.includes(s));
    if (cloze.length) failures.push(`${f} (initial) contains the inline cloze / AI authoring payload (${cloze.join(", ")}) — it must stay lazy`);
    const parametric = PARAMETRIC_SIGNATURES.filter(s => src.includes(s));
    if (parametric.length) failures.push(`${f} (initial) contains the parametric engine / question payload (${parametric.join(", ")}) — it must stay lazy`);
    const visual = VISUAL_SIGNATURES.filter(s => src.includes(s));
    if (visual.length) failures.push(`${f} (initial) contains the visual question payload (${visual.join(", ")}) — it must stay lazy`);
    const openResponse = OPEN_RESPONSE_SIGNATURES.filter(s => src.includes(s));
    if (openResponse.length) failures.push(`${f} (initial) contains the open-response / rubric payload (${openResponse.join(", ")}) — it must stay lazy`);
    const smartSim = SMARTSIM_SIGNATURES.filter(s => src.includes(s));
    if (smartSim.length) failures.push(`${f} (initial) contains the trusted SmartSim / network topology payload (${smartSim.join(", ")}) — it must stay lazy`);
    const composite = COMPOSITE_SIGNATURES.filter(s => src.includes(s));
    if (composite.length) failures.push(`${f} (initial) contains the composite question payload (${composite.join(", ")}) — it must stay lazy`);
    const presentation = PRESENTATION_SIGNATURES.filter(s => src.includes(s));
    if (presentation.length) failures.push(`${f} (initial) contains the presentation / rich-content engine payload (${presentation.join(", ")}) — it must stay lazy`);
    const dynamic = DYNAMIC_SIGNATURES.filter(s => src.includes(s));
    if (dynamic.length) failures.push(`${f} (initial) contains the dynamic SmartSim runtime payload (${dynamic.join(", ")}) — it must stay lazy`);
    const composer = COMPOSER_SIGNATURES.filter(s => src.includes(s));
    if (composer.length) failures.push(`${f} (initial) contains the AI Full Exam Composer payload (${composer.join(", ")}) — it must stay lazy`);
    const builderState = BUILDER_STATE_SIGNATURES.filter(s => src.includes(s));
    if (builderState.length) failures.push(`${f} (initial) contains the builder's conversion / preset helpers (examBuilderState: ${builderState.join(", ")}) — they must load with the builder`);
    const dataChart = DATA_CHART_SIGNATURES.filter(s => src.includes(s));
    if (dataChart.length) failures.push(`${f} (initial) contains the data-chart platform / ECharts payload (${dataChart.join(", ")}) — it must stay lazy`);
  }
  for (const sig of BUILDER_STATE_SIGNATURES) if (!all.some(f => read(f).includes(sig))) failures.push(`the examBuilderState signature "${sig}" was not found in any chunk — the signature list is stale`);
  // Phase 21A.1 — the data-chart platform and the ECharts runtime: lazy, out of the student's no-chart path, behind DataChart's dynamic edges, budgeted.
  for (const sig of DATA_CHART_SIGNATURES) if (!all.some(f => read(f).includes(sig))) failures.push(`the data-chart signature "${sig}" was not found in any chunk — the signature list is stale`);
  const portalClosure = portalChunks.length ? staticClosure(dist, portalChunks) : [];
  // H2-1 — the flat exam editor's tools load for a teacher with an exam (or the templates) open, never at startup or for a student.
  const dynamicTargets = new Set(all.flatMap(f => dynamicEdges(dist, f)));
  const flatToolsFailures = flatExamToolsFailures({ initial, all, read, studentReach: everythingReachable(dist, portalChunks, initial), dynamicTargets: [...dynamicTargets] });
  failures.push(...flatToolsFailures);
  console.log(`Flat exam editor tools: ${all.filter(f => read(f).includes(FLAT_EXAM_TOOLS_SIGNATURES[0])).join(", ") || "(none)"} — ${flatToolsFailures.length ? "SEE FAILURES" : "on demand, out of the initial graph and of everything the Student Portal can load"}`);
  for (const sig of FUNCTION_GRAPH_UI_SIGNATURES) {
    const owners = all.filter(f => read(f).includes(sig));
    if (!owners.length) failures.push(`function graph UI signature "${sig}" was not found in any JS chunk — update the lazy guard`);
    for (const f of owners) if (initial.includes(f)) failures.push(`${f} loads function graph UI "${sig}" in the initial graph`);
  }
  const graphViewRoots = all.filter(f => /^FunctionGraphView-[^.]+\.js$/.test(f));
  if (!graphViewRoots.length) failures.push("no lazy FunctionGraphView-*.js chunk was emitted");
  for (const f of portalClosure) { const hit = FUNCTION_GRAPH_UI_SIGNATURES.filter(sig => read(f).includes(sig)); if (hit.length) failures.push(`${f} statically exposes function graph UI on student no-graph path (${hit.join(", ")})`); }

  // Phase 21B — the owned SVG 3D runtime must remain behind RichContent/Builder lazy edges.
  for (const sig of SURFACE_3D_UI_SIGNATURES) {
    const owners = all.filter(f => read(f).includes(sig));
    if (!owners.length) failures.push(`3D surface UI signature "${sig}" was not found in any JS chunk — update the lazy guard`);
    for (const f of owners) if (initial.includes(f)) failures.push(`${f} loads 3D surface UI "${sig}" in the initial graph`);
  }
  const surfaceViewRoots = all.filter(f => /^Surface3DView-[^.]+\.js$/.test(f));
  if (!surfaceViewRoots.length) failures.push("no lazy Surface3DView-*.js chunk was emitted");
  const plotViewRoots = all.filter(f => /^SurfacePlot3DView-[^.]+\.js$/.test(f));
  if (!plotViewRoots.length) failures.push("no lazy SurfacePlot3DView-*.js chunk was emitted");
  for (const f of plotViewRoots) if (initial.includes(f)) failures.push(`${f} (multi-surface 3D plot viewer) is in the initial graph`);
  for (const f of portalClosure) {
    const hit = SURFACE_3D_UI_SIGNATURES.filter(sig => read(f).includes(sig));
    if (hit.length) failures.push(`${f} statically exposes 3D surface UI on a student no-3D path (${hit.join(", ")})`);
  }
  console.log(`3D surface runtime: ${surfaceViewRoots.length} lazy Surface3DView root(s), ${plotViewRoots.length} lazy SurfacePlot3DView root(s); Student Portal static closure carries no 3D viewer/editor/lab UI`);

  for (const sig of INTERACTIVE_3D_UI_SIGNATURES) {
    const owners = all.filter(f => read(f).includes(sig));
    if (!owners.length) failures.push(`interactive 3D UI signature "${sig}" was not found in any JS chunk — update the lazy guard`);
    for (const f of owners) if (initial.includes(f)) failures.push(`${f} loads interactive 3D UI "${sig}" in the initial graph`);
  }
  const interactive3DViewRoots = all.filter(f => /^Interactive3DView-[^.]+\.js$/.test(f));
  if (!interactive3DViewRoots.length) failures.push("no lazy Interactive3DView-*.js chunk was emitted");
  for (const f of portalClosure) {
    const hit = INTERACTIVE_3D_UI_SIGNATURES.filter(sig => read(f).includes(sig));
    if (hit.length) failures.push(`${f} statically exposes interactive 3D UI on a student no-3D path (${hit.join(", ")})`);
  }
  console.log(`Interactive 3D runtime: ${interactive3DViewRoots.length} lazy Interactive3DView root(s); Student Portal static closure carries no interactive 3D viewer/editor UI`);

  const meshOwners = all.filter(f => MESH_3D_UI_SIGNATURES.some(sig => read(f).includes(sig)));
  for (const sig of MESH_3D_UI_SIGNATURES) if (!all.some(f => read(f).includes(sig))) failures.push(`WebGL mesh UI signature "${sig}" was not found in any JS chunk — update the lazy guard`);
  for (const f of meshOwners) if (initial.includes(f)) failures.push(`${f} loads the WebGL mesh viewer in the initial graph`);
  for (const f of portalClosure) {
    const hit = MESH_3D_UI_SIGNATURES.filter(sig => read(f).includes(sig));
    if (hit.length) failures.push(`${f} statically exposes the WebGL mesh viewer on a student no-3D path (${hit.join(", ")})`);
  }
  console.log(`WebGL mesh runtime: ${meshOwners.length} lazy chunk(s); never in the initial graph or the Student Portal static closure`);

  for (const sig of [...CHEMISTRY_UI_SIGNATURES, ...CHEMISTRY_CORE_SIGNATURES]) {
    const owners = all.filter(f => read(f).includes(sig));
    if (!owners.length) failures.push(`chemistry signature "${sig}" was not found in any JS chunk — update the lazy guard`);
    for (const f of owners) if (initial.includes(f)) failures.push(`${f} loads chemistry code "${sig}" in the initial graph`);
  }
  for (const f of portalClosure) {
    const hit = CHEMISTRY_UI_SIGNATURES.filter(sig => read(f).includes(sig));
    if (hit.length) failures.push(`${f} statically exposes the chemistry simulation UI on a student path without chemistry (${hit.join(", ")})`);
  }
  // Phase 21D-D.2 — the core rides the lazy plugin-registry chunk. A chemistry UI entry that reaches the core without reaching the registry
  // makes the bundler split the core into its own chunk, which the entry's preload map then names (the initial graph grows).
  for (const sig of CHEMISTRY_CORE_SIGNATURES) {
    const stray = all.filter(f => read(f).includes(sig) && !/^trustedSimPlugins-[^.]+\.js$/.test(f));
    if (stray.length) failures.push(`chemistry core "${sig}" is emitted outside the lazy trustedSimPlugins chunk (${stray.join(", ")}) — every chemistry UI entry must reach the core through the plugin registry`);
  }
  const chemistryChunks = all.filter(f => [...CHEMISTRY_UI_SIGNATURES, ...CHEMISTRY_CORE_SIGNATURES].some(sig => read(f).includes(sig)));
  console.log(`Chemistry simulation payload found in: ${chemistryChunks.join(", ") || "(none)"} — ${chemistryChunks.every(f => !initial.includes(f)) ? "all lazy" : "IN THE INITIAL GRAPH"}; UI never in the Student Portal static closure`);

  for (const f of portalClosure) { const hit = DATA_CHART_SIGNATURES.filter(s => read(f).includes(s)); if (hit.length) failures.push(`${f} is statically reachable from the Student Portal and carries chart code (${hit.join(", ")}) — a student without charts must never download it`); }
  const echartsChunks = all.filter(f => ECHARTS_SIGNATURES.some(s => read(f).includes(s)));
  const dataChartRoots = all.filter(f => /^DataChart-[^.]+\.js$/.test(f));
  if (!dataChartRoots.length) failures.push("no DataChart-*.js lazy chunk was emitted (is the chart renderer imported statically?)");
  const dataChartClosure = dataChartRoots.length ? staticClosure(dist, dataChartRoots) : [];
  for (const f of echartsChunks) if (dataChartClosure.includes(f)) failures.push(`${f} (ECharts runtime) is statically reachable from ${dataChartRoots.join(", ")} — the engine must load through import() only`);
  const dataChartDynamic = new Set(dataChartClosure.flatMap(f => dynamicEdges(dist, f)));
  const engineRoots = echartsChunks.filter(f => read(f).includes("xp-chart-engine-v1") || read(f).includes("xp-chart-advanced-v1"));
  for (const f of engineRoots) if (!dataChartDynamic.has(f)) failures.push(`${f} (chart engine module) is not behind a dynamic edge of the DataChart chunk`);
  const gzSum = list => list.reduce((n, f) => n + zlib.gzipSync(fs.readFileSync(path.join(assets, f)), { level: 9 }).length, 0) / 1024;
  const commonEngine = engineRoots.filter(f => read(f).includes("xp-chart-engine-v1"));
  const advancedEngine = engineRoots.filter(f => read(f).includes("xp-chart-advanced-v1"));
  const commonGraph = staticClosure(dist, commonEngine).filter(f => !initial.includes(f) && !dataChartClosure.includes(f));
  const advancedOnly = staticClosure(dist, advancedEngine).filter(f => !initial.includes(f) && !dataChartClosure.includes(f) && !commonGraph.includes(f));
  if (gzSum(commonGraph) > CHART_ENGINE_GZIP_BUDGET_KB) failures.push(`the chart engine (common kinds) is ${gzSum(commonGraph).toFixed(1)} KB gzip — over its ${CHART_ENGINE_GZIP_BUDGET_KB} KB budget`);
  if (!commonGraph.some(f => read(f).includes(CHART_LABEL_LAYOUT_SIGNATURE))) failures.push(`the chart engine (common kinds) carries no label layout ("${CHART_LABEL_LAYOUT_SIGNATURE}") — overlapping value labels would be drawn over one another; register LabelLayout in src/charts/echartsEngine.ts`);
  if (gzSum(advancedOnly) > CHART_ADVANCED_GZIP_BUDGET_KB) failures.push(`the advanced chart kinds module is ${gzSum(advancedOnly).toFixed(1)} KB gzip — over its ${CHART_ADVANCED_GZIP_BUDGET_KB} KB budget`);
  console.log(`Data-chart runtime: DataChart first paint ${dataChartClosure.filter(f => !initial.includes(f)).length} files ${gzSum(dataChartClosure.filter(f => !initial.includes(f))).toFixed(1)} KB gzip; engine (common kinds) ${commonGraph.length} files ${gzSum(commonGraph).toFixed(1)} KB gzip (budget ${CHART_ENGINE_GZIP_BUDGET_KB}); advanced kinds +${advancedOnly.length} file(s) ${gzSum(advancedOnly).toFixed(1)} KB gzip (budget ${CHART_ADVANCED_GZIP_BUDGET_KB}); Student Portal static closure: no chart renderer, engine, editor or selection code`);
  for (const sig of DYNAMIC_SIGNATURES) if (!all.some(f => read(f).includes(sig))) failures.push(`the dynamic SmartSim signature "${sig}" was not found in any chunk — the signature list is stale`);
  const dynamicChunks = all.filter(f => DYNAMIC_SIGNATURES.some(s => read(f).includes(s)));
  console.log(`Dynamic SmartSim runtime payload found in: ${dynamicChunks.join(", ") || "(none)"} — ${dynamicChunks.every(f => !initial.includes(f)) ? "all lazy" : "IN THE INITIAL GRAPH"}`);
  for (const sig of COMPOSER_SIGNATURES) if (!all.some(f => read(f).includes(sig))) failures.push(`the AI Full Exam Composer signature "${sig}" was not found in any chunk — the signature list is stale`);
  const composerChunks = all.filter(f => COMPOSER_SIGNATURES.some(s => read(f).includes(s)));
  console.log(`AI Full Exam Composer payload found in: ${composerChunks.join(", ") || "(none)"} — ${composerChunks.every(f => !initial.includes(f)) ? "all lazy" : "IN THE INITIAL GRAPH"}`);
  for (const sig of PRESENTATION_SIGNATURES) if (!all.some(f => read(f).includes(sig))) failures.push(`the presentation / rich-content signature "${sig}" was not found in any chunk — the signature list is stale`);
  const presentationChunks = all.filter(f => PRESENTATION_SIGNATURES.some(s => read(f).includes(s)));
  console.log(`Presentation / rich-content engine payload found in: ${presentationChunks.join(", ") || "(none)"} — ${presentationChunks.every(f => !initial.includes(f)) ? "all lazy" : "IN THE INITIAL GRAPH"}`);
  // Phase 20D.1 — CSS growth is measured separately (reported, not budgeted): the initial stylesheet(s) linked by index.html and the lazy
  // presentation / rich-content stylesheets (chunk CSS named after their owning lazy module).
  const indexHtml = fs.readFileSync(path.join(dist, "index.html"), "utf8");
  const initialCss = [...indexHtml.matchAll(/<link[^>]+href="\/assets\/([^"]+\.css)"/g)].map(m => m[1]);
  const cssGz = list => list.reduce((n, f) => n + zlib.gzipSync(fs.readFileSync(path.join(assets, f)), { level: 9 }).length, 0);
  const presentationCss = fs.readdirSync(assets).filter(f => f.endsWith(".css") && /^(PresentationRoot|RichContentRenderer|RichPrompt|PresentationStudio|RichContentEditor)-/.test(f));
  console.log(`CSS: initial ${initialCss.length} file(s) ${kb(cssGz(initialCss))} KB gzip; presentation / rich-content (lazy) ${presentationCss.length} file(s) ${kb(cssGz(presentationCss))} KB gzip`);
  const compositeChunks = all.filter(f => COMPOSITE_SIGNATURES.some(s => read(f).includes(s)));
  if (!compositeChunks.length) failures.push("the composite question payload (renderer / editor / review / strict authority) was not found in any chunk — the signature list is stale");
  console.log(`Composite question payload found in: ${compositeChunks.join(", ") || "(none)"} — ${compositeChunks.every(f => !initial.includes(f)) ? "all lazy" : "IN THE INITIAL GRAPH"}`);
  const smartSimChunks = all.filter(f => SMARTSIM_SIGNATURES.some(s => read(f).includes(s)));
  if (!smartSimChunks.length) failures.push("the trusted SmartSim / network topology payload (workspace / editor / review / connectivity engine) was not found in any chunk — the signature list is stale");
  console.log(`Trusted SmartSim / network topology payload found in: ${smartSimChunks.join(", ") || "(none)"} — ${smartSimChunks.every(f => !initial.includes(f)) ? "all lazy" : "IN THE INITIAL GRAPH"}`);
  const visualQuestionChunks = all.filter(f => VISUAL_SIGNATURES.some(s => read(f).includes(s)));
  if (!visualQuestionChunks.length) failures.push("the visual question payload (canvas / region editor / review) was not found in any chunk — the signature list is stale");
  console.log(`Visual question payload found in: ${visualQuestionChunks.join(", ") || "(none)"} — ${visualQuestionChunks.every(f => !initial.includes(f)) ? "all lazy" : "IN THE INITIAL GRAPH"}`);
  const openResponseChunks = all.filter(f => OPEN_RESPONSE_SIGNATURES.some(s => read(f).includes(s)));
  if (!openResponseChunks.length) failures.push("the open-response / rubric payload (editor / grading panel / student view / engine) was not found in any chunk — the signature list is stale");
  console.log(`Open-response + rubric payload found in: ${openResponseChunks.join(", ") || "(none)"} — ${openResponseChunks.every(f => !initial.includes(f)) ? "all lazy" : "IN THE INITIAL GRAPH"}`);
  const parametricChunks = all.filter(f => PARAMETRIC_SIGNATURES.some(s => read(f).includes(s)));
  console.log(`Parametric engine / question payload found in: ${parametricChunks.join(", ") || "(none)"} — ${parametricChunks.every(f => !initial.includes(f)) ? "all lazy" : "IN THE INITIAL GRAPH"}`);
  const clozeChunks = all.filter(f => CLOZE_SIGNATURES.some(s => read(f).includes(s)));
  console.log(`Inline cloze / AI authoring payload found in: ${clozeChunks.join(", ") || "(none)"} — ${clozeChunks.every(f => !initial.includes(f)) ? "all lazy" : "IN THE INITIAL GRAPH"}`);
  const netcliChunks = all.filter(f => NETCLI_SIGNATURES.some(s => read(f).includes(s)));
  console.log(`Network CLI simulator payload found in: ${netcliChunks.join(", ") || "(none)"} — ${netcliChunks.every(f => !initial.includes(f)) ? "all lazy" : "IN THE INITIAL GRAPH"}`);
  const codingChunks = all.filter(f => CODING_SIGNATURES.some(s => read(f).includes(s)));
  console.log(`Coding editor payload found in: ${codingChunks.join(", ") || "(none)"} — ${codingChunks.every(f => !initial.includes(f)) ? "all lazy" : "IN THE INITIAL GRAPH"}`);
  // Phase 17F-C1 — the professional editor engine: present, lazy twice over (initial graph + coding chunk closure), worker separate,
  // no completion machinery anywhere, no CDN anywhere.
  const monacoChunks = all.filter(f => MONACO_SIGNATURES.filter(s => read(f).includes(s)).length >= 2);
  if (!monacoChunks.length) failures.push("no Monaco engine chunk was emitted (is src/coding/editor/monacoEngine.ts still imported by the editor engine loader?)");
  for (const f of monacoChunks) if (initial.includes(f)) failures.push(`${f} (initial) is the Monaco engine chunk — it must stay behind the coding editor's dynamic edge`);
  // Phase 19F — the coding@3 locked-template renderer is a third coding root: it must be emitted and must not reach Monaco statically either.
  const codingRoots = all.filter(f => /^(CodingResponse|CodingQuestionEditor|CodingTemplateResponse)-[^.]+\.js$/.test(f));
  if (codingRoots.length < 3) failures.push("the CodingResponse-*.js / CodingQuestionEditor-*.js / CodingTemplateResponse-*.js lazy chunks were not all emitted");
  const codingClosure = codingRoots.length ? staticClosure(dist, codingRoots) : [];
  for (const f of monacoChunks) if (codingClosure.includes(f)) failures.push(`${f} is statically reachable from the coding question chunks (${codingRoots.join(", ")}) — the engine must load through import() only`);
  const codingDynamic = new Set(codingClosure.flatMap(f => dynamicEdges(dist, f)));
  for (const f of monacoChunks) if (!codingDynamic.has(f)) failures.push(`${f} (Monaco engine) is not behind a dynamic edge of the coding question chunks`);
  const workerChunks = all.filter(f => /^editor\.worker-[^.]+\.js$/.test(f));
  if (!workerChunks.length) failures.push("no editor.worker-*.js file was emitted (the Monaco editor worker must be a separate, same-origin Vite worker)");
  for (const f of workerChunks) if (initial.includes(f) || codingClosure.includes(f)) failures.push(`${f} (editor worker) is part of a static graph`);
  const gzOf = f => zlib.gzipSync(fs.readFileSync(path.join(assets, f)), { level: 9 }).length;
  // L4 — completion: the C# studio's suggest list only, never where an exam's coding question can reach (any edge, any depth)
  const carriers = all.map(f => ({ file: f, signatures: COMPLETION_SIGNATURES.filter(s => read(f).includes(s)) })).filter(c => c.signatures.length);
  const codingReach = codingRoots.length ? everythingReachable(dist, codingRoots, initial) : [];
  failures.push(...completionFailures({ carriers, initial, codingReach, dynamicTargets }));
  console.log(`C# studio completion (L4): ${carriers.map(c => `${c.file} (${kb(gzOf(c.file))} KB gzip)`).join(", ") || "(missing)"} — ${carriers.every(c => !initial.includes(c.file) && !codingReach.includes(c.file)) ? "unreachable from an exam's coding question (" + codingReach.length + " chunks checked)" : "REACHABLE FROM AN EXAM"}`);
  for (const f of all) {
    const src = read(f);
    const external = EXTERNAL_ASSET_SIGNATURES.filter(s => src.includes(s));
    if (external.length) failures.push(`${f} references an external asset host (${external.join(", ")}) — editor assets are served by SmartAssess only`);
  }
  const langChunks = all.filter(f => /^(python|java|csharp)-[^.]+\.js$/.test(f));
  console.log(`Monaco engine chunk: ${monacoChunks.map(f => `${f} (${kb(gzOf(f))} KB gzip)`).join(", ") || "(missing)"} — ${monacoChunks.every(f => !initial.includes(f) && !codingClosure.includes(f)) ? "lazy behind the coding editor's dynamic edge" : "STATICALLY REACHABLE"}`);
  console.log(`Monaco language grammars: ${langChunks.map(f => `${f} (${kb(gzOf(f))} KB gzip)`).join(", ") || "(none)"}; editor worker: ${workerChunks.map(f => `${f} (${kb(gzOf(f))} KB gzip)`).join(", ") || "(missing)"}`);
  console.log(`Coding question chunks static closure (beyond the initial graph): ${codingClosure.filter(f => !initial.includes(f)).length} files, ${kb(codingClosure.filter(f => !initial.includes(f)).reduce((n, f) => n + gzOf(f), 0))} KB gzip — no Monaco, no worker`);
  const chartChunks = all.filter(f => CHART_SIGNATURES.filter(s => read(f).includes(s)).length >= 3);
  console.log(`Chart.js payload found in: ${chartChunks.join(", ") || "(none)"} — ${chartChunks.every(f => !initial.includes(f)) ? "all lazy" : "IN THE INITIAL GRAPH"}`);
  console.log(`Teacher Dashboard chunk: ${dashboardChunks.join(", ") || "(missing)"}`);
  console.log(`Teacher Platform chunk: ${platformChunks.join(", ") || "(missing)"}`);
  console.log(`Student Portal chunk: ${portalChunks.join(", ") || "(missing)"}`);

  // Phase 8E-6 — learning visuals stay OUT of the startup graph and out of the Reader's first chunk graph, and ship as
  // several small lazy group chunks reachable only through the Reader's dynamic edges.
  const implCount = f => (read(f).match(VISUAL_IMPL_SIGNATURE) || []).length;
  const readerRoots = all.filter(f => /^LearningReaderWithTraining-[^.]+\.js$/.test(f));
  if (!readerRoots.length) failures.push("no LearningReaderWithTraining-*.js lazy chunk was emitted (is the Learning Reader imported statically?)");
  const readerClosure = readerRoots.length ? staticClosure(dist, readerRoots) : [];
  for (const f of initial) if (implCount(f)) failures.push(`${f} (initial) carries ${implCount(f)} learning visual implementation(s)`);
  for (const f of readerClosure) if (implCount(f)) failures.push(`${f} (first Reader load) carries ${implCount(f)} learning visual implementation(s) — the registry must stay lazy`);
  const visualChunks = all.filter(f => implCount(f) > 0 && !initial.includes(f) && !readerClosure.includes(f));
  const shipped = visualChunks.reduce((n, f) => n + implCount(f), 0);
  const readerDynamic = new Set(readerRoots.flatMap(f => dynamicEdges(dist, f)));
  const unreachable = visualChunks.filter(f => !readerDynamic.has(f));
  const biggest = Math.max(0, ...visualChunks.map(implCount));
  if (shipped < REGISTERED_VISUALS_MIN) failures.push(`only ${shipped} learning visual implementations are shipped in lazy chunks (registry has ${REGISTERED_VISUALS_MIN})`);
  if (visualChunks.length < VISUAL_GROUP_MIN_CHUNKS) failures.push(`learning visuals are packed into ${visualChunks.length} chunk(s) — the trusted per-module grouping emits ≥ ${VISUAL_GROUP_MIN_CHUNKS}`);
  if (biggest > VISUAL_GROUP_MAX_IMPLS) failures.push(`a learning visual chunk carries ${biggest} implementations (max ${VISUAL_GROUP_MAX_IMPLS}) — that is the eager all-visuals design again`);
  if (unreachable.length) failures.push(`learning visual chunk(s) not behind a dynamic edge of the Reader chunk: ${unreachable.join(", ")}`);
  // 791381s Phase 8B-2 — the NETWORK LAB: the curriculum simulator (networkTopology@2 workspace + engines) reaches the Reader ONLY
  // through the lab chunk's dynamic edge — never in the Reader's first-load graph — and the lab chunk never carries the whole
  // trusted-sim plugin set (it imports the workspace directly).
  for (const f of readerClosure) { const hit = SMARTSIM_SIGNATURES.filter(sig => read(f).includes(sig)); if (hit.length) failures.push(`${f} (first Reader load) carries the network simulator (${hit.join(", ")}) — the lab must stay lazy`); }
  const labChunks = all.filter(f => /^NetworkLabActivity-[^.]+\.js$/.test(f));
  if (!labChunks.length) failures.push("no NetworkLabActivity-*.js lazy chunk was emitted (is the network lab registered behind an import() thunk?)");
  for (const f of labChunks) if (initial.includes(f) || readerClosure.includes(f)) failures.push(`${f} (the network lab) is part of a static graph — it must load through import() only`);
  const labClosure = labChunks.length ? staticClosure(dist, labChunks) : [];
  const pluginSet = labClosure.filter(f => /^trustedSimPlugins-[^.]+\.js$/.test(f));
  if (pluginSet.length) failures.push(`the network lab statically reaches the whole trusted-sim plugin set (${pluginSet.join(", ")})`);
  console.log(`Network lab chunk: ${labChunks.join(", ") || "(missing)"} — static closure ${labClosure.filter(f => !initial.includes(f)).length} files, ${kb(labClosure.filter(f => !initial.includes(f)).reduce((n, f) => n + zlib.gzipSync(fs.readFileSync(path.join(assets, f)), { level: 9 }).length, 0))} KB gzip; none in the Reader's first load`);
  // 791381s Phase 8C-2 — the ADVANCED exam item: its view (the student exam's question card and every registered renderer) reaches the
  // Reader ONLY through the card's dynamic edge — never in the Reader's first-load graph.
  const examItemChunks = all.filter(f => /^ExamItemView-[^.]+\.js$/.test(f));
  if (!examItemChunks.length) failures.push("no ExamItemView-*.js lazy chunk was emitted (is the exam-item view behind React.lazy?)");
  for (const f of examItemChunks) if (initial.includes(f) || readerClosure.includes(f)) failures.push(`${f} (the exam-item view) is part of a static graph — it must load through import() only`);
  for (const f of readerClosure) if (/^StudentQuestionCard-[^.]+\.js$/.test(f)) failures.push(`${f} (the student question card) is in the Reader's first-load graph — exam items must stay lazy`);
  console.log(`Exam-item view chunk: ${examItemChunks.join(", ") || "(missing)"} — none in the Reader's first load`);
  // 899371 enrichment P11 — the animated scene engine (animation / csharp-scene / v1): ONE lazy chunk, never in the initial or the
  // Reader's first-load graph, within its 8 KB gzip budget (plan §7.3: every scene is data, the engine is small).
  const sceneChunks = all.filter(f => /^CSharpSceneActivity-[^.]+\.js$/.test(f));
  if (sceneChunks.length !== 1) failures.push(`expected ONE CSharpSceneActivity-*.js lazy chunk, found ${sceneChunks.length}`);
  for (const f of sceneChunks) {
    if (initial.includes(f) || readerClosure.includes(f)) failures.push(`${f} (the scene engine) is part of a static graph — it must load through import() only`);
    const gz = zlib.gzipSync(fs.readFileSync(path.join(assets, f)), { level: 9 }).length / 1024;
    if (gz > SCENE_ENGINE_GZIP_BUDGET_KB) failures.push(`the scene engine ${f} is ${gz.toFixed(1)} KB gzip — over its ${SCENE_ENGINE_GZIP_BUDGET_KB} KB budget`);
    console.log(`Scene engine chunk: ${f} (${gz.toFixed(1)} KB gzip, budget ${SCENE_ENGINE_GZIP_BUDGET_KB}) — lazy, none in the Reader's first load`);
  }
  const readerGz = readerClosure.filter(f => !initial.includes(f)).reduce((n, f) => n + zlib.gzipSync(fs.readFileSync(path.join(assets, f)), { level: 9 }).length, 0);
  console.log(`Learning Reader first-load graph (beyond the initial graph): ${readerClosure.filter(f => !initial.includes(f)).length} files, ${kb(readerGz)} KB gzip, 0 visual implementations required`);
  console.log(`Learning visuals: ${shipped} implementations in ${visualChunks.length} lazy group chunks (largest ${biggest}), all behind Reader dynamic edges`);
  const bodyChunks = findModuleBodyChunks(dist);
  if (bodyChunks.length) failures.push(`learning module bodies are shipped as public assets in: ${bodyChunks.join(", ")} — they must come from /api/learning-content only`);
  console.log(`Learning module bodies in emitted chunks: ${bodyChunks.length} (served by the API after the publication check)`);
  // Phase L.7 — learning content budgets.
  const gzKbOf = f => zlib.gzipSync(fs.readFileSync(path.join(assets, f)), { level: 9 }).length / 1024;
  const content = { readerFirstLoad: readerGz / 1024, manifest: findManifestChunks(dist).map(f => ({ file: f, kb: gzKbOf(f) })), visuals: visualChunks.map(f => ({ file: f, kb: gzKbOf(f) })) };
  failures.push(...learningContentFailures(content));
  const visualsKb = content.visuals.reduce((n, c) => n + c.kb, 0), largestVisualKb = Math.max(0, ...content.visuals.map(c => c.kb));
  console.log(`Learning content (gzip): Reader first load ${content.readerFirstLoad.toFixed(1)} KB (budget ${LEARNING_BUDGETS_KB.readerFirstLoad}); manifest ${content.manifest.map(c => c.kb.toFixed(1)).join(" + ") || "—"} KB (budget ${LEARNING_BUDGETS_KB.manifest}); visuals ${visualsKb.toFixed(1)} KB in ${content.visuals.length} chunks (budget ${LEARNING_BUDGETS_KB.visualsTotal}), largest ${largestVisualKb.toFixed(1)} KB (budget ${LEARNING_BUDGETS_KB.visualGroup})`);

  // Phase 11C — student rank / stage image weight.
  const visuals = checkStudentVisualAssets({ root: path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), dist });
  for (const line of visuals.report) console.log(line);
  failures.push(...visuals.failures);

  // Phase 21E.3 — in-place chunk recovery facts.
  const recovery = checkChunkRecovery(dist, path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src"));
  for (const line of recovery.report) console.log(line);
  failures.push(...recovery.failures);

  if (failures.length) { console.error("\nBUNDLE GUARD FAILED:\n - " + failures.join("\n - ")); process.exit(1); }
  console.log("bundle guard passed");
}

// Run as a script (npm run check:bundle); importing the module (tests) only exposes its checks. Review fix 2: compared by real
// path, so running it through a symlinked directory still runs the checks (a plain path comparison silently skipped them).
const realOf = p => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
if (process.argv[1] && realOf(path.resolve(process.argv[1])) === realOf(fileURLToPath(import.meta.url))) main();
