// @vitest-environment happy-dom
/// <reference types="node" />
// BGR38 — «بجروتي+»: the owner's retention period (design record §52) on the real owner card in front of the REAL handlers on the in-memory
// platform (synthetic names only). The owner chooses a period; an archived layer past it is labelled «مستحقة للحذف», with the way to
// delete it himself; nothing is deleted and nothing but the period is written.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import OwnerBagrut from "./OwnerBagrut";
import { fx, routeFetch, type Call, type Platform } from "../bagrutScreens/testing/bagrutServer";

let p: Platform, cohortId: string, calls: Call[] = [];
const COHORT = (id: string) => "platform/bagrut/cohorts/" + id + ".json";

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.own(p, "archive", { cohortId });
  const doc = p.mem.getJson(COHORT(cohortId)) as Record<string, unknown>;
  p.mem.setJson(COHORT(cohortId), { ...doc, archivedAt: new Date(p.clock.t - 3 * 365 * 24 * 3600e3).toISOString() });
  calls = routeFetch(() => p);
  const routed = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === "/api/owner-teachers" || url === "/api/owner-schools") return { ok: true, status: 200, json: async () => ({ ok: true, teachers: [], schools: [] }), headers: new Headers() } as unknown as Response;
    return routed(input, init);
  }) as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("BGR38 the owner's retention period", () => {
  it("none at first; a period of two years labels the archived layer due, says how to delete it, and deletes nothing", async () => {
    const name = ((await fx.own(p, "", {})).jsonBody.cohorts as Array<{ cohortId: string; label: string }>).find(c => c.cohortId === cohortId)!.label;
    render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    const form = await screen.findByRole("form", { name: "مدة الاحتفاظ بالطبقات المؤرشفة" });
    expect(form.textContent).toContain("لا يُحذف شيء تلقائيًّا أبدًا");
    expect((within(form).getByLabelText("مدة الاحتفاظ بعد الأرشفة") as HTMLSelectElement).value).toBe("");
    expect((within(form).getByRole("button", { name: "حفظ المدة" }) as HTMLButtonElement).disabled).toBe(true);
    let card = screen.getByRole("listitem", { name });
    expect(within(card).queryByText("مستحقة للحذف")).toBeNull();

    fireEvent.change(within(form).getByLabelText("مدة الاحتفاظ بعد الأرشفة"), { target: { value: "2" } });
    fireEvent.click(within(form).getByRole("button", { name: "حفظ المدة" }));
    expect(await screen.findByText("حُفظت مدة الاحتفاظ. لا يُحذف شيء تلقائيًّا.")).toBeTruthy();
    expect(await screen.findByText("طبقة واحدة مستحقة للحذف.")).toBeTruthy();
    card = screen.getByRole("listitem", { name });
    expect(within(card).getByText("مستحقة للحذف")).toBeTruthy();
    expect(card.textContent).toContain("لا يُحذف شيء تلقائيًّا: إن قرّرت حذفها فأزل صفوفها ومركّزيها ثم «حذف الطبقة».");
    expect(calls.filter(c => c.method === "POST").map(c => [c.path, c.status])).toEqual([["/api/owner-bagrut/retention", 200]]);
    expect(p.mem.getJson(COHORT(cohortId))).toBeTruthy();   // the layer is still there
  });
});
