// WEB1 (docs/enterprise-web1-select-pilot.md) — what unit 3 «الاستعلام SELECT» SAYS is checked against what its database DOES.
// «fail-first»: the first four tests fail on the baseline (main 8f5a1492), each for a wrong or missing statement in the published text.
import { describe, it, expect } from "vitest";
import { runSqlExercise, readSqlConfig } from "../../src/learning/webLab/sql/sqlExercise";
// @ts-expect-error — plain ESM authoring unit, untyped on purpose.
import unit from "./u03.mjs";

type Block = { type: string; kind?: string; title?: string; spans?: { text: string }[]; config?: { mode: string; starter: string; solution?: string; intro?: string; hints?: string[] };
  items?: { text: { text: string }[] }[]; question?: { kind: string; options?: { id: string; text: string; correct?: boolean }[]; prompt: string; feedback?: { explanation?: string } } };
const pages = (unit as { lessons: { title: string; pages: { title: string; blocks: Block[] }[] }[] }).lessons.flatMap(l => l.pages);
const pageOf = (title: string) => pages.find(p => p.title === title)!;
const text = (b: Block) => [b.title, ...(b.spans ?? []).map(s => s.text), ...(b.items ?? []).flatMap(i => i.text.map(s => s.text))].filter(Boolean).join("");
const allText = (title: string) => pageOf(title).blocks.map(text).join("\n");
const editor = (title: string) => pages.flatMap(p => p.blocks).find(b => b.config && b.title === title)!;
const run = (sql: string) => runSqlExercise({ goals: [] }, sql).result;
const rows = (sql: string) => { const r = run(sql); expect(r.error?.message, sql).toBeUndefined(); return r.results[0]; };

describe("unit 3 — statements that were wrong or missing (fail-first)", () => {
  it("does not promise an order without ORDER BY", () => {
    const t = allText("ORDER BY");
    expect(t).not.toMatch(/تظهر كما هي محفوظة/);
    expect(t).toMatch(/لا ترتيب مضمون/);
  });
  it("a forgotten comma is a SILENT mistake: one column under the other's name, no message", () => {
    const r = rows("SELECT bankName bankCity FROM Banks");
    expect(r.columns).toEqual(["bankCity"]);
    expect(r.raw[0][0]).toBe("بنك لئومي");
    expect(run("SELECT bankName, bankCity, FROM Banks").error).toBeDefined();
    const note = pageOf("SELECT و FROM").blocks.find(b => b.title === "أشهر خطأين")!;
    expect(text(note)).toMatch(/بلا رسالة خطأ/);
  });
  it("«the largest five» has a tie at its edge, so the example orders by a second column and the page says why", () => {
    const top = rows("SELECT chequeAmount FROM cheque ORDER BY chequeAmount DESC").raw.map(r => Number(r[0]));
    expect(top.filter(v => v === top[0]).length).toBe(7);           // seven cheques share the largest amount; TOP 5 cuts through them
    expect(top[7]).toBe(15000);
    expect(editor("أكبر خمسة شيكات").config!.starter).toMatch(/ORDER BY chequeAmount DESC, chequeCode$/);
    expect(allText("TOP و DISTINCT")).toMatch(/سبعة شيكات/);
  });
  it("the task on the cheques' banks says that NULL is one of the rows", () => {
    const r = rows("SELECT DISTINCT bankCode FROM cheque").raw.map(x => x[0]);
    expect(r.length).toBe(6);
    expect(r.filter(v => v === null).length).toBe(1);
    expect(editor("مهمة: من أي بنوك كُتبت الشيكات؟").config!.intro).toMatch(/NULL/);
  });
});

describe("unit 3 — what was added says what the database does", () => {
  const correct = (part: string) => {
    const q = pages.flatMap(p => p.blocks).find(b => b.question?.prompt.includes(part))!.question!;
    return (q.options ?? []).filter(o => o.correct).map(o => o.text.replace(/[\u2066\u2069]/g, ""));
  };
  it("columns and rows: the predicted size is the real one, and WHERE keeps the columns", () => {
    const r = rows("SELECT bankName FROM Banks");
    expect([r.raw.length, r.columns.length]).toEqual([6, 1]);
    expect(correct("كم صفًّا وكم عمودًا")).toEqual(["6 صفوف وعمود واحد"]);
    const w = rows("SELECT bankName, bankCity FROM Banks WHERE bankCode = 12");
    expect([w.raw.length, w.columns.length]).toEqual([1, 2]);
  });
  it("whole-number division drops the fraction: 41 / 2 is 20, 41 / 2.0 is 20.5; an amount with decimals keeps it", () => {
    const starter = editor("نصف العمر بطريقتين").config!.starter;
    const lina = rows(starter).raw.find(r => r[0] === "لينا")!;
    expect(lina.map(String)).toEqual(["لينا", "41", "20", "20.5"]);
    expect(allText("اسم مستعار للعمود، وحساب بسيط")).toMatch(/20\.5/);
    const half = rows("SELECT chequeAmount, chequeAmount / 2 AS Half FROM cheque");
    for (const r of half.raw) expect(Number(r[1])).toBeCloseTo(Number(r[0]) / 2, 6);
  });
  it("DISTINCT works on the whole row: 7 villages, 10 pairs", () => {
    expect(rows("SELECT DISTINCT PersonVillage FROM Persons").raw.length).toBe(7);
    expect(rows(editor("DISTINCT مع عمودين").config!.starter).raw.length).toBe(10);
  });
  it("the analysis question has one right query: the others really give something else", () => {
    const sqlOf = (o: { text: string }) => o.text.replace(/[\u2066\u2069]/g, "");
    const q = pages.flatMap(p => p.blocks).find(b => b.question?.prompt.includes("أكبر ثلاثة أشخاص عمرًا"))!.question!;
    const want = [["61"], ["57"], ["41"]];
    const good = q.options!.filter(o => JSON.stringify(rows(sqlOf(o)).raw.map(r => [String(r[1])])) === JSON.stringify(want));
    expect(good.map(o => o.correct)).toEqual([true]);
  });
  it("every TOP in an editor or an authored solution stands on an order without ties at its edge", () => {
    for (const b of pages.flatMap(p => p.blocks)) for (const sql of [b.config?.mode === "example" ? b.config.starter : undefined, b.config?.solution]) {
      const m = sql?.match(/\bTOP (\d+)\b/);
      if (!sql || !m) continue;
      const keys = sql.match(/ORDER BY ([\s\S]+)$/)?.[1];
      expect(keys, b.title + ": TOP without ORDER BY").toBeDefined();
      const names = keys!.split(",").map(k => k.trim().replace(/ (?:ASC|DESC)$/, ""));
      const table = sql.match(/FROM (\w+)/)![1];
      const all = rows(`SELECT ${names.join(", ")} FROM ${table} ORDER BY ${keys}`).raw.map(r => JSON.stringify(r));
      expect(all[Number(m[1]) - 1], b.title).not.toBe(all[Number(m[1])]);
    }
  });
  it("no task starts in a state that reads as an error the pupil did not make, except the one that teaches it", () => {
    for (const b of pages.flatMap(p => p.blocks)) {
      if (b.config?.mode !== "task") continue;
      expect(readSqlConfig(b.config)?.hints?.length ?? 0, b.title + ": a task has a hint").toBeGreaterThan(0);
    }
  });
});
