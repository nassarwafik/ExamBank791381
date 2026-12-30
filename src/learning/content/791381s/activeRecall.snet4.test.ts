// SNET4 (docs/enterprise-snet4-active-recall.md) — «تدرّب واسترجع» (m41): every exercise is tried before its answer and opens its lesson; the
// numbers of the calculation page are computed here.
import { describe, it, expect } from "vitest";
import m41 from "./modules/m41";
import type { ContentBlock } from "../types";

const pages = m41.lessons.flatMap(l => l.pages);
const practice = (title: string) => pages.find(p => p.title === title)!.blocks.filter((b): b is Extract<ContentBlock, { type: "practice" }> => b.type === "practice");

describe("791381s m41 — active recall", () => {
  it("every exercise hides its answer until tried, explains it and opens a lesson page", () => {
    const all = pages.flatMap(p => p.blocks).filter(b => b.type === "practice");
    expect(all.length).toBeGreaterThanOrEqual(60);
    for (const b of all) {
      expect(b.reveal, b.id).toBe(true);
      expect(b.question.feedback?.explanation, b.id).toBeTruthy();
      expect(b.reviewPageId, b.id).toMatch(/^791381s-(m\d\d-l01|m39-l0[278])-p\d\d$/);
    }
  });

  it("a deck has at least eight whole cards and no front twice", () => {
    const decks = pages.flatMap(p => p.blocks).filter(b => b.type === "guided");
    expect(decks).toHaveLength(11);
    for (const d of decks) {
      expect(d.guidedType).toBe("flashcards");
      const cards = (d.config as { cards: { front: string; back: string }[] }).cards;
      expect(cards.length, d.id).toBeGreaterThanOrEqual(8);
      expect(new Set(cards.map(c => c.front)).size, d.id).toBe(cards.length);
      expect(cards.every(c => c.front && c.back), d.id).toBe(true);
    }
  });

  it("a missing word is shown inside its command, above the question", () => {
    for (const p of m41.lessons[1].pages.slice(0, 3)) p.blocks.forEach((b, i) => {
      if (b.type !== "practice") return;
      const cli = p.blocks[i - 1];
      expect(cli.type === "code" && cli.code.split("____").length === 2, b.id).toBe(true);
    });
  });

  it("the calculations are right", () => {
    const answers = practice("حوّل واحسب").map(b => (b.question as { answer?: string }).answer);
    expect(answers).toEqual([String(0b11000000), (168).toString(2), String(0xff), String(2 ** (32 - 26) - 2), "255.255.255.128", "172.16.0.0", "192.168.5.255", "0.0.0." + (255 - 240), "2001:db8:0:a0::10"]);
    const exam = practice("حسابات من نوع البجروت").map(b => (b.question as { answer?: string }).answer);
    const smallest = [1, 2, 3, 4, 5, 6, 7, 8].find(bits => 2 ** bits - 2 >= 50)!;
    expect(exam).toEqual([String(0xb7), (94).toString(16).toUpperCase(), "2001:0db8:0000:0000:0000:0000:000a:0005", (200).toString(2), undefined, String(100 / 100 + 100 / 10), String(32 - smallest), "192.168.1." + 2 * 64, String(80 / 8), undefined]);
  });
});
