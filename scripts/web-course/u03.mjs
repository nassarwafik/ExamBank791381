// Unit 3 — SQL 1.2: الاستعلام SELECT
import { P, H, DEF, NOTE, TIP, REM, LIST, TABLE, CODE, SQL, SQLTASK, MC, MATCH, ORDER, TF, QUESTIONS } from "./dsl.mjs";

export default {
  n: 3,
  title: "1.2 الاستعلام SELECT",
  short: "SELECT",
  description: "أول أمر في SQL: SELECT لعرض المعطيات. اختيار الأعمدة، الأسماء المستعارة AS، ترتيب النتيجة ORDER BY، أول السجلّات TOP، وحذف التكرار DISTINCT.",
  lessons: [
    {
      title: "اختيار الأعمدة",
      pages: [
        {
          title: "SELECT و FROM",
          objective: "أن يكتب الطالب استعلامًا يعرض أعمدة محدّدة من جدول.",
          keywords: ["SELECT", "FROM", "استعلام", "Query"],
          blocks: [
            H("السؤال الأول: ماذا أريد، ومن أين؟", 2),
            DEF("الاستعلام (Query)", "**سؤال** نسأله لقاعدة البيانات، وجوابه **جدول**. أشهر استعلام يبدأ بالكلمة `SELECT`."),
            CODE(`
              SELECT الأعمدة التي أريدها
              FROM اسم الجدول
            `),
            LIST([
              ["`SELECT`", "**اختر**: بعدها أسماء الأعمدة التي نريد أن نراها، وبينها فاصلة `,`."],
              ["`FROM`", "**من**: بعدها اسم الجدول."],
              ["`*`", "النجمة بعد `SELECT` تعني **كل الأعمدة**."],
            ]),
            SQL("عمودان من جدول الأشخاص", "SELECT PersonFirstName, PersonVillage\nFROM Persons", { ask: "أضف عمودًا ثالثًا: اكتب فاصلة ثم PersonAge بعد PersonVillage." }),
            P("الأعمدة تظهر **بالترتيب الذي كتبته**، لا بترتيبها في الجدول. جرّب أن تبدّل مكان العمودين."),
            TIP("حروف كبيرة أم صغيرة؟", "`SQL` لا تهتمّ: `SELECT` و `select` و `Select` كلها تعمل. نكتب الكلمات المحجوزة بحروف كبيرة لأن الكود يصير **أسهل للقراءة**."),
            NOTE("أشهر خطأين", "**نسيان الفاصلة** بين عمودين، أو **فاصلة زائدة** قبل `FROM`. المحرّر يقول لك أين الخطأ."),
            SQLTASK("مهمة: البنوك ومدنها", {
              ask: "اعرض من جدول Banks عمودين فقط: اسم البنك bankName ثم المدينة bankCity.",
              start: "SELECT \nFROM Banks",
              answer: "SELECT bankName, bankCity\nFROM Banks",
              goal: "عمودان: bankName ثم bankCity، لكل البنوك",
              hints: ["بعد SELECT اكتب اسمَي العمودين وبينهما فاصلة.", "SELECT bankName, bankCity"],
            }),
          ],
        },
        {
          title: "اسم مستعار للعمود، وحساب بسيط",
          objective: "أن يعطي الطالب العمود اسمًا مستعارًا بـ AS، ويعرض نتيجة حساب بسيط في عمود.",
          keywords: ["AS", "Alias", "اسم مستعار"],
          blocks: [
            H("AS: اسم أوضح للعمود", 2),
            P("أسماء الأعمدة في الجدول طويلة أحيانًا. بالكلمة `AS` نعطي العمود **اسمًا مستعارًا** يظهر في النتيجة فقط. الجدول نفسه لا يتغيّر."),
            SQL("أسماء مستعارة", "SELECT PersonFirstName AS FirstName, PersonAge AS Age\nFROM Persons", { schema: false }),
            H("حساب في العمود"),
            P("بعد `SELECT` نستطيع أن نكتب **حسابًا**، لا اسم عمود فقط: `+` جمع، `-` طرح، `*` ضرب، `/` قسمة. والعلامة `+` بين نصّين **تلصقهما**."),
            SQL("العمر بعد سنة، والاسم الكامل", "SELECT PersonFirstName + N' ' + PersonLastName AS FullName,\n       PersonAge + 1 AS AgeNextYear\nFROM Persons", { schema: false }),
            REM("عمود الحساب بلا اسم", "العمود الذي فيه حساب لا اسم له في النتيجة. لذلك نعطيه دائمًا اسمًا بـ `AS`."),
            SQLTASK("مهمة: المبلغ مع الضريبة", {
              ask: "اعرض من جدول cheque: رقم الشيك chequeCode، والمبلغ chequeAmount، وعمودًا ثالثًا اسمه Half فيه نصف المبلغ (المبلغ مقسومًا على 2).",
              start: "SELECT chequeCode, chequeAmount\nFROM cheque",
              answer: "SELECT chequeCode, chequeAmount, chequeAmount / 2 AS Half\nFROM cheque",
              goal: "ثلاثة أعمدة: الرقم، المبلغ، ونصف المبلغ",
              uses: ["alias"],
              hints: ["القسمة تُكتب /", "أضف: , chequeAmount / 2 AS Half"],
            }),
          ],
        },
      ],
    },
    {
      title: "ترتيب النتيجة",
      pages: [
        {
          title: "ORDER BY",
          objective: "أن يرتّب الطالب نتيجة الاستعلام تصاعديًّا أو تنازليًّا، بعمود أو بعمودين.",
          keywords: ["ORDER BY", "ASC", "DESC", "ترتيب"],
          blocks: [
            H("ORDER BY: رتّب بحسب…", 2),
            P("بلا ترتيب، السجلّات تظهر كما هي محفوظة. بالكلمتين `ORDER BY` في **آخر** الاستعلام نرتّب النتيجة بحسب عمود."),
            TABLE(["نكتب", "المعنى", "مثال"], [
              ["`ORDER BY PersonAge`", "من الأصغر إلى الأكبر (تصاعدي). هذا هو الترتيب العادي", "26, 29, 32 …"],
              ["`ORDER BY PersonAge ASC`", "الشيء نفسه: `ASC` = تصاعدي", "26, 29, 32 …"],
              ["`ORDER BY PersonAge DESC`", "من الأكبر إلى الأصغر (تنازلي)", "61, 57, 41 …"],
            ], { caption: "اتجاه الترتيب", ltr: [0, 2] }),
            SQL("الأشخاص بحسب العمر", "SELECT PersonFirstName, PersonAge\nFROM Persons\nORDER BY PersonAge", { ask: "أضف DESC في آخر السطر الأخير وانظر كيف ينعكس الترتيب.", schema: false }),
            NOTE("أين يذهب الفارغ؟", "سجلّ `سامي` بلا عمر (`NULL` = لا قيمة). في الترتيب التصاعدي يظهر **أولًا**."),
            H("الترتيب بعمودين"),
            P("إذا تساوى سجلّان في العمود الأول، يُرتَّبان بحسب العمود الثاني. هنا: بحسب البلدة، وداخل البلدة الواحدة بحسب العمر من الأكبر."),
            SQL("بلدة ثم عمر", "SELECT PersonVillage, PersonFirstName, PersonAge\nFROM Persons\nORDER BY PersonVillage, PersonAge DESC", { schema: false }),
            SQLTASK("مهمة: الشيكات من الأكبر مبلغًا", {
              ask: "اعرض رقم الشيك chequeCode والمبلغ chequeAmount لكل الشيكات، من الأكبر مبلغًا إلى الأصغر. إذا تساوى مبلغان فبحسب رقم الشيك تصاعديًّا.",
              start: "SELECT chequeCode, chequeAmount\nFROM cheque",
              answer: "SELECT chequeCode, chequeAmount\nFROM cheque\nORDER BY chequeAmount DESC, chequeCode",
              ordered: true,
              goal: "الشيكات مرتّبة: المبلغ تنازليًّا ثم الرقم تصاعديًّا",
              uses: ["orderBy"],
              hints: ["ORDER BY تأتي في آخر الاستعلام.", "عمودان في ORDER BY وبينهما فاصلة؛ DESC بعد الأول فقط."],
            }),
          ],
        },
        {
          title: "TOP و DISTINCT",
          objective: "أن يعرض الطالب أول السجلّات فقط بـ TOP، ويحذف القيم المكرّرة بـ DISTINCT.",
          keywords: ["TOP", "DISTINCT", "تكرار"],
          blocks: [
            H("TOP: أول السجلّات فقط", 2),
            P("`TOP 5` بعد `SELECT` تعني: أعطني **أول خمسة سجلّات** فقط. مع `ORDER BY` تصير مفيدة جدًّا: «أكبر خمسة»، «أحدث ثلاثة»."),
            SQL("أكبر خمسة شيكات", "SELECT TOP 5 chequeCode, chequeAmount, chequeDate\nFROM cheque\nORDER BY chequeAmount DESC"),
            TIP("TOP بلا ORDER BY", "بلا ترتيب، «أول خمسة» لا معنى واضحًا لها. اكتب دائمًا `ORDER BY` مع `TOP`."),
            H("DISTINCT: بلا تكرار"),
            P("من أي بلدات الأشخاص؟ لو كتبنا `SELECT PersonVillage` تظهر `عرابة` مرتين. الكلمة `DISTINCT` بعد `SELECT` تعرض كل قيمة **مرة واحدة**."),
            SQL("البلدات، كل واحدة مرة", "SELECT DISTINCT PersonVillage\nFROM Persons", { ask: "احذف الكلمة DISTINCT وقارن عدد الصفوف.", schema: false }),
            SQLTASK("مهمة: أحدث ثلاثة شيكات", {
              ask: "اعرض رقم الشيك chequeCode وتاريخه chequeDate لأحدث ثلاثة شيكات (الأحدث أولًا). إذا تساوى تاريخان فبحسب رقم الشيك تصاعديًّا.",
              start: "SELECT chequeCode, chequeDate\nFROM cheque",
              answer: "SELECT TOP 3 chequeCode, chequeDate\nFROM cheque\nORDER BY chequeDate DESC, chequeCode",
              ordered: true,
              goal: "ثلاثة شيكات فقط: الأحدث أولًا",
              uses: ["top", "orderBy"],
              hints: ["الأحدث = أكبر تاريخ: رتّب بحسب chequeDate تنازليًّا.", "SELECT TOP 3 … ORDER BY chequeDate DESC, chequeCode"],
            }),
            SQLTASK("مهمة: من أي بنوك كُتبت الشيكات؟", {
              ask: "اعرض رموز البنوك bankCode التي تظهر في جدول cheque، كل رمز مرة واحدة.",
              start: "SELECT bankCode\nFROM cheque",
              answer: "SELECT DISTINCT bankCode\nFROM cheque",
              goal: "كل رمز بنك يظهر مرة واحدة",
              uses: ["distinct"],
              hints: ["كلمة واحدة بعد SELECT تحذف التكرار."],
            }),
          ],
        },
      ],
    },
    QUESTIONS([
      ORDER("رتّب كلمات الاستعلام بالترتيب الصحيح.", ["SELECT", "PersonFirstName", "FROM", "Persons", "ORDER BY PersonAge"], "SELECT ثم الأعمدة، ثم FROM واسم الجدول، وفي الآخر ORDER BY."),
      MC("ماذا تعني النجمة في: SELECT * FROM Banks ؟", ["أول سجلّ فقط", "*كل الأعمدة", "عدد السجلّات", "الترتيب التنازلي"], "* بعد SELECT تعني كل أعمدة الجدول."),
      MC("أي أمر يعرض الأشخاص من الأكبر عمرًا إلى الأصغر؟", ["SELECT * FROM Persons ORDER BY PersonAge", "*SELECT * FROM Persons ORDER BY PersonAge DESC", "SELECT * FROM Persons TOP PersonAge", "SELECT DESC * FROM Persons"], "DESC = تنازلي: من الأكبر إلى الأصغر."),
      MATCH("صِل كل كلمة بعملها.", [
        ["AS", "تعطي العمود اسمًا مستعارًا في النتيجة"],
        ["DISTINCT", "تعرض كل قيمة مرة واحدة"],
        ["TOP 3", "تعرض أول ثلاثة سجلّات"],
        ["ORDER BY", "ترتّب النتيجة"],
      ], "AS للاسم المستعار، DISTINCT لحذف التكرار، TOP لعدد السجلّات، ORDER BY للترتيب."),
      TF("الأمر SELECT مع AS يغيّر اسم العمود في الجدول نفسه.", false, "AS يغيّر الاسم في نتيجة الاستعلام فقط. الجدول لا يتغيّر."),
    ]),
  ],
};
