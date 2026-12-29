#!/usr/bin/env node
// BNET3 (docs/enterprise-bnet-excellence.md) — does the help before the answer tell an answer of its page?
//   node scripts/bagrut-course/791381b/premium/leaks.mjs [m03 …]     lists what it finds; exit 1 when there is something
// Everything the learner can open BEFORE answering (the card, the stages, the reason, the pages of the two books) is compared with the key of
// every answer of the same page: a written answer or an accepted spelling; the whole text of a right option; a word that only the right option
// has. What the exam itself prints on the page is no secret. A true / false statement is judged by words, not by a token: the help never uses them.
import { fileURLToPath } from "node:url";
import { buildCourse, loadCourse } from "../../../build-bagrut-course.mjs";

const norm = t => String(t ?? "").replace(/[\u2066-\u2069\u200e\u200f`]/g, "").replace(/[\u064B-\u0652\u0670]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\u00a0/g, " ").toLowerCase().replace(/\s+/g, " ").trim();
const words = t => norm(t).split(/[\s,،؛:;()«»"'—–؟?!…]+/).map(w => w.replace(/^\.+|\.+$/g, "")).filter(w => w.length > 1);
const COMMON = new Set("في من الي علي عن مع هو هي ان او ثم كل بين غير لا ليس هذا هذه التي الذي فقط اي ما قد عند بعد قبل بواسطه يكون تكون واحد واحده عنوان الشبكه شبكه جهاز الجهاز الحاسوب حاسوب بروتوكول طبقه المعطيات the and of to a".split(" "));
const JUDGES = /غير صحيح|القول (صحيح|خاطي)|الجمله (صحيحه|خاطيه)|الاجابه الصحيحه هي|الجواب هو/;
const has = (text, s) => s.length > 1 && new RegExp("(?<![\\p{L}\\p{N}./-])" + s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\p{L}\\p{N}/-]|\\.\\d)", "u").test(text);

export function leaksOf(page) {
  const help = page.blocks.find(b => b.guidedType === "staged-help"), card = page.blocks.find(b => b.id.endsWith("-t01"));
  if (!help) return [];
  const c = help.config, told = norm([card ? card.spans.map(s => s.text).join("") : "", ...c.stages.map(s => s.text), c.why.text, c.lesson.text, ...c.path.map(r => r.text)].join(" | "));
  const answers = page.blocks.filter(b => b.type === "practice");
  const prompts = answers.map(b => [b.question.prompt, ...(b.question.items ?? []).map(i => i.text), ...(b.question.bank ?? []), ...(b.question.right ?? []).map(i => i.text), ...(b.question.left ?? []).map(i => i.text)].join(" ")).join(" ");
  const shown = norm([page.title, prompts, ...page.blocks.filter(b => b !== help && b !== card && b.type !== "practice" && b.type !== "simulation").map(b => [b.alt, b.code, b.caption, ...(b.spans ?? []).map(s => s.text), ...(b.headers ?? []), ...(b.rows ?? []).flat()].join(" "))].join(" | "));
  const out = [];
  for (const b of answers) {
    const q = b.question, no = b.id.slice(b.id.lastIndexOf("-") + 1);
    if (q.kind === "shortInput") for (const a of [q.answer, ...(q.accept ?? [])].map(norm)) { if (has(told, a) && !has(shown, a)) out.push([no, a]); }
    if (q.kind === "multipleChoice") {
      const strip = t => t.replace(/^\s*(?:[أبجدهو]ـ?|\d+|[IVX]+)\.\s+/, ""), right = strip(q.options.find(o => o.correct).text), wrong = new Set(q.options.filter(o => !o.correct).flatMap(o => words(strip(o.text))));
      if (has(told, norm(right)) && !has(shown, norm(right))) out.push([no, norm(right)]);
      for (const w of new Set(words(right))) if (!wrong.has(w) && !COMMON.has(w) && (/[a-z0-9]/.test(w) || words(right).length <= 3) && has(told, w) && !has(shown, w)) out.push([no, w]);
    }
    if (q.kind === "trueFalse" && JUDGES.test(told)) out.push([no, told.match(JUDGES)[0]]);
  }
  return [...new Map(out.map(x => [x.join("|"), x])).values()];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const only = process.argv.slice(2);
  const { modules } = buildCourse(await loadCourse("791381b"));
  let n = 0;
  for (const m of modules) if (!only.length || only.some(o => m.id.endsWith("-" + o))) for (const l of m.lessons) for (const p of l.pages) for (const [no, what] of leaksOf(p)) { n++; console.log(p.id.slice(8), no, "«" + what + "»"); }
  console.log(n ? n + " to look at" : "no leak");
  process.exit(n ? 1 : 0);
}
