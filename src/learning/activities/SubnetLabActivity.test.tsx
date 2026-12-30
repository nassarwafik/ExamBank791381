// @vitest-environment happy-dom
// NET4 — «مختبر الشبكات الفرعية»: the arithmetic (against a second, bit-by-bit computation), the named mistakes and the screen.
import { describe, it, expect, afterEach, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import SubnetLabActivity from "./SubnetLabActivity";
import { exercise, ipv4, mistakeOf, parseIpv4, parsePrefix, subnetOf } from "./subnetMath";
import type { ActivityBlock } from "../content/types";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const at = (ip: string, prefix: number) => subnetOf(parseIpv4(ip)!, prefix);
/** The same results from the 32 bits as text: another way, to check the first. */
function byBits(ip: string, prefix: number) {
  const bits = ip.split(".").map(o => Number(o).toString(2).padStart(8, "0")).join(""), net = bits.slice(0, prefix), rest = 32 - prefix;
  const dotted = (b: string) => b.match(/.{8}/g)!.map(x => parseInt(x, 2)).join(".");
  return { network: dotted(net + "0".repeat(rest)), broadcast: dotted(net + "1".repeat(rest)), first: dotted(net + "0".repeat(rest - 1) + "1"), last: dotted(net + "1".repeat(rest - 1) + "0"), mask: dotted("1".repeat(prefix) + "0".repeat(rest)), wildcard: dotted("0".repeat(prefix) + "1".repeat(rest)) };
}

describe("the arithmetic", () => {
  it("known networks", () => {
    expect(at("192.168.1.70", 26)).toMatchObject({ mask: "255.255.255.192", wildcard: "0.0.0.63", network: "192.168.1.64", first: "192.168.1.65", last: "192.168.1.126", broadcast: "192.168.1.127", hosts: 62, next: "192.168.1.128", octet: 3, block: 64 });
    expect(at("172.16.45.200", 20)).toMatchObject({ mask: "255.255.240.0", network: "172.16.32.0", broadcast: "172.16.47.255", hosts: 4094, next: "172.16.48.0", octet: 2, block: 16 });
    expect(at("10.0.0.6", 30)).toMatchObject({ network: "10.0.0.4", first: "10.0.0.5", last: "10.0.0.6", broadcast: "10.0.0.7", hosts: 2 });
    expect(at("255.255.255.10", 24).next).toBeNull();
  });
  it("agrees with the bits for every prefix from 8 to 30", () => {
    for (let p = 8; p <= 30; p++) for (const ip of ["10.1.2.3", "172.31.255.254", "192.168.129.77", "223.200.100.255"]) expect(at(ip, p), ip + "/" + p).toMatchObject(byBits(ip, p));
  });
  it("reads an address and a mask, and refuses what is not one", () => {
    expect(ipv4(parseIpv4("192.168.1.70")!)).toBe("192.168.1.70");
    for (const bad of ["1.2.3", "1.2.3.256", "1.2.3.4.5", "a.b.c.d", "1.2.3.04", "", "1..2.3"]) expect(parseIpv4(bad), bad).toBeNull();
    expect([parsePrefix("/26"), parsePrefix("26"), parsePrefix("255.255.255.192"), parsePrefix("255.0.255.0"), parsePrefix("33"), parsePrefix("x")]).toEqual([26, 26, 26, null, null, null]);
    expect([parsePrefix("\u200e/24"), ipv4(parseIpv4("\u2066192.168.1.0\u2069")!)]).toEqual([24, "192.168.1.0"]);   // pasted from the page with its invisible marks
  });
  it("an exercise is a host of its network, never its first or last address", () => {
    for (const r of [0, 0.37, 0.5, 0.999999]) for (const p of [8, 12, 16, 20, 24, 26, 30]) {
      const e = exercise([p], () => r), s = subnetOf(e.ip, p);
      expect([s.network, s.broadcast]).not.toContain(s.ip);
      expect(s.ip).toMatch(/^(10|172\.(1[6-9]|2\d|3[01])|192\.168)\./);
    }
  });
  it("on /8, /16 and /24 the octet that counts is the mask's last 255, and its networks step by 1", () => {
    expect([8, 16, 24, 25].map(p => { const s = at("10.20.30.40", p); return [s.octet, s.block]; })).toEqual([[0, 1], [1, 1], [2, 1], [3, 128]]);
  });
  it("never tells a /24 that it is not a /24", () => {
    expect(mistakeOf(at("192.168.232.3", 24), "network", "192.168.0.0")).toBeNull();
    expect(mistakeOf(at("192.168.232.3", 26), "network", "192.168.0.0")).toContain("ليس ‎/24");
  });
  it("names the known mistakes", () => {
    const s = at("192.168.1.70", 26);
    expect(mistakeOf(s, "hosts", "64")).toContain("اطرح 2");
    expect(mistakeOf(s, "hosts", "63")).toContain("عنوانين");
    expect(mistakeOf(s, "broadcast", "192.168.1.128")).toContain("الشبكة التالية");
    expect(mistakeOf(s, "network", "192.168.1.127")).toContain("عنوان البث");
    expect(mistakeOf(s, "network", "192.168.1.0")).toContain("بمقدار 64");
    expect(mistakeOf(s, "network", "192.168.1")).toContain("ليس عنوان IPv4");
    expect(mistakeOf(s, "network", "192.168.1.99")).toBeNull();
  });
});

const show = (config: unknown = { ip: "192.168.1.70", prefix: 26, prefixes: [26] }) => render(<SubnetLabActivity block={{ id: "b", type: "simulation", simulationType: "subnet-lab", version: 1, title: "مختبر", origin: "teacher-enrichment", config } as unknown as ActivityBlock}
  courseId="791381" reducedMotion={false} fullscreen={false} commands={{ reset: 0, replay: 0 }} emit={() => {}} />);
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("the screen", () => {
  it("shows the solution one step at a time, or whole", () => {
    const { container } = show();
    expect(container.querySelectorAll(".netlab-solve li")).toHaveLength(0);
    press("ابدأ الحل");
    expect(container.querySelectorAll(".netlab-solve li")).toHaveLength(1);
    press("اعرض الحل كاملًا");
    expect(container.querySelectorAll(".netlab-solve li")).toHaveLength(7);
    for (const v of ["192.168.1.64", "192.168.1.127", "192.168.1.65", "192.168.1.126", "2^6 - 2 = 62"]) expect(container.textContent).toContain(v);
  });
  it("a mask of 255 and 0 only: no jump to count, neither in the solution nor in a wrong answer (NET7)", () => {
    for (const [prefix, ip, network, broadcast] of [[8, "10.20.30.40", "10.0.0.0", "10.255.255.255"], [16, "172.16.40.25", "172.16.0.0", "172.16.255.255"], [24, "172.16.40.25", "172.16.40.0", "172.16.40.255"]] as const) {
      const { container, unmount } = show({ ip, prefix, prefixes: [prefix] });
      press("اعرض الحل كاملًا");
      const said = container.querySelector(".netlab-solve")!.textContent!;
      expect(container.querySelectorAll(".netlab-solve li")).toHaveLength(7);
      for (const t of ["القناع هنا 255 أو 0 فقط", network, broadcast]) expect(said, String(prefix)).toContain(t);
      for (const t of ["256 -", "مضاعف", "القفزة"]) expect(said, String(prefix)).not.toContain(t);
      unmount();
    }
    expect(mistakeOf(at("10.20.30.40", 8), "network", "10.20.30.0")).toContain("255.0.0.0");
    expect(mistakeOf(at("10.20.30.40", 8), "network", "10.20.30.0")).not.toContain("بمقدار");
  });
  it("`wildcard: false` leaves the wildcard mask out, in the solution and in the challenge; without it the step stays (NET7)", () => {
    const cfg = { ip: "172.16.40.25", prefix: 24, prefixes: [24] };
    const first = show(cfg);
    press("اعرض الحل كاملًا");
    expect(first.container.textContent).toContain("Wildcard");
    first.unmount();
    const { container } = show({ ...cfg, wildcard: false });
    press("اعرض الحل كاملًا");
    expect(container.querySelectorAll(".netlab-solve li")).toHaveLength(6);
    expect(container.textContent).not.toContain("Wildcard");
    press("جرّب وحدك");
    fireEvent.change(screen.getByLabelText("عدد الأجهزة الممكن"), { target: { value: "254" } });
    press("تحقّق");
    press("أرِني الحل");
    expect(container.querySelectorAll(".netlab-solve li")).toHaveLength(6);
    expect(container.textContent).not.toContain("Wildcard");
  });
  it("a bad address or mask is said, and nothing is computed", () => {
    show();
    fireEvent.change(screen.getByLabelText("عنوان IP"), { target: { value: "192.168.1.300" } });
    expect(screen.getByRole("alert").textContent).toContain("بين 0 و255");
    expect(screen.queryByRole("button", { name: "ابدأ الحل" })).toBeNull();
  });
  it("a challenge: the answers are judged one by one, the solution only on request", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);   // 192.168.0.1/26
    show();
    press("جرّب وحدك");
    fireEvent.change(screen.getByLabelText("عنوان الشبكة"), { target: { value: "192.168.0.0" } });
    fireEvent.change(screen.getByLabelText("عدد الأجهزة الممكن"), { target: { value: "64" } });
    expect(screen.queryByText(/192\.168\.0\.63/)).toBeNull();
    press("تحقّق");
    expect(screen.getByRole("status").textContent).toBe("1 من 5 صحيحة");
    expect(screen.getByText(/اطرح 2/)).toBeTruthy();
    press("أرِني الحل");
    expect(screen.getByText("192.168.0.63")).toBeTruthy();
  });
  it("a wrong host count is explained by the host bits, and an open solution can be hidden after an edit", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);   // 192.168.0.1/26
    show();
    press("جرّب وحدك");
    fireEvent.change(screen.getByLabelText("عدد الأجهزة الممكن"), { target: { value: "50" } });
    press("تحقّق");
    expect(screen.getByText(/32 − 26 = 6/)).toBeTruthy();
    press("أرِني الحل");
    fireEvent.change(screen.getByLabelText("عدد الأجهزة الممكن"), { target: { value: "62" } });
    press("أخفِ الحل");
    expect(screen.queryByText("192.168.0.63")).toBeNull();
  });
});
