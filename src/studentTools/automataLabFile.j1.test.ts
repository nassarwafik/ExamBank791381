// AUTO-J1 (docs/enterprise-automata-lab-a4.md §34) — «مختبر الآلات»: the machine as a file (automataLabFile.ts), the data side:
//   • every machine the lab can hold is saved and opened again as the same machine, with its places and bends (the lab's four
//     examples, and EVERY machine of the course's simulators);
//   • a file is untrusted: what is not a machine of the course, of a kind this lab allows, that the lab can edit without loss, is
//     refused with the reason in Arabic and gives no draft — never repaired;
//   • a PNG picture carries the machine in one iTXt chunk and stays a sound PNG; a picture without it, or a damaged one, says so.
import { describe, it, expect } from "vitest";
import { readAutomatonConfig, type Machine } from "../learning/activities/automaton";
import { AUTOMATON_KINDS, BOTTOM, checkDraft, draftFromMachine, initialDraft, type AutomatonKind, type LabDraft } from "./automataLab";
import { LAB_EXAMPLES } from "./automataLabExamples";
import {
  LAB_FILE_FORMAT, LAB_FILE_MAX_BYTES, LAB_FILE_VERSION, LAB_TEXT_MAX_CHARS, crc32, labFileOf, labTextOfPng, pngWithLabText, readLabBytes, readLabFile,
} from "./automataLabFile";

const MODULES = import.meta.glob("../learning/content/899271/modules/*.ts", { eager: true }) as Record<string, { default: unknown }>;
function courseMachines(): { id: string; config: Record<string, unknown>; machine: Machine }[] {
  const out: { id: string; config: Record<string, unknown>; machine: Machine }[] = [];
  const walk = (node: unknown, id: string) => {
    if (Array.isArray(node)) { node.forEach((n, i) => walk(n, id + "/" + i)); return; }
    if (!node || typeof node !== "object") return;
    const o = node as Record<string, unknown>;
    if (o.simulationType === "automaton-trace" && o.config && typeof o.config === "object") {
      const read = readAutomatonConfig(o.config);
      if (read) out.push({ id, config: o.config as Record<string, unknown>, machine: read.machine });
    }
    for (const [k, v] of Object.entries(o)) if (v && typeof v === "object") walk(v, id + "." + k);
  };
  for (const [file, mod] of Object.entries(MODULES)) walk(mod.default, file);
  return out;
}

const ALL = AUTOMATON_KINDS;
const saved = (d: LabDraft) => { const r = labFileOf(d); if (!r.ok) throw new Error(r.message); return r; };
const opened = (text: string, kinds: readonly AutomatonKind[] = ALL) => { const r = readLabFile(text, kinds); if (!r.ok) throw new Error(r.message); return r.draft; };
const refusal = (text: string, kinds: readonly AutomatonKind[] = ALL) => { const r = readLabFile(text, kinds); return r.ok ? "OPENED" : r.message; };
const raw = (d: LabDraft) => checkDraft(d).raw;
const DFA: LabDraft = { ...LAB_EXAMPLES.DFA.draft, labels: { q1: "فردي" }, layout: { q0: [0, 0], q1: [2.5, 1] }, bends: { "q0 q1": 40, "q1 q0": -60, "q0 q0": 1.57 } };
const fileOf = (over: Record<string, unknown> = {}, automaton: Record<string, unknown> = {}) =>
  JSON.stringify({ format: LAB_FILE_FORMAT, version: LAB_FILE_VERSION, automaton: { kind: "DFA", states: ["q0", "q1"], alphabet: ["a", "b"], start: "q0", accept: ["q1"], transitions: [["q0", "a", "q1"]], ...automaton }, ...over });

describe("AUTO-J1 saving", () => {
  it("the file is the course's own automaton with the drawing's places and bends, as readable text", () => {
    const { file, text } = saved(DFA);
    expect(file).toEqual({
      format: "exambank-automaton", version: 1,
      automaton: { kind: "DFA", states: ["q0", "q1"], alphabet: ["a", "b"], start: "q0", accept: ["q0"], transitions: [["q0", "a", "q1"], ["q0", "b", "q0"], ["q1", "a", "q0"], ["q1", "b", "q1"]], stateLabels: { q1: "فردي" } },
      layout: { q0: [0, 0], q1: [2.5, 1] }, bends: { "q0 q1": 40, "q1 q0": -60, "q0 q0": 1.57 },
    });
    expect(JSON.parse(text)).toEqual(file);
    expect(text.endsWith("}\n") && text.includes("\n  \"automaton\"")).toBe(true);
    expect(readAutomatonConfig({ automaton: file.automaton })?.machine.kind).toBe("DFA");   // any reader of the course's format reads it
  });
  it("a machine with no hand-made place or bend carries neither key", () => {
    expect(Object.keys(saved(LAB_EXAMPLES.NFA.draft).file)).toEqual(["format", "version", "automaton"]);
  });
  it("a draft that is not a machine yet is not saved, and the reason is the lab's own first issue", () => {
    const bad: LabDraft = { ...LAB_EXAMPLES.DFA.draft, cells: { "q0|a": ["q0", "q1"] } };
    const r = labFileOf(bad);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toContain("تُحفظ الآلة حين تصبح جاهزة");
    expect(!r.ok && r.message).toContain(checkDraft(bad).issues[0].text);
  });
  it("a place or a bend of a state that is gone is not written", () => {
    const d: LabDraft = { ...LAB_EXAMPLES.DFA.draft, layout: { q0: [1, 1], gone: [3, 3] }, bends: { "q0 q1": 20, "q0 gone": 20 } };
    expect(saved(d).file).toMatchObject({ layout: { q0: [1, 1] }, bends: { "q0 q1": 20 } });
    expect(JSON.stringify(saved(d).file)).not.toContain("gone");
  });
});

describe("AUTO-J1 a saved machine opens again as the same machine", () => {
  for (const kind of ALL) {
    it("the lab's example of a " + kind, () => {
      const d = LAB_EXAMPLES[kind].draft;
      const back = opened(saved(d).text);
      expect(raw(back)).toEqual(raw(d));
      expect(back.kind).toBe(kind);
      expect(saved(back).text).toBe(saved(d).text);   // and saves as the very same file
    });
  }
  it("with its places, its bends and the words beside its states", () => {
    const back = opened(saved(DFA).text);
    expect(raw(back)).toEqual(raw(DFA));
    expect([back.layout, back.bends, back.labels]).toEqual([DFA.layout, DFA.bends, { q1: "فردي" }]);
  });
  it("a Turing machine keeps whether it has the left-end mark", () => {
    const tm = LAB_EXAMPLES.TM.draft;
    expect(opened(saved(tm).text).leftEnd).toBe(true);
    const without: LabDraft = { ...tm, leftEnd: false };
    expect(opened(saved(without).text).leftEnd).toBe(false);
  });
  it("EVERY machine of the course's simulators: the course's block opens, and saves and opens again as the same machine", () => {
    const machines = courseMachines();
    expect(machines.length).toBeGreaterThanOrEqual(20);
    const seen = new Set<string>();
    for (const m of machines) {
      const fromBlock = opened(JSON.stringify(m.config));
      expect(raw(fromBlock), m.id).toEqual(raw(draftFromMachine(m.machine)));
      const again = opened(saved(fromBlock).text);
      expect(raw(again), m.id).toEqual(raw(fromBlock));
      seen.add(m.machine.kind);
    }
    expect([...seen].sort()).toEqual(["DFA", "NFA", "PDA", "TM"]);
  });
});

describe("AUTO-J1 opening: what is read", () => {
  it("the automaton alone, and the course's block with its own layout", () => {
    const automaton = JSON.parse(fileOf()).automaton;
    expect(raw(opened(JSON.stringify(automaton)))).toEqual(automaton);
    const block = opened(JSON.stringify({ automaton, layout: { q0: [0, 0], q1: [2, 0] }, words: ["a"], word: "a" }));
    expect(block.layout).toEqual({ q0: [0, 0], q1: [2, 0] });
  });
  it("transitions in any order, «λ» for the empty word, the kind «eNFA»: the same machine", () => {
    const a = opened(fileOf({}, { kind: "NFA", transitions: [["q1", "b", "q0"], ["q0", "λ", "q1"], ["q0", "a", "q1"]] }));
    const b = opened(fileOf({}, { kind: "eNFA", transitions: [["q0", "a", "q1"], ["q0", "ε", "q1"], ["q1", "b", "q0"]] }));
    expect(raw(a)).toEqual(raw(b));
    expect(a.cells["q0|ε"]).toEqual(["q1"]);
  });
  it("a leading byte-order mark is not part of the file", () => {
    expect(opened("﻿" + fileOf()).states).toEqual(["q0", "q1"]);
  });
});

describe("AUTO-J1 opening: what is refused (no draft, the reason said)", () => {
  const cases: [string, string, RegExp][] = [
    ["not JSON", "{ kind: DFA", /ليس JSON سليمًا/],
    ["a list", "[1,2]", /ليس آلة يقرؤها المختبر/],
    ["a number", "7", /ليس آلة يقرؤها المختبر/],
    ["another format's file", JSON.stringify({ format: "something-else", version: 1, automaton: {} }), /ليس آلة يقرؤها المختبر/],
    ["a later version", fileOf({ version: 2 }), /إصدار لا يقرؤه هذا المختبر \(الإصدار 2\)/],
    ["a key the lab never writes", fileOf({ script: "x" }), /ليس آلة يقرؤها المختبر/],
    ["an object that is no machine", JSON.stringify({ name: "x" }), /ليس آلة يقرؤها المختبر/],
    ["a start state that does not exist", fileOf({}, { start: "q9" }), /لا تقبلها المادة/],
    ["an arrow to a state that does not exist", fileOf({}, { transitions: [["q0", "a", "q7"]] }), /لا تقبلها المادة/],
    ["a deterministic automaton with two arrows", fileOf({}, { transitions: [["q0", "a", "q1"], ["q0", "a", "q0"]] }), /لا تقبلها المادة/],
    ["more states than the course allows", fileOf({}, { states: Array.from({ length: 25 }, (_, i) => "q" + i) }), /لا تقبلها المادة/],
    ["a state named as every object's own name", fileOf({}, { states: ["q0", "constructor"], accept: [], transitions: [] }), /اسم حالة لا يقبله المختبر/],
    ["a state named __proto__", fileOf({}, { states: ["q0", "__proto__"], accept: [], transitions: [] }), /اسم حالة لا يقبله المختبر/],
    ["a symbol the lab cannot edit", fileOf({}, { alphabet: ["a", "~"], transitions: [] }), /لا يحرّرها المختبر/],
    ["a push-down automaton with another bottom mark", JSON.stringify({ kind: "PDA", states: ["q0"], alphabet: ["a"], start: "q0", accept: [], bottom: "Z", transitions: [{ from: "q0", read: "a", top: "Z", op: "push", write: "A", to: "q0" }] }), /لا يحرّرها المختبر/],
    ["a place outside the grid", fileOf({ layout: { q0: [0, 21] } }), /أماكن الحالات/],
    ["a place of a state that does not exist", fileOf({ layout: { q9: [0, 0] } }), /أماكن الحالات/],
    ["a place that is not two numbers", fileOf({ layout: { q0: [0, "1"] } }), /أماكن الحالات/],
    ["a place list", fileOf({ layout: [[0, 0]] }), /أماكن الحالات/],
    ["a bend beyond the widest", fileOf({ bends: { "q0 q1": 241 } }), /انحناءات الأسهم/],
    ["a bend that is not a number", fileOf({ bends: { "q0 q1": null } }), /انحناءات الأسهم/],
    ["a bend of a state that does not exist", fileOf({ bends: { "q0 q9": 10 } }), /انحناءات الأسهم/],
    ["a bend whose key is not two states", fileOf({ bends: { q0: 10 } }), /انحناءات الأسهم/],
  ];
  for (const [name, text, reason] of cases) it(name, () => expect(refusal(text)).toMatch(reason));

  it("a kind this lab does not allow is named", () => {
    expect(refusal(saved(LAB_EXAMPLES.TM.draft).text, ["DFA", "NFA"])).toMatch(/«آلة تورنغ»، وهذا المختبر لا يفتح هذا النوع/);
    expect(refusal(saved(LAB_EXAMPLES.TM.draft).text, ["TM"])).toBe("OPENED");
  });
  it("a text larger than a machine can be is refused before it is parsed", () => {
    expect(refusal(" ".repeat(LAB_TEXT_MAX_CHARS + 1))).toMatch(/أكبر من أن يكون آلة/);
    expect(refusal(fileOf() + " ".repeat(LAB_TEXT_MAX_CHARS - fileOf().length))).toBe("OPENED");
  });
  it("nothing of a file reaches the tables every object has", () => {
    opened(fileOf({ layout: JSON.parse('{"q0":[1,1]}') }));
    expect(refusal('{"format":"exambank-automaton","version":1,"automaton":{"kind":"DFA","states":["q0"],"alphabet":["a"],"start":"q0","accept":[],"transitions":[]},"layout":{"__proto__":[1,1]}}')).toMatch(/أماكن الحالات/);
    expect(({} as Record<string, unknown>).q0).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, "0")).toBe(false);
  });
  it("the opened draft is a fresh one: only the opened kind's transitions, the lab's defaults for the rest", () => {
    const d = opened(saved(LAB_EXAMPLES.PDA.draft).text);
    expect([d.cells, d.tm, d.pda.length, d.pda[0].top]).toEqual([{}, [], LAB_EXAMPLES.PDA.draft.pda.length, BOTTOM]);
    expect(Object.keys(d).sort()).toEqual(Object.keys(initialDraft("PDA")).sort());
  });
});

// ── A PNG picture ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The smallest sound PNG: signature, IHDR (1×1, grey), one IDAT, IEND — its chunks built with the module's own CRC. */
function tinyPng(): Uint8Array {
  const chunk = (type: string, data: number[]) => {
    const body = new Uint8Array(8 + data.length);
    new DataView(body.buffer).setUint32(0, data.length);
    body.set([...type].map(c => c.charCodeAt(0)), 4);
    body.set(data, 8);
    const out = new Uint8Array(12 + data.length);
    out.set(body, 0);
    new DataView(out.buffer).setUint32(8 + data.length, crc32(body, 4, body.length));
    return out;
  };
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", [0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0]), chunk("IDAT", [0x78, 0x9c, 0x62, 0x00, 0x00, 0x00, 0x02, 0x00, 0x01]), chunk("IEND", [])];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

describe("AUTO-J1 the machine inside a PNG picture", () => {
  it("the CRC is the PNG one (the well-known value of «IEND», and of «123456789»)", () => {
    expect(crc32(new TextEncoder().encode("IEND"))).toBe(0xae426082);
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  it("the picture keeps every byte it had; the text sits in one iTXt chunk before the end, and is read back exactly (Arabic too)", () => {
    const png = tinyPng();
    const text = saved(DFA).text;
    const out = pngWithLabText(png, text)!;
    expect(out.length).toBe(png.length + 12 + LAB_FILE_FORMAT.length + 5 + new TextEncoder().encode(text).length);
    const endAt = png.length - 12;
    expect([...out.subarray(0, endAt)]).toEqual([...png.subarray(0, endAt)]);            // everything before the end chunk
    expect([...out.subarray(out.length - 12)]).toEqual([...png.subarray(endAt)]);         // the end chunk itself
    expect(String.fromCharCode(...out.subarray(endAt + 4, endAt + 8))).toBe("iTXt");
    expect(labTextOfPng(out)).toBe(text);
    expect(text).toContain("فردي");
    expect(labTextOfPng(png)).toBe("");                                                   // a picture without it
  });
  it("a picture saved by the lab opens as the machine, places and bends too", () => {
    const out = pngWithLabText(tinyPng(), saved(DFA).text)!;
    const r = readLabBytes(out, ALL);
    expect(r.ok && [raw(r.draft), r.draft.layout, r.draft.bends]).toEqual([raw(DFA), DFA.layout, DFA.bends]);
  });
  it("a picture without a machine, a damaged one and bytes that are no picture each say what they are", () => {
    const said = (b: Uint8Array) => { const r = readLabBytes(b, ALL); return r.ok ? "OPENED" : r.message; };
    expect(said(tinyPng())).toMatch(/هذه الصورة لا تحمل آلة/);
    const good = pngWithLabText(tinyPng(), saved(DFA).text)!;
    const flipped = good.slice(); flipped[good.length - 12 - 20] ^= 0x01;                 // one bit of the text: the chunk's CRC no longer holds
    expect(said(flipped)).toMatch(/الصورة تالفة/);
    expect(said(good.subarray(0, good.length - 5))).toMatch(/الصورة تالفة/);              // cut short: no end chunk
    const lying = good.slice(); new DataView(lying.buffer).setUint32(8, 0x7fffffff);       // a chunk longer than the file
    expect(said(lying)).toMatch(/الصورة تالفة/);
    expect(pngWithLabText(new Uint8Array([1, 2, 3]), "x")).toBeNull();
    expect(said(new TextEncoder().encode(saved(DFA).text))).toBe("OPENED");               // a JSON file's bytes
    expect(said(new Uint8Array([0xff, 0xfe, 0xfd]))).toMatch(/ليس JSON سليمًا/);
    expect(said(new Uint8Array(LAB_FILE_MAX_BYTES + 1))).toMatch(/أكبر من أن يكون آلة/);
  });
  it("another program's text chunk under the same name (compressed) is not taken for the lab's", () => {
    const out = pngWithLabText(tinyPng(), saved(DFA).text)!;
    const start = tinyPng().length - 12, length = new DataView(out.buffer).getUint32(start);
    const withFlag = (offset: number) => {                                                  // one byte of the chunk's head changed, its CRC made right again
      const other = out.slice();
      other[start + 8 + LAB_FILE_FORMAT.length + offset] = 1;
      new DataView(other.buffer).setUint32(start + 8 + length, crc32(other, start + 4, start + 8 + length));
      return other;
    };
    expect(labTextOfPng(withFlag(1))).toBeNull();                                           // the compression flag
    expect(labTextOfPng(withFlag(3))).toBeNull();                                           // a language tag
    expect(labTextOfPng(withFlag(4))).toBeNull();                                           // a translated keyword
    expect(labTextOfPng(out)).toBe(saved(DFA).text);
  });
  it("a picture larger than the lab reads is refused for its size, though it is sound and carries a machine", () => {
    const base = tinyPng(), end = base.length - 12;
    const pad = new Uint8Array(12 + LAB_FILE_MAX_BYTES);                                    // a private chunk of the limit's size, before the end
    new DataView(pad.buffer).setUint32(0, LAB_FILE_MAX_BYTES);
    pad.set([112, 114, 86, 116], 4);
    const padded = new Uint8Array(base.length + pad.length);
    padded.set(base.subarray(0, end), 0); padded.set(pad, end); padded.set(base.subarray(end), end + pad.length);
    const big = pngWithLabText(padded, saved(DFA).text)!;
    expect(labTextOfPng(big)).toBe(saved(DFA).text);
    const r = readLabBytes(big, ALL);
    expect(!r.ok && r.message).toMatch(/أكبر من أن يكون آلة/);
  });
});
