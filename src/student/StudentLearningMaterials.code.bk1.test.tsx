// @vitest-environment happy-dom
// BK1 (owner decision 2026-12-14) — a book's card names the book by its number: its id, unless the catalog gives it another (`code`):
// «899271 حلول امتحانات بجروت مبنى المعطيات» (id 9899271) reads «كتاب 899271»; every other book still reads its id.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import StudentLearningMaterials, { type StudentLearningCourse } from "./StudentLearningMaterials";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const course = (courseId: string, title: string): StudentLearningCourse => ({ courseId, title, modules: [{ moduleId: courseId + "-m01", title: "الوحدة", order: 1 }] });

describe("BK1 — the book's number on the student's card", () => {
  it("9899271 reads «كتاب 899271»; 899271b and 791381 read their ids", async () => {
    const list = [course("9899271", "899271 حلول امتحانات بجروت مبنى المعطيات"), course("899271b", "899271 حلول امتحانات بجروت الموديلات الحسابية"), course("791381", "شبكات الاتصال")];
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => ({ status: 200, ok: true, json: async () => ({ ok: true, materials: list }) } as Response));
    render(<StudentLearningMaterials token="t" onOpen={vi.fn()} />);
    await screen.findByRole("heading", { name: "899271 حلول امتحانات بجروت مبنى المعطيات" });
    const metas = [...document.querySelectorAll(".eb-sp-learning-meta")].map(p => p.textContent);
    expect(metas).toEqual(["كتاب 899271", "كتاب 899271b", "كتاب 791381"]);
  });
});
