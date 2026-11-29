// DG15 «نماذج جاهزة» (docs/enterprise-diagram-editor-design.md §28) — a hotel: all nine kinds (DG16: and the flowchart and the floor plan; DG17: the object, deployment and topology diagrams).

import { build, type N } from "../diagramExamples";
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
  // DG16 — the guest's bill at check-out: the night's price by the room's type, a discount for a long stay, the tax; one main column,
  // each «نعم» to the side and back into the column; drawn with right angles, as flowcharts are
  T("flowchart", "hotel", () => {
    const d = build("flowchart", [
      ["start", 350, 30], ["io", 270, 110, { name: "أدخل nights, type" }, 260], ["decision", 278, 200, { name: "هل الغرفة جناح؟" }, 245, 80],
      ["process", 600, 217, { name: "price = 120" }, 160], ["decision", 264, 330, { name: "هل الغرفة مزدوجة؟" }, 273, 80],
      ["process", 60, 347, { name: "price = 80" }, 160], ["process", 320, 460, { name: "price = 50" }, 160],
      ["process", 290, 550, { name: "total = nights × price" }, 220], ["decision", 242, 640, { name: "هل الإقامة أكثر من 7 ليالٍ؟" }, 316, 90],
      ["process", 620, 662, { name: "total = total × 0.9" }, 188], ["process", 290, 780, { name: "total = total × 1.16" }, 220],
      ["io", 290, 870, { name: "اطبع الفاتورة total" }, 220], ["end", 350, 960]
    ], [[1, 2, "flow"], [2, 3, "flow"], [3, 4, "flow", "نعم"], [3, 5, "flow", "لا"], [5, 6, "flow", "نعم"], [5, 7, "flow", "لا"],
      [4, 8, "flow"], [6, 8, "flow"], [7, 8, "flow"], [8, 9, "flow"], [9, 10, "flow", "نعم"], [9, 11, "flow", "لا"], [10, 11, "flow"],
      [11, 12, "flow"], [12, 13, "flow"]]);
    return { ...d, edges: d.edges.map(e => ({ ...e, route: "ortho" as const })) };
  }),
  // DG16 — the hotel's ground floor: three guest rooms (each with its bathroom) and the manager's office along the top, the restaurant
  // at the bottom left, the lobby with the reception opposite the main entrance, the lift and the stairs; the building first, then
  // its rooms (drawn under the furniture), then everything else
  T("floorPlan", "hotel", () => {
    const rooms: [string, number, number, number, number, string][] = [
      // name, x, y, w, h, the wall its door is in (the door opens into the room)
      ["غرفة 101", 60, 90, 270, 230, "bottom"], ["غرفة 102", 330, 90, 270, 230, "bottom"], ["غرفة 103", 600, 90, 270, 230, "bottom"],
      ["مكتب المدير", 870, 90, 290, 230, "bottom"], ["المطعم", 60, 520, 400, 270, "top"]
    ];
    // the restaurant's door at the right of its top wall, clear of its name
    const door = ([, x, y, w, h, side]: (typeof rooms)[number]): N => side === "top" ? ["door", x + w - 90, y, { turn: "0" }]
      : ["door", x + w / 2 - 25, y + h - 50, { turn: "180" }];
    // a guest room: its bed, a small table, and its bathroom in the bottom left corner — two interior walls, a door into it in its
    // right wall, a sink and a toilet
    const guest = (x: number): N[] => [
      ["bed", x + 145, 130, { name: "سرير" }, 110, 80], ["coffee", x + 40, 140, {}, 60, 34],
      ["wall", x + 4, 206, {}, 93, 8], ["wall", x + 80, 214, { turn: "90" }, 8, 48],
      ["door", x + 47, 264, { turn: "90" }], ["sink", x + 6, 218], ["toilet", x + 8, 262]
    ];
    const nodes: N[] = [
      ["building", 60, 90, {}, 1100, 700],
      ...rooms.map(([name, x, y, w, h]): N => ["room", x, y, { name }, w, h]),
      ...rooms.map(door),
      ["entrance", 625, 740], ["plant", 575, 735], ["plant", 765, 735], ["reception", 620, 400],
      ...guest(60), ...guest(330), ...guest(600),
      ["desk", 960, 130], ["cabinet", 1100, 110], ["plant", 890, 110],
      ["meeting", 90, 590, {}, 100, 70], ["meeting", 215, 590, {}, 100, 70], ["meeting", 340, 590, {}, 100, 70],
      ["meeting", 90, 690, {}, 100, 70], ["meeting", 215, 690, {}, 100, 70], ["meeting", 340, 690, {}, 100, 70],
      ["waiting", 490, 540, {}, 110, 44], ["coffee", 515, 592, {}, 60, 34], ["waiting", 490, 634, {}, 110, 44],
      ["sofa", 820, 600], ["coffee", 840, 660], ["sofa", 820, 710, { turn: "180" }],
      ["elevator", 1070, 530], ["stairs", 1060, 650], ["plant", 480, 340], ["plant", 1110, 340],
      ["windowH", 90, 89], ["windowH", 360, 89], ["windowH", 630, 89], ["windowH", 980, 89], ["windowH", 120, 781], ["windowH", 280, 781],
      ["windowV", 59, 110], ["windowV", 59, 600], ["windowV", 1151, 150], ["windowV", 1151, 420],
      ["hedge", 80, 802], ["hedge", 210, 802], ["hedge", 340, 802], ["hedge", 820, 802], ["hedge", 950, 802],
      ["text", 840, 370, { name: "بهو الفندق", size: "l" }], ["text", 420, 30, { name: "المخطط الأرضي للفندق", size: "xl" }]
    ];
    const at = (type: string) => nodes.findIndex(n => n[0] === type) + 1;
    return build("floorPlan", nodes, [[at("entrance"), at("reception"), "walk"], [at("reception"), at("elevator"), "walk"]]);
  }),
  // DG17 — one guest's two bookings at a moment in time: the first room paid for, the second's invoice still open; the bookings in the
  // middle column, the guest on their left, their rooms on their right, each invoice under its booking
  T("object", "hotel", () => build("object", [
    ["object", 60, 240, { name: "g1 : Guest", values: "guestId = 7\nname = \"Sara\"\nphone = \"0791234567\"" }],
    ["object", 420, 40, { name: "b1 : Booking", values: "bookingId = 1001\ncheckIn = 2026-12-01\ncheckOut = 2026-12-04" }],
    ["object", 800, 40, { name: "r101 : Room", values: "number = 101\ntype = Double\npricePerNight = 80.0" }],
    ["object", 420, 240, { name: "inv1 : Invoice", values: "invoiceId = 501\ntotal = 278.4\npaid = true" }],
    ["object", 800, 240, { name: "pay1 : Payment", values: "amount = 278.4\ndate = 2026-12-04\nmethod = \"Card\"" }],
    ["object", 420, 440, { name: "b2 : Booking", values: "bookingId = 1002\ncheckIn = 2026-12-01\ncheckOut = 2026-12-02" }],
    ["object", 800, 440, { name: "r102 : Room", values: "number = 102\ntype = Single\npricePerNight = 50.0" }],
    ["object", 420, 640, { name: "inv2 : Invoice", values: "invoiceId = 502\ntotal = 58.0\npaid = false" }]
  ], [[1, 2, "link", "يحجز"], [1, 6, "link", "يحجز"], [2, 3, "link"], [2, 4, "link"], [4, 5, "link"], [6, 7, "link"], [6, 8, "link"]])),
  // DG17 — where the booking system runs: the guests' devices and the reception's PC on the left, the web server in the middle, the
  // payment gateway and the database on the right, the key-card controller beside the reception
  T("deployment", "hotel", () => build("deployment", [
    ["node", 40, 40, { name: "حاسوب النزيل" }, 240, 150], ["node", 40, 240, { name: "هاتف النزيل" }, 240, 150],
    ["node", 40, 440, { name: "حاسوب الاستقبال" }, 240, 150], ["node", 380, 40, { name: "خادم الويب" }, 300, 440],
    ["node", 800, 60, { name: "بوابة الدفع" }, 260, 150], ["node", 800, 300, { name: "خادم قاعدة البيانات" }, 260, 180],
    ["node", 380, 540, { name: "وحدة التحكم بالأقفال" }, 300, 150],
    ["component", 75, 110, { name: "المتصفح" }], ["component", 75, 310, { name: "تطبيق الفندق" }], ["component", 75, 510, { name: "برنامج الاستقبال" }],
    ["component", 430, 110, { name: "HotelWebSite" }, 200], ["component", 430, 380, { name: "BookingService" }, 200],
    ["component", 850, 130, { name: "PaymentAPI" }, 160], ["database", 880, 370, { name: "HotelDB" }],
    ["component", 430, 610, { name: "KeyCardController" }, 200]
  ], [[8, 11, "path", "HTTPS"], [9, 12, "path", "HTTPS"], [10, 12, "path", "HTTPS"], [11, 12, "dependency"], [12, 13, "path", "HTTPS"],
    [12, 14, "path", "SQL"], [10, 15, "path", "TCP"]])),
  // DG17 — the hotel's network: the Internet, the router, the firewall and a layer-3 core switch in one column; on each side of the
  // core switch a zone with its own switch: the staff LAN (VLAN 10) with the reception, the back office, the printer and the server
  // round its switch, and the guests' Wi-Fi (VLAN 20) with three access points and the guests' laptops and phones
  T("topology", "hotel", () => build("topology", [
    ["zone", 30, 560, { name: "شبكة الموظفين VLAN 10: 192.168.10.0/24" }, 670, 480],
    ["zone", 900, 540, { name: "Wi-Fi النزلاء VLAN 20: 192.168.20.0/24" }, 720, 600],
    ["cloud", 765, 75, { name: "Internet" }], ["router", 725, 279, { name: "R1", details: "S0/0/0: 203.0.113.2/30\nG0/0: 10.0.0.1/30" }],
    ["firewall", 730, 499, { name: "FW1", details: "outside: 10.0.0.2/30\ninside: 10.0.1.1/30" }],
    ["switch", 760, 717, { name: "CoreSW", details: "10.0.1.2/30" }],
    ["switch", 430, 726, { name: "SW-Staff" }],
    ["pc", 228, 607, { name: "RecPC1", details: "192.168.10.11" }], ["pc", 198, 717, { name: "RecPC2", details: "192.168.10.12" }],
    ["pc", 263, 872, { name: "OfficePC", details: "192.168.10.20" }], ["printer", 475, 929, { name: "Printer1", details: "192.168.10.30" }],
    ["server", 588, 817, { name: "Server1", details: "192.168.10.100" }],
    ["switch", 1024, 726, { name: "SW-Guest" }],
    ["ap", 982, 877, { name: "AP1", details: "192.168.20.2" }], ["ap", 1242, 877, { name: "AP2", details: "192.168.20.3" }],
    ["ap", 1422, 680, { name: "AP3", details: "192.168.20.4" }],
    ["laptop", 910, 1027, { name: "Laptop1", details: "192.168.20.101" }], ["phone", 1040, 1027, { name: "Phone1", details: "192.168.20.102" }],
    ["laptop", 1170, 1027, { name: "Laptop2", details: "192.168.20.103" }], ["phone", 1300, 1027, { name: "Phone2", details: "192.168.20.104" }],
    ["laptop", 1380, 877, { name: "Laptop3", details: "192.168.20.105" }], ["phone", 1500, 877, { name: "Phone3", details: "192.168.20.106" }]
  ], [[3, 4, "serial", "", "", "S0/0/0"], [4, 5, "copper", "", "G0/0", "G1/1"], [5, 6, "copper", "", "G1/2", "G0/1"],
    [6, 7, "cross", "", "G0/2", "G0/1"], [6, 13, "fiber", "", "G0/3", "G0/1"],
    [7, 8, "copper", "", "Fa0/1", ""], [7, 9, "copper", "", "Fa0/2", ""], [7, 10, "copper", "", "Fa0/3", ""], [7, 11, "copper", "", "Fa0/4", ""],
    [7, 12, "copper", "", "Fa0/5", ""],
    [13, 14, "copper", "", "Fa0/1", ""], [13, 15, "copper", "", "Fa0/2", ""], [13, 16, "copper", "", "Fa0/3", ""],
    [14, 17, "wireless"], [14, 18, "wireless"], [15, 19, "wireless"], [15, 20, "wireless"], [16, 21, "wireless"], [16, 22, "wireless"]])),
];
