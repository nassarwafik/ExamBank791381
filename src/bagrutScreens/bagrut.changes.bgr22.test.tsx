// @vitest-environment happy-dom
/// <reference types="node" />
// BGR22 — «آخر التغييرات» on the screen (docs/enterprise-bagrut-bgr-plan.md §36): the half-minute refresh asks «changed since the
// newest change shown?» and keeps the list when the answer is «unchanged»; a new change still appears on the next refresh; «عرض الأقدم»
// adds the older page. Real handlers behind the fetch, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, act } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import { MINUTE, enterGrade, fx, routeFetch, type Json, type Platform } from "./testing/bagrutServer";

const { ALIA, BASIL, CARMEL, NAMES } = fx;
const INVERT_BASE = 9999999999999;
const S102 = "طالب تجريبي 102";

let p: Platform, cohortId: string;
/** Every feed request the screen sent: its query and the server's answer. */
let feeds: { q: URLSearchParams; body: Json }[] = [];

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  routeFetch(() => p);
  feeds = [];
  const routed = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const r = await routed(input, init);   // the routed reply parses again on every json(): reading it here leaves it to the screen
    const url = String(input);
    if (url.startsWith("/api/bagrut-history?")) { const body = (await r.json()) as Json; feeds.push({ q: new URL(url, "http://x").searchParams, body }); }
    return r;
  }) as typeof fetch;
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const openTab = async (name: string) => { fireEvent.click(await screen.findByRole("tab", { name })); };
const lastFeed = () => feeds[feeds.length - 1];
/** A change document as the records library writes it — straight to storage (synthetic history of another class's student). */
function plantChange(studentId: string, atMs: number, n: number) {
  const changeId = "ch_" + n.toString(16).padStart(16, "0");
  const key = String(INVERT_BASE - atMs).padStart(13, "0") + "-" + changeId;
  p.mem.setJson("platform/bagrut/data/" + cohortId + "/changes/" + key + ".json", { schemaVersion: 1, changeId, key, cohortId, studentId, kind: "grade.set", questionnaire: "history.ext1", attemptId: "at_" + n.toString(16).padStart(12, "0"), before: null, after: { status: "graded", exam: 60 }, baseRev: 0, actor: BASIL, actorName: NAMES[BASIL], at: new Date(atMs).toISOString(), source: "manual" });
  return key;
}

describe("BGR22 the open feed's refresh", () => {
  it("sends the newest change shown, keeps the list on «unchanged», and still shows a new change on the next refresh", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const first = await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 80);
    expect((first.jsonBody.results as Json[])[0]).toMatchObject({ ok: true });
    p.clock.t += 2 * MINUTE;
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("آخر التغييرات");
    const feed = await screen.findByRole("region", { name: "آخر التغييرات" });
    expect(within(feed).getAllByRole("row")).toHaveLength(2);
    const shownKey = (feeds[0].body as { newest: string }).newest;
    expect(shownKey).toMatch(/^\d{13}-ch_[0-9a-f]{16}$/);

    await act(async () => { await vi.advanceTimersByTimeAsync(31e3); });
    expect(lastFeed().q.get("since")).toBe(shownKey);
    expect(lastFeed().body).toEqual({ ok: true, via: "layer", unchanged: true, newest: shownKey });
    expect(within(screen.getByRole("region", { name: "آخر التغييرات" })).getAllByRole("row")).toHaveLength(2);

    p.clock.t += 5 * MINUTE;
    await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s102", "history.alt", 71);
    await act(async () => { await vi.advanceTimersByTimeAsync(31e3); });
    const after = screen.getByRole("region", { name: "آخر التغييرات" });
    expect(within(after).getAllByRole("row")).toHaveLength(3);
    expect(within(within(after).getAllByRole("row")[1]).getByText(S102)).toBeTruthy();
  });

  it("«تحديث الآن» reads the whole first page (no «since»)", async () => {
    await enterGrade(p, ALIA, cohortId, { scope: "homeroom", classId: "cA" }, "s101", "history.ext1", 80);
    p.clock.t += 2 * MINUTE;
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("آخر التغييرات");
    await screen.findByRole("region", { name: "آخر التغييرات" });
    const before = feeds.length;
    fireEvent.click(screen.getByRole("button", { name: "تحديث الآن" }));
    await vi.waitFor(() => expect(feeds.length).toBe(before + 1));
    expect(lastFeed().q.has("since")).toBe(false);
    expect(lastFeed().body).toMatchObject({ ok: true, changes: [expect.objectContaining({ studentId: "s101" })] });
  });
});

describe("BGR22 «عرض الأقدم»", () => {
  it("adds the next older page under the first, then disappears at the end of the history", async () => {
    for (let i = 0; i < 130; i++) plantChange("s201", p.clock.t - (i + 10) * MINUTE, i + 1);
    render(<BagrutPage token={p.token[CARMEL]} />);
    await openTab("آخر التغييرات");
    const feed = await screen.findByRole("region", { name: "آخر التغييرات" });
    expect(within(feed).getAllByRole("row")).toHaveLength(101);                    // the header and the newest 100
    fireEvent.click(screen.getByRole("button", { name: "عرض الأقدم" }));
    await vi.waitFor(() => expect(within(screen.getByRole("region", { name: "آخر التغييرات" })).getAllByRole("row")).toHaveLength(131));
    expect(lastFeed().q.get("after")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "عرض الأقدم" })).toBeNull();
  });
});
