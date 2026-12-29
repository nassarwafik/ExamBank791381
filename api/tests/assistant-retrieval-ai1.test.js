import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  INDEX_FORMAT, DATA_DIR, MAX_PASSAGE_CHARS, TARGET_PASSAGE_CHARS, EXPLAINED_BLOCKS, NOTE_BLOCKS, DEFAULT_K, MAX_K, MAX_QUERY_CHARS,
  blockText, pagePassages, buildIndex, courseIndex, courseIds, readCourseModules, searchPassages, scopeKeys, indexStats,
  SOLUTION_LABELS, WORKED_EXAMPLE_LABELS, EXERCISE_BLOCKS, STATEMENT_BOOST, isSolutionLabel, solutionBlocks, pageSolutionBlocks, solutionCut, cachedCourseCount,
} from "../src/lib/assistant/retrieval-index.js";
import { foldText, tokenize, looseTerms, wawCompanions } from "../src/lib/assistant/retrieval-text.js";
import { normalizeSearchText as sharedFold } from "../src/lib/shared-finalization/learning/content/searchNormalize.js";
import { normalizeSearchText as readerFold } from "../../src/learning/content/searchProvider";
import { ASSISTANT_INDEX_MARKER, checkAssistantIndexNotPublic } from "../../scripts/check-protected-assets.mjs";

// AI1 (H7-1, docs/enterprise-assistant-retrieval-ai1.md) — the student assistant's retrieval index: a pure, deterministic keyword
// search over the learning books' module bodies, inside the API. No route, no provider, no student-facing change. It never decides
// entitlement: it searches only the (course, module) pairs its caller passes. FAIL-FIRST: on the baseline (e3d09f0a) the modules do not
// exist, so every test here fails at import.

const ROOT = path.resolve(__dirname, "../..");
const REAL_MODULES = Object.fromEntries(courseIds().map(c => [c, readCourseModules(DATA_DIR, c).map(m => m.moduleId)]));
const wholeCourse = c => [{ courseId: c, moduleIds: REAL_MODULES[c] }];

// Synthetic books (TEST data only).
const text = (id, t) => ({ id, type: "text", spans: [{ text: t }] });
const page = (id, title, blocks, keywords = []) => ({ id, title, keywords, blocks });
const mod = (courseId, moduleId, pages) => ({ courseId, moduleId, module: { id: moduleId, title: "وحدة " + moduleId, lessons: [{ id: moduleId + "-l01", title: "درس", pages }] } });
const BOOKS = {
  A: buildIndex([
    mod("A", "A-m1", [page("A-m1-p1", "الشبكات", [text("b1", "الراوتر يوجّه الحزم بين الشبكات."), text("b2", "السويتش يوصل الأجهزة داخل الشبكة.")])]),
    mod("A", "A-m2", [page("A-m2-p1", "التوجيه", [text("b1", "ذكر OSPF مرة واحدة مع الراوترات في area 0.")])]),
  ]),
  B: buildIndex([mod("B", "B-m1", [page("B-m1-p1", "بروتوكول OSPF", [text("b1", "بروتوكول OSPF: بروتوكول توجيه ديناميكي، و OSPF يتبادل المسارات.")])])]),
};
const synthetic = { courseIndex: c => BOOKS[c] || null };

describe("AI1 text rules — one folding for the books and the questions", () => {
  it.each([
    ["الشَّبكة", "الشبكه"], ["إدارة", "ادارة"], ["آلات", "الات"], ["أمان", "امان"], ["ٱلشبكة", "الشبكة"],
    ["مستشفى", "مستشفي"], ["مَدْرَسَة", "مدرسه"], ["الشـبـكة", "الشبكة"], ["تَعْلِيمٌ", "تعليم"],
  ])("%s and %s give the same terms (alef, taa marbuta, alef maqsura, tashkeel, tatweel)", (a, b) => {
    expect(tokenize(a)).toEqual(tokenize(b));
    expect(tokenize(a).length).toBe(1);
  });

  it("Arabic-Indic and Eastern Arabic-Indic digits become ASCII digits", () => {
    expect(tokenize("٣ ٤٥ ۱۲ ٧٫٥")).toEqual(["3", "45", "12", "7.5", "7", "5"]);
    expect(tokenize("العنوان ١٩٢.١٦٨.١.١")).toContain("192.168.1.1");
    expect(foldText("القناع /٢٤")).toBe(foldText("القناع /24"));
  });

  it("the definite article and its attached forms meet the bare word, and plurals meet their singular", () => {
    const base = tokenize("شبكة");
    for (const w of ["الشبكة", "والشبكة", "بالشبكة", "للشبكة", "كالشبكة", "فالشبكة", "شبكات", "الشبكات"]) expect(tokenize(w), w).toEqual(base);
    expect(tokenize("ال")).toEqual([]);            // a lone article is no term
    expect(tokenize("عددًا")).toEqual(tokenize("عدد"));    // accusative tanween alef
    expect(tokenize("مجموعهما")).toEqual(tokenize("مجموع")); // attached pronoun
  });

  it("Latin, code and Cisco command tokens stay searchable", () => {
    expect(tokenize("show ip route")).toEqual(["show", "ip", "route"]);
    expect(tokenize("no shutdown")).toEqual(["no", "shutdown"]);
    expect(tokenize("ping 8.8.8.8")).toEqual(["ping", "8.8.8.8", "8"]);       // a repeated part counts once
    expect(tokenize("C#")).toEqual(["c#"]);
    expect(tokenize("C++")).toEqual(["c++"]);
    expect(tokenize("Console.WriteLine")).toEqual(["console.writeline", "console", "writeline"]);
    expect(tokenize("SELECT * FROM Persons WHERE x > 1 AND b IN (2) OR NOT c")).toEqual(["select", "from", "person", "where", "x", "1", "and", "b", "in", "2", "or", "not", "c"]);
    expect(tokenize("switchport access vlan 10")).toEqual(["switchport", "access", "vlan", "10"]);
    expect(tokenize("interface range f0/1-10")).toEqual(["interface", "range", "f0/1-10", "f0", "1", "10"]);
    expect(tokenize("192.168.1.0/24")).toEqual(["192.168.1.0/24", "192", "168", "1", "0", "24"]);
    expect(tokenize("بـVLAN")).toEqual(["vlan"]);                           // Arabic prefix cut from the Latin word
    expect(tokenize("IPv4.")).toEqual(["ipv4"]);                            // a sentence dot is not part of the token
  });

  it("the books' Arabic search normalization is the reader's, byte for byte (shared build, no second implementation)", () => {
    for (const s of ["الشَّبكة", "إلى", "مَدْرَسَة", "IPv4 /24", "«ما هو VTP؟»", "الـشبكة", "\u2066C#\u2069", "فتى، آلات؛ أمان!"]) {
      expect(sharedFold(s), s).toBe(readerFold(s));
    }
    const src = fs.readFileSync(path.join(ROOT, "api/src/lib/assistant/retrieval-text.js"), "utf8");
    expect(src).toContain('require("../shared-finalization/learning/content/searchNormalize")');
  });

  it("loose companions meet a verb with its stem, and a question cannot inject a loose or strict term by hand", () => {
    expect(looseTerms(tokenize("يقلب"))).toEqual(looseTerms(tokenize("قلب")));
    expect(looseTerms(tokenize("تفحص"))).toEqual(looseTerms(tokenize("فحص")));
    expect(looseTerms(tokenize("show ip"))).toEqual([]);                     // Latin terms have no loose companion
    expect(tokenize("~قلب")).toEqual(tokenize("قلب"));                       // «~» is not a token character
  });
});

describe("AI1 passages — bounded text, stable ids, explanation only", () => {
  it("exercise blocks and launchers are never indexed, and no block's config is read", () => {
    for (const type of ["practice", "practice-table", "exam-item", "library-training"]) {
      expect(blockText({ id: "x", type, question: { prompt: "zzsecretzz" }, title: "zzsecretzz", label: "zzsecretzz" })).toBe("");
    }
    expect(blockText({ id: "s", type: "simulation", title: "محاكي", description: "وصف", config: { answer: "zzsecretzz" }, fallback: { text: "بديل" } })).toBe("محاكي\nوصف\nبديل");
    const ix = buildIndex([mod("C", "C-m1", [page("C-m1-p1", "صفحة", [
      text("b1", "نص عادي"),
      { id: "q1", type: "practice", question: { kind: "multipleChoice", prompt: "zzsecretzz" }, serverCheck: true },
      { id: "s1", type: "simulation", title: "محاكي", config: { reference: "zzsecretzz" } },
    ])])]);
    expect(searchPassages("zzsecretzz", [{ courseId: "C", moduleIds: ["C-m1"] }], { courseIndex: () => ix })).toEqual([]);
    expect(ix.passages.every(p => !p.text.includes("zzsecretzz"))).toBe(true);
  });

  it("a long block is cut into pieces of at most MAX_PASSAGE_CHARS with stable suffixed ids", () => {
    const long = Array.from({ length: 120 }, (_, i) => "جملة رقم " + i + " عن الشبكة.").join(" ");
    expect(long.length).toBeGreaterThan(2 * MAX_PASSAGE_CHARS);
    const out = pagePassages(page("P", "t", [text("intro", "مقدمة"), text("big", long), text("tail", "خاتمة")]));
    expect(out.length).toBeGreaterThanOrEqual(4);
    for (const p of out) expect(p.text.length).toBeLessThanOrEqual(MAX_PASSAGE_CHARS);
    expect(out.map(p => p.blockId)).toEqual(["intro", "big", ...out.slice(2, -1).map((_, i) => "big~" + (i + 2)), "tail"]);
    expect(out.map(p => p.text).join(" ").replace(/\s+/g, " ")).toContain("جملة رقم 119 عن الشبكة.");
  });

  it("every passage of the deployed books is bounded, uniquely identified and belongs to its course and module", () => {
    const ids = new Set();
    for (const c of courseIds()) {
      const ix = courseIndex(c);
      expect(ix.format).toBe(INDEX_FORMAT);
      for (const p of ix.passages) {
        expect(p.text.length).toBeGreaterThan(0);
        expect(p.text.length).toBeLessThanOrEqual(MAX_PASSAGE_CHARS);
        expect(p.courseId).toBe(c);
        expect(REAL_MODULES[c]).toContain(p.moduleId);
        expect(p.id.startsWith(c + "/" + p.pageId + "/")).toBe(true);
        expect(ids.has(p.id)).toBe(false);
        ids.add(p.id);
      }
    }
    expect(ids.size).toBeGreaterThan(2000);
  });

  it("results carry the citation fields and a bounded text", () => {
    const [top] = searchPassages("ما هو عنوان MAC؟", wholeCourse("791381"));
    expect(Object.keys(top).sort()).toEqual(["blockId", "courseId", "lessonId", "lessonTitle", "moduleId", "moduleTitle", "pageId", "pageTitle", "passageId", "score", "source", "text"].sort());
    expect(top.courseId).toBe("791381");
    expect(top.passageId).toBe(top.courseId + "/" + top.pageId + "/" + top.blockId);
    expect(top.text.length).toBeLessThanOrEqual(MAX_PASSAGE_CHARS);
    expect(top.score).toBeGreaterThan(0);
  });
});

describe("AI1 entitlement boundary — the caller's scope is the only scope", () => {
  it("a course that is not passed never appears, even when it would score highest", () => {
    const both = searchPassages("بروتوكول OSPF", [{ courseId: "A", moduleIds: ["A-m1", "A-m2"] }, { courseId: "B", moduleIds: ["B-m1"] }], synthetic);
    expect(both[0].courseId).toBe("B");                                     // B is the best match when it IS entitled
    const onlyA = searchPassages("بروتوكول OSPF", [{ courseId: "A", moduleIds: ["A-m1", "A-m2"] }], synthetic);
    expect(onlyA.length).toBeGreaterThan(0);
    expect(onlyA.every(p => p.courseId === "A")).toBe(true);
  });

  it("entitlement is per module: a module that is not passed never appears", () => {
    const r = searchPassages("بروتوكول OSPF الراوتر", [{ courseId: "A", moduleIds: ["A-m1"] }], synthetic);
    expect(r.length).toBeGreaterThan(0);
    expect(r.every(p => p.moduleId === "A-m1")).toBe(true);
    expect(searchPassages("OSPF area", [{ courseId: "A", moduleIds: ["A-m1"] }], synthetic)).toEqual([]);
  });

  it("out-of-scope content does not change a score or a ranking (statistics are the scoped modules' only)", () => {
    const scope = [{ courseId: "A", moduleIds: ["A-m1", "A-m2"] }];
    const withB = searchPassages("بروتوكول OSPF الراوتر", scope, synthetic);
    const withoutB = searchPassages("بروتوكول OSPF الراوتر", scope, { courseIndex: c => (c === "A" ? BOOKS.A : null) });
    expect(withB).toEqual(withoutB);
    // The same on the deployed books: a course's results are identical whether or not other courses are loaded.
    const q = "كيف يعمل بروتوكول DHCP؟";
    expect(searchPassages(q, wholeCourse("791381"), { courseIndex: c => (c === "791381" ? courseIndex(c) : null) })).toEqual(searchPassages(q, wholeCourse("791381")));
  });

  it("a module that is not passed does not change a score either: scope A-m1 scores exactly as a book holding only A-m1", () => {
    const onlyM1 = buildIndex([mod("A", "A-m1", [page("A-m1-p1", "الشبكات", [text("b1", "الراوتر يوجّه الحزم بين الشبكات."), text("b2", "السويتش يوصل الأجهزة داخل الشبكة.")])])]);
    const q = "الراوتر والسويتش في الشبكات";
    const scoped = searchPassages(q, [{ courseId: "A", moduleIds: ["A-m1"] }], synthetic);
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped).toEqual(searchPassages(q, [{ courseId: "A", moduleIds: ["A-m1"] }], { courseIndex: c => (c === "A" ? onlyM1 : null) }));
  });

  it.each([
    ["no scope", undefined], ["a bare course id", "A"], ["a list of course ids", ["A"]], ["no module list", [{ courseId: "A" }]],
    ['"all" modules', [{ courseId: "A", moduleIds: "all" }]], ["no course id", [{ courseId: undefined, moduleIds: ["A-m1"] }]],
    ["an invalid module id", [{ courseId: "A", moduleIds: [undefined] }]], ["a path-like course id", [{ courseId: "../A", moduleIds: ["A-m1"] }]],
    ["an empty scope", []], ["an empty module list", [{ courseId: "A", moduleIds: [] }]],
    ["one malformed entry among good ones", [{ courseId: "A", moduleIds: ["A-m1"] }, { courseId: "B" }]],
  ])("%s is refused: nothing is searched (fail closed)", (_label, scope) => {
    expect(searchPassages("الراوتر OSPF", scope, synthetic)).toEqual([]);
  });

  it("scopeKeys accepts only explicit (course, module) pairs", () => {
    expect([...scopeKeys([{ courseId: "A", moduleIds: ["A-m1", "A-m2"] }, { courseId: "B", moduleIds: ["B-m1"] }])]).toEqual(["A/A-m1", "A/A-m2", "B/B-m1"]);
    expect(scopeKeys([{ courseId: 7, moduleIds: ["A-m1"] }])).toBeNull();
    expect(scopeKeys([{ courseId: "A", moduleIds: ["A-m1", undefined] }])).toBeNull();
    expect(scopeKeys([{ courseId: "A", moduleIds: ["A-m1", "../x"] }])).toBeNull();
    expect(scopeKeys([{ courseId: "../A", moduleIds: ["A-m1"] }])).toBeNull();
    expect(scopeKeys([{ courseId: undefined, moduleIds: ["A-m1"] }])).toBeNull();
    expect(scopeKeys({ courseId: "A", moduleIds: ["A-m1"] })).toBeNull();
  });

  it("a course or module the data does not have yields nothing and never throws", () => {
    expect(searchPassages("OSPF", [{ courseId: "Z", moduleIds: ["Z-m1"] }], synthetic)).toEqual([]);
    expect(searchPassages("OSPF", [{ courseId: "nosuchcourse", moduleIds: ["nosuchcourse-m01"] }])).toEqual([]);
    expect(courseIndex("nosuchcourse")).toBeNull();
    expect(courseIndex("../learning-check")).toBeNull();
  });

  it("on the deployed books every result lies in the scope, across every course and every reference question", () => {
    const set = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/assistant-retrieval-ai1-eval.json"), "utf8"));
    const courses = courseIds();
    for (const it of set.items) {
      const other = courses[(courses.indexOf(it.courseId) + 1) % courses.length];
      const half = REAL_MODULES[other].filter((_, i) => i % 2 === 0);
      const scope = [{ courseId: other, moduleIds: half }];
      for (const p of searchPassages(it.q, scope, { k: MAX_K })) {
        expect(p.courseId, it.id).toBe(other);
        expect(half, it.id).toContain(p.moduleId);
      }
    }
  });
});

describe("AI1 top-k and query bounds", () => {
  const scope = wholeCourse("791381");
  it("returns 3 passages by default; k is clamped to 1..MAX_K", () => {
    expect(DEFAULT_K).toBe(3);
    expect(searchPassages("VLAN Trunk", scope)).toHaveLength(3);
    expect(searchPassages("VLAN Trunk", scope, { k: 1 })).toHaveLength(1);
    expect(searchPassages("VLAN Trunk", scope, { k: 0 })).toHaveLength(1);
    expect(searchPassages("VLAN Trunk", scope, { k: 999 })).toHaveLength(MAX_K);
    expect(searchPassages("VLAN Trunk", scope, { k: 2.5 })).toHaveLength(DEFAULT_K);
  });

  it("is deterministic: the same question gives the same ranked passages and scores", () => {
    expect(searchPassages("ما هو بروتوكول DHCP", scope, { k: MAX_K })).toEqual(searchPassages("ما هو بروتوكول DHCP", scope, { k: MAX_K }));
    expect(indexStats(buildIndex(readCourseModules(DATA_DIR, "791283")))).toEqual(indexStats(buildIndex(readCourseModules(DATA_DIR, "791283"))));
  });

  it("an empty, stop-word-only or non-string question finds nothing; text past MAX_QUERY_CHARS is not read", () => {
    expect(searchPassages("", scope)).toEqual([]);
    expect(searchPassages("ما هو؟ كيف؟ the what", scope)).toEqual([]);
    expect(searchPassages(null, scope)).toEqual([]);
    expect(searchPassages({ toString: () => "VLAN" }, scope)).toEqual([]);
    const padded = "ـ".repeat(MAX_QUERY_CHARS) + " VLAN";
    expect(searchPassages(padded, scope)).toEqual([]);
  });
});

describe("AI1 isolation — API-only, no provider, no route, no client path", () => {
  const src = f => fs.readFileSync(path.join(ROOT, "api/src/lib/assistant", f), "utf8");
  const code = text => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");   // comments are prose, not reach
  const requires = f => [...src(f).matchAll(/require\("([^"]+)"\)/g)].map(m => m[1]).sort();

  it("the modules reach only the file system, the path helpers and the shared normalization (no network, no provider, no storage)", () => {
    expect(requires("retrieval-index.js")).toEqual(["./retrieval-text", "node:fs", "node:path"]);
    expect(requires("retrieval-text.js")).toEqual(["../shared-finalization/learning/content/searchNormalize"]);
  });

  it("the index reads the served module bodies only — never an answer key or another server-only index", () => {
    expect(path.relative(ROOT, DATA_DIR).split(path.sep).join("/")).toBe("api/src/data/learning-content");
    for (const f of ["retrieval-index.js", "retrieval-text.js"]) {
      expect(code(src(f))).not.toMatch(/learning-check|learning-study|learning-solve|learning-trace|learning-run|learning-pages|exam-library|content-assets|platform-storage/);
    }
  });

  // H7-3a RF1 (I3): the two allowed specifiers are stripped only WHOLE, from opening to closing quote of the same kind — a module whose
  // name merely starts like an allowed one (class-setting-retrieval) is still reach.
  const REACH = /lib\/assistant\/|assistant\/retrieval-|retrieval-index|retrieval-text|ASSISTANT_RETRIEVAL_INDEX/;
  const NOT_RETRIEVAL = /(["'`])\.\.\/lib\/assistant\/(?:class-setting|school-consent)\1/g;
  const routeReach = text => text.replace(NOT_RETRIEVAL, "");

  it("the route check strips exactly the two allowed specifiers, whole, and nothing that only starts like them", () => {
    for (const q of ['"', "'", "`"]) {
      expect(routeReach("require(" + q + "../lib/assistant/class-setting" + q + ")")).not.toMatch(REACH);
      expect(routeReach("require(" + q + "../lib/assistant/school-consent" + q + ")")).not.toMatch(REACH);
    }
    for (const evasion of [
      'require("../lib/assistant/class-setting-retrieval")', 'require("../lib/assistant/school-consent/../retrieval-index")',
      'require("../lib/assistant/class-setting.js/x")', "require('../lib/assistant/class-setting\")", 'require("../lib/assistant/class-access")',
      'require("../lib/assistant/exam-lock")', 'require("../lib/assistant/retrieval-index")'
    ]) expect(routeReach(evasion), evasion).toMatch(REACH);
  });

  it("no route but the student assistant's, and no web-app file, reaches the retrieval index", () => {
    const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? (e.name === "node_modules" ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]));
    const reach = REACH;
    // H7-3a: two routes import an assistant module that is NOT retrieval — the class switch and the school's consent
    // (lib/assistant/class-setting, lib/assistant/school-consent; their exact closures, without retrieval, are pinned in
    // assistant-guard-h73.test.js). Every other mention of an assistant module in a route still fails here.
    // H7-3b: the ONE route that searches the books is the student assistant (student-assistant.js), named here exactly; it searches
    // only the scope the class's entitlement gives (assistant-ask-route-h73b.test.js) and its imports are pinned in assistant-guard-h73.
    const reaching = [];
    for (const f of walk(path.join(ROOT, "api/src/functions"))) if (REACH.test(routeReach(code(fs.readFileSync(f, "utf8"))))) reaching.push(path.basename(f));
    expect(reaching).toEqual(["student-assistant.js"]);
    const student = code(fs.readFileSync(path.join(ROOT, "api/src/functions/student-assistant.js"), "utf8"));
    expect(student.match(/retrieval-index|retrieval-text|ASSISTANT_RETRIEVAL_INDEX/g)).toEqual(["retrieval-index"]);
    expect(student).toMatch(/searchPassages\(question, \[\{ courseId, moduleIds \}\], /);
    for (const f of walk(path.join(ROOT, "src")).filter(f => /\.(ts|tsx|js|mjs|cjs)$/.test(f))) expect(code(fs.readFileSync(f, "utf8")), f).not.toMatch(reach);
    for (const f of walk(path.join(ROOT, "public"))) expect(fs.readFileSync(f).includes(Buffer.from(INDEX_FORMAT)), f).toBe(false);
  });

  it("the build gate's marker is the index format, and the gate refuses the index or a module body in a public / built file", () => {
    expect(ASSISTANT_INDEX_MARKER).toBe(INDEX_FORMAT);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ai1-gate-"));
    try {
      const body = path.join(DATA_DIR, "791283", "791283-m01.json");
      const mk = (rel, bytes) => { const f = path.join(tmp, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, bytes); };
      mk("clean/index.html", "<!doctype html>");
      mk("dump/assets/index-abc.js", 'const i={format:"' + INDEX_FORMAT + '",passages:[]};');
      mk("copy/data/m.json", fs.readFileSync(body));
      // RF1 (review MEDIUM-1): the marker in ANY public file, a body copy under ANY name, and a copy of ANY body (the last module of
      // the last course, not only the first ones the walk meets).
      const lastCourse = courseIds().at(-1);
      const lastBody = path.join(DATA_DIR, lastCourse, readCourseModules(DATA_DIR, lastCourse).at(-1).moduleId + ".json");
      mk("dumpjson/data/index.json", JSON.stringify({ format: INDEX_FORMAT, passages: [] }));
      mk("dumphtml/page.html", "<!doctype html><script>window.i='" + INDEX_FORMAT + "'</script>");
      mk("renamed/m.txt", fs.readFileSync(body));
      mk("noext/LICENSE", fs.readFileSync(body));
      mk("lastbody/data/m.json", fs.readFileSync(lastBody));
      const learningContentDir = DATA_DIR;
      expect(checkAssistantIndexNotPublic({ learningContentDir, publicDirs: [path.join(tmp, "clean")] })).toEqual([]);
      const dump = checkAssistantIndexNotPublic({ learningContentDir, publicDirs: [path.join(tmp, "dump")] });
      expect(dump).toHaveLength(1);
      expect(dump[0]).toMatch(/carries the assistant retrieval index marker/);
      const copy = checkAssistantIndexNotPublic({ learningContentDir, publicDirs: [path.join(tmp, "copy")] });
      expect(copy).toHaveLength(1);
      expect(copy[0]).toMatch(/is the learning module body 791283[\\/]791283-m01\.json/);
      for (const dir of ["dumpjson", "dumphtml"]) {
        const found = checkAssistantIndexNotPublic({ learningContentDir, publicDirs: [path.join(tmp, dir)] });
        expect(found, dir).toHaveLength(1);
        expect(found[0], dir).toMatch(/carries the assistant retrieval index marker/);
      }
      for (const dir of ["renamed", "noext"]) {
        const found = checkAssistantIndexNotPublic({ learningContentDir, publicDirs: [path.join(tmp, dir)] });
        expect(found, dir).toHaveLength(1);
        expect(found[0], dir).toMatch(/is the learning module body 791283[\\/]791283-m01\.json/);
      }
      const last = checkAssistantIndexNotPublic({ learningContentDir, publicDirs: [path.join(tmp, "lastbody")] });
      expect(last).toHaveLength(1);
      expect(last[0]).toContain("is the learning module body " + path.join(lastCourse, path.basename(lastBody)));
      expect(checkAssistantIndexNotPublic({ learningContentDir: path.join(tmp, "clean"), publicDirs: [] })[0]).toMatch(/no learning module bodies/);
      expect(checkAssistantIndexNotPublic({ learningContentDir, publicDirs: [path.join(ROOT, "public")] })).toEqual([]);
      // `npm run build` runs the script's main block: it must apply this check to the same public and built folders.
      const gate = fs.readFileSync(path.join(ROOT, "scripts/check-protected-assets.mjs"), "utf8");
      const main = gate.slice(gate.indexOf("if (process.argv[1]"));
      expect(main).toContain('const publicDirs = [path.join(root, "public"), path.join(root, "dist")];');
      expect(main).toContain('.concat(checkAssistantIndexNotPublic({ learningContentDir: path.join(root, "api", "src", "data", "learning-content"), publicDirs }));');
      expect(JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).scripts.build).toContain("npm run check:protected-assets");
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
});

// RF1 — OWNER DECISION (2026-12-26): solution content is excluded from the assistant's index. «مثال للحل» answers, «الحل» windows and
// the published solutions of assignment / exam questions are not searched; explanations, worked examples that are not solutions and
// exercise statements are. The student still opens the solution in the reader; the assistant explains and points to the place.
describe("AI1 — a revision page is not a source", () => {
  it("a page marked `revision: true` gives no passage, and the lesson page that teaches the concept is still found", () => {
    const lesson = page("P1", "الحلقة", [text("a", "الحلقة تكرّر الجسم ما دام الشرط صحيحًا")]);
    lesson.blocks.push({ ...text("card", "المستوى: مبتدئ"), revision: true });   // a study aid on the page: skipped alone
    expect(pagePassages(lesson).map(p => p.text)).toEqual(["الحلقة تكرّر الجسم ما دام الشرط صحيحًا"]);
    const review = { ...page("P2", "خلاصة الحلقة", [text("b", "الحلقة تكرّر الجسم. خلاصة الحلقة")]), revision: true };
    const index = pages => buildIndex([{ courseId: "C", moduleId: "M", module: { id: "M", title: "وحدة", lessons: [{ id: "L", title: "درس", pages }] } }]);
    expect(index([lesson, review]).passages.map(p => p.pageId)).toEqual(["P1"]);
    expect(index([lesson, { ...review, revision: undefined }]).passages.map(p => p.pageId)).toEqual(["P1", "P2"]);
  });
});

describe("AI1 RF1 — solution content is never indexed (owner decision 2026-12-26)", () => {
  const code = (id, c) => ({ id, type: "code", code: c });
  const heading = (id, t) => ({ id, type: "heading", text: t });
  const callout = (id, title, t) => ({ id, type: "callout", title, spans: [{ text: t }] });
  const statement = { id: "s1", type: "example", mode: "practice", title: "مثال للحل", prompt: "اكتب برنامجًا يطبع مجموع عددين",
    steps: ["أ. استقبل عددين"], result: "SECRETRESULT", explanation: "SECRETEXPLANATION" };
  const SOLVED = page("X-m1-p1", "حلقات وجمل", [
    heading("h0", "الحلقة في سي شارب"), text("t0", "الحلقة تكرر الجمل."),
    statement, code("c1", "Console.WriteLine(SECRETANSWERCODE);"), callout("k1", "تتبّع الحل", "SECRETTRACE"),
    heading("h1", "خلاصة"), text("t1", "خلاصة الدرس تبقى في الفهرس."),
    heading("h2", "الحل المقترح: برنامج كامل"), code("c2", "SECRETPROGRAM();"), callout("k2", "فكرة الحل", "SECRETIDEA"),
    heading("h3", "تمرين للبيت"), text("t3", "تمرين البيت يبقى في الفهرس."),
    { id: "e3", type: "example", mode: "solved", title: "مثال محلول: الجمع", prompt: "مثال محلول يبقى", result: "نتيجة المثال المحلول تبقى" },
    { id: "e2", type: "example", mode: "solved", title: "الحل", prompt: "SECRETSOLVED" }, text("t7", "SECRETAFTERLABEL"),
  ]);
  const ASSIGNMENT = page("X-m1-p2", "وظيفة: مجموع المنازل", [
    statement, code("g1", "int GIVENCODE = 0;"),
    { id: "w1", type: "guided", guidedType: "ds-solution", title: "عرض الحل", steps: ["SECRETWINDOW"], result: "SECRETWINDOWRESULT" },
    text("t4", "SECRETAFTERWINDOW"),
  ]);
  const SOLUTION_PAGE = page("X-m1-p3", "حلّ السؤال 9: آلة الحل", [text("t5", "SECRETSOLUTIONPAGE")]);
  const TEACHING_PAGE = page("X-m1-p4", "الحل: البارامتر", [text("t6", "البارامتر يحل مشكلة التكرار ويبقى في الفهرس.")]);
  const WALKTHROUGH = page("X-m1-p5", "نحلّ معًا", [{ id: "r1", type: "guided", guidedType: "reveal", title: "نحلّ معًا: الجمع", steps: ["خطوة الشرح تبقى"] }]);
  const X = buildIndex([mod("X", "X-m1", [SOLVED, ASSIGNMENT, SOLUTION_PAGE, TEACHING_PAGE, WALKTHROUGH])]);
  const all = X.passages.map(p => p.text).join("\n");

  it("a synthetic book: every kind of solution block is left out, the statement and the teaching stay", () => {
    for (const secret of ["SECRETRESULT", "SECRETEXPLANATION", "SECRETANSWERCODE", "SECRETTRACE", "SECRETPROGRAM", "SECRETIDEA", "SECRETSOLVED",
      "SECRETWINDOW", "SECRETWINDOWRESULT", "SECRETAFTERWINDOW", "SECRETSOLUTIONPAGE", "SECRETAFTERLABEL"]) expect(all, secret).not.toContain(secret);
    for (const kept of ["الحلقة تكرر الجمل", "اكتب برنامجًا يطبع مجموع عددين", "أ. استقبل عددين", "خلاصة الدرس تبقى", "تمرين البيت يبقى",
      "مثال محلول يبقى", "نتيجة المثال المحلول تبقى", "GIVENCODE", "البارامتر يحل مشكلة التكرار", "خطوة الشرح تبقى"]) expect(all, kept).toContain(kept);
    expect(X.passages.some(p => p.pageId === "X-m1-p3")).toBe(false);
    expect(X.passages.some(p => p.pageId === "X-m1-p4")).toBe(true);
  });

  it("solutionBlocks names the reason of each excluded block; pagePassages counts them", () => {
    const sorted = m => [...m].sort((x, y) => x[0] - y[0]);
    expect(sorted(solutionBlocks(SOLVED.blocks))).toEqual([
      [3, "answerBeforeLabel"], [4, "solutionLabel"], [7, "solutionLabel"], [8, "inSolutionSection"], [9, "solutionLabel"],
      [13, "solutionLabel"], [14, "inSolutionSection"],
    ]);
    expect([...solutionBlocks(ASSIGNMENT.blocks)]).toEqual([[2, "solutionWindow"], [3, "inSolutionSection"]]);
    const tally = {};
    pagePassages(SOLUTION_PAGE, tally);
    pagePassages(SOLVED, tally);
    expect(tally).toEqual({ solutionPage: 1, answerBeforeLabel: 1, solutionLabel: 4, inSolutionSection: 2 });
    // a statement with no solution after it excludes nothing: the teaching page goes on.
    expect(solutionBlocks([statement, code("c", "x"), text("t", "y")]).size).toBe(0);
  });

  it("labels are whole words at the start of a heading or a title («الحلقة» and «حلول مقترحة للتمرين» are not labels)", () => {
    for (const label of ["الحل", "الحلّ:", "  الحل المقترح: برنامج كامل", "فكرة الحل", "تتبّع الحل", "حل السؤال 3", "حلّ سؤال 2", "حل المهمة"]) expect(isSolutionLabel(label), label).toBe(true);
    for (const other of ["الحلقة", "الحلقات المتداخلة", "مثال للحل", "نحل معًا", "ما الحل؟ نفكر معًا", "", null, 7]) expect(isSolutionLabel(other), String(other)).toBe(false);
    expect(SOLUTION_LABELS).toEqual(["الحل", "الحلول", "جرب الحل", "حل سؤال", "حل السؤال", "حل البند", "حل المهمه", "تتبع الحل", "فكره الحل", "خطه الحل", "الاجابه علي", "ما يفحص في الحل"]);
    expect(blockText(statement)).not.toContain("SECRET");
    expect(blockText({ ...statement, mode: "solved" })).toContain("SECRETRESULT");
  });

  it("PIN on the deployed books: no indexed passage holds the text of a solution block (and every kind of exclusion occurs)", () => {
    const tally = {};
    let pages = 0, checked = 0;
    for (const c of courseIds()) {
      for (const { module } of readCourseModules(DATA_DIR, c)) {
        for (const lesson of module.lessons) for (const pg of lesson.pages || []) {
          pages += 1;
          const blocks = Array.isArray(pg.blocks) ? pg.blocks : [];
          const indexed = pagePassages(pg, tally).map(p => p.text).join("\n");
          const solution = pageSolutionBlocks(pg);
          const keptText = blocks.filter((_, i) => !solution.has(i)).map(blockText).join("\n");
          blocks.forEach((b, i) => {
            // Checked independently of solutionBlocks too: a «الحل» window, or a heading / title that opens with a solution label.
            const structural = (b?.type === "guided" && b.guidedType === "ds-solution") || isSolutionLabel(b?.type === "heading" ? b.text : b?.title);
            if (structural) expect(solution.has(i), c + " " + pg.id + " block " + i).toBe(true);
            if (!solution.has(i)) return;
            const t = blockText(b);
            // a solution text that is not ALSO written in a kept block of the page (a given line repeated in the answer) must be absent.
            if (t.length >= 40 && !keptText.includes(t)) { checked += 1; expect(indexed.includes(t), c + " " + pg.id + " block " + i).toBe(false); }
          });
        }
      }
    }
    console.log(`[AI1 RF1 solutions] ${pages} pages · excluded blocks by reason ${JSON.stringify(tally)} · ${checked} solution texts checked absent`);
    for (const reason of ["solutionWindow", "solutionLabel", "inSolutionSection", "answerBeforeLabel", "solutionPage", "solvedQuestion"]) expect(tally[reason] || 0, reason).toBeGreaterThan(0);
    expect(checked).toBeGreaterThan(300);
  });
});

describe("AI1 RF1 — stemmer collisions, tie-breaking and bounds", () => {
  const terms = t => tokenize(t);
  it("a leading «و» is kept in the term: «وحدة» no longer meets «حد», «وقت» stays whole; «واجهة» meets «الواجهة»", () => {
    expect(terms("وحدة")).toEqual(["وحد"]);
    expect(terms("الوحدة")).toEqual(["وحد"]);
    expect(terms("حد")).toEqual(["حد"]);
    expect(terms("وقت")).toEqual(["وقت"]);
    expect(terms("وعدد")).toEqual(["وعدد"]);
    expect(terms("وسيط")).toEqual(terms("الوسيط"));
    expect(terms("واجهة")).toContain(terms("الواجهة")[0]);
    expect(terms("والشبكة")).toEqual(["شبك"]);
    // RF2: a book word is never read without its «و»; only a question's loose companion is (see the RF2 tests below).
    expect(terms("وشبكة")).toEqual(["وشبك"]);
    const W = buildIndex([mod("W", "W-m1", [page("W-m1-p1", "المنافذ", [text("b1", "الواجهة الفرعية تنقل الحزم.")]), page("W-m1-p2", "حدود", [text("b1", "حد أعلى للقيمة.")])])]);
    const sw = { courseIndex: c => (c === "W" ? W : null) };
    const scope = [{ courseId: "W", moduleIds: ["W-m1"] }];
    expect(searchPassages("واجهة", scope, { k: 3, ...sw }).map(r => r.pageId)).toEqual(["W-m1-p1"]);
    expect(searchPassages("وحدة", scope, { k: 3, ...sw })).toEqual([]);
  });

  it("«ان ين ون يه» need three letters left: «مكان» and «بيان» keep theirs; «لغات» still meets «لغة»", () => {
    expect(terms("مكان")).toEqual(["مكان"]);
    expect(terms("بيان")).toEqual(["بيان"]);
    expect(terms("المكان")).toEqual(["مكان"]);
    expect(terms("لغات")).toEqual(terms("لغة"));
    expect(terms("مبرمجين")).toEqual(terms("مبرمج"));
  });

  it("an article written apart with a tatweel («والـ VLAN», «بالـ IP») is a stop word; «the» is one too", () => {
    expect(terms("والـ VLAN")).toEqual(["vlan"]);
    expect(terms("بالـ IP")).toEqual(["ip"]);
    expect(terms("the router")).toEqual(["router"]);
  });

  it("a Latin plural «s» goes only from a word of 4+ letters: bus, ips, bits stay; routers → router; class stays", () => {
    expect(terms("bus ips bits routers class")).toEqual(["bus", "ips", "bits", "router", "class"]);
  });

  it("foldText drops the Markdown markers * and ` (evidence and passages compare as text)", () => {
    expect(foldText("**OSPF** و `show ip route`")).not.toMatch(/[*`]/);
    expect(foldText("a`b*c")).toBe(foldText("a b c"));
  });

  it("an id with a dot is refused (no path step out of the data folder)", () => {
    expect(scopeKeys([{ courseId: "a.b", moduleIds: ["m"] }])).toBeNull();
    expect(scopeKeys([{ courseId: "a", moduleIds: ["m.x"] }])).toBeNull();
    expect(scopeKeys([{ courseId: "..", moduleIds: ["m"] }])).toBeNull();
    expect(courseIndex("..")).toBeNull();
  });

  it("ties: equal scores are ordered by course id, then by reading order", () => {
    const same = (c, pid) => page(pid, "التوجيه", [text("b1", "الراوتر يوجّه الحزم.")]);
    const T = {
      D: buildIndex([mod("D", "D-m1", [same("D", "D-m1-p1")])]),
      C: buildIndex([mod("C", "C-m1", [same("C", "C-m1-p1"), same("C", "C-m1-p2"), same("C", "C-m1-p3")])]),
    };
    const st = { courseIndex: c => T[c] || null };
    const res = searchPassages("الراوتر", [{ courseId: "D", moduleIds: ["D-m1"] }, { courseId: "C", moduleIds: ["C-m1"] }], { k: 4, ...st });
    expect(new Set(res.map(r => r.score)).size).toBe(1);
    expect(res.map(r => r.pageId)).toEqual(["C-m1-p1", "C-m1-p2", "C-m1-p3", "D-m1-p1"]);
  });

  it("a block with no break is hard-cut into pieces of exactly MAX_PASSAGE_CHARS (never MAX + 1)", () => {
    const long = "x".repeat(2 * MAX_PASSAGE_CHARS + 500);
    expect(pagePassages(page("p", "t", [text("b1", long)])).map(p => p.text.length)).toEqual([MAX_PASSAGE_CHARS, MAX_PASSAGE_CHARS, 500]);
  });

  it("only the first 32 distinct terms of a question are searched", () => {
    const Q = buildIndex([mod("Q", "Q-m1", [page("Q-m1-p1", "عنوان", [text("b1", "zzlast")])])]);
    const sq = { courseIndex: c => (c === "Q" ? Q : null) };
    const scope = [{ courseId: "Q", moduleIds: ["Q-m1"] }];
    const filler = Array.from({ length: 32 }, (_, i) => "filler" + i).join(" ");
    expect(searchPassages("zzlast", scope, sq)).toHaveLength(1);
    expect(searchPassages(filler + " zzlast", scope, sq)).toEqual([]);
    expect(searchPassages(Array.from({ length: 31 }, (_, i) => "filler" + i).join(" ") + " zzlast", scope, sq)).toHaveLength(1);
  });

  it("the in-memory cache holds only courses the data has: unknown ids never grow it", () => {
    courseIndex(courseIds()[0]);
    const before = cachedCourseCount();
    for (let i = 0; i < 200; i += 1) {
      expect(courseIndex("unknown-course-" + i)).toBeNull();
      expect(searchPassages("الراوتر", [{ courseId: "nope-" + i, moduleIds: ["m"] }])).toEqual([]);
    }
    expect(cachedCourseCount()).toBe(before);
    expect(cachedCourseCount()).toBeLessThanOrEqual(courseIds().length);
  });
});

// RF2 — the re-review's findings: solved-question pages and «✅ الحل:» were still indexed (MEDIUM); the answer back-fill removed a
// question's given code (LOW-A); the «و» reading collided at full weight (LOW-B).
describe("AI1 RF2 — solved questions, «✅ الحل:», given material and the «و» reading", () => {
  const code = (id, c) => ({ id, type: "code", code: c });
  const heading = (id, t) => ({ id, type: "heading", text: t });
  const list = (id, title, items) => ({ id, type: "list", title, items: items.map(t => ({ text: t })) });
  const sim = (id, title) => ({ id, type: "simulation", title });
  const ask = (id, prompt) => ({ id, type: "example", mode: "practice", title: "المطلوب", prompt });
  const indexed = pg => buildIndex([mod("Y", "Y-m1", [pg])]).passages.map(p => p.text).join("\n");

  it("a solved WRITING page: the answer code, the «ما يُفحص في الحل» checklist and what follows go; the statement and its given code stay", () => {
    const WRITING = page("Y-m1-p1", "أسئلة كتابة محلولة", [
      heading("h1", "سؤال 1"), ask("s1", "QUESTIONONE اكتب العملية"), code("a1", "SECRETANSWERONE();"),
      list("k1", "ما يُفحص في الحل", ["SECRETCHECKONE"]), text("w1", "SECRETWHYONE"), sim("t1", "تتبّع SECRETSIMONE"),
      heading("h2", "سؤال 2"), ask("s2", "QUESTIONTWO أكمل الفراغات"), code("g2", "GIVENBLANKS = _____;"), text("x2", "SECRETTEXTTWO الحل — العملية بعد الإكمال"),
      code("a2", "SECRETANSWERTWO();"), list("k2", "ما يُفحص في الحل", ["SECRETCHECKTWO"]),
      heading("h3", "سؤال 3"), ask("s3", "QUESTIONTHREE معطاة الفئة"), code("g3", "class GIVENCLASS {}"),
      { id: "n3g", type: "callout", title: "في الكتاب", spans: [{ text: "GIVENNOTETHREE" }] }, code("a3", "SECRETANSWERTHREE();"),
      list("k3", "ما يُفحص في الحل", ["SECRETCHECKTHREE"]), text("e3", "SECRETAFTERTHREE"),
      text("n3", "خطأ شائع: SECRETMISTAKE"),
    ]);
    const all = indexed(WRITING);
    for (const kept of ["QUESTIONONE", "QUESTIONTWO", "GIVENBLANKS", "QUESTIONTHREE", "GIVENCLASS", "GIVENNOTETHREE"]) expect(all, kept).toContain(kept);
    for (const gone of ["SECRETANSWERONE", "SECRETCHECKONE", "SECRETWHYONE", "SECRETSIMONE", "SECRETTEXTTWO", "SECRETANSWERTWO", "SECRETCHECKTWO",
      "SECRETANSWERTHREE", "SECRETCHECKTHREE", "SECRETAFTERTHREE", "SECRETMISTAKE", "ما يُفحص في الحل"]) expect(all, gone).not.toContain(gone);
    expect(solutionBlocks(WRITING.blocks).get(2)).toBe("answerBeforeLabel");
    expect(solutionBlocks(WRITING.blocks).get(3)).toBe("solutionLabel");
  });

  it("LOW-A: on a solved TRACING page «الحل» does not remove the question's given code, table or figure; the answer and its trace go", () => {
    const TRACING = page("Y-m1-p2", "أسئلة تتبّع محلولة", [
      heading("h1", "سؤال 1"), { id: "s1", type: "example", mode: "practice", title: "سؤال 3 من الكتاب", prompt: "QUESTIONTRACE تتبّع" },
      code("g1", "GIVENTRACECODE();"), { id: "g2", type: "table", rows: [["GIVENTABLE"]] },
      { id: "g3", type: "interactive-diagram", title: "GIVENFIGURE" }, { id: "n1", type: "callout", title: "في الكتاب", spans: [{ text: "GIVENNOTE" }] },
      { id: "a1", type: "example", mode: "solved", title: "الحل", prompt: "SECRETTRACEANSWER" }, code("a2", "SECRETOUTPUT"), sim("t1", "تتبّع الحل: SECRETSTEPS"),
    ]);
    const all = indexed(TRACING);
    for (const kept of ["QUESTIONTRACE", "GIVENTRACECODE", "GIVENNOTE"]) expect(all, kept).toContain(kept);
    for (const gone of ["SECRETTRACEANSWER", "SECRETOUTPUT", "SECRETSTEPS"]) expect(all, gone).not.toContain(gone);
    const reasons = solutionBlocks(TRACING.blocks);
    for (const given of [2, 3, 4, 5]) expect(reasons.has(given), "given block " + given).toBe(false);
  });

  it("«✅ الحل:» as its own line opens the solution; after question text in one block, the text before the mark stays", () => {
    const LINE = page("Y-m1-p3", "تمارين محلولة", [
      heading("h1", "🟦 السؤال الأول"), text("q1", "❓ QUESTIONLINE اكتب برنامجًا"), text("l1", "✅ الحل:"), code("c1", "SECRETLINECODE"),
      heading("h2", "🟦 السؤال الثاني"), text("q2", "❓ QUESTIONINLINE اكتب برنامجًا. ✅ الحل: SECRETINLINE"), code("c2", "SECRETINLINECODE"),
      heading("h3", "شرح"), text("t3", "ما الحل؟ الحل: KEPTPROSE بلا علامة"),
    ]);
    const all = indexed(LINE);
    for (const kept of ["QUESTIONLINE", "QUESTIONINLINE", "KEPTPROSE"]) expect(all, kept).toContain(kept);
    for (const gone of ["✅ الحل", "SECRETLINECODE", "SECRETINLINE", "SECRETINLINECODE"]) expect(all, gone).not.toContain(gone);
    expect(solutionCut("✅ الحل:")).toBe(0);
    expect(solutionCut("الحل:")).toBe(0);
    expect(solutionCut("سؤال. ✅ الحل: x")).toBe("سؤال. ".length);
    expect(solutionCut("✅ الناتج true")).toBe(-1);
    expect(solutionCut("✅ شروط الحل:")).toBe(-1);
    expect(solutionCut("المشكلة: بطء. الحل: سويتش Server")).toBe(-1);
    expect(solutionCut(null)).toBe(-1);
  });

  it("solved questions: «تمرين …», «بجروت …», «الأسئلة والحلول», «المهمة 4» and every solved example of a «بجروت» page keep only their statement", () => {
    const solved = (id, title) => ({ id, type: "example", mode: "solved", title, prompt: "QUESTION" + id, steps: [{ text: "SECRETSTEP" + id }], result: "SECRETRESULT" + id });
    const EXERCISES = page("Y-m1-p4", "تمارين", [
      solved("A", "تمرين ج"), text("fA", "SECRETFOLLOWA"), heading("h1", "شرح"), text("tA", "KEPTTEACHING"),
      solved("B", "الأسئلة والحلول"), solved("C", "بجروت 2018"), text("fC", "SECRETFOLLOWC"),
      heading("h2", "أمثلة"), solved("D", "مثال محلول: الجمع"), solved("E", "المهمة 4"),
    ]);
    const EXAM = page("Y-m1-p5", "بجروت صيف 2010: أوتومات", [text("q", "QUESTIONEXAM"), solved("F", "مثال: الأسئلة"),
      { id: "r", type: "guided", guidedType: "reveal", title: "البند (4)", steps: ["SECRETREVEAL"] }]);
    const all = indexed(EXERCISES) + "\n" + indexed(EXAM);
    for (const kept of ["QUESTIONA", "QUESTIONB", "QUESTIONC", "QUESTIONE", "QUESTIONF", "QUESTIONEXAM", "KEPTTEACHING", "SECRETSTEPD"]) expect(all, kept).toContain(kept);
    // «المهمة 4» is a solved task like «تمرين ج» (owner decision 2026-12-26, RF3): its statement stays, its steps do not
    for (const gone of ["SECRETSTEPA", "SECRETRESULTA", "SECRETFOLLOWA", "SECRETSTEPB", "SECRETSTEPC", "SECRETFOLLOWC", "SECRETSTEPE", "SECRETSTEPF", "SECRETREVEAL"]) expect(all, gone).not.toContain(gone);
    expect(pageSolutionBlocks(EXAM).get(1)).toBe("solvedQuestion");
    expect(pageSolutionBlocks(page("p", "تمارين", EXAM.blocks)).has(1)).toBe(false);
  });

  it("new labels are whole words and narrow: «الحلول», «الإجابة على …», «… : الحل», «جرّب الحل», «خطة الحل», the checklist", () => {
    const LABELS = page("Y-m1-p6", "لغات", [
      ask("s", "QUESTIONLABELS"), { id: "x1", type: "example", mode: "solved", title: "الحلول", steps: [{ text: "SECRETLIST" }] }, text("t1", "KEPTAFTERLIST"),
      { id: "x2", type: "callout", title: "الإجابة على الأمثلة الأربعة", spans: [{ text: "SECRETANSWERS" }] }, text("t2", "KEPTAFTERANSWERS"),
      sim("x3", "بجروت 2010: الحل"), sim("x4", "جرّب الحل"), list("x5", "خطة الحل: مروران", ["SECRETPLAN"]), code("x6", "SECRETPLANCODE"),
      ask("s2", "QUESTIONAFTER اكتب"),
      heading("h", "ملاحظات"), { id: "k1", type: "callout", title: "طريقة الحل", spans: [{ text: "KEPTMETHOD" }] },
      list("k2", "افحص حلّك قبل أن تفتح نافذة الحل", ["KEPTSELFCHECK"]), list("k3", "ثلاث ملاحظات على الحل", ["KEPTNOTES"]),
      { id: "k4", type: "callout", title: "انتبه: ما اعتمدناه في الحل", spans: [{ text: "KEPTASSUMPTION" }] },
      { id: "k5", type: "callout", title: "أحد الحلول", spans: [{ text: "KEPTONEWAY" }] },
    ]);
    const all = indexed(LABELS);
    for (const kept of ["QUESTIONLABELS", "QUESTIONAFTER", "KEPTAFTERLIST", "KEPTAFTERANSWERS", "KEPTMETHOD", "KEPTSELFCHECK", "KEPTNOTES", "KEPTASSUMPTION", "KEPTONEWAY"]) expect(all, kept).toContain(kept);
    for (const gone of ["SECRETLIST", "SECRETANSWERS", "بجروت 2010", "جرّب الحل", "SECRETPLAN", "SECRETPLANCODE"]) expect(all, gone).not.toContain(gone);
    for (const other of ["الحلولية", "حلول مقترحة للتمرين", "الإجابة", "افحص حلّك قبل أن تفتح نافذة الحل", "طريقة الحل", "جرّب الحلقة"]) expect(isSolutionLabel(other), other).toBe(false);
  });

  // INDEPENDENT of the exclusion code: named pages of the deployed books, named solution snippets that must be ABSENT from the
  // course's indexed passages and named question texts of the same pages that must be PRESENT. Read from the reviewer's findings.
  // EDU-01 — compared without the invisible direction marks (LRI / PDI), so an «absent» sentence cannot hide behind one
  const bare = t => t.replace(/[\u2066\u2069\u2060]/g, "");   // EDU-17: and the word joiner a short run keeps after «|» and «-» (U+2060)
  const passagesOf = (courseId, pageId) => bare(courseIndex(courseId).passages.filter(p => p.pageId === pageId).map(p => p.text).join("\n"));
  const PIN = [
    ["899271d", "899271d-m04-l05-p03", ["public static int SumOdd(Stack<int> st)", "public static Stack<Student> Passed(Stack<Student> st)", "ما يُفحص في الحل"],
      ["وتعيد مجموع الأعداد الفردية الموجودة فيها", "public class Student"]],
    ["899271d", "899271d-m05-l06-p03", ["public static int GetMax(Queue<int> Q)", "Stack<int> s = new Stack<int>();", "ما يُفحص في الحل"],
      ["تعيد العملية العدد الأكبر داخل الدور", "رأس العملية المطلوبة: ⁦public static bool IsSymmetric(Queue<int> q)⁩"]],
    ["899371", "899371-m06-l01-p04", ["✅ الحل", "Count of positive numbers", "int max = int.MinValue;"],
      ["اكتب برنامجًا يستقبل أعدادًا صحيحة من المستخدم، ويعدّ كم عدد الأعداد الموجبة"]],
    ["899271", "899271-m04-l01-p03", ["غير صحيح: ab ∈ L1"], ["تابع المثال 2: لكل ادعاء حدّد هل هو صحيح، وعلّل."]],
    // CF1 RF1 (owner decision (a)): the sentence and the bounded machine that hint at L2 / L3 now follow the solution window, so they
    // are out with it; the exercise's statement is the text that stays.
    ["899271", "899271-m06-l02-p01", ["L1 منتظمة (لا مقارنة", "الأوتومات الحتمي لا يتذكّر إلا بحالاته"], ["أمامك 4 لغات. لكل لغة حدّد هل هي منتظمة أم غير منتظمة"]],
    ["899271", "899271-m03-l06-p01", ["نختار القيم الصغرى للمعاملات", "بجروت 2010: الحل"], ["أمامك اللغة L فوق الأبجدية {0,$}"]],
    ["899271", "899271-m05-l04-p01", ["الكلمة 001001 في اللغة"], ["ما أقصر طول لكلمة يقبلها الأوتومات"]],
    ["899271d", "899271d-m01-l06-p01", ["تفحص هل الرقم ⁦x⁩ يظهر بين منازل العدد", "* * * * *"],
      ["public static bool What1(int x, int num)", "400 | 200 | 100 | 25", "public static void DrawTopHalf(int Num, int Row)"]],
    ["899271d", "899271d-m03-l07-p01", ["المتغيّر ⁦f⁩ يحفظ قيمة الخلية الأولى"], ["public static bool What(Node<int> Head)", "القائمة المعطاة في السؤال 2"]],
    ["899271d", "899271d-m01-l06-p03", ["public static int F1(int Low, int High)", "الحلقة تمرّ على كل i من Low إلى High"],
      ["public static int F1_Iterative(int Low, int High)"]],
  ];
  it("PIN (independent): named solutions of ten deployed pages are absent, and their questions and given code are present", () => {
    for (const [courseId, pageId, absent, present] of PIN) {
      const t = passagesOf(courseId, pageId);
      expect(t.length, pageId).toBeGreaterThan(0);
      for (const a of absent) expect(t.includes(bare(a)), pageId + " must not hold " + a).toBe(false);
      for (const p of present) expect(t.includes(bare(p)), pageId + " must hold " + p).toBe(true);
    }
    expect(PIN.length).toBeGreaterThanOrEqual(6);
  });

  it("PIN (independent): no passage of any course starts a line with «ما يُفحص في الحل» or holds «✅ الحل»; every solved-question page loses text", () => {
    let solvedPages = 0;
    for (const c of courseIds()) {
      for (const p of courseIndex(c).passages) {
        expect(p.text.includes("✅ الحل"), p.id).toBe(false);
        expect(p.text.split("\n").some(line => line.startsWith("ما يُفحص في الحل")), p.id).toBe(false);
      }
      for (const { module } of readCourseModules(DATA_DIR, c)) for (const lesson of module.lessons) for (const pg of lesson.pages || []) {
        if (!/^(أسئلة .*محلولة|تمارين محلولة)$/.test(pg.title)) continue;
        solvedPages += 1;
        const full = (pg.blocks || []).map(blockText).filter(Boolean).join("\n").length;
        const kept = pagePassages(pg).map(p => p.text).join("\n").length;
        expect(kept, pg.id).toBeLessThan(full * 0.8);
      }
    }
    expect(solvedPages).toBe(15);
  });

  it("LOW-B: a book word is never read without its «و»; a question's loose companion needs 3+ letters and weighs half", () => {
    expect(wawCompanions("وحدات")).toEqual([]);
    expect(wawCompanions("وشبكة")).toEqual([["وشبك", "~شبك"]]);
    expect(wawCompanions("وقت")).toEqual([]);
    // a 4-letter question word keeps its «و»: in «وسيط» and «وزير» it is the word's own letter, not a conjunction
    expect(wawCompanions("وسيط")).toEqual([]);
    expect(wawCompanions("وزير")).toEqual([]);
    expect(wawCompanions("الواجهة")).toEqual([]);
    const B = buildIndex([mod("V", "V-m1", [
      page("V-m1-p1", "عام", [text("b1", "وحدات القياس")]), page("V-m1-p2", "عام", [text("b1", "حد أعلى")]),
      page("V-m1-p3", "عام", [text("b1", "قيمة واحدة فقط")]), page("V-m1-p4", "عام", [text("b1", "أحد الطلاب")]),
      page("V-m1-p5", "عام", [text("b1", "وزارة التعليم")]), page("V-m1-p6", "عام", [text("b1", "زار المتحف")]),
      page("V-m1-p7", "عام", [text("b1", "وسيلة نقل")]), page("V-m1-p8", "عام", [text("b1", "سيل جارف")]),
      page("V-m1-p9", "عام", [text("b1", "الشبكة المحلية")]), page("V-m1-p10", "عام", [text("b1", "الواجهة الفرعية")]),
    ])]);
    const sv = { courseIndex: c => (c === "V" ? B : null) };
    const scope = [{ courseId: "V", moduleIds: ["V-m1"] }];
    const pages = q => searchPassages(q, scope, { k: 10, ...sv }).map(r => r.pageId);
    // a question's bare word never meets a book's «و» word
    expect(pages("حد")).toEqual(["V-m1-p2"]);
    expect(pages("أحد")).toEqual(["V-m1-p4"]);
    expect(pages("زار")).toEqual(["V-m1-p6"]);
    expect(pages("سيل")).toEqual(["V-m1-p8"]);
    // a question's «و» word: its own reading first; a 2-letter stem gives nothing
    expect(pages("وحدات")).toEqual(["V-m1-p1"]);
    expect(pages("واحدة")[0]).toBe("V-m1-p3");
    expect(pages("وزارة")[0]).toBe("V-m1-p5");
    expect(pages("وسيلة")[0]).toBe("V-m1-p7");
    // «و» + word still meets the word; «واجهة» still meets «الواجهة»
    expect(pages("وشبكة")).toEqual(["V-m1-p9"]);
    expect(pages("واجهة")).toEqual(["V-m1-p10"]);
    // LOW-F: the companion weighs HALF. On «الشبكة المحلية» the bare question «شبكة» scores its strict term «شبك» and its loose
    // term «~شبك» (one BM25 part each: 1 + 0.5); the question «وشبكة» meets the page only through its companion «~شبك» (0.5).
    // The same idf and tf on both sides, so the ratio is exactly 0.5 / 1.5 = 1/3; a full-weight companion would give 2/3.
    const score = q => searchPassages(q, scope, { k: 10, ...sv }).find(r => r.pageId === "V-m1-p9").score;
    expect(score("وشبكة") / score("شبكة")).toBeCloseTo(1 / 3, 4);
  });
});

describe("AI1 RF3 — solved tasks (owner decision 2026-12-26) and answer reveals", () => {
  const sim = (id, title) => ({ id, type: "simulation", title, description: "DESC" + id });
  const heading = (id, t) => ({ id, type: "heading", text: t });
  const code = (id, c) => ({ id, type: "code", code: c });
  const solved = (id, title, prompt = "") => ({ id, type: "example", mode: "solved", title, prompt, steps: [{ text: "SECRETSTEP" + id }], result: "SECRETRESULT" + id });
  const reveal = id => ({ id, type: "guided", guidedType: "reveal", title: "REVEAL" + id, steps: [{ text: "REVEALSTEP" + id }] });
  const indexed = pg => buildIndex([mod("Z", "Z-m1", [pg])]).passages.map(p => p.text).join("\n");

  it("a task's statement counts STATEMENT_BOOST times in its passage's body; nothing else does, and a long statement boosts its own pieces", () => {
    expect(STATEMENT_BOOST).toBe(2);
    const practice = (id, prompt) => ({ id, type: "example", mode: "practice", title: "مهمة", prompt });
    const PG = page("Z-m1-p1", "صفحة", [
      text("i", "INTROTEXT"), solved("W", "مثال: WORKEDQ"), code("c", "GIVENCODE"), practice("s", "QSTATE"), solved("E", "المهمة 3", "QSOLVED"),
    ]);
    const out = pagePassages(PG);
    expect(out).toHaveLength(1);
    expect(out[0].text).toContain("INTROTEXT");
    expect(out[0].text).toContain("WORKEDQ");
    expect(out[0].text).toContain("SECRETSTEPW");
    expect(out[0].text).not.toContain("SECRETSTEPE");
    for (const t of ["QSTATE", "QSOLVED"]) expect(out[0].statement).toContain(t);
    for (const t of ["INTROTEXT", "WORKEDQ", "GIVENCODE", "SECRETSTEP"]) expect(out[0].statement).not.toContain(t);
    // a statement longer than MAX_PASSAGE_CHARS: each piece is its own passage and boosts itself; the next block is no statement.
    const long = Array.from({ length: 90 }, (_, i) => "بند رقم " + i + " من نص المهمة.").join(" ");
    const pieces = pagePassages(page("Z-m1-p2", "صفحة", [text("a", "قبل"), practice("L", long), text("b", "بعد")]));
    expect(pieces.length).toBeGreaterThanOrEqual(4);
    expect(pieces[0].statement).toBe("");
    for (const p of pieces.slice(1, -1)) expect(p.statement).toBe(p.text);
    expect(pieces[pieces.length - 1].statement).toBe("");
    // in the index: a statement term's body frequency is doubled, a plain term's is not, and the body length counts the boost.
    const ix = buildIndex([mod("Z", "Z-m1", [page("Z-m1-p3", "صفحة", [text("t", "كلمة عادية"), practice("s", "رمز")])])]);
    const tf = term => ix.postings.get(tokenize(term)[0])[0][1];
    expect(tf("رمز")).toBe(STATEMENT_BOOST);
    expect(tf("عادية")).toBe(1);
    const plain = buildIndex([mod("Z", "Z-m1", [page("Z-m1-p3", "صفحة", [text("t", "كلمة عادية"), text("s", "مهمة رمز")])])]);
    const statementTerms = tokenize("مهمة رمز").length + looseTerms(tokenize("مهمة رمز")).length;
    expect(statementTerms).toBe(4);
    expect(ix.passages[0].bodyLength).toBe(plain.passages[0].bodyLength + statementTerms * (STATEMENT_BOOST - 1));
    // ranking: the same words as a task's statement rank above them as a plain paragraph of the same module.
    const words = "ابن أوتومات يقبل الكلمات التي تبدأ بحرف معين وطولها زوجي";
    const two = buildIndex([mod("Z", "Z-m1", [
      page("Z-m1-p4", "درس", [text("t", "مهمة " + words)]), page("Z-m1-p5", "درس", [practice("s", words)]),
    ])]);
    const r = searchPassages("أوتومات طولها زوجي", [{ courseId: "Z", moduleIds: ["Z-m1"] }], { k: 2, courseIndex: () => two });
    expect(r.map(p => p.pageId)).toEqual(["Z-m1-p5", "Z-m1-p4"]);
    expect(r[0].score).toBeGreaterThan(r[1].score);
    expect(Object.keys(r[0])).not.toContain("statement");
  });

  it("a solved example is a worked example only when its title names it one («مثال …»); a solved task keeps only its statement", () => {
    expect(WORKED_EXAMPLE_LABELS).toEqual(["مثال"]);
    const TASKS = page("Z-m1-p1", "مهام", [
      solved("A", "المهمة 3", "QUESTIONA"), sim("sA", "المهمة 3: الآلة"), heading("h1", "تابع"),
      solved("B", "مهمة متقدمة", "QUESTIONB"), heading("h2", "تدريب"),
      solved("C", "تدريب من كتاب «النماذج الحسابية»", "QUESTIONC"), sim("sC", "آلة (ab)ⁿ"), heading("h3", "بناء"),
      solved("D", "ابنِ آلة تورنغ لتمييز اللغة: L = {aⁿbⁿ}"), sim("sD", "آلة aⁿbⁿ"), heading("h4", "بنود"),
      solved("E", "ب. ابنِ أوتومات مكدّس حتميًا يقبل اللغة"), text("tE", "SECRETIDEAE"),
      { id: "nE", type: "example", mode: "practice", title: "ج.", prompt: "QUESTIONNEXT" }, heading("h5", "قراءة"),
      solved("F", "هل الكلمة 011 في اللغة؟"), heading("h6", "أمثلة"),
      solved("G", "مثال", "KEPTPROMPTG"), sim("sG", "آلة المثال"), solved("H", "مثال (2)"), solved("I", "مثال محلول: ما فئة العنوان؟"),
      solved("J", "مثال 2: أجب"), heading("h7", "حلول"), solved("K", "حل البند 1", "SECRETPROMPTK"), text("tK", "SECRETAFTERK"),
    ]);
    const all = indexed(TASKS);
    for (const kept of ["QUESTIONA", "QUESTIONB", "QUESTIONC", "ابنِ آلة تورنغ لتمييز اللغة", "ب. ابنِ أوتومات مكدّس", "QUESTIONNEXT", "هل الكلمة 011 في اللغة؟",
      "KEPTPROMPTG", "SECRETSTEPG", "SECRETRESULTG", "DESCsG", "SECRETSTEPH", "SECRETSTEPI", "SECRETSTEPJ"]) expect(all, kept).toContain(kept);
    for (const gone of ["SECRETSTEPA", "SECRETRESULTA", "DESCsA", "SECRETSTEPB", "SECRETSTEPC", "DESCsC", "SECRETSTEPD", "DESCsD", "SECRETSTEPE", "SECRETIDEAE",
      "SECRETSTEPF", "SECRETRESULTF", "حل البند 1", "SECRETPROMPTK", "SECRETSTEPK", "SECRETAFTERK"]) expect(all, gone).not.toContain(gone);
    const reasons = pageSolutionBlocks(TASKS);
    for (const i of [0, 3, 5, 8, 11, 15]) expect(reasons.get(i), String(i)).toBe("solvedQuestion");
    expect(reasons.get(23)).toBe("solutionLabel");
    // whole words: «مثالان آخران» is not «مثال»; «مثال» with a colon or a number is
    for (const [title, worked] of [["مثال", true], ["مثال (2)", true], ["مثال محلول: الجمع", true], ["مثالان آخران", false], ["المثال", false], ["تمرين ج", false]])
      expect(isSolutionLabel(title, WORKED_EXAMPLE_LABELS), title).toBe(worked);
  });

  it("LOW-D: a reveal window right after an exercise block is its answer; a reveal after the lesson's text, code or worked example stays", () => {
    expect([...EXERCISE_BLOCKS]).toEqual(["practice", "practice-table", "exam-item"]);
    const REVEALS = page("Z-m1-p2", "قوالب", [
      reveal("first"), text("t0", "KEPTTEXT"), reveal("afterText"), code("c0", "KEPTCODE();"), reveal("afterCode"),
      { id: "p1", type: "practice", question: { kind: "shortInput", prompt: "?" } }, reveal("afterPractice"),
      { id: "p2", type: "practice-table", caption: "حدّد درجة النجاعة", rows: [] }, reveal("afterTable"),
      { id: "p3", type: "exam-item", question: {} }, reveal("afterExamItem"),
      { id: "s1", type: "example", mode: "practice", title: "سؤال 8 من الكتاب", prompt: "QUESTIONEIGHT" }, reveal("afterStatement"),
      heading("h1", "أمثلة"), solved("W", "مثال محلول: الطريقة"), reveal("afterWorked"),
      { id: "p4", type: "practice", question: { kind: "shortInput", prompt: "?" } }, text("t1", "KEPTBETWEEN"), reveal("notDirectly"),
    ]);
    const all = indexed(REVEALS);
    for (const kept of ["REVEALSTEPfirst", "REVEALSTEPafterText", "REVEALSTEPafterCode", "QUESTIONEIGHT", "REVEALSTEPafterWorked", "KEPTBETWEEN", "REVEALSTEPnotDirectly"]) expect(all, kept).toContain(kept);
    for (const gone of ["REVEALSTEPafterPractice", "REVEALSTEPafterTable", "REVEALSTEPafterExamItem", "REVEALSTEPafterStatement"]) expect(all, gone).not.toContain(gone);
    const reasons = pageSolutionBlocks(REVEALS);
    for (const i of [6, 8, 10, 12]) expect(reasons.get(i), String(i)).toBe("answerReveal");
    // an answer reveal does not open a section: the heading and the worked example after it stay
    expect(reasons.has(13)).toBe(false);
    expect(reasons.has(14)).toBe(false);
  });

  // INDEPENDENT of the exclusion code: the deployed pages the owner's decision and LOW-D name; named solution steps that must be
  // ABSENT from the course's indexed passages and named task statements of the same pages that must be PRESENT.
  // EDU-01 — compared without the invisible direction marks (LRI / PDI), so an «absent» sentence cannot hide behind one
  const bare = t => t.replace(/[\u2066\u2069\u2060]/g, "");   // EDU-17: and the word joiner a short run keeps after «|» and «-» (U+2060)
  const passagesOf = (courseId, pageId) => bare(courseIndex(courseId).passages.filter(p => p.pageId === pageId).map(p => p.text).join("\n"));
  const PIN = [
    ["899271", "899271-m11-l02-p01", ["أقصر كلمة: abb.", "أمثلة لكلمات أخرى في اللغة", "حالتا القبول: q2 و q8."],
      ["ابنِ أوتومات منتهيًا غير حتمي يقبل لغة كل الكلمات فوق {a,b,c} التي تبدأ بالتسلسل ab، وتحوي التسلسل abb، وتنتهي بـ ab أو بـ bb."]],
    ["899271", "899271-m03-l02-p01", ["هل ε في اللغة؟ الجواب: لا.", "حالة القبول: q2.", "رسم الآلة التفاعلي"],
      ["المهمة 1", "ابنِ أوتومات منتهيًا حتميًا يقبل لغة كل الكلمات فوق {a,b,c} التي تحوي التسلسل aa. واكتب اللغة بالكتابة الرسمية."]],
    ["899271", "899271-m03-l06-p02", ["نبني البداية ab", "حالات القبول: الحالتان الفرديتان."], ["مهمة متقدمة", "ولا يوجد فيها التسلسل aa."]],
    ["899271", "899271-m09-l01-p02", ["لـ aa الأول ندفع S.", "أوتومات مبني على هذه الفكرة"],
      ["ب. ابنِ أوتومات مكدّس حتميًا يقبل اللغة", "ابنِ أوتومات مكدّس غير حتمي يقبل اللغة التالية"]],
    ["899271", "899271-m10-l02-p01", ["q0 -a/a,R→ q1 -b/b,R→ q2", "آلة (ab)ⁿ، n > 0"],
      ["ابنِ آلة تورنغ تقبل اللغة التالية فوق {a,b}: L = {(ab)ⁿ | n > 0}.", "q0: الرمز الأول يجب أن يكون a: a/a,R إلى q1."]],
    ["899271", "899271-m10-l02-p02", ["فكرة البناء: كل a نستبدله بـ A.", "الخطوة 1: نستبدل a بـ A."], ["ابنِ آلة تورنغ لتمييز اللغة: L = {aⁿbⁿ | n ≥ 0}"]],
    ["899271d", "899271d-m02-l06-p01", ["المقطع الأول: العدّاد يزيد 2 في كل دورة", "تحقّق من إجاباتك: لماذا؟"], ["// القالب 1: عدد ثابت من الخطوات"]],
    ["899271d", "899271d-m05-l04-p02", ["الدور ليس فارغًا، وطوله", "الراصّة فارغة والدور فارغ معًا"],
      ["سؤال 8 من الكتاب", "تتبّع عمل المقطع التالي وحدّد المخرج"]],
  ];
  it("PIN (independent): the solution steps of six solved tasks of 899271 and two answer reveals are absent; their statements are present", () => {
    for (const [courseId, pageId, absent, present] of PIN) {
      const t = passagesOf(courseId, pageId);
      expect(t.length, pageId).toBeGreaterThan(0);
      for (const a of absent) expect(t.includes(bare(a)), pageId + " must not hold " + a).toBe(false);
      for (const p of present) expect(t.includes(bare(p)), pageId + " must hold " + p).toBe(true);
    }
    expect(PIN.filter(([c]) => c === "899271").length).toBeGreaterThanOrEqual(4);
  });
});

describe("CF1 — notes stay with the code, table or figure they explain (passage boundaries)", () => {
  // A content edit of 24 characters moved a boundary between a table and the notes under it, and a note lost the words it explains.
  // The rule is structural (block types), chosen on the development questions only (design record §10).
  const code = (id, n) => ({ id, type: "code", code: "x".repeat(n) });
  const note = (id, n) => text(id, "ن".repeat(n));
  const callout = (id, n) => ({ id, type: "callout", spans: [{ text: "ك".repeat(n) }] });
  const explained = {
    code: id => code(id, 500),
    table: id => ({ id, type: "table", headers: ["الأمر", "ماذا يفعل"], rows: Array.from({ length: 12 }, (_, i) => ["show run " + i, "يعرض الإعداد الجاري " + i]) }),
    diagram: id => ({ id, type: "diagram", alt: "ش".repeat(300), caption: "رسم" }),
    visual: id => ({ id, type: "visual", title: "صورة", alt: "ص".repeat(300), caption: "شرح" }),
  };
  const sizes = blocks => pagePassages(page("P", "t", blocks)).map(p => p.text.length);

  it("the rule names exactly code, table, diagram and visual as explained material, and text and callout as notes", () => {
    expect([...EXPLAINED_BLOCKS].sort()).toEqual(["code", "diagram", "table", "visual"]);
    expect([...NOTE_BLOCKS].sort()).toEqual(["callout", "text"]);
    expect(TARGET_PASSAGE_CHARS).toBe(800);
    expect(MAX_PASSAGE_CHARS).toBe(1000);
  });

  it("a text or callout right after code, a table, a diagram or a visual joins its passage past the target, within MAX", () => {
    for (const [kind, make] of Object.entries(explained)) {
      for (const [noteKind, mk] of Object.entries({ text: note, callout })) {
        const a = make("a");
        const out = pagePassages(page("P", "t", [a, mk("n", 850 - (blockText(a).length + 1))]));
        expect(out.map(p => p.blockId), kind + "/" + noteKind).toEqual(["a"]);
        expect(out[0].text.length, kind + "/" + noteKind).toBe(850);
      }
    }
  });

  it("a RUN of notes stays: code, callout, callout past the target is one passage (the second note is not split off)", () => {
    expect(sizes([code("c", 400), callout("k1", 200), callout("k2", 250)])).toEqual([852]);
    expect(sizes([code("c", 185), { id: "t", type: "table", headers: ["a"], rows: [["ب".repeat(318)]] }, callout("k1", 89), callout("k2", 210), { id: "s", type: "simulation", title: "م".repeat(250) }]))
      .toEqual([807, 250]);
  });

  it("hard cap: the passage never passes MAX; the note that would pass it starts a new passage and ends the run", () => {
    expect(sizes([code("c", 599), note("n", 400)])).toEqual([1000]);
    expect(sizes([code("c", 600), note("n", 400)])).toEqual([600, 400]);
    expect(sizes([code("c", 500), note("n1", 300), note("n2", 200)])).toEqual([801, 200]);
    expect(sizes([code("c", 500), note("n1", 300), note("n2", 200), note("n3", 700)])).toEqual([801, 200, 700]);
  });

  it("only notes, only after explained material: any other block ends the run, and text after text or a simulator splits as before", () => {
    expect(sizes([code("c", 500), note("n1", 250), { id: "h", type: "heading", text: "ع".repeat(10) }, note("n2", 100)])).toEqual([762, 100]);
    expect(sizes([code("c", 500), { id: "h", type: "heading", text: "ع".repeat(400) }])).toEqual([500, 400]);
    expect(sizes([code("c", 500), { id: "l", type: "list", items: [{ text: "ع".repeat(400) }] }])).toEqual([500, 400]);
    expect(sizes([note("t", 500), code("c", 400)])).toEqual([500, 400]);
    expect(sizes([note("t", 500), note("n", 400)])).toEqual([500, 400]);
    expect(sizes([callout("k", 500), note("n", 400)])).toEqual([500, 400]);
    expect(sizes([{ id: "s", type: "interactive-diagram", title: "محاكاة", description: "و".repeat(493) }, note("n", 400)])).toEqual([500, 400]);
    // within the target nothing changes
    expect(sizes([code("c", 300), note("n", 300)])).toEqual([601]);
  });

  it("after a block cut at MAX its pieces stand alone and the note after it starts its own passage", () => {
    const long = Array.from({ length: 120 }, (_, i) => "سطر " + i + " من الكود;").join("\n");
    const out = pagePassages(page("P", "t", [{ id: "big", type: "code", code: long }, note("n", 300)]));
    expect(out[out.length - 1].blockId).toBe("n");
    expect(out[out.length - 1].text.length).toBe(300);
    for (const p of out) expect(p.text.length).toBeLessThanOrEqual(MAX_PASSAGE_CHARS);
  });

  it("never across pages: the notes opening the next page are never packed with the previous page's code", () => {
    const ix = buildIndex([mod("Z", "Z-m1", [page("Z-p1", "أ", [note("a", 100), code("c", 500)]), page("Z-p2", "ب", [note("n", 300), note("m", 200)])])]);
    expect(ix.passages.map(p => [p.pageId, p.text.length])).toEqual([["Z-p1", 601], ["Z-p2", 501]]);
  });

  it("an excluded block is passed over: it neither joins a run nor ends it (§10.2)", () => {
    // «الحلول: …» is a self-contained answer list: excluded, and what follows it is not a solution section.
    const answers = { id: "s", type: "callout", title: "الحلول", spans: [{ text: "1) الجواب السري" }] };
    const out = pagePassages(page("P", "t", [code("c", 500), answers, note("n", 400)]));
    expect(out.map(p => [p.blockId, p.text.length])).toEqual([["c", 901]]);
    expect(out[0].text.includes("الجواب السري")).toBe(false);
    expect(sizes([code("c", 500), answers, note("n1", 250), answers, note("n2", 200)])).toEqual([952]);
  });

  it("an excluded solution block never joins a run, and the passages hold no solution text", () => {
    const out = pagePassages(page("P", "t", [code("c", 500), { id: "s", type: "guided", guidedType: "ds-solution", title: "الحل", steps: ["خطوة الحل السرية"] }, note("n", 400)]));
    expect(out.map(p => p.text).join("\n").includes("خطوة الحل السرية")).toBe(false);
    for (const p of out) expect(p.text.length).toBeLessThanOrEqual(MAX_PASSAGE_CHARS);
  });
});
