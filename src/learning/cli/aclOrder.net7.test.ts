// NET7 — a router stops at the first line that matches, so «permit any» before a «deny» blocks nothing. A goal can now ask for the order
// (`after`); a condition without it means exactly what it meant.
import { describe, expect, it } from "vitest";
import { readCliExerciseConfig } from "./config";
import { createSession, conditionMet, goalStatus, submitCommand } from "./exercise";
import type { CliExerciseConfig, CliStateCondition } from "./types";

const DENY = "deny 172.16.0.0 0.0.255.255", LAN = "deny 192.168.1.0 0.0.0.255";
const permit = (after?: unknown) => ({ kind: "acl", number: 25, prop: "entry", value: "permit any", ...(after === undefined ? {} : { after }) });
const task = (condition: unknown) => ({ kind: "task", device: "router", startMode: "global", goals: [{ id: "deny", label: "d", condition: { kind: "acl", number: 25, prop: "entry", value: DENY } }, { id: "permit", label: "p", condition }] });
const read = (condition: unknown) => readCliExerciseConfig(task(condition));
const drive = (ex: CliExerciseConfig, ...lines: string[]) => lines.reduce((s, l) => submitCommand(ex, s, "access-list 25 " + l), createSession(ex));

describe("the order of the lines of an access list", () => {
  it("the right order completes the task; the wrong one never does, whatever is added later", () => {
    const ex = read(permit([DENY]))!;
    expect(drive(ex, DENY, "permit any").completed).toBe(true);
    const wrong = drive(ex, "permit any", DENY);
    expect([wrong.completed, goalStatus(ex, wrong.state).map(g => g.met)]).toEqual([false, [true, false]]);
    expect(drive(ex, "permit any", DENY, "permit any").completed).toBe(false);
  });
  it("every line named must be there, and stand first", () => {
    const c = read(permit([DENY, LAN]))!.goals![1].condition as CliStateCondition, ex = read(permit([DENY, LAN]))!;
    const met = (...lines: string[]) => conditionMet(drive(ex, ...lines).state, c);
    expect([met(DENY, LAN, "permit any"), met(LAN, DENY, "permit any"), met(DENY, "permit any", LAN), met(DENY, "permit any"), met(DENY, LAN)]).toEqual([true, true, false, false, false]);
  });
  it("without `after` nothing changes: the condition is read as it was, and the place of the line is free", () => {
    const ex = read(permit())!;
    expect(ex.goals![1].condition).toEqual({ kind: "acl", number: 25, prop: "entry", value: "permit any" });
    expect(drive(ex, "permit any", DENY).completed).toBe(true);
  });
  it("a line the learner could never type is refused, like any other value", () => {
    expect(read(permit([DENY]))!.goals![1].condition).toEqual(permit([DENY]));
    for (const after of [[], DENY, ["deny 172.16.0.0"], ["deny tcp any any eq 80"], ["permit any"], [DENY, 5], null]) expect(read(permit(after)), JSON.stringify(after)).toBeNull();
    expect(read({ kind: "acl", number: 25, prop: "count", value: 2, after: [DENY] })).toBeNull();
  });
});
