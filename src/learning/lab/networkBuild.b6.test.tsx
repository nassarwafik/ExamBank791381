// @vitest-environment happy-dom
// B6 (docs/enterprise-student-book-drafts-b6.md) — the «ابنِ الشبكة» exercise's draft: the student's own in a student's book (the opaque
// owner the Reader hands over), none without a readable student or in an exam's host, the device-wide one in a teacher's book only;
// the folding of an `afterQuestions` exercise follows the learner's OWN draft; «تحقّق من شبكتي» sends what it always sent. Synthetic ids.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act, waitFor, within } from "@testing-library/react";
import NetworkBuildActivity from "./NetworkBuildActivity";
import AssessmentActivityHost from "../../AssessmentActivityHost";
import { assessmentActivityRegistry, toActivityBlock } from "../../assessmentActivity";
import { createActivityRegistry, type ActivityCheck, type LearningActivityProps } from "../activities/engine";
import { networkBuildDraftKey } from "./labConfig";
import { deviceDataOwner, networkBuildDraftKeyOf } from "../../student/deviceData";

const OA = deviceDataOwner("student-a"), OB = deviceDataOwner("student-b");
const ID = "nb-b6";
const DEVICE = networkBuildDraftKey(ID), KEY_A = networkBuildDraftKeyOf(OA, ID), KEY_B = networkBuildDraftKeyOf(OB, ID);
const SLOW = { timeout: 8000 };
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: HTMLElement) => { fireEvent.click(el); await tick(); };
const block = (afterQuestions = false) => ({ id: ID, type: "simulation", origin: "teacher-enrichment", simulationType: "network-build", version: 1, title: "ابنِ الشبكة: تجربة",
  ...(afterQuestions ? { afterQuestions: true } : {}),
  config: { task: { intro: "ابنِ سويتشًا وحاسوبًا.", goals: [{ id: "sw", label: "في الشبكة سويتش SW1" }], kinds: ["switch", "pc"] } } }) as unknown as LearningActivityProps["block"];
/** A network as the exercise's lab writes it: `n` PCs. */
const network = (n: number) => JSON.stringify({ format: "tadris-network-lab", version: 1,
  config: { v: 2, devices: Array.from({ length: n }, (_, i) => ({ id: "pc" + (i + 1), kind: "pc", label: "PC" + (i + 1), x: 0.2 + 0.1 * i, y: 0.5 })), links: [] }, actions: [] });
const props = (owner: string | undefined, extra: Partial<LearningActivityProps> = {}, afterQuestions = false) =>
  ({ block: block(afterQuestions), courseId: "791381", reducedMotion: true, fullscreen: false, commands: { reset: 0, replay: 0 }, emit: vi.fn(),
    ...(owner === undefined ? {} : { bookDraftOwner: owner }), ...extra }) as LearningActivityProps;
const lab = () => screen.getByTestId("network-lab");
const devices = () => (within(lab()).queryByTestId("network-lab-devices")?.querySelectorAll("li").length ?? 0);
const addPc = () => click(within(lab()).getByRole("button", { name: "+ حاسوب" }));
const folded = () => screen.queryByTestId("network-build-after-questions") !== null;

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

describe("B6 — an «ابنِ الشبكة» exercise keeps the learner's own draft", () => {
  it("a student's owner: the student's own network — never the device-wide draft or another student's — and it stays theirs", async () => {
    localStorage.setItem(DEVICE, network(3));
    localStorage.setItem(KEY_B, network(2));
    render(<NetworkBuildActivity {...props(OA)} />);
    await screen.findByTestId("network-lab", {}, SLOW); await tick();
    expect(devices()).toBe(0);
    await addPc();
    expect(JSON.parse(localStorage.getItem(KEY_A)!).config.devices).toHaveLength(1);
    expect(localStorage.getItem(DEVICE)).toBe(network(3));
    expect(localStorage.getItem(KEY_B)).toBe(network(2));
    cleanup();
    render(<NetworkBuildActivity {...props(OA)} />);
    await screen.findByTestId("network-lab", {}, SLOW); await tick();
    expect(devices()).toBe(1);
  });
  it("\"\" (no readable student, an exam's host) or anything that is not an opaque owner: none kept, none read", async () => {
    for (const owner of ["", "student-a", " "]) {
      localStorage.setItem(DEVICE, network(3));
      localStorage.setItem(KEY_A, network(2));
      const { unmount } = render(<NetworkBuildActivity {...props(owner)} />);
      await screen.findByTestId("network-lab", {}, SLOW); await tick();
      expect(devices()).toBe(0);
      expect(screen.queryByTestId("network-lab-draft")).toBeNull();
      await addPc();
      unmount();
      expect(Object.keys(localStorage).sort()).toEqual([DEVICE, KEY_A].sort());
      expect(localStorage.getItem(DEVICE)).toBe(network(3));
      expect(localStorage.getItem(KEY_A)).toBe(network(2));
      localStorage.clear();
    }
  });
  it("PIN: no owner (a teacher's book): the device-wide draft, as before B6", async () => {
    localStorage.setItem(DEVICE, network(2));
    render(<NetworkBuildActivity {...props(undefined)} />);
    await screen.findByTestId("network-lab", {}, SLOW); await tick();
    expect(devices()).toBe(2);
    await addPc();
    expect(JSON.parse(localStorage.getItem(DEVICE)!).config.devices).toHaveLength(3);
    expect(Object.keys(localStorage)).toEqual([DEVICE]);
  });
  it("the owner changes while the exercise is open (another student, same tab): it reopens with that student's draft, never carrying A's", async () => {
    localStorage.setItem(KEY_B, network(1));
    const r = render(<NetworkBuildActivity {...props(OA)} />);
    await screen.findByTestId("network-lab", {}, SLOW); await tick();
    await addPc(); await addPc();
    r.rerender(<NetworkBuildActivity {...props(OB)} />);
    await tick();
    expect(devices()).toBe(1);
    await addPc();
    expect(JSON.parse(localStorage.getItem(KEY_B)!).config.devices).toHaveLength(2);
    expect(JSON.parse(localStorage.getItem(KEY_A)!).config.devices).toHaveLength(2);
  });
});

describe("B6 — an `afterQuestions` exercise unfolds for the learner's OWN draft only", () => {
  it("A's own draft opens it directly; B, the device-wide draft and \"\" leave it folded", async () => {
    localStorage.setItem(KEY_A, network(2));
    localStorage.setItem(DEVICE, network(3));
    for (const [owner, open] of [[OA, true], [OB, false], ["", false]] as const) {
      const { unmount } = render(<NetworkBuildActivity {...props(owner, {}, true)} />);
      expect(folded()).toBe(!open);
      if (open) { await screen.findByTestId("network-lab", {}, SLOW); await tick(); expect(devices()).toBe(2); }
      unmount();
    }
    // the teacher's book (no owner) as before: the device-wide draft opens it
    render(<NetworkBuildActivity {...props(undefined, {}, true)} />);
    expect(folded()).toBe(false);
  });
  it("B, folded, opens it with «افتح التمرين» and starts from an empty network", async () => {
    localStorage.setItem(KEY_A, network(2));
    render(<NetworkBuildActivity {...props(OB, {}, true)} />);
    await click(screen.getByRole("button", { name: "افتح التمرين" }));
    await screen.findByTestId("network-lab", {}, SLOW); await tick();
    expect(devices()).toBe(0);
  });
});

describe("B6 — «تحقّق من شبكتي» sends the learner's own network, in the request shape it always had", () => {
  it("PIN: the check receives exactly { kind, config, actions } of the network on screen (B's own, never A's)", async () => {
    localStorage.setItem(KEY_A, network(3));
    const check = vi.fn<ActivityCheck>().mockResolvedValue({ correct: false, parts: { sw: false } });
    render(<NetworkBuildActivity {...props(OB, { check })} />);
    await screen.findByTestId("network-lab", {}, SLOW); await tick();
    await addPc();
    await click(screen.getByRole("button", { name: "تحقّق من شبكتي" }));
    await waitFor(() => expect(check).toHaveBeenCalledTimes(1));
    const sent = check.mock.calls[0][0] as { kind: string; config: { devices: { kind: string }[] }; actions: unknown[] };
    expect(Object.keys(sent).sort()).toEqual(["actions", "config", "kind"]);
    expect(sent.kind).toBe("network-build");
    expect(sent.config.devices.map(d => d.kind)).toEqual(["pc"]);
    expect(sent.actions).toEqual([]);
  });
});

describe("B6 — an exam's activity host keeps and reads no activity draft", () => {
  it("PIN: «ابنِ الشبكة» is not an exam-safe activity: the exam's registry never resolves it", () => {
    expect(assessmentActivityRegistry.resolve(toActivityBlock({ id: "x1", kind: "simulation", key: "network-build", version: 1 }))).toBeUndefined();
  });
  it("even with «ابنِ الشبكة» in its registry (it is not exam-safe: a test registry), the exercise reads no draft and keeps none", async () => {
    localStorage.setItem(networkBuildDraftKey("x1"), network(3));
    localStorage.setItem(networkBuildDraftKeyOf(OA, "x1"), network(2));
    const before = Object.keys(localStorage).sort().map(k => k + "=" + localStorage.getItem(k)).join("\n");
    const registry = createActivityRegistry([{ kind: "simulation", key: "network-build", versions: [1], load: () => import("./NetworkBuildActivity"), capabilities: { interactive: true } }]);
    render(<AssessmentActivityHost descriptor={{ id: "x1", kind: "simulation", key: "network-build", version: 1, title: "ابنِ",
      config: { task: { intro: "ابنِ.", goals: [{ id: "sw", label: "سويتش" }], kinds: ["switch", "pc"] } } }} registry={registry} />);
    await screen.findByTestId("network-lab", {}, SLOW); await tick();
    expect(devices()).toBe(0);
    await addPc();
    expect(Object.keys(localStorage).sort().map(k => k + "=" + localStorage.getItem(k)).join("\n")).toBe(before);
  });
});

describe("B6 Review Fix 1 — the exercise's screen state follows the draft name, even without a remount by the host", () => {
  it("an `afterQuestions` exercise A opened (A's own draft) folds again when the owner becomes B's", async () => {
    localStorage.setItem(KEY_A, network(2));
    const r = render(<NetworkBuildActivity {...props(OA, {}, true)} />);
    expect(folded()).toBe(false);
    await screen.findByTestId("network-lab", {}, SLOW); await tick();
    r.rerender(<NetworkBuildActivity {...props(OB, {}, true)} />);
    await tick();
    expect(folded()).toBe(true);
    expect(screen.queryByTestId("network-lab")).toBeNull();
  });
  it("A opened it with «افتح التمرين» (no draft yet): B is asked to open it again", async () => {
    const r = render(<NetworkBuildActivity {...props(OA, {}, true)} />);
    await click(screen.getByRole("button", { name: "افتح التمرين" }));
    expect(folded()).toBe(false);
    r.rerender(<NetworkBuildActivity {...props(OB, {}, true)} />);
    await tick();
    expect(folded()).toBe(true);
  });
});

describe("B6 Review Fix 2 — a reset, then another student in the same tab (re-review survivor N7)", () => {
  it("B starts from B's own draft (not emptied as a fresh reset), and A's draft is left as A last built it", async () => {
    const at = (reset: number) => ({ commands: { reset, replay: 0 } });
    localStorage.setItem(KEY_B, network(1));
    const r = render(<NetworkBuildActivity {...props(OA, at(0))} />);
    await screen.findByTestId("network-lab", {}, SLOW); await tick();
    await addPc();
    r.rerender(<NetworkBuildActivity {...props(OA, at(1))} />);              // A resets the exercise: A's lab is emptied
    await tick(50);
    expect(devices()).toBe(0);
    await addPc();                                                             // A builds again: A's draft holds one device
    const aDraft = localStorage.getItem(KEY_A);
    expect(JSON.parse(aDraft!).config.devices).toHaveLength(1);
    r.rerender(<NetworkBuildActivity {...props(OB, at(1))} />);              // the owner becomes B's; the host's reset count stays 1
    await screen.findByTestId("network-lab", {}, SLOW); await tick(50);
    expect(devices()).toBe(1);
    expect(localStorage.getItem(KEY_B)).toBe(network(1));
    expect(localStorage.getItem(KEY_A)).toBe(aDraft);
  });
});
