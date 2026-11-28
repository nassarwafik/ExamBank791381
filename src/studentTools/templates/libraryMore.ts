// DG15 «نماذج جاهزة» (docs/enterprise-diagram-editor-design.md §28) — the library: sequence, activity, state, organisation chart.
// The same system as DG14's library templates (diagramTemplates.ts): the member borrows and returns books, the librarian manages them.

import { build, type N } from "../diagramExamples";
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
  }),

  // the algorithm of borrowing a book: three questions in one column («نعم» goes down), each «لا» prints its message to the side; the
  // first message stands low beside the end, so its line never crosses the third's
  T("flowchart", "library", () => {
    const d = build("flowchart", [
      ["start", 710, 30], ["io", 630, 110, { name: "أدخل رقم العضو ورقم الكتاب" }, 260],
      ["decision", 630, 200, { name: "هل العضو مسجَّل؟" }, 260, 80],
      ["decision", 602, 330, { name: "هل إعاراته أقل من 3؟" }, 316, 90],
      ["decision", 635, 470, { name: "هل الكتاب متاح؟" }, 250, 80],
      ["process", 630, 600, { name: "تسجيل الإعارة وتاريخ الإرجاع" }, 260], ["io", 630, 690, { name: "اطبع «تمت الإعارة»" }, 260],
      ["end", 710, 800],
      ["io", 40, 808, { name: "اطبع «العضو غير مسجَّل»" }, 254],
      ["io", 990, 352, { name: "اطبع «بلغ الحد الأقصى»" }, 245],
      ["io", 300, 487, { name: "اطبع «الكتاب غير متاح»" }, 245]
    ], [[1, 2, "flow"], [2, 3, "flow"], [3, 4, "flow", "نعم"], [3, 9, "flow", "لا"], [4, 5, "flow", "نعم"], [4, 10, "flow", "لا"],
      [5, 6, "flow", "نعم"], [5, 11, "flow", "لا"], [6, 7, "flow"], [7, 8, "flow"], [9, 8, "flow"], [10, 8, "flow"], [11, 8, "flow"]]);
    return { ...d, edges: d.edges.map(e => ({ ...e, route: "ortho" as const })) };
  }),

  // the school library's floor: reading hall, shelves and washrooms on the left, the librarian's office, computer hall and archive on
  // the right, the loan desk at the head of the corridor opposite the main entrance; the building first and its rooms next
  T("floorPlan", "library", () => {
    const rooms: [string, number, number, number, number, "left" | "right"][] = [
      // name, x, y, w, h, the wall its door is in (the door opens into the room)
      ["قاعة المطالعة", 60, 90, 440, 300, "right"], ["رفوف الكتب", 60, 390, 440, 180, "right"], ["دورات المياه", 60, 570, 300, 160, "right"],
      ["مكتب أمين المكتبة", 720, 90, 440, 220, "left"], ["قاعة الحاسوب", 720, 310, 440, 240, "left"], ["الأرشيف", 860, 550, 300, 180, "left"]
    ];
    const door = ([, x, y, w, , side]: (typeof rooms)[number]): N => side === "right" ? ["door", x + w - 50, y + 20, { turn: "90" }] : ["door", x, y + 20, { turn: "270" }];
    return build("floorPlan", [
      ["building", 60, 90, {}, 1100, 640],
      ...rooms.map(([name, x, y, w, h]): N => ["room", x, y, { name }, w, h]),
      ...rooms.map(door),
      ["entrance", 545, 680], ["reception", 540, 120, { name: "الإعارة" }],
      // the reading hall: four reading tables
      ["meeting", 90, 140, {}, 150, 90], ["meeting", 270, 140, {}, 150, 90], ["meeting", 90, 270, {}, 150, 90], ["meeting", 270, 270, {}, 150, 90],
      // the shelves: two long units
      ["shelves", 95, 430, {}, 330, 60], ["shelves", 95, 500, {}, 330, 60],
      // the washrooms: two stalls parted by an inner wall, the way in along the top
      ["wall", 206, 615, { turn: "90" }, 8, 115], ["sink", 95, 625], ["toilet", 150, 672], ["sink", 238, 625], ["toilet", 290, 672],
      // the librarian's office
      ["desk", 880, 140], ["cabinet", 1095, 110], ["shelves", 820, 230, {}, 220, 60],
      // the computer hall: two rows of three desks
      ["desk", 790, 355], ["desk", 915, 355], ["desk", 1040, 355], ["desk", 790, 455], ["desk", 915, 455], ["desk", 1040, 455],
      // the archive
      ["shelves", 930, 592, {}, 210, 60], ["shelves", 930, 662, {}, 210, 60],
      // the corridor: waiting seats on its side, a printer, plants by the entrance
      ["waiting", 506, 300, { turn: "90" }, 44, 110], ["printer", 740, 600], ["plant", 670, 250], ["plant", 505, 672], ["plant", 682, 672],
      ["windowH", 150, 89], ["windowH", 340, 89], ["windowH", 860, 89], ["windowH", 1030, 89], ["windowV", 59, 180], ["windowV", 59, 440],
      ["windowV", 1151, 150], ["windowV", 1151, 390], ["windowV", 1151, 600],
      ["hedge", 70, 742], ["hedge", 190, 742], ["hedge", 310, 742], ["hedge", 690, 742, {}, 110], ["hedge", 806, 742, {}, 110], ["hedge", 922, 742, {}, 110], ["hedge", 1038, 742, {}, 110],
      ["text", 470, 30, { name: "مخطط مكتبة المدرسة", size: "xl" }]
    ], [[14, 15, "walk"], [15, 8, "walk"]]);
  })
];
