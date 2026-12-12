// @vitest-environment happy-dom
/// <reference types="node" />
// BGR41 — «بجروتي+»: two-person import (design record §55), the real import screen in front of the REAL handlers on the in-memory platform
// (the synthetic BGR4 workbook, synthetic names only). On a layer where the owner turned it on, a coordinator's «اطلب تطبيق الاستيراد»
// only sends a request (nothing of a student is written); he sees it as his, cannot approve it and can withdraw it; the second
// coordinator sees it under «الاستيرادات السابقة» and approves it, and only then the grades are written.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import OwnerBagrut from "../owner/OwnerBagrut";
import { readXlsxWorkbook } from "../reports/xlsxRead";
import { base32Decode, fx, request, routeFetch, totpAt, type Call, type Platform } from "./testing/bagrutServer";

const { ALIA, BASIL, CARMEL, DANA } = fx;
const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "api", "tests", "fixtures", "bagrut");
const expected = JSON.parse(readFileSync(join(FIXTURES, "expected.json"), "utf8")) as { students: Array<{ identity: string; sheet: string }> };
const BYTES = readFileSync(join(FIXTURES, "sample-class-workbook.xlsx"));
const SHEETS: Record<string, string> = { "יב 01": "cA", "יב 02": "cB", "יב 03": "cC" };
const NOBODY = "000000136", OUTSIDE = "000000135", MOVED = "000000113";
const userIdOf = (identity: string) => "u" + identity.slice(-3);
let p: Platform, cohortId: string, calls: Call[] = [];
const posts = () => calls.filter(c => c.method === "POST").map(c => [c.path, c.status]);
const changes = () => p.mem.names("platform/bagrut/data/" + cohortId + "/changes/").length;
const openImport = async () => { fireEvent.click(await screen.findByRole("tab", { name: "الاستيراد من Excel" })); };

beforeEach(async () => {
  p = fx.platform();
  const { studentCodeHash } = createRequire(import.meta.url)("../../api/src/lib/student-auth.js") as { studentCodeHash: (code: string) => string };
  p.mem.setJson("platform/classes/cC.json", { schemaVersion: 1, classId: "cC", name: "يب 03 تجريبي", ownerId: BASIL, studentIds: [] });
  p.mem.setJson("platform/classes/cOut.json", { schemaVersion: 1, classId: "cOut", name: "صف خارج الطبقة", ownerId: ALIA, studentIds: [] });
  const byClass: Record<string, string[]> = { cA: [], cB: [], cC: [], cOut: [] };
  const seen = new Set<string>();
  for (const s of expected.students) {
    if (seen.has(s.identity) || s.identity === NOBODY) continue;
    seen.add(s.identity);
    const classId = s.identity === OUTSIDE ? "cOut" : s.identity === MOVED ? "cA" : SHEETS[s.sheet];
    const userId = userIdOf(s.identity), ownerId = classId === "cA" || classId === "cOut" ? ALIA : BASIL;
    p.mem.setJson("platform/users/" + userId + ".json", { schemaVersion: 3, role: "student", userId, displayName: "حساب " + userId, classId, ownerId, identityNumber: s.identity, code: s.identity });
    p.mem.setJson("platform/auth/" + studentCodeHash(s.identity) + ".json", { userId });
    byClass[classId].push(userId);
  }
  for (const [classId, ids] of Object.entries(byClass)) p.mem.setJson("platform/classes/" + classId + ".json", { ...(p.mem.getJson("platform/classes/" + classId + ".json") as object), studentIds: ids });
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  expect((await fx.own(p, "add-homeroom", { cohortId, classId: "cC" })).status).toBe(200);
  await fx.activateSeedRules(p, cohortId);
  const code = (await request(p, p.owner, "/api/owner-bagrut/add-coordinator", { cohortId, accountId: DANA }, true)).jsonBody.enrolmentCode as string;
  const start = await request(p, p.token[DANA], "/api/bagrut-mfa/enrol-start", { enrolmentCode: code });
  expect((await request(p, p.token[DANA], "/api/bagrut-mfa/enrol-confirm", { code: totpAt(base32Decode(String(start.jsonBody.secret)), p.clock.t) })).status).toBe(200);
  expect((await request(p, p.owner, "/api/owner-bagrut/two-person-import", { cohortId, on: true }, true)).status).toBe(200);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

describe("BGR41 the import screen on a two-person layer", () => {
  it("one coordinator only sends a request and can withdraw it; nothing of a student is written", async () => {
    calls = routeFetch(() => p);
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openImport();
    const file = new File([new Uint8Array(BYTES)], "sample-class-workbook.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    fireEvent.change(await screen.findByLabelText("اختيار ملف Excel"), { target: { files: [file] } });
    await screen.findByText(/^الملف:/, undefined, { timeout: 20000 });
    for (const [sheet, classId] of Object.entries(SHEETS)) fireEvent.change(screen.getByLabelText("صف الورقة «" + sheet + "»"), { target: { value: classId } });
    fireEvent.click(screen.getByRole("button", { name: "معاينة" }));
    await screen.findByRole("heading", { name: "3. التقرير قبل الاستيراد" }, { timeout: 20000 });
    expect(screen.getByText("في هذه الطبقة يوافق مركّز ثانٍ على تطبيق الاستيراد قبل أن يُكتب شيء.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^اطلب تطبيق الاستيراد \(\d+ طالب\)$/ }));
    expect((await screen.findByText(/^أُرسل طلب التطبيق ولم يُستورد شيء بعد\./, undefined, { timeout: 20000 })).textContent).toContain("بانتظار موافقة مركّز ثانٍ");
    expect(changes()).toBe(0);
    const past = await screen.findByRole("listitem", { name: /^استيراد / });
    expect(past.textContent).toContain("(طلبك)");
    expect(within(past).queryByRole("button", { name: "وافق وطبّق" })).toBeNull();
    fireEvent.click(within(past).getByRole("button", { name: "اسحب الطلب" }));
    await waitFor(() => expect(within(screen.getByRole("listitem", { name: /^استيراد / })).queryByRole("button")).toBeNull());   // read again
    expect(posts()).toEqual([["/api/bagrut-import/preview", 200], ["/api/bagrut-import/apply", 202], ["/api/bagrut-import/cancel", 200]]);
    expect(changes()).toBe(0);
  });

  it("the other coordinator sees the request and approves it: only then the grades are written", async () => {
    const grid = await readXlsxWorkbook(BYTES.buffer.slice(BYTES.byteOffset, BYTES.byteOffset + BYTES.byteLength) as ArrayBuffer);
    const pre = (await request(p, p.token[CARMEL], "/api/bagrut-import/preview", { cohortId, grid, sheetClasses: SHEETS })).jsonBody as { batchId: string; reportDigest: string };
    expect((await request(p, p.token[CARMEL], "/api/bagrut-import/apply", { cohortId, batchId: pre.batchId, reportDigest: pre.reportDigest, acceptOtherClass: [], acceptConflicts: [] })).status).toBe(202);
    expect(changes()).toBe(0);
    calls = routeFetch(() => p);
    render(<BagrutPage token={p.token[DANA]} />);
    await openImport();
    const past = await screen.findByRole("listitem", { name: /^استيراد / });
    expect(past.textContent).toMatch(/بانتظار موافقة مركّز ثانٍ حتى .+: 34 طالب\./);
    expect(past.textContent).not.toContain("(طلبك)");
    fireEvent.click(within(past).getByRole("button", { name: "وافق وطبّق" }));
    expect((await screen.findByText(/^طُبِّق الاستيراد:/, undefined, { timeout: 20000 })).textContent).toContain("طالب تغيّرت علاماته");
    expect(changes()).toBeGreaterThan(30);
    expect(posts()).toEqual([["/api/bagrut-import/approve", 200]]);
  });
});

describe("BGR41 the owner's card", () => {
  it("the import's second approval is its own switch: off, then on again; the activation's switch is untouched", async () => {
    calls = routeFetch(() => p);
    const routed = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/owner-teachers" || url === "/api/owner-schools") return { ok: true, status: 200, json: async () => ({ ok: true, teachers: [], schools: [] }), headers: new Headers() } as unknown as Response;
      return routed(input, init);
    }) as typeof fetch;
    const name = ((await fx.own(p, "", {})).jsonBody.cohorts as Array<{ cohortId: string; label: string }>).find(c => c.cohortId === cohortId)!.label;
    render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    let card = await screen.findByRole("listitem", { name });
    expect(card.textContent).toContain("مفعّلة: يطلب مركّز تطبيق استيراد بعد معاينته");
    expect(within(card).getByRole("button", { name: "تشغيل الموافقة الثانية في «" + name + "»" })).toBeTruthy();   // the activation's: still off
    fireEvent.click(within(card).getByRole("button", { name: "إيقاف الموافقة الثانية على الاستيراد في «" + name + "»" }));
    expect(await screen.findByText("صار مركّز واحد يطبّق الاستيراد في الطبقة.")).toBeTruthy();
    card = await screen.findByRole("listitem", { name });
    fireEvent.click(await within(card).findByRole("button", { name: "تشغيل الموافقة الثانية على الاستيراد في «" + name + "»" }));
    expect(await screen.findByText("صار تطبيق الاستيراد في الطبقة يحتاج موافقة مركّز ثانٍ.")).toBeTruthy();
    expect(posts()).toEqual([["/api/owner-bagrut/two-person-import", 200], ["/api/owner-bagrut/two-person-import", 200]]);
  });
});
