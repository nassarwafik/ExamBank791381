// Unit 7 — SQL 1.6: تغيير المعطيات
import { P, H, DEF, NOTE, TIP, REM, LIST, TABLE, CODE, SQL, SQLTASK, MC, MATCH, ORDER, TF, QUESTIONS } from "./dsl.mjs";

export default {
  n: 7,
  title: "1.6 تغيير المعطيات",
  short: "INSERT / UPDATE / DELETE",
  description: "الأوامر الثلاثة التي تغيّر المعطيات: INSERT لإضافة سجلّ، UPDATE لتعديله، DELETE لحذفه — ولماذا UPDATE و DELETE بلا WHERE خطر.",
  lessons: [
    {
      title: "INSERT: إضافة سجلّ",
      pages: [
        {
          title: "INSERT INTO … VALUES",
          objective: "أن يضيف الطالب سجلًّا جديدًا إلى جدول، وسجلّات عدّة بأمر واحد.",
          keywords: ["INSERT", "VALUES", "إضافة"],
          blocks: [
            H("إضافة سجلّ جديد", 2),
            CODE(`
              INSERT INTO الجدول (العمود1, العمود2, …)
              VALUES (القيمة1, القيمة2, …)
            `),
            P("نكتب اسم الجدول، ثم **أسماء الأعمدة** بين قوسين، ثم `VALUES` و**القيم** بين قوسين — **بالترتيب نفسه**: القيمة الأولى للعمود الأول، وهكذا."),
            SQL("بنك جديد", "INSERT INTO Banks (bankCode, bankName, bankCity)\nVALUES (31, N'بنك القدس', N'القدس')", { ask: "غيّر اسم البنك أو مدينته وانظر الجدول تحت المحرّر." }),
            TIP("في هذا المحرّر", "تحت المحرّر يظهر **الجدول بعد التنفيذ**. والمحرّر يبدأ من قاعدة البيانات الأصلية مع كل تغيير في النص، فلا تخف: السجلّ لا يُضاف مرتين، ولا شيء ينكسر."),
            LIST([
              "النص العربي: `N'…'`. التاريخ: `'2025-03-15'`. العدد: بلا اقتباس. الفارغ: `NULL`.",
              "عمود لم نذكره في القائمة يبقى **فارغًا** (`NULL`) — إن كان يقبل الفارغ.",
              "لإضافة سجلّات عدّة بأمر واحد: أقواس القيم واحدًا بعد الآخر وبينها فاصلة.",
            ]),
            SQL("ثلاثة أنواع عمل بأمر واحد", "INSERT INTO WorkKinds (kindCode, kindName)\nVALUES (10, N'صيدلية'),\n       (11, N'مخبز'),\n       (12, N'مكتبة')", { schema: false }),
            SQLTASK("مهمة: أضف شخصًا", {
              ask: "أضف إلى جدول Persons شخصًا: رقم الهوية 012345678، الاسم الأول نور، اسم العائلة منصور، العمر 19، البلدة طمرة.",
              start: "INSERT INTO Persons (PersonID, PersonFirstName, PersonLastName, PersonAge, PersonVillage)\nVALUES ()",
              answer: "INSERT INTO Persons (PersonID, PersonFirstName, PersonLastName, PersonAge, PersonVillage)\nVALUES ('012345678', N'نور', N'منصور', 19, N'طمرة')",
              table: "Persons",
              goal: "في الجدول Persons سجلّ جديد بهذه القيم بالضبط",
              uses: ["insert"],
              hints: ["رقم الهوية نص: بين علامتَي اقتباس. العمر عدد: بلا اقتباس.", "النص العربي يسبقه `N`: `N'نور'`"],
            }),
          ],
        },
        {
          title: "ما الذي ترفضه قاعدة البيانات؟",
          objective: "أن يفسّر الطالب لماذا يُرفض INSERT عند تكرار المفتاح الأساسي أو عند مفتاح أجنبي غير موجود.",
          keywords: ["مفتاح أساسي", "مفتاح أجنبي", "خطأ"],
          blocks: [
            H("قاعدة البيانات تحرس المعطيات", 2),
            P("قاعدة البيانات لا تقبل كل شيء. هي **ترفض** أي سجلّ يخالف قواعد الجدول، وتقول لماذا. هذا جيّد: هكذا تبقى المعطيات صحيحة."),
            H("1. المفتاح الأساسي لا يتكرّر"),
            P("الرمز `10` موجود (بنك لئومي). إضافة بنك آخر بالرمز نفسه مرفوضة:"),
            SQL("خطأ مقصود: مفتاح مكرّر", "INSERT INTO Banks (bankCode, bankName, bankCity)\nVALUES (10, N'بنك آخر', N'عكا')", { broken: true, ask: "أصلحه: اختر رمزًا غير مستعمل، مثل 32.", schema: false }),
            H("2. المفتاح الأجنبي يجب أن يكون موجودًا"),
            P("لا يوجد بنك رمزه `99`. شيك من بنك غير موجود مرفوض:"),
            SQL("خطأ مقصود: بنك غير موجود", "INSERT INTO cheque (chequeCode, chequeDate, chequeAmount, repay, PersonID, businessCode, bankCode)\nVALUES ('9000001', '2026-01-10', 750, 0, '066214454', 3, 99)", { broken: true, ask: "أصلحه: غيّر 99 إلى رمز بنك موجود، مثل 12." }),
            DEF("الأب قبل الابن", "السجلّ الذي يشير إليه مفتاح أجنبي يجب أن يكون **موجودًا أولًا**. نضيف البنك ثم الشيك، الشخص ثم شيكاته. هذا هو **ترتيب الإدخال**."),
            H("3. النوع يجب أن يناسب"),
            SQL("خطأ مقصود: تاريخ غير صحيح", "INSERT INTO cheque (chequeCode, chequeDate, chequeAmount, repay)\nVALUES ('9000002', '2026-02-30', 500, 0)", { broken: true, ask: "شهر شباط ليس فيه يوم 30. أصلح التاريخ.", schema: false }),
            SQLTASK("مهمة: بنك جديد وشيك منه", {
              ask: "أضف بنكًا: الرمز 33، الاسم «بنك الجليل»، المدينة عرابة. ثم أضف شيكًا: الرقم 9000100، التاريخ 2026-01-15، المبلغ 1200، لم يُصرف (0)، كتبه 066214454، للمصلحة 3، من البنك 33.",
              start: "INSERT INTO cheque (chequeCode, chequeDate, chequeAmount, repay, PersonID, businessCode, bankCode)\nVALUES ('9000100', '2026-01-15', 1200, 0, '066214454', 3, 33)",
              answer: "INSERT INTO Banks (bankCode, bankName, bankCity)\nVALUES (33, N'بنك الجليل', N'عرابة');\n\nINSERT INTO cheque (chequeCode, chequeDate, chequeAmount, repay, PersonID, businessCode, bankCode)\nVALUES ('9000100', '2026-01-15', 1200, 0, '066214454', 3, 33)",
              table: "cheque",
              goal: "الشيك 9000100 موجود في جدول cheque",
              also: [{ label: "البنك 33 موجود في جدول Banks", check: "table", table: "Banks", expected: "INSERT INTO Banks (bankCode, bankName, bankCity) VALUES (33, N'بنك الجليل', N'عرابة')" }],
              hints: ["الأمر الموجود مرفوض: البنك 33 غير موجود بعد.", "اكتب INSERT INTO Banks أولًا، فوق أمر الشيك، وأنهِه بفاصلة منقوطة ;"],
            }),
          ],
        },
      ],
    },
    {
      title: "UPDATE: تعديل سجلّ",
      pages: [
        {
          title: "UPDATE … SET … WHERE",
          objective: "أن يعدّل الطالب قيمة في سجلّ محدّد، ويشرح خطر UPDATE بلا WHERE.",
          keywords: ["UPDATE", "SET", "WHERE", "تعديل"],
          blocks: [
            H("تعديل قيمة موجودة", 2),
            CODE(`
              UPDATE الجدول
              SET العمود = القيمة الجديدة
              WHERE الشرط
            `),
            LIST([
              ["`UPDATE`", "اسم الجدول الذي نعدّل فيه."],
              ["`SET`", "العمود وقيمته الجديدة. لأكثر من عمود: فاصلة بينها."],
              ["`WHERE`", "**أي سجلّ** نعدّل. في العادة: شرط على المفتاح الأساسي."],
            ]),
            SQL("الشيك صُرف", "UPDATE cheque\nSET repay = 1\nWHERE chequeCode = '1333068'", { ask: "انظر في الجدول تحت المحرّر: كم صفًّا تغيّر؟" }),
            SQL("تعديل عمودين معًا", "UPDATE Persons\nSET PersonAge = 35, PersonVillage = N'سخنين'\nWHERE PersonID = '066214454'", { schema: false }),
            P("القيمة الجديدة قد تكون **حسابًا** على القيمة القديمة: كل الأشخاص كبروا سنة."),
            SQL("زيادة على القيمة القديمة", "UPDATE Persons\nSET PersonAge = PersonAge + 1\nWHERE PersonAge IS NOT NULL", { schema: false }),
            NOTE("أخطر خطأ في SQL", "`UPDATE` **بلا `WHERE`** يعدّل **كل** سجلّات الجدول! في قاعدة بيانات حقيقية لا يوجد زرّ تراجع. جرّب المثال التالي هنا بأمان، واقرأ التحذير."),
            SQL("بلا WHERE: كل الشيكات صارت مصروفة", "UPDATE cheque\nSET repay = 1"),
            SQLTASK("مهمة: صحّح مدينة البنك", {
              ask: "بنك مزراحي طفحوت (الرمز 20) انتقل إلى الناصرة. عدّل مدينته bankCity إلى الناصرة. هذا البنك فقط.",
              start: "UPDATE Banks\nSET bankCity = N'الناصرة'",
              answer: "UPDATE Banks\nSET bankCity = N'الناصرة'\nWHERE bankCode = 20",
              table: "Banks",
              goal: "تغيّرت مدينة البنك 20 فقط",
              uses: ["update", "where"],
              hints: ["الأمر كما هو يغيّر مدينة كل البنوك!", "أضف: WHERE bankCode = 20"],
            }),
          ],
        },
      ],
    },
    {
      title: "DELETE: حذف سجلّ",
      pages: [
        {
          title: "DELETE FROM … WHERE",
          objective: "أن يحذف الطالب سجلّات محدّدة، ويفسّر لماذا لا يُحذف سجلّ له سجلّات مرتبطة به.",
          keywords: ["DELETE", "WHERE", "حذف"],
          blocks: [
            H("حذف سجلّات", 2),
            CODE(`
              DELETE FROM الجدول
              WHERE الشرط
            `),
            P("`DELETE` يحذف **سجلّات كاملة** (لا عمودًا واحدًا). ومثل `UPDATE`: بلا `WHERE` يحذف **كل** السجلّات."),
            SQL("حذف شيك واحد", "DELETE FROM cheque\nWHERE chequeCode = '1333072'"),
            SQL("حذف الشيكات الصغيرة", "DELETE FROM cheque\nWHERE chequeAmount < 200", { schema: false }),
            TIP("قبل أن تحذف: SELECT", "عادة جيّدة: اكتب الشرط أولًا مع `SELECT *` وانظر أي سجلّات يطابقها. إن كانت هي المقصودة، غيّر `SELECT *` إلى `DELETE`."),
            H("لا يُحذف مَن له «أبناء»"),
            P("هل نحذف بنك لئومي (الرمز 10)؟ في جدول الشيكات عشرات الشيكات تشير إليه. لو حذفناه تبقى شيكات تشير إلى بنك غير موجود. قاعدة البيانات **ترفض**:"),
            SQL("خطأ مقصود: حذف بنك له شيكات", "DELETE FROM Banks\nWHERE bankCode = 10", { broken: true, ask: "غيّر 10 إلى 20: هذا البنك بلا شيكات، فيُحذف.", schema: false }),
            REM("ترتيب الحذف", "عكس ترتيب الإدخال: **الأبناء أولًا** (الشيكات)، ثم الأب (البنك)."),
            SQLTASK("مهمة: احذف الشيكات القديمة التي لم تُصرف", {
              ask: "احذف من جدول cheque الشيكات التي لم تُصرف `(repay = 0)` وتاريخها قبل 2025-01-01.",
              start: "DELETE FROM cheque",
              answer: "DELETE FROM cheque\nWHERE repay = 0 AND chequeDate < '2025-01-01'",
              table: "cheque",
              goal: "حُذفت فقط الشيكات غير المصروفة التي قبل 2025",
              uses: ["delete", "where"],
              hints: ["الأمر كما هو يحذف كل الشيكات!", "شرطان معًا: `repay = 0 AND chequeDate < '2025-01-01'`"],
            }),
          ],
        },
      ],
    },
    QUESTIONS([
      MATCH("صِل كل أمر بعمله.", [
        ["INSERT", "يضيف سجلًّا جديدًا"],
        ["UPDATE", "يعدّل قيمًا في سجلّات موجودة"],
        ["DELETE", "يحذف سجلّات"],
        ["SELECT", "يعرض معطيات ولا يغيّر شيئًا"],
      ], "INSERT للإضافة، UPDATE للتعديل، DELETE للحذف، SELECT للعرض."),
      MC("ماذا يفعل الأمر: UPDATE Persons SET PersonAge = 20 ؟", ["يعدّل عمر أول شخص", "*يجعل عمر كل الأشخاص 20", "لا يفعل شيئًا لأنه بلا WHERE", "يحذف الأعمار"], "بلا WHERE، التعديل يصيب كل سجلّات الجدول."),
      ORDER("نريد إضافة بنك جديد، ثم شخص جديد، ثم شيك كتبه هذا الشخص من هذا البنك. رتّب الأوامر.", ["INSERT INTO Banks …", "INSERT INTO Persons …", "INSERT INTO cheque …"], "الشيك يشير إلى البنك والشخص، فيجب أن يكونا موجودين قبله. (ترتيب البنك والشخص بينهما لا يهمّ.)"),
      MC("لماذا ترفض قاعدة البيانات حذف بنك له شيكات؟", ["لأن البنوك لا تُحذف أبدًا", "*لأن شيكات ستبقى تشير إلى بنك غير موجود", "لأن DELETE يحتاج ORDER BY", "لأن الجدول ممتلئ"], "المفتاح الأجنبي يحمي الترابط: لا شيك يشير إلى بنك غير موجود."),
      TF("في INSERT، ترتيب القيم بعد VALUES يجب أن يطابق ترتيب الأعمدة المكتوبة بعد اسم الجدول.", true, "القيمة الأولى للعمود الأول، والثانية للثاني، وهكذا."),
    ]),
  ],
};
