// EDU-13 (docs/enterprise-edu13-judge-words.md) — a push-down or Turing machine is also judged on the page's example words and on the
// author's private longer words (`probes`), whatever their length. Only the builders of the two server indexes (checkIndex.ts, buildIndex.ts)
// need the list, so it is not in eligibility.ts, which the Reader loads first.
import type { ContentBlock, MachineDesignConfig, SimulationBlock } from "../content/types";
import { machineDesignKey, type StudyActivityKey } from "./eligibility";

/** The key as the server gets it: a machine-design key takes its words; every other key is returned as it is. Pure. */
export function withJudgeWords(key: StudyActivityKey, block: ContentBlock): StudyActivityKey {
  if (key.kind !== "machine-design") return key;
  const { task, probes } = (block as SimulationBlock).config as unknown as MachineDesignConfig, { accept = [], reject = [], compute = [] } = task.examples ?? {};
  const words = [...new Set([...accept, ...reject, ...compute.map(c => c.word), ...(probes ?? [])])];
  return words.length ? { ...key, words } : key;
}

/** The server's key of a «صمّم الآلة» exercise for a push-down or Turing machine, or null. Pure. */
export function machineDesignJudgeKey(block: SimulationBlock): StudyActivityKey | null {
  const key = machineDesignKey(block);
  return key && withJudgeWords(key, block);
}
