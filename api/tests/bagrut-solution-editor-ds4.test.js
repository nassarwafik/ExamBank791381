import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { opensInEditor, csharpExampleModule } from "../src/lib/learning-content.js";
import { readDsSolution } from "../src/lib/shared-finalization/learning/activities/ds.js";

// DS4 (docs/enterprise-ds4-bagrut-solutions.md) — a «الحل» window that holds a whole program (`runs`) opens it in the C# editor: the server
// keeps a place for it as for a code block. A window says so only when its code has a Main of its own.
const window_ = config => ({ id: "x-b01", type: "guided", version: 1, guidedType: "ds-solution", title: "الحل", config });
const MAIN = "static void Main()\n{\n    Console.WriteLine(1);\n}", PART = "public static int F() { return 1; }";
const base = { checklist: ["فكرة"] };

describe("DS4 — a whole program in a solution window", () => {
  it("is a place of the editor; a solution without a program of its own is not", () => {
    expect(opensInEditor(window_({ ...base, code: MAIN, runs: true }))).toBe(true);
    expect(opensInEditor(window_({ ...base, code: MAIN }))).toBe(false);
  });
  it("`runs` with a part of a program, without code, or with another value is refused by the reader", () => {
    expect(readDsSolution({ ...base, code: MAIN, runs: true })?.runs).toBe(true);
    for (const bad of [{ code: PART, runs: true }, { runs: true }, { code: MAIN, runs: false }, { code: MAIN, runs: 1 }]) {
      expect(readDsSolution({ ...base, ...bad }), JSON.stringify(bad)).toBeNull();
      expect(opensInEditor(window_({ ...base, ...bad }))).toBe(false);
    }
  });
  it("every such window of the solutions book is a place of the editor in its own module", () => {
    const dir = path.resolve(import.meta.dirname, "../src/data/learning-content/9899271");
    const moduleIds = fs.readdirSync(dir).map(f => f.replace(".json", ""));
    let seen = 0;
    for (const id of moduleIds) for (const l of JSON.parse(fs.readFileSync(path.join(dir, id + ".json"), "utf8")).lessons) for (const p of l.pages) for (const b of p.blocks) {
      if (b.guidedType !== "ds-solution" || !b.config.runs) continue;
      seen++;
      expect(csharpExampleModule("9899271", moduleIds, p.id + "/" + b.id), b.id).toBe(id);
    }
    expect(seen).toBeGreaterThanOrEqual(30);
  });
});
