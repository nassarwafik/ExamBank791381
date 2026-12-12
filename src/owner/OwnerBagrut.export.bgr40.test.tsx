// @vitest-environment happy-dom
/// <reference types="node" />
// BGR40 — «بجروتي+»: the owner downloads a copy of a layer (design record §54) from the real owner card, in front of the REAL handlers on
// the in-memory platform (synthetic names only). The file is the server's copy; nothing is written but the owner audit; the delete
// confirmation points to the download.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import OwnerBagrut from "./OwnerBagrut";
import { fx, routeFetch, type Call, type Platform } from "../bagrutScreens/testing/bagrutServer";

let p: Platform, cohortId: string, calls: Call[] = [], files: { name: string; text: Promise<string> }[] = [];

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  calls = routeFetch(() => p);
  const routed = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === "/api/owner-teachers" || url === "/api/owner-schools") return { ok: true, status: 200, json: async () => ({ ok: true, teachers: [], schools: [] }), headers: new Headers() } as unknown as Response;
    return routed(input, init);
  }) as typeof fetch;
  files = [];
  let made: Blob | null = null;
  vi.spyOn(URL, "createObjectURL").mockImplementation((b: Blob | MediaSource) => { made = b as Blob; return "blob:copy"; });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { if (made) files.push({ name: this.download, text: made.text() }); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("BGR40 the owner's copy of a layer", () => {
  it("«تنزيل نسخة من بيانات الطبقة» saves the server's copy as a file, writes nothing, and the delete confirmation points to it", async () => {
    const name = ((await fx.own(p, "", {})).jsonBody.cohorts as Array<{ cohortId: string; label: string }>).find(c => c.cohortId === cohortId)!.label;
    render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    const card = await screen.findByRole("listitem", { name });
    fireEvent.click(within(card).getByRole("button", { name: "تنزيل نسخة من بيانات الطبقة «" + name + "»" }));
    expect(await screen.findByText("نُزّلت نسخة من بيانات الطبقة. احفظ الملف في مكان آمن: فيه أسماء الطلاب وعلاماتهم.")).toBeTruthy();
    await waitFor(() => expect(files.length).toBe(1));
    expect(files[0].name).toMatch(/^بجروتي - .+ - \d{4}-\d{2}-\d{2}\.json$/);
    const copy = JSON.parse(await files[0].text);
    expect([copy.schema, copy.cohort.cohortId, copy.cohort.label]).toEqual(["tadris.bagrut.export/1", cohortId, name]);
    expect(calls.map(c => [c.method, c.path.split("?")[0], c.status]).filter(([, path]) => path === "/api/owner-bagrut/export")).toEqual([["GET", "/api/owner-bagrut/export", 200]]);
    expect(calls.filter(c => c.method === "POST")).toEqual([]);
    expect((within(card).getByRole("button", { name: "حذف الطبقة «" + name + "»" }) as HTMLButtonElement).disabled).toBe(true);   // not empty
    expect(card.textContent).toContain("نزّل نسخة من بيانات الطبقة قبل حذفها");
  });
});
