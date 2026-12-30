// SNET3 — the Cisco reference (m40): the shared «نسخ الأوامر» button (reader/typedCommands.ts, NET6a) copies every listing whole, and each group is complete.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { typedCommands } from "../../reader/typedCommands";
import m40 from "./modules/m40";
import type { CodeBlock } from "../types";

const pages = m40.lessons.flatMap(l => l.pages);

describe("«نسخ الأوامر» on the reference", () => {
  it("every listing offers the button, and copies each of its commands without the prompt", () => {
    const listings = pages.flatMap(p => p.blocks.filter((b): b is CodeBlock => b.type === "code" && b.language === "cli"));
    expect(listings.length).toBeGreaterThan(30);
    for (const { id, code } of listings) {
      const lines = code.split("\n"), out = typedCommands(code).split("\n");
      expect(out.length, id).toBe(lines.length);
      lines.forEach((line, i) => { expect(line.endsWith(out[i]), id + ": " + line).toBe(true); expect(out[i], id).toMatch(/^[a-z]/); });
    }
  });
});

describe("the phone wrap", () => {
  it("is for the CLI listings of a revision page alone: a C# listing keeps its line numbers level", () => {
    const css = readFileSync("src/learning/reader/reader.css", "utf8");
    const rules = css.split("\n").filter(l => l.includes("max-width:600px") && l.includes("pre-wrap"));
    expect(rules).toHaveLength(1);
    expect(rules[0]).toContain(".is-revision .is-enrichment.kind-code code.lang-cli{");
  });
});

describe("the reference covers the fifteen groups and the two added ones (SNET6)", () => {
  it("each group page has a when, a listing, a check listing, a mistake and a question, and the question is plain text", () => {
    const groups = pages.slice(1);
    expect(groups).toHaveLength(17);
    for (const p of groups) {
      const s = JSON.stringify(p.blocks);
      for (const part of ["متى؟", "انتبه:"]) expect(s, p.id).toContain(part);
      expect(p.blocks.some(b => b.type === "code" ? b.language === "cli" && b.code.includes("show ") : b.type === "table" && b.rows.some(r => r.some(c => c.startsWith("show ")))), p.id).toBe(true);   // the last page lists them in a table
      const last = p.blocks.at(-1)!;
      expect(last.type, p.id).toBe("practice");
      if (last.type === "practice") expect(last.question.prompt, p.id).not.toContain("**");   // a prompt is shown as written
    }
  });
});
