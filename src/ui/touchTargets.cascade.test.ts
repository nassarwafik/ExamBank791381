// Hotfix (owner request 2026-11-29, found by the TU5 real-browser gate — docs/enterprise-individual-tutoring-tu-plan.md §11.4): the UX-8a
// phone rule «.eb-chip-button { min-height: 44px }» sat in src/ui/ui.css BEFORE the base rule «.eb-chip-button { min-height: 34px }».
// Same specificity, so the later base rule won and every shared chip button stayed 34 px tall on a phone wherever a page-specific rule
// did not fix it. This test pins the cascade: a phone touch-target rule is never followed, later in the same file, by an unconditional
// rule for the same selector that sets the same property (which would silently undo it). It reads the stylesheet's source; the
// real-browser measure lives in the PR's evidence.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const UI = path.resolve(__dirname, "ui.css");

type Rule = { selectors: string[]; props: Set<string>; media: string; at: number };
/** A small, sufficient parser for this file: top-level rules and the rules inside top-level @media blocks (comments removed). */
function rulesOf(css: string): Rule[] {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, (m) => " ".repeat(m.length));
  const rules: Rule[] = [];
  const re = /(@media[^{]+)\{|([^{}@]+)\{([^{}]*)\}|\}/g;
  let media = "", depth = 0, m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m[1]) { media = m[1].trim(); depth = 1; continue; }
    if (m[2] !== undefined) {
      const props = new Set([...m[3].matchAll(/([a-z-]+)\s*:/g)].map(x => x[1]));
      rules.push({ selectors: m[2].split(",").map(s => s.trim().replace(/\s+/g, " ")).filter(Boolean), props, media: depth ? media : "", at: m.index });
      continue;
    }
    if (depth) { depth = 0; media = ""; }
  }
  return rules;
}

const TOUCH = ["min-height", "min-width"];
const isPhoneMedia = (media: string) => /max-width:\s*767/.test(media) || /pointer:\s*coarse/.test(media);

describe("ui.css — a phone touch-target rule is never undone by a later base rule", () => {
  const rules = rulesOf(fs.readFileSync(UI, "utf8"));

  it("the parser sees the UX-8a phone block and the chip button's base rule (the test reads what it means to)", () => {
    expect(rules.some(r => isPhoneMedia(r.media) && r.selectors.includes(".eb-chip-button") && r.props.has("min-height"))).toBe(true);
    expect(rules.some(r => !r.media && r.selectors.includes(".eb-chip-button") && r.props.has("min-height"))).toBe(true);
  });

  it("every phone min-height / min-width rule comes after the unconditional rule it overrides", () => {
    const undone: string[] = [];
    for (const phone of rules.filter(r => isPhoneMedia(r.media))) {
      for (const sel of phone.selectors) for (const prop of TOUCH) {
        if (!phone.props.has(prop)) continue;
        const later = rules.find(r => !r.media && r.at > phone.at && r.selectors.includes(sel) && r.props.has(prop));
        if (later) undone.push(sel + " { " + prop + " } in «" + phone.media + "» is undone by the later base rule");
      }
    }
    expect(undone).toEqual([]);
  });
});
