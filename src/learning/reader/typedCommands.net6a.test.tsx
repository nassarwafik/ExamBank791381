// @vitest-environment happy-dom
// NET6 (docs/enterprise-net6a-copy-commands.md) — the commands of a listing are copied without the prompt and without the output.
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import CodeBlockView from "./CodeBlockView";
import { typedCommands } from "./typedCommands";
import type { CodeBlock } from "../content/types";
const DATA = process.cwd() + "/api/src/data/learning-content/";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const cli = (code: string, language: CodeBlock["language"] = "cli"): CodeBlock => ({ id: "c", type: "code", origin: "book", language, dir: "ltr", code });

describe("«نسخ الأوامر»", () => {
  it("keeps the command after the prompt of every mode and device", () => {
    expect(typedCommands("Switch> enable\nSwitch# configure terminal\nSw1-HFA(config)# vlan 10\nR0 (dhcp-config)#default-router 10.0.0.1\nRouter(config-subif)#ip address 192.168.10.254 255.255.255.0"))
      .toBe("enable\nconfigure terminal\nvlan 10\ndefault-router 10.0.0.1\nip address 192.168.10.254 255.255.255.0");
    expect(typedCommands("① Switch(config)# vlan 10\n② Switch(config-vlan)# name MNG")).toBe("vlan 10\nname MNG");
    expect(typedCommands("C:\\> ipconfig/release\nC:\\> ipconfig/renew")).toBe("ipconfig/release\nipconfig/renew");
    expect(typedCommands("> ping google.com")).toBe("ping google.com");
  });
  it("leaves the device's output out", () => {
    expect(typedCommands("R1# show ip interface brief\nInterface IP-Address  Status\nGi0/0     192.168.1.1 up\nR1# configure terminal")).toBe("show ip interface brief\nconfigure terminal");
  });
  it("is empty for an output, one command shown for its output, a listing without prompts and a blank to fill in", () => {
    for (const code of ["C    192.168.1.0/24 is directly connected, G0/0", "C:\\> ipconfig\nIPv4 Address. . . : 192.168.1.10", "interface f0/1\n switchport mode access", "R0(config)#ip dhcp pool L\nR0(dhcp-config)#network ______ ______",
      "Switch(config)# vlan 10 / name SALES\nSwitch# show vlan brief", "1.\nR0(config)# router ospf 1\nR0(config-router)# network 172.16.0.0 0.0.255.255 area 0\n2.\nR0(config)# router ospf 1"]) expect(typedCommands(code), code).toBe("");
  });
  it("reads the other prompt forms of the books: a tick, a bare mode, a space before the prompt", () => {
    expect(typedCommands("✓ Switch# show vlan brief")).toBe("show vlan brief");
    expect(typedCommands("① (config)# line console 0\n② (config-line)# password cisco")).toBe("line console 0\npassword cisco");
    expect(typedCommands("R(config) # access-list 1 permit any\nR(config) # exit")).toBe("access-list 1 permit any\nexit");
  });
  it("every listing of the three books: a copied line is a command, never a prompt, a mark, a shorthand or a blank", () => {
    let shown = 0, listings = 0;
    for (const course of ["791381", "791381b", "791381s"]) for (const file of readdirSync(DATA + course)) for (const lesson of JSON.parse(readFileSync(DATA + course + "/" + file, "utf8")).lessons) for (const page of lesson.pages) for (const b of page.blocks) {
      if (b.type !== "code" || b.language !== "cli") continue;
      const own = !/-e\d\d$/.test(b.id);   // the share is the books' own listings; the listings NET2 added are mostly outputs to read
      if (own) listings++;
      const text = typedCommands(b.code);
      if (!text) continue;
      if (own) shown++;
      for (const line of text.split("\n")) {
        expect(line, b.id).toMatch(/^[a-z]/i);
        expect(line, b.id).not.toMatch(/ \/ |_{3}|[①-⑳✓]|^\S*(?:\([\w-]+\))?[#>]/);
        expect(b.code, b.id).toContain(line);
      }
    }
    expect(listings).toBeGreaterThan(100);
    expect(shown).toBeGreaterThan(listings / 2);
  });
  it("copies them and says so; a refusal is said too", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(<CodeBlockView block={cli("Switch(config)# vlan 10")} />);
    fireEvent.click(screen.getByRole("button", { name: "نسخ الأوامر" }));
    await waitFor(() => expect(document.querySelector(".learning-reader-cli-status[aria-live=polite]")!.textContent).toContain("تم نسخ الأوامر"));
    expect(writeText).toHaveBeenCalledWith("vlan 10");
    writeText.mockRejectedValue(new Error("no"));
    fireEvent.click(screen.getByRole("button", { name: "نسخ الأوامر" }));
    await waitFor(() => expect(document.querySelector(".learning-reader-cli-status[aria-live=polite]")!.textContent).toContain("تعذّر النسخ"));
  });
  it("is offered for commands only", () => {
    render(<><CodeBlockView block={cli("Switch# a", "text")} /><CodeBlockView block={cli("Request timed out.")} /></>);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
