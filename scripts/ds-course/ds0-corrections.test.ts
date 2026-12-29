// DS0 (docs/enterprise-ds-excellence.md §3) — the statements the audit found wrong in the two data-structure books stay corrected.
// Each record of ds0-corrections.json names a block, what it said (`gone`) and what it says now (`has`). The same test was run on the
// baseline 1e16c0bb, where every corrected statement still had its old text and every added clarification was missing (fail-first).
// DS4: where a corrected note moved into the «الحل» window its record follows it there; three statements left the page with their text.
// The claims behind the records were checked by running the programs with real C# (the audit's tables).
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { buildCourse as buildDs } from "../build-ds-course.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { buildCourse as buildBagrut, loadCourse } from "../build-bagrut-course.mjs";

type Rec = { id: string; why: string; gone?: string; has?: string };
type Block = { id: string; type: string; question?: { kind: string; answer?: string; accept?: string[] } };
type Mod = { lessons: { pages: { blocks: Block[] }[] }[] };
const records = JSON.parse(readFileSync(fileURLToPath(new URL("./ds0-corrections.json", import.meta.url)), "utf8")) as Rec[];
const blocksOf = (mods: Mod[]) => mods.flatMap(m => m.lessons.flatMap(l => l.pages.flatMap(p => p.blocks)));
/** The text of a block: every string in it, without the direction isolates. */
function textOf(v: unknown): string {
  if (typeof v === "string") return v.replace(/[\u2066\u2069]/g, "") + "\n";
  if (Array.isArray(v)) return v.map(textOf).join("");
  return v && typeof v === "object" ? Object.values(v).map(textOf).join("") : "";
}

const all = new Map<string, Block>();
for (const b of blocksOf((buildDs() as { modules: Mod[] }).modules)) all.set(b.id, b);
const bagrut = blocksOf(((await buildBagrut(await loadCourse("9899271"))) as { modules: Mod[] }).modules);
for (const b of bagrut) all.set("9899271/" + b.id, b);

describe("DS0 — corrected statements", () => {
  it.each(records.map(r => [r.id, r] as const))("%s", (id, r) => {
    const b = all.get(id);
    expect(b, id + " exists — " + r.why).toBeDefined();
    if (r.gone) expect(textOf(b), r.why).not.toContain(r.gone);
    if (r.has) expect(textOf(b), r.why).toContain(r.has);
  });
  it("no text of either book shows its markup: a `code` run inside **bold** is not read as code", () => {
    const shown = [...all.values()].filter(b => textOf({ ...b, code: undefined, config: undefined }).includes("`")).map(b => b.id);
    expect(shown).toEqual([]);
  });
  it("a written list of values is accepted with the Arabic comma too", () => {
    const refused: string[] = [];
    for (const b of bagrut) {
      const q = b.question;
      if (q?.kind !== "shortInput" || !/^\[?-?\d+(?:, ?-?\d+)+\]?$/.test(q.answer ?? "")) continue;
      const known = [q.answer!, ...(q.accept ?? [])].map(a => normalize(a));
      for (const sep of ["، ", "،"]) if (!known.includes(normalize(q.answer!.replace(/, ?/g, sep)))) refused.push(b.id + " «" + sep + "»");
    }
    expect(refused).toEqual([]);
  });
});
/** As the server compares a written answer (`norm` in api/src/lib/learning-study.js): trimmed, lower case, one space. */
const normalize = (x: string) => x.trim().toLowerCase().replace(/\s+/g, " ");
