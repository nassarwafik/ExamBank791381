// WL (docs/enterprise-883589-web-languages-plan.md) — every unit of the course «883589W», as AUTHORED, is proven here:
//   • its shape: lessons, pages with a title and an objective, and a last lesson «أسئلة الفصل» of exactly five numbered questions;
//   • every editor block reads under its activity's STRICT reader (a block the reader refuses would show «غير متوفر»);
//   • every «جرّب» example really works: the SQL runs, the XML is well-formed, the page has nothing to complain about — unless the
//     example is marked `broken` on purpose, and then it really does show a mistake;
//   • every «محاكي Regex» pattern is read by the simulator, and no value is «slow»;
//   • every «مهمة» can be done: the authored solution meets every goal, and the starting text does not;
//   • Arabic text in SQL is always written N'…' (what the lessons teach).
// It reads the unit files themselves (scripts/web-course/uNN.mjs), so a unit is proven even before it is listed in index.mjs.
import { describe, it, expect } from "vitest";
import { readSqlConfig, runSqlExercise } from "../../src/learning/webLab/sql/sqlExercise";
import { readXmlConfig, runXmlExercise } from "../../src/learning/webLab/xml/xmlExercise";
import { readWebConfig, runWebExercise } from "../../src/learning/webLab/web/webExercise";
import { buildPreview } from "../../src/learning/webLab/web/webPreview";
import { readRegexConfig, runRegexExercise } from "../../src/learning/webLab/regex/regexExercise";

type Block = { type: string; simulationType?: string; title?: string; config?: Record<string, unknown>; _broken?: boolean; question?: unknown; text?: string; origin?: string; spans?: { text: string }[] };
type Unit = { n: number; title: string; short?: string; description?: string; lessons: { title: string; pages: { title: string; objective?: string; keywords?: string[]; blocks: Block[] }[] }[] };

const files = import.meta.glob("./u*.mjs", { eager: true }) as Record<string, { default: Unit }>;
const { codeOutsideIsolates } = Object.values(import.meta.glob("./dsl.mjs", { eager: true }))[0] as { codeOutsideIsolates: (text: string) => string[] };
const units = Object.entries(files).map(([file, m]) => ({ file: file.slice(2), unit: m.default })).sort((a, b) => a.unit.n - b.unit.n);

describe("the units", () => {
  it("are numbered like their files, once each", () => {
    expect(units.length).toBeGreaterThan(0);
    for (const { file, unit } of units) expect(file).toBe("u" + String(unit.n).padStart(2, "0") + ".mjs");
  });
});

describe.each(units)("$file", ({ unit }) => {
  const pages = unit.lessons.flatMap(l => l.pages);
  const blocks = pages.flatMap(p => p.blocks.map(b => ({ b, where: unit.title + " › " + p.title + " › " + (b.title ?? b.type) })));
  const editors = (key: string) => blocks.filter(x => x.b.type === "simulation" && x.b.simulationType === key);

  it("has a title, a description, and pages with a title, an objective and blocks — all teacher's material", () => {
    expect(unit.title.trim().length).toBeGreaterThan(3);
    expect((unit.description ?? "").length).toBeGreaterThan(20);
    expect(unit.lessons.length).toBeGreaterThanOrEqual(2);
    for (const p of pages) {
      expect(p.title.trim().length, p.title).toBeGreaterThan(2);
      expect((p.objective ?? "").startsWith("أن "), p.title + ": the objective starts with «أن …»").toBe(true);
      expect(p.blocks.length, p.title).toBeGreaterThan(1);
    }
    for (const { b, where } of blocks) expect(b.origin, where).toBe("teacher-enrichment");
    expect(blocks.filter(x => x.b.type === "simulation").length, "at least one editor in the unit").toBeGreaterThan(0);
  });
  it("ends with «أسئلة الفصل»: exactly five numbered questions", () => {
    const last = unit.lessons[unit.lessons.length - 1];
    expect(last.title).toBe("أسئلة الفصل");
    const bs = last.pages.flatMap(p => p.blocks);
    expect(bs.filter(b => b.type === "heading" && /^سؤال \d+$/.test(b.text ?? "")).map(b => b.text)).toEqual(["سؤال 1", "سؤال 2", "سؤال 3", "سؤال 4", "سؤال 5"]);
    expect(bs.filter(b => b.type === "practice").length).toBe(5);
  });
  it("no text block carries a stray code mark or an empty piece — in its pieces, its title, its cells or its terms", () => {
    for (const { b, where } of blocks) {
      for (const s of b.spans ?? []) { expect(s.text, where).not.toMatch(/`|\*\*|__/); expect(s.text.length, where).toBeGreaterThan(0); }
      const plainText = JSON.stringify({ ...b, config: undefined, code: undefined, spans: undefined });   // everything the Reader prints as it is
      expect(plainText, where).not.toMatch(/`|\*\*/);
      // WL-B (§18): an editor's intro, hints and goal labels are plain strings too — no mark left, no code outside an isolate
      const config = (b as { config?: { intro?: string; hints?: string[]; goals?: { label?: string }[] } }).config;
      for (const text of [config?.intro, ...(config?.hints ?? []), ...(config?.goals ?? []).map(g => g.label)].filter((t): t is string => typeof t === "string")) {
        expect(text, where).not.toMatch(/`|\*\*/);
        expect(codeOutsideIsolates(text), where + ": «" + text + "»").toEqual([]);
      }
    }
  });

  it("SQL editors: examples run, tasks can be done", () => {
    for (const { b, where } of editors("sql-editor")) {
      const config = readSqlConfig(b.config);
      expect(config, where + ": the strict reader refuses this config").not.toBeNull();
      if (config!.inject) {
        const sql = config!.inject.template.split("{input}").join(config!.inject.value);
        expect(runSqlExercise({ goals: [] }, sql).result.error, where).toBeUndefined();
        continue;
      }
      if (config!.mode === "example") {
        const run = runSqlExercise({ goals: [] }, config!.starter);
        if (b._broken) expect(run.result.error, where + ": marked broken but runs").toBeDefined();
        else {
          expect(run.result.error?.message, where).toBeUndefined();
          expect(run.result.warnings, where).toEqual([]);
          expect(run.result.results.length, where).toBeGreaterThan(0);
        }
      } else {
        const solved = runSqlExercise(config!, config!.solution!);
        expect(solved.goals, where + ": the solution does not meet its goals — " + (solved.result.error?.message ?? "")).toEqual(config!.goals.map(() => true));
        if (!config!.goals.some(g => g.check === "refused")) expect(solved.result.warnings, where).toEqual([]);
        expect(runSqlExercise(config!, config!.starter).done, where + ": the starting text already meets the goals").toBe(false);
      }
    }
  });
  it("XML editors: examples are well-formed, tasks can be done", () => {
    for (const { b, where } of editors("xml-editor")) {
      const config = readXmlConfig(b.config);
      expect(config, where + ": the strict reader refuses this config").not.toBeNull();
      if (config!.mode === "example") {
        const r = runXmlExercise({ goals: [] }, config!.starter).result;
        if (b._broken) expect(r.ok, where + ": marked broken but well-formed").toBe(false);
        else expect(r.ok ? "" : r.error.message, where).toBe("");
      } else {
        expect(runXmlExercise(config!, config!.solution!).goals, where + ": the solution does not meet its goals").toEqual(config!.goals.map(() => true));
        expect(runXmlExercise(config!, config!.starter).done, where + ": the starting text already meets the goals").toBe(false);
      }
    }
  });
  it("regex simulators: every pattern is read, no value runs out of steps, tasks can be done", () => {
    for (const { b, where } of editors("regex-tester")) {
      const config = readRegexConfig(b.config);
      expect(config, where + ": the strict reader refuses this config").not.toBeNull();
      if (config!.mode === "example") {
        const run = runRegexExercise({ goals: [] }, config!.pattern, config!.samples);
        expect(run.error?.message, where).toBeUndefined();
        expect(run.lines.some(l => l.slow), where).toBe(false);
      } else {
        const solved = runRegexExercise(config!, config!.solution!, config!.samples);
        expect(solved.error?.message, where).toBeUndefined();
        expect(solved.goals, where + ": the solution does not meet its goals").toEqual(config!.goals.map(() => true));
        expect(runRegexExercise(config!, config!.pattern, config!.samples).done, where + ": the starting pattern already meets the goals").toBe(false);
      }
    }
  });
  it("web editors: examples have nothing to complain about, tasks can be done", () => {
    for (const { b, where } of editors("web-editor")) {
      const config = readWebConfig(b.config);
      expect(config, where + ": the strict reader refuses this config").not.toBeNull();
      const notesOf = (f: { html: string; css: string }) => [...runWebExercise({ goals: [], fragment: config!.fragment }, f).notes, ...buildPreview(f).notes].map(n => n.message);
      if (config!.mode === "example") {
        const notes = notesOf({ html: config!.html, css: config!.css ?? "" });
        if (b._broken) expect(notes.length, where + ": marked broken but has no note").toBeGreaterThan(0);
        else expect(notes, where).toEqual([]);
      } else {
        const solved = runWebExercise(config!, config!.solution!);
        expect(solved.goals, where + ": the solution does not meet its goals").toEqual(config!.goals.map(() => true));
        expect(notesOf(config!.solution!), where + ": the solution itself has notes").toEqual([]);
        expect(runWebExercise(config!, { html: config!.html, css: config!.css ?? "" }).done, where + ": the starting text already meets the goals").toBe(false);
      }
    }
  });
});
