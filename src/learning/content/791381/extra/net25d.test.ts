// NET2 / NET5 — the teaching (net2d.ts) and the practice (net5d.ts) added to the units m26, m27, m06, m28, m29 and m30: the content is
// valid with every added block in place, every exercise helps and moves no point, the numbers are computed again here, every CLI task is
// run in the real engine, and what the text says about the build exercises («بعد النجاح غيّر …») is run in the real simulator.
import { describe, expect, it } from "vitest";
import { LEARNING_CONTENT_SCHEMA_VERSION, type ContentBlock, type ContentModule, type LearningCourseContent, type SimulationBlock } from "../../types";
import { validateLearningCourseContent } from "../../validation";
import { networkBuildKey, studyActivityOf, type StudyActivityKey } from "../../../study/eligibility";
import { judgeNetworkBuild } from "../../../lab/networkBuildJudge";
import { readCliExerciseConfig } from "../../../cli/config";
import { createSession, goalStatus, submitCommand } from "../../../cli/exercise";
import { replayLab } from "../../../../studentTools/netLabReplay";
import { enrich } from "./enrich";
import { NET2_D } from "./net2d";
import { NET4_A } from "./net4a";
import { NET4_B } from "./net4b";
import { NET5_D } from "./net5d";

const files = import.meta.glob<{ default: ContentModule }>("../modules/m{06,26,27,28,29,30}.ts", { eager: true });
const mine = [...NET2_D, ...NET5_D];
const modules = Object.values(files).map(f => f.default).sort((a, b) => a.order - b.order).map(m => enrich(m, [...NET4_A, ...NET4_B, ...mine].filter(x => x.page.startsWith(m.id + "-"))));
const pages = modules.flatMap(m => m.lessons.flatMap(l => l.pages));
const all = pages.flatMap(p => p.blocks);
const added = mine.flatMap(x => x.blocks.map(block => ({ page: x.page, block })));
const plain = (s: string) => s.replace(/[\u2066-\u2069]/g, "");
const get = (id: string) => { const b = all.find(x => x.id === id); if (!b) throw new Error("no block " + id); return b; };
const q = (id: string) => { const b = get(id); if (b.type !== "practice") throw new Error(id); return b.question; };
const typed = (id: string) => { const x = q(id); if (x.kind !== "shortInput") throw new Error(id); return x.answer!; };
const right = (id: string) => { const x = q(id); if (x.kind !== "multipleChoice") throw new Error(id); return plain(x.options.find(o => o.correct)!.text); };
const options = (id: string) => { const x = q(id); if (x.kind !== "multipleChoice") throw new Error(id); return x.options.map(o => plain(o.text)); };
const rows = (id: string) => { const b = get(id); if (b.type !== "table") throw new Error(id); return b.rows; };
const lines = (id: string) => { const b = get(id); if (b.type !== "code") throw new Error(id); return b.code.split("\n"); };
const words = (b: ContentBlock) => plain(JSON.stringify(b));

const n = (ip: string) => ip.split(".").reduce((v, o) => v * 256 + +o, 0);
const ip = (v: number) => [24, 16, 8, 0].map(s => Math.floor(v / 2 ** s) % 256).join(".");
const size = (len: number) => 2 ** (32 - len);
const network = (a: string, len: number) => ip(n(a) - (n(a) % size(len)));
const broadcast = (a: string, len: number) => ip(n(network(a, len)) + size(len) - 1);
const wildcard = (len: number) => ip(size(len) - 1);
const mask = (len: number) => ip(2 ** 32 - size(len));
const cost = (mbps: number) => Math.max(1, Math.floor(100 / mbps));
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** The first line of a numbered list that matches a packet, and its decision (no line: the implicit deny). */
type Packet = { src: string; dst?: string; proto?: string; port?: number };
function acl(list: string[], p: Packet): { line: number; permit: boolean } {
  const rules = list.map(l => l.trim()).filter(l => /^access-list /.test(l)).map(l => l.split(/\s+/).slice(2));
  for (const [i, r] of rules.entries()) {
    const t = [...r], action = t.shift()!, extended = /^(ip|tcp|udp|icmp)$/.test(t[0]), proto = extended ? t.shift()! : "ip";
    const take = (addr: string) => { const a = t.shift()!; if (a === "any") return true; if (a === "host") return t.shift() === addr; const w = n(t.shift() ?? "0.0.0.0"); return Math.floor(n(a) / (w + 1)) === Math.floor(n(addr) / (w + 1)); };
    const ok = [proto === "ip" || proto === p.proto, take(p.src), !extended || take(p.dst!), t[0] !== "eq" || +t[1] === p.port];
    if (ok.every(Boolean)) return { line: i + 1, permit: action === "permit" };
  }
  return { line: 0, permit: false };
}
/** The next hop a routing table gives an address: the longest prefix that covers it. */
function lookup(table: string[], dst: string): string | undefined {
  const routes = table.map(l => /^[A-Z]\*?\s+([\d.]+)\/(\d+).*?(?:via ([\d.]+)|connected)/.exec(l)).filter(m => m !== null);
  return routes.filter(m => network(dst, +m[2]) === m[1]).sort((a, b) => +b[2] - +a[2]).map(m => m[3] ?? "connected")[0];
}
/** The cost of every simple path between two routers of a cost table. */
function paths(links: string[][], from: string, to: string, down = ""): number[] {
  const out: number[] = [];
  const walk = (at: string, seen: string[], c: number) => {
    if (at === to) { out.push(c); return; }
    for (const [name, w] of links) { if (name === down) continue; const [a, b] = name.split(" - "); const next = a === at ? b : b === at ? a : ""; if (next && !seen.includes(next)) walk(next, [...seen, next], c + +w); }
  };
  walk(from, [from], 0);
  return out.sort((a, b) => a - b);
}

describe("NET2 / NET5 (d) — the blocks", () => {
  it("the units are valid content with both files in place, and every id is unique", () => {
    expect(modules).toHaveLength(6);
    const course: LearningCourseContent = { schemaVersion: LEARNING_CONTENT_SCHEMA_VERSION, courseId: "791381", title: "شبكات الاتصال", direction: "rtl", modules };
    expect(validateLearningCourseContent(course)).toEqual([]);
    const ids = all.map(b => b.id);
    expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([]);
    for (const [file, list] of [["e", NET2_D], ["x", NET5_D]] as const) for (const x of list) for (const b of x.blocks) {
      expect(b.id).toMatch(new RegExp("^" + x.page.replace("791381-", "") + "-" + file + "\\d\\d$"));
      expect((b as { origin?: string }).origin, b.id).toBe("teacher-enrichment");
    }
  });
  it("no exercise is worth a point; each has its level, two hints and three explanations, and the hints keep the answer", () => {
    const practice = added.map(x => x.block).filter(b => b.type === "practice");
    expect(practice.length).toBeGreaterThan(80);
    for (const { block: b } of added) {
      expect(studyActivityOf(b), b.id).toBeNull();
      if (b.type !== "practice") continue;
      expect(b.studyEligible, b.id).toBe(false);
      const { question } = b, f = question.feedback!;
      expect(plain(question.prompt), b.id).toMatch(/^(أساسي|متوسط|متقدم|بمستوى البجروت) — /);
      expect(f.hints, b.id).toHaveLength(2);
      for (const t of [f.correctFeedback, f.incorrectFeedback, f.explanation]) expect(t?.trim(), b.id).toBeTruthy();
      expect(f.incorrectFeedback!.length, b.id).toBeGreaterThan(20);
      const answer = question.kind === "shortInput" ? question.answer! : question.kind === "multipleChoice" ? right(b.id) : "";
      for (const h of f.hints!) if (answer.length > 2) expect(plain(h).includes(answer), b.id + ": " + h).toBe(false);
      if (question.kind === "multipleChoice") {
        expect(question.options.filter(o => o.correct), b.id).toHaveLength(1);
        expect(new Set(options(b.id)).size, b.id).toBe(options(b.id).length);
      }
    }
  });
  it("a typed answer does not stand in the block above its question", () => {
    for (const p of pages) p.blocks.forEach((b, i) => {
      if (!/-x\d\d$/.test(b.id) || b.type !== "practice" || b.question.kind !== "shortInput" || i === 0 || b.question.answer!.length < 3) return;
      const above = p.blocks[i - 1];
      expect((above.type === "practice" ? plain(above.question.prompt) : words(above)).includes(b.question.answer!), b.id).toBe(false);
    });
  });
  it("every unit has every level, and the code lines are short enough for a phone", () => {
    for (const m of modules) {
      const text = JSON.stringify(m);
      for (const level of ["أساسي", "متوسط", "متقدم", "بمستوى البجروت"]) expect(text.includes(`"${level} — `), m.id + " " + level).toBe(true);
    }
    for (const { block: b } of added) if (b.type === "code") for (const l of b.code.split("\n")) expect(l.length, b.id + ": " + l).toBeLessThanOrEqual(76);
    for (const { block: b } of added) if (b.type === "table") expect(b.headers.length, b.id).toBeLessThanOrEqual(4);
  });
  it("no arrow glyph and no left-over notation in the texts", () => {
    for (const { block: b } of added) expect(JSON.stringify(b), b.id).not.toMatch(/[←→⇒`]|undefined/);
  });
});

describe("NET2 / NET5 (d) — the numbers are computed again", () => {
  it("addresses, wildcards and conversions", () => {
    expect(typed("m27-l02-p02-x01")).toBe(wildcard(16));
    expect(right("m27-l02-p02-x02")).toBe(`network ${network("10.0.0.5", 30)} ${wildcard(30)} area 0`);
    expect(typed("m27-l02-p03-x01")).toBe(`network ${network("172.16.5.65", 26)} ${wildcard(26)} area 0`);
    for (const [prefix, m, w] of rows("m27-l02-p02-e03")) { expect(m).toBe(mask(+prefix.slice(1))); expect(w).toBe(wildcard(+prefix.slice(1))); }
    for (const [m, , w] of rows("m28-l03-p03-e01")) expect(w).toBe(ip(n("255.255.255.255") - n(m)));
    expect(typed("m28-l03-p03-x01")).toBe(wildcard(27));
    expect(mask(27)).toBe("255.255.255.224");
    expect(typed("m28-l03-p02-x01")).toBe(network("172.30.200.9", 16));
    expect([16, 24].map(l => network("172.16.5.1", l) === network("172.16.200.1", l))).toEqual([true, false]);
    expect(right("m28-l03-p02-x02")).toBe("نعم في /16، ولا في /24");
    expect(typed("m28-l03-p02-x03")).toBe(broadcast("192.168.1.100", 27));
    expect(+typed("m28-l03-p02-x04")).toBe(size(28) - 2);
    const e = words(get("m28-l03-p02-e02"));
    for (const v of [network("192.168.1.100", 26), broadcast("192.168.1.100", 26), "192.168.1.65", "192.168.1.126"]) expect(e).toContain(v);
    expect(broadcast("192.168.4.255", 16)).toBe("192.168.255.255");
    expect(typed("m28-l01-p03-x01")).toBe((200).toString(2).padStart(8, "0"));
    expect(+typed("m28-l01-p03-x02")).toBe(0x3f);
    expect(right("m28-l01-p03-x03")).toBe((0xb4).toString(2));
    expect([(172).toString(2), (172).toString(16).toUpperCase()]).toEqual(["10101100", "AC"]);
    expect(network("10.1.1.5", 8)).toBe(network("10.200.1.5", 8));
    expect(right("m29-l03-p01-x01")).toBe(String(size(24) - 2 - 20));
    expect(+typed("m26-l01-p02-x02")).toBe((5 * 4) / 2);
  });
  it("IPv6: the short form and back", () => {
    const short = (full: string) => {
      const g = full.split(":").map(x => parseInt(x, 16).toString(16).toUpperCase());
      let at = 0, len = 0;
      g.forEach((_, i) => { let k = 0; while (g[i + k] === "0") k++; if (k > len) { at = i; len = k; } });
      return g.slice(0, at).join(":") + "::" + g.slice(at + len).join(":");
    };
    expect(short("2001:0DB8:0000:0000:00A0:0000:0000:0010")).toBe((get("m28-l03-p04-e01") as { result?: string }).result);
    expect(short("2001:0DB8:00A0:0000:0000:0000:0000:0010")).toBe(typed("m28-l03-p04-x01"));
    expect(short("2001:0DB8:0000:0000:0001:0000:0000:0005")).toBe(right("m28-l03-p04-x02"));
  });
  it("OSPF costs, shortest paths and the choice between protocols", () => {
    for (const [bw, , c] of rows("m27-l01-p04-e01")) expect(+c).toBe(cost(parseInt(bw)));
    expect(+typed("m27-l01-p04-x01")).toBe(sum([10, 10, 10].map(cost)));
    expect(+typed("m28-l05-p03-x01")).toBe(sum([10, 100, 100].map(cost)));
    expect(right("m27-l01-p04-x04")).toContain(String(sum([100, 100, 100, 100].map(cost))));
    const first = rows("m27-l02-p01-e04"), second = rows("m27-l02-p01-x01");
    expect(paths(first, "R1", "R4")[0]).toBe(5);
    expect(paths(first, "R1", "R4", "R2 - R3")).toEqual([8, 11]);
    expect(+typed("m27-l02-p01-x02")).toBe(paths(second, "R1", "R4")[0]);
    expect(paths(second, "R1", "R4", "R1 - R3")).toEqual([9, 9]);
    const best = rows("m27-l01-p04-x02").map(([, v, hop]) => ({ hop, v: v.match(/\d+/g)!.map(Number) })).sort((a, b) => a.v[0] - b.v[0] || a.v[1] - b.v[1])[0];
    expect(right("m27-l01-p04-x03")).toBe(best.hop);
  });
  it("routing tables: the longest match", () => {
    const book = lines("m27-l03-p05-e02"), r5 = lines("m27-l03-p05-x01");
    expect(["192.168.3.7", "172.16.0.1", "8.8.8.8", "172.16.5.9"].map(d => lookup(book, d))).toEqual(["10.0.0.2", "10.0.0.6", "10.0.0.2", "10.0.0.2"]);
    expect(right("m27-l03-p05-x02")).toContain(lookup(r5, "10.2.9.40")!);
    expect(lookup(r5, "8.8.8.8")).toBeUndefined();
    expect(right("m27-l03-p05-x05")).toContain(lookup(r5.filter(l => !l.startsWith("S")), "10.2.9.40")!);
  });
  it("access lists: every packet the texts and questions name", () => {
    const l50 = lines("m06-l01-p04-e02"), decision = (r: { permit: boolean }) => (r.permit ? "تمرّ" : "تُمنع");
    for (const [src, line, d] of rows("m06-l01-p04-e03")) { const r = acl(l50, { src }); expect(["", "الأول", "الثاني", "الثالث"][r.line]).toBe(line); expect(decision(r)).toBe(d); }
    const l15 = lines("m06-l01-p03-x01");
    for (const src of options("m06-l01-p03-x02")) expect(acl(l15, { src }).permit, src).toBe(src === right("m06-l01-p03-x02"));
    expect(["192.168.3.3", "192.168.3.4", "10.1.1.1"].map(src => acl(lines("m06-l01-p04-x02"), { src }).permit)).toEqual([false, false, true]);
    const l110 = lines("m06-l01-p01-e03"), s = { src: "192.168.1.10", dst: "192.168.3.10" };
    expect([{ ...s, proto: "tcp", port: 80 }, { ...s, proto: "tcp", port: 443 }, { ...s, proto: "icmp" }, { ...s, dst: "8.8.8.8", proto: "tcp", port: 80 }].map(p => acl(l110, p).permit)).toEqual([false, false, true, true]);
    const l107 = lines("m28-l06-p04-x01"), out = { src: "192.168.1.5", dst: "8.8.8.8" };
    expect([{ ...out, proto: "tcp", port: 443 }, { ...out, proto: "udp", port: 53 }, { ...out, proto: "icmp" }].map(p => acl(l107, p).permit)).toEqual([true, true, false]);
    const l140 = [typed("m06-l02-p02-x03"), "access-list 140 permit ip any any"];
    expect([{ src: "192.168.2.9", dst: "192.168.3.10", proto: "icmp" }, { src: "192.168.2.9", dst: "192.168.3.11", proto: "icmp" }, { src: "192.168.1.9", dst: "192.168.3.10", proto: "tcp", port: 80 }].map(p => acl(l140, p).permit)).toEqual([false, true, true]);
  });
  it("the translation table gives the answer", () => {
    expect(rows("m28-l07-p01-x02").find(r => r[1] === "198.51.100.7:4001")![0]).toBe(right("m28-l07-p01-x03"));
    for (const id of ["m28-l07-p01-e04", "m28-l07-p01-x02"]) expect(new Set(rows(id).map(r => r[1])).size).toBe(rows(id).length);
  });
});

describe("NET5 (d) — the CLI tasks run in the engine", () => {
  const run = (id: string, commands: string[]) => {
    const ex = readCliExerciseConfig((get(id) as SimulationBlock).config)!;
    expect(ex, id).not.toBeNull();
    let s = createSession(ex);
    expect(s.completed, id).toBe(false);
    for (const c of commands) s = submitCommand(ex, s, c);
    return { done: s.completed, goals: ex.kind === "task" ? goalStatus(ex, s.state).filter(g => !g.met).map(g => g.id) : [] };
  };
  const CASES: Record<string, { right: string[]; wrong: string[]; fails?: string[] }> = {
    "m27-l01-p02-x02": { right: ["ip route 192.168.20.0 255.255.255.0 10.0.0.2", "end", "show ip route"], wrong: ["ip route 192.168.20.0 255.255.255.0 10.0.0.1", "end", "show ip route"] },
    "m27-l01-p02-x03": { right: ["ip route 192.168.10.0 255.255.255.0 10.0.0.1"], wrong: ["ip route 192.168.20.0 255.255.255.0 10.0.0.1"], fails: ["g-route"] },
    "m27-l02-p04-x04": { right: ["router ospf 1", "network 172.16.0.0 0.0.255.255 area 0", "network 10.0.0.4 0.0.0.3 area 0"], wrong: ["router ospf 1", "network 172.16.0.0 0.0.0.255 area 0", "network 10.0.0.4 0.0.0.3 area 0"], fails: ["g-lan"] },
    "m06-l01-p03-x03": { right: ["access-list 25 deny 172.16.0.0 0.0.255.255", "access-list 25 permit any", "interface g0/0", "ip access-group 25 out"], wrong: ["access-list 25 deny 172.16.0.0 0.0.255.255", "access-list 25 permit any", "interface g0/0", "ip access-group 25 in"], fails: ["g-apply"] },
    "m06-l01-p01-x02": {
      right: ["access-list 130 deny tcp 192.168.1.0 0.0.0.255 host 192.168.3.10 eq 23", "access-list 130 deny tcp 192.168.1.0 0.0.0.255 host 192.168.3.10 eq 80", "access-list 130 permit ip any any", "interface g0/1", "ip access-group 130 in"],
      wrong: ["access-list 130 deny tcp 192.168.1.0 0.0.0.255 host 192.168.3.10 eq 23", "access-list 130 deny tcp 192.168.1.0 0.0.0.255 host 192.168.3.10 eq 80", "interface g0/1", "ip access-group 130 in"], fails: ["g-rest", "g-three"],
    },
    "m28-l04-p04-x01": { right: ["interface g0/0.40", "encapsulation dot1Q 40", "ip address 192.168.40.1 255.255.255.0"], wrong: ["interface g0/0.40", "encapsulation dot1Q 4", "ip address 192.168.40.1 255.255.255.0"], fails: ["g-tag"] },
    "m28-l07-p05-x03": { right: ["show vlan brief", "configure terminal", "interface fa0/3", "switchport access vlan 10"], wrong: ["configure terminal", "interface fa0/4", "switchport access vlan 10"], fails: ["g-3", "g-4"] },
  };
  it("each task is here", () => expect(NET5_D.flatMap(x => x.blocks).filter(b => b.type === "simulation").map(b => b.id).sort()).toEqual(Object.keys(CASES).sort()));
  it.each(Object.entries(CASES))("%s: the solution completes it, a typical wrong answer does not", (id, c) => {
    expect(run(id, c.right)).toEqual({ done: true, goals: [] });
    const w = run(id, c.wrong);
    expect(w.done).toBe(false);
    if (c.fails) expect(w.goals).toEqual(c.fails);
  });
  it("the find-the-fault task starts with one port in the wrong VLAN, named in the output", () => {
    const ex = readCliExerciseConfig((get("m28-l07-p05-x03") as SimulationBlock).config)!, s = submitCommand(ex, createSession(ex), "show vlan brief");
    expect(goalStatus(ex, s.state).filter(g => !g.met).map(g => g.id)).toEqual(["g-3"]);
    expect(s.history.at(-1)!.output!.join("\n")).toMatch(/STUDENTS.*FastEthernet0\/3, FastEthernet0\/4/);
  });
  it("ACL lines in the wrong order: a list with the permit first blocks nothing, and does not complete the task (NET7)", () => {
    const list = ["access-list 25 permit any", "access-list 25 deny 172.16.0.0 0.0.255.255"];
    expect(acl(list, { src: "172.16.1.1" }).permit).toBe(true);
    expect(run("m06-l01-p03-x03", [...list, "interface g0/0", "ip access-group 25 out"])).toEqual({ done: false, goals: ["g-permit"] });
    const [telnet, http, rest, ...apply] = CASES["m06-l01-p01-x02"].right;
    for (const wrong of [[rest, telnet, http], [telnet, rest, http], [http, rest, telnet]]) expect(run("m06-l01-p01-x02", [...wrong, ...apply]), wrong.join("|")).toEqual({ done: false, goals: ["g-rest"] });
    expect(run("m06-l01-p01-x02", [http, telnet, rest, ...apply])).toEqual({ done: true, goals: [] });   // the two denies are free
  });
});

describe("NET2 (d) — the experiments on the build exercises give what the text says", () => {
  type Action = { type: string; deviceId?: string; command?: string } & Record<string, unknown>;
  const solution = (id: string) => (get(id) as SimulationBlock).config as { solution: { config: unknown; actions: Action[] } };
  /** The goals that fail when the authored solution is changed. */
  const failed = (id: string, edit: (a: Action[]) => Action[]) => {
    const key = networkBuildKey(get(id) as SimulationBlock) as Extract<StudyActivityKey, { kind: "network-build" }>;
    const { config, actions } = solution(id).solution;
    const v = judgeNetworkBuild(key, { kind: "network-build", config, actions: edit(actions) } as never);
    if (v.status !== "judged") throw new Error("unavailable " + id);
    expect(v.issue, id).toBeUndefined();
    return Object.entries(v.parts).filter(([, ok]) => !ok).map(([p]) => p);
  };
  const swap = (from: string, to: string | null, device?: string) => (as: Action[]) => {
    expect(as.some(a => a.command === from && (!device || a.deviceId === device)), from).toBe(true);
    return as.flatMap(a => (a.command === from && (!device || a.deviceId === device) ? (to === null ? [] : [{ ...a, command: to }]) : [a]));
  };
  const router = (deviceId: string, ...commands: string[]) => commands.map((command): Action => ({ type: "router.command", deviceId, command }));
  /** The solution, then more lines on a router: every line must be accepted. */
  const after = (id: string, deviceId: string, ...commands: string[]) => {
    const { config, actions } = solution(id).solution;
    const { replay } = replayLab(config as never, [...actions, ...router(deviceId, ...commands)]);
    if (!replay.ok) throw new Error(replay.code);
    const said = replay.transcripts[deviceId].slice(-commands.length);
    for (const t of said) expect(t.result.status, t.input + " " + t.result.output.join("|")).toBe("ok");
    return said.at(-1)!.result.output.join("\n");
  };
  const host = (id: string, change: Record<string, unknown>) => (as: Action[]) => as.map(a => (a.deviceId === id && a.type === "host.setStatic" ? { ...a, ...change } : a));
  it("m29: a wrong address, a missing gateway, a port left behind and an access uplink", () => {
    expect(failed("m29-l01-p01-build-lan", host("pc3", { address: "192.168.2.12" })).length).toBeGreaterThan(0);
    expect(failed("m29-l02-p01-build-router", host("pc2", { gateway: "" })).length).toBeGreaterThan(0);
    expect(failed("m29-l02-p02-build-roas", swap("switchport mode trunk", "switchport mode access")).length).toBeGreaterThan(0);
  });
  it("m30 routing: no way back, another area, another AS", () => {
    expect(failed("m30-l01-p01-build-static", swap("ip route 192.168.1.0 255.255.255.0 10.0.0.1", null, "r2"))).toEqual(["r2", "ping"]);
    expect(after("m30-l01-p01-build-static", "r2", "enable", "configure terminal", "no ip route 192.168.1.0 255.255.255.0 10.0.0.1", "end", "show ip route")).not.toMatch(/^S/m);
    expect(failed("m30-l01-p03-build-ospf", swap("network 10.0.0.0 0.0.0.3 area 0", "network 10.0.0.0 0.0.0.3 area 1", "r2"))).toEqual(["r1", "r2", "ping"]);
    expect(after("m30-l01-p03-build-ospf", "r2", "enable", "configure terminal", "router ospf 1", "no network 10.0.0.0 0.0.0.3 area 0", "network 10.0.0.0 0.0.0.3 area 1", "end", "show ip route")).not.toMatch(/^O/m);
    expect(failed("m30-l01-p04-build-eigrp", swap("router eigrp 10", "router eigrp 20", "r2"))).toEqual(["r1", "r2", "ping"]);
    expect(after("m30-l01-p04-build-eigrp", "r2", "enable", "configure terminal", "no router eigrp 10", "router eigrp 20", "network 192.168.2.0", "network 10.0.0.0", "exit", "no router eigrp 20", "router eigrp 10", "network 192.168.2.0", "network 10.0.0.0", "end", "show ip route")).toMatch(/^D\s+192\.168\.1\.0\/24/m);
    // the question on m30-l01-p03: neighbours, and no route to a network its router did not announce
    expect(failed("m30-l01-p03-build-ospf", swap("network 192.168.2.0 0.0.0.255 area 0", null, "r2"))).toEqual(["r1", "ping"]);
    expect(after("m30-l01-p02-build-rip", "r1", "enable", "show ip route")).toMatch(/^R\s+192\.168\.2\.0\/24 \[120\/1\]/m);
  });
  it("m30 access lists: the place, the missing permit and the order of the lines", () => {
    const near = (as: Action[]) => swap("ip access-group 1 out", "ip access-group 1 in")(as).map((a, i, l) => (a.command === "interface g0/1" && l[i + 1]?.command === "ip access-group 1 in" ? { ...a, command: "interface g0/0" } : a));
    expect(failed("m30-l02-p01-build-acl-standard", near)).toEqual(["gw2"]);
    expect(failed("m30-l02-p01-build-acl-standard", swap("access-list 1 permit any", null))).toEqual(["pc1"]);
    const reversed = (as: Action[]) => { const deny = as.findIndex(a => a.command?.startsWith("access-list 100 deny")); const out = [...as]; [out[deny], out[deny + 1]] = [out[deny + 1], out[deny]]; return out; };
    expect(failed("m30-l02-p02-build-acl-extended", reversed)).toEqual(["noping", "noping2"]);
    expect(failed("m30-l02-p02-build-acl-extended", swap("access-list 100 permit ip any any", "access-list 100 permit tcp any any eq 80"))).toEqual([]);
    expect(after("m30-l02-p02-build-acl-extended", "r1", "enable", "configure terminal", "no access-list 100", "access-list 100 permit ip any any", "access-list 100 deny icmp any host 192.168.2.100", "end", "show access-lists")).toMatch(/10 permit ip any any[\s\S]*20 deny icmp any host 192\.168\.2\.100/);
  });
  it("m30 NAT and IPv6: a side not marked, and routing not switched on", () => {
    expect(failed("m30-l03-p01-build-pat", swap("ip nat outside", null))).toEqual(["pc1", "pc2"]);
    expect(failed("m30-l03-p02-build-ipv6", swap("ipv6 unicast-routing", null)).length).toBeGreaterThan(0);
  });
  it("m29-l03-p01: the first address after the reserved ones", () => {
    const id = "m29-l03-p01-build-dhcp", { config, actions } = solution(id).solution;
    const { replay } = replayLab(config as never, [...router("r1", "enable", "configure terminal", "ip dhcp excluded-address 192.168.1.1 192.168.1.10", "end"), ...actions, { type: "host.command", deviceId: "pc1", command: "ipconfig" }]);
    if (!replay.ok) throw new Error(replay.code);
    expect(JSON.stringify(replay.transcripts)).toContain("192.168.1.11");
  });
});
