// @vitest-environment happy-dom
// NET6 (docs/enterprise-net6a-copy-commands.md) — the commands of a listing are copied without the prompt and without the output.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import CodeBlockView from "./CodeBlockView";
import { typedCommands } from "./typedCommands";
import type { CodeBlock } from "../content/types";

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
    for (const code of ["C    192.168.1.0/24 is directly connected, G0/0", "C:\\> ipconfig\nIPv4 Address. . . : 192.168.1.10", "interface f0/1\n switchport mode access", "R0(config)#ip dhcp pool L\nR0(dhcp-config)#network ______ ______"]) expect(typedCommands(code), code).toBe("");
  });
  it("copies them and says so; a refusal is said too", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(<CodeBlockView block={cli("Switch(config)# vlan 10")} />);
    fireEvent.click(screen.getByRole("button", { name: "نسخ الأوامر" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("تم نسخ الأوامر"));
    expect(writeText).toHaveBeenCalledWith("vlan 10");
    writeText.mockRejectedValue(new Error("no"));
    fireEvent.click(screen.getByRole("button", { name: "نسخ الأوامر" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("تعذّر النسخ"));
  });
  it("is offered for commands only", () => {
    render(<><CodeBlockView block={cli("Switch# a", "text")} /><CodeBlockView block={cli("Request timed out.")} /></>);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
