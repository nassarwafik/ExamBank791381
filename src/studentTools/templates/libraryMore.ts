// DG15 «نماذج جاهزة» (docs/enterprise-diagram-editor-design.md §28) — the library: sequence, activity, state, organisation chart.
// The same system as DG14's library templates (diagramTemplates.ts): the member borrows and returns books, the librarian manages them.

import { build } from "../diagramExamples";
import { layoutNode } from "../diagramLayout";
import { treeLayout } from "../orgChart";
import { T, type DiagramTemplate } from "./kit";

export const LIBRARY_MORE: readonly DiagramTemplate[] = [
  // borrowing a book: the member asks the page, the loan service checks the copy is free and records the loan, the receipt goes back
  T("sequence", "library", () => build("sequence", [
    ["actorLifeline", 60, 0, { name: "العضو" }], ["lifeline", 260, 0, { name: ":صفحة الاستعارة" }], ["lifeline", 520, 0, { name: ":خدمة الإعارة" }],
    ["lifeline", 780, 0, { name: ":قاعدة البيانات" }],
    // when the copy is free: the loan is recorded and the receipt goes back (messages 5 to 8)
    ["fragment", 30, 300, { name: "opt", guard: "[الكتاب متاح]" }, 930, 190]
  ], [[1, 2, "sync", "borrow(bookId)"], [2, 3, "sync", "borrowBook(memberId, bookId)"], [3, 4, "sync", "SELECT copy"], [4, 3, "return", "حالة النسخة"],
    [3, 4, "sync", "INSERT loan"], [4, 3, "return", "رقم الإعارة"], [3, 2, "return", "الإيصال"], [2, 1, "return", "إيصال الاستعارة"]])),

  // returning a book: the member hands it in, the librarian checks the due date; a late return costs a fine before the copy is free again
  T("activity", "library", () => build("activity", [
    ["lane", 560, 20, { name: "العضو" }, 340, 720], ["lane", 120, 20, { name: "أمين المكتبة" }, 440, 720],
    ["start", 715, 90], ["action", 660, 150, { name: "تسليم الكتاب" }, 140],
    ["action", 214, 150, { name: "فحص تاريخ الإرجاع" }, 172], ["decision", 163, 250, { name: "هل تأخّر الإرجاع؟" }, 274, 70],
    ["action", 400, 360, { name: "حساب الغرامة" }, 130], ["action", 660, 360, { name: "دفع الغرامة" }, 140],
    ["decision", 275, 480, { name: "" }], ["action", 214, 580, { name: "تحديث حالة الكتاب" }, 172], ["end", 284, 680]
  ], [[3, 4, "flow"], [4, 5, "flow"], [5, 6, "flow"], [6, 7, "flow", "[نعم]"], [6, 9, "flow", "[لا]"], [7, 8, "flow"], [8, 9, "flow"],
    [9, 10, "flow"], [10, 11, "flow"]])),

  // the life of one copy of a book: free, on loan, overdue, lost — and written off
  T("state", "library", () => build("state", [
    ["initial", 40, 148], ["state", 140, 130, { name: "متاح" }, 140], ["state", 500, 130, { name: "مُعار", body: "entry / تسجيل موعد الإرجاع" }, 200],
    ["state", 500, 360, { name: "متأخر" }, 200], ["state", 860, 360, { name: "مفقود" }, 140], ["final", 1100, 367]
  ], [[1, 2, "transition", ""], [2, 3, "transition", "استعارة"], [3, 2, "transition", "إرجاع"], [3, 4, "transition", "تجاوز الموعد"],
    [4, 2, "transition", "إرجاع / حساب الغرامة"], [4, 5, "transition", "الإبلاغ عن فقدان"], [5, 6, "transition", "شطب النسخة"]])),

  // the library's staff: the director, his secretary beside him, and three sections under him; arranged by «رتّب الشجرة»
  T("orgChart", "library", () => {
    const d = build("orgChart", [
      ["person", 500, 40, { icon: "manager", name: "خالد منصور", details: "مدير المكتبة" }],
      // in Arabic order: the first of each team on the right
      ["person", 800, 200, { icon: "managerF", name: "سلمى يوسف", details: "أمينة المكتبة (قسم الإعارة)" }],
      ["person", 500, 200, { icon: "employee", name: "عمر حدّاد", details: "مسؤول الفهرسة" }],
      ["person", 200, 200, { icon: "developer", name: "رامي سليم", details: "مسؤول الأنظمة" }],
      ["person", 900, 360, { icon: "employeeF", name: "نور أحمد", details: "موظفة الإعارة" }],
      ["person", 700, 360, { icon: "employee", name: "باسل عيسى", details: "موظف الإعارة" }],
      ["person", 500, 360, { icon: "employeeF", name: "ريم خالد", details: "مُفهرِسة كتب" }],
      ["person", 300, 40, { icon: "employeeF", name: "هالة مراد", details: "سكرتيرة المدير" }]
    ], [[1, 2, "reports"], [1, 3, "reports"], [1, 4, "reports"], [2, 5, "reports"], [2, 6, "reports"], [3, 7, "reports"], [1, 8, "assists"]]);
    const ortho = { ...d, edges: d.edges.map(e => ({ ...e, route: "ortho" as const })) };
    const sizes = new Map(ortho.nodes.map(n => { const b = layoutNode(ortho, n)!; return [n.id, { w: b.w, h: b.h }]; }));
    return treeLayout(ortho, sizes).doc;
  })
];
