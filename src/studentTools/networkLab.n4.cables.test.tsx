// @vitest-environment happy-dom
// N4 — «مختبر الشبكات»: a cable picked on the diagram or in the list shows its details and can be deleted; each cable end has a status
// light (green up / hollow red down) that follows `shutdown` / `no shutdown`; «صِل بجهاز» in a device's panel connects from the keyboard
// through the same port chooser and gives focus back.
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, cleanup, fireEvent, screen, act, within } from "@testing-library/react";
import NetworkLabTool from "./NetworkLabTool";
import Net2Diagram from "../networkTopology2/Net2Diagram";

const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); localStorage.clear(); });
const lab = () => screen.getByTestId("network-lab");
const click = async (el: Element) => { fireEvent.click(el); await tick(); };
const button = (name: string | RegExp, root: HTMLElement = lab()) => within(root).getByRole("button", { name });
const svg = () => within(lab()).getByTestId("network-lab-diagram").querySelector("svg")!;
async function openDevice(name: RegExp) {
  await click(within(within(lab()).getByTestId("network-lab-devices")).getByRole("button", { name }));
  return within(lab()).getByTestId("network-lab-device");
}
/** Connects through the keyboard way: «صِل بجهاز» in the first device's panel, then the chooser's «صِل» (its proposed ports). */
async function connectByKeyboard(from: RegExp, to: string) {
  const panel = await openDevice(from);
  fireEvent.change(within(panel).getByTestId("network-lab-connect-with"), { target: { value: to } }); await tick();
  const pop = within(lab()).getByTestId("network-lab-connect");
  await click(within(pop).getByRole("button", { name: "صِل" }));
}

describe("the keyboard way to connect", () => {
  it("«صِل بجهاز» opens the port chooser with focus on its first port; «صِل» connects and focus comes back", async () => {
    render(<NetworkLabTool />);
    await click(button("+ سويتش")); await click(button("+ حاسوب"));
    const panel = await openDevice(/^SW1/);
    const chooser = within(panel).getByTestId("network-lab-connect-with") as HTMLSelectElement;
    expect([...chooser.options].map(o => o.value)).toEqual(["", "pc1"]);
    fireEvent.change(chooser, { target: { value: "pc1" } }); await tick();
    const pop = within(lab()).getByTestId("network-lab-connect");
    expect(document.activeElement).toBe(within(pop).getByRole("combobox", { name: "منفذ SW1" }));
    expect(within(pop).getByTestId("network-lab-connect-cable").textContent).toMatch(/مستقيم/);
    await click(within(pop).getByRole("button", { name: "صِل" }));
    expect(within(lab()).getByTestId("network-lab-links").textContent).toMatch(/SW1 f0\/1 ↔ PC1 eth0/);
    expect(document.activeElement).toBe(within(lab()).getByTestId("network-lab-connect-with"));
    // the PC's only Ethernet port is used now: it is no longer offered, and its own chooser says so
    expect([...(within(lab()).getByTestId("network-lab-connect-with") as HTMLSelectElement).options].map(o => o.value)).toEqual([""]);
    const pc = await openDevice(/^PC1/);
    expect((within(pc).getByTestId("network-lab-connect-with") as HTMLSelectElement).disabled).toBe(true);
  });
});

describe("picking a cable", () => {
  it("a click on a cable in the diagram shows its type and state; «احذف هذا الكابل» removes it", async () => {
    render(<NetworkLabTool />);
    await click(button("+ راوتر")); await click(button("+ راوتر"));
    await connectByKeyboard(/^R1/, "r2");
    await click(svg().querySelector("[data-testid='net2-link-hit-l1']")!);
    const info = within(lab()).getByTestId("network-lab-cable");
    expect(info.textContent).toMatch(/R1 g0\/0 ↔ R2 g0\/0/);
    expect(info.textContent).toMatch(/كابل متقاطع/);
    expect(within(info).getByTestId("network-lab-cable-state").getAttribute("data-up")).toBe("false");   // router ports start shut down
    expect(svg().querySelector("[data-link-id='l1']")!.getAttribute("class")).toBe("is-picked");
    expect(within(lab()).queryByTestId("network-lab-device")).toBeNull();                                // a cable OR a device is shown
    // the list marks the same cable, and its button toggles the details
    const item = within(lab()).getByRole("button", { name: /تفاصيل الكابل R1 g0\/0/ });
    expect(item.getAttribute("aria-pressed")).toBe("true");
    await click(button("احذف هذا الكابل"));
    expect(within(lab()).queryByTestId("network-lab-cable")).toBeNull();
    expect(within(lab()).queryByTestId("network-lab-links")).toBeNull();
  });

  it("the list opens the same details from the keyboard; Escape and a click on the empty diagram close them", async () => {
    render(<NetworkLabTool />);
    await click(button("+ سويتش")); await click(button("+ حاسوب"));
    await connectByKeyboard(/^SW1/, "pc1");
    await click(within(lab()).getByRole("button", { name: /تفاصيل الكابل SW1 f0\/1/ }));
    expect(within(lab()).getByTestId("network-lab-cable").textContent).toMatch(/يعمل/);
    fireEvent.keyDown(button("إغلاق"), { key: "Escape" }); await tick();
    expect(within(lab()).queryByTestId("network-lab-cable")).toBeNull();
    await click(within(lab()).getByRole("button", { name: /تفاصيل الكابل SW1 f0\/1/ }));
    await click(svg());
    expect(within(lab()).queryByTestId("network-lab-cable")).toBeNull();
  });
});

describe("port status lights", () => {
  it("each cable end has a light: green while the link is up, hollow red after shutdown, green again after no shutdown", async () => {
    render(<NetworkLabTool />);
    await click(button("+ سويتش")); await click(button("+ حاسوب"));
    await connectByKeyboard(/^SW1/, "pc1");
    const lights = () => [...svg().querySelectorAll("[data-link-id='l1'] .net2-light")].map(c => c.getAttribute("data-up"));
    expect(lights()).toEqual(["true", "true"]);
    const sw = await openDevice(/^SW1/);
    const run = async (line: string) => {
      fireEvent.change(within(sw).getByPlaceholderText(/اكتب الأمر/), { target: { value: line } });
      await click(within(sw).getByRole("button", { name: "تنفيذ" }));
    };
    for (const line of ["enable", "configure terminal", "interface f0/1", "shutdown"]) await run(line);
    expect(lights()).toEqual(["false", "false"]);
    expect(svg().querySelector("[data-link-id='l1'] .net2-light")!.getAttribute("class")).toMatch(/is-down/);
    await run("no shutdown");
    expect(lights()).toEqual(["true", "true"]);
  });

  it("the exam / authoring diagram has no lights and no cable picking", () => {
    render(<Net2Diagram title="t" config={{ v: 2, devices: [{ id: "sw1", kind: "switch", label: "SW1", x: 0.1, y: 0.1 }, { id: "pc1", kind: "pc", label: "PC1", x: 0.5, y: 0.5 }],
      links: [{ id: "l1", a: { deviceId: "sw1", port: "f0/1" }, b: { deviceId: "pc1", port: "eth0" } }] } as never} />);
    const s = screen.getByTestId("net2-diagram").querySelector("svg")!;
    expect(s.querySelector(".net2-light, .net2-link-hit, .net2-link-pick")).toBeNull();
  });
});
