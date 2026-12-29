// «ابنِ الشبكة» (docs/enterprise-network-build-exercises.md) — the CONTRACT of a build-the-network exercise (`simulation` / `network-build`
// v1) between the authored content, the served body, the check index and the real judge:
//   • the validator rejects a malformed exercise; the judge (the SAME source the API runs) proves every authored one: the empty network
//     earns no goal, the authored solution reaches every goal, and a broken key is «unavailable», never a «wrong»;
//   • the served body keeps ONLY the task (+ serverCheck) — never a check, a feedback text or the solution;
//   • the judge reads only the network the learner sent: kinds the task does not offer, an invalid network or actions that do not replay
//     are wrong (with the reason), a missing device fails only its own goals, and the verdict holds booleans only.
import { describe, it, expect, beforeAll } from "vitest";
import { validateLearningCourseContent } from "../content/validation";
import { cloneCourse } from "../content/content.fixtures";
import type { ContentBlock, ContentModule, NetworkBuildConfig, SimulationBlock } from "../content/types";
import { checkActivityOf, servedBlock } from "../study/checkIndex";
import { networkBuildKey, studyActivityOf, type StudyActivityKey } from "../study/eligibility";
import { judgeNetworkBuild } from "./networkBuildJudge";
import { COURSE_CONTENT_MODULE_IDS, registeredCourseIds } from "../content/registry";
import { loadBundledModuleContent } from "../content/bundledModules";
import { readNetworkBuildView } from "./labConfig";

// Every module of every registered course is read, so a new exercise anywhere is caught. Loading them is the slow part of this file
// (one dynamic import per module, 129 today): it took most of the first case's 5 s on a busy CI runner, and that case timed out once
// (main b4dd9060). So the modules are loaded ONCE per file, in parallel, before the cases (beforeAll), and every case reads the same
// list. Promise.all keeps the registry's order, which the first case pins.
let builds: Promise<SimulationBlock[]> | undefined;
function allBuilds(): Promise<SimulationBlock[]> {
  builds ??= (async () => {
    const ids = registeredCourseIds().flatMap(course => (COURSE_CONTENT_MODULE_IDS[course] ?? []).map(id => [course, id] as const));
    const modules: ContentModule[] = await Promise.all(ids.map(([course, id]) => loadBundledModuleContent(course, id)));
    return modules.flatMap(m => m.lessons.flatMap(l => l.pages)).flatMap(p => p.blocks)
      .filter((b): b is SimulationBlock => b.type === "simulation" && b.simulationType === "network-build");
  })();
  return builds;
}
beforeAll(async () => { await allBuilds(); });
const cfg = (b: SimulationBlock) => b.config as unknown as NetworkBuildConfig;
const keyOf = (b: SimulationBlock) => networkBuildKey(b) as Extract<StudyActivityKey, { kind: "network-build" }>;
const answer = (config: unknown, actions: unknown[] = []) => ({ kind: "network-build", config, actions });
const EMPTY = { v: 2, devices: [], links: [] };

/** Extra practice of the NET programme (docs/enterprise-net5-practice.md): judged by the server like the others, but it earns no study points. */
const EXTRA_PRACTICE = ["m08-l03-p01-x04", "m09-l03-p01-x01", "m10-l02-p01-x04"];

describe("every authored «ابنِ الشبكة» exercise is valid and proven by the real judge", () => {
  it("the exercises of 791381 (m29, m30), 791381s (m37, m38) and the Bagrut book 791381b (BGB3), all checked on the server; all of them study activities (791381 / 791381s: owner decision 2026-11-26; 791381b: owner decision 2026-12-14, §12.10)", async () => {
    const builds = await allBuilds();
    expect(builds.map(b => b.id).filter(id => EXTRA_PRACTICE.includes(id)).sort()).toEqual(EXTRA_PRACTICE);
    expect(builds.map(b => b.id).filter(id => !EXTRA_PRACTICE.includes(id))).toEqual(["m29-l01-p01-build-lan", "m29-l01-p02-build-vlan", "m29-l02-p01-build-router", "m29-l02-p02-build-roas", "m29-l03-p01-build-dhcp", "m29-l03-p02-build-wifi", "m29-l03-p03-build-web",
      // 791381 m30 (owner decision 2026-11-26): eight LAB-mode exercises (WAN, routing, ACL, NAT, IPv6)
      "m30-l01-p01-build-static", "m30-l01-p02-build-rip", "m30-l01-p03-build-ospf", "m30-l01-p04-build-eigrp", "m30-l02-p01-build-acl-standard", "m30-l02-p02-build-acl-extended", "m30-l03-p01-build-pat", "m30-l03-p02-build-ipv6",
      // 791381s m37 (owner decision 2026-11-26): seven more, a step deeper
      "m37-l01-p01-build-trunk", "m37-l01-p02-build-native", "m37-l01-p03-build-vtp", "m37-l02-p01-build-portsec", "m37-l02-p02-build-passwords", "m37-l03-p01-build-dhcp-server", "m37-l03-p02-build-dmz",
      // 791381s m38: seven more LAB-mode exercises (a three-router WAN, network-wide ACLs, static NAT, IPv6 static routing)
      "m38-l01-p01-build-static3", "m38-l01-p02-build-ospf3", "m38-l01-p03-build-eigrp3", "m38-l02-p01-build-acl-one-network", "m38-l02-p02-build-acl-no-web", "m38-l03-p01-build-static-nat", "m38-l03-p02-build-ipv6-static",
      // 791381b BGB3 (docs/enterprise-bagrut-exam-books.md §12): 34 «جرّب في المختبر» exercises beside the exam questions, nine exams
      // newest first (generated block ids)
      "m03-l03-p08-b09", "m03-l03-p11-b13", "m03-l03-p12-b08", "m02-l03-p02-b05", "m02-l03-p08-b06", "m02-l03-p11-b06", "m02-l03-p12-b06",
      "m01-l03-p12-b07", "m01-l03-p15-b06", "m01-l03-p17-b10", "m04-l04-p01-b07", "m04-l04-p02-b03", "m04-l04-p06-b08", "m04-l04-p08-b14",
      "m05-l04-p03-b12", "m05-l04-p04-b14", "m05-l04-p06-b07", "m06-l03-p11-b07", "m06-l03-p22-b04", "m06-l03-p24-b05", "m06-l04-p01-b06",
      "m07-l04-p01-b04", "m07-l04-p03-b04", "m07-l04-p04-b07", "m07-l04-p06-b04", "m08-l03-p08-b06", "m08-l04-p01-b08", "m08-l04-p02-b05",
      "m08-l04-p04-b05", "m09-l03-p16-b04", "m09-l03-p19-b04", "m09-l04-p01-b08", "m09-l04-p03-b05", "m09-l04-p04-b07",
      // BGB-P1 (docs/enterprise-bagrut-exam-books.md §15): four in each practice exam of the bank
      "m10-l02-p07-b02", "m10-l03-p02-b02", "m10-l03-p03-b02", "m10-l03-p07-b02", "m11-l03-p01-b04", "m11-l03-p05-b02", "m11-l03-p06-b05", "m11-l03-p08-b02"]);
    for (const b of builds) {
      expect(checkActivityOf(b), b.id).not.toBeNull();
      const extra = EXTRA_PRACTICE.includes(b.id);
      expect(studyActivityOf(b) === null, b.id).toBe(extra);
      expect(checkActivityOf(b)?.study, b.id).toBe(!extra);
    }
  });
  it("the empty network reaches no goal; the authored solution reaches every goal", async () => {
    for (const b of await allBuilds()) {
      const key = keyOf(b);
      const none = judgeNetworkBuild(key, answer(EMPTY));
      expect(none.status, b.id).toBe("judged");
      if (none.status === "judged") { expect(none.correct, b.id).toBe(false); expect(Object.entries(none.parts).filter(([, v]) => v).map(([k]) => k), b.id).toEqual([]); }
      const sol = cfg(b).solution!;
      const solved = judgeNetworkBuild(key, answer(sol.config, sol.actions));
      expect(solved.status === "judged" && solved.correct, b.id + " " + JSON.stringify(solved)).toBe(true);
      // the solution's network with no configuration: only the build goals can be reached — never the whole exercise
      const bare = judgeNetworkBuild(key, answer(sol.config));
      expect(bare.status === "judged" && bare.correct, b.id).toBe(false);
      // the task the builder shows offers every kind the solution uses
      const view = readNetworkBuildView(servedBlock(b).type === "simulation" ? (servedBlock(b) as SimulationBlock).config : null)!;
      for (const d of (sol.config as { devices: { kind: string }[] }).devices) expect(view.kinds, b.id).toContain(d.kind);
    }
  });
  it("the served body keeps only the task; the check index keeps the key and the feedback", async () => {
    for (const b of await allBuilds()) {
      const s = servedBlock(b) as SimulationBlock;
      expect(Object.keys(s.config!)).toEqual(["task"]);
      expect(s.serverCheck).toBe(true);
      expect(JSON.stringify(s)).not.toMatch(/"checks"|"solution"|hints|explanation|correctFeedback/);
      expect(networkBuildKey(s)).toBeNull();                       // a served body cannot be judged: the key stayed on the server
      const c = checkActivityOf(b)!;
      expect(c.key.kind).toBe("network-build");
      expect(c.feedback.hints?.length).toBeGreaterThan(0);
    }
  });
});

describe("the judge", () => {
  const lan = async () => (await allBuilds()).find(b => b.id === "m29-l01-p01-build-lan")!;
  it("judges per goal, booleans only; a missing device fails only its own goals", async () => {
    const b = await lan(), sol = cfg(b).solution!;
    const two = { ...sol.config, devices: (sol.config.devices as { id: string }[]).filter(d => d.id !== "pc3"), links: (sol.config.links as { b: { deviceId: string } }[]).filter(l => l.b.deviceId !== "pc3") };
    const r = judgeNetworkBuild(keyOf(b), answer(two, sol.actions.filter(a => a.deviceId !== "pc3")));
    expect(r).toEqual({ status: "judged", correct: false, parts: { sw: true, pcs: false, l1: true, l2: true, l3: false, a1: true, r2: true, r3: false } });
  });
  it("refuses kinds the task does not offer, an invalid network and actions that do not replay — each a «wrong» with its reason", async () => {
    const b = await lan(), sol = cfg(b).solution!;
    const withRouter = { ...sol.config, devices: [...(sol.config.devices as object[]), { id: "r1", kind: "router", label: "R1", x: 0.5, y: 0.1 }] };
    expect(judgeNetworkBuild(keyOf(b), answer(withRouter, sol.actions))).toMatchObject({ status: "judged", correct: false, issue: { code: "KIND_NOT_ALLOWED" } });
    const hub = { ...sol.config, devices: [...(sol.config.devices as object[]), { id: "hub1", kind: "hub", label: "HUB1", x: 0.5, y: 0.5 }] };
    expect(judgeNetworkBuild(keyOf(b), answer(hub, sol.actions))).toMatchObject({ status: "judged", correct: false, issue: { code: "NETWORK_INVALID" } });
    const r = judgeNetworkBuild(keyOf(b), answer(sol.config, [...sol.actions, { type: "host.setStatic", deviceId: "pc9", adapter: "eth0", address: "1.1.1.1", mask: "255.0.0.0", gateway: "", dns: "" }]));
    expect(r).toMatchObject({ status: "judged", correct: false, issue: { code: "ACTIONS_INVALID" } });
    expect(judgeNetworkBuild(keyOf(b), { kind: "network-build" })).toEqual({ status: "judged", correct: false, parts: {} });
    // any client claim beside the network is ignored
    expect(judgeNetworkBuild(keyOf(b), { ...answer(EMPTY), correct: true, parts: { sw: true } })).toMatchObject({ correct: false });
  });
  it("a key that cannot be trusted is unavailable, never a wrong", async () => {
    const b = await lan(), key = keyOf(b), sol = cfg(b).solution!;
    const broken = [
      { ...key, checks: [] },
      { ...key, rules: { kinds: ["hub"] } },
      { ...key, reference: { v: 2, devices: "x", links: [] } },
      { ...key, checks: [...key.checks, { id: "x", label: "x", weight: 1, kind: "host.address", deviceId: "pc7", adapter: "eth0", value: "1.1.1.1" }] },   // not valid on the reference
      { ...key, checks: [...key.checks, { id: "y", kind: "build.count", deviceKind: "pc", min: 0 }] },
      { ...key, checks: [...key.checks, { ...key.checks[0] }] },                                                                                            // a duplicate id
    ];
    for (const k of broken) expect(judgeNetworkBuild(k, answer(sol.config, sol.actions))).toEqual({ status: "unavailable" });
  });
});

describe("the validator", () => {
  const block = (config: Record<string, unknown>, over: Partial<SimulationBlock> = {}): SimulationBlock => ({ id: "nb-1", type: "simulation", origin: "teacher-enrichment", simulationType: "network-build", version: 1, title: "ابنِ", config, ...over });
  const good = { task: { intro: "ابنِ", goals: [{ id: "g", label: "سويتش" }], kinds: ["switch"] }, checks: [{ id: "g", kind: "build.device", deviceId: "sw1", deviceKind: "switch" }], solution: { config: { v: 2, devices: [{ id: "sw1", kind: "switch", label: "SW1", x: 0.5, y: 0.5 }], links: [] }, actions: [] } };
  const codes = (b: ContentBlock) => {
    const c = cloneCourse();
    c.modules[0].lessons[0].pages[0].blocks = [b];
    return validateLearningCourseContent(c).filter(i => i.code === "invalid-network-build").map(i => i.message);
  };
  it("accepts a well-formed exercise and rejects a malformed one", () => {
    expect(codes(block(good))).toEqual([]);
    expect(codes(block(good, { version: 2 }))).not.toEqual([]);
    expect(codes(block({ ...good, task: { ...good.task, kinds: ["hub"] } }))).not.toEqual([]);
    expect(codes(block({ ...good, task: { ...good.task, goals: [{ id: "other", label: "x" }] } }))).not.toEqual([]);
    expect(codes(block({ ...good, solution: [] }))).not.toEqual([]);
    expect(codes(block({ ...good, topology: {} }))).not.toEqual([]);
    expect(codes(block(good, { serverCheck: true } as Partial<SimulationBlock>))).not.toEqual([]);
    // LAB mode: `task.lab` is true or absent; the hub is offered only in a lab exercise
    expect(codes(block({ ...good, task: { ...good.task, lab: true, kinds: ["switch", "hub"] } }))).toEqual([]);
    expect(codes(block({ ...good, task: { ...good.task, kinds: ["switch", "hub"] } }))).not.toEqual([]);
    expect(codes(block({ ...good, task: { ...good.task, lab: "yes" } }))).not.toEqual([]);
  });
});

describe("LAB mode (791381 m30): the server judges what the lab network really does", () => {
  const byId = async (id: string) => (await allBuilds()).find(b => b.id === id)!;
  const sol = (b: SimulationBlock) => cfg(b).solution!;
  const withoutLines = (b: SimulationBlock, drop: RegExp) => sol(b).actions.filter(a => !(typeof a.command === "string" && drop.test(a.command)));
  it("a route must be learned the way the task asks: the static solution fails the RIP goals (R), but its ping passes", async () => {
    const rip = await byId("m30-l01-p02-build-rip"), stat = await byId("m30-l01-p01-build-static");
    const r = judgeNetworkBuild(keyOf(rip), answer(sol(stat).config, sol(stat).actions));
    expect(r).toMatchObject({ status: "judged", correct: false, parts: { wan: true, r1: false, r2: false, ping: true } });
  });
  it("routing missing on one router: the far network is not learned and the ping (its reply) fails", async () => {
    const ospf = await byId("m30-l01-p03-build-ospf");
    const actions = sol(ospf).actions.filter(a => !(a.deviceId === "r2" && typeof a.command === "string" && /^(router ospf|network )/.test(a.command)));
    expect(judgeNetworkBuild(keyOf(ospf), answer(sol(ospf).config, actions))).toMatchObject({ correct: false, parts: { r1: false, r2: false, ping: false } });
  });
  it("an ACL is judged by the traffic: no ACL → PC2 gets through (wrong); deny everything → the web is blocked too (wrong)", async () => {
    const std = await byId("m30-l02-p01-build-acl-standard"), ext = await byId("m30-l02-p02-build-acl-extended");
    expect(judgeNetworkBuild(keyOf(std), answer(sol(std).config, withoutLines(std, /access-/)))).toMatchObject({ correct: false, parts: { pc1: true, pc2: false, gw2: true } });
    const denyAll = withoutLines(ext, /permit ip any any/);
    expect(judgeNetworkBuild(keyOf(ext), answer(sol(ext).config, denyAll))).toMatchObject({ correct: false, parts: { noping: true, web1: false, web2: false } });
  });
  it("without PAT the ISP cannot answer the private addresses: the pings fail; the default route alone is not enough", async () => {
    const pat = await byId("m30-l03-p01-build-pat");
    expect(judgeNetworkBuild(keyOf(pat), answer(sol(pat).config, withoutLines(pat, /nat/)))).toMatchObject({ correct: false, parts: { wan: true, default: true, pc1: false, pc2: false } });
  });
  it("IPv6 without ipv6 unicast-routing: the router does not forward, so PC1 does not reach PC2", async () => {
    const v6 = await byId("m30-l03-p02-build-ipv6");
    expect(judgeNetworkBuild(keyOf(v6), answer(sol(v6).config, withoutLines(v6, /unicast-routing/)))).toMatchObject({ correct: false, parts: { ping6: false } });
  });
  it("`lab.route` with `via`: the route must go through that next hop — an exit interface or another router's address is not it", async () => {
    const stat = await byId("m30-l01-p01-build-static");
    const k = keyOf(stat), good = sol(stat);
    const via = (v: unknown, code?: string) => ({ ...k, checks: [...k.checks, { id: "v", kind: "lab.route", deviceId: "r1", network: "192.168.2.0/24", ...(code ? { code } : {}), via: v }] });
    expect(judgeNetworkBuild(via("10.0.0.2", "S"), answer(good.config, good.actions))).toMatchObject({ correct: true, parts: { v: true } });
    // the same network learned through the exit interface (no next hop) or through a wrong next hop: not through 10.0.0.2
    const exitIface = good.actions.map(a => (a.command === "ip route 192.168.2.0 255.255.255.0 10.0.0.2" ? { ...a, command: "ip route 192.168.2.0 255.255.255.0 s0/0/0" } : a));
    expect(judgeNetworkBuild(via("10.0.0.2", "S"), answer(good.config, exitIface))).toMatchObject({ parts: { v: false } });
    expect(judgeNetworkBuild(via("10.0.0.2"), answer(good.config, exitIface))).toMatchObject({ parts: { v: false } });
    expect(judgeNetworkBuild(via("10.0.0.9", "S"), answer(good.config, good.actions))).toMatchObject({ correct: false, parts: { v: false } });
    // fail closed: a next hop that is not an IPv4 address makes the key untrusted
    for (const bad of ["s0/0/0", "10.0.0", 167772162, null, ""]) expect(judgeNetworkBuild(via(bad), answer(good.config, good.actions))).toEqual({ status: "unavailable" });
  });
  it("the key is verified: lab checks need lab mode, name devices of the right kind and well-formed values; the hub only in lab mode", async () => {
    const stat = await byId("m30-l01-p01-build-static"), lan = await byId("m29-l01-p01-build-lan");
    const k = keyOf(stat), good = sol(stat);
    const broken = [
      { ...k, rules: { kinds: k.rules.kinds } },                                                                                     // lab checks without lab mode
      { ...k, checks: [...k.checks, { id: "x", kind: "lab.reach", source: "r1", destination: "1.1.1.1", value: true }] },           // the source is not a host
      { ...k, checks: [...k.checks, { id: "y", kind: "lab.route", deviceId: "r1", network: "192.168.2.0/40", code: "S" }] },          // no such prefix
      { ...k, checks: [...k.checks, { id: "z", kind: "lab.reach", source: "pc1", destination: "999.1.1.1", value: true }] },        // not an address
      { ...k, rules: { kinds: ["router", "pc", "hub"], lab: "yes" } },
    ];
    for (const b of broken) expect(judgeNetworkBuild(b, answer(good.config, good.actions))).toEqual({ status: "unavailable" });
    expect(judgeNetworkBuild({ ...keyOf(lan), rules: { kinds: ["switch", "pc", "hub"] } }, answer(EMPTY))).toEqual({ status: "unavailable" });
    // a learner's lab network with a kind the task does not offer, or an invalid lab network
    const hub = { ...good.config, devices: [...(good.config.devices as object[]), { id: "hub1", kind: "hub", label: "HUB1", x: 0.5, y: 0.5 }] };
    expect(judgeNetworkBuild(k, answer(hub, good.actions))).toMatchObject({ correct: false, issue: { code: "KIND_NOT_ALLOWED" } });
    expect(judgeNetworkBuild(k, answer({ v: 3 }, []))).toMatchObject({ correct: false, issue: { code: "NETWORK_INVALID" } });
  });
});

describe("LAB mode (791381s m38): three routers, network-wide ACLs, static NAT", () => {
  const byId = async (id: string) => (await allBuilds()).find(b => b.id === id)!;
  const sol = (b: SimulationBlock) => cfg(b).solution!;
  it("the middle router without its routes: the ends' default routes alone carry nothing — PC1 does not reach PC3", async () => {
    const b = await byId("m38-l01-p01-build-static3");
    const actions = sol(b).actions.filter(a => !(a.deviceId === "r2" && typeof a.command === "string" && a.command.startsWith("ip route")));
    expect(judgeNetworkBuild(keyOf(b), answer(sol(b).config, actions))).toMatchObject({ correct: false, parts: { d1: true, d3: true, m1: false, m3: false, ping: false } });
  });
  it("OSPF missing on the middle router: the far networks are not learned two hops away", async () => {
    const b = await byId("m38-l01-p02-build-ospf3");
    const actions = sol(b).actions.filter(a => !(a.deviceId === "r2" && typeof a.command === "string" && /^(router ospf|network )/.test(a.command)));
    expect(judgeNetworkBuild(keyOf(b), answer(sol(b).config, actions))).toMatchObject({ correct: false, parts: { far1: false, far3: false, link: false, ping: false } });
  });
  it("the ACL on the students' port instead of the servers' port blocks them from everything — the «other traffic» goal fails", async () => {
    const b = await byId("m38-l02-p01-build-acl-one-network");
    // only the two lines that apply the ACL move (the addressing of g0/2 stays)
    const at = sol(b).actions.findIndex(a => a.command === "ip access-group 10 out");
    const actions = sol(b).actions.map((a, i) => (i === at - 1 ? { ...a, command: "interface g0/1" } : i === at ? { ...a, command: "ip access-group 10 in" } : a));
    expect(judgeNetworkBuild(keyOf(b), answer(sol(b).config, actions))).toMatchObject({ correct: false, parts: { admin: true, students: true, other: false } });
  });
  it("without static NAT the server is not reachable from the Internet", async () => {
    const b = await byId("m38-l03-p01-build-static-nat");
    const actions = sol(b).actions.filter(a => !(typeof a.command === "string" && /nat/.test(a.command)));
    expect(judgeNetworkBuild(keyOf(b), answer(sol(b).config, actions))).toMatchObject({ correct: false, parts: { wan: true, public: false, web: false, private: true } });
  });
});
