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

  // B2 (docs/enterprise-exam-save-auto-retry-b2.md): a failed save can now wait up to 20 s for its automatic retry, so the last
  // confirmed server time stays in view while retrying too (before B2 it was cleared there).
  it("keeps the recovery time while retrying and replaces it on confirmation", () => {
    const retry = vi.fn();
    const { container, rerender } = render(<SaveStatus kind="offline" lastSavedAt={stamp} onRetry={retry} />);
    expect(container.textContent).toContain(clock);
    rerender(<SaveStatus kind="retrying" lastSavedAt={stamp} onRetry={retry} />);
    expect(container.textContent).toContain(saveStateLabel("retrying"));
    expect(container.textContent).toContain("آخر حفظ مؤكّد");
    expect(container.querySelector('bdi[dir="ltr"]')?.textContent).toBe(clock);
    rerender(<SaveStatus kind="retrying" lastSavedAt="" onRetry={retry} />);
    expect(container.textContent).not.toContain("آخر حفظ");
    const next = "2026-12-19T16:34:22Z";
    rerender(<SaveStatus kind="saved" lastSavedAt={next} onRetry={retry} />);
    expect(container.textContent).toContain(formatLastSaved(next));
    expect(container.textContent).not.toContain(clock);
    expect(container.textContent).not.toContain("آخر حفظ مؤكّد");
  });
});

describe("confirmed recovery time requires an actual server instant", () => {
  it.each(["0", "2026-02-30T08:00:00Z", "2026-01-01", "2026-01-02T10:00:00", "2026-01-01T24:00:00Z"])("does not confirm %s", lastSavedAt => {
    const { container } = render(<SaveStatus kind="error" lastSavedAt={lastSavedAt} onRetry={vi.fn()} />);
    expect(container.textContent).not.toContain("آخر حفظ مؤكّد");
    expect(container.textContent).toContain(saveStateHint("error"));
  });

  it("distinguishes yesterday from today at local midnight, including leap day", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2024, 2, 1, 0, 1));
      const yesterday = new Date(2024, 1, 29, 23, 59).toISOString();
      const { container, rerender } = render(<SaveStatus kind="offline" lastSavedAt={yesterday} onRetry={vi.fn()} />);
      expect(container.textContent).toContain("2024-02-29");
      expect(container.textContent).toContain("23:59:00");
      rerender(<SaveStatus kind="offline" lastSavedAt={new Date(2024, 2, 1, 0, 0).toISOString()} onRetry={vi.fn()} />);
      expect(container.textContent).toContain("00:00:00");
      expect(container.textContent).not.toContain("2024-");
    } finally {
      vi.useRealTimers();
    }
  });
});
