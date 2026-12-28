// H2-7 pin (docs/enterprise-h2-7-import-classify-modules.md) — what the exam import and the batch classification do today, recorded from the code
// BEFORE it was divided into modules (these are pins, not fail-first tests): every answer, every stored document and the order of the writes, and
// everything sent to the model. The recordings are in fixtures/bank-tools-h27/; a difference is a change of behaviour, never a file to re-record.
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createMemoryContainer } from "./fixtures/memory-container.js";

const require_ = createRequire(import.meta.url);
const SAVED = { ...process.env };
process.env.BANK_SETUP_KEY = "h27-test-secret";
for (const k of ["BUILDER_SESSION_SECRET", "BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "OPENAI_MODEL"]) delete process.env[k];
process.env.BUILDER_PASSWORD = "h27-legacy-pw";

const ai = { calls: [], replies: [] };
vi.mock("openai", () => ({
  default: class {
    constructor(options) { ai.options = options; this.responses = { create: async args => { ai.calls.push(structuredClone(args)); const reply = ai.replies.shift(); if (reply instanceof Error) throw reply; return typeof reply === "function" ? reply(args) : reply; } }; }
  }
}));

const { createBuilderToken } = await import("../src/lib/builder-auth.js");
const INDEX = "index/questions-index.json";
const stores = {}, handlers = {};
let log = [], restore, onNote = null;
/** The tools' own reads and writes; the operator gate's and the rate limiter's (platform/…) have their own tests. */
const note = line => { if (!/ bank\/platform\//.test(line)) { log.push(line); onNote?.(line); } };

const sha = data => createHash("sha256").update(data).digest("hex");
/** Long texts and pictures as a fingerprint, so the recordings stay readable. */
const short = value => typeof value === "string" ? (value.length > 1500 ? `sha256:${sha(value)} (${value.length})` : value)
  : Array.isArray(value) ? value.map(short) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, short(v)])) : value;

function freshStores(bankSeed = {}, assets = {}) {
  log = [];
  for (const [name, seed] of [["bank", bankSeed], ["raw", {}], ["assets", {}]]) {
    const s = createMemoryContainer(seed), c = s.container;
    c.exists = async () => true;
    c.createIfNotExists = async () => { note(`create ${name}`); return {}; };
    const block = c.getBlockBlobClient, plain = c.getBlobClient;
    const wrap = (b, n) => ({ ...b, exists: async () => s.has(n),
      upload: (data, length, opts) => { note(`write ${name}/${n} ${opts?.blobHTTPHeaders?.blobContentType || ""}`); return b.upload(data, length, opts); },
      uploadData: (data, opts) => { note(`upload ${name}/${n} ${opts?.blobHTTPHeaders?.blobContentType || ""}`); return b.upload(data, data.length, opts); } });
    c.getBlockBlobClient = n => wrap(block(n), n);
    c.getBlobClient = n => { const b = plain(n); return wrap({ ...b, ...block(n), download: async (...a) => { note(`read ${name}/${n}`); return b.download(...a); } }, n); };
    stores[name] = s;
  }
  for (const [n, buffer] of Object.entries(assets)) stores.assets.store.set(n, { content: buffer, etag: "seed", contentType: "" });
}
/** Every stored document as it is now: JSON as JSON, the rest as a fingerprint. */
const stored = () => Object.fromEntries(Object.entries(stores).flatMap(([name, s]) => s.names().filter(n => !n.startsWith("platform/")).map(n => {
  const { buffer, contentType } = s.getBinary(n);
  return [`${name}/${n}`, n.endsWith(".json") ? JSON.parse(buffer.toString("utf8")) : `${contentType} sha256:${sha(buffer)} (${buffer.length})`];
})));
const headers = () => ({ get: h => h.toLowerCase() === "authorization" ? "Bearer " + createBuilderToken("teacher-h27") : null });
const recorded = (name, value) => expect(JSON.stringify(short(value), null, 1) + "\n").toMatchFileSnapshot(`./fixtures/bank-tools-h27/${name}.json`);

async function runImport(query, html, seed) {
  freshStores(seed);
  const response = await handlers.importHtmlExam({ method: "POST", url: "https://x/api/import-html-exam?" + new URLSearchParams(query), headers: headers(), text: async () => html });
  return { response, log, stored: stored() };
}
async function runClassify(body, seed, replies = [], assets) {
  freshStores(seed, assets); ai.calls = []; ai.replies = replies;
  const response = await handlers.classifyBankBatch({ method: "POST", url: "https://x/api/classify-bank-batch", headers: headers(), json: async () => { if (body instanceof Error) throw body; return structuredClone(body); } });
  return { response, log, ai: ai.calls, stored: stored() };
}

beforeAll(async () => {
  const blob = require_("@azure/storage-blob"), real = blob.BlobServiceClient.fromConnectionString;
  blob.BlobServiceClient.fromConnectionString = () => ({ getContainerClient: name => stores[name].container });
  const fn = require_("@azure/functions"), original = fn.app.http;
  fn.app.http = (name, opts) => { handlers[name] = opts.handler; };
  try { for (const f of ["import-html-exam", "classify-bank-batch"]) await import(`../src/functions/${f}.js`); } finally { fn.app.http = original; }
  restore = () => { blob.BlobServiceClient.fromConnectionString = real; };
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-04T05:06:07.000Z") });
  process.env.AZURE_STORAGE_CONNECTION_STRING = "UseDevelopmentStorage=true";
  process.env.OPENAI_API_KEY = "h27-not-a-real-key";
  delete process.env.OPENAI_MODEL;
  onNote = null;
});
afterAll(() => { vi.useRealTimers(); restore?.(); for (const k of Object.keys(process.env)) if (!(k in SAVED)) delete process.env[k]; Object.assign(process.env, SAVED); });

// ---------------------------------------------------------------------------------------------------------------- import
const PNG = Buffer.from("89504e470d0a1a0a00000000", "hex"), JPG = Buffer.from("ffd8ffe000104a464946", "hex"), GIF = Buffer.from("GIF89a0000"), WEBP = Buffer.from("RIFF0000WEBPVP8 ");
const img = (type, b) => `<img src="data:${type};base64,${b.toString("base64")}">`;
/** One exam that takes every way of asking and of keying an answer that the importer knows. */
const EXAM = `<!DOCTYPE html><html><head><style>.q-card{color:red}</style><!-- <div class="q-card">not a question</div> -->
<script>
const ANSWERS = { "q1": 2, 'q2' : 9 /* } */, "x": 1 // }
};
const ANSWER_KEYS = {"q3":{"correct":"b"},"q4":{"accepted":["192.168.1.1",255]},"q5":{"correct":"نص بلا خيار"},"q6":{"correct":"D"},"q7":{"correct":null}};
const AK = { t1: 'it\\'s', t2: "say \\"hi\\"", t3: -4.5 };
const EXAM = {"s1":[{"id":"e1","answer":"0"},{"id":"e2","answers":["x",2]},{"answer":"1"},{"id":"e3","answer":7}],"meta":"}"};
g("gr1","c"); if (nrm(getT("tx1")) === "abc" && getS('sel1')==='two') {}
</script></head><body>
<div class="q-card" id="card_q1"><span class="q-num">1</span><span class="q-marks">علامات (2.5)</span><div class="q-text">سؤال &amp; رمز &lt;b&gt; &#65; &#x42;&nbsp;<b title="a &quot;q&quot;">غامق</b><br>سطر</div>
  <label class="opt-label"><input type="radio" name="q1" value="a" checked> أول</label><label class="opt-label"><input type="radio" name="q1" value="b"> <i>ثانٍ</i></label></div>
<section class="section"><h2 class="section-header">القسم الأول: أساسيات</h2>
<div class="q-card" data-qid="q2"><div class="q-num">2</div><div class="mark">3</div><p class="q-text">خارج المدى</p>${img("image/png", PNG)}${img("image/png", PNG)}
  <div class="opt"><input name="q2" type="radio" value="1">أ</div><div class="opt"><input name="q2" type="radio" value="2">ب</div></div>
<div class="q-card" id="card_q3"><div class="q-num">3</div><div class="q-text">قيمة</div><div class="after">بعد الصورة</div><div class="prompt">تعليمات</div>${img("image/jpeg", JPG)}<img src="https://example.test/a.png"><img>
  <div class="opt"><input type="radio" name="n3" value="A">واحد</div><div class="opt"><input type="radio" name="n3" value="B">اثنان</div></div>
<div class="q-card" id="q4"><div class="q-num">4</div><div class="q-text">عنوان IP</div><input type="text" id="ip4"><input type="hidden" id="h"><input type="submit"></div>
<div class="q-card" id="q5"><div class="q-num">أ</div><div class="q-text">نص</div><div class="opt"><input type="radio" name="n5"></div><div class="opt"><input type="radio" name="n5"></div></div>
<div class="q-card" id="q6"><div class="q-num">أ</div><div class="q-text">حرف</div>${[1, 2, 3, 4].map(n => `<div class="opt"><input type="radio" name="n6" value="v${n}">خ${n}</div>`).join("")}</div>
</section>
<div class="section-block"><div class="section-header">القسم الثاني — شبكات / اتصالات</div>
<div class="q-card" id="q7"><div class="q-text">مباشر</div><div class="opt"><input type="radio" name="n7" value="1">لا</div><div class="opt" data-correct><input type="radio" name="n7" value="2">نعم</div></div>
<div class="q-card" id="q7b"><div class="q-text">مباشر على الحقل</div><div class="opt"><input type="radio" name="n7b" value="1" data-correct>لا</div><div class="opt"><input type="radio" name="n7b" value="2">نعم</div></div>
<div class="q-card" id="q8"><div class="q-text">حقول</div><input id="t1" placeholder="حقل"><textarea name="t2"></textarea><input id="q4"><input id="e2"><select id="sel1"><option value="one">1</option><option>two</option></select>${img("image/gif", GIF)}${img("image/webp", WEBP)}${img("application/pdf", GIF)}</div>
<div class="q-card" id="q9"><div class="q-text">صح أو خطأ</div><label><input type="radio" name="r1" value="T" data-correct>صح</label><label><input type="radio" name="r1" value="F">خطأ</label>
  <label data-correct><input type="radio" name="r2">صح</label><label><input type="radio" name="r2">خطأ</label><input type="radio"><input data-answer="42"><select><option>س</option><option data-correct value="y">ص</option></select><select><option>بلا</option></select></div>
<div class="q-card" id="q10"><div class="q-text">بلا جواب</div><textarea></textarea></div>
</div>
<div class="section"><div class="section-header">فصل آخر</div>
<div class="q-card" id="e1"><div class="q-text">صفر</div><div class="opt"><input type="radio" name="z" value="p">س</div><div class="opt"><input type="radio" name="z" value="q">ص</div></div>
<div class="q-card" id="e2"><div class="q-text">تسلسل</div></div>
<div class="q-card" id="e3"><div class="q-text">خارج</div><div class="opt"><input type="radio" name="zz" value="p">س</div></div>
<div class="q-card" data-qid="gr1"><div class="q-text">مصحح</div><div class="opt"><input type="radio" name="gg" value="a">س</div><div class="opt"><input type="radio" name="gg" value="c">ص</div></div>
<div class="q-card" data-qid="gr1"><div class="q-text">مكرر</div><input id="tx1"></div>
<div class="q-card"><div class="q-num">أ)</div>بلا نص</div><div class="q-card"><div class="q-num">أ)</div></div></div>
</div></p></body></html>`;
const Q = { examCode: "791381", year: "2025", variant: "v1" };
const minimal = card => `<html><body>${card}${"<p>حشو</p>".repeat(20)}</body></html>`;

describe("H2-7 pin — the import of an exam page", () => {
  it("a preview of every kind of question and answer key writes nothing", async () => {
    const r = await runImport(Q, EXAM);
    expect(r.log).toEqual([]);
    await recorded("import-preview", r);
  });
  it("a save: the pictures, the page, the source document and the index, in that order", async () => {
    const other = { id: "other-1", sourceId: "other" };
    await recorded("import-save", await runImport({ ...Q, save: "yes", priority: "12", season: "شتاء", title: "امتحان", sourceType: "t" }, EXAM, { [INDEX]: { schemaVersion: 1, questions: [other, { id: "old", sourceId: "791381-2025-v1" }] } }));
  });
  it("a save without a variant, under a supplied source id", async () => {
    await recorded("import-save-plain", await runImport({ examCode: "791381", year: "2025", sourceId: "my-source", save: "1", priority: "x" }, EXAM, { [INDEX]: { schemaVersion: 1, questions: [] } }));
  });
  it("the 2024 exam: the answers kept with the code fill in, are only suggested, or leave the page's own answer", async () => {
    const cards = Array.from({ length: 43 }, (_, i) => `<div class="q-card" id="c${i}"><div class="q-num">${i + 1}</div><div class="q-text">س ${i + 1}</div>${i === 0 ? '<div class="opt" data-correct><input type="radio" name="o" value="a">أ</div>' : `<input id="f${i}">`}</div>`).join("");
    await recorded("import-2024", await runImport({ examCode: "791381", year: "2024", save: "on" }, minimal(cards), { [INDEX]: { schemaVersion: 1, questions: [] } }));
  });
  it.each(["F01", "F03", "T30"])("a real page (%s): the whole source document", async name => {
    const r = await runImport({ ...Q, sourceId: name, save: "true" }, readFileSync(new URL(`./fixtures/book791381/${name}.html`, import.meta.url), "utf8"), { [INDEX]: { schemaVersion: 1, questions: [] } });
    expect(r.response.status).toBe(200);
    await recorded(`import-${name}`, { response: r.response, log: r.log, stored: Object.fromEntries(Object.entries(r.stored).map(([k, v]) => [k, sha(JSON.stringify(v))])) });
  });
  it("what it refuses, and that a refusal writes nothing", async () => {
    const page = minimal('<div class="q-card"><div class="q-text">س</div></div>'), out = {};
    const cases = { "unsafe variant": [{ ...Q, variant: "../x" }, page], "unsafe source": [{ ...Q, sourceId: "a/b" }, page], "nothing given": [{}, page], "no code": [{ year: "2025" }, page], "year out of range": [{ ...Q, year: "1999" }, page],
      "year not whole": [{ ...Q, year: "2025.5" }, page], "short body": [Q, "<p>"], "no questions": [Q, minimal("")] };
    for (const [name, [query, html]] of Object.entries(cases)) { const r = await runImport({ save: "true", ...query }, html); expect(r.log, name).toEqual([]); out[name] = r.response; }
    delete process.env.AZURE_STORAGE_CONNECTION_STRING;
    out["save without storage"] = (await runImport({ ...Q, save: "true" }, page)).response;
    out["preview without storage"] = (await runImport(Q, page)).response;
    out["anonymous"] = await handlers.importHtmlExam({ method: "POST", url: "https://x/api/import-html-exam", headers: { get: () => null }, text: async () => page });
    await recorded("import-refusals", out);
  });
});

describe("H2-7 pin — the import when storage fails, and its clock", () => {
  const seed = () => ({ [INDEX]: { schemaVersion: 1, questions: [] } });
  it("a failure at any step stops there: nothing later is written", async () => {
    const steps = ["create bank", "upload assets/", "upload raw/", "upload bank/sources/", "read bank/index/", "write bank/index/"], out = {};
    for (const step of steps) {
      onNote = line => { if (line.startsWith(step)) throw new Error("storage down"); };
      const r = await runImport({ ...Q, save: "true" }, EXAM, seed());
      expect(r.response.status, step).toBe(500);
      out[step] = { log: r.log, stored: Object.keys(r.stored) };
    }
    await recorded("import-storage-failures", out);
  });
  it("storage settings that vanish after the gate: a save is refused before anything is written", async () => {
    freshStores(seed());
    const response = await handlers.importHtmlExam({ method: "POST", url: "https://x/api/import-html-exam?" + new URLSearchParams({ ...Q, save: "true" }), headers: headers(), text: async () => { delete process.env.AZURE_STORAGE_CONNECTION_STRING; return EXAM; } });
    expect(response.status).toBe(500);
    expect(log).toEqual([]);
  });
  it("one moment for the whole save, taken before the first write", async () => {
    onNote = () => vi.setSystemTime(Date.now() + 60_000);
    const r = await runImport({ ...Q, save: "true" }, EXAM, seed());
    expect(r.stored["bank/sources/791381-2025-v1.json"].source.processedAt).toBe("2026-03-04T05:06:07.000Z");
    expect(r.stored["bank/" + INDEX].updatedAt).toBe("2026-03-04T05:06:07.000Z");
  });
});

// ------------------------------------------------------------------------------------------------------------ classification
const SRC = "src-a";
const q = (id, extra = {}) => ({ id, sourceId: SRC, section: "LEGACY", text: "نص " + id, reviewStatus: "pending", flags: {}, assets: [], ...extra });
const entry = (id, extra = {}) => ({ id, sourceId: SRC, reviewStatus: "pending", ...extra });
const seedOf = (questions, entries = questions.map(x => entry(x.id))) => ({ [INDEX]: { schemaVersion: 1, questions: entries }, [`sources/${SRC}.json`]: { sourceId: SRC, questions } });
const verdict = (questionId, extra = {}) => ({ questionId, section: "INFRASTRUCTURE", primaryTopic: "T1", secondaryTopics: ["T1", "T2", "T2", "", "T3", "T4", "T5"], difficulty: 3, difficultyReason: " سبب ", difficultyConfidence: 0.9, familyKey: " IP v4 -- Subnet! ", hasCLI: true, requiresCalculation: true, needsReview: false, reviewReason: "لا يُحفظ", ...extra });
const reply = (...list) => ({ output_text: JSON.stringify({ classifications: list }) });
const RICH = q("q1", { section: "BASIC", questionNumber: "7", type: "multiField", originalType: "x", parentGroup: { id: "g" }, options: [{ label: "1", text: "أ" }], fields: [{ order: 1, label: "حقل" }], parts: [{ order: 1, label: "جزء", options: [{ label: "1", text: "ب" }] }, { order: 2, label: "بلا" }], answer: { mode: "manual" }, flags: { hasImage: false } });

describe("H2-7 pin — the batch classification of the bank", () => {
  it("a text batch: what is asked of the model, what is saved, and the order", async () => {
    process.env.OPENAI_MODEL = "test-model";
    const seed = seedOf([RICH, q("q2", { flags: undefined }), q("q3"), q("q4", { assets: [{ blobName: "p.png" }] })], [entry("q1"), entry("q2"), entry("q3"), entry("q4"), { id: "o", sourceId: "other", reviewStatus: "pending" }]);
    const r = await runClassify({ save: true, batchSize: 2 }, seed, [reply(verdict("q2", { needsReview: true, reviewReason: " راجع ", difficulty: 9, familyKey: "!!", difficultyConfidence: 7, secondaryTopics: null, difficultyReason: null }), verdict("q1"))]);
    expect(ai.options).toEqual({ apiKey: "h27-not-a-real-key" });
    await recorded("classify-text", r);
  });
  it("a preview of a chosen source saves nothing", async () => {
    const r = await runClassify({ sourceId: ` ${SRC} `, batchSize: 99 }, seedOf([q("q1"), q("q2")]), [reply(verdict("q1", { needsReview: true }), verdict("q2"))]);
    expect(r.log.filter(l => l.startsWith("write"))).toEqual([]);
    await recorded("classify-preview", r);
  });
  it("a question with pictures goes alone, with its readable pictures and a warning for the others", async () => {
    const assets = { "a.png": PNG, "b.jpg": JPG, "c.gif": GIF, "d.webp": WEBP, "e.bin": Buffer.from("not a picture"), "f.bin": Buffer.from("x") };
    const seed = seedOf([q("q1", { assets: [...Object.keys(assets), "missing.png"].map(blobName => ({ blobName })).concat({}) }), q("q2", { assets: [{ blobName: "a.png" }] })]);
    await recorded("classify-pictures", await runClassify({ save: true }, seed, [reply(verdict("q1"))], assets));
  });
  it("pictures the model refuses: asked again with the text only, and left for a review", async () => {
    const seed = seedOf([q("q1", { assets: [{ blobName: "a.png" }] })]);
    await recorded("classify-refused-picture", await runClassify({ save: true }, seed, [new Error("The image data you provided does not represent a valid image"), reply(verdict("q1"))], { "a.png": PNG }));
  });
  it("index entries behind their source are repaired, with nothing asked of the model", async () => {
    const done = q("q1", { reviewStatus: "classified", section: "BASIC", classification: { status: "classified", topic: "T1", secondaryTopics: ["T2"], difficulty: 2, difficultyLabel: "س", difficultyConfidence: 0.5, familyKey: "f" }, flags: { hasCLI: true } });
    const old = q("q2", { reviewStatus: "needs-review", section: "", topic: "T9", difficulty: 4, classification: {} });
    const seed = () => seedOf([done, old], [entry("q1"), entry("q2"), entry("gone"), { id: "o", sourceId: "other", reviewStatus: "pending" }]);
    await recorded("classify-repair", { saved: await runClassify({ save: true }, seed()), preview: await runClassify({}, seed()), nothing: await runClassify({ save: true }, seedOf([], [entry("gone")])) });
  });
  it("nothing left, and every refusal", async () => {
    const seed = () => seedOf([q("q1"), q("q2")]), out = {};
    const run = async (name, ...args) => { const r = await runClassify(...args); out[name] = { response: r.response, log: r.log, asked: r.ai.length }; };
    await run("complete", { save: true }, seedOf([q("q1")], [entry("q1", { reviewStatus: "classified" })]));
    await run("no body, no source", new Error("no body"), { [INDEX]: { questions: [{ id: "z" }] } });
    await run("no index", {}, {});
    await run("no text", { save: true }, seed(), [{ output_text: "" }]);
    await run("count", { save: true }, seed(), [reply(verdict("q1"))]);
    await run("unexpected", { save: true }, seed(), [reply(verdict("q1"), verdict("q9"))]);
    await run("duplicate", { save: true }, seed(), [reply(verdict("q1"), verdict("q1"))]);
    await run("model error with text only", { save: true }, seed(), [new Error("invalid image")]);
    await run("another model error with a picture", { save: true }, seedOf([q("q1", { assets: [{ blobName: "a.png" }] })]), [new Error("rate limited")], { "a.png": PNG });
    delete process.env.OPENAI_API_KEY;
    await run("no key", { save: true }, seed(), []);
    delete process.env.AZURE_STORAGE_CONNECTION_STRING;
    await run("no storage", { save: true }, seed(), []);
    await recorded("classify-refusals", out);
  });
  it("a failure while saving stops there, and one moment serves both documents", async () => {
    const out = {};
    for (const step of ["write bank/sources/", "write bank/index/"]) {
      onNote = line => { if (line.startsWith(step)) throw new Error("storage down"); };
      const r = await runClassify({ save: true }, seedOf([q("q1")]), [reply(verdict("q1"))]);
      expect(r.response.status, step).toBe(500);
      out[step] = { log: r.log, stored: r.stored };
    }
    onNote = () => vi.setSystemTime(Date.now() + 60_000);
    out.clock = (await runClassify({ save: true }, seedOf([q("q1")]), [reply(verdict("q1"))])).stored;
    await recorded("classify-storage-failures", out);
  });
});
