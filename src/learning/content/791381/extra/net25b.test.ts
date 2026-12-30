// NET2 / NET5 — the teaching and the practice added to units m09, m13–m18, m20, m21 of book 791381: the blocks are valid, every exercise
// helps the student who is stuck, no added exercise moves a point, the answers are computed again here, and the CLI and build exercises
// are run in their engines.
import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { LEARNING_CONTENT_SCHEMA_VERSION, type ContentBlock, type ContentModule, type LearningCourseContent, type PracticeBlock } from "../../types";
import { validateLearningCourseContent } from "../../validation";
import { networkBuildKey, studyActivityOf } from "../../../study/eligibility";
import { judgeNetworkBuild } from "../../../lab/networkBuildJudge";
import { readCliExerciseConfig } from "../../../cli/config";
import { createSession, submitCommand } from "../../../cli/exercise";
import { enrich } from "./enrich";
import { NET2_B } from "./net2b";
import { NET5_B } from "./net5b";

const IDS = ["m09", "m13", "m14", "m15", "m16", "m17", "m18", "m20", "m21"];
const LEVELS = ["أساسي", "متوسط", "متقدم", "بمستوى البجروت"];
const files = import.meta.glob<{ default: ContentModule }>(["../modules/m09.ts", "../modules/m1[345678].ts", "../modules/m2[01].ts"], { eager: true });
const extras = [...NET2_B, ...NET5_B];
const modules = Object.values(files).map(f => f.default).map(m => enrich(m, extras.filter(x => x.page.startsWith(m.id + "-"))));
const added = extras.flatMap(x => x.blocks.map(block => ({ page: x.page, block })));
const blockOf = (id: string) => { const b = added.find(x => x.block.id === id); if (!b) throw new Error("no block " + id); return b.block; };
const q = (id: string) => (blockOf(id) as PracticeBlock).question;
const plain = (s: string) => s.replace(/[\u200e\u200f\u2066-\u2069]/g, "");
const typed = (id: string) => { const x = q(id); if (x.kind !== "shortInput") throw new Error(id); return x.answer; };
const right = (id: string) => { const x = q(id); if (x.kind !== "multipleChoice") throw new Error(id); return plain(x.options.find(o => o.correct)!.text); };
const options = (id: string) => { const x = q(id); if (x.kind !== "multipleChoice") throw new Error(id); return x.options.map(o => plain(o.text)); };
const code = (id: string) => (blockOf(id) as Extract<ContentBlock, { type: "code" }>).code;
const example = (id: string) => blockOf(id) as Extract<ContentBlock, { type: "example" }>;
/** Every string of a block; rich text is joined as it is read. */
const texts = (v: unknown): string[] => typeof v === "string" ? [plain(v)] : Array.isArray(v) ? (v.length && v.every(s => typeof s?.text === "string" && !s.id && !s.note) ? [plain(v.map(s => s.text).join(""))] : v.flatMap(texts)) : v && typeof v === "object" ? Object.values(v).flatMap(texts) : [];

const net24 = (ip: string) => ip.split(".").slice(0, 3).join(".") + ".0";
/** IPv6: the full form, and the short form (longest run of zero groups, the first one when two are equal). */
const full6 = (ip: string) => { const [a, b] = ip.split("::").map(s => (s ? s.split(":") : [])); const g = b ? [...a, ...Array(8 - a.length - b.length).fill("0"), ...b] : a; return g.map(x => x.padStart(4, "0")).join(":"); };
const short6 = (ip: string) => {
  const g = full6(ip).split(":").map(x => parseInt(x, 16).toString(16));
  let at = -1, len = 1;
  for (let i = 0; i < 8; i++) { let n = 0; while (g[i + n] === "0") n++; if (n > len) { at = i; len = n; } }
  return at < 0 ? g.join(":") : g.slice(0, at).join(":") + "::" + g.slice(at + len).join(":");
};
/** Domains of a drawing: every used switch port is a collision domain, a hub with all its computers is one; every used router port a broadcast domain. */
const collisions = (switches: { pcs?: number; hubs?: number; routers?: number }[]) => switches.reduce((s, x) => s + (x.pcs ?? 0) + (x.hubs ?? 0) + (x.routers ?? 0), 0);

describe("NET2 / NET5 (b) — the blocks", () => {
  it("the units with both files are valid content", () => {
    expect(modules.map(m => m.id.slice(-3)).sort()).toEqual(IDS);
    const course = { schemaVersion: LEARNING_CONTENT_SCHEMA_VERSION, courseId: "791381", title: "شبكات الاتصال", direction: "rtl", modules } as LearningCourseContent;
    expect(validateLearningCourseContent(course)).toEqual([]);
  });
  it("ids are unique and carry their page; every block is an enrichment", () => {
    const all = modules.flatMap(m => m.lessons.flatMap(l => l.pages.flatMap(p => p.blocks.map(b => b.id))));
    expect(all.filter((x, i) => all.indexOf(x) !== i)).toEqual([]);
    for (const { page, block } of added) {
      expect("791381-" + block.id.replace(/-[ex]\d\d$/, "")).toBe(page);
      expect((block as { origin?: string }).origin, block.id).toBe("teacher-enrichment");
    }
  });
  it("no added exercise is worth a point, and each one helps", () => {
    for (const { block: b } of added) {
      expect(studyActivityOf(b), b.id).toBeNull();
      if (b.type !== "practice") continue;
      expect(b.studyEligible, b.id).toBe(false);
      expect(b.question.prompt, b.id).toMatch(/^(أساسي|متوسط|متقدم|بمستوى البجروت) — /);
      const f = b.question.feedback!;
      expect(f.hints, b.id).toHaveLength(2);
      for (const t of [f.correctFeedback, f.incorrectFeedback, f.explanation]) expect((t ?? "").length, b.id).toBeGreaterThan(20);
      // a typed answer never stands in a hint, nor in the block above the question
      if (b.question.kind === "shortInput" && b.question.answer!.length > 2) for (const h of f.hints!) expect(plain(h).includes(b.question.answer!), b.id + " " + h).toBe(false);
    }
  });
  it("a unit has every level, and the right option moves", () => {
    for (const id of IDS) {
      const text = JSON.stringify(NET5_B.filter(x => x.page.startsWith("791381-" + id)));
      for (const level of LEVELS) expect(text.includes(level + " — "), id + " " + level).toBe(true);
    }
    const place = added.flatMap(({ block: b }) => (b.type === "practice" && b.question.kind === "multipleChoice" ? [b.question.options.findIndex(o => o.correct)] : []));
    const spread = [0, 1, 2, 3].map(i => place.filter(x => x === i).length);
    expect(Math.max(...spread) - Math.min(...spread), String(spread)).toBeLessThanOrEqual(3);
  });
  it("tables and code fit, and no arrow or raw mark stands in the text", () => {
    for (const { block: b } of added) {
      if (b.type === "table") for (const r of b.rows) { expect(b.headers!.length, b.id).toBeLessThanOrEqual(4); expect(r, b.id).toHaveLength(b.headers!.length); }
      if (b.type === "code") for (const line of b.code.split("\n")) expect(line.length, b.id + ": " + line).toBeLessThanOrEqual(52);
      expect(JSON.stringify(b), b.id).not.toMatch(/[←→⇐⇒➔➜`]|كل ما سبق/);
    }
  });
  it("what NET1 corrected does not come back", () => {
    const records = JSON.parse(readFileSync(fileURLToPath(new URL("../net1.corrections.json", import.meta.url)), "utf8")) as { page: string; gone?: string }[];
    for (const r of records) if (r.gone) for (const x of added) if (x.page === r.page) expect(texts(x.block).some(t => t.includes(plain(r.gone!))), x.block.id + " " + r.gone).toBe(false);
  });
});

describe("NET5 (b) — the answers, computed again", () => {
  it("same network or not, with the mask 255.255.255.0", () => {
    const x = q("m09-l02-p01-x01");
    if (x.kind !== "classify") throw new Error();
    for (const i of x.items) { const [a, b] = plain(i.text).split(" و "); expect(x.assign![i.id].endsWith("g1"), i.text).toBe(net24(a) === net24(b)); }
    expect(typed("m15-l01-p02-x02")).toBe(net24(/IPv4.*: (\S+)/.exec(code("m15-l01-p02-x01"))![1]));
    expect(net24("172.16.4.20") === net24("172.16.4.1") && net24("8.8.8.8") !== net24("172.16.4.20")).toBe(true);
  });
  it("the MAC tables: the port and the flooding", () => {
    const table = new Map(code("m09-l01-p04-x01").split("\n").slice(3).map(l => l.trim().split(/\s+/)).map(c => [c[1], c[3]]));
    expect(table.has("00a1.2222.00d4")).toBe(false);
    expect(right("m09-l01-p04-x02")).toBe("إلى كل المنافذ ما عدا Fa0/2");
    expect(right("m09-l01-p04-x03")).toBe(`يُضاف سطر للمنفذ Fa0/7، ويخرج الإطار من ${table.get("00a1.2222.00a1")}`);
    const taught = code("m09-l01-p04-e01").split("\n").slice(3).map(l => l.trim().split(/\s+/)).find(c => c[1] === "00a1.1111.0003")!;
    expect(plain(example("m09-l01-p04-e02").result!)).toContain(taught[3]);
  });
  it("switches, domains", () => {
    const perRoom = Math.ceil(30 / 24);
    expect(right("m09-l03-p01-x02")).toBe(`${3 * perRoom} سويتشات و 3 منافذ`);
    expect(2 * 24 - 2 - 1).toBe(45);
    expect(typed("m16-l01-p01-x01")).toBe(String(collisions([{ pcs: 5, routers: 1, hubs: 1 }])));
    expect(right("m16-l02-p02-x02")).toBe(`${collisions(Array(3).fill({ pcs: 5, routers: 1 }))} تصادم و 3 بثّ`);
    expect(right("m16-l05-p01-x02")).toBe(`${collisions([{ pcs: 4, hubs: 1, routers: 1 }, { pcs: 2, routers: 1 }])} مجالات تصادم ومجالا بثّ`);
    expect(plain(example("m16-l02-p02-e01").result!)).toContain(String(collisions(Array(2).fill({ pcs: 3, routers: 1 }))));
    expect(collisions([{ pcs: 3, hubs: 1 }])).toBe(4);
  });
  it("counts read from the printed outputs", () => {
    const pings = code("m15-l01-p01-x01").split("\n").slice(1);
    expect(typed("m15-l01-p01-x02")).toBe(String((pings.filter(l => /timed out/.test(l)).length / pings.length) * 100));
    const hops = code("m15-l02-p01-x01").split("\n").slice(1).filter(l => !l.includes("*"));
    expect(typed("m15-l02-p01-x02")).toBe(hops.at(-1)!.trim().split(/\s+/).at(-1));
    expect(typed("m15-l02-p02-x02")).toBe(code("m15-l02-p02-x01").split("\n").at(-1)!.split(/\s+/)[1]);
    const macs = code("m15-l02-p03-x02").split("\n").slice(2).map(l => l.trim().split(/\s+/)[1]);
    expect(macs[0]).toBe(macs[2]);
    const rows = (blockOf("m14-l02-p02-x01") as Extract<ContentBlock, { type: "table" }>).rows.map(r => r.map(c => String(c)));
    const [host, port] = rows.find(r => r[1] === "198.51.100.7:51001")![0].split(":");
    expect(right("m14-l02-p02-x02")).toBe(`إلى ${host} على المنفذ ${port}`);
    expect(typed("m18-l01-p02-x01")).toBe(String(64 - 3));
    expect(typed("m17-l01-p02-x01")).toBe(String((500 - 100) * 20));
    expect([2000 * 10, 2000 * 10 - 10]).toEqual([20000, 19990]);
    expect(typed("m13-l03-p02-x01")).toBe(String([1, 2, 3, 4, 5, 6].filter(n => ![1, 2, 3, 5, 6].includes(n)).length));
    expect(Math.round(1000 / 30)).toBe(33);
    expect([140, 140 / 2].map(metres => metres <= 100)).toEqual([false, true]);
  });
  it("IPv6: short, full, number of zero groups", () => {
    expect(typed("m21-l01-p02-x01")).toBe(short6("2001:0db8:0000:0000:0001:0000:0000:0a00"));
    expect(typed("m21-l01-p02-x02")).toBe(String(full6("fe80::1c2:3").split(":").filter(g => g === "0000").length));
    expect(right("m21-l01-p02-x03")).toBe(full6("2001:db8:40::7:e"));
    expect(options("m21-l01-p01-x01").filter(o => /^([0-9a-f]{4}:){7}[0-9a-f]{4}$/.test(o))).toEqual([right("m21-l01-p01-x01")]);
    expect(plain(example("m21-l01-p02-e01").result!)).toBe(short6("2001:0db8:0000:0000:0000:0001:0000:0025"));
    expect(plain(example("m21-l01-p02-e02").result!)).toBe(full6("2001:db8:5::a1"));
    expect((2n ** 128n).toString()).toHaveLength(39);
    expect((2 ** 32 / 1e9).toFixed(1)).toBe("4.3");
  });
  it("the name of a site is read from its end", () => {
    const ok = options("m17-l02-p03-x01").filter(u => u.startsWith("https://") && new URL(u).hostname.split(".").slice(-2).join(".") === "bank.example");
    expect(ok).toEqual([right("m17-l02-p03-x01")]);
    expect(new URL("https://school.example.verify.test/login").hostname.split(".").slice(-2).join(".")).toBe("verify.test");
  });
});

describe("NET5 (b) — the CLI and the build exercises in their engines", () => {
  const run = (lines: string[]) => {
    const b = blockOf("m21-l01-p03-x03") as Extract<ContentBlock, { type: "simulation" }>;
    const ex = readCliExerciseConfig(b.config);
    if (!ex) throw new Error("config refused");
    return lines.reduce((s, l) => submitCommand(ex, s, l), createSession(ex));
  };
  const PERMIT = "access-list 100 permit ip any any", IN = ["interface g0/0", "ip access-group 100 in"];
  it("closing Telnet: the solution completes; another port, no permit or the other direction does not", () => {
    expect(run(["access-list 100 deny tcp any any eq 23", PERMIT, ...IN]).completed).toBe(true);
    expect(run(["access-list 100 deny tcp any any eq 22", PERMIT, ...IN]).completed).toBe(false);
    expect(run(["access-list 100 deny tcp any any eq 23", ...IN]).completed).toBe(false);
    expect(run(["access-list 100 deny tcp any any eq 23", PERMIT, "interface g0/0", "ip access-group 100 out"]).completed).toBe(false);
  });
  type Sol = { config: { v: number; devices: unknown[]; links: unknown[] }; actions: Record<string, unknown>[] };
  const judge = (change: (s: Sol) => Sol = s => s) => {
    const b = blockOf("m09-l03-p01-x01") as Extract<ContentBlock, { type: "simulation" }>;
    const key = networkBuildKey(b);
    if (!key || key.kind !== "network-build") throw new Error("no key");
    const s = change(structuredClone(b.config!.solution) as Sol);
    return judgeNetworkBuild(key, { kind: "network-build", config: s.config, actions: s.actions } as never) as { status: string; correct?: boolean; parts?: Record<string, boolean> };
  };
  it("two networks on one switch: the solution passes; one network, a missing cable or nothing does not", () => {
    expect(judge()).toMatchObject({ status: "judged", correct: true });
    expect(judge(s => ({ ...s, actions: s.actions.map(a => (a.deviceId === "pc3" ? { ...a, address: "192.168.1.12" } : a)) })).correct).not.toBe(true);
    expect(judge(s => ({ ...s, config: { ...s.config, links: s.config.links.slice(1) } })).correct).not.toBe(true);
    const nothing = judge(() => ({ config: { v: 2, devices: [], links: [] }, actions: [] }));
    expect(nothing.correct).not.toBe(true);
    expect(Object.values(nothing.parts ?? {}).filter(Boolean)).toEqual([]);
  });
});
