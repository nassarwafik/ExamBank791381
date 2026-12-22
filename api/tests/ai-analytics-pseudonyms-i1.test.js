import { describe, it, expect, vi, afterEach } from "vitest";
import { handler as aiHandler } from "../src/functions/teacher-analytics-ai.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { inspect } from "node:util";

// Phase I1 (owner decision 2026-12-22) — «تحليل بالذكاء الاصطناعي» sends NO student name and NO class name to the external
// provider: the server sends per-request codes («طالب ١», «صف أ») and restores the real names in the text the teacher sees.
// The provider is stubbed; every assertion reads the EXACT request object handed to it. All names below are synthetic.

const CP = "platform/classes/", UP = "platform/users/", AP = "platform/assignments/", SP = "platform/submissions/";
const LOGIN = "2026-01-20T08:00:00.000Z";
const CLASS_A = "الصف أ";               // a real class name that LOOKS like a code (collision on the real side)
const CLASS_B = "Grade 10 Blue";          // Latin class name
const CLASS_Z = "صف التقوية القديم";      // archived class (an explicit historical view)
const S1 = "سارة الأولى", S2 = "Lina Haddad", S3 = "سامي الثاني", B1 = "باسل النجار", Z1 = "Omar Khoury";
const S1_DIACRITIC = "سَارة الأولى";      // S1 typed with a diacritic inside an assignment title
const CLASS_D = "١٠٣", D1 = "٩٠٨٧";        // names made only of digits: replaced in their own fields (never searched in free text)
const ALL_NAMES = [CLASS_A, CLASS_B, CLASS_Z, CLASS_D, S1, S2, S3, B1, Z1, D1, S1_DIACRITIC];

const cls = (classId, name, over = {}) => ({ classId, name, grade: "10", schoolYear: "2026", active: true, status: "active", studentIds: [], ...over });
const usr = (userId, classId, name, over = {}) => ({ userId, role: "student", classId, displayName: name, code: "C" + userId, active: true, archived: false, lastLoginAt: LOGIN, ...over });
const FORGED = "\uE000\uE100\uE100\uE001";   // teacher text shaped like the server's internal placeholder: dropped, never a name
const QA = [{ id: "q1", text: "س1", marks: 10, topic: "الجبر" }, { id: "q2", text: "س2", marks: 10, topic: "مشروع " + S2 + FORGED }];
const QB = [{ id: "q1", text: "س", marks: 10, topic: "الإحصاء في " + CLASS_B }];
const QZ = [{ id: "q1", text: "س", marks: 10, topic: "تقوية " + CLASS_Z }];
const asg = (assignmentId, classId, title, dueAt, questions) => ({ assignmentId, classId, title, status: "published", dueAt, createdAt: "2026-01-01T00:00:00.000Z", totalMarks: 20, maxAttempts: 1, examSnapshot: { questions } });
const sub = (assignmentId, studentId, classId, pct, questions, submittedAt = "2026-02-01T10:00:00.000Z") => ({
  assignmentId, studentId, classId, activeAttempt: null,
  attempts: [{ attemptNumber: 1, submittedAt, score: pct / 5, totalMarks: 20, percentage: pct, finalized: true, manualReviewMarks: 0,
    questionGrades: questions.map(q => ({ questionId: q.id, score: pct / 10, maxMarks: 10, correct: pct >= 50 })) }]
});

function school() {
  return createMemoryContainer({
    [CP + "A.json"]: cls("A", CLASS_A),
    [CP + "B.json"]: cls("B", CLASS_B),
    [CP + "Z.json"]: cls("Z", CLASS_Z, { active: false, status: "archived" }),
    [CP + "D.json"]: cls("D", CLASS_D),
    [UP + "D1.json"]: usr("D1", "D", D1, { lastLoginAt: "2026-01-21T08:00:00.000Z" + FORGED }),   // a damaged record field
    [AP + "d1.json"]: asg("d1", "D", "واجب قصير", "2026-02-16T00:00:00.000Z", QB),
    [SP + "d1/D1.json"]: sub("d1", "D1", "D", 45, QB),
    [UP + "S1.json"]: usr("S1", "A", S1),
    [UP + "S2.json"]: usr("S2", "A", S2),
    [UP + "S3.json"]: usr("S3", "A", S3, { lastLoginAt: "" }),
    [UP + "B1.json"]: usr("B1", "B", B1),
    [UP + "Z1.json"]: usr("Z1", "Z", Z1),
    [AP + "a1.json"]: asg("a1", "A", "مراجعة " + S3, "2026-02-10T00:00:00.000Z", QA),
    [AP + "a2.json"]: asg("a2", "A", "تمرين " + S2 + " — طالب 1" + FORGED, "2026-02-20T00:00:00.000Z", QA),   // + a code-like literal
    [AP + "a3.json"]: asg("a3", "A", "اختبار " + S1_DIACRITIC + " مع " + CLASS_B, "2026-03-10T00:00:00.000Z", QA),   // another class's name
    [AP + "b1.json"]: asg("b1", "B", "واجب " + CLASS_B, "2026-02-15T00:00:00.000Z", QB),
    [AP + "z1.json"]: asg("z1", "Z", "واجب " + CLASS_Z, "2026-02-12T00:00:00.000Z", QZ),
    [SP + "a1/S1.json"]: sub("a1", "S1", "A", 90, QA),
    [SP + "a2/S1.json"]: sub("a2", "S1", "A", 90, QA),
    [SP + "a3/S1.json"]: sub("a3", "S1", "A", 90, QA),
    [SP + "a1/S2.json"]: sub("a1", "S2", "A", 20, QA),
    [SP + "a2/S2.json"]: sub("a2", "S2", "A", 30, QA),
    [SP + "b1/B1.json"]: sub("b1", "B1", "B", 40, QB),
    [SP + "z1/Z1.json"]: sub("z1", "Z1", "Z", 35, QZ)
  });
}

// echo: the stub "analyses" by returning the user prompt it received — so the restored answer must read like the real data.
// variant: the provider's spelling drifts inside «» (Latin digits, extra or no spacing) — Review Fix 2: only the bracketed form is a code.
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const variant = text => text
  .replace(/«طالب ([٠-٩]+)»/g, (_, n) => "« طالب " + [...n].map(d => ARABIC_DIGITS.indexOf(d)).join("") + " »")
  .replace(/«صف ([^»]+)»/g, (_, x) => "«صف" + x + " »");

function harness({ reply = "echo", container = school() } = {}) {
  const requests = [];
  const logs = [];
  const obs = new Proxy({}, { get: (_, key) => (...args) => { logs.push([String(key), args]); } });
  const deps = {
    requireBuilderAuth: () => ({ ok: true }),
    container: container.container,
    createAiClient: async () => ({ chat: { completions: { create: async req => {
      requests.push(req);
      const user = req.messages.find(m => m.role === "user").content;
      const content = reply === "echo" ? user : reply === "variant" ? variant(user) : reply(user);
      return { choices: [{ message: { content } }] };
    } } } })
  };
  const post = body => aiHandler({ method: "POST", url: "https://x/api/teacher-analytics-ai", json: async () => body }, deps, obs);
  return { post, requests, logs, container, body: () => JSON.stringify(requests.at(-1)), user: () => requests.at(-1).messages.find(m => m.role === "user").content };
}

const SCOPES = [
  ["global", {}],
  ["class (active)", { classId: "A" }],
  ["class (archived, historical view)", { classId: "Z" }],
  ["student (Arabic name)", { classId: "A", studentId: "S1" }],
  ["student (Latin name)", { classId: "A", studentId: "S2" }],
  ["student (other class)", { classId: "B", studentId: "B1" }],
  ["class (digit-only name)", { classId: "D" }],
  ["student (digit-only name and class)", { classId: "D", studentId: "D1" }]
];

afterEach(() => vi.restoreAllMocks());

describe("I1-1 the exact outgoing request carries no student or class name, in every scope", () => {
  for (const [label, scope] of SCOPES) {
    it(label + ": no fixture name (Arabic, Latin, embedded in a title or a topic, with a diacritic) in the request body", async () => {
      const h = harness();
      const r = await h.post(scope);
      expect(r.status).toBe(200);
      expect(h.requests).toHaveLength(1);
      const body = h.body();
      for (const name of ALL_NAMES) expect([label, name, body.includes(name)]).toEqual([label, name, false]);
      expect(body).toMatch(/«طالب [٠-٩]+»|«صف [^»]+»/);   // the references are codes, not dropped
    });
  }
  it("every scope still sends the same figures (the analysis itself is unchanged)", async () => {
    const h = harness();
    await h.post({ classId: "A", studentId: "S1" });
    const p = h.user();
    for (const line of ["المعدل العام: 90%", "عدد الواجبات المكتملة: 3 من 3", "آخر تسجيل دخول: " + LOGIN, "- الجبر: 90%"]) expect(p).toContain(line);
    await h.post({});
    expect(h.user()).toContain("مقارنة الصفوف:");
    expect(h.user()).toContain("طلاب يحتاجون متابعة (عيّنة):");
  });
});

describe("I1-2 the teacher reads the real names (restored on the server)", () => {
  it("global: class comparison, follow-up and topic lines read with the real names", async () => {
    const h = harness();
    const r = await h.post({});
    const advice = r.jsonBody.advice;
    for (const line of ["- " + CLASS_A + ": المتوسط", "- " + CLASS_B + ": المتوسط", "- " + S2 + ": المعدل", "- " + S3 + ": المعدل", "- " + B1 + ": المعدل", "- " + CLASS_D + ": المتوسط", "- " + D1 + ": المعدل", "- مشروع " + S2 + ":", "- الإحصاء في " + CLASS_B + ":"]) expect(advice).toContain(line);
    expect(advice).not.toMatch(/«طالب|«صف/);
  });
  it("class: the scope line and the follow-up list", async () => {
    const r = await harness().post({ classId: "A" });
    expect(r.jsonBody.advice).toContain("نطاق التحليل: الصف " + CLASS_A + " · جميع طلاب الصف");
    expect(r.jsonBody.advice).toContain("- " + S2 + ": المعدل");
    expect(r.jsonBody.advice).toContain("- " + S3 + ": المعدل");
  });
  it("archived class: the historical scope line", async () => {
    const r = await harness().post({ classId: "Z" });
    expect(r.jsonBody.advice).toContain("نطاق التحليل: الصف " + CLASS_Z + " · جميع طلاب الصف");
    expect(r.jsonBody.advice).toContain("- تقوية " + CLASS_Z + ":");
  });
  it("student: the name, the class and the assignment titles that embed names", async () => {
    const r = await harness().post({ classId: "A", studentId: "S1" });
    const advice = r.jsonBody.advice;
    for (const line of ["اسم الطالب: " + S1, "الصف: " + CLASS_A, "- مراجعة " + S3 + ": 90%", "- اختبار " + S1 + " مع " + CLASS_B + ": 90%", "- مشروع " + S2 + ": 90%"]) expect(advice).toContain(line);
    expect(r.jsonBody).toEqual({ ok: true, advice, scope: { mode: "student", classId: "A", studentId: "S1" } });   // same response shape
  });
  it("digit-only names: the class scope line, the student's name and class", async () => {
    expect((await harness().post({ classId: "D" })).jsonBody.advice).toContain("نطاق التحليل: الصف " + CLASS_D + " · جميع طلاب الصف");
    const advice = (await harness().post({ classId: "D", studentId: "D1" })).jsonBody.advice;
    expect(advice).toContain("اسم الطالب: " + D1 + "\nالصف: " + CLASS_D + "\n");
    expect(advice).toContain("آخر تسجيل دخول: 2026-01-21T08:00:00.000Z\n");   // a forged placeholder in a record field never becomes a name
  });
  it("codes follow the existing order: the analysed student, the follow-up list, the class comparison", async () => {
    const h = harness();
    await h.post({ classId: "A" });
    expect(h.user()).toMatch(/طلاب يحتاجون متابعة \(عيّنة\):\n- «طالب ١»: [^\n]*\n- «طالب ٢»: /);
    await h.post({});
    expect(h.user()).toMatch(/مقارنة الصفوف:\n- «صف أ»: [^\n]*\n- «صف ب»: [^\n]*\n- «صف ت»: /);
    expect(h.user()).toMatch(/طلاب يحتاجون متابعة \(عيّنة\):\n- «طالب ١»: [^\n]*\n- «طالب ٢»: [^\n]*\n- «طالب ٣»: /);
    // S2 (Latin) sorts after its classmates in the roster, yet is the analysed student: ٢ because a title already holds «طالب 1».
    for (const [scope, line] of [[{ classId: "B", studentId: "B1" }, "اسم الطالب: «طالب ١»"], [{ classId: "A", studentId: "S2" }, "اسم الطالب: «طالب ٢»"], [{ classId: "D", studentId: "D1" }, "اسم الطالب: «طالب ١»\nالصف: «صف أ»"]]) {
      await h.post(scope);
      expect(h.user()).toContain(line);
    }
  });
  it("a teacher's literal «طالب 1» in a title is never turned into a student (collision guard)", async () => {
    const h = harness();
    const r = await h.post({ classId: "A", studentId: "S1" });
    expect(h.user()).toContain("— طالب 1");
    expect(h.user()).not.toContain("«طالب ١»");                    // the code skips the number the teacher's text already uses
    expect(r.jsonBody.advice).toContain("- تمرين " + S2 + " — طالب 1: 90%");
  });
  it("the provider's spelling variants inside «» (Latin digits, spacing) are restored", async () => {
    for (const scope of [{}, { classId: "A" }, { classId: "A", studentId: "S1" }]) {
      const r = await harness({ reply: "variant" }).post(scope);
      expect(r.status).toBe(200);
      expect(r.jsonBody.advice).not.toMatch(/«/);
    }
    const s = await harness({ reply: "variant" }).post({ classId: "A", studentId: "S2" });
    expect(s.jsonBody.advice).toContain("اسم الطالب: " + S2 + "\nالصف: " + CLASS_A + "\n");   // «طالب n» → « طالب n » → the name
  });
  it("an unknown or malformed code is shown as written, never guessed", async () => {
    const r = await harness({ reply: () => "راجع «طالب ٩٩» و«صف ظظ» مع «طالب ١٢٣»." }).post({ classId: "A" });
    expect(r.jsonBody.advice).toBe("راجع «طالب ٩٩» و«صف ظظ» مع «طالب ١٢٣».");
  });
});

describe("I1-3 the map is never logged, stored or sent", () => {
  it("no name or code→name pair reaches a log line, the console or storage, on success and on a provider failure", async () => {
    const spies = ["log", "info", "warn", "error", "debug"].map(k => vi.spyOn(console, k).mockImplementation(() => {}));
    const h = harness();
    const before = JSON.stringify([...h.container.store.keys()].sort());
    await h.post({ classId: "A", studentId: "S1" });
    await h.post({});
    const failing = harness({ reply: () => { throw new Error("provider failure"); } });
    expect((await failing.post({ classId: "A" })).status).toBe(500);
    const logged = inspect([h.logs, failing.logs, spies.map(s => s.mock.calls)], { depth: 12, maxArrayLength: null, maxStringLength: null });   // Maps / Sets included
    for (const name of ALL_NAMES) expect([name, logged.includes(name)]).toEqual([name, false]);
    expect(JSON.stringify([...h.container.store.keys()].sort())).toBe(before);
  });
});

// Review Fix 1 — the reviewer's end-to-end probes through the real handler.
function miniSchool(students, titles = ["واجب"]) {
  const Q = [{ id: "q1", text: "س", marks: 10, topic: "الجبر" }];
  const seed = { [CP + "A.json"]: cls("A", "العاشر") };
  titles.forEach((title, i) => { seed[AP + "m" + i + ".json"] = asg("m" + i, "A", title, "2026-02-1" + i + "T00:00:00.000Z", Q); });
  students.forEach(([id, name], j) => {
    seed[UP + id + ".json"] = usr(id, "A", name);
    titles.forEach((_, i) => { seed[SP + "m" + i + "/" + id + ".json"] = sub("m" + i, id, "A", 30 + j, Q); });
  });
  return createMemoryContainer(seed);
}
describe("I1-4 review fix: never a wrong name, compound names never leave", () => {
  it("N1: «صفا خالد» in «العاشر» reads «صفا خالد … العاشر», not a class name inside the student's name", async () => {
    const r = await harness({ container: miniSchool([["S1", "صفا خالد"]]), reply: () => "«طالب ١» تحتاج مراجعة الجبر مع «صف أ»." }).post({ classId: "A", studentId: "S1" });
    expect(r.jsonBody.advice).toBe("صفا خالد تحتاج مراجعة الجبر مع العاشر.");
  });
  it("N3: «لكل طالب 3» stays ordinary text in a class with three follow-up students", async () => {
    const r = await harness({ container: miniSchool([["S1", "سارة علي"], ["S2", "ليلى علي"], ["S3", "منى علي"]]), reply: () => "خصّص لكل طالب 3 تمارين إضافية." }).post({ classId: "A" });
    expect(r.jsonBody.advice).toBe("خصّص لكل طالب 3 تمارين إضافية.");
  });
  it("N4: a compound name typed with or without the space never reaches the provider", async () => {
    const h = harness({ container: miniSchool([["S1", "عبد الرحمن خالد"], ["S2", "عبدالله يوسف"]], ["مشروع عبدالرحمن خالد", "تقرير عبد الله يوسف"]) });
    const r = await h.post({ classId: "A", studentId: "S1" });
    for (const name of ["عبد الرحمن", "عبدالرحمن", "عبدالله", "عبد الله"]) expect([name, h.body().includes(name)]).toEqual([name, false]);
    expect(r.jsonBody.advice).toContain("- مشروع عبد الرحمن خالد: 30%");
    expect(r.jsonBody.advice).toContain("- تقرير عبدالله يوسف: 30%");   // the stored spelling comes back
  });
});

// Review Fix 2 — the re-review's probes through the real handler.
describe("I1-5 review fix 2: every registered name is searched; codes are restored only inside «»", () => {
  it("M1: two classmates whose names differ only by a space never reach the provider, whoever is analysed", async () => {
    const students = [["S1", "نورالدين خالد"], ["S2", "نور الدين خالد"]];
    for (const scope of [{ classId: "A", studentId: "S1" }, { classId: "A", studentId: "S2" }, { classId: "A" }, {}]) {
      const h = harness({ container: miniSchool(students, ["مشروع مشترك مع نور الدين خالد", "تقرير نورالدين خالد"]) });
      const r = await h.post(scope);
      expect(r.status).toBe(200);
      for (const name of ["نورالدين", "نور الدين"]) expect([scope, name, h.body().includes(name)]).toEqual([scope, name, false]);
      if (scope.studentId) {
        expect(r.jsonBody.advice).toContain("- مشروع مشترك مع نور الدين خالد: ");
        expect(r.jsonBody.advice).toContain("- تقرير نورالدين خالد: ");
      }
    }
  });
  it("M3: «حاول الطالب 3 مرات», «لطالب 1» and «الصف أ» stay as the provider wrote them in a class of three", async () => {
    const reply = "حاول الطالب 3 مرات، وخصّص لطالب 1 أسئلة إضافية، والصف أ متقدم؛ أما «طالب ٢» ففي «صف أ».";
    const r = await harness({ container: miniSchool([["S1", "سارة علي"], ["S2", "ليلى علي"], ["S3", "منى علي"]]), reply: () => reply }).post({ classId: "A" });
    expect(r.jsonBody.advice).toBe("حاول الطالب 3 مرات، وخصّص لطالب 1 أسئلة إضافية، والصف أ متقدم؛ أما ليلى علي ففي العاشر.");
  });
  it("M3: the system message asks the provider to write each code exactly as given (in «»)", async () => {
    const h = harness();
    await h.post({ classId: "A" });
    expect(h.requests[0].messages.find(m => m.role === "system").content).toContain("أسماء الطلاب والصفوف في البيانات مستبدلة برموز بين «»؛ عند الإشارة إلى طالب أو صف اكتب رمزه كما ورد تمامًا.");
  });
});
