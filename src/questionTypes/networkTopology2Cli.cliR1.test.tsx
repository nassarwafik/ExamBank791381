// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { useState } from "react";
import { render, cleanup, fireEvent, screen, act, within } from "@testing-library/react";
import StudentQuestionCard from "../StudentQuestionCard";
import type { BuilderQuestion, StructuredExam } from "../examTypes";
import { newQuestion } from "../examBuilderState";
import type { Answer } from "../answerState";
import { net2TemplateById } from "../networkTopology2/net2Templates";
import * as sanitizer from "../../api/src/lib/student-exam-sanitize.js";
import type { Question } from "../studentQuestionTypes";
import { completeSwitchLine, switchContextHelp } from "../networkTopology2/switchCliAssist";
const sanitizeExamForStudent = (sanitizer as unknown as { sanitizeExamForStudent: (exam: unknown) => { sections: { questions: Question[] }[] } }).sanitizeExamForStudent;

// CLI-R1 — the switch terminal of networkTopology@2 (exam card; the network lab and the book's labs render the same CliPanel): new lines
// are stored with `grammar: 2`, `interface range` shows (config-if-range)#, Tab completes, «?» shows the options, «هل تقصد…؟» offers a
// checked command with «استخدمها». Tab, «?» and «استخدمها» never record an action. The router terminal is unchanged.
const env = (id: string) => ({ schemaVersion: 1, pluginKey: "networkTopology", pluginVersion: 2, config: net2TemplateById(id)!.config() });
const teacherQ = (id: string) => ({ ...newQuestion("smartSim" as never, { examQuestionId: "t1", text: "مختبر شبكات", marks: 10 }), smartSim: env(id), answer: { scoring: "proportional", checks: net2TemplateById(id)!.checks() } } as unknown as BuilderQuestion);
const baseExam = (questions: BuilderQuestion[]): StructuredExam => ({ examId: "EXAM-CLI-R1", title: "امتحان الشبكات", status: "draft", schemaVersion: 2, sections: [{ id: "sec-1", title: "القسم الأول", gradingPolicy: "all", stimuli: {}, questions }] });
const studentQ = (id: string) => sanitizeExamForStudent(baseExam([teacherQ(id)])).sections[0].questions[0];
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
function StudentHarness({ q, disabled, initial }: { q: Question; disabled?: boolean; initial?: Answer }) {
  const [a, setA] = useState<Answer | undefined>(initial);
  return <div dir="rtl"><StudentQuestionCard q={q} index={0} id="t1" answer={a} onChoice={() => {}} onSeq={() => {}} onTable={() => {}} onText={() => {}} onAnswer={setA} disabled={disabled} /><output data-testid="answer">{JSON.stringify(a ?? null)}</output></div>;
}
type Out = { actions: Record<string, unknown>[]; state: { devices: Record<string, { interfaces: Record<string, unknown> }> } } | null;
const answerOut = () => JSON.parse(screen.getByTestId("answer").textContent || "null") as Out;
const ws = () => screen.findByTestId("net2-workspace", {}, { timeout: 4000 });
const open = async (w: HTMLElement, label: RegExp) => { fireEvent.click(within(within(w).getByTestId("net2-device-list")).getByRole("button", { name: label })); await tick(); return within(w).findByTestId("net2-device-panel", {}, { timeout: 4000 }); };
const input = (cli: HTMLElement) => within(cli).getByRole("textbox") as HTMLInputElement;
const runCli = async (cli: HTMLElement, line: string) => { fireEvent.change(input(cli), { target: { value: line } }); fireEvent.click(within(cli).getByRole("button", { name: "تنفيذ" })); await tick(); };
const switchCli = async () => within(await open(await ws(), /^SW1/)).getByTestId("net2-cli");
beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("CLI-R1 — the switch terminal", () => {
  it("a typed line is stored with grammar 2; `interface range` shows (config-if-range)# and configures both ports", async () => {
    render(<StudentHarness q={studentQ("roas")} />);
    const cli = await switchCli();
    for (const line of ["enable", "configure terminal", "vlan 10", "interface range fastethernet0/1-2"]) await runCli(cli, line);
    expect(within(cli).getByTestId("ncli-prompt").textContent).toBe("Switch(config-if-range)#");
    expect(input(cli).getAttribute("aria-label")).toMatch(/Interface range configuration/);
    for (const line of ["switchport mode access", "switchport access vlan 10"]) await runCli(cli, line);
    const out = answerOut()!;
    expect(out.actions.filter(a => a.type === "switch.command").every(a => a.grammar === 2)).toBe(true);
    expect(out.actions[3]).toEqual({ type: "switch.command", deviceId: "sw1", command: "interface range fastethernet0/1-2", grammar: 2 });
    expect(out.state.devices.sw1.interfaces).toMatchObject({ "f0/1": { mode: "access", accessVlan: 10 }, "f0/2": { mode: "access", accessVlan: 10 } });
  });
  it("Tab completes the line and keeps focus; on an empty line Tab moves focus as usual; nothing is recorded", async () => {
    render(<StudentHarness q={studentQ("roas")} />);
    const cli = await switchCli();
    for (const line of ["enable", "configure terminal"]) await runCli(cli, line);
    const before = answerOut()!.actions.length;
    fireEvent.change(input(cli), { target: { value: "int ra" } });
    expect(fireEvent.keyDown(input(cli), { key: "Tab" })).toBe(false);                     // default prevented: focus stays in the input
    expect(input(cli).value).toBe("interface range ");
    fireEvent.change(input(cli), { target: { value: "" } });
    expect(fireEvent.keyDown(input(cli), { key: "Tab" })).toBe(true);                      // empty line: the browser moves focus
    fireEvent.change(input(cli), { target: { value: "hostname CORE" } });
    expect(fireEvent.keyDown(input(cli), { key: "Tab" })).toBe(true);                      // nothing to complete: no keyboard trap either
    expect(input(cli).value).toBe("hostname CORE");
    fireEvent.change(input(cli), { target: { value: "en" } });
    fireEvent.keyDown(input(cli), { key: "Tab" });
    expect(within(cli).getByTestId("ncli-assist-out").textContent).toMatch(/enable[\s\S]*end/);
    fireEvent.change(input(cli), { target: { value: "vl" } });
    fireEvent.click(within(cli).getByRole("button", { name: /إكمال/ }));                  // the phone / mouse button does the same
    expect(input(cli).value).toBe("vlan ");
    await tick();
    expect(answerOut()!.actions.length).toBe(before);
  });
  it("«?» shows what may come next without typing it or recording anything (key, phone keyboard and button)", async () => {
    render(<StudentHarness q={studentQ("roas")} />);
    const cli = await switchCli();
    for (const line of ["enable", "configure terminal", "interface f0/1"]) await runCli(cli, line);
    const before = answerOut()!.actions.length;
    fireEvent.change(input(cli), { target: { value: "switchport " } });
    expect(fireEvent.keyDown(input(cli), { key: "?" })).toBe(false);
    expect(input(cli).value).toBe("switchport ");
    expect(within(cli).getByTestId("ncli-assist-out").textContent).toMatch(/mode[\s\S]*access[\s\S]*trunk[\s\S]*port-security/);
    fireEvent.change(input(cli), { target: { value: "switchport ?" } });                   // a phone keyboard inserts the character
    expect(input(cli).value).toBe("switchport ");
    fireEvent.change(input(cli), { target: { value: "switchport mode " } });
    fireEvent.click(within(cli).getByRole("button", { name: /الخيارات/ }));
    expect(within(cli).getByTestId("ncli-assist-out").textContent).toMatch(/access[\s\S]*trunk/);
    await tick();
    expect(answerOut()!.actions.length).toBe(before);
  });
  it("«هل تقصد…؟» offers the checked command; «استخدمها» only puts it on the input line", async () => {
    render(<StudentHarness q={studentQ("roas")} />);
    const cli = await switchCli();
    for (const line of ["enable", "configure terminal", "vlan 10", "interface FastEthernet0/1-2"]) await runCli(cli, line);
    const sug = within(cli).getByTestId("ncli-suggestion");
    expect(sug.textContent).toMatch(/هل تقصد: interface range f0\/1-2؟/);
    const before = answerOut()!.actions.length;
    fireEvent.click(within(sug).getByRole("button", { name: "استخدمها" }));
    expect(input(cli).value).toBe("interface range f0/1-2");
    await tick();
    expect(answerOut()!.actions.length).toBe(before);
    await runCli(cli, input(cli).value);
    expect(within(cli).getByTestId("ncli-prompt").textContent).toBe("Switch(config-if-range)#");
    expect(within(cli).getByTestId("ncli-suggestion").querySelector("button")).toBeNull();  // only the latest line offers the button
  });
  it("a read-only card shows the stored suggestion but no typing help and no «استخدمها»", async () => {
    const stored = { kind: "smartSim", pluginKey: "networkTopology", pluginVersion: 2, state: {}, actions: [{ type: "switch.command", deviceId: "sw1", command: "enable", grammar: 2 }, { type: "switch.command", deviceId: "sw1", command: "conf t", grammar: 2 }, { type: "switch.command", deviceId: "sw1", command: "vlna 40", grammar: 2 }] } as unknown as Answer;
    render(<StudentHarness q={studentQ("roas")} disabled initial={stored} />);
    const cli = await switchCli();
    expect(within(cli).getByTestId("ncli-suggestion").textContent).toMatch(/vlan 40/);
    expect(within(cli).queryByRole("button", { name: "استخدمها" })).toBeNull();
    expect(within(cli).queryByRole("button", { name: /إكمال/ })).toBeNull();
  });
  it("CLI-R2: the router terminal now has the same typing help and stores its lines with grammar 2 (its own tests: networkTopology2RouterCli.cliR2)", async () => {
    render(<StudentHarness q={studentQ("roas")} />);
    const cli = within(await open(await ws(), /^R1/)).getByTestId("net2-cli");
    expect(within(cli).getByRole("button", { name: /إكمال/ })).toBeTruthy();
    await runCli(cli, "enable");
    expect(answerOut()!.actions).toEqual([{ type: "router.command", deviceId: "r1", command: "enable", grammar: 2 }]);
  });
});

describe("CLI-R1 — Tab and «?» read the switch CLI's own table", () => {
  it("completion writes full keywords (so the line always parses) and lists the options when several fit", () => {
    expect(completeSwitchLine("sw mo ac", "interface")).toEqual({ line: "switchport mode access ", options: [] });
    expect(completeSwitchLine("sh vtp st", "privileged")).toEqual({ line: "show vtp status ", options: [] });
    expect(completeSwitchLine("show interface tr", "privileged")).toEqual({ line: "show interfaces trunk ", options: [] });
    expect(completeSwitchLine("do sh vl", "interface-range")).toEqual({ line: "do show vlan ", options: [] });
    expect(completeSwitchLine("interface r", "vlan")).toEqual({ line: "interface range ", options: [] });
    expect(completeSwitchLine("vtp mode s", "global")).toEqual({ line: "vtp mode server ", options: [] });
    expect(completeSwitchLine("switchport mode ", "interface")).toEqual({ line: "switchport mode ", options: ["access", "trunk"] });
    expect(completeSwitchLine("sh", "interface").options).toEqual(["shutdown", "show"]);
    expect(completeSwitchLine("switchport access vlan 10", "interface")).toEqual({ line: "switchport access vlan 10", options: [] });
    expect(completeSwitchLine("switchport", "global").options).toEqual([]);                // not a global-mode command
  });
  it("«?» lists the next words, the command's syntax once its keywords are typed, the mode's commands on an empty line", () => {
    expect(switchContextHelp("sw", "interface")).toEqual(["  switchport"]);
    expect(switchContextHelp("switchport mode ", "interface")).toEqual(["  access", "  trunk", "  switchport mode access | trunk"]);
    expect(switchContextHelp("", "interface-range")).toContain("  interface range <FastEthernet0/1-24 | GigabitEthernet0/1-2> - <last> [, ...]");
    expect(switchContextHelp("xyz ", "global")).toEqual(["% Unrecognized command"]);
  });
});
