import { describe, it, expect } from "vitest";
import { validateNet2Config } from "./net2Model";
import { replayNet2, normalizeNet2Action } from "./net2Plugin";
import { evaluateSmartSim } from "./trustedSimPlugins";
import { createRouterSession2, createRouterState2, executeRouterCommand2, parseRouterInterfaceRange, suggestRouterCommand, type Router2Session } from "./net2RouterCli";
import { EMPTY_LAB, addDevice, addLink, type LabDeviceKind, type NetLab, type NetLabResult } from "./studentTools/networkLab";
import { replayLab } from "./studentTools/netLabReplay";

// CLI-R2 — the router CLI's second grammar (`router.command` with `grammar: 2`): `interface range` on the physical ports g0/0–g0/3, the
// checked «هل تقصد…؟» suggestion, and the network lab's interface commands (ACL, NAT, IPv6) on each port of a range. Behavioural tests
// through the plugin replay (graded on the server) and the lab replay (judged on the server for «ابنِ الشبكة» in lab mode). The first
// grammar is pinned by src/net2RouterGrammar1Freeze.test.ts. Fail-first: every `grammar: 2` router action is refused by the baseline
// normalizer (b59a61ff).
type Json = Record<string, unknown>;
const dev = (id: string, kind: string) => ({ id, kind, label: id.toUpperCase(), x: 0.5, y: 0.5 });
const CFG = (() => {
  const r = validateNet2Config({ v: 2, devices: [dev("r1", "router"), dev("pc1", "pc"), dev("pc2", "pc")] as Json[], links: [{ id: "l1", a: { deviceId: "r1", port: "g0/0" }, b: { deviceId: "pc1", port: "eth0" } }, { id: "l2", a: { deviceId: "r1", port: "g0/1" }, b: { deviceId: "pc2", port: "eth0" } }] });
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.config;
})();
const g2 = (...c: string[]) => c.map(command => ({ type: "router.command", deviceId: "r1", command, grammar: 2 }));
const g1 = (...c: string[]) => c.map(command => ({ type: "router.command", deviceId: "r1", command }));
type Entry = { input: string; prompt: string; result: { status: string; output: string[]; hint?: string; suggestion?: string } };
type R = { ok: true; state: { devices: Record<string, { interfaces: Record<string, Json>; subinterfaces: Record<string, Json> }> }; transcripts: Record<string, Entry[]>; prompts: Record<string, string>; modes: Record<string, string> };
const run = (actions: unknown[]): R => { const r = replayNet2(CFG, actions); if (!r.ok) throw new Error(r.code); return r as unknown as R; };
const last = (r: R) => r.transcripts.r1[r.transcripts.r1.length - 1].result;
const ifs = (r: R) => r.state.devices.r1.interfaces;
const CONF = ["enable", "configure terminal"];

describe("CLI-R2 — `interface range` on the router (grammar 2)", () => {
  it("`interface range g0/0-1` + `no shutdown` brings both ports up; the prompt and the mode say so", () => {
    const r = run(g2(...CONF, "interface range g0/0-1", "no shutdown"));
    expect(ifs(r)).toEqual({ "g0/0": { shutdown: false }, "g0/1": { shutdown: false } });
    expect(r.prompts.r1).toBe("Router(config-if-range)#");
    expect(r.modes.r1).toBe("interface-range");
  });
  it("every IOS spelling selects the same ports; sub-interfaces and ports outside g0/0–g0/3 are refused", () => {
    const ports = (line: string) => Object.keys(ifs(run(g2(...CONF, line, "no shutdown")))).sort();   // a router port is down by default
    expect(ports("int range gi0/0 - 3")).toEqual(["g0/0", "g0/1", "g0/2", "g0/3"]);
    expect(ports("interface range GigabitEthernet0/0 - 1, g0/3")).toEqual(["g0/0", "g0/1", "g0/3"]);
    expect(ports("interface range g0/2")).toEqual(["g0/2"]);
    for (const bad of ["g0/0.10 - 20", "g0/2-5", "g0/1-0", "f0/1-2", "s0/0/0-1", "g0/0,,g0/1"]) expect(parseRouterInterfaceRange(bad.split(" ")), bad).toBeNull();
    const r = run(g2(...CONF, "interface g0/3", "interface range g0/2-5", "no shutdown"));
    expect(r.transcripts.r1[3].result).toMatchObject({ status: "invalid" });
    expect(ifs(r)).toEqual({ "g0/3": { shutdown: false } });
  });
  it("one address on two ports: the first takes it, the second refuses (overlap) and keeps its state; the hint names it", () => {
    const r = run(g2(...CONF, "interface range g0/0-1", "ip address 10.0.0.1 255.255.255.0"));
    expect(last(r)).toMatchObject({ status: "ok", output: ["% 10.0.0.0 overlaps with GigabitEthernet0/0."] });
    expect(last(r).hint).toMatch(/^طُبّق الأمر على 1 من 2 منافذ، ولم يُطبَّق على: GigabitEthernet0\/1\./);
    expect(ifs(r)).toEqual({ "g0/0": { ipAddress: "10.0.0.1", subnetMask: "255.255.255.0" } });
  });
  it("leaving the range: a sub-interface, exit, a DHCP pool, end; show keeps it", () => {
    const at = (...lines: string[]) => run(g2(...CONF, "interface range g0/0-1", ...lines)).prompts.r1;
    expect(at("interface g0/0.10")).toBe("Router(config-subif)#");
    expect(at("exit")).toBe("Router(config)#");
    expect(at("ip dhcp pool LAN")).toBe("Router(dhcp-config)#");
    expect(at("end")).toBe("Router#");
    expect(at("do show ip interface brief")).toBe("Router(config-if-range)#");
  });
  it("`?` lists `interface range` in grammar 2 only", () => {
    expect(last(run(g2(...CONF, "?"))).output.join("\n")).toContain("interface range GigabitEthernet0/0-0/3 - <last> [, ...]");
    expect(last(run(g1(...CONF, "?"))).output.join("\n")).not.toContain("interface range");
  });
  it("grammar 1 (no `grammar`) still refuses the range and the next line still configures the port selected before", () => {
    const r = run(g1(...CONF, "interface g0/2", "interface range g0/0-1", "no shutdown"));
    expect(r.transcripts.r1[3].result.status).toBe("invalid");
    expect(r.transcripts.r1[3].result).not.toHaveProperty("suggestion");
    expect(ifs(r)).toEqual({ "g0/2": { shutdown: false } });
  });
  it("the server grades the range: one `interface range` line earns both interface-enabled checks; without the marker it earns none", () => {
    const check = (id: string, port: string) => ({ id, label: port, weight: 1, kind: "router.interfaceEnabled", deviceId: "r1", interface: port, value: true });
    const envelope = { schemaVersion: 1, pluginKey: "networkTopology", pluginVersion: 2, config: CFG };
    const grade = (actions: unknown[]) => evaluateSmartSim({ envelope, answerKey: { scoring: "proportional", checks: [check("k1", "g0/0"), check("k2", "g0/1")] }, response: { kind: "smartSim", pluginKey: "networkTopology", pluginVersion: 2, actions, state: {} }, maxMarks: 2 }, { withDetails: true });
    expect(grade(g2(...CONF, "interface range g0/0-1", "no shutdown", "end"))).toMatchObject({ valid: true, score: 2, correct: true });
    expect(grade(g1(...CONF, "interface range g0/0-1", "no shutdown", "end"))).toMatchObject({ valid: true, score: 0 });
  });
  it("the action contract: `grammar: 2` on a router line is accepted exactly; on a host line, or any other value, it is NET2_ACTION_INVALID", () => {
    expect(normalizeNet2Action({ type: "router.command", deviceId: "r1", command: "enable", grammar: 2 }, CFG)).toEqual({ ok: true, action: { type: "router.command", deviceId: "r1", command: "enable", grammar: 2 } });
    for (const bad of [{ grammar: 1 }, { grammar: 3 }, { grammar: "2" }, { grammar: 2, extra: 1 }]) expect(normalizeNet2Action({ type: "router.command", deviceId: "r1", command: "enable", ...bad }, CFG)).toEqual({ ok: false, code: "NET2_ACTION_INVALID" });
    expect(normalizeNet2Action({ type: "host.command", deviceId: "pc1", command: "ipconfig", grammar: 2 }, CFG)).toEqual({ ok: false, code: "NET2_ACTION_INVALID" });
  });
});

describe("CLI-R2 — «هل تقصد…؟» on the router (grammar 2)", () => {
  const session = (lines: string[]): Router2Session => lines.reduce((s, l) => executeRouterCommand2(s, l, {}, 2).session, createRouterSession2(createRouterState2()));
  const suggest = (line: string, before: string[] = CONF) => executeRouterCommand2(session(before), line, {}, 2).result.suggestion;
  it("typos, abbreviations and interface arguments are repaired; values are kept as typed", () => {
    const inIf = [...CONF, "interface g0/1"];
    expect(suggest("intrface g0/1")).toBe("interface g0/1");
    expect(suggest("ip adress 10.1.1.1 255.255.255.0", inIf)).toBe("ip address 10.1.1.1 255.255.255.0");
    expect(suggest("no shutdwn", inIf)).toBe("no shutdown");
    expect(suggest("interface GigabitEthernet0/0-1")).toBe("interface range g0/0-1");
    expect(suggest("interface gigabitethernet g0/1")).toBe("interface g0/1");
    expect(suggest("hostnme Branch-R1")).toBe("hostname Branch-R1");
    expect(suggest("encapsulation dot1q 10", [...CONF, "interface g0/0.10"])).toBeUndefined();   // already valid: nothing to suggest
  });
  it("only a command that runs in the current mode is offered; out-of-scope commands get none", () => {
    expect(suggest("no shutdwn", ["enable"])).toBeUndefined();                             // privileged EXEC: interface commands cannot run
    expect(suggest("router ospff 1")).toBeUndefined();                                      // routing is out of the exam router's scope
    expect(suggest("interface range g0/2-5")).toBeUndefined();
    expect(suggestRouterCommand("show ip route", { mode: "privileged" })).toBeUndefined();
  });
  it("a suggestion is offered, never run; it reaches the grammar-2 transcript and never a grammar-1 one", () => {
    const s = session([...CONF, "interface g0/1"]);
    const r = executeRouterCommand2(s, "no shutdwn", {}, 2);
    expect(r.result).toMatchObject({ suggestion: "no shutdown", changed: false });
    expect(r.session).toBe(s);
    expect(last(run(g2(...CONF, "intrface g0/1"))).suggestion).toBe("interface g0/1");
    expect(last(run(g1(...CONF, "intrface g0/1")))).not.toHaveProperty("suggestion");
  });
});

describe("CLI-R2 — the network lab's router (lab layer first, then the exam CLI), grammar 2", () => {
  const ok = (r: NetLabResult): NetLab => { if (!r.ok) throw new Error(r.message); return r.lab; };
  const LAB = (() => {
    let lab = (["router", "router", "pc", "pc"] as LabDeviceKind[]).reduce((l, k) => ok(addDevice(l, k)), EMPTY_LAB);
    lab = ok(addLink(lab, { deviceId: "r1", port: "g0/0" }, { deviceId: "pc1", port: "eth0" }));
    lab = ok(addLink(lab, { deviceId: "r1", port: "g0/1" }, { deviceId: "pc2", port: "eth0" }));
    lab = ok(addLink(lab, { deviceId: "r1", port: "s0/0/0" }, { deviceId: "r2", port: "s0/0/0" }));
    return lab;
  })();
  type L = { ok: true; state: { lab: { routers: Record<string, { nat: { inside: string[]; outside: string[] }; ifAcl: Record<string, Json>; v6: { ifs: Record<string, Json> } }> }; devices: Record<string, { interfaces: Record<string, Json> }> }; transcripts: Record<string, Entry[]>; prompts: Record<string, string> };
  const lab = (actions: unknown[]): L => { const r = replayLab(LAB.config, actions).replay; if (!r.ok) throw new Error(r.code); return r as unknown as L; };
  const lastL = (r: L) => r.transcripts.r1[r.transcripts.r1.length - 1].result;
  it("the lab's interface commands (NAT, ACL) run on each port of the range; the exam's (`no shutdown`) too", () => {
    const r = lab(g2(...CONF, "interface range g0/0-1", "ip nat inside", "ip access-group 1 in", "no shutdown"));
    expect(r.prompts.r1).toBe("Router(config-if-range)#");
    expect(r.state.lab.routers.r1.nat.inside).toEqual(["g0/0", "g0/1"]);
    expect(r.state.lab.routers.r1.ifAcl).toEqual({ "g0/0": { in: "1" }, "g0/1": { in: "1" } });
    expect(r.state.devices.r1.interfaces).toEqual({ "g0/0": { shutdown: false }, "g0/1": { shutdown: false } });
  });
  it("a lab command one port refuses (one IPv6 network on two ports) keeps that port's state and names it", () => {
    const r = lab(g2(...CONF, "ipv6 unicast-routing", "interface range g0/0-1", "ipv6 address 2001:db8:1::1/64"));
    expect(lastL(r).status).toBe("ok");
    expect(lastL(r).hint).toMatch(/ولم يُطبَّق على: GigabitEthernet0\/1/);
    expect(Object.keys(r.state.lab.routers.r1.v6.ifs)).toEqual(["g0/0"]);
  });
  it("the lab's own lines keep working in grammar 2 (serial, routing), and the lab grammar 1 is unchanged (no range)", () => {
    const r = lab(g2(...CONF, "interface s0/0/0", "ip address 10.0.0.1 255.255.255.252", "no shutdown", "exit", "router ospf 1", "network 10.0.0.0 0.0.0.3 area 0"));
    expect(r.prompts.r1).toBe("Router(config-router)#");
    const old = lab(g1(...CONF, "interface g0/2", "interface range g0/0-1", "ip nat inside"));
    expect(old.state.lab.routers.r1.nat.inside).toEqual(["g0/2"]);
  });
});
