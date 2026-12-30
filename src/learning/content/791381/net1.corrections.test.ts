// NET1 (docs/enterprise-net1-accuracy.md) — what the audit found wrong in book 791381 stays corrected. Each record of
// net1.corrections.json names a page, what it said (`gone`) and what it says now (`has`). The same file was run on the baseline dd618ff5
// (fail-first): there the old statements stand and the new ones are missing. Text of the printed book is never edited: where the book itself
// is wrong or old, the record asks for a correction beside it (`has` alone).
import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { COURSE_MODULE_LOADERS } from "../bundledModules";
import type { ContentModule } from "../types";

type Rec = { id: string; page: string; block?: string; gone?: string; has?: string; why: string };
const records = JSON.parse(readFileSync(fileURLToPath(new URL("./net1.corrections.json", import.meta.url)), "utf8")) as Rec[];

const plain = (s: string) => s.replace(/[\u200e\u200f\u2066-\u2069]/g, "");
const isSpans = (v: unknown[]) => v.length > 0 && v.every(x => !!x && typeof x === "object" && typeof (x as { text?: unknown }).text === "string" && Object.keys(x).every(k => k === "text" || k === "dir" || k === "style"));
/** Every string of a value; the runs of one sentence are joined as they are read. */
function textOf(v: unknown): string {
  if (typeof v === "string") return plain(v) + "\n";
  if (Array.isArray(v)) return isSpans(v) ? plain(v.map(x => (x as { text: string }).text).join("")) + "\n" : v.map(textOf).join("");
  return v && typeof v === "object" ? Object.values(v).map(textOf).join("") : typeof v === "number" || typeof v === "boolean" ? v + "\n" : "";
}

const pages = new Map<string, string>(), blocks = new Set<string>();
for (const load of Object.values(COURSE_MODULE_LOADERS["791381"])) {
  const m = ((await load()) as { default: ContentModule }).default;
  for (const l of m.lessons) for (const p of l.pages) { pages.set(p.id, textOf([p.title, p.blocks])); for (const b of p.blocks) blocks.add(b.id); }
}

describe("NET1 — corrected statements of book 791381", () => {
  it.each(records.map((r, i) => [`${r.id} · ${r.page} · ${i + 1}`, r] as const))("%s", (_, r) => {
    const text = pages.get(r.page);
    expect(text, r.page).toBeDefined();
    if (r.gone) expect(text!.includes(plain(r.gone)), "still says «" + r.gone + "» — " + r.why).toBe(false);
    if (r.has) expect(text!.includes(plain(r.has)), "does not say «" + r.has + "» — " + r.why).toBe(true);
  });
  it("every record names a block that is there", () => { expect(records.filter(r => r.block && !blocks.has(r.block)).map(r => r.id + " " + r.block)).toEqual([]); });
});
