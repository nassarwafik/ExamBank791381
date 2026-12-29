// NET2 / NET5 — the teaching and the practice added to units m01, m02, m07, m08, m10, m11, m12 of book 791381: the blocks are valid, every
// exercise helps the student who is stuck, no added exercise moves a point, and the answers are computed again here.
import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import type { ContentBlock, ContentModule, LearningCourseContent, PracticeBlock, PracticeTableBlock } from "../../types";
import { validateLearningCourseContent } from "../../validation";
import { networkBuildKey, studyActivityOf } from "../../../study/eligibility";
import { judgeNetworkBuild } from "../../../lab/networkBuildJudge";
import { enrich } from "./enrich";
import { NET2_A } from "./net2a";
import { NET5_A } from "./net5a";

const IDS = ["m01", "m02", "m07", "m08", "m10", "m11", "m12"];
const files = import.meta.glob<{ default: ContentModule }>(["../modules/m01.ts", "../modules/m02.ts", "../modules/m07.ts", "../modules/m08.ts", "../modules/m10.ts", "../modules/m11.ts", "../modules/m12.ts"], { eager: true });
const extras = [...NET2_A, ...NET5_A];
const mine = (m: ContentModule) => extras.filter(x => x.page.startsWith(m.id + "-"));
const bare = Object.values(files).map(f => f.default);
// A module may already be served with the extra blocks inside: then they are not put in twice.
const modules = bare.map(m => (JSON.stringify(m).includes(`"${mine(m)[0].blocks[0].id}"`) ? m : enrich(m, mine(m))));
const added = extras.flatMap(x => x.blocks.map(block => ({ page: x.page, block })));
const blockOf = (id: string) => { const b = added.find(x => x.block.id === id); if (!b) throw new Error("no block " + id); return b.block; };
const q = (id: string) => (blockOf(id) as PracticeBlock).question;
const plain = (s: string) => s.replace(/[\u200e\u200f\u2066-\u2069]/g, "");
/** The place of the right option. */
const place = (b: ContentBlock) => (b.type === "practice" && b.question.kind === "multipleChoice" ? b.question.options.findIndex(o => o.correct) : -1);
const right = (id: string) => { const x = q(id); if (x.kind !== "multipleChoice") throw new Error(id); return plain(x.options.find(o => o.correct)!.text); };
const options = (id: string) => { const x = q(id); if (x.kind !== "multipleChoice") throw new Error(id); return x.options.map(o => plain(o.text)); };
const typed = (id: string) => { const x = q(id); if (x.kind !== "shortInput") throw new Error(id); return x.answer; };
/** The rows of a worksheet with the right choices filled in. */
const rows = (id: string) => (blockOf(id) as PracticeTableBlock).rows.map(r => r.map(c => plain(typeof c === "string" ? c : (c as { key: string }).key)));

// ── addresses, computed ────────────────────────────────────────────────────────────────────────────────────────────────────────
const oct = (ip: string) => ip.split(".").map(Number);
const wellFormed = (ip: string) => /^\d+(\.\d+){3}$/.test(ip) && oct(ip).every(n => n <= 255);
const network = (ip: string, len: number) => oct(ip).map((n, i) => (i < len / 8 ? n : 0)).join(".");
const broadcast = (ip: string, len: number) => oct(ip).map((n, i) => (i < len / 8 ? n : 255)).join(".");
const same = (a: string, b: string, len: number) => network(a, len) === network(b, len);
const isHost = (ip: string, len: number) => wellFormed(ip) && ip !== network(ip, len) && ip !== broadcast(ip, len);
const isPrivate = (ip: string) => { const [a, b] = oct(ip); return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168); };
const classOf = (ip: string) => { const a = oct(ip)[0]; return a >= 1 && a <= 126 ? "A" : a >= 128 && a <= 191 ? "B" : a >= 192 && a <= 223 ? "C" : "-"; };
const LEN: Record<string, number> = { A: 8, B: 16, C: 24 };
/** The rule of the book for an address of a computer. */
const usable = (ip: string) => wellFormed(ip) && classOf(ip) !== "-" && ![0, 255].includes(oct(ip)[3]) && !ip.startsWith("169.254.");
const bin = (n: number, w = 8) => n.toString(2).padStart(w, "0");

describe("NET2 / NET5 (a) — the blocks", () => {
  it("the units with both files are valid content", () => {
    expect(modules).toHaveLength(IDS.length);
    const course = { schemaVersion: 1, courseId: "791381", title: "t", direction: "rtl", modules } as unknown as LearningCourseContent;
    expect(validateLearningCourseContent(course)).toEqual([]);
  });
  it("ids are unique, new, and carry their page", () => {
    const all = modules.flatMap(m => m.lessons.flatMap(l => l.pages.flatMap(p => p.blocks.map(b => b.id))));
    expect(all.filter((x, i) => all.indexOf(x) !== i)).toEqual([]);
    for (const { page, block } of added) {
      expect("791381-" + block.id.replace(/-[ex]\d\d$/, "")).toBe(page);
      expect((block as { origin?: string }).origin).toBe("teacher-enrichment");
    }
  });
  it("no added exercise is worth a point, and each one helps", () => {
    for (const { block: b } of added) {
      expect(studyActivityOf(b), b.id).toBeNull();
      const f = b.type === "practice" ? b.question.feedback : b.type === "practice-table" ? b.feedback : b.type === "simulation" ? (b.config!.feedback as { hints: string[]; explanation: string }) : null;
      if (!f) continue;
      expect((b as { studyEligible?: boolean }).studyEligible, b.id).toBe(false);
      expect(f.hints, b.id).toHaveLength(2);
      expect(f.explanation!.length, b.id).toBeGreaterThan(40);
      if (b.type !== "practice-table") { const g = f as { correctFeedback?: string; incorrectFeedback?: string }; expect(!!g.correctFeedback && !!g.incorrectFeedback, b.id).toBe(true); }
      const label = b.type === "practice" ? b.question.prompt : b.type === "practice-table" ? b.caption! : (b as { title: string }).title;
      expect(label, b.id).toMatch(/^(أساسي|متوسط|متقدم|بمستوى البجروت) — /);
    }
  });
  it("a unit has every level, and the right option moves", () => {
    for (const id of IDS) {
      const text = JSON.stringify(NET5_A.filter(x => x.page.startsWith("791381-" + id)));
      for (const level of ["أساسي — ", "متوسط — ", "متقدم — ", "بمستوى البجروت — "]) expect(text.includes(level), id + " " + level).toBe(true);
    }
    const spread = [0, 1, 2, 3].map(i => added.filter(x => place(x.block) === i).length);
    expect(Math.max(...spread) - Math.min(...spread), String(spread)).toBeLessThanOrEqual(4);
  });
  it("tables and code fit a phone, and no arrow stands in the text", () => {
    for (const { block: b } of added) {
      if (b.type === "table" || b.type === "practice-table") expect(b.headers!.length, b.id).toBeLessThanOrEqual(4);
      if (b.type === "code") for (const line of b.code.split("\n")) expect(line.length, b.id + ": " + line).toBeLessThanOrEqual(44);
      expect(JSON.stringify(b), b.id).not.toMatch(/[←→⇐⇒➔➜`]|ملتوي|كل ما سبق/);
    }
  });
  it("what NET1 corrected does not come back", () => {
    const records = JSON.parse(readFileSync(fileURLToPath(new URL("../net1.corrections.json", import.meta.url)), "utf8")) as { page: string; gone?: string }[];
    const joined = (v: unknown): string => typeof v === "string" ? plain(v) + "\n" : Array.isArray(v) ? (v.length && v.every(s => typeof s?.text === "string" && !s.id && !s.note) ? plain(v.map(s => s.text).join("")) + "\n" : v.map(joined).join("")) : v && typeof v === "object" ? Object.values(v).map(joined).join("") : "";
    for (const r of records) if (r.gone) for (const x of added) if (x.page === r.page) expect(joined(x.block).includes(plain(r.gone)), x.block.id + " " + r.gone).toBe(false);
  });
});

describe("NET5 (a) — the answers, computed again", () => {
  it("numbers", () => {
    const dec: [string, number][] = [["m02-l01-p04-x01", 0b10000], ["m02-l01-p04-x02", 2 ** 4 - 1], ["m02-l01-p01-x01", 0b00010011], ["m02-l01-p02-x02", 0x2c], ["m02-l01-p09-x01", 0x3e], ["m02-l01-p09-x03", 0xa0],
      ["m07-l01-p02-x02", 8 - 5], ["m08-l02-p02-x01", 32 - 16], ["m11-l02-p01-x03", 2 * 4], ["m12-l03-p01-x01", 3 * 1024], ["m12-l03-p01-x02", 4096 / 1024], ["m12-l03-p01-x03", (25 * 8) / 100], ["m12-l01-p03-x01", 4 - 1]];
    for (const [id, n] of dec) expect(typed(id), id).toBe(String(n));
    expect(typed("m02-l01-p05-x01")).toBe(bin(25));
    expect(typed("m02-l01-p05-x03")).toBe(bin(168));
    expect(typed("m02-l01-p06-x01")).toBe(0b1101.toString(16).toUpperCase());
    expect(right("m02-l01-p06-x02")).toBe(0b1011.toString(16).toUpperCase());
    expect(typed("m02-l01-p03-x01")).toBe(bin(0x7f));
    expect(right("m02-l01-p03-x02").replace(/ /g, "")).toBe(bin(0xc05, 12));
    expect(typed("m02-l01-p07-x01")).toBe(0b11000011.toString(16).toUpperCase());
    expect(right("m02-l01-p07-x02")).toBe(0b1011110.toString(16).toUpperCase());
    expect(options("m02-l01-p02-x01").filter(x => !/^[0-9A-F]+$/.test(x))).toEqual([right("m02-l01-p02-x01")]);
    // the student's 100: the boxes read from the left as 1, 2, 4 …; the other mistakes give 6 and 217
    const digits = [..."00100110"];
    expect(digits.reduce((s, d, i) => s + Number(d) * 2 ** i, 0)).toBe(100);
    expect([0b00100110, 0b00100110 - 32, 255 - 0b00100110]).toEqual([38, 6, 217]);
    expect([0x1d, 30, 0b11111]).toEqual([29, 30, 31]);
    const s = rows("m02-l01-p08-x01").map(r => r[2]);
    expect(s).toEqual([String(0b00001010), bin(48), bin(0x5b), 0b11110001.toString(16).toUpperCase(), (240).toString(16).toUpperCase(), String(0x9a)]);
    expect(typed("m07-l01-p03-x02")).toBe("00001010.00000000.00000011.00010100".split(".").map(x => parseInt(x, 2)).join("."));
    expect(200 / 8).toBe(25);
  });
  it("addresses: valid, private, class", () => {
    const only = (id: string, ok: (x: string) => boolean) => expect(options(id).filter(ok), id).toEqual([right(id)]);
    only("m07-l01-p03-x01", wellFormed);
    only("m07-l01-p04-x01", usable);
    only("m07-l01-p05-x02", usable);
    only("m07-l02-p02-x01", isPrivate);
    expect(isPrivate("100.10.10.10")).toBe(false);
    only("m08-l01-p01-x01", x => classOf(x) === "B");
    for (const [ip, why] of rows("m07-l01-p05-x01")) {
      const want = ip.split(".").some(n => Number(n) > 255) ? "قسم أكبر من 255" : ip.startsWith("127.") ? "يبدأ بـ 127" : ip.startsWith("169.254.") ? "مجال APIPA" : ip.endsWith(".255") ? "ينتهي بـ 255" : "كل القواعد محقّقة";
      expect(why, ip).toBe(want);
      expect(usable(ip), ip).toBe(want === "كل القواعد محقّقة");
    }
    for (const [ip, v] of rows("m07-l02-p03-x01")) expect(v, ip).toBe(isPrivate(ip) ? "خاص" : "عام");
    for (const [ip, c] of rows("m08-l01-p02-x01")) expect(c, ip).toBe(classOf(ip));
    for (const [ip, c, cidr] of rows("m08-l01-p05-x01")) { expect(c, ip).toBe(classOf(ip)); expect(cidr, ip).toBe("/" + LEN[classOf(ip)]); }
  });
  it("networks: address, broadcast, range, same network", () => {
    expect(typed("m08-l01-p03-x01")).toBe(network("10.45.6.7", 8));
    expect(typed("m08-l02-p01-x01")).toBe(network("192.168.44.9", 16));
    expect(typed("m08-l02-p03-x03")).toBe(broadcast("10.20.0.0", 16).replace(/255$/, "254"));
    expect(typed("m12-l02-p01-x01")).toBe(network("192.168.77.255", 24));
    expect(typed("m12-l02-p01-x03")).toBe(broadcast("172.19.30.4", 16));
    expect([8, 16, 24].filter(n => broadcast("10.20.7.255", n) === "10.20.7.255")).toEqual([24]);
    expect(isHost("172.16.5.255", 16)).toBe(true);
    expect(2 ** 8 - 2 < 300 && 2 ** 16 - 2 === 65534 && 2 ** 24 - 2 === 16777214).toBe(true);
    for (const [ip, role] of rows("m08-l02-p03-x01")) expect(role, ip).toBe(!same(ip, "192.168.60.0", 24) ? "خارج الشبكة" : isHost(ip, 24) ? "عنوان جهاز" : ip === network(ip, 24) ? "عنوان الشبكة" : "عنوان البث");
    expect(options("m08-l03-p01-x01").filter(o => { const [a, b] = o.split(" و "); return same(a, b, 24); })).toEqual([right("m08-l03-p01-x01")]);
    for (const row of (blockOf("m08-l03-p02-x01") as PracticeTableBlock).rows) {
      const pc1 = plain(row[0] as string), len = Number(plain(row[1] as string).slice(1)), cell = row[2] as { options: string[]; key: string };
      expect(cell.options.map(plain).filter(o => o !== pc1 && same(o, pc1, len) && isHost(o, len)), pc1).toEqual([plain(cell.key)]);
    }
    for (const [ip, way] of rows("m08-l03-p03-x02")) expect(way, ip).toBe(same(ip, "172.16.5.5", 16) ? "مباشرةً" : "عبر البوابة");
    const t = rows("m08-l03-p04-x01").map(r => r[1]), pc = "192.168.77.130";
    expect(t.slice(0, 4)).toEqual([classOf(pc), "255.255.255.0", network(pc, 24), broadcast(pc, 24)]);
    expect(same(t[4], pc, 24) && isHost(t[4], 24)).toBe(true);
    expect(options("m08-l03-p04-x02").filter(o => broadcast(o, 24) === "10.8.255.255" && isHost(o, 24))).toEqual([right("m08-l03-p04-x02")]);
    const type = (ip: string) => { const a = oct(ip)[0]; return a >= 224 && a <= 239 ? "Multicast" : ip === broadcast("192.168.1.0", 24) ? "Broadcast" : "Unicast"; };
    for (const [ip, k] of rows("m12-l01-p02-x01")) expect(k, ip).toBe(type(ip));
    const f = rows("m12-l03-p03-x01").map(r => r[1]);
    expect(f.slice(0, 2)).toEqual(["192.168.30.7", broadcast("192.168.30.7", 24)]);
    expect(broadcast("10.1.4.8", 16)).toBe("10.1.255.255");
  });
  it("the worked examples of the teaching", () => {
    const result = (id: string) => plain((blockOf(id) as { result?: string }).result ?? "");
    expect(result("m02-l01-p01-e01")).toContain(String(0b10010110));
    expect(result("m02-l01-p05-e01")).toContain(bin(200));
    expect(result("m02-l01-p02-e02")).toContain(String(0xff));
    expect(result("m02-l01-p03-e01").split("= ")[1].replace(/ /g, "")).toBe(bin(0xb0c4, 16));
    expect(result("m02-l01-p07-e01")).toContain(0b111010110.toString(16).toUpperCase());
    expect(result("m02-l01-p09-e01")).toBe(`100 = ${bin(100)} = ${(100).toString(16)} (Hex)`);
    expect(result("m07-l01-p03-e02")).toBe(oct("192.168.1.5").map(n => bin(n)).join("."));
    expect(usable("126.255.0.254")).toBe(true);
    expect([isPrivate("172.15.1.1"), isPrivate("172.31.9.9")]).toEqual([false, true]);
    expect(result("m08-l01-p03-e02")).toBe(network("172.16.25.7", 16));
    expect(result("m08-l02-p01-e02")).toBe(network("10.77.3.4", 16) + "/16");
    expect([same("10.1.2.3", "10.1.9.9", 16), same("10.1.2.3", "10.1.9.9", 24)]).toEqual([true, false]);
    expect(result("m08-l03-p04-e01")).toBe(["B", "/16", network("172.25.8.40", 16), broadcast("172.25.8.40", 16), "172.25.0.1"].join(" | "));
    expect(result("m12-l02-p01-e03")).toBe(network("172.20.255.255", 16));
    expect(result("m12-l03-p03-e01")).toContain(broadcast("10.4.0.9", 16));
  });
});

describe("NET5 (a) — «ابنِ الشبكة» in the engine", () => {
  type Sol = { config: { v: number; devices: { id: string }[]; links: { id: string; a: { deviceId: string; port: string }; b: { deviceId: string; port: string } }[] }; actions: Record<string, unknown>[] };
  const judge = (id: string, change: (s: Sol) => Sol = s => s) => {
    const b = blockOf(id) as Extract<ContentBlock, { type: "simulation" }>;
    const key = networkBuildKey(b);
    if (!key || key.kind !== "network-build") throw new Error(id);
    const s = change(structuredClone(b.config!.solution) as Sol);
    const r = judgeNetworkBuild(key, { kind: "network-build", config: s.config, actions: s.actions } as never) as { status: string; correct?: boolean; parts?: { id: string; correct: boolean }[] };
    return r;
  };
  const address = (deviceId: string, value: string) => (s: Sol) => ({ ...s, actions: s.actions.map(a => (a.deviceId === deviceId ? { ...a, address: value } : a)) });

  it("the same network: any right address of PC2 passes, a wrong one does not", () => {
    const id = "m08-l03-p01-x04";
    expect(judge(id)).toMatchObject({ status: "judged", correct: true });
    expect(judge(id, address("pc2", "172.18.10.11"))).toMatchObject({ correct: true });
    for (const wrong of ["172.19.50.5", "172.81.10.10", "172.18.10.10"]) expect(judge(id, address("pc2", wrong)).correct, wrong).not.toBe(true);
    const mask = judge(id, s => ({ ...s, actions: s.actions.map(a => (a.deviceId === "pc2" ? { ...a, mask: "255.255.255.0" } : a)) }));
    expect(mask.correct).not.toBe(true);
  });
  it("the tree: the solution passes; a star, a missing cable or a wrong address does not", () => {
    const id = "m10-l02-p01-x04";
    expect(judge(id)).toMatchObject({ status: "judged", correct: true });
    const star = judge(id, s => ({ ...s, config: { ...s.config, links: s.config.links.map(l => (l.b.deviceId === "pc2" ? { ...l, a: { deviceId: "sw1", port: "f0/1" } } : l)) } }));
    expect(star.correct).not.toBe(true);
    expect(judge(id, s => ({ ...s, config: { ...s.config, links: s.config.links.slice(1) } })).correct).not.toBe(true);
    expect(judge(id, address("pc2", "192.168.6.2")).correct).not.toBe(true);
  });
});
