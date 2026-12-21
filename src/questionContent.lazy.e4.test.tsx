// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen, cleanup } from "@testing-library/react";
import { QuestionTextBlock as OnDemand } from "./questionContent";

// RF4-963-1 — every case here is an ordinary legacy question (the student card draws its text table).
const OPEN = { type: "open", structuredTable: false };

describe("E4 — questionContent's QuestionTextBlock loads the read-only block on demand (it is not in the initial bundle)", () => {
  it("shows the student's legacy prompt until the chunk arrives, then the full block with its note", async () => {
    const text = "show vlan brief\n| include 20\nثم اشرح الناتج";
    expect(renderToStaticMarkup(<OnDemand text={text} question={OPEN} />)).toBe("<p>show vlan brief</p>");
    render(<OnDemand text={text} question={OPEN} />);
    const note = await screen.findByRole("note");
    expect(note.textContent).toBe("لا يظهر للطالب في نص السؤال القديم، وقد يُعرض له نص منسّق بدلًا منه| include 20\nثم اشرح الناتج");
    cleanup();
  });

  it("RF4-963-1 — the wrapper hands a whole stored question (the Exam Builder draft) to the chunk, which tells whether the student sees the table", async () => {
    const text = "اقرأ الجدول\n| جهاز | منفذ |\n| R77 | G0/1 |";
    render(<OnDemand text={text} stored={{ presentationType: "cliFill", tableHeaders: undefined }} />);
    const note = await screen.findByRole("note");
    expect(note.querySelector("strong")?.textContent).toBe("لا يرى الطالب هذا الجدول: نوع هذا السؤال لا يعرض الجدول المكتوب في نصه");
    expect(note.querySelector("table")?.textContent).toContain("R77");
    cleanup();
    render(<OnDemand text={text} stored={{ presentationType: "shortAnswer" }} />);
    expect((await screen.findByRole("table")).closest('[role="note"]')).toBeNull();
    cleanup();
  });
});
