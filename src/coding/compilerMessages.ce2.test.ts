import { describe, expect, it } from "vitest";
import { COMPILER_MESSAGES_MAX, compilerMessagesOf, markEnd, offsetOf } from "./compilerMessages";

// CE2 (docs/enterprise-csharp-editor-review-ce.md §13) — the compiler's messages read from the text both C# runners return (the lab:
// Roslyn's Diagnostic text; the Runner: csc), only the learner's Program.cs, never guessed.

describe("CE2 — compiler messages", () => {
  it("reads each Program.cs(line,col): error|warning CODE: text line — the lab's and the Runner's form alike", () => {
    const stderr = "Program.cs(3,9): error CS1002: ; expected\r\nProgram.cs(12,17): warning CS0168: The variable 'x' is declared but never used\n";
    expect(compilerMessagesOf(stderr)).toEqual([
      { line: 3, column: 9, severity: "error", code: "CS1002", message: "; expected" },
      { line: 12, column: 17, severity: "warning", code: "CS0168", message: "The variable 'x' is declared but never used" },
    ]);
  });
  it("leaves out what is not placed in the learner's program: the book's classes, no position, any other text; a repeat once", () => {
    const stderr = ["CourseLibrary.cs(4,2): error CS0101: duplicate", "Program.cs: error LAB0001: 'System.Net' is not part of the C# lab",
      "Build FAILED.", "Program.cs(0,1): error CS1002: zero", "Program.cs(2,1): error CS1002: ; expected", "Program.cs(2,1): error CS1002: ; expected"].join("\n");
    expect(compilerMessagesOf(stderr)).toEqual([{ line: 2, column: 1, severity: "error", code: "CS1002", message: "; expected" }]);
    expect(compilerMessagesOf("")).toEqual([]);
  });
  it("reads at most COMPILER_MESSAGES_MAX", () => {
    const many = Array.from({ length: COMPILER_MESSAGES_MAX + 10 }, (_, i) => "Program.cs(" + (i + 1) + ",1): error CS1002: x").join("\n");
    expect(compilerMessagesOf(many)).toHaveLength(COMPILER_MESSAGES_MAX);
  });
  it("offsetOf: the text offset of a 1-based (line, column), clamped to the program", () => {
    const src = "ab\ncdef\n";
    expect([offsetOf(src, 1, 1), offsetOf(src, 2, 3), offsetOf(src, 2, 99), offsetOf(src, 99, 1), offsetOf(src, 0, 0)]).toEqual([0, 5, 7, 8, 0]);
  });
  it("markEnd: the word starting at the column, else one character; past the line's end its last character", () => {
    expect(markEnd("    int x = 1", 5)).toEqual({ start: 5, end: 8 });
    expect(markEnd("    x = y;", 7)).toEqual({ start: 7, end: 8 });
    expect(markEnd("int x = 1", 40)).toEqual({ start: 9, end: 10 });
    expect(markEnd("", 3)).toEqual({ start: 1, end: 1 });
    expect(markEnd("    int عدد = 1", 9)).toEqual({ start: 9, end: 12 });
  });
});
