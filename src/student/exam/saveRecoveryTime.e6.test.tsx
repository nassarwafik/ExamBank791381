// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { formatLastSaved, saveStateHint, saveStateLabel } from "../../studentSaveState";
import SaveStatus from "./SaveStatus";

afterEach(cleanup);

describe("E6 confirmed time during save recovery", () => {
  const stamp = "2026-12-19T16:30:09Z";
  const clock = formatLastSaved(stamp);

  for (const kind of ["offline", "error"] as const) {
    it("keeps the " + kind + " warning and shows only the last server time", () => {
      const retry = vi.fn();
      const { container, rerender } = render(<SaveStatus kind={kind} lastSavedAt={stamp} onRetry={retry} />);
      expect(container.textContent).toContain(saveStateLabel(kind));
      expect(container.textContent).toContain(saveStateHint(kind));
      expect(container.textContent).toContain("آخر حفظ مؤكّد");
      expect(container.querySelector('bdi[dir="ltr"]')?.textContent).toBe(clock);
      expect(container.textContent).not.toContain(saveStateLabel("saved"));
      const button = screen.queryByRole("button", { name: "إعادة محاولة الحفظ" });
      if (kind === "error") {
        expect(button).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "إعادة محاولة الحفظ" }));
        expect(retry).toHaveBeenCalledTimes(1);
      } else {
        expect(button).toBeNull();
        expect(retry).not.toHaveBeenCalled();
      }
      for (const value of ["", "invalid"]) {
        rerender(<SaveStatus kind={kind} lastSavedAt={value} onRetry={retry} />);
        expect(container.textContent).not.toContain("آخر حفظ");
        expect(container.textContent).not.toContain(clock);
        expect(container.textContent).toContain(saveStateHint(kind));
      }
    });
  }

  it("clears the recovery time while retrying and replaces it on confirmation", () => {
    const retry = vi.fn();
    const { container, rerender } = render(<SaveStatus kind="offline" lastSavedAt={stamp} onRetry={retry} />);
    expect(container.textContent).toContain(clock);
    rerender(<SaveStatus kind="retrying" lastSavedAt={stamp} onRetry={retry} />);
    expect(container.textContent).not.toContain(clock);
    const next = "2026-12-19T16:34:22Z";
    rerender(<SaveStatus kind="saved" lastSavedAt={next} onRetry={retry} />);
    expect(container.textContent).toContain(formatLastSaved(next));
    expect(container.textContent).not.toContain(clock);
    expect(container.textContent).not.toContain("آخر حفظ مؤكّد");
  });
});
