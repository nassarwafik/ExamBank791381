// Unit 8 — SQL 1.7: بناء الجداول CREATE TABLE
import { P, H, DEF, NOTE, TIP, REM, LIST, TABLE, CODE, SQL, SQLTASK, MC, MATCH, ORDER, TF, QUESTIONS } from "./dsl.mjs";

export default {
  n: 8,
  title: "1.7 بناء الجداول CREATE TABLE",
  short: "CREATE TABLE",
  description: "كيف نبني جدولًا: CREATE TABLE وأنواع الحقول، المفتاح الأساسي و IDENTITY، القيود NOT NULL و UNIQUE و CHECK و DEFAULT، والمفتاح الأجنبي وترتيب بناء الجداول.",
  lessons: [
    {
      title: "جدول جديد",
      pages: [
        {
          title: "CREATE TABLE",
          objective: "أن يكتب الطالب أمر CREATE TABLE لجدول فيه حقول من أنواع مختلفة ومفتاح أساسي.",
          keywords: ["CREATE TABLE", "PRIMARY KEY", "نوع البيانات"],
          blocks: [
            H("بناء جدول", 2),
            P("حتى الآن عملنا على جداول جاهزة. في مشروعك أنت تبني الجداول. الأمر `CREATE TABLE` يحدّد اسم الجدول، ولكل حقل: **اسمه** و**نوعه** و**قيوده**."),
            CODE(`
              CREATE TABLE اسم_الجدول (
                الحقل1  النوع  القيود,
                الحقل2  النوع  القيود,
                الحقل3  النوع
              )
            `),
            SQL("جدول البلدات", "CREATE TABLE Villages (\n  villageCode INT PRIMARY KEY,\n  villageName NVARCHAR(50) NOT NULL,\n  residents INT\n);\n\nINSERT INTO Villages (villageCode, villageName, residents)\nVALUES (1, N'عرابة', 27000),\n       (2, N'سخنين', 33000);\n\nSELECT * FROM Villages", { ask: "أضف حقلًا رابعًا للجدول: فاصلة بعد residents INT ثم سطر جديد: `district NVARCHAR(30)`" }),
            LIST([
              "بين كل حقل والذي بعده **فاصلة**. بعد الحقل الأخير **لا فاصلة**.",
              "`PRIMARY KEY` بعد نوع الحقل تجعله المفتاح الأساسي.",
              "`NVARCHAR(50)`: نص حتى 50 حرفًا. نص أطول **يُرفض**.",
              "أسماء الجداول والحقول بالإنجليزية، بلا مسافات: `villageName` لا `village name`.",
            ]),
            TABLE(["النوع", "متى نستعمله؟", "مثال"], [
              ["`INT`", "عدد صحيح: رمز، عمر، كمية", "`residents INT`"],
              ["`DECIMAL(10,2)`", "مبلغ أو قياس فيه كسر", "`price DECIMAL(10,2)`"],
              ["`NVARCHAR(n)`", "نص، وأيضًا «أرقام لا نحسب بها»: هوية، هاتف", "`phone NVARCHAR(10)`"],
              ["`DATE`", "تاريخ", "`birthDate DATE`"],
              ["`BIT`", "نعم / لا", "`isActive BIT`"],
            ], { caption: "تذكير بالأنواع", ltr: [0, 2] }),
            SQLTASK("مهمة: جدول الفروع", {
              ask: "ابنِ جدولًا اسمه Branches فيه ثلاثة حقول: branchCode عدد صحيح وهو المفتاح الأساسي، branchName نص حتى 40 حرفًا، openDate تاريخ. ثم أضف إليه فرعًا: الرمز 1، الاسم «فرع عرابة»، التاريخ 2020-09-01.",
              start: "CREATE TABLE Branches (\n  branchCode INT PRIMARY KEY\n)",
              answer: "CREATE TABLE Branches (\n  branchCode INT PRIMARY KEY,\n  branchName NVARCHAR(40),\n  openDate DATE\n);\n\nINSERT INTO Branches (branchCode, branchName, openDate)\nVALUES (1, N'فرع عرابة', '2020-09-01')",
              table: "Branches",
              goal: "الجدول Branches بثلاثة حقول، وفيه الفرع 1",
              uses: ["create", "insert"],
              hints: ["بعد كل حقل فاصلة، إلا الأخير.", "بعد قوس الإغلاق الأخير اكتب فاصلة منقوطة `;` ثم أمر INSERT INTO Branches …"],
            }),
          ],
        },
      ],
    },
    {
      title: "القيود",
      pages: [
        {
          title: "NOT NULL و UNIQUE و DEFAULT",
          objective: "أن يستعمل الطالب القيود NOT NULL و UNIQUE و DEFAULT في بناء جدول.",
          keywords: ["NOT NULL", "UNIQUE", "DEFAULT", "قيد", "Constraint"],
          blocks: [
            H("القيود: قواعد يفرضها الجدول", 2),
            DEF("القيد (Constraint)", "**قاعدة** نكتبها عند بناء الجدول، وقاعدة البيانات **تفرضها دائمًا**: ترفض أي سجلّ يخالفها. القاعدة التي في الكتاب فقط لا تحمي المعطيات؛ القاعدة التي في `CREATE TABLE` تحميها."),
            TABLE(["القيد", "ماذا يفرض؟", "مثال"], [
              ["`PRIMARY KEY`", "القيمة لا تتكرّر ولا تكون فارغة", "`clientID INT PRIMARY KEY`"],
              ["`NOT NULL`", "الحقل لا يُترك فارغًا", "`fullName NVARCHAR(50) NOT NULL`"],
              ["`UNIQUE`", "القيمة لا تتكرّر (والحقل ليس المفتاح الأساسي)", "`email VARCHAR(60) UNIQUE`"],
              ["`DEFAULT`", "قيمة تُكتب وحدها إذا لم نعطِ قيمة", "`isActive BIT DEFAULT 1`"],
              ["`CHECK`", "شرط يجب أن يتحقّق في كل سجلّ", "`CHECK (age >= 18)`"],
            ], { caption: "القيود الخمسة", ltr: [0, 2] }),
            SQL("جدول زبائن بقيود", "CREATE TABLE Clients (\n  clientID INT PRIMARY KEY,\n  fullName NVARCHAR(50) NOT NULL,\n  email VARCHAR(60) UNIQUE,\n  isActive BIT DEFAULT 1\n);\n\nINSERT INTO Clients (clientID, fullName, email)\nVALUES (1, N'ليلى ياسين', 'layla@example.com');\n\nSELECT * FROM Clients", { ask: "لاحظ: لم نكتب قيمة لـ isActive فأخذ القيمة الافتراضية 1.", schema: false }),
            P("جرّب أن تخالف قيدًا. هنا زبون ثانٍ بالبريد الإلكتروني نفسه: `UNIQUE` يرفضه."),
            SQL("خطأ مقصود: بريد مكرّر", "CREATE TABLE Clients (\n  clientID INT PRIMARY KEY,\n  fullName NVARCHAR(50) NOT NULL,\n  email VARCHAR(60) UNIQUE\n);\n\nINSERT INTO Clients VALUES (1, N'ليلى ياسين', 'layla@example.com');\nINSERT INTO Clients VALUES (2, N'رامي عواد', 'layla@example.com')", { broken: true, ask: "أصلحه: أعطِ رامي بريدًا آخر.", schema: false }),
            SQLTASK("مهمة: اجعل قاعدة البيانات ترفض", {
              ask: "الجدول Clients مبنيّ في المحرّر. اكتب تحته أمر INSERT يحاول إضافة زبون رقمه 5 بلا اسم (اكتب NULL مكان الاسم). يجب أن ترفضه قاعدة البيانات بسبب NOT NULL.",
              start: "CREATE TABLE Clients (\n  clientID INT PRIMARY KEY,\n  fullName NVARCHAR(50) NOT NULL\n);\n",
              answer: "CREATE TABLE Clients (\n  clientID INT PRIMARY KEY,\n  fullName NVARCHAR(50) NOT NULL\n);\n\nINSERT INTO Clients (clientID, fullName) VALUES (5, NULL)",
              refused: "لا يقبل NULL",
              goal: "قاعدة البيانات ترفض الأمر: الحقل fullName لا يقبل NULL",
              hints: ["`INSERT INTO Clients (clientID, fullName) VALUES (…, …)`", "مكان الاسم اكتب NULL بلا اقتباس."],
              schema: false,
            }),
          ],
        },
        {
          title: "CHECK و IDENTITY",
          objective: "أن يكتب الطالب شرط CHECK، ويستعمل `IDENTITY(1,1)` لترقيم السجلّات تلقائيًّا.",
          keywords: ["CHECK", "IDENTITY", "ترقيم تلقائي"],
          blocks: [
            H("CHECK: شرط على القيمة", 2),
            P("في كتاب المشروع تكتب قواعد مثل «العمر 18 أو أكثر» و«المبلغ أكبر من صفر». `CHECK` يجعل القاعدة **حقيقية**: قاعدة البيانات ترفض ما يخالفها."),
            SQL("مبلغ موجب، وطريقة دفع من قائمة", "CREATE TABLE Payments (\n  paymentID INT PRIMARY KEY,\n  amount DECIMAL(10,2) NOT NULL CHECK (amount > 0),\n  method NVARCHAR(10) CHECK (method IN (N'نقدًا', N'شيك', N'بطاقة'))\n);\n\nINSERT INTO Payments VALUES (1, 250, N'شيك');\n\nSELECT * FROM Payments", { ask: "غيّر 250 إلى `-5`، أو «شيك» إلى «دَين»، وانظر الرفض.", schema: false }),
            H("IDENTITY: رقم تلقائي"),
            DEF("`IDENTITY(1,1)`", "قاعدة البيانات **تعطي الرقم وحدها**: تبدأ من `1` وتزيد `1` مع كل سجلّ جديد. نستعمله للمفتاح الأساسي عندما لا يوجد رقم طبيعي (مثل رقم الهوية). في `INSERT` **لا نكتب** هذا الحقل."),
            SQL("أرقام تلقائية", "CREATE TABLE Notes (\n  noteID INT IDENTITY(1,1) PRIMARY KEY,\n  noteText NVARCHAR(100) NOT NULL\n);\n\nINSERT INTO Notes (noteText) VALUES (N'اتّصل بالبنك');\nINSERT INTO Notes (noteText) VALUES (N'شيك جديد للمحامي');\nINSERT INTO Notes (noteText) VALUES (N'راجع الحساب');\n\nSELECT * FROM Notes", { schema: false }),
            NOTE("الرقم لا يعود", "إذا حذفنا السجلّ رقم 3 ثم أضفنا سجلًّا جديدًا، يأخذ الرقم **4** لا 3. رقم `IDENTITY` لا يُستعمل مرتين. وجود «فراغات» في الأرقام طبيعي."),
            SQLTASK("مهمة: جدول المنتجات", {
              ask: "ابنِ جدولًا Products: productID عدد صحيح تلقائي `IDENTITY(1,1)` وهو المفتاح الأساسي؛ productName نص حتى 40 حرفًا ولا يكون فارغًا؛ price من النوع `DECIMAL(8,2)` مع شرط أن يكون أكبر من 0. ثم أضف منتجين: «دفتر» بسعر 12.50 و«قلم» بسعر 4.",
              start: "CREATE TABLE Products (\n  productID INT IDENTITY(1,1) PRIMARY KEY\n)",
              answer: "CREATE TABLE Products (\n  productID INT IDENTITY(1,1) PRIMARY KEY,\n  productName NVARCHAR(40) NOT NULL,\n  price DECIMAL(8,2) CHECK (price > 0)\n);\n\nINSERT INTO Products (productName, price) VALUES (N'دفتر', 12.50);\nINSERT INTO Products (productName, price) VALUES (N'قلم', 4)",
              table: "Products",
              goal: "الجدول Products وفيه المنتجان برقمين تلقائيين 1 و 2",
              uses: ["create"],
              hints: ["في INSERT لا تكتب productID: قاعدة البيانات تعطيه.", "`INSERT INTO Products (productName, price) VALUES (N'دفتر', 12.50)`"],
              schema: false,
            }),
          ],
        },
      ],
    },
    {
      title: "المفتاح الأجنبي",
      pages: [
        {
          title: "FOREIGN KEY وترتيب البناء",
          objective: "أن يبني الطالب جدولًا فيه مفتاح أجنبي يشير إلى جدول آخر، ويرتّب بناء الجداول وحذفها.",
          keywords: ["FOREIGN KEY", "REFERENCES", "DROP TABLE"],
          blocks: [
            H("ربط الجدول الجديد بجدول موجود", 2),
            P("نريد جدولًا لحسابات البنك: لكل حساب **صاحب** (من `Persons`) و**بنك** (من `Banks`). نكتب بعد نوع الحقل: `FOREIGN KEY REFERENCES` ثم الجدول والحقل الذي يشير إليه."),
            SQL("جدول الحسابات", "CREATE TABLE Accounts (\n  accountNumber NVARCHAR(12) PRIMARY KEY,\n  PersonID NVARCHAR(9) NOT NULL FOREIGN KEY REFERENCES Persons(PersonID),\n  bankCode INT NOT NULL FOREIGN KEY REFERENCES Banks(bankCode),\n  openDate DATE\n);\n\nINSERT INTO Accounts VALUES ('100-2345', '066214454', 10, '2019-05-01');\n\nSELECT * FROM Accounts", { ask: "غيّر رمز البنك 10 إلى 77 (غير موجود) وانظر الرفض." }),
            LIST([
              "نوع المفتاح الأجنبي **مثل نوع** المفتاح الذي يشير إليه: `PersonID` من النوع `NVARCHAR(9)` في الجدولين.",
              "الجدول المشار إليه يجب أن يكون **مبنيًّا من قبل**: نبني `Persons` و `Banks` ثم `Accounts`.",
              "الحقل المشار إليه يجب أن يكون **مفتاحًا أساسيًّا** (أو `UNIQUE`) في جدوله.",
            ]),
            DEF("ترتيب البناء", "**الأب قبل الابن**: الجدول الذي يُشار إليه أولًا، ثم الجدول الذي فيه المفتاح الأجنبي. في ChequeDB: `WorkKinds` و `Banks` و `Persons`، ثم `business`، ثم `cheque`."),
            H("DROP TABLE: حذف جدول كامل"),
            P("`DROP TABLE` يحذف الجدول **مع كل سجلّاته**. وترتيب الحذف **عكس** ترتيب البناء: الابن ثم الأب. قاعدة البيانات ترفض حذف جدول يشير إليه جدول آخر:"),
            SQL("خطأ مقصود: حذف جدول يُشار إليه", "DROP TABLE Persons", { broken: true, ask: "الجدول cheque يشير إلى Persons. جرّب بدلًا منه: DROP TABLE cheque" }),
            TIP("DELETE أم DROP؟", "`DELETE FROM cheque` يحذف **السجلّات** ويبقى الجدول فارغًا. `DROP TABLE cheque` يحذف **الجدول نفسه**."),
            SQLTASK("مهمة: جدول هواتف الأشخاص", {
              ask: "ابنِ جدولًا Phones: phoneNumber نص حتى 10 أحرف وهو المفتاح الأساسي؛ PersonID نص حتى 9 أحرف، لا يكون فارغًا، وهو مفتاح أجنبي يشير إلى `Persons(PersonID)`. ثم أضف الهاتف 0501234567 للشخص 066214454.",
              start: "CREATE TABLE Phones (\n  phoneNumber NVARCHAR(10) PRIMARY KEY\n)",
              answer: "CREATE TABLE Phones (\n  phoneNumber NVARCHAR(10) PRIMARY KEY,\n  PersonID NVARCHAR(9) NOT NULL FOREIGN KEY REFERENCES Persons(PersonID)\n);\n\nINSERT INTO Phones (phoneNumber, PersonID) VALUES ('0501234567', '066214454')",
              table: "Phones",
              goal: "الجدول Phones وفيه هاتف واحد للشخص 066214454",
              uses: ["create", "insert"],
              hints: ["بعد النوع: `NOT NULL FOREIGN KEY REFERENCES Persons(PersonID)`", "رقم الهاتف نص: بين علامتَي اقتباس، حتى لا يضيع الصفر."],
            }),
          ],
        },
      ],
    },
    QUESTIONS([
      MATCH("صِل كل قيد بما يفرضه.", [
        ["NOT NULL", "الحقل لا يُترك فارغًا"],
        ["UNIQUE", "القيمة لا تتكرّر"],
        ["CHECK", "شرط يجب أن يتحقّق في كل سجلّ"],
        ["DEFAULT", "قيمة تُكتب وحدها إذا لم نعطِ قيمة"],
      ], "NOT NULL يمنع الفارغ، UNIQUE يمنع التكرار، CHECK يفرض شرطًا، DEFAULT يعطي قيمة افتراضية."),
      MC("ماذا يعني `IDENTITY(1,1)` في تعريف حقل؟", ["الحقل يقبل القيمة 1 فقط", "*رقم تلقائي يبدأ من 1 ويزيد 1 مع كل سجلّ", "الحقل مفتاح أجنبي", "الحقل لا يتكرّر مرتين"], "العدد الأول نقطة البداية، والثاني مقدار الزيادة."),
      ORDER("رتّب بناء جداول ChequeDB (الأب قبل الابن).", ["CREATE TABLE WorkKinds", "CREATE TABLE business", "CREATE TABLE cheque"], "business يشير إلى WorkKinds، و cheque يشير إلى business: الأب دائمًا أولًا."),
      MC("في الكتاب كتبتَ: «العمر 18 أو أكثر». كيف تجعل قاعدة البيانات تفرض ذلك؟", ["أكتبها في تعليق", "*`CHECK (age >= 18)`", "DEFAULT 18", "NOT NULL"], "CHECK هو القيد الذي يفرض شرطًا على القيمة."),
      TF("DROP TABLE cheque يحذف سجلّات الجدول فقط ويبقى الجدول فارغًا.", false, "DROP TABLE يحذف الجدول نفسه. الذي يحذف السجلّات فقط هو DELETE FROM."),
    ]),
  ],
};
