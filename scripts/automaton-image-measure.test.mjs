// AUTO-I1 (docs/enterprise-automata-image-i1.md §8) — the measurement of «آلة من صورة»: its pure part (what the expected machine of a
// picture is, how a reading is compared with it), and that the paid command is never part of a test, a build or a CI job.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { compareMachines, expectedOf, splitCarried, summarize } from "./automaton-image-measure-lib.mjs";

const crc = bytes => zlib.crc32(bytes) >>> 0;
const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type, "latin1"), data]); const out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), 8 + data.length); return out; };
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const IHDR = chunk("IHDR", Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0])), IDAT = chunk("IDAT", Buffer.from([0x78, 0x9c, 0x62, 0, 0, 0, 2, 0, 1])), IEND = chunk("IEND", Buffer.alloc(0));
const M = { kind: "DFA", states: ["q0", "q1"], alphabet: ["a", "b"], start: "q0", accept: ["q1"], transitions: [["q0", "a", "q1"], ["q0", "b", "q0"], ["q1", "a", "q1"], ["q1", "b", "q0"]] };
const fileText = JSON.stringify({ format: "exambank-automaton", version: 1, automaton: M });
const carried = chunk("iTXt", Buffer.concat([Buffer.from("exambank-automaton\0\0\0\0\0", "latin1"), Buffer.from(fileText, "utf8")]));

describe("the expected machine of a picture", () => {
  it("a picture the lab saved: its machine is taken out, and the copy that is read no longer carries it", () => {
    const plain = Buffer.concat([SIGNATURE, IHDR, IDAT, IEND]);
    const split = splitCarried(Buffer.concat([SIGNATURE, IHDR, IDAT, carried, IEND]));
    expect(split.text).toBe(fileText);
    expect(split.picture.equals(plain)).toBe(true);
    expect(split.picture.includes(Buffer.from("exambank-automaton"))).toBe(false);
    expect(expectedOf(split.text)).toEqual(M);
  });
  it("a picture that carries nothing: itself, no machine; another text chunk is not the lab's", () => {
    const other = chunk("iTXt", Buffer.concat([Buffer.from("Comment\0\0\0\0\0", "latin1"), Buffer.from("x")]));
    const png = Buffer.concat([SIGNATURE, IHDR, other, IDAT, IEND]);
    expect(splitCarried(png)).toEqual({ text: "", picture: png });
  });
  it("not a sound PNG: null (a JPEG, a cut file, bytes after the end)", () => {
    const png = Buffer.concat([SIGNATURE, IHDR, IDAT, IEND]);
    for (const bad of [Buffer.from([0xff, 0xd8, 0xff, 0xe0]), png.subarray(0, png.length - 5), Buffer.concat([png, Buffer.from("x")]), Buffer.alloc(0), Buffer.concat([SIGNATURE, IHDR, IDAT])]) expect(splitCarried(bad)).toBeNull();
  });
  it("only a finite automaton's lab file is an expected machine", () => {
    expect(expectedOf("")).toBeNull();
    expect(expectedOf("{")).toBeNull();
    expect(expectedOf(JSON.stringify({ format: "other", automaton: M }))).toBeNull();
    expect(expectedOf(JSON.stringify({ format: "exambank-automaton", automaton: { ...M, kind: "PDA" } }))).toBeNull();
    expect(expectedOf(JSON.stringify(M))).toBeNull();
  });
});

describe("a reading compared with the machine drawn", () => {
  it("the same machine (its lists in another order, λ for ε): exact", () => {
    const eps = { ...M, kind: "NFA", transitions: [...M.transitions, ["q0", "ε", "q1"]] };
    const got = { ...eps, states: ["q1", "q0"], transitions: [["q0", "λ", "q1"], ...M.transitions.slice().reverse()] };
    expect(compareMachines(eps, got)).toMatchObject({ read: true, exact: true, start: true, kind: true, states: { right: 2, missed: 0, extra: 0 }, arrows: { expected: 5, right: 5, missed: 0, extra: 0 } });
  });
  it("a missed arrow, an arrow that is not drawn, a wrong start, a missed accepting state: counted, never exact", () => {
    const got = { ...M, start: "q1", accept: [], transitions: [["q0", "a", "q1"], ["q0", "b", "q0"], ["q1", "a", "q0"]] };
    expect(compareMachines(M, got)).toMatchObject({ exact: false, start: false, accepting: { right: 0, missed: 1 }, arrows: { expected: 4, read: 3, right: 2, missed: 2, extra: 1 } });
    expect(compareMachines(M, { ...M, states: ["q0", "q1", "q2"] })).toMatchObject({ exact: false, states: { right: 2, extra: 1 } });
  });
  it("nothing read: every state and arrow missed", () => {
    expect(compareMachines(M, null)).toMatchObject({ read: false, exact: false, start: false, states: { expected: 2, right: 0, missed: 2 }, arrows: { expected: 4, right: 0, missed: 4 } });
  });
  it("the total: pictures read exactly, and the shares over every state and arrow drawn and read", () => {
    const rows = [compareMachines(M, M), compareMachines(M, { ...M, transitions: M.transitions.slice(0, 2) }), compareMachines(M, null)];
    expect(summarize(rows)).toEqual({ pictures: 3, read: 2, exact: 1, startRight: 2, statesFound: 66.7, statesSound: 100, arrowsFound: 50, arrowsSound: 100 });
    expect(summarize([])).toMatchObject({ pictures: 0, statesFound: null, arrowsSound: null });
  });
});

describe("the paid command stays out of every automatic run", () => {
  const read = p => fs.readFileSync(p, "utf8");
  it("it refuses without --paid and without the owner's key, and holds no key itself", () => {
    const cli = read("scripts/measure-automaton-image.mjs");
    expect(cli).toMatch(/!args\.includes\("--paid"\)/);
    expect(cli).toMatch(/if \(!process\.env\.OPENAI_API_KEY\) \{[^}]*process\.exit\(2\)/);
    expect(cli).not.toMatch(/sk-[A-Za-z0-9]/);
    expect(cli).not.toMatch(/OPENAI_API_KEY\s*=/);
  });
  it("no package script and no workflow names it", () => {
    for (const p of ["package.json", "api/package.json", "runner/package.json"]) expect(read(p)).not.toContain("measure-automaton-image");
    for (const f of fs.readdirSync(".github/workflows")) expect(read(path.join(".github/workflows", f)), f).not.toContain("measure-automaton-image");
  });
  it("it reads with the route's own code: the same instructions, schema, rebuilding", () => {
    const cli = read("scripts/measure-automaton-image.mjs");
    for (const used of ["reading.READING_INSTRUCTIONS", "reading.READING_PROMPT", "reading.READING_SCHEMA", "reading.READING_SCHEMA_NAME", "reading.machineFromReading(result)", "reading.imageTypeOf(picture)", "reading.IMAGE_MAX_BYTES"]) expect(cli).toContain(used);
  });
});
