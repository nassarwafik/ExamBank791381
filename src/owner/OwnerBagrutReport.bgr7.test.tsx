// @vitest-environment happy-dom
/// <reference types="node" />
// BGR7 — the owner's READING of a layer (owner decision 3) in «بجروتي+» of the Owner Console, against the REAL owner route on the
// in-memory platform (synthetic names only): nothing is read before the owner asks; the report is the coordinator's report (no
// identity number, no staff note); after the short window the owner's second factor is asked, then the request is sent again.
import { createRequire } from "node:module";
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import OwnerBagrut from "./OwnerBagrut";
import { enterGrade, fx, request, type Json, type Platform } from "../bagrutScreens/testing/bagrutServer";

const { ALIA, CARMEL } = fx;
const { ownerSessionName } = createRequire(import.meta.url)("../../api/src/lib/identity/owner-store.js") as { ownerSessionName: (sid: string) => string };
const SID = "c".repeat(32);
const HOUR = 3600e3;
const NOTE = "ملاحظة-طاقم-تجريبية";

let p: Platform, cohortId: string;
let calls: Array<{ method: string; url: string; status: number; code: string }> = [];
const onSignedOut = vi.fn();

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 88);
  await request(p, p.token[CARMEL], "/api/bagrut-records/save", { cohortId, scope: "layer", students: [{ studentId: "s102", expectedRev: 0, ops: [{ kind: "note.set", staffNote: NOTE }, { kind: "estimate.set", estimate: "slim" }] }] });
  calls = []; onSignedOut.mockReset();
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input), method = String(init.method || "GET").toUpperCase();
    const body = init.body ? (JSON.parse(String(init.body)) as Json) : null;
    const token = (init.headers as Record<string, string>)["x-owner-token"] || "";
    let r: { status: number; jsonBody: Json };
    if (url === "/api/owner-teachers") r = { status: 200, jsonBody: { ok: true, teachers: [] } };
    else if (url === "/api/owner-schools") r = { status: 200, jsonBody: { ok: true, schools: [] } };
    else if (url === "/api/owner-session/step-up") {
      if (body && body.code === "123456") { p.mem.setJson(ownerSessionName(SID), { ...p.mem.getJson(ownerSessionName(SID)), stepUpAtMs: p.clock.t }); r = { status: 200, jsonBody: { ok: true } }; }
      else r = { status: 401, jsonBody: { ok: false, code: "TOTP_INVALID", error: "رمز غير صحيح." } };
    } else r = await request(p, token, url, body === null ? undefined : body, true);
    calls.push({ method, url: url.split("?")[0], status: r.status, code: String(r.jsonBody.code || "") });
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(JSON.stringify(r.jsonBody)) } as unknown as Response;
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const mount = () => render(<OwnerBagrut token={p.owner} onSignedOut={onSignedOut} />);
const reports = () => calls.filter(c => c.url === "/api/owner-bagrut/report");

describe("BGR7 the owner reads a layer's report", () => {
  it("nothing is read before the owner asks; then the layer's report — no identity number, no staff note — and it closes", async () => {
    mount();
    const card = await screen.findByRole("listitem", { name: "طبقة خريجي 2027 (تجريبية)" });
    expect(reports()).toEqual([]);
    expect(document.body.textContent).not.toContain("طالب تجريبي");
    fireEvent.click(within(card).getByRole("button", { name: "تقرير الطبقة «طبقة خريجي 2027 (تجريبية)»" }));
    const report = await screen.findByRole("region", { name: "تقرير الطبقة" });
    await within(report).findByRole("list", { name: "الطلاب بحسب حالة الشهادة" });
    expect(reports().map(c => c.status)).toEqual([200]);
    expect(report.textContent).toContain("3كل الطلاب");
    for (const name of ["طالب تجريبي 101", "طالب تجريبي 102", "طالب تجريبي 201"]) expect(report.textContent).toContain(name);
    expect(report.textContent).toContain("فرصة ضعيفة");                                         // the staff's estimate, as the coordinator reads it
    expect(document.body.textContent).not.toMatch(/000000\d{3}/);
    expect(document.body.textContent).not.toContain(NOTE);
    expect(within(report).queryByRole("button", { name: "طالب تجريبي 101" })).toBeNull();       // read only: no card to open, nothing to edit
    expect(within(report).queryByRole("textbox")).toBeNull();
    fireEvent.click(within(report).getByRole("button", { name: "إغلاق التقرير" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "تقرير الطبقة" })).toBeNull());
    expect(calls.filter(c => c.method === "POST")).toEqual([]);
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it("after the short window the owner's second factor is asked, then the report is read", async () => {
    mount();
    const card = await screen.findByRole("listitem", { name: "طبقة خريجي 2027 (تجريبية)" });
    p.clock.t += HOUR;
    fireEvent.click(within(card).getByRole("button", { name: "تقرير الطبقة «طبقة خريجي 2027 (تجريبية)»" }));
    const prompt = await screen.findByRole("form", { name: "التحقق بخطوتين" });
    expect(reports().map(c => [c.status, c.code])).toEqual([[403, "STEP_UP_REQUIRED"]]);
    expect(document.body.textContent).not.toContain("طالب تجريبي");
    fireEvent.change(within(prompt).getByRole("textbox"), { target: { value: "123456" } });
    fireEvent.click(within(prompt).getByRole("button", { name: "تأكيد" }));
    const report = await screen.findByRole("region", { name: "تقرير الطبقة" });
    await waitFor(() => expect(report.textContent).toContain("طالب تجريبي 101"));
    expect(reports().map(c => c.status)).toEqual([403, 200]);
    expect(screen.queryByRole("form", { name: "التحقق بخطوتين" })).toBeNull();
  });

  it("a 401 signs the owner out; a layer without active rules says so", async () => {
    const other = (await request(p, p.owner, "/api/owner-bagrut/create", { label: "طبقة بلا قواعد", graduationYear: 2028 }, true)).jsonBody.cohort as Json;
    expect(other.cohortId).toBeTruthy();
    mount();
    const card = await screen.findByRole("listitem", { name: "طبقة بلا قواعد" });
    fireEvent.click(within(card).getByRole("button", { name: "تقرير الطبقة «طبقة بلا قواعد»" }));
    expect(await screen.findByText("لم يفعّل المركّز قواعد لهذه الطبقة بعد، فلا تقرير.")).toBeTruthy();
    p.mem.setJson(ownerSessionName(SID), { ...p.mem.getJson(ownerSessionName(SID)), expiresAtMs: p.clock.t - 1 });
    const first = await screen.findByRole("listitem", { name: "طبقة خريجي 2027 (تجريبية)" });
    fireEvent.click(within(first).getByRole("button", { name: "تقرير الطبقة «طبقة خريجي 2027 (تجريبية)»" }));
    await waitFor(() => expect(onSignedOut).toHaveBeenCalled());
  });
});
