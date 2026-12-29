import { useMemo } from "react";
import type { LearningActivityProps } from "./engine";
import { readDsTrace } from "./ds";
import DsTracePlayer from "./DsTracePlayer";
import TraceToEditor from "./TraceToEditor";
import { placeOf } from "../../studentTools/csharpEditorHandoff";

/**
 * DS-A1 (docs/enterprise-data-structures-course.md) — `simulation / ds-trace / v1`: «تتبّع البرنامج على مبنى المعطيات».
 *
 * A program of the course, one step at a time (DsTraceView). Every step is DATA recorded by the authoring tool
 * (scripts/ds-course/cs-lite.mjs) and checked against the real C# compiler; nothing here interprets C#. The shell's reset returns
 * to the first step. An unreadable config shows a short note instead of guessing.
 *
 * CS-B2 (docs/enterprise-csharp-simulator-to-editor-csb.md §9) — «افتح في محرر C#» under the trace: the WHOLE program the trace ran
 * (`program`: the shown operation, the helpers it calls and the call itself as Main — written by the authoring tool and compiled by
 * the real C# compiler) opens as a copy in the tool bar's C# editor, where the book's classes are. Only where that editor runs.
 */
export default function DsTraceActivity({ block, commands, emit, pageId }: LearningActivityProps) {
  const cfg = useMemo(() => readDsTrace(block.config), [block.config]);
  if (!cfg) return <p className="learning-trace-empty" role="note">هذا النشاط التفاعلي غير متوفر حاليًا.</p>;
  return (
    <DsTracePlayer cfg={cfg} epoch={commands.reset} onStep={(step, of) => emit({ type: "interaction", activityId: block.id, name: "trace-step", detail: { step, of } })}
      after={trace => <TraceToEditor source={trace.program} stdin={trace.stdin} place={placeOf(pageId, block.id)} onOpen={() => emit({ type: "interaction", activityId: block.id, name: "open-editor" })} />} />
  );
}
