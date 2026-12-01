// Unit 21 — CSS 4.4: ترتيب العناصر بـ Flexbox
import { P, H, DEF, NOTE, TIP, REM, LIST, TABLE, CODE, WEB, WEBTASK, G, MC, TF, MATCH, QUESTIONS, dedent } from "./dsl.mjs";

/** A whole page that links style.css; the body is what changes between examples. */
const page = (title, body) => [
  "<!DOCTYPE html>", '<html lang="ar" dir="rtl">', "<head>", '  <meta charset="utf-8">', "  <title>" + title + "</title>", '  <link rel="stylesheet" href="style.css">', "</head>", "<body>",
  ...dedent(body).split("\n").map(l => (l ? "  " + l : l)), "</body>", "</html>",
].join("\n");

const CARDS = page("البنوك", `
  <h1>البنوك</h1>
  <div class="cards">
    <div class="card">بنك لئومي</div>
    <div class="card">بنك هبوعليم</div>
    <div class="card">بنك مساد</div>
  </div>
`);

/** Several pieces of a style sheet, each written with its own indentation, as one text. */
const sheet = (...parts) => parts.map(dedent).join("\n\n");

const CARD_STYLE = `
  .card {
    background-color: lightblue;
    padding: 20px;
    border-radius: 8px;
  }
`;

const SITE = page("شيكاتي", `
  <header>
    <img src="images/logo.png" alt="شعار الموقع">
    <nav>
      <a href="index.html">الرئيسية</a>
      <a href="about.html">من نحن</a>
      <a href="contact.html">تواصل معنا</a>
    </nav>
  </header>
  <main>
    <h1>أهلًا بكم في شيكاتي</h1>
    <p>تابع شيكاتك بسهولة.</p>
  </main>
`);

const SHOPS = page("المصالح", `
  <h1>مصالح نتعامل معها</h1>
  <div class="cards">
    <div class="card">
      <h2>كهرباء</h2>
      <p>4 مصالح</p>
    </div>
    <div class="card">
      <h2>مطاعم</h2>
      <p>4 مصالح</p>
    </div>
    <div class="card">
      <h2>مواد بناء</h2>
      <p>5 مصالح</p>
    </div>
  </div>
`);

export default {
  n: 21,
  title: "4.4 ترتيب العناصر بـ Flexbox",
  short: "Flexbox",
  description: "ترتيب العناصر بجانب بعضها بـ display: flex. نتعلّم: الاتجاه، توزيع العناصر على السطر، المحاذاة، المسافة بينها — ثم بناء شريط تنقّل وصفّ بطاقات كما في موقع المشروع.",
  lessons: [
    {
      title: "display: flex",
      pages: [
        {
          title: "الأب يرتّب أبناءه",
          objective: "أن يضع الطالب عناصر بجانب بعضها بكتابة display: flex في العنصر الأب.",
          keywords: ["flex", "display", "Flexbox", "gap"],
          blocks: [
            H("من عمود إلى صف", 2),
            P("عناصر `div` عناصر `block`: كل واحد يأخذ سطرًا، فتظهر **تحت بعضها**. في موقع حقيقي نريد كثيرًا عناصر **بجانب بعضها**: بطاقات في صف، أو شعار وقائمة في رأس الصفحة. أسهل طريقة لذلك اسمها `Flexbox`."),
            DEF("display: flex", "نكتبها في العنصر **الأب**، فيصير أبناؤه المباشرون **بجانب بعضهم في صف**. الأب يسمّى «حاوية flex»، والأبناء «عناصر flex»."),
            P("في المثال: الأب هو `div` بالفئة `cards`، وأبناؤه ثلاث بطاقات. **احذف** السطر `display: flex;` وانظر: ترجع البطاقات تحت بعضها. ثم أعده."),
            WEB("ثلاث بطاقات في صف", CARDS, { css: sheet(`
              .cards {
                display: flex;
                gap: 12px;
              }
            `, CARD_STYLE), height: 220 }),
            LIST([
              ["`display: flex;`", "تُكتب في الأب `.cards`، **لا** في البطاقات."],
              ["`gap: 12px;`", "المسافة **بين** العناصر. تُكتب في الأب أيضًا."],
            ]),
            NOTE("أشهر خطأ", "كتابة `display: flex` في الابن بدل الأب. تذكّر: **الأب** هو الذي يرتّب أبناءه."),
            MC("نريد ثلاث بطاقات `.card` بجانب بعضها داخل `.cards`. أين نكتب display: flex؟", ["في `.card`", "*في `.cards`", "في body", "في كل بطاقة وفي الأب"], "تُكتب في الأب `.cards`، فيصفّ أبناءه في صف."),
          ],
        },
        {
          title: "الاتجاه: صف أم عمود؟",
          objective: "أن يغيّر الطالب اتجاه ترتيب العناصر بالخاصية flex-direction.",
          keywords: ["flex-direction", "row", "column"],
          blocks: [
            H("flex-direction", 2),
            LIST([
              ["`flex-direction: row;`", "العناصر في **صف** (هذا هو العادي إن لم نكتب شيئًا)."],
              ["`flex-direction: column;`", "العناصر في **عمود**، تحت بعضها."],
            ]),
            WEB("صف أو عمود", CARDS, { ask: "غيّر column إلى row وانظر الفرق.", css: sheet(`
              .cards {
                display: flex;
                flex-direction: column;
                gap: 12px;
              }
            `, CARD_STYLE), height: 280 }),
            TIP("صفحة عربية", "في صفحة اتجاهها `dir=\"rtl\"` الصف يبدأ من **اليمين**: البطاقة الأولى في اليمين. لا نحتاج أن نغيّر شيئًا في `CSS`."),
            P("لماذا نحتاج `column` والعناصر تظهر تحت بعضها أصلًا؟ لأن `gap` وباقي خصائص الترتيب تعمل معها. وسنستعملها في الفصل 4.5 لنجعل الصف **عمودًا على الهاتف**."),
          ],
        },
      ],
    },
    {
      title: "توزيع العناصر ومحاذاتها",
      pages: [
        {
          title: "justify-content: التوزيع على السطر",
          objective: "أن يوزّع الطالب العناصر على السطر بقيم justify-content.",
          keywords: ["justify-content", "space-between", "center"],
          blocks: [
            H("أين نضع العناصر على السطر؟", 2),
            P("إن كان في الصف **فراغ زائد**، فالخاصية `justify-content` (في الأب) تحدّد أين يذهب."),
            TABLE(["القيمة", "ماذا تفعل؟"], [
              ["`flex-start`", "العناصر في **بداية** السطر (في صفحة عربية: اليمين). هذا هو العادي"],
              ["`center`", "العناصر في **الوسط**"],
              ["`flex-end`", "العناصر في **نهاية** السطر"],
              ["`space-between`", "الأول في البداية والأخير في النهاية، والفراغ **بينها** بالتساوي"],
              ["`space-around`", "فراغ متساوٍ **حول** كل عنصر"],
            ], { caption: "قيم justify-content", ltr: [0] }),
            WEB("توزيع البطاقات", CARDS, { ask: "جرّب القيم الخمس واحدة واحدة: flex-start، center، flex-end، space-between، space-around.", css: sheet(`
              .cards {
                display: flex;
                justify-content: space-between;
              }
            `, CARD_STYLE), height: 220 }),
            REM("أكثر قيمة نستعملها", "`space-between` في رأس الصفحة: الشعار في طرف، والقائمة في الطرف الآخر."),
          ],
        },
        {
          title: "align-items و flex-wrap و flex: 1",
          objective: "أن يحاذي الطالب العناصر عموديًّا، ويسمح لها بالنزول إلى سطر جديد، ويجعلها تملأ الصف بالتساوي.",
          keywords: ["align-items", "flex-wrap", "flex: 1"],
          blocks: [
            H("ثلاث خصائص أخرى", 2),
            TABLE(["الخاصية", "أين تُكتب؟", "ماذا تفعل؟"], [
              ["`align-items: center;`", "في الأب", "تحاذي العناصر في **وسط** الصف عموديًّا، حين تختلف ارتفاعاتها"],
              ["`flex-wrap: wrap;`", "في الأب", "إن لم يكفِ السطر، تنزل العناصر الزائدة إلى **سطر جديد** بدل أن تنضغط"],
              ["`flex: 1;`", "في **الأبناء**", "كل ابن يأخذ **حصّة متساوية** من عرض الصف، فتملأ العناصر الصف كله"],
            ], { caption: "محاذاة، التفاف، وحصص متساوية", ltr: [0] }),
            P("في المثال الأول ارتفاع الشعار أكبر من ارتفاع النص. `align-items: center` تضعهما على خط واحد في الوسط. احذفها وانظر."),
            WEB("محاذاة عمودية", page("شيكاتي", `
              <div class="brand">
                <img src="images/logo.png" alt="شعار الموقع">
                <h1>شيكاتي</h1>
              </div>
            `), { css: `
              .brand {
                display: flex;
                align-items: center;
                gap: 16px;
              }

              .brand img {
                height: 80px;
              }
            `, height: 180 }),
            P("في المثال الثاني كل بطاقة تأخذ حصّة متساوية بسبب `flex: 1`. احذفها وانظر: ترجع كل بطاقة بقدر نصّها فقط."),
            WEB("بطاقات تملأ الصف", CARDS, { css: `
              .cards {
                display: flex;
                flex-wrap: wrap;
                gap: 12px;
              }

              .card {
                flex: 1;
                background-color: lightblue;
                padding: 20px;
                border-radius: 8px;
              }
            `, height: 220 }),
            NOTE("أب أم ابن؟", "`display` و `flex-direction` و `justify-content` و `align-items` و `gap` و `flex-wrap` تُكتب في **الأب**. الخاصية `flex: 1` وحدها تُكتب في **الأبناء**."),
          ],
        },
      ],
    },
    {
      title: "نبني: شريط تنقّل وصفّ بطاقات",
      pages: [
        {
          title: "رأس الصفحة وشريط التنقّل",
          objective: "أن يبني الطالب رأس صفحة فيه شعار في طرف وقائمة روابط في الطرف الآخر.",
          keywords: ["header", "nav", "شريط تنقّل"],
          blocks: [
            H("شعار في طرف، وقائمة في الطرف الآخر", 2),
            P("هذا رأس صفحة كما في أغلب المواقع. فيه `flex` **مرتين**: مرة في `header` ليضع الشعار والقائمة في صف، ومرة في `nav` ليضع الروابط في صف."),
            WEB("رأس صفحة كامل", SITE, { css: `
              header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                background-color: navy;
                padding: 10px 20px;
              }

              header img {
                height: 40px;
              }

              nav {
                display: flex;
                gap: 16px;
              }

              nav a {
                color: white;
                text-decoration: none;
              }
            `, height: 260 }),
            CODE(`
              header   →  display: flex   →  [ logo ]            [ nav ]
              nav      →  display: flex   →  [ link ] [ link ] [ link ]
            `),
            WEBTASK("مهمة: ابنِ رأس الصفحة", {
              ask: "رتّب رأس الصفحة: اجعل header حاوية flex، الشعار في طرف والقائمة في الطرف الآخر (space-between)، وكلاهما في الوسط عموديًّا. ثم اجعل روابط nav في صف مع مسافة gap بينها.",
              html: SITE,
              css: `
                header {
                  background-color: darkgreen;
                  padding: 10px 20px;
                }

                header img {
                  height: 40px;
                }

                nav a {
                  color: white;
                  text-decoration: none;
                }
              `,
              answer: { html: SITE, css: `
                header {
                  background-color: darkgreen;
                  padding: 10px 20px;
                  display: flex;
                  justify-content: space-between;
                  align-items: center;
                }

                header img {
                  height: 40px;
                }

                nav {
                  display: flex;
                  gap: 16px;
                }

                nav a {
                  color: white;
                  text-decoration: none;
                }
              ` },
              goals: [
                G.css("header", "display", "header حاوية flex", "flex"),
                G.css("header", "justify-content", "الشعار في طرف والقائمة في الآخر: space-between", "space-between"),
                G.css("header", "align-items", "الشعار والقائمة في الوسط عموديًّا: align-items: center", "center"),
                G.css("nav", "display", "nav حاوية flex", "flex"),
                G.css("nav", "gap", "بين الروابط مسافة (gap)"),
                G.clean(),
              ],
              hints: ["ثلاث خصائص تُضاف إلى قاعدة header، وقاعدة جديدة لـ nav.", "`nav { display: flex; gap: 16px; }`"],
              height: 260,
            }),
          ],
        },
        {
          title: "صفّ بطاقات",
          objective: "أن يبني الطالب صفًّا من بطاقات متساوية العرض بـ display: flex و flex: 1.",
          keywords: ["بطاقات", "cards", "flex: 1"],
          blocks: [
            H("بطاقات متساوية في صف", 2),
            P("في الصفحة الرئيسية لموقع نعرض كثيرًا **بطاقات**: لكل نوع عمل بطاقة، أو لكل بنك بطاقة. البطاقات الآن تحت بعضها. رتّبها في صف."),
            WEBTASK("مهمة: صفّ بطاقات", {
              ask: "اجعل البطاقات الثلاث في صف واحد، بينها مسافة 16px، وكل بطاقة تأخذ حصّة متساوية من العرض `(flex: 1)`.",
              html: SHOPS,
              css: `
                .card {
                  background-color: whitesmoke;
                  border: 1px solid gray;
                  border-radius: 8px;
                  padding: 12px;
                  text-align: center;
                }
              `,
              answer: { html: SHOPS, css: `
                .cards {
                  display: flex;
                  gap: 16px;
                }

                .card {
                  flex: 1;
                  background-color: whitesmoke;
                  border: 1px solid gray;
                  border-radius: 8px;
                  padding: 12px;
                  text-align: center;
                }
              ` },
              goals: [
                G.css(".cards", "display", "الأب `.cards` حاوية flex", "flex"),
                G.css(".cards", "gap", "المسافة بين البطاقات 16px", "16px"),
                G.css(".card", "flex", "كل بطاقة تأخذ حصّة متساوية: flex: 1", "1"),
                G.clean(),
              ],
              hints: ["قاعدة جديدة للأب: `.cards { display: flex; gap: 16px; }`", "أضف `flex: 1;` داخل قاعدة `.card` الموجودة."],
              height: 280,
            }),
            REM("خلاصة Flexbox", "اكتب `display: flex` في **الأب**. ثم اسأل: أين الفراغ على السطر؟ (`justify-content`) — كيف المحاذاة عموديًّا؟ (`align-items`) — كم المسافة بين العناصر؟ (`gap`)."),
          ],
        },
      ],
    },
    QUESTIONS([
      MC("في أي عنصر نكتب display: flex لنضع ثلاثة عناصر بجانب بعضها؟", ["في كل واحد من الثلاثة", "*في العنصر الأب الذي يحويها", "في body دائمًا", "في أول عنصر فقط"], "الأب هو حاوية flex، وهو الذي يرتّب أبناءه."),
      MATCH("صِل كل خاصية بعملها.", [
        ["justify-content", "توزيع العناصر على السطر"],
        ["align-items", "محاذاة العناصر عموديًّا في الصف"],
        ["gap", "المسافة بين العناصر"],
        ["flex-direction", "الاتجاه: صف أو عمود"],
      ], "justify-content للتوزيع، align-items للمحاذاة العمودية، gap للمسافة، و flex-direction للاتجاه."),
      MC("أي قيمة تضع الشعار في طرف والقائمة في الطرف الآخر؟", ["justify-content: center", "*justify-content: space-between", "justify-content: flex-start", "align-items: center"], "space-between: الأول في البداية، الأخير في النهاية، والفراغ بينهما."),
      MC("ماذا تفعل flex: 1 حين نكتبها في كل الأبناء؟", ["تخفي الأبناء", "تجعلهم في عمود", "*كل ابن يأخذ حصّة متساوية من عرض الصف", "تزيل المسافة بينهم"], "flex: 1 في الأبناء تقسم عرض الصف بينهم بالتساوي."),
      TF("flex-direction: column تضع العناصر بجانب بعضها في صف.", false, "column معناها عمود: العناصر تحت بعضها. الصف هو row."),
    ]),
  ],
};
