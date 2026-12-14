// Phase T7 — the student tools offered in each course's book (learning materials), by the owner's decision: a FIXED set per course,
// defined here in code (since T11 the class's teacher may choose another set). Phase T14: compiled into the shared server build too,
// so the C# run route reads the SAME built-in set the reader shows. Learning is practice, not an exam, so the working is on
// (conversion steps, subnetting, plot analysis …). Every set is an ordinary StudentToolsSpecV1: the reader hands it to the same
// StudentToolDock the exam uses, which re-projects it (an invalid set would simply render nothing; a test pins every set as valid).
// A course without an entry shows no tools.

import type { StudentToolsSpecV1 } from "./studentToolsSpec";

const calculator = { id: "calculator", variant: "scientific", angleUnit: "deg" } as const;
const scratchPad = { id: "scratchPad", drawing: true } as const;
const allBases = { id: "baseConverter", bases: [2, 8, 10, 16], showSteps: true } as const;
// Phase T14 — the C# editor, with running on, in the books that teach C# programming (owner decision: a book is practice).
const csharpEditor = { id: "csharpEditor", allowRun: true } as const;
// DG1 — the diagram editor, in the books whose projects draw diagrams (UML, ERD, DSD, DFD, topology)
const diagramEditor = { id: "diagramEditor" } as const;

// أسس علم الحاسوب (899371) — BGB-C1: the same set in its Bagrut solutions book 899371b
const CSHARP_BASICS: StudentToolsSpecV1 = {
  version: 1,
  tools: [
    { ...allBases, bases: [...allBases.bases] },
    { id: "asciiTable", range: "full" },
    { id: "truthTable", maxVariables: 6 },
    { id: "bitwiseCalculator", width: 8 },
    { id: "unitConverter", categories: ["data", "dataRate"] },
    { ...calculator },
    { ...scratchPad },
    { ...csharpEditor },
    { ...diagramEditor }
  ]
};

const NETWORKS: StudentToolsSpecV1 = {
  version: 1,
  tools: [
    { id: "ipv4Calculator", showBinary: true, allowSubnetting: true },
    { ...allBases, bases: [...allBases.bases] },
    { id: "bitwiseCalculator", width: 32 },
    { id: "unitConverter", categories: ["data", "dataRate"] },
    { ...calculator },
    { ...scratchPad },
    // N1 (owner decision 2026-11-26) — «مختبر الشبكات»: the learner builds and tests a network with the course's simulator
    { id: "networkLab" },
    // DG1 (owner request 2026-11-27) — «محرّر المخططات»: the project book's diagrams (here above all the network topology)
    diagramEditor
  ]
};

/** courseId → the tools its book offers. */
// الأتمتة — AUTO-A4: the automata lab first, with the course's four machines (shared by 899271b, BGB-A1)
const AUTOMATA: StudentToolsSpecV1 = {
  version: 1,
  tools: [{ id: "automataLab", kinds: ["DFA", "NFA", "PDA", "TM"] }, { ...scratchPad }, { ...allBases, bases: [...allBases.bases] }, { ...calculator }]
};

// مبنى المعطيات — RT1 (owner request 2026-12-02): «محرّر زمن التشغيل» after the C# editor (the chapter «تحليل نجاعة الألغوريثمات»);
// BGB-D1: shared by its Bagrut book 9899271
const DATA_STRUCTURES: StudentToolsSpecV1 = {
  version: 1,
  tools: [{ ...calculator }, { ...allBases, bases: [...allBases.bases] }, { id: "bitwiseCalculator", width: 32 }, { ...scratchPad }, { ...csharpEditor }, { id: "runtimeEditor" }, { ...diagramEditor }]
};

export const COURSE_STUDENT_TOOLS: Readonly<Record<string, StudentToolsSpecV1>> = Object.freeze({
  // شبكات الاتصال and its summary sheets
  "791381": NETWORKS,
  "791381s": NETWORKS,
  // BGB1 — «791381 حلول امتحانات بجروت»: the same tools, «مختبر الشبكات» above all, to try a question's network
  "791381b": NETWORKS,
  // أسس علم الحاسوب
  "899371": CSHARP_BASICS,
  // الأتمتة — AUTO-A4: the automata lab first, with the course's four machines
  "899271": AUTOMATA,
  // مبنى المعطيات — RT1 (owner request 2026-12-02): «محرّر زمن التشغيل» after the C# editor (the chapter «تحليل نجاعة الألغوريثمات»)
  "899271d": DATA_STRUCTURES,
  // أنظمة محوسبة (HW-A2) — units of data (Bit / Byte / KB / MB) and the hexadecimal of a MAC address
  "791283": {
    version: 1,
    tools: [{ id: "unitConverter", categories: ["data"] }, { ...allBases, bases: [...allBases.bases] }, { ...calculator }, { ...scratchPad }, { id: "networkLab" }, { ...diagramEditor }]
  },
  // 883589W (WL) — the project's languages: the course's three editors as FREE editors (owner request 2026-12-01: the SQL, XML and
  // HTML + CSS editors in the book's tool bar too, not only inside the lessons), then the diagram editor for the book's ERD / DFD, a
  // scratch pad and a calculator. WL-R (owner request 2026-12-01) — «محرّر Regex» after the three editors (chapter 6.1, validation).
  "883589w": {
    version: 1,
    tools: [{ id: "sqlEditor" }, { id: "xmlEditor" }, { id: "webEditor" }, { id: "regexEditor" }, { ...diagramEditor }, { ...scratchPad }, { ...calculator }]
  },
  // BGB-C1 — «899371 حلول امتحانات بجروت»: the tools of 899371, the C# editor among them — «افتح في محرر C#» under every program
  "899371b": CSHARP_BASICS,
  // BGB-A1 — «899271 حلول امتحانات بجروت»: the same tools as الأتمتة, «مختبر الآلات» above all, to build and run a question's machine
  "899271b": AUTOMATA,
  // BGB-D1 — «9899271 امتحانات بجروت مبنى المعطيات»: the tools of مبنى المعطيات (899271d) — the same set: the C# editor that runs
  // (with the book's classes, course-library.js) offers «افتح في محرر C#» under every worked program
  "9899271": DATA_STRUCTURES
});

/** The book's tools, or undefined (an own property only: "toString" is not a course). */
export function courseStudentTools(courseId: string): StudentToolsSpecV1 | undefined {
  return Object.prototype.hasOwnProperty.call(COURSE_STUDENT_TOOLS, courseId) ? COURSE_STUDENT_TOOLS[courseId] : undefined;
}
