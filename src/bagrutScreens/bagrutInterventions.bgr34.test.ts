// BGR34 — the pure part (design record §48): the school's day is Asia/Jerusalem's, never UTC's; a follow-up is due when it is open and its
// day has come.
import { describe, it, expect } from "vitest";
import { dueFollowUps, schoolDay } from "./bagrutInterventions";
import type { BagrutHomeroom } from "./bagrutApi";

describe("BGR34 the school's day and the due follow-ups", () => {
  it("between midnight and 02:00 at school the UTC day is still yesterday — the school's day is today", () => {
    expect(schoolDay(Date.UTC(2026, 11, 2, 22, 30))).toBe("2026-12-03");      // 00:30 at school (winter, UTC+2)
    expect(schoolDay(Date.UTC(2026, 11, 2, 21, 30))).toBe("2026-12-02");
  });
  it("open, with a follow-up day today or before; oldest first", () => {
    const iv = (interventionId: string, followUp: string | null, status = "open") => ({ interventionId, type: "meeting", date: "2026-01-01", followUp, status, createdAt: "", createdBy: "" });
    const rooms = [{ classId: "cA", name: "", students: [
      { userId: "s1", displayName: "ب", classId: "cA", results: null, record: { rev: 1, interventions: [iv("a", "2026-12-02"), iv("b", "2026-12-03"), iv("c", "2026-12-01", "done"), iv("d", null)] } },
      { userId: "s2", displayName: "أ", classId: "cA", results: null, record: { rev: 0 } }
    ] }] as unknown as BagrutHomeroom[];
    expect(dueFollowUps(rooms, "2026-12-02").map(d => d.intervention.interventionId)).toEqual(["a"]);
    expect(dueFollowUps(rooms, "2026-12-03").map(d => d.intervention.interventionId)).toEqual(["a", "b"]);
  });
});
