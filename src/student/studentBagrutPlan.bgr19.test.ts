// BGR19 — «بجروتي+»: the student's plan towards a full Bagrut certificate (docs/enterprise-bagrut-bgr-plan.md §33), and the view's place
// in the portal. The plan is WORDING ONLY: each number in it is one the server sent; these tests pin that it never invents one, never
// writes a zero for a missing grade, and puts the most urgent step first.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { bagrutPlan, pendingParts, standingCounts, subjectStep, type SbQuestionnaire, type SbSubject, type StudentBagrutCard } from "./studentBagrutView";
import { BAGRUT_VIEW, STUDENT_VIEWS, studentViews, viewFromHash, viewHash, viewHeading } from "./portalViews";

const q = (key: string, state: string, extra: Partial<SbQuestionnaire> = {}): SbQuestionnaire => ({
  kind: "questionnaire", key, labels: { he: "ש-" + key }, codes: [], weightPermille: 500, state, gradeMilli: state === "counted" ? 80000 : null,
  flags: [], missingReason: state === "counted" ? null : "not_taken", pendingMagen: null, attempts: [], ...extra
});
const subject = (subjectId: string, standing: string, extra: Partial<SbSubject> = {}): SbSubject => ({
  subjectId, labels: { he: "מקצוע-" + subjectId, ar: "مادة " + subjectId }, units: 5, standing, state: standing === "passed" || standing === "failed" ? "final" : "open",
  final: null, passed: null, coveredWeightPermille: 500, required: { kind: "required", grade: 61, remaining: 1 }, components: [q(subjectId + ".a", "counted"), q(subjectId + ".b", "missing")], ...extra
});
const card = (over: Partial<StudentBagrutCard> = {}): StudentBagrutCard => ({
  cohort: { label: "طبقة تجريبية", graduationYear: 2027 }, className: "يب 1", passMark: 55, track: null,
  certificate: { status: "missing", reasons: [], units: { earned: 10, reachable: 21, min: 21 }, fiveUnitSubjects: { earned: 1, reachable: 1, min: 1 } },
  subjects: [], others: [], schoolItems: [], exams: [], ...over
});

describe("BGR19 the plan towards a full certificate", () => {
  it("an open subject: what is left, by name, the server's required grade and the nearest exam of that subject", () => {
    const s = subject("math", "open");
    const c = card({ subjects: [s], exams: [{ date: "2027-01-20", session: "شتاء 2027", questionnaire: "math.b", labels: { he: "ש-math.b" }, codes: [], magen: null, subjects: [{ subjectId: "math", labels: s.labels, required: s.required }] }] });
    expect(subjectStep(c, s)).toEqual({ key: "math", tone: "todo", title: "مادة math", text: "بقي لك: «ש-math.b». تحتاج 61 على الأقل فيه لتبلغ علامة النجاح (55).", details: [], next: "أقرب موعد: 20/01/2027 — ש-math.b (شتاء 2027)" });
  });

  it("every standing in words, with the server's numbers only — a missing grade is never a zero", () => {
    const c = card();
    const text = (s: SbSubject) => subjectStep(c, s);
    expect(text(subject("a", "passed", { final: 83 }))).toMatchObject({ tone: "done", text: "أنجزتها بعلامة نهائية 83.", next: "" });
    expect(text(subject("a", "failed", { final: 48 })).tone).toBe("danger");
    expect(text(subject("a", "failed", { final: 48 })).text).toContain("علامتك النهائية 48 أقل من علامة النجاح (55)");
    expect(text(subject("a", "unreachable", { required: { kind: "impossible", bestFinal: 51, remaining: 1 } })).text).toContain("أقصى علامة نهائية ممكنة 51");
    expect(text(subject("a", "open", { required: { kind: "guaranteed", remaining: 1 } }))).toMatchObject({ tone: "todo", text: "النجاح فيها مضمون بالعلامات الحالية. أكمل ما بقي («ש-a.b») لتحصل على علامتك النهائية." });
    expect(text(subject("a", "needsDecision", { required: { kind: "needsDecision" } })).tone).toBe("wait");
    expect(text(subject("a", "invalid", { required: { kind: "invalid" } })).tone).toBe("warn");
    expect(text(subject("a", "something-new")).tone).toBe("warn");
    for (const st of ["open", "failed", "unreachable", "needsDecision", "invalid"]) {
      const step = text(subject("a", st, { final: null, required: { kind: st === "open" ? "required" : "invalid", grade: 61, remaining: 2 } }));
      expect([st, /(^|[^\d])0([^\d]|$)/.test(step.text)]).toEqual([st, false]);
    }
  });

  it("a blocked or suspected component raises the step to «انتبه» and says what it is", () => {
    const s = subject("h", "open", { components: [q("h.a", "missing", { missingReason: "blocked" }), q("h.b", "missing", { missingReason: "suspected" })], required: { kind: "required", grade: 70, remaining: 2 } });
    const step = subjectStep(card(), s);
    expect(step.tone).toBe("warn");
    expect(step.text).toBe("بقي لك: «ש-h.a»، «ש-h.b». تحتاج 70 على الأقل في كل منها لتبلغ علامة النجاح (55).");
    expect(step.details).toEqual(["«ש-h.a»: محجوبة (חסם) — راجع مربّي صفك لمعرفة ما يلزم.", "«ש-h.b»: عليها اشتباه (חשד) — راجع مربّي صفك لمعرفة ما يلزم."]);
  });

  it("a component that is another subject's final lists that subject's own missing parts (each once)", () => {
    const nested: SbSubject["components"] = [
      { kind: "subject", subjectId: "base", labels: { he: "בסיס" }, weightPermille: 500, state: "missing", final: null, missingReason: "source_incomplete", components: [q("x", "counted"), q("y", "missing")] },
      q("y", "missing"), q("z", "missing")
    ];
    expect(pendingParts(nested).map(p => p.key)).toEqual(["y", "z"]);
  });

  it("the most urgent first; finished subjects apart; certificate reasons that are no subject's become steps of their own", () => {
    const c = card({
      certificate: { status: "at_risk", units: { earned: 10, reachable: 18, min: 21 }, fiveUnitSubjects: { earned: 1, reachable: 1, min: 1 }, reasons: [
        { kind: "slotOpen", slot: { he: "x" }, subject: { he: "y" } }, { kind: "unitsShort", earned: 10, reachable: 18, min: 21 }, { kind: "schoolItemMissing", item: { he: "מעורבות", ar: "التداخل" } }] },
      subjects: [subject("p", "passed", { final: 90 }), subject("o", "open"), subject("f", "failed", { final: 40 }), subject("w", "needsDecision")]
    });
    const plan = bagrutPlan(c);
    expect([plan.tone, plan.title]).toEqual(["warn", "طريقك إلى البجروت الكامل يحتاج انتباهك الآن"]);
    expect(plan.steps.map(s => [s.tone, s.title])).toEqual([["danger", "عدد الوحدات"], ["danger", "مادة f"], ["todo", "تقييم مدرسي"], ["todo", "مادة o"], ["wait", "مادة w"]]);
    expect(plan.steps[0].text).toBe("الوحدات: أنجزت 10 من 21 (الممكن بلوغه بخطتك 18). حتى لو نجحت في كل موادك الحالية لن تبلغ الحدّ الأدنى: تحدّث مع مربّي صفك عن إضافة مادة.");
    expect(plan.done.map(s => s.title)).toEqual(["مادة p"]);
    expect(standingCounts(c)).toEqual({ passed: 1, open: 1, attention: 1, waiting: 1 });
    // Reachable units: the step says they come with the open subjects.
    expect(bagrutPlan(card({ certificate: { ...c.certificate, reasons: [{ kind: "unitsShort", earned: 10, reachable: 21, min: 21 }] } })).steps[0]).toMatchObject({ tone: "todo", title: "عدد الوحدات" });
  });

  it("an eligible student: the congratulation, nothing left; an unknown status is «غير متاحة», never «مستحق»", () => {
    const eligible = bagrutPlan(card({ certificate: { status: "eligible", reasons: [], units: { earned: 21, reachable: 21, min: 21 }, fiveUnitSubjects: { earned: 1, reachable: 1, min: 1 } }, subjects: [subject("p", "passed", { final: 90 })] }));
    expect([eligible.tone, eligible.title, eligible.steps.length, eligible.done.length]).toEqual(["success", "مبروك! أنت مستحقّ لشهادة بجروت كاملة", 0, 1]);
    const unknown = bagrutPlan(card({ certificate: { status: "whatever", reasons: [], units: { earned: 0, reachable: 0, min: 0 }, fiveUnitSubjects: { earned: 0, reachable: 0, min: 0 } } }));
    expect([unknown.tone, unknown.title]).toEqual(["neutral", "خطتك غير متاحة الآن"]);
  });
});

describe("BGR19 «بجروتي+» among the portal's views", () => {
  it("right after «التقدم», only with a card; with «تطوعي» too it stays after «التقدم» and «تطوعي» stays last", () => {
    expect(studentViews(false).map(v => v.key)).toEqual(STUDENT_VIEWS.map(v => v.key));
    expect(studentViews(false, true).map(v => v.label)).toEqual(["اليوم", "المواد", "الواجبات", "التقدم", "بجروتي+", "المشاريع"]);
    expect(studentViews(true, true).map(v => v.key)).toEqual(["today", "learning", "tasks", "progress", "bagrut", "projects", "volunteer"]);
    expect(studentViews(true).map(v => v.key)).toEqual(["today", "learning", "tasks", "progress", "projects", "volunteer"]);
  });
  it("its link opens it only when the student has a card; its heading is the card's title", () => {
    expect([viewHash("bagrut"), viewHeading("bagrut"), BAGRUT_VIEW.label]).toEqual(["#/s/bagrut", "eb-sbg-title", "بجروتي+"]);
    expect(viewFromHash("#/s/bagrut", true)).toBe("today");
    expect(viewFromHash("#/s/bagrut", true, true, false)).toBe("today");
    expect(viewFromHash("#/s/bagrut", false, false, true)).toBe("bagrut");
  });
});

describe("BGR19.1 «بجروتي+» stays green on the phone bar (owner decision 2026-12-09)", () => {
  // The phone bar paints the OPEN item in the primary colour (.is-active). «بجروتي+» keeps its emerald accent whether it is open or not,
  // as on the wide view bar; the open marker (top bar, bold) follows currentColor, so it is green too.
  const css = readFileSync(path.join(process.cwd(), "src/shell/studentMobileNav.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const rule = (selector: string) => new RegExp("(^|})\\s*" + selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{([^}]*)\\}", "m").exec(css)?.[2] ?? "";
  it("the open «بجروتي+» item is emerald, not the primary colour", () => {
    expect(rule(".eb-sp-quicknav-item.is-emphasis.is-active")).toMatch(/color:\s*var\(--eb-book-emerald-ink\)/);
    expect(rule(".eb-sp-quicknav-item.is-emphasis")).toMatch(/color:\s*var\(--eb-book-emerald-ink\)/);
    expect(rule(".eb-sp-quicknav-item.is-active::before")).toMatch(/background:\s*currentColor/);
  });
});
