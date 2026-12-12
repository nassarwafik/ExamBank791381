// @vitest-environment happy-dom
// AUTO-I2 (docs/enterprise-automata-image-i2.md) — «آلة من صورة», the second phase on the lab's screen:
//   • the kinds this lab opens are read, and the teacher is told which before confirming; a kind it does not open changes nothing;
//   • the states are drawn where the picture has them when their places were read — and the review says which it is;
//   • «راجِع هذه أولًا»: the states and arrows that were not read with confidence, named; a press chooses one on the drawing where the
//     drawing is beside the panel (the studio, with a mouse) — plain names elsewhere; the marks follow the machine as it is corrected.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import AutomataLabTool from "./AutomataLabTool";
import { LabImageContext, type LabImageReader, type LabImageReply } from "./labImageContext";
import { resetLabStudioPrefsForTests } from "./automataLabStudioPrefs";

// the device's part (decoding and re-encoding a picture) is proven in automataLabImage.i1.test.ts and in real Chromium
const prepared = vi.hoisted(() => ({ result: null as unknown }));
vi.mock("./automataLabImage", async original => ({
  ...(await original<typeof import("./automataLabImage")>()),
  prepareLabPicture: vi.fn(async () => prepared.result),
}));

const ALL = { id: "automataLab" as const, kinds: ["DFA" as const, "NFA" as const, "PDA" as const, "TM" as const] };
const FINITE = { id: "automataLab" as const, kinds: ["DFA" as const, "NFA" as const] };
const DFA = { kind: "DFA", states: ["A", "B", "C"], alphabet: ["0", "1"], start: "A", accept: ["C"], transitions: [["A", "0", "B"], ["A", "1", "A"], ["B", "0", "C"], ["B", "1", "A"], ["C", "0", "C"], ["C", "1", "C"]] };
const PDA = {
  kind: "PDA", states: ["q0", "q1", "q2"], alphabet: ["a", "b"], start: "q0", accept: ["q2"], bottom: "⏊",
  transitions: [{ from: "q0", read: "a", top: "⏊", op: "push", write: "S", to: "q0" }, { from: "q0", read: "a", top: "S", op: "push", write: "S", to: "q0" }, { from: "q0", read: "b", top: "S", op: "pop", write: "S", to: "q1" }, { from: "q1", read: "b", top: "S", op: "pop", write: "S", to: "q1" }],
};
const TM = { kind: "TM", states: ["q0", "q1"], alphabet: ["a", "b"], start: "q0", accept: ["q1"], blank: "∆", transitions: [{ from: "q0", read: "a", write: "b", move: "R", to: "q0" }, { from: "q0", read: "∆", write: "∆", move: "S", to: "q1" }] };
const COPY = new Blob([new Uint8Array(40)], { type: "image/jpeg" });
const PHOTO = new File([new Uint8Array(900)], "board.png", { type: "image/png" });

const pointer = (fine: boolean) => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: fine && q === "(pointer: fine)", media: q, addEventListener() {}, removeEventListener() {} })));
const replies = (body: Record<string, unknown>) => vi.fn<LabImageReader>(async (): Promise<LabImageReply> => ({ status: 200, body: { ok: true, notes: [], ...body } }));
type Config = Parameters<typeof AutomataLabTool>[0]["config"];
function lab(reader: LabImageReader, o: { config?: Config; studio?: boolean } = {}) {
  pointer(o.studio === true);
  return render(<LabImageContext.Provider value={reader}><AutomataLabTool config={o.config ?? ALL} files full={o.studio === true} /></LabImageContext.Provider>);
}
const stateNames = () => [...screen.getByTestId("tool-automataLab").querySelectorAll(".learning-autodesign-statename")].map(e => e.textContent);
const phase = async (at: string) => waitFor(() => expect(screen.getByTestId("alab-image").dataset.phase).toBe(at));
async function readPicture() {
  fireEvent.change(screen.getByTestId("alab-image-input"), { target: { files: [PHOTO] } });
  await phase("confirm");
  fireEvent.click(screen.getByTestId("alab-image-read"));
}
/** The kind chosen in the stacked lab's «نوع الآلة» (radio buttons). */
const kindNow = () => ([...document.querySelectorAll<HTMLInputElement>(".alab-kinds input[type=radio]")].find(r => r.checked)?.closest("label")?.textContent ?? "").trim();

const URL_OWN = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
beforeEach(() => {
  resetLabStudioPrefsForTests();
  prepared.result = { ok: true, picture: COPY, width: 800, height: 600 };
  URL.createObjectURL = vi.fn(() => "blob:picture");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); resetLabStudioPrefsForTests(); Object.assign(URL, URL_OWN); });

describe("I2 — the kinds that are read", () => {
  it("before confirming, the teacher is told which kinds THIS lab reads — never a kind it does not open", async () => {
    lab(replies({ automaton: DFA }));
    fireEvent.change(screen.getByTestId("alab-image-input"), { target: { files: [PHOTO] } });
    await phase("confirm");
    expect(screen.getByTestId("alab-image-terms").textContent).toContain("يُقرأ من الصورة ما يفتحه هذا المختبر: الأوتومات المنتهي، وأوتومات المكدّس، وآلة تورنغ.");
    cleanup();
    lab(replies({ automaton: DFA }), { config: FINITE });
    fireEvent.change(screen.getByTestId("alab-image-input"), { target: { files: [PHOTO] } });
    await phase("confirm");
    const terms = screen.getByTestId("alab-image-terms").textContent ?? "";
    expect(terms).toContain("يُقرأ من الصورة ما يفتحه هذا المختبر: الأوتومات المنتهي.");
    expect(terms).not.toMatch(/المكدّس|تورنغ/);
    cleanup();
    lab(replies({ automaton: PDA }), { config: { id: "automataLab", kinds: ["PDA", "TM"] } });
    fireEvent.change(screen.getByTestId("alab-image-input"), { target: { files: [PHOTO] } });
    await phase("confirm");
    expect(screen.getByTestId("alab-image-terms").textContent).toContain("يُقرأ من الصورة ما يفتحه هذا المختبر: أوتومات المكدّس، وآلة تورنغ.");
  });

  it("a push-down automaton read from a picture becomes the lab's machine: its kind, its states, its count", async () => {
    lab(replies({ automaton: PDA }));
    await readPicture();
    await phase("review");
    expect(kindNow()).toBe("أوتومات مكدّس");
    expect(stateNames()).toEqual(["q0", "q1", "q2"]);
    expect(screen.getByTestId("alab-image-result").textContent).toContain("قُرئ من الصورة: أوتومات مكدّس، ٣ حالات و٤ انتقالات.");
  });

  it("a Turing machine too — and «أعد آلتي السابقة» brings back the machine of another kind that was being built", async () => {
    lab(replies({ automaton: TM }));
    fireEvent.click(screen.getByRole("button", { name: /^افتح مثالًا/ }));
    const before = stateNames(), kindBefore = kindNow();
    await readPicture();
    await phase("review");
    expect(kindNow()).toBe("آلة تورنغ");
    expect(screen.getByTestId("alab-image-result").textContent).toContain("قُرئ من الصورة: آلة تورنغ، حالتان وانتقالان.");
    fireEvent.click(screen.getByTestId("alab-image-restore"));
    expect(kindNow()).toBe(kindBefore);
    expect(stateNames()).toEqual(before);
  });

  it("a kind this lab does not open: said, nothing in the lab changes, and no «أعد المحاولة» (the same picture would be read the same)", async () => {
    const reader = replies({ automaton: PDA });
    lab(reader, { config: FINITE });
    await readPicture();
    await phase("failed");
    expect(screen.getByTestId("alab-image-failed").textContent).toContain("أوتومات مكدّس");
    expect(screen.queryByTestId("alab-image-retry")).toBeNull();
    expect(stateNames()).toEqual(["q0"]);
    expect(reader).toHaveBeenCalledTimes(1);
  });
});

describe("I2 — where the states are", () => {
  it("places were read: the review says the states are in the picture's order", async () => {
    lab(replies({ automaton: DFA, layout: { A: [0, 1], B: [1, 0], C: [2, 1] } }));
    await readPicture();
    await phase("review");
    expect(screen.getByTestId("alab-image-result").textContent).toContain("الحالات مرسومة بترتيبها في الصورة.");
  });
  it("no places, or places the lab refuses: the machine is read all the same, and the review says the lab arranged it", async () => {
    for (const layout of [undefined, { A: [0, 0], B: [99, 0] }]) {
      lab(replies({ automaton: DFA, layout }));
      await readPicture();
      await phase("review");
      expect(stateNames()).toEqual(["A", "B", "C"]);
      expect(screen.getByTestId("alab-image-result").textContent).toContain("لم تُؤخذ أماكن الحالات من الصورة: رتّبها المختبر");
      cleanup();
    }
  });
  it("in the studio the drawing has the states where the reply places them: B above, between A and C", async () => {
    lab(replies({ automaton: DFA, layout: { A: [0, 1], B: [1, 0], C: [2, 1] } }), { studio: true });
    await readPicture();
    await phase("review");
    const at = (q: string) => {
      const text = [...document.querySelectorAll(".alab-canvas .learning-automaton-state text")].find(t => t.textContent === q) as SVGTextElement;
      return { x: Number(text.getAttribute("x")), y: Number(text.getAttribute("y")) };
    };
    const a = at("A"), b = at("B"), c = at("C");
    expect(a.x).toBeLessThan(b.x);
    expect(b.x).toBeLessThan(c.x);
    expect(b.y).toBeLessThan(a.y);
    expect(a.y).toBe(c.y);
  });
});

describe("I2 — «راجِع هذه أولًا»", () => {
  const MARKED = { automaton: DFA, review: { states: ["B"], arrows: [["A", "B"], ["C", "C"], ["Z", "A"]] } };
  it("nothing marked: the section is not there", async () => {
    lab(replies({ automaton: DFA }));
    await readPicture();
    await phase("review");
    expect(screen.queryByTestId("alab-image-marks")).toBeNull();
  });
  it("the stacked lab: the states and arrows are NAMED (no drawing beside the panel to choose on) — and a mark is said to be a hint only", async () => {
    lab(replies(MARKED));
    await readPicture();
    await phase("review");
    const marks = screen.getByTestId("alab-image-marks");
    expect(within(marks).queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByTestId("alab-image-marked-states").textContent).toBe("حالات:B");
    expect(screen.getByTestId("alab-image-marked-arrows").textContent).toBe("أسهم:A → BC → C");   // Z → A is not an arrow of the machine
    expect(marks.textContent).toContain("العلامة تلميح فقط: ما لا علامة عليه يُقارَن بالصورة أيضًا.");
    expect(marks.textContent).not.toContain("اضغط اسمًا");
  });
  it("the studio: a name is a button that chooses the state on the drawing; an arrow's chooses the state it leaves", async () => {
    lab(replies(MARKED), { studio: true });
    await readPicture();
    await phase("review");
    const marks = screen.getByTestId("alab-image-marks");
    expect(marks.textContent).toContain("اضغط اسمًا ليُختار على الرسم.");
    const canvas = document.querySelector(".alab-canvas") as HTMLElement;
    fireEvent.click(within(marks).getByRole("button", { name: "اختر B على الرسم" }));
    expect(within(canvas).getByText("اختيرت الحالة B على الرسم.")).toBeTruthy();
    fireEvent.click(within(marks).getByRole("button", { name: "السهم من C إلى C: اختر C على الرسم" }));
    expect(within(canvas).getByText("اختيرت الحالة C على الرسم.")).toBeTruthy();
    fireEvent.click(within(marks).getByRole("button", { name: "السهم من A إلى B: اختر A على الرسم" }));
    expect(within(canvas).getByText("اختيرت الحالة A على الرسم.")).toBeTruthy();   // the state the arrow LEAVES, not the one it enters
    expect(within(marks).getAllByRole("button").map(b => b.textContent)).toEqual(["B", "A → B", "C → C"]);
  });
  it("the marks follow the machine: a marked state the teacher deletes is no longer named, nor the arrows that went with it", async () => {
    lab(replies(MARKED));
    await readPicture();
    await phase("review");
    fireEvent.click(screen.getByRole("button", { name: "احذف الحالة B" }));
    expect(screen.queryByTestId("alab-image-marked-states")).toBeNull();
    expect(screen.getByTestId("alab-image-marked-arrows").textContent).toBe("أسهم:C → C");
    fireEvent.click(screen.getByRole("button", { name: "احذف الحالة C" }));
    expect(screen.queryByTestId("alab-image-marks")).toBeNull();
    expect(screen.getByTestId("alab-image").dataset.phase).toBe("review");   // the review itself stays
  });
  it("a push-down automaton's arrows are marked by their two states", async () => {
    lab(replies({ automaton: PDA, review: { states: [], arrows: [["q0", "q1"], ["q1", "q2"]] } }));
    await readPicture();
    await phase("review");
    expect(screen.getByTestId("alab-image-marked-arrows").textContent).toBe("أسهم:q0 → q1");
  });
});
