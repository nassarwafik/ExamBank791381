// WL (docs/enterprise-883589-web-languages-plan.md §7.5) — the teaching SQL engine is proven three ways:
//   1. the training database builds from its committed script, and the script is exactly what the generator writes;
//   2. DIFFERENTIAL: on the part of SQL where SQL Server and SQLite agree, every query gives the same rows as a real SQLite
//      (node:sqlite, test only) loaded with the same data;
//   3. GOLDEN: where SQL Server differs from SQLite, or refuses, the engine does what SQL Server does — with the Arabic message.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { CHEQUE_DB_SCRIPT } from "./chequeDb";
import { freshChequeDb } from "./chequeDb.build";
import { cloneDatabase, createDatabase, describeDatabase, parseDate, runScript, tableSnapshot, type Raw, type StatementResult } from "./engine";
import { parseScript, tokenize } from "./parser";
// @ts-expect-error — plain ESM authoring tool; untyped on purpose.
import { render, buildData, passesIdCheck } from "../../../../scripts/web-course/cheque-db.mjs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const rowsOf = (r: StatementResult | undefined) => { if (!r || r.kind !== "rows") throw new Error("not a row result: " + JSON.stringify(r)); return r; };
const q = (sql: string, db = freshChequeDb()) => { const r = runScript(db, sql); if (r.error) throw new Error(r.error.message); return rowsOf(r.results[r.results.length - 1]); };
const err = (sql: string, db = freshChequeDb()) => { const r = runScript(db, sql); return r.error?.message ?? ""; };

describe("ChequeDB — the training database", () => {
  it("the committed script is exactly what the generator writes", () => {
    expect(readFileSync(fileURLToPath(new URL("./chequeDb.ts", import.meta.url)), "utf8")).toBe(render());
  });
  it("builds five tables with their keys and rows", () => {
    const info = describeDatabase(freshChequeDb());
    expect(info.map(t => [t.name, t.rowCount])).toEqual([["WorkKinds", 9], ["Banks", 6], ["Persons", 10], ["business", 30], ["cheque", 220]]);
    const cheque = info.find(t => t.name === "cheque")!;
    expect(cheque.columns.filter(c => c.primaryKey).map(c => c.name)).toEqual(["chequeCode"]);
    expect(cheque.columns.filter(c => c.references).map(c => c.references)).toEqual(["Persons.PersonID", "business.businessCode", "Banks.bankCode"]);
    expect(info.find(t => t.name === "business")!.columns.find(c => c.name === "kindCode")!.references).toBe("WorkKinds.kindCode");
  });
  it("holds invented rows only: no identity number passes the check digit, and the shape fits the lessons", () => {
    const d = buildData();
    for (const p of d.Persons) { expect(p.PersonID).toMatch(/^\d{9}$/); expect(passesIdCheck(p.PersonID), p.PersonID).toBe(false); }
    expect(d.Persons.some((p: { PersonID: string }) => p.PersonID.startsWith("0"))).toBe(true);            // «why is the identity number text?»
    expect(d.Persons.filter((p: { PersonAge: number | null }) => p.PersonAge === null).length).toBe(1);   // IS NULL
    expect(d.cheque.filter((c: { bankCode: number | null }) => c.bankCode === null).length).toBeGreaterThan(2);
    expect(d.cheque.filter((c: { repay: number }) => c.repay === 0).length).toBeGreaterThan(10);
    // LEFT JOIN has something to show: a person, a business, a bank and a kind of work with nothing pointing at them
    expect(q("SELECT COUNT(*) FROM Persons p LEFT JOIN cheque c ON c.PersonID = p.PersonID WHERE c.chequeCode IS NULL").raw[0][0]).toBe(1);
    expect(q("SELECT COUNT(*) FROM business b LEFT JOIN cheque c ON c.businessCode = b.businessCode WHERE c.chequeCode IS NULL").raw[0][0]).toBe(2);
    expect(q("SELECT bankName FROM Banks b LEFT JOIN cheque c ON c.bankCode = b.bankCode WHERE c.chequeCode IS NULL").rows).toEqual([["بنك مزراحي طفحوت"]]);
    expect(q("SELECT kindName FROM WorkKinds w LEFT JOIN business b ON b.kindCode = w.kindCode WHERE b.businessCode IS NULL").rows).toEqual([["تأمين"]]);
  });
  it("every editor gets its own copy", () => {
    const a = freshChequeDb(), b = freshChequeDb();
    runScript(a, "DELETE FROM cheque");
    expect(tableSnapshot(a, "cheque")!.total).toBe(0);
    expect(tableSnapshot(b, "cheque")!.total).toBe(220);
    expect(tableSnapshot(cloneDatabase(b), "CHEQUE")!.total).toBe(220);
  });
});

// ── differential: the same rows as a real SQLite ────────────────────────────────────────────────────────────────────
const QUERIES = [
  "SELECT * FROM Persons",
  "SELECT PersonFirstName, PersonAge FROM Persons WHERE PersonAge > 35",
  "SELECT PersonFirstName FROM Persons WHERE PersonAge >= 30 AND PersonAge <= 40",
  "SELECT PersonFirstName FROM Persons WHERE PersonAge BETWEEN 30 AND 40",
  "SELECT PersonFirstName FROM Persons WHERE PersonAge NOT BETWEEN 30 AND 40",
  "SELECT PersonFirstName FROM Persons WHERE PersonAge IS NULL",
  "SELECT PersonFirstName FROM Persons WHERE PersonAge IS NOT NULL",
  "SELECT PersonFirstName FROM Persons WHERE NOT PersonAge > 30",
  "SELECT PersonFirstName FROM Persons WHERE PersonAge > 30 OR PersonVillage = N'عرابة'",
  "SELECT PersonFirstName FROM Persons WHERE PersonAge <> 34",
  "SELECT PersonFirstName FROM Persons WHERE PersonVillage IN (N'عرابة', N'سخنين')",
  "SELECT PersonFirstName FROM Persons WHERE PersonVillage NOT IN (N'عرابة', N'سخنين')",
  "SELECT PersonFirstName FROM Persons WHERE PersonAge IN (34, 41, NULL)",
  "SELECT PersonFirstName FROM Persons WHERE PersonAge NOT IN (34, 41, NULL)",
  "SELECT PersonFirstName FROM Persons WHERE PersonFirstName LIKE N'م%'",
  "SELECT PersonFirstName FROM Persons WHERE PersonFirstName LIKE N'%ا%'",
  "SELECT PersonFirstName FROM Persons WHERE PersonFirstName LIKE N'_ا%'",
  "SELECT PersonFirstName FROM Persons WHERE PersonID LIKE '0%'",
  "SELECT PersonFirstName FROM Persons WHERE PersonID NOT LIKE '0%'",
  "SELECT DISTINCT PersonVillage FROM Persons",
  "SELECT DISTINCT bankCode FROM cheque",
  "SELECT DISTINCT PersonID, bankCode FROM cheque",
  "SELECT chequeCode, chequeAmount FROM cheque WHERE chequeAmount > 5000 ORDER BY chequeAmount DESC, chequeCode",
  "SELECT chequeCode FROM cheque WHERE chequeDate >= '2025-01-01' AND repay = 0 ORDER BY chequeCode",
  "SELECT chequeCode FROM cheque WHERE chequeDate BETWEEN '2024-03-01' AND '2024-03-31' ORDER BY chequeCode",
  "SELECT chequeCode FROM cheque WHERE bankCode IS NULL ORDER BY chequeCode",
  "SELECT TOP 5 chequeCode, chequeAmount FROM cheque ORDER BY chequeAmount DESC, chequeCode",
  "SELECT TOP 3 PersonFirstName FROM Persons ORDER BY PersonID",
  "SELECT PersonFirstName, PersonAge FROM Persons ORDER BY PersonAge, PersonID",
  "SELECT PersonFirstName, PersonAge FROM Persons ORDER BY PersonAge DESC, PersonID",
  "SELECT PersonFirstName FROM Persons ORDER BY 1, PersonID",
  "SELECT PersonFirstName AS n, PersonAge AS a FROM Persons ORDER BY a DESC, PersonID",
  "SELECT COUNT(*) FROM cheque",
  "SELECT COUNT(*) FROM cheque WHERE repay = 0",
  "SELECT COUNT(bankCode) FROM cheque",
  "SELECT COUNT(DISTINCT bankCode) FROM cheque",
  "SELECT COUNT(PersonAge), MIN(PersonAge), MAX(PersonAge), SUM(PersonAge) FROM Persons",
  "SELECT SUM(chequeAmount), MIN(chequeAmount), MAX(chequeAmount), AVG(chequeAmount) FROM cheque",
  "SELECT MIN(chequeDate), MAX(chequeDate) FROM cheque",
  "SELECT MIN(PersonFirstName), MAX(PersonFirstName) FROM Persons",
  "SELECT SUM(chequeAmount) FROM cheque WHERE chequeAmount > 999999",
  "SELECT COUNT(*) FROM cheque WHERE chequeAmount > 999999",
  "SELECT PersonID, COUNT(*) FROM cheque GROUP BY PersonID",
  "SELECT PersonID, COUNT(*), SUM(chequeAmount) FROM cheque GROUP BY PersonID HAVING COUNT(*) > 20",
  "SELECT bankCode, COUNT(*) FROM cheque GROUP BY bankCode",
  "SELECT bankCode, repay, COUNT(*), SUM(chequeAmount) FROM cheque GROUP BY bankCode, repay",
  "SELECT PersonVillage, COUNT(*) FROM Persons GROUP BY PersonVillage HAVING COUNT(*) >= 2",
  "SELECT PersonID, MAX(chequeAmount) FROM cheque WHERE repay = 1 GROUP BY PersonID HAVING MAX(chequeAmount) >= 10000 ORDER BY PersonID",
  "SELECT c.chequeCode, p.PersonFirstName FROM cheque c INNER JOIN Persons p ON c.PersonID = p.PersonID WHERE c.chequeAmount >= 12000",
  "SELECT c.chequeCode, b.nameOwner FROM cheque c JOIN business b ON c.businessCode = b.businessCode WHERE c.repay = 0",
  "SELECT p.PersonFirstName, COUNT(*) FROM cheque c JOIN Persons p ON c.PersonID = p.PersonID GROUP BY p.PersonFirstName, p.PersonID",
  "SELECT w.kindName, SUM(c.chequeAmount) FROM cheque c JOIN business b ON c.businessCode = b.businessCode JOIN WorkKinds w ON b.kindCode = w.kindCode GROUP BY w.kindName",
  "SELECT k.bankName, COUNT(*) FROM cheque c JOIN Banks k ON c.bankCode = k.bankCode GROUP BY k.bankName HAVING COUNT(*) > 30",
  "SELECT p.PersonFirstName, c.chequeCode FROM Persons p LEFT JOIN cheque c ON c.PersonID = p.PersonID AND c.chequeAmount > 12000",
  "SELECT p.PersonFirstName, COUNT(c.chequeCode) FROM Persons p LEFT JOIN cheque c ON c.PersonID = p.PersonID GROUP BY p.PersonID, p.PersonFirstName",
  "SELECT w.kindName, COUNT(b.businessCode) FROM WorkKinds w LEFT JOIN business b ON b.kindCode = w.kindCode GROUP BY w.kindName",
  "SELECT k.bankName, c.chequeCode FROM Banks k LEFT JOIN cheque c ON c.bankCode = k.bankCode WHERE c.chequeCode IS NULL",
  "SELECT Persons.PersonFirstName, Banks.bankName FROM Persons, Banks WHERE Persons.PersonAge > 50",
  "SELECT PersonAge + 1, PersonAge * 2, PersonAge - 5, PersonAge / 2, PersonAge % 7 FROM Persons",
  "SELECT chequeCode, chequeAmount * 2, chequeAmount + 0.5 FROM cheque WHERE chequeAmount < 200",
  "SELECT -PersonAge FROM Persons WHERE PersonAge < 30",
  "SELECT (PersonAge + 2) * 3 FROM Persons WHERE PersonAge > 50",
  "SELECT UPPER('abc'), LOWER('ABC'), ABS(-4), 7 / 2, 7 % 2, 2 + 3 * 4",
  "SELECT businessCode, COUNT(*) FROM cheque GROUP BY businessCode HAVING SUM(chequeAmount) > 20000 ORDER BY businessCode",
  "SELECT COUNT(*) FROM cheque WHERE (repay = 0 OR chequeAmount > 10000) AND bankCode = 10",
  "SELECT COUNT(*) FROM cheque WHERE repay = 0 OR chequeAmount > 10000 AND bankCode = 10",
  "SELECT COUNT(*) FROM cheque WHERE bankCode <> 10",
  "SELECT COUNT(*) FROM cheque WHERE NOT (bankCode = 10)",
  "SELECT COUNT(*) FROM cheque WHERE bankCode = 10 OR bankCode IS NULL",
];

function sqliteSide() {
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (p: string) => { exec(s: string): void; prepare(s: string): { all(): Record<string, unknown>[]; columns(): { name: string }[] } } };
  const db = new DatabaseSync(":memory:");
  const lite = (sql: string) => sql.replace(/\bN'/g, "'").replace(/ FOREIGN KEY REFERENCES/g, " REFERENCES");
  db.exec(lite(CHEQUE_DB_SCRIPT));
  return (sql: string): unknown[][] => {
    const top = /^SELECT (DISTINCT )?TOP (\d+) /.exec(sql);
    const text = lite(top ? sql.replace(/TOP \d+ /, "") + " LIMIT " + top[2] : sql);
    return db.prepare(text).all().map(r => Object.values(r));
  };
}
const norm = (v: unknown) => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 : typeof v === "bigint" ? Number(v) : v);
const canon = (rows: unknown[][], ordered: boolean) => { const out = rows.map(r => JSON.stringify(r.map(norm))); return ordered ? out : out.sort(); };

describe("differential — the same rows as a real SQLite, where the two dialects agree", () => {
  const lite = sqliteSide();
  it.each(QUERIES)("%s", sql => {
    const ordered = /ORDER BY/.test(sql);
    expect(canon(q(sql).raw as Raw[][], ordered)).toEqual(canon(lite(sql), ordered));
  });
  it("covers enough of the language", () => { expect(QUERIES.length).toBeGreaterThanOrEqual(65); });
});

// ── golden: SQL Server's own behaviour ──────────────────────────────────────────────────────────────────────────────
describe("golden — what SQL Server does (and SQLite does not)", () => {
  it("text is compared without regard to letter case and trailing blanks; LIKE too", () => {
    const db = createDatabase();
    runScript(db, "CREATE TABLE t (name VARCHAR(20)); INSERT INTO t VALUES ('Sami'), ('SAMI '), ('rami')");
    expect(q("SELECT COUNT(*) FROM t WHERE name = 'sami'", db).raw).toEqual([[2]]);
    expect(q("SELECT COUNT(*) FROM t WHERE name LIKE 's%'", db).raw).toEqual([[2]]);
    expect(q("SELECT COUNT(DISTINCT name) FROM t", db).raw).toEqual([[2]]);
    expect(q("SELECT name FROM t GROUP BY name ORDER BY name", db).rows).toEqual([["rami"], ["Sami"]]);
  });
  it("integer division truncates, AVG of integers is an integer, decimals keep their scale", () => {
    expect(q("SELECT 7 / 2, 7.0 / 2, -7 / 2, 7 % 3").rows).toEqual([["3", "3.500000", "-3", "1"]]);
    const ages = q("SELECT SUM(PersonAge), COUNT(PersonAge), AVG(PersonAge) FROM Persons").raw[0] as number[];
    expect(ages[2]).toBe(Math.trunc(ages[0] / ages[1]));
    expect(q("SELECT chequeAmount, chequeAmount * 2 FROM cheque WHERE chequeCode = '1333072'").rows[0]).toEqual(["1500.00", "3000.00"]);
    expect(q("SELECT SUM(chequeAmount) FROM cheque WHERE chequeCode = '1333072'").rows).toEqual([["1500.00"]]);
    expect(q("SELECT AVG(chequeAmount) FROM cheque WHERE chequeAmount = 100").rows).toEqual([["100.000000"]]);
  });
  it("NULL: three-valued logic, never equal to anything, sorted first, skipped by aggregates", () => {
    expect(q("SELECT COUNT(*) FROM Persons WHERE PersonAge = 0 OR PersonAge <> 0").raw).toEqual([[9]]);
    expect(q("SELECT COUNT(*) FROM Persons WHERE NOT (PersonAge > 0)").raw).toEqual([[0]]);
    expect(q("SELECT TOP 1 PersonFirstName FROM Persons ORDER BY PersonAge").rows).toEqual([["سامي"]]);
    expect(q("SELECT COUNT(*), COUNT(PersonAge) FROM Persons").raw).toEqual([[10, 9]]);
    expect(q("SELECT PersonAge + 1 FROM Persons WHERE PersonAge IS NULL").rows).toEqual([["NULL"]]);
    expect(q("SELECT ISNULL(PersonAge, 0) FROM Persons WHERE PersonAge IS NULL").rows).toEqual([["0"]]);
    expect(err("SELECT * FROM Persons WHERE PersonAge = NULL")).toContain("IS NULL");
  });
  it("types are strict: a column refuses what does not fit it", () => {
    const db = createDatabase();
    runScript(db, "CREATE TABLE t (id INT PRIMARY KEY, name NVARCHAR(5) NOT NULL, born DATE, price DECIMAL(5,2), ok BIT)");
    expect(err("INSERT INTO t VALUES ('abc', N'علي', NULL, NULL, NULL)", db)).toContain("عدد صحيح");
    expect(err("INSERT INTO t VALUES (1, N'عبد الرحمن', NULL, NULL, NULL)", db)).toContain("عدد حروفه أكثر من 5");
    expect(err("INSERT INTO t VALUES (1, N'علي', '2025-02-30', NULL, NULL)", db)).toContain("ليس تاريخًا صحيحًا");
    expect(err("INSERT INTO t VALUES (1, N'علي', '15/03/2025', NULL, NULL)", db)).toContain("YYYY-MM-DD");
    expect(err("INSERT INTO t VALUES (1, N'علي', NULL, 1234.5, NULL)", db)).toContain("DECIMAL(5,2)");
    expect(err("INSERT INTO t VALUES (1, N'علي', NULL, NULL, 'yes')", db)).toContain("BIT");
    expect(err("INSERT INTO t VALUES (1, NULL, NULL, NULL, NULL)", db)).toContain("لا يقبل NULL");
    expect(err("INSERT INTO t (id) VALUES (1)", db)).toContain("لا يقبل NULL");
    expect(err("INSERT INTO t VALUES (1, N'علي')", db)).toContain("عدد القيم (2) لا يساوي عدد الأعمدة (5)");
    expect(err("INSERT INTO t VALUES (1, N'علي', '2025-03-15', 12.345, 5)", db)).toBe("");
    expect(q("SELECT * FROM t", db).rows).toEqual([["1", "علي", "2025-03-15", "12.35", "1"]]);
    expect(q("SELECT '12' + 3, CAST(5 AS NVARCHAR(10)) + N' شيكات'", db).rows).toEqual([["15", "5 شيكات"]]);
    expect(err("SELECT N'عدد: ' + 5", db)).toContain("CAST");
  });
  it("PRIMARY KEY, UNIQUE, CHECK, DEFAULT and IDENTITY", () => {
    const db = createDatabase();
    expect(err("CREATE TABLE Clients (ClientID INT IDENTITY(1,1) PRIMARY KEY, Email VARCHAR(40) UNIQUE, Age INT CHECK (Age >= 18), City NVARCHAR(20) DEFAULT N'عرابة')", db)).toBe("");
    expect(err("INSERT INTO Clients (Email, Age) VALUES ('a@x.com', 20), ('b@x.com', 30)", db)).toBe("");
    expect(q("SELECT * FROM Clients", db).rows).toEqual([["1", "a@x.com", "20", "عرابة"], ["2", "b@x.com", "30", "عرابة"]]);
    expect(err("INSERT INTO Clients (ClientID, Email, Age) VALUES (9, 'c@x.com', 20)", db)).toContain("IDENTITY");
    expect(err("INSERT INTO Clients (Email, Age) VALUES ('A@X.com', 25)", db)).toContain("UNIQUE");
    expect(err("INSERT INTO Clients (Email, Age) VALUES ('c@x.com', 12)", db)).toContain("CHECK");
    expect(err("UPDATE Clients SET Age = 10 WHERE ClientID = 1", db)).toContain("CHECK");
    expect(err("UPDATE Clients SET ClientID = 5", db)).toContain("IDENTITY");
    runScript(db, "DELETE FROM Clients WHERE ClientID = 2; INSERT INTO Clients (Email, Age) VALUES ('d@x.com', 40)");
    expect(q("SELECT ClientID FROM Clients ORDER BY ClientID", db).raw).toEqual([[1], [5]]);   // 3 and 4 went to the two refused rows: an IDENTITY number is never given twice
  });
  it("IDENTITY never reuses a number, even after a delete", () => {
    const db = createDatabase();
    runScript(db, "CREATE TABLE t (id INT IDENTITY(1,1) PRIMARY KEY, x INT); INSERT INTO t (x) VALUES (10), (20), (30); DELETE FROM t WHERE id = 3; INSERT INTO t (x) VALUES (40)");
    expect(q("SELECT id FROM t", db).raw).toEqual([[1], [2], [4]]);
    expect(err("INSERT INTO t VALUES (50)", db)).toBe("");   // no column list: the identity column is skipped
    expect(q("SELECT MAX(id) FROM t", db).raw).toEqual([[5]]);
  });
  it("FOREIGN KEY: the parent first, and a parent with children is not deleted", () => {
    expect(err("INSERT INTO cheque VALUES ('9000001', '2025-05-05', 300, 1, '000000000', 1, 10)")).toContain("غير موجودة في الجدول Persons");
    expect(err("INSERT INTO cheque VALUES ('9000001', '2025-05-05', 300, 1, NULL, 1, 99)")).toContain("Banks");
    expect(err("INSERT INTO cheque VALUES ('9000001', '2025-05-05', 300, 1, NULL, NULL, NULL)")).toBe("");
    expect(err("DELETE FROM Banks WHERE bankCode = 10")).toContain("له صفوف مرتبطة به في الجدول cheque");
    expect(err("DELETE FROM Banks WHERE bankCode = 20")).toBe("");
    expect(err("UPDATE Banks SET bankCode = 13 WHERE bankCode = 10")).toContain("cheque");
    expect(err("UPDATE cheque SET bankCode = 99 WHERE chequeCode = '1333072'")).toContain("Banks");
    expect(err("DROP TABLE Persons")).toContain("cheque يشير إليه");
    expect(err("DROP TABLE cheque; DROP TABLE Persons")).toBe("");
    expect(err("CREATE TABLE x (a INT FOREIGN KEY REFERENCES Nothing(a))")).toContain("غير موجود");
    expect(err("CREATE TABLE x (a NVARCHAR(9) FOREIGN KEY REFERENCES Banks(bankCode))")).toContain("النوع نفسه");
    expect(err("CREATE TABLE x (a NVARCHAR(50) REFERENCES Persons(PersonFirstName))")).toContain("ليس مفتاحًا أساسيًّا");
  });
  it("a statement that fails changes nothing; the statements before it stay", () => {
    const db = freshChequeDb();
    const r = runScript(db, "DELETE FROM cheque WHERE repay = 0; INSERT INTO Banks VALUES (30, N'بنك أ', NULL), (10, N'مكرّر', NULL); SELECT 1");
    expect(r.error?.statement).toBe(1);
    expect(r.error?.message).toContain("المفتاح الأساسي");
    expect(r.results.length).toBe(1);
    expect(tableSnapshot(db, "Banks")!.total).toBe(6);      // the row (30) of the failed INSERT is not there
    expect(tableSnapshot(db, "cheque")!.total).toBe(199);   // the DELETE before it stays
  });
  it("UPDATE and DELETE: the WHERE decides, and its absence is said", () => {
    const db = freshChequeDb();
    const r = runScript(db, "UPDATE cheque SET repay = 1 WHERE repay = 0; UPDATE Persons SET PersonAge = PersonAge + 1; DELETE FROM cheque WHERE chequeAmount < 200; DELETE FROM cheque");
    expect(r.results.map(x => x.kind === "changed" && [x.verb, x.count, !!x.warning])).toEqual([["update", 21, false], ["update", 10, true], ["delete", 16, false], ["delete", 204, true]]);
  });
  it("parameters: DECLARE, SET, use", () => {
    expect(q("DECLARE @Village NVARCHAR(20) = N'عرابة'; SELECT COUNT(*) FROM Persons WHERE PersonVillage = @Village").raw).toEqual([[2]]);
    expect(q("DECLARE @n INT; SET @n = 3; SELECT @n * 2").raw).toEqual([[6]]);
    expect(q("DECLARE @n INT = 2; SELECT TOP (@n) PersonFirstName FROM Persons ORDER BY PersonID").rows.length).toBe(2);
    expect(err("SELECT * FROM Persons WHERE PersonAge > @Min")).toContain("غير معرّف");
    expect(err("DECLARE @n INT = N'نص'")).toContain("عدد صحيح");
  });
  it("dates and functions", () => {
    expect(q("SELECT YEAR(chequeDate), MONTH(chequeDate), DAY(chequeDate) FROM cheque WHERE chequeCode = '1333072'").raw).toEqual([[2023, 1, 1]]);
    expect(q("SELECT COUNT(*) FROM cheque WHERE YEAR(chequeDate) = 2024").raw[0][0]).toBeGreaterThan(40);
    expect(runScript(freshChequeDb(), "SELECT GETDATE()", { now: "2026-12-01 10:30:00" }).results[0]).toMatchObject({ rows: [["2026-12-01 10:30:00"]] });
    expect(q("SELECT LEN(N'سخنين'), UPPER('ab'), ROUND(12.345, 1), ABS(-3)").rows).toEqual([["5", "AB", "12.300", "3"]]);
    expect(parseDate("2024-02-29")).toEqual({ date: "2024-02-29", time: "00:00:00" });
    expect(parseDate("2023-02-29")).toBeNull();
    expect(parseDate("20250315 14:05")).toEqual({ date: "2025-03-15", time: "14:05:00" });
  });
  it("result columns: aliases, no name for an expression, numbers marked", () => {
    const r = q("SELECT PersonFirstName AS [الاسم], PersonAge * 2, PersonAge 'العمر' FROM Persons WHERE PersonAge = 61");
    expect(r.columns).toEqual(["الاسم", "", "العمر"]);
    expect(r.numeric).toEqual([false, true, true]);
  });
});

describe("messages — the mistakes a beginner makes are named in Arabic, with the line", () => {
  const cases: [string, string][] = [
    ["SELECT * FORM Persons", "FROM"],
    ["SELECT * FROM Person", "هل قصدت «Persons»؟"],
    ["SELECT PersonFirstNam FROM Persons", "هل قصدت «PersonFirstName»؟"],
    ["SELECT PersonFirstName PersonAge, FROM Persons", "فاصلة زائدة قبل FROM"],
    ["SELECT FROM Persons", "بعد SELECT اكتب الأعمدة"],
    ["SELECT * FROM Persons WHERE PersonVillage = \"عرابة\"", "علامتَي اقتباس مفردتين"],
    ["SELECT * FROM Persons WHERE PersonVillage = 'عرابة", "لم يُغلق"],
    ["SELECT * FROM Persons WHERE PersonAge", "ليست شرطًا"],
    ["SELECT * FROM Persons ORDER BY PersonAge WHERE PersonAge > 3", "WHERE تأتي قبل"],
    ["SELECT * FROM Persons LIMIT 5", "TOP"],
    ["SELECT PersonVillage, COUNT(*) FROM Persons", "GROUP BY"],
    ["SELECT PersonVillage, PersonFirstName, COUNT(*) FROM Persons GROUP BY PersonVillage", "«PersonFirstName»"],
    ["SELECT * FROM cheque WHERE COUNT(*) > 3", "HAVING"],
    ["SELECT PersonID FROM cheque c JOIN Persons p ON c.PersonID = p.PersonID", "غامض"],
    ["SELECT cheque.chequeCode FROM cheque c", "الاسم المختصر «c»"],
    ["SELECT * FROM cheque JOIN Persons", "ON"],
    ["SELECT * FROM cheque c, Persons p, business b, Banks k", "شرط الربط"],
    ["SELECT * FROM cheque WHERE chequeDate > 5", "تاريخ"],
    ["SELECT * FROM cheque WHERE chequeAmount > N'كثير'", "تعذّر تحويل النص"],
    ["SELECT 5 / 0", "قسمة على صفر"],
    ["SELECT SUM(PersonFirstName) FROM Persons", "تعمل على الأعداد فقط"],
    ["SELECT MAX(COUNT(*)) FROM cheque", "داخل دالّة تجميع"],
    ["SELECT (SELECT 1)", "استعلام داخل استعلام"],
    ["SELECT * FROM Persons WHERE PersonID IN (SELECT PersonID FROM cheque)", "غير مدعوم"],
    ["SELECT NOW()", "غير مدعومة"],
    ["INSERT Persons VALUES", "("],
    ["INSERT INTO Persons (PersonID, Nothing) VALUES ('1', 2)", "غير موجود"],
    ["UPDATE Persons PersonAge = 3", "SET"],
    ["DELETE * FROM Persons", "لا تأخذ *"],
    ["CREATE TABLE t (a INT, )", "فاصلة زائدة"],
    ["CREATE TABLE t (a INT b INT)", "فاصلة بين عمودين"],
    ["CREATE TABLE t (a TEXTT)", "نوع بيانات"],
    ["CREATE TABLE Persons (a INT)", "موجود من قبل"],
    ["CREATE TABLE t (a INT, a INT)", "مرتين"],
    ["CREATE TABLE t (a NVARCHAR(10) IDENTITY(1,1))", "عدد صحيح"],
    ["CREATE VIEW v AS SELECT 1", "CREATE VIEW غير مدعوم"],
    ["ALTER TABLE Persons ADD x INT", "ALTER غير مدعوم"],
    ["DROP TABLE Nothing", "غير موجود"],
    ["FROM Persons", "هل نسيت SELECT"],
    ["HELLO", "ليس أمرًا معروفًا"],
    ["SELECT * FROM Persons /* open", "*/"],
    ["SELECT 1 +", "قيمة أو اسم عمود"],
    ["SELECT * FROM Persons WHERE PersonAge BETWEEN 3", "AND"],
    ["SELECT * FROM Persons p RIGHT JOIN cheque c ON 1 = 1", "RIGHT JOIN غير مدعوم"],
  ];
  it.each(cases)("%s → …%s…", (sql, part) => { expect(err(sql)).toContain(part); });
  it("the error names its line, and the statement it is in", () => {
    const r = runScript(freshChequeDb(), "SELECT 1;\n\nSELECT *\nFROM Persons\nWHERE Agee > 3");
    expect(r.error).toMatchObject({ line: 5, statement: 1 });
    expect(runScript(freshChequeDb(), "SELECT *\nFROM Persons WHERE x = 'a").error).toMatchObject({ line: 2 });
  });
  it("Arabic text without N is a warning, not an error", () => {
    expect(runScript(freshChequeDb(), "SELECT * FROM Persons WHERE PersonVillage = 'عرابة'").warnings.join()).toContain("N'");
    expect(runScript(freshChequeDb(), "SELECT * FROM Persons WHERE PersonVillage = N'عرابة'").warnings).toEqual([]);
  });
  it("hostile text is only text", () => {
    for (const sql of ["SELECT '<script>alert(1)</script>'", "SELECT 'x'; DROP TABLE cheque; --", "SELECT constructor FROM Persons", "SELECT __proto__ FROM Persons", "SELECT * FROM constructor", "DECLARE @__proto__ INT = 1; SELECT @__proto__"]) {
      const r = runScript(freshChequeDb(), sql);
      expect(typeof (r.error?.message ?? ""), sql).toBe("string");
    }
    expect(q("SELECT '<b>' + 'x'").rows).toEqual([["<b>x"]]);
  });
});

describe("parser", () => {
  it("separates statements by ; or GO or simply by the next statement's first word, and keeps each one's text", () => {
    expect(parseScript("SELECT 1 SELECT 2;\nGO\nSELECT 3").map(s => s.text)).toEqual(["SELECT 1", "SELECT 2", "SELECT 3"]);
  });
  it("reads names in brackets, dbo., comments and N'…'", () => {
    expect(q("SELECT [PersonFirstName] FROM dbo.[Persons] -- comment\n WHERE PersonAge = 61 /* c */").rows).toEqual([["أحمد"]]);
    expect(tokenize("N'ab''c'")[0]).toMatchObject({ t: "str", v: "ab'c", national: true });
  });
});

describe("no way out of the engine", () => {
  it("the engine's sources use no eval, network, storage or DOM", () => {
    for (const f of ["engine.ts", "parser.ts", "chequeDb.build.ts"]) {
      const src = readFileSync(fileURLToPath(new URL("./" + f, import.meta.url)), "utf8");
      expect(src, f).not.toMatch(/\beval\s*\(|new Function|\bfetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|indexedDB|\bdocument\.|\bwindow\.|import\s*\(/);
    }
  });
});
