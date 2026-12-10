import { describe, expect, it } from "vitest";
import { consoleInput, consoleLines, echoSegments, outputChanged, readAt } from "./csharpConsole";
import { bookDeviceRunner, plainDeviceRunner, readLabInteractive } from "./deviceCSharpLab";

// L3 (docs/enterprise-csharp-lab-live-plan.md §4; owner decisions 2026-12-10) — the interactive console: the pure parts.

describe("L3 — the console's input, its echo, a replay's answer, where it exists", () => {
  it("a replay's input: the box's lines, then each line typed — every line ended", () => {
    expect(consoleInput("", [])).toBe("");
    expect(consoleInput("", ["Ali", "17"])).toBe("Ali\n17\n");
    expect(consoleInput("3", ["x"])).toBe("3\nx\n");
    expect(consoleInput("3\n", ["x"])).toBe("3\nx\n");
    expect(consoleInput("", [""])).toBe("\n");                                  // an empty line is a line
    expect(consoleLines("a\r\nb\n", ["c"])).toEqual(["a", "b", "c"]);
    expect(consoleLines("", [])).toEqual([]);
  });

  it("each line read is echoed where the program read it, as a terminal shows it", () => {
    const out = "Name? Hello Ali\nAge? 17 next year\n";
    expect(echoSegments(out, [6, 21], ["Ali", "16"])).toEqual([
      { text: "Name? ", typed: false }, { text: "Ali\n", typed: true }, { text: "Hello Ali\nAge? ", typed: false }, { text: "16\n", typed: true },
      { text: "17 next year\n", typed: false },
    ]);
    expect(echoSegments("", [0], ["x"])).toEqual([{ text: "x\n", typed: true }]);
    expect(echoSegments("abc", [], ["x"])).toEqual([{ text: "abc", typed: false }]);   // no places: the output alone
    expect(echoSegments("", [], [])).toEqual([]);
  });

  it("the lab's places are taken only when exact: whole, never going back, within the output, one per line read", () => {
    expect(readAt([0, 4, 4], 10, 3)).toEqual([0, 4, 4]);
    for (const [v, len, read] of [[[0, 4], 10, 3], [[5, 2], 10, 2], [[0, 11], 10, 2], [[1.5], 10, 1], [[-1], 10, 1], ["0", 10, 1], [null, 10, 0]] as const)
      expect(readAt(v, len, read)).toEqual([]);
  });

  it("a replay's answer: «awaiting-input» is a run that waits; a finished run is a run; anything else is read like a run", () => {
    const waiting = readLabInteractive({ status: "awaiting-input", stdout: "Name? ", stderr: "", compileMs: 40, runMs: 2, input: { lines: 0, read: 0, missed: 0, chars: false, at: [] } });
    expect(waiting).toMatchObject({ waiting: true, at: [], result: { status: "success", stdout: "Name? ", compileMs: 40, durationMs: 2 } });
    const done = readLabInteractive({ status: "success", stdout: "Name? Hi Ali\n", stderr: "", runMs: 1, input: { lines: 1, read: 1, missed: 0, chars: false, at: [6] } });
    expect(done).toMatchObject({ waiting: false, at: [6], result: { status: "success", input: { lines: 1, read: 1 } } });
    expect(readLabInteractive({ status: "runtime-error", stdout: "", stderr: "boom" })).toMatchObject({ waiting: false, at: [], result: { status: "runtime-error" } });
    expect(readLabInteractive("junk").waiting).toBe(false);
    expect(readLabInteractive({ status: "awaiting-input", stdout: "x", input: { lines: 1, read: 1, missed: 0, chars: false, at: [9] } }).at).toEqual([]);   // past the output
  });

  it("a replay that printed something else before the new line: the program changed between runs", () => {
    expect(outputChanged("Guess: ", "Guess: Too high\nGuess: ")).toBe(false);
    expect(outputChanged("Roll 4\nAgain? ", "Roll 2\nAgain? y\n")).toBe(true);
  });

  it("where the console is: wherever this device runs the program — the offline lab page and the book (running is allowed there)", () => {
    expect(typeof plainDeviceRunner().interactive).toBe("function");
    expect(typeof bookDeviceRunner("899271d", {}, {}).interactive).toBe("function");
    expect(typeof bookDeviceRunner("899271d", {}, { visual: true }).interactive).toBe("function");
  });
});
