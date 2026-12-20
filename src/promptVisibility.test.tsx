// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import PromptVisibilityAssist from "./PromptVisibilityAssist";
import { promptVisibility } from "./promptVisibility";
import { isCheckboxTableText, parseTable } from "./legacyTableSemantics";
import { promptText } from "./questionContent";

afterEach(cleanup);

const cases = [
  ["if (a\n|| b)\nماذا يحدث؟", "if (a || b)\nماذا يحدث؟", "|| b)"],
  ["show vlan brief\n| include 20", "show vlan brief | include 20", "include 20"],
  ["فسّر\n| VLAN | Port |", "فسّر | VLAN | Port |", "VLAN"],
  ["أكمل\n| س | ص |\n| أ | ب |\nثم اشرح", "أكمل\nثم اشرح\n| س | ص |\n| أ | ب |", "ثم اشرح"]
];

for (const newline of ["\n", "\r\n"]) {
  for (const [before, after, needle] of cases) {
    test("plain prompt recovery " + needle + " / " + newline.length, () => {
      const original = before.replaceAll("\n", newline);
      const expected = after.replaceAll("\n", newline);
      expect(promptText(original)).not.toContain(needle);
      expect(promptVisibility(original)?.replacement).toBe(expected);
      expect(promptText(expected)).toContain(needle);
      expect(parseTable(expected)).toEqual(parseTable(original));
      expect(isCheckboxTableText(expected)).toBe(isCheckboxTableText(original));
      expect(promptVisibility(expected)).toBeNull();
    });
  }
}

test("ordinary prompts, inline pipes and complete tables have no notice", () => {
  for (const text of ["", "أكمل", "a || b", "أكمل\n| س | ص |\n|---|---|\n| أ | ب |", "| x |\n| y |"]) {
    expect(promptVisibility(text)).toBeNull();
  }
});

test("ambiguous or interleaved input gets a warning without a rewrite", () => {
  for (const text of ["a\n| one\n| two", "a\n| unknown", "a\n| h |\n| x |\nشرح\n  | unknown", "a\n| h |\nشرح\n| x |", "a\n| h |\n| x |\r\nشرح"]) {
    expect(promptVisibility(text)?.replacement).toBeNull();
  }
});

test("never joins code into an end-of-line comment", () => {
  for (const text of ["if (a // first flag\n|| b)", "if (a # note\r\n|| b)", "! comment\n| include up"]) {
    expect(promptVisibility(text)?.replacement).toBeNull();
  }
});

test("only a deliberate teacher action applies the reviewed text", () => {
  const apply = vi.fn();
  const [text, expected] = cases[1];
  const view = render(<PromptVisibilityAssist text={text} apply={apply} disabled />);
  expect(screen.getByRole("status").textContent).toContain("السطر 2");
  fireEvent.click(screen.getByText("راجع الصياغة المقترحة قبل تطبيقها"));
  const action = screen.getByText("تطبيق الصياغة على نص السؤال") as HTMLButtonElement;
  expect(action.disabled).toBe(true);
  expect(view.container.querySelector("pre")?.textContent).toBe(expected);
  expect(apply).not.toHaveBeenCalled();
  view.rerender(<PromptVisibilityAssist text={text} apply={apply} />);
  fireEvent.click(action);
  expect(apply).toHaveBeenCalledTimes(1);
  expect(apply).toHaveBeenCalledWith(expected);
  view.rerender(<PromptVisibilityAssist text={expected} apply={apply} />);
  expect(view.container.querySelector("button")).toBeNull();
});
