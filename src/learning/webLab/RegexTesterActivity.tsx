import { useDeferredValue, useId, useMemo, useState, type ReactNode } from "react";
import type { LearningActivityProps } from "../activities/engine";
import { readRegexConfig, runRegexExercise, REGEX_SAMPLES_MAX, type RegexConfig } from "./regex/regexExercise";
import { REGEX_PATTERN_MAX, REGEX_VALUE_MAX, whole, type RegexLine } from "./regex/regexEngine";
import ExercisePanel from "./ui/ExercisePanel";
import { useDone } from "./ui/useDone";
import type { PanelProps } from "./ui/panelProps";
import "./ui/webLab.css";

/**
 * WL-V — «محاكي Regex»: the learner writes a regular expression and sees AT ONCE which values it accepts — each value marked ✓ / ✗,
 * the matched part highlighted, and a note when only PART of the value matched (the reason for ^ … $). The pattern is read by the
 * simulator's own grammar and matched with a step budget (regex/regexEngine.ts): never `new RegExp` on what was typed, so no pattern
 * can freeze the page. Nothing is sent, stored or marked.
 */
export function RegexTesterPanel({ config, title, fullscreen, onEvent }: PanelProps<RegexConfig, string>) {
  const [pattern, setPattern] = useState(config.pattern);
  const [samplesText, setSamplesText] = useState(config.samples.join("\n"));
  const samples = useMemo(() => samplesText.split("\n").slice(0, REGEX_SAMPLES_MAX).map(v => v.slice(0, REGEX_VALUE_MAX)), [samplesText]);
  const typed = useDeferredValue(pattern);
  const run = useMemo(() => runRegexExercise(config, typed, samples), [config, typed, samples]);
  useDone(run.done, () => onEvent("weblab-done", { editor: "regex" }));
  const id = useId();
  const showSamples = config.mode === "example" || config.samples.length > 0;

  return (
    <div className="weblab" dir="rtl" data-fullscreen={fullscreen ? "" : undefined} data-editor="regex">
      {config.intro && <p className="weblab-intro">{withCode(config.intro)}</p>}
      <div className="weblab-regex-pattern">
        <label className="weblab-label" htmlFor={id + "p"}>التعبير النمطي (Regex)</label>
        <input id={id + "p"} className="weblab-input weblab-regex-input" dir="ltr" value={pattern} maxLength={REGEX_PATTERN_MAX} aria-label={"التعبير النمطي: " + title}
          spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" onChange={e => setPattern(e.target.value.replace(/\n/g, ""))} />
      </div>
      <div aria-live="polite" className="weblab-output">
        {run.error && <p className="weblab-error" role="alert"><strong>عند الحرف {run.error.at + 1}:</strong> {run.error.message}</p>}
        {showSamples && (
          <div className="weblab-regex-try">
            <label className="weblab-label" htmlFor={id + "s"}>قيم للتجربة — قيمة في كل سطر</label>
            <textarea id={id + "s"} className="weblab-input weblab-regex-values" dir="ltr" rows={Math.min(8, Math.max(3, samples.length + 1))} value={samplesText}
              spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" onChange={e => setSamplesText(e.target.value)} />
            {!run.error && <Lines lines={run.lines.filter(l => l.value !== "" || run.lines.length === 1)} />}
          </div>
        )}
        {!run.error && config.goals.map((g, gi) => (
          <div key={gi} className="weblab-result">
            <p className="weblab-result-caption">{g.check === "accepts" ? "يجب أن يُقبل:" : "يجب أن يُرفض:"}</p>
            <Lines lines={run.goalLines[gi]} want={g.check === "accepts"} />
          </div>
        ))}
      </div>
      <ExercisePanel goals={config.goals} met={run.goals} hints={config.hints}
        solution={config.solution !== undefined ? <pre className="weblab-solution-code">{config.solution}</pre> : undefined}
        hintText={withCode} onEvent={onEvent} />
    </div>
  );
}

/**
 * Arabic text that quotes a pattern (`^\d{9}$`, `{8}`, `(050|052)`): each run of Latin / symbol characters that holds a pattern symbol is
 * drawn as an isolated left-to-right piece, or the right-to-left paragraph would reorder its brackets and backslashes. (A lone
 * parenthesis is Arabic punctuation, not a pattern: it stays in the paragraph.)
 */
function withCode(text: string): ReactNode {
  return text.split(/([\x21-\x7E]*[\\^$[\]{}*+?|][\x21-\x7E]*)/).map((piece, i) =>
    i % 2 ? <bdi key={i} dir="ltr" className="weblab-code-inline">{piece}</bdi> : piece);
}

/** Each value with its verdict. `want` (a task's goal): whether it should be accepted — the row says if the pattern got it right. */
export function Lines({ lines, want }: { lines: RegexLine[]; want?: boolean }) {
  return (
    <ul className="weblab-regex-lines">
      {lines.map((l, i) => {
        const ok = !!l.match;
        const right = want === undefined ? undefined : ok === want && !l.slow;
        return (
          <li key={i} className="weblab-regex-line" data-match={ok ? "true" : "false"} data-right={right === undefined ? undefined : String(right)}>
            <span className="weblab-regex-mark" aria-hidden="true">{l.slow ? "!" : ok ? "✓" : "✗"}</span>
            <span className="weblab-regex-value" dir="ltr">
              {l.value === "" ? <em className="weblab-regex-empty">(فارغ)</em>
                : l.match ? <>{l.value.slice(0, l.match.start)}<mark>{l.value.slice(l.match.start, l.match.end) || "​"}</mark>{l.value.slice(l.match.end)}</> : l.value}
            </span>
            <span className="weblab-regex-verdict">
              {l.slow ? "التعبير يعيد المحاولة بلا نهاية — بسّطه (تكرار داخل تكرار مثل (a+)+)."
                : ok ? (whole(l) ? "مقبول" : "مقبول — لكن جزء فقط يطابق (أضف ^ و $)") : "مرفوض"}
              {right !== undefined && <span className="weblab-sr">{right ? " — كما هو مطلوب" : " — ليس كما هو مطلوب"}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** `simulation / regex-tester / v1`: one «محاكي Regex» block of a lesson. The config is read strictly (anything unexpected → «غير متوفر»). */
export default function RegexTesterActivity({ block, commands, emit, fullscreen }: LearningActivityProps) {
  const config = useMemo(() => readRegexConfig(block.config), [block.config]);
  if (!config) return <p className="weblab-empty" role="note">هذا النشاط التفاعلي غير متوفر حاليًا.</p>;
  return <RegexTesterPanel key={commands.reset} config={config} title={block.title} fullscreen={fullscreen} onEvent={(name, detail) => emit({ type: "interaction", activityId: block.id, name, detail })} />;
}
