// BGR33 — «جديد منذ زيارتك»: the pure part (design record §47). What the device keeps is validated on read; a student counts when its
// record revision moved; a student new to the scope counts once it has a change.
import { describe, it, expect } from "vitest";
import { MAX_SEEN, changedSince, parseSeen, revsOf, seenKey } from "./bagrutSeen";
import type { BagrutHomeroom } from "./bagrutApi";

const room = (classId: string, revs: Record<string, number>) => ({ classId, name: classId, students: Object.entries(revs).map(([userId, rev]) => ({ userId, displayName: "", classId, record: { rev }, results: null })) }) as unknown as BagrutHomeroom;

describe("BGR33 what the device saw", () => {
  it("a scope has its own key: the layer and each class apart", () => {
    expect(seenKey({ cohortId: "bc_1", scope: "layer" })).toBe("bagrutSeen:bc_1|layer");
    expect(seenKey({ cohortId: "bc_1", scope: "homeroom", classId: "cA" })).toBe("bagrutSeen:bc_1|class:cA");
  });
  it("only a map of ids to whole non-negative numbers is trusted", () => {
    expect(parseSeen({ s101: 2, s102: 0 })).toEqual({ s101: 2, s102: 0 });
    for (const bad of [null, [], "x", 3, { s101: -1 }, { s101: 1.5 }, { s101: "2" }, { "a b": 1 }, { ["x".repeat(65)]: 1 }]) expect(parseSeen(bad)).toBeNull();
    expect(parseSeen(Object.fromEntries(Array.from({ length: MAX_SEEN + 1 }, (_, i) => ["s" + i, 1])))).toBeNull();
  });
  it("a student counts when its revision moved; a new student once it has a change; a student gone is not counted", () => {
    const now = revsOf([room("cA", { s101: 3, s102: 1, s103: 0 }), room("cB", { s201: 5 })]);
    expect(now).toEqual({ s101: 3, s102: 1, s103: 0, s201: 5 });
    expect(changedSince({ s101: 3, s102: 0, s201: 5, gone: 9 }, now)).toEqual(["s102"]);
    expect(changedSince({}, now)).toEqual(["s101", "s102", "s201"]);
    expect(changedSince(now, now)).toEqual([]);
  });
});
