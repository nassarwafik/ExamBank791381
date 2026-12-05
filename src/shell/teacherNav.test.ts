import { describe, it, expect } from "vitest";
import { activeNavId, breadcrumbFor, pageTitleFor, NAV_LABELS, HOME_NAV, PRIMARY_NAV, EXAM_BANK_HEAD, EXAM_BANK_NAV, FOOTER_NAV, BAGRUT_NAV, VOLUNTEER_NAV, type TeacherNavState } from "./teacherNav";

// UX-2 — presentation mapping derived from the EXISTING App.tsx state (teacherView / workspaceTab / projectCode).
const base = (over: Partial<TeacherNavState>): TeacherNavState => ({ teacherView: "builder", workspaceTab: "dashboard", projectCode: "", projectList: [{ projectCode: "899373", title: "مشروع 899373" }], ...over });

describe("UX-2 teacherNav mapping", () => {
  const cases: Array<[Partial<TeacherNavState>, string, string, string[]]> = [
    [{ teacherView: "platform", workspaceTab: "dashboard" }, "dashboard", "لوحة المتابعة", ["لوحة المتابعة"]],
    [{ teacherView: "platform", workspaceTab: "students" }, "students", "الصفوف والطلاب", ["الصفوف والطلاب"]],
    [{ teacherView: "platform", workspaceTab: "assignments" }, "assignments", "الواجبات", ["الواجبات"]],
    [{ teacherView: "platform", workspaceTab: "audit" }, "audit", "سجل النشاط", ["سجل النشاط"]],
    [{ teacherView: "learning" }, "learning", "المواد التعليمية", ["المواد التعليمية"]],
    [{ teacherView: "reports" }, "reports", "التقارير", ["التقارير"]],
    [{ teacherView: "project", projectCode: "" }, "projects", "المشاريع", ["المشاريع"]],
    [{ teacherView: "project", projectCode: "899373" }, "projects", "مشروع 899373", ["المشاريع", "مشروع 899373"]],
    [{ teacherView: "project", projectCode: "777777" }, "projects", "مشروع 777777", ["المشاريع", "مشروع 777777"]],
    [{ teacherView: "builder" }, "builder", "باني الامتحان", ["بنك الامتحانات", "باني الامتحان"]],
    [{ teacherView: "import" }, "import", "استيراد من ملف", ["بنك الامتحانات", "استيراد من ملف"]]
  ];
  for (const [state, id, title, crumbs] of cases) {
    it(JSON.stringify(state) + " → " + id, () => {
      const s = base(state);
      expect(activeNavId(s)).toBe(id);
      expect(pageTitleFor(s)).toBe(title);
      expect(breadcrumbFor(s).map(c => c.label)).toEqual(crumbs);
    });
  }
  it("an open project's ancestor crumb leads back to the projects hub; the builder/import ancestor leads to the Exam Bank page (UX-6c); the current crumb has no destination", () => {
    const crumbs = breadcrumbFor(base({ teacherView: "project", projectCode: "899373" }));
    expect(crumbs[0].navId).toBe("projects");
    expect(crumbs[1].navId).toBeUndefined();
    expect(breadcrumbFor(base({ teacherView: "builder" }))[0].navId).toBe("bank");
    expect(breadcrumbFor(base({ teacherView: "builder" }))[1].navId).toBeUndefined();
    expect(breadcrumbFor(base({ teacherView: "bank" }))).toEqual([{ label: "بنك الامتحانات" }]);
    expect(activeNavId(base({ teacherView: "bank" }))).toBe("bank");
    expect(pageTitleFor(base({ teacherView: "bank" }))).toBe("بنك الامتحانات");
  });
  it("every destination has a label and appears exactly once across the sidebar groups", () => {
    // HOME_NAV: the top bar's «الرئيسية», not a sidebar item. BAGRUT_NAV (BGR5) and VOLUNTEER_NAV (TV9): each its own section, offered only to an account with a scope in the module.
    const all = [HOME_NAV, ...PRIMARY_NAV, EXAM_BANK_HEAD, ...EXAM_BANK_NAV, ...FOOTER_NAV, BAGRUT_NAV, VOLUNTEER_NAV];
    expect(new Set(all).size).toBe(all.length);
    expect(all.sort()).toEqual(Object.keys(NAV_LABELS).sort());
    expect(FOOTER_NAV).toEqual(["audit"]);
    expect(PRIMARY_NAV).not.toContain(BAGRUT_NAV);                             // BGR5 — never arranged, never in the bottom bar
    expect(PRIMARY_NAV).not.toContain(VOLUNTEER_NAV);                          // TV9 — the same rule for «التطوع»
    expect(EXAM_BANK_HEAD).toBe("bank");                                       // UX-6c — the group head is itself a destination
    expect(EXAM_BANK_NAV).toEqual(["builder", "import", "reviews"]);                // 14B — «مراجعات النشر» joins the Exam Bank group
  });
  it("Learning Materials is a top-level destination in the exact primary order (Phase 1), not inside Exam Bank", () => {
    expect(PRIMARY_NAV).toEqual(["dashboard", "learning", "students", "assignments", "messages", "projects", "reports", "games"]);
    expect(NAV_LABELS.learning).toBe("المواد التعليمية");
    expect(EXAM_BANK_NAV).not.toContain("learning");                          // never a child of Exam Bank
    expect(activeNavId(base({ teacherView: "learning" }))).toBe("learning");
    expect(pageTitleFor(base({ teacherView: "learning" }))).toBe("المواد التعليمية");
  });
});
