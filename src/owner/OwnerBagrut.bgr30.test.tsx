// @vitest-environment happy-dom
/// <reference types="node" />
// BGR30 — «بجروتي+»: archiving a layer (docs/enterprise-bagrut-bgr-plan.md §44), the owner's card and the teacher's page in front of the
// REAL handlers on the in-memory platform (synthetic names only). The owner archives a layer: the card says so, offers no «add» form
// and the restore button; the teacher still opens the layer, is told it is read only, and a save is refused by the server — nothing is
// written. Restored, the layer is written again. The button only reflects the server, which decides.
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import OwnerBagrut from "./OwnerBagrut";
import BagrutPage from "../bagrutScreens/BagrutPage";
import { fx, routeFetch, enterGrade, type Call, type Platform } from "../bagrutScreens/testing/bagrutServer";

const { ALIA } = fx;
let p: Platform, cohortId: string, calls: Call[] = [];

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  calls = routeFetch(() => p);
  const routed = globalThis.fetch;
  // the console's OTHER routes (teachers, schools) are not this module's: answered empty here
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === "/api/owner-teachers") return { ok: true, status: 200, json: async () => ({ ok: true, teachers: [] }), headers: new Headers() } as unknown as Response;
    if (url === "/api/owner-schools") return { ok: true, status: 200, json: async () => ({ ok: true, schools: [] }), headers: new Headers() } as unknown as Response;
    return routed(input, init);
  }) as typeof fetch;
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); });

const label = async () => ((await fx.own(p, "", {})).jsonBody.cohorts as Array<{ cohortId: string; label: string }>).find(c => c.cohortId === cohortId)!.label;
const status = async () => ((await fx.own(p, "", {})).jsonBody.cohorts as Array<{ cohortId: string; status: string }>).find(c => c.cohortId === cohortId)!.status;

describe("BGR30 the owner archives a layer", () => {
  it("archive: the card says so and offers no «add» form; restore brings them back — every step is the server's", async () => {
    const name = await label();
    render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    let card = await screen.findByRole("listitem", { name });
    expect(within(card).getByRole("form", { name: "إضافة صف تربوي إلى «" + name + "»" })).toBeTruthy();
    fireEvent.click(within(card).getByRole("button", { name: "أرشفة الطبقة «" + name + "»" }));
    expect(await screen.findByText(/أُرشفت الطبقة/)).toBeTruthy();
    expect(await status()).toBe("archived");
    card = await screen.findByRole("listitem", { name });
    expect(await within(card).findByText("مؤرشفة")).toBeTruthy();
    expect(within(card).queryByRole("form", { name: "إضافة صف تربوي إلى «" + name + "»" })).toBeNull();
    expect(within(card).queryByRole("form", { name: "إضافة مركّز إلى «" + name + "»" })).toBeNull();
    fireEvent.click(within(card).getByRole("button", { name: "إعادة الطبقة إلى النشاط «" + name + "»" }));
    expect(await screen.findByText("أُعيدت الطبقة إلى النشاط.")).toBeTruthy();
    expect(await status()).toBe("active");
    expect(calls.filter(c => c.method === "POST").map(c => [c.path, c.status])).toEqual([["/api/owner-bagrut/archive", 200], ["/api/owner-bagrut/unarchive", 200]]);
  });
});

describe("BGR30 the teacher's page of an archived layer", () => {
  it("opens and reads as before, says it is read only; a save is refused by the server and writes nothing", async () => {
    await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 70);
    await fx.own(p, "archive", { cohortId });
    history.replaceState(null, "", "/#/bagrut/" + cohortId + "/class/cA/table");
    render(<BagrutPage token={p.token[ALIA]} />);
    expect((await screen.findAllByText(/هذه الطبقة مؤرشفة: تُقرأ فقط/)).length).toBe(1);
    expect(document.body.textContent).toContain("(مؤرشفة)");
    const before = fx.snapshot(p.mem);
    const r = await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 90, 1);
    expect([r.status, r.jsonBody.code]).toEqual([409, "BAGRUT_COHORT_ARCHIVED"]);
    expect(fx.snapshot(p.mem)).toBe(before);
  });
});
