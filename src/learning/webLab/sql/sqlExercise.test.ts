// WL — the SQL editor's exercise: the STRICT config reader (anything unexpected → null, the activity then says «غير متوفر»), what a
// script «uses» (read from its statement tree, never from its text), and each kind of goal.
import { describe, it, expect } from "vitest";
import { featuresOf, injectedSql, readSqlConfig, runSqlExercise, SQL_FEATURES } from "./sqlExercise";

const task = (extra: Record<string, unknown> = {}) => ({
  mode: "task", starter: "SELECT * FROM Banks", solution: "SELECT bankName FROM Banks", goals: [{ label: "أسماء البنوك", check: "result", expected: "SELECT bankName FROM Banks" }], ...extra,
});

describe("readSqlConfig — strict", () => {
  it("reads an example and a task", () => {
    expect(readSqlConfig({ mode: "example", starter: "SELECT 1" })).toEqual({ mode: "example", hints: [], starter: "SELECT 1", goals: [], schema: true });
    expect(readSqlConfig(task({ intro: "اعرض", hints: ["تلميح"], schema: false }))).toMatchObject({ mode: "task", intro: "اعرض", hints: ["تلميح"], schema: false, solution: "SELECT bankName FROM Banks" });
    expect(readSqlConfig({ mode: "example", starter: "", inject: { label: "اسم", template: "SELECT '{input}'", value: "x" } })?.inject).toEqual({ label: "اسم", template: "SELECT '{input}'", value: "x" });
  });
  it("refuses anything it does not expect", () => {
    const broken: unknown[] = [
      null, [], "SELECT 1", { mode: "example" }, { mode: "example", starter: 5 }, { mode: "run", starter: "" },
      { mode: "example", starter: "SELECT 1", surprise: true },                       // an unknown key, on an otherwise valid config
      { mode: "example", starter: "SELECT 1", onload: "x" },
      { mode: "example", starter: "x".repeat(4001) },
      { mode: "example", starter: "", schema: "no" },
      { mode: "example", starter: "", goals: [{ label: "x", check: "runs" }] },      // an example has no goals
      task({ solution: undefined }),                                                  // a task needs its solution
      task({ goals: [] }), task({ goals: "all" }), task({ goals: new Array(9).fill({ label: "x", check: "runs" }) }),
      task({ goals: [{ label: "", check: "runs" }] }), task({ goals: [{ check: "runs" }] }),
      task({ goals: [{ label: "x", check: "eval" }] }),
      task({ goals: [{ label: "x", check: "runs", code: "alert(1)" }] }),            // an unknown key inside a goal
      task({ goals: [{ label: "x", check: "uses", feature: "union" }] }),
      task({ goals: [{ label: "x", check: "result" }] }),
      task({ goals: [{ label: "x", check: "result", expected: "SELECT 1", ordered: "yes" }] }),
      task({ goals: [{ label: "x", check: "table", expected: "SELECT 1" }] }),
      task({ goals: [{ label: "x", check: "refused", because: 5 }] }),
      task({ hints: ["1", "2", "3", "4", "5"] }), task({ hints: [""] }), task({ intro: 7 }),
      { mode: "example", starter: "", inject: { label: "x", template: "SELECT 1", value: "" } },   // no {input} in the template
      { mode: "example", starter: "", inject: { label: "x", template: "{input}", value: "", run: true } },
    ];
    for (const c of broken) expect(readSqlConfig(c), JSON.stringify(c)?.slice(0, 120)).toBeNull();
  });
});

describe("featuresOf — from the statement tree", () => {
  it("names what a script really uses", () => {
    const f = featuresOf("DECLARE @n INT = 3; SELECT DISTINCT TOP (@n) p.PersonFirstName AS n, COUNT(*) FROM cheque c LEFT JOIN Persons p ON c.PersonID = p.PersonID WHERE c.repay = 0 AND (c.bankCode IN (10, 12) OR c.bankCode IS NULL) AND p.PersonFirstName LIKE N'م%' AND c.chequeAmount BETWEEN 1 AND 9 GROUP BY p.PersonFirstName HAVING SUM(c.chequeAmount) > 0 ORDER BY n");
    expect([...f].sort()).toEqual(["alias", "and", "between", "count", "distinct", "groupBy", "having", "in", "isNull", "join", "leftJoin", "like", "or", "orderBy", "param", "sum", "top", "where"]);
    expect([...featuresOf("INSERT INTO Banks VALUES (1, N'x', NULL); UPDATE Banks SET bankCity = NULL; DELETE FROM Banks; CREATE TABLE t (a INT)")].sort()).toEqual(["create", "delete", "insert", "update"]);
    expect([...featuresOf("SELECT MIN(PersonAge), MAX(PersonAge), AVG(PersonAge) FROM Persons")].sort()).toEqual(["avg", "max", "min"]);
  });
  it("a word in a comment or in a text is not a use; a script that does not parse uses nothing", () => {
    expect(featuresOf("SELECT 'ORDER BY x WHERE y' -- GROUP BY z\nFROM Banks").size).toBe(0);
    expect(featuresOf("SELECT * FROM Banks WHERE").size).toBe(0);
    for (const feature of SQL_FEATURES) expect(typeof feature).toBe("string");
  });
});

describe("the goals", () => {
  const goals = (g: Record<string, unknown>[]) => readSqlConfig(task({ goals: g }))!;
  it("result: the same rows — in any order unless ordered, whatever the columns are called unless columns", () => {
    const any = goals([{ label: "x", check: "result", expected: "SELECT bankCode, bankName FROM Banks ORDER BY bankCode" }]);
    expect(runSqlExercise(any, "select bankcode as c, bankname from banks order by bankCode desc").done).toBe(true);
    expect(runSqlExercise(any, "SELECT bankCode, bankName FROM Banks WHERE bankCode > 10").done).toBe(false);      // fewer rows
    expect(runSqlExercise(any, "SELECT bankCode FROM Banks").done).toBe(false);                                     // fewer columns
    expect(runSqlExercise(any, "SELECT bankCode, bankName FROM Bank").done).toBe(false);                            // a mistake
    expect(runSqlExercise(any, "").done).toBe(false);
    const ordered = goals([{ label: "x", check: "result", expected: "SELECT bankCode FROM Banks ORDER BY bankCode", ordered: true }]);
    expect(runSqlExercise(ordered, "SELECT bankCode FROM Banks ORDER BY bankCode").done).toBe(true);
    expect(runSqlExercise(ordered, "SELECT bankCode FROM Banks ORDER BY bankCode DESC").done).toBe(false);
    const named = goals([{ label: "x", check: "result", expected: "SELECT bankName AS Bank FROM Banks", columns: true }]);
    expect(runSqlExercise(named, "SELECT bankName AS bank FROM Banks").done).toBe(true);
    expect(runSqlExercise(named, "SELECT bankName FROM Banks").done).toBe(false);
  });
  it("result looks at the LAST rows of the script", () => {
    const g = goals([{ label: "x", check: "result", expected: "SELECT COUNT(*) FROM Banks" }]);
    expect(runSqlExercise(g, "SELECT * FROM Persons; SELECT COUNT(*) FROM Banks").done).toBe(true);
    expect(runSqlExercise(g, "SELECT COUNT(*) FROM Banks; SELECT * FROM Persons").done).toBe(false);
  });
  it("table: the table after the script equals the table after the answer — rows and column names", () => {
    const answer = "INSERT INTO Banks (bankCode, bankName, bankCity) VALUES (31, N'بنك القدس', N'القدس')";
    const g = goals([{ label: "x", check: "table", table: "Banks", expected: answer }]);
    expect(runSqlExercise(g, "insert into banks values (31, N'بنك القدس', N'القدس')")).toMatchObject({ done: true, changedTables: ["Banks"] });
    expect(runSqlExercise(g, "INSERT INTO Banks VALUES (31, N'بنك القدس', NULL)").done).toBe(false);
    expect(runSqlExercise(g, "SELECT 1").done).toBe(false);
    const made = goals([{ label: "x", check: "table", table: "T", expected: "CREATE TABLE T (a INT, b INT); INSERT INTO T VALUES (1, 2)" }]);
    expect(runSqlExercise(made, "CREATE TABLE T (a INT, b INT); INSERT INTO T VALUES (1, 2)")).toMatchObject({ done: true, changedTables: ["T"] });
    expect(runSqlExercise(made, "CREATE TABLE T (a INT, c INT); INSERT INTO T VALUES (1, 2)").done).toBe(false);   // another column name
  });
  it("uses, refused and runs", () => {
    const uses = goals([{ label: "x", check: "uses", feature: "where" }]);
    expect(runSqlExercise(uses, "SELECT * FROM Banks WHERE bankCode = 10").done).toBe(true);
    expect(runSqlExercise(uses, "SELECT * FROM Banks -- WHERE").done).toBe(false);
    expect(runSqlExercise(uses, "SELECT * FROM Banks WHERE bankCod = 10").done).toBe(false);   // it must run, too
    const refused = goals([{ label: "x", check: "refused", because: "المفتاح الأساسي" }]);
    expect(runSqlExercise(refused, "INSERT INTO Banks VALUES (10, N'مكرّر', NULL)").done).toBe(true);
    expect(runSqlExercise(refused, "INSERT INTO Banks VALUES (99, N'جديد', NULL)").done).toBe(false);
    expect(runSqlExercise(refused, "INSERT INTO Banks VALUES ('x', N'نوع خاطئ', NULL)").done).toBe(false);   // refused, but for another reason
    const runs = goals([{ label: "x", check: "runs" }]);
    expect(runSqlExercise(runs, "SELECT 1").done).toBe(true);
    expect(runSqlExercise(runs, "").done).toBe(false);
  });
  it("every run starts from a fresh database", () => {
    const g = goals([{ label: "x", check: "result", expected: "SELECT COUNT(*) FROM Banks" }]);
    runSqlExercise(g, "DELETE FROM cheque; DELETE FROM Banks");
    expect(runSqlExercise(g, "SELECT COUNT(*) FROM Banks").result.results[0]).toMatchObject({ rows: [["6"]] });
  });
  it("«حقن SQL»: the typed text is pasted into the template, exactly", () => {
    expect(injectedSql({ label: "", template: "WHERE a = '{input}' OR b = '{input}'", value: "" }, "x' --")).toBe("WHERE a = 'x' --' OR b = 'x' --'");
  });
});
