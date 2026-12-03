// BGR6 — «بطاقتي في البجروت»: the wording of the student's card (docs/enterprise-bagrut-bgr-plan.md §8, §20). Pure functions: the server's
// numbers are shown as they are, a state that is not a grade is never a number, and an answer that is not a card shows nothing.
import { describe, it, expect } from "vitest";
import { milliText, weightText as staffWeightText } from "../bagrutScreens/bagrutView";
import {
  attemptText, cardOfAnswer, certificateWords, componentText, dateText, examAskText, gradeText, nameOf, reasonText, requiredText, standingWords, subjectLine, weightText,
  type SbQuestionnaire, type SbSourceSubject, type SbSubject, type StudentBagrutCard
} from "./studentBagrutView";

const questionnaire = (over: Partial<SbQuestionnaire> = {}): SbQuestionnaire => ({
  kind: "questionnaire", key: "q.one", labels: { he: "שאלון" }, codes: [], weightPermille: 350, state: "missing", gradeMilli: null, flags: [], missingReason: "not_taken", pendingMagen: null, attempts: [], ...over
});
const source = (over: Partial<SbSourceSubject> = {}): SbSourceSubject => ({ kind: "subject", subjectId: "base", labels: { he: "בסיס" }, weightPermille: 600, state: "missing", final: null, missingReason: "source_incomplete", components: [], ...over });
const subject = (over: Partial<SbSubject> = {}): SbSubject => ({
  subjectId: "s", labels: { he: "מקצוע" }, units: 2, standing: "open", state: "incomplete", final: null, passed: null, coveredWeightPermille: 0, required: { kind: "required", grade: 62, remaining: 2 }, components: [], ...over
});
const CARD: StudentBagrutCard = {
  cohort: { label: "طبقة تجريبية", graduationYear: 2027 }, className: "صف تجريبي", passMark: 55, track: null,
  certificate: { status: "missing", reasons: [], units: { earned: 0, reachable: 0, min: 21 }, fiveUnitSubjects: { earned: 0, reachable: 0, min: 1 } },
  subjects: [], others: [], schoolItems: [], exams: []
};

describe("BGR6 — the numbers are the server's, written as the staff's screens write them", () => {
  it("a grade and a weight read exactly as on the coordinator's screens", () => {
    for (let milli = 0; milli <= 100000; milli += 125) expect([milli, gradeText(milli)]).toEqual([milli, milliText(milli)]);
    for (let permille = 0; permille <= 1000; permille += 5) expect([permille, weightText(permille)]).toEqual([permille, staffWeightText(permille)]);
    expect([gradeText(82000), gradeText(82500), gradeText(0), gradeText(100000), gradeText(54125), weightText(350), weightText(175)]).toEqual(["82", "82.5", "0", "100", "54.125", "35%", "17.5%"]);
  });
  it("a calendar day is written day first; anything else is shown as it came", () => {
    expect([dateText("2027-01-20"), dateText("2026-12-02"), dateText("soon"), dateText("")]).toEqual(["20/01/2027", "02/12/2026", "soon", ""]);
  });
  it("names: Arabic when the rule set has it, otherwise the school's Hebrew, as written", () => {
    expect([nameOf({ he: "היסטוריה" }), nameOf({ he: "מגמה", ar: "التخصّص" }), nameOf(undefined, "مادة"), nameOf({ he: "" }, "—")]).toEqual(["היסטוריה", "التخصّص", "مادة", "—"]);
  });
});

describe("BGR6 — a state that is not a grade is never a number", () => {
  it("an attempt in words: a grade, a grade with its magen, a status — and a magen waiting for its exam", () => {
    const a = (status: string, exam: number | null = null, magen: number | null = null) => attemptText({ status, exam, magen, session: "", counted: false });
    expect([a("graded", 82), a("graded", 82, 90), a("graded", 0), a("appeal", 70), a("graded")]).toEqual(["82", "82 (مجين 90)", "0", "70 — استئناف", "—"]);
    expect([a("not_taken"), a("not_taken", null, 70), a("blocked"), a("suspected"), a("exempt"), a("absent"), a("something-new")])
      .toEqual(["لم تُمتحن بعد", "مجين 70 — لم تُمتحن بعد", "محجوبة (חסם)", "اشتباه (חשד)", "معفى", "غائب", "—"]);
    // A status never borrows the number beside it.
    expect(a("blocked", 88)).toBe("محجوبة (חסם)");
  });
  it("a component's cell: the grade that counts, or why there is none — a missing one is never «0»", () => {
    expect(componentText(questionnaire({ state: "counted", gradeMilli: 82500 }))).toBe("82.5");
    expect(componentText(questionnaire({ state: "counted", gradeMilli: 0 }))).toBe("0");
    const words = ["not_taken", "absent", "blocked", "suspected", null, "new-reason"].map(missingReason => componentText(questionnaire({ missingReason })));
    expect(words).toEqual(["لم تُمتحن بعد", "غائب", "محجوبة (חסם)", "اشتباه (חשד)", "لم تُمتحن بعد", "لم تُمتحن بعد"]);
    expect(words.some(w => /\d/.test(w))).toBe(false);
    expect([componentText(questionnaire({ state: "needsDecision" })), componentText(questionnaire({ state: "invalid" })), componentText(questionnaire({ state: "counted", gradeMilli: null }))])
      .toEqual(["معفى — بانتظار قرار", "سجل غير مقروء", "لم تُمتحن بعد"]);
    expect([componentText(source({ state: "counted", final: 71 })), componentText(source()), componentText(source({ state: "needsDecision" })), componentText(source({ state: "invalid" })), componentText(source({ state: "counted", final: null }))])
      .toEqual(["71", "لم تكتمل", "بانتظار قرار", "سجل غير مقروء", "لم تكتمل"]);
  });
});

describe("BGR6 — what is still asked, said to the student", () => {
  it("the lowest grade still needed in a subject, by the engine's kind", () => {
    expect(requiredText({ kind: "required", grade: 62, remaining: 2 }, 55)).toBe("يلزمك 62 على الأقل في كل مكوّن متبقٍّ لتبلغ علامة النجاح (55).");
    expect(requiredText({ kind: "required", grade: 40, remaining: 1 }, 60)).toBe("يلزمك 40 على الأقل في المكوّن المتبقي لتبلغ علامة النجاح (60).");
    expect(requiredText({ kind: "guaranteed", remaining: 1 }, 55)).toBe("ضمنت النجاح في هذه المادة مهما كانت العلامات المتبقية.");
    expect(requiredText({ kind: "impossible", bestFinal: 51, remaining: 1 }, 55)).toBe("لا تبلغ علامة النجاح بما بقي: أقصى علامة نهائية ممكنة 51. راجع مربّي صفك.");
    expect([requiredText({ kind: "needsDecision" }, 55), requiredText({ kind: "invalid" }, 55), requiredText({ kind: "complete", final: 80, reached: true }, 55), requiredText({ kind: "new" }, 55)])
      .toEqual(["فيها إعفاء يحتاج قرار مركّز الطبقة.", "سجل هذه المادة غير مقروء. راجع مربّي صفك.", "", ""]);
    expect([examAskText({ kind: "required", grade: 62 }), examAskText({ kind: "guaranteed" }), examAskText({ kind: "impossible", bestFinal: 40 }), examAskText({ kind: "needsDecision" }), examAskText({ kind: "invalid" })])
      .toEqual(["يلزمك 62 على الأقل", "ضمنت النجاح في المادة", "لا تبلغ النجاح في المادة بما بقي", "بانتظار قرار المركّز", "—"]);
  });
  it("a subject's line: its final when it has one — otherwise what is asked, never an invented final", () => {
    expect(subjectLine(subject({ state: "final", final: 80, passed: true, standing: "passed", required: { kind: "complete", final: 80, reached: true } }), 55)).toBe("علامتك النهائية 80.");
    expect(subjectLine(subject({ state: "final", final: 48, passed: false, standing: "failed", required: { kind: "complete", final: 48, reached: false } }), 55)).toBe("علامتك النهائية 48 — أقل من علامة النجاح (55).");
    expect(subjectLine(subject(), 55)).toBe("يلزمك 62 على الأقل في كل مكوّن متبقٍّ لتبلغ علامة النجاح (55).");
    expect(subjectLine(subject({ state: "final", final: null }), 55)).toBe("يلزمك 62 على الأقل في كل مكوّن متبقٍّ لتبلغ علامة النجاح (55).");
  });
  it("every reason of the certificate has its sentence, with the rule set's names; an unknown one sends the student to the teacher", () => {
    const s = { he: "היסטוריה" }, slot = { he: "מגמה", ar: "التخصّص" };
    expect([
      reasonText({ kind: "trackNotChosen" }), reasonText({ kind: "trackUnknown" }), reasonText({ kind: "subjectUnknown" }), reasonText({ kind: "subjectNeedsDecision", subject: s }),
      reasonText({ kind: "subjectInvalid", subject: s }), reasonText({ kind: "unitsUnknown", subject: s }), reasonText({ kind: "slotNotChosen", slot }), reasonText({ kind: "slotOpen", slot, subject: s }),
      reasonText({ kind: "slotUnreachable", slot }), reasonText({ kind: "unitsShort", earned: 7, reachable: 19, min: 21 }), reasonText({ kind: "fiveUnitShort", earned: 0, reachable: 1, min: 1 }),
      reasonText({ kind: "schoolItemMissing", item: { he: "חינוך גופני" } }), reasonText({ kind: "somethingNew" }), reasonText({ kind: "slotOpen" }),
      reasonText({ kind: "slotOpen", slot: s, subject: s })                    // a requirement named as its subject is said once
    ]).toEqual([
      "لم يُحدَّد مسارك بعد. راجع مربّي صفك.", "مسارك غير موجود في قواعد الطبقة. راجع مربّي صفك.", "مادة في خطتك غير موجودة في قواعد الطبقة. راجع مربّي صفك.", "«היסטוריה»: فيها إعفاء يحتاج قرار مركّز الطبقة.",
      "«היסטוריה»: سجلها غير مقروء. راجع مربّي صفك.", "«היסטוריה»: عدد وحداتها غير محدَّد في القواعد.", "«التخصّص»: لا مادة في خطتك لهذا المطلب.", "«التخصّص»: «היסטוריה» لم تكتمل.",
      "«التخصّص»: لا يُبلَغ النجاح بالعلامات المسجَّلة.", "الوحدات: أنجزت 7 من 21 (الممكن بلوغه بخطتك 19).", "مواد 5 وحدات: أنجزت 0 من 1 (الممكن بلوغه بخطتك 1).",
      "تقييم مدرسي لم يُنجَز: «חינוך גופני».", "أمر في سجلك يحتاج مراجعة مربّي صفك.", "«مطلب»: «مادة» لم تكتمل.",
      "«היסטוריה» لم تكتمل."
    ]);
  });
  it("a status is always written: five certificate statuses, six standings — and an unknown one is never shown as a success", () => {
    expect(["eligible", "missing", "at_risk", "impossible", "needs_decision"].map(k => [certificateWords(k).label, certificateWords(k).tone])).toEqual([
      ["مستحقّ للشهادة", "success"], ["ما زال ينقصك", "neutral"], ["في خطر", "warn"], ["غير ممكن بالعلامات الحالية", "danger"], ["بانتظار قرار المركّز", "info"]]);
    expect(["passed", "failed", "open", "unreachable", "needsDecision", "invalid"].map(k => [standingWords(k).label, standingWords(k).tone])).toEqual([
      ["ناجح", "success"], ["راسب", "danger"], ["لم تكتمل", "neutral"], ["لا تبلغ النجاح بما بقي", "danger"], ["بانتظار قرار", "info"], ["سجل غير مقروء", "warn"]]);
    for (const unknown of ["", "ELIGIBLE", "toString", "constructor", "hasOwnProperty", "new"]) {
      expect([unknown, certificateWords(unknown).label, certificateWords(unknown).tone, standingWords(unknown).label, standingWords(unknown).tone]).toEqual([unknown, "غير محدَّدة", "neutral", "—", "neutral"]);
    }
  });
});

describe("BGR6 — an answer that is not a card shows nothing", () => {
  it("the card, «no card», or not an answer at all", () => {
    expect(cardOfAnswer({ ok: true, card: CARD })).toBe(CARD);
    expect(cardOfAnswer({ ok: true, card: null })).toBeNull();
    for (const answer of [null, undefined, "text", 5, [], {}, { ok: false, card: CARD }, { ok: "true", card: CARD }, { ok: true }, { ok: true, card: "x" }, { ok: true, card: [] }, { ok: true, card: {} },
      { ok: true, card: { ...CARD, subjects: null } }, { ok: true, card: { ...CARD, exams: {} } }, { ok: true, card: { ...CARD, certificate: null } }, { ok: true, card: { ...CARD, certificate: { ...CARD.certificate, status: 5 } } },
      { ok: true, card: { ...CARD, certificate: { ...CARD.certificate, reasons: "none" } } }, { ok: true, card: { ...CARD, cohort: null } }, { ok: true, card: { ...CARD, others: undefined } }, { ok: true, card: { ...CARD, schoolItems: 0 } },
      // Another route's answer (a portal test's generic stub, a proxy's page) is not a card.
      { ok: true, classes: [] }, { ok: true, enrolled: false, materials: [], items: [] }]) {
      expect([JSON.stringify(answer), cardOfAnswer(answer)]).toEqual([JSON.stringify(answer), undefined]);
    }
  });
});
