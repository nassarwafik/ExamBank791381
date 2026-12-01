// Unit 16 — HTML 3.4: النماذج
import { P, H, DEF, NOTE, TIP, REM, TABLE, CODE, WEB, WEBTASK, G, MC, TF, MATCH, QUESTIONS, dedent } from "./dsl.mjs";

const indent = body => dedent(body).split("\n").map(l => (l ? "  " + l : l)).join("\n");
/** A whole Arabic page around a body (so an example shows only what the lesson is about, in a real page). */
const page = (title, body) => "<!DOCTYPE html>\n<html lang=\"ar\" dir=\"rtl\">\n<head>\n  <meta charset=\"utf-8\">\n  <title>" + title + "</title>\n</head>\n<body>\n" + indent(body) + "\n</body>\n</html>";
/** The same page with two lines of CSS in its head that colour a field's frame: red = refused value, green = accepted. */
const checkedPage = (title, body) => "<!DOCTYPE html>\n<html lang=\"ar\" dir=\"rtl\">\n<head>\n  <meta charset=\"utf-8\">\n  <title>" + title + "</title>\n  <style>\n    input:invalid { border: 2px solid red; }\n    input:valid { border: 2px solid green; }\n  </style>\n</head>\n<body>\n"
  + indent(body) + "\n</body>\n</html>";

export default {
  n: 16,
  title: "3.4 النماذج",
  short: "النماذج",
  description: "النموذج الذي يكتب فيه المستخدم: الحقول وعناوينها، أنواع الحقول، قائمة الاختيار والنص الطويل والزرّ، ثم التحقق من الإدخال بالخصائص required و maxlength و min و max و pattern.",
  lessons: [
    {
      title: "النموذج وحقول الإدخال",
      pages: [
        {
          title: "form و label و input",
          objective: "أن يبني الطالب نموذجًا بسيطًا فيه حقول إدخال، ولكل حقل عنوان label مربوط به.",
          keywords: ["form", "label", "input", "button", "نموذج"],
          blocks: [
            H("النموذج", 2),
            P("حتى الآن الصفحة **تعرض** فقط. بالنموذج الصفحة **تستقبل**: المستخدم يكتب اسمه، يختار بنكًا، يضغط زرًّا. صفحة الدخول، صفحة «تواصل معنا»، صفحة إضافة شيك — كلها نماذج."),
            TABLE(["الوسم", "ما هو؟"], [
              ["`<form>`", "النموذج: يحوي كل الحقول والزرّ"],
              ["`<label>`", "**عنوان الحقل**: يقول للمستخدم ماذا يكتب"],
              ["`<input>`", "**حقل إدخال**. وسم بلا وسم نهاية"],
              ["`<button>`", "**زرّ**"],
            ], { caption: "وسوم النموذج الأساسية" }),
            WEB("نموذج الدخول", page("الدخول", `
              <h1>الدخول</h1>
              <form>
                <p>
                  <label for="user">اسم المستخدم</label>
                  <input type="text" id="user">
                </p>
                <p>
                  <label for="pass">كلمة المرور</label>
                  <input type="password" id="pass">
                </p>
                <button type="submit">دخول</button>
              </form>
            `), { height: 270, ask: "اكتب في الحقلين داخل المعاينة. ثم اضغط على العنوان «اسم المستخدم»: أين ذهب المؤشّر؟" }),
            DEF("ربط العنوان بالحقل", "نعطي الحقل اسمًا في الخاصية `id`، ونكتب الاسم نفسه في الخاصية `for` عند العنوان: `<label for=\"user\">` مع `<input id=\"user\">`. هكذا الضغط على العنوان يضع المؤشّر في الحقل، وقارئ الشاشة يقرأ العنوان لمن لا يرى."),
            NOTE("النموذج هنا لا يُرسَل", "في هذا المحرّر الضغط على الزرّ **لا يرسل شيئًا**. في مشروعك، معطيات النموذج تذهب إلى **خدمة الويب**، وهي تحفظها في قاعدة البيانات (تذكّر «رحلة معلومة» في المقدّمة)."),
            WEB("خطأ: حقل بلا عنوان", page("الدخول", `
              <form>
                <input type="text">
                <button type="submit">دخول</button>
              </form>
            `), { height: 130, broken: true, ask: "ماذا يكتب المستخدم في هذا الحقل؟ لا أحد يعرف. اقرأ الملاحظة تحت المعاينة، وأضف label للحقل." }),
          ],
        },
        {
          title: "أنواع الحقول",
          objective: "أن يختار الطالب نوع الحقل المناسب لكل معلومة: نص، كلمة مرور، بريد، عدد، تاريخ.",
          keywords: ["type", "text", "password", "email", "number", "date"],
          blocks: [
            H("أنواع الحقول: الخاصية type", 2),
            P("الخاصية `type` تحدّد **نوع الحقل**. النوع الصحيح يساعد المستخدم: في الهاتف تظهر له لوحة مفاتيح مناسبة، والمتصفّح لا يقبل قيمة لا تناسب النوع."),
            TABLE(["type", "ماذا يقبل؟", "مثال من الموقع"], [
              ["`text`", "نصًّا قصيرًا", "الاسم، رقم الشيك"],
              ["`password`", "كلمة مرور: الأحرف تظهر نقاطًا", "كلمة المرور"],
              ["`email`", "بريدًا إلكترونيًّا: يجب أن يكون فيه `@`", "بريد الزبون"],
              ["`number`", "عددًا فقط", "المبلغ، العمر"],
              ["`date`", "تاريخًا: يفتح رزنامة", "تاريخ الشيك"],
            ], { caption: "خمسة أنواع من الحقول", ltr: [0] }),
            WEB("نموذج شيك جديد", page("شيك جديد", `
              <h1>شيك جديد</h1>
              <form>
                <p>
                  <label for="code">رقم الشيك</label>
                  <input type="text" id="code">
                </p>
                <p>
                  <label for="amount">المبلغ</label>
                  <input type="number" id="amount">
                </p>
                <p>
                  <label for="day">التاريخ</label>
                  <input type="date" id="day">
                </p>
                <p>
                  <label for="mail">بريد المستلم</label>
                  <input type="email" id="mail">
                </p>
                <button type="submit">حفظ</button>
              </form>
            `), { height: 380, ask: "حاول أن تكتب أحرفًا في حقل المبلغ: هل يقبلها؟ ثم اضغط على حقل التاريخ." }),
            REM("النوع هنا والنوع في قاعدة البيانات", "نوع الحقل في النموذج يشبه نوع الحقل في الجدول: `number` مع `INT` (وللكسور مثل `DECIMAL` نضيف `step=\"0.01\"`)، و `date` مع `DATE`، و `text` مع `NVARCHAR`."),
            MC("أيّ نوع يناسب حقل «المبلغ»؟", ["text", "password", "*number", "date"], "المبلغ عدد، فالنوع number: يقبل الأرقام فقط."),
          ],
        },
      ],
    },
    {
      title: "قائمة الاختيار والنص الطويل",
      pages: [
        {
          title: "select و textarea",
          objective: "أن يضيف الطالب إلى النموذج قائمة اختيار وحقل نص طويل، ويبني نموذج «تواصل معنا».",
          keywords: ["select", "option", "textarea", "value"],
          blocks: [
            H("اختيار من قائمة، ونص طويل", 2),
            TABLE(["الوسم", "ما هو؟"], [
              ["`<select>`", "**قائمة اختيار**: المستخدم يختار قيمة واحدة ولا يكتب"],
              ["`<option>`", "**خيار** واحد داخل القائمة"],
              ["`<textarea>`", "حقل **نص طويل** من عدة أسطر. له وسم نهاية"],
            ], { caption: "ثلاثة وسوم أخرى للنموذج" }),
            WEB("بنك ورسالة", page("رسالة", `
              <form>
                <p>
                  <label for="bank">البنك</label>
                  <select id="bank">
                    <option value="10">بنك لئومي</option>
                    <option value="11">بنك ديسكونت</option>
                    <option value="12">بنك هبوعليم</option>
                  </select>
                </p>
                <p>
                  <label for="msg">الرسالة</label>
                  <textarea id="msg" rows="4"></textarea>
                </p>
                <button type="submit">إرسال</button>
              </form>
            `), { height: 300, ask: "أضف خيارًا رابعًا: بنك مساد، ورمزه 46. ثم غيّر rows إلى 8." }),
            DEF("القيمة value", "في `<option value=\"10\">بنك لئومي</option>` المستخدم يرى **بنك لئومي**، والنموذج يرسل القيمة **10** — رمز البنك، أي المفتاح الأساسي في جدول `Banks`."),
            TIP("متى نستعمل select؟", "عندما تكون القيم **معروفة مسبقًا** (البنوك، البلدات، أنواع العمل) نعطي المستخدم قائمة يختار منها، فلا يخطئ في الكتابة. في مشروعك هذه القيم تأتي من جدول في قاعدة البيانات."),
            WEBTASK("مهمة: نموذج «تواصل معنا»", {
              ask: "ابنِ داخل form: حقلًا للاسم (text)، حقلًا للبريد (email)، قائمة اختيار «الموضوع» فيها ثلاثة خيارات، حقل نص طويل للرسالة، وزرّ إرسال. لكل حقل عنوان label.",
              html: page("تواصل معنا", `
                <h1>تواصل معنا</h1>
                <form>

                </form>
              `),
              answer: { html: page("تواصل معنا", `
                <h1>تواصل معنا</h1>
                <form>
                  <p>
                    <label for="name">الاسم</label>
                    <input type="text" id="name">
                  </p>
                  <p>
                    <label for="mail">البريد الإلكتروني</label>
                    <input type="email" id="mail">
                  </p>
                  <p>
                    <label for="topic">الموضوع</label>
                    <select id="topic">
                      <option value="1">سؤال</option>
                      <option value="2">اقتراح</option>
                      <option value="3">شكوى</option>
                    </select>
                  </p>
                  <p>
                    <label for="msg">الرسالة</label>
                    <textarea id="msg" rows="4"></textarea>
                  </p>
                  <button type="submit">إرسال</button>
                </form>
              `) },
              height: 420,
              goals: [
                G.el("form input[type=text]", "حقل الاسم من النوع text"),
                G.el("form input[type=email]", "حقل البريد من النوع email"),
                G.el("form select option", "قائمة select فيها ثلاثة خيارات على الأقل", { min: 3 }),
                G.el("form textarea", "حقل نص طويل textarea"),
                G.el("form button", "زرّ إرسال"),
                G.el("form label", "أربعة عناوين label على الأقل", { min: 4 }),
                G.clean("كل وسم مفتوح مغلق"),
              ],
              hints: ["كل حقل: `<label for=\"name\">الاسم</label>` ثم `<input type=\"text\" id=\"name\">`.", "القائمة: `<select id=\"topic\">` وفيها ثلاثة `<option>…</option>`، ثم `</select>`. و textarea يُغلق بـ `</textarea>`."],
            }),
          ],
        },
      ],
    },
    {
      title: "التحقق من الإدخال",
      pages: [
        {
          title: "حقل مطلوب وحدود للقيمة",
          objective: "أن يستعمل الطالب الخصائص required و maxlength و min و max و placeholder ليضبط ما يكتبه المستخدم.",
          keywords: ["required", "maxlength", "min", "max", "placeholder", "تحقق"],
          blocks: [
            H("التحقق من صحة الإدخال", 2),
            P("المستخدم قد ينسى حقلًا، أو يكتب عمرًا سالبًا، أو رقم هوية من خمسة أرقام. بخصائص بسيطة نطلب من **المتصفّح** أن يفحص ما يُكتب:"),
            TABLE(["الخاصية", "ماذا تفرض؟", "مثال"], [
              ["`required`", "الحقل **مطلوب**: لا يبقى فارغًا", "`<input type=\"text\" required>`"],
              ["`maxlength`", "أكبر عدد من الأحرف", "`maxlength=\"20\"`"],
              ["`min` و `max`", "أصغر قيمة وأكبر قيمة لعدد أو لتاريخ", "`min=\"18\" max=\"120\"`"],
              ["`placeholder`", "مثال رمادي يظهر في الحقل الفارغ. لا يفحص شيئًا", "`placeholder=\"05XXXXXXXX\"`"],
            ], { caption: "خصائص التحقق" }),
            P("عند الإرسال، المتصفّح يرفض النموذج ويعرض رسالة عند الحقل الخاطئ. لكن **في هذا المحرّر النموذج لا يُرسَل**، فلا تظهر الرسالة. لذلك نستعمل حيلة صغيرة: سطران من `CSS` (لغة الفصل القادم) يلوّنان إطار الحقل — **أحمر** إن كانت القيمة مرفوضة، و**أخضر** إن كانت مقبولة:"),
            CODE(`
              input:invalid { border: 2px solid red; }
              input:valid { border: 2px solid green; }
            `),
            WEB("أحمر أم أخضر؟", checkedPage("زبون جديد", `
              <form>
                <p>
                  <label for="name">الاسم (مطلوب، حتى 20 حرفًا)</label>
                  <input type="text" id="name" required maxlength="20">
                </p>
                <p>
                  <label for="age">العمر (من 18 إلى 120)</label>
                  <input type="number" id="age" required min="18" max="120">
                </p>
                <p>
                  <label for="mail">البريد الإلكتروني</label>
                  <input type="email" id="mail" required placeholder="name@example.com">
                </p>
              </form>
            `), { height: 300, ask: "اكتب في كل حقل وراقب لون الإطار: اكتب العمر 15 ثم 25. واكتب بريدًا بلا @ ثم أضف @." }),
            MC("أيّ خاصية تمنع أن يبقى الحقل فارغًا؟", ["placeholder", "maxlength", "*required", "min"], "required تجعل الحقل مطلوبًا. placeholder مجرّد مثال رمادي ولا يفحص شيئًا."),
          ],
        },
        {
          title: "pattern: شكل القيمة",
          objective: "أن يكتب الطالب خاصية pattern بتعبير نمطي بسيط لرقم هوية ولرقم هاتف، ويشرح لماذا لا يكفي التحقق في المتصفّح.",
          keywords: ["pattern", "Regex", "تعبير نمطي", "تحقق"],
          blocks: [
            H("pattern والتعبير النمطي (Regex)", 2),
            P("الخاصية `maxlength=\"9\"` تمنع أكثر من 9 أحرف، لكنها تقبل `abc`. كيف نفرض **9 أرقام بالضبط**؟ بالخاصية `pattern`: نكتب فيها **شكل** القيمة المقبولة، بلغة صغيرة اسمها **التعبير النمطي** (`Regex`) — وهي نفسها التي تكتبها في جدول التحقق في كتاب مشروعك."),
            TABLE(["التعبير", "معناه"], [
              ["`[0-9]`", "رقم واحد، من 0 إلى 9"],
              ["`{9}`", "ما قبله يتكرّر **9 مرات بالضبط**"],
              ["`05`", "الرقمان 0 ثم 5 كما هما"],
              ["`[0-9]{9}`", "تسعة أرقام بالضبط: رقم هوية"],
              ["`05[0-9]{8}`", "05 ثم ثمانية أرقام: هاتف من عشرة أرقام يبدأ بـ 05"],
            ], { caption: "قطع التعبير النمطي التي نحتاجها", ltr: [0] }),
            WEB("رقم هوية وهاتف", checkedPage("زبون جديد", `
              <form>
                <p>
                  <label for="pid">رقم الهوية (9 أرقام)</label>
                  <input type="text" id="pid" required pattern="[0-9]{9}">
                </p>
                <p>
                  <label for="phone">الهاتف (05XXXXXXXX)</label>
                  <input type="text" id="phone" required pattern="05[0-9]{8}">
                </p>
              </form>
            `), { height: 220, ask: "اكتب 12345 في رقم الهوية: أحمر. أكمل إلى تسعة أرقام: أخضر. ثم جرّب هاتفًا يبدأ بـ 04." }),
            NOTE("التحقق في المتصفّح لا يكفي", "فحص المتصفّح يساعد المستخدم العادي، لكن من يريد يستطيع **تجاوزه**. لذلك نفحص المعطيات مرة ثانية في **خدمة الويب**، وقاعدة البيانات نفسها ترفض المخالف (`NOT NULL` و `CHECK`). ثلاثة أبواب، لا باب واحد."),
            WEBTASK("مهمة: نموذج تسجيل زبون", {
              ask: "أكمل خصائص الحقول (اكتب pattern كما في الجدول أعلاه): رقم الهوية مطلوب وتسعة أرقام بالضبط؛ الهاتف 05 ثم ثمانية أرقام؛ العمر من النوع number، بين 18 و 120.",
              html: checkedPage("تسجيل زبون", `
                <h1>تسجيل زبون</h1>
                <form>
                  <p>
                    <label for="pid">رقم الهوية</label>
                    <input type="text" id="pid">
                  </p>
                  <p>
                    <label for="phone">الهاتف</label>
                    <input type="text" id="phone">
                  </p>
                  <p>
                    <label for="age">العمر</label>
                    <input type="text" id="age">
                  </p>
                  <button type="submit">تسجيل</button>
                </form>
              `),
              answer: { html: checkedPage("تسجيل زبون", `
                <h1>تسجيل زبون</h1>
                <form>
                  <p>
                    <label for="pid">رقم الهوية</label>
                    <input type="text" id="pid" required pattern="[0-9]{9}">
                  </p>
                  <p>
                    <label for="phone">الهاتف</label>
                    <input type="text" id="phone" pattern="05[0-9]{8}">
                  </p>
                  <p>
                    <label for="age">العمر</label>
                    <input type="number" id="age" min="18" max="120">
                  </p>
                  <button type="submit">تسجيل</button>
                </form>
              `) },
              height: 340,
              goals: [
                G.attr("input#pid", "required", "رقم الهوية مطلوب: required"),
                G.attr("input#pid", "pattern", "رقم الهوية: تسعة أرقام بالضبط", "[0-9]{9}"),
                G.attr("input#phone", "pattern", "الهاتف: 05 ثم ثمانية أرقام", "05[0-9]{8}"),
                G.attr("input#age", "type", "العمر من النوع number", "number"),
                G.attr("input#age", "min", "العمر 18 على الأقل", "18"),
                G.attr("input#age", "max", "العمر 120 على الأكثر", "120"),
                G.clean("لا أخطاء في الكود"),
              ],
              hints: ["الخصائص تُكتب داخل وسم `<input>`، بينها مسافات: `required pattern=\"…\"`.", "رقم الهوية: `pattern=\"[0-9]{9}\"`. الهاتف: `pattern=\"05[0-9]{8}\"`. العمر: `type=\"number\" min=\"18\" max=\"120\"`."],
            }),
          ],
        },
      ],
    },
    QUESTIONS([
      MATCH("صِل كل نوع حقل (type) بما يناسبه.", [
        ["text", "اسم الزبون"],
        ["password", "كلمة المرور"],
        ["email", "البريد الإلكتروني"],
        ["number", "مبلغ الشيك"],
        ["date", "تاريخ الشيك"],
      ], "text للنص القصير، password لكلمة المرور، email للبريد، number للأعداد، date للتواريخ."),
      MC("أيّ pattern يقبل تسعة أرقام بالضبط؟", ["`[0-9]`", "`{9}[0-9]`", "*`[0-9]{9}`", "`9[0-9]`"], "`[0-9]` رقم واحد، و `{9}` بعده يكرّره تسع مرات بالضبط."),
      MC("أيّ رقم هاتف يقبله `pattern=\"05[0-9]{8}\"`؟", ["0412345678", "*0521234567", "052123456", "5212345670"], "يجب أن يبدأ بـ 05 وبعدهما ثمانية أرقام: عشرة أرقام في المجموع."),
      TF("التحقق في المتصفّح يكفي، ولا حاجة إلى فحص المعطيات مرة ثانية في خدمة الويب.", false, "فحص المتصفّح يمكن تجاوزه. لذلك نفحص أيضًا في خدمة الويب، وقاعدة البيانات ترفض المخالف بقيودها."),
      MC("ما وظيفة الوسم `<label>`؟", ["يرسل النموذج", "*يقول للمستخدم ماذا يكتب في الحقل", "يفحص القيمة", "يحفظ القيمة في قاعدة البيانات"], "label عنوان الحقل. نربطه بالحقل: for عند العنوان يساوي id عند الحقل."),
    ]),
  ],
};
