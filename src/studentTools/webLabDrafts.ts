// WL (docs/enterprise-883589-web-languages-plan.md §14) — the SQL, XML and HTML + CSS editors' text ON THIS DEVICE, in a COURSE BOOK
// only — never in an exam or an assignment: the dock asks for a draft only in a book, as it does for the C# editor, the diagram
// editor and the network lab. The text is saved as it is typed and restored when the tool opens again.
// Everything lives in this browser's localStorage only: nothing is sent, stored by the platform, graded, or anyone's answer.
// Every read is checked (types, sizes) — anything else is ignored, never half-used; a storage failure (private mode, quota) is no
// error: the editor simply keeps working without it.

export const SQL_DRAFT_KEY = "eb.sqlEditor.draft.v1";
export const XML_DRAFT_KEY = "eb.xmlEditor.draft.v1";
export const WEB_DRAFT_KEY = "eb.webEditor.draft.v1";
export const REGEX_DRAFT_KEY = "eb.regexEditor.draft.v1";
/** RT1 — «محرّر زمن التشغيل» of the book 899271d keeps its code the same way (a text draft, in a book only). */
export const RUNTIME_DRAFT_KEY = "eb.runtimeEditor.draft.v1";

const storage = (): Storage | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };

/** A saved text no longer than `max`, or null. */
export function readTextDraft(key: string, max: number): string | null {
  try {
    const raw = storage()?.getItem(key);
    if (typeof raw !== "string") return null;
    const v: unknown = JSON.parse(raw);
    return typeof v === "string" && v.length <= max ? v : null;
  } catch { return null; }
}
export function writeTextDraft(key: string, text: string, max: number): void {
  try { if (text.length <= max) storage()?.setItem(key, JSON.stringify(text)); } catch { /* no storage: the editor works without a draft */ }
}
/** A saved page (its HTML and its style sheet), each no longer than `max`, or null. */
export function readFilesDraft(key: string, max: number): { html: string; css: string } | null {
  try {
    const raw = storage()?.getItem(key);
    if (typeof raw !== "string") return null;
    const v = JSON.parse(raw) as { html?: unknown; css?: unknown } | null;
    if (!v || typeof v !== "object" || Array.isArray(v) || Object.keys(v).some(k => k !== "html" && k !== "css")) return null;
    return typeof v.html === "string" && typeof v.css === "string" && v.html.length <= max && v.css.length <= max ? { html: v.html, css: v.css } : null;
  } catch { return null; }
}
export function writeFilesDraft(key: string, files: { html: string; css: string }, max: number): void {
  try { if (files.html.length <= max && files.css.length <= max) storage()?.setItem(key, JSON.stringify({ html: files.html, css: files.css })); } catch { /* as above */ }
}
export function clearDraft(key: string): void { try { storage()?.removeItem(key); } catch { /* as above */ } }

/** WL-R — the Regex editor's work: the pattern and its two test lists (one value per line). Each no longer than `max`, or null. */
export type RegexDraft = { pattern: string; accept: string; reject: string };
export function readRegexDraft(key: string, max: number): RegexDraft | null {
  try {
    const raw = storage()?.getItem(key);
    if (typeof raw !== "string") return null;
    const v = JSON.parse(raw) as Record<string, unknown> | null;
    if (!v || typeof v !== "object" || Array.isArray(v) || Object.keys(v).some(k => k !== "pattern" && k !== "accept" && k !== "reject")) return null;
    const ok = (x: unknown): x is string => typeof x === "string" && x.length <= max;
    return ok(v.pattern) && ok(v.accept) && ok(v.reject) ? { pattern: v.pattern, accept: v.accept, reject: v.reject } : null;
  } catch { return null; }
}
export function writeRegexDraft(key: string, d: RegexDraft, max: number): void {
  try { if ([d.pattern, d.accept, d.reject].every(x => x.length <= max)) storage()?.setItem(key, JSON.stringify({ pattern: d.pattern, accept: d.accept, reject: d.reject })); } catch { /* as above */ }
}
