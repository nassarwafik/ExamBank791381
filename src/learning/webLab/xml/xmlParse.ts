// WL (docs/enterprise-883589-web-languages-plan.md §6) — the XML editor's own parser.
//
// It reads the part of XML 1.0 the course teaches and says, in Arabic and with the line, why a document is not well-formed — the
// browser's own XML parser gives a different English text in every browser. NO DTD and NO external entity is ever read (`<!DOCTYPE` is
// refused), so there is nothing to expand or fetch. Pure: no DOM, no network, no storage, no eval.

export type XmlAttribute = { name: string; value: string };
export type XmlElement = { kind: "element"; name: string; attributes: XmlAttribute[]; children: XmlNode[]; line: number };
export type XmlNode = XmlElement | { kind: "text"; text: string } | { kind: "comment"; text: string };
export type XmlError = { message: string; line: number; column: number };
export type XmlResult =
  | { ok: true; declaration: boolean; root: XmlElement; elements: number }
  | { ok: false; error: XmlError };

export const XML_LIMITS = { bytes: 64 * 1024, depth: 64, nodes: 5000 };

const NAME_START = /[A-Za-z_:À-˿Ͱ-῿֐-ۿ]/;
const NAME_CHAR = /[A-Za-z0-9_:.\-·À-˿Ͱ-῿֐-ۿ]/;
const ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

class Stop extends Error {
  at: number;
  constructor(message: string, at: number) { super(message); this.at = at; }
}

export function parseXml(source: string): XmlResult {
  const text = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  let i = 0, nodes = 0;
  const where = (at: number) => {
    let line = 1, last = -1;
    for (let k = 0; k < at && k < text.length; k++) if (text[k] === "\n") { line++; last = k; }
    return { line, column: at - last };
  };
  const stop = (message: string, at = i): never => { throw new Stop(message, at); };
  const lineOf = (at: number) => where(at).line;
  const skipSpace = () => { while (i < text.length && /\s/.test(text[i])) i++; };

  function name(what: string): string {
    const start = i;
    if (i >= text.length || !NAME_START.test(text[i])) {
      if (/[0-9]/.test(text[i] ?? "")) stop(what + " لا يبدأ برقم. ابدأه بحرف، مثل <item1> لا <1item>.");
      if (text[i] === " " || text[i] === "\n") stop("لا مسافة بعد < : اكتب اسم الوسم مباشرة، مثل <name>.");
      stop("هنا يجب أن يأتي " + what + ".");
    }
    while (i < text.length && NAME_CHAR.test(text[i])) i++;
    return text.slice(start, i);
  }

  /** Text or an attribute value with its entities replaced. */
  function decode(raw: string, at: number): string {
    return raw.replace(/&([^;&<\s]*)(;?)/g, (whole, body: string, semi: string, offset: number) => {
      const here = at + offset;
      if (!semi) stop("الحرف & له معنى خاص في XML. اكتبه &amp; (وإن قصدت رمزًا مثل &lt; فأنهِه بـ ;).", here);
      if (body.startsWith("#")) {
        const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : /^#\d+$/.test(body) ? Number(body.slice(1)) : NaN;
        if (!Number.isFinite(code) || code < 1 || code > 0x10ffff) stop("«" + whole + "» ليس رمز حرف صحيحًا.", here);
        return String.fromCodePoint(code);
      }
      if (!Object.prototype.hasOwnProperty.call(ENTITIES, body)) stop("«" + whole + "» غير معروف في XML. المعروف خمسة فقط: &lt; &gt; &amp; &quot; &apos;", here);
      return ENTITIES[body];
    });
  }

  function comment(): XmlNode {
    const start = i;
    const end = text.indexOf("-->", i + 4);
    if (end < 0) stop("تعليق بدأ بـ <!-- ولم يُغلق بـ -->.", start);
    const body = text.slice(i + 4, end);
    if (body.includes("--")) stop("داخل التعليق لا يُكتب -- (شرطتان متتاليتان).", start + 4 + body.indexOf("--"));
    i = end + 3;
    return { kind: "comment", text: body };
  }

  function element(depth: number): XmlElement {
    const start = i;
    if (depth > XML_LIMITS.depth) stop("تداخل عميق جدًّا (أكثر من " + XML_LIMITS.depth + " مستوى).");
    if (++nodes > XML_LIMITS.nodes) stop("الوثيقة أكبر من حدّ هذا المحرّر (" + XML_LIMITS.nodes + " عنصر).");
    i++;   // <
    const tag = name("اسم الوسم");
    const el: XmlElement = { kind: "element", name: tag, attributes: [], children: [], line: lineOf(start) };
    for (;;) {
      const before = i;
      skipSpace();
      if (i >= text.length) stop("الوسم <" + tag + "> لم يكتمل: ينقصه >.", start);
      if (text[i] === ">") { i++; break; }
      if (text[i] === "/") {
        if (text[i + 1] !== ">") stop("بعد / في نهاية الوسم يأتي > مباشرة: <" + tag + " />.");
        i += 2;
        return el;
      }
      if (text[i] === "<") stop("الوسم <" + tag + "> لم يُغلق بـ > قبل بداية وسم جديد.", start);
      if (i === before) stop("ضع مسافة بين اسم الوسم والخاصية: <" + tag + " خاصية=\"قيمة\">.");
      const attrAt = i;
      const attr = name("اسم الخاصية");
      skipSpace();
      if (text[i] !== "=") stop("الخاصية «" + attr + "» تحتاج قيمة: " + attr + "=\"…\". (في XML لا خاصية بلا قيمة.)", attrAt);
      i++;
      skipSpace();
      const quote = text[i];
      if (quote !== '"' && quote !== "'") stop("قيمة الخاصية «" + attr + "» تُكتب بين علامتَي اقتباس: " + attr + "=\"…\".");
      const close = text.indexOf(quote, i + 1);
      if (close < 0) stop("قيمة الخاصية «" + attr + "» فُتحت بعلامة اقتباس ولم تُغلق.", i);
      const raw = text.slice(i + 1, close);
      if (raw.includes("<")) stop("الحرف < لا يُكتب داخل قيمة خاصية. اكتبه &lt;", i + 1 + raw.indexOf("<"));
      if (el.attributes.some(a => a.name === attr)) stop("الخاصية «" + attr + "» مكتوبة مرتين في الوسم <" + tag + ">.", attrAt);
      el.attributes.push({ name: attr, value: decode(raw, i + 1) });
      i = close + 1;
    }
    // content
    for (;;) {
      if (i >= text.length) stop("الوسم <" + tag + "> فُتح في السطر " + el.line + " ولم يُغلق. أضف </" + tag + ">.", start);
      if (text[i] !== "<") {
        const next = text.indexOf("<", i);
        const end = next < 0 ? text.length : next;
        const raw = text.slice(i, end);
        if (raw.includes("]]>")) stop("«]]>» لا تُكتب في النص إلا لإغلاق CDATA.", i + raw.indexOf("]]>"));
        el.children.push({ kind: "text", text: decode(raw, i) });
        i = end;
        continue;
      }
      if (text.startsWith("<!--", i)) { el.children.push(comment()); continue; }
      if (text.startsWith("<![CDATA[", i)) {
        const end = text.indexOf("]]>", i + 9);
        if (end < 0) stop("قسم CDATA بدأ ولم يُغلق بـ ]]>.");
        el.children.push({ kind: "text", text: text.slice(i + 9, end) });
        i = end + 3;
        continue;
      }
      if (text.startsWith("<?", i)) {
        if (/^<\?xml[\s?]/i.test(text.slice(i, i + 6))) stop("السطر <?xml …?> يأتي مرة واحدة فقط، في أول الوثيقة.");
        const end = text.indexOf("?>", i + 2);
        if (end < 0) stop("تعليمة بدأت بـ <? ولم تُغلق بـ ?>.");
        i = end + 2;
        continue;
      }
      if (text.startsWith("<!", i)) stop("«" + text.slice(i, i + 9).split(/\s/)[0] + "» غير مدعوم في هذا المحرّر التعليمي.");
      if (text[i + 1] === "/") {
        const closeAt = i;
        i += 2;
        const closing = name("اسم الوسم بعد </");
        skipSpace();
        if (text[i] !== ">") stop("وسم الإغلاق </" + closing + " ينقصه >.", closeAt);
        i++;
        if (closing !== tag) {
          if (closing.toLowerCase() === tag.toLowerCase()) stop("</" + closing + "> لا يطابق <" + tag + ">: XML يفرّق بين الأحرف الكبيرة والصغيرة. اكتب </" + tag + ">.", closeAt);
          stop("وجدنا </" + closing + "> لكن الوسم المفتوح هو <" + tag + "> (السطر " + el.line + "). أغلق <" + tag + "> أولًا: الوسوم تُغلق بعكس ترتيب فتحها.", closeAt);
        }
        return el;
      }
      el.children.push(element(depth + 1));
    }
  }

  try {
    if (new TextEncoder().encode(text).length > XML_LIMITS.bytes) stop("الوثيقة أكبر من حدّ هذا المحرّر (64KB).", 0);
    if (!text.trim()) stop("الوثيقة فارغة. ابدأ بعنصر جذر، مثل <Persons> … </Persons>.", 0);
    let declaration = false;
    if (text.startsWith("<?xml") && /\s|\?/.test(text[5] ?? "")) {
      const end = text.indexOf("?>");
      if (end < 0) stop("السطر الأول <?xml … لم يُغلق بـ ?>.", 0);
      const body = text.slice(5, end);
      if (!/\bversion\s*=\s*(["'])1\.[01]\1/.test(body)) stop("السطر الأول يُكتب: <?xml version=\"1.0\" encoding=\"utf-8\"?>", 0);
      declaration = true;
      i = end + 2;
    } else if (/^\s+<\?xml/.test(text)) stop("السطر <?xml …?> يجب أن يكون أول شيء في الوثيقة، بلا مسافة أو سطر فارغ قبله.", text.indexOf("<?xml"));
    let root: XmlElement | null = null;
    for (;;) {
      const at = i;
      skipSpace();
      if (i >= text.length) break;
      if (text[i] !== "<") {
        i = at;
        const next = text.indexOf("<", i);
        const stray = text.slice(i, next < 0 ? text.length : next).trim();
        stop(root ? "نصّ بعد إغلاق العنصر الجذر: «" + stray.slice(0, 20) + "». كل المحتوى يكون داخل العنصر الجذر <" + root.name + ">." : "نصّ قبل العنصر الجذر: «" + stray.slice(0, 20) + "». الوثيقة تبدأ بوسم.", i + text.slice(i).search(/\S/));
      }
      if (text.startsWith("<!--", i)) { comment(); continue; }
      if (text.startsWith("<?xml", i) && /\s|\?/.test(text[i + 5] ?? "")) stop("السطر <?xml …?> يأتي مرة واحدة فقط، في أول الوثيقة.");
      if (text.startsWith("<?", i)) { const end = text.indexOf("?>", i + 2); if (end < 0) stop("تعليمة بدأت بـ <? ولم تُغلق بـ ?>."); i = end + 2; continue; }
      if (text.startsWith("<!DOCTYPE", i)) stop("<!DOCTYPE …> غير مدعوم في هذا المحرّر التعليمي.");
      if (text.startsWith("<!", i)) stop("«" + text.slice(i, i + 9).split(/\s/)[0] + "» ليس في مكانه هنا.");
      if (text[i + 1] === "/") stop("وسم إغلاق «" + text.slice(i, i + 20).split(">")[0] + ">» بلا وسم مفتوح قبله.");
      if (root) stop("للوثيقة عنصر جذر واحد فقط. العنصر <" + root.name + "> أُغلق، ثم بدأ عنصر ثانٍ <" + (/^<([^\s>/]+)/.exec(text.slice(i))?.[1] ?? "") + "> في السطر " + lineOf(i) + ". ضع العناصر كلها داخل عنصر واحد يجمعها.");
      root = element(1);
    }
    if (!root) stop("لا يوجد عنصر جذر. الوثيقة تحتاج عنصرًا واحدًا يحوي كل شيء.", 0);
    return { ok: true, declaration, root: root!, elements: nodes };
  } catch (e) {
    if (e instanceof Stop) return { ok: false, error: { message: e.message, ...where(e.at) } };
    throw e;
  }
}

// ── reading the tree ─────────────────────────────────────────────────────────────────────────────────────────────────
export const childElements = (el: XmlElement): XmlElement[] => el.children.filter((c): c is XmlElement => c.kind === "element");
/** The text directly inside an element (its text children joined, trimmed). */
export const ownText = (el: XmlElement): string => el.children.filter(c => c.kind === "text").map(c => (c as { text: string }).text).join("").trim();

/** Elements reached by a path of names from the root: "Persons/Person/Name" (the first name is the root's). */
export function elementsAt(root: XmlElement, path: string): XmlElement[] {
  const parts = path.split("/").map(p => p.trim()).filter(Boolean);
  if (!parts.length || parts[0] !== root.name) return [];
  let level: XmlElement[] = [root];
  for (const part of parts.slice(1)) level = level.flatMap(el => childElements(el).filter(c => c.name === part));
  return level;
}

/**
 * A document that is a LIST OF RECORDS — the root holds elements of one name, and each of them holds only simple fields (child
 * elements with text, and/or attributes) — as a table: the bridge to a database table. Otherwise null.
 */
export function xmlRecords(root: XmlElement): { record: string; columns: string[]; rows: string[][] } | null {
  const records = childElements(root);
  if (records.length < 1 || records.some(r => r.name !== records[0].name)) return null;
  if (root.children.some(c => c.kind === "text" && c.text.trim())) return null;
  const columns: string[] = [];
  const rows: Map<string, string>[] = [];
  for (const rec of records) {
    const cells = new Map<string, string>();
    for (const a of rec.attributes) cells.set("@" + a.name, a.value);
    const fields = childElements(rec);
    if (rec.children.some(c => c.kind === "text" && c.text.trim()) && fields.length) return null;
    for (const f of fields) {
      if (childElements(f).length || cells.has(f.name)) return null;
      cells.set(f.name, ownText(f));
    }
    if (!cells.size) return null;
    for (const k of cells.keys()) if (!columns.includes(k)) columns.push(k);
    rows.push(cells);
  }
  return { record: records[0].name, columns, rows: rows.map(r => columns.map(c => r.get(c) ?? "")) };
}
