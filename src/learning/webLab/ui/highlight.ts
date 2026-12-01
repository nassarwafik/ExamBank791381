// WL — colours for the editors' code: small tokenizers that cut the text into pieces with a class. Presentation only: nothing here
// decides what the code means (the engines do), and every character of the text comes out again, in order, unchanged.

/** [class, text] — class "" = plain. */
export type Piece = [string, string];
export type CodeLanguage = "sql" | "xml" | "html" | "css";

const SQL_WORDS = new Set(("SELECT FROM WHERE GROUP ORDER BY HAVING INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE DROP AND OR NOT NULL IS IN LIKE BETWEEN AS ON JOIN INNER LEFT OUTER CROSS DISTINCT TOP ASC DESC "
  + "PRIMARY KEY FOREIGN REFERENCES UNIQUE CHECK DEFAULT IDENTITY CONSTRAINT DECLARE GO PRINT USE CAST").split(" "));
const SQL_TYPES = new Set("INT INTEGER BIGINT SMALLINT TINYINT DECIMAL NUMERIC MONEY FLOAT REAL NVARCHAR VARCHAR NCHAR CHAR DATE DATETIME BIT".split(" "));
const SQL_FUNCTIONS = new Set("COUNT SUM AVG MIN MAX LEN UPPER LOWER YEAR MONTH DAY GETDATE ROUND ABS ISNULL LTRIM RTRIM TRIM".split(" "));

function sql(text: string): Piece[] {
  const out: Piece[] = [];
  const re = /(--[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(N?'(?:[^']|'')*'?)|(@[A-Za-z0-9_֐-ۿ]+)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|(\[[^\]\n]*\]?)/g;
  let at = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > at) out.push(["", text.slice(at, m.index)]);
    const t = m[0], up = t.toUpperCase();
    out.push([m[1] ? "com" : m[2] ? "str" : m[3] ? "par" : m[4] ? "num" : m[5] ? (SQL_WORDS.has(up) ? "kw" : SQL_TYPES.has(up) ? "typ" : SQL_FUNCTIONS.has(up) ? "fn" : "") : "", t]);
    at = m.index + t.length;
  }
  if (at < text.length) out.push(["", text.slice(at)]);
  return out;
}

function css(text: string): Piece[] {
  const out: Piece[] = [];
  // depth of { }, and whether the innermost block holds declarations (a rule) or rules (@media)
  const blocks: boolean[] = [];
  let i = 0, prelude = "", value = false;
  const push = (cls: string, s: string) => { if (s) out.push([cls, s]); };
  while (i < text.length) {
    const c = text[i];
    if (c === "/" && text[i + 1] === "*") { const end = text.indexOf("*/", i + 2); const j = end < 0 ? text.length : end + 2; push("com", text.slice(i, j)); i = j; continue; }
    if (c === '"' || c === "'") { const end = text.indexOf(c, i + 1); const j = end < 0 ? text.length : end + 1; push("str", text.slice(i, j)); i = j; continue; }
    const inRule = blocks.length > 0 && blocks[blocks.length - 1];
    if (c === "{") { blocks.push(!/^\s*@media/i.test(prelude)); prelude = ""; value = false; push("punc", c); i++; continue; }
    if (c === "}") { blocks.pop(); prelude = ""; value = false; push("punc", c); i++; continue; }
    if (inRule) {
      if (c === ":" && !value) { value = true; push("punc", c); i++; continue; }
      if (c === ";") { value = false; push("punc", c); i++; continue; }
      let j = i;
      while (j < text.length && !"{}:;\"'".includes(text[j]) && !(text[j] === "/" && text[j + 1] === "*")) j++;
      if (j === i) j = i + 1;
      push(value ? "val" : "prop", text.slice(i, j));
      i = j;
      continue;
    }
    let j = i;
    while (j < text.length && !"{}\"'".includes(text[j]) && !(text[j] === "/" && text[j + 1] === "*")) j++;
    if (j === i) j = i + 1;
    const piece = text.slice(i, j);
    prelude += piece;
    push(/^\s*@/.test(prelude) ? "kw" : "sel", piece);
    i = j;
  }
  return out;
}

function markup(text: string, html: boolean): Piece[] {
  const out: Piece[] = [];
  const push = (cls: string, s: string) => { if (s) out.push([cls, s]); };
  let i = 0;
  while (i < text.length) {
    const lt = text.indexOf("<", i);
    if (lt < 0) { entities(text.slice(i), push); break; }
    entities(text.slice(i, lt), push);
    if (text.startsWith("<!--", lt)) { const end = text.indexOf("-->", lt + 4); const j = end < 0 ? text.length : end + 3; push("com", text.slice(lt, j)); i = j; continue; }
    if (text.startsWith("<![CDATA[", lt)) { const end = text.indexOf("]]>", lt + 9); const j = end < 0 ? text.length : end + 3; push("str", text.slice(lt, j)); i = j; continue; }
    if (text[lt + 1] === "!" || text[lt + 1] === "?") { const end = text.indexOf(">", lt); const j = end < 0 ? text.length : end + 1; push("kw", text.slice(lt, j)); i = j; continue; }
    const m = /^<\/?[A-Za-z_֐-ۿ][^\s/>]*/.exec(text.slice(lt));
    if (!m) { push("", "<"); i = lt + 1; continue; }
    const open = m[0].startsWith("</") ? 2 : 1;
    push("punc", m[0].slice(0, open));
    const name = m[0].slice(open);
    push("tag", name);
    i = lt + m[0].length;
    // attributes, up to >
    while (i < text.length && text[i] !== ">") {
      const c = text[i];
      if (c === '"' || c === "'") { const end = text.indexOf(c, i + 1); const j = end < 0 ? text.length : end + 1; push("val", text.slice(i, j)); i = j; continue; }
      if (c === "<") break;
      const a = /^[^\s=>"'/<]+/.exec(text.slice(i));
      if (a) { push("attr", a[0]); i += a[0].length; continue; }
      push(c === "=" || c === "/" ? "punc" : "", c);
      i++;
    }
    if (text[i] === ">") { push("punc", ">"); i++; }
    if (html && open === 1 && name.toLowerCase() === "style") {
      const end = text.slice(i).search(/<\/style/i);
      const j = end < 0 ? text.length : i + end;
      out.push(...css(text.slice(i, j)));
      i = j;
    }
  }
  return out;
}
function entities(text: string, push: (cls: string, s: string) => void) {
  let at = 0;
  for (const m of text.matchAll(/&[#A-Za-z0-9]+;/g)) { push("", text.slice(at, m.index)); push("num", m[0]); at = m.index + m[0].length; }
  push("", text.slice(at));
}

export function highlight(language: CodeLanguage, text: string): Piece[] {
  return language === "sql" ? sql(text) : language === "css" ? css(text) : markup(text, language === "html");
}
