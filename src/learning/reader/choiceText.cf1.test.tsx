// @vitest-environment happy-dom
// CF1 (docs/enterprise-content-fixes-cf1.md §3, CA-07) — every choice text of the reader's in-page exercise sits in its own direction
// isolate: a text with no Arabic letter (a prompt, a number, code, an expression) and a C-like statement with an Arabic string are
// drawn left to right; any other Arabic text right to left. This is the DOM side (the attribute is there, on every surface that shows
// a choice); where Chromium really draws the characters is certified by scripts/check-practice-choice-bidi-browser-cf1.mjs. The exam's
// question card is NOT changed by CF1 (an exam's rendering is a product surface): it is pinned here too.
import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import PracticeBlockView from "./PracticeBlockView";
import { choiceTextDir } from "./choiceDirection";
import type { PracticeQuestion } from "../content/types";

afterEach(cleanup);

const dirOf = (el: Element | null | undefined) => el?.closest("bdi")?.getAttribute("dir") ?? null;

describe("choiceTextDir — the rule", () => {
  it("no Arabic letter → left to right: the audit's texts and other Latin-only choices", () => {
    for (const t of ["Switch#", "Switch>", "Switch(config)#", "Switch(config-if)#", "SW1(config)#", "banner motd #...#", "-12", "-1", "2 + 3 + 4",
      "20 - 1 = 19", "(2 + 3) = 5", "int sum = 0;", "string s = Console.ReadLine();", "[0, 1]", "{ sum += number % 10; number /= 10; }", "private int age;", "⁦-12⁩"])
      expect(choiceTextDir(t), t).toBe("ltr");
  });
  it("a C-like statement with an Arabic string → left to right; any other Arabic text → right to left, also when it begins with a Latin term", () => {
    expect(choiceTextDir('Console.WriteLine("أدخل عمرك:");')).toBe("ltr");
    for (const t of ["PAN — شبكة شخصية", "LAN · شبكة محلية", "ping و ipconfig", "IP الهدف", "Cost (سرعة الخط)", "for (عدد التكرارات معروف)", "صح", "يربط المنافذ بـ VLAN 10", "١٢"])
      expect(choiceTextDir(t), t).toBe("rtl");
  });
  it("an empty text has no direction", () => {
    expect(choiceTextDir("")).toBeUndefined();
    expect(choiceTextDir("  ")).toBeUndefined();
  });
});

const mc: PracticeQuestion = {
  kind: "multipleChoice", prompt: "ما المؤشّر في وضع الإعداد العام؟",
  options: [{ id: "a", text: "Switch>" }, { id: "b", text: "Switch(config)#", correct: true }, { id: "c", text: "PAN — شبكة شخصية" }, { id: "d", text: "-12" }],
  feedback: { explanation: "بعد configure terminal." },
};
const ordering: PracticeQuestion = {
  kind: "ordering", prompt: "رتّب الأسطر:",
  items: [{ id: "s1", text: "int sum = 0;" }, { id: "s2", text: 'Console.WriteLine("أدخل عمرك:");' }, { id: "s3", text: "اطبع المجموع" }],
  order: ["s1", "s3", "s2"],
};
const classify: PracticeQuestion = {
  kind: "classify", prompt: "صنّف:", groups: [{ id: "g1", text: "سالب" }, { id: "g2", text: "موجب" }],
  items: [{ id: "c1", text: "-12" }, { id: "c2", text: "[0, 1]" }], assign: { c1: "g1", c2: "g2" },
};
const matching: PracticeQuestion = {
  kind: "matching", prompt: "صِل:", left: [{ id: "l1", text: "Switch#" }, { id: "l2", text: "وضع المستخدم" }],
  right: [{ id: "r1", text: "الوضع المتقدّم" }, { id: "r2", text: "Switch>" }], pairs: { l1: "r1", l2: "r2" },
};

describe("the reader's choice surfaces carry the direction", () => {
  it("multiple choice (interactive): each option text in a <bdi> with its direction; the radio keeps its accessible name", () => {
    render(<PracticeBlockView question={mc} />);
    expect(dirOf(screen.getByText("Switch>"))).toBe("ltr");
    expect(dirOf(screen.getByText("Switch(config)#"))).toBe("ltr");
    expect(dirOf(screen.getByText("-12"))).toBe("ltr");
    expect(dirOf(screen.getByText("PAN — شبكة شخصية"))).toBe("rtl");
    expect(screen.getByRole("radio", { name: "Switch(config)#" })).toBeTruthy();
  });

  it("multiple choice (reveal, wrong pick): the right option in the verdict line keeps its direction", () => {
    render(<PracticeBlockView question={mc} reveal />);
    fireEvent.click(screen.getByRole("radio", { name: "-12" }));
    const verdict = screen.getByRole("status");
    expect(verdict.textContent).toContain("الإجابة الصحيحة: Switch(config)#");
    expect(dirOf(within(verdict).getByText("Switch(config)#"))).toBe("ltr");
  });

  it("static shape (a served block with no server to ask): options and items too", () => {
    render(<PracticeBlockView question={mc} serverCheck />);
    expect(dirOf(screen.getByText("Switch(config)#"))).toBe("ltr");
    expect(dirOf(screen.getByText("PAN — شبكة شخصية"))).toBe("rtl");
    cleanup();
    render(<PracticeBlockView question={ordering} serverCheck />);
    expect(dirOf(screen.getByText("int sum = 0;"))).toBe("ltr");
    expect(dirOf(screen.getByText("اطبع المجموع"))).toBe("rtl");
  });

  it("ordering: rows and the right order shown after a wrong answer (reveal)", () => {
    const { container } = render(<PracticeBlockView question={ordering} reveal />);
    expect(dirOf(screen.getByText("int sum = 0;"))).toBe("ltr");
    expect(dirOf(screen.getByText('Console.WriteLine("أدخل عمرك:");'))).toBe("ltr");
    expect(dirOf(screen.getByText("اطبع المجموع"))).toBe("rtl");
    fireEvent.click(screen.getByRole("button", { name: "تحقّق" }));
    const fix = container.querySelector(".learning-practice-fixlist");
    expect(fix).toBeTruthy();
    for (const li of fix!.querySelectorAll("li")) expect(li.querySelector("bdi")?.getAttribute("dir")).toBe(choiceTextDir(li.textContent ?? ""));
  });

  it("classify: each item; matching: each left term, each right term's <option>, and the correction after a wrong pair", () => {
    render(<PracticeBlockView question={classify} />);
    expect(dirOf(screen.getByText("-12"))).toBe("ltr");
    expect(dirOf(screen.getByText("[0, 1]"))).toBe("ltr");
    cleanup();
    const { container } = render(<PracticeBlockView question={matching} reveal />);
    expect(dirOf(screen.getByText("Switch#"))).toBe("ltr");
    expect(dirOf(screen.getByText("وضع المستخدم"))).toBe("rtl");
    const opts = [...container.querySelectorAll("select option[value]")].filter(o => o.getAttribute("value"));
    expect(opts.find(o => o.textContent === "Switch>")?.getAttribute("dir")).toBe("ltr");
    expect(opts.find(o => o.textContent === "الوضع المتقدّم")?.getAttribute("dir")).toBe("rtl");
    const selects = container.querySelectorAll("select");
    fireEvent.change(selects[0], { target: { value: "r2" } });
    fireEvent.change(selects[1], { target: { value: "r1" } });
    fireEvent.click(screen.getByRole("button", { name: "تحقّق" }));
    const fixes = [...container.querySelectorAll(".learning-practice-fix")];
    expect(fixes.length).toBeGreaterThan(0);
    for (const f of fixes) expect(f.querySelector("bdi")).toBeTruthy();
  });
});

describe("scope: the reader only, never the exam's question card", () => {
  it("the exam's StudentQuestionCard does not use the reader's choice isolate (an exam's rendering is a product surface)", () => {
    const card = readFileSync(join(process.cwd(), "src/StudentQuestionCard.tsx"), "utf8");
    expect(card).not.toMatch(/ChoiceText|choiceDirection|choiceTextDir/);
  });
});
