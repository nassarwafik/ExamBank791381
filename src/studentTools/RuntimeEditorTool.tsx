import { useId, useMemo, useRef, useState } from "react";
import { analyze, prepare, ROLE_TEXT, type Analysis, type CaseResult, type InputDef, type IntRole, type LineRow } from "./runtime/runtimeAnalyze";
import { RUNTIME_CODE_MAX } from "./runtime/csParse";
import type { Part, TreeShape } from "./runtime/runtimeCount";
import { DOMAIN_TEXT, formulaAt, formulaText, ORDER_RANK, ORDER_TEXT, type Formula, type OrderClass, type Sample } from "./runtime/runtimeFit";
import { RUNTIME_FIRST, RUNTIME_TEMPLATES } from "./runtime/runtimeTemplates";
import { TemplatePicker } from "./TemplatePicker";
import { clearDraft, readTextDraft, RUNTIME_DRAFT_KEY, writeTextDraft } from "./webLabDrafts";
import "../learning/webLab/ui/webLab.css";
import "./runtimeEditor.css";

// RT1 (docs/enterprise-data-structures-course.md §11) — «محرّر زمن التشغيل» in the tool bar of the book «مبنى المعطيات» (899271d),
// for the chapter «تحليل نجاعة الألغوريثمات»: the learner writes (or loads from a template) a C# fragment or method, and the tool
// analyses its running time the way the chapter does — the basic operations of every line (a for loop's first value, condition and
// update apart), the sum T(n), the order O(…) after dropping the constants and the smaller terms, how many times each loop turns, the
// recurrence of a recursive method, and the worst case against the best case. The counts are exact (an abstract run of the program
// for n = 1, 2, 3 … 4096, with a step budget); the formula is accepted only when it predicts every count; otherwise the order is
// ESTIMATED and said to be. Practice only: nothing is executed by the browser, sent, stored by the platform, graded or anyone's
// answer; in a BOOK the code is kept on this device. Offered in an official exam too (owner decision 2026-12-02); the Builder marks the
// questions it would answer («ما درجة النجاعة؟»).

const PART_TEXT: Record<Part, string> = { init: "قيمة أولية", cond: "فحص الشرط", update: "تحديث العدّاد", body: "الأوامر" };
const KIND_TEXT: Record<InputDef["kind"], (name: string) => string> = {
  int: n => n + " عدد صحيح", real: n => n + " عدد", array: n => n + " مصفوفة طولها n", array2: n => n + " مصفوفة ثنائية n × n",
  string: n => n + " نص طوله n", chain: n => n + " سلسلة من n خلايا", stack: n => n + " راصّة فيها n عناصر", queue: n => n + " دور فيه n عناصر",
  tree: n => n + " شجرة ثنائية فيها n عقدة", other: n => n + " قيمة غير معروفة",
};
const LOOP_TEXT = { for: "for", while: "while", do: "do … while", foreach: "foreach" } as const;
const STEP_TEXT = {
  add: "العدّاد يتقدّم بخطوة ثابتة: عدد الدورات يتناسب مع المجال.",
  mul: "العدّاد يتضاعف في كل دورة: عدد الدورات لوغاريثمي.",
  div: "المتغيّر يُقسم في كل دورة: عدد الدورات لوغاريثمي.",
  sqrt: "الشرط على i × i: الحلقة تتوقّف عند √n.",
} as const;

type Ran = { code: string; entry: string | null; inputs: InputDef[]; analysis: Analysis; ms: number };

function analyseText(text: string, choice: string | null | undefined, roleMap: Record<string, IntRole>, shapeMap: Record<string, TreeShape>): Ran | null {
  const p = prepare(text, choice);
  if (!p.ok) return null;
  const inputs = p.inputs.map(d => ({ ...d, role: roleMap[d.name] ?? d.role, shape: shapeMap[d.name] ?? d.shape }));
  const t0 = performance.now();
  const analysis = analyze(p.program, p.entry, inputs);
  return { code: text, entry: p.entry, inputs, analysis, ms: Math.round(performance.now() - t0) };
}

/** RT2 — a C# example of the chapter handed to the editor («حلّل زمن التشغيل», runtimeEditorHandoff.ts): a new number each time. */
export type RuntimeIncoming = { source: string; seq: number };
const BOOK_EXAMPLE = "مثال الكتاب من هذه الصفحة";

export default function RuntimeEditorTool({ full = false, draft = false, draftKey, incoming }: { full?: boolean; draft?: boolean; draftKey?: string; incoming?: RuntimeIncoming }) {
  // B7 — the draft's name: the one the book's tool bar gives (a student's own; "" = none), else the device-wide one (CE5 / WL / RT1)
  const key = draft ? (draftKey ?? RUNTIME_DRAFT_KEY) : "";
  const kept = () => (key ? readTextDraft(key, RUNTIME_CODE_MAX) : null) ?? RUNTIME_FIRST;
  const [code, setCode] = useState<string>(() => incoming ? incoming.source : kept());
  // a book example that opens the tool can be undone: «تراجع» brings back what was there
  const [applied, setApplied] = useState<{ title: string; before: string } | null>(() => (incoming ? { title: BOOK_EXAMPLE, before: kept() } : null));
  const [seenSeq, setSeenSeq] = useState(incoming?.seq ?? 0);
  const [entryChoice, setEntryChoice] = useState<string | null | undefined>(undefined);
  const [roles, setRoles] = useState<Record<string, IntRole>>({});
  const [shapes, setShapes] = useState<Record<string, TreeShape>>({});
  // the first program is analysed as the tool opens
  const [ran, setRan] = useState<Ran | null>(() => analyseText(code, undefined, {}, {}));
  const [view, setView] = useState<"worst" | "best">("worst");
  const id = useId();

  const prepared = useMemo(() => prepare(code, entryChoice), [code, entryChoice]);
  const inputs = useMemo(() => (prepared.ok ? prepared.inputs.map(d => ({ ...d, role: roles[d.name] ?? d.role, shape: shapes[d.name] ?? d.shape })) : []), [prepared, roles, shapes]);

  const save = (next: string) => { setCode(next); if (key) writeTextDraft(key, next, RUNTIME_CODE_MAX); };
  const run = (text = code, choice = entryChoice, roleMap = roles, shapeMap = shapes) => {
    setRan(analyseText(text, choice, roleMap, shapeMap));
    setView("worst");
  };
  // RT2 — another example handed while the tool is open: loaded and analysed at once (the state is adjusted during render, as the C#
  // editor does for its book example)
  if (incoming && incoming.seq !== seenSeq) {
    setSeenSeq(incoming.seq);
    setApplied({ title: BOOK_EXAMPLE, before: code });
    save(incoming.source); setEntryChoice(undefined); setRoles({}); setShapes({});
    run(incoming.source, undefined, {}, {});
  }

  const stale = !!ran && (ran.code !== code || ran.entry !== (prepared.ok ? prepared.entry : null) || JSON.stringify(ran.inputs) !== JSON.stringify(inputs));
  const lines = code.split("\n");

  return (
    <div className="stt-weblab stt-rt weblab" data-fullscreen={full ? "" : undefined}>
      <p className="stt-hint">اكتب مقطعًا أو عملية بلغة <bdi dir="ltr">C#</bdi> (أو اختر قالبًا)، فيعدّ المحرّر العمليات الأساسية في كل سطر كما في فصل «تحليل نجاعة الألغوريثمات»، ويكتب دالّة زمن التشغيل T(n) ودرجة النجاعة.{key ? " ما تكتبه يُحفظ على هذا الجهاز فقط." : ""}</p>
      <TemplatePicker lists={[{ kind: "runtime", templates: RUNTIME_TEMPLATES }]} label="قوالب أمثلة"
        onPick={(_, t) => {
          setApplied({ title: t.title, before: code });
          save(t.text); setEntryChoice(undefined); setRoles({}); setShapes({});
          run(t.text, undefined, {}, {});
        }}
        applied={applied?.title ?? null} onUndo={() => { if (applied) { save(applied.before); setApplied(null); setEntryChoice(undefined); setRoles({}); setShapes({}); run(applied.before, undefined, {}, {}); } }} />

      <CodeArea id={id + "code"} value={code} onChange={v => save(v)} errorLine={!prepared.ok ? prepared.line : ran && !stale ? (view === "best" && ran.analysis.best ? ran.analysis.best : ran.analysis.worst).error?.line ?? null : null} />
      <p className="stt-rt-count">الأسطر: {lines.length} · الأحرف: {code.length} من {RUNTIME_CODE_MAX}</p>

      {!prepared.ok
        ? <p className="weblab-error" role="alert"><strong>السطر {prepared.line}:</strong> {prepared.message}</p>
        : (
          <fieldset className="stt-rt-setup">
            <legend>الافتراضات: ما هو حجم الإدخال n؟</legend>
            {(prepared.methods.length > 1 || (prepared.methods.length > 0 && prepared.program.top.some(s => s.k !== "decl"))) && (
              <label className="stt-rt-field">
                <span>نحلّل</span>
                <select className="stt-select" value={prepared.entry ?? ""} onChange={e => { setEntryChoice(e.target.value === "" ? null : e.target.value); setRoles({}); setShapes({}); }}>
                  {prepared.program.top.some(s => s.k !== "decl") && <option value="">المقطع (الأوامر خارج العمليات)</option>}
                  {prepared.methods.map(m => <option key={m} value={m}>العملية {m}</option>)}
                </select>
              </label>
            )}
            {inputs.length === 0 && <p className="stt-rt-assume">لا مدخلات: الكود لا يتعلّق بحجم إدخال، فزمن تشغيله ثابت.</p>}
            {inputs.map(d => (
              <div key={d.name} className="stt-rt-assume">
                {d.kind === "int" || d.kind === "real"
                  ? (
                    <label className="stt-rt-field">
                      <bdi dir="ltr" className="weblab-code-inline">{d.name}</bdi>
                      <span>=</span>
                      <select className="stt-select" value={d.role} onChange={e => setRoles({ ...roles, [d.name]: e.target.value as IntRole })}>
                        {(Object.keys(ROLE_TEXT) as IntRole[]).map(r => <option key={r} value={r}>{ROLE_TEXT[r]}</option>)}
                      </select>
                    </label>
                  )
                  : d.kind === "tree"
                    ? (
                      <label className="stt-rt-field">
                        <span><bdi dir="ltr" className="weblab-code-inline">{d.name}</bdi> شجرة ثنائية فيها n عقدة،</span>
                        <select className="stt-select" value={d.shape} onChange={e => setShapes({ ...shapes, [d.name]: e.target.value as TreeShape })}>
                          <option value="balanced">متوازنة (ارتفاعها log₂n)</option>
                          <option value="skewed">منحازة: كل عقدة لها ابن أيسر فقط (ارتفاعها n)</option>
                        </select>
                      </label>
                    )
                    : <span><bdi dir="ltr" className="weblab-code-inline">{d.name}</bdi>{KIND_TEXT[d.kind]("")}{d.kind === "other" ? " (لا تؤثّر في عدد الدورات)" : ""}</span>}
              </div>
            ))}
            {inputs.length > 0 && !inputs.some(d => d.kind !== "int" && d.kind !== "real" && d.kind !== "other" || d.role === "n" || d.role === "n-1" || d.role === "half") && (
              <p className="weblab-warn">لم يُختر أي مدخل ليكون n: النتيجة ستكون ثابتة. اختر «n (حجم الإدخال)» لمدخل.</p>
            )}
          </fieldset>
        )}

      <div className="stt-rt-actions">
        <button type="button" className="stt-btn is-primary" disabled={!prepared.ok} onClick={() => run()}>حلّل زمن التشغيل</button>
        <button type="button" className="stt-btn" onClick={() => { if (key) clearDraft(key); setCode(RUNTIME_FIRST); setApplied(null); setEntryChoice(undefined); setRoles({}); setShapes({}); run(RUNTIME_FIRST, undefined, {}, {}); }}>ابدأ من جديد</button>
      </div>

      <div aria-live="polite" className="stt-rt-live">
        {stale && <p className="weblab-warn" role="status">تغيّر الكود أو الافتراضات بعد التحليل: اضغط «حلّل زمن التشغيل» لتحليله من جديد.</p>}
      </div>

      {ran && (
        <section className={"stt-rt-result" + (stale ? " is-stale" : "")} aria-label="نتيجة التحليل" data-testid="runtime-result">
          <Summary a={ran.analysis} />
          {ran.analysis.best && (
            <div className="stt-rt-switch" role="radiogroup" aria-label="تفاصيل أي حالة؟">
              {(["worst", "best"] as const).map(v => (
                <button key={v} type="button" role="radio" aria-checked={view === v} className={"stt-btn" + (view === v ? " is-primary" : "")} onClick={() => setView(v)}>
                  {v === "worst" ? "تفاصيل الحالة الأسوأ" : "تفاصيل الحالة الأحسن"}
                </button>
              ))}
            </div>
          )}
          <Details c={view === "best" && ran.analysis.best ? ran.analysis.best : ran.analysis.worst} code={ran.code} />
          <details className="stt-tpl stt-rt-rules">
            <summary>كيف يعدّ المحرّر العمليات الأساسية؟</summary>
            <ul>
              <li>كل عملية حسابية (<bdi dir="ltr">+ - * / %</bdi>)، وكل مقارنة (<bdi dir="ltr">== != &lt; &lt;= &gt; &gt;=</bdi>)، وكل عملية منطقية (<bdi dir="ltr">&amp;&amp; || !</bdi>): عملية واحدة.</li>
              <li>التعويض <bdi dir="ltr">=</bdi>: عملية؛ <bdi dir="ltr">s += x</bdi>: عمليتان؛ <bdi dir="ltr">i++</bdi>: عمليتان (مثل <bdi dir="ltr">i = i + 1</bdi>).</li>
              <li>إدخال قيمة إلى خلية في مصفوفة أو إخراجها (<bdi dir="ltr">A[i]</bdi>، <bdi dir="ltr">M[r, c]</bdi>): عملية. الطباعة والاستقبال وكل استدعاء: عملية. <bdi dir="ltr">return</bdi> مع قيمة: عملية. <bdi dir="ltr">new</bdi>: عملية.</li>
              <li>حلقة <bdi dir="ltr">for</bdi>: القيمة الأولية مرة واحدة، فحص الشرط في كل مرة (<bdi dir="ltr">n + 1</bdi>)، والتحديث في كل دورة.</li>
              <li>قيم المصفوفات وعناصر الراصّة والدور والسلسلة والشجرة غير معروفة: الشرط عليها يُقرَّر بحسب الحالة (الأسوأ: لا خروج مبكر والفرع الأثقل؛ الأحسن: العكس)، وكل قرار يُذكر مع سطره.</li>
              <li>المحرّر يعدّ العمليات فعلًا لـ n = 1، 2، 3 … حتى 4096 (ما دام الحساب في حدوده)، ثم يبحث عن صيغة T(n) تطابق كل الأعداد. إن لم يجد صيغة دقيقة يقدّر الدرجة من نموّ الأعداد ويقول إنها تقدير.</li>
            </ul>
          </details>
          <p className="stt-hint">حُلّل في {ran.ms} ميلي ثانية. لا شيء يُشغَّل في المتصفّح: المحرّر يقرأ الكود ويعدّ عملياته.</p>
        </section>
      )}
    </div>
  );
}

/** The code with its line numbers (the analysis speaks of lines by number). */
function CodeArea({ id, value, onChange, errorLine }: { id: string; value: string; onChange: (v: string) => void; errorLine: number | null }) {
  const gutter = useRef<HTMLDivElement>(null);
  const count = value.split("\n").length;
  return (
    <div className="stt-rt-code">
      <label className="weblab-label" htmlFor={id}>الكود (<bdi dir="ltr">C#</bdi>)</label>
      <div className="stt-rt-code-box" dir="ltr">
        <div className="stt-rt-gutter" ref={gutter} aria-hidden="true">
          {Array.from({ length: count }, (_, i) => <span key={i} className={errorLine === i + 1 ? "is-error" : undefined}>{i + 1}</span>)}
        </div>
        <textarea id={id} className="stt-rt-textarea" dir="ltr" value={value} maxLength={RUNTIME_CODE_MAX} rows={Math.min(18, Math.max(8, count + 1))}
          spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" wrap="off"
          onScroll={e => { if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop; }}
          onChange={e => onChange(e.target.value.replace(/\t/g, "    "))} />
      </div>
    </div>
  );
}

function Summary({ a }: { a: Analysis }) {
  const one = (c: CaseResult, title: string | null) => (
    <div className="stt-rt-sum-row" data-testid={title ? "runtime-sum-" + (title.includes("الأسوأ") ? "worst" : "best") : "runtime-sum-worst"}>
      {title && <p className="stt-rt-sum-title">{title}</p>}
      {c.samples.length === 0
        ? <p className="weblab-error" role="alert">{c.error ? <><strong>السطر {c.error.line}:</strong> {c.error.message}</>
          : "تجاوز العدّ حدّه من أول حجم (n = 1): هل في الكود حلقة لا تنتهي، أو تراجعية بلا شرط توقّف؟"}</p>
        : (
          <>
            <p className="stt-rt-tn">
              <span>دالّة زمن التشغيل:</span>{" "}
              {c.formula
                ? <bdi dir="ltr" className="stt-rt-formula" data-testid="runtime-tn">T(n) = {formulaText(c.formula)}</bdi>
                : <span className="stt-rt-estimate">لا صيغة دقيقة بسيطة — القيم في الجدول أدناه</span>}
            </p>
            <p className="stt-rt-order"><span>درجة النجاعة:</span> <bdi dir="ltr" className="stt-rt-o" data-testid="runtime-order">{ORDER_TEXT[c.order].o}</bdi> <span>{ORDER_TEXT[c.order].name}{c.exact ? "" : " (تقدير من نموّ القيم)"}</span></p>
          </>
        )}
    </div>
  );
  return (
    <div className="stt-rt-summary">
      {one(a.worst, a.best ? "الحالة الأسوأ (Worst Case) — المعتمدة في الكتاب" : null)}
      {a.best && one(a.best, "الحالة الأحسن (Best Case)")}
      {!a.best && a.worst.samples.length > 0 && <p className="stt-hint">لا شرط يتعلّق بقيم المعطيات: الحالة الأسوأ والحالة الأحسن واحدة.</p>}
      {!a.dependsOnN && <p className="weblab-warn">لا مدخل يتعلّق بـ n في الافتراضات: عدد العمليات لا يتغيّر.</p>}
      <OrderScale order={a.worst.order} />
    </div>
  );
}

/** Where the order stands among the book's orders, from the most efficient. */
function OrderScale({ order }: { order: OrderClass }) {
  return (
    <ol className="stt-rt-scale" aria-label="درجات النجاعة من الأنجع إلى الأقلّ نجاعة">
      {ORDER_RANK.map(o => (
        <li key={o} className={o === order ? "is-here" : undefined} aria-current={o === order ? "true" : undefined}>
          <bdi dir="ltr">{ORDER_TEXT[o].o}</bdi>
        </li>
      ))}
    </ol>
  );
}

function fText(f: Formula | null, values: Sample[]): string {
  if (f) return formulaText(f);
  const show = values.filter(s => s.n <= 4 || s.n === 8 || s.n === 16);
  return show.map(s => "n=" + s.n + ": " + s.v).join(" · ") + " …";
}

function Details({ c, code }: { c: CaseResult; code: string }) {
  const src = code.split("\n");
  const byLine = new Map(c.lines.map(l => [l.line, l]));
  const shown = src.map((text, i) => ({ line: i + 1, text })).filter(x => x.text.trim() !== "" && !/^\s*\/\//.test(x.text));
  const lead = c.formula ? leading(c.formula) : null;
  const pts = pickSamples(c.samples);
  const last = c.samples[c.samples.length - 1];
  const half = last ? c.samples.find(s => s.n * 2 === last.n) : undefined;
  return (
    <div className="stt-rt-details">
      {c.error && c.samples.length > 0 && <p className="weblab-warn"><strong>السطر {c.error.line} (عند n = {c.error.n}):</strong> {c.error.message}</p>}

      <h4 className="stt-rt-h">1. نعدّ العمليات الأساسية في كل سطر</h4>
      <div className="stt-rt-table-wrap">
        <table className="stt-table stt-rt-table">
          <thead><tr><th scope="col">السطر</th><th scope="col">الأمر</th><th scope="col">عدد العمليات الأساسية</th></tr></thead>
          <tbody>
            {shown.map(x => <Row key={x.line} line={x.line} text={x.text} row={byLine.get(x.line)} />)}
            <tr className="stt-rt-total"><th scope="row" colSpan={2}>المجموع T(n)</th><td dir="ltr">{c.samples.length ? fText(c.formula, c.samples) : "—"}</td></tr>
          </tbody>
        </table>
      </div>

      <h4 className="stt-rt-h">2. نكتب دالّة زمن التشغيل</h4>
      {c.formula
        ? <p><bdi dir="ltr" className="stt-rt-formula">T(n) = {formulaText(c.formula)}</bdi>{DOMAIN_TEXT[c.formula.domain] && <span className="stt-rt-dom"> — {DOMAIN_TEXT[c.formula.domain]}</span>}{c.formula.from > 1 && <span className="stt-rt-dom"> — لكل n ≥ {c.formula.from}</span>}</p>
        : <p>لم نجد صيغة مغلقة بسيطة تطابق كل القيم (مثل التراجعية المضاعفة أو القسمة على 10). نقدّر الدرجة من نموّ القيم في الجدول.</p>}

      <h4 className="stt-rt-h">3. نحذف الثوابت وكل الحدود ما عدا الحدّ صاحب أكبر قوّة</h4>
      <p>
        {lead && <>الحدّ الأكبر: <bdi dir="ltr" className="weblab-code-inline">{lead}</bdi> ⇐ </>}
        درجة النجاعة <bdi dir="ltr" className="stt-rt-o">{ORDER_TEXT[c.order].o}</bdi> ({ORDER_TEXT[c.order].name}).
        {c.ratio !== null && c.order !== "exp" && half && <> عندما يتضاعف n من {half.n} إلى {last.n} يكبر T(n) <bdi dir="ltr">×{c.ratio.toFixed(2)}</bdi>.</>}
        {c.ratio !== null && c.order === "exp" && <> كلما زاد n بواحد يكبر T(n) تقريبًا <bdi dir="ltr">×{c.ratio.toFixed(2)}</bdi>.</>}
      </p>

      {c.loops.length > 0 && (
        <>
          <h4 className="stt-rt-h">الحلقات</h4>
          <ul className="stt-rt-list">
            {c.loops.map(l => (
              <li key={l.line + l.kind}>
                <strong>السطر {l.line}</strong> (<bdi dir="ltr">{LOOP_TEXT[l.kind]}</bdi>): {loopText(l)}
                {l.step && <span className="stt-rt-why"> {STEP_TEXT[l.step]}</span>}
              </li>
            ))}
          </ul>
        </>
      )}

      {c.recurrence && (
        <>
          <h4 className="stt-rt-h">عملية تراجعية</h4>
          <p>
            العملية <bdi dir="ltr" className="weblab-code-inline">{c.recurrence.method}</bdi> تستدعي نفسها {c.recurrence.calls === 1 ? "مرة واحدة" : c.recurrence.calls === 2 ? "مرّتين" : c.recurrence.calls + " مرات"} في كل استدعاء
            {c.recurrence.text && <>: <bdi dir="ltr" className="stt-rt-formula">{c.recurrence.text}</bdi></>}.
            {" "}بطريقة التعويض نصل إلى <bdi dir="ltr" className="stt-rt-o">{ORDER_TEXT[c.order].o}</bdi>.
          </p>
        </>
      )}

      {c.decisions.length > 0 && (
        <>
          <h4 className="stt-rt-h">شروط على قيم غير معروفة</h4>
          <ul className="stt-rt-list">{c.decisions.map((d, i) => <li key={i}><strong>السطر {d.line}:</strong> {d.text}</li>)}</ul>
        </>
      )}

      {pts.length > 0 && (
        <>
          <h4 className="stt-rt-h">العدّ الفعلي</h4>
          <div className="stt-rt-table-wrap">
            <table className="stt-table stt-rt-values">
              <thead><tr><th scope="col">n</th>{pts.map(s => <th key={s.n} scope="col" dir="ltr">{s.n}</th>)}</tr></thead>
              <tbody><tr><th scope="row">T(n)</th>{pts.map(s => <td key={s.n} dir="ltr">{s.v.toLocaleString("en-US")}</td>)}</tr></tbody>
            </table>
          </div>
          {c.stoppedAt && <p className="stt-hint">توقّف العدّ عند n = {c.samples[c.samples.length - 1].n}: الحجم التالي ({c.stoppedAt}) يتجاوز حدّ الحساب.</p>}
        </>
      )}

      {c.formula && c.order !== "exp" && (
        <>
          <h4 className="stt-rt-h">ماذا يعني ذلك لمدخل كبير؟</h4>
          <div className="stt-rt-table-wrap">
            <table className="stt-table stt-rt-values">
              <thead><tr><th scope="col">n</th>{[10, 100, 1000, 1_000_000].map(n => <th key={n} scope="col" dir="ltr">{n.toLocaleString("en-US")}</th>)}</tr></thead>
              <tbody><tr><th scope="row">T(n) ≈</th>{[10, 100, 1000, 1_000_000].map(n => <td key={n} dir="ltr">{big(formulaAt(c.formula!, n))}</td>)}</tr></tbody>
            </table>
          </div>
        </>
      )}
      {c.notes.map(n => <p key={n} className="stt-hint">{n}</p>)}
    </div>
  );
}

function Row({ line, text, row }: { line: number; text: string; row: LineRow | undefined }) {
  const parts = row?.parts ?? [];
  const split = parts.length > 1 || (parts.length === 1 && parts[0].part !== "body");
  return (
    <tr className={row ? undefined : "is-zero"}>
      <td dir="ltr" className="stt-rt-ln">{line}</td>
      <td dir="ltr" className="stt-rt-src">{text.trim()}</td>
      <td className="stt-rt-ops">
        {!row ? <span dir="ltr">0</span> : split
          ? (
            <>
              {parts.map(p => <span key={p.part} className="stt-rt-part">{PART_TEXT[p.part]}: <bdi dir="ltr">{fText(p.formula, p.values)}</bdi></span>)}
              {parts.length > 1 && <span className="stt-rt-part is-sum">المجموع: <bdi dir="ltr">{fText(row.total, row.values)}</bdi></span>}
            </>
          )
          : <bdi dir="ltr">{fText(row.total, row.values)}</bdi>}
      </td>
    </tr>
  );
}

function loopText(l: CaseResult["loops"][number]): string {
  const it = l.iters ? formulaText(l.iters) : null;
  const en = l.entries ? formulaText(l.entries) : null;
  const dom = l.iters && DOMAIN_TEXT[l.iters.domain] ? " (" + DOMAIN_TEXT[l.iters.domain] + ")" : "";
  if (!it) return "عدد دوراتها: " + l.itersValues.filter(s => s.n <= 4 || s.n === 8 || s.n === 16).map(s => "n=" + s.n + ": " + s.v).join("، ") + " …";
  if (en === "1" || en === null) return "تدور " + "⁦" + it + "⁩" + " مرة" + dom + ".";
  if (en === "0") return "لا تُنفَّذ.";
  return "تبدأ " + "⁦" + en + "⁩" + " مرة، وتدور " + "⁦" + it + "⁩" + " مرة إجمالًا" + dom + ".";
}

/** The term that decides the order (the constant itself when there is no other). */
function leading(f: Formula): string | null {
  if (!f.terms.length) return null;
  const text = formulaText({ ...f, terms: f.terms.filter(t => t.basis !== "1") });
  return text === "0" ? formulaText(f) : text.split(/ [+−] /)[0];
}

function pickSamples(s: Sample[]): Sample[] {
  const keep = new Set([1, 2, 3, 4, 8, 16, 64, 256, 1024, 4096]);
  const out = s.filter(x => keep.has(x.n));
  const last = s[s.length - 1];
  if (last && !out.includes(last)) out.push(last);
  return out;
}

function big(v: number): string {
  if (!Number.isFinite(v)) return "—";
  if (Math.abs(v) < 1e15) return Math.round(v).toLocaleString("en-US");
  return v.toExponential(2);
}
