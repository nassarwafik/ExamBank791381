import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { createMemoryContainer } from "./fixtures/memory-container.js";

// BGB-G1 (docs/enterprise-bagrut-practice-exams-791381b.md §11) — the GRADED version of the two practice exams of «791381 حلول امتحانات
// بجروت» (791381b m10, m11), shipped as 2 Exam Library items BG791381-01 and BG791381-02. This suite proves:
//   • the shipped items, and their images, are EXACTLY what the builder makes from the book's own build (no hand edit, regenerating
//     changes no byte);
//   • every question is its exercise: the same statement (the page's lead before it), the same choices and the BOOK'S OWN KEY, in the
//     platform type that asks it; a page's drawing — the Bagrut image or the solver's network drawing — is the image of its question;
//   • every node is valid, every item a finalizable structured exam under the server's own authority;
//   • the API's grader gives the book's key full marks and a wrong answer less (a short answer that is not the key goes to the teacher's
//     review — never a zero); the student view carries no key;
//   • a new library exam reaches no teacher until the owner decides its audience (P6-D) — the build does not decide it;
//   • end to end: a teacher assigns an item by `libraryRef`; the server freezes it, keys included; the official grader gives the book's keys
//     every mark.
const cjs = createRequire(import.meta.url);
process.env.BANK_SETUP_KEY = "g1-bagrut-graded-test-only-root-secret";   // TEST value — never a real secret
process.env.BUILDER_PASSWORD = "the shared teacher password";
delete process.env.BUILDER_SESSION_SECRET;
delete process.env.BUILDER_USERS;
delete process.env.BUILDER_USER_CODE;
delete process.env.BUILDER_SESSION_VERSION;
delete process.env.LEGACY_DATA_OWNER;

const ROOT = path.join(__dirname, "..", "..");
const LIB = path.join(ROOT, "api", "src", "data", "exam-library");
const ASSETS = path.join(ROOT, "api", "src", "data", "content-assets", "exam-library");
const B = await import("../../scripts/build-791381b-graded-exams.mjs");
const { sanitizeExamForStudent } = cjs("../src/lib/student-exam-sanitize.js");
const { readLibraryCatalog, readLibraryItem } = cjs("../src/lib/exam-library-store.js");
const { gradeExam } = cjs("../src/lib/assignment-grading.js");
const { evaluateExamFinalization } = cjs("../src/lib/shared-finalization/examFinalization.js");
const { contentAssetPathOf } = cjs("../src/lib/content-assets.js");
const LA = cjs("../src/lib/access/library-access.js");
const { handler: assignments } = await import("../src/functions/manage-assignments.js");
const { createBuilderToken } = await import("../src/lib/builder-auth.js");

const IDS = ["BG791381-01", "BG791381-02"];
const readItem = id => JSON.parse(fs.readFileSync(path.join(LIB, "items", id + ".json"), "utf8"));
const catalogFile = () => JSON.parse(fs.readFileSync(path.join(LIB, "catalog.json"), "utf8"));
const questionsOf = item => item.examSnapshot.sections.flatMap(s => s.questions);
const built = B.buildGraded();
const exercisesOf = id => built.find(b => b.entry.libraryItemId === id).exercises;
const TYPE = { multipleChoice: "multipleChoice", trueFalse: "trueFalse", shortInput: "shortAnswer", classify: "categorization", matching: "matching", ordering: "ordering", wordBank: "wordBank" };
const sha16 = buf => crypto.createHash("sha256").update(buf).digest("hex").slice(0, 16);

/** The book's key as the student's response to the node. */
function keyResponse(q) {
  switch (q.kind) {
    case "multipleChoice": return { kind: "choice", index: q.options.findIndex(o => o.correct) };
    case "trueFalse": return { kind: "choice", index: q.answer ? 0 : 1 };
    case "shortInput": return { kind: "text", value: String(q.answer) };
    case "classify": return { kind: "fields", values: { ...q.assign } };
    case "matching": return { kind: "fields", values: Object.fromEntries(q.left.map(l => [l.id, q.right.find(r => r.id === q.pairs[l.id]).text])) };
    case "ordering": return { kind: "sequence", values: q.order.map(id => q.items.find(i => i.id === id).text) };
    case "wordBank": return { kind: "fields", values: { ...q.answers } };
  }
  throw new Error(q.kind);
}
/** A wrong response: another choice, another word, every item in the wrong group, the order reversed… */
function wrongResponse(q) {
  switch (q.kind) {
    case "multipleChoice": return { kind: "choice", index: q.options.findIndex(o => !o.correct) };
    case "trueFalse": return { kind: "choice", index: q.answer ? 1 : 0 };
    case "shortInput": return { kind: "text", value: String(q.answer) + "x" };
    case "classify": return { kind: "fields", values: Object.fromEntries(Object.entries(q.assign).map(([i, g]) => [i, q.groups.find(x => x.id !== g).id])) };
    case "matching": { const r = keyResponse(q).values, ks = Object.keys(r); return { kind: "fields", values: Object.fromEntries(ks.map((k, j) => [k, r[ks[(j + 1) % ks.length]]])) }; }
    case "ordering": return { kind: "sequence", values: [...keyResponse(q).values].reverse() };
    case "wordBank": return { kind: "fields", values: Object.fromEntries(Object.keys(q.answers).map(b => [b, q.bank.find(w => w !== q.answers[b])])) };
  }
  throw new Error(q.kind);
}
const gradeOne = (node, response) => gradeExam({ sections: [{ id: "s", title: "s", gradingPolicy: "all", questions: [node] }] }, { [node.examQuestionId]: response }).questions[0];

describe("BGB-G1 — the shipped graded exams are exactly the build of the book", () => {
  it("2 items BG791381-01, -02 of 26 questions and 36 marks each, a section per part of the practice exam; each catalog entry is the item's own header", () => {
    expect(fs.readdirSync(path.join(LIB, "items")).filter(f => f.startsWith("BG791381-")).sort()).toEqual(IDS.map(id => id + ".json"));
    const ours = catalogFile().filter(e => e.source?.repository === B.REPOSITORY);
    expect(ours.map(e => e.libraryItemId)).toEqual(IDS);
    expect(catalogFile().slice(-2)).toEqual(ours);   // after every other source
    for (const entry of ours) {
      const item = readItem(entry.libraryItemId);
      const { schemaVersion, examSnapshot, ...header } = item;
      expect([schemaVersion, header], entry.libraryItemId).toEqual([1, entry]);
      const qs = questionsOf(item);
      expect(entry).toMatchObject({ category: "bagrut-791381b", publishable: true, conversionStatus: "ready", autoGradableCount: qs.length, manualReviewCount: 0, questionCount: qs.length, totalMarks: qs.reduce((s, q) => s + q.marks, 0) });
      expect([qs.length, entry.totalMarks], entry.libraryItemId).toEqual([26, 36]);
      expect(examSnapshot.schemaVersion).toBe(2);
      expect(examSnapshot.coverPage.activityType).toBe("exam");
      expect(examSnapshot.sections.map(s => [s.title, s.gradingPolicy]), entry.libraryItemId).toEqual([["القسم الأول: أنظمة حوسبة — أساس", "all"], ["القسم الثاني: البنى التحتية للاتصالات", "all"]]);
    }
    expect(questionsOf(readItem(IDS[0])).map(q => q.sourceQuestionId).every(id => id.startsWith("m10-"))).toBe(true);
    expect(questionsOf(readItem(IDS[1])).map(q => q.sourceQuestionId).every(id => id.startsWith("m11-"))).toBe(true);
  });

  it("regenerating from the book changes no byte of any item, image or catalog entry; the catalog merge keeps every other source", () => {
    const catalog = catalogFile();
    for (const b of built) {
      expect(b.problems, b.entry.libraryItemId).toEqual([]);
      expect(JSON.stringify(b.item, null, 2), b.entry.libraryItemId).toBe(fs.readFileSync(path.join(LIB, "items", b.entry.libraryItemId + ".json"), "utf8"));
      expect(catalog.find(e => e.libraryItemId === b.entry.libraryItemId)).toEqual(b.entry);
      const dir = path.join(ASSETS, b.entry.libraryItemId);
      expect(fs.readdirSync(dir).sort(), b.entry.libraryItemId).toEqual([...b.images.map(i => i.name), ...B.EARLIER_IMAGES[b.entry.libraryItemId]].sort());
      for (const f of B.EARLIER_IMAGES[b.entry.libraryItemId]) expect(sha16(fs.readFileSync(path.join(dir, f))) + ".png", "an assigned exam still shows it").toBe(f);
      for (const im of b.images) expect(fs.readFileSync(path.join(dir, im.name)).equals(fs.readFileSync(im.file)), im.name).toBe(true);
    }
    expect(B.mergeCatalog(catalog, built.map(b => b.entry))).toEqual(catalog);
    const x = id => ({ libraryItemId: id, source: { repository: "899271-trace" } }), ours = id => ({ libraryItemId: id, source: { repository: B.REPOSITORY } });
    expect(B.mergeCatalog([x("a"), x("b")], [ours("n1")]).map(e => e.libraryItemId)).toEqual(["a", "b", "n1"]);
    expect(B.mergeCatalog([x("a"), ours("o1"), x("b")], [ours("n1"), ours("n2")]).map(e => e.libraryItemId)).toEqual(["a", "n1", "n2", "b"]);
  });

  it("every question is its exercise: the platform type that asks it, the page's lead and the statement, the choices and the BOOK'S OWN KEY", () => {
    const kinds = {};
    for (const id of IDS) {
      const exercises = exercisesOf(id), nodes = questionsOf(readItem(id));
      expect(nodes.map(q => q.sourceQuestionId), id).toEqual(exercises.map(e => e.id));
      nodes.forEach((node, i) => {
        const ex = exercises[i], q = ex.question, at = node.examQuestionId;
        kinds[q.kind] = (kinds[q.kind] ?? 0) + 1;
        expect(at, at).toBe(id + "-Q" + String(i + 1).padStart(2, "0"));
        expect(node.presentationType, at).toBe(TYPE[q.kind]);
        expect(node.marks, at).toBe(B.MARKS[node.presentationType]);
        const own = q.kind === "trueFalse" ? B.statementText(q.prompt) : B.promptText(q.prompt);
        expect(node.text.startsWith((ex.lead ? ex.lead + "\n" : "") + own), at).toBe(true);
        expect(node.text, at).not.toMatch(/اضغط فراغًا|جرّب في المختبر/);
        expect(node.text, at + ": the book's help is no part of an exam").not.toMatch(/المستوى: |المهارة: /);
        if (q.kind === "trueFalse") expect(node.text, at).not.toMatch(/(^|\n)(أ|ب|ج|د)\. /);
        if (q.kind === "multipleChoice") {
          expect(node.options.map(o => o.text), at).toEqual(q.options.map(o => B.choiceText(o.text)));
          expect(node.options.every(o => !/^(أ|ب|ج|د|هـ|و)\. /.test(o.text)), at).toBe(true);
          expect(node.answer.correctOptionIndex, at).toBe(q.options.findIndex(o => o.correct));
        }
        if (q.kind === "trueFalse") expect(node.answer.correctOptionIndex, at).toBe(q.answer ? 0 : 1);
        if (q.kind === "shortInput") expect(node.answer.text, at).toBe(String(q.answer));
        if (q.kind === "classify") expect([node.categorization.items.map(x => x.label), node.answer.correctCategoryByItem], at).toEqual([q.items.map(x => x.text), q.assign]);
        if (q.kind === "matching") expect(node.fields.map(f => [f.label, f.correct]), at).toEqual(q.left.map(l => [l.text, q.right.find(r => r.id === q.pairs[l.id]).text]));
        if (q.kind === "ordering") expect([node.answer.values, node.wordBank], at).toEqual([q.order.map(id => q.items.find(x => x.id === id).text), q.items.map(x => x.text)]);
        if (q.kind === "wordBank") expect([node.fields.map(f => [f.id, f.correct]), node.wordBank], at).toEqual([Object.entries(q.answers), q.bank]);
      });
    }
    expect(kinds).toEqual({ multipleChoice: 12, shortInput: 7, classify: 5, matching: 7, trueFalse: 13, ordering: 4, wordBank: 4 });
  });

  it("a page's drawing is the image of its first question — the two Bagrut images and the five network drawings — a protected asset of the item, named by its sha256", () => {
    const drawn = [];
    for (const id of IDS) {
      const exercises = exercisesOf(id);
      questionsOf(readItem(id)).forEach((node, i) => {
        const d = exercises[i].drawing;
        if (!d) { expect(node.image, node.examQuestionId).toBeUndefined(); return; }
        drawn.push([node.examQuestionId, d.type === "visual" ? d.visualId : "bagrut-image"]);
        expect(node.image).toMatchObject({ exists: true, visible: true, origin: "uploaded" });
        const url = node.image.assets[0].dataUrl, rel = contentAssetPathOf(url);
        expect(rel, url).toBe("exam-library/" + id + "/" + url.split("/").pop());   // a stored path the content-asset route signs and serves
        const bytes = fs.readFileSync(path.join(ASSETS, id, url.split("/").pop()));
        expect(sha16(bytes) + ".png", url).toBe(url.split("/").pop());
        expect(bytes.subarray(1, 4).toString(), url).toBe("PNG");
      });
    }
    expect(drawn).toEqual([
      ["BG791381-01-Q18", "bagrut-image"], ["BG791381-01-Q19", "791381b/m10/vlan-access-trunk"], ["BG791381-01-Q20", "791381b/m10/router-port-lan"], ["BG791381-01-Q26", "791381b/m10/one-switch-two-vlans"],
      ["BG791381-02-Q17", "bagrut-image"], ["BG791381-02-Q18", "791381b/m11/packet-to-other-network"], ["BG791381-02-Q20", "791381b/m11/static-route-r1-r2"],
    ]);
  });

  it("every node is valid, every item a finalizable structured exam under the server's authority; the build's gates refuse a broken question", () => {
    for (const id of IDS) {
      for (const node of questionsOf(readItem(id))) expect(B.validatorProblems(node), node.examQuestionId).toEqual([]);
      const d = evaluateExamFinalization(readItem(id).examSnapshot);
      expect([d.canFinalize, d.blockers.map(b => b.message)], id).toEqual([true, []]);
    }
    const all = questionsOf(readItem(IDS[0])), snap = readItem(IDS[0]).examSnapshot, one = q => ({ ...snap, sections: [{ id: "s", title: "s", gradingPolicy: "all", questions: [q] }] });
    const matching = all.find(q => q.presentationType === "matching");
    expect(B.validatorProblems({ ...matching, answer: {} }).length + B.finalizationProblems(one({ ...matching, answer: {} })).length).toBeGreaterThan(0);
    const ordering = all.find(q => q.presentationType === "ordering");
    expect(B.finalizationProblems(one({ ...ordering, answer: { mode: "exactSequence", values: ordering.answer.values.slice(1) } })).length).toBeGreaterThan(0);
    expect(() => B.questionNode(1, 0, { id: "x", lead: "", drawing: null, question: { kind: "multipleChoice", prompt: "؟", options: [{ text: "أ. a", correct: true }, { text: "ب. b", correct: true }] } })).toThrow(/2 correct options/);
    expect(() => B.questionNode(1, 0, { id: "x", lead: "", drawing: { id: "d", type: "visual", visualId: "791381b/m10/none" }, question: { kind: "trueFalse", prompt: "أ. قول.", answer: true } })).toThrow(/missing image/);
    expect([B.choiceText("أ. راوتر (Router)"), B.choiceText("هـ. خمسة"), B.statementText("ب. قول."), B.promptText("أكمل الفقرة من المخزن: اضغط فراغًا، ثم الكلمة التي تلائمه.")]).toEqual(["راوتر (Router)", "خمسة", "قول.", "أكمل الفقرة من المخزن."]);
  });

  it("the API's grader: the book's key earns every mark; a wrong answer less — a short answer that is not the key goes to the teacher's review, never a zero", () => {
    for (const id of IDS) {
      const exercises = exercisesOf(id);
      questionsOf(readItem(id)).forEach((node, i) => {
        const q = exercises[i].question, at = node.examQuestionId;
        const right = gradeOne(node, keyResponse(q));
        expect([right.score, right.correct, right.manualReview], at).toEqual([node.marks, true, false]);
        const wrong = gradeOne(node, wrongResponse(q));
        expect(wrong.score, at).toBeLessThan(node.marks);
        expect(wrong.manualReview, at).toBe(node.presentationType === "shortAnswer");
      });
    }
  });

  it("the student view carries no key — no correct option, category, pair, order or answer — and keeps each question's image", () => {
    for (const id of IDS) {
      const item = readItem(id), view = sanitizeExamForStudent(item.examSnapshot), student = JSON.stringify(view);
      expect(student, id).not.toMatch(/"correctOptionIndex"|"correctCategoryByItem"|"correct"|"values"|"exactSequence"/);
      const viewQs = view.sections.flatMap(s => s.questions);
      for (const q of viewQs) expect(q.answer ?? {}, q.examQuestionId).toEqual({});
      for (const q of questionsOf(item)) {
        const mine = viewQs.find(x => x.examQuestionId === q.examQuestionId);
        if (q.presentationType === "shortAnswer") {
          const { text, ...rest } = mine;
          expect(JSON.stringify(rest).includes(JSON.stringify(q.answer.text)), q.examQuestionId + " the short answer's key").toBe(false);
        }
        if (q.image) expect(mine.image?.assets?.[0]?.dataUrl, q.examQuestionId).toBe(q.image.assets[0].dataUrl);
      }
    }
  });

  it("the library store reads the items like any other; a new exam reaches no teacher until the owner decides its audience (P6-D)", () => {
    expect(readLibraryCatalog().filter(e => e.category === "bagrut-791381b").map(e => e.libraryItemId)).toEqual(IDS);
    for (const id of IDS) {
      expect(readLibraryItem(id), id).toEqual(readItem(id));
      expect(LA.audienceOf({ items: {} }, id), id).toMatchObject({ audience: "selected", teachers: [], stored: false });
    }
  });
});

async function assignFromLibrary(itemId) {
  const mem = createMemoryContainer({ "platform/classes/c1.json": { classId: "c1", name: "الصف", active: true, status: "active" } });
  const deps = { getContainer: () => mem.container, now: () => "2026-12-15T12:00:00.000Z", ensurePublishedAssignmentIndexed: async () => {}, recordAuditEvent: async () => {}, recordEventSafely: async () => {} };
  const headers = { "x-builder-token": createBuilderToken("teacher") };
  const r = await assignments({ method: "POST", url: "http://x/assignments", params: {}, headers: { get: k => headers[String(k).toLowerCase()] ?? null }, json: async () => ({ action: "create", classId: "c1", title: "امتحان", publish: true, durationMinutes: 90, examSnapshot: { title: "ignored", questions: [] }, libraryRef: { itemId } }) }, deps);
  expect(r.status, itemId).toBe(200);
  return mem.getJson("platform/assignments/" + r.jsonBody.assignment.assignmentId + ".json");
}

describe("BGB-G1 — end to end: assigned by libraryRef with a time limit, answered, graded officially by the API", () => {
  for (const id of IDS) {
    it(id + ": the server freezes the item, keys included; the book's keys earn every mark, wrong answers do not", async () => {
      const stored = await assignFromLibrary(id), item = readItem(id), exercises = exercisesOf(id);
      expect(stored.examSnapshot.sections.flatMap(s => s.questions)).toEqual(questionsOf(item));
      expect(stored.source).toMatchObject({ kind: "library", itemId: id });
      expect([stored.questionCount, stored.totalMarks, stored.durationMinutes]).toEqual([item.questionCount, item.totalMarks, 90]);
      const byId = Object.fromEntries(exercises.map(e => [e.id, e.question]));
      const right = gradeExam(stored.examSnapshot, Object.fromEntries(questionsOf(item).map(n => [n.examQuestionId, keyResponse(byId[n.sourceQuestionId])])));
      expect([right.score, right.totalMarks, right.manualReviewMarks], id).toEqual([item.totalMarks, item.totalMarks, 0]);
      const wrong = gradeExam(stored.examSnapshot, Object.fromEntries(questionsOf(item).map(n => [n.examQuestionId, wrongResponse(byId[n.sourceQuestionId])])));
      expect(wrong.score, id).toBeLessThan(item.totalMarks);
    });
  }
});
