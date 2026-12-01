// Unit 6 — SQL 1.5: ربط الجداول JOIN
import { P, H, DEF, NOTE, TIP, REM, LIST, TABLE, CODE, SQL, SQLTASK, MC, MATCH, TF, QUESTIONS } from "./dsl.mjs";

export default {
  n: 6,
  title: "1.5 ربط الجداول JOIN",
  short: "JOIN",
  description: "معطيات من جدولين في نتيجة واحدة: INNER JOIN وشرط الربط ON، الأسماء المختصرة للجداول، ربط ثلاثة جداول، الربط مع التجميع، و LEFT JOIN.",
  lessons: [
    {
      title: "ربط جدولين",
      pages: [
        {
          title: "INNER JOIN و ON",
          objective: "أن يربط الطالب جدولين بـ JOIN ويكتب شرط الربط بين المفتاح الأجنبي والمفتاح الأساسي.",
          keywords: ["JOIN", "INNER JOIN", "ON", "ربط"],
          blocks: [
            H("المشكلة: الاسم في جدول آخر", 2),
            P("جدول الشيكات فيه **رقم هوية** مَن كتب الشيك، لا اسمه. الاسم في جدول `Persons`. لكي نرى رقم الشيك **مع اسم صاحبه** نحتاج الجدولين معًا."),
            DEF("الربط (JOIN)", "`JOIN` يضع سجلّات جدولين **جنبًا إلى جنب**: كل شيك مع الشخص الذي كتبه. بعد `ON` نكتب **شرط الربط**: المفتاح الأجنبي = المفتاح الأساسي."),
            CODE(`
              SELECT الأعمدة
              FROM cheque
              INNER JOIN Persons ON cheque.PersonID = Persons.PersonID
            `),
            SQL("كل شيك مع اسم صاحبه", "SELECT cheque.chequeCode, cheque.chequeAmount, Persons.PersonFirstName, Persons.PersonLastName\nFROM cheque\nINNER JOIN Persons ON cheque.PersonID = Persons.PersonID"),
            LIST([
              ["جدول ثم نقطة ثم عمود", "عندما نعمل بجدولين نكتب اسم الجدول، نقطة، ثم اسم العمود: `Persons.PersonFirstName`."],
              ["شرط الربط", "دائمًا: المفتاح الأجنبي في جدول = المفتاح الأساسي في الجدول الآخر."],
              ["`INNER`", "اختيارية: `JOIN` وحدها تعني `INNER JOIN`."],
            ]),
            NOTE("اسم غامض", "العمود `PersonID` موجود في الجدولين. إن كتبته بلا اسم الجدول، قاعدة البيانات لا تعرف أيّهما تقصد. جرّب المثال الخاطئ واقرأ الرسالة."),
            SQL("خطأ مقصود: عمود غامض", "SELECT PersonID, chequeCode\nFROM cheque\nINNER JOIN Persons ON cheque.PersonID = Persons.PersonID", { broken: true, ask: "أصلحه: اكتب cheque.PersonID بدل PersonID." }),
            SQLTASK("مهمة: كل شيك مع اسم بنكه", {
              ask: "اعرض رقم الشيك chequeCode، مبلغه chequeAmount، واسم البنك bankName. اربط cheque مع Banks.",
              start: "SELECT cheque.chequeCode, cheque.chequeAmount\nFROM cheque",
              answer: "SELECT cheque.chequeCode, cheque.chequeAmount, Banks.bankName\nFROM cheque\nINNER JOIN Banks ON cheque.bankCode = Banks.bankCode",
              goal: "ثلاثة أعمدة: رقم الشيك، المبلغ، اسم البنك",
              uses: ["join"],
              hints: ["المفتاح الأجنبي في cheque هو bankCode، وهو المفتاح الأساسي في Banks.", "INNER JOIN Banks ON cheque.bankCode = Banks.bankCode"],
            }),
          ],
        },
        {
          title: "أسماء مختصرة للجداول، وشرط إضافي",
          objective: "أن يعطي الطالب الجدول اسمًا مختصرًا، ويضيف WHERE و ORDER BY إلى استعلام فيه JOIN.",
          keywords: ["Alias", "اسم مختصر", "WHERE"],
          blocks: [
            H("اسم مختصر للجدول", 2),
            P("كتابة `cheque.` و `Persons.` في كل مكان متعبة. نعطي كل جدول **اسمًا مختصرًا** بعد اسمه في `FROM`: `cheque c` و `Persons p`. ثم نكتب `c.` و `p.`."),
            SQL("الاستعلام نفسه، أقصر", "SELECT c.chequeCode, c.chequeAmount, p.PersonFirstName, p.PersonLastName\nFROM cheque c\nINNER JOIN Persons p ON c.PersonID = p.PersonID"),
            REM("بعد الاسم المختصر", "إذا أعطيت الجدول اسمًا مختصرًا، استعمل **الاسم المختصر فقط** في كل الاستعلام: `c.chequeCode` لا `cheque.chequeCode`."),
            H("JOIN مع WHERE و ORDER BY"),
            P("بعد الربط، النتيجة مثل جدول واحد واسع. نكمل كالعادة: `WHERE` للشرط، `ORDER BY` للترتيب."),
            SQL("شيكات لم تُصرف، مع الأسماء", "SELECT p.PersonFirstName, p.PersonLastName, c.chequeCode, c.chequeAmount\nFROM cheque c\nINNER JOIN Persons p ON c.PersonID = p.PersonID\nWHERE c.repay = 0\nORDER BY c.chequeAmount DESC"),
            SQLTASK("مهمة: شيكات المصالح فوق 10000", {
              ask: "اعرض اسم صاحب المصلحة nameOwner ورقم الشيك chequeCode والمبلغ chequeAmount، للشيكات التي مبلغها أكثر من 10000. اربط cheque مع business.",
              start: "SELECT b.nameOwner, c.chequeCode, c.chequeAmount\nFROM cheque c",
              answer: "SELECT b.nameOwner, c.chequeCode, c.chequeAmount\nFROM cheque c\nINNER JOIN business b ON c.businessCode = b.businessCode\nWHERE c.chequeAmount > 10000",
              goal: "الشيكات فوق 10000 مع اسم صاحب المصلحة",
              uses: ["join", "where"],
              hints: ["الربط: c.businessCode = b.businessCode", "WHERE تأتي بعد JOIN … ON …"],
            }),
          ],
        },
      ],
    },
    {
      title: "أكثر من جدولين، والربط مع التجميع",
      pages: [
        {
          title: "ثلاثة جداول",
          objective: "أن يربط الطالب ثلاثة جداول في استعلام واحد.",
          keywords: ["JOIN", "ثلاثة جداول"],
          blocks: [
            H("JOIN بعد JOIN", 2),
            P("نريد: رقم الشيك، اسم مَن كتبه، واسم البنك. المعطيات في **ثلاثة** جداول. نكتب `JOIN` ثانية بعد الأولى، ولكل واحدة شرط `ON`."),
            SQL("شيك + شخص + بنك", "SELECT c.chequeCode, p.PersonFirstName, k.bankName, c.chequeAmount\nFROM cheque c\nINNER JOIN Persons p ON c.PersonID = p.PersonID\nINNER JOIN Banks k ON c.bankCode = k.bankCode\nORDER BY c.chequeAmount DESC"),
            TIP("كيف أعرف شرط الربط؟", "انظر إلى رسم العلاقات: كل خط بين جدولين هو شرط ربط. `cheque` مرتبط بـ `Persons` عبر `PersonID`، وبـ `Banks` عبر `bankCode`، وبـ `business` عبر `businessCode`. و `business` مرتبط بـ `WorkKinds` عبر `kindCode`."),
            SQLTASK("مهمة: المصلحة ونوع عملها", {
              ask: "اعرض اسم صاحب المصلحة nameOwner ونوع العمل kindName لكل المصالح. اربط business مع WorkKinds. رتّب بحسب kindName ثم nameOwner.",
              start: "SELECT b.nameOwner\nFROM business b",
              answer: "SELECT b.nameOwner, w.kindName\nFROM business b\nINNER JOIN WorkKinds w ON b.kindCode = w.kindCode\nORDER BY w.kindName, b.nameOwner",
              ordered: true,
              goal: "كل مصلحة مع نوع عملها، مرتّبة",
              uses: ["join", "orderBy"],
              hints: ["المفتاح الأجنبي في business هو kindCode.", "INNER JOIN WorkKinds w ON b.kindCode = w.kindCode"],
            }),
          ],
        },
        {
          title: "JOIN مع GROUP BY",
          objective: "أن يجمع الطالب بين الربط والتجميع ليجيب عن سؤال مثل «ما مجموع الشيكات لكل بنك، بالاسم؟».",
          keywords: ["JOIN", "GROUP BY", "SUM"],
          blocks: [
            H("أسماء بدل رموز في التجميع", 2),
            P("في الفصل السابق جمعنا الشيكات بحسب `bankCode` فظهرت **رموز**: 10، 12 … الآن نربط مع `Banks` ونجمع بحسب **اسم البنك**."),
            SQL("مجموع الشيكات لكل بنك، بالاسم", "SELECT k.bankName, COUNT(*) AS HowMany, SUM(c.chequeAmount) AS Total\nFROM cheque c\nINNER JOIN Banks k ON c.bankCode = k.bankCode\nGROUP BY k.bankName\nORDER BY Total DESC"),
            P("وبثلاثة جداول: كم دُفع لكل **نوع عمل**؟ الطريق: `cheque` ← `business` ← `WorkKinds`."),
            SQL("المصروف بحسب نوع العمل", "SELECT w.kindName, SUM(c.chequeAmount) AS Total\nFROM cheque c\nINNER JOIN business b ON c.businessCode = b.businessCode\nINNER JOIN WorkKinds w ON b.kindCode = w.kindCode\nGROUP BY w.kindName\nORDER BY Total DESC"),
            SQLTASK("مهمة: كم شيكًا كتب كل شخص؟", {
              ask: "اعرض الاسم الأول PersonFirstName واسم العائلة PersonLastName وعدد الشيكات لكل شخص كتب شيكات. رتّب من الأكثر شيكات إلى الأقل، وعند التساوي بحسب الاسم الأول.",
              start: "SELECT p.PersonFirstName, p.PersonLastName\nFROM cheque c\nINNER JOIN Persons p ON c.PersonID = p.PersonID",
              answer: "SELECT p.PersonFirstName, p.PersonLastName, COUNT(*) AS HowMany\nFROM cheque c\nINNER JOIN Persons p ON c.PersonID = p.PersonID\nGROUP BY p.PersonFirstName, p.PersonLastName\nORDER BY HowMany DESC, p.PersonFirstName",
              ordered: true,
              goal: "سجلّ لكل شخص: الاسم وعدد شيكاته، من الأكثر",
              uses: ["join", "groupBy", "count"],
              hints: ["العمودان في SELECT يجب أن يكونا في GROUP BY.", "GROUP BY p.PersonFirstName, p.PersonLastName"],
            }),
          ],
        },
      ],
    },
    {
      title: "LEFT JOIN",
      pages: [
        {
          title: "وأيضًا مَن ليس له مقابل",
          objective: "أن يشرح الطالب الفرق بين INNER JOIN و LEFT JOIN، ويجد السجلّات التي ليس لها مقابل.",
          keywords: ["LEFT JOIN", "NULL"],
          blocks: [
            H("مَن اختفى من النتيجة؟", 2),
            P("في `Persons` عشرة أشخاص. لكن `INNER JOIN` مع `cheque` يعرض شيكات تسعة أشخاص فقط: `رنا` لم تكتب أي شيك، فليس لها سجلّ مقابل، فتختفي."),
            DEF("LEFT JOIN", "يعرض **كل** سجلّات الجدول الأول (الذي على اليسار، بعد `FROM`)، حتى التي ليس لها مقابل في الجدول الثاني. أعمدة الجدول الثاني تكون عندها `NULL`."),
            SQL("كل الأشخاص، وعدد شيكات كل واحد", "SELECT p.PersonFirstName, COUNT(c.chequeCode) AS HowMany\nFROM Persons p\nLEFT JOIN cheque c ON c.PersonID = p.PersonID\nGROUP BY p.PersonID, p.PersonFirstName\nORDER BY HowMany", { ask: "غيّر LEFT JOIN إلى INNER JOIN: يختفي السجلّ الذي عدده 0." }),
            NOTE("`COUNT(*)` أم `COUNT(عمود)`؟", "هنا كتبنا `COUNT(c.chequeCode)` لا `COUNT(*)`. سجلّ `رنا` موجود في النتيجة لكن أعمدة الشيك فيه `NULL`؛ `COUNT(عمود)` لا تعدّ الفارغ فتعطي 0، أمّا `COUNT(*)` فكانت ستعطي 1."),
            H("إيجاد مَن ليس له مقابل"),
            P("`LEFT JOIN` مع الشرط `IS NULL` يعطينا السجلّات التي **ليس لها مقابل** فقط: بنوك بلا شيكات، مصالح لم تستلم شيكًا."),
            SQL("البنك الذي لم يُكتب منه أي شيك", "SELECT k.bankCode, k.bankName\nFROM Banks k\nLEFT JOIN cheque c ON c.bankCode = k.bankCode\nWHERE c.chequeCode IS NULL"),
            SQLTASK("مهمة: مصالح بلا شيكات", {
              ask: "اعرض رمز المصلحة businessCode واسم صاحبها nameOwner للمصالح التي لم تستلم أي شيك.",
              start: "SELECT b.businessCode, b.nameOwner\nFROM business b",
              answer: "SELECT b.businessCode, b.nameOwner\nFROM business b\nLEFT JOIN cheque c ON c.businessCode = b.businessCode\nWHERE c.chequeCode IS NULL",
              goal: "المصلحتان اللتان لم تستلما أي شيك",
              uses: ["leftJoin", "isNull"],
              hints: ["LEFT JOIN cheque c ON c.businessCode = b.businessCode", "ثم: WHERE c.chequeCode IS NULL"],
            }),
          ],
        },
      ],
    },
    QUESTIONS([
      MC("ما شرط الربط الصحيح بين cheque و Persons ؟", ["ON cheque.chequeCode = Persons.PersonID", "*ON cheque.PersonID = Persons.PersonID", "ON cheque.PersonID = Persons.PersonAge", "ON cheque = Persons"], "المفتاح الأجنبي cheque.PersonID يساوي المفتاح الأساسي Persons.PersonID."),
      MC("لماذا نكتب cheque.PersonID وليس PersonID فقط؟", ["لأن الاستعلام يصير أسرع", "*لأن العمود موجود في الجدولين، فيجب أن نقول أيّهما نقصد", "لأن SQL تمنع أسماء بلا نقطة", "لا سبب، هذه عادة"], "عمود بالاسم نفسه في جدولين يكون غامضًا بلا اسم الجدول."),
      TF("INNER JOIN يعرض أيضًا السجلّات التي ليس لها مقابل في الجدول الآخر.", false, "INNER JOIN يعرض فقط السجلّات التي لها مقابل. LEFT JOIN هو الذي يعرض الكل."),
      MATCH("صِل كل سؤال بالجداول التي نحتاجها.", [
        ["رقم الشيك مع اسم مَن كتبه", "cheque و Persons"],
        ["رقم الشيك مع اسم البنك", "cheque و Banks"],
        ["اسم صاحب المصلحة مع نوع عمله", "business و WorkKinds"],
        ["رقم الشيك مع نوع عمل المصلحة", "cheque و business و WorkKinds"],
      ], "نتبع العلاقات: cheque مع Persons، cheque مع Banks، business مع WorkKinds، وللوصول من الشيك إلى نوع العمل نمرّ بـ business."),
      MC("نريد كل البنوك، حتى التي لم يُكتب منها أي شيك. ماذا نكتب؟", ["FROM Banks INNER JOIN cheque …", "*FROM Banks LEFT JOIN cheque …", "FROM cheque INNER JOIN Banks …", "FROM Banks WHERE cheque IS NULL"], "LEFT JOIN يُبقي كل سجلّات الجدول الأول (Banks)."),
    ]),
  ],
};
