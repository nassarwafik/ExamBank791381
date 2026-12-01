// Unit 4 — SQL 1.3: الشرط WHERE
import { P, H, DEF, NOTE, TIP, REM, LIST, TABLE, CODE, SQL, SQLTASK, MC, MATCH, CLASSIFY, TF, QUESTIONS } from "./dsl.mjs";

export default {
  n: 4,
  title: "1.3 الشرط WHERE",
  short: "WHERE",
  description: "اختيار السجلّات التي نريدها فقط: المقارنة، ربط الشروط بـ AND و OR و NOT، والشروط الجاهزة BETWEEN و IN و LIKE و IS NULL.",
  lessons: [
    {
      title: "شرط واحد",
      pages: [
        {
          title: "WHERE والمقارنة",
          objective: "أن يكتب الطالب شرطًا بعد WHERE بإحدى علامات المقارنة الستّ.",
          keywords: ["WHERE", "شرط", "مقارنة"],
          blocks: [
            H("WHERE: فقط السجلّات التي…", 2),
            P("حتى الآن عرضنا **كل** السجلّات. بالكلمة `WHERE` نكتب **شرطًا**، وقاعدة البيانات تعرض فقط السجلّات التي يتحقّق فيها الشرط."),
            CODE(`
              SELECT الأعمدة
              FROM الجدول
              WHERE الشرط
            `),
            SQL("الأشخاص فوق الأربعين", "SELECT PersonFirstName, PersonAge\nFROM Persons\nWHERE PersonAge > 40", { ask: "غيّر 40 إلى 30، ثم غيّر `>` إلى `<`.", schema: false }),
            TABLE(["العلامة", "المعنى", "مثال"], [
              ["`=`", "يساوي", "`PersonAge = 34`"],
              ["`<>`", "لا يساوي", "`bankCode <> 10`"],
              ["`>`", "أكبر من", "`chequeAmount > 5000`"],
              ["`<`", "أصغر من", "`PersonAge < 30`"],
              ["`>=`", "أكبر من أو يساوي", "`chequeAmount >= 1000`"],
              ["`<=`", "أصغر من أو يساوي", "`PersonAge <= 26`"],
            ], { caption: "علامات المقارنة الستّ", ltr: [0, 2] }),
            NOTE("ترتيب الكلمات ثابت", "`WHERE` تأتي **بعد** `FROM` و**قبل** `ORDER BY`. الترتيب دائمًا: `SELECT` … `FROM` … `WHERE` … `ORDER BY`."),
            SQLTASK("مهمة: الشيكات الكبيرة", {
              ask: "اعرض رقم الشيك chequeCode والمبلغ chequeAmount للشيكات التي مبلغها 10000 أو أكثر.",
              start: "SELECT chequeCode, chequeAmount\nFROM cheque",
              answer: "SELECT chequeCode, chequeAmount\nFROM cheque\nWHERE chequeAmount >= 10000",
              goal: "فقط الشيكات التي مبلغها 10000 أو أكثر",
              uses: ["where"],
              hints: ["«أو أكثر» تعني: أكبر من أو يساوي.", "`WHERE chequeAmount >= 10000`"],
            }),
          ],
        },
        {
          title: "نص وتاريخ ونعم/لا في الشرط",
          objective: "أن يكتب الطالب شرطًا على حقل نص، وعلى حقل تاريخ، وعلى حقل BIT.",
          keywords: ["نص", "تاريخ", "BIT", "اقتباس"],
          blocks: [
            H("كيف نكتب القيمة في الشرط؟", 2),
            TABLE(["نوع الحقل", "كيف نكتب القيمة", "مثال"], [
              ["عدد", "كما هي، بلا اقتباس", "`PersonAge = 34`"],
              ["نص إنجليزي أو أرقام", "بين علامتَي اقتباس مفردتين", "`chequeCode = '1333072'`"],
              ["نص عربي", "الحرف `N` ثم علامتا اقتباس مفردتان", "`PersonVillage = N'عرابة'`"],
              ["تاريخ", "بين علامتَي اقتباس، بالشكل سنة-شهر-يوم", "`chequeDate = '2025-03-15'`"],
              ["نعم/لا (`BIT`)", "`1` = نعم، `0` = لا", "`repay = 0`"],
            ], { caption: "القيمة بحسب نوع الحقل", ltr: [2] }),
            SQL("أشخاص من عرابة", "SELECT PersonFirstName, PersonLastName\nFROM Persons\nWHERE PersonVillage = N'عرابة'", { schema: false }),
            P("التواريخ تُقارَن مثل الأعداد: التاريخ **الأحدث أكبر**. والحقل `repay` يقول هل صُرف الشيك: `1` صُرف، `0` لم يُصرف بعد."),
            SQL("الشيكات التي لم تُصرف", "SELECT chequeCode, chequeDate, chequeAmount\nFROM cheque\nWHERE repay = 0\nORDER BY chequeDate"),
            NOTE("علامة الاقتباس المزدوجة خطأ", "النص في `SQL` بين علامتَي اقتباس **مفردتين** `'…'`. العلامة المزدوجة `\"…\"` تعني اسم عمود، فتظهر رسالة خطأ. جرّب في المثال التالي ثم أصلحه."),
            SQL("خطأ مقصود: اقتباس مزدوج", "SELECT * FROM Banks WHERE bankCity = \"حيفا\"", { broken: true, schema: false }),
            SQLTASK("مهمة: شيكات شخص واحد", {
              ask: "اعرض كل أعمدة الشيكات التي كتبها الشخص الذي رقم هويته 093396074.",
              start: "SELECT *\nFROM cheque",
              answer: "SELECT *\nFROM cheque\nWHERE PersonID = '093396074'",
              goal: "شيكات هذا الشخص فقط",
              uses: ["where"],
              hints: ["رقم الهوية محفوظ نصًّا: اكتبه بين علامتَي اقتباس مفردتين.", "`WHERE PersonID = '093396074'`"],
            }),
          ],
        },
      ],
    },
    {
      title: "أكثر من شرط",
      pages: [
        {
          title: "AND و OR و NOT",
          objective: "أن يربط الطالب شرطين بـ AND أو OR، ويعكس شرطًا بـ NOT، ويستعمل الأقواس.",
          keywords: ["AND", "OR", "NOT", "أقواس"],
          blocks: [
            H("ربط الشروط", 2),
            LIST([
              ["`AND` (و)", "يجب أن يتحقّق الشرطان **معًا**. النتيجة تصغر."],
              ["`OR` (أو)", "يكفي أن يتحقّق **واحد** منهما. النتيجة تكبر."],
              ["`NOT` (ليس)", "**يعكس** الشرط الذي بعده."],
            ]),
            SQL("شيكات كبيرة لم تُصرف", "SELECT chequeCode, chequeAmount, repay\nFROM cheque\nWHERE chequeAmount >= 5000 AND repay = 0", { ask: "غيّر AND إلى OR وانظر كم يكبر عدد الصفوف." }),
            TIP("مثال من الحياة", "«أريد قميصًا أزرق **و** رخيصًا»: الشرطان معًا (`AND`). «أريد قميصًا أزرق **أو** أخضر»: واحد يكفي (`OR`)."),
            H("الأقواس"),
            P("عندما نخلط `AND` و `OR` في شرط واحد، `AND` تُحسب **أولًا** (مثل الضرب قبل الجمع). لنقول ما نقصده بوضوح نضع **أقواسًا**."),
            SQL("من بنك 10 أو بنك 12، وفوق 10000", "SELECT chequeCode, bankCode, chequeAmount\nFROM cheque\nWHERE (bankCode = 10 OR bankCode = 12) AND chequeAmount > 10000", { ask: "احذف القوسين وانظر: تظهر كل شيكات البنك 10 أيضًا." }),
            SQLTASK("مهمة: شباب عرابة وسخنين", {
              ask: "اعرض الاسم الأول PersonFirstName والبلدة PersonVillage والعمر PersonAge للأشخاص الذين بلدتهم عرابة أو سخنين، وعمرهم أقل من 40.",
              start: "SELECT PersonFirstName, PersonVillage, PersonAge\nFROM Persons",
              answer: "SELECT PersonFirstName, PersonVillage, PersonAge\nFROM Persons\nWHERE (PersonVillage = N'عرابة' OR PersonVillage = N'سخنين') AND PersonAge < 40",
              goal: "من عرابة أو سخنين، وتحت الأربعين",
              uses: ["and", "or"],
              hints: ["شرط البلدة فيه OR: ضعه بين قوسين.", "`(… OR …) AND PersonAge < 40`"],
            }),
          ],
        },
      ],
    },
    {
      title: "شروط جاهزة",
      pages: [
        {
          title: "BETWEEN و IN",
          objective: "أن يكتب الطالب شرط «بين قيمتين» بـ BETWEEN وشرط «واحد من قائمة» بـ IN.",
          keywords: ["BETWEEN", "IN"],
          blocks: [
            H("BETWEEN: بين قيمتين", 2),
            P("`BETWEEN 1000 AND 2000` تعني: من 1000 إلى 2000، **والطرفان داخلان**. هي اختصار لـ `>= 1000 AND <= 2000`. تعمل مع الأعداد ومع التواريخ."),
            SQL("شيكات شهر آذار 2025", "SELECT chequeCode, chequeDate, chequeAmount\nFROM cheque\nWHERE chequeDate BETWEEN '2025-03-01' AND '2025-03-31'\nORDER BY chequeDate"),
            H("IN: واحد من قائمة"),
            P("`IN (10, 12, 46)` تعني: القيمة هي **واحدة من** هذه القائمة. هي اختصار لـ `= 10 OR = 12 OR = 46`."),
            SQL("أشخاص من ثلاث بلدات", "SELECT PersonFirstName, PersonVillage\nFROM Persons\nWHERE PersonVillage IN (N'عرابة', N'طمرة', N'الناصرة')", { schema: false }),
            REM("العكس بـ NOT", "`NOT BETWEEN` = خارج المجال. `NOT IN` = ليست واحدة من القائمة."),
            SQLTASK("مهمة: أعمار بين 30 و 40", {
              ask: "اعرض الاسم الأول PersonFirstName والعمر PersonAge للأشخاص الذين عمرهم بين 30 و 40 (والطرفان داخلان).",
              start: "SELECT PersonFirstName, PersonAge\nFROM Persons",
              answer: "SELECT PersonFirstName, PersonAge\nFROM Persons\nWHERE PersonAge BETWEEN 30 AND 40",
              goal: "الأشخاص الذين عمرهم من 30 إلى 40",
              uses: ["between"],
              hints: ["BETWEEN قيمة AND قيمة."],
            }),
          ],
        },
        {
          title: "LIKE و IS NULL",
          objective: "أن يبحث الطالب عن جزء من نص بـ LIKE، ويجد الحقول الفارغة بـ IS NULL.",
          keywords: ["LIKE", "%", "_", "IS NULL", "NULL"],
          blocks: [
            H("LIKE: بحث عن جزء من النص", 2),
            P("أحيانًا لا نعرف النص كاملًا: «اسم يبدأ بحرف الميم». نستعمل `LIKE` مع علامتين:"),
            TABLE(["العلامة", "المعنى", "مثال", "يطابق"], [
              ["`%`", "أي عدد من الحروف (أو لا شيء)", "`LIKE N'م%'`", "ماهر، مريم"],
              ["`%`", "", "`LIKE N'%ي'`", "رامي، سامي"],
              ["`%`", "", "`LIKE N'%ا%'`", "كل اسم فيه الحرف ا (بلا همزة)"],
              ["`_`", "حرف واحد بالضبط", "`LIKE N'_ا%'`", "ماهر، رامي، باسل، سامي"],
            ], { caption: "علامتا LIKE", ltr: [0, 2] }),
            SQL("أسماء تبدأ بالميم", "SELECT PersonFirstName, PersonLastName\nFROM Persons\nWHERE PersonFirstName LIKE N'م%'", { ask: "جرّب: `N'%ي'` ثم `N'%ا%'` ثم `N'_ا%'`.", schema: false }),
            H("NULL: لا قيمة"),
            DEF("NULL", "`NULL` تعني أن الحقل **فارغ: لا قيمة فيه**. ليست صفرًا وليست نصًّا فارغًا. `سامي` بلا عمر: عمره `NULL`، أي «غير معروف»."),
            NOTE("NULL لا تُقارَن بـ =", "لا نكتب `= NULL`. نكتب `IS NULL` (فارغ) أو `IS NOT NULL` (ليس فارغًا). السبب: «غير معروف» لا يساوي شيئًا، حتى نفسه."),
            SQL("شيكات بلا بنك مسجَّل", "SELECT chequeCode, chequeAmount, bankCode\nFROM cheque\nWHERE bankCode IS NULL"),
            SQLTASK("مهمة: هويات تبدأ بصفر", {
              ask: "اعرض رقم الهوية PersonID والاسم الأول PersonFirstName للأشخاص الذين رقم هويتهم يبدأ بالصفر.",
              start: "SELECT PersonID, PersonFirstName\nFROM Persons",
              answer: "SELECT PersonID, PersonFirstName\nFROM Persons\nWHERE PersonID LIKE '0%'",
              goal: "الأشخاص الذين رقم هويتهم يبدأ بـ 0",
              uses: ["like"],
              hints: ["يبدأ بصفر = صفر ثم أي حروف.", "`LIKE '0%'`"],
            }),
            SQLTASK("مهمة: مَن عمره معروف؟", {
              ask: "اعرض الاسم الأول PersonFirstName والعمر PersonAge للأشخاص الذين عمرهم مسجَّل (ليس فارغًا).",
              start: "SELECT PersonFirstName, PersonAge\nFROM Persons",
              answer: "SELECT PersonFirstName, PersonAge\nFROM Persons\nWHERE PersonAge IS NOT NULL",
              goal: "تسعة أشخاص: كل مَن له عمر",
              uses: ["isNull"],
              hints: ["«ليس فارغًا» = IS NOT NULL."],
            }),
          ],
        },
      ],
    },
    QUESTIONS([
      MC("أي شرط يعرض الشيكات التي لم تُصرف بعد؟", ["WHERE repay = 1", "*WHERE repay = 0", "WHERE repay IS NULL", "`WHERE repay = 'لا'`"], "repay حقل BIT: 0 = لم يُصرف، 1 = صُرف."),
      MC("أي شرط صحيح لإيجاد الأشخاص الذين عمرهم فارغ؟", ["WHERE PersonAge = NULL", "WHERE PersonAge = 0", "*WHERE PersonAge IS NULL", "`WHERE PersonAge = ''`"], "NULL لا تُقارَن بـ = . نكتب IS NULL."),
      MATCH("صِل كل شرط بمعناه.", [
        ["PersonAge BETWEEN 20 AND 30", "العمر من 20 إلى 30"],
        ["`bankCode IN (10, 12)`", "رمز البنك 10 أو 12"],
        ["`PersonFirstName LIKE N'س%'`", "الاسم يبدأ بحرف السين"],
        ["bankCode IS NULL", "رمز البنك فارغ"],
      ], "BETWEEN للمجال، IN للقائمة، LIKE لجزء من النص، IS NULL للفارغ."),
      CLASSIFY("أي كلمة تربط الشرطين؟", ["AND", "OR"], [
        ["المبلغ أكبر من 1000، والشيك لم يُصرف", 0], ["البلدة عرابة أو سخنين", 1], ["العمر فوق 30 وتحت 40", 0], ["البنك 10 أو البنك 12", 1],
      ], "«و» = AND (الشرطان معًا). «أو» = OR (واحد يكفي)."),
      TF("الشرط `LIKE N'%ي'` يطابق كل اسم ينتهي بحرف الياء.", true, "% في البداية تعني أي حروف، ثم الياء في آخر النص."),
    ]),
  ],
};
