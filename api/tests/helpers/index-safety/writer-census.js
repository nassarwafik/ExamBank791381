// Phase H1-3 Review Fix 1 — the WRITE CENSUS behind the writer guard (api/tests/member-index-writers-h13.test.js).
//
// It reads API source text (comments removed, line numbers kept) and finds, in EVERY file:
//   - whether the file names a student or class document location: the literal "platform/users/" or "platform/classes/", a name the file
//     binds to one (`const UP = "platform/users/"`), or such a name another file exports and this one imports or reads as a member
//     (`memberIndex.USER_PREFIX`); and the names and helpers it builds from one (`const blobName = CLASS_PREFIX + …`,
//     `const docName = id => USER_PREFIX + …`, `x ? USER_PREFIX + … : ""`);
//   - whether it writes anything at all (a write primitive of platform-storage, an alias of one, or a blob client's upload / delete);
//   - its RAW WRITE SITES: a write call (or a blob client's upload / delete) whose blob-name argument is built from such a location,
//     each marked `maintained` when it sits inside the arguments of a memberIndex.<writer>(…) call.
// It is a heuristic over text, never a proof: a name that only arrives as a parameter, or is computed from pieces, is not seen. The
// behavioural tests are the proof; this is the tripwire that makes a NEW writing site fail CI until it is classified.
"use strict";
const { readFileSync, readdirSync, statSync } = require("node:fs");
const { join, relative } = require("node:path");

const REFERENCE_FIELDS = "classId|sharedClasses|transferHistory|sharedHistory|ownerId";
const LOCATION_LITERAL = "[\"'`]platform\\/(?:users|classes)\\/";
const WRITE_FNS = ["mutateJsonWithRetry", "mutateJson", "uploadJsonConditional", "uploadJson", "deleteBlobConditional", "deleteBlob", "createOnly", "writeJson"];
const WRITE_FN_RE = new RegExp("\\b(" + WRITE_FNS.join("|") + ")\\b");
const CLIENT_WRITES = "upload|uploadData|delete|deleteIfExists|setMetadata|commitBlockList";
const ANY_WRITE = new RegExp(WRITE_FN_RE.source + "|\\.(" + CLIENT_WRITES + ")\\(");
// one call argument: text without a top-level comma, with up to two levels of balanced parentheses
const ARG = "([^,()]*(?:\\([^()]*(?:\\([^()]*\\)[^()]*)*\\)[^,()]*)*)";

/** Comments removed (block comments keep their line breaks, so line numbers stay those of the file). */
const stripComments = text => text
  .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ""))
  .split("\n").map(l => l.replace(/(^|[^:"'`\\])\/\/.*$/, "$1")).join("\n");

/** Every .js file under `dir` except tests → { "functions/x.js": stripped source }. */
function loadSource(dir) {
  const out = {};
  const walk = d => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (n.endsWith(".js") && !n.endsWith(".test.js")) out[relative(dir, p).split("\\").join("/")] = stripComments(readFileSync(p, "utf8"));
    }
  };
  walk(dir);
  return out;
}

const esc = s => s.replace(/[$]/g, "\\$");
const alt = names => [...names].map(esc).join("|") || "\\b\\B";
const boundTo = text => new Set([...text.matchAll(/\b([A-Za-z_$][\w$]*)\s*=\s*["'`]platform\/(?:users|classes)\/["'`]/g)].map(m => m[1]));
const exportsOf = text => {
  const m = text.match(/module\.exports\s*=\s*\{([^}]*)\}/);
  return new Set(m ? m[1].split(",").map(x => x.trim().split(":")[0].trim()).filter(Boolean) : []);
};

function census(source) {
  const bound = Object.fromEntries(Object.keys(source).map(f => [f, boundTo(source[f])]));
  const shared = new Set(Object.keys(source).flatMap(f => [...bound[f]].filter(n => exportsOf(source[f]).has(n))));

  const locationNames = file => {
    const text = source[file], names = new Set(bound[file]);
    for (const n of shared) if (new RegExp("\\{[^}]*\\b" + esc(n) + "\\b[^}]*\\}\\s*=\\s*require|\\.\\s*" + esc(n) + "\\b").test(text)) names.add(n);
    for (let grew = true; grew;) {
      grew = false;
      const starts = new RegExp("(?:^|[?:]\\s*)(?:String\\()?\\s*(?:(?:[\\w$]+\\.)?(?:" + alt(names) + ")\\b|" + LOCATION_LITERAL + ")");
      const consider = (name, expr) => { if (starts.test(expr) && !/^\s*await\b/.test(expr) && !names.has(name)) { names.add(name); grew = true; } };
      for (const m of text.matchAll(/(?:const|let|var|,)\s*([\w$]+)\s*=\s*(?:(?:\([^)]*\)|[\w$]+)\s*=>\s*)?([^;\n]*)/g)) consider(m[1], m[2]);
      for (const m of text.matchAll(/function\s+([\w$]+)\s*\([^)]*\)\s*\{\s*return\s+([^;\n]*)/g)) consider(m[1], m[2]);
    }
    return names;
  };
  const writeAliases = text => {
    const a = new Set(WRITE_FNS);
    for (const m of text.matchAll(/(?:^|[\s,;(])([\w$]+)\s*=(?![=>])\s*([^;,\n]*)/g)) if (WRITE_FN_RE.test(m[2]) && !/=>|\(\s*[\w$]+\s*,/.test(m[2])) a.add(m[1]);
    for (const m of text.matchAll(/(?:const|let|var)\s*\{([^}]*)\}\s*=\s*deps\b/g)) {
      for (const part of m[1].split(",")) {
        const [k, v] = part.split(":").map(x => x && x.trim().split("=")[0].trim());
        if (WRITE_FNS.includes(k)) a.add(v || k);
      }
    }
    return a;
  };
  const maintainedSpans = text => {
    const spans = [];
    for (const m of text.matchAll(/memberIndex\.\w+\(/g)) {
      let depth = 0, i = m.index + m[0].length - 1;
      for (; i < text.length; i++) { if (text[i] === "(") depth++; else if (text[i] === ")" && !--depth) break; }
      spans.push([m.index, i]);
    }
    return spans;
  };

  const files = {};
  for (const file of Object.keys(source)) {
    const text = source[file], names = locationNames(file);
    const namesLocation = names.size > 0 || new RegExp(LOCATION_LITERAL).test(text);
    const writes = ANY_WRITE.test(text) || [...writeAliases(text)].some(a => !WRITE_FNS.includes(a));
    const sites = [];
    if (namesLocation) {
      const isLocation = new RegExp("(?:^|[^\\w$.])(?:" + alt(names) + ")\\b|\\.\\s*(?:" + alt([...shared]) + ")\\b|" + LOCATION_LITERAL);
      const lineOf = i => text.slice(0, i).split("\n").length;
      const spans = maintainedSpans(text);
      const call = new RegExp("(?<![\\w$.]|function\\s{1,9})(?:[\\w$]+\\.)?(" + alt(writeAliases(text)) + ")\\)?\\s*\\(\\s*[\\w$.]+\\s*,\\s*" + ARG, "g");
      for (const m of text.matchAll(call)) if (isLocation.test(m[2])) sites.push({ at: m.index, text: m[1] + "(…, " + m[2].trim().slice(0, 60) + ")" });
      const client = new RegExp("getB(?:lockB)?lobClient\\(" + ARG + "\\)\\s*\\.\\s*(" + CLIENT_WRITES + ")\\(", "g");
      for (const m of text.matchAll(client)) if (isLocation.test(m[1])) sites.push({ at: m.index, text: "client(" + m[1].trim().slice(0, 60) + ")." + m[2] });
      for (const s of sites) { s.line = lineOf(s.at); s.maintained = spans.some(([a, b]) => s.at > a && s.at < b); }
      sites.sort((x, y) => x.at - y.at);
    }
    files[file] = { namesLocation, writes, sites: sites.map(({ line, text: t, maintained }) => ({ line, text: t, maintained })), ...everyWrite(text, writeAliases(text), maintainedSpans(text)) };
  }
  return files;
}

/**
 * Follow-up FU1 (independent review of H1-3, R2) — for the files whose writes are pinned one by one (the maintained writers):
 *   - `calls`: EVERY write call of the file, whatever its blob-name argument (a write primitive or an alias of one, and a blob client's
 *     upload / delete), as `[maintained] ` or `[raw] ` + the call's first 60 characters (spaces collapsed) — a write whose name only
 *     arrives as a parameter is listed too, so a new write call of ANY kind changes the list;
 *   - `references`: every line that sets a reference field (REFERENCE_ASSIGNMENT) OUTSIDE a memberIndex.<writer>(…) call, trimmed —
 *     a reference change added to an existing raw write's mutator (census gap E) changes the list.
 */
function everyWrite(text, aliases, spans) {
  const inSpan = at => spans.some(([a, b]) => at > a && at < b);
  const sig = (at, body) => (inSpan(at) ? "[maintained] " : "[raw] ") + body.replace(/\s+/g, " ").trim().slice(0, 60);
  const calls = [];
  const call = new RegExp("(?<![\\w$.]|function\\s{1,9})(?:[\\w$]+\\.)?(?:" + alt(aliases) + ")\\)?\\s*\\(", "g");
  for (const m of text.matchAll(call)) calls.push({ at: m.index, text: sig(m.index, text.slice(m.index, m.index + 90)) });
  const client = new RegExp("(?:getB(?:lockB)?lobClient\\(" + ARG + "\\)|[\\w$]+)\\s*\\.\\s*(?:" + CLIENT_WRITES + ")\\(", "g");
  for (const m of text.matchAll(client)) calls.push({ at: m.index, text: sig(m.index, "client " + text.slice(m.index, m.index + 90)) });
  calls.sort((x, y) => x.at - y.at);
  const references = [];
  let offset = 0;
  for (const line of text.split("\n")) {
    if (REFERENCE_ASSIGNMENT.test(line) && !inSpan(offset + line.search(/\S/))) references.push(line.trim().slice(0, 100));
    offset += line.length + 1;
  }
  return { calls: calls.map(c => c.text), references };
}

// a reference field set in any written form: a property or bracket assignment, an object key next to a spread (an updated copy), a key
// of a known destination variable, Object.assign with the key, or a delete
const REFERENCE_ASSIGNMENT = new RegExp([
  "\\.(" + REFERENCE_FIELDS + ")\\s*=[^=]",
  "\\[\\s*[\"'`](" + REFERENCE_FIELDS + ")[\"'`]\\s*\\]\\s*=[^=]",
  "(?<![.\\w])classId:\\s*(to|toClassId|newClassId|targetClassId)\\b",
  "(?<![.\\w])(sharedClasses|transferHistory|sharedHistory):",
  "(?<![.\\w])ownerId:\\s*(to|accountId|owner\\.accountId)\\b",
  "\\{\\s*\\.\\.\\.[\\w$.()]+\\s*,[^{}]*(?<![.\\w$])(" + REFERENCE_FIELDS + ")\\s*:",
  "Object\\.assign\\([^)]*(?<![.\\w$])(" + REFERENCE_FIELDS + ")\\s*:",
  "delete\\s+[\\w$.]+(\\.(" + REFERENCE_FIELDS + ")\\b|\\[\\s*[\"'`](" + REFERENCE_FIELDS + ")[\"'`]\\s*\\])"
].join("|"));

module.exports = { stripComments, loadSource, census, REFERENCE_ASSIGNMENT, ANY_WRITE };
