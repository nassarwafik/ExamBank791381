// @vitest-environment happy-dom
// UX1 — the phone layout belongs to the teacher / student sign-in page alone. The layout itself is measured in real Chromium
// (loginPhoneLayout.ux1.browser.mjs); here: which page carries its class, and that nothing of the page was dropped for it.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import { LoginPage, SessionCheckPage } from "./LoginPage";
import OwnerLoginHero from "../owner/OwnerLoginHero";

afterEach(cleanup);
const noop = () => {};
const form = { userCode: "", setUserCode: noop, password: "", setPassword: noop, loginError: "", loginFieldErrors: { userCode: false, password: false }, setLoginFieldErrors: noop, loginBusy: false };

describe("UX1 — the phone layout's scope", () => {
  it("the teacher / student page carries .auth--signin and keeps every control and help text", () => {
    const { container } = render(<LoginPage form={form} onSubmit={vi.fn()} />);
    expect(container.querySelector("main")!.classList.contains("auth--signin")).toBe(true);
    for (const name of ["دخول", "الدخول بالباركود", "تثبيت التطبيق"]) expect(screen.getByRole("button", { name }), name).toBeTruthy();
    for (const name of ["معلم أو طالب", "مالك المنصة"]) expect(screen.getByRole("link", { name }), name).toBeTruthy();
    expect(screen.getByLabelText("كود المستخدم")).toBeTruthy();
    expect(screen.getByLabelText("كلمة المرور")).toBeTruthy();
    expect(screen.getByText("نفس شاشة الدخول للمعلم والطالب")).toBeTruthy();
  });

  it("the session pages and the owner's hero share the sign-in classes but not the phone layout", () => {
    for (const page of [() => <SessionCheckPage />, () => <SessionCheckPage onRetry={noop} />, () => <OwnerLoginHero />]) {
      const { container } = render(page());
      expect(container.querySelector(".auth, .auth-brand")).toBeTruthy();
      expect(container.querySelector(".auth--signin")).toBeNull();
      cleanup();
    }
  });
});
