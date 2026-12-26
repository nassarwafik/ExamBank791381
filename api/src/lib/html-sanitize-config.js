const sanitizeHtml = require("sanitize-html");

// Shared sanitize-html configuration for untrusted content coming from teacher-uploaded files
// (HTML files directly, and DOCX files converted to HTML by mammoth). Unlike import-html-exam.js's
// bespoke mini-parser — built only for trusted, self-authored exam pages and never designed as a
// general sanitizer — anything reaching this config is genuinely untrusted input and must be
// stripped of scripts/styles/event handlers/remote resource references.

const SANITIZE_HTML_OPTIONS = {
  allowedTags: [
    "p", "br", "strong", "em", "b", "i", "u",
    "table", "thead", "tbody", "tr", "th", "td",
    "ul", "ol", "li", "img", "sub", "sup", "span", "div"
  ],
  allowedAttributes: {
    img: ["src", "alt"],
    table: ["border"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"]
  },
  // Only inline data: images are allowed - never let sanitized content reference (and later
  // trigger a fetch of) an arbitrary remote http(s) URL.
  allowedSchemesByTag: { img: ["data"] },
  disallowedTagsMode: "discard"
};

// sanitize-html (2.19.0) stops reading a document when more than 1000 elements are open at once and drops the rest without saying so
// (its guard against a small file that occupies the server for minutes). The teacher is told, so a missing question is never silent.
// A document exactly at the limit is told too: from here the two cannot be told apart.
const DEPTH_LIMIT = 1000;
const TOO_DEEP_WARNING = "الملف متداخل البنية أكثر من المسموح، وقد يكون جزء منه لم يُقرأ. راجع الأسئلة، أو احفظ الملف بتنسيق أبسط وأعد رفعه.";

function sanitizeImported(html) {
  let open = 0, deepest = 0;
  const clean = sanitizeHtml(html, {
    ...SANITIZE_HTML_OPTIONS,
    onOpenTag: () => { open += 1; if (open > deepest) deepest = open; },
    onCloseTag: () => { open -= 1; }
  });
  return { html: clean, warnings: deepest >= DEPTH_LIMIT ? [TOO_DEEP_WARNING] : [] };
}

module.exports = { SANITIZE_HTML_OPTIONS, TOO_DEEP_WARNING, sanitizeImported };
