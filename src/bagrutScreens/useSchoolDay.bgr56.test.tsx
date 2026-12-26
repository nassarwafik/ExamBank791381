// @vitest-environment happy-dom
// BGR56 — the school's day of a page: a day that turned between the first drawing and the moment the page begins to listen is not
// missed. (The gate of `main` failed once on it: StudentBagrutCard.bgr50 changed the day inside that gap.)
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useLayoutEffect } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { useSchoolDay } from "./useSchoolDay";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-02T10:00:00Z") }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("the day that turned before the page began to listen is read when it begins", () => {
  let turned = false;
  function Day() {
    const today = useSchoolDay();
    if (!turned) { turned = true; vi.setSystemTime(new Date("2026-12-04T09:00:00Z")); }   // after the first reading, before the effects
    return <p>{today}</p>;
  }
  render(<Day />);
  expect(screen.getByText("2026-12-04")).toBeTruthy();
});

// BGR60: the gate failed on that gap again — the page was drawn, and the day turned before it listened.
it("the page listens from the moment it is drawn", () => {
  function Day() {
    const today = useSchoolDay();
    useLayoutEffect(() => {   // the page is on the screen: it is shown again on another day
      vi.setSystemTime(new Date("2026-12-04T09:00:00Z"));
      document.dispatchEvent(new Event("visibilitychange"));
      vi.setSystemTime(new Date("2026-12-02T10:00:00Z"));   // so that only whoever listened then knows it
    }, []);
    return <p>{today}</p>;
  }
  render(<Day />);
  expect(screen.getByText("2026-12-04")).toBeTruthy();
});
