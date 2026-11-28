// DG15 «نماذج جاهزة» (docs/enterprise-diagram-editor-design.md §28) — a school: all nine kinds (DG16: and a flowchart and a floor plan).
// One system throughout: students enrolled in classes, teachers entering marks, the administration issuing report cards.

import { build, type N } from "../diagramExamples";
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
    ["fragment", 20, 330, { name: "loop", guard: "[لكل طالب في الصف]" }, 960, 290]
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
  // a student's result, for every student of the class: three marks, the average, passed or failed, and «ممتاز» from 90; one main
  // column (centred on x = 380), the branches to its right (staggered, so no line crosses another), the loop back round the left;
  // drawn with right angles, as flowcharts are
  T("flowchart", "school", () => {
    const d = build("flowchart", [
      ["start", 330, 30], ["io", 278, 110, { name: "أدخل عدد الطلاب n" }, 204], ["process", 300, 190, { name: "i = 1" }, 160],
      ["decision", 293, 270, { name: "هل i ≤ n ؟" }, 174, 76], ["end", 600, 286],
      ["io", 260, 390, { name: "أدخل العلامات a, b, c" }, 240], ["process", 280, 470, { name: "المجموع = a + b + c" }, 200],
      ["process", 280, 550, { name: "المعدل = المجموع ÷ 3" }, 200],
      ["decision", 250, 630, { name: "هل المعدل ≥ 50 ؟" }, 260, 84], ["io", 760, 980, { name: "اطبع «راسب»" }, 170],
      ["decision", 250, 760, { name: "هل المعدل ≥ 90 ؟" }, 260, 84], ["io", 570, 779, { name: "اطبع «ممتاز»" }, 170],
      ["io", 295, 890, { name: "اطبع «ناجح»" }, 170], ["process", 300, 980, { name: "i = i + 1" }, 160]
    ], [[1, 2, "flow"], [2, 3, "flow"], [3, 4, "flow"], [4, 6, "flow", "نعم"], [4, 5, "flow", "لا"], [6, 7, "flow"], [7, 8, "flow"], [8, 9, "flow"],
      [9, 11, "flow", "نعم"], [9, 10, "flow", "لا"], [11, 12, "flow", "نعم"], [11, 13, "flow", "لا"], [12, 14, "flow"], [13, 14, "flow"], [10, 14, "flow"],
      [14, 4, "flow"]]);
    return { ...d, edges: d.edges.map(e => ({ ...e, route: "ortho" as const })) };
  }),
  // one floor of the school: three classrooms and the computer lab along the top, the corridor, then the teachers' room, the principal's
  // office, the entrance hall with the reception, the toilets and the stairs; the building first and its rooms next (drawn under the furniture)
  T("floorPlan", "school", () => {
    const rooms: [string, number, number, number, number, "top" | "bottom" | "left" | "right", number][] = [
      // name, x, y, w, h, the wall its door is in (the door opens into the room), the door's place along that wall
      ["الصف السابع", 60, 90, 280, 260, "bottom", 210], ["الصف الثامن", 340, 90, 280, 260, "bottom", 210],
      ["الصف التاسع", 620, 90, 280, 260, "bottom", 210], ["مختبر الحاسوب", 900, 90, 320, 260, "bottom", 20],
      ["غرفة المعلّمين", 60, 490, 300, 240, "top", 220], ["مكتب المدير", 360, 490, 260, 240, "right", 20],
      ["دورات المياه", 840, 490, 180, 240, "left", 20]
    ];
    const door = ([, x, y, w, h, side, at]: (typeof rooms)[number]): N => side === "bottom" ? ["door", x + at, y + h - 50, { turn: "180" }]
      : side === "top" ? ["door", x + at, y] : side === "right" ? ["door", x + w - 50, y + at, { turn: "90" }] : ["door", x, y + at, { turn: "270" }];
    // a classroom: the teacher's desk at the front, two tables of students behind it
    const classroom = (x: number): N[] => [["desk", x + 85, 130], ["meeting", x + 30, 222, {}, 110, 70], ["meeting", x + 150, 222, {}, 110, 70]];
    return build("floorPlan", [
      ["building", 60, 90, {}, 1160, 640],
      ...rooms.map(([name, x, y, w, h]): N => ["room", x, y, { name }, w, h]),
      ...rooms.map(door),
      ...classroom(60), ...classroom(340), ...classroom(620),
      ["desk", 920, 130, {}, 90, 70], ["desk", 1015, 130, {}, 90, 70], ["desk", 1110, 130, {}, 90, 70],
      ["desk", 920, 220, {}, 90, 70], ["desk", 1015, 220, {}, 90, 70], ["desk", 1110, 220, {}, 90, 70],
      ["meeting", 100, 570, {}, 190, 90], ["cabinet", 305, 620],
      ["desk", 385, 545], ["sofa", 385, 660], ["cabinet", 560, 630], ["plant", 515, 676],
      // 37–40: the main entrance between two plants, the reception opposite it
      ["entrance", 665, 680], ["plant", 625, 670], ["plant", 802, 670], ["reception", 660, 520],
      ["sink", 900, 540], ["sink", 960, 540], ["wall", 920, 620, { turn: "90" }, 8, 110], ["toilet", 855, 665], ["toilet", 960, 665],
      ["stairs", 1110, 570], ["plant", 1040, 680], ["waiting", 120, 400], ["plant", 75, 375],
      ["windowH", 100, 89], ["windowH", 380, 89], ["windowH", 660, 89], ["windowH", 960, 89], ["windowH", 1100, 89],
      ["windowV", 59, 150], ["windowV", 59, 560], ["windowV", 1211, 150], ["windowV", 1211, 560], ["windowH", 150, 721], ["windowH", 430, 721],
      ["hedge", 70, 742], ["hedge", 190, 742], ["hedge", 310, 742], ["hedge", 430, 742], ["hedge", 850, 742], ["hedge", 970, 742], ["hedge", 1090, 742],
      ["text", 500, 30, { name: "مخطط طابق في المدرسة", size: "xl" }]
      // «مسار الحركة»: from the main entrance to the reception, then to the principal's door (14)
    ], [[37, 40, "walk"], [40, 14, "walk"]]);
  }),
  // a snapshot of the class diagram: class 7 (grade 10) with two of its students, their marks in mathematics, its teacher and a report card
  T("object", "school", () => build("object", [
    ["object", 40, 300, { name: "c7 : ClassRoom", values: "classId = 7\ngrade = 10\nsection = \"A\"" }],
    ["object", 330, 160, { name: "s1 : Student", values: "studentId = 1021\nname = \"Sara\"\nbirthDate = 2011-03-14" }],
    ["object", 330, 460, { name: "s2 : Student", values: "studentId = 1022\nname = \"Omar\"\nbirthDate = 2011-09-02" }],
    ["object", 660, 168, { name: "m1 : Mark", values: "value = 92.5\nterm = 1" }],
    ["object", 660, 468, { name: "m2 : Mark", values: "value = 78\nterm = 1" }],
    ["object", 960, 310, { name: "math : Subject", values: "code = \"MATH10\"\ntitle = \"Mathematics\"\nhours = 5" }],
    ["object", 976, 40, { name: "t1 : Teacher", values: "teacherId = 31\nname = \"Wael\"" }],
    ["object", 334, 0, { name: "r1 : ReportCard", values: "year = \"2026/2027\"\nissuedOn = 2027-01-20" }]
  ], [[1, 2, "link", "يضم"], [1, 3, "link", "يضم"], [2, 4, "link", "يحصل على"], [3, 5, "link", "يحصل على"], [4, 6, "link"], [5, 6, "link"],
    [7, 6, "link", "يدرّس"], [2, 8, "link"], [8, 4, "link"]])),
  // where the school's system runs: the teachers' laptops and the students' and parents' app reach the portal on the web server, its
  // services read and write the school database, which is copied to the backup server every night
  T("deployment", "school", () => build("deployment", [
    ["node", 40, 60, { name: "حاسوب المعلّم" }, 240, 150], ["node", 40, 330, { name: "هاتف الطالب / وليّ الأمر" }, 240, 150],
    ["node", 380, 40, { name: "خادم الويب للمدرسة" }, 440, 440], ["node", 920, 60, { name: "خادم قاعدة البيانات" }, 260, 180],
    ["node", 920, 330, { name: "خادم النسخ الاحتياطي" }, 260, 170],
    ["component", 75, 130, { name: "المتصفح" }], ["component", 75, 400, { name: "SchoolApp" }],
    ["component", 410, 230, { name: "SchoolPortal" }], ["component", 640, 110, { name: "MarksService" }], ["component", 640, 360, { name: "TimetableService" }],
    ["database", 990, 130, { name: "SchoolDB" }], ["artifact", 980, 410, { name: "school-backup.bak" }]
  ], [[6, 8, "path", "HTTPS"], [7, 8, "path", "HTTPS"], [8, 9, "dependency"], [8, 10, "dependency"], [9, 11, "path", "SQL"], [10, 11, "path", "SQL"],
    [4, 5, "path", "نسخ ليلي (SFTP)"]])),
  // the school's network: the router and the firewall at the edge, the core switch under them, the computer lab (VLAN 10) and the
  // administration (VLAN 20) each behind its own switch; between two switches a crossover cable, a straight one to every other device
  T("topology", "school", () => build("topology", [
    // the two zones first (drawn under the devices); each switch's cables leave it in different directions, so its port names stay apart
    ["zone", 20, 450, { name: "VLAN 10 مختبر الحاسوب 192.168.10.0/24" }, 720, 600],
    ["zone", 910, 450, { name: "VLAN 20 الإدارة 192.168.20.0/24" }, 700, 600],
    ["cloud", 785, 10, { name: "Internet" }], ["router", 742, 170, { name: "R1", details: "S0/0/0: 203.0.113.2/30\nG0/1: 10.0.0.1/30" }],
    ["firewall", 780, 360, { name: "FW1", details: "10.0.0.2/30" }], ["switch", 790, 560, { name: "CoreSW" }],
    // 7–13: the computer lab
    ["switch", 470, 560, { name: "LabSW" }], ["pc", 80, 551, { name: "Lab-PC1", details: "192.168.10.11/24" }],
    ["pc", 443, 740, { name: "Lab-PC2", details: "192.168.10.12/24" }], ["pc", 178, 790, { name: "Lab-PC3", details: "192.168.10.13/24" }],
    ["ap", 591, 720, { name: "AP1", details: "192.168.10.2/24" }], ["laptop", 465, 920, { name: "Laptop1", details: "192.168.10.51/24" }],
    ["laptop", 605, 920, { name: "Laptop2", details: "192.168.10.52/24" }],
    // 14–20: the administration
    ["switch", 1180, 560, { name: "AdminSW" }], ["pc", 1153, 760, { name: "Admin-PC1", details: "192.168.20.11/24" }],
    ["pc", 978, 727, { name: "Admin-PC2", details: "192.168.20.12/24" }], ["printer", 1328, 727, { name: "Printer1", details: "192.168.20.50/24" }],
    ["server", 1420, 551, { name: "Server1", details: "192.168.20.100/24" }], ["ap", 946, 900, { name: "AP2", details: "192.168.20.2/24" }],
    ["laptop", 1130, 950, { name: "Laptop3", details: "192.168.20.53/24" }]
  ], [[3, 4, "serial", "", "", "S0/0/0"], [4, 5, "copper", "", "G0/1", "Eth1"], [5, 6, "copper", "", "Eth2", "G0/1"], [6, 7, "cross", "", "G0/2", "G0/1"],
    [7, 8, "copper", "", "Fa0/1", ""], [7, 9, "copper", "", "Fa0/2", ""], [7, 10, "copper", "", "Fa0/3", ""], [7, 11, "copper", "", "Fa0/4", ""],
    [11, 12, "wireless"], [11, 13, "wireless"],
    [6, 14, "cross", "", "G0/3", "G0/1"], [14, 15, "copper", "", "Fa0/1", ""], [14, 16, "copper", "", "Fa0/2", ""], [14, 17, "copper", "", "Fa0/3", ""],
    [14, 18, "copper", "", "G0/2", ""], [6, 19, "copper", "", "Fa0/1", ""], [19, 20, "wireless"]])),
];
