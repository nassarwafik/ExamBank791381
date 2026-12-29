// NET7 — «الشبكة المطلوبة»: every «ابنِ الشبكة» exercise of m29 and m30 has the drawing of its target network before it; the drawing
// agrees with the exercise's own solution (devices, cables, ports, addresses), shows no command the learner must find, and the faults it
// tells are run in the lab's own simulator. m25 shows the CLI modes with the drawing of m03.
import { describe, expect, it } from "vitest";
import { readNetFlow } from "../../activities/netFlow";
import { replayLab } from "../../../studentTools/netLabReplay";
import { networkBuildKey, type StudyActivityKey } from "../../study/eligibility";
import { judgeNetworkBuild } from "../../lab/networkBuildJudge";
import { resolveVisual } from "../../visuals/registry";
import { COURSE_MODULE_LOADERS } from "../bundledModules";
import type { ContentModule, SimulationBlock } from "../types";

type Action = { type: string; deviceId: string; command?: string } & Record<string, unknown>;
type Lab = { task: { intro: string }; checks: unknown[]; solution: { config: { devices: { id: string; label: string; kind: string }[]; links: { a: { deviceId: string; port: string }; b: { deviceId: string; port: string } }[] }; actions: Action[] } };
const load = async (id: string) => (await COURSE_MODULE_LOADERS["791381"]["791381-" + id]()).default as ContentModule;
const [m25, m29, m30] = await Promise.all(["m25", "m29", "m30"].map(load));
const sim = (type: string) => (b: { type: string }) => b.type === "simulation" && (b as SimulationBlock).simulationType === type;
const pages = [m29, m30].flatMap(m => m.lessons.flatMap(l => l.pages)).filter(p => p.blocks.some(sim("network-build")));
const rows = pages.map(p => {
  const at = p.blocks.findIndex(sim("network-build")), lab = p.blocks[at] as SimulationBlock, draw = p.blocks[at - 1] as SimulationBlock;
  return { id: p.id.slice(7), page: p, lab, draw, conf: lab.config as unknown as Lab };
});
/** IPv4 and IPv6 addresses, and port names, in a text. */
const IPS = /(?<![\d.:a-f])(?:\d{1,3}(?:\.\d{1,3}){3}|2001:db8:[\da-f:]*[\da-f:])(?![\d.])/g;
const PORTS = /\b[fgs]\d(?:\/\d+)+(?:\.\d+)?\b/g;
const PREFIX: Record<string, string> = { "/24": "255.255.255.0", "/30": "255.255.255.252", "/64": "/64" };
/** Protocol addresses that no exercise writes: broadcast, no address, the multicast groups of RIP, OSPF and EIGRP. */
const WELL_KNOWN = new Set(["0.0.0.0", "255.255.255.255", "224.0.0.5", "224.0.0.9", "224.0.0.10"]);

describe("NET7 — the target network before each build exercise", () => {
  it("covers the 15 exercises of m29 and m30, once each, right before the exercise", () => {
    expect(rows).toHaveLength(15);
    for (const r of rows) {
      expect(sim("net-flow")(r.draw), r.id).toBe(true);
      expect([r.draw.id, r.draw.revision, r.draw.origin]).toEqual([r.id + "-k01", true, "teacher-enrichment"]);
      expect(r.draw.title).toMatch(/^الشبكة المطلوبة: /);
      expect(r.page.blocks.filter(sim("net-flow"))).toHaveLength(1);
    }
  });
  it.each(rows.map(r => [r.id, r] as const))("%s: devices, cables, ports and addresses are the exercise's own", (_id, r) => {
    const cfg = readNetFlow(r.draw.config)!, { devices, links } = r.conf.solution.config, text = JSON.stringify(r.conf);
    expect(cfg.nodes.map(n => [n.label, n.kind]).sort()).toEqual(devices.map(d => [d.label, d.kind]).sort());
    const id = new Map(cfg.nodes.map(n => [n.id, n.label.toLowerCase()]));
    const cables = links.map(l => ({ [l.a.deviceId]: l.a.port, [l.b.deviceId]: l.b.port }) as Record<string, string>);
    for (const l of cfg.links.filter(x => x.kind !== "wifi")) {
      const a = id.get(l.a)!, b = id.get(l.b)!, c = cables.find(x => a in x && b in x);
      expect(c, a + "–" + b).toBeDefined();
      if (l.aPort) expect(l.aPort).toBe(c![a]);
      if (l.bPort) expect(l.bPort).toBe(c![b]);
    }
    expect(cfg.links.filter(x => x.kind !== "wifi")).toHaveLength(cables.length);
    // each address stands under the device that has it
    for (const n of cfg.nodes) {
      const own = JSON.stringify(r.conf.solution.actions.filter(a => a.deviceId === id.get(n.id)));
      for (const s of n.sub ?? []) {
        for (const a of s.match(IPS) ?? []) expect(own, n.label + " " + a).toContain(a);
        const len = /\/\d+$/.exec(s)?.[0];
        if (len) expect(own, n.label + " " + s).toContain(PREFIX[len]);
      }
      if (n.kind === "router") for (const a of own.match(/ip(?:v6)? address [\da-f.:]+/g) ?? []) expect(n.sub?.join(" "), n.label).toContain(a.split(" ").at(-1));
    }
    // every address and port anywhere in the drawing and its story is written in the exercise
    const drawn = JSON.stringify(r.draw), known = new Set([...(text.match(IPS) ?? []), ...(text.match(PORTS) ?? [])]);
    for (const a of [...(drawn.match(IPS) ?? []), ...(drawn.match(PORTS) ?? [])]) if (!WELL_KNOWN.has(a)) expect(known.has(a) || (a.endsWith(".0") && known.has(a.replace(/0$/, "1"))) || (a.endsWith("::") && text.includes(a + "1")), r.id + " " + a).toBe(true);
  });
  it("shows no configuration command the learner is asked to find", () => {
    for (const r of rows) {
      const drawn = JSON.stringify(r.draw).toLowerCase();
      for (const c of r.conf.solution.actions.map(a => a.command).filter((c): c is string => !!c && c.includes(" ") && !/^interface |^vlan \d+$/.test(c))) expect(drawn, r.id).not.toContain(c.toLowerCase());
      expect(drawn, r.id).not.toMatch(/ip route |access-list|access-group|encapsulation|switchport|no shutdown|ip nat|overload|router (rip|ospf|eigrp)|unicast-routing|default-router|dhcp pool/);
    }
  });
});

describe("NET7 — the faults told are the faults the lab shows", () => {
  const lab = (id: string) => rows.find(r => r.id === id)!;
  /** The goals that fail when the exercise's own solution is changed. */
  const failed = (id: string, edit: (a: Action[]) => Action[]) => {
    const r = lab(id), v = judgeNetworkBuild(networkBuildKey(r.lab) as Extract<StudyActivityKey, { kind: "network-build" }>, { kind: "network-build", config: r.conf.solution.config, actions: edit(r.conf.solution.actions) } as never);
    if (v.status !== "judged") throw new Error("unavailable " + id);
    expect(v.issue, id).toBeUndefined();
    return Object.entries(v.parts).filter(([, ok]) => !ok).map(([p]) => p);
  };
  /** Commands of one device: the one at `from` (after the line `inside`, when given) replaced by `to`, or dropped. */
  const swap = (device: string, from: string, to: string | null, inside?: string) => (as: Action[]) => {
    const start = inside ? as.findIndex(a => a.deviceId === device && a.command === inside) : 0;
    const i = as.findIndex((a, k) => k >= start && a.deviceId === device && a.command === from);
    expect([start >= 0, i >= 0], from).toEqual([true, true]);
    return as.flatMap((a, k) => (k === i ? (to === null ? [] : [{ ...a, command: to }]) : [a]));
  };
  const host = (id: string, change: Record<string, unknown> | null) => (as: Action[]) => as.flatMap(a => (a.deviceId === id && /^host\.set/.test(a.type) ? (change ? [{ ...a, ...change }] : []) : [a]));
  const show = (id: string, edit: (a: Action[]) => Action[], device: string, command: string) => {
    const { config, actions } = lab(id).conf.solution;
    const { replay } = replayLab(config as never, [...edit(actions), ...["enable", command].map(c => ({ type: "router.command", deviceId: device, command: c }))] as never);
    if (!replay.ok) throw new Error(replay.code);
    return replay.transcripts[device].at(-1)!.result.output.join("\n");
  };
  it("m29", () => {
    expect(failed("m29-l01-p01", host("pc3", null))).toEqual(["r3"]);
    expect(failed("m29-l01-p02", swap("sw1", "switchport access vlan 10", "switchport access vlan 1", "interface f0/2"))).toEqual(["p2", "same"]);
    expect(failed("m29-l02-p01", swap("r1", "no shutdown", null, "interface g0/1"))).toEqual(["far"]);
    expect(failed("m29-l02-p02", swap("sw1", "switchport access vlan 20", "switchport access vlan 1", "interface f0/2"))).toEqual(["a2", "far"]);
    expect(failed("m29-l03-p01", swap("r1", "network 192.168.1.0 255.255.255.0", "network 192.168.5.0 255.255.255.0"))).toEqual(expect.arrayContaining(["net", "d1", "d2", "d3"]));
    expect(failed("m29-l03-p02", host("lap1", null))).toEqual(["ping"]);
    expect(failed("m29-l03-p03", as => as.map(a => (a.type === "server.setHttp" ? { ...a, enabled: false } : a)))).toEqual(["web"]);
  });
  it("m30 routing", () => {
    const off = swap("r2", "no shutdown", null, "interface s0/0/0");
    expect(failed("m30-l01-p01", off)).toContain("ping");
    expect(show("m30-l01-p01", off, "r1", "show ip route")).not.toMatch(/^S/m);
    const rip = swap("r2", "network 192.168.2.0", null);
    expect(failed("m30-l01-p02", rip)).toEqual(["r1", "ping"]);
    expect(show("m30-l01-p02", rip, "r2", "show ip route")).toMatch(/^R\s+192\.168\.1\.0/m);
    expect(failed("m30-l01-p03", swap("r1", "network 10.0.0.0 0.0.0.3 area 0", null))).toEqual(["r1", "r2", "ping"]);
    expect(failed("m30-l01-p04", swap("r1", "network 192.168.1.0", null))).toEqual(["r2", "ping"]);
  });
  it("m30 access lists, PAT and IPv6", () => {
    expect(failed("m30-l02-p01", swap("r1", "ip access-group 1 out", "ip access-group 1 in"))).toEqual(["pc2"]);
    expect(failed("m30-l02-p02", swap("r1", "access-list 100 deny icmp any host 192.168.2.100", "access-list 100 deny ip any host 192.168.2.100"))).toEqual(["web1", "web2"]);
    expect(failed("m30-l03-p01", swap("r1", "ip route 0.0.0.0 0.0.0.0 200.0.0.2", null))).toEqual(["default", "pc1", "pc2"]);
    expect(failed("m30-l03-p02", host("pc2", { address: "2001:db8:1::10/64" }))).toContain("ping6");
  });
});

describe("NET7 — m25 shows the CLI modes", () => {
  it("with the registered drawing of m03, after the table of commands", () => {
    const visuals = m25.lessons.flatMap(l => l.pages.flatMap(p => p.blocks.map((b, i) => ({ p, b, i })))).filter(x => x.b.type === "visual");
    expect(visuals.map(x => [x.p.id, x.b.id, x.p.blocks[x.i - 1].id])).toEqual([["791381-m25-l01-p01", "m25-l01-p01-k01", "m25-l01-p01-cmds"]]);
    const b = visuals[0].b as { visualId: string; alt: string; revision?: boolean; motion: boolean };
    expect(resolveVisual(b.visualId)).not.toBeNull();
    expect([b.revision, b.motion]).toEqual([true, true]);
    for (const s of ["Switch>", "Switch#", "Switch(config)#", "enable", "configure terminal", "vlan 10", "وضع المستخدم", "وضع الأوامر المتقدّم", "وضع الإعدادات", "مثال على أمر إعداد"]) expect(b.alt).toContain(s);
  });
});
