import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  INDEX_FORMAT, DATA_DIR, MAX_PASSAGE_CHARS, DEFAULT_K, MAX_K, MAX_QUERY_CHARS,
  blockText, pagePassages, buildIndex, courseIndex, courseIds, readCourseModules, searchPassages, scopeKeys, indexStats,
  SOLUTION_LABELS, isSolutionLabel, solutionBlocks, cachedCourseCount,
} from "../src/lib/assistant/retrieval-index.js";
import { foldText, tokenize, looseTerms } from "../src/lib/assistant/retrieval-text.js";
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

  it("no route and no web-app file reaches the retrieval index (AI1 adds no route and no student-facing change)", () => {
    const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? (e.name === "node_modules" ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]));
    const reach = /lib\/assistant\/|assistant\/retrieval-|retrieval-index|retrieval-text|ASSISTANT_RETRIEVAL_INDEX/;
    for (const f of walk(path.join(ROOT, "api/src/functions"))) expect(code(fs.readFileSync(f, "utf8")), f).not.toMatch(reach);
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
    expect(SOLUTION_LABELS).toEqual(["الحل", "حل سؤال", "حل السؤال", "حل المهمه", "تتبع الحل", "فكره الحل"]);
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
          const wholePage = isSolutionLabel(pg.title, ["حل سؤال", "حل السؤال"]);
          const solution = wholePage ? new Map(blocks.map((_, i) => [i, "solutionPage"])) : solutionBlocks(blocks);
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
    for (const reason of ["solutionWindow", "solutionLabel", "inSolutionSection", "answerBeforeLabel", "solutionPage"]) expect(tally[reason] || 0, reason).toBeGreaterThan(0);
    expect(checked).toBeGreaterThan(300);
  });
});

describe("AI1 RF1 — stemmer collisions, tie-breaking and bounds", () => {
  const terms = t => tokenize(t);
  it("a leading «و» is kept in the main term: «وحدة» no longer meets «حد», «وقت» stays whole; «واجهة» meets «الواجهة»", () => {
    expect(terms("وحدة")).toEqual(["وحد"]);
    expect(terms("الوحدة")).toEqual(["وحد"]);
    expect(terms("حد")).toEqual(["حد"]);
    expect(terms("وقت")).toEqual(["وقت"]);
    expect(terms("وعدد")).toEqual(["وعدد"]);
    expect(terms("وسيط")).toEqual(terms("الوسيط"));
    expect(terms("واجهة")).toContain(terms("الواجهة")[0]);
    expect(terms("والشبكة")).toEqual(["شبك"]);
    expect(terms("وشبكة")).toContain("شبك");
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
