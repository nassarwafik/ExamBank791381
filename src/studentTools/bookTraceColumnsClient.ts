import { readBookTraceColumns, type BookTraceColumns, type TraceTableSpec } from "./traceTableSpec";

// Visual lab V27b (docs/enterprise-csharp-book-trace-columns.md §2) — the TEACHER's reader: keep the trace-table columns with a book's C#
// example for one of the teacher's classes. Presentation only: the server checks the teacher, the class, the book, the example and the
// columns (manage-classrooms setLearningTraceColumns, capability learning.module.release) and keeps them. Uses the reader's session
// headers, as the book's run does; nothing about a student is read or sent.

/** A class of the teacher that has this book: its name, and the columns it keeps with the example (null: none). */
export type KeepClass = { classId: string; name: string; kept: TraceTableSpec[] | null };
export type ColumnsKeeper = {
  /** The teacher's active classes that have this book attached, each with what it keeps for `example`. */
  classes(example: string, signal?: AbortSignal): Promise<KeepClass[]>;
  /** Keep (`specs`) or drop (`null`) the example's columns for a class; throws with the server's message on a refusal. */
  keep(classId: string, example: string, specs: TraceTableSpec[] | null): Promise<void>;
};

const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function bookColumnsKeeper(courseId: string, headers: Record<string, string>): ColumnsKeeper {
  const call = async (init?: RequestInit) => {
    const res = await fetch("/api/classrooms", { ...init, headers: { ...headers, ...(init?.body ? { "Content-Type": "application/json" } : {}) } });
    let body: unknown = null;
    try { body = await res.json(); } catch { body = null; }
    if (!res.ok || !record(body) || body.ok !== true) throw new Error(record(body) && typeof body.error === "string" ? body.error : "تعذّر الاتصال الآن. حاول مرة أخرى.");
    return body;
  };
  return {
    async classes(example, signal) {
      const body = await call({ signal });
      const list = Array.isArray(body.classes) ? body.classes : [];
      const out: KeepClass[] = [];
      for (const c of list) {
        if (!record(c) || typeof c.classId !== "string" || c.status === "archived" || c.active === false) continue;
        const entry = Array.isArray(c.learningMaterials) ? c.learningMaterials.find(e => record(e) && e.courseId === courseId) : undefined;
        if (!record(entry)) continue;
        const kept: BookTraceColumns | null = entry.traceColumns === undefined ? null : readBookTraceColumns(entry.traceColumns);
        out.push({ classId: c.classId, name: typeof c.name === "string" && c.name ? c.name : c.classId, kept: kept?.[example] ?? null });
      }
      return out;
    },
    async keep(classId, example, specs) {
      await call({ method: "POST", body: JSON.stringify({ action: "setLearningTraceColumns", classId, courseId, example, specs }) });
    },
  };
}
