import { describe, expect, it } from "vitest";
import { checkDelay, errorCount, LIVE_CHECK_MS, LIVE_CHECK_SLOW_MS, SLOW_CHECK_MS } from "./csharpLiveCheck";
import { bookDeviceRunner, plainDeviceRunner, readLabCheck } from "./deviceCSharpLab";

// L1 (docs/enterprise-csharp-lab-live-plan.md §2; owner decision 2026-12-10) — the compile errors while writing: the pure parts.

describe("L1 — a check's answer, the count, where a check exists", () => {
  it("a check's answer is read strictly: no error, the compiler's text, or null for anything else", () => {
    expect(readLabCheck({ status: "success", stdout: "", stderr: "", compileMs: 30 })).toEqual({ errors: "" });
    expect(readLabCheck({ status: "compile-error", stderr: "Program.cs(5,18): error CS1002: ; expected" })).toEqual({ errors: "Program.cs(5,18): error CS1002: ; expected" });
    expect(readLabCheck({ status: "compile-error", stderr: "x".repeat(40_000) })!.errors.length).toBe(16 * 1024);   // capped
    for (const junk of [null, undefined, "ok", [], {}, { status: "runtime-error", stderr: "" }, { status: "compile-error" }, { status: "timeout" }])
      expect(readLabCheck(junk)).toBeNull();
  });

  it("the status bar's count, in Arabic number agreement; the check 600 ms after the last keystroke", () => {
    expect([0, 1, 2, 3, 10, 11, 25].map(errorCount)).toEqual(["لا أخطاء", "خطأ واحد", "خطآن", "3 أخطاء", "10 أخطاء", "11 خطأً", "25 خطأً"]);
    expect(LIVE_CHECK_MS).toBe(600);
  });

  it("where the lab can check: the offline lab page; the book only where the visual run is (the teacher, a class the teacher allowed)", () => {
    expect(typeof plainDeviceRunner().check).toBe("function");
    expect(typeof bookDeviceRunner("899271d", {}, { visual: true }).check).toBe("function");
    expect(bookDeviceRunner("899271d", {}, {}).check).toBeUndefined();
    expect(bookDeviceRunner("899271d", {}, { visual: false }).check).toBeUndefined();
  });

  it("review fix (plan §2): after a check slower than 300 ms the next waits 1.2 s; otherwise (or before any) 600 ms", () => {
    expect([SLOW_CHECK_MS, LIVE_CHECK_MS, LIVE_CHECK_SLOW_MS]).toEqual([300, 600, 1200]);
    expect(checkDelay(null)).toBe(600);
    expect(checkDelay(40)).toBe(600);
    expect(checkDelay(300)).toBe(600);
    expect(checkDelay(301)).toBe(1200);
    expect(checkDelay(752)).toBe(1200);
  });
});
