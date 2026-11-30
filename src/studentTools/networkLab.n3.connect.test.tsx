// @vitest-environment happy-dom
// N3 — «مختبر الشبكات»: drag-to-connect, the right cable chosen automatically, and the cable styles.
//   • the cable rule: serial ↔ serial, unlike devices straight-through, like devices crossover; the first matching free ports proposed;
//   • the three cable paths (straight, right-angled, curved) and their port labels placed outside each device;
//   • dragging a device's (+) handle onto another device opens the port chooser with matching ports and the cable type; «صِل» connects;
//     a serial port on one side keeps only serial ports on the other; Escape cancels; a drop on empty space does nothing;
//   • the cable style is a browser preference (never in the network's draft); the exam diagram draws exactly as before (no handle).
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen, act, within } from "@testing-library/react";
import NetworkLabTool from "./NetworkLabTool";
import Net2Diagram from "../networkTopology2/Net2Diagram";
import { linkGeometry } from "../networkTopology2/net2LinkGeometry";
import { cableKind, matchingPorts, proposePorts } from "./netLabCable";

const KEY = "eb.networkLab.draft.v1";
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

describe("the cable rule", () => {
  it("serial, straight-through between unlike devices, crossover between like devices", () => {
    expect(cableKind("router", "s0/0/0", "router", "s0/0/1")).toBe("serial");
    expect(cableKind("switch", "f0/1", "pc", "eth0")).toBe("straight");
    expect(cableKind("router", "g0/0", "switch", "f0/24")).toBe("straight");
    expect(cableKind("hub", "f0/1", "server", "eth0")).toBe("straight");
    expect(cableKind("ap", "eth0", "laptop", "eth0")).toBe("straight");
    expect(cableKind("switch", "g0/1", "switch", "g0/1")).toBe("crossover");
    expect(cableKind("switch", "f0/1", "hub", "f0/1")).toBe("crossover");
    expect(cableKind("router", "g0/0", "router", "g0/1")).toBe("crossover");
    expect(cableKind("router", "g0/0", "pc", "eth0")).toBe("crossover");
    expect(cableKind("pc", "eth0", "pc", "eth0")).toBe("crossover");
  });
  it("proposes the first free Ethernet pair, else a serial pair; matching ports keep the cable's kind", () => {
    expect(proposePorts(["g0/0", "g0/1", "s0/0/0"], ["f0/1", "f0/2"])).toEqual({ ap: "g0/0", bp: "f0/1" });
    expect(proposePorts(["s0/0/1"], ["g0/2", "s0/0/0"])).toEqual({ ap: "s0/0/1", bp: "s0/0/0" });
    expect(proposePorts(["s0/0/0"], ["eth0"])).toBeNull();
    expect(proposePorts([], ["eth0"])).toBeNull();
    expect(matchingPorts("s0/0/0", ["g0/0", "s0/0/0", "s0/0/1"])).toEqual(["s0/0/0", "s0/0/1"]);
    expect(matchingPorts("g0/0", ["g0/0", "s0/0/0"])).toEqual(["g0/0"]);
    expect(matchingPorts("", ["g0/0", "s0/0/0"])).toEqual(["g0/0", "s0/0/0"]);
  });
});

describe("the cable paths", () => {
  const a = { x: 100, y: 100 }, b = { x: 600, y: 400 };
  const outsideOf = (p: { x: number; y: number }, c: { x: number; y: number }) => p.x < c.x - 62 || p.x > c.x + 62 || p.y < c.y - 54 || p.y > c.y + 76;
  it("straight is one segment, right-angled is axis-aligned, curved is a cubic Bézier", () => {
    expect(linkGeometry(a, b, "straight").d).toBe("M100 100 L600 400");
    const e = linkGeometry(a, b, "elbow");
    expect(e.points).toHaveLength(4);
    e.points.slice(1).forEach((p, i) => expect(p.x === e.points[i].x || p.y === e.points[i].y).toBe(true));
    expect(e.d).toBe("M100 100 L350 100 L350 400 L600 400");
    const tall = linkGeometry({ x: 100, y: 100 }, { x: 160, y: 500 }, "elbow");
    expect(tall.d).toBe("M100 100 L100 300 L160 300 L160 500");       // vertical first when the cable runs mostly up / down
    const c = linkGeometry(a, b, "curve");
    expect(c.d).toBe("M100 100 C350 100 350 400 600 400");
  });
  it("port labels sit just outside each device, for every style; parallel cables are spread apart", () => {
    for (const style of ["straight", "elbow", "curve"] as const) {
      const g = linkGeometry(a, b, style);
      expect(outsideOf(g.la, a), style).toBe(true);
      expect(outsideOf(g.lb, b), style).toBe(true);
      expect(Math.hypot(g.la.x - a.x, g.la.y - a.y)).toBeLessThan(160);
    }
    const one = linkGeometry(a, b, "straight", 18), two = linkGeometry(a, b, "straight", -18);
    expect(one.d).not.toBe(two.d);
  });
});

// the diagram's viewBox is 1000 × 640: a box of the same size makes client pixels diagram units
const unit = { x: (x: number) => 70 + x * 860, y: (y: number) => 60 + y * 460 };
const lab = () => screen.getByTestId("network-lab");
const click = async (el: Element) => { fireEvent.click(el); await tick(); };
const button = (name: string | RegExp) => within(lab()).getByRole("button", { name });
function svg() {
  const el = within(lab()).getByTestId("network-lab-diagram").querySelector("svg")!;
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 1000, height: 640, right: 1000, bottom: 640, x: 0, y: 0, toJSON() {} } as DOMRect);
  return el;
}
async function dragConnect(from: string, to: { x: number; y: number }) {
  const s = svg();
  const handle = s.querySelector("[data-testid='net2-connect-" + from + "']")!;
  fireEvent.pointerDown(handle, { pointerId: 7, button: 0, clientX: 190, clientY: 210, pointerType: "mouse" });
  fireEvent.pointerMove(s, { pointerId: 7, clientX: to.x - 30, clientY: to.y - 20, pointerType: "mouse" });
  await tick();
  fireEvent.pointerUp(s, { pointerId: 7, clientX: to.x, clientY: to.y, pointerType: "mouse" });
  await tick();
}

describe("drag to connect", () => {
  it("dragging the switch's (+) onto a PC proposes f0/1 ↔ eth0 with a straight-through cable; «صِل» connects", async () => {
    render(<NetworkLabTool draftKey={KEY} />);
    await click(button("+ سويتش")); await click(button("+ حاسوب")); await click(button("+ حاسوب"));
    expect(svg().querySelectorAll("[data-handle='connect']").length).toBe(3);
    await dragConnect("sw1", { x: unit.x(0.25), y: unit.y(0.88) });          // onto PC2
    const pop = within(lab()).getByTestId("network-lab-connect");
    expect(pop.getAttribute("aria-label")).toBe("توصيل كابل بين SW1 وPC2");
    expect((within(pop).getByRole("combobox", { name: "منفذ SW1" }) as HTMLSelectElement).value).toBe("f0/1");
    expect((within(pop).getByRole("combobox", { name: "منفذ PC2" }) as HTMLSelectElement).value).toBe("eth0");
    expect(within(pop).getByTestId("network-lab-connect-cable").textContent).toMatch(/مستقيم/);
    fireEvent.change(within(pop).getByRole("combobox", { name: "منفذ SW1" }), { target: { value: "f0/5" } }); await tick();
    await click(within(pop).getByRole("button", { name: "صِل" }));
    expect(within(lab()).queryByTestId("network-lab-connect")).toBeNull();
    const links = within(lab()).getByTestId("network-lab-links");
    expect(links.textContent).toMatch(/SW1 f0\/5 ↔ PC2 eth0/);
    expect(links.textContent).toMatch(/كابل مستقيم/);
    expect(svg().querySelector("[data-link-id] path")!.getAttribute("class")).toMatch(/is-straight/);
    expect(within(lab()).getByTestId("network-lab-notice").textContent).toMatch(/بكابل مستقيم/);
  });

  it("two routers: an Ethernet pair is a crossover; choosing a serial port keeps only serial ports on the other side", async () => {
    render(<NetworkLabTool />);
    await click(button("+ راوتر")); await click(button("+ راوتر"));
    await dragConnect("r1", { x: unit.x(0.25), y: unit.y(0.1) });
    const pop = within(lab()).getByTestId("network-lab-connect");
    expect(within(pop).getByTestId("network-lab-connect-cable").textContent).toMatch(/متقاطع/);
    fireEvent.change(within(pop).getByRole("combobox", { name: "منفذ R1" }), { target: { value: "s0/0/0" } }); await tick();
    const other = within(pop).getByRole("combobox", { name: "منفذ R2" }) as HTMLSelectElement;
    expect([...other.options].map(o => o.value)).toEqual(["s0/0/0", "s0/0/1"]);
    expect(other.value).toBe("s0/0/0");
    expect(within(pop).getByTestId("network-lab-connect-cable").textContent).toMatch(/تسلسلي/);
    await click(within(pop).getByRole("button", { name: "صِل" }));
    expect(svg().querySelector("[data-link-id]")!.getAttribute("data-cable")).toBe("serial");
  });

  it("Escape cancels; a drop on empty space opens nothing and connects nothing", async () => {
    render(<NetworkLabTool />);
    await click(button("+ سويتش")); await click(button("+ حاسوب"));
    await dragConnect("sw1", { x: unit.x(0.08), y: unit.y(0.88) });
    fireEvent.keyDown(within(lab()).getByTestId("network-lab-connect"), { key: "Escape" }); await tick();
    expect(within(lab()).queryByTestId("network-lab-connect")).toBeNull();
    await dragConnect("sw1", { x: 900, y: 120 });
    expect(within(lab()).queryByTestId("network-lab-connect")).toBeNull();
    expect(within(lab()).queryByTestId("network-lab-links")).toBeNull();
  });

  it("a click on a device selects it without moving it (no position change is saved)", async () => {
    render(<NetworkLabTool draftKey={KEY} />);
    await click(button("+ سويتش"));
    const before = localStorage.getItem(KEY);
    const node = svg().querySelector("[data-device-id='sw1']")!;
    fireEvent.pointerDown(node, { pointerId: 3, button: 0, clientX: 138, clientY: 253, pointerType: "mouse" });
    fireEvent.pointerUp(svg(), { pointerId: 3, clientX: 138, clientY: 253, pointerType: "mouse" });
    fireEvent.click(node); await tick();
    expect(localStorage.getItem(KEY)).toBe(before);
    expect(within(lab()).getByTestId("network-lab-device").textContent).toMatch(/SW1/);
  });
});

describe("cable styles", () => {
  it("the learner picks straight, right-angled or curved; the choice is remembered in this browser, never in the network", async () => {
    render(<NetworkLabTool draftKey={KEY} />);
    await click(button("+ سويتش")); await click(button("+ حاسوب"));
    await dragConnect("sw1", { x: unit.x(0.08), y: unit.y(0.88) });
    await click(within(within(lab()).getByTestId("network-lab-connect")).getByRole("button", { name: "صِل" }));
    expect(svg().getAttribute("data-link-style")).toBe("straight");
    await click(within(lab()).getByTestId("network-lab-style-elbow"));
    expect(svg().getAttribute("data-link-style")).toBe("elbow");
    expect(within(lab()).getByTestId("network-lab-style-elbow").getAttribute("aria-pressed")).toBe("true");
    await click(within(lab()).getByTestId("network-lab-style-curve"));
    expect(svg().querySelector("[data-link-id] path")!.getAttribute("d")).toMatch(/ C/);
    expect(localStorage.getItem(KEY)).not.toMatch(/curve/);
    cleanup();
    render(<NetworkLabTool draftKey={KEY} />);
    expect(svg().getAttribute("data-link-style")).toBe("curve");
  });

  it("the exam / authoring diagram is unchanged: straight lines, no connect handle", () => {
    render(<Net2Diagram title="t" config={{ v: 2, devices: [{ id: "sw1", kind: "switch", label: "SW1", x: 0.1, y: 0.1 }, { id: "pc1", kind: "pc", label: "PC1", x: 0.5, y: 0.5 }],
      links: [{ id: "l1", a: { deviceId: "sw1", port: "f0/1" }, b: { deviceId: "pc1", port: "eth0" } }] } as never} editable onMove={() => {}} />);
    const s = screen.getByTestId("net2-diagram").querySelector("svg")!;
    expect(s.querySelector("line.net2-link")).not.toBeNull();
    expect(s.querySelector("path.net2-link")).toBeNull();
    expect(s.querySelector("[data-handle]")).toBeNull();
    expect(s.getAttribute("data-link-style")).toBeNull();
  });
});
