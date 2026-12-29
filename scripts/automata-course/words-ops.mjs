// EDU-17 (docs/enterprise-edu17-books-quick-fixes.md §3) — two worked examples of the operations on languages at the level of WORDS, in unit
// 7's lesson «نحلّ معًا», before its two constructions: the Bagrut questions «L₁ · L₆ =», «L₂ᴿ =», «(L₁ · L₂)ⁿ = L₁ⁿ · L₂ⁿ?» and «is the word
// in R(L1) · L1?» had no worked example in the book (the map of EDU-14 sent two of them to the construction of a reversal automaton). Every set and every split on these
// pages is COMPUTED here from the languages, never written by hand; quick-fixes.edu17.test.ts computes them again apart.
// Enrichment; the two pages name their own numbers (p03, p04), so no published page or block id moves.
import { P, LIST, TIP, ADDED } from "./dsl.mjs";
import { WORKED, T } from "./worked.mjs";

/** A finite language as a sorted list of distinct words ("" is ε), shortest first. */
export const lang = words => [...new Set(words)].sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
export const cat = (A, B) => lang(A.flatMap(x => B.map(y => x + y)));
export const power = (A, n) => (n === 0 ? [""] : cat(power(A, n - 1), A));
export const rev = A => lang(A.map(w => [...w].reverse().join("")));
/** The set as the book writes it: {a, ab}; ε for the empty word; ∅ for no word. */
export const set = A => (A.length ? "{" + A.map(w => w || "ε").join(", ") + "}" : "∅");
const same = (A, B) => A.length === B.length && A.every((w, i) => w === B[i]);

export const L1 = lang(["a", "ab"]), L2 = lang(["", "b"]);
const L1L2 = cat(L1, L2), L2L1 = cat(L2, L1), L1SQ = power(L1, 2);
const LEFT = rev(cat(L1, L2)), RIGHT = cat(rev(L1), rev(L2)), TURNED = cat(rev(L2), rev(L1));
/** Every pair of the concatenation, in order: [x, y, xy]. */
const pairs = (A, B) => A.flatMap(x => B.map(y => [x || "ε", y || "ε", x + y || "ε"]));

/** The language of the second example: L = {aⁿbᵐ | n ≥ 1, m ≥ 1}; R(L) = {bᵐaⁿ | m ≥ 1, n ≥ 1}. */
export const inL = w => /^a+b+$/.test(w);
export const inRL = w => /^b+a+$/.test(w);
/** Every place to cut w: [first part, second part, first in R(L)?, second in L?]. */
export const cuts = w => [...Array(w.length + 1).keys()].map(i => [w.slice(0, i), w.slice(i), inRL(w.slice(0, i)), inL(w.slice(i))]);
export const inRLL = w => cuts(w).some(([, , a, b]) => a && b);
export const WORDS_B = ["baab", "bab", "bbaaabb", "abab"];
const yes = b => (b ? "نعم" : "لا");
const cutRows = w => cuts(w).map(([x, y, a, b]) => [(x || "ε") + " | " + (y || "ε"), yes(a), yes(b)]);

if (!same(L1L2, lang(["a", "ab", "abb"])) || same(LEFT, RIGHT) || !same(LEFT, TURNED)) throw new Error("words-ops: the worked sets changed");
if (WORDS_B.map(inRLL).join() !== "true,false,true,false") throw new Error("words-ops: the worked words changed");

/** The two pages, for the tests that pin the ids published before them. */
export const WORD_OPS_PAGE_IDS = ["m07-l04-p03", "m07-l04-p04"];
export const isWordOpsBlock = id => WORD_OPS_PAGE_IDS.some(p => id.startsWith(p + "-"));

export const WORD_OPS_PAGES = [
  {
    title: "نحلّ معًا: نحسب التسلسل والقوة والعكس",
    no: 3,
    keywords: ["تسلسل", "ربط", "قوة", "عكس", "مقلوب", "لغة منتهية"],
    blocks: [
      ...WORKED({
        title: "عمليات على لغتين منتهيتين، وفحص ادّعاء",
        read: "كل عملية هنا تعطي مجموعة كلمات. نكتب الناتج كلمة كلمة، ولا نبني أوتومات.",
        given: "اللغتان L1 = " + set(L1) + " و L2 = " + set(L2) + "، فوق الأبجدية {a, b}.",
        need: "نحسب L1 · L2، و L2 · L1، و L1²، و R(L1)، و ∅ · L1، و {ε} · L1. ثم نفحص الادّعاء R(L1 · L2) = R(L1) · R(L2).",
        plan: "التسلسل: نأخذ كل كلمة من اللغة الأولى ونصل بها كل كلمة من الثانية، بالترتيب. القوة: تسلسل اللغة مع نفسها. العكس: نعكس كل كلمة وحدها. الادّعاء: نحسب الطرفين على اللغتين نفسيهما ونقارن.",
        steps: [
          "`L1 · L2`: نكتب كل زوج بالترتيب: " + pairs(L1, L2).map(([x, y, z]) => "`" + x + " · " + y + " = " + z + "`").join("، ") + ". الكلمة `ab` ظهرت مرتين، وفي المجموعة نكتبها مرة واحدة: `L1 · L2 = " + set(L1L2) + "`.",
          "`L2 · L1`: الترتيب يتغيّر، فالكلمة من `L2` أولًا: `L2 · L1 = " + set(L2L1) + "`. **لماذا يختلف؟** في `L2 · L1` تبدأ الكلمة بـ `b` أحيانًا، وفي `L1 · L2` تبدأ دائمًا بـ `a`.",
          "`L1² = L1 · L1`: كل كلمة من `L1` يليها كل كلمة من `L1`: `L1² = " + set(L1SQ) + "`. انتبه: `L1²` ليست كلمات `L1` مكرّرة فقط (`aa` و `abab`)، ففيها أيضًا `aab` و `aba`.",
          "`R(L1)`: نعكس كل كلمة وحدها: `a` تبقى `a`، و `ab` تصبح `ba`. إذن `R(L1) = " + set(rev(L1)) + "`. لا نعكس ترتيب الكلمات في المجموعة.",
          "`∅ · L1 = ∅`: لا توجد كلمة في `∅` نبدأ بها، فلا ينتج أي زوج. أما `{ε} · L1 = L1`: نصل `ε` بكل كلمة، والوصل بكلمة طولها صفر لا يغيّر الكلمة.",
          "الادّعاء: الطرف الأيسر `R(L1 · L2) = " + set(LEFT) + "`. الطرف الأيمن `R(L1) · R(L2) = " + set(RIGHT) + "`. الكلمة `ab` في الأيمن وليست في الأيسر، إذن الادّعاء **غير صحيح**، واللغتان L1 و L2 مثال مناقض.",
        ],
        result: "L1 · L2 = " + set(L1L2) + "، و L2 · L1 = " + set(L2L1) + "، و L1² = " + set(L1SQ) + "، و R(L1) = " + set(rev(L1)) + "، و ∅ · L1 = ∅، و {ε} · L1 = L1. والادّعاء غير صحيح.",
        show: [
          T(["الكلمة من L1", "الكلمة من L2", "الناتج"], pairs(L1, L2), { caption: "كل أزواج L1 · L2 بالترتيب", ltr: [0, 1, 2] }),
          ADDED(P("الترتيب الصحيح للعكس: `R(L1 · L2) = R(L2) · R(L1) = " + set(TURNED) + "`. عندما نعكس كلمة مركّبة من جزأين، يصبح الجزء الثاني أولًا.")),
        ],
        check: [
          "عدد الكلمات: في `L1 · L2` لا يزيد على `2 × 2 = 4`. حصلنا على 3، لأن `ab` ظهرت من زوجين.",
          "كل كلمة في `L1 · L2` تبدأ بكلمة من `L1`، أي بـ `a`.",
          "مع `∅` لا ينتج شيء، كالضرب في صفر. ومع `{ε}` لا يتغيّر شيء، كالضرب في واحد.",
          "لفحص ادّعاء «لكل اللغات» يكفي مثال مناقض واحد بلغات صغيرة. ولإثباته نحتاج سببًا عامًا.",
        ],
        mistakes: [
          "كتابة `L1 ∪ L2` بدل `L1 · L2`: الاتحاد يجمع الكلمات، والتسلسل يصل كلمة بكلمة.",
          "نسيان `ε` من `L2`: الزوج `a · ε` يعطي `a` نفسها.",
          "الخلط بين `∅` و `{ε}`: الأولى بلا كلمات، والثانية فيها كلمة واحدة طولها صفر.",
          "عكس ترتيب الكلمات في المجموعة بدل عكس كل كلمة.",
        ],
      }),
      ADDED(TIP("في الامتحان", "يسمّي الامتحان التسلسل «الربط»، ويكتب عكس اللغة `Lᴿ` ويسمّيها اللغة «المقلوبة». المعنى واحد.")),
    ],
  },
  {
    title: "نحلّ معًا: هل الكلمة في R(L) · L؟ أين نقسم؟",
    no: 4,
    keywords: ["تسلسل", "ربط", "عكس", "مقلوب", "أين نقسم"],
    blocks: [
      ...WORKED({
        title: "نقرّر لكل كلمة: هل هي في R(L) · L؟",
        read: "السؤال عن كلمات معيّنة، لا عن آلة. كلمة في التسلسل هي جزء أول من اللغة الأولى يليه جزء ثانٍ من اللغة الثانية.",
        given: "اللغة L = {aⁿbᵐ | n ≥ 1, m ≥ 1} فوق الأبجدية {a, b}، واللغة R(L) هي كلمات L معكوسة: R(L) = {bᵐaⁿ | m ≥ 1, n ≥ 1}. الكلمات: " + WORDS_B.join("، ") + ".",
        need: "لكل كلمة: هل هي في R(L) · L؟ مع تعليل: أين نقسمها، أو لماذا لا توجد قسمة مناسبة.",
        plan: "نجرّب كل مكان للقسمة. القسمة تصلح إذا كان الجزء الأول في R(L) والجزء الثاني في L. قسمة واحدة صالحة تكفي لـ «نعم»، و «لا» تحتاج أن تفشل كل الأماكن.",
        steps: [
          "شكل كلمات `R(L)`: `b` مرة أو أكثر، ثم `a` مرة أو أكثر. وشكل كلمات `L`: `a` مرة أو أكثر، ثم `b` مرة أو أكثر.",
          "إذن كلمة في `R(L) · L` تبدأ بـ `b`، ثم كتلة `a`، ثم تنتهي بـ `b`. وكتلة `a` في الوسط تنقسم بين الجزأين، فيجب أن يكون فيها حرفان على الأقل.",
          "`baab`: نجرّب الأماكن الخمسة في الجدول. القسمة `ba | ab` تصلح: `ba` في `R(L)` و `ab` في `L`. إذن `baab` **في** اللغة.",
          "`bab`: كتلة `a` في الوسط فيها حرف واحد. إذا أعطيناه للجزء الأول، يبدأ الجزء الثاني بـ `b`. وإذا أعطيناه للثاني، ينتهي الأول بـ `b`. لا قسمة تصلح، إذن `bab` **ليست في** اللغة.",
          "`bbaaabb`: القسمة `bba | aabb` تصلح، وكذلك `bbaa | abb`. يكفي أن نكتب قسمة واحدة.",
          "`abab`: كل كلمة في `R(L)` تبدأ بـ `b`، و `abab` تبدأ بـ `a`. إذن لا جزء أول مناسب، و `abab` **ليست في** اللغة.",
        ],
        result: WORDS_B.map(w => w + ": " + (inRLL(w) ? "في اللغة" : "ليست في اللغة")).join("، ") + ".",
        show: [
          T(["القسمة", "الجزء الأول في R(L)؟", "الجزء الثاني في L؟"], cutRows("baab"), { caption: "كل أماكن القسمة للكلمة baab", ltr: [0] }),
          T(["القسمة", "الجزء الأول في R(L)؟", "الجزء الثاني في L؟"], cutRows("bab"), { caption: "كل أماكن القسمة للكلمة bab: لا قسمة تصلح", ltr: [0] }),
        ],
        check: [
          "لـ «نعم»: اكتب القسمة، وتحقّق من كل جزء وحده بشرط لغته.",
          "لـ «لا»: بيّن لماذا يفشل كل مكان، أو استعمل الشكل العام: تبدأ بـ `b`، ثم كتلة `a` فيها حرفان على الأقل، ثم تنتهي بـ `b`.",
          "تذكّر أن `n ≥ 1` و `m ≥ 1`: لا جزء فارغ هنا، فالقسمة قبل الحرف الأول أو بعد الأخير لا تصلح.",
        ],
        mistakes: [
          "الاكتفاء بقسمة واحدة فاشلة ثم كتابة «لا». يجب فحص كل الأماكن.",
          "نسيان أن الجزء الأول من `R(L)`، أي معكوس، لا من `L` نفسها.",
          "اعتبار `bab` في اللغة لأنها «تبدأ بـ b وتنتهي بـ b». كتلة `a` يجب أن تنقسم بين الجزأين.",
        ],
      }),
      ADDED(LIST(["لا نحتاج أوتومات لهذا السؤال: نفحص كل كلمة بالقسمة.", "إذا طُلب أوتومات للغة كلها، فهناك نبني أوتومات العكس ثم أوتومات التسلسل (صفحتا «الانغلاق على العكس» و «الانغلاق على التسلسل»)."], { title: "كلمة أم آلة؟" })),
    ],
  },
];
