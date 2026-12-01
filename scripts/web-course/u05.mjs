// Unit 5 — SQL 1.4: الحساب والتجميع
import { P, H, DEF, NOTE, TIP, REM, LIST, TABLE, CODE, SQL, SQLTASK, MC, MATCH, ORDER, TF, QUESTIONS } from "./dsl.mjs";

export default {
  n: 5,
  title: "1.4 الحساب والتجميع",
  short: "التجميع",
  description: "أسئلة جوابها رقم واحد: كم؟ ما المجموع؟ ما المعدّل؟ دوالّ التجميع COUNT و SUM و AVG و MIN و MAX، ثم التجميع في مجموعات بـ GROUP BY، وشرط على المجموعات بـ HAVING.",
  lessons: [
    {
      title: "دوالّ التجميع",
      pages: [
        {
          title: "COUNT و SUM و AVG و MIN و MAX",
          objective: "أن يستعمل الطالب دوالّ التجميع الخمس ليحسب رقمًا واحدًا من سجلّات كثيرة.",
          keywords: ["COUNT", "SUM", "AVG", "MIN", "MAX", "دالّة تجميع"],
          blocks: [
            H("من سجلّات كثيرة إلى رقم واحد", 2),
            DEF("دالّة التجميع (Aggregate Function)", "دالّة تأخذ **سجلّات كثيرة** وتعيد **قيمة واحدة**: عددها، مجموعها، معدّلها، أصغرها أو أكبرها."),
            TABLE(["الدالّة", "ماذا تحسب؟", "السؤال الذي تجيب عنه"], [
              ["`COUNT(*)`", "عدد السجلّات", "كم شيكًا في الجدول؟"],
              ["`SUM(عمود)`", "مجموع القيم", "ما مجموع مبالغ الشيكات؟"],
              ["`AVG(عمود)`", "المعدّل (الوسط الحسابي)", "ما معدّل مبلغ الشيك؟"],
              ["`MIN(عمود)`", "أصغر قيمة", "ما أصغر مبلغ؟"],
              ["`MAX(عمود)`", "أكبر قيمة", "ما أكبر مبلغ؟"],
            ], { caption: "دوالّ التجميع الخمس", ltr: [0] }),
            SQL("خمسة أرقام عن الشيكات", "SELECT COUNT(*) AS HowMany,\n       SUM(chequeAmount) AS Total,\n       AVG(chequeAmount) AS Average,\n       MIN(chequeAmount) AS Smallest,\n       MAX(chequeAmount) AS Biggest\nFROM cheque"),
            P("النتيجة **سجلّ واحد**، مهما كان عدد الشيكات. ومع `WHERE` نحسب على جزء من السجلّات فقط:"),
            SQL("الشيكات التي لم تُصرف: كم، وما مجموعها؟", "SELECT COUNT(*) AS HowMany, SUM(chequeAmount) AS Total\nFROM cheque\nWHERE repay = 0", { ask: "غيّر الشرط: شيكات البنك 10 فقط `(bankCode = 10)`." }),
            REM("أعطِ النتيجة اسمًا", "عمود الدالّة لا اسم له. اكتب دائمًا `AS` واسمًا يشرح الرقم."),
            SQLTASK("مهمة: شيكات سنة 2024", {
              ask: "احسب عدد الشيكات ومجموع مبالغها في سنة 2024 (من 2024-01-01 إلى 2024-12-31). عمودان: العدد ثم المجموع.",
              start: "SELECT COUNT(*) AS HowMany\nFROM cheque",
              answer: "SELECT COUNT(*) AS HowMany, SUM(chequeAmount) AS Total\nFROM cheque\nWHERE chequeDate BETWEEN '2024-01-01' AND '2024-12-31'",
              goal: "سجلّ واحد: عدد شيكات 2024 ومجموعها",
              uses: ["count", "sum", "where"],
              hints: ["أضف `SUM(chequeAmount)` بعد `COUNT(*)`.", "الشرط: `chequeDate BETWEEN '2024-01-01' AND '2024-12-31'`"],
            }),
          ],
        },
        {
          title: "COUNT والقيم الفارغة",
          objective: "أن يميّز الطالب بين `COUNT(*)` و `COUNT(عمود)` و `COUNT(DISTINCT عمود)`.",
          keywords: ["COUNT", "NULL", "DISTINCT"],
          blocks: [
            H("ثلاثة أشكال لـ COUNT", 2),
            TABLE(["نكتب", "تعدّ"], [
              ["`COUNT(*)`", "كل السجلّات"],
              ["`COUNT(PersonAge)`", "السجلّات التي فيها **قيمة** في هذا العمود (الفارغ `NULL` لا يُعدّ)"],
              ["`COUNT(DISTINCT PersonVillage)`", "القيم **المختلفة** في هذا العمود"],
            ], { caption: "أشكال COUNT", ltr: [0] }),
            SQL("عشرة أشخاص، تسعة أعمار، سبع بلدات", "SELECT COUNT(*) AS People,\n       COUNT(PersonAge) AS WithAge,\n       COUNT(DISTINCT PersonVillage) AS Villages\nFROM Persons", { schema: false }),
            NOTE("الدوالّ تتجاهل الفارغ", "`SUM` و `AVG` و `MIN` و `MAX` و `COUNT(عمود)` **تتجاهل** القيم الفارغة `NULL`. معدّل الأعمار يُحسب على تسعة أشخاص، لا عشرة."),
            TIP("معدّل الأعداد الصحيحة", "في `SQL Server`، `AVG` لعمود من النوع `INT` يعيد عددًا صحيحًا (يحذف الكسر). معدّل العددين `39` و `40` مثلًا يظهر `39` لا `39.5`. أمّا `chequeAmount` فنوعه `DECIMAL`، فيظهر الكسر."),
            SQLTASK("مهمة: كم بنكًا مستعملًا؟", {
              ask: "احسب عدد البنوك المختلفة التي كُتبت منها شيكات (عدد القيم المختلفة في العمود bankCode في جدول cheque). عمود واحد.",
              start: "SELECT COUNT(*)\nFROM cheque",
              answer: "SELECT COUNT(DISTINCT bankCode) AS Banks\nFROM cheque",
              goal: "رقم واحد: عدد البنوك المختلفة",
              uses: ["count"],
              hints: ["`COUNT(DISTINCT عمود)` تعدّ القيم المختلفة."],
            }),
          ],
        },
      ],
    },
    {
      title: "التجميع في مجموعات",
      pages: [
        {
          title: "GROUP BY",
          objective: "أن يحسب الطالب دالّة تجميع لكل مجموعة من السجلّات بـ GROUP BY.",
          keywords: ["GROUP BY", "مجموعات"],
          blocks: [
            H("رقم لكل مجموعة", 2),
            P("«كم شيكًا في الجدول؟» جوابه رقم واحد. لكن «كم شيكًا كتب **كل شخص**؟» جوابه رقم **لكل شخص**. هنا نحتاج `GROUP BY`: نقسم السجلّات إلى **مجموعات**، ونحسب الدالّة لكل مجموعة."),
            SQL("عدد الشيكات ومجموعها لكل شخص", "SELECT PersonID, COUNT(*) AS HowMany, SUM(chequeAmount) AS Total\nFROM cheque\nGROUP BY PersonID"),
            LIST([
              "قاعدة البيانات تجمع الشيكات التي لها **القيمة نفسها** في `PersonID` في مجموعة واحدة.",
              "ثم تحسب `COUNT` و `SUM` **لكل مجموعة**.",
              "النتيجة: **سجلّ واحد لكل مجموعة**.",
            ], { variant: "ordered" }),
            TIP("مثال من الحياة", "المعلّم يفرز أوراق الامتحان **بحسب الصف** (هذا `GROUP BY`)، ثم يحسب **معدّل كل صف** (هذا `AVG`)."),
            NOTE("القاعدة الذهبية", "كل عمود في `SELECT` يجب أن يكون إمّا في `GROUP BY`، وإمّا **داخل دالّة تجميع**. السبب: في المجموعة سجلّات كثيرة، فأي قيمة من العمود تُعرض؟ جرّب المثال الخاطئ التالي واقرأ الرسالة."),
            SQL("خطأ مقصود: عمود ليس في GROUP BY", "SELECT PersonID, chequeDate, COUNT(*) AS HowMany\nFROM cheque\nGROUP BY PersonID", { broken: true, ask: "أصلحه: احذف chequeDate من SELECT." }),
            P("ونرتّب النتيجة بحسب الرقم المحسوب، لنعرف مَن في المقدّمة:"),
            SQL("البنوك بحسب مجموع الشيكات", "SELECT bankCode, COUNT(*) AS HowMany, SUM(chequeAmount) AS Total\nFROM cheque\nGROUP BY bankCode\nORDER BY Total DESC"),
            SQLTASK("مهمة: الشيكات لكل مصلحة", {
              ask: "لكل مصلحة businessCode في جدول cheque: احسب عدد الشيكات التي استلمتها. عمودان: businessCode ثم العدد. رتّب من الأكثر شيكات إلى الأقل، وعند التساوي بحسب businessCode تصاعديًّا.",
              start: "SELECT businessCode\nFROM cheque",
              answer: "SELECT businessCode, COUNT(*) AS HowMany\nFROM cheque\nGROUP BY businessCode\nORDER BY HowMany DESC, businessCode",
              ordered: true,
              goal: "سجلّ لكل مصلحة مع عدد شيكاتها، من الأكثر إلى الأقل",
              uses: ["groupBy", "count", "orderBy"],
              hints: ["GROUP BY businessCode يجعل لكل مصلحة مجموعة.", "في ORDER BY تستطيع استعمال الاسم المستعار: ORDER BY HowMany DESC, businessCode"],
            }),
          ],
        },
        {
          title: "HAVING: شرط على المجموعات",
          objective: "أن يكتب الطالب شرطًا على نتيجة التجميع بـ HAVING، ويميّز بينها وبين WHERE.",
          keywords: ["HAVING", "WHERE"],
          blocks: [
            H("HAVING: فقط المجموعات التي…", 2),
            P("نريد فقط الأشخاص الذين كتبوا **أكثر من 20 شيكًا**. الشرط هنا على **نتيجة `COUNT`**، لا على سجلّ واحد. `WHERE` لا تعرف `COUNT`؛ نستعمل `HAVING` بعد `GROUP BY`."),
            SQL("مَن كتب أكثر من 20 شيكًا؟", "SELECT PersonID, COUNT(*) AS HowMany\nFROM cheque\nGROUP BY PersonID\nHAVING COUNT(*) > 20"),
            TABLE(["", "`WHERE`", "`HAVING`"], [
              ["شرط على…", "كل **سجلّ**، قبل التجميع", "كل **مجموعة**، بعد التجميع"],
              ["مكانها", "قبل `GROUP BY`", "بعد `GROUP BY`"],
              ["دوالّ التجميع فيها", "ممنوعة", "مسموحة"],
              ["مثال", "`WHERE repay = 0`", "`HAVING SUM(chequeAmount) > 50000`"],
            ], { caption: "الفرق بين WHERE و HAVING" }),
            P("ونستعملهما معًا: `WHERE` تختار السجلّات أولًا، ثم `GROUP BY` تجمعها، ثم `HAVING` تختار المجموعات."),
            SQL("الاثنان معًا", "SELECT bankCode, SUM(chequeAmount) AS Total\nFROM cheque\nWHERE repay = 1\nGROUP BY bankCode\nHAVING SUM(chequeAmount) > 100000\nORDER BY Total DESC"),
            CODE(`
              SELECT …  FROM …  WHERE …  GROUP BY …  HAVING …  ORDER BY …
            `),
            SQLTASK("مهمة: المصالح الكبيرة", {
              ask: "اعرض المصالح التي مجموع شيكاتها أكثر من 40000. عمودان: businessCode ثم المجموع.",
              start: "SELECT businessCode, SUM(chequeAmount) AS Total\nFROM cheque\nGROUP BY businessCode",
              answer: "SELECT businessCode, SUM(chequeAmount) AS Total\nFROM cheque\nGROUP BY businessCode\nHAVING SUM(chequeAmount) > 40000",
              goal: "فقط المصالح التي مجموعها فوق 40000",
              uses: ["having"],
              hints: ["الشرط على المجموع: HAVING لا WHERE.", "`HAVING SUM(chequeAmount) > 40000`"],
            }),
          ],
        },
      ],
    },
    QUESTIONS([
      MATCH("صِل كل دالّة بما تحسبه.", [
        ["`COUNT(*)`", "عدد السجلّات"],
        ["SUM", "مجموع القيم"],
        ["AVG", "المعدّل"],
        ["MAX", "أكبر قيمة"],
      ], "COUNT للعدد، SUM للمجموع، AVG للمعدّل، MAX للأكبر."),
      MC("في جدول Persons عشرة أشخاص، وواحد منهم عمره فارغ (NULL). ماذا يعيد `COUNT(PersonAge)`؟", ["10", "*9", "1", "0"], "`COUNT(عمود)` لا تعدّ القيم الفارغة."),
      MC("نريد: «عدد الشيكات لكل بنك». ماذا نكتب بعد FROM cheque ؟", ["ORDER BY bankCode", "WHERE bankCode", "*GROUP BY bankCode", "HAVING bankCode"], "GROUP BY تقسم السجلّات إلى مجموعة لكل بنك."),
      TF("شرط مثل `COUNT(*) > 20` يُكتب بعد WHERE.", false, "دوالّ التجميع ممنوعة في WHERE. الشرط على المجموعات يُكتب في HAVING."),
      ORDER("رتّب أجزاء الاستعلام بالترتيب الصحيح.", ["SELECT", "FROM", "WHERE", "GROUP BY", "HAVING", "ORDER BY"], "SELECT ثم FROM ثم WHERE ثم GROUP BY ثم HAVING ثم ORDER BY."),
    ]),
  ],
};
