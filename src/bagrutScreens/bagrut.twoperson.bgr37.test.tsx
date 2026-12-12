// @vitest-environment happy-dom
/// <reference types="node" />
// BGR37 — «بجروتي+»: two-person activation (design record §51), the real rules screen and the owner's card in front of the REAL handlers on
// the in-memory platform (synthetic names only). On a layer where the owner turned it on, a coordinator's «طلب التفعيل» only sends a
// request; he sees it as his and cannot approve it; the second coordinator reads its effect and approves it, and only then the layer
// uses the set. The owner's card turns it on only with two coordinators.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import OwnerBagrut from "../owner/OwnerBagrut";
import { base32Decode, fx, request, routeFetch, totpAt, type Call, type Platform } from "./testing/bagrutServer";

const { CARMEL, DANA, NAMES } = fx;
let p: Platform, cohortId: string, first: string, second: string, calls: Call[] = [];

async function danaCoordinates() {
  const code = (await request(p, p.owner, "/api/owner-bagrut/add-coordinator", { cohortId, accountId: DANA }, true)).jsonBody.enrolmentCode as string;
  const start = await request(p, p.token[DANA], "/api/bagrut-mfa/enrol-start", { enrolmentCode: code });
  expect((await request(p, p.token[DANA], "/api/bagrut-mfa/enrol-confirm", { code: totpAt(base32Decode(String(start.jsonBody.secret)), p.clock.t) })).status).toBe(200);
}
const activeId = () => (p.mem.getJson("platform/bagrut/data/" + cohortId + "/settings.json") as { ruleSetId: string }).ruleSetId;
const openRules = async () => { fireEvent.click(await screen.findByRole("tab", { name: "القواعد والمواعيد" })); };
const posts = () => calls.filter(c => c.method === "POST").map(c => [c.path, c.status]);

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  first = await fx.activateSeedRules(p, cohortId);
  const created = (await request(p, p.token[CARMEL], "/api/bagrut-rules/draft-create", { cohortId, fromRuleSetId: first })).jsonBody.ruleSet as { ruleSetId: string; rev: number };
  expect((await request(p, p.token[CARMEL], "/api/bagrut-rules/publish", { cohortId, ruleSetId: created.ruleSetId, expectedRev: created.rev })).status).toBe(200);
  second = created.ruleSetId;
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

describe("BGR37 the rules screen on a two-person layer", () => {
  it("one coordinator sends a request and cannot approve it; the other reads its effect and approves; only then the layer changes", async () => {
    await danaCoordinates();
    expect((await request(p, p.owner, "/api/owner-bagrut/two-person", { cohortId, on: true }, true)).status).toBe(200);
    calls = routeFetch(() => p);

    render(<BagrutPage token={p.token[CARMEL]} />);
    await openRules();
    fireEvent.click(await screen.findByRole("button", { name: /^طلب تفعيل «/ }));
    const ask = await screen.findByRole("dialog", { name: "طلب تفعيل مجموعة القواعد" });
    expect(ask.textContent).toContain("يحتاج موافقة مركّز آخر خلال 72 ساعة");
    fireEvent.click(within(ask).getByRole("button", { name: "إرسال الطلب" }));
    expect(await screen.findByText("أُرسل طلب التفعيل. تُفعَّل المجموعة حين يوافق مركّز آخر في الطبقة.")).toBeTruthy();
    const mine = await screen.findByRole("region", { name: "طلب تفعيل بانتظار الموافقة" });
    expect(mine.textContent).toContain("طلبتَه أنت");
    expect(within(mine).queryByRole("button", { name: "موافقة وتفعيل" })).toBeNull();
    expect(within(mine).getByRole("button", { name: "سحب الطلب" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^طلب تفعيل «/ })).toBeNull();   // one open request at a time
    expect(activeId()).toBe(first);
    expect(posts()).toEqual([["/api/bagrut-rules/impact", 200], ["/api/bagrut-rules/activate", 202]]);
    cleanup();

    calls = routeFetch(() => p);
    render(<BagrutPage token={p.token[DANA]} />);
    await openRules();
    const theirs = await screen.findByRole("region", { name: "طلب تفعيل بانتظار الموافقة" });
    expect(theirs.textContent).toContain("طلبه مركّز آخر");
    expect(theirs.textContent).not.toContain(NAMES[CARMEL]);
    fireEvent.click(within(theirs).getByRole("button", { name: "موافقة وتفعيل" }));
    const approve = await screen.findByRole("dialog", { name: "الموافقة على طلب التفعيل" });
    fireEvent.click(within(approve).getByRole("button", { name: "موافقة وتفعيل" }));
    expect(await screen.findByText("وافقتَ على الطلب، فُعِّلت المجموعة.")).toBeTruthy();
    expect(activeId()).toBe(second);
    expect(posts()).toEqual([["/api/bagrut-rules/impact", 200], ["/api/bagrut-rules/approve", 200]]);
  });

  it("the other coordinator declines it: the request is gone and the layer keeps its rules", async () => {
    await danaCoordinates();
    await request(p, p.owner, "/api/owner-bagrut/two-person", { cohortId, on: true }, true);
    const rev = (await request(p, p.token[CARMEL], "/api/bagrut-rules?cohortId=" + cohortId + "&scope=layer")).jsonBody.settings as { rev: number };
    expect((await request(p, p.token[CARMEL], "/api/bagrut-rules/activate", { cohortId, ruleSetId: second, expectedRev: rev.rev })).status).toBe(202);
    calls = routeFetch(() => p);
    render(<BagrutPage token={p.token[DANA]} />);
    await openRules();
    fireEvent.click(within(await screen.findByRole("region", { name: "طلب تفعيل بانتظار الموافقة" })).getByRole("button", { name: "رفض الطلب" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "رفض طلب التفعيل" })).getByRole("button", { name: "رفض الطلب" }));
    expect(await screen.findByText("أُزيل طلب التفعيل.")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("region", { name: "طلب تفعيل بانتظار الموافقة" })).toBeNull());   // the screen reads the layer again
    expect([activeId(), posts()]).toEqual([first, [["/api/bagrut-rules/cancel", 200]]]);
  });
});

describe("BGR37 the owner's card", () => {
  it("turned on only with two coordinators, then off again", async () => {
    calls = routeFetch(() => p);
    const routed = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/owner-teachers" || url === "/api/owner-schools") return { ok: true, status: 200, json: async () => ({ ok: true, teachers: [], schools: [] }), headers: new Headers() } as unknown as Response;
      return routed(input, init);
    }) as typeof fetch;
    const name = ((await fx.own(p, "", {})).jsonBody.cohorts as Array<{ cohortId: string; label: string }>).find(c => c.cohortId === cohortId)!.label;
    const first = render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    let card = await screen.findByRole("listitem", { name });
    expect((within(card).getByRole("button", { name: "تشغيل الموافقة الثانية في «" + name + "»" }) as HTMLButtonElement).disabled).toBe(true);
    expect(card.textContent).toContain("تحتاج مركّزَين على الأقل.");
    first.unmount();

    await danaCoordinates();
    render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    card = await screen.findByRole("listitem", { name });
    fireEvent.click(within(card).getByRole("button", { name: "تشغيل الموافقة الثانية في «" + name + "»" }));
    expect(await screen.findByText("صار تفعيل القواعد في الطبقة يحتاج موافقة مركّز ثانٍ.")).toBeTruthy();
    card = await screen.findByRole("listitem", { name });
    fireEvent.click(await within(card).findByRole("button", { name: "إيقاف الموافقة الثانية في «" + name + "»" }));
    expect(await screen.findByText("صار مركّز واحد يفعّل القواعد في الطبقة.")).toBeTruthy();
    expect(posts().filter(([path]) => String(path).includes("two-person"))).toEqual([["/api/owner-bagrut/two-person", 200], ["/api/owner-bagrut/two-person", 200]]);
  });
});
