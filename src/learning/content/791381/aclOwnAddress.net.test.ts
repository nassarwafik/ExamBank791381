// NET (docs/enterprise-net4a-lab-acl.md) — «ابنِ الشبكة: قائمة قياسية» of book 791381: its goal «PC2 ما زال يصل إلى بوابته» is there to
// tell a list placed near the destination from one placed near the source. The judge must refuse the second.
import { describe, expect, it } from "vitest";
import { judgeNetworkBuild } from "../../lab/networkBuildJudge";
import m30 from "./modules/m30";

type Action = { type: string; deviceId?: string; command?: string };
type Build = { id: string; config: { task: { kinds: unknown; lab?: boolean }; checks: { text?: string }[]; solution: { config: unknown; actions: Action[] } } };
const find = (id: string) => m30.lessons.flatMap(l => l.pages.flatMap(p => p.blocks)).find(b => b.id === id) as unknown as Build;
const judge = (b: Build, actions: Action[]): boolean => {
  const v = judgeNetworkBuild(
  { kind: "network-build", rules: { kinds: b.config.task.kinds, ...(b.config.task.lab ? { lab: true } : {}) }, reference: b.config.solution.config, checks: b.config.checks } as never,
  { kind: "network-build", config: b.config.solution.config, actions } as never);
  if (v.status !== "judged") throw new Error("the exercise was not judged");
  return v.correct;
};

describe("the standard ACL exercise (m30-l02-p01)", () => {
  const b = find("m30-l02-p01-build-acl-standard");
  it("its own solution is right", () => { expect(judge(b, b.config.solution.actions)).toBe(true); });
  it("the same list on g0/0 inbound (near the source) is not", () => {
    const actions = structuredClone(b.config.solution.actions);
    const i = actions.findIndex(a => a.command === "ip access-group 1 out");
    expect(i).toBeGreaterThan(0);
    actions[i].command = "ip access-group 1 in";
    actions[i - 1].command = "interface g0/0";
    expect(judge(b, actions)).toBe(false);
  });
});
