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
import NetworkLabTool from "../studentTools/NetworkLabTool";
import { labRouterAssist, routerAssist } from "../networkTopology2/cliAssist";
const sanitizeExamForStudent = (sanitizer as unknown as { sanitizeExamForStudent: (exam: unknown) => { sections: { questions: Question[] }[] } }).sanitizeExamForStudent;

// CLI-R2 — the router terminal of networkTopology@2 (exam card) and of the network lab: new lines are stored with `grammar: 2`,
// `interface range` shows (config-if-range)#, Tab completes, «?» shows the options, «هل تقصد…؟» offers a checked command. In the lab the
// help also knows the lab's own commands (routing, ACL, NAT, IPv6) and its (config-router)# mode. Nothing of the help is recorded.
const env = (id: string) => ({ schemaVersion: 1, pluginKey: "networkTopology", pluginVersion: 2, config: net2TemplateById(id)!.config() });
const teacherQ = (id: string) => ({ ...newQuestion("smartSim" as never, { examQuestionId: "t1", text: "مختبر شبكات", marks: 10 }), smartSim: env(id), answer: { scoring: "proportional", checks: net2TemplateById(id)!.checks() } } as unknown as BuilderQuestion);
const baseExam = (questions: BuilderQuestion[]): StructuredExam => ({ examId: "EXAM-CLI-R2", title: "امتحان الشبكات", status: "draft", schemaVersion: 2, sections: [{ id: "sec-1", title: "القسم الأول", gradingPolicy: "all", stimuli: {}, questions }] });
const studentQ = (id: string) => sanitizeExamForStudent(baseExam([teacherQ(id)])).sections[0].questions[0];
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
function StudentHarness({ q }: { q: Question }) {
  const [a, setA] = useState<Answer | undefined>();
  return <div dir="rtl"><StudentQuestionCard q={q} index={0} id="t1" answer={a} onChoice={() => {}} onSeq={() => {}} onTable={() => {}} onText={() => {}} onAnswer={setA} /><output data-testid="answer">{JSON.stringify(a ?? null)}</output></div>;
}
type Out = { actions: Record<string, unknown>[]; state: { devices: Record<string, { interfaces: Record<string, unknown> }> } } | null;
const answerOut = () => JSON.parse(screen.getByTestId("answer").textContent || "null") as Out;
const ws = () => screen.findByTestId("net2-workspace", {}, { timeout: 4000 });
const open = async (w: HTMLElement, label: RegExp) => { fireEvent.click(within(within(w).getByTestId("net2-device-list")).getByRole("button", { name: label })); await tick(); return within(w).findByTestId("net2-device-panel", {}, { timeout: 4000 }); };
const input = (cli: HTMLElement) => within(cli).getByRole("textbox") as HTMLInputElement;
const runCli = async (cli: HTMLElement, line: string) => { fireEvent.change(input(cli), { target: { value: line } }); fireEvent.click(within(cli).getByRole("button", { name: "تنفيذ" })); await tick(); };
const tab = (cli: HTMLElement, line: string) => { fireEvent.change(input(cli), { target: { value: line } }); return fireEvent.keyDown(input(cli), { key: "Tab" }); };
beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("CLI-R2 — the router terminal (exam card)", () => {
  it("lines are stored with grammar 2; `interface range g0/0-1` shows (config-if-range)# and `no shutdown` reaches both ports", async () => {
    render(<StudentHarness q={studentQ("roas")} />);
    const cli = within(await open(await ws(), /^R1/)).getByTestId("net2-cli");
    for (const line of ["enable", "configure terminal", "interface range g0/0-1"]) await runCli(cli, line);
    expect(within(cli).getByTestId("ncli-prompt").textContent).toBe("Router(config-if-range)#");
    expect(input(cli).getAttribute("aria-label")).toMatch(/Interface range configuration/);
    await runCli(cli, "no shutdown");
    const out = answerOut()!;
    expect(out.actions.every(a => a.type === "router.command" && a.grammar === 2)).toBe(true);
    expect(out.state.devices.r1.interfaces).toMatchObject({ "g0/0": { shutdown: false }, "g0/1": { shutdown: false } });
    expect(within(cli).getByTestId("ncli-screen").parentElement!.parentElement!.textContent).toMatch(/Tab يكمل الأمر/);
  });
  it("Tab completes and «?» lists, nothing is recorded; «هل تقصد…؟» offers the checked command", async () => {
    render(<StudentHarness q={studentQ("roas")} />);
    const cli = within(await open(await ws(), /^R1/)).getByTestId("net2-cli");
    for (const line of ["enable", "configure terminal"]) await runCli(cli, line);
    const before = answerOut()!.actions.length;
    expect(tab(cli, "int ra")).toBe(false);
    expect(input(cli).value).toBe("interface range ");
    fireEvent.change(input(cli), { target: { value: "ip dhcp " } });
    fireEvent.keyDown(input(cli), { key: "?" });
    expect(within(cli).getByTestId("ncli-assist-out").textContent).toMatch(/excluded-address[\s\S]*pool/);
    await tick();
    expect(answerOut()!.actions.length).toBe(before);
    await runCli(cli, "interface GigabitEthernet0/0-1");
    expect(within(cli).getByTestId("ncli-suggestion").textContent).toMatch(/هل تقصد: interface range g0\/0-1؟/);
    fireEvent.click(within(cli).getByRole("button", { name: "استخدمها" }));
    expect(input(cli).value).toBe("interface range g0/0-1");
  });
});

describe("CLI-R2 — the network lab's router terminal knows the lab's commands", () => {
  const lab = () => screen.getByTestId("network-lab");
  const click = async (el: HTMLElement) => { fireEvent.click(el); await tick(); };
  it("`router o` + Tab → `router ospf`; inside (config-router)# «?» lists `network`; a lab range line (NAT) is stored with grammar 2", async () => {
    render(<NetworkLabTool />);
    await click(within(lab()).getByRole("button", { name: "+ راوتر" }));
    await click(within(within(lab()).getByTestId("network-lab-devices")).getByRole("button", { name: /^R1/ }));
    const cli = within(within(lab()).getByTestId("network-lab-device")).getByTestId("net2-cli");
    for (const line of ["enable", "configure terminal"]) await runCli(cli, line);
    tab(cli, "router o");
    expect(input(cli).value).toBe("router ospf ");
    await runCli(cli, "router ospf 1");
    expect(within(cli).getByTestId("ncli-prompt").textContent).toBe("Router(config-router)#");
    fireEvent.change(input(cli), { target: { value: "" } });
    fireEvent.keyDown(input(cli), { key: "?" });
    expect(within(cli).getByTestId("ncli-assist-out").textContent).toMatch(/network <network> \[<wildcard>\] \[area <id>\]/);
    for (const line of ["exit", "interface range g0/0-1", "ip nat inside"]) await runCli(cli, line);
    expect(within(cli).getByTestId("ncli-prompt").textContent).toBe("Router(config-if-range)#");
    expect(within(cli).getByTestId("ncli-screen").textContent).not.toMatch(/Invalid/);
  });
});

describe("CLI-R2 — the router help reads the router's own table (and, in the lab, the lab's)", () => {
  it("exam router: full keywords, values, sub-interface encapsulation; the lab's commands are not offered", () => {
    expect(routerAssist.complete("sh ip int b", "privileged")).toEqual({ line: "show ip interface brief ", options: [] });
    expect(routerAssist.complete("enc", "subif")).toEqual({ line: "encapsulation ", options: [] });
    expect(routerAssist.complete("encapsulation d", "subif")).toEqual({ line: "encapsulation dot1Q ", options: [] });
    expect(routerAssist.complete("ip dh", "global")).toEqual({ line: "ip dhcp ", options: [] });
    expect(routerAssist.complete("router o", "global").options).toEqual([]);
    expect(routerAssist.help("", "interface-range")).toContain("  interface range GigabitEthernet0/0-0/3 - <last> [, ...]");
  });
  it("lab router: routing, ACL, NAT, IPv6 and the router mode", () => {
    expect(labRouterAssist.complete("router o", "global")).toEqual({ line: "router ospf ", options: [] });
    expect(labRouterAssist.complete("ip ro", "global")).toEqual({ line: "ip route ", options: [] });
    expect(labRouterAssist.complete("ip nat ", "interface").options).toEqual(["inside", "outside"]);
    expect(labRouterAssist.complete("ipv6 u", "global")).toEqual({ line: "ipv6 unicast-routing ", options: [] });
    expect(labRouterAssist.complete("netw", "router")).toEqual({ line: "network ", options: [] });
    expect(labRouterAssist.help("show ip ", "privileged").join("\n")).toMatch(/nat[\s\S]*protocols[\s\S]*ospf[\s\S]*eigrp/);
  });
});
