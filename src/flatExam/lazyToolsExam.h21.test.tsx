// @vitest-environment happy-dom
//
// H2-1 — a teacher with an exam open has the flat editor's tools before any click needs them (see lazyTools.h21.test.tsx).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, waitFor } from "@testing-library/react";
import App from "../App";
import { LOAD, makeExam, makeQuestion, openFlatExam, resetBrowser } from "../test-setup/appHarness.h20";

const tools = vi.hoisted(() => ({ loads: 0 }));
vi.mock("./tools", async importOriginal => { tools.loads++; return importOriginal(); });
beforeEach(resetBrowser);
afterEach(cleanup);

it("opening an exam loads the tools, with nothing clicked in it", async () => {
  await openFlatExam(App, makeExam([makeQuestion("q1")]));
  await waitFor(() => expect(tools.loads).toBe(1), LOAD);
}, 40000);
