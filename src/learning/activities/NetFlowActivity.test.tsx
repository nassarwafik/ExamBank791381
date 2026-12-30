// @vitest-environment happy-dom
// NET4 — «تتبّع الرزمة»: the reader of its data, the author's check of a written flow, and the player.
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import NetFlowActivity from "./NetFlowActivity";
import { messageAt, netFlowProblems, readNetFlow, type NetFlowConfig } from "./netFlow";
import type { ActivityBlock } from "../content/types";

afterEach(() => { cleanup(); vi.useRealTimers(); });

const CFG: NetFlowConfig = {
  height: 160,
  nodes: [{ id: "pc1", kind: "pc", label: "PC1", x: 50, y: 60 }, { id: "r1", kind: "router", label: "R1", x: 180, y: 60 }, { id: "pc2", kind: "pc", label: "PC2", x: 310, y: 60 }],
  links: [{ a: "pc1", b: "r1", aPort: "eth0", bPort: "g0/0" }, { a: "r1", b: "pc2" }],
  scenarios: [
    { id: "ok", label: "يصل", steps: [
      { at: "pc1", to: ["r1"], message: "ICMP", fields: [{ name: "Destination MAC", value: "R1" }, { name: "TTL", value: "128" }], note: "PC1 يرسل إلى البوابة." },
      { at: "r1", to: ["pc2"], message: "ICMP", fields: [{ name: "Destination MAC", value: "PC2", changed: true }, { name: "TTL", value: "127", changed: true }], note: "الراوتر يبدّل عناوين MAC.",
        ask: { question: "ما الذي يتغيّر؟", options: ["عنوان IP", "عنوان MAC"], answer: 1, why: "لكل شبكة إطار جديد." } },
      { at: "pc2", note: "وصلت الرسالة.", end: "delivered" },
    ] },
    { id: "fault", label: "عطل", steps: [{ at: "pc1", note: "لا توجد بوابة.", end: "dropped" }], repair: { symptom: "لا رد", cause: "لا بوابة", commands: ["R1(config-if)# no shutdown"], check: "نعيد ping" } },
  ],
};
const copy = (change: (c: NetFlowConfig) => void) => { const c = structuredClone(CFG); change(c); return c; };
const show = (config: unknown, over: Record<string, unknown> = {}) => render(<NetFlowActivity block={{ id: "b", type: "simulation", simulationType: "net-flow", version: 1, title: "تتبّع", origin: "teacher-enrichment", config } as unknown as ActivityBlock}
  courseId="791381" reducedMotion={false} fullscreen={false} commands={{ reset: 0, replay: 0 }} emit={() => {}} {...over} />);
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("the author's check of a written flow", () => {
  it("finds nothing in a right flow", () => { expect(netFlowProblems(CFG)).toEqual([]); });
  it.each<[string, (c: NetFlowConfig) => void, RegExp]>([
    ["a hop with no link", c => { c.scenarios[0].steps[0].to = ["pc2"]; }, /no link pc1 – pc2/],
    ["a cut link crossed", c => { c.links[0].kind = "down"; }, /cut link/],
    ["a change not marked", c => { delete c.scenarios[0].steps[1].fields![0].changed; }, /without being marked/],
    ["a mark on what did not change", c => { c.scenarios[0].steps[1].fields![0].value = "R1"; }, /marked changed but is not/],
    ["a TTL that falls by two", c => { c.scenarios[0].steps[1].fields![1].value = "126"; }, /TTL 128 to 126/],
    ["a switch that rewrites an address", c => { c.nodes[1].kind = "switch"; }, /only a router changes/],
    ["no ending", c => { delete c.scenarios[0].steps[2].end; }, /neither delivered nor dropped/],
    ["an ending before the last step", c => { c.scenarios[0].steps[0].end = "dropped"; }, /ends before/],
    ["a device outside the drawing", c => { c.nodes[0].x = 5; }, /outside the drawing/],
  ])("%s", (_n, change, says) => { expect(netFlowProblems(copy(change)).join("\n")).toMatch(says); });
  it("broken data is refused whole", () => {
    expect(readNetFlow(CFG)).not.toBeNull();
    for (const bad of [null, {}, copy(c => { c.links[0].a = "x"; }), copy(c => { c.scenarios[0].steps[1].ask!.answer = 7; }), copy(c => { c.scenarios = []; }), copy(c => { c.scenarios[0].steps[0].to = ["x"]; })]) expect(readNetFlow(bad)).toBeNull();
  });
  it("a step without fields keeps the last ones, no longer «changed»", () => {
    expect(messageAt(CFG.scenarios[0].steps, 2).fields).toEqual([{ name: "Destination MAC", value: "PC2" }, { name: "TTL", value: "127" }]);
  });
});

/** A sentence as it is read: its Latin words stand in their own <bdi>. */
const said = (text: string) => [...document.querySelectorAll(".netlab p")].some(p => p.textContent!.includes(text));

describe("the player", () => {
  it("keeps commands and addresses in their own direction inside an Arabic sentence", () => {
    show(copy(c => { c.scenarios[0].steps[0].note = "اكتب ip route 10.0.0.0 255.0.0.0 ثم Router(config-if)# exit (القناع /24)."; }));
    press("التالي");
    expect([...document.querySelectorAll(".netlab-step p bdi")].map(b => [b.getAttribute("dir"), b.textContent])).toEqual([["ltr", "ip route 10.0.0.0 255.0.0.0"], ["ltr", "Router(config-if)# exit"], ["ltr", "/24"]]);
  });
  it("goes step by step, asks before the step, and says why", () => {
    show(CFG);
    press("التالي");
    expect(said("PC1 يرسل إلى البوابة.")).toBe(true);
    press("التالي");
    expect(screen.getByText("ما الذي يتغيّر؟")).toBeTruthy();
    expect(said("الراوتر يبدّل عناوين MAC.")).toBe(false);
    expect((screen.getByRole("button", { name: "التالي" }) as HTMLButtonElement).disabled).toBe(true);
    press("عنوان IP");
    expect(screen.getByText("غير صحيح.")).toBeTruthy();
    expect(screen.getByText(/لكل شبكة إطار جديد/)).toBeTruthy();
    press("التالي");
    expect(said("الراوتر يبدّل عناوين MAC.")).toBe(true);
    expect(screen.getAllByText("تغيّر")).toHaveLength(2);
    press("التالي");
    expect(screen.getByText("✓ تمّ بنجاح")).toBeTruthy();
    expect(screen.getByText("توقّعات صحيحة: 0 من 1")).toBeTruthy();
    press("السابق"); press("السابق"); press("التالي");
    press("عنوان MAC");   // a second answer to the same question does not rewrite the first
    expect(screen.getByText("توقّعات صحيحة: 0 من 1")).toBeTruthy();
  });
  it("runs alone, stops at a question, goes on after it, and a pause holds it", () => {
    vi.useFakeTimers();
    show(CFG);
    press("تشغيل");
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByText("الخطوة 1 من 3")).toBeTruthy();
    press("إيقاف مؤقت");
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(screen.getByText("الخطوة 1 من 3")).toBeTruthy();
    press("تشغيل");
    act(() => { vi.advanceTimersByTime(6400); });
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(screen.getByText("ما الذي يتغيّر؟")).toBeTruthy();
    press("عنوان MAC");
    press("تشغيل");
    act(() => { vi.advanceTimersByTime(6400); });
    act(() => { vi.advanceTimersByTime(6400); });
    expect(screen.getByText("✓ تمّ بنجاح")).toBeTruthy();
    expect(vi.getTimerCount()).toBe(0);
  });
  it("without «اسألني قبل الخطوة» no question is asked", () => {
    show(CFG);
    fireEvent.click(screen.getByRole("checkbox"));
    press("التالي"); press("التالي");
    expect(said("الراوتر يبدّل عناوين MAC.")).toBe(true);
  });
  it("a fault ends with what is seen, why, the commands and the check", () => {
    show(CFG);
    press("عطل"); press("التالي");
    expect(screen.getByText("✕ لم ينجح")).toBeTruthy();
    expect(screen.getByLabelText("أوامر التصحيح").textContent).toBe("R1(config-if)# no shutdown");
    expect(said("نعيد ping")).toBe(true);
  });
  it("the shell's reset starts over; with reduced motion the message stands still", () => {
    const { rerender, container } = show(CFG, { reducedMotion: true });
    press("التالي");
    expect(container.querySelector(".netlab-packet")).not.toBeNull();
    expect(container.querySelector(".netlab-packet.is-moving")).toBeNull();
    rerender(<NetFlowActivity block={{ id: "b", type: "simulation", simulationType: "net-flow", version: 1, title: "تتبّع", origin: "teacher-enrichment", config: CFG } as unknown as ActivityBlock}
      courseId="791381" reducedMotion fullscreen={false} commands={{ reset: 1, replay: 0 }} emit={() => {}} />);
    expect(screen.getByText("3 خطوات")).toBeTruthy();
  });
  it("broken data says so", () => { show({}); expect(screen.getByRole("note").textContent).toContain("غير متوفرة"); });
});
