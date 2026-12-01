// Unit 22 — CSS 4.5: صفحة تناسب الهاتف
import { P, H, DEF, NOTE, TIP, REM, SUM, LIST, OL, TABLE, CODE, WEB, WEBTASK, G, MC, TF, MATCH, QUESTIONS, dedent } from "./dsl.mjs";

const VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1">';
/** A whole page that links style.css; `viewport: false` leaves the viewport line out (what a task asks the learner to add). */
const page = (title, body, viewport = true) => [
  "<!DOCTYPE html>", '<html lang="ar" dir="rtl">', "<head>", '  <meta charset="utf-8">', ...(viewport ? ["  " + VIEWPORT] : []), "  <title>" + title + "</title>", '  <link rel="stylesheet" href="style.css">', "</head>", "<body>",
  ...dedent(body).split("\n").map(l => (l ? "  " + l : l)), "</body>", "</html>",
].join("\n");

const ABOUT_BODY = `
  <div class="container">
    <h1>من نحن</h1>
    <img src="images/shop.png" alt="واجهة المحل">
    <p>محل النور للكهرباء يخدم أهل البلد منذ عشرين سنة. نبيع الأدوات الكهربائية ونصلّحها، ونستلم الدفع نقدًا أو بالشيكات.</p>
  </div>
`;

const CARDS_BODY = `
  <h1>البنوك</h1>
  <div class="cards">
    <div class="card">بنك لئومي</div>
    <div class="card">بنك هبوعليم</div>
    <div class="card">بنك مساد</div>
  </div>
`;

const SITE_BODY = `
  <header>
    <h1>شيكاتي</h1>
    <nav>
      <a href="index.html">الرئيسية</a>
      <a href="cheques.html">الشيكات</a>
      <a href="banks.html">البنوك</a>
      <a href="contact.html">تواصل معنا</a>
    </nav>
  </header>
  <main>
    <p>تابع شيكاتك بسهولة، من الحاسوب ومن الهاتف.</p>
  </main>
`;

const HEADER_CSS = `
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background-color: navy;
    color: white;
    padding: 10px 20px;
  }

  nav {
    display: flex;
    gap: 16px;
  }

  nav a {
    color: white;
    text-decoration: none;
  }
`;

export default {
  n: 22,
  title: "4.5 صفحة تناسب الهاتف",
  short: "صفحة للهاتف",
  description: "كيف نجعل الصفحة نفسها تناسب شاشة الحاسوب وشاشة الهاتف: السطر viewport، العرض المرن بالنسبة المئوية و max-width، صور لا تخرج من الشاشة، وقاعدة `@media` واحدة تحوّل الصف إلى عمود.",
  lessons: [
    {
      title: "الصفحة على شاشة صغيرة",
      pages: [
        {
          title: "لماذا تنكسر الصفحة على الهاتف؟",
          objective: "أن يشرح الطالب لماذا لا يناسب العرض الثابت شاشة الهاتف، ويكتب السطر viewport في رأس الصفحة.",
          keywords: ["viewport", "هاتف", "عرض ثابت"],
          blocks: [
            H("شاشة واسعة وشاشة ضيّقة", 2),
            P("شاشة الحاسوب عرضها أكثر من 1000 بكسل، وشاشة الهاتف نحو 360 بكسل فقط. أغلب زوّار المواقع اليوم يدخلون **من الهاتف**، فالصفحة يجب أن تناسب الشاشتين."),
            P("في المثال التالي كتبنا للصندوق عرضًا **ثابتًا**: `width: 700px`. اضغط **«هاتف»** فوق المعاينة: الصندوق أعرض من الشاشة، والقارئ يحتاج أن يحرّك الصفحة إلى الجانب ليقرأ كل سطر."),
            WEB("صفحة بعرض ثابت", page("من نحن", ABOUT_BODY), { ask: "اضغط «هاتف» فوق المعاينة، ثم «حاسوب»، وقارن.", css: `
              .container {
                width: 700px;
                margin: 0 auto;
                padding: 16px;
                background-color: aliceblue;
              }
            `, height: 320 }),
            DEF("الخطوة الأولى: السطر viewport", "سطر نكتبه في `<head>` **كل صفحة**. يقول لمتصفّح الهاتف: اجعل عرض الصفحة **مساويًا لعرض الشاشة**، ولا تصغّرها."),
            CODE(VIEWPORT),
            LIST([
              ["`width=device-width`", "عرض الصفحة = عرض شاشة الجهاز."],
              ["`initial-scale=1`", "بلا تكبير ولا تصغير عند فتح الصفحة."],
            ]),
            NOTE("بلا هذا السطر", "متصفّح الهاتف يرسم الصفحة كأنها على شاشة حاسوب ثم **يصغّرها** كلها، فيصير النص صغيرًا جدًّا لا يُقرأ. في المعاينة هنا لا يظهر الفرق، لكنه يظهر على الهاتف الحقيقي."),
          ],
        },
        {
          title: "عرض مرن بدل العرض الثابت",
          objective: "أن يستعمل الطالب النسبة المئوية و max-width بدل العرض الثابت، ويمنع الصورة من الخروج من الشاشة.",
          keywords: ["%", "max-width", "عرض مرن", "img"],
          blocks: [
            H("الخطوة الثانية: عرض يتغيّر مع الشاشة", 2),
            TABLE(["بدل هذا", "اكتب هذا", "لماذا؟"], [
              ["`width: 700px;`", "`width: 90%;` مع `max-width: 700px;`", "الصندوق يأخذ 90% من الشاشة مهما كان عرضها، ولا يزيد عن 700 بكسل على الشاشة الواسعة"],
              ["صورة بعرضها الأصلي", "`img { max-width: 100%; height: auto; }`", "الصورة لا تصير أعرض من الصندوق الذي هي فيه، وارتفاعها يتبع عرضها"],
            ], { caption: "من ثابت إلى مرن" }),
            DEF("النسبة المئوية %", "`width: 90%` معناها: 90 من مئة من عرض العنصر **الأب**. على الحاسوب 90% عرض كبير، وعلى الهاتف 90% عرض صغير: القاعدة نفسها تناسب الشاشتين."),
            WEB("الصفحة نفسها بعرض مرن", page("من نحن", ABOUT_BODY), { ask: "اضغط «هاتف»: الصندوق والصورة يصغران مع الشاشة، ولا شيء يخرج منها.", css: `
              .container {
                width: 90%;
                max-width: 700px;
                margin: 0 auto;
                padding: 16px;
                background-color: aliceblue;
                box-sizing: border-box;
              }

              img {
                max-width: 100%;
                height: auto;
              }
            `, height: 320 }),
            WEBTASK("مهمة: أصلح صفحة لا تناسب الهاتف", {
              ask: "الصفحة مكتوبة بعرض ثابت. أضف السطر viewport في head، واجعل عرض الصندوق 90% مع أكبر عرض 600px، وامنع الصورة من الخروج من الصندوق.",
              html: page("محل النور", ABOUT_BODY, false),
              css: `
                .container {
                  width: 600px;
                  margin: 0 auto;
                  background-color: lightyellow;
                }
              `,
              answer: { html: page("محل النور", ABOUT_BODY), css: `
                .container {
                  width: 90%;
                  max-width: 600px;
                  margin: 0 auto;
                  background-color: lightyellow;
                }

                img {
                  max-width: 100%;
                  height: auto;
                }
              ` },
              goals: [
                G.attr("meta[name=viewport]", "content", "في head السطر meta viewport"),
                G.css(".container", "width", "عرض الصندوق 90%", "90%"),
                G.css(".container", "max-width", "أكبر عرض للصندوق 600px", "600px"),
                G.css("img", "max-width", "الصورة لا تزيد عن عرض صندوقها: max-width: 100%", "100%"),
                G.clean(),
              ],
              hints: [
                "السطر في index.html داخل `<head>: <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">`",
                "في style.css: غيّر width إلى 90% وأضف `max-width: 600px;` ثم قاعدة جديدة: `img { max-width: 100%; height: auto; }`",
              ],
              height: 320,
            }),
          ],
        },
      ],
    },
    {
      title: "قاعدة للشاشات الصغيرة: `@media`",
      pages: [
        {
          title: "من صف إلى عمود",
          objective: "أن يكتب الطالب قاعدة `@media` تغيّر التنسيق حين يضيق عرض الشاشة.",
          keywords: ["@media", "max-width", "استعلام الوسائط"],
          blocks: [
            H("الخطوة الثالثة: تنسيق خاص للشاشة الضيّقة", 2),
            P("ثلاث بطاقات في صف تبدو جميلة على الحاسوب. على الهاتف تنضغط وتصير ضيّقة جدًّا. نريد: **صف على الحاسوب، عمود على الهاتف**. لهذا نحتاج قاعدة تعمل **فقط** حين تكون الشاشة ضيّقة."),
            DEF("`@media`", "نكتب بعدها **شرطًا** على عرض الشاشة، ثم بين القوسين `{ }` قواعد `CSS` عادية. هذه القواعد تعمل فقط حين يتحقّق الشرط."),
            CODE(`
              @media (max-width: 600px) {
                .cards {
                  flex-direction: column;
                }
              }
            `),
            P("نقرأها: «حين يكون عرض الشاشة **600 بكسل أو أقل**: اجعل البطاقات في عمود». لاحظ الأقواس `{ }`: زوج للقاعدة `@media`، وداخله زوج للقاعدة `.cards`."),
            WEB("صف على الحاسوب، عمود على الهاتف", page("البنوك", CARDS_BODY), { ask: "اضغط «هاتف» ثم «حاسوب»: البطاقات تتحوّل بين عمود وصف.", css: `
              .cards {
                display: flex;
                gap: 12px;
              }

              .card {
                flex: 1;
                background-color: lightblue;
                padding: 20px;
                border-radius: 8px;
              }

              @media (max-width: 600px) {
                .cards {
                  flex-direction: column;
                }
              }
            `, height: 300 }),
            NOTE("أين تُكتب؟", "قاعدة `@media` تُكتب في **آخر** ملف `style.css`، بعد القواعد العادية: القاعدة التي تأتي **أخيرًا** هي التي تفوز."),
            TIP("إن كنت تقرأ من الهاتف", "شاشتك ضيّقة أصلًا، فالمعاينة تعرض دائمًا تنسيق الهاتف. جرّب هذا الفصل على الحاسوب لترى الفرق بين «حاسوب» و «هاتف»."),
          ],
        },
        {
          title: "رأس صفحة يناسب الهاتف",
          objective: "أن يجعل الطالب رأس الصفحة وشريط التنقّل عمودًا على الشاشة الضيّقة.",
          keywords: ["header", "nav", "@media"],
          blocks: [
            H("رأس الصفحة على الهاتف", 2),
            P("في رأس الصفحة التالي اسم الموقع في طرف والروابط في الطرف الآخر. اضغط «هاتف»: لا مكان للاثنين في سطر واحد. الحلّ: على الشاشة الضيّقة يصير الرأس **عمودًا** — الاسم فوق، والروابط تحته."),
            WEBTASK("مهمة: رأس صفحة للهاتف", {
              ask: "أضف في آخر style.css قاعدة `@media (max-width: 600px)` تجعل header عمودًا `(flex-direction: column)`. ثم اضغط «هاتف» وتأكّد.",
              html: page("شيكاتي", SITE_BODY),
              css: HEADER_CSS,
              answer: { html: page("شيكاتي", SITE_BODY), css: dedent(HEADER_CSS) + "\n\n" + dedent(`
                @media (max-width: 600px) {
                  header {
                    flex-direction: column;
                  }
                }
              `) },
              goals: [
                G.media("في style.css قاعدة `@media` فيها تنسيق"),
                G.css("header", "flex-direction", "داخلها: header يصير عمودًا `(flex-direction: column)`", "column"),
                G.clean(),
              ],
              hints: ["ابدأ بـ `@media (max-width: 600px) {` ثم اكتب داخلها قاعدة header، وأغلق القوسين.", "`@media (max-width: 600px) { header { flex-direction: column; } }`"],
              height: 260,
            }),
            REM("قاعدة واحدة تكفي في البداية", "لا تكتب عشر قواعد `@media`. ابدأ بواحدة عند `600px`، وضع فيها كل ما يتغيّر على الهاتف: الصفوف تصير أعمدة، والخط يصغر قليلًا إن لزم."),
          ],
        },
        {
          title: "قائمة فحص لصفحات مشروعك",
          objective: "أن يفحص الطالب صفحات مشروعه بخمس نقاط ليتأكّد أنها تناسب الهاتف.",
          keywords: ["قائمة فحص", "مشروع", "Responsive"],
          blocks: [
            H("هل صفحتك تناسب الهاتف؟", 2),
            P("في استمارة المشروع سؤال: «كيف جعلت الصفحة تناسب شاشة الهاتف؟». هذه خمس نقاط تفحص بها كل صفحة، وهي جوابك أيضًا:"),
            OL([
              "في `<head>` كل صفحة السطر `meta viewport`.",
              "لا عرض ثابت كبير بالبكسل: الصناديق بعرض `%` مع `max-width`.",
              "الصور: `max-width: 100%` لكي لا تخرج من الشاشة.",
              "في آخر `style.css` قاعدة `@media (max-width: 600px)` تحوّل الصفوف إلى أعمدة.",
              "جرّبت الصفحة بعرض هاتف: كل النص يُقرأ، ولا حاجة إلى تحريك الصفحة إلى الجانب.",
            ]),
            P("هذه صفحة كاملة فيها النقاط كلها. اقرأ الملفّين، واضغط «هاتف» و «حاسوب»."),
            WEB("صفحة كاملة تناسب الشاشتين", page("شيكاتي", `
              <header>
                <h1>شيكاتي</h1>
                <nav>
                  <a href="index.html">الرئيسية</a>
                  <a href="banks.html">البنوك</a>
                  <a href="contact.html">تواصل معنا</a>
                </nav>
              </header>
              <main class="container">
                <img src="images/cheque.png" alt="شيك">
                <div class="cards">
                  <div class="card">220 شيكًا</div>
                  <div class="card">6 بنوك</div>
                  <div class="card">30 مصلحة</div>
                </div>
              </main>
            `), { css: `
              header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                background-color: navy;
                color: white;
                padding: 10px 20px;
              }

              nav {
                display: flex;
                gap: 16px;
              }

              nav a {
                color: white;
                text-decoration: none;
              }

              .container {
                width: 90%;
                max-width: 700px;
                margin: 0 auto;
              }

              img {
                max-width: 100%;
                height: auto;
              }

              .cards {
                display: flex;
                gap: 12px;
              }

              .card {
                flex: 1;
                background-color: lightblue;
                padding: 16px;
                border-radius: 8px;
                text-align: center;
              }

              /* على الشاشة الضيّقة: كل صف يصير عمودًا */
              @media (max-width: 600px) {
                header {
                  flex-direction: column;
                }

                .cards {
                  flex-direction: column;
                }
              }
            `, height: 420 }),
            SUM("خلاصة الفصل", "صفحة واحدة لكل الشاشات: السطر `viewport`، عرض مرن (`%` و `max-width`)، صور لا تتجاوز صندوقها، وقاعدة `@media` واحدة للشاشة الضيّقة."),
          ],
        },
      ],
    },
    QUESTIONS([
      MC("أين نكتب السطر meta viewport؟", ["في ملف style.css", "*داخل `<head>` في كل صفحة", "داخل `<body>`", "في قاعدة `@media`"], "هو وسم HTML يُكتب في head كل صفحة، وليس خاصية CSS."),
      MC("أي كتابة تجعل الصندوق مرنًا: يصغر على الهاتف ولا يتجاوز 800 بكسل على الحاسوب؟", ["`width: 800px;`", "*`width: 90%; max-width: 800px;`", "`height: 800px;`", "`max-width: 90%; width: 800px;`"], "العرض بالنسبة المئوية يتبع الشاشة، و max-width يضع حدًّا أعلى على الشاشة الواسعة."),
      MATCH("صِل كل كتابة بعملها.", [
        ["`img { max-width: 100%; }`", "الصورة لا تصير أعرض من صندوقها"],
        ["`@media (max-width: 600px)`", "قواعد تعمل فقط على الشاشة الضيّقة"],
        ["width=device-width", "عرض الصفحة يساوي عرض شاشة الجهاز"],
        ["flex-direction: column", "العناصر تحت بعضها في عمود"],
      ], "أربع أدوات: صورة مرنة، قاعدة للشاشة الضيّقة، سطر viewport، وعمود بدل صف."),
      MC("متى تعمل القواعد المكتوبة داخل `@media (max-width: 600px) { … }`؟", ["دائمًا", "حين يكون عرض الشاشة أكثر من 600 بكسل", "*حين يكون عرض الشاشة 600 بكسل أو أقل", "على الحاسوب فقط"], "max-width: 600px شرط: عرض الشاشة لا يزيد عن 600 بكسل."),
      TF("صندوق عرضه width: 900px يناسب شاشة هاتف عرضها 360 بكسل.", false, "الصندوق أعرض من الشاشة، فيحتاج القارئ إلى تحريك الصفحة إلى الجانب. نستعمل عرضًا مرنًا بدل العرض الثابت."),
    ]),
  ],
};
