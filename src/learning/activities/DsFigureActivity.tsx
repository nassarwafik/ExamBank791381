import { useMemo } from "react";
import type { LearningActivityProps } from "./engine";
import { readDsFigure } from "./ds";
import Panels from "./DsPanels";

/**
 * DS-A1 (docs/enterprise-data-structures-course.md) — `interactive-diagram / ds-figure / v1`: a drawing of the course's
 * structures written as DATA (one to four panels: a stack, a queue, a chain with the names pointing at its cells, a binary tree
 * with its levels), so every figure of the course is drawn by the same code as the trace and the lab. A tree panel may list its
 * facts (root, leaves, height, number of cells). Static: no state, no timers, nothing executed.
 */
export default function DsFigureActivity({ block }: LearningActivityProps) {
  const cfg = useMemo(() => readDsFigure(block.config), [block.config]);
  if (!cfg) return <p className="learning-trace-empty" role="note">هذا الرسم غير متوفر حاليًا.</p>;
  return <Panels panels={cfg.panels} />;
}
