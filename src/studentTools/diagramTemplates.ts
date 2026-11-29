// DG14 «نماذج جاهزة» (docs/enterprise-diagram-editor-design.md §26) — complete diagrams of the information systems students' projects
// are about (a library, an online store, a clinic), one of each kind a project document asks for (use case, class, ERD, DSD, DFD), so a
// learner starts from a finished model of the same system in every notation and changes it into their own. Data only, built like the
// worked examples (diagramExamples.ts); a test reads every template back through the strict reader and checks it with «افحص المخطط».

import type { DiagramKind } from "./diagramCatalog";
import { build } from "./diagramExamples";
import { plainArabic } from "./diagramIconSet";
import { T, TEMPLATE_PROJECTS, type DiagramTemplate } from "./templates/kit";
import { LIBRARY_MORE } from "./templates/libraryMore";
import { STORE_MORE } from "./templates/storeMore";
import { CLINIC_MORE } from "./templates/clinicMore";
import { SCHOOL } from "./templates/school";
import { HOTEL } from "./templates/hotel";
export { TEMPLATE_PROJECTS, type DiagramTemplate, type TemplateProject } from "./templates/kit";

/** DG14: the library, the store and the clinic in the five notations of a project document. */
const BASE: readonly DiagramTemplate[] = [
  // ── a library ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  T("useCase", "library", () => build("useCase", [
    ["system", 240, 40, { name: "نظام المكتبة" }, 500, 460],
    ["actor", 80, 160, { name: "العضو" }], ["actor", 840, 200, { name: "أمين المكتبة" }],
    // the member's on the left, the librarian's on the right: no line crosses a use case
    ["usecase", 290, 90, { name: "البحث عن كتاب" }, 180], ["usecase", 290, 200, { name: "استعارة كتاب" }, 180],
    ["usecase", 290, 310, { name: "إرجاع كتاب" }, 180], ["usecase", 520, 200, { name: "تسجيل الدخول" }, 180],
    ["usecase", 290, 420, { name: "دفع غرامة التأخير" }, 190], ["usecase", 520, 90, { name: "إضافة كتاب" }, 180],
    ["usecase", 520, 310, { name: "إدارة الأعضاء" }, 180]
  ], [[2, 4, "assoc"], [2, 5, "assoc"], [2, 6, "assoc"], [5, 7, "include"], [8, 6, "extend"], [3, 9, "assoc"], [3, 10, "assoc"]])),
  T("class", "library", () => build("class", [
    ["class", 60, 60, { name: "Member", attrs: "- memberId : int\n- name : string\n- phone : string", ops: "+ CanBorrow() : bool" }],
    ["class", 420, 60, { name: "Loan", attrs: "- loanDate : DateTime\n- dueDate : DateTime\n- returned : bool", ops: "+ IsLate() : bool\n+ Fine() : decimal" }],
    ["class", 780, 60, { name: "Book", attrs: "- isbn : string\n- title : string\n- author : string", ops: "+ IsAvailable() : bool" }],
    ["class", 420, 360, { name: "Librarian", attrs: "- staffId : int\n- name : string", ops: "+ AddBook(b : Book) : void" }]
  ], [[1, 2, "assoc", "يستعير", "1", "*"], [2, 3, "assoc", "", "*", "1"], [4, 3, "dependency"]])),
  T("erd", "library", () => build("erd", [
    ["entity", 100, 220, { name: "العضو" }], ["relationship", 340, 210, { name: "يستعير" }], ["entity", 600, 220, { name: "الكتاب" }],
    ["keyAttribute", 20, 90, { name: "رقم العضو" }], ["attribute", 170, 90, { name: "الاسم" }], ["attribute", 60, 350, { name: "الهاتف" }],
    ["keyAttribute", 540, 90, { name: "رقم الكتاب" }], ["attribute", 690, 90, { name: "العنوان" }], ["attribute", 660, 350, { name: "المؤلف" }],
    ["attribute", 180, 350, { name: "تاريخ الاستعارة" }, 150], ["attribute", 400, 350, { name: "تاريخ الإرجاع" }, 150]
  ], [[1, 2, "line", "", "M", ""], [2, 3, "line", "", "", "N"], [4, 1, "line"], [5, 1, "line"], [6, 1, "line"], [7, 3, "line"], [8, 3, "line"],
    [9, 3, "line"], [10, 2, "line"], [11, 2, "line"]])),
  T("dsd", "library", () => build("dsd", [
    ["table", 60, 80, { name: "Members", fields: "PK MemberID : INT\nName : VARCHAR(50)\nPhone : VARCHAR(15)" }],
    ["table", 400, 80, { name: "Loans", fields: "PK LoanID : INT\nFK MemberID : INT\nFK BookID : INT\nLoanDate : DATE\nDueDate : DATE\nReturned : BIT" }],
    ["table", 740, 80, { name: "Books", fields: "PK BookID : INT\nISBN : VARCHAR(13)\nTitle : VARCHAR(100)\nAuthor : VARCHAR(60)\nFK CategoryID : INT" }],
    ["table", 740, 360, { name: "Categories", fields: "PK CategoryID : INT\nName : VARCHAR(40)" }]
  ], [[1, 2, "oneMany"], [3, 2, "oneMany"], [4, 3, "oneMany"]])),
  T("dfd", "library", () => build("dfd", [
    ["external", 40, 170, { name: "العضو" }], ["process", 300, 70, { number: "1.0", name: "استعارة كتاب" }], ["process", 300, 290, { number: "2.0", name: "إرجاع كتاب" }],
    ["store", 580, 60, { number: "D1", name: "الكتب" }], ["store", 580, 300, { number: "D2", name: "الإعارات" }], ["external", 840, 170, { name: "أمين المكتبة" }]
  ], [[1, 2, "flow", "طلب استعارة"], [4, 2, "flow", "حالة الكتاب"], [2, 5, "flow", "إعارة جديدة"], [1, 3, "flow", "الكتاب المُعاد"], [5, 3, "flow", "بيانات الإعارة"],
    [3, 6, "flow", "تقرير التأخير"], [2, 1, "flow", "إيصال الاستعارة"], [3, 4, "flow", "تحديث الحالة"]])),

  // ── an online store ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
  T("useCase", "store", () => build("useCase", [
    ["system", 240, 40, { name: "المتجر الإلكتروني" }, 500, 460],
    ["actor", 80, 170, { name: "الزبون" }], ["actor", 840, 90, { name: "مدير المتجر" }], ["actor", 840, 330, { name: "بوابة الدفع" }],
    ["usecase", 290, 90, { name: "تصفّح المنتجات" }, 180], ["usecase", 290, 200, { name: "إضافة إلى السلة" }, 180],
    ["usecase", 290, 310, { name: "إتمام الشراء" }, 180], ["usecase", 520, 310, { name: "الدفع الإلكتروني" }, 190],
    ["usecase", 520, 90, { name: "إدارة المنتجات" }, 180], ["usecase", 290, 410, { name: "تتبّع الطلب" }, 180]
  ], [[2, 5, "assoc"], [2, 6, "assoc"], [2, 7, "assoc"], [2, 10, "assoc"], [7, 8, "include"], [3, 9, "assoc"], [4, 8, "assoc"]])),
  T("class", "store", () => build("class", [
    ["class", 60, 60, { name: "Customer", attrs: "- customerId : int\n- name : string\n- email : string", ops: "+ PlaceOrder() : Order" }],
    ["class", 420, 60, { name: "Order", attrs: "- orderId : int\n- date : DateTime\n- status : OrderStatus", ops: "+ Total() : decimal" }],
    ["class", 420, 340, { name: "OrderItem", attrs: "- quantity : int\n- unitPrice : decimal", ops: "+ Subtotal() : decimal" }],
    ["class", 780, 340, { name: "Product", attrs: "- productId : int\n- name : string\n- price : decimal\n- stock : int", ops: "+ InStock() : bool" }],
    ["enum", 800, 60, { name: "OrderStatus", values: "New\nPaid\nShipped\nDelivered" }]
  ], [[1, 2, "assoc", "يطلب", "1", "*"], [2, 3, "composition", "", "1", "1..*"], [3, 4, "assoc", "", "*", "1"], [2, 5, "dependency"]])),
  T("erd", "store", () => build("erd", [
    ["entity", 60, 230, { name: "الزبون" }], ["relationship", 270, 220, { name: "يضع" }], ["entity", 480, 230, { name: "الطلب" }],
    ["relationship", 690, 220, { name: "يحتوي" }], ["entity", 900, 230, { name: "المنتج" }],
    ["keyAttribute", 10, 100, { name: "رقم الزبون" }], ["attribute", 160, 100, { name: "البريد" }],
    ["keyAttribute", 420, 100, { name: "رقم الطلب" }], ["attribute", 560, 100, { name: "التاريخ" }],
    ["keyAttribute", 860, 100, { name: "رقم المنتج" }], ["attribute", 1000, 100, { name: "السعر" }], ["attribute", 690, 360, { name: "الكمية" }]
  ], [[1, 2, "line", "", "1", ""], [2, 3, "line", "", "", "N"], [3, 4, "line", "", "M", ""], [4, 5, "line", "", "", "N"], [6, 1, "line"], [7, 1, "line"],
    [8, 3, "line"], [9, 3, "line"], [10, 5, "line"], [11, 5, "line"], [12, 4, "line"]])),
  T("dsd", "store", () => build("dsd", [
    ["table", 40, 80, { name: "Customers", fields: "PK CustomerID : INT\nName : VARCHAR(50)\nEmail : VARCHAR(80)" }],
    ["table", 360, 80, { name: "Orders", fields: "PK OrderID : INT\nFK CustomerID : INT\nOrderDate : DATE\nStatus : VARCHAR(15)" }],
    ["table", 360, 330, { name: "OrderItems", fields: "PK ItemID : INT\nFK OrderID : INT\nFK ProductID : INT\nQuantity : INT\nUnitPrice : DECIMAL(8,2)" }],
    ["table", 700, 330, { name: "Products", fields: "PK ProductID : INT\nName : VARCHAR(60)\nPrice : DECIMAL(8,2)\nStock : INT" }]
  ], [[1, 2, "oneMany"], [2, 3, "oneMany"], [4, 3, "oneMany"]])),
  T("dfd", "store", () => build("dfd", [
    ["external", 40, 170, { name: "الزبون" }], ["process", 300, 60, { number: "1.0", name: "استلام الطلب" }], ["process", 300, 290, { number: "2.0", name: "شحن الطلب" }],
    ["store", 580, 50, { number: "D1", name: "المنتجات" }], ["store", 580, 190, { number: "D2", name: "الطلبات" }], ["external", 840, 300, { name: "شركة الشحن" }]
  ], [[1, 2, "flow", "تفاصيل الطلب"], [4, 2, "flow", "السعر والكمية"], [2, 5, "flow", "طلب جديد"], [2, 1, "flow", "تأكيد الطلب"], [5, 3, "flow", "طلب مدفوع"],
    [3, 6, "flow", "أمر الشحن"], [3, 1, "flow", "رقم التتبّع"], [3, 4, "flow", "تحديث المخزون"]])),

  // ── a clinic ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  T("useCase", "clinic", () => build("useCase", [
    ["system", 240, 40, { name: "نظام العيادة" }, 500, 460],
    ["actor", 80, 160, { name: "المريض" }], ["actor", 840, 90, { name: "موظف الاستقبال" }], ["actor", 840, 330, { name: "الطبيب" }],
    // the patient's on the left, the staff's on the right, the medical file (the patient's and the doctor's) at the bottom
    ["usecase", 290, 90, { name: "حجز موعد" }, 180], ["usecase", 290, 200, { name: "إلغاء موعد" }, 180], ["usecase", 520, 90, { name: "تسجيل مريض جديد" }, 190],
    ["usecase", 520, 310, { name: "كتابة وصفة" }, 180], ["usecase", 380, 420, { name: "عرض الملف الطبي" }, 180], ["usecase", 520, 200, { name: "طباعة الوصفة" }, 180]
  ], [[2, 5, "assoc"], [2, 6, "assoc"], [3, 7, "assoc"], [4, 8, "assoc"], [4, 9, "assoc"], [2, 9, "assoc"], [10, 8, "extend"]])),
  T("class", "clinic", () => build("class", [
    ["abstract", 420, 40, { name: "Person", attrs: "# id : int\n# name : string\n# phone : string", ops: "" }],
    ["class", 120, 260, { name: "Patient", attrs: "- birthDate : DateTime\n- bloodType : string", ops: "+ Age() : int" }],
    ["class", 720, 260, { name: "Doctor", attrs: "- specialty : string", ops: "+ IsFree(t : DateTime) : bool" }],
    ["class", 420, 480, { name: "Appointment", attrs: "- time : DateTime\n- notes : string", ops: "+ Cancel() : void" }],
    ["class", 820, 480, { name: "Prescription", attrs: "- medicine : string\n- dose : string", ops: "+ Print() : void" }]
  ], [[2, 1, "inherit"], [3, 1, "inherit"], [2, 4, "assoc", "يحجز", "1", "*"], [3, 4, "assoc", "", "1", "*"], [4, 5, "composition", "", "1", "0..1"]])),
  T("erd", "clinic", () => build("erd", [
    ["entity", 100, 220, { name: "المريض" }], ["relationship", 340, 210, { name: "يحجز" }], ["entity", 600, 220, { name: "الطبيب" }],
    ["keyAttribute", 20, 90, { name: "رقم المريض" }], ["attribute", 170, 90, { name: "الاسم" }], ["derivedAttribute", 60, 350, { name: "العمر" }],
    ["keyAttribute", 540, 90, { name: "رقم الطبيب" }], ["attribute", 690, 90, { name: "التخصّص" }], ["multiAttribute", 660, 350, { name: "الهاتف" }],
    ["attribute", 260, 350, { name: "التاريخ" }], ["attribute", 420, 350, { name: "الوقت" }]
  ], [[1, 2, "line", "", "M", ""], [2, 3, "line", "", "", "N"], [4, 1, "line"], [5, 1, "line"], [6, 1, "line"], [7, 3, "line"], [8, 3, "line"],
    [9, 3, "line"], [10, 2, "line"], [11, 2, "line"]])),
  T("dsd", "clinic", () => build("dsd", [
    ["table", 40, 80, { name: "Patients", fields: "PK PatientID : INT\nName : VARCHAR(50)\nBirthDate : DATE\nPhone : VARCHAR(15)" }],
    ["table", 380, 80, { name: "Appointments", fields: "PK AppointmentID : INT\nFK PatientID : INT\nFK DoctorID : INT\nTime : DATETIME" }],
    ["table", 720, 80, { name: "Doctors", fields: "PK DoctorID : INT\nName : VARCHAR(50)\nSpecialty : VARCHAR(40)" }],
    ["table", 380, 340, { name: "Prescriptions", fields: "PK PrescriptionID : INT\nFK AppointmentID : INT\nMedicine : VARCHAR(60)\nDose : VARCHAR(30)" }]
  ], [[1, 2, "oneMany"], [3, 2, "oneMany"], [2, 4, "oneMany"]])),
  T("dfd", "clinic", () => build("dfd", [
    ["external", 40, 170, { name: "المريض" }], ["process", 300, 60, { number: "1.0", name: "حجز موعد" }], ["process", 300, 290, { number: "2.0", name: "الفحص والوصفة" }],
    ["store", 580, 50, { number: "D1", name: "المواعيد" }], ["store", 580, 300, { number: "D2", name: "الملفات الطبية" }], ["external", 840, 170, { name: "الطبيب" }]
  ], [[1, 2, "flow", "طلب موعد"], [2, 4, "flow", "موعد جديد"], [2, 1, "flow", "تأكيد الموعد"], [4, 3, "flow", "موعد اليوم"], [6, 3, "flow", "التشخيص"],
    [3, 5, "flow", "الوصفة"], [5, 3, "flow", "التاريخ المرضي"], [3, 1, "flow", "الوصفة"]])),
];

/** Every template, project by project (DG15: the three projects' other kinds, then a school and a hotel in every kind); `templatesOf`
 *  keeps this order, so each kind lists its projects in the projects' order. */
export const TEMPLATES: readonly DiagramTemplate[] = Object.freeze([...BASE, ...LIBRARY_MORE, ...STORE_MORE, ...CLINIC_MORE, ...SCHOOL, ...HOTEL]);

/** The templates of a kind, in the projects' order (none: an empty list). */
export const templatesOf = (kind: DiagramKind): DiagramTemplate[] => TEMPLATES.filter(t => t.kind === kind);

/** DG18 — the templates of a kind a search finds (all of them for an empty search), in their order: by the project's name or description,
 *  or by any word written in the diagram (a component's name or details: «Customer», «الحجز», «VLAN»). Arabic as typed (plainArabic). */
export function findTemplates(kind: DiagramKind, query: string): DiagramTemplate[] {
  const q = plainArabic(query);
  const list = templatesOf(kind);
  if (!q) return list;
  return list.filter(t => {
    const p = TEMPLATE_PROJECTS[t.project];
    const words = [p.label, p.about, ...t.build().nodes.flatMap(n => Object.values(n.text))];
    return words.some(w => plainArabic(w).includes(q));
  });
}
