// CF1 (docs/enterprise-content-fixes-cf1.md §4, CA-05; owner decision 2026-12-26 (d)) — every Cisco command line the book 791381
// shows (its `cli` code boxes and the first column of its command tables, in every module) sits under the prompt of the mode in which
// a real device accepts it, as the book 791381s already writes them:
//   - an interface command (switchport, encapsulation, ip address, no shutdown, ip access-group…) under `(config-if)#`,
//     `(config-if-range)#` or `(config-subif)#`, never under the global `(config)#`;
//   - a line command (password, login) under `(config-line)#`; a routing-process `network` under `(config-router)#` (or a DHCP
//     pool's `(dhcp-config)#`);
//   - `show` under the privileged `#`; a bare `enable` under the user `>`; `configure terminal` under `#`.
// The scan reads the text only (no simulator, no exclusion code); a line joined with « / » is judged by its first command, as the
// book prints those lines. The simulator blocks (`cli-terminal`) are separate and untouched.
import { describe, it, expect } from "vitest";
import type { ContentBlock, ContentModule } from "../types";

const MODULES = import.meta.glob("./modules/*.ts", { import: "default", eager: true }) as Record<string, ContentModule>;

const IF_CMD = /^(switchport|encapsulation|ip address|no shutdown|shutdown|ip access-group|description|speed|duplex)\b/;
const LINE_CMD = /^(password|login|transport input|exec-timeout|logging synchronous)\b/;
const ROUTER_CMD = /^(network|passive-interface|router-id|no auto-summary|auto-summary)\b/;
const PROMPT_LINE = /^([A-Za-z0-9_-]+)(>|#|\(([a-z-]+)\)#) (.+)$/;

/** Why a command line sits under a mode that does not accept it, or null. */
function wrongMode(line: string): string | null {
  const m = PROMPT_LINE.exec(line.trim());
  if (!m) return null;
  const mode = m[3] ?? (m[2] === ">" ? "user" : "privileged");
  const head = m[4].split(" / ")[0].trim();
  if (IF_CMD.test(head) && !["config-if", "config-if-range", "config-subif"].includes(mode)) return "interface command under " + mode;
  if (LINE_CMD.test(head) && mode !== "config-line") return "line command under " + mode;
  if (ROUTER_CMD.test(head) && !["config-router", "dhcp-config"].includes(mode)) return "routing command under " + mode;
  if (/^show\b/.test(head) && mode !== "privileged") return "show under " + mode;
  if (head === "enable" && mode !== "user") return "enable under " + mode;
  if (/^configure terminal\b/.test(head) && mode !== "privileged") return "configure terminal under " + mode;
  return null;
}

function cliLines(): { page: string; block: string; line: string }[] {
  const out: { page: string; block: string; line: string }[] = [];
  for (const mod of Object.values(MODULES)) for (const lesson of mod.lessons) for (const page of lesson.pages ?? []) for (const b of page.blocks as ContentBlock[]) {
    if (b.type === "code" && b.language === "cli") for (const line of b.code.split("\n")) out.push({ page: page.id, block: b.id, line });
    if (b.type === "table") for (const row of b.rows) { const c = row[0]; if (typeof c === "string") out.push({ page: page.id, block: b.id, line: c }); }
  }
  return out;
}

describe("CF1 — the Cisco prompts of 791381 match the mode of each command", () => {
  it("the scan knows the rule (a pin on hand-written lines)", () => {
    expect(wrongMode("Switch(config)# switchport mode trunk")).toBe("interface command under config");
    expect(wrongMode("Device(config)# show running-config")).toBe("show under config");
    expect(wrongMode("Device(config)# password cisco123")).toBe("line command under config");
    expect(wrongMode("Device(config)# network 10.0.0.0")).toBe("routing command under config");
    expect(wrongMode("Device(config)# enable")).toBe("enable under config");
    expect(wrongMode("Device(config)# configure terminal")).toBe("configure terminal under config");
    for (const ok of ["Switch(config-if)# switchport mode trunk", "Switch(config-if-range)# switchport access vlan 10", "Router(config-subif)# encapsulation dot1Q 10",
      "Device# show running-config", "Device> enable", "Device# configure terminal", "Device(config)# enable secret cisco123", "Device(config-line)# login",
      "R1(config-router)# network 10.0.0.0 0.0.0.3 area 0", "R(dhcp-config)# network 192.168.10.0 255.255.255.0", "Switch(config)# vtp password 123",
      "Device(config)# interface gi0/0 / no shutdown", "Device(config)# line console 0 / password cisco / login"]) expect(wrongMode(ok), ok).toBeNull();
  });

  it("the book's lines are scanned (code boxes and command tables of every module)", () => {
    const lines = cliLines().filter(l => PROMPT_LINE.test(l.line.trim()));
    expect(lines.length).toBeGreaterThan(150);
    expect(new Set(lines.map(l => l.page)).size).toBeGreaterThan(40);
  });

  it("no line sits under a mode that does not accept its command", () => {
    const bad = cliLines().map(l => ({ ...l, why: wrongMode(l.line) })).filter(l => l.why).map(l => l.block + ": " + l.line + " — " + l.why);
    expect(bad).toEqual([]);
  });

  it("the boxes of the 20 pages the audit listed, and of the 8 whose note explained the shorthand, open with the corrected lines", () => {
    const code = (id: string) => {
      for (const mod of Object.values(MODULES)) for (const l of mod.lessons) for (const p of l.pages ?? []) for (const b of p.blocks as ContentBlock[]) if (b.id === id && b.type === "code") return b.code;
      throw new Error("no code block " + id);
    };
    expect(code("m03-l03-p02-cli")).toBe("Switch(config)# interface range f0/1-10\nSwitch(config-if-range)# switchport mode access\nSwitch(config-if-range)# switchport access vlan 10");
    expect(code("m03-l03-p04-cli")).toBe("Switch(config)# interface vlan 10\nSwitch(config-if)# ip address 192.168.10.254 255.255.255.0\nSwitch(config-if)# no shutdown");
    expect(code("m05-l01-p01-cli")).toBe("Device> enable\nDevice(config)# hostname SW1\nSW1(config)# banner motd #...#\nSW1(config-if)# no shutdown");
    expect(code("m05-l02-p02-cli")).toBe("Device(config)# interface g0/0.10\nDevice(config-subif)# encapsulation dot1Q 10\nDevice(config-subif)# ip address 192.168.10.254 255.255.255.0");
    expect(code("m24-l02-p01-cli")).toBe("Device(config)# line vty 0 4\nDevice(config-line)# password cisco123\nDevice(config-line)# login");
    expect(code("m24-l02-p04-cli")).toBe("Device# show running-config\nDevice# show startup-config");
    expect(code("m25-l01-p01-cli")).toBe("Device> enable\nDevice# configure terminal\nDevice(config)# hostname R1\nR1(config)# interface g0/0");
    expect(code("m27-l03-p03-cli")).toBe("Device(config)# router eigrp 100\nDevice(config-router)# network 192.168.1.0\nDevice(config-router)# network 10.0.0.0");
    expect(code("m28-l04-p04-cli")).toBe("Device(config)# interface gi0/0 / no shutdown\nDevice(config)# interface gi0/0.10\nDevice(config-subif)# encapsulation dot1Q 10\nDevice(config-subif)# ip address 192.168.10.1 255.255.255.0");
  });
});
