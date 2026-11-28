// DG15 «نماذج جاهزة» (docs/enterprise-diagram-editor-design.md §28) — the clinic: sequence, activity, state, organisation chart;
// DG16: the flowchart and the floor plan; DG17: the object, deployment and topology diagrams.

import { build, type N } from "../diagramExamples";
import { layoutNode } from "../diagramLayout";
import { treeLayout } from "../orgChart";
import { T, type DiagramTemplate } from "./kit";

export const CLINIC_MORE: readonly DiagramTemplate[] = [
  // booking an appointment: the free times first, then the booking itself inside «alt [الموعد متاح]»
  T("sequence", "clinic", () => build("sequence", [
    ["actorLifeline", 60, 0, { name: "المريض" }], ["lifeline", 260, 0, { name: ":صفحة الحجز" }, 130], ["lifeline", 500, 0, { name: ":خدمة المواعيد" }, 140],
    ["lifeline", 750, 0, { name: ":قاعدة البيانات" }, 140], ["fragment", 230, 420, { name: "alt", guard: "[الموعد متاح]" }, 690, 260]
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

  // DG16 — booking an appointment: an unregistered patient is registered first; with no free time the patient picks another day
  // (the loop back to the input). One main column; the «لا» branches to the sides
  T("flowchart", "clinic", () => {
    const d = build("flowchart", [
      // the main column, centred at x = 520; the loop back runs down the left margin
      ["start", 470, 30], ["io", 370, 110, { name: "أدخل رقم المريض والتاريخ" }, 300], ["decision", 370, 200, { name: "هل المريض مسجَّل؟" }, 300, 90],
      ["process", 760, 300, { name: "تسجيل المريض" }, 170], ["process", 390, 385, { name: "ابحث عن المواعيد المتاحة" }, 260],
      ["decision", 370, 490, { name: "هل يوجد موعد متاح؟" }, 300, 90], ["io", 60, 510, { name: "اطبع «لا مواعيد، اختر يومًا آخر»" }, 260],
      ["process", 420, 630, { name: "حجز الموعد" }, 200], ["io", 370, 720, { name: "اطبع تأكيد الموعد ورقمه" }, 300], ["end", 470, 810]
    ], [[1, 2, "flow"], [2, 3, "flow"], [3, 5, "flow", "نعم"], [3, 4, "flow", "لا"], [4, 5, "flow"], [5, 6, "flow"], [6, 8, "flow", "نعم"],
      [6, 7, "flow", "لا"], [7, 2, "flow"], [8, 9, "flow"], [9, 10, "flow"]]);
    return { ...d, edges: d.edges.map(e => ({ ...e, route: "ortho" as const })) };
  }),

  // DG16 — the clinic's floor: the doctors, the nurses, the pharmacy and the toilets along the top, the waiting hall under them,
  // the reception at the main entrance; the building first, then its rooms (drawn under the furniture)
  T("floorPlan", "clinic", () => {
    const rooms: [string, number, number, number, number][] = [
      // name, x, y, w, h
      ["غرفة الطبيب (1)", 60, 90, 240, 220], ["غرفة الطبيب (2)", 300, 90, 240, 220], ["غرفة التمريض", 540, 90, 220, 220],
      ["الصيدلية", 760, 90, 220, 220], ["دورات المياه", 980, 90, 280, 220], ["صالة الانتظار", 60, 310, 980, 380], ["الاستقبال", 1040, 310, 220, 380]
    ];
    // a doctor's room: the examination bed along the left, the desk (with its chairs) on the right; both clear of the room's name
    const doctor = (x: number): N[] => [["sofa", x + 26, 130, { name: "سرير الفحص", turn: "90" }, 46, 100], ["desk", x + 128, 135]];
    return build("floorPlan", [
      ["building", 60, 90, {}, 1200, 600],
      ...rooms.map(([name, x, y, w, h]): N => ["room", x, y, { name }, w, h]),
      // the top rooms' doors in their bottom walls (the wall each shares with the hall), opening into the room; the toilets' near the
      // hall's end; the hall's in the wall it shares with the reception
      ...rooms.slice(0, 4).map(([, x, , w]): N => ["door", x + w / 2 - 25, 260, { turn: "180" }]), ["door", 990, 260, { turn: "180" }],
      ["door", 990, 600, { turn: "90" }],
      ["entrance", 1100, 640], ["plant", 1040, 700], ["plant", 1240, 700],
      ["reception", 1080, 420, { name: "مكتب الاستقبال" }], ["plant", 1210, 320],
      ...doctor(60), ...doctor(300),
      ["sofa", 566, 130, { name: "سرير الفحص", turn: "90" }, 46, 100], ["desk", 668, 135, {}, 90, 80],
      // the pharmacy: a shelf unit along the left wall, the counter, a cabinet by the door
      ["shelves", 775, 130, { turn: "90" }, 60, 120], ["desk", 845, 135, {}, 90, 70], ["cabinet", 890, 210, { turn: "90" }, 80, 44],
      // the toilets: two cubicles with a partition between them, two sinks by the door
      ["toilet", 1100, 150], ["wall", 1156, 140, { turn: "90" }, 8, 90], ["toilet", 1200, 150], ["sink", 1100, 260], ["sink", 1180, 260],
      ["waiting", 120, 380], ["waiting", 260, 380], ["coffee", 205, 460], ["waiting", 120, 530], ["waiting", 260, 530],
      ["waiting", 560, 380], ["waiting", 700, 380], ["coffee", 645, 460], ["waiting", 560, 530], ["waiting", 700, 530],
      ["plant", 80, 330], ["plant", 80, 630], ["plant", 980, 330], ["plant", 460, 630],
      ["windowH", 140, 89], ["windowH", 380, 89], ["windowH", 610, 89], ["windowH", 830, 89],
      ["windowV", 59, 160], ["windowV", 59, 420], ["windowV", 1251, 420],
      ["windowH", 200, 681], ["windowH", 620, 681],
      ["hedge", 70, 702], ["hedge", 190, 702], ["hedge", 310, 702], ["hedge", 430, 702], ["hedge", 550, 702], ["hedge", 670, 702],
      ["hedge", 790, 702], ["hedge", 910, 702],
      ["text", 520, 30, { name: "مخطط عيادة طبية", size: "xl" }]
    // the patient's way: from the main entrance to the reception, then through the door into the waiting hall
    ], [[15, 18, "walk"], [18, 14, "walk"]]);
  }),

  // DG17 — one patient's two appointments with the same doctor, the first with its prescription (the class diagram's links:
  // Patient 1 — * Appointment, Doctor 1 — * Appointment, Appointment ◆ 0..1 Prescription)
  T("object", "clinic", () => build("object", [
    ["object", 400, 40, { name: "rx1 : Prescription", values: "medicine = \"Amoxicillin\"\ndose = \"500mg × 3\"" }],
    ["object", 400, 240, { name: "a1 : Appointment", values: "time = 2026-12-01 09:30\nnotes = \"التهاب في الحلق\"" }],
    ["object", 400, 440, { name: "a2 : Appointment", values: "time = 2026-12-08 10:00\nnotes = \"مراجعة\"" }],
    ["object", 40, 330, { name: "p1 : Patient", values: "id = 101\nname = \"ليلى صالح\"\nphone = \"0791234567\"\nbloodType = \"A+\"" }],
    ["object", 780, 330, { name: "d1 : Doctor", values: "id = 7\nname = \"د. عمر حداد\"\nspecialty = \"باطنية\"" }]
  ], [[4, 2, "link", "يحجز"], [4, 3, "link", "يحجز"], [5, 2, "link"], [5, 3, "link"], [2, 1, "link"]])),

  // DG17 — where each part runs: the reception's PC, the doctor's tablet and the patients' phones reach the application server
  // over HTTPS; the server's services reach the medical records over SQL; the reminder component sends the patient an SMS
  T("deployment", "clinic", () => build("deployment", [
    ["node", 40, 40, { name: "حاسوب الاستقبال" }, 240, 150], ["node", 40, 240, { name: "جهاز الطبيب اللوحي" }, 240, 150],
    ["node", 40, 440, { name: "هاتف المريض" }, 240, 150],
    ["node", 380, 40, { name: "خادم التطبيقات" }, 300, 550], ["node", 790, 210, { name: "خادم قاعدة البيانات" }, 250, 200],
    ["component", 75, 110, { name: "المتصفح" }, 170], ["component", 75, 310, { name: "تطبيق الطبيب" }, 170], ["component", 75, 510, { name: "تطبيق المريض" }, 170],
    ["component", 405, 110, { name: "نظام العيادة" }, 250], ["component", 405, 310, { name: "خدمة المواعيد" }, 250],
    ["component", 405, 510, { name: "التذكير بالرسائل (SMS)" }, 250],
    ["database", 865, 280, { name: "MedicalRecords" }]
  ], [[6, 9, "path", "HTTPS"], [7, 9, "path", "HTTPS"], [8, 10, "path", "HTTPS"], [9, 10, "dependency"], [11, 10, "dependency"],
    [9, 12, "path", "SQL"], [10, 12, "path", "SQL"], [11, 8, "path", "SMS"]])),

  // DG17 — the clinic's network: one subnet, 192.168.10.0/24, its gateway the router (192.168.10.1); the firewall between them in
  // transparent mode; straight-through cables from the switch to every device, each on its own port; the tablet over Wi-Fi
  T("topology", "clinic", () => build("topology", [
    ["zone", 60, 450, { name: "LAN 192.168.10.0/24" }, 1110, 400],
    ["cloud", 550, 10, { name: "Internet" }], ["router", 550, 150, { name: "R1", details: "G0/0: 192.168.10.1" }],
    ["firewall", 550, 330, { name: "FW1", details: "Transparent" }], ["switch", 550, 500, { name: "SW1" }],
    ["pc", 200, 500, { name: "Reception-PC", details: "192.168.10.11" }], ["pc", 265, 630, { name: "Doctor-PC1", details: "192.168.10.12" }],
    ["pc", 430, 710, { name: "Doctor-PC2", details: "192.168.10.13" }], ["printer", 640, 710, { name: "Printer1", details: "192.168.10.50" }],
    ["server", 800, 630, { name: "Clinic-Server", details: "192.168.10.100" }], ["ap", 880, 500, { name: "AP1", details: "192.168.10.5" }],
    ["phone", 1040, 500, { name: "Tablet1", details: "192.168.10.30" }],
    ["note", 80, 770, { name: "القناع: 255.255.255.0\nالبوابة: 192.168.10.1 (R1)" }, 220]
  ], [[2, 3, "serial", "", "", "S0/0/0"], [3, 4, "copper", "", "G0/0", "Gi1/1"], [4, 5, "copper", "", "Gi1/2", "G0/1"],
    [5, 6, "copper", "", "Fa0/1", ""], [5, 7, "copper", "", "Fa0/2", ""], [5, 8, "copper", "", "Fa0/3", ""], [5, 9, "copper", "", "Fa0/4", ""],
    [5, 10, "copper", "", "G0/2", ""], [5, 11, "copper", "", "Fa0/5", ""], [11, 12, "wireless"]])),
];
