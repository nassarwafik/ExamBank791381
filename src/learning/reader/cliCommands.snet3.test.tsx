// @vitest-environment happy-dom
// SNET3 — «نسخ الأوامر» copies commands a CLI accepts, for every listing of the Cisco reference (m40); a listing of the book has no button.
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import CodeBlockView from "./CodeBlockView";
import { readFileSync } from "node:fs";
import { commandsOnly, isCommandListing } from "./cliCommands";
import m40 from "../content/791381s/modules/m40";
import type { CodeBlock } from "../content/types";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const block = (code: string, origin: CodeBlock["origin"] = "teacher-enrichment"): CodeBlock => ({ id: "c1", type: "code", origin, language: "cli", code });
const pages = m40.lessons.flatMap(l => l.pages);

describe("commandsOnly", () => {
  it("drops prompts, printed line numbers, comments and empty lines, and keeps the command as written", () => {
    expect(commandsOnly("R1> enable\n① (config)# interface g0/0\nR1(config-if-range)# ip address 10.0.0.1 255.0.0.0\n! note\n\nC:\\> ipconfig /renew\n\u2066SW1(dhcp-config)# network 10.0.0.0\u2069"))
      .toBe("enable\ninterface g0/0\nip address 10.0.0.1 255.0.0.0\nipconfig /renew\nnetwork 10.0.0.0");
  });
  it("keeps «#» and «>» that belong to the command", () => {
    expect(commandsOnly("R1(config)# banner motd #Authorized only#")).toBe("banner motd #Authorized only#");
    expect(commandsOnly("ping 8.8.8.8")).toBe("ping 8.8.8.8");
  });
  it("every listing of the reference: each line has its prompt, and nothing but commands is copied", () => {
    const listings = pages.flatMap(p => p.blocks.filter((b): b is CodeBlock => b.type === "code" && b.language === "cli").map(b => ({ id: b.id, code: b.code })));
    expect(listings.length).toBeGreaterThan(30);
    for (const { id, code } of listings) {
      const out = commandsOnly(code).split("\n");
      expect(out.length, id).toBe(code.split("\n").length);
      code.split("\n").forEach((line, i) => { expect(line.endsWith(" " + out[i]), id + ": " + line).toBe(true); expect(out[i], id).toMatch(/^[a-z]/); });
    }
  });
});

describe("«نسخ الأوامر»", () => {
  it("copies the commands alone and says so", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<CodeBlockView block={block("R1# configure terminal\nR1(config)# hostname R2")} />);
    fireEvent.click(screen.getByRole("button", { name: "نسخ الأوامر" }));
    expect(await screen.findByText("نُسخت الأوامر.")).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith("configure terminal\nhostname R2");
  });
  it("a refused clipboard is said, never silent", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: async () => { throw new Error("denied"); } } });
    render(<CodeBlockView block={block("R1# show ip route")} />);
    fireEvent.click(screen.getByRole("button", { name: "نسخ الأوامر" }));
    expect(await screen.findByText(/تعذّر النسخ/)).toBeTruthy();
  });
  it("the output of a command, or a listing with a word left out, is not offered as commands", () => {
    expect(isCommandListing("R1# show ip route\nC 10.0.0.0/8 is directly connected")).toBe(false);
    expect(isCommandListing("Switch(config)# ____ f0/1")).toBe(false);
    expect(isCommandListing("① R1# configure terminal\n! the name\n\n\u2066R1(config)# hostname R2\u2069")).toBe(true);
    expect(pages.every(p => p.blocks.every(b => b.type !== "code" || (b.language === "cli") === isCommandListing(b.code)))).toBe(true);
  });
  it("a listing of the book has no button", () => {
    render(<CodeBlockView block={block("R1# show ip route", "book")} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("the phone wrap", () => {
  it("is for the CLI listings of a revision page alone: a C# listing keeps its line numbers level", () => {
    const css = readFileSync("src/learning/reader/reader.css", "utf8");
    const rules = css.split("\n").filter(l => l.includes("max-width:600px") && l.includes("pre-wrap"));
    expect(rules).toHaveLength(1);
    expect(rules[0]).toContain(".is-revision .is-enrichment.kind-code code.lang-cli{");
  });
});

describe("the reference covers the fifteen groups and the two added ones (SNET6)", () => {
  it("each group page has a when, a listing, a check listing, a mistake and a question", () => {
    const groups = pages.slice(1);
    expect(groups).toHaveLength(17);
    for (const p of groups) {
      const s = JSON.stringify(p.blocks);
      for (const part of ["متى؟", "انتبه:"]) expect(s, p.id).toContain(part);
      expect(s, p.id).toMatch(/show /);
      expect(p.blocks.at(-1)!.type, p.id).toBe("practice");
    }
  });
});
