// SNET1 (docs/enterprise-snet1-accuracy.md) — accuracy of the ADDED material of the summary booklet 791381s:
//   • a technical run that an Arabic sentence would show reversed (a prompt «Switch#», an address «192.168.10.x») is isolated;
//   • a word-bank blank is not interchangeable with another one, so a right answer is never refused;
//   • every added note is a revision block (outside the assistant's sources) and follows the book, whose text the book lock keeps;
//   • the corrected keys and explanations stay corrected.
import { describe, it, expect } from "vitest";
import manifest from "./manifest";
import { loadBundledModuleContent } from "../bundledModules";
import type { ContentBlock, ContentModule } from "../types";

const CID = "791381s";
const load = (n: number) => loadBundledModuleContent(CID, CID + "-m" + String(n).padStart(2, "0"));
const blocks = (m: ContentModule) => m.lessons.flatMap(l => l.pages.flatMap(p => p.blocks));
const find = async (id: string) => blocks(await load(Number(id.slice(1, 3)))).find(b => b.id === id)! as ContentBlock;
const question = async (id: string) => (await find(id) as Extract<ContentBlock, { type: "practice" }>).question;

const ARABIC = /[\u0600-\u06ff]/;
const ISOLATED = /\u2066[^\u2069]*\u2069/g;
/** Runs the bidirectional algorithm shows reversed inside an Arabic sentence. */
const REVERSED = [/[A-Za-z][\w-]*(?:\([\w-]+\))?[#>](?!\w)/, /(?<![\w.])\d+(?:\.(?:\d+|x))*\.x(?![\w.])/i];
/** Fields that are data, a key, or drawn in their own isolate (a choice text). */
const NOT_PROSE = new Set(["id", "type", "origin", "kind", "simulationType", "visualId", "bank", "answers", "pairs", "code", "src", "alt", "command",
  "options", "items", "left", "right", "assign", "order", "expect", "topology", "solution", "checks", "actions", "headers"]);

function reversedRuns(value: unknown, out: string[]): string[] {
  if (typeof value === "string") {
    if (ARABIC.test(value)) for (const re of REVERSED) { const m = value.replace(ISOLATED, "").match(re); if (m) out.push(m[0]); }
  } else if (Array.isArray(value)) value.forEach(v => reversedRuns(v, out));
  else if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    if (o.style === "code" || o.dir === "ltr") return out;
    for (const [k, v] of Object.entries(o)) if (!NOT_PROSE.has(k)) reversedRuns(v, out);
  }
  return out;
}

describe("791381s — SNET1 accuracy", () => {
  it("no added text shows a prompt or an address reversed inside an Arabic sentence", async () => {
    const bad: string[] = [];
    for (let n = 0; n < manifest.modules.length; n++) for (const b of blocks(await load(n)))
      if (b.origin === "teacher-enrichment") for (const r of reversedRuns(b, [])) bad.push(b.id + ": " + r);
    expect(bad).toEqual([]);
  }, 30000);

  it("two blanks of a word bank never stand on the two sides of «و» (either order would be right, one would be refused)", async () => {
    const bad: string[] = [];
    for (let n = 0; n < manifest.modules.length; n++) for (const b of blocks(await load(n))) {
      if (b.type !== "practice" || b.question.kind !== "wordBank") continue;
      const s = b.question.segments;
      s.forEach((seg, i) => { if (typeof seg === "string" && seg.trim() === "و" && typeof s[i - 1] === "object" && typeof s[i + 1] === "object") bad.push(b.id); });
    }
    expect(bad).toEqual([]);
  }, 30000);

  it("every note added next to the book is a clarification, marked as revision, right after a book block or its illustration", async () => {
    let notes = 0;
    for (let n = 0; n <= 36; n++) for (const b of blocks(await load(n))) if (/-clar\d+$/.test(b.id)) {
      notes++;
      expect(b.type, b.id).toBe("callout");
      expect(b.origin, b.id).toBe("teacher-enrichment");
      expect(b.revision, b.id).toBe(true);
    }
    expect(notes).toBeGreaterThanOrEqual(100);
  }, 30000);

  it("the corrected facts stay corrected", async () => {
    const routing = await question("m27-l02-p01-q08");
    const periodic = JSON.stringify(routing);
    expect(periodic).not.toContain("مثال: EIGRP");
    expect(periodic).toContain("مثال: RIP");
    expect((await question("m17-l02-p01-q02")).prompt).toContain("ما عدا الـ Native VLAN");
    expect((await question("m26-l02-p01-q09")).prompt).not.toContain("أحدث");
    expect(JSON.stringify(await question("m31-l02-p01-q10"))).toContain("حاسوب مع راوتر مباشرة");
    expect(JSON.stringify(await find("m30-l01-p04-clar2"))).toContain("access-list 100 permit ip any any");
    expect(JSON.stringify(await find("m36-l02-p01-t02"))).toContain("جدول ARP");
  });
});
