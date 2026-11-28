// DG15 «نماذج جاهزة» (docs/enterprise-diagram-editor-design.md §28) — a hotel: all nine kinds.

import { build } from "../diagramExamples";
import { layoutNode } from "../diagramLayout";
import { treeLayout } from "../orgChart";
import { T, type DiagramTemplate } from "./kit";

export const HOTEL: readonly DiagramTemplate[] = [
  // the guest's use cases on the left, the reception's and the payment's on the right: no line crosses a use case
  T("useCase", "hotel", () => build("useCase", [
    ["system", 240, 40, { name: "نظام الفندق" }, 540, 460],
    ["actor", 80, 170, { name: "النزيل" }], ["actor", 870, 90, { name: "موظف الاستقبال" }], ["actor", 880, 330, { name: "بوابة الدفع" }],
    ["usecase", 290, 90, { name: "البحث عن غرفة" }, 180], ["usecase", 290, 200, { name: "حجز غرفة" }, 180],
    ["usecase", 290, 310, { name: "إلغاء الحجز" }, 180], ["usecase", 520, 90, { name: "تسجيل الدخول للفندق" }, 190],
    ["usecase", 520, 200, { name: "تسجيل المغادرة" }, 190], ["usecase", 520, 310, { name: "الدفع" }, 190],
    ["usecase", 290, 420, { name: "عرض الفاتورة" }, 180]
  ], [[2, 5, "assoc"], [2, 6, "assoc"], [2, 7, "assoc"], [2, 11, "assoc"], [3, 8, "assoc"], [3, 9, "assoc"], [6, 10, "include"], [9, 10, "include"],
    [4, 10, "assoc"]])),
  T("class", "hotel", () => build("class", [
    ["class", 60, 60, { name: "Guest", attrs: "- guestId : int\n- name : string\n- phone : string", ops: "+ Book(r : Room) : Booking" }],
    ["class", 440, 60, { name: "Booking", attrs: "- bookingId : int\n- checkIn : DateTime\n- checkOut : DateTime", ops: "+ Nights() : int\n+ Cancel() : void" }],
    ["class", 820, 60, { name: "Room", attrs: "- number : int\n- type : RoomType\n- pricePerNight : decimal", ops: "+ IsFree(d : DateTime) : bool" }],
    ["class", 440, 380, { name: "Invoice", attrs: "- invoiceId : int\n- total : decimal\n- paid : bool", ops: "+ AddPayment(p : Payment) : void" }],
    ["class", 60, 380, { name: "Payment", attrs: "- amount : decimal\n- date : DateTime\n- method : string", ops: "" }],
    ["enum", 860, 380, { name: "RoomType", values: "Single\nDouble\nSuite" }]
  ], [[1, 2, "assoc", "يحجز", "1", "*"], [2, 3, "assoc", "", "*", "1"], [2, 4, "composition", "", "1", "1"], [4, 5, "assoc", "", "1", "*"],
    [3, 6, "dependency"]])),
  T("erd", "hotel", () => build("erd", [
    ["entity", 100, 220, { name: "النزيل" }], ["relationship", 340, 210, { name: "يحجز" }], ["entity", 600, 220, { name: "الغرفة" }],
    ["keyAttribute", 20, 90, { name: "رقم النزيل" }], ["attribute", 170, 90, { name: "الاسم" }], ["multiAttribute", 60, 350, { name: "الهاتف" }],
    ["keyAttribute", 540, 90, { name: "رقم الغرفة" }], ["attribute", 690, 90, { name: "النوع" }], ["attribute", 660, 350, { name: "سعر الليلة" }],
    ["attribute", 200, 350, { name: "تاريخ الوصول" }, 150], ["attribute", 400, 350, { name: "تاريخ المغادرة" }, 150]
  ], [[1, 2, "line", "", "M", ""], [2, 3, "line", "", "", "N"], [4, 1, "line"], [5, 1, "line"], [6, 1, "line"], [7, 3, "line"], [8, 3, "line"],
    [9, 3, "line"], [10, 2, "line"], [11, 2, "line"]])),
  T("dsd", "hotel", () => build("dsd", [
    ["table", 60, 80, { name: "Guests", fields: "PK GuestID : INT\nName : VARCHAR(50)\nPhone : VARCHAR(15)\nNationality : VARCHAR(30)" }],
    ["table", 400, 80, { name: "Bookings", fields: "PK BookingID : INT\nFK GuestID : INT\nFK RoomID : INT\nCheckIn : DATE\nCheckOut : DATE\nStatus : VARCHAR(15)" }],
    ["table", 740, 80, { name: "Rooms", fields: "PK RoomID : INT\nNumber : VARCHAR(5)\nFloor : INT\nFK TypeID : INT" }],
    ["table", 740, 360, { name: "RoomTypes", fields: "PK TypeID : INT\nName : VARCHAR(30)\nPricePerNight : DECIMAL(8,2)" }],
    ["table", 400, 380, { name: "Invoices", fields: "PK InvoiceID : INT\nFK BookingID : INT\nTotal : DECIMAL(8,2)\nPaidOn : DATE" }]
  ], [[1, 2, "oneMany"], [3, 2, "oneMany"], [4, 3, "oneMany"], [2, 5, "oneMany"]])),
  T("dfd", "hotel", () => build("dfd", [
    ["external", 40, 170, { name: "النزيل" }], ["process", 300, 60, { number: "1.0", name: "حجز غرفة" }], ["process", 300, 290, { number: "2.0", name: "تسجيل المغادرة" }],
    ["store", 580, 50, { number: "D1", name: "الغرف" }], ["store", 580, 190, { number: "D2", name: "الحجوزات" }], ["external", 840, 330, { name: "بوابة الدفع" }]
  ], [[1, 2, "flow", "طلب حجز"], [4, 2, "flow", "الغرف المتاحة"], [2, 5, "flow", "حجز جديد"], [2, 1, "flow", "تأكيد الحجز"], [5, 3, "flow", "بيانات الإقامة"],
    [3, 6, "flow", "مبلغ الفاتورة"], [6, 3, "flow", "نتيجة الدفع"], [3, 1, "flow", "الفاتورة"], [3, 4, "flow", "حالة الغرفة"]])),
  // «حجز غرفة»: the free rooms first, then the booking, saved only when the payment is accepted
  T("sequence", "hotel", () => build("sequence", [
    ["actorLifeline", 60, 0, { name: "النزيل" }], ["lifeline", 230, 0, { name: ":BookingPage" }], ["lifeline", 440, 0, { name: ":BookingService" }],
    ["lifeline", 660, 0, { name: ":RoomsDB" }], ["lifeline", 860, 0, { name: ":PaymentGateway" }],
    ["fragment", 200, 560, { name: "alt", guard: "[الدفع مقبول]" }, 560, 160]
  ], [[1, 2, "sync", "searchRooms(dates)"], [2, 3, "sync", "findFree(dates)"], [3, 4, "sync", "SELECT rooms"], [4, 3, "return", "الغرف"],
    [3, 2, "return", "القائمة"], [2, 1, "return", "الغرف المتاحة"], [1, 2, "sync", "book(roomId)"], [2, 3, "sync", "createBooking(roomId)"],
    [3, 5, "sync", "pay(amount)"], [5, 3, "return", "مقبول"], [3, 4, "sync", "INSERT booking"], [3, 2, "return", "رقم الحجز"],
    [2, 1, "return", "تأكيد الحجز"]])),
  // «تسجيل دخول نزيل»: with a booking the identity is checked, without one a booking is made; both meet before the key is handed over
  T("activity", "hotel", () => build("activity", [
    ["start", 375, 30], ["action", 317, 100, { name: "استقبال النزيل" }], ["action", 317, 190, { name: "البحث عن الحجز" }],
    ["decision", 289, 290, { name: "هل يوجد حجز؟" }], ["action", 560, 400, { name: "التحقق من الهوية" }], ["action", 80, 400, { name: "إنشاء حجز جديد" }],
    ["decision", 365, 500, { name: "" }], ["action", 300, 600, { name: "تسليم مفتاح الغرفة" }], ["end", 374, 700]
  ], [[1, 2, "flow"], [2, 3, "flow"], [3, 4, "flow"], [4, 5, "flow", "[نعم]"], [4, 6, "flow", "[لا]"], [5, 7, "flow"], [6, 7, "flow"],
    [7, 8, "flow"], [8, 9, "flow"]])),
  // a room: booked, occupied, cleaned, available again; out of service for repairs
  T("state", "hotel", () => build("state", [
    ["initial", 40, 140], ["state", 140, 120, { name: "متاحة" }], ["state", 440, 120, { name: "محجوزة" }], ["state", 760, 120, { name: "مشغولة" }],
    ["state", 440, 320, { name: "قيد التنظيف" }], ["state", 140, 320, { name: "خارج الخدمة" }], ["final", 184, 500]
  ], [[1, 2, "transition", ""], [2, 3, "transition", "حجز"], [3, 2, "transition", "إلغاء الحجز"], [3, 4, "transition", "تسجيل الدخول"],
    [4, 5, "transition", "تسجيل المغادرة"], [5, 2, "transition", "انتهاء التنظيف"], [2, 6, "transition", "عطل"], [6, 2, "transition", "إصلاح"],
    [6, 7, "transition", "إزالة الغرفة"]])),
  // the general manager, three managers and their staff; arranged by «رتّب الشجرة», drawn with right angles
  T("orgChart", "hotel", () => {
    const d = build("orgChart", [
      ["person", 500, 40, { icon: "manager", name: "ماجد الحسن", details: "المدير العام" }],
      // in Arabic order: the first of each team on the right
      ["person", 800, 200, { icon: "manager", name: "رامي يوسف", details: "مدير الاستقبال" }],
      ["person", 500, 200, { icon: "managerF", name: "سلمى خالد", details: "مديرة التدبير الفندقي" }],
      ["person", 200, 200, { icon: "manager", name: "عمر سليم", details: "المدير المالي" }],
      ["person", 900, 360, { icon: "support", name: "باسل أحمد", details: "موظف استقبال" }],
      ["person", 750, 360, { icon: "employeeF", name: "نور سامي", details: "موظفة استقبال" }],
      ["person", 600, 360, { icon: "employeeF", name: "دانة علي", details: "مشرفة الغرف" }],
      ["person", 450, 360, { icon: "technician", name: "فادي حسين", details: "فنّي صيانة" }],
      ["person", 250, 360, { icon: "accountant", name: "هالة محمود", details: "محاسبة" }],
      ["person", 100, 360, { icon: "accountant", name: "زيد ناصر", details: "أمين الصندوق" }],
      // the general manager's secretary, beside him
      ["person", 300, 40, { icon: "employeeF", name: "ريم فؤاد", details: "سكرتيرة المدير العام" }],
    ], [[1, 2, "reports"], [1, 3, "reports"], [1, 4, "reports"], [2, 5, "reports"], [2, 6, "reports"], [3, 7, "reports"], [3, 8, "reports"],
      [4, 9, "reports"], [4, 10, "reports"], [1, 11, "assists"]]);
    const ortho = { ...d, edges: d.edges.map(e => ({ ...e, route: "ortho" as const })) };
    const sizes = new Map(ortho.nodes.map(n => { const b = layoutNode(ortho, n)!; return [n.id, { w: b.w, h: b.h }]; }));
    return treeLayout(ortho, sizes).doc;
  }),
];
