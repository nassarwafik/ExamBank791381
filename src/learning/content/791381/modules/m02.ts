// Learning Materials — Book 791381, module m02 (الأعداد والموازين). REAL converted body.
//
// Faithful native conversion of source PDF pages 14 (unit opener, Phase 3B) + 15–22 (number systems, Phase 3C) +
// 23 (conversions summary — the Unit-2 closing page, Phase 3D), 1 source page → 1 interactive page. Book-derived
// blocks are origin:"book"; the only teacher-enrichment block is a clarification note on the exercises page (the
// printed QR codes are not shown in the reader). Wording is kept faithful to the source (verified against the
// RENDERED pages). ALL numeric/technical strings (binary/decimal/hex, place values, equations) render LTR so RTL
// never reverses their digit order.
//
// This module is now COMPLETE: PDF 23 (خلاصة التحويلات) is the last page of Unit 2 (PDF 24 opens Unit 3, عناوين IP),
// and every page the manifest lists for m02 (PDF 14, 15–22, 23) now has a real body — so `partial` is dropped and an
// unexpectedly-absent page would again be a genuine integrity error rather than a "قيد الإعداد" state.

import type { ContentModule, ContentSource, PracticeOption } from "../../types";

const src = (pdf: number, printed?: number): ContentSource => ({ kind: "book", sourceId: "791381", pdfPageStart: pdf, printedPage: printed });

// Study-Practice exercises (teacher enrichment, Strength phase): short self-checks on what THIS page teaches — the
// Reader judges them locally and the server (learning-study key index) awards the module's Strength for uniquely
// completed exercises. Never book content, never a training (the T/F Learning-Practice items keep their own bucket).
const opt = (id: string, text: string, correct?: true): PracticeOption => (correct ? { id, text, correct } : { id, text });

const m02: ContentModule = {
  id: "791381-m02",
  title: "الأعداد والموازين",
  shortTitle: "الأعداد",
  order: 2,
  // Complete: every manifest page of m02 (PDF 14, 15–22, 23) is converted, so no `partial` flag.
  lessons: [
    // ── l00 — unit opener (PDF 14, from Phase 3B) ─────────────────────────────────────────────────────────────
    {
      id: "791381-m02-l00",
      title: "افتتاحية الوحدة",
      order: 0,
      pages: [
        {
          id: "791381-m02-l00-p01",
          title: "الأعداد والموازين",
          order: 1,
          layout: "opener",
          source: src(14),
          blocks: [
            {
              id: "m02-l00-p01-opener", type: "unit-opener", origin: "book",
              unitLabel: "الوحدة الثانية", unitNumber: "02", title: "الأعداد والموازين",
              subtitle: "العشري، الثنائي، السادس عشر، والتحويل بينها.",
              goal: "الهدف: فكرة أساسية + مثال واضح + تدريب",
            },
          ],
        },
      ],
    },

    // ── l01 — number systems & conversion (PDF 15–23, all converted; PDF 23 filled in Phase 3D) ──────────────────
    // Reading order is the exact source sequence 15 → 22. The three Phase-2 skeleton pages (p01=PDF16, p02=PDF18,
    // p03=PDF20) keep their stable IDs; only their `order` is adjusted to interleave the newly-added pages.
    {
      id: "791381-m02-l01",
      title: "أنظمة العد والتحويل",
      order: 1,
      pages: [
        // PDF 15 — العشري والثنائي (new page)
        {
          id: "791381-m02-l01-p04",
          title: "العشري والثنائي",
          order: 1,
          source: src(15, 13),
          blocks: [
            {
              id: "m02-l01-p04-systems", type: "list", origin: "book", variant: "cards",
              items: [
                { id: "m02-l01-p04-d", term: "العدد العشري", text: [{ text: "النظام الذي نستعمله يوميًا، يستخدم الأرقام من 0 إلى 9. مثال: " }, { text: "123", dir: "ltr", style: "code" }] },
                { id: "m02-l01-p04-b", term: "العدد الثنائي", text: [{ text: "النظام الذي يفهمه الحاسوب، يستخدم رقمين فقط: 0 و1. مثال: " }, { text: "1010", dir: "ltr", style: "code" }] },
              ],
            },
            {
              id: "m02-l01-p04-computer", type: "callout", origin: "book", kind: "tip", title: "في الحاسوب",
              spans: [{ text: "الرقم 0 يعني إطفاء، والرقم 1 يعني تشغيل. كل البيانات في النهاية أصفار وآحاد." }],
            },
            {
              id: "m02-l01-p04-q1", type: "practice", origin: "teacher-enrichment",
              question: {
                kind: "multipleChoice", prompt: "كم رقمًا يستخدم النظام الثنائي الذي يفهمه الحاسوب؟",
                options: [
                  opt("m02-l01-p04-q1-a", "رقمان فقط: 0 و1", true),
                  opt("m02-l01-p04-q1-b", "عشرة أرقام من 0 إلى 9"),
                  opt("m02-l01-p04-q1-c", "ستة عشر رمزًا"),
                ],
                feedback: { hints: ["افحص بطاقة «العدد الثنائي».", "0 و1 فقط."], correctFeedback: "أحسنت — الثنائي يستخدم رقمين فقط.", incorrectFeedback: "افحص بطاقة «العدد الثنائي»: «يستخدم رقمين فقط».", explanation: "العشري يستخدم 0–9، والثنائي 0 و1 فقط." },
              },
            },
            {
              id: "m02-l01-p04-q2", type: "practice", origin: "teacher-enrichment",
              question: {
                kind: "trueFalse", prompt: "في الحاسوب، الرقم 0 يعني إطفاء والرقم 1 يعني تشغيل.", answer: true,
                feedback: { hints: ["افحص صندوق «في الحاسوب»."], correctFeedback: "أحسنت — كل البيانات في النهاية أصفار وآحاد.", incorrectFeedback: "افحص صندوق «في الحاسوب».", explanation: "0 إطفاء، 1 تشغيل." },
              },
            },
          ],
        },
        // PDF 16 — تحويل من الثنائي للعشري (existing id p01)
        {
          id: "791381-m02-l01-p01",
          title: "تحويل من الثنائي للعشري",
          order: 2,
          source: src(16, 14),
          blocks: [
            {
              id: "m02-l01-p01-method", type: "callout", origin: "book", kind: "important", title: "الطريقة",
              spans: [{ text: "نستخدم الصناديق: نضع كل رقم ثنائي تحت قيمته، ثم نجمع فقط القيم التي تحتها الرقم 1." }],
            },
            { id: "m02-l01-p01-ex", type: "text", origin: "book", spans: [{ text: "مثال: " }, { text: "01111011", dir: "ltr", style: "code" }] },
            {
              id: "m02-l01-p01-boxes", type: "table", origin: "book", dir: "ltr", caption: "الصناديق",
              headers: ["128", "64", "32", "16", "8", "4", "2", "1"],
              rows: [["0", "1", "1", "1", "1", "0", "1", "1"]],
            },
            { id: "m02-l01-p01-sum", type: "text", origin: "book", spans: [{ text: "64 + 32 + 16 + 8 + 2 + 1 = 123", dir: "ltr", style: "code" }] },
            {
              id: "m02-l01-p01-result", type: "callout", origin: "book", kind: "summary", title: "النتيجة",
              spans: [{ text: "إذن " }, { text: "01111011", dir: "ltr", style: "code" }, { text: " في الثنائي تساوي " }, { text: "123", dir: "ltr", style: "code" }, { text: " في العشري. اجمع قيم الصناديق المضيئة فقط." }],
            },
            {
              // ENRICHMENT (Batch 2): SVG visual enrichment appended after the book content.
              id: "m02-l01-p01-visual", type: "visual", revision: true, origin: "teacher-enrichment",
              visualId: "791381/m02/binary-to-decimal", motion: true,
              source: src(16),
              title: "مخطط: قيمة كل خانة ثنائية",
              alt: "رسم يبيّن خانات القيَم (128 حتى 1)، وتُضيء الخانات التي تحتها 1 ويُجمع مجموعها ليساوي 123.",
              caption: "اجمع قيَم الخانات المضيئة فقط: ‎64+32+16+8+2+1 = 123.",
            },
            {
              id: "m02-l01-p01-q1", type: "practice", origin: "teacher-enrichment",
              question: {
                kind: "shortInput", prompt: "حوّل العدد الثنائي 11001010 إلى عشري (اكتب العدد فقط).", answer: "202",
                feedback: { hints: ["اكتب الأرقام تحت الصناديق من 128 إلى 1، ثم اجمع القيم التي تحتها 1.", "⁦128 + 64 + 8 + 2⁩."], correctFeedback: "أحسنت — 11001010 تساوي 202.", incorrectFeedback: "ضع العدد تحت الصناديق من 128 إلى 1 كما في مثال الصفحة، ثم اجمع فقط القيم التي تحتها 1.", explanation: "نجمع فقط القيم التي تحتها الرقم 1." },
              },
            },
            {
              id: "m02-l01-p01-q2", type: "practice", origin: "teacher-enrichment",
              question: {
                kind: "multipleChoice", prompt: "في طريقة الصناديق للتحويل من الثنائي إلى العشري، ما الذي نجمعه؟",
                options: [
                  opt("m02-l01-p01-q2-a", "قيم الصناديق التي تحتها الرقم 1 فقط", true),
                  opt("m02-l01-p01-q2-b", "كل قيم الصناديق دون استثناء"),
                  opt("m02-l01-p01-q2-c", "قيم الصناديق التي تحتها الرقم 0 فقط"),
                ],
                feedback: { hints: ["افحص صندوق «الطريقة»."], correctFeedback: "أحسنت — نجمع القيم التي تحتها 1 فقط.", incorrectFeedback: "افحص صندوق «الطريقة»: «نجمع فقط القيم التي تحتها الرقم 1».", explanation: "اجمع قيم الصناديق المضيئة فقط." },
              },
            },
          ],
        },
        // PDF 17 — تحويل من العشري للثنائي (new page)
        {
          id: "791381-m02-l01-p05",
          title: "تحويل من العشري للثنائي",
          order: 3,
          source: src(17, 15),
          blocks: [
            {
              id: "m02-l01-p05-method", type: "callout", origin: "book", kind: "important", title: "الطريقة",
              spans: [{ text: "نختار الصناديق التي مجموعها يساوي العدد المطلوب، ونكتب 1 تحت المستعمَل و0 تحت غير المستعمَل." }],
            },
            { id: "m02-l01-p05-ex", type: "text", origin: "book", spans: [{ text: "مثال: حوّل " }, { text: "44", dir: "ltr", style: "code" }, { text: " إلى ثنائي" }] },
            {
              id: "m02-l01-p05-boxes", type: "table", origin: "book", dir: "ltr", caption: "الصناديق",
              headers: ["128", "64", "32", "16", "8", "4", "2", "1"],
              rows: [["0", "0", "1", "0", "1", "1", "0", "0"]],
            },
            { id: "m02-l01-p05-sum", type: "text", origin: "book", spans: [{ text: "32 + 8 + 4 = 44", dir: "ltr", style: "code" }] },
            {
              id: "m02-l01-p05-result", type: "callout", origin: "book", kind: "summary", title: "النتيجة",
              spans: [{ text: "إذن " }, { text: "44", dir: "ltr", style: "code" }, { text: " في العشري تساوي " }, { text: "00101100", dir: "ltr", style: "code" }, { text: " في الثنائي. اكتب 1 تحت كل صندوق استعملته." }],
            },
            {
              id: "m02-l01-p05-q1", type: "practice", origin: "teacher-enrichment",
              question: {
                kind: "shortInput", prompt: "حوّل العدد 172 إلى ثنائي بثمانية أرقام.", answer: "10101100", accept: ["1010 1100"],
                feedback: { hints: ["ابدأ من أكبر صندوق لا يزيد عن العدد: 128. كم بقي؟", "⁦128 + 32 + 8 + 4 = 172⁩."], correctFeedback: "أحسنت — 172 تساوي 10101100.", incorrectFeedback: "افحص مجموع الصناديق التي اخترتها: هل يساوي 172؟ ثم اكتب ثمانية أرقام من 128 إلى 1.", explanation: "نختار الصناديق التي مجموعها يساوي العدد ونكتب 1 تحتها." },
              },
            },
          ],
        },
        // PDF 18 — النظام السادس عشري (Hex) (existing id p02; title corrected to the authoritative rendered source)
        {
          id: "791381-m02-l01-p02",
          title: "النظام السادس عشري (Hex)",
          order: 4,
          source: src(18, 16),
          blocks: [
            {
              id: "m02-l01-p02-parts", type: "list", origin: "book", variant: "cards",
              items: [
                { id: "m02-l01-p02-idea", term: "الفكرة", text: [{ text: "نظام ترقيم يستخدم 16 رمزًا." }] },
                { id: "m02-l01-p02-digits", term: "الأرقام", text: [{ text: "من 0 إلى 9." }] },
                { id: "m02-l01-p02-letters", term: "الأحرف", text: [{ text: "A B C D E F", dir: "ltr", style: "code" }] },
              ],
            },
            {
              id: "m02-l01-p02-n01", type: "callout", origin: "teacher-enrichment", kind: "clarification", title: "توضيح",
              spans: [{ text: "الاسم الشائع لهذا النظام هو «السداسي العشري» (" }, { text: "Hexadecimal", dir: "ltr", style: "code" }, { text: ")، أي أن أساسه 16. ستجده بهذا الاسم في درس عنوان " }, { text: "MAC", dir: "ltr", style: "code" }, { text: "." }],
            },
            { id: "m02-l01-p02-symbols", type: "text", origin: "book", spans: [{ text: "الرموز: " }, { text: "0 1 2 3 4 5 6 7 8 9 A B C D E F", dir: "ltr", style: "code" }] },
            {
              id: "m02-l01-p02-values", type: "table", origin: "book", dir: "ltr", caption: "قيم الأحرف",
              headers: ["A", "B", "C", "D", "E", "F"],
              rows: [["10", "11", "12", "13", "14", "15"]],
            },
            {
              id: "m02-l01-p02-why", type: "callout", origin: "book", kind: "tip", title: "لماذا Hex؟",
              spans: [{ text: "يُستعمل كثيرًا في الحوسبة لأنه يختصر الأعداد الثنائية الطويلة بشكل كبير." }],
            },
            {
              id: "m02-l01-p02-q1", type: "practice", origin: "teacher-enrichment",
              question: {
                kind: "multipleChoice", prompt: "كم رمزًا يستخدم النظام السادس عشري (Hex)؟",
                options: [
                  opt("m02-l01-p02-q1-a", "16 رمزًا", true),
                  opt("m02-l01-p02-q1-b", "10 أرقام"),
                  opt("m02-l01-p02-q1-c", "رمزان"),
                ],
                feedback: { hints: ["افحص بطاقة «الفكرة»."], correctFeedback: "أحسنت — Hex نظام ترقيم بـ 16 رمزًا.", incorrectFeedback: "افحص بطاقة «الفكرة»: «يستخدم 16 رمزًا».", explanation: "الأرقام من 0 إلى 9 ثم الأحرف A حتى F." },
              },
            },
            {
              id: "m02-l01-p02-q2", type: "practice", origin: "teacher-enrichment",
              question: {
                kind: "shortInput", prompt: "ما قيمة الحرف F في النظام السادس عشري؟ (اكتب الرقم العشري)", answer: "15",
                feedback: { hints: ["افحص جدول «قيم الأحرف».", "A = 10 … F = ؟"], correctFeedback: "أحسنت — F تساوي 15.", incorrectFeedback: "افحص جدول «قيم الأحرف»: العمود الأخير.", explanation: "A=10، B=11، C=12، D=13، E=14، F=15." },
              },
            },
          ],
        },
        // PDF 19 — جدول السادس عشر والثنائي (new page). NOTE: the SOURCE table itself lists only 0–6 and 8–E
        // (it omits 7 and F); reproduced faithfully — not "completed".
        {
          id: "791381-m02-l01-p06",
          title: "جدول السادس عشر والثنائي",
          order: 5,
          source: src(19, 17),
          blocks: [
            {
              id: "m02-l01-p06-table", type: "table", origin: "book", caption: "من السادس عشر إلى الثنائي",
              headers: ["السادس عشر", "الثنائي"],
              rows: [
                ["0", "0000"], ["1", "0001"], ["2", "0010"], ["3", "0011"], ["4", "0100"], ["5", "0101"], ["6", "0110"],
                ["8", "1000"], ["9", "1001"], ["A", "1010"], ["B", "1011"], ["C", "1100"], ["D", "1101"], ["E", "1110"],
              ],
            },
            {
              id: "m02-l01-p06-n01", type: "callout", origin: "teacher-enrichment", kind: "warning", title: "تنبيه",
              spans: [{ text: "ينقص الجدول رمزان من الرموز الستة عشر: " }, { text: "7 = 0111", dir: "ltr", style: "code" }, { text: " و " }, { text: "F = 1111", dir: "ltr", style: "code" }, { text: ". أضفهما إلى دفترك؛ ستحتاج " }, { text: "F", dir: "ltr", style: "code" }, { text: " في مثال الصفحة التالية." }],
            },
            {
              id: "m02-l01-p06-key", type: "callout", origin: "book", kind: "remember", title: "احفظ الفكرة",
              spans: [{ text: "كل منزلة سادسية عشرية تساوي 4 بتات (أرقام) ثنائية بالضبط." }],
            },
            {
              id: "m02-l01-p06-q1", type: "practice", origin: "teacher-enrichment",
              question: {
                kind: "trueFalse", prompt: "عند تحويل A3 إلى الثنائي نكتب 101011.", answer: false,
                feedback: { hints: ["كم بتًا يجب أن نكتب لكل رمز؟", "الرمز 3 في الجدول هو 0011."], correctFeedback: "إجابتك صحيحة، العبارة خاطئة — رمزان يحتاجان 8 بتات، والمكتوب 6 فقط.", incorrectFeedback: "عدّ البتات المكتوبة، ثم افحص صندوق «احفظ الفكرة»: كم بتًا لكل رمز؟", explanation: "كل رمز يُكتب بأربعة بتات كاملة: A هو 1010 و3 هو 0011، إذن A3 = 10100011." },
              },
            },
            {
              id: "m02-l01-p06-q2", type: "practice", origin: "teacher-enrichment",
              question: {
                kind: "shortInput", prompt: "اكتب القيمة الثنائية للرمز A حسب الجدول (4 أرقام).", answer: "1010",
                feedback: { hints: ["افحص صف A في الجدول.", "A = 10 بالعشري."], correctFeedback: "أحسنت — A تساوي 1010.", incorrectFeedback: "افحص صف «A» في جدول «من السادس عشر إلى الثنائي».", explanation: "كل رمز Hex يتحوّل إلى 4 أرقام ثنائية حسب الجدول." },
              },
            },
          ],
        },
        // PDF 20 — من السادس عشر إلى الثنائي (existing id p03)
        {
          id: "791381-m02-l01-p03",
          title: "من السادس عشر إلى الثنائي",
          order: 6,
          source: src(20, 18),
          blocks: [
            {
              id: "m02-l01-p03-rule", type: "callout", origin: "book", kind: "important", title: "القاعدة",
              spans: [{ text: "نأخذ كل رمز Hex ونحوّله إلى 4 أرقام ثنائية حسب الجدول." }],
            },
            { id: "m02-l01-p03-ex", type: "text", origin: "book", spans: [{ text: "مثال: " }, { text: "A23F", dir: "ltr", style: "code" }] },
            {
              id: "m02-l01-p03-boxes", type: "table", origin: "book", dir: "ltr", caption: "كل رمز إلى 4 بتات",
              headers: ["A", "2", "3", "F"],
              rows: [["1010", "0010", "0011", "1111"]],
            },
            { id: "m02-l01-p03-result", type: "text", origin: "book", spans: [{ text: "A23F = 1010 0010 0011 1111", dir: "ltr", style: "code" }] },
            {
              id: "m02-l01-p03-other", type: "callout", origin: "book", kind: "tip", title: "مثال آخر",
              spans: [{ text: "9A2C5 = 1001 1010 0010 1100 0101", dir: "ltr", style: "code" }],
            },
            {
              id: "m02-l01-p03-remember", type: "callout", origin: "book", kind: "remember", title: "تذكّر",
              spans: [{ text: "رتّب المجموعات من اليسار لليمين بنفس ترتيب رموز Hex دون خلط." }],
            },
            {
              // ENRICHMENT (Batch 2): SVG visual enrichment appended after the book content.
              id: "m02-l01-p03-visual", type: "visual", revision: true, origin: "teacher-enrichment",
              visualId: "791381/m02/hex-to-binary", motion: true,
              source: src(20),
              title: "مخطط: كل رمز Hex إلى 4 بتات",
              alt: "رسم يبيّن تحويل كل رمز سادس عشري إلى أربعة أرقام ثنائية، مثل A إلى 1010.",
              caption: "كل رمز Hex يتحوّل إلى مجموعة من 4 بتات بالترتيب نفسه.",
            },
            {
              id: "m02-l01-p03-q1", type: "practice", origin: "teacher-enrichment",
              question: {
                kind: "multipleChoice", prompt: "ما القاعدة لتحويل عدد من السادس عشر إلى الثنائي؟",
                options: [
                  opt("m02-l01-p03-q1-a", "نأخذ كل رمز Hex ونحوّله إلى 4 أرقام ثنائية حسب الجدول", true),
                  opt("m02-l01-p03-q1-b", "نأخذ كل رمز Hex ونحوّله إلى رقم عشري ثم نجمع"),
                  opt("m02-l01-p03-q1-c", "نكتب الرموز كما هي ونضيف أصفارًا في النهاية"),
                ],
                feedback: { hints: ["افحص صندوق «القاعدة».", "A23F = 1010 0010 0011 1111."], correctFeedback: "أحسنت — كل رمز إلى 4 بتات.", incorrectFeedback: "افحص صندوق «القاعدة»: «نحوّله إلى 4 أرقام ثنائية».", explanation: "رتّب المجموعات من اليسار لليمين بنفس ترتيب رموز Hex." },
              },
            },
          ],
        },
        // PDF 21 — من الثنائي إلى السادس عشر (new page)
        {
          id: "791381-m02-l01-p07",
          title: "من الثنائي إلى السادس عشر",
          order: 7,
          source: src(21, 19),
          blocks: [
            {
              id: "m02-l01-p07-steps", type: "list", origin: "book", variant: "ordered", title: "الطريقة",
              items: [
                { id: "m02-l01-p07-s1", text: [{ text: "نقسّم العدد الثنائي إلى مجموعات من 4 بتات من اليمين لليسار." }] },
                { id: "m02-l01-p07-s2", text: [{ text: "إذا كانت المجموعة الأخيرة ناقصة نضيف أصفارًا من اليسار." }] },
                { id: "m02-l01-p07-s3", text: [{ text: "نحوّل كل مجموعة إلى رمز Hex حسب الجدول." }] },
              ],
            },
            { id: "m02-l01-p07-exlabel", type: "text", origin: "book", spans: [{ text: "مثال" }] },
            {
              id: "m02-l01-p07-boxes", type: "table", origin: "book", dir: "ltr", caption: "كل 4 بتات إلى رمز",
              headers: ["0010", "0101", "1010", "1001"],
              rows: [["2", "5", "A", "9"]],
            },
            { id: "m02-l01-p07-result", type: "text", origin: "book", spans: [{ text: "0010 0101 1010 1001 = 25A9", dir: "ltr", style: "code" }] },
            {
              id: "m02-l01-p07-final", type: "callout", origin: "book", kind: "summary", title: "في الحل النهائي",
              spans: [{ text: "يجب أن تكون كل مجموعة مكوّنة من 4 أرقام بالضبط: أكمل بالأصفار عند الحاجة." }],
            },
            {
              id: "m02-l01-p07-q1", type: "practice", origin: "teacher-enrichment",
              question: {
                kind: "shortInput", prompt: "حوّل العدد الثنائي 1110101111 إلى السادس عشر.", answer: "3AF",
                feedback: { hints: ["قسّم العدد إلى مجموعات من 4 بتات ابتداءً من اليمين.", "المجموعة اليسرى ناقصة، فأكملها بصفرين: ⁦0011 1010 1111⁩."], correctFeedback: "أحسنت — النتيجة 3AF.", incorrectFeedback: "هل بدأت التقسيم من اليمين؟ وهل أكملت المجموعة اليسرى بالأصفار؟ بعدها حوّل كل مجموعة إلى رمز واحد.", explanation: "نقسّم إلى مجموعات من 4 من اليمين لليسار ثم نحوّل كل مجموعة." },
              },
            },
            {
              id: "m02-l01-p07-q2", type: "practice", origin: "teacher-enrichment",
              question: {
                kind: "trueFalse", prompt: "إذا كانت المجموعة الأخيرة ناقصة عن 4 بتات نضيف أصفارًا من اليسار.", answer: true,
                feedback: { hints: ["افحص الخطوة الثانية في «الطريقة»."], correctFeedback: "أحسنت — نكمل بالأصفار من اليسار.", incorrectFeedback: "افحص الخطوة الثانية: «نضيف أصفارًا من اليسار».", explanation: "كل مجموعة يجب أن تكون 4 أرقام بالضبط." },
              },
            },
          ],
        },
        // PDF 22 — تدريبات قصيرة (new page). The book's four printed QR exercises are the platform's Learning-Practice
        // trainings T01–T04 (Exam Library items, served by the safe learning-training API — never bundled here). Each
        // block is METADATA ONLY (id, printed label, gating module); the host shows availability / titles / best
        // results, so a hidden module never leaks a training title through the book content.
        {
          id: "791381-m02-l01-p08",
          title: "تدريبات قصيرة",
          order: 8,
          source: src(22, 20),
          blocks: [
            { id: "m02-l01-p08-t1", type: "library-training", origin: "book", trainingId: "T01", label: "تدريب 1", requiredModuleId: "791381-m01" },
            { id: "m02-l01-p08-t2", type: "library-training", origin: "book", trainingId: "T02", label: "تدريب 2", requiredModuleId: "791381-m02" },
            { id: "m02-l01-p08-t3", type: "library-training", origin: "book", trainingId: "T03", label: "تدريب 3", requiredModuleId: "791381-m07" },
            { id: "m02-l01-p08-t4", type: "library-training", origin: "book", trainingId: "T04", label: "تدريب 4", requiredModuleId: "791381-m07" },
            {
              id: "m02-l01-p08-important", type: "callout", origin: "book", kind: "important", title: "مهم",
              spans: [{ text: "لا تحفظ الأجوبة فقط — احفظ طريقة الصناديق وجدول التحويل، فهي ما يُسأل عنه في الامتحان." }],
            },
            {
              id: "m02-l01-p08-qrnote", type: "callout", origin: "teacher-enrichment", kind: "clarification", title: "توضيح المعلم",
              source: src(22, 20),
              spans: [{ text: "رموز التدريبات (QR) موجودة في الكتاب المطبوع وتُفتح بكاميرا الهاتف لحلّها إلكترونيًا؛ وفي هذه النسخة التفاعلية تحلّ التدريب مباشرة من هنا عند إتاحته لصفك. التدريبان 3 و4 عن عناوين IP، فعُد إليهما بعد إنهاء الوحدة الثالثة." }],
            },
          ],
        },
        // PDF 23 — خلاصة التحويلات (fills the existing p09 skeleton; the LAST page of Unit 2 — PDF 24 opens Unit 3).
        // The source's four badge labels use a compact "A ← B" arrow whose direction is bidi-ambiguous under RTL; the
        // conversion is preserved faithfully using the book's own directional phrasing ("من X إلى Y") so no
        // technical label can render reversed. The four method bodies and the closing callout are verbatim.
        {
          id: "791381-m02-l01-p09",
          title: "خلاصة التحويلات",
          order: 9,
          source: src(23, 21),
          blocks: [
            {
              id: "m02-l01-p09-summary", type: "list", origin: "book", variant: "cards", title: "الطرق الأربع",
              items: [
                { id: "m02-l01-p09-b2d", term: "من الثنائي إلى العشري", text: [{ text: "استعمل الصناديق ثم اجمع القيم التي تحتها 1." }] },
                { id: "m02-l01-p09-d2b", term: "من العشري إلى الثنائي", text: [{ text: "ابنِ العدد من قيم الصناديق ثم اكتب 1 أو 0." }] },
                { id: "m02-l01-p09-h2b", term: "من Hex إلى الثنائي", text: [{ text: "كل رمز Hex يتحوّل إلى 4 بتات." }] },
                { id: "m02-l01-p09-b2h", term: "من الثنائي إلى Hex", text: [{ text: "قسّم إلى مجموعات من 4 ثم استعمل الجدول." }] },
              ],
            },
            {
              id: "m02-l01-p09-why", type: "callout", origin: "book", kind: "important", title: "لماذا هذا مهم؟",
              spans: [
                { text: "هذه المهارات أساسية جدًا في أسئلة العناوين " },
                { text: "IPv4", dir: "ltr", style: "code" },
                { text: " و " },
                { text: "IPv6", dir: "ltr", style: "code" },
                { text: " وقناع الشبكة لاحقًا." },
              ],
            },
            {
              // ENRICHMENT (Batch 2): SVG visual enrichment appended after the book content.
              id: "m02-l01-p09-visual", type: "visual", revision: true, origin: "teacher-enrichment",
              visualId: "791381/m02/conversion-map", motion: true,
              source: src(23),
              title: "مخطط: خريطة التحويلات",
              alt: "مخطط مثلث: سهم باتجاهين بين العشري والثنائي، وسهم باتجاهين بين الثنائي و Hex (كل رمز 4 بتات)، ومن العشري إلى Hex نمرّ عبر الثنائي.",
              caption: "نتنقّل بين العشري و Hex مرورًا بالثنائي.",
            },
            {
              id: "m02-l01-p09-q1", type: "practice", origin: "teacher-enrichment",
              question: {
                kind: "multipleChoice", prompt: "للتحويل من الثنائي إلى Hex نقسّم العدد إلى مجموعات، كم بتًا في كل مجموعة؟",
                options: [
                  opt("m02-l01-p09-q1-a", "2"),
                  opt("m02-l01-p09-q1-b", "4", true),
                  opt("m02-l01-p09-q1-c", "8"),
                ],
                feedback: { hints: ["افحص بطاقة «من الثنائي إلى Hex».", "كل رمز Hex = 4 بتات."], correctFeedback: "أحسنت — مجموعات من 4 بتات.", incorrectFeedback: "افحص بطاقة «من الثنائي إلى Hex»: «قسّم إلى مجموعات من 4».", explanation: "الطرق الأربع في الخلاصة تدور كلها حول الصناديق ومجموعات الأربع بتات." },
              },
            },
          ],
        },
      ],
    },
  ],
};

export default m02;
