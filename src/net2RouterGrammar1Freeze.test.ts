import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { validateNet2Config } from "./net2Model";
import { replayNet2 } from "./net2Plugin";
import { EMPTY_LAB, addDevice, addLink, type LabDeviceKind, type NetLab, type NetLabResult } from "./studentTools/networkLab";
import { replayLab } from "./studentTools/netLabReplay";

// CLI-R2 — the router CLI's FIRST grammar (every `router.command` action stored without a `grammar` field: every exam answer, lab file,
// build exercise and content solution written before CLI-R2) is FROZEN, in the exam replay (networkTopology@2, graded on the server) and
// in the network lab's replay (netLabReplay: the lab layer first, then the exam CLI — judged on the server for «ابنِ الشبكة» in lab
// mode). The corpus (navigation, interfaces, sub-interfaces, DHCP, typos, the lab's routing / ACL / NAT / IPv6 / serial lines and the
// `interface range` lines the old grammar refused) is replayed and its whole result is pinned by a SHA-256 captured on the baseline
// b59a61ff before CLI-R2 changed anything.
type Json = Record<string, unknown>;
const dev = (id: string, kind: string) => ({ id, kind, label: id.toUpperCase(), x: 0.5, y: 0.5 });
const CFG = (() => {
  const r = validateNet2Config({ v: 2, devices: [dev("r1", "router"), dev("pc1", "pc"), dev("pc2", "pc")] as Json[], links: [{ id: "l1", a: { deviceId: "r1", port: "g0/0" }, b: { deviceId: "pc1", port: "eth0" } }, { id: "l2", a: { deviceId: "r1", port: "g0/1" }, b: { deviceId: "pc2", port: "eth0" } }] });
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.config;
})();
const rt = (...c: string[]) => c.map(command => ({ type: "router.command", deviceId: "r1", command }));

const EXAM_CORPUS: readonly (readonly string[])[] = Object.freeze([
  // an `interface range` line while another port is selected: the old grammar refused it and the next lines configured g0/2
  ["enable", "configure terminal", "interface g0/2", "interface range g0/0-1", "ip address 10.0.0.1 255.255.255.0", "no shutdown", "int range gi0/0 - 1, g0/3", "shutdown", "end", "show ip interface brief"],
  // sub-interfaces, DHCP, passwords, typos and misplaced commands
  ["en", "conf t", "interface g0/0", "no shutdown", "interface g0/0.10", "encapsulation dot1Q 10", "ip address 192.168.10.1 255.255.255.0", "interface GigabitEthernet0/0-1", "exit",
    "ip dhcp excluded-address 192.168.10.1 192.168.10.10", "ip dhcp pool LAN", "network 192.168.10.0 255.255.255.0", "default-router 192.168.10.1", "dns-server 8.8.8.8", "exit",
    "intrface g0/1", "ip adress 10.1.1.1 255.255.255.0", "no shutdwn", "hostnme R9", "do sh ip int br", "?", "interface range", "end", "?", "show running-config", "show ip route"]
]);
const LAB_CORPUS: readonly (readonly string[])[] = Object.freeze([
  // the lab's own lines (serial, routing, ACL, NAT, IPv6) mixed with refused ranges and typos
  ["enable", "configure terminal", "interface g0/0", "ip address 192.168.1.1 255.255.255.0", "no shutdown", "interface range g0/0-1", "ip nat inside", "ip access-group 1 in",
    "interface s0/0/0", "ip address 10.0.0.1 255.255.255.252", "clock rate 64000", "no shutdown", "interface range s0/0/0 - 1", "ip nat outside",
    "access-list 1 permit 192.168.1.0 0.0.0.255", "ip nat inside source list 1 interface s0/0/0 overload", "ip route 0.0.0.0 0.0.0.0 s0/0/0",
    "router ospf 1", "network 192.168.1.0 0.0.0.255 area 0", "router ospff 1", "exit", "ipv6 unicast-routing", "interface g0/1", "ipv6 address 2001:db8:1::1/64",
    "int range g0/0 - 1", "ipv6 address 2001:db8:2::1/64", "end", "show running-config", "show ip route", "show access-lists", "show ip nat translations"]
]);

const examDigest = (lines: readonly string[]) => {
  const r = replayNet2(CFG, rt(...lines));
  if (!r.ok) throw new Error(r.code);
  return createHash("sha256").update(JSON.stringify({ state: r.state, transcripts: r.transcripts, prompts: r.prompts, modes: r.modes })).digest("hex");
};
const ok = (r: NetLabResult): NetLab => { if (!r.ok) throw new Error(r.message); return r.lab; };
const LAB = (() => {
  let lab = (["router", "router", "pc"] as LabDeviceKind[]).reduce((l, k) => ok(addDevice(l, k)), EMPTY_LAB);
  lab = ok(addLink(lab, { deviceId: "r1", port: "g0/0" }, { deviceId: "pc1", port: "eth0" }));
  lab = ok(addLink(lab, { deviceId: "r1", port: "s0/0/0" }, { deviceId: "r2", port: "s0/0/0" }));
  return lab;
})();
const labDigest = (lines: readonly string[]) => {
  const r = replayLab(LAB.config, rt(...lines)).replay;
  if (!r.ok) throw new Error(r.code);
  return createHash("sha256").update(JSON.stringify({ state: r.state, transcripts: r.transcripts, prompts: r.prompts, modes: r.modes })).digest("hex");
};

describe("CLI-R2 — the router CLI's first grammar (actions without `grammar`) is frozen", () => {
  it("the exam replay (networkTopology@2) is byte-for-byte the baseline's", () => {
    expect(EXAM_CORPUS.map(examDigest)).toEqual(FROZEN_EXAM);
  });
  it("the network lab's replay (lab layer + exam CLI) is byte-for-byte the baseline's", () => {
    expect(LAB_CORPUS.map(labDigest)).toEqual(FROZEN_LAB);
  });
});

const FROZEN_EXAM: readonly string[] = [
  "1e34eecad8fffab60482c3971463c99daf58ea367e33fb1a1dc452d74c4d71d7",
  "73c9ee25e0707d6dc0fe26fd5f3ebc2804e7f440c10d210ff96d964c1ad6bdfa"
];
const FROZEN_LAB: readonly string[] = [
  "e6b85c60482fe0d7826fc484eec344d885bb31f407dd778dcf6d5b2cf6eff32b"
];
