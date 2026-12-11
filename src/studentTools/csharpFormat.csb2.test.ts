import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { formatCSharp } from "./csharpFormat";

// CS-B2 review fix (docs/enterprise-csharp-simulator-to-editor-csb.md §9.7) — «تنسيق» on a statement carried to the next line by an
// operator. The programs «افتح في محرر C#» opens from «مبنى المعطيات» carry a condition on with «&&» and a sum with «+», each on its own
// line, further in than the statement — and the formatter used to pull those lines back to the statement's own column.
//   • a line that starts with «&&», «||», «??» or «+» (never «++») continues the statement before it: one level more, or where its
//     author aligned it when that is further in — exactly as a line starting with «.» (a call chain);
//   • a line that starts with «-» is NOT one: «-3,» is an element of a list, «-1 => …» an arm of a switch expression.

const flat = (s: string) => s.split("\n").map(l => l.trimStart()).join("\n");

describe("CS-B2 — formatCSharp: a statement carried on by an operator at the start of the next line", () => {
  const mirror = [
    "public static bool AreMirror(BinNode<int> bt1, BinNode<int> bt2)",
    "{",
    "    if (bt1 == null && bt2 == null)",
    "        return true;",
    "    return bt1.GetValue() == bt2.GetValue()",
    "        && AreMirror(bt1.GetLeft(), bt2.GetRight())",
    "        && AreMirror(bt1.GetRight(), bt2.GetLeft());",
    "}",
  ].join("\n");

  it("fail-first: «&&» lines one level in come back as they were written, and from flush left they get that level", () => {
    expect(formatCSharp(mirror)).toBe(mirror);
    expect(formatCSharp(flat(mirror))).toBe(mirror);
  });

  it("«||», «??» and «+» the same; twice is once", () => {
    const good = [
      "static bool F(int a, string s)",
      "{",
      "    bool b = a > 1",
      "        || a < -1;",
      "    string t = s",
      "        ?? \"none\";",
      "    int n = a",
      "        + 2;",
      "    return b;",
      "}",
    ].join("\n");
    expect(formatCSharp(flat(good))).toBe(good);
    expect(formatCSharp(good)).toBe(good);
    expect(formatCSharp(formatCSharp(flat(good)))).toBe(good);
  });

  it("a line its author aligned further in stays aligned, and moves with its statement", () => {
    const aligned = [
      "static int Count(int a)",
      "{",
      "    return 1 + Left(a)",
      "             + Right(a);",
      "}",
    ].join("\n");
    expect(formatCSharp(aligned)).toBe(aligned);
    const moved = "class P\n{\n" + aligned + "\n}";                              // the statement moves in by four: so does its second line
    expect(formatCSharp(moved)).toBe("class P\n{\n" + aligned.split("\n").map(l => "    " + l).join("\n") + "\n}");
  });

  it("after a braceless head: the carried line is further in than the statement it continues", () => {
    const good = [
      "static bool G(int a)",
      "{",
      "    if (a > 0)",
      "        return a > 5",
      "            && a < 9;",
      "    return false;",
      "}",
    ].join("\n");
    expect(formatCSharp(flat(good))).toBe(good);
  });

  it("not a carried line: «++i;», «--i;», «-3,» in a list, «-1 => …» in a switch expression, a comment or a string that starts with «&&»", () => {
    const good = [
      "static void H(int i)",
      "{",
      "    i = 7;",
      "    ++i;",                     // after a statement: a carried line would stand one level further in than it
      "    --i;",
      "    int[] a =",
      "    {",
      "        -3,",
      "        5",
      "    };",
      "    string s = i switch",
      "    {",
      "        -1 => \"neg\",",
      "        _ => \"other\"",
      "    };",
      "    // && not code",
      "    i = 2;",
      "}",
    ].join("\n");
    expect(formatCSharp(flat(good))).toBe(good);
    expect(formatCSharp(good)).toBe(good);
  });

  it("every program of «مبنى المعطيات» with such a line — shown or opened in the editor — comes back as its authors wrote it", () => {
    const dir = path.resolve(__dirname, "../../api/src/data/learning-content/899271d");
    const found: { where: string; source: string }[] = [];
    const walk = (v: unknown, where: string) => {
      if (typeof v === "string") { if (v.includes("{") && /^\s+(?:&&|\|\||\?\?|\+(?!\+))/m.test(v)) found.push({ where, source: v }); }
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, where + "[" + i + "]"));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (k === "code" || k === "program" || typeof x === "object") walk(x, where + "." + k);
    };
    for (const f of fs.readdirSync(dir)) if (/^899271d-m\d+\.json$/.test(f)) walk(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), f);
    expect(found.filter(p => p.where.endsWith(".program")).length).toBeGreaterThanOrEqual(2);
    expect(found.filter(p => p.where.endsWith(".code")).length).toBeGreaterThanOrEqual(4);
    for (const p of found) expect(formatCSharp(p.source), p.where).toBe(p.source.split("\n").map(l => l.replace(/\s+$/, "")).join("\n"));
  });
});
