// @vitest-environment happy-dom
// BGR45 — through the REAL App: while «بناء الطبقة» shows something once (or awaits it), another page of the menu and the logout ask
// first (review of BGR44: they left without a question). The page itself is stood in for; its own report is tested beside it.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { useLayoutEffect } from "react";
import { render, cleanup, screen, fireEvent, waitFor, within, act } from "@testing-library/react";

vi.mock("./ui/useDeferredConfirm", async () => ({ useDeferredConfirm: (await import("./ui/useConfirm")).useConfirm }));
vi.mock("./bagrutScreens/BagrutPage", () => ({
  default: function Page({ onSecretsPending }: { onSecretsPending?: (pending: boolean) => void }) {
    useLayoutEffect(() => { onSecretsPending?.(true); return () => onSecretsPending?.(false); }, [onSecretsPending]);
    return <p>صفحة بجروتي</p>;
  }
}));
const SLOW = { timeout: 8000 };
const ask = () => waitFor(() => { const el = document.querySelector('.eb-confirm[role="dialog"]') as HTMLElement | null; if (!el) throw new Error("no question"); return el; });
const nav = (label: RegExp) => act(async () => { fireEvent.click(within(screen.getByRole("complementary", { name: "التنقل الرئيسي" })).getByRole("button", { name: label })); });

beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  (window as unknown as { scrollTo: () => void }).scrollTo = () => {};
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => ({ status: 200, ok: true, json: async () => (String(input).includes("/api/platform-login")
    ? { ok: true, role: "teacher", token: "teacher-token", displayName: "المعلم" }
    : { ok: true, classes: [], students: [], assignments: [], projects: [], items: [], posts: [], exams: [], totalUnread: 0, capped: false, byProject: {}, totalReadyForReview: 0 }) }) as Response) as unknown as typeof fetch;
  history.replaceState(null, "", "/#/bagrut");
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); history.replaceState(null, "", "/"); });

describe("BGR45 App — leaving «بجروتي+» while something is shown once", () => {
  it("another page and the logout ask; staying keeps the page; leaving leaves", async () => {
    vi.resetModules();
    const { default: App } = await import("./App");
    render(<App />);
    fireEvent.change(document.querySelector('input[autocomplete="username"]') as HTMLInputElement, { target: { value: "T" } });
    fireEvent.change(document.querySelector('input[type="password"]') as HTMLInputElement, { target: { value: "pw" } });
    fireEvent.submit(document.querySelector("form.auth-form") as HTMLFormElement);
    await screen.findByText("صفحة بجروتي", {}, SLOW);
    fireEvent.click(document.querySelector(".app-sidebar-logout") as HTMLElement);
    fireEvent.click(within(await ask()).getByRole("button", { name: "البقاء" }));
    await waitFor(() => expect(document.querySelector(".eb-confirm")).toBeNull());
    await nav(/^لوحة المتابعة/);
    expect(within(await ask()).getByRole("heading", { name: "بيانات تظهر مرة واحدة" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "البقاء" }));
    expect(screen.getByText("صفحة بجروتي")).toBeTruthy();
    await waitFor(() => expect(document.querySelector(".eb-confirm")).toBeNull());
    fireEvent.click(document.querySelector(".app-sidebar-logout") as HTMLElement);
    fireEvent.click(within(await ask()).getByRole("button", { name: "حفظتها، انتقل" }));
    await waitFor(() => expect(screen.queryByText("صفحة بجروتي")).toBeNull(), SLOW);
  }, 20000);
});
