// DR1 — the SYNTHETIC PLATFORM SNAPSHOT (docs/enterprise-dr1-restore-verifier.md §4). A deterministic, seeded copy of what the platform
// stores — schools, teacher accounts, classes, students, an exam per class with a coding question, saved drafts, submitted and graded
// attempts, official coding targets and their job records, gradebooks, audit records, messages, notifications, learning progress, the
// question bank, images and an import file — in the snapshot layout the restore verifier reads.
//
// SYNTHETIC ONLY: every name is «طالب اصطناعي NN» / «معلم اصطناعي N», every student code is SYN-NNNN (never an identity number), every
// id comes from the seeded generator. No real person, school or exam. The same seed always gives the same bytes.
//
// The documents carry the fields the verifier and the platform read (draftRevision, attempts, scores, codingGrading targets with their
// revision, gradebook revisions, audit events); they are not produced by the API itself (a limitation stated in the design record).
import { createHash } from "node:crypto";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { MANIFEST_NAME, SNAPSHOT_FORMAT } from "./verify.mjs";

/** mulberry32: a small, fast, seeded generator (deterministic across platforms). */
export function seededRandom(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const sha256 = text => createHash("sha256").update(text).digest("hex");
const BASE_MS = Date.parse("2026-09-01T07:00:00.000Z");
const AR_DIGITS = n => String(n).padStart(2, "0");

/**
 * → { files: Map<"container/name", Buffer>, manifest } — nothing is written.
 * options: { seed = 1, teachers = 2, classesPerTeacher = 1, studentsPerClass = 6, label, environment = "synthetic" }
 */
export function generateSnapshot({ seed = 1, teachers = 2, classesPerTeacher = 1, studentsPerClass = 6, label = "", environment = "synthetic" } = {}) {
  const rnd = seededRandom(seed);
  const hex = n => { let s = ""; while (s.length < n) s += Math.floor(rnd() * 16).toString(16); return s; };
  const uuid = () => { const h = hex(32); return h.slice(0, 8) + "-" + h.slice(8, 12) + "-4" + h.slice(13, 16) + "-a" + h.slice(17, 20) + "-" + h.slice(20, 32); };
  const pick = list => list[Math.floor(rnd() * list.length)];
  let clock = BASE_MS;
  const at = (minutes = 1 + Math.floor(rnd() * 30)) => { clock += minutes * 60000; return new Date(clock).toISOString(); };

  const files = new Map();
  const json = (key, value) => files.set(key, Buffer.from(JSON.stringify(value, null, 2), "utf8"));
  const bin = (key, buf) => files.set(key, buf);
  const auditEvents = [];
  const audit = (teacherId, action, targetType, targetId, details = {}) => {
    const when = at(1), rand = hex(8), eventKey = when.replace(/[:.]/g, "-") + "-" + rand;
    const doc = { schemaVersion: 1, at: when, actor: teacherId, action, targetType, targetId, details };
    json("bank/platform/audit/" + eventKey + ".json", doc);
    const ms = Date.parse(when);
    json("bank/platform/audit-index/" + teacherId + "/" + String(9999999999999 - ms).padStart(13, "0") + "-" + eventKey + ".json", { schemaVersion: 1, eventKey, at: when });
    auditEvents.push(eventKey);
  };

  // the platform
  const schoolId = "sch_" + hex(16);
  json("bank/platform/schools/" + schoolId + ".json", { schemaVersion: 1, schoolId, name: "مدرسة اصطناعية", createdAt: at() });
  json("bank/platform/system/access-control.json", { schemaVersion: 1, mode: "observe", rev: 1, updatedAt: at() });
  json("bank/platform/owner/bootstrap.json", { schemaVersion: 1, bootstrappedAt: at(), ownerId: "own_" + hex(16) });
  json("bank/platform/owner-audit/" + at(1).replace(/[:.]/g, "-") + "-" + hex(8) + ".json", { schemaVersion: 1, action: "owner.access.mode", details: { from: "observe", to: "observe" } });

  // the question bank and a saved exam
  const sourceId = "syn-" + hex(8);
  const imageName = sourceId + "-img-" + hex(16) + ".png";
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(hex(64), "utf8")]);
  bin("assets/" + imageName, png);
  json("bank/sources/" + sourceId + ".json", { schemaVersion: 1, sourceId, title: "مصدر اصطناعي", questions: [{ id: "bq1", type: "multipleChoice", text: "سؤال اصطناعي", image: imageName }] });
  json("bank/index/questions-index.json", { schemaVersion: 1, questions: [{ sourceId, questionId: "bq1" }], updatedAt: at() });
  bin("raw/imports/imp_" + hex(12) + "/upload.html", Buffer.from("<html><body>ملف استيراد اصطناعي</body></html>", "utf8"));

  const questions = [
    { id: "q1", type: "multipleChoice", marks: 4, text: "اختر الإجابة الصحيحة (اصطناعي)", options: ["أ", "ب", "ج", "د"], answer: { correct: 2 } },
    { id: "q2", type: "shortAnswer", marks: 6, text: "اشرح باختصار (اصطناعي)", answer: { rubric: "معيار اصطناعي" } },
    { id: "q3", type: "coding", marks: 10, text: "اكتب برنامجًا يطبع مجموع عددين (اصطناعي)", answer: { mode: "hiddenTests", language: "python", tests: [{ token: "t1", weight: 1 }] } },
  ];
  const totalMarks = questions.reduce((s, q) => s + q.marks, 0);

  let studentNo = 0;
  for (let t = 1; t <= teachers; t++) {
    const teacherId = "ta_" + hex(16);
    json("bank/platform/accounts/teachers/" + teacherId + ".json", { schemaVersion: 1, accountId: teacherId, displayName: "معلم اصطناعي " + t, schoolId, status: "active", createdAt: at() });
    json("bank/platform/accounts/usernames/" + sha256("synthetic-username:" + t) + ".json", { schemaVersion: 1, accountId: teacherId });
    const revisionId = "rev_" + hex(16);
    json("bank/platform/access/revisions/" + revisionId + ".json", { schemaVersion: 1, revisionId, accountId: teacherId, capabilities: ["classes.manage", "assignments.manage"], createdAt: at() });
    const examId = "exam_" + hex(12);
    json("bank/exams/" + examId + ".json", { schemaVersion: 1, examId, ownerId: teacherId, title: "امتحان اصطناعي " + t, questions, updatedAt: at() });
    json("bank/exam-governance/" + examId + "/manifest.json", { schemaVersion: 1, examId, state: "published", revision: 1, updatedAt: at() });

    for (let k = 1; k <= classesPerTeacher; k++) {
      const classId = uuid(), assignmentId = uuid(), studentIds = [];
      for (let s = 0; s < studentsPerClass; s++) studentIds.push(uuid());
      json("bank/platform/classes/" + classId + ".json", { schemaVersion: 1, id: classId, name: "صف اصطناعي " + t + "-" + k, ownerId: teacherId, schoolId, studentIds, status: "active", createdAt: at() });
      audit(teacherId, "class.create", "class", classId);
      json("bank/platform/assignments/" + assignmentId + ".json", {
        schemaVersion: 1, id: assignmentId, classId, title: "واجب اصطناعي " + t + "-" + k, status: "published", sourceExamId: examId,
        examSnapshot: { title: "امتحان اصطناعي " + t, questions }, totalMarks, allowedAttempts: 2, resultsRelease: { mode: "immediate" }, createdAt: at(), updatedAt: at(),
      });
      audit(teacherId, "assignment.publish", "assignment", assignmentId);
      json("bank/platform/assignment-index/classes/" + classId + ".json", { schemaVersion: 1, classId, epoch: 1, assignmentIds: [assignmentId] });
      json("bank/platform/notifications/class/" + classId + "/" + String(1).padStart(10, "0") + ".json", { schemaVersion: 1, type: "assignment.published", assignmentId, at: at() });
      json("bank/platform/messages/announcements/" + classId + "/" + String(1).padStart(10, "0") + ".json", { schemaVersion: 1, text: "إعلان اصطناعي", at: at() });

      const cells = {};
      studentIds.forEach((userId, i) => {
        studentNo++;
        const code = "SYN-" + String(studentNo).padStart(4, "0"), name = "طالب اصطناعي " + AR_DIGITS(studentNo);
        json("bank/platform/users/" + userId + ".json", { schemaVersion: 1, userId, displayName: name, code, classId, ownerId: teacherId, schoolId, role: "student", createdAt: at() });
        json("bank/platform/auth/" + sha256("synthetic-identity:" + code) + ".json", { schemaVersion: 1, userId, createdAt: at() });
        json("bank/platform/learning-progress/" + userId + ".json", { schemaVersion: 1, courses: { syn: { pages: Math.floor(rnd() * 40) } }, updatedAt: at() });

        const draftRevision = 1 + Math.floor(rnd() * 12);
        const draftAnswers = { q1: pick([0, 1, 2, 3]), q2: "إجابة اصطناعية " + hex(6), q3: { language: "python", source: "print(" + Math.floor(rnd() * 9) + ")" } };
        const sub = { schemaVersion: 1, assignmentId, studentId: userId, classId, studentCode: code, studentName: name, allowedAttempts: null, draftAnswers, draftSavedAt: at(), draftRevision, attempts: [], activeAttempt: null, createdAt: at(), updatedAt: "" };
        const phase = i % 3;   // 0: a draft only · 1: submitted and graded · 2: submitted, coding grading retryable (never a zero)
        if (phase > 0) {
          const startedAt = at(), submittedAt = at(20);
          const mcq = draftAnswers.q1 === 2 ? 4 : 0, short = Math.floor(rnd() * 7), coding = phase === 1 ? pick([0, 5, 10]) : null;
          const jobId = "cg_" + sha256(["cg-job-v1", assignmentId, userId, 1, submittedAt, "q3", 1].join("\n")).slice(0, 40);
          const target = phase === 1
            ? { mode: "hiddenTests", state: "complete", revision: 1, jobId, gradingKey: sha256("key:" + jobId), answerHash: sha256("answer:" + jobId), createdAt: submittedAt, updatedAt: at(2), result: { revision: 1, score: coding, maxMarks: 10, outcome: "graded" } }
            : { mode: "hiddenTests", state: "retryable", revision: 1, jobId, gradingKey: sha256("key:" + jobId), answerHash: sha256("answer:" + jobId), createdAt: submittedAt, updatedAt: at(2), technicalCode: "RUNNER_BUSY" };
          const score = phase === 1 ? mcq + short + coding : null;
          sub.attempts.push({
            attemptNumber: 1, startedAt, submittedAt, answers: draftAnswers, score, totalMarks, percentage: score === null ? null : Math.round((score / totalMarks) * 1000) / 10,
            manualReviewMarks: { q2: short }, finalized: phase === 1, teacherFeedback: phase === 1 ? "ملاحظة اصطناعية" : "", codingGrading: { version: 1, targets: { q3: target } },
          });
          json("bank/platform/coding-grading-jobs/" + jobId + ".json", { schemaVersion: 1, jobId, assignmentId, studentId: userId, attemptNumber: 1, targetKey: "q3", revision: 1, delivery: { state: phase === 1 ? "delivered" : "pending", attempt: 1 }, updatedAt: at(1) });
          audit(teacherId, phase === 1 ? "assignment.grade.apply" : "coding.grading.retryable", "submission", assignmentId + "/" + userId);
          if (phase === 1) cells[assignmentId] = { ...(cells[assignmentId] || {}), [userId]: { state: "graded", percent: sub.attempts[0].percentage } };
        }
        sub.updatedAt = at(1);
        json("bank/platform/submissions/" + assignmentId + "/" + userId + ".json", sub);
        if (i === 0) json("bank/platform/messages/direct/" + userId + "/" + String(1).padStart(10, "0") + ".json", { schemaVersion: 1, from: "teacher", text: "رسالة اصطناعية", at: at() });
      });

      const schemeRevision = 1 + Math.floor(rnd() * 3);
      json("bank/platform/gradebooks/" + classId + "/scheme.json", { schemaVersion: 1, classId, revision: schemeRevision, status: "complete", categories: [{ categoryId: "c1", title: "واجبات", weight: 100, items: [{ itemId: assignmentId, weight: 100, source: { kind: "assignment", assignmentId, classId } }] }], updatedAt: at(), updatedBy: teacherId });
      json("bank/platform/gradebooks/" + classId + "/entries.json", { schemaVersion: 1, classId, revision: 1, cells, updatedAt: at(), updatedBy: teacherId });
      json("bank/platform/gradebooks/" + classId + "/approvals.json", { schemaVersion: 1, classId, revision: 0, parts: {}, final: null, history: [] });
      audit(teacherId, "gradebook.scheme.save", "class", classId, { revision: schemeRevision });
      // operational state: a lock blob and a throttle bucket (no academic data)
      bin("bank/platform/locks/assignment-" + assignmentId + ".lock", Buffer.from("{}", "utf8"));
      json("bank/platform/throttle/login-" + sha256("synthetic-throttle:" + classId) + ".json", { schemaVersion: 1, count: Math.floor(rnd() * 3), windowStart: at() });
    }
  }
  json("bank/platform/assignment-index/control.json", { schemaVersion: 1, authoritative: true, epoch: 1 });
  json("bank/platform/assignment-index/summary-cache.json", { schemaVersion: 1, etag: hex(16), builtAt: at() });

  const ordered = new Map([...files.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  const etags = Object.fromEntries([...ordered].map(([key, buf]) => [key, "\"0x8DD" + createHash("sha256").update(buf).digest("hex").slice(0, 11).toUpperCase() + "\""]));
  const manifest = { format: SNAPSHOT_FORMAT, environment, label: label || "synthetic seed " + seed, seed, generator: "scripts/lib/restore-verify/fixture.mjs", documents: ordered.size, etags };
  return { files: ordered, manifest };
}

/** A copy of a snapshot's files (the tests and drills change the copy, never the original). */
export const cloneFiles = files => new Map([...files].map(([k, v]) => [k, Buffer.from(v)]));

/** Writes a snapshot into an EMPTY (or new) directory. Refuses a directory that already holds anything: it never overwrites. */
export async function writeSnapshot(dir, { files, manifest }) {
  await mkdir(dir, { recursive: true });
  if ((await readdir(dir)).length) throw new Error("writeSnapshot: the target directory is not empty: " + dir);
  for (const [key, buf] of files) {
    const abs = path.join(dir, ...key.split("/"));
    await mkdir(path.dirname(abs), { recursive: true });
    await writeFile(abs, buf, { flag: "wx" });
  }
  await writeFile(path.join(dir, MANIFEST_NAME), JSON.stringify(manifest, null, 2) + "\n", { flag: "wx" });
}
