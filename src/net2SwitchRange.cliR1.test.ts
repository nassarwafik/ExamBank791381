import { describe, it, expect } from "vitest";
import { validateNet2Config } from "./net2Model";
import { replayNet2, normalizeNet2Action, canReachNet2 } from "./net2Plugin";
import { evaluateSmartSim } from "./trustedSimPlugins";
import { createSwitchSession, createSwitchState, executeSwitchCommand, formatInterfaceRange, parseInterfaceRange, suggestSwitchCommand, type Switch2Session } from "./net2SwitchCli";

// CLI-R1 — the switch CLI's second grammar (`switch.command` with `grammar: 2`): `interface range` and the checked «هل تقصد…؟»
// suggestion. Behavioural tests through the plugin replay (the code the server grades with). The first grammar is pinned separately by
// src/net2SwitchGrammar1Freeze.test.ts. Fail-first: every `grammar: 2` action is refused by the baseline normalizer (0a0235e7).
type Json = Record<string, unknown>;
const dev = (id: string, kind: string) => ({ id, kind, label: id.toUpperCase(), x: 0.5, y: 0.5 });
const link = (id: string, a: string, ap: string, b: string, bp: string) => ({ id, a: { deviceId: a, port: ap }, b: { deviceId: b, port: bp } });
const LAN = (() => {
  const r = validateNet2Config({ v: 2, devices: [dev("sw1", "switch"), dev("pc1", "pc"), dev("pc2", "pc"), dev("pc3", "pc")] as Json[], links: [link("l1", "sw1", "f0/1", "pc1", "eth0"), link("l2", "sw1", "f0/2", "pc2", "eth0"), link("l3", "sw1", "f0/3", "pc3", "eth0")] });
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.config;
})();
const g2 = (...c: string[]) => c.map(command => ({ type: "switch.command", deviceId: "sw1", command, grammar: 2 }));
const g1 = (...c: string[]) => c.map(command => ({ type: "switch.command", deviceId: "sw1", command }));
const ip = (id: string, address: string) => ({ type: "host.setStatic", deviceId: id, adapter: "eth0", address, mask: "255.255.255.0", gateway: "", dns: "" });
type Entry = { input: string; prompt: string; result: { status: string; output: string[]; hint?: string; suggestion?: string } };
type R = { ok: true; state: { devices: Record<string, { interfaces: Record<string, Json>; vlans: Record<string, Json> }>; ops: Json }; transcripts: Record<string, Entry[]>; prompts: Record<string, string>; modes: Record<string, string> };
const run = (actions: unknown[]): R => { const r = replayNet2(LAN, actions); if (!r.ok) throw new Error(r.code); return r as unknown as R; };
const last = (r: R) => r.transcripts.sw1[r.transcripts.sw1.length - 1].result;
const ifs = (r: R) => r.state.devices.sw1.interfaces;
const CONF = ["enable", "configure terminal"];

describe("CLI-R1 — `interface range` (grammar 2)", () => {
  it("the learner's session: from VLAN mode, `interface range fastethernet0/1-2` selects both ports and the next lines configure each of them", () => {
    const r = run(g2(...CONF, "vlan 10", "name sec", "interface range fastethernet0/1-2"));
    expect(last(r).status).toBe("ok");
    expect(r.prompts.sw1).toBe("Switch(config-if-range)#");
    expect(r.modes.sw1).toBe("interface-range");
    const done = run(g2(...CONF, "vlan 10", "name sec", "interface range fastethernet0/1-2", "switchport mode access", "switchport access vlan 10"));
    expect(ifs(done)).toEqual({ "f0/1": { mode: "access", accessVlan: 10 }, "f0/2": { mode: "access", accessVlan: 10 } });
    expect(done.state.devices.sw1.vlans).toEqual({ "10": { name: "sec" } });
    expect(done.prompts.sw1).toBe("Switch(config-if-range)#");
  });
  it("forwarding follows: PC1 and PC2 share VLAN 10 and reach each other; PC3 (VLAN 1) reaches neither", () => {
    const r = run([...g2(...CONF, "interface range f0/1-2", "switchport mode access", "switchport access vlan 10", "end"), ip("pc1", "10.0.0.1"), ip("pc2", "10.0.0.2"), ip("pc3", "10.0.0.3")]);
    const reach = (a: string, b: string) => canReachNet2(LAN, r.state as never, a, b).reachable;
    expect(reach("pc1", "pc2")).toBe(true);
    expect(reach("pc1", "pc3")).toBe(false);
    expect(reach("pc2", "pc3")).toBe(false);
  });
  it("every IOS spelling selects the same ports", () => {
    const ports = (line: string) => Object.keys(ifs(run(g2(...CONF, line, "shutdown")))).sort();
    expect(ports("interface range f0/1-2")).toEqual(["f0/1", "f0/2"]);
    expect(ports("int range fa0/1 - 2")).toEqual(["f0/1", "f0/2"]);
    expect(ports("interface range FastEthernet0/1 - 2")).toEqual(["f0/1", "f0/2"]);
    expect(ports("interface range fastEthernet 0/1 - 2")).toEqual(["f0/1", "f0/2"]);
    expect(ports("int range f0/1-4, f0/10")).toEqual(["f0/1", "f0/10", "f0/2", "f0/3", "f0/4"]);
    expect(ports("interface range FastEthernet0/23 - 24 , GigabitEthernet0/1 - 2")).toEqual(["f0/23", "f0/24", "g0/1", "g0/2"]);
    expect(ports("interface range f0/5")).toEqual(["f0/5"]);
  });
  it("parseInterfaceRange: physical ports of this switch only, in inventory order without repeats; anything else is refused", () => {
    expect(parseInterfaceRange(["f0/3-4,", "f0/1,f0/4"])).toEqual(["f0/1", "f0/3", "f0/4"]);
    for (const bad of ["vlan 1 - 2", "vlan10", "f0/3-1", "f0/23-25", "f0/0-2", "f0/01-2", "f0/1-02", "g0/1-3", "f0/1,,f0/2", "f0/1,", "f1/1-2", "f0/1-2-3", "f0/1 - f0/2", "x0/1-2", "",
      "f0/1,f0/2,f0/3,f0/4,f0/5,f0/6"]) expect(parseInterfaceRange(bad.split(" ")), bad).toBeNull();
    expect(formatInterfaceRange(["f0/1", "f0/2", "f0/3", "f0/5", "f0/24", "g0/1", "g0/2"])).toBe("f0/1-3, f0/5, f0/24, g0/1-2");
  });
  it("an invalid range is refused, changes nothing and keeps the current selection", () => {
    const r = run(g2(...CONF, "interface f0/5", "interface range f0/23-25", "shutdown"));
    expect(r.transcripts.sw1[3].result.status).toBe("invalid");
    expect(r.transcripts.sw1[3].result.output[0]).toMatch(/^% Invalid interface range: f0\/23-25/);
    expect(ifs(r)).toEqual({ "f0/5": { shutdown: true } });
    expect(last(run(g2(...CONF, "interface range"))).status).toBe("incomplete");
  });
  it("a port that refuses keeps its state while the others apply; when every port refuses the line is invalid", () => {
    const partial = run(g2(...CONF, "interface f0/1", "switchport mode access", "interface f0/2", "switchport mode trunk", "interface range f0/1-2", "switchport port-security"));
    const res = last(partial);
    expect(res.status).toBe("ok");
    expect(res.output).toEqual(["% Command rejected: Fa0/2 is a trunk port."]);
    expect(res.hint).toMatch(/^طُبّق الأمر على 1 من 2 منافذ، ولم يُطبَّق على: Fa0\/2\./);
    expect(ifs(partial)["f0/1"]).toMatchObject({ mode: "access", portSecurity: { enabled: true } });
    expect(ifs(partial)["f0/2"]).toEqual({ mode: "trunk" });
    const none = run(g2(...CONF, "interface range f0/1-2", "ip address 10.0.0.1 255.255.255.0"));
    expect(last(none)).toMatchObject({ status: "invalid", output: ["% IP addresses may not be configured on L2 links."] });
    expect(ifs(none)).toEqual({});
  });
  it("one line, one message: `switchport access vlan 30` creates VLAN 30 once and says so once", () => {
    const r = run(g2(...CONF, "interface range f0/1-3", "switchport access vlan 30"));
    expect(last(r).output).toEqual(["% Access VLAN does not exist. Creating vlan 30"]);
    expect(Object.values(ifs(r)).map(x => x.accessVlan)).toEqual([30, 30, 30]);
  });
  it("leaving the range: another interface, exit, end, a VLAN, a global command; show and do-show keep it", () => {
    const at = (...lines: string[]) => run(g2(...CONF, "interface range f0/1-2", ...lines)).prompts.sw1;
    expect(at("interface f0/5")).toBe("Switch(config-if)#");
    expect(at("exit")).toBe("Switch(config)#");
    expect(at("end")).toBe("Switch#");
    expect(at("vlan 20")).toBe("Switch(config-vlan)#");
    expect(at("hostname CORE")).toBe("CORE(config)#");
    expect(at("do show vlan brief")).toBe("Switch(config-if-range)#");
    expect(at("interface range g0/1-2")).toBe("Switch(config-if-range)#");
    const after = run(g2(...CONF, "interface range f0/1-2", "interface f0/5", "shutdown"));
    expect(ifs(after)).toEqual({ "f0/5": { shutdown: true } });
  });
  it("`?` lists `interface range` in grammar 2 only", () => {
    expect(last(run(g2(...CONF, "?"))).output).toContain("  interface range <FastEthernet0/1-24 | GigabitEthernet0/1-2> - <last> [, ...]");
    expect(last(run(g1(...CONF, "?"))).output.join("\n")).not.toContain("interface range");
  });
  it("grammar 1 (an action without `grammar`) still refuses the range and the next line still configures the port selected before", () => {
    const r = run(g1(...CONF, "interface f0/5", "int range f0/1-2", "switchport access vlan 20"));
    expect(r.transcripts.sw1[3].result.status).toBe("invalid");
    expect(r.transcripts.sw1[3].result).not.toHaveProperty("suggestion");
    expect(ifs(r)).toEqual({ "f0/5": { accessVlan: 20 } });
  });
  it("the server grades the range: a networkTopology@2 answer configured with one range line earns the access-VLAN checks", () => {
    const check = (id: string, port: string) => ({ id, label: port, weight: 1, kind: "switch.accessVlan", deviceId: "sw1", interface: port, value: 10 });
    const envelope = { schemaVersion: 1, pluginKey: "networkTopology", pluginVersion: 2, config: LAN };
    const grade = (actions: unknown[]) => evaluateSmartSim({ envelope, answerKey: { scoring: "proportional", checks: [check("k1", "f0/1"), check("k2", "f0/2")] }, response: { kind: "smartSim", pluginKey: "networkTopology", pluginVersion: 2, actions, state: {} }, maxMarks: 2 }, { withDetails: true });
    expect(grade(g2(...CONF, "interface range f0/1-2", "switchport mode access", "switchport access vlan 10", "end"))).toMatchObject({ valid: true, score: 2, correct: true });
    // the same lines without the marker are the first grammar: the range is refused and nothing is configured
    expect(grade(g1(...CONF, "interface range f0/1-2", "switchport mode access", "switchport access vlan 10", "end"))).toMatchObject({ valid: true, score: 0 });
  });
});

describe("CLI-R1 — the action contract", () => {
  it("`grammar: 2` is accepted on a switch line only, exactly; anything else is NET2_ACTION_INVALID", () => {
    expect(normalizeNet2Action({ type: "switch.command", deviceId: "sw1", command: "enable", grammar: 2 }, LAN)).toEqual({ ok: true, action: { type: "switch.command", deviceId: "sw1", command: "enable", grammar: 2 } });
    expect(normalizeNet2Action({ type: "switch.command", deviceId: "sw1", command: "enable" }, LAN)).toEqual({ ok: true, action: { type: "switch.command", deviceId: "sw1", command: "enable" } });
    for (const bad of [{ grammar: 1 }, { grammar: 3 }, { grammar: "2" }, { grammar: null }, { grammar: 2, extra: 1 }]) expect(normalizeNet2Action({ type: "switch.command", deviceId: "sw1", command: "enable", ...bad }, LAN)).toEqual({ ok: false, code: "NET2_ACTION_INVALID" });
    expect(normalizeNet2Action({ type: "host.command", deviceId: "pc1", command: "ipconfig", grammar: 2 }, LAN)).toEqual({ ok: false, code: "NET2_ACTION_INVALID" });
  });
});

describe("CLI-R1 — «هل تقصد…؟» (grammar 2)", () => {
  const session = (lines: string[]): Switch2Session => lines.reduce((s, l) => executeSwitchCommand(s, l, {}, 2).session, createSwitchSession(createSwitchState()));
  const suggest = (line: string, before: string[] = CONF) => executeSwitchCommand(session(before), line, {}, 2).result.suggestion;
  it("the three lines of the learner's report", () => {
    expect(suggest("interface range fastethernet f0/1-2", [...CONF, "vlan 10"])).toBe("interface range f0/1-2");
    expect(suggest("interface FastEthernet0/1-2", [...CONF, "vlan 10"])).toBe("interface range f0/1-2");
    expect(suggest("interface f0/1 - 2, f0/4")).toBe("interface range f0/1-2, f0/4");
    expect(suggest("interface fastethernet f0/3")).toBe("interface f0/3");
  });
  it("typos and abbreviations of keywords; values are kept as typed", () => {
    const inIf = [...CONF, "interface f0/1"];
    expect(suggest("swithcport mode acess", inIf)).toBe("switchport mode access");
    expect(suggest("sw mo ac", inIf)).toBe("switchport mode access");
    expect(suggest("switchport acces vlan 10", inIf)).toBe("switchport access vlan 10");
    expect(suggest("hostnme CORE-Sw1")).toBe("hostname CORE-Sw1");
    expect(suggest("vlna 40")).toBe("vlan 40");
    expect(suggest("do sh vlan brif")).toBe("do sh vlan brief");
    expect(suggest("int ra f0/1-2")).toBe("interface range f0/1-2");
  });
  it("only a command that runs in the current mode is offered; nothing is offered for what cannot be repaired", () => {
    expect(suggest("swithcport mode access", ["enable"])).toBeUndefined();                  // privileged EXEC: switchport cannot run here
    expect(suggest("xyz abc")).toBeUndefined();
    expect(suggest("interface range f0/23-25")).toBeUndefined();
    expect(suggest("interface range vlan 10")).toBeUndefined();                           // a range line is never «repaired» into one SVI
    expect(suggest("vlan 5000")).toBeUndefined();                                         // a value is never «repaired»
    expect(suggestSwitchCommand("show vlan brief", { mode: "privileged" })).toBeUndefined();  // a correct line needs no suggestion
  });
  it("a suggestion is offered, never run: the state and the session stay as they were", () => {
    const s = session([...CONF, "interface f0/1"]);
    const r = executeSwitchCommand(s, "swithcport mode acess", {}, 2);
    expect(r.result).toMatchObject({ status: "unknown", suggestion: "switchport mode access", changed: false });
    expect(r.session).toBe(s);
  });
  it("the suggestion reaches the replayed transcript (grammar 2) and never a grammar-1 transcript", () => {
    expect(last(run(g2(...CONF, "vlna 40"))).suggestion).toBe("vlan 40");
    expect(last(run(g1(...CONF, "vlna 40")))).not.toHaveProperty("suggestion");
  });
});
