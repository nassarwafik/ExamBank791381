// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, within } from "@testing-library/react";
import TeacherMessagesPage from "./TeacherMessagesPage";
import type { TeacherMessagesClient } from "./messagesClient";
import type { Classroom } from "../students/types";

// MC1 (owner request 2026-12-17) — before a class is chosen, every ACTIVE class is a toned card; its grade (cover) and student
// count come from data-* attributes drawn by CSS, so the button's text and accessible name stay the class name.
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const cls = (classId: string, name: string, over: Partial<Classroom> = {}): Classroom => ({ classId, name, grade: "11", schoolYear: "2026", active: true, studentCount: 3, createdAt: "", ...over });
function client(classes: Classroom[]): TeacherMessagesClient {
  const none = vi.fn(async () => { throw new Error("not used"); });
  return {
    listClasses: vi.fn(async () => classes), listStudents: vi.fn(async () => []), getDirect: none, getAnnouncements: none, sendDirect: none,
    sendAnnouncement: none, getClassUnread: vi.fn(async () => ({ totalUnread: 0, capped: false, byStudent: {} })), markDirectRead: none
  } as unknown as TeacherMessagesClient;
}

describe("MC1 — the class cards of the start state", () => {
  it("every active class is offered (no cut at eight), each with a tone, its grade and its student count; archived classes are not", async () => {
    const list = Array.from({ length: 10 }, (_, i) => cls("c" + i, "صف " + i, { grade: String(i + 1), studentCount: i }));
    render(<TeacherMessagesPage token="t" client={client([...list, cls("old", "صف قديم", { active: false, status: "archived" })])} />);
    const picks = within(await screen.findByRole("group", { name: "صفوفك" })).getAllByRole("button");
    expect(picks.map(b => b.textContent)).toEqual(list.map(c => c.name));
    expect(picks.every(b => !!b.getAttribute("data-tone"))).toBe(true);
    expect(picks.map(b => b.getAttribute("data-cover")).slice(0, 3)).toEqual(["1", "2", "3"]);
    expect(picks.map(b => b.getAttribute("data-meta")).slice(0, 4)).toEqual(["لا طلاب بعد", "طالب واحد", "طالبان", "3 طلاب"]);
    expect(picks[9].getAttribute("data-meta")).toBe("9 طلاب");
  });
  it("the count's plural and a missing grade", async () => {
    render(<TeacherMessagesPage token="t" client={client([cls("a", "أ", { studentCount: 11, grade: "" }), cls("b", "ب", { studentCount: 25 })])} />);
    const picks = within(await screen.findByRole("group", { name: "صفوفك" })).getAllByRole("button");
    expect(picks.map(b => b.getAttribute("data-meta"))).toEqual(["11 طالبًا", "25 طالبًا"]);
    expect(picks[0].getAttribute("data-cover")).toBe("•");
    expect(screen.getByRole("button", { name: "أ" })).toBe(picks[0]);
  });
});
