// DG15 «نماذج جاهزة» (docs/enterprise-diagram-editor-design.md §28) — the online store: sequence, activity, state, organisation chart;
// DG16: the flowchart of an order's total and the plan of the store's building.
// DG17: the objects of one order, where the store runs (deployment) and the store company's network (topology).

import { build, type N } from "../diagramExamples";
import { layoutNode } from "../diagramLayout";
import { treeLayout } from "../orgChart";
import { T, type DiagramTemplate } from "./kit";

export const STORE_MORE: readonly DiagramTemplate[] = [
  // checking out: the cart page asks the order service, which saves the order, asks the payment gateway and confirms the order
  T("sequence", "store", () => build("sequence", [
    ["actorLifeline", 40, 0, { name: "الزبون" }], ["lifeline", 230, 0, { name: ":صفحة السلة" }], ["lifeline", 450, 0, { name: ":خدمة الطلبات" }],
    ["lifeline", 690, 0, { name: ":بوابة الدفع" }], ["lifeline", 920, 0, { name: ":قاعدة البيانات" }],
    // round the payment's answer and what follows it (the messages at 370, 416 and 462)
    ["fragment", 210, 346, { name: "alt", guard: "[الدفع ناجح]" }, 860, 140]
  ], [[1, 2, "sync", "checkout()"], [2, 3, "sync", "createOrder(cart)"], [3, 5, "sync", "INSERT order"], [5, 3, "return", "orderId"],
    [3, 4, "sync", "pay(orderId, total)"], [4, 3, "return", "تمّ الدفع"], [3, 5, "sync", "UPDATE status = Paid"], [3, 2, "return", "تأكيد الطلب"],
    [2, 1, "return", "رقم الطلب"]])),

  // processing an order, in three lanes (the customer on the right, as Arabic reads): the store checks the stock, then ships it
  T("activity", "store", () => build("activity", [
    ["lane", 660, 40, { name: "الزبون" }, 300, 700], ["lane", 360, 40, { name: "المتجر" }, 300, 700], ["lane", 60, 40, { name: "شركة الشحن" }, 300, 700],
    ["start", 795, 90], ["action", 730, 150, { name: "تقديم الطلب" }, 160], ["action", 430, 150, { name: "استلام الطلب" }, 160],
    ["decision", 485, 250, { name: "" }], ["action", 730, 253, { name: "إبلاغ الزبون" }, 160], ["end", 794, 360],
    ["action", 430, 380, { name: "تجهيز الطلب" }, 160], ["action", 130, 380, { name: "شحن الطلب" }, 160], ["action", 130, 490, { name: "توصيل الطلب" }, 160],
    ["action", 730, 590, { name: "تسلّم الطلب" }, 160], ["end", 794, 680]
  ], [[4, 5, "flow"], [5, 6, "flow"], [6, 7, "flow"], [7, 8, "flow", "[غير متوفّر]"], [8, 9, "flow"], [7, 10, "flow", "[متوفّر]"], [10, 11, "flow"],
    [11, 12, "flow"], [12, 13, "flow"], [13, 14, "flow"]])),

  // the life of an order: from the cart to the customer's door, or cancelled on the way
  T("state", "store", () => build("state", [
    ["initial", 40, 140], ["state", 120, 120, { name: "في السلة" }], ["state", 380, 120, { name: "بانتظار الدفع" }], ["state", 680, 120, { name: "مدفوع" }],
    ["state", 960, 120, { name: "مشحون" }], ["state", 1240, 120, { name: "مُسلَّم" }], ["state", 540, 330, { name: "ملغى" }], ["final", 1480, 140]
  ], [[1, 2, "transition", ""], [2, 3, "transition", "إتمام الشراء"], [3, 4, "transition", "دفع [المبلغ مقبول]"], [4, 5, "transition", "تسليم لشركة الشحن"],
    [5, 6, "transition", "تسلّم الزبون"], [6, 8, "transition", ""], [2, 7, "transition", "إفراغ السلة"], [3, 7, "transition", "انتهاء المهلة"],
    [4, 7, "transition", "إلغاء / استرداد المبلغ"], [7, 8, "transition", ""]])),

  // the store's company: the general manager, his secretary beside him, three managers and their teams; arranged by «رتّب الشجرة»
  T("orgChart", "store", () => {
    const d = build("orgChart", [
      ["person", 500, 40, { icon: "manager", name: "فارس الحسن", details: "المدير العام" }],
      // in Arabic order: the first of each team on the right
      ["person", 800, 200, { icon: "manager", name: "رامي عودة", details: "مدير المبيعات" }],
      ["person", 500, 200, { icon: "managerF", name: "سعاد يوسف", details: "مديرة المخزن" }],
      ["person", 200, 200, { icon: "manager", name: "باسل حداد", details: "مدير التقنية" }],
      ["person", 900, 360, { icon: "support", name: "نور عيسى", details: "خدمة العملاء" }],
      ["person", 750, 360, { icon: "sales", name: "عمر شاهين", details: "مسوّق إلكتروني" }],
      ["person", 600, 360, { icon: "employee", name: "طارق سليم", details: "أمين المخزن" }],
      ["person", 450, 360, { icon: "driver", name: "حسن جابر", details: "منسّق الشحن" }],
      ["person", 250, 360, { icon: "developer", name: "ريم خوري", details: "مطوّرة الموقع" }],
      ["person", 100, 360, { icon: "technician", name: "زياد قاسم", details: "مسؤول قاعدة البيانات" }],
      ["person", 300, 40, { icon: "employeeF", name: "رنا عيسى", details: "سكرتيرة المدير العام" }],
    ], [[1, 2, "reports"], [1, 3, "reports"], [1, 4, "reports"], [2, 5, "reports"], [2, 6, "reports"], [3, 7, "reports"], [3, 8, "reports"],
      [4, 9, "reports"], [4, 10, "reports"], [1, 11, "assists"]]);
    const ortho = { ...d, edges: d.edges.map(e => ({ ...e, route: "ortho" as const })) };
    const sizes = new Map(ortho.nodes.map(n => { const b = layoutNode(ortho, n)!; return [n.id, { w: b.w, h: b.h }]; }));
    return treeLayout(ortho, sizes).doc;
  }),
  // DG16 — an order's total: a loop over the order's items adds quantity × price; a total over 100 gets a 10% discount. One main
  // column (the loop), its «لا» to the right column; the loop goes back up round the left
  T("flowchart", "store", () => {
    const d = build("flowchart", [
      ["start", 350, 30], ["io", 290, 104, { name: "أدخل عدد المنتجات n" }, 220], ["process", 290, 184, { name: "total = 0 ، i = 1" }, 220],
      ["decision", 295, 264, { name: "هل بقي منتج؟" }, 210, 76], ["io", 290, 390, { name: "أدخل qty, price" }, 220],
      ["process", 250, 470, { name: "total = total + qty × price" }, 300, 60], ["process", 290, 550, { name: "i = i + 1" }, 220],
      ["decision", 580, 390, { name: "هل المجموع أكبر من 100؟" }, 360, 84], ["process", 980, 520, { name: "total = total × 0.9" }, 200],
      ["io", 650, 620, { name: "اطبع total" }, 220], ["end", 710, 710]
    ], [[1, 2, "flow"], [2, 3, "flow"], [3, 4, "flow"], [4, 5, "flow", "نعم"], [5, 6, "flow"], [6, 7, "flow"], [7, 4, "flow"],
      [4, 8, "flow", "لا"], [8, 9, "flow", "نعم"], [8, 10, "flow", "لا"], [9, 10, "flow"], [10, 11, "flow"]]);
    return { ...d, edges: d.edges.map(e => ({ ...e, route: "ortho" as const })) };
  }),

  // DG16 — the store company's building: the warehouse, packing and shipping and the manager's office above a corridor; customer
  // service, the lobby (the reception opposite the main entrance), the servers and the toilets below. The building first, its rooms next
  T("floorPlan", "store", () => {
    const rooms: [string, number, number, number, number, "top" | "bottom"][] = [
      // name, x, y, w, h, the wall its door is in (the door opens into the room, off the name over its middle)
      ["المستودع", 60, 90, 400, 240, "bottom"], ["مكتب المدير", 460, 90, 300, 240, "bottom"], ["غرفة التغليف والشحن", 760, 90, 400, 240, "bottom"],
      ["خدمة العملاء", 60, 470, 320, 260, "top"], ["غرفة الخوادم", 640, 470, 260, 260, "top"], ["دورات المياه", 900, 470, 260, 260, "top"]
    ];
    const door = ([, x, y, w, h, side]: (typeof rooms)[number]): N => side === "bottom" ? ["door", x + w / 2 - 25, y + h - 50, { turn: "180" }]
      : ["door", x + 25, y, { turn: "0" }];
    const d = build("floorPlan", [
      ["building", 60, 90, {}, 1100, 640],
      ...rooms.map(([name, x, y, w, h]): N => ["room", x, y, { name }, w, h]),
      ...rooms.map(door),
      // the lobby between customer service and the servers: the main entrance, the reception opposite it; waiting seats in the corridor
      ["entrance", 460, 680], ["reception", 440, 500], ["plant", 400, 670], ["plant", 600, 670], ["plant", 600, 485], ["waiting", 150, 400, {}, 110, 44],
      // the warehouse's long shelves; the manager's desk, sofa and small table; the packing table, a desk, parcel shelves, a cabinet
      ["shelves", 90, 120, {}, 340, 60], ["shelves", 90, 196, {}, 340, 60],
      ["desk", 630, 140], ["sofa", 480, 150], ["coffee", 500, 210], ["plant", 710, 270],
      ["meeting", 820, 140, {}, 180, 70], ["desk", 1030, 130], ["shelves", 1010, 240, {}, 130, 60], ["cabinet", 790, 230],
      // customer service: two desks, a cabinet; the servers: two racks, a desk and a printer
      ["desk", 90, 560], ["desk", 240, 560], ["cabinet", 320, 640], ["plant", 90, 676],
      ["cabinet", 790, 530], ["cabinet", 840, 530], ["desk", 670, 620], ["printer", 830, 650],
      // the toilets: a wall between two stalls, a toilet in each, the sinks by the door
      ["wall", 1030, 600, { turn: "90" }, 8, 130], ["toilet", 960, 672], ["toilet", 1090, 672], ["sink", 1050, 520], ["sink", 1102, 520],
      ["windowH", 200, 89], ["windowH", 570, 89], ["windowH", 920, 89], ["windowV", 59, 180], ["windowV", 59, 560], ["windowV", 1151, 180], ["windowV", 1151, 560],
      ["hedge", 80, 742], ["hedge", 200, 742], ["hedge", 320, 742], ["hedge", 620, 742], ["hedge", 740, 742], ["hedge", 860, 742], ["hedge", 980, 742],
      ["text", 440, 30, { name: "مخطط مبنى المتجر الإلكتروني", size: "xl" }]
    ], [[14, 15, "walk"], [15, 9, "walk"]]);
    // the way in, then across the corridor to the manager's door: in right angles, clear of the walls
    return { ...d, edges: d.edges.map(e => ({ ...e, route: "ortho" as const })) };
  }),

  // DG17 — one moment of the store: Sara's order 1001 with its two items, each of a product; the links follow the class diagram
  // (a customer places orders, an order is made of items, each item is of one product)
  T("object", "store", () => build("object", [
    ["object", 60, 60, { name: "c1 : Customer", values: "customerId = 7\nname = \"Sara\"\nemail = \"sara@mail.com\"" }],
    ["object", 440, 60, { name: "o1 : Order", values: "orderId = 1001\ndate = 2026-11-20\nstatus = Paid" }],
    ["object", 260, 300, { name: "i1 : OrderItem", values: "quantity = 2\nunitPrice = 15.5" }],
    ["object", 620, 300, { name: "i2 : OrderItem", values: "quantity = 1\nunitPrice = 40" }],
    ["object", 260, 520, { name: "p1 : Product", values: "productId = 3\nname = \"Mouse\"\nprice = 15.5\nstock = 50" }],
    ["object", 620, 520, { name: "p2 : Product", values: "productId = 8\nname = \"Keyboard\"\nprice = 40\nstock = 12" }]
  ], [[1, 2, "link", "يطلب"], [2, 3, "link"], [2, 4, "link"], [3, 5, "link"], [4, 6, "link"]])),

  // DG17 — where the store runs: the customer's browser and phone app, the web server (the web app and the orders service), the
  // payment gateway outside the store, and the database server
  T("deployment", "store", () => build("deployment", [
    ["node", 40, 60, { name: "حاسوب الزبون" }, 240, 150], ["node", 40, 330, { name: "هاتف الزبون" }, 240, 150],
    ["node", 380, 140, { name: "خادم الويب" }, 280, 260], ["node", 780, 40, { name: "بوابة الدفع (خارجية)" }, 260, 150],
    ["node", 780, 300, { name: "خادم قاعدة البيانات" }, 260, 180],
    ["component", 85, 130, { name: "المتصفح" }], ["component", 75, 400, { name: "تطبيق المتجر" }],
    ["component", 425, 210, { name: "StoreWebApp" }], ["component", 425, 320, { name: "OrdersService" }],
    ["component", 840, 110, { name: "PaymentAPI" }], ["database", 860, 370, { name: "StoreDB" }]
  ], [[6, 8, "path", "HTTPS"], [7, 9, "path", "REST / HTTPS"], [8, 9, "dependency"], [9, 10, "path", "HTTPS (REST)"], [9, 11, "path", "SQL"]])),

  // DG17 — the store company's network: the Internet, the router, the firewall with three legs (the outside, the DMZ with the web
  // server, the inside trunk to the core switch, whose VLANs it routes); the servers' VLAN and the office VLAN with its Wi-Fi
  T("topology", "store", () => build("topology", [
    ["zone", 820, 300, { name: "DMZ 172.16.10.0/24" }, 300, 220],
    ["zone", 40, 430, { name: "VLAN 20 Servers 192.168.20.0/24" }, 320, 220],
    ["zone", 40, 700, { name: "VLAN 10 Office 192.168.10.0/24" }, 1200, 300],
    ["cloud", 520, 20, { name: "Internet" }],
    ["router", 520, 160, { name: "R1", details: "S0/0/0: 203.0.113.2/30\nG0/0: 10.0.0.1/30" }],
    ["firewall", 520, 330, { name: "FW1", details: "G1/0: 10.0.0.2/30\nG1/1.10: 192.168.10.1\nG1/1.20: 192.168.20.1\nG1/2: 172.16.10.1" }],
    ["server", 920, 380, { name: "WebServer", details: "172.16.10.10\nHTTPS 443" }],
    ["switch", 520, 560, { name: "SW-Core", details: "VLAN 10, 20" }],
    ["server", 150, 550, { name: "DBServer", details: "192.168.20.10\nSQL 1433" }],
    ["pc", 135, 765, { name: "PC1", details: "192.168.10.11" }], ["pc", 385, 825, { name: "PC2", details: "192.168.10.12" }],
    ["printer", 645, 825, { name: "Printer1", details: "192.168.10.50" }], ["ap", 890, 765, { name: "AP1", details: "SSID: Store-WiFi\n192.168.10.5" }],
    ["laptop", 1080, 730, { name: "Laptop1", details: "192.168.10.21" }], ["phone", 1080, 880, { name: "Phone1", details: "192.168.10.22" }]
  ], [[4, 5, "serial", "", "", "S0/0/0"], [5, 6, "copper", "", "G0/0", "G1/0"], [6, 7, "copper", "", "G1/2", "NIC"], [6, 8, "copper", "", "G1/1", "G0/1"],
    [8, 9, "fiber", "", "G0/2", ""], [8, 10, "copper", "", "Fa0/1", ""], [8, 11, "copper", "", "Fa0/2", ""], [8, 12, "copper", "", "Fa0/3", ""],
    [8, 13, "copper", "", "Fa0/4", ""], [13, 14, "wireless"], [13, 15, "wireless"]])),
];
