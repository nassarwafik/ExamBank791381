// Unit 23 — من الجدول إلى الصفحة: مشروع مصغّر يجمع اللغات الأربع
import { P, H, DEF, NOTE, TIP, REM, SUM, LIST, OL, TABLE, SQL, SQLTASK, XML, XMLTASK, X, WEB, WEBTASK, G, MC, MATCH, ORDER, CLASSIFY, TF, QUESTIONS } from "./dsl.mjs";

const PAGE_HEAD = `
  <!DOCTYPE html>
  <html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>شيكاتي</title>
    <link rel="stylesheet" href="style.css">
  </head>`;

const SITE_CSS = `
  body {
    margin: 0;
    font-family: Arial, sans-serif;
    background-color: whitesmoke;
  }
  header {
    background-color: navy;
    color: white;
    padding: 12px 20px;
  }
  nav {
    display: flex;
    gap: 16px;
  }
  nav a {
    color: white;
    text-decoration: none;
  }
  main {
    max-width: 700px;
    margin: 0 auto;
    padding: 20px;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    background-color: white;
  }
  th, td {
    border: 1px solid silver;
    padding: 8px;
    text-align: right;
  }
  th {
    background-color: lightblue;
  }
  @media (max-width: 600px) {
    nav {
      flex-direction: column;
      gap: 6px;
    }
  }`;

export default {
  n: 23,
  title: "5.1 مشروع مصغّر: من الجدول إلى الصفحة",
  short: "مشروع مصغّر",
  description: "اللغات الأربع تعمل معًا: استعلام SQL يجلب المعطيات، XML ينقلها، HTML يعرضها في صفحة و CSS ينسّقها — ثم قائمة فحص لمشروعك.",
  lessons: [
    {
      title: "المسار كله",
      pages: [
        {
          title: "الخطوة 1: استعلام يجلب المعطيات",
          objective: "أن يكتب الطالب الاستعلام الذي يجلب ما ستعرضه الصفحة.",
          keywords: ["SQL", "JOIN", "مراجعة"],
          blocks: [
            H("ماذا سنبني؟", 2),
            P("صفحة في الموقع تعرض **أكبر الشيكات التي لم تُصرف بعد**: رقم الشيك، اسم مَن كتبه، اسم البنك والمبلغ. المعطيات في قاعدة البيانات، والصفحة في المتصفّح. نمشي الطريق كله، خطوة خطوة."),
            OL([
              "استعلام `SQL` يجلب السجلّات من ثلاثة جداول.",
              "خدمة الويب تعيد السجلّات مكتوبة بـ `XML`.",
              "صفحة `HTML` تعرضها في جدول.",
              "ملف `CSS` ينسّق الصفحة.",
            ], { title: "أربع خطوات" }),
            H("الاستعلام"),
            P("نحتاج `cheque` مع `Persons` (للاسم) ومع `Banks` (لاسم البنك)، والشرط `repay = 0`، والترتيب من الأكبر مبلغًا."),
            SQL("أكبر ثلاثة شيكات لم تُصرف", "SELECT TOP 3 c.chequeCode, p.PersonFirstName, k.bankName, c.chequeAmount\nFROM cheque c\nINNER JOIN Persons p ON c.PersonID = p.PersonID\nINNER JOIN Banks k ON c.bankCode = k.bankCode\nWHERE c.repay = 0\nORDER BY c.chequeAmount DESC, c.chequeCode"),
            SQLTASK("مهمة: الاستعلام لصفحة البنوك", {
              ask: "صفحة أخرى في الموقع تعرض لكل بنك: اسمه bankName، وعدد الشيكات التي كُتبت منه، ومجموع مبالغها. اكتب الاستعلام، ورتّب من الأكبر مجموعًا.",
              start: "SELECT k.bankName\nFROM cheque c\nINNER JOIN Banks k ON c.bankCode = k.bankCode",
              answer: "SELECT k.bankName, COUNT(*) AS HowMany, SUM(c.chequeAmount) AS Total\nFROM cheque c\nINNER JOIN Banks k ON c.bankCode = k.bankCode\nGROUP BY k.bankName\nORDER BY Total DESC",
              ordered: true,
              goal: "سجلّ لكل بنك: الاسم، العدد، المجموع — من الأكبر مجموعًا",
              uses: ["join", "groupBy"],
              hints: ["ثلاثة أعمدة: `k.bankName, COUNT(*) AS HowMany, SUM(c.chequeAmount) AS Total`", "GROUP BY k.bankName ثم ORDER BY Total DESC"],
            }),
          ],
        },
        {
          title: "الخطوة 2: المعطيات بصيغة XML",
          objective: "أن يكتب الطالب سجلّات نتيجة الاستعلام بصيغة XML.",
          keywords: ["XML", "سجلّات", "مراجعة"],
          blocks: [
            H("النتيجة تسافر في XML", 2),
            P("خدمة الويب لا ترسل «جدولًا». ترسل **نصًّا**. في خدمات `SOAP` النص مكتوب بـ `XML`: عنصر لكل سجلّ، وداخله عنصر لكل حقل. هذه نتيجة استعلام الخطوة 1 (سجلّان منها). اضغط **«جدول»** فوق الشجرة لتراها جدولًا من جديد."),
            XML("شيكات لم تُصرف، بصيغة XML", `
              <?xml version="1.0" encoding="utf-8"?>
              <Cheques>
                <Cheque>
                  <chequeCode>1337160</chequeCode>
                  <PersonFirstName>لينا</PersonFirstName>
                  <bankName>بنك ديسكونت</bankName>
                  <chequeAmount>15000.00</chequeAmount>
                </Cheque>
                <Cheque>
                  <chequeCode>1337138</chequeCode>
                  <PersonFirstName>لينا</PersonFirstName>
                  <bankName>بنك ديسكونت</bankName>
                  <chequeAmount>10000.00</chequeAmount>
                </Cheque>
              </Cheques>
            `),
            REM("الأسماء نفسها", "أسماء العناصر هي **أسماء أعمدة الاستعلام**. هكذا تعرف الصفحة أي قيمة تضع في أي عمود."),
            XMLTASK("مهمة: أضف السجلّ الثالث", {
              ask: "أضف إلى الوثيقة سجلًّا ثالثًا: الشيك 1357861، كتبه سامي، من بنك ديسكونت، بمبلغ 10000.00.",
              start: `
                <?xml version="1.0" encoding="utf-8"?>
                <Cheques>
                  <Cheque>
                    <chequeCode>1337160</chequeCode>
                    <PersonFirstName>لينا</PersonFirstName>
                    <bankName>بنك ديسكونت</bankName>
                    <chequeAmount>15000.00</chequeAmount>
                  </Cheque>
                  <Cheque>
                    <chequeCode>1337138</chequeCode>
                    <PersonFirstName>لينا</PersonFirstName>
                    <bankName>بنك ديسكونت</bankName>
                    <chequeAmount>10000.00</chequeAmount>
                  </Cheque>
                </Cheques>
              `,
              answer: `
                <?xml version="1.0" encoding="utf-8"?>
                <Cheques>
                  <Cheque>
                    <chequeCode>1337160</chequeCode>
                    <PersonFirstName>لينا</PersonFirstName>
                    <bankName>بنك ديسكونت</bankName>
                    <chequeAmount>15000.00</chequeAmount>
                  </Cheque>
                  <Cheque>
                    <chequeCode>1337138</chequeCode>
                    <PersonFirstName>لينا</PersonFirstName>
                    <bankName>بنك ديسكونت</bankName>
                    <chequeAmount>10000.00</chequeAmount>
                  </Cheque>
                  <Cheque>
                    <chequeCode>1357861</chequeCode>
                    <PersonFirstName>سامي</PersonFirstName>
                    <bankName>بنك ديسكونت</bankName>
                    <chequeAmount>10000.00</chequeAmount>
                  </Cheque>
                </Cheques>
              `,
              goals: [
                X.well(),
                X.count("Cheques/Cheque", "ثلاثة سجلّات Cheque", { min: 3, max: 3 }),
                X.text("Cheques/Cheque/chequeCode", "رقم الشيك الجديد 1357861", "1357861"),
                X.text("Cheques/Cheque/PersonFirstName", "كتبه سامي", "سامي"),
                X.records("الوثيقة تُقرأ جدولًا بالأعمدة الأربعة", { min: 3, columns: ["chequeCode", "PersonFirstName", "bankName", "chequeAmount"] }),
              ],
              hints: ["انسخ عنصر Cheque كاملًا والصقه قبل `</Cheques>`، ثم غيّر القيم.", "كل وسم تفتحه أغلقه، وبالأحرف نفسها."],
            }),
          ],
        },
        {
          title: "الخطوتان 3 و 4: الصفحة وتنسيقها",
          objective: "أن يعرض الطالب السجلّات في جدول HTML وينسّق الصفحة بملف CSS.",
          keywords: ["HTML", "CSS", "جدول", "مراجعة"],
          blocks: [
            H("من XML إلى جدول في الصفحة", 2),
            P("في المشروع، كود الصفحة يقرأ الـ `XML` ويبني الجدول. هنا نكتب الجدول بأيدينا لنرى الشكل النهائي: كل `Cheque` يصير صفًّا `tr`، وكل حقل يصير خلية `td`. الملف `style.css` ينسّق رأس الصفحة وشريط التنقّل والجدول. اضغط **«هاتف»** فوق المعاينة."),
            WEB("صفحة الشيكات التي لم تُصرف", PAGE_HEAD + `
              <body>
                <header>
                  <h1>شيكاتي</h1>
                  <nav>
                    <a href="index.html">الرئيسية</a>
                    <a href="about.html">من نحن</a>
                    <a href="contact.html">تواصل معنا</a>
                  </nav>
                </header>
                <main>
                  <h2>أكبر الشيكات التي لم تُصرف</h2>
                  <table>
                    <tr>
                      <th>رقم الشيك</th>
                      <th>الاسم</th>
                      <th>البنك</th>
                      <th>المبلغ</th>
                    </tr>
                    <tr>
                      <td>1337160</td>
                      <td>لينا</td>
                      <td>بنك ديسكونت</td>
                      <td>15000.00</td>
                    </tr>
                    <tr>
                      <td>1337138</td>
                      <td>لينا</td>
                      <td>بنك ديسكونت</td>
                      <td>10000.00</td>
                    </tr>
                  </table>
                </main>
              </body>
              </html>
            `, { css: SITE_CSS, height: 360 }),
            WEBTASK("مهمة: أكمل الصفحة", {
              ask: "أكمل الصفحة: (1) أضف إلى الجدول صفًّا ثالثًا للشيك 1357861 (سامي، بنك ديسكونت، 10000.00)، و(2) في style.css اجعل لون خلفية رأس الصفحة header هو teal، و(3) أضف في style.css قاعدة لـ h2 تجعل لونه navy.",
              html: PAGE_HEAD + `
                <body>
                  <header>
                    <h1>شيكاتي</h1>
                  </header>
                  <main>
                    <h2>أكبر الشيكات التي لم تُصرف</h2>
                    <table>
                      <tr>
                        <th>رقم الشيك</th>
                        <th>الاسم</th>
                        <th>البنك</th>
                        <th>المبلغ</th>
                      </tr>
                      <tr>
                        <td>1337160</td>
                        <td>لينا</td>
                        <td>بنك ديسكونت</td>
                        <td>15000.00</td>
                      </tr>
                      <tr>
                        <td>1337138</td>
                        <td>لينا</td>
                        <td>بنك ديسكونت</td>
                        <td>10000.00</td>
                      </tr>
                    </table>
                  </main>
                </body>
                </html>
              `,
              css: SITE_CSS,
              answer: {
                html: PAGE_HEAD + `
                  <body>
                    <header>
                      <h1>شيكاتي</h1>
                    </header>
                    <main>
                      <h2>أكبر الشيكات التي لم تُصرف</h2>
                      <table>
                        <tr>
                          <th>رقم الشيك</th>
                          <th>الاسم</th>
                          <th>البنك</th>
                          <th>المبلغ</th>
                        </tr>
                        <tr>
                          <td>1337160</td>
                          <td>لينا</td>
                          <td>بنك ديسكونت</td>
                          <td>15000.00</td>
                        </tr>
                        <tr>
                          <td>1337138</td>
                          <td>لينا</td>
                          <td>بنك ديسكونت</td>
                          <td>10000.00</td>
                        </tr>
                        <tr>
                          <td>1357861</td>
                          <td>سامي</td>
                          <td>بنك ديسكونت</td>
                          <td>10000.00</td>
                        </tr>
                      </table>
                    </main>
                  </body>
                  </html>
                `,
                css: SITE_CSS.replace("background-color: navy;", "background-color: teal;") + `
                  h2 {
                    color: navy;
                  }`,
              },
              goals: [
                G.el("table tr", "في الجدول أربعة صفوف: العناوين وثلاثة شيكات", { min: 4, max: 4 }),
                G.el("td", "خلية فيها رقم الشيك 1357861", { text: "1357861" }),
                G.css("header", "background-color", "خلفية رأس الصفحة header لونها teal", "teal"),
                G.css("h2", "color", "العنوان h2 لونه navy", "navy"),
                G.clean(),
              ],
              hints: ["انسخ صفًّا كاملًا من `<tr>` إلى `</tr>` والصقه قبل `</table>`.", "في style.css: غيّر navy إلى teal داخل قاعدة header.", "قاعدة جديدة في آخر الملف: `h2 { color: navy; }`"],
              height: 360,
            }),
          ],
        },
      ],
    },
    {
      title: "قائمة فحص لمشروعك",
      pages: [
        {
          title: "قبل أن تسلّم المشروع",
          objective: "أن يراجع الطالب مشروعه بقائمة فحص تربط ما تعلّمه بمراحل المشروع.",
          keywords: ["مشروع 883589", "قائمة فحص", "مراجعة"],
          blocks: [
            H("ما تعلّمته، في مشروعك", 2),
            P("كل ما كتبته في المحرّرات ستكتبه في مشروعك: في `SQL Server` وفي `Visual Studio`. راجع مشروعك بهذه القائمة."),
            TABLE(["في مشروعك", "افحص", "تعلّمته في"], [
              ["الجداول الخمسة", "لكل جدول مفتاح أساسي؛ الأسماء نفسها في الكتاب وفي قاعدة البيانات وفي الاستعلامات", "1.1 و 1.7"],
              ["أنواع الحقول", "الهوية والهاتف نص؛ المبلغ DECIMAL؛ التاريخ DATE", "1.1 و 1.7"],
              ["القيود", "كل قاعدة في جدول التحقق في الكتاب موجودة فعلًا في CREATE TABLE", "1.7"],
              ["العلاقات", "المفتاح الأجنبي في جدول «الكثير»؛ الأب يُدخَل قبل الابن", "1.1 و 1.6 و 1.7"],
              ["الاستعلامات", "UPDATE و DELETE مع WHERE؛ JOIN بشرط ربط صحيح؛ استعلام حسابي له سؤال واضح", "1.3 – 1.6"],
              ["البارامتر", "كل قيمة من المستخدم تدخل الاستعلام في بارامتر، لا باللصق", "1.8"],
              ["XML", "السجلّ بصيغة XML سليم: جذر واحد، كل وسم مغلق، الأسماء متطابقة", "الفصل 2"],
              ["الصفحات", "لكل صفحة title؛ لكل صورة alt؛ لكل حقل إدخال label", "الفصل 3"],
              ["التنسيق", "ملف CSS واحد لكل الصفحات؛ الصفحة تناسب الهاتف (viewport و `@media`)", "الفصل 4"],
            ], { caption: "قائمة الفحص" }),
            TIP("جرّب قبل أن تنسخ", "قبل أن تنسخ كود `SQL` أو `XML` إلى كتاب المشروع، **نفّذه**. كود فيه قوس ناقص أو فاصلة زائدة يظهر خطؤه فورًا عند التنفيذ، ولا يظهر في الكتاب."),
            SUM("الخلاصة", "`SQL` يحفظ المعطيات ويسأل عنها، `XML` ينقلها، `HTML` يبني الصفحة التي تعرضها، و `CSS` ينسّقها. أربع لغات، موقع واحد."),
            ORDER("رتّب الطريق الذي تسلكه المعطيات حتى تظهر للمستخدم.", ["استعلام SQL يجلب السجلّات من الجداول", "خدمة الويب تعيد السجلّات بصيغة XML", "صفحة HTML تعرضها في جدول", "ملف CSS ينسّق الصفحة"], "من قاعدة البيانات، عبر خدمة الويب، إلى الصفحة، ثم التنسيق."),
          ],
        },
      ],
    },
    QUESTIONS([
      CLASSIFY("إلى أي لغة ينتمي كل سطر؟", ["SQL", "XML", "HTML", "CSS"], [
        ["SELECT bankName FROM Banks", 0], ["`<bankName>بنك لئومي</bankName>`", 1], ["`<td>بنك لئومي</td>`", 2], ["`td { padding: 8px; }`", 3],
        ["WHERE repay = 0", 0], ["`color: navy;`", 3],
      ], "SELECT و WHERE من SQL. وسم باسم نختاره نحن (bankName) من XML. الوسم td من HTML. محدّد وأقواس `{ }` وخاصية: قيمة من CSS."),
      MC("في صفحة تعرض نتيجة استعلام في جدول HTML، ماذا يصير كل سجلّ؟", ["عمودًا th", "*صفًّا tr", "جدولًا table", "عنوانًا h1"], "كل سجلّ صف tr، وكل حقل فيه خلية td."),
      MATCH("صِل كل مشكلة بحلّها.", [
        ["شيكات تشير إلى بنك غير موجود", "مفتاح أجنبي FOREIGN KEY"],
        ["مستخدم يكتب كود SQL في حقل البحث", "بارامتر في الاستعلام"],
        ["مبلغ سالب في جدول الدفعات", "قيد `CHECK (amount > 0)`"],
        ["الصفحة لا تظهر جيّدًا على الهاتف", "viewport و `@media`"],
      ], "المفتاح الأجنبي يحمي الترابط، البارامتر يمنع الحقن، CHECK يفرض الشرط، و `@media` يكيّف الصفحة."),
      TF("أسماء عناصر XML في جواب خدمة الويب هي عادةً أسماء أعمدة الاستعلام.", true, "عنصر لكل حقل، باسم العمود: هكذا تعرف الصفحة أين تضع كل قيمة."),
      MC("ملف style.css فيه قواعد، لكن الصفحة تظهر بلا تنسيق. ما السبب الأرجح؟", ["المتصفّح لا يعرف CSS", "*الصفحة لا تربط الملف بوسم link داخل head", "الملف يحتاج JavaScript", "قاعدة البيانات مغلقة"], "بلا `<link rel=\"stylesheet\" href=\"style.css\">` الملف لا يصل إلى الصفحة."),
    ]),
  ],
};
