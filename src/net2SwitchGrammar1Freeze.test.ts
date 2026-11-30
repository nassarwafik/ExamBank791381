import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { validateNet2Config } from "./net2Model";
import { replayNet2 } from "./net2Plugin";

// CLI-R1 — the switch CLI's FIRST grammar (every `switch.command` action stored without a `grammar` field: every answer, lab file,
// build exercise and content solution written before CLI-R1) is FROZEN. The server re-plays stored actions to grade and to show the
// teacher's review, so a line that did nothing then must do nothing now: this corpus (navigation, VLANs, access / trunk ports, typos,
// and the `interface range` lines the old grammar refused) is replayed and its whole result — every state, transcript entry, prompt and
// mode — is pinned by a SHA-256 captured on the baseline 0a0235e7 before CLI-R1 changed anything.
type Json = Record<string, unknown>;
const dev = (id: string, kind: string) => ({ id, kind, label: id.toUpperCase(), x: 0.5, y: 0.5 });
const link = (id: string, a: string, ap: string, b: string, bp: string) => ({ id, a: { deviceId: a, port: ap }, b: { deviceId: b, port: bp } });
const CFG = (() => {
  const r = validateNet2Config({ v: 2, devices: [dev("sw1", "switch"), dev("pc1", "pc"), dev("pc2", "pc")] as Json[], links: [link("l1", "sw1", "f0/1", "pc1", "eth0"), link("l2", "sw1", "f0/2", "pc2", "eth0")] });
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.config;
})();
const sw = (...c: string[]) => c.map(command => ({ type: "switch.command", deviceId: "sw1", command }));

export const GRAMMAR1_CORPUS: readonly (readonly string[])[] = Object.freeze([
  // the learner's own session from the report that started CLI-R1
  ["enable", "configure terminal", "vlan 10", "name sec", "do wr", "interface range fastethernet f0/1-2", "interface range fastethernet0/1-2", "interface FastEthernet0/1-2",
    "switchport mode access", "switchport access vlan 10", "end", "show vlan brief"],
  // an `interface range` line while ANOTHER port is selected: the old grammar refused it and the next lines configured f0/5
  ["en", "conf t", "interface f0/5", "int range f0/1-2", "switchport mode access", "switchport access vlan 20", "int range f0/1 - 2, f0/4", "shutdown", "end", "show running-config"],
  // typos, abbreviations the parser never accepted, and misplaced commands
  ["enable", "configure terminal", "swithcport mode access", "interface f0/3", "switchport mode acess", "sw mo ac", "switchport access vlan 30", "hostnme X", "vlna 40", "exit",
    "interface fastethernet f0/4", "interface f0/1-3", "interface range", "interface range vlan 1 - 2", "do sh vlan", "?", "end", "?", "sh run"],
  // trunks, VTP, port security, lines
  ["enable", "configure terminal", "interface g0/1", "switchport mode trunk", "switchport trunk allowed vlan 10,20", "switchport trunk allowed vlan add 30", "exit", "vtp mode client",
    "vlan 50", "vtp mode server", "interface f0/6", "switchport mode access", "switchport port-security", "switchport port-security maximum 2", "switchport port-security violation restrict",
    "line console 0", "password cisco", "login", "end", "show port-security", "show interfaces trunk"]
]);

const digestOf = (lines: readonly string[]) => {
  const r = replayNet2(CFG, sw(...lines));
  if (!r.ok) throw new Error(r.code);
  return createHash("sha256").update(JSON.stringify({ state: r.state, transcripts: r.transcripts, prompts: r.prompts, modes: r.modes })).digest("hex");
};

describe("CLI-R1 — the switch CLI's first grammar (actions without `grammar`) is frozen", () => {
  it("every corpus session replays byte-for-byte as on the baseline", () => {
    expect(GRAMMAR1_CORPUS.map(digestOf)).toEqual(FROZEN);
  });
});

const FROZEN: readonly string[] = [
  "57bad83950696e775b838ca685399c7c8981fddbebe3143d069f079a925c896c",
  "bf698d9de0eaef3c7005f5223c3ba33f4cda23b530e580e76be54c46c15fd3b5",
  "33df1ced8fe08277cca8d05ab98b38e8404a12adafd9ffb56044ba9be9681669",
  "8a1e8481307def1b6b41e025d06acc3b7e43691323f256fab24b12fc4b6d2ae2"
];
