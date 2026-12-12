// @vitest-environment happy-dom
/// <reference types="node" />
// BGR36 — «بجروتي+»: a subject teacher (design record §50), the real page and the owner's card in front of the REAL handlers on the
// in-memory platform (synthetic names only). The owner assigns him with his subjects; on his page he passes his second factor, sees every
// student of the layer with his subjects' questionnaires only, and saves a grade — the server checks it is his.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import OwnerBagrut from "../owner/OwnerBagrut";
import { base32Decode, enterGrade, fx, request, routeFetch, storedRecord, totpAt, type Call, type Platform } from "./testing/bagrutServer";

const { ALIA, DANA, NAMES } = fx;
let p: Platform, cohortId: string, calls: Call[] = [];

async function danaTeaches(subjectIds: string[]) {
  const code = (await request(p, p.owner, "/api/owner-bagrut/add-subject-teacher", { cohortId, accountId: DANA, subjectIds }, true)).jsonBody.enrolmentCode as string;
  const start = await request(p, p.token[DANA], "/api/bagrut-mfa/enrol-start", { enrolmentCode: code });
  const secret = base32Decode(String(start.jsonBody.secret));
  expect((await request(p, p.token[DANA], "/api/bagrut-mfa/enrol-confirm", { code: totpAt(secret, p.clock.t) })).status).toBe(200);
}

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 70);
  await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "arabic.grammar", 81, 1);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

describe("BGR36 the subject teacher's sheet", () => {
  it("his subjects' columns for every student; a typed grade is saved by the server; nothing of the rules or the reports is asked", async () => {
    await danaTeaches(["arabic3"]);
    render(<BagrutPage token={p.token[DANA]} />);
    expect(await screen.findByRole("heading", { name: "علامات موادي" })).toBeTruthy();
    const table = screen.getByRole("region", { name: "علامات موادي" });
    expect(within(table).getAllByRole("row")).toHaveLength(4);                        // the header and the layer's three students
    expect(document.body.textContent).not.toContain("70");                           // another subject's grade is not there
    expect((screen.getByLabelText(/^علامة طالب تجريبي 101 في .*דקדוק/) as HTMLInputElement).placeholder).toBe("81");
    expect(screen.queryByRole("tab")).toBeNull();
    expect(location.hash).toBe("#/bagrut/" + cohortId + "/subject");

    const cell = screen.getByLabelText(/^علامة طالب تجريبي 201 في .*דקדוק/) as HTMLInputElement;
    fireEvent.change(cell, { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "حفظ (1)" }));
    expect(await screen.findByText("العلامة عدد صحيح من 0 إلى 100.")).toBeTruthy();
    expect(calls.some(c => c.method === "POST")).toBe(false);
    fireEvent.change(cell, { target: { value: "92" } });
    fireEvent.click(screen.getByRole("button", { name: "حفظ (1)" }));
    expect(await screen.findByText("حُفظت العلامات.")).toBeTruthy();
    const kept = storedRecord(p, cohortId, "s201") as { grades: Record<string, Array<Record<string, unknown>>> };
    expect(kept.grades["arabic.grammar"][0]).toMatchObject({ exam: 92, enteredBy: DANA });
    expect([...new Set(calls.map(c => c.path))].sort()).toEqual(["/api/bagrut-records", "/api/bagrut-records/save", "/api/bagrut-scope"]);
  });
});

describe("BGR36 the owner assigns a subject teacher", () => {
  it("the card offers the layer's subjects, saves him with them and shows his code; removing him asks first", async () => {
    const routed = globalThis.fetch;
    const teacher = (accountId: string) => ({ accountId, username: "u." + accountId.slice(-2), displayName: NAMES[accountId], status: "active" });
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/owner-teachers") return { ok: true, status: 200, json: async () => ({ ok: true, teachers: [teacher(DANA)] }), headers: new Headers() } as unknown as Response;
      if (url === "/api/owner-schools") return { ok: true, status: 200, json: async () => ({ ok: true, schools: [] }), headers: new Headers() } as unknown as Response;
      return routed(input, init);
    }) as typeof fetch;
    const name = ((await fx.own(p, "", {})).jsonBody.cohorts as Array<{ cohortId: string; label: string }>).find(c => c.cohortId === cohortId)!.label;
    render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    const card = await screen.findByRole("listitem", { name });
    const form = within(card).getByRole("form", { name: "إضافة معلّم مادة إلى «" + name + "»" });
    await within(form).findByRole("option", { name: NAMES[DANA] });
    fireEvent.change(within(form).getByLabelText("معلّم المادة"), { target: { value: DANA } });
    const save = within(form).getByRole("button", { name: "حفظ معلّم المادة" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);                                                  // a subject first
    fireEvent.click(within(form).getAllByRole("checkbox")[0]);
    fireEvent.click(save);
    const issued = await screen.findByRole("group", { name: "رمز تسجيل التحقق بخطوتين" });
    expect(issued.textContent).toContain(NAMES[DANA]);
    const list = await screen.findByRole("list", { name: "معلّمو المواد في «" + name + "»" });
    expect(list.textContent).toContain(NAMES[DANA]);
    fireEvent.click(within(list).getByRole("button", { name: "إزالة معلّم المادة " + NAMES[DANA] + " من «" + name + "»" }));
    const ask = screen.getByRole("group", { name: "تأكيد الإجراء" });
    fireEvent.click(within(ask).getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByText("أُزيل معلّم المادة من الطبقة.")).toBeTruthy();
    expect(calls.filter(c => c.method === "POST").map(c => [c.path, c.status])).toEqual([["/api/owner-bagrut/add-subject-teacher", 200], ["/api/owner-bagrut/remove-subject-teacher", 200]]);
  });
});
