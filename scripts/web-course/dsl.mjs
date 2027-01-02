// WL — the AUTHORING helpers of the course «883589W» (docs/enterprise-883589-web-languages-plan.md).
//
// A unit is written once, compactly, in scripts/web-course/uNN.mjs with these helpers; scripts/build-web-course.mjs turns it into
// the site's content files (manifest + one module per unit). Nothing here runs in the browser.
//
// The owner asked for this material to be WRITTEN for the project (there is no source book): every block is origin
// "teacher-enrichment", and a page's source says so.
//
// Inline text: `…` = a left-to-right run (code, English terms: SELECT, <h1>) · **…** = bold · __…__ = a term.

/** Inline mini-markup → safe spans. */
export function spans(md) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`)/g;
  let at = 0, m;
  while ((m = re.exec(md))) {
    if (m.index > at) out.push({ text: md.slice(at, m.index) });
    const tok = m[0];
    if (tok.startsWith("`")) out.push({ text: tok.slice(1, -1), dir: "ltr" });
    else {
      // bold / term text may hold code: **بلا `WHERE`** → a bold piece and a bold left-to-right piece
      const style = tok.startsWith("**") ? "strong" : "term";
      for (const part of tok.slice(2, -2).split(/(`[^`]+`)/)) {
        if (!part) continue;
        out.push(part.startsWith("`") ? { text: part.slice(1, -1), dir: "ltr", style } : { text: part, style });
      }
    }
    at = m.index + tok.length;
  }
  if (at < md.length) out.push({ text: md.slice(at) });
  return out;
}
/**
 * Plain text of a markup string (prompts, options, explanations, hints, goals, table cells, titles are PLAIN strings in the content
 * model, shown right-to-left with no markup). Code inside such a string would be reordered on screen — «</Bank>» drawn as «<Bank/>»,
 * «[0-9]{9}» as «{9}[0-9]», «.paid» as «paid.» — so every `…` run is kept left-to-right with the Unicode isolates U+2066 … U+2069
 * (invisible; the sibling course scripts/ds-course does the same). And code written WITHOUT `…` is refused here, when the course
 * is built: `codeOutsideIsolates` names it (WL-B, docs/enterprise-883589-web-languages-plan.md §18).
 */
export const LRI = "\u2066", PDI = "\u2069";
const ARABIC = "\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF";
export const RUN = new RegExp("[^\\s«»—–" + ARABIC + LRI + PDI + "]+(?:[ \\u00A0]+[^\\s«»—–" + ARABIC + LRI + PDI + "]+)*", "g");
/**
 * The runs of a plain string, outside its isolates, that a right-to-left line draws in the wrong order. A run of Latin words is
 * drawn right when its two ends are letters or digits and it holds no bracket: «style.css», «display: flex», «2025-06-01», «(body)».
 * It is drawn WRONG when it holds a mirrored bracket < > { } [ ] ( ) or a quote, or starts or ends with a mark: «COUNT(*)», «.paid»,
 * «id="total"», «-5», «x' OR 1 = 1 --». A lone < > { } [ ] named in a sentence is drawn mirrored.
 */
export function codeOutsideIsolates(text) {
  const out = [];
  for (const piece of text.split(new RegExp(LRI + "[^" + PDI + "]*" + PDI))) for (const m of piece.matchAll(RUN)) { const r = riskyRun(m[0]); if (r) out.push(r.text); }
  return out;
}
/** One run, without the sentence's own marks at its ends: its text and offsets when it is drawn wrong, else null. */
export function riskyRun(raw) {
  let start = 0, end = raw.length;
  const lead = raw.match(/^(?:[:،؛,;!?؟]+\s*|\.\s+)/); if (lead) start += lead[0].length;
  const trail = raw.slice(start).match(/[\s.,!?؟،:]+$/); if (trail) end -= trail[0].length;
  for (;;) {                                                                       // a bracket of the Arabic sentence around the run
    const run = raw.slice(start, end), opens = (run.match(/\(/g) ?? []).length, closes = (run.match(/\)/g) ?? []).length;
    if (closes > opens && run.endsWith(")")) end--; else if (closes > opens && run.startsWith(")")) start++;
    else if (opens > closes && run.startsWith("(")) start++; else if (opens > closes && run.endsWith("(")) end--;
    else break;
    while (start < end && /\s/.test(raw[start])) start++;
    while (end > start && /\s/.test(raw[end - 1])) end--;
  }
  const run = raw.slice(start, end);
  if (!run) return null;
  const risky = /[A-Za-z0-9]/.test(run)
    ? !/^\([A-Za-z0-9 \-]+\)$/.test(run) && (/[<>{}[\]()"']/.test(run) || /^[^A-Za-z0-9(=…]/.test(run) || /[^A-Za-z0-9)=…%.]$/.test(run))
    : /[<>{}[\]]/.test(run);
  return risky ? { text: run, start, end } : null;
}
const COLLECT = process.env.WL_PLAIN_COLLECT;
export const plain = md => {
  const text = md.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/__([^_]+)__/g, "$1").replace(/`([^`]+)`/g, LRI + "$1" + PDI);
  const runs = codeOutsideIsolates(text);
  if (runs.length) {
    if (COLLECT) { globalThis.__wlPlain ??= []; globalThis.__wlPlain.push({ md, runs }); }
    else throw new Error("WL: code in a plain string must be written between `…` (a right-to-left line reorders it): «" + runs.join("», «") + "» in «" + md + "»");
  }
  return text;
};

const enr = b => ({ ...b, origin: "teacher-enrichment" });

/**
 * A block added to a page that is already published: its own id (`…-c01`), so the numbered blocks after it keep theirs. An added question
 * is judged and explained like the others but not COUNTED (`studyEligible: false`): a unit's Strength is completed / counted, so a new
 * counted question would take points from a learner who had finished the unit.
 */
export const ADD = (key, block) => ({ ...block, ...(block.type === "practice" ? { studyEligible: false } : {}), _own: key });

/** Removes the common indentation of a code literal, and its first / last empty lines. */
export function dedent(text) {
  const lines = text.replace(/\t/g, "  ").split("\n");
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines.at(-1).trim()) lines.pop();
  if (!lines.length) return "";
  const pad = Math.min(...lines.filter(l => l.trim()).map(l => l.match(/^ */)[0].length));
  return lines.map(l => l.slice(pad).trimEnd()).join("\n");
}

// ── text blocks ───────────────────────────────────────────────────────────────────────────────────────────────────────
export const P = md => enr({ type: "text", spans: spans(md) });
export const H = (text, level = 3) => enr({ type: "heading", level, text: plain(text) });
// (the Reader prints a callout's title, a list item's term and a table cell as PLAIN text: the marks are taken out of them here)
const callout = kind => (title, md) => enr(md === undefined ? { type: "callout", kind, spans: spans(title) } : { type: "callout", kind, title: plain(title), spans: spans(md) });
export const DEF = callout("important");
export const NOTE = callout("warning");
export const REM = callout("remember");
export const SUM = callout("summary");
export const TIP = callout("tip");
export const LIST = (items, opts = {}) => enr({
  type: "list", variant: opts.variant ?? "plain", ...(opts.title ? { title: plain(opts.title) } : {}),
  items: items.map((it, i) => (Array.isArray(it) ? { id: "i" + (i + 1), term: plain(it[0]), text: spans(it[1]) } : { id: "i" + (i + 1), text: spans(it) })),
});
export const OL = (items, opts = {}) => LIST(items, { ...opts, variant: "ordered" });
export const TABLE = (headers, rows, opts = {}) => enr({
  type: "table", ...(opts.caption ? { caption: plain(opts.caption) } : {}), headers: headers.map(plain), rows: rows.map(r => r.map(plain)),
  ...(opts.ltr ? { columnDirs: headers.map((_, i) => (opts.ltr.includes(i) ? "ltr" : "rtl")) } : {}),
});
/** Code to READ (not to run): shown left-to-right, untouched. */
export const CODE = code => enr({ type: "code", language: "text", dir: "ltr", code: dedent(code) });

// ── the editors ───────────────────────────────────────────────────────────────────────────────────────────────────────
const editor = (key, title, config, fallback, extra = {}) => enr({
  type: "simulation", simulationType: key, version: 1, title: plain(title),
  capabilities: { fullscreen: true, reset: true, interactive: true },
  config, fallback: { text: fallback }, ...extra,
});
const frame = o => ({ ...(o.ask ? { intro: plain(o.ask) } : {}), ...(o.hints?.length ? { hints: o.hints.map(plain) } : {}) });
const oneLine = code => code.replace(/\s+/g, " ").trim().slice(0, 160);

const USES = {
  where: "استعملت WHERE", orderBy: "استعملت ORDER BY", groupBy: "استعملت GROUP BY", having: "استعملت HAVING", join: "استعملت JOIN", leftJoin: "استعملت LEFT JOIN",
  distinct: "استعملت DISTINCT", top: "استعملت TOP", like: "استعملت LIKE", between: "استعملت BETWEEN", in: "استعملت IN", isNull: "استعملت IS NULL", and: "استعملت AND", or: "استعملت OR",
  count: "استعملت COUNT", sum: "استعملت SUM", avg: "استعملت AVG", min: "استعملت MIN", max: "استعملت MAX", param: "استعملت متغيّرًا يبدأ بـ @", insert: "استعملت INSERT",
  update: "استعملت UPDATE", delete: "استعملت DELETE", create: "استعملت CREATE TABLE", alias: "استعملت اسمًا مستعارًا (AS)",
};

/**
 * «جرّب»: SQL that runs at once on ChequeDB; the learner changes it freely. opts: ask (a line above the editor), schema: false (hide
 * the tables list), broken: true (the example shows a mistake on purpose — its message is the lesson).
 */
export const SQL = (title, sql, opts = {}) => editor("sql-editor", title,
  { mode: "example", starter: dedent(sql), ...frame(opts), ...(opts.schema === false ? { schema: false } : {}) },
  "محرّر SQL تفاعلي على قاعدة البيانات ChequeDB. المثال: " + oneLine(sql), opts.broken ? { _broken: true } : {});

/**
 * «مهمة»: the learner writes SQL until the goals hold. o: ask, start, answer (the authored solution), hints, and what is checked —
 *   • default: the rows of the result equal the answer's (ordered: true → in the same order; goal: its label);
 *   • table: "Persons" → the table after the script equals the table after the answer (INSERT / UPDATE / DELETE / CREATE tasks);
 *   • refused: "CHECK" → the script must be refused by the database, with that word in the message;
 *   • uses: ["orderBy", …] → the statement really uses that clause.
 */
export const SQLTASK = (title, o) => {
  const goals = [];
  if (o.refused) goals.push({ label: plain(o.goal ?? "قاعدة البيانات ترفض الأمر"), check: "refused", because: o.refused });
  else if (o.table) goals.push({ label: plain(o.goal ?? "الجدول " + o.table + " كما هو مطلوب"), check: "table", table: o.table, expected: dedent(o.answer) });
  else goals.push({ label: plain(o.goal ?? "النتيجة هي المطلوبة"), check: "result", expected: dedent(o.answer), ...(o.ordered ? { ordered: true } : {}) });
  for (const g of o.also ?? []) goals.push({ ...g, label: plain(g.label), ...(g.expected ? { expected: dedent(g.expected) } : {}) });
  for (const u of o.uses ?? []) { if (!USES[u]) throw new Error("SQLTASK: unknown «uses» " + u); goals.push({ label: plain(USES[u]), check: "uses", feature: u }); }
  return editor("sql-editor", title,
    { mode: "task", starter: dedent(o.start ?? ""), solution: dedent(o.answer), goals, ...frame(o), ...(o.schema === false ? { schema: false } : {}) },
    "مهمة SQL تفاعلية على قاعدة البيانات ChequeDB: " + plain(o.ask ?? title));
};
/** «حقن SQL»: a box the «user» types in, and the query a careless program builds from it. */
export const SQLINJECT = (title, o) => editor("sql-editor", title,
  { mode: "example", starter: "", inject: { label: o.label, template: o.template, value: o.value }, ...frame(o), schema: false },
  "محاكاة تفاعلية: نصّ يكتبه المستخدم يُلصق داخل استعلام SQL.");

/** XML to read and change; the tree (and the table, for a list of records) follows at once. */
export const XML = (title, xml, opts = {}) => editor("xml-editor", title, { mode: "example", starter: dedent(xml), ...frame(opts) },
  "محرّر XML تفاعلي يعرض شجرة الوثيقة. المثال: " + oneLine(xml), opts.broken ? { _broken: true } : {});
export const XMLTASK = (title, o) => editor("xml-editor", title,
  { mode: "task", starter: dedent(o.start ?? ""), solution: dedent(o.answer), goals: o.goals, ...frame(o) }, "مهمة XML تفاعلية: " + plain(o.ask ?? title));
export const X = {
  well: (label = "الوثيقة سليمة (`well-formed`)") => ({ label: plain(label), check: "wellFormed" }),
  decl: (label = "السطر الأول `<?xml … ?>` موجود") => ({ label: plain(label), check: "declaration" }),
  root: (name, label) => ({ label: plain(label ?? "العنصر الجذر اسمه " + name), check: "root", name }),
  count: (path, label, o = {}) => ({ label: plain(label), check: "count", path, ...o }),
  attr: (path, name, label, value) => ({ label: plain(label), check: "attribute", path, name, ...(value !== undefined ? { value } : {}) }),
  text: (path, label, value) => ({ label: plain(label), check: "text", path, ...(value !== undefined ? { value } : {}) }),
  records: (label, o = {}) => ({ label: plain(label), check: "records", ...o }),
};

/**
 * HTML (and CSS when `css` is given — its own file style.css) drawn at once. opts: fragment: true (a piece of HTML, not a whole
 * page: no «the page lacks <title>» notes), height, broken: true.
 */
export const WEB = (title, html, opts = {}) => editor("web-editor", title,
  { mode: "example", html: dedent(html), ...(opts.css !== undefined ? { css: dedent(opts.css) } : {}), ...(opts.fragment ? { fragment: true } : {}), ...(opts.height ? { height: opts.height } : {}), ...frame(opts) },
  "محرّر HTML تفاعلي مع معاينة الصفحة. المثال: " + oneLine(html), opts.broken ? { _broken: true } : {});
export const WEBTASK = (title, o) => editor("web-editor", title, {
  mode: "task", html: dedent(o.html ?? ""), ...(o.css !== undefined ? { css: dedent(o.css) } : {}), ...(o.fragment ? { fragment: true } : {}), ...(o.height ? { height: o.height } : {}),
  solution: { html: dedent(o.answer.html), ...(o.answer.css !== undefined ? { css: dedent(o.answer.css) } : {}) }, goals: o.goals, ...frame(o),
}, "مهمة HTML و CSS تفاعلية: " + plain(o.ask ?? title));
export const G = {
  el: (selector, label, o = {}) => ({ label: plain(label), check: "element", selector, ...o }),
  attr: (selector, name, label, value) => ({ label: plain(label), check: "attribute", selector, name, ...(value !== undefined ? { value } : {}) }),
  css: (selector, property, label, value) => ({ label: plain(label), check: "css", selector, property, ...(value !== undefined ? { value } : {}) }),
  media: (label = "في `style.css` قاعدة `@media`") => ({ label: plain(label), check: "media" }),
  linked: (label = "الصفحة تربط الملف `style.css`") => ({ label: plain(label), check: "linked" }),
  clean: (label = "لا أخطاء في الكود") => ({ label: plain(label), check: "clean" }),
};

/**
 * «محاكي Regex» (WL-V): a pattern and values to try, the learner changes both. opts: ask, hints.
 * REGEXTASK: the learner writes the pattern; o.accept = values it must accept, o.reject = values it must reject, o.answer = a solution.
 */
export const REGEX = (title, pattern, samples, opts = {}) => editor("regex-tester", title, { mode: "example", pattern, samples, ...frame(opts) },
  "محاكي Regex تفاعلي. التعبير: " + pattern + " — القيم: " + samples.join("، "));
export const REGEXTASK = (title, o) => editor("regex-tester", title, {
  mode: "task", pattern: o.start ?? "", ...(o.samples ? { samples: o.samples } : {}), solution: o.answer,
  goals: [
    { label: plain(o.acceptLabel ?? "يقبل كل القيم الصحيحة (" + o.accept.length + ")"), check: "accepts", values: o.accept },
    { label: plain(o.rejectLabel ?? "يرفض كل القيم الخاطئة (" + o.reject.length + ")"), check: "rejects", values: o.reject },
  ], ...frame(o),
}, "مهمة Regex تفاعلية: " + plain(o.ask ?? title));

// ── self-check questions (the server holds the keys once served) ─────────────────────────────────────────────────────
const fb = (explanation, hints) => ({ explanation: plain(explanation), ...(hints?.length ? { hints: hints.map(plain) } : {}) });
const practice = question => enr({ type: "practice", reveal: true, question });
/** Multiple choice: the correct option starts with "*". */
export const MC = (prompt, options, explanation, extra = {}) => practice({
  kind: "multipleChoice", prompt: plain(prompt),
  options: options.map((o, i) => (o.startsWith("*") ? { id: "o" + (i + 1), text: plain(o.slice(1)), correct: true } : { id: "o" + (i + 1), text: plain(o) })),
  feedback: fb(explanation, extra.hints),
});
export const TF = (prompt, answer, explanation, extra = {}) => practice({ kind: "trueFalse", prompt: plain(prompt), answer, feedback: fb(explanation, extra.hints) });
/** Matching: pairs in the right order (shown with the right side in a fixed scrambled order). */
export const MATCH = (prompt, pairs, explanation, extra = {}) => {
  const left = pairs.map(([l], i) => ({ id: "l" + (i + 1), text: plain(l) }));
  const right = pairs.map(([, r], i) => ({ id: "r" + (i + 1), text: plain(r) }));
  const order = right.map((_, i) => i).sort((a, b) => ((a * 7 + 3) % right.length) - ((b * 7 + 3) % right.length));
  return practice({ kind: "matching", prompt: plain(prompt), left, right: order.map(i => right[i]), pairs: Object.fromEntries(left.map((l, i) => [l.id, "r" + (i + 1)])), feedback: fb(explanation, extra.hints) });
};
/** Classify: groups = labels; items = [text, groupIndex]. */
export const CLASSIFY = (prompt, groups, items, explanation, extra = {}) => practice({
  kind: "classify", prompt: plain(prompt),
  groups: groups.map((g, i) => ({ id: "g" + (i + 1), text: plain(g) })),
  items: items.map(([t], i) => ({ id: "c" + (i + 1), text: plain(t) })),
  assign: Object.fromEntries(items.map(([, g], i) => ["c" + (i + 1), "g" + (g + 1)])),
  feedback: fb(explanation, extra.hints),
});
/** Ordering: items in the RIGHT order; shown in a fixed scrambled order. */
export const ORDER = (prompt, inOrder, explanation, extra = {}) => {
  const items = inOrder.map((t, i) => ({ id: "s" + (i + 1), text: plain(t) }));
  const n = items.length;
  const shown = items.map((_, i) => i).sort((a, b) => ((a * 5 + 2) % n) - ((b * 5 + 2) % n));
  if (shown.every((v, i) => v === i)) shown.reverse();
  return practice({ kind: "ordering", prompt: plain(prompt), items: shown.map(i => items[i]), order: items.map(i => i.id), feedback: fb(explanation, extra.hints) });
};
/** A question heading in «أسئلة الفصل»: «سؤال n». */
export const QH = n => enr({ type: "heading", level: 3, text: "سؤال " + n });

/** The last lesson of every unit: five numbered questions. `questions` = five practice blocks. */
export function QUESTIONS(questions) {
  if (questions.length !== 5) throw new Error("QUESTIONS: a unit ends with exactly five questions, got " + questions.length);
  return { title: "أسئلة الفصل", pages: [{ title: "خمسة أسئلة للمراجعة", objective: "أن يتحقّق الطالب من فهمه لمادة هذا الفصل.", blocks: [H("أسئلة الفصل", 2), ...questions.flatMap((q, i) => [QH(i + 1), q])] }] };
}
