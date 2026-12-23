// @vitest-environment happy-dom
// B4 (docs/enterprise-student-device-data-b4.md) — the reader's «أكمل من حيث توقفت» marker on a shared device: its name holds no
// student id, a marker from before B4 (the id in its name) is still read for its own student and then leaves that name, and the
// student's own sign-out removes it. Only APIs that existed before B4 are used (fail-first on the baseline). Synthetic ids only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { clearReaderPosition, loadReaderPosition, saveReaderPosition } from "./readerPosition";
import StudentShell from "../../shell/StudentShell";

const tokenFor = (sub: string) => btoa(JSON.stringify({ ver: 2, role: "student", sub, sv: 1 })).replace(/=+$/, "") + ".sig";
const AT = "2026-03-01T10:00:00.000Z";
const where = (pageId: string) => ({ courseId: "791381", pageId });
const stored = () => Object.keys(localStorage).map(k => k + "=" + localStorage.getItem(k)).join("\n");
const logoutButton = () => screen.getAllByRole("button", { name: /تسجيل الخروج/ }).find(b => b.className.includes("student-logout"))!;
function shellAs(sub: string, onLogout = vi.fn()) {
  const token = tokenFor(sub);
  sessionStorage.setItem("examBankBuilderToken", token);
  globalThis.fetch = vi.fn(() => Promise.resolve(new Response("{}"))) as never;
  render(<StudentShell studentName="طالب تجريبي" sessionToken={token} onLogout={onLogout}><p>x</p></StudentShell>);
  return onLogout;
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); });

describe("B4 — the reader position on a shared device", () => {
  it("the marker's name holds no student id; each student reads only their own", () => {
    saveReaderPosition("student-a", where("791381-m01-l00-p01"), AT);
    saveReaderPosition("student-b", where("791381-m02-l00-p01"), AT);
    expect(stored()).not.toMatch(/student-a|student-b/);
    expect(loadReaderPosition("student-a")).toEqual({ ...where("791381-m01-l00-p01"), at: AT });
    expect(loadReaderPosition("student-b")).toEqual({ ...where("791381-m02-l00-p01"), at: AT });
    expect(loadReaderPosition("student-c")).toBeNull();
  });

  it("a marker from before B4 is still read for its own student only; the next save leaves no id on the device", () => {
    localStorage.setItem("examBankReaderPosition:v1:student-a", JSON.stringify({ ...where("791381-m01-l01-p01"), at: AT }));
    expect(loadReaderPosition("student-b")).toBeNull();
    expect(loadReaderPosition("student-a")).toEqual({ ...where("791381-m01-l01-p01"), at: AT });
    saveReaderPosition("student-a", where("791381-m01-l01-p02"), AT);
    expect(stored()).not.toMatch(/student-a/);
    expect(loadReaderPosition("student-a")?.pageId).toBe("791381-m01-l01-p02");
  });

  it("clearReaderPosition forgets the student's marker under either name; another student's stays", () => {
    localStorage.setItem("examBankReaderPosition:v1:student-a", JSON.stringify({ ...where("791381-m01-l01-p01"), at: AT }));
    saveReaderPosition("student-b", where("791381-m02-l00-p01"), AT);
    clearReaderPosition("student-a");
    expect(loadReaderPosition("student-a")).toBeNull();
    saveReaderPosition("student-a", where("791381-m01-l00-p01"), AT);
    clearReaderPosition("student-a");
    expect(loadReaderPosition("student-a")).toBeNull();
    expect(loadReaderPosition("student-b")?.pageId).toBe("791381-m02-l00-p01");
  });

  it("a student's pages opening move every marker from before B4 out of its id's name, nothing lost", () => {
    localStorage.setItem("examBankReaderPosition:v1:student-a", JSON.stringify({ ...where("791381-m01-l01-p01"), at: AT }));
    localStorage.setItem("examBankReaderPosition:v1:student-c", JSON.stringify({ ...where("791381-m03-l00-p01"), at: AT }));
    shellAs("student-b");
    expect(stored()).not.toMatch(/student-a|student-c/);
    expect(loadReaderPosition("student-a")?.pageId).toBe("791381-m01-l01-p01");
    expect(loadReaderPosition("student-c")?.pageId).toBe("791381-m03-l00-p01");
  });

  it("A's own sign-out removes A's marker (written before or since B4); B's stays", () => {
    saveReaderPosition("student-a", where("791381-m01-l00-p01"), AT);
    saveReaderPosition("student-b", where("791381-m02-l00-p01"), AT);
    const onLogout = shellAs("student-a");
    fireEvent.click(logoutButton());
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(loadReaderPosition("student-a")).toBeNull();
    expect(loadReaderPosition("student-b")?.pageId).toBe("791381-m02-l00-p01");
    cleanup();
    localStorage.setItem("examBankReaderPosition:v1:student-a", JSON.stringify({ ...where("791381-m01-l01-p01"), at: AT }));
    fireEvent.click((shellAs("student-a"), logoutButton()));
    expect(loadReaderPosition("student-a")).toBeNull();
    expect(Object.keys(localStorage).filter(k => k.startsWith("examBankReaderPosition"))).toHaveLength(1);
  });

  it("R4: no student id (empty or blank): nothing read, written or removed — not even under the empty name", () => {
    localStorage.setItem("", JSON.stringify({ ...where("791381-m01-l01-p01"), at: AT }));
    const before = JSON.stringify(Object.entries(localStorage));
    for (const id of ["", "  "]) {
      saveReaderPosition(id, where("791381-m02-l00-p01"), AT);
      expect(loadReaderPosition(id)).toBeNull();
      clearReaderPosition(id);
    }
    expect(JSON.stringify(Object.entries(localStorage))).toBe(before);
  });
});
