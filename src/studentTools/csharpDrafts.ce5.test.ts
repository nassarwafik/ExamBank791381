// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearDraft, csFileName, deleteExample, EXAMPLES_MAX, readCsFile, readDraft, readExamples, saveExample, SOURCE_MAX_BYTES, writeDraft, writeExamples, type CSharpExample } from "./csharpDrafts";

// CE5 (docs/enterprise-csharp-editor-review-ce.md §14) — the C# editor's programs on this device: every read checked (types, sizes —
// anything else ignored, never half-used), a blank draft not kept, «أمثلتي» bounded, a chosen file read here as text only, and a
// storage that fails (private mode, quota) is never an error.

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); vi.restoreAllMocks(); });
const KEY = "eb.csharpEditor.draft.v1:c1";
const ex = (name: string, savedAt = 1): CSharpExample => ({ name, source: "class " + name + " {}", stdin: "", savedAt });

describe("CE5 — the draft", () => {
  it("is saved and read back; a blank one (the starter, no input) is not kept; cleared, it is gone", () => {
    expect(writeDraft(KEY, { source: "int x;", stdin: "5" }, false)).toBe(true);
    expect(readDraft(KEY)).toEqual({ source: "int x;", stdin: "5" });
    writeDraft(KEY, { source: "starter", stdin: "" }, true);
    expect(localStorage.getItem(KEY)).toBeNull();
    writeDraft(KEY, { source: "a", stdin: "" }, false);
    clearDraft(KEY);
    expect(readDraft(KEY)).toBeNull();
  });
  it("anything else read is ignored: not JSON, another version, wrong types, too large", () => {
    for (const raw of ["{", JSON.stringify({ v: 2, source: "a", stdin: "" }), JSON.stringify({ v: 1, source: 3, stdin: "" }), JSON.stringify({ v: 1, source: "x".repeat(SOURCE_MAX_BYTES + 1), stdin: "" })]) {
      localStorage.setItem(KEY, raw);
      expect(readDraft(KEY)).toBeNull();
    }
    expect(writeDraft(KEY, { source: "x".repeat(SOURCE_MAX_BYTES + 1), stdin: "" }, false)).toBe(false);
  });
  it("a storage that throws (private mode, quota) is never an error", () => {
    const fail = () => { throw new Error("denied"); };
    vi.stubGlobal("localStorage", { getItem: fail, setItem: fail, removeItem: fail });   // a locked-down browser: every call throws
    expect(readDraft(KEY)).toBeNull();
    expect(writeDraft(KEY, { source: "a", stdin: "" }, false)).toBe(false);
    expect(readExamples(KEY)).toEqual([]);
    expect(writeExamples(KEY, [ex("a")])).toBe(false);
    expect(() => clearDraft(KEY)).not.toThrow();
    expect(writeDraft(KEY, { source: "s", stdin: "" }, true)).toBe(true);                   // a blank draft: nothing to keep, nothing failed
  });
});

describe("CE5 — «أمثلتي»", () => {
  it("saves a new name first, replaces the same name, refuses a blank / too long name, a new name past EXAMPLES_MAX, a too large program", () => {
    const one = saveExample([], "  مثال  ", { source: "a", stdin: "1" }, 5);
    expect(one).toEqual({ ok: true, replaced: false, list: [{ name: "مثال", source: "a", stdin: "1", savedAt: 5 }] });
    const two = saveExample(one.ok ? one.list : [], "مثال", { source: "b", stdin: "" }, 6);
    expect(two.ok && two.replaced && two.list).toEqual([{ name: "مثال", source: "b", stdin: "", savedAt: 6 }]);
    expect(saveExample([], "  ", { source: "a", stdin: "" }, 1)).toEqual({ ok: false, reason: "name" });
    expect(saveExample([], "x".repeat(41), { source: "a", stdin: "" }, 1)).toEqual({ ok: false, reason: "name" });
    const full = Array.from({ length: EXAMPLES_MAX }, (_, i) => ex("e" + i));
    expect(saveExample(full, "new", { source: "a", stdin: "" }, 1)).toEqual({ ok: false, reason: "full" });
    expect(saveExample(full, "e3", { source: "a", stdin: "" }, 1).ok).toBe(true);
    expect(saveExample([], "big", { source: "x".repeat(SOURCE_MAX_BYTES + 1), stdin: "" }, 1)).toEqual({ ok: false, reason: "size" });
    expect(deleteExample([ex("a"), ex("b")], "a").map(e => e.name)).toEqual(["b"]);
  });
  it("reads back only valid entries, at most EXAMPLES_MAX", () => {
    localStorage.setItem(KEY + ":examples", JSON.stringify([ex("ok"), { name: "", source: "a", stdin: "", savedAt: 1 }, { name: "n", source: 1, stdin: "", savedAt: 1 }, ...Array.from({ length: 12 }, (_, i) => ex("m" + i))]));
    const list = readExamples(KEY);
    expect(list).toHaveLength(EXAMPLES_MAX);
    expect(list[0].name).toBe("ok");
    localStorage.setItem(KEY + ":examples", "{}");
    expect(readExamples(KEY)).toEqual([]);
  });
});

describe("CE5 — files", () => {
  it("opens a .cs / .txt file as text (BOM and CRLF normalised); refuses another kind, a too large one, a binary one", async () => {
    expect(await readCsFile(new File(["﻿class P {}\r\nint x;"], "Program.cs"))).toEqual({ ok: true, text: "class P {}\nint x;" });
    expect((await readCsFile(new File(["a"], "notes.TXT"))).ok).toBe(true);
    expect(await readCsFile(new File(["a"], "image.png"))).toEqual({ ok: false, reason: "type" });
    expect(await readCsFile(new File(["x".repeat(SOURCE_MAX_BYTES + 1)], "big.cs"))).toEqual({ ok: false, reason: "size" });
    expect(await readCsFile(new File(["a\u0000b"], "bin.cs"))).toEqual({ ok: false, reason: "text" });
  });
  it("names a file from an example's name", () => {
    expect([csFileName(), csFileName("ترتيب الفقاعة"), csFileName("../x"), csFileName("  ")]).toEqual(["Program.cs", "ترتيب_الفقاعة.cs", "x.cs", "Program.cs"]);
  });
});
