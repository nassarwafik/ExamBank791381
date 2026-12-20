// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen, cleanup } from "@testing-library/react";
import { QuestionTextBlock as OnDemand } from "./questionContent";

describe("E4 — questionContent's QuestionTextBlock loads the read-only block on demand (it is not in the initial bundle)", () => {
  it("shows the student's legacy prompt until the chunk arrives, then the full block with its note", async () => {
    const text = "show vlan brief\n| include 20\nثم اشرح الناتج";
    expect(renderToStaticMarkup(<OnDemand text={text} />)).toBe("<p>show vlan brief</p>");
    render(<OnDemand text={text} />);
    const note = await screen.findByRole("note");
    expect(note.textContent).toBe("لا يظهر للطالب في نص السؤال القديم، وقد يُعرض له نص منسّق بدلًا منه| include 20\nثم اشرح الناتج");
    cleanup();
  });
});
