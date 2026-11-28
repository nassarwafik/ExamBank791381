// DG15 «نماذج جاهزة» (docs/enterprise-diagram-editor-design.md §28) — the online store: sequence, activity, state, organisation chart.

import { build } from "../diagramExamples";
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
];
