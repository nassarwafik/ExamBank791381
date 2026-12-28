// EDU-04 (docs/enterprise-edu04-visuals.md) — one exact figure where an idea is easier to see than to read, and the enrichment page on the star.
// The figures are the hand-written SVGs of src/learning/visuals/899271 (no generated image); figures.edu04.test.ts recomputes what each one shows.
// A figure has its own id (`<page>-v01`), so it stands beside the text it explains and moves no published id.
import { VIS, H, P, TABLE, SIM, MC, NOTE, DEF, ADDED, dfa } from "./dsl.mjs";

const fig = (after, visualId, title, alt, caption) => ({ after, block: VIS("899271/" + visualId, alt, { title, caption }) });

/** Page → its figure, and the title (or the first words) of the block it follows. */
export const FIGURES = {
  "m01-l03-p02": fig("تمييز مهم", "u01/empty-word-language", "ε و {ε} و ∅", "ثلاثة رسوم: ε كلمة بلا رموز طولها 0؛ {ε} لغة فيها كلمة واحدة هي ε؛ ∅ لغة بلا كلمات، ولا حتى ε", "الكلمة شيء، واللغة مجموعة كلمات."),
  "m01-l03-p03": fig("مثلًا: للكلمة w = aaba كلمات جزئية", "u01/substring-window", "رموز متتالية", "الكلمة aaba مرتين: ab مأخوذة من خانتين متجاورتين فهي كلمة جزئية؛ و aaa تحتاج القفز فوق b فليست كلمة جزئية", "نأخذ قطعة واحدة من الكلمة، بلا قفز."),
  "m02-l02-p02": fig("المفهوم", "u02/accept-reject-path", "مسار مقبول ومسار مرفوض", "مساران في أوتومات «تبدأ بـ a»: الكلمة abb تمرّ بـ q0 ثم q1 وتنتهي في q1 فتُقبل؛ والكلمة bab تنتقل من q0 إلى المصيدة q2 وتبقى فيها فتُرفض", "الحكم من الحالة التي ينتهي فيها المسار، لا من حالة في وسطه."),
  "m05-l01-p01": fig("كيف يعرض المحاكي الأوتومات غير الحتمي؟", "u05/branch-tree", "كل المسارات على الكلمة bb", "شجرة مسارات الكلمة bb في أوتومات «تنتهي بـ b»: من q0 إلى q0 أو q1؛ مسار q1 يتوقف لأنه لا سهم منها؛ ومن q0 مرة ثانية إلى q0 أو إلى q1 وهي حالة قبول، فالكلمة مقبولة", "مسار واحد ناجح يكفي لقبول الكلمة."),
  "m06-l02-p01": fig("اللغة غير المنتظمة", "u06/regular-map", "أين تقع كل لغة؟", "ثلاثة إطارات متداخلة: اللغات المنتهية داخل المنتظمة، والمنتظمة داخل كل اللغات. مثال منتهية: {ab, aab}. مثال منتظمة غير منتهية: aⁿbᵐ حيث n + m زوجي. مثال غير منتظمة: aᵏ حيث k مربّع عدد", "اللغة المنتهية منتظمة دائمًا؛ وغير المنتهية قد تكون منتظمة وقد لا تكون."),
  "m07-l01-p01": [
    fig("اللغة المتمّمة", "u07/complement-venn", "متمّمة L1 = {a, ab}", "مستطيل كل الكلمات فوق {a, b}؛ الدائرة L1 فيها a و ab؛ وكل ما خارجها مظلّل وهو المتمّمة، وفيه ε و b و aa و ba و abb وغيرها", "المظلّل هو المتمّمة: كل كلمة ليست في L1."),
    fig("تسلسل اللغات", "u07/concat-grid", "كل كلمة مع كل كلمة", "جدول L1 · L2 حيث L1 = {a, ab} و L2 = {b, ab}: من a نحصل على ab و aab، ومن ab نحصل على abb و abab", "كلمة من L1 أولًا، ثم كلمة من L2. هنا 4 كلمات؛ وقد يقلّ العدد إذا تكرّرت كلمة."),
    fig("عكس اللغة", "u07/reverse-mirror", "كل كلمة في المرآة", "على اليسار L1 = {a, ab}، وعلى اليمين R(L1): الكلمة a تبقى a، والكلمة ab تصبح ba", "نعكس كل كلمة وحدها، لا ترتيب الكلمات في اللغة."),
  ],
  "m07-l02-p01": fig("معنى الانغلاق", "u07/closure-idea", "هل تخرج النتيجة؟", "إطار اللغات المنتظمة: اتحاد L1 و L2 يبقى داخله؛ أما اللغة الجزئية فقد تخرج منه: aⁿbⁿ جزئية من aⁿbᵐ وليست منتظمة", "منغلقة على العملية: النتيجة لا تخرج أبدًا."),
  "m07-l02-p06": fig("الطرح L1 − L2", "u07/difference-venn", "L1 − L2", "دائرتان متقاطعتان L1 و L2؛ المظلّل هو الجزء من L1 الذي ليس في L2", "نأخذ L1 ونحذف منها كل كلمة موجودة في L2."),
  "m08-l02-p02": fig("عرض «محاكاة أوتومات المكدّس»", "u08/stack-steps", "المكدّس بعد كل رمز من aabb", "خمسة رسوم للمكدّس: في البداية القاع وحده في q0؛ بعد a ندفع S في q1؛ بعد a الثانية ندفع A في q1؛ بعد b نسحب A في q3؛ بعد b الثانية نسحب S ويبقى القاع في q2", "يكبر المكدّس مع a ويصغر مع b، وفي النهاية يبقى القاع وحده. الخانة الملوّنة هي القمة."),
  "m09-l01-p01": fig("تذكير: أوتومات المكدّس غير الحتمي", "u09/mirror-word", "المرآة: abba", "الكلمة abba حيث w = ab و R(w) = ba: قوسان يربطان الرمز الأول بالأخير والثاني بالثالث؛ ندفع رموز النصف الأول ونسحب المطابق في النصف الثاني", "آخر رمز دفعناه أول رمز نقارنه: لذلك يناسبها المكدّس."),
  "m09-l02-p03": fig("نتخيّل الرسم", "u09/de-morgan-venn", "خارج L1 مع خارج L2", "دائرتان L1 و L2 داخل كل الكلمات: تلوين كل ما هو خارج L1 وكل ما هو خارج L2 يغطي كل شيء ما عدا L1 ∩ L2", "التلوينان معًا يغطّيان كل شيء ما عدا التقاطع."),
  "m10-l01-p02": fig("وبكتابة الخماسيات", "u10/one-step", "خطوة واحدة: (q0, a, q3, A, R)", "الشريط قبل الخطوة: ├ a b والرأس على a في الحالة q0. بعدها: ├ A b والرأس على b في الحالة q3", "كل خطوة ثلاثة أفعال: نكتب A، نتحرّك يمينًا، ننتقل إلى q3."),
  "m10-l04-p01": fig("النماذج الثلاثة معًا", "u10/language-families", "ثلاث عائلات لغات", "ثلاثة إطارات متداخلة: المنتظمة ومثالها aⁿbᵐ بحالات فقط؛ داخل الخالية من السياق ومثالها aⁿbⁿ بحالات ومكدّس؛ داخل ما تقبله آلة تورنغ ومثاله aⁿbⁿcⁿ بحالات وشريط", "كلما كبرت الذاكرة كبرت عائلة اللغات."),
};

const E = md => ADDED(P(md)), T = (...a) => ADDED(TABLE(...a));
export const AB_STAR = dfa({ states: ["q0", "q1", "q2"], alphabet: ["a", "b"], accept: ["q0"], t: ["q0 a q1", "q1 b q0", "q0 b q2", "q1 a q2", "q2 a,b q2"] });
/** Each expression of the page: the text, the same language as a RegExp, the words said to be in it, and one that is not. */
export const EXPRESSIONS = [
  ["a*b*", "عدد من a ثم عدد من b", /^a*b*$/, ["ε", "aab", "b"], "ba"],
  ["(ab)*", "ab مكرّرة", /^(ab)*$/, ["ε", "ab", "abab"], "aabb"],
  ["a(a ∪ b)*", "تبدأ بـ a", /^a(a|b)*$/, ["a", "abb"], "ε"],
  ["(a ∪ b)*aa(a ∪ b)*", "تحوي aa", /^(a|b)*aa(a|b)*$/, ["aa", "baab"], "aba"],
];
/** «النجمة» — the owner's decision of 2026-12-28: one short page at the end of unit 7, marked as enrichment. Read last in lesson 2. */
export const STAR_PAGE = {
  title: "إثراء: النجمة والتعابير المنتظمة",
  keywords: ["نجمة", "تعبير منتظم", "Kleene star"],
  blocks: [
    ADDED(H("عملية النجمة: `L*`", 2)),
    E("هذه الصفحة **إثراء تعليمي**: شرائح الدورة لا تشرح النجمة، لكننا نكتب `{a, b}*` في الوحدة 9."),
    ADDED(DEF("النجمة", "**النجمة** (Kleene star) تجمع كل قوى اللغة: `L* = L⁰ ∪ L¹ ∪ L² ∪ …`. أي نأخذ أي عدد من كلمات `L`، ولو صفرًا، ونصلها.")),
    VIS("899271/u07/kleene-star", "صفوف كلمات L* حيث L = {a, bb}: في L⁰ الكلمة ε؛ في L¹ الكلمتان a و bb؛ في L² الكلمات aa و abb و bba و bbbb؛ وهكذا بلا نهاية", { title: "L* حيث L = {a, bb}", caption: "النجمة تجمع كل الصفوف معًا، ومنها الصف الأول: ε." }),
    ADDED(NOTE("انتبه", "`ε` في `L*` دائمًا، لأن `L⁰ = {ε}`. ولهذا `∅* = {ε}`. و `{a, b}*` هي كل الكلمات فوق `{a, b}`.")),
    ADDED(H("النجمة تحافظ على الانتظام", 3)),
    E("اللغات المنتظمة منغلقة على النجمة أيضًا. مثلًا `{ab}*`: بعد كل `ab` نعود إلى حالة البداية، وهي حالة قبول لأن `ε` في اللغة."),
    SIM(AB_STAR, { title: "{ab}*: نعود إلى البداية بعد كل ab", words: ["abab", "", "aba"], bookOnly: true }),
    ADDED(H("التعبير المنتظم", 3)),
    E("**تعبير منتظم** (regular expression) يصف لغة بالرموز وثلاث عمليات: الاتحاد والتسلسل والنجمة. كل تعبير منتظم يصف لغة منتظمة، ولكل لغة منتظمة تعبير يصفها."),
    T(["التعبير", "اللغة", "كلمات فيها", "ليست فيها"], EXPRESSIONS.map(([e, say, , yes, no]) => [e, say, yes.join(", "), no]), { ltr: [0, 2, 3] }),
    { ...MC("أي كلمة ليست في {ab, b}*؟", ["ε", "bab", "*ba", "abb"], "كل a في L* تأتي بعدها b، لأن a تظهر فقط داخل ab. في ba تأتي a في النهاية. أما bab فهي b ثم ab، و abb هي ab ثم b.", { hints: ["حاول أن تقطّع كل كلمة إلى قطع من ab و b فقط."] }), _bookOnly: true },
  ],
};

const key = b => b.title ?? (b.spans ?? []).map(s => s.text).join("") ?? "";
const starts = (b, after) => key(b).startsWith(after) || key(b).includes(after) || (b.type === "table" && JSON.stringify(b.headers[0]).includes(after));
/** The units with each figure after the block it explains. A figure whose page or block is gone stops the build. */
export function withFigures(units) {
  const left = new Set(Object.keys(FIGURES)), pad = n => String(n).padStart(2, "0");
  const out = units.map(u => ({ ...u, lessons: u.lessons.map((l, li) => ({ ...l, pages: l.pages.map((p, pi) => {
    const id = `m${pad(u.n)}-l${pad(l.no ?? li + 1)}-p${pad(p.no ?? pi + 1)}`, figures = FIGURES[id] && [FIGURES[id]].flat();
    if (!figures) return p;
    left.delete(id);
    const blocks = [...p.blocks];
    figures.forEach(({ after, block }, i) => {
      const at = blocks.findIndex(b => starts(b, after));
      if (at < 0) throw new Error(id + ": no block «" + after + "» for its figure");
      blocks.splice(at + 1, 0, { ...block, _id: id + "-v" + pad(i + 1) });
    });
    return { ...p, blocks };
  }) })) }));
  if (left.size) throw new Error("a figure for no page: " + [...left].join(", "));
  return out;
}
export const isFigure = id => /-v\d\d$/.test(id);
export const STAR_PAGE_ID = "m07-l02-p11";
