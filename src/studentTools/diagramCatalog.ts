// «محرّر المخططات» (docs/enterprise-diagram-editor-design.md) — the catalog: the diagram kinds, the components (node types) each kind
// offers, the fields the learner fills in, and the arrows (edge types). Pure data: no React, no DOM, no I/O.
//
// The editor is generic: a diagram is a list of components and a list of arrows between them. A kind only chooses WHICH components and
// arrows its palette shows, so one canvas, one inspector and one file format serve every kind. A file names its kind, and the strict
// reader (diagramDoc.ts) accepts only the components and arrows of that kind.

export const DIAGRAM_KINDS = ["useCase", "class", "sequence", "activity", "state", "object", "deployment", "erd", "dsd", "dfd", "orgChart", "floorPlan", "topology", "flowchart"] as const;
export type DiagramKind = (typeof DIAGRAM_KINDS)[number];

/** How a component is drawn (diagramShapes.tsx). */
export type ShapeForm =
  | "rect" | "round" | "ellipse" | "diamond" | "circle" | "actor" | "compartments" | "container" | "note" | "lifeline" | "start" | "end"
  | "bar" | "store" | "cylinder" | "doubleRect" | "doubleEllipse" | "dashedEllipse" | "doubleDiamond" | "component" | "node3d" | "device"
  | "frame" | "processGS"
  // DG6 — the flowchart's own symbols: the start / end oval (a stadium), input / output (a parallelogram), a predefined process
  | "terminal" | "parallelogram" | "subroutine"
  // DG10 — a picture from the icon library with its name under it; a free text (a title, a word anywhere on the sheet)
  | "icon" | "text"
  // DG12 — a building's plan: a room (thick walls, a floor), and a piece of furniture, a door or a window drawn from above
  | "room" | "furniture";

/** A field the learner fills in. `lines`: one item per line (a class's attributes, a table's fields). */
export type FieldSpec = { key: string; label: string; lines?: true; hint?: string; dir?: "ltr";
  /** DG10: chosen, not typed: an icon of the library (its id), or a text's size (TEXT_SIZES). */
  choose?: "icon" | "size" | "turn" };

/** DG12 — the pieces of a building's plan (diagramPlan.tsx draws them). */
export type FurniturePiece =
  | "desk" | "chair" | "reception" | "meeting" | "waiting" | "coffee" | "cabinet" | "shelves" | "plant" | "hedge" | "door" | "entrance"
  | "windowH" | "windowV"
  // DG13: an interior wall, and more of an office building
  | "wall" | "sofa" | "printer" | "stairs" | "elevator" | "toilet" | "sink"
  // DG17: a bed (a single bed; wider, a double bed with two pillows)
  | "bed";

export type DeviceIcon = "router" | "switch" | "hub" | "pc" | "laptop" | "server" | "ap" | "printer" | "firewall" | "cloud" | "phone" | "tablet";

export type NodeSpec = {
  type: string;
  label: string;
  form: ShapeForm;
  fields: readonly FieldSpec[];
  /** The text a new component starts with. */
  defaults: Readonly<Record<string, string>>;
  /** The smallest size (and the size a container starts with). */
  minW: number;
  minH: number;
  /** A fixed stereotype line drawn above the name («interface»). */
  stereotype?: string;
  /** Underline the name (an object, a key attribute). */
  underline?: true;
  icon?: DeviceIcon;
  /** DG12: the piece of a building's plan this component draws. */
  piece?: FurniturePiece;
  /** Can be resized by the learner (containers, frames, lanes). */
  resizable?: true;
  /** DG13: resized by the learner like a container, but not one (drawn where it was added, holds nothing): a piece of furniture. */
  stretch?: true;
  /** DG13: the size a new one starts with, when it may be made smaller than that (`minW` × `minH` otherwise). */
  startW?: number;
  startH?: number;
  /** A lane is tall and narrow by default. */
  vertical?: true;
};

export type MarkerKind = "none" | "arrow" | "open" | "triangle" | "diamond" | "diamondFilled" | "crow" | "bar";

export type EdgeSpec = {
  type: string;
  label: string;
  dash?: "dashed" | "dotted";
  start: MarkerKind;
  end: MarkerKind;
  /** A double line (total participation in an ERD). */
  double?: true;
  color?: string;
  /** A zig-zag in the middle (a serial WAN cable). */
  zigzag?: true;
  /** The text a new arrow starts with (in its middle, and at its two ends). */
  defaultLabel?: string;
  defaultFromLabel?: string;
  defaultToLabel?: string;
  /** The arrow has a text at each end (multiplicity, cardinality). */
  endLabels?: true;
  /** A short explanation shown under the arrow buttons. */
  hint?: string;
};

export type KindSpec = {
  kind: DiagramKind;
  label: string;
  group: "UML" | "قواعد البيانات" | "تحليل النظم" | "الشبكات" | "البرمجة";
  hint: string;
  nodes: readonly NodeSpec[];
  edges: readonly EdgeSpec[];
};

const NAME: FieldSpec = { key: "name", label: "الاسم" };
const note: NodeSpec = { type: "note", label: "ملاحظة", form: "note", fields: [{ key: "name", label: "النص", lines: true }], defaults: { name: "ملاحظة" }, minW: 110, minH: 50 };
/** DG10 — a picture from the icon library (a manager, a customer, a product, an invoice, a database…) with a name and a short
 *  description under it, in every kind of diagram. Like a note, it is not one of the diagram's own symbols: «افحص المخطط» leaves it be. */
const icon: NodeSpec = {
  type: "icon", label: "أيقونة", form: "icon",
  fields: [NAME, { key: "details", label: "وصف قصير", hint: "مثل: قسم المبيعات" }, { key: "icon", label: "الأيقونة", choose: "icon" }],
  defaults: { icon: "employee", name: "موظف" }, minW: 72, minH: 90
};
/** DG10 — the free text's sizes: the two large ones bold (a title). */
export const TEXT_SIZES = Object.freeze({
  s: { label: "صغير", px: 13, bold: false }, m: { label: "عادي", px: 16, bold: false }, l: { label: "كبير", px: 22, bold: true }, xl: { label: "عنوان", px: 30, bold: true }
} as const);
export type TextSize = keyof typeof TEXT_SIZES;
/** DG12 — the four ways a door (or a chair) can face: the quarter turns, clockwise. */
export const TURNS = Object.freeze({ "0": "↓ إلى الأسفل", "90": "← إلى اليسار", "180": "↑ إلى الأعلى", "270": "→ إلى اليمين" } as const);
export type Turn = keyof typeof TURNS;
export const isTurn = (v: unknown): v is Turn => typeof v === "string" && Object.prototype.hasOwnProperty.call(TURNS, v);
export const isTextSize = (v: unknown): v is TextSize => typeof v === "string" && Object.prototype.hasOwnProperty.call(TEXT_SIZES, v);
/** DG10 — a free text written in a component's colour: the deep shade of each colour (the light ones fill shapes). */
export const TEXT_INK: Readonly<Record<string, string>> = Object.freeze({
  none: "#1f2937", blue: "#1d4ed8", green: "#15803d", yellow: "#a16207", orange: "#c2410c", rose: "#be123c", violet: "#6d28d9", gray: "#475569"
});
/** DG10 — a free text: a title for the diagram, or words anywhere on the sheet; no frame, its size and colour chosen. */
const text: NodeSpec = {
  type: "text", label: "نص", form: "text",
  fields: [{ key: "name", label: "النص", lines: true }, { key: "size", label: "حجم الخط", choose: "size" }],
  defaults: { name: "عنوان المخطط", size: "l" }, minW: 40, minH: 24
};

const device = (icon: DeviceIcon, label: string, name: string): NodeSpec => ({
  type: icon, label, form: "device", icon, minW: 70, minH: 70,
  fields: [NAME, { key: "details", label: "تفاصيل تظهر تحته (IP، المنفذ …)", lines: true, dir: "ltr", hint: "سطر لكل معلومة، مثل: 192.168.1.10/24" }],
  defaults: { name, details: "" }
});

/** DG12 — a piece of a building's plan: its own drawing, and an optional label under it («الاستقبال», «المدخل الرئيسي»). */
const LABEL: FieldSpec = { key: "name", label: "تسمية تظهر تحته (اختيارية)" };
const TURN: FieldSpec = { key: "turn", label: "الاتجاه", choose: "turn" };
/** A piece: its size (`w` × `h`, as it starts); `turn`: it can face four ways; `stretch`: the learner resizes it, down to that size. */
const piece = (p: FurniturePiece, label: string, w: number, h: number, o: { name?: string; turn?: true; stretch?: [number, number] } = {}): NodeSpec => ({
  type: p, label, form: "furniture", piece: p,
  ...(o.stretch ? { minW: o.stretch[0], minH: o.stretch[1], startW: w, startH: h, stretch: true as const } : { minW: w, minH: h }),
  fields: o.turn ? [LABEL, TURN] : [LABEL], defaults: { ...(o.name ? { name: o.name } : {}), ...(o.turn ? { turn: "0" } : {}) }
});

export const DIAGRAM_CATALOG: readonly KindSpec[] = Object.freeze([
  {
    kind: "useCase", label: "حالات الاستخدام (Use Case)", group: "UML",
    hint: "من يستعمل النظام، وماذا يفعل كل واحد فيه.",
    nodes: [
      { type: "actor", label: "فاعل", form: "actor", fields: [NAME], defaults: { name: "المستخدم" }, minW: 60, minH: 90 },
      { type: "usecase", label: "حالة استخدام", form: "ellipse", fields: [NAME], defaults: { name: "تسجيل الدخول" }, minW: 140, minH: 56 },
      { type: "system", label: "حدود النظام", form: "container", fields: [NAME], defaults: { name: "النظام" }, minW: 280, minH: 320, resizable: true },
      note,
      icon,
      text
    ],
    edges: [
      { type: "assoc", label: "ارتباط", start: "none", end: "none", hint: "بين الفاعل وحالة الاستخدام" },
      { type: "include", label: "«include»", dash: "dashed", start: "none", end: "open", defaultLabel: "«include»", hint: "الحالة تتضمّن الحالة الأخرى دائمًا" },
      { type: "extend", label: "«extend»", dash: "dashed", start: "none", end: "open", defaultLabel: "«extend»", hint: "الحالة توسّع حالة أخرى أحيانًا" },
      { type: "generalize", label: "تعميم", start: "none", end: "triangle", hint: "من الخاص إلى العام" }
    ]
  },
  {
    kind: "class", label: "الأصناف (Class)", group: "UML",
    hint: "الأصناف بخصائصها ودوالها، والعلاقات بينها.",
    nodes: [
      { type: "class", label: "صنف", form: "compartments", minW: 140, minH: 70,
        fields: [NAME, { key: "attrs", label: "الخصائص", lines: true, dir: "ltr", hint: "سطر لكل خاصية، مثل: - name : string" },
          { key: "ops", label: "الدوال", lines: true, dir: "ltr", hint: "سطر لكل دالة، مثل: + GetAverage() : double" }],
        defaults: { name: "Student", attrs: "- id : int\n- name : string", ops: "+ GetAverage() : double" } },
      { type: "abstract", label: "صنف مجرّد", form: "compartments", stereotype: "«abstract»", minW: 140, minH: 70,
        fields: [NAME, { key: "attrs", label: "الخصائص", lines: true, dir: "ltr" }, { key: "ops", label: "الدوال", lines: true, dir: "ltr" }],
        defaults: { name: "Person", attrs: "# name : string", ops: "+ Describe() : string" } },
      { type: "interface", label: "واجهة", form: "compartments", stereotype: "«interface»", minW: 140, minH: 60,
        fields: [NAME, { key: "ops", label: "الدوال", lines: true, dir: "ltr" }], defaults: { name: "IPrintable", ops: "+ Print() : void" } },
      { type: "enum", label: "تعداد (enum)", form: "compartments", stereotype: "«enumeration»", minW: 120, minH: 60,
        fields: [NAME, { key: "values", label: "القيم", lines: true, dir: "ltr" }], defaults: { name: "Grade", values: "Excellent\nGood\nPass" } },
      note,
      icon,
      text
    ],
    edges: [
      { type: "assoc", label: "ارتباط", start: "none", end: "none", endLabels: true, defaultFromLabel: "1", defaultToLabel: "*", hint: "اكتب التعدّدية على الطرفين: 1، *، 0..1، 1..*" },
      { type: "directed", label: "ارتباط باتجاه", start: "none", end: "open", endLabels: true },
      { type: "inherit", label: "وراثة", start: "none", end: "triangle", hint: "من الصنف الابن إلى الصنف الأب" },
      { type: "realize", label: "تنفيذ واجهة", dash: "dashed", start: "none", end: "triangle", hint: "من الصنف إلى الواجهة" },
      { type: "aggregation", label: "تجميع", start: "diamond", end: "none", endLabels: true, hint: "يبدأ من الكلّ (المعيّن عنده)" },
      { type: "composition", label: "تركيب", start: "diamondFilled", end: "none", endLabels: true, hint: "الجزء لا يعيش بلا الكلّ" },
      { type: "dependency", label: "اعتماد", dash: "dashed", start: "none", end: "open" }
    ]
  },
  {
    kind: "sequence", label: "التسلسل (Sequence)", group: "UML",
    hint: "الرسائل بين الكائنات بالترتيب من أعلى إلى أسفل.",
    nodes: [
      { type: "actorLifeline", label: "فاعل", form: "lifeline", fields: [NAME], defaults: { name: "المستخدم" }, minW: 90, minH: 60 },
      { type: "lifeline", label: "كائن", form: "lifeline", fields: [{ ...NAME, hint: "مثل: :LoginPage أو db : Database" }], defaults: { name: ":LoginPage" }, minW: 110, minH: 40 },
      { type: "fragment", label: "إطار (alt / loop / opt)", form: "frame", resizable: true, minW: 260, minH: 120,
        fields: [{ key: "name", label: "النوع", hint: "alt أو opt أو loop", dir: "ltr" }, { key: "guard", label: "الشرط", hint: "مثل: [كلمة السر صحيحة]" }],
        defaults: { name: "alt", guard: "[البيانات صحيحة]" } },
      note,
      icon,
      text
    ],
    edges: [
      { type: "sync", label: "رسالة", start: "none", end: "arrow", defaultLabel: "login()", hint: "تُرتَّب الرسائل وحدها من أعلى إلى أسفل" },
      { type: "async", label: "رسالة غير متزامنة", start: "none", end: "open", defaultLabel: "notify()" },
      { type: "return", label: "رجوع", dash: "dashed", start: "none", end: "open", defaultLabel: "النتيجة" }
    ]
  },
  {
    kind: "activity", label: "النشاط (Activity)", group: "UML",
    hint: "سير العمل خطوة خطوة، بالقرارات والتفرّعات.",
    nodes: [
      { type: "start", label: "بداية", form: "start", fields: [], defaults: {}, minW: 30, minH: 30 },
      { type: "action", label: "نشاط", form: "round", fields: [NAME], defaults: { name: "إدخال البيانات" }, minW: 120, minH: 44 },
      { type: "decision", label: "قرار / دمج", form: "diamond", fields: [{ ...NAME, label: "السؤال (اختياري)" }], defaults: { name: "" }, minW: 50, minH: 50 },
      { type: "fork", label: "تفرّع / تجميع", form: "bar", fields: [], defaults: {}, minW: 140, minH: 8, resizable: true },
      { type: "end", label: "نهاية", form: "end", fields: [], defaults: {}, minW: 32, minH: 32 },
      { type: "lane", label: "مسار (Swimlane)", form: "container", fields: [NAME], defaults: { name: "الموظف" }, minW: 240, minH: 420, resizable: true, vertical: true },
      note,
      icon,
      text
    ],
    edges: [
      { type: "flow", label: "انتقال", start: "none", end: "arrow", hint: "اكتب الشرط بعد القرار، مثل: [نعم]" }
    ]
  },
  {
    kind: "state", label: "الحالة (State Machine)", group: "UML",
    hint: "الحالات التي يمرّ بها كائن واحد، وما ينقله من حالة إلى أخرى.",
    nodes: [
      { type: "initial", label: "حالة ابتدائية", form: "start", fields: [], defaults: {}, minW: 30, minH: 30 },
      { type: "state", label: "حالة", form: "round", fields: [NAME, { key: "body", label: "داخل الحالة (اختياري)", lines: true, hint: "مثل: entry / فتح السجل" }], defaults: { name: "قيد المعالجة", body: "" }, minW: 120, minH: 46 },
      { type: "composite", label: "حالة مركّبة", form: "container", fields: [NAME], defaults: { name: "نشط" }, minW: 300, minH: 200, resizable: true },
      { type: "choice", label: "اختيار", form: "diamond", fields: [], defaults: {}, minW: 36, minH: 36 },
      { type: "final", label: "حالة نهائية", form: "end", fields: [], defaults: {}, minW: 32, minH: 32 },
      note,
      icon,
      text
    ],
    edges: [
      { type: "transition", label: "انتقال", start: "none", end: "arrow", defaultLabel: "حدث", hint: "الصيغة: حدث [شرط] / فعل" }
    ]
  },
  {
    kind: "object", label: "الكائنات (Object)", group: "UML",
    hint: "لقطة لكائنات حقيقية بقيمها في لحظة معيّنة.",
    nodes: [
      { type: "object", label: "كائن", form: "compartments", underline: true, minW: 140, minH: 60,
        fields: [{ ...NAME, label: "الاسم : الصنف", dir: "ltr", hint: "مثل: s1 : Student" }, { key: "values", label: "القيم", lines: true, dir: "ltr", hint: "سطر لكل قيمة، مثل: name = \"Ahmad\"" }],
        defaults: { name: "s1 : Student", values: "id = 1\nname = \"Ahmad\"" } },
      note,
      icon,
      text
    ],
    edges: [
      { type: "link", label: "رابط", start: "none", end: "none" },
      { type: "directedLink", label: "رابط باتجاه", start: "none", end: "open" }
    ]
  },
  {
    kind: "deployment", label: "المكوّنات والنشر (Component / Deployment)", group: "UML",
    hint: "أجزاء النظام، وعلى أي جهاز أو خادم يعمل كل جزء.",
    nodes: [
      { type: "node", label: "عقدة (جهاز / خادم)", form: "node3d", fields: [NAME], defaults: { name: "خادم الويب" }, minW: 220, minH: 150, resizable: true },
      { type: "component", label: "مكوّن", form: "component", fields: [NAME], defaults: { name: "WebSite" }, minW: 130, minH: 50 },
      { type: "artifact", label: "ملف نشر (Artifact)", form: "compartments", stereotype: "«artifact»", fields: [NAME], defaults: { name: "app.dll" }, minW: 120, minH: 50 },
      { type: "database", label: "قاعدة بيانات", form: "cylinder", fields: [NAME], defaults: { name: "SchoolDB" }, minW: 100, minH: 70 },
      note,
      icon,
      text
    ],
    edges: [
      { type: "path", label: "اتصال", start: "none", end: "none", defaultLabel: "", hint: "اكتب البروتوكول عليه، مثل: HTTPS" },
      { type: "dependency", label: "اعتماد", dash: "dashed", start: "none", end: "open" }
    ]
  },
  {
    kind: "erd", label: "الكيانات والعلاقات (ERD)", group: "قواعد البيانات",
    hint: "الكيانات وصفاتها والعلاقات بينها (رموز تشن).",
    nodes: [
      { type: "entity", label: "كيان", form: "rect", fields: [NAME], defaults: { name: "الطالب" }, minW: 110, minH: 46 },
      { type: "weakEntity", label: "كيان ضعيف", form: "doubleRect", fields: [NAME], defaults: { name: "التابع" }, minW: 110, minH: 46 },
      { type: "attribute", label: "صفة", form: "ellipse", fields: [NAME], defaults: { name: "الاسم" }, minW: 90, minH: 40 },
      { type: "keyAttribute", label: "صفة مفتاح", form: "ellipse", underline: true, fields: [NAME], defaults: { name: "رقم الطالب" }, minW: 100, minH: 40 },
      { type: "multiAttribute", label: "صفة متعدّدة القيم", form: "doubleEllipse", fields: [NAME], defaults: { name: "الهاتف" }, minW: 90, minH: 40 },
      { type: "derivedAttribute", label: "صفة مشتقّة", form: "dashedEllipse", fields: [NAME], defaults: { name: "العمر" }, minW: 90, minH: 40 },
      { type: "relationship", label: "علاقة", form: "diamond", fields: [NAME], defaults: { name: "يسجّل" }, minW: 110, minH: 60 },
      { type: "identifyingRel", label: "علاقة معرِّفة", form: "doubleDiamond", fields: [NAME], defaults: { name: "يملك" }, minW: 110, minH: 60 },
      note,
      icon,
      text
    ],
    edges: [
      { type: "line", label: "خط", start: "none", end: "none", endLabels: true, hint: "اكتب التعدّدية على طرف الكيان: 1 أو N أو M" },
      { type: "total", label: "مشاركة كاملة", start: "none", end: "none", double: true, endLabels: true, hint: "كل كيان يجب أن يشارك في العلاقة" }
    ]
  },
  {
    kind: "dsd", label: "علاقات الجداول (DSD)", group: "قواعد البيانات",
    hint: "الجداول بحقولها ومفاتيحها، والعلاقات بينها كما في نافذة العلاقات في Access.",
    nodes: [
      { type: "table", label: "جدول", form: "compartments", minW: 150, minH: 70,
        fields: [{ ...NAME, label: "اسم الجدول" }, { key: "fields", label: "الحقول", lines: true, dir: "ltr",
          hint: "سطر لكل حقل. ابدأ بـ PK للمفتاح الأساسي و FK للمفتاح الأجنبي، مثل: PK StudentID : INT" }],
        defaults: { name: "Students", fields: "PK StudentID : INT\nName : VARCHAR(50)\nFK ClassID : INT" } },
      note,
      icon,
      text
    ],
    edges: [
      { type: "oneMany", label: "واحد ← متعدّد (1 — ∞)", start: "none", end: "none", endLabels: true, defaultFromLabel: "1", defaultToLabel: "∞", hint: "من المفتاح الأساسي إلى المفتاح الأجنبي" },
      { type: "oneOne", label: "واحد ← واحد (1 — 1)", start: "none", end: "none", endLabels: true, defaultFromLabel: "1", defaultToLabel: "1" },
      { type: "crow", label: "قدم الغراب", start: "bar", end: "crow", hint: "الطرف المتشعّب عند جهة «متعدّد»" }
    ]
  },
  {
    kind: "dfd", label: "تدفّق البيانات (DFD)", group: "تحليل النظم",
    hint: "كيف تنتقل البيانات بين الكيانات الخارجية والعمليات ومخازن البيانات.",
    nodes: [
      { type: "process", label: "عملية (دائرة)", form: "circle", fields: [{ key: "number", label: "الرقم", dir: "ltr" }, NAME], defaults: { number: "1.0", name: "تسجيل طالب" }, minW: 100, minH: 100 },
      { type: "processGS", label: "عملية (مستطيل)", form: "processGS", fields: [{ key: "number", label: "الرقم", dir: "ltr" }, NAME], defaults: { number: "1.0", name: "تسجيل طالب" }, minW: 120, minH: 80 },
      { type: "external", label: "كيان خارجي", form: "rect", fields: [NAME], defaults: { name: "الطالب" }, minW: 110, minH: 50 },
      { type: "store", label: "مخزن بيانات", form: "store", fields: [{ key: "number", label: "الرمز", dir: "ltr" }, NAME], defaults: { number: "D1", name: "ملف الطلاب" }, minW: 150, minH: 40 },
      note,
      icon,
      text
    ],
    edges: [
      { type: "flow", label: "تدفّق بيانات", start: "none", end: "arrow", defaultLabel: "بيانات", hint: "اكتب اسم البيانات على السهم" }
    ]
  },
  {
    // DG11 — who reports to whom in a company: people (a picture, a name, a position) and departments, joined by «يتبع لـ»
    kind: "orgChart", label: "الهيكل التنظيمي", group: "تحليل النظم",
    hint: "من يتبع لمن في الشركة: المدير في الأعلى ومن يتبعون له تحته، ومساعده بجانبه. «أضف تابعًا» يرسم شخصًا تحت المختار، و«أضف مساعدًا» بجانبه، و«رتّب الشجرة» يرتّب الهيكل.",
    nodes: [
      { type: "person", label: "شخص", form: "icon", fields: [NAME, { key: "details", label: "المنصب", hint: "مثل: مدير المبيعات" }, { key: "icon", label: "الصورة", choose: "icon" }],
        defaults: { icon: "employee", name: "اسم الموظف" }, minW: 72, minH: 90 },
      { type: "unit", label: "قسم / إدارة", form: "round", fields: [{ ...NAME, label: "اسم القسم" }], defaults: { name: "قسم المبيعات" }, minW: 130, minH: 46 },
      note,
      icon,
      text
    ],
    edges: [
      { type: "reports", label: "يتبع لـ", start: "none", end: "none", hint: "اسحب من المدير إلى من يتبع له مباشرة." },
      // DG12: the same line drawn dotted with an arrowhead; an assistant or adviser beside his manager
      { type: "reportsDotted", label: "يتبع لـ (منقّط بسهم)", dash: "dotted", start: "none", end: "arrow", hint: "الخط نفسه منقّطًا برأس سهم. اختر خطوط الهيكل كلها ثم هذا النوع لتصير منقّطة." },
      { type: "assists", label: "مساعد / مستشار", dash: "dotted", start: "none", end: "arrow", hint: "من المدير إلى مساعده أو مستشاره، يقف بجانبه لا تحته." }
    ]
  },
  {
    // DG12 — the plan of an administrative building, seen from above: the building, its rooms and corridor, doors and windows, furniture
    kind: "floorPlan", label: "مخطط مبنى إداري", group: "تحليل النظم",
    hint: "توزيع المكاتب في المبنى: ارسم «المبنى» ثم الغرف داخله، وضع الأبواب والنوافذ والأثاث، وارسم «مسار الحركة» من المدخل.",
    nodes: [
      { type: "building", label: "المبنى", form: "room", fields: [{ ...NAME, label: "اسم المبنى (اختياري)" }], defaults: {}, minW: 300, minH: 220, resizable: true },
      { type: "room", label: "غرفة / مكتب", form: "room", fields: [{ ...NAME, label: "اسم الغرفة", hint: "مثل: مكتب المدير، المحاسبة، الأرشيف" }],
        defaults: { name: "مكتب" }, minW: 120, minH: 100, resizable: true },
      // DG13: every piece but the door, the chair, the printer and the bathroom's can be resized; every piece but the windows (one
      // each way), the lift and the plant can be turned
      piece("wall", "جدار داخلي", 120, 8, { turn: true, stretch: [30, 8] }),
      piece("door", "باب", 50, 50, { turn: true }), piece("entrance", "المدخل الرئيسي", 100, 56, { name: "المدخل الرئيسي", turn: true, stretch: [70, 40] }),
      piece("windowH", "نافذة أفقية", 80, 10, { stretch: [30, 10] }), piece("windowV", "نافذة عمودية", 10, 80, { stretch: [10, 30] }),
      piece("desk", "مكتب وحاسوب", 110, 80, { turn: true, stretch: [90, 70] }), piece("chair", "كرسي", 30, 30, { turn: true }),
      piece("reception", "مكتب استقبال", 140, 70, { name: "الاستقبال", turn: true, stretch: [100, 60] }),
      piece("meeting", "طاولة اجتماعات", 150, 90, { turn: true, stretch: [90, 70] }), piece("waiting", "مقاعد انتظار", 110, 44, { turn: true, stretch: [40, 40] }),
      piece("sofa", "كنبة", 100, 46, { turn: true, stretch: [60, 40] }), piece("coffee", "طاولة صغيرة", 60, 34, { turn: true, stretch: [40, 24] }),
      piece("cabinet", "خزانة ملفات", 44, 80, { turn: true, stretch: [34, 50] }), piece("shelves", "رفوف الأرشيف", 120, 80, { turn: true, stretch: [60, 60] }),
      piece("printer", "طابعة", 46, 40, { turn: true }), piece("stairs", "درج", 80, 120, { turn: true, stretch: [50, 60] }),
      piece("elevator", "مصعد", 70, 70, { stretch: [50, 50] }), piece("toilet", "مرحاض", 36, 48, { turn: true }), piece("sink", "مغسلة", 50, 36, { turn: true }),
      // DG17: a bed seen from above, its head against the wall (wider than 100 px: two pillows, a double bed)
      piece("bed", "سرير", 70, 110, { turn: true, stretch: [50, 80] }),
      piece("plant", "نبتة", 36, 44, { stretch: [24, 30] }), piece("hedge", "شجيرات", 120, 34, { turn: true, stretch: [40, 24] }),
      note,
      icon,
      text
    ],
    edges: [
      { type: "walk", label: "مسار الحركة", dash: "dashed", start: "none", end: "arrow", color: "#2563eb", hint: "كيف يتحرّك الزائر: من المدخل إلى الاستقبال ثم إلى المكتب" }
    ]
  },
  {
    kind: "topology", label: "طوبولوجيا الشبكة", group: "الشبكات",
    hint: "أجهزة الشبكة والكوابل بينها، مع العناوين والمنافذ.",
    nodes: [
      device("router", "راوتر", "R1"), device("switch", "سويتش", "SW1"), device("hub", "Hub", "Hub1"), device("pc", "حاسوب", "PC1"),
      device("laptop", "لابتوب", "Laptop1"), device("server", "سيرفر", "Server1"), device("ap", "نقطة وصول", "AP1"), device("printer", "طابعة", "Printer1"),
      device("phone", "هاتف", "Phone1"), device("tablet", "جهاز لوحي", "Tablet1"), device("firewall", "جدار ناري", "FW1"), device("cloud", "الإنترنت", "Internet"),
      { type: "zone", label: "منطقة (LAN / VLAN)", form: "container", fields: [NAME], defaults: { name: "VLAN 10" }, minW: 280, minH: 200, resizable: true },
      note,
      icon,
      text
    ],
    edges: [
      { type: "copper", label: "كابل نحاسي", start: "none", end: "none", endLabels: true, hint: "اكتب المنفذ على كل طرف، مثل: Fa0/1" },
      { type: "cross", label: "كابل متقاطع", dash: "dashed", start: "none", end: "none", endLabels: true },
      { type: "fiber", label: "ألياف ضوئية", start: "none", end: "none", endLabels: true, color: "#d97706" },
      { type: "serial", label: "تسلسلي (WAN)", start: "none", end: "none", endLabels: true, color: "#dc2626", zigzag: true },
      { type: "wireless", label: "لاسلكي", dash: "dotted", start: "none", end: "none", color: "#2563eb" }
    ]
  },
  {
    // DG6 — the flowchart of a program (the symbols taught with algorithms): start, input, process, decision, output, end
    kind: "flowchart", label: "مخطط التدفّق (Flowchart)", group: "البرمجة",
    hint: "خطوات الخوارزمية بالترتيب: ابدأ، أدخل، عالج، قرّر، أخرج، انتهِ.",
    nodes: [
      { type: "start", label: "بداية", form: "terminal", fields: [NAME], defaults: { name: "ابدأ" }, minW: 100, minH: 44 },
      { type: "io", label: "إدخال / إخراج", form: "parallelogram", fields: [{ ...NAME, label: "النص", hint: "مثل: أدخل a, b — أو: اطبع المعدل" }], defaults: { name: "أدخل a, b" }, minW: 130, minH: 46 },
      { type: "process", label: "معالجة", form: "rect", fields: [{ ...NAME, label: "العملية", hint: "مثل: avg = (a + b) / 2" }], defaults: { name: "avg = (a + b) / 2" }, minW: 130, minH: 46 },
      { type: "decision", label: "قرار", form: "diamond", fields: [{ ...NAME, label: "السؤال", hint: "سؤال جوابه نعم أو لا، مثل: avg >= 50 ؟" }], defaults: { name: "avg >= 50 ؟" }, minW: 120, minH: 70 },
      { type: "subroutine", label: "دالة جاهزة", form: "subroutine", fields: [{ ...NAME, label: "الدالة", hint: "عملية مشروحة في مخطط آخر، مثل: Sort(list)" }], defaults: { name: "Sort(list)" }, minW: 130, minH: 46 },
      { type: "connector", label: "موصل", form: "ellipse", fields: [{ ...NAME, label: "الرمز", hint: "حرف أو رقم يصل جزأين من المخطط، مثل: A" }], defaults: { name: "A" }, minW: 40, minH: 40 },
      { type: "end", label: "نهاية", form: "terminal", fields: [NAME], defaults: { name: "انتهِ" }, minW: 100, minH: 44 },
      note,
      icon,
      text
    ],
    edges: [
      { type: "flow", label: "خط اتجاه", start: "none", end: "arrow", hint: "بعد القرار اكتب على كل سهم: نعم أو لا" }
    ]
  }
] satisfies KindSpec[]);

export const isDiagramKind = (v: unknown): v is DiagramKind => typeof v === "string" && (DIAGRAM_KINDS as readonly string[]).includes(v);

export function kindSpec(kind: DiagramKind): KindSpec {
  const k = DIAGRAM_CATALOG.find(c => c.kind === kind);
  if (!k) throw new Error("diagram kind without a catalog entry: " + kind);
  return k;
}
export const nodeSpec = (kind: DiagramKind, type: string): NodeSpec | undefined => kindSpec(kind).nodes.find(n => n.type === type);
export const edgeSpec = (kind: DiagramKind, type: string): EdgeSpec | undefined => kindSpec(kind).edges.find(e => e.type === type);

/** The fill colours a learner may give a component (pastel, readable on paper, the same in a light or a dark app). */
export const DIAGRAM_COLORS = Object.freeze({
  none: { label: "بلا لون", fill: "#ffffff" },
  blue: { label: "أزرق", fill: "#dbeafe" },
  green: { label: "أخضر", fill: "#dcfce7" },
  yellow: { label: "أصفر", fill: "#fef9c3" },
  orange: { label: "برتقالي", fill: "#ffedd5" },
  rose: { label: "وردي", fill: "#ffe4e6" },
  violet: { label: "بنفسجي", fill: "#ede9fe" },
  gray: { label: "رمادي", fill: "#f1f5f9" }
} as const);
export type DiagramColor = keyof typeof DIAGRAM_COLORS;
export const DIAGRAM_COLOR_IDS = Object.keys(DIAGRAM_COLORS) as DiagramColor[];
