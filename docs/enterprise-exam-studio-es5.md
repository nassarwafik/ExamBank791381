# ES5 — Exam Studio: the types of the subject first

Fifth phase of the Exam Studio simplification (after `docs/enterprise-exam-studio-es4.md`). Baseline: `origin/main`
`53a552217b844112f8193b54fa69cdecb74256b3`. No API, storage, grading or exam-format change. The classic layout's palette is as before, apart from the search.

## 1. The palette starts with what the teacher uses

- Above «جميع الأنواع», in the Studio only: «الشائع» (of the chosen subject), «المفضلة» (the types the teacher starred), «المستخدم مؤخرًا» (the last four).
- Subjects: «الشبكات» leads with CLI commands, the CLI simulator and SmartSim; «الحاسوب» with writing, completing and tracing C# code; «الأوتومات» with
  designing an automaton, designing a machine and tracing one. «عام» has the common types only. The five common types follow in every subject.
- It is an order, not a filter. Every type of the real catalog stays below, in its own order, whatever the subject; nothing counts the types in the UI.
- Until the teacher chooses, the subject written in the exam's blueprint decides, else «عام».
- «+» between two questions offers the subject's own types too, before the three common ones (the patterns with example content stay in the palette).
- Each entry names what it creates. «كتابة كود C#» is an empty C# question; the two patterns say «مثال تعدّله» and are the palette's existing ones
  (`src/codingPresets.ts`). Nothing changes the language or the key of a question that exists.

## 2. Search

- Defect corrected: the search wanted the catalog's exact spelling and word order. «إختيار متعدّد» found nothing.
- It now folds the usual Arabic spellings (the roster's `foldArabic`), takes the words in any order, with or without «ال», and knows the names teachers
  use («سي شارب»، «راوتر»، «تورنج»). While searching or inside a category the shelf steps aside, so the answer comes first.

## 3. Where the preference lives

In this browser (`tadris.studio.types`), like the view: the subject, up to 12 stars, the last 4 types. It is not sent to the server and is not in the exam.
Another computer starts without it. A damaged part is ignored and the rest is kept; a type this app no longer has is not offered. With storage blocked,
it lasts for the visit.

## 4. Evidence

- Fail-first: the search case run on the baseline fails (`إختيار متعدّد: expected [] to include 'multipleChoice'`). The rest is new behaviour.
- Planted defects: 20, all killed after two assertions were added for two survivors (a partly damaged preference; the classic layout's cards).
- Chromium, synthetic exam, 360 / 390 / 768 / 1024 / 1366 px: no page overflow, nothing outside the palette, no page error, the new controls at least 44 px high.
- Visual gate: one page declared in `docs/ux-r/visual-changes.json`.

## 5. Left as it is

- The preference does not follow the teacher to another computer: that needs stored data on the server, its own reviewed step.
- «المستخدم مؤخرًا» follows the palette and «+», not questions from the bank, the AI or «سؤال جديد من نفس النوع».
- Nothing here claims that teachers find this faster: that needs their trial.
