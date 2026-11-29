// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { deviceCSharpRun, DESKTOP_QUERY, plainDeviceRunner, resetDeviceLabForTests } from "./deviceCSharpLab";
import { CSharpToolRunError } from "./csharpToolRun";
import CSharpEditorTool from "./CSharpEditorTool";

// CE1 (docs/enterprise-csharp-editor-review-ce.md §11) — giving up a run on this device TELLS the lab:
//   • an abort posts { type: "cancel", id } with that run's own id, and the run ends as ABORTED (a late answer changes nothing);
//   • a run already answered is no longer listened to: aborting its controller later sends nothing;
//   • «إيقاف» in the editor: shown only while a run is going; it stops the run (the lab is told), says so, and the next run works.

afterEach(() => { cleanup(); resetDeviceLabForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === DESKTOP_QUERY, media: q, addEventListener() {}, removeEventListener() {} }))));

const labFrame = () => document.querySelector<HTMLIFrameElement>('iframe[data-testid="teacher-csharp-lab"]');
const labWindow = () => {
  const f = labFrame()!;
  if (!(f as unknown as { __win?: unknown }).__win) {
    const win = { postMessage: vi.fn() };
    Object.defineProperty(f, "contentWindow", { value: win, configurable: true });
    (f as unknown as { __win?: unknown }).__win = win;
  }
  return f.contentWindow as unknown as { postMessage: ReturnType<typeof vi.fn> };
};
const fromLab = (data: unknown) => window.dispatchEvent(new MessageEvent("message", { data, origin: "null", source: labWindow() as unknown as MessageEventSource }));
const enabled = (name: string) => waitFor(() => expect((screen.getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(false));
const sent = () => labWindow().postMessage.mock.calls.map(c => c[0] as { type: string; id: string });

describe("CE1 — the transport tells the lab", () => {
  it("an abort sends a cancel with the run's own id; the run ends as ABORTED; a late answer changes nothing", async () => {
    const c = new AbortController();
    const pending = deviceCSharpRun("while (true) {}", "", "", c.signal);
    await waitFor(() => expect(labFrame()).toBeTruthy());
    fromLab({ type: "lab-ready" });
    await waitFor(() => expect(sent()).toHaveLength(1));
    const { id } = sent()[0];
    c.abort();
    await expect(pending).rejects.toMatchObject({ code: "ABORTED" });
    expect(sent()[1]).toEqual({ type: "cancel", id });
    fromLab({ type: "result", id, result: { status: "timeout", stdout: "", stderr: "" } });   // too late: nobody listens
    expect(sent()).toHaveLength(2);
  });
  it("a run already answered is not listened to any more: aborting its controller later sends nothing", async () => {
    const c = new AbortController();
    const pending = deviceCSharpRun("x", "", "", c.signal);
    await waitFor(() => expect(labFrame()).toBeTruthy());
    fromLab({ type: "lab-ready" });
    await waitFor(() => expect(sent()).toHaveLength(1));
    fromLab({ type: "result", id: sent()[0].id, result: { status: "success", stdout: "1", stderr: "" } });
    await expect(pending).resolves.toMatchObject({ status: "success" });
    c.abort();
    expect(sent()).toHaveLength(1);
  });
});

describe("CE1 — «إيقاف» in the editor", () => {
  it("shown only while running; stops the run (the lab is told), says so; the next run works", async () => {
    render(<CSharpEditorTool runner={plainDeviceRunner()} />);
    expect(screen.queryByTestId("csharp-stop")).toBeNull();
    await enabled("تشغيل");
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    await waitFor(() => expect(labFrame()).toBeTruthy());
    fromLab({ type: "lab-ready" });
    await waitFor(() => expect(sent()).toHaveLength(1));
    const first = sent()[0].id;
    fireEvent.click(screen.getByTestId("csharp-stop"));
    await waitFor(() => expect(sent()[1]).toEqual({ type: "cancel", id: first }));
    expect(screen.getByText("أوقفتَ التشغيل قبل أن ينتهي البرنامج.")).toBeTruthy();
    expect(screen.queryByTestId("csharp-stop")).toBeNull();
    fromLab({ type: "result", id: first, result: { status: "timeout", stdout: "", stderr: "" } });   // the stopped run's late answer
    expect(screen.queryByTestId("csharp-output")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    await waitFor(() => expect(sent()).toHaveLength(3));
    fromLab({ type: "result", id: sent()[2].id, result: { status: "success", stdout: "مرحبا\n", stderr: "" } });
    await waitFor(() => expect(screen.getByTestId("csharp-output").textContent).toBe("مرحبا\n"));
  });
  it("stops a visual run too", async () => {
    render(<CSharpEditorTool runner={plainDeviceRunner()} />);
    await enabled("تشغيل مرئي");
    fireEvent.click(screen.getByRole("button", { name: "تشغيل مرئي" }));
    await waitFor(() => expect(labFrame()).toBeTruthy());
    fromLab({ type: "lab-ready" });
    await waitFor(() => expect(sent()[0]?.type).toBe("trace"));
    fireEvent.click(screen.getByTestId("csharp-stop"));
    await waitFor(() => expect(sent()[1]).toEqual({ type: "cancel", id: sent()[0].id }));
    expect(screen.getByText("أوقفتَ التشغيل المرئي قبل أن يكتمل.")).toBeTruthy();
  });
  it("with the server's Runner (not this device) «إيقاف» stops waiting for it", async () => {
    let seen: AbortSignal | undefined;
    const runner = { available: async () => true, run: (_s: string, _i: string, signal?: AbortSignal) => new Promise<never>((_r, reject) => { seen = signal; signal?.addEventListener("abort", () => reject(new CSharpToolRunError("ABORTED", ""))); }) };
    render(<CSharpEditorTool runner={runner} />);
    await enabled("تشغيل");
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    fireEvent.click(await screen.findByTestId("csharp-stop"));
    expect(seen?.aborted).toBe(true);
    expect(screen.getByText("أوقفتَ التشغيل قبل أن ينتهي البرنامج.")).toBeTruthy();
  });
});
