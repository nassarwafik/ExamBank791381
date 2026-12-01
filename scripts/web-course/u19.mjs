// Unit 19 — CSS 4.2: الألوان والخطوط
import { P, H, DEF, NOTE, TIP, REM, LIST, TABLE, WEB, WEBTASK, G, MC, TF, MATCH, CLASSIFY, QUESTIONS, dedent } from "./dsl.mjs";

/** A whole page that links style.css; the body is what changes between examples. */
const page = (title, body) => [
  "<!DOCTYPE html>", '<html lang="ar" dir="rtl">', "<head>", '  <meta charset="utf-8">', "  <title>" + title + "</title>", '  <link rel="stylesheet" href="style.css">', "</head>", "<body>",
  ...dedent(body).split("\n").map(l => (l ? "  " + l : l)), "</body>", "</html>",
].join("\n");

const SHOP = page("محل النور", `
  <header>
    <h1>محل النور للكهرباء</h1>
  </header>
  <p>نبيع الأدوات الكهربائية ونصلّحها.</p>
  <p>ندفع ونستلم بالشيكات.</p>
`);

const ABOUT = page("من نحن", `
  <h1>من نحن</h1>
  <p>موقع «شيكاتي» يساعدك على متابعة شيكاتك: متى كتبتها، لمن، وهل صُرفت.</p>
  <p>كل المعطيات محفوظة في قاعدة بيانات، وتظهر لك في جداول واضحة.</p>
  <a href="index.html">الرجوع إلى الصفحة الرئيسية</a>
`);

export default {
  n: 19,
  title: "4.2 الألوان والخطوط",
  short: "الألوان والخطوط",
  description: "لون النص ولون الخلفية بالأسماء وبالأرقام، ونوع الخط وحجمه وسماكته، ومحاذاة النص وتزيينه والمسافة بين السطور — مع الانتباه إلى أن يبقى النص سهل القراءة.",
  lessons: [
    {
      title: "الألوان",
      pages: [
        {
          title: "لون النص ولون الخلفية",
          objective: "أن يغيّر الطالب لون النص ولون الخلفية بأسماء الألوان.",
          keywords: ["color", "background-color", "لون"],
          blocks: [
            H("خاصيتان للألوان", 2),
            LIST([
              ["`color`", "لون **النص**."],
              ["`background-color`", "لون **الخلفية** خلف النص."],
            ]),
            P("أسهل طريقة لكتابة اللون هي **اسمه بالإنجليزية**. في المثال التالي رأس الصفحة أزرق غامق ونصّه أبيض. غيّر الأسماء وجرّب ألوانًا من الجدول."),
            WEB("لون النص ولون الخلفية", SHOP, { css: `
              body {
                background-color: whitesmoke;
              }

              header {
                background-color: navy;
                color: white;
              }

              p {
                color: dimgray;
              }
            `, height: 220 }),
            TABLE(["الاسم", "اللون", "الاسم", "اللون"], [
              ["`black`", "أسود", "`white`", "أبيض"],
              ["`red`", "أحمر", "`green`", "أخضر"],
              ["`blue`", "أزرق", "`navy`", "أزرق غامق"],
              ["`gray`", "رمادي", "`whitesmoke`", "أبيض مائل للرمادي"],
              ["`orange`", "برتقالي", "`gold`", "ذهبي"],
              ["`darkgreen`", "أخضر غامق", "`lightblue`", "أزرق فاتح"],
            ], { caption: "أسماء ألوان مفيدة", ltr: [0, 2] }),
            P("إن كتبت اسمًا غير موجود، فالمتصفّح **يتجاهل** الخاصية ولا يلوّن شيئًا. في المثال التالي كتبنا `redd` بدل `red`: اقرأ التنبيه تحت المعاينة، ثم صحّح الاسم."),
            WEB("مثال فيه خطأ: اسم لون غير موجود", SHOP, { broken: true, css: `
              header {
                color: redd;
              }
            `, height: 200 }),
          ],
        },
        {
          title: "الألوان بالأرقام",
          objective: "أن يقرأ الطالب لونًا مكتوبًا بالشكل `#rrggbb` ويكتب به لونًا.",
          keywords: ["#rrggbb", "hex", "أحمر", "أخضر", "أزرق"],
          blocks: [
            H("أي لون تريده: `#rrggbb`", 2),
            P("أسماء الألوان قليلة. للحصول على **أي لون** نكتبه بالأرقام: الرمز `#` ثم **ستّ خانات**. كل لون على الشاشة خليط من ثلاثة أضواء: أحمر، أخضر، أزرق."),
            LIST([
              ["الخانتان الأولى والثانية", "كمية **الأحمر** (`rr`)."],
              ["الخانتان الثالثة والرابعة", "كمية **الأخضر** (`gg`)."],
              ["الخانتان الخامسة والسادسة", "كمية **الأزرق** (`bb`)."],
            ]),
            P("كل خانتين عدد من `00` (لا شيء من هذا الضوء) إلى `ff` (أكثر ما يمكن). الأرقام هنا بالأساس 16: بعد `9` تأتي `a` ثم `b` … حتى `f`."),
            TABLE(["الرمز", "أحمر", "أخضر", "أزرق", "اللون الناتج"], [
              ["`#ff0000`", "`ff`", "`00`", "`00`", "أحمر"],
              ["`#00ff00`", "`00`", "`ff`", "`00`", "أخضر فاقع"],
              ["`#0000ff`", "`00`", "`00`", "`ff`", "أزرق"],
              ["`#000000`", "`00`", "`00`", "`00`", "أسود: لا ضوء"],
              ["`#ffffff`", "`ff`", "`ff`", "`ff`", "أبيض: كل الأضواء"],
              ["`#808080`", "`80`", "`80`", "`80`", "رمادي: كميات متساوية"],
              ["`#ffa500`", "`ff`", "`a5`", "`00`", "برتقالي"],
            ], { caption: "أمثلة على ألوان بالأرقام", ltr: [0, 1, 2, 3] }),
            WEB("ألوان بالأرقام", SHOP, { ask: "غيّر الخانات في لون خلفية header وانظر كيف يتغيّر اللون.", css: `
              header {
                background-color: #1d6fa5;
                color: #ffffff;
              }

              p {
                color: #444444;
              }
            `, height: 220 }),
            NOTE("نص يُقرأ بسهولة", "اختر لونين **متباعدين**: نص غامق على خلفية فاتحة، أو نص فاتح على خلفية غامقة. نص أصفر على أبيض، أو رمادي على رمادي، يتعب العين ولا يُقرأ."),
            WEBTASK("مهمة: ألوان رأس الصفحة", {
              ask: "لوّن الصفحة: خلفية الصفحة (body) بلون whitesmoke، خلفية الرأس (header) بلون navy، ونص الرأس بلون white.",
              html: SHOP,
              css: `
                p {
                  color: dimgray;
                }
              `,
              answer: { html: SHOP, css: `
                body {
                  background-color: whitesmoke;
                }

                header {
                  background-color: navy;
                  color: white;
                }

                p {
                  color: dimgray;
                }
              ` },
              goals: [
                G.css("body", "background-color", "خلفية body بلون whitesmoke", "whitesmoke"),
                G.css("header", "background-color", "خلفية header بلون navy", "navy"),
                G.css("header", "color", "نص header بلون white", "white"),
                G.clean(),
              ],
              hints: ["لون الخلفية: background-color. لون النص: color.", "مثال: `header { background-color: navy; color: white; }`"],
              height: 220,
            }),
          ],
        },
      ],
    },
    {
      title: "الخطوط",
      pages: [
        {
          title: "نوع الخط وحجمه وسماكته",
          objective: "أن يحدّد الطالب نوع الخط وحجمه وسماكته وميله.",
          keywords: ["font-family", "font-size", "font-weight", "font-style", "px", "em"],
          blocks: [
            H("أربع خصائص للخط", 2),
            TABLE(["الخاصية", "ماذا تحدّد؟", "قيم مثال"], [
              ["`font-family`", "**نوع** الخط", "`Tahoma, Arial, sans-serif`"],
              ["`font-size`", "**حجم** الخط", "`18px` أو `1.5em`"],
              ["`font-weight`", "**سماكة** الخط", "`normal` أو `bold`"],
              ["`font-style`", "**ميل** الخط", "`normal` أو `italic`"],
            ], { caption: "خصائص الخط", ltr: [0, 2] }),
            WEB("خصائص الخط", ABOUT, { css: `
              body {
                font-family: Tahoma, Arial, sans-serif;
              }

              h1 {
                font-size: 36px;
              }

              p {
                font-size: 18px;
              }

              a {
                font-weight: bold;
                font-style: italic;
              }
            `, height: 260 }),
            DEF("لماذا أكثر من خط في font-family؟", "ليس كل خط موجودًا في كل حاسوب. نكتب **قائمة**: المتصفّح يأخذ الأول، وإن لم يجده أخذ الثاني. والأخير `sans-serif` معناه «أي خط بسيط بلا زوائد» — موجود دائمًا."),
            DEF("وحدتان للحجم: px و em", "`px` (بكسل) حجم **ثابت**: `18px`. و `em` حجم **نسبي**: `2em` معناه ضعف حجم خط العنصر الأب الذي يحتويه. الحجم العادي للنص في المتصفّح `16px`."),
            P("الحجم يحتاج **وحدة** دائمًا. في المثال التالي كتبنا `20` بلا وحدة، فتجاهل المتصفّح الخاصية. اقرأ التنبيه وأضف `px`."),
            WEB("مثال فيه خطأ: حجم بلا وحدة", ABOUT, { broken: true, css: `
              p {
                font-size: 20;
              }
            `, height: 240 }),
            REM("خط واحد للصفحة كلها", "اكتب `font-family` مرة واحدة في قاعدة `body`: كل العناصر داخل الصفحة تأخذ الخط نفسه."),
          ],
        },
        {
          title: "محاذاة النص وتزيينه",
          objective: "أن يحاذي الطالب النص، ويزيل الخط تحت الروابط، ويغيّر المسافة بين السطور.",
          keywords: ["text-align", "text-decoration", "line-height"],
          blocks: [
            H("ثلاث خصائص للنص", 2),
            TABLE(["الخاصية", "ماذا تفعل؟", "قيم"], [
              ["`text-align`", "**محاذاة** النص داخل العنصر", "`right` يمين · `center` وسط · `left` يسار"],
              ["`text-decoration`", "خط **تحت** النص", "`underline` بخط · `none` بلا خط"],
              ["`line-height`", "**ارتفاع السطر**: المسافة بين السطور", "`1.6` أي مرة و 6 أعشار من حجم الخط"],
            ], { caption: "خصائص النص", ltr: [0] }),
            WEB("محاذاة، تزيين، ارتفاع السطر", ABOUT, { ask: "غيّر line-height إلى 1 ثم إلى 2.5 وانظر الفرق بين السطور.", css: `
              h1 {
                text-align: center;
              }

              p {
                line-height: 1.8;
              }

              a {
                text-decoration: none;
                color: darkblue;
              }
            `, height: 260 }),
            TIP("الروابط بلا خط", "المتصفّح يرسم خطًّا تحت كل رابط. في شريط التنقّل نزيله بـ `text-decoration: none` ليبدو الرابط كزرّ. لكن في داخل فقرة، الخط يساعد القارئ على معرفة أن هذا رابط."),
            NOTE("ارتفاع السطر بلا وحدة", "`line-height` هي الخاصية الوحيدة هنا التي نكتب لها **رقمًا بلا وحدة**: `1.6`. نص عربي بارتفاع سطر بين `1.6` و `1.8` مريح للقراءة."),
            WEBTASK("مهمة: نسّق صفحة «من نحن»", {
              ask: "نسّق الصفحة: خط الصفحة كلها (body) من نوع Tahoma، العنوان h1 في الوسط، الفقرات بارتفاع سطر 1.8، والرابط بلا خط تحته.",
              html: ABOUT,
              css: `
                h1 {
                  color: navy;
                }
              `,
              answer: { html: ABOUT, css: `
                body {
                  font-family: Tahoma, Arial, sans-serif;
                }

                h1 {
                  color: navy;
                  text-align: center;
                }

                p {
                  line-height: 1.8;
                }

                a {
                  text-decoration: none;
                }
              ` },
              goals: [
                G.css("body", "font-family", "في قاعدة body خاصية font-family"),
                G.css("h1", "text-align", "العنوان h1 في الوسط", "center"),
                G.css("p", "line-height", "ارتفاع السطر في الفقرات 1.8", "1.8"),
                G.css("a", "text-decoration", "الرابط بلا خط تحته", "none"),
                G.clean(),
              ],
              hints: ["أربع قواعد: body و h1 و p و a.", "مثال: `p { line-height: 1.8; }` و `a { text-decoration: none; }`"],
              height: 260,
            }),
          ],
        },
      ],
    },
    QUESTIONS([
      MATCH("صِل كل خاصية بعملها.", [
        ["color", "لون النص"],
        ["background-color", "لون الخلفية"],
        ["font-size", "حجم الخط"],
        ["text-align", "محاذاة النص"],
      ], "color للنص، background-color للخلفية، font-size للحجم، و text-align للمحاذاة."),
      MC("أي لون هو `#ff0000`؟", ["أسود", "أبيض", "*أحمر", "أزرق"], "الخانتان الأوليان (الأحمر) ff أي أكثر ما يمكن، والأخضر والأزرق 00."),
      CLASSIFY("صنّف القيمة: لأي خاصية تصلح؟", ["font-size", "font-weight", "text-align"], [
        ["18px", 0], ["bold", 1], ["center", 2], ["1.5em", 0], ["normal", 1], ["right", 2],
      ], "الحجم بوحدة (px أو em). السماكة normal أو bold. المحاذاة right أو center أو left."),
      MC("كتب طالب: `font-size: 20;` ولم يتغيّر حجم الخط. لماذا؟", ["لأن 20 صغير جدًّا", "*لأن القيمة بلا وحدة مثل px", "لأن font-size ليست خاصية", "لأن الفاصلة المنقوطة زائدة"], "الحجم يحتاج وحدة: 20px. بلا وحدة يتجاهل المتصفّح الخاصية."),
      TF("نص رمادي فاتح على خلفية بيضاء اختيار جيد لأنه هادئ.", false, "اللونان قريبان فلا يُقرأ النص بسهولة. نختار لونين متباعدين: غامق على فاتح أو العكس."),
    ]),
  ],
};
