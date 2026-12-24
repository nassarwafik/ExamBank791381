// @vitest-environment happy-dom
// BGR61 — «بجروتي+»: who lacks a permission is told what and where (design record §68). The real screens in front of the REAL handlers on
// the in-memory platform, synthetic names only.
import { createRequire } from "node:module";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import OwnerBagrut from "../owner/OwnerBagrut";
import { fx, request, routeFetch, type Call, type Platform } from "./testing/bagrutServer";

const { CARMEL } = fx;
const load = createRequire(import.meta.url);
const { ACCESS_CONTROL_DOC } = load("../../api/src/lib/access/access-mode.js") as { ACCESS_CONTROL_DOC: string };
const { buildRevision } = load("../../api/src/lib/access/revisions.js") as { buildRevision: (x: Record<string, unknown>) => { revision: { revisionId: string } } };
let p: Platform, cohortId: string, calls: Call[] = [];
const mode = (m: string) => p.mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: m });
const give = (accountId: string, presetId: string, presetVersion: number) => {
  const { revision } = buildRevision({ accountId, presetId, presetVersion, createdBy: "owner:own_0011223344556677" });
  p.mem.setJson("platform/access/revisions/" + revision.revisionId + ".json", revision);
  const doc = "platform/auth/teachers/" + accountId + ".json", name = p.mem.getJson(doc) ? doc : p.mem.names("platform/").find(n => n.endsWith(accountId + ".json") && (p.mem.getJson(n) as { role?: string }).role === "teacher")!;
  p.mem.setJson(name, { ...p.mem.getJson(name), accessRevisionId: revision.revisionId, accessPreset: { id: presetId, version: presetVersion } });
};
const coordinatorRow = async () => within(await screen.findByRole("list", { name: /^مركّزو / })).getByRole("listitem");

beforeEach(async () => { p = fx.platform(); ({ cohortId } = await fx.cohortWithCoordinator(p)); calls = routeFetch(() => p); });
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); });

describe("BGR61 the coordinator's screen", () => {
  it("the owner opened the building but the account lacks the permission: it says which, and asks nothing of the building", async () => {
    await request(p, p.owner, "/api/owner-bagrut/coordinator-build", { cohortId, on: true }, true);
    give(CARMEL, "bagrut-homeroom-teacher", 4); mode("enforce");
    render(<BagrutPage token={p.token[CARMEL]} />);
    fireEvent.click(await screen.findByRole("tab", { name: "بناء الطبقة" }));
    expect(await screen.findByText(/^أن يضيف لحسابك صلاحية/)).toBeTruthy();
    expect(screen.queryByText(/^أن يشغّل البناء/)).toBeNull();
    expect(screen.getByText(/^تنقص حسابك صلاحيات/).textContent).toContain("«استيراد علامات البجروت من Excel»");
    expect(calls.some(c => c.path.startsWith("/api/bagrut-build"))).toBe(false);
  });
  it("an empty layer opens on the explanation; an archived one has no building; a full account is told nothing", async () => {
    for (const classId of ["cA", "cB"]) await fx.own(p, "remove-homeroom", { cohortId, classId });
    render(<BagrutPage token={p.token[CARMEL]} />);
    expect(await screen.findByText(/^أن يشغّل البناء لهذه الطبقة/)).toBeTruthy();
    expect(screen.queryByText(/^أن يضيف لحسابك صلاحية/)).toBeNull();
    expect(screen.queryByText(/^تنقص حسابك صلاحيات/)).toBeNull();
    cleanup();
    await fx.own(p, "archive", { cohortId });
    render(<BagrutPage token={p.token[CARMEL]} />);
    await screen.findByRole("tab", { name: "لوحة الطبقة" });
    expect(screen.queryByRole("tab", { name: "بناء الطبقة" })).toBeNull();
  });
});

describe("BGR61 the owner's card", () => {
  it("names what the coordinator's account lacks, when it is refused, and links to his page", async () => {
    give(CARMEL, "bagrut-homeroom-teacher", 4); mode("enforce");
    render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    const note = within(await coordinatorRow()).getByRole("note");
    expect(note.textContent).toContain("«أوزان البجروت ومساراته ومواعيد امتحاناته»");
    expect(note.textContent).toContain("يُرفض عنده الآن");
    expect(within(note).getByRole("link").getAttribute("href")).toBe("#/owner/teachers/" + CARMEL);
    cleanup(); mode("observe");
    render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    expect(within(await coordinatorRow()).getByRole("note").textContent).toContain("لا يُرفض شيء الآن");
  });
  it("a complete account has no note; one that cannot be read says so", async () => {
    give(CARMEL, "bagrut-layer-coordinator", 3); mode("enforce");
    render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    expect(within(await coordinatorRow()).queryByRole("note")).toBeNull();
    cleanup();
    for (const n of p.mem.names("platform/access/revisions/")) p.mem.setJson(n, { broken: true });
    (load("../../api/src/lib/access/revisions.js") as { resetRevisionCache: () => void }).resetRevisionCache();
    render(<OwnerBagrut token={p.owner} onSignedOut={() => {}} />);
    expect(within(await coordinatorRow()).getByRole("note").textContent).toContain("تعذّر التحقق من صلاحيات هذا الحساب");
  });
});
