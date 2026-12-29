// NET2 / NET5 (m03, m19, m04, m22, m23, m24, m05, m25) — the added blocks keep the content contract, every number is computed again, and
// every terminal exercise is proved by the simulator: its solution completes it, and a typical wrong attempt does not.
import { describe, expect, it } from "vitest";
import type { ContentBlock, ContentModule, LearningCourseContent, PracticeQuestion } from "../../types";
import { validateLearningCourseContent } from "../../validation";
import { readCliExerciseConfig } from "../../../cli/config";
import { createSession, submitCommand } from "../../../cli/exercise";
import { enrich } from "./enrich";
import { NET4_A } from "./net4a";
import { NET4_B } from "./net4b";
import { NET2_C } from "./net2c";
import { NET5_C } from "./net5c";
import m03 from "../modules/m03";
import m04 from "../modules/m04";
import m05 from "../modules/m05";
import m19 from "../modules/m19";
import m22 from "../modules/m22";
import m23 from "../modules/m23";
import m24 from "../modules/m24";
import m25 from "../modules/m25";

const MODULES: ContentModule[] = [m03, m19, m04, m22, m23, m24, m05, m25];
const added = [...NET2_C, ...NET5_C].flatMap(x => x.blocks.map(b => ({ page: x.page, b })));
const full = MODULES.map(m => enrich(m, [...NET4_A, ...NET4_B, ...NET2_C, ...NET5_C]));
const practices = NET5_C.flatMap(x => x.blocks).filter((b): b is Extract<ContentBlock, { type: "practice" }> => b.type === "practice");
const terminals = NET5_C.flatMap(x => x.blocks).filter((b): b is Extract<ContentBlock, { type: "simulation" }> => b.type === "simulation");
const q = (id: string): PracticeQuestion => practices.find(b => b.id === id)!.question as PracticeQuestion;
const levelOf = (text: string) => /^(أساسي|متوسط|متقدم|بمستوى البجروت): /.exec(text)?.[1];

describe("the added blocks and the content contract", () => {
  it("reach only these eight modules, with free ids of their own page, and the course stays valid", () => {
    for (const { page, b } of added) {
      expect(MODULES.some(m => page.startsWith(m.id + "-")), page).toBe(true);
      expect("791381-" + b.id).toMatch(new RegExp("^" + page + "-[ex]\\d\\d$"));
      expect(b.origin, b.id).toBe("teacher-enrichment");
    }
    const ids = full.flatMap(m => m.lessons.flatMap(l => l.pages.flatMap(p => p.blocks.map(b => b.id))));
    expect(new Set(ids).size).toBe(ids.length);
    const course = { schemaVersion: 1, courseId: "791381", title: "شبكات", direction: "rtl", modules: full } as LearningCourseContent;
    expect(validateLearningCourseContent(course)).toEqual([]);
  });
  it("every exercise is outside the study progress and has its level, two hints and all the feedback", () => {
    for (const b of practices) {
      expect(b.studyEligible, b.id).toBe(false);
      const question = b.question as PracticeQuestion & { prompt: string };
      expect(levelOf(question.prompt), b.id).toBeTruthy();
      expect(question.feedback!.hints, b.id).toHaveLength(2);
      for (const t of [question.feedback!.correctFeedback, question.feedback!.incorrectFeedback, question.feedback!.explanation]) expect((t ?? "").length, b.id).toBeGreaterThan(10);
      if (question.kind === "shortInput") for (const h of question.feedback!.hints!) expect(h.split(/[\s\u2066\u2069.:،]+/), b.id).not.toContain(question.answer);
    }
    for (const b of terminals) { expect(b.studyEligible, b.id).toBe(false); expect(levelOf(b.title!), b.id).toBeTruthy(); }
  });
  it("one right option in every choice question, and its place moves over the four places", () => {
    const at = practices.flatMap(b => (b.question.kind === "multipleChoice" ? [b.question.options.flatMap((o, i) => (o.correct ? [i] : []))] : []));
    for (const x of at) expect(x).toHaveLength(1);
    for (const i of [0, 1, 2, 3]) {
      const share = at.filter(x => x[0] === i).length / at.length;
      expect(share, "place " + i).toBeGreaterThan(0.15);
      expect(share, "place " + i).toBeLessThan(0.36);
    }
  });
  it("no arrow glyphs, no unbalanced isolate, no mark left from writing", () => {
    const json = JSON.stringify(added);
    expect(json).not.toMatch(/[\u2190-\u21FF]|`|كل ما سبق/);
    expect((json.match(/\u2066/g) ?? []).length).toBe((json.match(/\u2069/g) ?? []).length);
  });
  it.each(MODULES.map(m => [m.id] as const))("%s has every one of the four levels", id => {
    const own = [...practices.map(b => [b.id, (b.question as { prompt: string }).prompt]), ...terminals.map(b => [b.id, b.title!])].filter(([b]) => ("791381-" + b).startsWith(id + "-"));
    expect(new Set(own.map(([, t]) => levelOf(t)))).toEqual(new Set(["أساسي", "متوسط", "متقدم", "بمستوى البجروت"]));
  });
});

describe("the numbers", () => {
  /** Host numbers 1…254 of a /24 without the excluded ranges. */
  const left = (...excluded: [number, number][]) => Array.from({ length: 254 }, (_, i) => i + 1).filter(h => !excluded.some(([a, b]) => h >= a && h <= b));
  const answer = (id: string) => (q(id) as Extract<PracticeQuestion, { kind: "shortInput" }>).answer;
  it("the addresses a DHCP server has left", () => {
    expect(answer("m22-l01-p03-x01")).toBe(String(left([1, 30], [241, 254]).length));
    expect(answer("m22-l02-p03-x01")).toBe(String(left([1, 9], [254, 254]).length));
    const worked = left([1, 20], [200, 254]);
    expect([worked.length, worked[0], worked[worked.length - 1]]).toEqual([179, 21, 199]);
    const lab = left([1, 20], [254, 254]);
    expect([lab.length, lab[0], lab[lab.length - 1]]).toEqual([233, 21, 253]);
  });
  it("cables, ports and values to type", () => {
    expect(answer("m04-l01-p03-x01")).toBe(String(6 * 2));
    expect(30 * 4).toBe(120);
    expect([8 / 2, (8 * 7) / 8]).toEqual([4, 7]);
  });
  it("host, mask and gateway: the right option of the third accounting computer is the only consistent one", () => {
    const options = (q("m03-l02-p04-x01") as Extract<PracticeQuestion, { kind: "multipleChoice" }>).options;
    const net = (ip: string) => ip.split(".").slice(0, 3).join(".");
    const used = ["192.168.10.1", "192.168.10.2", "192.168.20.1", "192.168.20.2"];
    const fits = options.filter(o => { const [ip, gw] = o.text.match(/\d+(\.\d+){3}/g)!; return net(ip) === "192.168.20" && net(gw) === "192.168.20" && !used.includes(ip); });
    expect(fits.map(o => o.id)).toEqual(options.filter(o => o.correct).map(o => o.id));
  });
});

const G = ["enable", "configure terminal"];
/** The lines that solve the exercise, and one change ([line, what is typed instead]) that must not solve it. "" leaves the line out. */
const PROOF: Record<string, { ok: string[]; bad: [string, string] }> = {
  "m03-l01-p03-x01": { ok: ["enable", "show vlan brief", "disable"], bad: ["show vlan brief", "show running-config"] },
  "m03-l01-p04-x01": { ok: [...G, "interface f0/1", "exit", "vlan 10", "end"], bad: ["vlan 10", "vlan 20"] },
  "m03-l03-p01-x01": { ok: [...G, "vlan 40", "name PRINT", "end", "show vlan brief"], bad: ["vlan 40", "vlan 4"] },
  "m03-l03-p02-x01": { ok: ["configure terminal", "interface range f0/11-20", "switchport mode access", "switchport access vlan 20"], bad: ["interface range f0/11-20", "interface range f0/11-19"] },
  "m03-l03-p04-x01": { ok: ["interface vlan 10", "ip address 192.168.10.253 255.255.255.0", "no shutdown", "end", "show ip interface brief"], bad: ["interface vlan 10", "interface f0/1"] },
  "m03-l04-p02-x01": { ok: ["interface f0/24", "switchport mode trunk", "switchport trunk native vlan 99", "end", "show running-config"], bad: ["switchport trunk native vlan 99", "switchport trunk allowed vlan 99"] },
  "m03-l04-p03-x02": { ok: ["configure terminal", "vlan 30", "exit", "interface f0/24", "switchport trunk allowed vlan 10,20,30"], bad: ["switchport trunk allowed vlan 10,20,30", "switchport trunk allowed vlan 30"] },
  "m03-l04-p04-x01": { ok: [...G, "vlan 10", "vlan 20", "vlan 99", "exit", "interface range f0/1-2", "switchport mode access", "switchport access vlan 10", "interface range f0/3-4", "switchport mode access", "switchport access vlan 20", "interface f0/24", "switchport mode trunk", "switchport trunk native vlan 99", "switchport trunk allowed vlan 10,20,99"], bad: ["interface range f0/3-4", "interface f0/3"] },
  "m03-l04-p04-x02": { ok: ["show vlan brief", "show running-config", "configure terminal", "interface f0/3", "switchport access vlan 20", "interface f0/24", "switchport trunk allowed vlan 10,20"], bad: ["interface f0/3", "interface f0/2"] },
  "m19-l02-p01-x01": { ok: ["vtp mode server", "vtp domain SCHOOL", "vtp password net12", "end", "show vtp status"], bad: ["vtp mode server", "vtp mode client"] },
  "m19-l02-p02-x01": { ok: ["configure terminal", "interface f0/24", "switchport mode trunk", "exit", "vtp mode client", "vtp domain SCHOOL", "vtp password net12"], bad: ["switchport mode trunk", ""] },
  "m19-l02-p03-x01": { ok: ["show vlan brief", "configure terminal", "interface f0/9", "switchport mode access", "switchport access vlan 50", "end", "show vlan brief"], bad: ["switchport access vlan 50", "switchport access vlan 10"] },
  "m04-l01-p01-x01": { ok: ["interface range f0/23-24", "switchport mode trunk", "end", "show running-config"], bad: ["interface range f0/23-24", "interface f0/24"] },
  "m04-l01-p05-x01": { ok: [...G, "interface g0/1", "switchport mode trunk", "switchport trunk allowed vlan 10,20,30"], bad: ["interface g0/1", "interface g0/0"] },
  "m04-l02-p03-x01": { ok: ["show running-config", "configure terminal", "interface g0/1", "switchport trunk allowed vlan 10,20,30,40"], bad: ["switchport trunk allowed vlan 10,20,30,40", "switchport trunk allowed vlan 40"] },
  "m04-l02-p04-x01": { ok: [...G, "interface g0/0", "no shutdown", "interface g0/0.30", "encapsulation dot1Q 30", "ip address 192.168.30.254 255.255.255.0", "interface g0/0.50", "encapsulation dot1Q 50", "ip address 192.168.50.254 255.255.255.0"], bad: ["no shutdown", ""] },
  "m04-l02-p05-x03": { ok: ["show running-config", "configure terminal", "interface g0/0.20", "encapsulation dot1Q 20", "end", "show running-config"], bad: ["interface g0/0.20", "interface g0/0.10"] },
  "m04-l03-p02-x01": { ok: [...G, "vlan 10", "vlan 20", "exit", "interface range f0/1-5", "switchport mode access", "switchport access vlan 10", "interface range f0/6-10", "switchport mode access", "switchport access vlan 20", "interface g0/1", "switchport mode trunk", "switchport trunk allowed vlan 10,20"], bad: ["interface range f0/6-10", "interface range f0/5-10"] },
  "m04-l03-p02-x02": { ok: ["show ip interface brief", "configure terminal", "interface g0/0", "no shutdown", "interface g0/0.20", "ip address 192.168.20.254 255.255.255.0"], bad: ["interface g0/0", "interface g0/0.10"] },
  "m22-l02-p02-x01": { ok: ["ip dhcp excluded-address 192.168.5.1 192.168.5.20", "ip dhcp excluded-address 192.168.5.254", "ip dhcp pool CLASS", "network 192.168.5.0 255.255.255.0"], bad: ["ip dhcp excluded-address 192.168.5.1 192.168.5.20", "ip dhcp excluded-address 192.168.5.20"] },
  "m22-l03-p04-x02": { ok: [...G, "interface g0/1", "ip address 192.168.30.254 255.255.255.0", "no shutdown", "exit", "ip dhcp excluded-address 192.168.30.1 192.168.30.20", "ip dhcp excluded-address 192.168.30.254", "ip dhcp pool LAB", "network 192.168.30.0 255.255.255.0", "default-router 192.168.30.254", "dns-server 8.8.8.8"], bad: ["default-router 192.168.30.254", "default-router 192.168.30.1"] },
  "m23-l02-p01-x01": { ok: ["interface f0/8", "switchport mode access", "switchport port-security", "switchport port-security mac-address 0050.7966.6801", "switchport port-security violation shutdown", "end", "show port-security interface f0/8"], bad: ["switchport port-security", ""] },
  "m23-l02-p02-x01": { ok: ["interface f0/3", "switchport mode access", "switchport port-security", "switchport port-security mac-address sticky"], bad: ["switchport port-security", ""] },
  "m23-l02-p03-x01": { ok: ["show port-security interface f0/5", "configure terminal", "interface f0/5", "switchport port-security", "switchport port-security maximum 2"], bad: ["switchport port-security", ""] },
  "m23-l02-p03-x03": { ok: [...G, "interface range f0/1-10", "switchport mode access", "switchport access vlan 30", "switchport port-security", "switchport port-security maximum 1", "switchport port-security mac-address sticky", "switchport port-security violation shutdown"], bad: ["switchport port-security", ""] },
  "m23-l02-p03-x04": { ok: ["interface f0/5", "shutdown", "no shutdown", "end", "show port-security interface f0/5"], bad: ["shutdown", ""] },
  "m24-l02-p01-x01": { ok: ["line console 0", "password net-Lab7", "login", "exit", "line vty 0 4", "password net-Lab7", "login", "exit", "enable secret Core-951"], bad: ["login", ""] },
  "m24-l03-p01-x01": { ok: [...G, "hostname ADM1", "enable secret Core-951", "service password-encryption", "line console 0", "password net-Lab7", "login", "exit", "interface f0/1", "switchport mode access", "switchport port-security", "switchport port-security maximum 1", "switchport port-security mac-address sticky"], bad: ["service password-encryption", ""] },
  "m05-l01-p01-x01": { ok: ["interface g0/1", "ip address 192.168.60.254 255.255.255.0", "show ip interface brief", "no shutdown", "show ip interface brief"], bad: ["no shutdown", ""] },
  "m05-l02-p02-x01": { ok: ["configure terminal", "interface g0/0.60", "encapsulation dot1Q 60", "ip address 192.168.60.254 255.255.255.0"], bad: ["interface g0/0.60", "interface g0/0"] },
  "m05-l03-p02-x01": { ok: [...G, "hostname LIB-SW", "vlan 50", "name LIBRARY", "exit", "interface range f0/1-12", "switchport mode access", "switchport access vlan 50", "interface g0/1", "switchport mode trunk", "switchport trunk allowed vlan 50", "end", "show vlan brief"], bad: ["interface g0/1", ""] },
  "m25-l01-p01-x01": { ok: ["configure terminal", "interface g0/1", "ip address 192.168.2.1 255.255.255.0", "no shutdown"], bad: ["no shutdown", ""] },
  "m25-l01-p02-x01": { ok: ["configure terminal", "vlan 20", "exit", "interface range f0/11-20", "switchport mode access", "switchport access vlan 20"], bad: ["interface range f0/11-20", "interface range f0/10-20"] },
  "m25-l01-p03-x01": { ok: ["vtp mode client", "vtp domain school", "line console 0", "password net-Lab7", "login", "exit", "line vty 0 4", "password net-Lab7", "login"], bad: ["login", ""] },
  "m25-l01-p04-x01": { ok: ["show ip interface brief", "configure terminal", "interface g0/0", "no shutdown", "interface g0/0.20", "encapsulation dot1Q 20", "ip address 192.168.20.254 255.255.255.0"], bad: ["interface g0/0", "interface g0/0.10"] },
  "m25-l01-p06-x03": { ok: ["show ip interface brief", "show vlan brief", "show running-config", "configure terminal", "interface f0/2", "no shutdown", "interface f0/4", "switchport access vlan 20", "interface g0/1", "switchport mode trunk"], bad: ["switchport mode trunk", ""] },
};

describe("every terminal exercise in the simulator", () => {
  it("has its proof, and nothing is proved that is not there", () => {
    expect(Object.keys(PROOF).sort()).toEqual(terminals.map(b => b.id).sort());
  });
  it.each(terminals.map(b => [b.id, b] as const))("%s", (id, b) => {
    const ex = readCliExerciseConfig(b.config)!;
    expect(ex).not.toBeNull();
    const { ok, bad } = PROOF[id];
    let session = createSession(ex);
    expect(session.completed).toBe(false);
    for (const l of ok) {
      expect(session.completed, "complete before: " + l).toBe(false);
      session = submitCommand(ex, session, l);
      expect(session.history[session.history.length - 1].status, l).toBe("ok");
      if (ex.kind !== "task") expect(session.history[session.history.length - 1].tone, l).not.toBe("error");
    }
    expect(session.completed).toBe(true);
    const [from, to] = bad, at = ok.indexOf(from);
    expect(at, "the wrong attempt changes a line of the solution").toBeGreaterThanOrEqual(0);
    let wrong = createSession(ex);
    for (const l of ok.flatMap((x, i) => (i === at ? (to ? [to] : []) : [x]))) wrong = submitCommand(ex, wrong, l);
    expect(wrong.completed).toBe(false);
  });
});
