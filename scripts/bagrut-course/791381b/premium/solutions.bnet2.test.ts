// BNET2 (docs/enterprise-bnet-excellence.md) — every answer has a worked solution a weak student can follow, and the common mistake and the
// way to verify are the server's: joined to their own answer's explanation, never in a body the browser is given.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
// @ts-expect-error — plain ESM authoring data, untyped on purpose.
import { ALL_HELP as HELP } from "../index.mjs";
// @ts-expect-error — plain ESM authoring tool, untyped on purpose.
import { afterText } from "./premium.mjs";

type Entry = { after?: Record<string, { trap?: string; check?: string }> };
const H = HELP as Record<string, Record<string, Entry>>;
const root = "api/src/data/";
const bare = (s: string) => s.replace(/[\u2066-\u2069`]/g, "");
const check = JSON.parse(readFileSync(root + "learning-check/791381b.json", "utf8")).pages as Record<string, { activities: Record<string, { key: { kind: string }; feedback?: { explanation?: string } }> }>;
const parts = Object.entries(H).flatMap(([m, pages]) => Object.entries(pages).flatMap(([p, e]) => Object.entries(e.after ?? {}).map(([no, add]) => ({ at: m + "-" + p, no, add }))));

describe("791381b — BNET2: the worked solutions", () => {
  it("a mistake and a verification are in the explanation of their own answer", () => {
    expect(parts.length).toBeGreaterThan(400);
    for (const { at, no, add } of parts) {
      expect(add.trap || add.check, at + " " + no).toBeTruthy();
      expect(bare(check["791381b-" + at].activities[at + "-" + no].feedback!.explanation!).includes(bare(afterText(add))), at + " " + no).toBe(true);
    }
  });
  it("nothing of a solution is in a served body", () => {
    const dir = root + "learning-content/791381b/", bodies = readdirSync(dir).map(f => bare(readFileSync(dir + f, "utf8"))).join("\n");
    expect(bodies).not.toMatch(/"explanation"|"accept"|"correct":|خطأ شائع: |كيف تتحقّق؟ /);
    for (const { at, no, add } of parts) for (const s of [add.trap, add.check]) if (s) expect(bodies.includes(JSON.stringify(bare(s)).slice(1, -1)), at + " " + no).toBe(false);
  });
  it("no answer is left with a bare result: a solution explains, in short lines", () => {
    for (const [pid, p] of Object.entries(check)) for (const [id, a] of Object.entries(p.activities)) {
      const text = a.feedback?.explanation ?? "";
      if (a.key.kind === "network-build") continue;   // the closing text of a lab exercise
      expect(text.length, pid + " " + id).toBeGreaterThan(60);
      expect(Math.max(...text.split("\n").map(l => l.length)), id + " has a wall of text").toBeLessThan(420);
    }
  });
});
