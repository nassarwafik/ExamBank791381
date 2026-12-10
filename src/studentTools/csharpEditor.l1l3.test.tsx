// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import { CSHARP_DRAFT_PREFIX } from "./csharpDrafts";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";
import { resetStudioPrefsForTests } from "./csharpStudioPrefs";

// L1 + L3 together (docs/enterprise-csharp-lab-live-plan.md §8, §9) — where this device both checks (L1) and runs the console (L3),
// the studio's «تشغيل» goes through the console (its default). The errors while writing start once the lab has answered a run
// (`warm`), and an answer of the CONSOLE is such an answer: without it, L1 never started for a learner who does not use «تشغيل مرئي».

const KEY = CSHARP_DRAFT_PREFIX + "l1l3";
beforeEach(() => { setEditorEngineLoader(null); resetStudioPrefsForTests(); });
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); localStorage.clear(); resetStudioPrefsForTests(); vi.restoreAllMocks(); });

const BROKEN = "class P\n{\n    static void Main()\n    {\n        int x = 1\n    }\n}\n";
const FINE = "class P\n{\n    static void Main()\n    {\n        int x = 1;\n    }\n}\n";
const runner = () => ({
  where: "device" as const,
  available: async () => true,
  run: vi.fn(async () => ({ status: "success" as const, stdout: "plain\n", stderr: "" })),
  interactive: vi.fn(async () => ({ result: { status: "success" as const, stdout: "done\n", stderr: "" }, waiting: false, at: [] as number[] })),
  check: vi.fn(async (source: string) => (source.includes("int x = 1\n") ? { errors: "Program.cs(5,18): error CS1002: ; expected" } : { errors: "" })),
});
const code = () => screen.getByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement;
const write = (text: string) => fireEvent.change(code(), { target: { value: text } });
const ready = () => waitFor(() => expect((screen.getByRole("button", { name: "تشغيل" }) as HTMLButtonElement).disabled).toBe(false));

describe("L1 + L3 — the errors while writing start after a console run", () => {
  it("«تشغيل» through the console (the default) makes the lab warm: the next keystrokes are checked", async () => {
    const r = runner();
    render(<CSharpEditorTool runner={r} full draftKey={KEY} />);
    write(FINE);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    await waitFor(() => expect(r.interactive).toHaveBeenCalled());           // the console ran it, not a plain run
    expect(r.run).not.toHaveBeenCalled();
    await ready();
    write(BROKEN);
    await waitFor(() => expect(screen.queryByTestId("csharp-live")?.textContent).toMatch(/^خطأ واحد/), { timeout: 2500 });
    expect(r.check).toHaveBeenLastCalledWith(BROKEN, expect.any(AbortSignal));
  });
});
