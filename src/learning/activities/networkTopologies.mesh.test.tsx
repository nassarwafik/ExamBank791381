// @vitest-environment happy-dom
// NET4 (docs/enterprise-net4-simulators.md) — the topologies explorer also draws a full mesh: every pair joined, and the data goes straight.
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import NetworkTopologiesExplorer from "./NetworkTopologiesExplorer";
import type { LearningActivityProps } from "./engine";

afterEach(cleanup);
it("a mesh of four devices has six links", () => {
  const topo = (id: string) => ({ id, name: id, title: id, description: "—" });
  const draw = (id: string) => {
    const { container } = render(<NetworkTopologiesExplorer {...({ block: { config: { topologies: [topo(id)] } }, reducedMotion: true, commands: { resetSignal: 0 }, emit: vi.fn() } as unknown as LearningActivityProps)} />);
    const n = container.querySelectorAll("svg line").length; cleanup(); return n;
  };
  expect(draw("mesh") - draw("ring")).toBe(2);
  expect(draw("mesh")).toBeGreaterThanOrEqual(6);
});
