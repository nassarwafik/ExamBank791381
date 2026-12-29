// SNET2 — ids reach the student with the page, so in the added revision modules (m39 …) neither an id nor its number may tell an answer: the items
// are numbered as they are SHOWN, and the shown order is not the answer.
import { it, expect } from "vitest";
import manifest from "./manifest";
import { loadBundledModuleContent } from "../bundledModules";

const numberOf = (id: string) => Number(id.replace(/\D/g, ""));
const ascending = (xs: number[]) => xs.every((x, i) => i === 0 || x > xs[i - 1]);

it("ids follow the shown order and the key is another order", async () => {
  let checked = 0;
  for (const { id } of manifest.modules.slice(39)) for (const l of (await loadBundledModuleContent("791381s", id)).lessons) for (const p of l.pages) for (const b of p.blocks) {
    if (b.type !== "practice") continue;
    const q = b.question;
    if (q.kind === "ordering") {
      expect(ascending(q.items.map(i => numberOf(i.id))), b.id).toBe(true);
      expect(ascending(q.order!.map(numberOf)), b.id).toBe(false);
    } else if (q.kind === "matching") {
      expect(ascending(q.right.map(r => numberOf(r.id))), b.id).toBe(true);
      expect(Object.entries(q.pairs!).every(([left, right]) => numberOf(left) === numberOf(right)), b.id).toBe(false);
    } else if (q.kind === "classify") {
      expect(ascending(q.items.map(i => numberOf(i.id))), b.id).toBe(true);
      const groups = q.items.map(i => q.assign![i.id]);
      expect(groups.filter((g, i) => i > 0 && g !== groups[i - 1]).length, b.id).toBeGreaterThanOrEqual(q.groups.length);
    } else continue;
    checked++;
  }
  expect(checked).toBeGreaterThan(5);
});
