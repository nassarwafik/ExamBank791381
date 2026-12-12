// @vitest-environment happy-dom
/// <reference types="node" />
// BGR42 — «بجروتي+»: reverting a whole import batch (design record §56), the real import screen in front of the REAL handlers on the
// in-memory platform (the synthetic BGR4 workbook, synthetic names only). «تراجع عن هذا الاستيراد» asks for a confirmation first
// («إلغاء» sends nothing), then puts back every value the batch wrote: new changes in the log, none deleted, and a value a teacher
// changed after the import is kept and counted. On a two-person layer the first coordinator only sends a request and the second
// approves it under «الاستيرادات السابقة».
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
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
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

const applied = async () => {
  const grid = await readXlsxWorkbook(BYTES.buffer.slice(BYTES.byteOffset, BYTES.byteOffset + BYTES.byteLength) as ArrayBuffer);
  const pre = (await request(p, p.token[CARMEL], "/api/bagrut-import/preview", { cohortId, grid, sheetClasses: SHEETS })).jsonBody as { batchId: string; reportDigest: string };
  expect((await request(p, p.token[CARMEL], "/api/bagrut-import/apply", { cohortId, batchId: pre.batchId, reportDigest: pre.reportDigest, acceptOtherClass: [], acceptConflicts: [] })).status).toBe(200);
  return pre.batchId;
};
const sources = () => p.mem.names("platform/bagrut/data/" + cohortId + "/changes/").map(n => String((p.mem.getJson(n) as { source?: string }).source || ""));

describe("BGR42 reverting a whole import from the import screen", () => {
  it("asks first; then every value goes back as new changes and the batch shows what was done", async () => {
    const batchId = await applied();
    const before = changes();
    expect(before).toBeGreaterThan(30);
    calls = routeFetch(() => p);
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openImport();
    let past = await screen.findByRole("listitem", { name: /^استيراد / });
    fireEvent.click(within(past).getByRole("button", { name: "تراجع عن هذا الاستيراد" }));
    const ask = within(past).getByRole("group", { name: "تأكيد التراجع عن الاستيراد" });
    expect(ask.textContent).toContain("ما لم تُعدَّل بعده");
    fireEvent.click(within(ask).getByRole("button", { name: "إلغاء" }));
    expect(within(past).queryByRole("group")).toBeNull();
    expect(posts()).toEqual([]);
    fireEvent.click(within(past).getByRole("button", { name: "تراجع عن هذا الاستيراد" }));
    fireEvent.click(within(past).getByRole("button", { name: "تأكيد التراجع" }));
    const done = await screen.findByText(/^تُرُوجع عن الاستيراد: \d+ قيمة أُعيدت كما كانت/, { selector: "p" }, { timeout: 20000 });
    expect(Number(/(\d+) قيمة أُعيدت/.exec(done.textContent || "")![1])).toBe(before);
    expect(posts()).toEqual([["/api/bagrut-import/revert", 200]]);
    expect(changes()).toBe(2 * before);   // nothing deleted: one new change per value put back
    expect(sources().filter(s => s === "revert:import:" + batchId)).toHaveLength(before);
    await waitFor(() => expect(within(screen.getByRole("listitem", { name: /^استيراد / })).queryByRole("button", { name: "تراجع عن هذا الاستيراد" })).toBeNull());
    past = screen.getByRole("listitem", { name: /^استيراد / });
    expect(past.textContent).toContain("تُرُوجع عن الاستيراد:");
  });

  it("on a two-person layer one coordinator asks and the other approves; nothing goes back before", async () => {
    await applied();
    const before = changes();
    expect((await request(p, p.owner, "/api/owner-bagrut/two-person-import", { cohortId, on: true }, true)).status).toBe(200);
    calls = routeFetch(() => p);
    const first = render(<BagrutPage token={p.token[CARMEL]} />);
    await openImport();
    let past = await screen.findByRole("listitem", { name: /^استيراد / });
    fireEvent.click(within(past).getByRole("button", { name: "تراجع عن هذا الاستيراد" }));
    expect(within(past).getByRole("group", { name: "تأكيد التراجع عن الاستيراد" }).textContent).toContain("يوافق مركّز ثانٍ على التراجع");
    fireEvent.click(within(past).getByRole("button", { name: "اطلب التراجع" }));
    expect(await screen.findByText(/^أُرسل طلب التراجع ولم يتغيّر شيء بعد\./, undefined, { timeout: 20000 })).toBeTruthy();
    expect(changes()).toBe(before);
    await waitFor(() => expect(screen.getByRole("listitem", { name: /^استيراد / }).textContent).toContain("طلب تراجع بانتظار موافقة مركّز ثانٍ"));
    past = screen.getByRole("listitem", { name: /^استيراد / });
    expect(past.textContent).toContain("(طلبك)");
    expect(within(past).queryByRole("button", { name: "وافق وتراجع" })).toBeNull();
    expect(within(past).getByRole("button", { name: "اسحب طلب التراجع" })).toBeTruthy();
    first.unmount();
    render(<BagrutPage token={p.token[DANA]} />);
    await openImport();
    past = await screen.findByRole("listitem", { name: /^استيراد / });
    expect(past.textContent).not.toContain("(طلبك)");
    expect(within(past).getByRole("button", { name: "ارفض طلب التراجع" })).toBeTruthy();
    fireEvent.click(within(past).getByRole("button", { name: "وافق وتراجع" }));
    expect((await screen.findByText(/^تُرُوجع عن الاستيراد:/, { selector: "p" }, { timeout: 20000 })).textContent).toContain(before + " قيمة أُعيدت كما كانت");
    expect(changes()).toBe(2 * before);
    expect(posts()).toEqual([["/api/bagrut-import/revert", 202], ["/api/bagrut-import/revert-approve", 200]]);
  });
});
