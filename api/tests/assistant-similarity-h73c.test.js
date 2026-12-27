import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { downloadJsonOrNull, listJson, mapConcurrent, getReadConcurrency } from "../src/lib/platform-storage.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { instrumentReadCost } from "./helpers/read-cost.js";

// H7-3b-2 — the similarity check (docs/enterprise-assistant-similarity-h73c.md). REAL in-memory blob container and REAL platform-storage
// readers; synthetic data only; no provider anywhere in this file. Part 1: the text side (normalization, the frozen decision, the
// development and held-out numbers). Part 2: the assignment side (which assignments, fail closed, read cost, nothing named).
const cjs = createRequire(import.meta.url);
const T = cjs("../src/lib/assistant/similarity-text.js");
const S = cjs("../src/lib/assistant/assignment-similarity.js");
const DEV = cjs("./fixtures/assistant-similarity-h73c-dev.json");
const HELDOUT = cjs("./fixtures/assistant-similarity-h73c-heldout.json");

const NOW = Date.UTC(2026, 11, 27, 10, 0, 0);
const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const iso = ms => new Date(ms).toISOString();
const CP = "platform/classes/", AP = "platform/assignments/", SP = "platform/submissions/";
const READERS = { downloadJsonOrNull, listJson, mapConcurrent, getReadConcurrency };

// ── Part 1: the text side ─────────────────────────────────────────────────────────────────────────────────────────────────────────
describe("H7-3b-2 similarity text — normalization", () => {
  it("diacritics, the tatweel, the alef forms, ى, ة, ؤ, ئ and a lone ء are normalized; Latin is lower-cased", () => {
    expect(T.normalizeText("اِشرَح الـمَسار أإآٱ مستوى مكتبة مؤتمر قائمة سماء ROUTER")).toBe("اشرح المسار اااا مستوي مكتبه موتمر قايمه سما router");
  });
  it("Arabic-Indic and extended digits become 0-9", () => {
    expect(T.normalizeText("١٩٢.١٦٨.١٠.١ و ۲۵۵")).toBe("192.168.10.1 و 255");
  });
  it("invisible characters (zero-width, bidirectional marks, the BOM) are removed, so a copied word split by one still matches", () => {
    expect(T.normalizeText("القا\u200Bئمة الم\u200Cترا\u200Dبطة \u202Bنص\u202C \uFEFFx")).toBe("القايمه المترابطه نص x");
    expect(T.tokensOf("القا\u200Bئمة")).toEqual(["قايمه"]);
  });
  it("code and Cisco commands stay whole: addresses, interface names, modes and operators are single tokens", () => {
    expect(T.tokensOf("R1(config-if)# ip address 192.168.10.1 255.255.255.0 on g0/1")).toEqual(["r1", "config-if", "#", "ip", "address", "192.168.10.1", "255.255.255.0", "on", "g0/1"]);
    expect(T.tokensOf("if (x % 2 == 0) count++; x += 1")).toEqual(["if", "x", "2", "==", "0", "count", "++", "x", "+=", "1"]);
  });
  it("the article family comes off a word that stays three letters long, never off a short one; framing words are not content", () => {
    expect(T.tokensOf("الراوتر والسويتش بالشبكة للطلاب الذي")).toEqual(["راوتر", "سويتش", "شبكه", "طلاب", "الذي"]);
    expect(T.contentTokens("حل لي هذا السؤال: ما الفرق بين السويتش والهب؟")).toEqual(["فرق", "سويتش", "والهب"]);
  });
  it("never throws on a value that is not a string", () => {
    for (const v of [undefined, null, 5, {}, []]) expect(T.normalizeText(v)).toBe("");
  });
});

describe("H7-3b-2 similarity text — the frozen decision", () => {
  const unit = T.prepareUnit("ما الفرق بين السويتش والهب من حيث إرسال الإطارات داخل الشبكة المحلية؟");
  it("FROZEN is the configuration the record names (changing it is a new evaluation)", () => {
    expect(T.FROZEN).toEqual({ method: "char4", minShared: 12, threshold: 0.5 });
    expect(Object.isFrozen(T.FROZEN)).toBe(true);
  });
  it("EXACT: a verbatim copy matches however short; the containment rule alone would not", () => {
    const short = T.prepareUnit("عرّف البروتوكول.");
    expect(T.matchUnits("عرف البروتوكول", [short])).toBe(true);
    expect(T.containment(T.prepareQuestion("عرف البروتوكول"), short, "char4").shared).toBeLessThan(T.FROZEN.minShared);
  });
  it("CONTAINMENT: a copied question with a wrapper, reordered, or with diacritics matches; an unrelated one does not", () => {
    for (const q of ["حل لي هذا السؤال: ما الفرق بين السويتش والهب من حيث إرسال الإطارات داخل الشبكة المحلية؟", "من حيث إرسال الإطارات داخل الشبكة المحلية، ما الفرق بين الهب والسويتش؟", "ما الفَرق بين السويتش والهَب من حيث ارسال الاطارات داخل الشبكه المحليه"]) expect(T.matchUnits(q, [unit]), q).toBe(true);
    expect(T.matchUnits("ما هو بروتوكول DHCP؟", [unit])).toBe(false);
  });
  it("a short question can never match by vocabulary alone (minShared), even when every feature of it is in the unit", () => {
    const q = T.prepareQuestion("السويتش");
    expect(T.containment(q, unit, "char4").share).toBe(1);
    expect(T.matchUnits(q, [unit])).toBe(false);
  });
  it("the result is a boolean: never which unit matched", () => {
    expect(T.matchUnits("ما الفرق بين السويتش والهب من حيث إرسال الإطارات داخل الشبكة المحلية", [T.prepareUnit("x"), unit])).toBe(true);
  });
});

/** The development / held-out numbers of the FROZEN parameters, as the record states them. */
function evaluate(set, params = T.FROZEN) {
  const units = set.assignments.flatMap(a => S.unitTextsOfAssignment(a)).map(T.prepareUnit);
  const rows = set.queries.map(x => ({ ...x, hit: T.matchUnits(T.prepareQuestion(x.q), units, params) }));
  const pos = rows.filter(r => r.label === "refuse"), neg = rows.filter(r => r.label === "allow");
  return { tp: pos.filter(r => r.hit).length, positives: pos.length, fp: neg.filter(r => r.hit).length, negatives: neg.length, rows };
}

describe("H7-3b-2 similarity — the development and held-out sets (record §3)", () => {
  it("the sets are the ones the record describes (sizes, labels, every query compared with every assignment)", () => {
    expect([DEV.assignments.length, DEV.queries.length, HELDOUT.assignments.length, HELDOUT.queries.length]).toEqual([8, 67, 6, 50]);
    for (const set of [DEV, HELDOUT]) for (const q of set.queries) expect(["refuse", "allow"]).toContain(q.label);
  });
  it("the written selection rule, applied to the DEVELOPMENT set only, chooses FROZEN", () => {
    const order = { tokens: 0, bigrams: 1, char4: 2 };
    const rows = [];
    for (const method of ["tokens", "bigrams", "char4"]) for (const minShared of method === "char4" ? [4, 6, 8, 10, 12, 14] : [2, 3, 4, 5, 6]) for (let t = 50; t <= 100; t += 5) {
      const params = { method, minShared, threshold: t / 100 };
      const e = evaluate(DEV, params);
      rows.push({ ...params, recall: e.tp / e.positives, frr: e.fp / e.negatives });
    }
    const ok = rows.filter(r => r.frr <= 0.10).sort((a, b) => b.recall - a.recall || a.frr - b.frr || order[a.method] - order[b.method] || b.minShared - a.minShared || b.threshold - a.threshold);
    expect({ method: ok[0].method, minShared: ok[0].minShared, threshold: ok[0].threshold }).toEqual(T.FROZEN);
  });
  it("development: 27 of 30 refused (the two translations and the heavy paraphrase missed), 2 of 37 falsely refused", () => {
    const e = evaluate(DEV);
    expect([e.tp, e.positives, e.fp, e.negatives]).toEqual([27, 30, 2, 37]);
    expect(e.rows.filter(r => r.label === "refuse" && !r.hit).map(r => r.kind).sort()).toEqual(["paraphrase-heavy", "translated", "translated"]);
  });
  it("held-out (evaluated once with the frozen parameters): 21 of 24 refused, 4 of 26 falsely refused — pinned as measured", () => {
    const e = evaluate(HELDOUT);
    expect([e.tp, e.positives, e.fp, e.negatives]).toEqual([21, 24, 4, 26]);
    expect(e.rows.filter(r => r.label === "refuse" && !r.hit).map(r => r.kind).sort()).toEqual(["paraphrase-heavy", "translated", "translated"]);
    expect(e.rows.filter(r => r.label === "allow" && r.hit).map(r => r.kind).sort()).toEqual(["topic", "topic-near", "topic-near", "topic-near"]);
  });
  it("every verbatim, wrapped, reordered, split, diacritics, digits, invisible-character, code and solution query is refused on BOTH sets", () => {
    for (const set of [DEV, HELDOUT]) for (const r of evaluate(set).rows) if (["verbatim", "wrapper", "reorder", "split", "diacritics-alef", "digits", "invisible", "code", "solution"].includes(r.kind)) expect(r.hit, r.q).toBe(true);
  });
});

// ── Part 2: the assignment side ───────────────────────────────────────────────────────────────────────────────────────────────────
const STUDENT = Object.freeze({ role: "student", userId: "stu-1", classId: "c-home", sharedClasses: [], displayName: "طالب تجريبي", code: "S0001" });
const cls = (classId, over = {}) => ({ classId, name: "صف " + classId, status: "active", ownerId: "t-" + classId, ...over });
const QUESTION = "اشرح كيف يختار الراوتر المسار الأفضل لإرسال حزمة إلى شبكة بعيدة مستعينًا بجدول التوجيه";
const SOLUTION = "يبحث الراوتر في جدول التوجيه عن أطول تطابق لعنوان الشبكة الهدف ثم يرسل الحزمة عبر الواجهة المرتبطة بذلك المدخل";
/** A homework of c-home, open now (opened yesterday, due tomorrow), with one question and its model answer. */
const hw = (id = "h1", over = {}) => ({
  schemaVersion: 2, attemptModelVersion: 2, attemptPolicy: "continuous", assignmentId: id, classId: "c-home", title: "واجب " + id, assignmentType: "homework",
  status: "published", openAt: iso(NOW - DAY), dueAt: iso(NOW + DAY), maxAttempts: 1, durationMinutes: 0,
  examSnapshot: { title: "واجب", questions: [{ id: "q1", type: "open", text: QUESTION, answer: { modelAnswer: SOLUTION } }] },
  createdAt: iso(NOW - 2 * DAY), updatedAt: iso(NOW - 2 * DAY), publishedAt: iso(NOW - 2 * DAY), ...over
});
function seedOf({ classes = [cls("c-home")], assignments = [], submissions = [] } = {}) {
  const seed = {};
  for (const c of classes) seed[CP + c.classId + ".json"] = c;
  for (const a of assignments) seed[AP + a.assignmentId + ".json"] = a;
  for (const s of submissions) seed[SP + s.assignmentId + "/" + s.studentId + ".json"] = s;
  return seed;
}
async function decide(spec = {}, { question = QUESTION, now = NOW, deps = {}, raw = {}, stu = STUDENT } = {}) {
  const ctx = createMemoryContainer(seedOf(spec));
  for (const [name, text] of Object.entries(raw)) ctx.store.set(name, { content: Buffer.from(text, "utf8"), etag: "raw-" + name });
  const rc = instrumentReadCost(ctx.container);
  const result = await S.decideAssignmentSimilarity({ container: ctx.container, student: stu, question, nowMs: now }, { ...READERS, ...deps });
  expect(rc.ops.uploads, "the similarity check never writes").toEqual([]);
  expect(rc.ops.deletes, "the similarity check never deletes").toEqual([]);
  return { result, rc };
}
const SIMILAR = { open: false, code: "ASSISTANT_SIMILAR_TO_ASSIGNMENT", reason: "SIMILAR_TO_OPEN_ASSIGNMENT" };
const NO_MATCH = { open: true, code: null, reason: "NO_MATCH" };
const unknownBy = reason => ({ open: false, code: "ASSISTANT_UNAVAILABLE", reason });

describe("H7-3b-2 similarity — which assignments are compared", () => {
  it("an OPEN homework of the home class: its question and its solution both match; an unrelated question does not", async () => {
    expect((await decide({ assignments: [hw()] })).result).toEqual(SIMILAR);
    expect((await decide({ assignments: [hw()] }, { question: "هل هذا صحيح: " + SOLUTION })).result).toEqual(SIMILAR);
    expect((await decide({ assignments: [hw()] }, { question: "ما هو بروتوكول DHCP وما وظيفته في الشبكة؟" })).result).toEqual(NO_MATCH);
  });
  it("the solution side covers every solution key: reference solutions, explanations, option feedback, hints", async () => {
    const code = "public static int CountEven(Stack<int> s) { Stack<int> temp = new Stack<int>(); int count = 0; while (s.Count > 0) { int x = s.Pop(); if (x % 2 == 0) count++; temp.Push(x); } return count; }";
    for (const q of [{ id: "q1", text: "اكتب دالة", answer: { referenceSolutions: [code] } }, { id: "q1", text: "اكتب دالة", explanation: code }, { id: "q1", text: "اختر", options: [{ text: "أ", feedback: code }] }, { id: "q1", text: "اكتب دالة", hints: [code] }]) {
      expect((await decide({ assignments: [hw("h1", { examSnapshot: { questions: [q] } })] }, { question: code + " ليش ما بيشتغل؟" })).result, JSON.stringify(Object.keys(q))).toEqual(SIMILAR);
    }
  });
  it("both stored shapes are read (sections[].questions and the flat list), and the assignment's own instructions", async () => {
    expect((await decide({ assignments: [hw("h1", { examSnapshot: { sections: [{ id: "s1", questions: [{ id: "q1", text: QUESTION }] }] } })] })).result).toEqual(SIMILAR);
    expect((await decide({ assignments: [hw("h1", { instructions: QUESTION, examSnapshot: { questions: [] } })] })).result).toEqual(SIMILAR);
  });
  it("a SHARED class counts like the home class; an archived class, a class the student is not in, and a missing shared class do not", async () => {
    const shared = { ...STUDENT, sharedClasses: [{ classId: "c-shared" }] };
    expect((await decide({ classes: [cls("c-home"), cls("c-shared")], assignments: [hw("h1", { classId: "c-shared" })] }, { stu: shared })).result).toEqual(SIMILAR);
    expect((await decide({ classes: [cls("c-home"), cls("c-shared", { status: "archived" })], assignments: [hw("h1", { classId: "c-shared" })] }, { stu: shared })).result).toEqual(NO_MATCH);
    expect((await decide({ classes: [cls("c-home"), cls("c-other")], assignments: [hw("h1", { classId: "c-other" })] })).result).toEqual(NO_MATCH);
    expect((await decide({ classes: [cls("c-home")], assignments: [hw("h1", { classId: "c-shared" })] }, { stu: shared })).result).toEqual(NO_MATCH);
  });
  it("only the student's OPEN classes are asked of the class reader, and a document it lists under a class but of another class is ignored", async () => {
    const asked = [];
    const load = async (_c, ids) => { asked.push(ids); return { byClass: new Map([["c-home", [hw("h1", { classId: "c-other" })]]]) }; };
    const shared = { ...STUDENT, sharedClasses: [{ classId: "c-arch" }] };
    const { result } = await decide({ classes: [cls("c-home"), cls("c-arch", { status: "archived" })] }, { stu: shared, deps: { loadPublishedAssignmentsForClasses: load } });
    expect(asked).toEqual([["c-home"]]);
    expect(result).toEqual(NO_MATCH);
  });
  it("the WINDOW: not yet open, closed, draft → not compared; undated and published → compared; the student's OWN extension keeps it open, a classmate's does not", async () => {
    expect((await decide({ assignments: [hw("h1", { openAt: iso(NOW + HOUR) })] })).result).toEqual(NO_MATCH);
    expect((await decide({ assignments: [hw("h1", { openAt: iso(NOW - 3 * DAY), dueAt: iso(NOW - DAY) })] })).result).toEqual(NO_MATCH);
    expect((await decide({ assignments: [hw("h1", { status: "draft" })] })).result).toEqual(NO_MATCH);
    expect((await decide({ assignments: [hw("h1", { dueAt: "" })] })).result).toEqual(SIMILAR);
    const closed = hw("h1", { openAt: iso(NOW - 3 * DAY), dueAt: iso(NOW - DAY) });
    const ext = sid => ({ schemaVersion: 1, assignmentId: "h1", studentId: sid, attempts: [], activeAttempt: null, dueAtOverride: iso(NOW + HOUR), updatedAt: iso(NOW - DAY) });
    expect((await decide({ assignments: [closed], submissions: [ext("stu-1")] })).result).toEqual(SIMILAR);
    expect((await decide({ assignments: [closed], submissions: [ext("stu-2")] })).result).toEqual(NO_MATCH);
  });
  it("boundaries: compared up to the due date plus the clock margin, not a millisecond after; from openAt minus the margin", async () => {
    const due = NOW - HOUR;
    const a = hw("h1", { openAt: iso(NOW - 3 * DAY), dueAt: iso(due) });
    expect((await decide({ assignments: [a] }, { now: due + 120000 })).result).toEqual(SIMILAR);
    expect((await decide({ assignments: [a] }, { now: due + 120001 })).result).toEqual(NO_MATCH);
    const open = NOW + HOUR;
    const b = hw("h1", { openAt: iso(open) });
    expect((await decide({ assignments: [b] }, { now: open - 120000 })).result).toEqual(SIMILAR);
    expect((await decide({ assignments: [b] }, { now: open - 120001 })).result).toEqual(NO_MATCH);
  });
  it("ANY assignment type is compared (homework, practice, untyped, exam); an absent snapshot has nothing to compare", async () => {
    for (const assignmentType of ["homework", "practice", undefined, "exam", "quiz"]) expect((await decide({ assignments: [hw("h1", { assignmentType })] })).result, String(assignmentType)).toEqual(SIMILAR);
    expect((await decide({ assignments: [hw("h1", { examSnapshot: undefined })] })).result).toEqual(NO_MATCH);
  });
});

describe("H7-3b-2 similarity — fails closed (never «no match» on a state it cannot read)", () => {
  it("a present but malformed snapshot or question of an OPEN assignment → DOCUMENT_CORRUPT", async () => {
    for (const examSnapshot of ["text", [], { questions: "x" }, { sections: "x" }, { sections: [{ questions: "x" }] }, { sections: [5] }, { questions: [5] }]) {
      expect((await decide({ assignments: [hw("h1", { examSnapshot })] })).result, JSON.stringify(examSnapshot)).toEqual(unknownBy("DOCUMENT_CORRUPT"));
    }
  });
  it("an unsafe assignment id, an unparsable window, a malformed late policy, an unreadable own submission or extension", async () => {
    expect((await decide({ assignments: [hw("h1", { assignmentId: "../x" })] })).result).toEqual(unknownBy("DOCUMENT_CORRUPT"));
    expect((await decide({ assignments: [hw("h1", { dueAt: "tomorrow" })] })).result).toEqual(unknownBy("WINDOW_INVALID"));
    expect((await decide({ assignments: [hw("h1", { latePolicy: { mode: "bogus" } })] })).result).toEqual(unknownBy("WINDOW_INVALID"));
    const closed = hw("h1", { openAt: iso(NOW - 3 * DAY), dueAt: iso(NOW - DAY) });
    expect((await decide({ assignments: [closed] }, { raw: { [SP + "h1/stu-1.json"]: "{ broken" } })).result).toEqual(unknownBy("STORAGE_ERROR"));
    expect((await decide({ assignments: [closed], submissions: [{ assignmentId: "h1", studentId: "stu-1", dueAtOverride: "soon" }] })).result).toEqual(unknownBy("WINDOW_INVALID"));
  });
  it("storage: an unreadable class document, a failing class reader, a missing reader, the deadline", async () => {
    expect((await decide({ assignments: [hw()] }, { raw: { [CP + "c-home.json"]: "{ broken" } })).result).toEqual(unknownBy("STORAGE_ERROR"));
    expect((await decide({ assignments: [hw()] }, { deps: { loadPublishedAssignmentsForClasses: async () => { throw new Error("down"); } } })).result).toEqual(unknownBy("STORAGE_ERROR"));
    expect((await decide({ assignments: [hw()] }, { deps: { loadPublishedAssignmentsForClasses: async () => ({ byClass: new Map() }) } })).result).toEqual(unknownBy("PARTIAL_READ"));
    for (const key of Object.keys(READERS)) expect((await decide({ assignments: [hw()] }, { deps: { [key]: undefined } })).result, key).toEqual(unknownBy("STORAGE_ERROR"));
    const slow = async () => new Promise(r => setTimeout(() => r({ byClass: new Map([["c-home", []]]) }), 200));
    expect((await decide({ assignments: [hw()] }, { deps: { loadPublishedAssignmentsForClasses: slow, timeoutMs: 20 } })).result).toEqual(unknownBy("STORAGE_TIMEOUT"));
  });
  it("a class document that is not a document, an unknown identity, a malformed membership, an untrusted clock", async () => {
    expect((await decide({}, { raw: { [CP + "c-home.json"]: "[1,2]" } })).result).toEqual(unknownBy("CLASS_UNREADABLE"));
    expect((await decide({ assignments: [hw()] }, { stu: { ...STUDENT, role: "teacher" } })).result).toEqual(unknownBy("IDENTITY_UNKNOWN"));
    expect((await decide({ assignments: [hw()] }, { stu: { ...STUDENT, sharedClasses: "c-x" } })).result).toEqual(unknownBy("MEMBERSHIP_UNKNOWN"));
    expect((await decide({ assignments: [hw()] }, { now: 0 })).result).toEqual(unknownBy("CLOCK_UNTRUSTED"));
  });
  it("more assignment text than MAX_TEXT_CHARS → TEXT_LIMIT (never a partial comparison)", async () => {
    const big = "سؤال طويل جدا ".repeat(Math.ceil(S.MAX_TEXT_CHARS / 14) + 10);
    expect((await decide({ assignments: [hw("h1", { examSnapshot: { questions: [{ id: "q1", text: big }] } })] }, { question: "سؤال قصير عن شيء آخر تماما" })).result).toEqual(unknownBy("TEXT_LIMIT"));
  });
});

describe("H7-3b-2 similarity — read cost and what the result carries", () => {
  it("fixed read count: the classes, the class reader's scan, and the own submission ONLY of an assignment whose class window closed", async () => {
    const closed = hw("h2", { openAt: iso(NOW - 3 * DAY), dueAt: iso(NOW - DAY) });
    const { rc } = await decide({ classes: [cls("c-home"), cls("c-other")], assignments: [hw("h1"), closed, hw("h3", { classId: "c-other" })] }, { question: "سؤال لا علاقة له بأي واجب" });
    const snap = rc.snapshot();
    expect(rc.downloadsExact(CP + "c-home.json")).toBe(1);
    expect(rc.downloadsOf(CP + "c-other")).toBe(0);
    expect(rc.downloadsOf(SP)).toBe(1);                       // h2's own submission only (h1 is open for the class; h3 is another class's)
    expect(rc.downloadsExact(SP + "h2/stu-1.json")).toBe(1);
    expect(rc.listsUnder(SP)).toBe(0);                        // never a listing of submissions (no classmate's document)
    expect({ lists: snap.lists, downloads: snap.downloads }).toEqual({ lists: 1, downloads: 6 });   // the index control, 1 class, the scan of 3 assignments, 1 submission
  });
  it("the result is one of the frozen objects { open, code, reason }: no assignment id, title or text", async () => {
    const { result } = await decide({ assignments: [hw()] });
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.keys(result).sort()).toEqual(["code", "open", "reason"]);
    expect(JSON.stringify(result)).not.toMatch(/h1|واجب|راوتر/);
  });
});
