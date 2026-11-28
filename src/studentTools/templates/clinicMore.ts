// DG15 «نماذج جاهزة» (docs/enterprise-diagram-editor-design.md §28) — the clinic: sequence, activity, state, organisation chart.

import { build } from "../diagramExamples";
import { layoutNode } from "../diagramLayout";
import { treeLayout } from "../orgChart";
import { T, type DiagramTemplate } from "./kit";

export const CLINIC_MORE: readonly DiagramTemplate[] = [
  // booking an appointment: the free times first, then the booking itself inside «alt [الموعد متاح]»
  T("sequence", "clinic", () => build("sequence", [
    ["actorLifeline", 60, 0, { name: "المريض" }], ["lifeline", 260, 0, { name: ":صفحة الحجز" }, 130], ["lifeline", 500, 0, { name: ":خدمة المواعيد" }, 140],
    ["lifeline", 750, 0, { name: ":قاعدة البيانات" }, 140], ["fragment", 230, 440, { name: "alt", guard: "[الموعد متاح]" }, 690, 240]
  ], [[1, 2, "sync", "openBooking(doctor, date)"], [2, 3, "sync", "freeTimes(doctor, date)"], [3, 4, "sync", "SELECT المواعيد"],
    [4, 3, "return", "الأوقات المحجوزة"], [3, 2, "return", "الأوقات المتاحة"], [2, 1, "return", "قائمة الأوقات"],
    [1, 2, "sync", "book(time)"], [2, 3, "sync", "book(patient, time)"], [3, 4, "sync", "INSERT الموعد"],
    [4, 3, "return", "رقم الموعد"], [3, 2, "return", "true"], [2, 1, "return", "تأكيد الحجز"]])),

  // a patient's visit, in three lanes: the patient, the reception, the doctor
  T("activity", "clinic", () => build("activity", [
    ["lane", 40, 20, { name: "المريض" }, 300, 940], ["lane", 340, 20, { name: "موظف الاستقبال" }, 300, 940], ["lane", 640, 20, { name: "الطبيب" }, 300, 940],
    ["start", 175, 80], ["action", 110, 160, { name: "حجز موعد" }, 160], ["action", 410, 260, { name: "تسجيل الوصول" }, 160],
    ["action", 110, 360, { name: "الانتظار" }, 160], ["action", 710, 460, { name: "الفحص" }, 160],
    ["decision", 675, 560, { name: "هل يحتاج دواء؟" }, 230, 80], ["action", 710, 700, { name: "كتابة الوصفة" }, 160],
    ["action", 410, 800, { name: "الدفع" }, 160], ["end", 474, 900]
  ], [[4, 5, "flow"], [5, 6, "flow"], [6, 7, "flow"], [7, 8, "flow"], [8, 9, "flow"], [9, 10, "flow", "[نعم]"], [9, 11, "flow", "[لا]"],
    [10, 11, "flow"], [11, 12, "flow"]])),

  // the life of an appointment: booked, confirmed, then attended and completed — or cancelled, or missed
  T("state", "clinic", () => build("state", [
    ["initial", 40, 148], ["state", 120, 140, { name: "محجوز" }, 140], ["state", 400, 140, { name: "مؤكَّد" }, 140],
    ["state", 680, 140, { name: "حضر المريض" }, 140], ["state", 960, 140, { name: "مكتمل" }, 140],
    ["state", 260, 330, { name: "ملغى" }, 140], ["state", 680, 330, { name: "لم يحضر" }, 140], ["final", 1014, 480]
  ], [[1, 2, "transition", ""], [2, 3, "transition", "تأكيد الموعد"], [2, 6, "transition", "إلغاء"], [3, 6, "transition", "إلغاء [قبل الموعد بيوم]"],
    [3, 4, "transition", "تسجيل الوصول"], [3, 7, "transition", "انتهاء الوقت [لم يصل]"], [4, 5, "transition", "انتهاء الفحص / كتابة الوصفة"],
    [5, 8, "transition", ""], [6, 8, "transition", ""], [7, 8, "transition", ""]])),

  // the clinic's staff: the director, the heads of the doctors, the nurses and the reception, and their teams; arranged by «رتّب الشجرة»
  T("orgChart", "clinic", () => {
    const d = build("orgChart", [
      ["person", 500, 40, { icon: "manager", name: "د. سامر يوسف", details: "مدير العيادة" }],
      // in Arabic order: the first of each team on the right
      ["person", 800, 200, { icon: "manager", name: "د. عمر حداد", details: "رئيس الأطباء" }],
      ["person", 500, 200, { icon: "managerF", name: "سلمى عيسى", details: "رئيسة التمريض" }],
      ["person", 200, 200, { icon: "support", name: "رامي نصّار", details: "مسؤول الاستقبال" }],
      ["person", 900, 360, { icon: "employeeF", name: "د. ريم خوري", details: "طبيبة أطفال" }],
      ["person", 750, 360, { icon: "employee", name: "د. باسل عوض", details: "طبيب باطنية" }],
      ["person", 600, 360, { icon: "employeeF", name: "نور حمدان", details: "ممرّضة" }],
      ["person", 450, 360, { icon: "employee", name: "فادي سليم", details: "ممرّض" }],
      ["person", 300, 360, { icon: "support", name: "كريم زيد", details: "موظف استقبال" }],
      ["person", 150, 360, { icon: "accountant", name: "أمل جابر", details: "محاسبة" }],
      // the director's secretary, beside him
      ["person", 200, 40, { icon: "employeeF", name: "سناء مراد", details: "سكرتيرة مدير العيادة" }],
    ], [[1, 2, "reports"], [1, 3, "reports"], [1, 4, "reports"], [2, 5, "reports"], [2, 6, "reports"], [3, 7, "reports"], [3, 8, "reports"],
      [4, 9, "reports"], [4, 10, "reports"], [1, 11, "assists"]]);
    const ortho = { ...d, edges: d.edges.map(e => ({ ...e, route: "ortho" as const })) };
    const sizes = new Map(ortho.nodes.map(n => { const b = layoutNode(ortho, n)!; return [n.id, { w: b.w, h: b.h }]; }));
    return treeLayout(ortho, sizes).doc;
  }),
];
