// SNET2 (docs/enterprise-snet2-quick-revision.md) — «المراجعة السريعة» (m39): a card per unit 1–30, comparison tables and reference cards.
//   • every page is added revision material: never the book, never a source of the assistant;
//   • a unit card has its definition, idea, rules, example, common mistake and a quick question that opens the unit's lesson page;
//   • the numbers of the reference tables are computed here, not trusted.
import { describe, it, expect } from "vitest";
import m39 from "./modules/m39";
import type { ContentBlock, ContentPage } from "../types";

const pages = m39.lessons.flatMap(l => l.pages);
const text = (p: ContentPage) => JSON.stringify(p.blocks);
const table = (title: string, n = 0) => (pages.find(p => p.title === title)!.blocks.filter(b => b.type === "table") as Extract<ContentBlock, { type: "table" }>[])[n].rows.map(r => r.map(c => c.replace(/[\u2066\u2069]/g, "")));
const maskOf = (len: number) => [0, 1, 2, 3].map(i => 256 - 2 ** (8 - Math.min(8, Math.max(0, len - i * 8)))).join(".");

describe("791381s m39 — quick revision", () => {
  it("every page is a revision page of added blocks and ends with one reveal question that opens a lesson page", () => {
    expect(pages).toHaveLength(49);
    for (const p of pages) {
      expect(p.revision, p.id).toBe(true);
      expect(p.blocks.every(b => b.origin === "teacher-enrichment"), p.id).toBe(true);
      const last = p.blocks.at(-1)!;
      expect(last.type === "practice" && last.reveal === true && /^791381s-m\d\d-l01-p\d\d$/.test(last.reviewPageId ?? ""), p.id).toBe(true);
    }
  });

  it("the units 1–30 have one card each, in order, with the five parts", () => {
    const cards = m39.lessons.slice(0, 6).flatMap(l => l.pages);
    expect(cards.map(p => (p.blocks.at(-1) as { reviewPageId: string }).reviewPageId.slice(8, 11))).toEqual(Array.from({ length: 30 }, (_, i) => i === 22 ? "m35" : "m" + String(i + 1).padStart(2, "0")));   // unit 23's question is about `restrict`, which the book explains in unit 35
    for (const p of cards) for (const part of ["التعريف:", "الفكرة:", "قواعد أساسية", "مثال:", "انتبه:"]) expect(text(p), p.id + " " + part).toContain(part);
  });

  it("the mask, wildcard and natural-mask tables are arithmetically right", () => {
    for (const [cidr, mask, bits, hosts, jump] of table("بطاقة: الأقنعة Subnet Masks")) {
      const len = Number(cidr.slice(1));
      expect([mask, Number(bits), Number(hosts), Number(jump)], cidr).toEqual([maskOf(len), 32 - len, 2 ** (32 - len) - 2, 2 ** (32 - len)]);
    }
    for (const [, mask, cidr, hosts] of table("بطاقة: الأقنعة Subnet Masks", 1)) {
      const len = Number(cidr.slice(1));
      expect([mask, Number(hosts.replace(/,/g, ""))], cidr).toEqual([maskOf(len), 2 ** (32 - len) - 2]);
    }
    for (const [cidr, mask, wild] of table("بطاقة: الأقنعة العكسية Wildcard")) {
      expect(mask, cidr).toBe(maskOf(Number(cidr.slice(1))));
      expect(wild, cidr).toBe(mask.split(".").map(o => 255 - Number(o)).join("."));
    }
  });
});
