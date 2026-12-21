// @vitest-environment happy-dom
// Review fix 5 (#963, RF5-963-2) — each line of the teacher's read-only paragraphs takes its own direction, so a command or code line
// ("| include up", "|| vlan == 20)", "(config)# …") reads left to right inside the RTL page and the Arabic line after it right to left.
// happy-dom lays nothing out: this pins the declaration on both paragraphs (the visible prompt and the continuation note); the drawn
// order is certified in a real Chromium by scripts/check-question-text-bidi-browser-rf5.mjs. Synthetic text.
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import QuestionTextBlock from "./QuestionTextBlock";

afterEach(cleanup);
const TEXT = ["اكتب الأمر:", "(config)# show ip interface brief", "| جهاز | منفذ |", "| R77 | G0/1 |", "| include up", "|| vlan == 20)", "اشرح الناتج."].join("\n");

describe("RF5-963-2 — line direction of the teacher's question text", () => {
  it("the visible prompt and the continuation note set unicode-bidi: plaintext; the text is unchanged", () => {
    const { container } = render(<QuestionTextBlock text={TEXT} question={{ type: "shortAnswer" }} />);
    const visible = [...container.querySelectorAll<HTMLElement>("p")].find(p => !p.closest('[role="note"]'))!;
    const note = container.querySelector<HTMLElement>('[role="note"] p')!;
    expect(visible.textContent).toBe("اكتب الأمر:\n(config)# show ip interface brief");
    expect(note.textContent).toBe("| include up\n|| vlan == 20)\nاشرح الناتج.");
    expect(visible.style.unicodeBidi).toBe("plaintext");
    expect(note.style.unicodeBidi).toBe("plaintext");
    // pre-wrap keeps every line break, so each line is its own bidi paragraph
    expect((visible.parentElement as HTMLElement).style.whiteSpace).toBe("pre-wrap");
    expect((note.parentElement as HTMLElement).style.whiteSpace).toBe("pre-wrap");
    // the table cells keep their own isolation
    expect([...container.querySelectorAll("td bdi, th bdi")].every(b => b.getAttribute("dir") === "auto")).toBe(true);
  });
});
