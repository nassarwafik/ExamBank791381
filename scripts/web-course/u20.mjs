// Unit 20 — CSS 4.3: نموذج الصندوق
import { P, H, DEF, NOTE, TIP, REM, LIST, TABLE, CODE, WEB, WEBTASK, G, MC, TF, MATCH, ORDER, QUESTIONS, dedent } from "./dsl.mjs";

/** A whole page that links style.css; the body is what changes between examples. */
const page = (title, body) => [
  "<!DOCTYPE html>", '<html lang="ar" dir="rtl">', "<head>", '  <meta charset="utf-8">', "  <title>" + title + "</title>", '  <link rel="stylesheet" href="style.css">', "</head>", "<body>",
  ...dedent(body).split("\n").map(l => (l ? "  " + l : l)), "</body>", "</html>",
].join("\n");

const BOX = page("شيك", `
  <p>فقرة قبل الصندوق.</p>
  <div class="box">شيك رقم 1333072 — المبلغ 1500 شيكل</div>
  <p>فقرة بعد الصندوق.</p>
`);

const CARD = page("بطاقة شيك", `
  <div class="card">
    <h2>شيك رقم 1333072</h2>
    <p>المبلغ: 1500 شيكل</p>
    <p>التاريخ: 2023-01-01</p>
  </div>
`);

const NAV = page("القائمة", `
  <nav>
    <a href="index.html">الرئيسية</a>
    <a href="cheques.html">الشيكات</a>
    <a href="banks.html">البنوك</a>
    <a href="contact.html">تواصل معنا</a>
  </nav>
`);

const TABLE_PAGE = page("شيكاتي", `
  <h1>شيكاتي</h1>
  <table>
    <tr>
      <th>رقم الشيك</th>
      <th>التاريخ</th>
      <th>المبلغ</th>
    </tr>
    <tr>
      <td>1333072</td>
      <td>2023-01-01</td>
      <td>1500</td>
    </tr>
    <tr>
      <td>1333084</td>
      <td>2023-01-01</td>
      <td>2500</td>
    </tr>
    <tr>
      <td>1337147</td>
      <td>2023-01-25</td>
      <td>500</td>
    </tr>
  </table>
`);

export default {
  n: 20,
  title: "4.3 نموذج الصندوق",
  short: "نموذج الصندوق",
  description: "كل عنصر في الصفحة صندوق: محتوى، حشوة، حدّ وهامش. العرض والارتفاع والزوايا المدوّرة والتوسيط، الفرق بين block و inline، وتنسيق جدول ونموذج إدخال.",
  lessons: [
    {
      title: "كل عنصر صندوق",
      pages: [
        {
          title: "المحتوى، الحشوة، الحدّ، الهامش",
          objective: "أن يسمّي الطالب أجزاء الصندوق الأربعة ويغيّر كل واحد منها.",
          keywords: ["padding", "border", "margin", "Box Model"],
          blocks: [
            H("نموذج الصندوق (Box Model)", 2),
            P("المتصفّح يرى **كل عنصر** في الصفحة — عنوانًا أو فقرة أو صورة — كأنه **صندوق** مستطيل. للصندوق أربعة أجزاء، من الداخل إلى الخارج:"),
            CODE(`
              +------------------- margin -------------------+
              |   +--------------- border ---------------+   |
              |   |   +----------- padding ----------+   |   |
              |   |   |           content            |   |   |
              |   |   +------------------------------+   |   |
              |   +--------------------------------------+   |
              +----------------------------------------------+
            `),
            TABLE(["الجزء", "بالعربية", "ما هو؟"], [
              ["`content`", "المحتوى", "النص أو الصورة نفسها"],
              ["`padding`", "الحشوة", "مسافة **داخل** الصندوق، بين المحتوى والحدّ. تأخذ لون الخلفية"],
              ["`border`", "الحدّ", "الخط حول الصندوق"],
              ["`margin`", "الهامش", "مسافة **خارج** الصندوق، بينه وبين العناصر الأخرى. شفّافة دائمًا"],
            ], { caption: "أجزاء الصندوق الأربعة", ltr: [0] }),
            WEB("صندوق واحد", BOX, { ask: "غيّر padding إلى 40px، ثم margin إلى 0، وانظر أين تتغيّر المسافة.", css: `
              .box {
                background-color: lightyellow;
                padding: 20px;
                border: 3px solid orange;
                margin: 30px;
              }
            `, height: 240 }),
            DEF("الحدّ في سطر واحد", "`border: 3px solid orange;` فيها ثلاث قيم: **السماكة** (`3px`)، **شكل الخط** (`solid` خط متّصل، `dashed` خط متقطّع)، و**اللون**."),
            TIP("حشوة أم هامش؟", "صورة في إطار على الحائط: المسافة بين الصورة والإطار **حشوة** (`padding`). المسافة بين الإطار والإطار الذي بجانبه **هامش** (`margin`)."),
            MC("أي خاصية تبعد النص عن حدّ الصندوق من الداخل؟", ["margin", "*padding", "border", "width"], "الحشوة padding داخل الصندوق، بين المحتوى والحدّ. الهامش margin خارجه."),
          ],
        },
        {
          title: "العرض، الزوايا، والتوسيط",
          objective: "أن يحدّد الطالب عرض الصندوق ويدوّر زواياه ويضعه في وسط الصفحة.",
          keywords: ["width", "max-width", "border-radius", "box-sizing", "margin: 0 auto"],
          blocks: [
            H("صندوق بعرض محدّد، في وسط الصفحة", 2),
            TABLE(["الخاصية", "ماذا تفعل؟", "مثال"], [
              ["`width`", "عرض الصندوق", "`width: 300px;`"],
              ["`max-width`", "أكبر عرض مسموح: الصندوق يصغر إن ضاقت الشاشة", "`max-width: 100%;`"],
              ["`height`", "ارتفاع الصندوق (غالبًا نتركه: المحتوى يحدّده)", "`height: 80px;`"],
              ["`border-radius`", "تدوير الزوايا", "`border-radius: 12px;`"],
              ["`margin: 0 auto`", "يضع الصندوق في **وسط** الصفحة أفقيًّا", "`margin: 0 auto;`"],
              ["`box-sizing`", "هل العرض يشمل الحشوة والحدّ؟", "`box-sizing: border-box;`"],
            ], { caption: "خصائص حجم الصندوق ومكانه", ltr: [0, 2] }),
            WEB("بطاقة في وسط الصفحة", CARD, { css: `
              .card {
                width: 300px;
                max-width: 100%;
                margin: 0 auto;
                padding: 16px;
                border: 2px solid navy;
                border-radius: 12px;
                box-sizing: border-box;
                background-color: aliceblue;
              }
            `, height: 260 }),
            DEF("قيمتان في margin و padding", "`margin: 0 auto;` معناها: فوق وتحت `0`، ويمين ويسار `auto` (المتصفّح يقسم الفراغ بالتساوي، فيصير الصندوق في الوسط). وكذلك `padding: 10px 20px;`: فوق وتحت 10، يمين ويسار 20."),
            NOTE("box-sizing: border-box", "بلا هذه الخاصية، `width: 300px` هو عرض **المحتوى فقط**، والحشوة والحدّ يُضافان إليه، فيصير الصندوق أعرض مما كتبت. معها، 300 هو عرض الصندوق **كله**. لذلك نكتبها في الصناديق التي نحدّد عرضها."),
            WEBTASK("مهمة: بطاقة شيك", {
              ask: "نسّق البطاقة (الفئة card): حشوة 16px، حدّ 2px solid navy، زوايا مدوّرة، وضعها في وسط الصفحة بـ margin: 0 auto.",
              html: CARD,
              css: `
                .card {
                  width: 300px;
                }
              `,
              answer: { html: CARD, css: `
                .card {
                  width: 300px;
                  padding: 16px;
                  border: 2px solid navy;
                  border-radius: 10px;
                  margin: 0 auto;
                }
              ` },
              goals: [
                G.css(".card", "padding", "حشوة البطاقة 16px", "16px"),
                G.css(".card", "border", "الحدّ: 2px solid navy", "2px solid navy"),
                G.css(".card", "border-radius", "للبطاقة زوايا مدوّرة (border-radius)"),
                G.css(".card", "margin", "البطاقة في الوسط: margin: 0 auto", "0 auto"),
                G.clean(),
              ],
              hints: ["كل الخصائص تُكتب داخل القاعدة `.card` نفسها.", "الحدّ: `border: 2px solid navy;` — والزوايا: `border-radius: 10px;`"],
              height: 260,
            }),
          ],
        },
      ],
    },
    {
      title: "block و inline",
      pages: [
        {
          title: "عنصر يأخذ السطر كله، وعنصر داخل السطر",
          objective: "أن يميّز الطالب بين عناصر block وعناصر inline، ويغيّر طريقة العرض بالخاصية display.",
          keywords: ["display", "block", "inline"],
          blocks: [
            H("نوعان من الصناديق", 2),
            LIST([
              ["عناصر `block`", "تبدأ في **سطر جديد** وتأخذ **عرض السطر كله**: `h1` و `p` و `div` و `form`."],
              ["عناصر `inline`", "تبقى **داخل السطر** بجانب النص، وعرضها بقدر محتواها: `a` و `span` و `strong` و `img`."],
            ]),
            P("في المثال لوّنّا خلفية العناصر لترى حدود كل صندوق: صناديق `block` ممتدّة على عرض الصفحة، وصناديق `inline` صغيرة داخل الجملة."),
            WEB("block و inline", page("نوعان من الصناديق", `
              <p class="demo">فقرة: عنصر block</p>
              <div class="demo">div: عنصر block</div>
              <p>جملة فيها <span class="demo">span</span> و <a class="demo" href="about.html">رابط</a> و <strong class="demo">strong</strong>: كلها inline.</p>
            `), { css: `
              .demo {
                background-color: lightblue;
                border: 1px solid navy;
              }
            `, height: 220 }),
            DEF("الخاصية display", "تغيّر طريقة عرض العنصر: `display: block;` تجعله يأخذ السطر كله، و `display: inline;` تجعله داخل السطر، و `display: none;` **تخفيه** من الصفحة."),
            NOTE("العرض لا يعمل على inline", "`width` و `height` لا تؤثّران في عنصر `inline` مثل الرابط `a` (الصورة `img` استثناء: نحدّد عرضها وارتفاعها). إن أردت رابطًا بعرض محدّد أو بحشوة مرتّبة، فاجعله `display: block` أولًا."),
            P("في القائمة التالية الروابط بجانب بعضها لأنها `inline`. المطلوب أن تصير تحت بعضها، كل رابط في سطر."),
            WEBTASK("مهمة: روابط تحت بعضها", {
              ask: "اجعل كل رابط داخل nav يأخذ سطرًا كاملًا `(display: block)`، وأعطه حشوة 8px.",
              html: NAV,
              css: `
                nav a {
                  background-color: aliceblue;
                }
              `,
              answer: { html: NAV, css: `
                nav a {
                  background-color: aliceblue;
                  display: block;
                  padding: 8px;
                }
              ` },
              goals: [
                G.css("nav a", "display", "الروابط داخل nav صارت block", "block"),
                G.css("nav a", "padding", "حشوة الرابط 8px", "8px"),
                G.clean(),
              ],
              hints: ["المحدّد nav a يختار كل رابط a داخل nav.", "أضف داخل القاعدة: `display: block; padding: 8px;`"],
              height: 220,
            }),
          ],
        },
      ],
    },
    {
      title: "جدول ونموذج بتنسيق مرتّب",
      pages: [
        {
          title: "تنسيق الجدول",
          objective: "أن ينسّق الطالب جدولًا: حدود الخلايا، الحشوة، ولون صف العناوين.",
          keywords: ["border-collapse", "table", "th", "td"],
          blocks: [
            H("جدول له حدود ومسافات", 2),
            P("جدول `HTML` بلا تنسيق يظهر **بلا خطوط**، والأرقام ملتصقة ببعضها. ثلاث قواعد تكفي ليصير واضحًا:"),
            WEB("جدول الشيكات بتنسيق", TABLE_PAGE, { css: `
              table {
                border-collapse: collapse;
                width: 100%;
              }

              th, td {
                border: 1px solid gray;
                padding: 8px;
                text-align: right;
              }

              th {
                background-color: navy;
                color: white;
              }
            `, height: 280 }),
            LIST([
              ["`border-collapse: collapse;`", "تدمج حدّي الخليتين المتجاورتين في **خط واحد**. بدونها يظهر خطّان بينهما فراغ."],
              ["`th, td { border … padding … }`", "حدّ حول كل خلية، وحشوة تبعد النص عن الحدّ."],
              ["`th { background-color … }`", "لون مختلف لصف العناوين."],
            ]),
            WEBTASK("مهمة: نسّق جدول الشيكات", {
              ask: "أضف إلى style.css: دمج الحدود في table، وحدًّا وحشوة لكل خلية td و th، ولون خلفية لخلايا العناوين th.",
              html: TABLE_PAGE,
              css: `
                table {
                  width: 100%;
                }
              `,
              answer: { html: TABLE_PAGE, css: `
                table {
                  width: 100%;
                  border-collapse: collapse;
                }

                th, td {
                  border: 1px solid gray;
                  padding: 8px;
                }

                th {
                  background-color: lightblue;
                }
              ` },
              goals: [
                G.css("table", "border-collapse", "الحدود مدموجة: border-collapse: collapse", "collapse"),
                G.css("td", "border", "لكل خلية td حدّ (border)"),
                G.css("td", "padding", "لكل خلية td حشوة (padding)"),
                G.css("th", "background-color", "لخلايا العناوين th لون خلفية"),
                G.clean(),
              ],
              hints: ["قاعدة واحدة للخليتين معًا: `th, td { … }`", "مثال: `th, td { border: 1px solid gray; padding: 8px; }`"],
              height: 280,
            }),
          ],
        },
        {
          title: "تنسيق النموذج",
          objective: "أن ينسّق الطالب حقول نموذج إدخال وزرّه بخصائص الصندوق.",
          keywords: ["form", "input", "button", "label"],
          blocks: [
            H("نموذج «تواصل معنا»", 2),
            P("حقول النموذج صناديق أيضًا. نعطيها عرضًا وحشوة وحدًّا وزوايا مدوّرة، ونجعل كل عنوان حقل `label` في سطر وحده."),
            WEB("نموذج بتنسيق", page("تواصل معنا", `
              <h1>تواصل معنا</h1>
              <form>
                <label for="name">الاسم</label>
                <input id="name" type="text">
                <label for="msg">الرسالة</label>
                <textarea id="msg"></textarea>
                <button type="button">إرسال</button>
              </form>
            `), { ask: "غيّر border-radius إلى 0 ثم إلى 20px وانظر زوايا الحقول.", css: `
              form {
                max-width: 400px;
                margin: 0 auto;
              }

              label {
                display: block;
                margin-top: 12px;
              }

              input, textarea {
                width: 100%;
                padding: 8px;
                border: 1px solid gray;
                border-radius: 6px;
                box-sizing: border-box;
              }

              button {
                margin-top: 12px;
                padding: 10px 24px;
                background-color: navy;
                color: white;
                border: 0;
                border-radius: 6px;
              }
            `, height: 340 }),
            REM("لاحظ ما استعملناه", "`display: block` ليأخذ كل `label` سطرًا. `width: 100%` مع `box-sizing: border-box` ليملأ الحقل عرض النموذج دون أن يخرج منه. و `max-width` مع `margin: 0 auto` ليبقى النموذج في الوسط."),
          ],
        },
      ],
    },
    QUESTIONS([
      ORDER("رتّب أجزاء الصندوق من الداخل إلى الخارج.", ["المحتوى (content)", "الحشوة (padding)", "الحدّ (border)", "الهامش (margin)"], "المحتوى في الوسط، حوله الحشوة، ثم الحدّ، ثم الهامش في الخارج."),
      MATCH("صِل كل خاصية بعملها.", [
        ["padding", "مسافة داخل الصندوق، بين المحتوى والحدّ"],
        ["margin", "مسافة خارج الصندوق، بينه وبين جيرانه"],
        ["border-radius", "تدوير زوايا الصندوق"],
        ["border-collapse", "دمج حدود خلايا الجدول في خط واحد"],
      ], "padding في الداخل، margin في الخارج، border-radius للزوايا، و border-collapse للجداول."),
      MC("ماذا تفعل `margin: 0 auto;` لصندوق له عرض محدّد؟", ["تخفي الصندوق", "*تضعه في وسط الصفحة أفقيًّا", "تزيل حدّه", "تجعله يأخذ العرض كله"], "auto في اليمين واليسار تقسم الفراغ بالتساوي، فيصير الصندوق في الوسط."),
      MC("أي عنصر من هذه عنصر inline (يبقى داخل السطر)؟", ["p", "div", "*a", "h1"], "الرابط a عنصر inline. الفقرة p و div والعنوان h1 عناصر block."),
      TF("في `border: 2px solid red;` القيمة solid هي لون الحدّ.", false, "solid شكل الخط (متّصل). اللون هو red، والسماكة 2px."),
    ]),
  ],
};
