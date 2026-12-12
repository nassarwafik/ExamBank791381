// @vitest-environment happy-dom
// AUTO-I1 (docs/enterprise-automata-image-i1.md §2) — «آلة من صورة»: the TEACHER's learning-materials page is the one place that gives the
// book's automata lab a reader of pictures, and only with the teacher's session AND the paid capability in the teacher's access (the
// same rule as every tool inside a page: teacherAccessContext.ts). PRESENTATION: the server asks both for every picture.
import { describe, it, expect, afterEach, vi } from "vitest";
import { useContext } from "react";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import LearningMaterialsPage from "./LearningMaterialsPage";
import { TeacherAccessContext } from "../shell/teacherAccessContext";
import type { TeacherAccessView } from "../shell/teacherAccess";
import { LabImageContext, type LabImageReader } from "../studentTools/labImageContext";

// the Reader itself is not under test: what it is GIVEN is
let given: LabImageReader | null | undefined;
vi.mock("./training/LearningReaderWithTraining", () => ({
  default: function Probe() { given = useContext(LabImageContext); return <p data-testid="probe">{given ? "reader" : "none"}</p>; },
}));

afterEach(() => { cleanup(); vi.restoreAllMocks(); given = undefined; });

const fetched = () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => { calls.push({ url: String(input), init }); return new Response(JSON.stringify({ ok: true }), { status: 200 }); }) as unknown as typeof fetch;
  return calls;
};
async function open(token: string | undefined, access: TeacherAccessView | null) {
  render(<TeacherAccessContext.Provider value={access}><LearningMaterialsPage token={token} /></TeacherAccessContext.Provider>);
  fireEvent.click(within(await screen.findByRole("article", { name: "شبكات الاتصال" })).getByRole("button", { name: "فتح الكتاب" }));
  fireEvent.click(screen.getByRole("button", { name: "بدء القراءة" }));
  return (await screen.findByTestId("probe", {}, { timeout: 8000 })).textContent;
}
const WITH = ["learning.course.view", "learning.automatonImage.use"], WITHOUT = ["learning.course.view", "examBuilder.ai.use", "examBank.import.use", "reports.ai.use"];

describe("I1 — the teacher's page and the reader of pictures", () => {
  it("enforced access WITH the capability: the lab is given a reader — and it asks with this teacher's session", async () => {
    const calls = fetched();
    expect(await open("builder-secret", { status: "ok", enforced: true, capabilities: WITH })).toBe("reader");
    await given!(new Blob(["x"], { type: "image/jpeg" }));
    const sent = calls.find(c => c.url === "/api/automaton-image");
    expect(sent?.init?.method).toBe("POST");
    expect(sent?.init?.headers).toEqual({ "x-builder-token": "builder-secret", Authorization: "Bearer builder-secret", "Content-Type": "image/jpeg" });
  }, 20000);

  it("enforced access WITHOUT it (every other paid service held): no reader — the lab offers nothing", async () => {
    fetched();
    expect(await open("builder-secret", { status: "ok", enforced: true, capabilities: WITHOUT })).toBe("none");
  }, 20000);

  it("access unavailable: no reader", async () => {
    fetched();
    expect(await open("builder-secret", { status: "unavailable", enforced: true, capabilities: WITH })).toBe("none");
  }, 20000);

  it("access not enforced, or no access information (an older API): offered, as the server then allows it", async () => {
    fetched();
    expect(await open("builder-secret", { status: "ok", enforced: false, capabilities: [] })).toBe("reader");
    cleanup();
    expect(await open("builder-secret", null)).toBe("reader");
  }, 20000);

  it("no teacher session (the page without a token): no reader, whatever the access says", async () => {
    const calls = fetched();
    expect(await open(undefined, { status: "ok", enforced: true, capabilities: WITH })).toBe("none");
    expect(calls.filter(c => c.url.includes("automaton-image"))).toHaveLength(0);
  }, 20000);
});
