// @vitest-environment happy-dom
// BGR56 — the school's day of a page: a day that turned between the first drawing and the moment the page begins to listen is not
// missed. (The gate of `main` failed once on it: StudentBagrutCard.bgr50 changed the day inside that gap.)
import { afterEach, beforeEach, expect, it, vi } from "vitest";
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
