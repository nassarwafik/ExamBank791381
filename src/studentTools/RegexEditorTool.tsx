import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { Lines } from "../learning/webLab/RegexTesterActivity";
import { parseRegex, REGEX_PATTERN_MAX, REGEX_VALUE_MAX, testValues, type RegexLine } from "../learning/webLab/regex/regexEngine";
import { explainRegex, type RegexPiece } from "../learning/webLab/regex/regexExplain";
import { clearDraft, readRegexDraft, REGEX_DRAFT_KEY, writeRegexDraft, type RegexDraft } from "./webLabDrafts";
import { TemplatePicker } from "./TemplatePicker";
import { REGEX_TEMPLATES } from "./webLabTemplates/regexTemplates";
import { patternForCode, REGEX_TOOL_VALUES_MAX } from "./regexToolCode";
import "../learning/webLab/ui/webLab.css";

// WL-R (docs/enterprise-883589-web-languages-plan.md §19) — «محرّر Regex» in the tool bar of the book 883589W: the learner writes a
// validation pattern and TESTS it the way a programmer does — values that must be accepted, values that must be rejected — and sees
// at once every verdict, the matched part, a score, the pattern explained piece by piece in Arabic, and the same pattern ready for C#
// (Regex.IsMatch) and for an HTML `pattern`. Ready templates (ID, phone, email, dates …) load a pattern with its tests.
// The pattern is read and matched by the simulator's own engine with a step budget (never `new RegExp` on what was typed: no pattern
// can freeze the page). Practice only: nothing is sent, stored by the platform, graded or anyone's answer; in a BOOK the work is kept
// on this device. Not for an official exam (EXAM_EXCLUDED_TOOL_IDS): it would check an answer's pattern.

const DRAFT_MAX = 4000;
const FIRST: RegexDraft = { pattern: "^05\\d{8}$", accept: "0501234567\n0549876543", reject: "050123456\n0601234567\n05-1234567" };

/** Quick insert: the pieces a validation pattern is made of. */
const PIECES: readonly { code: string; label: string }[] = [
  { code: "^", label: "بداية القيمة" }, { code: "$", label: "نهاية القيمة" }, { code: "\\d", label: "رقم" }, { code: "[0-9]", label: "رقم من مجال" },
  { code: "[A-Za-z]", label: "حرف إنجليزي" }, { code: "[ء-ي]", label: "حرف عربي" }, { code: "\\s", label: "مسافة" }, { code: "\\S", label: "ليس مسافة" },
  { code: ".", label: "أي حرف" }, { code: "\\.", label: "نقطة" }, { code: "{2,5}", label: "من 2 إلى 5 مرات" }, { code: "{3}", label: "3 مرات بالضبط" },
  { code: "+", label: "مرة أو أكثر" }, { code: "*", label: "صفر أو أكثر" }, { code: "?", label: "اختياري" }, { code: "(|)", label: "هذا أو ذاك" },
  { code: "[^ ]", label: "ليس من المجموعة" },
];

const valuesOf = (text: string) => text.split("\n").filter(v => v !== "").slice(0, REGEX_TOOL_VALUES_MAX).map(v => v.slice(0, REGEX_VALUE_MAX));


export default function RegexEditorTool({ full = false, draft = false, draftKey }: { full?: boolean; draft?: boolean; draftKey?: string }) {
  // B7 — the draft's name: the one the book's tool bar gives (a student's own; "" = none), else the device-wide one (CE5 / WL / RT1)
  const key = draft ? (draftKey ?? REGEX_DRAFT_KEY) : "";
  const [work, setWork] = useState<RegexDraft>(() => (key ? readRegexDraft(key, DRAFT_MAX) : null) ?? FIRST);
  const [applied, setApplied] = useState<{ title: string; before: RegexDraft } | null>(null);
  const [copied, setCopied] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const save = (next: RegexDraft) => { setWork(next); if (key) writeRegexDraft(key, next, DRAFT_MAX); };
  const set = (patch: Partial<RegexDraft>) => save({ ...work, ...patch });

  const typed = useDeferredValue(work);
  const run = useMemo(() => {
    const parsed = parseRegex(typed.pattern);
    if (!parsed.ok) return { error: parsed.error } as const;
    const accept = testValues(parsed.node, valuesOf(typed.accept));
    const reject = testValues(parsed.node, valuesOf(typed.reject));
    const right = (l: RegexLine, want: boolean) => !l.slow && !!l.match === want;
    const passed = accept.filter(l => right(l, true)).length + reject.filter(l => right(l, false)).length;
    return { accept, reject, passed, total: accept.length + reject.length, pieces: explainRegex(parsed.node) } as const;
  }, [typed]);

  const insert = (code: string) => {
    const el = input.current;
    const at = el ? el.selectionStart ?? work.pattern.length : work.pattern.length;
    const end = el ? el.selectionEnd ?? at : at;
    const next = (work.pattern.slice(0, at) + code + work.pattern.slice(end)).slice(0, REGEX_PATTERN_MAX);
    set({ pattern: next });
    // the caret after what was inserted (inside the brackets for «(|)» and «[^ ]»)
    const caret = Math.min(at + (code === "(|)" ? 1 : code === "[^ ]" ? 2 : code.length), next.length);
    queueMicrotask(() => { if (el) { el.focus(); el.setSelectionRange(caret, caret); } });
  };
  const copy = async (what: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); } catch { setCopied(""); }
  };
  const code = patternForCode(work.pattern);

  return (
    <div className="stt-weblab stt-regex weblab" data-fullscreen={full ? "" : undefined}>
      <p className="stt-hint">اكتب تعبيرًا نمطيًا (Regex)، وضع قيمًا يجب أن يقبلها وقيمًا يجب أن يرفضها، فترى فورًا هل يعمل كما تريد. أو اختر قالب تحقّق جاهزًا.{key ? " ما تكتبه يُحفظ على هذا الجهاز فقط." : ""}</p>
      <TemplatePicker lists={[{ kind: "regex", templates: REGEX_TEMPLATES }]} label="قوالب تحقّق جاهزة"
        onPick={(_, t) => {
          const tpl = REGEX_TEMPLATES.find(x => x.id === t.id)!;
          setApplied({ title: t.title, before: work });
          save({ pattern: tpl.text, accept: tpl.accept.join("\n"), reject: tpl.reject.join("\n") });
        }}
        applied={applied?.title ?? null} onUndo={() => { if (applied) { save(applied.before); setApplied(null); } }} />

      <div className="weblab-regex-pattern">
        <label className="weblab-label" htmlFor={id + "p"}>التعبير النمطي</label>
        <input ref={input} id={id + "p"} className="weblab-input weblab-regex-input" dir="ltr" value={work.pattern} maxLength={REGEX_PATTERN_MAX}
          spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" onChange={e => set({ pattern: e.target.value.replace(/\n/g, "") })} />
      </div>
      <div className="stt-regex-pieces" role="group" aria-label="إدراج سريع في التعبير">
        {PIECES.map(p => (
          <button key={p.code} type="button" className="stt-regex-piece" onClick={() => insert(p.code)} aria-label={"أدرج " + p.code + ": " + p.label} title={p.label}>
            <bdi dir="ltr" className="stt-regex-piece-code">{p.code}</bdi><span className="stt-regex-piece-label">{p.label}</span>
          </button>
        ))}
      </div>

      <div aria-live="polite" className="weblab-output">
        {"error" in run
          ? <p className="weblab-error" role="alert"><strong>عند الحرف {run.error!.at + 1}:</strong> {run.error!.message}</p>
          : run.total > 0 && (
            <p className={run.passed === run.total ? "weblab-ok" : "weblab-warn"} role="status" data-testid="regex-score">
              {run.passed === run.total ? "✓ التعبير اجتاز كل الاختبارات: " : "اجتاز التعبير "}{run.passed} من {run.total}{run.passed === run.total ? "." : " اختبارات — الأسطر الحمراء لم تُحكم كما تريد."}
            </p>
          )}
      </div>

      <div className="stt-regex-tests">
        {(["accept", "reject"] as const).map(kind => (
          <div key={kind} className="weblab-regex-try">
            <label className="weblab-label" htmlFor={id + kind}>{kind === "accept" ? "✓ قيم يجب أن تُقبل" : "✗ قيم يجب أن تُرفض"} <span className="stt-regex-max">(قيمة في كل سطر، حتى {REGEX_TOOL_VALUES_MAX})</span></label>
            <textarea id={id + kind} className="weblab-input weblab-regex-values" dir="ltr" rows={4} value={work[kind]} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off"
              onChange={e => set({ [kind]: e.target.value } as Partial<RegexDraft>)} />
            {!("error" in run) && <Lines lines={run[kind]} want={kind === "accept"} />}
          </div>
        ))}
      </div>

      {!("error" in run) && run.pieces.length > 0 && (
        <details className="stt-tpl stt-regex-explain" open>
          <summary>شرح التعبير قطعةً قطعة</summary>
          <Pieces pieces={run.pieces} />
        </details>
      )}

      <details className="stt-tpl stt-regex-code">
        <summary>استعمله في مشروعك</summary>
        <p className="stt-regex-code-title">في C# (خدمة الويب) — يحتاج <bdi dir="ltr">using System.Text.RegularExpressions;</bdi></p>
        <div className="stt-regex-code-row"><pre className="weblab-solution-code">{code.csharp}</pre><button type="button" className="stt-btn" onClick={() => void copy("csharp", code.csharp)}>نسخ</button></div>
        <p className="stt-regex-code-title">في HTML — الخاصية pattern بلا ^ و $ (المتصفّح يفحص القيمة كلها تلقائيًا)</p>
        <div className="stt-regex-code-row"><pre className="weblab-solution-code">{code.html}</pre><button type="button" className="stt-btn" onClick={() => void copy("html", code.html)}>نسخ</button></div>
        <p className="stt-regex-code-title">في SQL Server لا يوجد Regex: افحص الشكل بـ <bdi dir="ltr">LIKE</bdi> و <bdi dir="ltr">LEN</bdi> داخل <bdi dir="ltr">CHECK</bdi> (الفصل 6.1).</p>
        <p className="stt-tpl-status" role="status">{copied === "csharp" ? "✓ نُسخ كود C#." : copied === "html" ? "✓ نُسخ كود HTML." : ""}</p>
      </details>

      <button type="button" className="stt-btn stt-weblab-reset" onClick={() => { if (key) clearDraft(key); setWork(FIRST); setApplied(null); }}>ابدأ من جديد</button>
    </div>
  );
}

function Pieces({ pieces }: { pieces: RegexPiece[] }) {
  return (
    <ul className="stt-regex-pieces-list">
      {pieces.map((p, i) => (
        <li key={i}>
          {p.code && <bdi dir="ltr" className="weblab-code-inline stt-regex-explain-code">{p.code}</bdi>}
          <span className="stt-regex-explain-text">{p.text}</span>
          {p.children && p.children.length > 0 && <Pieces pieces={p.children} />}
        </li>
      ))}
    </ul>
  );
}
