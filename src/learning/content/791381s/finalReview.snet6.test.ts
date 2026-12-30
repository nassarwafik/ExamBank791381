// SNET6 (docs/enterprise-snet6-final-review.md) — what the final review added next to the book: links after each unit's exercises, and a drawing,
// an address table and the command page before each «ابنِ الشبكة» lab. Every added block is marked `revision`; the book itself is held by bookLock.
import { describe, it, expect } from "vitest";
import manifest from "./manifest";
import { loadBundledModuleContent } from "../bundledModules";
import type { CodeBlock, ListBlock, SimulationBlock, TableBlock } from "../types";

const pagesOf = async (id: string) => (await loadBundledModuleContent("791381s", id)).lessons.flatMap(l => l.pages);
const titles = new Map(manifest.modules.flatMap(m => m.lessons.flatMap(l => l.pages.map(p => [p.id, p.title] as const))));

describe("791381s — the final review", () => {
  it("each unit 1–36 ends its exercises with links to its card, more practice, and its lesson and Bagrut questions", async () => {
    for (const { id } of manifest.modules.slice(1, 37)) {
      const last = (await pagesOf(id)).filter(p => p.layout === "practice").at(-1)!.blocks.at(-1) as ListBlock;
      expect([last.type, last.revision, last.title], id).toEqual(["list", true, "بعد التدريب"]);
      const to = last.items.map(i => i.pageId!.slice(8, 11));
      expect(to[0], id).toBe("m39");
      expect(to, id).toContain("m41");
      expect(to.at(-1), id).toBe("m42");
      for (const i of last.items) expect(titles.has(i.pageId!), id + " " + i.pageId).toBe(true);
    }
  });

  it("a unit 1–30 opens its own card and its own row of lessons and Bagrut questions", async () => {
    const cards = manifest.modules.find(m => m.id === "791381s-m39")!.lessons.slice(0, 6).flatMap(l => l.pages);
    const rows = (await pagesOf("791381s-m42")).filter(p => p.id.includes("-l06-"));
    for (let u = 1; u <= 30; u++) {
      const id = "791381s-m" + String(u).padStart(2, "0");
      const items = ((await pagesOf(id)).filter(p => p.layout === "practice").at(-1)!.blocks.at(-1) as ListBlock).items;
      expect(items[0].pageId, id).toBe(cards[u - 1].id);
      const row = rows.find(p => p.id === items.at(-1)!.pageId)!;
      expect(row.blocks.some(b => b.type === "list" && b.items.some(i => i.id === "u" + u)), id).toBe(true);
    }
  });

  it("each lab has its drawing and its addresses before it, and every address is the lab's own", async () => {
    let labs = 0;
    for (const id of ["791381s-m37", "791381s-m38"]) for (const p of await pagesOf(id)) {
      const at = p.blocks.findIndex(b => b.type === "simulation");
      if (at < 0) continue;
      labs++;
      const before = p.blocks.slice(0, at);
      const drawing = before.find((b): b is CodeBlock => b.type === "code"), table = before.find((b): b is TableBlock => b.type === "table");
      expect(drawing && drawing.code.split("\n").every(l => l.length <= 36), p.id).toBe(true);
      expect(before.at(-1)!.type, p.id).toBe("list");
      const intro = JSON.stringify(p.blocks[at] as SimulationBlock);
      for (const cell of table!.rows.flat()) for (const ip of cell.match(/\d+\.\d+\.\d+\.\d+|2001:[0-9a-f:]+/g) ?? []) expect(intro, p.id + " " + ip).toContain(ip);
      for (const r of table!.rows) expect(drawing!.code, p.id + " " + r[0]).toContain(r[0].match(/[A-Z]+\d*/)![0]);
    }
    expect(labs).toBe(14);
  });
});
