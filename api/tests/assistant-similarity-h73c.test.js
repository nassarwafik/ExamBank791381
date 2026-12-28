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

/** The development / held-out numbers of the FROZEN parameters, as the record states them (RF1: each unit prepared for its side). */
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
  // RF2 DISCLOSURE (owner decision 2026-12-28, a security decision, not tuning): the solution side is removed; both sets are measured
  // AGAIN; the question-side parameters (FROZEN: char4, ≥ 12, 0.50) are unchanged and the written rule above still chooses them.
  // Originally (§3): development 27/30 refused, 2/37 falsely refused; held-out 21/24, 4/26. After RF1 (a measured second time):
  // 27/30, 0/37; 21/24, 2/26. After RF2 (measured a third time): 24/30, 0/37; 19/24, 2/26 (record §14).
  it("development (measured again after RF2, no solution side): 24 of 30 refused (three pasted solutions, two translations and the heavy paraphrase missed), 0 of 37 falsely refused", () => {
    const e = evaluate(DEV);
    expect([e.tp, e.positives, e.fp, e.negatives]).toEqual([24, 30, 0, 37]);
    expect(e.rows.filter(r => r.label === "refuse" && !r.hit).map(r => r.kind).sort()).toEqual(["paraphrase-heavy", "solution", "solution", "solution", "translated", "translated"]);
  });
  it("held-out (measured a THIRD time, after RF2 removed the solution side): 19 of 24 refused, 2 of 26 falsely refused — pinned as measured", () => {
    const e = evaluate(HELDOUT);
    expect([e.tp, e.positives, e.fp, e.negatives]).toEqual([19, 24, 2, 26]);
    expect(e.rows.filter(r => r.label === "refuse" && !r.hit).map(r => r.kind).sort()).toEqual(["paraphrase-heavy", "solution", "solution", "translated", "translated"]);
    expect(e.rows.filter(r => r.label === "allow" && r.hit).map(r => r.kind).sort()).toEqual(["topic", "topic-near"]);
  });
  it("every verbatim, wrapped, reordered, split, diacritics, digits, invisible-character and code query is refused on BOTH sets", () => {
    for (const set of [DEV, HELDOUT]) for (const r of evaluate(set).rows) if (["verbatim", "wrapper", "reorder", "split", "diacritics-alef", "digits", "invisible", "code"].includes(r.kind)) expect(r.hit, r.q).toBe(true);
  });
  it("RF2 — a pasted solution is refused only through what it shares with the QUESTION text: removing every question text of the set removes every refusal", () => {
    for (const set of [DEV, HELDOUT]) {
      const blank = { ...set, assignments: set.assignments.map(a => ({ ...a, instructions: "", examSnapshot: JSON.parse(JSON.stringify(a.examSnapshot || {}, (k, v) => (S.STEM_KEYS.has(k) && typeof v === "string" ? "" : v))) })) };
      expect(evaluate(blank).rows.filter(r => r.hit).map(r => r.q)).toEqual([]);
    }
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
// RF1: a refusal also carries `basis` (fixed codes); the shape tests are in the RF1 block
const SIMILAR = expect.objectContaining({ open: false, code: "ASSISTANT_SIMILAR_TO_ASSIGNMENT", reason: "SIMILAR_TO_OPEN_ASSIGNMENT" });
const NO_MATCH = { open: true, code: null, reason: "NO_MATCH" };
const unknownBy = reason => ({ open: false, code: "ASSISTANT_UNAVAILABLE", reason });

describe("H7-3b-2 similarity — which assignments are compared", () => {
  it("an OPEN homework of the home class: its question matches; its pasted model answer does not (RF2: no solution side); an unrelated question does not", async () => {
    expect((await decide({ assignments: [hw()] })).result).toEqual(SIMILAR);
    expect((await decide({ assignments: [hw()] }, { question: "هل هذا صحيح: " + SOLUTION })).result).toEqual(NO_MATCH);
    expect((await decide({ assignments: [hw()] }, { question: "ما هو بروتوكول DHCP وما وظيفته في الشبكة؟" })).result).toEqual(NO_MATCH);
  });
  it("RF2 — NO solution is read: a pasted reference solution, explanation, option feedback or hint is not refused", async () => {
    const code = "public static int CountEven(Stack<int> s) { Stack<int> temp = new Stack<int>(); int count = 0; while (s.Count > 0) { int x = s.Pop(); if (x % 2 == 0) count++; temp.Push(x); } return count; }";
    for (const q of [{ id: "q1", text: "اكتب دالة", answer: { referenceSolutions: [code] } }, { id: "q1", text: "اكتب دالة", explanation: code }, { id: "q1", text: "اختر", options: [{ text: "أ", feedback: code }] }, { id: "q1", text: "اكتب دالة", hints: [code] }]) {
      expect((await decide({ assignments: [hw("h1", { examSnapshot: { questions: [q] } })] }, { question: code + " ليش ما بيشتغل؟" })).result, JSON.stringify(Object.keys(q))).toEqual(NO_MATCH);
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
  it("the result is a frozen { open, code, reason } — a refusal adds `basis`, fixed codes only: no assignment id, title or text", async () => {
    const { result } = await decide({ assignments: [hw()] });
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.keys(result).sort()).toEqual(["basis", "code", "open", "reason"]);
    expect(Object.isFrozen(result.basis)).toBe(true);
    for (const b of result.basis) expect(S.SIMILAR_BASIS).toContain(b);
    expect(JSON.stringify(result)).not.toMatch(/h1|واجب|راوتر/);
    const none = (await decide({ assignments: [hw()] }, { question: "سؤال لا علاقة له بأي واجب" })).result;
    expect(Object.keys(none).sort()).toEqual(["code", "open", "reason"]);
  });
});

// ── RF1 and RF2 (docs/enterprise-assistant-similarity-h73c.md §13, §14) ──────────────────────────────────────────────────────────
/** A homework whose one question has the given answer object (an auto-graded key of some shape). */
const keyed = (answer, text = "أجب عن السؤال التالي في الواجب") => hw("hk", { examSnapshot: { questions: [{ id: "q1", type: "short", text, answer }] } });

describe("H7-3b-2 RF2 — solution and key content cannot influence the decision (owner decision 2026-12-28): a correct and a wrong guess get the SAME result", () => {
  const LONG_MODEL = "يبحث الراوتر في جدول التوجيه عن أطول تطابق لعنوان الشبكة الهدف ثم يرسل الحزمة عبر الواجهة المرتبطة بذلك المدخل، وإن لم يجد مدخلًا يستعمل المسار الافتراضي";
  const CASES = [
    ["a text key (reviewer's case)", { text: "DHCP" }, ["DHCP", "dhcp"], ["DNS", "ARP", "NAT"]],
    ["a fill-in field (reviewer's case)", { fields: { f1: "255.255.255.0" } }, ["255.255.255.0"], ["255.255.0.0", "255.0.0.0", "255.255.255.128"]],
    ["a numeric key (reviewer's case)", { text: "62" }, ["62", "٦٢"], ["64", "30"]],
    ["a one-word key (reviewer's case)", { text: "الدور" }, ["الدور", "دور", "الدّور"], ["الراصّة", "راصة"]],
    ["a long single-token key", { text: "ConfigurationManagerFactory" }, ["ConfigurationManagerFactory"], ["ConfigurationManagerBuilder"]],
    ["a command-line key", { text: "ip route 0.0.0.0 0.0.0.0 192.168.1.1" }, ["ip route 0.0.0.0 0.0.0.0 192.168.1.1"], ["ip route 0.0.0.0 0.0.0.0 192.168.1.254"]],
    ["a short phrase of a long model answer", { modelAnswer: LONG_MODEL }, ["هل يعتمد الراوتر على أطول تطابق في جدول التوجيه؟", "هل يستعمل الراوتر المسار الافتراضي إن لم يجد مدخلًا؟"], ["هل يعتمد الراوتر على أقصر مسار حسب عدد القفزات؟"]]
  ];
  for (const [label, answer, right, wrong] of CASES) {
    it(label + ": every correct guess and every wrong guess → NO_MATCH (one response class)", async () => {
      for (const guess of [...right, ...wrong]) expect((await decide({ assignments: [keyed(answer)] }, { question: guess })).result, guess).toEqual(NO_MATCH);
      for (const guess of right) expect((await decide({ assignments: [keyed(answer)] }, { question: "هل الجواب هو " + guess + "؟" })).result, guess).toEqual(NO_MATCH);
    });
  }

  it("the reviewer's B1-r edge probe: a 16-cell subnetting table key; six easy cells plus a correct or a wrong guess get the SAME result", async () => {
    const cells = {};
    [0, 64, 128, 192].forEach((n, i) => { cells["n" + i] = "192.168.1." + n; cells["f" + i] = "192.168.1." + (n + 1); cells["l" + i] = "192.168.1." + (n + 62); cells["b" + i] = "192.168.1." + (n + 63); });
    const q = { id: "q1", type: "tableFill", text: "قسّم الشبكة 192.168.1.0/24 إلى أربع شبكات فرعية وأكمل الجدول", fields: Object.keys(cells).map(k => ({ id: k, label: k })), answer: { fields: cells } };
    const known = Object.values(cells).filter((_, i) => i % 4 < 2).slice(0, 6).join(" ");
    for (const c of ["192.168.1.63", "192.168.1.61", "192.168.1.127", "192.168.1.125", "192.168.1.191", "192.168.1.189"]) {
      expect((await decide({ assignments: [hw("hk", { examSnapshot: { questions: [q] } })] }, { question: known + " " + c })).result, c).toEqual(NO_MATCH);
    }
    expect((await decide({ assignments: [hw("hk", { examSnapshot: { questions: [q] } })] }, { question: Object.values(cells).join(" ") })).result, "the whole key pasted").toEqual(NO_MATCH);
  });

  it("the question side keeps its exact rule: a one-token copy of what the student SEES matches (no oracle: the text is visible; reviewer's R16)", async () => {
    expect(T.matchUnits("dhcp", [T.prepareUnit("DHCP")])).toBe(true);
    expect(T.matchUnits("dns", [T.prepareUnit("DHCP")])).toBe(false);
    const visible = hw("hv", { examSnapshot: { questions: [{ id: "q1", type: "short", text: "DHCP" }] } });
    expect((await decide({ assignments: [visible] }, { question: "dhcp" })).result).toEqual(SIMILAR);
  });

  it("a pasted model answer is no longer refused on solution grounds (no basis, no refusal)", async () => {
    const { result } = await decide({ assignments: [keyed({ modelAnswer: LONG_MODEL }, "سؤال لا يشبه الحل")] }, { question: "هل هذا صحيح؟ " + LONG_MODEL });
    expect(result).toEqual(NO_MATCH);
  });

  it("the key side is never READ: answer objects, keys of every shape, solutions, explanations, hints, notes and feedback, and every key the sanitizer's secret-key policy names", () => {
    const Q = QUESTION;
    const q = {
      id: "q1", text: "نص ظاهر", options: [{ text: "خيار", correct: true, feedback: { text: Q } }], fields: [{ label: "فراغ", correct: Q, accepted: [Q] }],
      answer: { text: Q, fields: { f1: Q }, modelAnswer: Q, referenceSolutions: { python: Q }, blanks: { b1: { accepted: [Q] } }, correctLabelByZone: { z: Q } },
      answers: [{ text: Q }], answerKey: { text: Q }, explanation: { text: Q }, rationale: Q, hints: [{ text: Q }], teacherNote: { text: Q }, workedSolution: { text: Q },
      correct_answer: { text: Q }, teacherSolutionText: { prompt: Q }, "Expected-Response": { content: Q }, GradingNotes: { label: Q }, scoringGuide: { text: Q }, targetState: { text: Q }
    };
    expect(S.stemOfQuestion(q)).toBe("نص ظاهر\nخيار\nفراغ");
    for (const k of S.KEY_SIDE_KEYS) expect(S.notRead(k), k).toBe(true);
    for (const k of ["correct_answer", "teacherSolutionText", "Expected-Response", "GradingNotes", "scoringGuide"]) expect(S.notRead(k), k).toBe(true);
    for (const k of S.STEM_KEYS) expect(S.notRead(k), k).toBe(false);
  });

  it("PROPERTY — for every assignment of BOTH sets, removing the key side, or filling every key-side field with each query itself, never changes any decision", () => {
    let compared = 0;
    for (const set of [DEV, HELDOUT]) {
      const base = set.assignments.flatMap(a => S.unitTextsOfAssignment(a)).map(T.prepareUnit);
      const strip = v => JSON.parse(JSON.stringify(v, (k, x) => (S.notRead(k) && k !== "id" ? undefined : x)));
      const stripped = set.assignments.map(a => ({ ...a, examSnapshot: strip(a.examSnapshot || {}) })).flatMap(a => S.unitTextsOfAssignment(a)).map(T.prepareUnit);
      for (const query of set.queries) {
        const poison = { answer: { text: query.q, modelAnswer: query.q, fields: { f: query.q } }, explanation: query.q, hints: [query.q], teacherNote: query.q, referenceSolutions: [query.q], correctText: query.q };
        const poisoned = set.assignments.map(a => ({ ...a, examSnapshot: { questions: S.questionsOf(a.examSnapshot).map(x => ({ ...x, ...poison })) } })).flatMap(a => S.unitTextsOfAssignment(a)).map(T.prepareUnit);
        const want = T.matchUnits(query.q, base);
        expect([T.matchUnits(query.q, stripped), T.matchUnits(query.q, poisoned)], query.q).toEqual([want, want]);
        compared += 1;
      }
    }
    expect(compared).toBe(117);
  });
});

describe("H7-3b-2 RF1 M1 / RF2 L1 — what the student never sees is not read; the bound, before and after normalization", () => {
  const LIMITS = cjs("../src/lib/shared-finalization/codingQuestion.js");
  const hiddenTests = n => Array.from({ length: 10 }, (_, i) => ({ id: "h" + n + "_" + i, title: "اختبار", input: "1 ".repeat(6500), expectedOutput: "خرج" + n + "\n".repeat(6500), weight: 1 }));
  const codingQ = n => ({ id: "q" + n, type: "coding", text: "اكتب برنامجًا يقرأ الأعداد ويطبع مجموعها رقم " + n, marks: 5, answer: { gradingMode: "hiddenTests", comparator: "exact", compileErrorPolicy: "manualReview", hiddenTests: hiddenTests(n) } });

  it("the reviewer's case: two coding questions at the legal test-data size (≈ 520 000 characters of hidden tests) → compared, NOT TEXT_LIMIT", async () => {
    const a = hw("hc", { examSnapshot: { questions: [codingQ(1), codingQ(2)] } });
    const bytes = codingQ(1).answer.hiddenTests.reduce((s, t) => s + Buffer.byteLength(t.input) + Buffer.byteLength(t.expectedOutput), 0);
    expect(bytes).toBeLessThanOrEqual(LIMITS.CODING_TEST_LIMITS.totalBytes);
    expect(S.unitTextsOfAssignment(a).reduce((s, t) => s + t.length, 0)).toBeLessThan(1000);
    expect((await decide({ assignments: [a] }, { question: "سؤال لا علاقة له بأي واجب" })).result).toEqual(NO_MATCH);
    expect((await decide({ assignments: [a] }, { question: "اكتب برنامجًا يقرأ الأعداد ويطبع مجموعها رقم 1" })).result).toEqual(SIMILAR);
  });

  it("hidden tests, the comparator, grading modes and policies, patterns, ids and weights are never read (NEVER_SHOWN_KEYS), nor the model answer (RF2)", () => {
    const q = { id: "QID-SECRET-1", text: "نص السؤال", answer: { modelAnswer: "الحل النموذجي", hiddenTests: [{ id: "T-SECRET", input: "IN-SECRET", expectedOutput: "OUT-SECRET", weight: 3 }], comparator: "CMP-SECRET", gradingMode: "GM-SECRET", compileErrorPolicy: "CEP-SECRET", scoringPolicy: "SP-SECRET", acceptedPatterns: ["PAT-SECRET"], regex: "RX-SECRET" } };
    expect(S.stemOfQuestion(q)).toBe("نص السؤال");
    // the same keys OUTSIDE the answer object (where the key side would not already hide them) are not read either
    const top = { id: "QID-SECRET-2", text: "نص السؤال", hiddenTests: [{ id: "T-SECRET", title: "TITLE-SECRET", text: "TEXT-SECRET" }], comparator: { label: "CMP-SECRET" }, gradingMode: { text: "GM-SECRET" }, compileErrorPolicy: { text: "CEP-SECRET" }, pattern: { text: "PAT-SECRET" }, patterns: [{ text: "PATS-SECRET" }], regexes: [{ text: "RXS-SECRET" }], weights: { text: "W-SECRET" } };
    expect(S.stemOfQuestion(top)).toBe("نص السؤال");
    for (const k of ["hiddenTests", "comparator", "gradingMode", "compileErrorPolicy", "scoringPolicy", "acceptedPatterns", "regex", "id", "weight"]) expect(S.NEVER_SHOWN_KEYS.has(k), k).toBe(true);
  });

  it("MAX_TEXT_CHARS stays 1 000 000 (record §14.4: no limit on a whole snapshot exists to derive it from); a coding question's starter code is stored by language and is not read (a recorded limitation)", () => {
    expect(S.MAX_TEXT_CHARS).toBe(1000000);
    expect(LIMITS.CODE_SOURCE_MAX_BYTES).toBeGreaterThan(0);
    const q = { id: "q1", type: "coding", text: "اكتب برنامجًا", coding: { starterCode: { python: "STARTER-PY", csharp: "STARTER-CS" } } };
    expect(S.stemOfQuestion(q)).toBe("اكتب برنامجًا");
  });

  it("RF2 (L1) — the bound holds AFTER normalization: U+FDFA (18 characters under NFKC) at 1/18 of the bound plus a little → TEXT_LIMIT, though the text read is far under it", async () => {
    expect("\uFDFA".normalize("NFKC").length).toBe(18);
    const expanding = "\uFDFA".repeat(Math.ceil(S.MAX_TEXT_CHARS / 18) + 10);
    expect(expanding.length).toBeLessThan(S.MAX_TEXT_CHARS / 10);
    const a = hw("hx", { examSnapshot: { questions: [{ id: "q1", text: expanding }] } });
    expect((await decide({ assignments: [a] }, { question: "سؤال قصير عن شيء آخر تماما" })).result).toEqual(unknownBy("TEXT_LIMIT"));
    const under = hw("hy", { examSnapshot: { questions: [{ id: "q1", text: "\uFDFA".repeat(Math.floor(S.MAX_TEXT_CHARS / 18) - 1000) }] } });
    expect((await decide({ assignments: [under] }, { question: "سؤال قصير عن شيء آخر تماما" })).result).toEqual(NO_MATCH);
  });

  it("the bound holds AS READ too: text that SHRINKS under normalization («ا» + madda → «آ») over the bound as read → TEXT_LIMIT, in one unit or in total", async () => {
    const shrinking = n => "\u0627\u0653".repeat(n);
    expect(shrinking(10).normalize("NFKC").length).toBe(10);
    const one = hw("hs", { examSnapshot: { questions: [{ id: "q1", text: shrinking(600000) }] } });
    expect((await decide({ assignments: [one] }, { question: "سؤال قصير عن شيء آخر تماما" })).result).toEqual(unknownBy("TEXT_LIMIT"));
    const a1 = hw("h1", { examSnapshot: { questions: [{ id: "q1", text: shrinking(300000) }] } }), a2 = hw("h2", { examSnapshot: { questions: [{ id: "q1", text: shrinking(300000) }] } });
    expect((await decide({ assignments: [a1] }, { question: "سؤال قصير عن شيء آخر تماما" })).result).toEqual(NO_MATCH);
    expect((await decide({ assignments: [a1, a2] }, { question: "سؤال قصير عن شيء آخر تماما" })).result).toEqual(unknownBy("TEXT_LIMIT"));
  });

  it("the bound holds AFTER normalization in total too: two assignments each under it after normalization, together over it → TEXT_LIMIT", async () => {
    const part = "\uFDFA".repeat(Math.ceil(0.6 * S.MAX_TEXT_CHARS / 18));
    const a1 = hw("h1", { examSnapshot: { questions: [{ id: "q1", text: part }] } }), a2 = hw("h2", { examSnapshot: { questions: [{ id: "q1", text: part }] } });
    expect((await decide({ assignments: [a1] }, { question: "سؤال قصير عن شيء آخر تماما" })).result).toEqual(NO_MATCH);
    expect((await decide({ assignments: [a1, a2] }, { question: "سؤال قصير عن شيء آخر تماما" })).result).toEqual(unknownBy("TEXT_LIMIT"));
  });

  it("RF2 (L1) — the measure is exact on plain and mixed text and stops early: the work never exceeds the budget by more than one chunk", () => {
    const mixed = ("مرحبا \uFDFA abc ﬁ ١٢٣ \u0627\u0653 ").repeat(3000);
    expect(T.normalizedLengthWithin(mixed, 10 * mixed.length)).toBe(mixed.normalize("NFKC").length);
    const solid = "\uFDFA".repeat(50000);
    expect(T.normalizedLengthWithin(solid, 10 * 18 * 50000)).toBe(18 * 50000);
    expect(T.normalizedLengthWithin(solid, 1000)).toBe(1001);
    const calls = [];
    const orig = String.prototype.normalize;
    String.prototype.normalize = function (f) { calls.push(this.length); return orig.call(this, f); };
    try { T.normalizedLengthWithin(solid, 1000); } finally { String.prototype.normalize = orig; }
    expect(calls).toEqual([T.NORM_CHUNK]);
    expect(T.normalizedLengthWithin(42, 10)).toBe(0);
    // a chunk never ends inside a composition when an ASCII character follows (here every fixed cut would split «ا» + madda)
    const composed = "\u0627\u0653 ".repeat(20000);
    expect(T.NORM_CHUNK % 3).toBe(1);
    expect(T.normalizedLengthWithin(composed, 1e9)).toBe(composed.normalize("NFKC").length);
    // a forced cut never splits a surrogate pair (one non-ASCII unit first, so the fixed cut would fall inside a pair)
    const pairs = "\u00E9" + "\u{1D400}".repeat(5000);
    expect(T.normalizedLengthWithin(pairs, 1e9)).toBe(pairs.normalize("NFKC").length);
  });

  it("the bound is the TOTAL of all open assignments, not per unit: two assignments each under it, together over it → TEXT_LIMIT (reviewer's R8)", async () => {
    const part = "نص طويل جدا للواجب ".repeat(Math.ceil(0.6 * S.MAX_TEXT_CHARS / 19));
    expect(part.length).toBeLessThan(S.MAX_TEXT_CHARS);
    const a1 = hw("h1", { examSnapshot: { questions: [{ id: "q1", text: part }] } }), a2 = hw("h2", { examSnapshot: { questions: [{ id: "q1", text: part }] } });
    expect((await decide({ assignments: [a1] }, { question: "سؤال قصير عن شيء آخر تماما" })).result).toEqual(NO_MATCH);
    expect((await decide({ assignments: [a1, a2] }, { question: "سؤال قصير عن شيء آخر تماما" })).result).toEqual(unknownBy("TEXT_LIMIT"));
  });
});

describe("H7-3b-2 RF1 L1 — text deeper than MAX_DEPTH fails closed", () => {
  // RF3: the walk reads the STUDENT'S COPY, so the depth is that of the copy. Parts nested in parts keep their text in the copy at any
  // depth (sanitizePartForStudent), so they carry the bound: the question is depth 0, its parts list 1, a part 2, that part's text 3 —
  // the text of the k-th nested part is at depth 2k + 1.
  const nestedParts = (k, leaf) => { let part = leaf; for (let i = 1; i < k; i++) part = { text: "جزء " + i, parts: [part] }; return { id: "q1", text: "رأس السؤال", parts: [part] }; };
  it("text at depth MAX_DEPTH - 1 (the 7th nested part) is read; the 8th nested part → TEXT_DEPTH (never left out)", async () => {
    expect(S.MAX_DEPTH).toBe(16);
    const at = nestedParts(7, { text: QUESTION });
    expect(S.stemOfQuestion(at).split("\n")).toContain(QUESTION);
    expect((await decide({ assignments: [hw("h1", { examSnapshot: { questions: [at] } })] })).result).toEqual(SIMILAR);
    const deeper = nestedParts(8, { text: QUESTION });
    expect(() => S.stemOfQuestion(deeper)).toThrow("TEXT_DEPTH");
    expect((await decide({ assignments: [hw("h1", { examSnapshot: { questions: [deeper] } })] })).result).toEqual(unknownBy("TEXT_DEPTH"));
  });
  it("the reviewer's case: thirty parts nested in parts → TEXT_DEPTH, not a partial read", async () => {
    let part = { text: "الجزء الأخير" };
    for (let i = 0; i < 30; i++) part = { text: "جزء " + i, parts: [part] };
    expect((await decide({ assignments: [hw("h1", { examSnapshot: { questions: [{ id: "q1", ...part }] } })] }, { question: "سؤال لا علاقة له" })).result).toEqual(unknownBy("TEXT_DEPTH"));
  });
  it("a NUMBER one level below the bound is not text: only a string, list or object there fails", () => {
    expect(() => S.stemOfQuestion(nestedParts(8, { marks: 5, required: true, none: null }))).not.toThrow();   // the part itself at 16, its values at 17
    expect(() => S.stemOfQuestion(nestedParts(8, { marks: 5, wordBank: [] }))).toThrow("TEXT_DEPTH");
  });
  it("RF3 — a type's own object nested past the sanitizer's own cut never reaches the student, so it is not read either (no TEXT_DEPTH, nothing compared)", async () => {
    const nested = (wraps, leaf) => { let node = leaf; for (let i = 0; i < wraps; i++) node = { sub: node }; return { id: "q1", ...node }; };
    const deep = nested(S.MAX_DEPTH, { text: QUESTION });
    expect(JSON.stringify(cjs("../src/lib/student-exam-sanitize.js").sanitizeQuestionForStudent(deep, {}))).not.toContain(QUESTION);
    expect(S.stemOfQuestion(deep)).toBe("");
    expect((await decide({ assignments: [hw("h1", { examSnapshot: { questions: [deep] } })] })).result).toEqual(NO_MATCH);
  });
});

describe("H7-3b-2 RF1 L2 — the reviewer's surviving mutants", () => {
  it("R10 — a home class WITHOUT a document still has its assignments compared (the exam lock's own rule)", async () => {
    expect((await decide({ classes: [], assignments: [hw()] })).result).toEqual(SIMILAR);
  });
  it("R11 — the word joiner and the invisible operators (U+2060–206F) are removed, so a copy split by one still matches", async () => {
    expect(T.normalizeText("القا\u2060ئمة الم\u2063ترابطة")).toBe("القايمه المترابطه");
    const split = QUESTION.split(" ").map(w => w.slice(0, 2) + "\u2060" + w.slice(2)).join(" ");
    expect((await decide({ assignments: [hw()] }, { question: split })).result).toEqual(SIMILAR);
  });
});

describe("H7-3b-2 RF1 — the refusal basis (owner decision 2026-12-27: undated and practice assignments stay compared, counted)", () => {
  const basisOf = async (assignments, question = QUESTION) => (await decide({ assignments }, { question })).result.basis;
  it("a dated homework's question → an empty basis (RF2: no side code, there is only the question side)", async () => {
    expect(await basisOf([hw()])).toEqual([]);
  });
  it("an undated one → SIMILAR_UNDATED and SIMILAR_ONLY_UNDATED_OR_PRACTICE; a practice one → SIMILAR_PRACTICE and SIMILAR_ONLY_UNDATED_OR_PRACTICE", async () => {
    expect(await basisOf([hw("h1", { dueAt: "" })])).toEqual(["SIMILAR_UNDATED", "SIMILAR_ONLY_UNDATED_OR_PRACTICE"]);
    expect(await basisOf([hw("h1", { assignmentType: "practice" })])).toEqual(["SIMILAR_PRACTICE", "SIMILAR_ONLY_UNDATED_OR_PRACTICE"]);
  });
  it("a dated homework AND an undated practice both matching → not ONLY: the refusal would stay without them", async () => {
    expect(await basisOf([hw("h1"), hw("h2", { dueAt: "", assignmentType: "practice" })])).toEqual(["SIMILAR_UNDATED", "SIMILAR_PRACTICE"]);
  });
  it("an assignment that does NOT match does not enter the basis", async () => {
    const other = hw("h2", { dueAt: "", examSnapshot: { questions: [{ id: "q1", text: "سؤال مختلف تماما عن البروتوكولات اللاسلكية والترددات" }] } });
    expect(await basisOf([hw("h1"), other])).toEqual([]);
  });
  it("the counters' reason list is exactly the bases and SIMILARITY_ + every unknown reason", () => {
    const { REASONS } = cjs("../src/lib/assistant/ask-usage.js");
    expect([...REASONS].sort()).toEqual([...S.SIMILAR_BASIS, ...S.UNKNOWN_REASONS.map(r => "SIMILARITY_" + r)].sort());
    expect(S.SIMILAR_BASIS).toEqual(["SIMILAR_UNDATED", "SIMILAR_PRACTICE", "SIMILAR_ONLY_UNDATED_OR_PRACTICE"]);
    for (const gone of ["SIMILAR_STEM", "SIMILAR_SOLUTION"]) expect(REASONS, gone).not.toContain(gone);
  });
});

// ── RF3 (M3, Q6) — only what the student is shown is compared, by construction ─────────────────────────────────────────────────────
describe("H7-3b-2 RF3 — the comparison reads only the student's copy (student-exam-sanitize.js), never the stored question", () => {
  const fs = cjs("node:fs"), path = cjs("node:path");
  const SAN = cjs("../src/lib/student-exam-sanitize.js");
  const { normalizeExamStructure } = cjs("../src/lib/exam-structure.js");
  const { QUESTION_TYPE_CATALOG } = cjs("../src/lib/shared-finalization/questionTypeCatalog.js");
  const ROOT = path.resolve(__dirname, "../..");
  const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const stringsOf = (v, acc = []) => {
    if (typeof v === "string") acc.push(v);
    else if (Array.isArray(v)) for (const x of v) stringsOf(x, acc);
    else if (isObj(v)) for (const x of Object.values(v)) stringsOf(x, acc);
    return acc;
  };
  /** What the student is SHOWN of an assignment, computed independently of the module: the assignment route's own sanitizer call (the
   *  same activity context), then the questions normalizeExamStructure displays (a structured exam's stray flat list is not), and the
   *  assignment's instructions. */
  const shownOf = a => {
    const ac = a.activityContext === "training" || a.activityContext === "exam" ? { activityContext: a.activityContext } : {};
    const copy = SAN.sanitizeExamForStudent(a.examSnapshot, ac);
    const shown = stringsOf(normalizeExamStructure(copy).sections.map(s => s.questions));
    if (typeof a.instructions === "string") shown.push(a.instructions);
    return shown.join("\u0000");
  };
  /** Every line the comparison reads that is NOT a piece of a string the student is shown (must always be empty). */
  const unseen = a => {
    const shown = shownOf(a);
    return S.unitTextsOfAssignment(a).flatMap(u => u.split("\n")).filter(l => l.trim() && !shown.includes(l));
  };
  const read = a => S.unitTextsOfAssignment(a).join("\n");
  const one = (q, over = {}) => ({ examSnapshot: { questions: [q] }, ...over });

  /** Every exam snapshot in the repository's data (the books, the library, the fixtures), as the reviewer's harness found them. */
  const repositorySnapshots = (() => {
    const out = [];
    const walkDir = d => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        if (e.name === "node_modules" || e.name.startsWith(".")) continue;
        const p = path.join(d, e.name);
        if (e.isDirectory()) { walkDir(p); continue; }
        if (!e.name.endsWith(".json")) continue;
        let doc;
        try { doc = JSON.parse(fs.readFileSync(p, "utf8")); } catch { continue; }
        const find = o => { if (isObj(o)) { if (Array.isArray(o.questions) || Array.isArray(o.sections)) out.push({ file: path.relative(ROOT, p), snap: o }); Object.values(o).forEach(find); } else if (Array.isArray(o)) o.forEach(find); };
        find(doc);
      }
    };
    for (const r of ["api/src/data", "docs", "public", "api/tests/fixtures", "scripts", "src"]) walkDir(path.join(ROOT, r));
    return out.filter(({ snap }) => { try { return S.questionsOf(snap).length > 0; } catch { return false; } });
  })();

  const SECRET = /SECRET-[A-Z-]+/g;
  const SYNTHETIC = {
    imagePrompt: { id: "q", text: "صف الشكل", image: { exists: true, visible: true, prompt: "SECRET-IMAGE-PROMPT", externalUrl: "SECRET-IMAGE-URL", assets: [{ dataUrl: "data:image/png;base64,AAAA", prompt: "SECRET-ASSET-PROMPT", externalUrl: "SECRET-ASSET-URL" }] } },
    imagesPrompt: { id: "q", text: "صف الشكل", images: [{ dataUrl: "data:image/png;base64,AAAA", caption: "شكل ظاهر", prompt: "SECRET-IMAGES-PROMPT", externalUrl: "SECRET-IMAGES-URL" }] },
    hiddenImageCaptions: { id: "q", text: "صف الشكل", image: { exists: true, visible: false, assets: [{ dataUrl: "data:image/png;base64,AAAA", caption: "SECRET-HIDDEN-CAPTION" }] }, images: [{ caption: "SECRET-HIDDEN-IMAGES-CAPTION" }] },
    assetRequest: { id: "q", text: "صف الشكل", assetRequest: { prompt: "SECRET-ASSET-REQUEST", caption: "SECRET-REQUEST-CAPTION", title: "SECRET-REQUEST-TITLE" } },
    assessmentMeta: { id: "q", text: "س", assessmentMeta: { label: "SECRET-META-LABEL", objectives: [{ text: "SECRET-META-OBJECTIVE" }] }, parts: [{ id: "p", text: "بند", assessmentMeta: { title: "SECRET-PART-META" } }] },
    activityInExam: { id: "q", text: "س", activity: { kind: "simulation", key: "automaton-trace", version: 1, title: "نشاط ظاهر", config: { items: [{ text: "SECRET-ACTIVITY-ITEM" }], label: "SECRET-ACTIVITY-LABEL" } } },
    parametricTemplate: { id: "q", presentationType: "parametricNumeric", questionTypeVersion: 1, text: "احسب {{a}} + {{b}}", parametric: { template: "SECRET-TEMPLATE {{a}}", variables: [{ id: "a", label: "SECRET-VARIABLE-LABEL" }] } },
    simulation: { examQuestionId: "q", presentationType: "simulation", questionTypeVersion: 1, text: "اضغط ثلاث مرات", simulation: { packageId: "pkg-1", version: 1, title: "عداد", scenario: { level: 2, expectedState: { count: 3 }, hint: "SECRET-SIM-HINT" }, publicConfig: { theme: "dark", answerKey: ["SECRET-SIM-KEY"] } }, answer: { assertions: [{ path: "count", equals: 3 }], rubric: "SECRET-SIM-RUBRIC" }, teacherNote: "SECRET-SIM-NOTE" }
  };
  it("PARITY over every question in the repository's data, in all three delivery contexts: every line compared is shown to the student", () => {
    const bad = [], types = new Set();
    let questions = 0, hiddenMeshLabels = 0, templates = 0;
    for (const { file, snap } of repositorySnapshots) {
      for (const q of S.questionsOf(snap)) {
        questions++;
        types.add(q.presentationType || q.type);
        if (isObj(q.meshPartSelection) && q.meshPartSelection.hideLabels === true) hiddenMeshLabels++;
        if (/\{\{/.test(String(q.text))) templates++;
      }
      for (const activityContext of [undefined, "exam", "training"]) {
        const a = { instructions: "", examSnapshot: snap, ...(activityContext ? { activityContext } : {}) };
        for (const line of unseen(a)) bad.push(file + " [" + activityContext + "] " + line.slice(0, 80));
      }
    }
    expect(bad).toEqual([]);
    // not vacuous: the data holds the cases the review found (hidden mesh labels, parametric templates) and thousands of questions
    expect(questions).toBeGreaterThan(2500);
    expect(hiddenMeshLabels).toBeGreaterThan(0);
    expect(templates).toBeGreaterThan(0);
    // every registered type is in the data, or covered by a synthetic case below (today only `simulation` is missing from the data)
    const missing = QUESTION_TYPE_CATALOG.map(r => r.key).filter(k => !types.has(k));
    const synthetic = new Set(Object.values(SYNTHETIC).map(q => q.presentationType).filter(Boolean));
    expect(missing.filter(k => !synthetic.has(k)), "a registered type with no question in the data and no synthetic case").toEqual([]);
  });

  for (const [name, q] of Object.entries(SYNTHETIC)) {
    it("synthetic " + name + ": no field the sanitizer withholds is read, in any delivery context; what is read is shown", () => {
      for (const activityContext of [undefined, "exam", "training"]) {
        const a = one(q, activityContext ? { activityContext } : {});
        expect(read(a).match(SECRET) || [], name + " / " + activityContext).toEqual(activityContext === "training" && name === "activityInExam" ? ["SECRET-ACTIVITY-ITEM", "SECRET-ACTIVITY-LABEL"] : []);
        expect(unseen(a), name + " / " + activityContext).toEqual([]);
      }
    });
  }
  it("the activity follows the assignment's delivery context: withheld in an exam or a homework (its title alone is read), shown — and so read — in a training", () => {
    const q = SYNTHETIC.activityInExam;
    expect(read(one(q))).toBe("س\nنشاط ظاهر");
    expect(read(one(q, { activityContext: "exam" }))).toBe("س\nنشاط ظاهر");
    expect(read(one(q, { activityContext: "training" }))).toContain("SECRET-ACTIVITY-ITEM");
    expect(read(one(q, { examSnapshot: { coverPage: { enabled: true, activityType: "training" }, questions: [q] } }))).toContain("SECRET-ACTIVITY-ITEM");
  });
  it("a parametric question is compared as the student's no-identity projection: «…» in place of each value, never the authored {{template}}", () => {
    expect(read(one(SYNTHETIC.parametricTemplate))).toBe("احسب … + …");
  });

  it("Q6 — a structured exam's stray flat question list is NOT read (the student is not shown it); with no section, the flat list IS what the student sees", async () => {
    const stray = { sections: [{ id: "s1", questions: [{ id: "q1", text: "سؤال القسم الظاهر للطالب" }] }], questions: [{ id: "q9", text: QUESTION }] };
    expect(S.unitTextsOfAssignment({ examSnapshot: stray })).toEqual(["سؤال القسم الظاهر للطالب"]);
    expect(unseen({ examSnapshot: stray })).toEqual([]);
    expect((await decide({ assignments: [hw("h1", { examSnapshot: stray })] })).result).toEqual(NO_MATCH);
    const flatOnly = { sections: [], questions: [{ id: "q9", text: QUESTION }] };
    expect(S.unitTextsOfAssignment({ examSnapshot: flatOnly })).toEqual([QUESTION]);
    expect((await decide({ assignments: [hw("h1", { examSnapshot: flatOnly })] })).result).toEqual(SIMILAR);
    // a malformed stray list still fails closed (stored data the code cannot classify)
    expect((await decide({ assignments: [hw("h1", { examSnapshot: { ...stray, questions: "broken" } })] })).result).toEqual(unknownBy("DOCUMENT_CORRUPT"));
  });

  it("a sanitizer that throws FAILS CLOSED (DOCUMENT_CORRUPT), for an assignment and for one question — never «no text»", () => {
    const throwing = () => ({ id: "q1", get text() { throw new Error("unreadable"); } });
    expect(() => S.unitTextsOfAssignment({ examSnapshot: { questions: [throwing()] } })).toThrow("DOCUMENT_CORRUPT");
    expect(() => S.stemOfQuestion(throwing())).toThrow("DOCUMENT_CORRUPT");
  });

  describe("the reviewer's hidden-labels probe (M3, E3), on the repository's own brain question with hideLabels", () => {
    const fixture = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/fixtures/mesh-models-21db3/ExamBank_21DB3_Mesh_Models_Acceptance.json"), "utf8"));
    const brain = fixture.sections.flatMap(s => s.questions).find(q => q.examQuestionId === "b3" || q.id === "b3");
    const HIDDEN = ["الجبهي", "الجداري", "الصدغي", "القذالي"], OTHER = ["المخيخ", "الحصين", "الجسر", "البصلة"];
    const FILLERS = ["كيف", "تعمل", "الخلايا", "العصبية", "الدماغ", "الإشارات", "الحسية", "الذاكرة", "التفكير", "الحركة", "التوازن", "النوم", "السمع", "اللغة", "الكلام"];
    const variant = hide => { const q = JSON.parse(JSON.stringify(brain)); if (!hide) delete q.meshPartSelection.hideLabels; return q; };
    /** The question text plus fillers, as short as it can be while it does not match: just under the threshold. */
    const baseFor = q => {
      const unit = T.prepareUnit(S.stemOfQuestion(q));
      for (let k = 0; k <= FILLERS.length; k++) { const b = q.text + " " + FILLERS.slice(0, k).join(" "); if (!T.unitMatches(T.prepareQuestion(b), unit)) return b; }
      return null;
    };
    it("the repository question hides its labels, and the student's copy does not carry them", () => {
      expect(brain.meshPartSelection.hideLabels).toBe(true);
      const copy = JSON.stringify(SAN.sanitizeQuestionForStudent(brain, {}));
      for (const w of HIDDEN) expect(copy).not.toContain(w);
      for (const w of HIDDEN) expect(S.stemOfQuestion(brain)).not.toContain(w);
    });
    it("hidden labels: a hidden part name and a name that is no part get IDENTICAL decisions (the set of hidden names is not learnable)", async () => {
      const base = baseFor(brain);
      expect(base).not.toBeNull();
      const a = hw("h1", { examSnapshot: { questions: [brain] } });
      const seen = {};
      for (const w of [...HIDDEN, ...OTHER]) seen[w] = (await decide({ assignments: [a] }, { question: base + " " + w })).result;
      expect(new Set(Object.values(seen).map(r => JSON.stringify(r))).size, JSON.stringify(seen)).toBe(1);
      expect(seen[HIDDEN[0]]).toEqual(NO_MATCH);
    });
    it("control: with the labels SHOWN (no hideLabels), the same probe tells them apart — the labels are then the student's text and are read", async () => {
      const shown = variant(false);
      const base = baseFor(shown);
      const a = hw("h1", { examSnapshot: { questions: [shown] } });
      for (const w of HIDDEN) expect((await decide({ assignments: [a] }, { question: base + " " + w })).result, w).toEqual(SIMILAR);
      for (const w of OTHER) expect((await decide({ assignments: [a] }, { question: base + " " + w })).result, w).toEqual(NO_MATCH);
    });
  });
});
