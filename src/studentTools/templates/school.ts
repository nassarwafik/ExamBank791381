// DG15 «نماذج جاهزة» (docs/enterprise-diagram-editor-design.md §28) — a school: all nine kinds.
// One system throughout: students enrolled in classes, teachers entering marks, the administration issuing report cards.

import { build } from "../diagramExamples";
import { layoutNode } from "../diagramLayout";
import { treeLayout } from "../orgChart";
import { T, type DiagramTemplate } from "./kit";

export const SCHOOL: readonly DiagramTemplate[] = [
  T("useCase", "school", () => build("useCase", [
    ["system", 240, 40, { name: "نظام المدرسة" }, 500, 470],
    ["actor", 80, 190, { name: "الطالب" }], ["actor", 840, 110, { name: "المعلّم" }], ["actor", 840, 330, { name: "الإدارة" }],
    // the student's on the left, the teacher's top right, the administration's bottom right: no line crosses a use case
    ["usecase", 290, 90, { name: "عرض العلامات" }, 180], ["usecase", 290, 200, { name: "عرض جدول الحصص" }, 180],
    ["usecase", 290, 310, { name: "عرض الشهادة" }, 180], ["usecase", 290, 420, { name: "طباعة الشهادة" }, 180],
    ["usecase", 520, 90, { name: "إدخال العلامات" }, 180], ["usecase", 520, 200, { name: "تسجيل الحضور" }, 180],
    ["usecase", 520, 310, { name: "تسجيل طالب جديد" }, 180], ["usecase", 520, 420, { name: "إصدار الشهادة" }, 180]
  ], [[2, 5, "assoc"], [2, 6, "assoc"], [2, 7, "assoc"], [8, 7, "extend"], [3, 9, "assoc"], [3, 10, "assoc"], [4, 11, "assoc"], [4, 12, "assoc"]])),
  T("class", "school", () => build("class", [
    ["class", 60, 60, { name: "Student", attrs: "- studentId : int\n- name : string\n- birthDate : DateTime", ops: "+ Average() : double" }],
    ["class", 420, 60, { name: "Mark", attrs: "- value : decimal\n- term : int", ops: "+ IsPassing() : bool" }],
    ["class", 780, 60, { name: "Subject", attrs: "- code : string\n- title : string\n- hours : int", ops: "+ PassMark() : decimal" }],
    ["class", 60, 380, { name: "ClassRoom", attrs: "- classId : int\n- grade : int\n- section : string", ops: "+ Count() : int" }],
    ["class", 420, 380, { name: "ReportCard", attrs: "- year : string\n- issuedOn : DateTime", ops: "+ Print() : void" }],
    ["class", 780, 380, { name: "Teacher", attrs: "- teacherId : int\n- name : string", ops: "+ EnterMark(m : Mark) : void" }]
  ], [[1, 2, "assoc", "يحصل على", "1", "*"], [2, 3, "assoc", "", "*", "1"], [4, 1, "aggregation", "يضم", "1", "*"],
    [6, 3, "assoc", "يدرّس", "1..*", "*"], [5, 2, "aggregation", "", "1", "*"], [1, 5, "assoc", "", "1", "*"]])),
  T("erd", "school", () => build("erd", [
    ["entity", 60, 230, { name: "الطالب" }], ["relationship", 270, 220, { name: "يدرس" }], ["entity", 480, 230, { name: "المادة" }],
    ["relationship", 690, 220, { name: "يعلّم" }], ["entity", 900, 230, { name: "المعلّم" }],
    ["keyAttribute", 10, 100, { name: "رقم الطالب" }], ["attribute", 160, 100, { name: "اسم الطالب" }], ["attribute", 40, 360, { name: "الصف" }],
    ["keyAttribute", 420, 100, { name: "رمز المادة" }], ["attribute", 560, 100, { name: "اسم المادة" }],
    ["keyAttribute", 860, 100, { name: "رقم المعلّم" }], ["attribute", 1020, 100, { name: "التخصّص" }],
    ["attribute", 270, 360, { name: "العلامة" }]
  ], [[1, 2, "line", "", "M", ""], [2, 3, "line", "", "", "N"], [3, 4, "line", "", "N", ""], [4, 5, "line", "", "", "1"], [6, 1, "line"], [7, 1, "line"],
    [8, 1, "line"], [9, 3, "line"], [10, 3, "line"], [11, 5, "line"], [12, 5, "line"], [13, 2, "line"]])),
  T("dsd", "school", () => build("dsd", [
    ["table", 40, 80, { name: "Classes", fields: "PK ClassID : INT\nGrade : INT\nSection : VARCHAR(5)" }],
    ["table", 360, 80, { name: "Students", fields: "PK StudentID : INT\nName : VARCHAR(50)\nBirthDate : DATE\nFK ClassID : INT" }],
    ["table", 360, 330, { name: "Marks", fields: "PK MarkID : INT\nFK StudentID : INT\nFK SubjectID : INT\nTerm : INT\nValue : DECIMAL(5,2)" }],
    ["table", 700, 330, { name: "Subjects", fields: "PK SubjectID : INT\nTitle : VARCHAR(60)\nFK TeacherID : INT" }],
    ["table", 700, 80, { name: "Teachers", fields: "PK TeacherID : INT\nName : VARCHAR(50)\nSpecialty : VARCHAR(40)" }]
  ], [[1, 2, "oneMany"], [2, 3, "oneMany"], [4, 3, "oneMany"], [5, 4, "oneMany"]])),
  T("dfd", "school", () => build("dfd", [
    ["external", 40, 50, { name: "المعلّم" }], ["process", 300, 40, { number: "1.0", name: "إدخال العلامات" }],
    ["external", 40, 260, { name: "الطالب" }], ["process", 300, 230, { number: "2.0", name: "تسجيل طالب" }],
    ["process", 300, 420, { number: "3.0", name: "إصدار الشهادة" }], ["external", 860, 450, { name: "وليّ الأمر" }],
    ["store", 600, 140, { number: "D1", name: "العلامات" }], ["store", 600, 330, { number: "D2", name: "الطلاب" }]
  ], [[1, 2, "flow", "العلامات"], [8, 2, "flow", "قائمة الطلاب"], [2, 7, "flow", "علامات جديدة"], [2, 1, "flow", "كشف الصف"],
    [3, 4, "flow", "بيانات التسجيل"], [4, 8, "flow", "طالب جديد"], [7, 5, "flow", "علامات الطالب"], [8, 5, "flow", "بيانات الطالب"],
    [5, 3, "flow", "الشهادة"], [5, 6, "flow", "نسخة الشهادة"]])),
  // «إدخال العلامات»: the teacher opens a class, then enters each student's mark
  T("sequence", "school", () => build("sequence", [
    ["actorLifeline", 60, 0, { name: "المعلّم" }], ["lifeline", 230, 0, { name: ":MarksPage" }], ["lifeline", 430, 0, { name: ":MarkService" }],
    ["lifeline", 640, 0, { name: ":Student" }], ["lifeline", 840, 0, { name: ":Database" }],
    ["fragment", 200, 350, { name: "loop", guard: "[لكل طالب في الصف]" }, 780, 270]
  ], [[1, 2, "sync", "openClass(classId)"], [2, 3, "sync", "getStudents(classId)"], [3, 5, "sync", "SELECT students"], [5, 3, "return", "قائمة الطلاب"],
    [3, 2, "return", "الطلاب"], [1, 2, "sync", "enterMark(studentId, mark)"], [2, 3, "sync", "save(studentId, mark)"], [3, 4, "sync", "addMark(mark)"],
    [3, 5, "sync", "INSERT mark"], [5, 3, "return", "تم"], [3, 2, "return", "true"], [2, 1, "return", "تم الحفظ"]])),
  // «تسجيل طالب جديد»: the documents are checked, then the class and the account are set up together
  T("activity", "school", () => build("activity", [
    ["start", 345, 30], ["action", 270, 100, { name: "استلام طلب التسجيل" }, 180], ["action", 290, 190, { name: "تدقيق الوثائق" }, 140],
    ["decision", 335, 280, { name: "" }], ["action", 80, 280, { name: "طلب الوثائق الناقصة" }, 150], ["action", 266, 380, { name: "إدخال بيانات الطالب" }, 188],
    ["fork", 290, 470, {}, 140], ["action", 140, 520, { name: "تعيين الصف" }], ["action", 420, 520, { name: "إنشاء حساب الطالب" }, 140],
    ["fork", 290, 610, {}, 140], ["action", 278, 660, { name: "إبلاغ وليّ الأمر" }, 164], ["end", 344, 750]
  ], [[1, 2, "flow"], [2, 3, "flow"], [3, 4, "flow"], [4, 5, "flow", "[لا]"], [5, 3, "flow"], [4, 6, "flow", "[نعم]"], [6, 7, "flow"],
    [7, 8, "flow"], [7, 9, "flow"], [8, 10, "flow"], [9, 10, "flow"], [10, 11, "flow"], [11, 12, "flow"]])),
  // a student's enrolment, from registration to leaving the school
  T("state", "school", () => build("state", [
    ["initial", 40, 200], ["state", 140, 180, { name: "مسجَّل" }], ["state", 420, 180, { name: "منتظم" }], ["state", 760, 50, { name: "متخرّج" }],
    ["state", 760, 180, { name: "منقول" }], ["state", 420, 360, { name: "منسحب" }], ["final", 1000, 187]
  ], [[1, 2, "transition", ""], [2, 3, "transition", "بدء العام الدراسي"], [3, 4, "transition", "نجاح [الصف الأخير]"], [3, 5, "transition", "نقل [موافقة الإدارة]"],
    [3, 6, "transition", "انسحاب"], [2, 6, "transition", "إلغاء التسجيل"], [4, 7, "transition", ""], [5, 7, "transition", ""], [6, 7, "transition", ""]])),
  // the school's staff: the principal, his deputy and secretary, two heads of department and their teachers; arranged by «رتّب الشجرة»
  T("orgChart", "school", () => {
    const d = build("orgChart", [
      ["person", 400, 40, { icon: "manager", name: "فادي يوسف", details: "مدير المدرسة" }],
      // in Arabic order: the first of each team on the right
      ["person", 700, 200, { icon: "manager", name: "ماجد صالح", details: "نائب المدير" }],
      ["person", 450, 200, { icon: "teacher", name: "عماد حدّاد", details: "رئيس قسم العلوم" }],
      ["person", 200, 200, { icon: "managerF", name: "رنا عيسى", details: "رئيسة قسم اللغات" }],
      ["person", 700, 360, { icon: "accountant", name: "باسل نمر", details: "محاسب المدرسة" }],
      ["person", 550, 360, { icon: "teacher", name: "سامر فؤاد", details: "معلّم الفيزياء" }],
      ["person", 400, 360, { icon: "teacher", name: "وائل منصور", details: "معلّم الرياضيات" }],
      ["person", 250, 360, { icon: "employeeF", name: "سلمى جابر", details: "معلّمة اللغة العربية" }],
      ["person", 100, 360, { icon: "employeeF", name: "دينا كامل", details: "معلّمة اللغة الإنجليزية" }],
      ["person", 200, 40, { icon: "employeeF", name: "هالة مراد", details: "سكرتيرة المدير" }]
    ], [[1, 2, "reports"], [1, 3, "reports"], [1, 4, "reports"], [2, 5, "reports"], [3, 6, "reports"], [3, 7, "reports"], [4, 8, "reports"],
      [4, 9, "reports"], [1, 10, "assists"]]);
    const ortho = { ...d, edges: d.edges.map(e => ({ ...e, route: "ortho" as const })) };
    const sizes = new Map(ortho.nodes.map(n => { const b = layoutNode(ortho, n)!; return [n.id, { w: b.w, h: b.h }]; }));
    return treeLayout(ortho, sizes).doc;
  }),
];
