// @vitest-environment happy-dom
// B4 (docs/enterprise-student-device-data-b4.md) — the teacher preview's «✓ حُلَّ» marks: the teacher's page gives the Reader the
// teacher's OWN opaque owner ("teacher:" + the account id; a student id never holds ":"), one per teacher, never the id, and none for an
// unreadable session. The Reader is replaced by a probe that records what it is given. Synthetic ids only.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import LearningMaterialsPage from "./LearningMaterialsPage";
import { deviceDataOwner } from "../student/deviceData";

let given: { headers: Record<string, string>; learner?: string } | null | undefined;
vi.mock("./training/LearningReaderWithTraining", () => ({
  default: function Probe({ codeRun }: { codeRun?: typeof given }) { given = codeRun; return <p data-testid="probe">reader</p>; },
}));
afterEach(() => { cleanup(); vi.restoreAllMocks(); given = undefined; });

const teacherToken = (sub: string) => btoa(JSON.stringify({ ver: 3, role: "teacher", sub, am: "managed" })).replace(/=+$/, "") + ".sig";
async function learnerOf(token: string) {
  globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })) as unknown as typeof fetch;
  render(<LearningMaterialsPage token={token} />);
  fireEvent.click(within(await screen.findByRole("article", { name: "شبكات الاتصال" })).getByRole("button", { name: "فتح الكتاب" }));
  fireEvent.click(screen.getByRole("button", { name: "بدء القراءة" }));
  await screen.findByTestId("probe", {}, { timeout: 8000 });
  const learner = given?.learner;
  cleanup();
  return learner;
}

describe("B4 — the teacher preview keeps «✓ حُلَّ» under the teacher's own opaque owner", () => {
  it("one owner per teacher, stable, never the id, never a student's owner; an unreadable session keeps none", async () => {
    const t1 = await learnerOf(teacherToken("acct-1")), t1again = await learnerOf(teacherToken("acct-1")), t2 = await learnerOf(teacherToken("acct-2"));
    expect(t1).toMatch(/^[0-9a-f]{32}$/);
    expect(t1again).toBe(t1);
    expect(t2).toMatch(/^[0-9a-f]{32}$/);
    expect(t2).not.toBe(t1);
    expect(t1).not.toBe(deviceDataOwner("acct-1"));
    expect(await learnerOf("builder-secret")).toBeUndefined();
  });
});
