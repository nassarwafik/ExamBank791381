import { AssessmentActivityContext } from "./AssessmentActivityContext";

// Phase SIM-2 — «شاهد الحل يتحرك»: the moving solutions the SERVER chose to deliver (after the answers are final; see
// api/src/lib/solution-replays.js). Each one is drawn by the code-owned exam-safe registry exactly like a «تدرّب أولًا» activity;
// a descriptor the registry does not know degrades to its static fallback. Presentation only: nothing here decides visibility.
export type SolutionReplayItem = { questionId: string; displayNumber?: number; replay: unknown };

export function SolutionReplay({ replay, label }: { replay: unknown; label?: string }) {
  if (!replay || typeof replay !== "object") return null;
  return (
    <div className="iex-solution-replay" data-solution-replay>
      {label && <p className="iex-solution-replay-label">{label}</p>}
      <AssessmentActivityContext descriptor={replay} scope="question" />
    </div>
  );
}

export default function SolutionReplayList({ items }: { items: readonly SolutionReplayItem[] | undefined }) {
  const list = Array.isArray(items) ? items.filter(i => i && i.replay && typeof i.replay === "object") : [];
  if (!list.length) return null;
  return (
    <section className="iex-solution-replays" aria-labelledby="iex-solution-replays-title">
      <h2 id="iex-solution-replays-title" className="iex-solution-replays-title">شاهد الحل يتحرك</h2>
      <p className="iex-solution-replays-hint">حل كل سؤال خطوة بخطوة. قارن كل خطوة بما كتبته.</p>
      {list.map((i, n) => <SolutionReplay key={i.questionId + ":" + n} replay={i.replay} label={"السؤال " + (i.displayNumber ?? n + 1)} />)}
    </section>
  );
}
