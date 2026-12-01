// @vitest-environment happy-dom
// WL-V — «محاكي Regex» through the REAL activity host: exact registry identity; a config the strict reader refuses → «غير متوفر»;
// every value gets its verdict at once (and «only part matches» when ^ $ are missing); a bad pattern is said in Arabic; a task's goals
// tick as the pattern becomes right; the solution is not in the page before «أظهر الحل»; the events never carry what was typed.
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, fireEvent, waitFor, act } from "@testing-library/react";
import LearningActivityHost from "../activities/LearningActivityHost";
import { productionActivityRegistry, type LearningActivityEvent } from "../activities/engine";
import type { SimulationBlock } from "../content/types";

afterEach(() => { cleanup(); });

const block = (config: Record<string, unknown>, version = 1): SimulationBlock => ({
  id: "rx", type: "simulation", origin: "teacher-enrichment", simulationType: "regex-tester", version, title: "تجربة",
  capabilities: { fullscreen: true, reset: true, interactive: true }, config, fallback: { text: "محاكي" },
});
const mount = async (b: SimulationBlock, onEvent?: (e: LearningActivityEvent) => void) => {
  const r = render(<LearningActivityHost block={b} courseId="883589w" emit={onEvent} />);
  await waitFor(() => { if (!r.container.querySelector(".weblab, .weblab-empty")) throw new Error("not yet"); });
  return r;
};
const setPattern = async (c: HTMLElement, p: string) => { await act(async () => { fireEvent.change(c.querySelector("input.weblab-regex-input")!, { target: { value: p } }); }); };
const verdicts = (c: HTMLElement, root: ParentNode = c) => [...root.querySelectorAll(".weblab-regex-line")].map(li => [li.querySelector(".weblab-regex-value")!.textContent, li.querySelector(".weblab-regex-verdict")!.textContent]);

describe("«محاكي Regex»", () => {
  it("resolves by exact family, key and version", () => {
    expect(productionActivityRegistry.resolve(block({}))?.key).toBe("regex-tester");
    expect(productionActivityRegistry.resolve(block({}, 2))).toBeUndefined();
  });
  it("says it is unavailable for a config it does not expect", async () => {
    const r = await mount(block({ mode: "example", pattern: "a", samples: ["a"], surprise: true }));
    expect(r.container.querySelector(".weblab-empty")?.textContent).toBe("هذا النشاط التفاعلي غير متوفر حاليًا.");
  });
  it("gives every value its verdict at once, highlights the match, and says when only part matches", async () => {
    const r = await mount(block({ mode: "example", pattern: "\\d{9}", samples: ["123456789", "12345", "1234567890"] }));
    expect(verdicts(r.container)).toEqual([["123456789", "مقبول"], ["12345", "مرفوض"], ["1234567890", "مقبول — لكن جزء فقط يطابق (أضف ^ و $)"]]);
    expect(r.container.querySelector(".weblab-regex-line mark")?.textContent).toBe("123456789");
    await setPattern(r.container, "^\\d{9}$");
    expect(verdicts(r.container).map(v => v[1])).toEqual(["مقبول", "مرفوض", "مرفوض"]);
    await act(async () => { fireEvent.change(r.container.querySelector("textarea.weblab-regex-values")!, { target: { value: "987654321\nabc" } }); });
    expect(verdicts(r.container).map(v => v[1])).toEqual(["مقبول", "مرفوض"]);
  });
  it("a pattern quoted in the Arabic instruction is an isolated left-to-right piece; a lone parenthesis stays in the paragraph", async () => {
    const r = await mount(block({ mode: "example", pattern: "a", samples: ["a"], intro: "لاحظ (عشرة أرقام): أضف ^ و $ هكذا: ^\\d{9}$ ثم (050|052)." }));
    const intro = r.container.querySelector(".weblab-intro")!;
    expect([...intro.querySelectorAll("bdi")].map(b => [b.getAttribute("dir"), b.textContent])).toEqual([["ltr", "^"], ["ltr", "$"], ["ltr", "^\\d{9}$"], ["ltr", "(050|052)."]]);
    expect(intro.textContent).toBe("لاحظ (عشرة أرقام): أضف ^ و $ هكذا: ^\\d{9}$ ثم (050|052).");
  });
  it("says a bad pattern in Arabic with its place; a runaway pattern is stopped, not frozen", async () => {
    const r = await mount(block({ mode: "example", pattern: "(05", samples: ["05"] }));
    expect(r.container.querySelector(".weblab-error")?.textContent).toBe("عند الحرف 1: القوس ( لم يُغلق. أضف ) في المكان المناسب.");
    await setPattern(r.container, "(a+)+$");
    await act(async () => { fireEvent.change(r.container.querySelector("textarea.weblab-regex-values")!, { target: { value: "a".repeat(30) + "b" } }); });
    expect(verdicts(r.container)[0][1]).toMatch(/بلا نهاية/);
  });
  it("a task: the goals tick as the pattern becomes right; the solution is hidden until asked; events carry no text", async () => {
    const events: LearningActivityEvent[] = [];
    const r = await mount(block({ mode: "task", pattern: "05", solution: "^05\\d{8}$", goals: [
      { label: "يقبل", check: "accepts", values: ["0501234567"] }, { label: "يرفض", check: "rejects", values: ["05012345678", "0601234567"] },
    ] }), e => events.push(e));
    const met = () => [...r.container.querySelectorAll(".weblab-goal")].map(g => g.getAttribute("data-met") === "true");
    expect(met()).toEqual([true, false]);
    expect(r.container.textContent).not.toContain("^05\\d{8}$");
    await setPattern(r.container, "05\\d{8}");
    expect(met()).toEqual([true, false]);
    await setPattern(r.container, "^05\\d{8}$");
    expect(met()).toEqual([true, true]);
    expect(r.container.querySelector(".weblab-done")?.textContent).toBe("أحسنت! أنجزت المهمة كلها.");
    await act(async () => { fireEvent.click([...r.container.querySelectorAll("button")].find(b => b.textContent === "أظهر الحل")!); });
    expect(r.container.querySelector(".weblab-solution-code")?.textContent).toBe("^05\\d{8}$");
    expect(JSON.stringify(events)).not.toMatch(/05\\\\d|0501234567/);
    expect(events.some(e => e.type === "interaction" && e.name === "weblab-done")).toBe(true);
  });
});
