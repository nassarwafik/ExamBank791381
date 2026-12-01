import { iso, type EditorTemplate } from "./types";

// WL-T (docs/enterprise-883589-web-languages-plan.md §16) — ready SQL scripts on the training database «ChequeDB» (WorkKinds, Banks,
// Persons, business, cheque). Each runs at once in the teaching engine on a FRESH copy of the database, so an INSERT, UPDATE or
// DELETE never breaks anything: the learner sees the result, changes a value, and sees the new result. Every script is proven by
// webLabTemplates.wl.test.tsx to run without a mistake (and to return something), except the one marked `mistake`, which the
// database must refuse.
const G = {
  query: "استعلام وعرض",
  compute: "حساب وعدّ",
  join: "ربط جداول",
  param: "مع بارامتر (متغيّر)",
  change: "إضافة وتعديل وحذف",
  create: "إنشاء جدول",
} as const;

export const SQL_TEMPLATES: readonly EditorTemplate[] = Object.freeze([
  // ── استعلام وعرض ──
  { id: "all-persons", group: G.query, title: "كل الأشخاص", note: iso("`SELECT *` يعرض كل الأعمدة وكل الصفوف."), text: `-- كل الأعمدة (*) وكل الصفوف من الجدول Persons
SELECT *
FROM Persons;` },
  { id: "columns-order", group: G.query, title: "أعمدة مختارة ومرتّبة", note: "اختيار أعمدة، أسماء عربية للأعمدة (AS)، وترتيب حسب العمر.", text: `-- أعمدة مختارة فقط، بأسماء عربية، مرتّبة من الأكبر سنًّا
SELECT PersonFirstName AS [الاسم], PersonLastName AS [العائلة], PersonAge AS [العمر]
FROM Persons
ORDER BY PersonAge DESC;` },
  { id: "where", group: G.query, title: "شرط بسيط (WHERE)", note: "الأشخاص من بلدة معيّنة فقط.", text: `-- WHERE تُبقي الصفوف التي يتحقّق فيها الشرط
SELECT PersonFirstName, PersonLastName, PersonVillage
FROM Persons
WHERE PersonVillage = N'عرابة';` },
  { id: "and-or", group: G.query, title: "شرطان معًا (AND)", note: "شيكات كبيرة لم تُسدَّد بعد.", text: `-- AND: يجب أن يتحقّق الشرطان معًا
SELECT chequeCode, chequeDate, chequeAmount, repay
FROM cheque
WHERE chequeAmount >= 10000 AND repay = 0
ORDER BY chequeAmount DESC;` },
  { id: "like", group: G.query, title: "بحث في النص (LIKE)", note: "الأسماء التي تبدأ بحرف الميم.", text: `-- % تعني «أيّ نصّ بعدها»: الاسم يبدأ بـ م
SELECT PersonFirstName, PersonLastName
FROM Persons
WHERE PersonFirstName LIKE N'م%';` },
  { id: "between", group: G.query, title: "مجال قيم (BETWEEN)", note: "الشيكات بين 1000 و 5000.", text: `-- BETWEEN تشمل الحدّين
SELECT chequeCode, chequeAmount, chequeDate
FROM cheque
WHERE chequeAmount BETWEEN 1000 AND 5000
ORDER BY chequeAmount;` },
  { id: "in-list", group: G.query, title: "قائمة قيم (IN)", note: "الأشخاص من سخنين أو طمرة.", text: `-- IN: بدل كتابة شرطين بينهما «أو»
SELECT PersonFirstName, PersonLastName, PersonVillage
FROM Persons
WHERE PersonVillage IN (N'سخنين', N'طمرة');` },
  { id: "top", group: G.query, title: "أكبر خمسة شيكات (TOP)", note: "TOP مع ORDER BY … DESC.", text: `-- رتّب من الأكبر، ثم خذ أوّل خمسة صفوف
SELECT TOP 5 chequeCode, chequeAmount, chequeDate
FROM cheque
ORDER BY chequeAmount DESC;` },
  { id: "distinct", group: G.query, title: "قيم بلا تكرار (DISTINCT)", note: "البلدات التي جاء منها الأشخاص، كلّ بلدة مرّة واحدة.", text: `SELECT DISTINCT PersonVillage
FROM Persons
ORDER BY PersonVillage;` },
  { id: "is-null", group: G.query, title: "قيمة مجهولة (IS NULL)", note: "الأشخاص الذين لم يُسجَّل عمرهم.", text: `-- NULL تعني «لا قيمة»: تُفحص بـ IS NULL وليس بـ =
SELECT PersonID, PersonFirstName, PersonLastName, PersonAge
FROM Persons
WHERE PersonAge IS NULL;` },

  // ── حساب وعدّ ──
  { id: "count-all", group: G.compute, title: "عدد كل الشيكات", note: iso("`COUNT(*)` يعدّ الصفوف."), text: `SELECT COUNT(*) AS [عدد الشيكات]
FROM cheque;` },
  { id: "count-where", group: G.compute, title: "عدد السجلات التي تحقّق شرطًا", note: "كم شيكًا لم يُسدَّد؟", text: `-- WHERE: تختار الصفوف أوّلًا
-- COUNT: تعدّ الصفوف المختارة
SELECT COUNT(*) AS [شيكات لم تُسدَّد]
FROM cheque
WHERE repay = 0;` },
  { id: "sum-avg", group: G.compute, title: "مجموع ومعدّل وأكبر وأصغر", note: "SUM و AVG و MAX و MIN في استعلام واحد.", text: `SELECT SUM(chequeAmount) AS [المجموع],
       AVG(chequeAmount) AS [المعدّل],
       MAX(chequeAmount) AS [الأكبر],
       MIN(chequeAmount) AS [الأصغر]
FROM cheque;` },
  { id: "computed", group: G.compute, title: "عمود محسوب", note: "المبلغ مع ضريبة 17%، مقرّبًا لخانتين، للشيكات فوق 15000.", text: `-- عمود جديد يُحسب لكل صف، ولا يُخزَّن في الجدول
SELECT chequeCode, chequeAmount,
       ROUND(chequeAmount * 1.17, 2) AS [مع الضريبة]
FROM cheque
WHERE chequeAmount > 15000;` },
  { id: "group-by", group: G.compute, title: "تجميع حسب البلدة (GROUP BY)", note: "عدد الأشخاص ومعدّل أعمارهم في كل بلدة.", text: `-- صف واحد لكل بلدة
SELECT PersonVillage AS [البلدة], COUNT(*) AS [العدد], AVG(PersonAge) AS [معدّل العمر]
FROM Persons
GROUP BY PersonVillage
ORDER BY COUNT(*) DESC;` },
  { id: "having", group: G.compute, title: "شرط على المجموعة (HAVING)", note: "الأشخاص الذين مجموع شيكاتهم أكثر من 50000.", text: `-- WHERE: تفحص الصفوف قبل التجميع
-- HAVING: تفحص المجموعات بعد التجميع
SELECT PersonID, COUNT(*) AS [عدد الشيكات], SUM(chequeAmount) AS [المجموع]
FROM cheque
GROUP BY PersonID
HAVING SUM(chequeAmount) > 50000
ORDER BY SUM(chequeAmount) DESC;` },
  { id: "by-year", group: G.compute, title: "مجموع كل سنة (YEAR)", note: "دالّة التاريخ YEAR مع GROUP BY.", text: `SELECT YEAR(chequeDate) AS [السنة], COUNT(*) AS [عدد الشيكات], SUM(chequeAmount) AS [المجموع]
FROM cheque
GROUP BY YEAR(chequeDate)
ORDER BY YEAR(chequeDate);` },

  // ── ربط جداول ──
  { id: "join-two", group: G.join, title: "الشيك واسم البنك", note: "INNER JOIN بين cheque و Banks عبر bankCode.", text: `-- ON تقول كيف يرتبط الجدولان: المفتاح الأجنبي = المفتاح الأساسي
SELECT c.chequeCode, c.chequeAmount, b.bankName, b.bankCity
FROM cheque AS c
INNER JOIN Banks AS b ON c.bankCode = b.bankCode
WHERE c.chequeAmount > 10000;` },
  { id: "join-three", group: G.join, title: "ثلاثة جداول معًا", note: "صاحب الشيك، البنك، والمصلحة التي كُتب لها، للشيكات منذ 2025-06-01.", text: `SELECT p.PersonFirstName + N' ' + p.PersonLastName AS [صاحب الشيك],
       b.bankName AS [البنك], bs.nameOwner AS [المصلحة], c.chequeAmount AS [المبلغ]
FROM cheque AS c
INNER JOIN Persons AS p ON c.PersonID = p.PersonID
INNER JOIN Banks AS b ON c.bankCode = b.bankCode
INNER JOIN business AS bs ON c.businessCode = bs.businessCode
WHERE c.chequeDate >= '2025-06-01'
ORDER BY c.chequeDate;` },
  { id: "join-group", group: G.join, title: "ربط وتجميع", note: "عدد الشيكات ومجموعها في كل بنك، باسم البنك.", text: `SELECT b.bankName AS [البنك], COUNT(*) AS [عدد الشيكات], SUM(c.chequeAmount) AS [المجموع]
FROM cheque AS c
INNER JOIN Banks AS b ON c.bankCode = b.bankCode
GROUP BY b.bankName
ORDER BY SUM(c.chequeAmount) DESC;` },
  { id: "left-join", group: G.join, title: "كل أنواع العمل، حتى بلا مصالح (LEFT JOIN)", note: "LEFT JOIN يُبقي كل صفوف الجدول المكتوب أوّلًا (WorkKinds).", text: `-- نوع عمل بلا مصلحة يظهر بعدد 0
SELECT w.kindName AS [نوع العمل], COUNT(bs.businessCode) AS [عدد المصالح]
FROM WorkKinds AS w
LEFT JOIN business AS bs ON bs.kindCode = w.kindCode
GROUP BY w.kindName
ORDER BY COUNT(bs.businessCode) DESC;` },

  // ── مع بارامتر ──
  { id: "param-village", group: G.param, title: "أشخاص بلدة يختارها المتغيّر", note: iso("غيّر قيمة `@village` وشاهد النتيجة تتغيّر."), text: `-- DECLARE يعرّف متغيّرًا. غيّر القيمة بين علامتي الاقتباس
DECLARE @village NVARCHAR(50) = N'سخنين';

SELECT PersonFirstName, PersonLastName, PersonAge
FROM Persons
WHERE PersonVillage = @village;` },
  { id: "param-min", group: G.param, title: "عدد ومجموع شيكات فوق حدّ", note: iso("متغيّر رقمي `@min` في الشرط."), text: `DECLARE @min DECIMAL(10,2) = 5000;

SELECT COUNT(*) AS [العدد], SUM(chequeAmount) AS [المجموع]
FROM cheque
WHERE chequeAmount > @min;` },
  { id: "param-person", group: G.param, title: "شيكات شخص واحد", note: iso("رقم الشخص في المتغيّر `@id`."), text: `DECLARE @id NVARCHAR(9) = '066214454';

SELECT chequeCode, chequeDate, chequeAmount, repay
FROM cheque
WHERE PersonID = @id
ORDER BY chequeDate;

SELECT COUNT(*) AS [عدد الشيكات], SUM(chequeAmount) AS [المجموع]
FROM cheque
WHERE PersonID = @id;` },
  { id: "param-year", group: G.param, title: "كل شهر في سنة يختارها المتغيّر", note: iso("YEAR و MONTH مع `@year`."), text: `DECLARE @year INT = 2024;

SELECT MONTH(chequeDate) AS [الشهر], COUNT(*) AS [العدد], SUM(chequeAmount) AS [المجموع]
FROM cheque
WHERE YEAR(chequeDate) = @year
GROUP BY MONTH(chequeDate)
ORDER BY MONTH(chequeDate);` },
  { id: "param-print", group: G.param, title: "حساب في متغيّر وعرضه (SET و PRINT)", note: "SET يغيّر قيمة المتغيّر، PRINT يكتب رسالة.", text: `DECLARE @rate DECIMAL(5,2) = 0.17;
DECLARE @amount DECIMAL(10,2) = 2500;
SET @amount = @amount + @amount * @rate;
PRINT N'المبلغ مع الضريبة:';
SELECT @amount AS [المبلغ مع الضريبة];` },

  // ── إضافة وتعديل وحذف ──
  { id: "insert-bank", group: G.change, title: "إضافة بنك (INSERT)", note: "يُضاف صف، ثم يظهر الجدول بعد التنفيذ.", text: `-- قاعدة البيانات تبدأ من جديد مع كل تغيير، فجرّب بلا خوف
INSERT INTO Banks (bankCode, bankName, bankCity)
VALUES (31, N'البنك الدولي', N'كفر كنا');

SELECT * FROM Banks;` },
  { id: "insert-person", group: G.change, title: "إضافة شخص وشيك له", note: "INSERT في جدولين: الشيك يشير إلى الشخص الجديد.", text: `INSERT INTO Persons (PersonID, PersonFirstName, PersonLastName, PersonAge, PersonVillage)
VALUES ('123456780', N'هالة', N'نصّار', 27, N'عرابة');

INSERT INTO cheque (chequeCode, chequeDate, chequeAmount, repay, PersonID, businessCode, bankCode)
VALUES ('9000001', '2025-12-30', 750.00, 0, '123456780', 6, 12);

SELECT * FROM cheque WHERE PersonID = '123456780';` },
  { id: "update", group: G.change, title: "تسديد شيكات (UPDATE)", note: "UPDATE … SET … WHERE: الشرط يحدّد أيّ الصفوف تتغيّر.", text: `-- بلا WHERE يتغيّر كل الجدول! انتبه دائمًا للشرط
UPDATE cheque
SET repay = 1
WHERE repay = 0 AND chequeAmount < 1000;

SELECT COUNT(*) AS [ما زالت غير مسدَّدة]
FROM cheque
WHERE repay = 0;` },
  { id: "update-param", group: G.change, title: "رفع المبالغ بنسبة (UPDATE مع متغيّر)", note: iso("زيادة مبالغ شيكات بنك واحد بنسبة `@pct`."), text: `DECLARE @pct DECIMAL(5,2) = 10;
DECLARE @bank INT = 46;

UPDATE cheque
SET chequeAmount = ROUND(chequeAmount * (1 + @pct / 100), 2)
WHERE bankCode = @bank;

SELECT chequeCode, chequeAmount
FROM cheque
WHERE bankCode = @bank;` },
  { id: "delete", group: G.change, title: "حذف صفوف (DELETE)", note: "حذف شيكات سنة 2023، ثم عدّ الباقي.", text: `-- مثل UPDATE: الشرط يحدّد ما يُحذف
DELETE FROM cheque
WHERE YEAR(chequeDate) = 2023;

SELECT COUNT(*) AS [الشيكات الباقية]
FROM cheque;` },
  { id: "delete-fk", group: G.change, title: "حذف يرفضه المفتاح الأجنبي", note: "بنك له شيكات لا يُحذف: هكذا تحمي العلاقات البيانات.", mistake: true, text: `-- هذا الأمر يُرفض عن قصد: في الجدول cheque شيكات تشير إلى البنك 10.
-- احذف شيكات البنك أوّلًا (أزل -- من السطر التالي)، فيُقبل حذف البنك:
-- DELETE FROM cheque WHERE bankCode = 10;
DELETE FROM Banks
WHERE bankCode = 10;` },

  // ── إنشاء جدول ──
  { id: "create-table", group: G.create, title: "جدول جديد ومعطياته", note: "CREATE TABLE بمفتاح أساسي ومفتاح أجنبي، ثم INSERT و SELECT.", text: `CREATE TABLE Employees (
  empId INT PRIMARY KEY,
  empName NVARCHAR(50) NOT NULL,
  salary DECIMAL(10,2),
  bankCode INT FOREIGN KEY REFERENCES Banks(bankCode)
);

INSERT INTO Employees VALUES (1, N'سلمى', 9500, 10);
INSERT INTO Employees VALUES (2, N'كريم', 8700, 12);
INSERT INTO Employees VALUES (3, N'نور', 11200, 10);

SELECT e.empName, e.salary, b.bankName
FROM Employees AS e
INNER JOIN Banks AS b ON e.bankCode = b.bankCode;` },
] as EditorTemplate[]);
