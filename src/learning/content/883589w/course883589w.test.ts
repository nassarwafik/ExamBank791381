// WL (docs/enterprise-883589-web-languages-plan.md) — «883589W — لغات الويب وقواعد البيانات» is an independent course:
//   • identity — the catalog card, every id prefixed `883589w-`; the overview's main chapters equal the manifest's batches; the app's
//     body list, the server registry and the committed page index agree; the «booklet» skin, a colour per main chapter;
//   • the committed files are exactly what scripts/build-web-course.mjs produces from the authored units (no hand edit);
//   • the manifest is the one derived from the bodies; the whole course passes the content validator;
//   • provenance — the material was written for the project: every block is the teacher's, and every page's source says so;
//   • the owner's requests: main chapters holding sub-chapters, in the order SQL → XML → HTML → CSS (then data validation, 2026-12-01); an editor with instant results
//     in every sub-chapter (and the registered renderer for each); every sub-chapter ends with five questions;
//   • what the server is given: an editor block is served WITH its config (practice, checked in the page) and is not a server check.
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import manifest from "./manifest";
import { COURSE_CONTENT_MODULE_IDS, registeredCourseIds } from "../registry";
import { loadBundledModuleContent } from "../bundledModules";
import { deriveManifest, LEARNING_CONTENT_SCHEMA_VERSION, type ContentModule, type LearningCourseContent } from "../types";
import { validateLearningCourseContent } from "../validation";
import { findLearningCourse } from "../../catalog";
import { buildPageIndex } from "../../progress/buildPageIndex";
import { courseThemeId, THEME_TONES } from "../../themes/courseTheme";
import { productionActivityRegistry } from "../../activities/engine";
import { readSqlConfig } from "../../webLab/sql/sqlExercise";
import { readXmlConfig } from "../../webLab/xml/xmlExercise";
import { readWebConfig } from "../../webLab/web/webExercise";
import { readRegexConfig } from "../../webLab/regex/regexExercise";
// @ts-expect-error — the server registry is an untyped CommonJS module; it is imported here on purpose to cross-check it.
import * as apiRegistry from "../../../../api/src/lib/learning-materials-registry.js";
// @ts-expect-error — plain ESM authoring tool; untyped on purpose.
import { render } from "../../../../scripts/build-web-course.mjs";

const CID = "883589w";
const server = apiRegistry as unknown as { listLearningModules: (c: string) => { moduleId: string; title: string; order: number }[] };
const root = (rel: string) => fileURLToPath(new URL("../../../../" + rel, import.meta.url));
async function loadAll(): Promise<ContentModule[]> {
  const out: ContentModule[] = [];
  for (const m of manifest.modules) out.push(await loadBundledModuleContent(CID, m.id));
  return out;
}
const pagesOf = (mods: ContentModule[]) => mods.flatMap(m => m.lessons.flatMap(l => l.pages));
const EDITORS = ["sql-editor", "xml-editor", "web-editor", "regex-tester"];
type Editor = { id: string; type: string; simulationType: string; version: number; origin: string; config?: unknown };
const editorsOf = (m: ContentModule) => pagesOf([m]).flatMap(p => p.blocks).filter(b => b.type === "simulation" && EDITORS.includes((b as unknown as Editor).simulationType)) as unknown as Editor[];

describe("883589w — identity and registration", () => {
  it("is a catalog course with its card: the owner's name for it, 883589W", () => {
    expect(findLearningCourse(CID)).toMatchObject({ title: "883589W — لغات الويب وقواعد البيانات", subject: "مشروع 883589", status: "available", year: "2026–2027" });
    expect(registeredCourseIds()).toContain(CID);
    expect(manifest.courseId).toBe(CID);
    expect(manifest.title).toBe(findLearningCourse(CID)!.title);
    for (const m of manifest.modules) expect(m.id.startsWith(CID + "-m"), m.id).toBe(true);
  });
  it("the overview's main chapters are the manifest's batches, every sub-chapter is in exactly one, and each has its colour", () => {
    expect(manifest.batches!.map(b => ({ id: b.id, label: b.label }))).toEqual(findLearningCourse(CID)!.overviewBatches);
    expect(manifest.batches!.flatMap(b => b.moduleIds)).toEqual(manifest.modules.map(m => m.id));
    for (const b of manifest.batches!) expect((THEME_TONES as readonly string[]).includes(b.id), b.id).toBe(true);
    expect(courseThemeId(CID)).toBe("booklet");
  });
  it("the app's body list, the manifest and the server registry name the same modules; the page index is the derived one", () => {
    expect([...COURSE_CONTENT_MODULE_IDS[CID]]).toEqual(manifest.modules.map(m => m.id));
    expect(server.listLearningModules(CID)).toEqual(manifest.modules.map(m => ({ moduleId: m.id, title: m.title, order: m.order })));
    const committed = JSON.parse(readFileSync(root("api/src/data/learning-pages/" + CID + ".json"), "utf8"));
    expect(committed).toEqual(buildPageIndex(manifest));
  });
});

describe("883589w — generated, never hand-edited", () => {
  it("every committed file equals what the generator produces from the authored units", () => {
    const files = render() as Record<string, string>;
    expect(Object.keys(files).length).toBe(manifest.modules.length + 5);   // one module file each, the manifest, and the four lists
    for (const [rel, text] of Object.entries(files)) expect(readFileSync(root(rel), "utf8"), rel).toBe(text);
  });
});

describe("883589w — the bodies", () => {
  it("the manifest is exactly the one derived from the bodies", async () => {
    const mods = await loadAll();
    const derived = deriveManifest({ schemaVersion: LEARNING_CONTENT_SCHEMA_VERSION, courseId: CID, title: manifest.title, direction: "rtl", modules: mods });
    expect(JSON.parse(JSON.stringify(derived.modules))).toEqual(JSON.parse(JSON.stringify(manifest.modules)));
  }, 30000);
  it("the whole course passes the content validator with no issue", async () => {
    const content: LearningCourseContent = { schemaVersion: LEARNING_CONTENT_SCHEMA_VERSION, courseId: CID, title: manifest.title, direction: "rtl", modules: await loadAll() };
    expect(validateLearningCourseContent(content)).toEqual([]);
  }, 30000);
  it("the material was written for the project: every block is the teacher's, and every page's source says so, numbered 1 … n", async () => {
    const pages = pagesOf(await loadAll());
    expect(pages.map(p => p.source.pdfPageStart)).toEqual(pages.map((_, i) => i + 1));
    for (const p of pages) {
      expect(p.source.sourceNote, p.id).toBe("مادة من إعداد المعلّم لمشروع 883589 (ليست من كتاب)");
      expect(p.blocks.every(b => b.origin === "teacher-enrichment"), p.id).toBe(true);
    }
  }, 30000);
});

describe("883589w — the owner's requests", () => {
  it("main chapters with sub-chapters inside them, in the order SQL → XML → HTML → CSS", () => {
    expect(manifest.batches!.map(b => [b.label, b.moduleIds.length])).toEqual([
      ["المقدّمة", 1], ["الفصل 1 · SQL — قواعد البيانات", 8], ["الفصل 2 · XML", 3], ["الفصل 3 · HTML", 5], ["الفصل 4 · CSS", 5], ["الفصل 5 · من الجدول إلى الصفحة", 1],
      ["الفصل 6 · التحقق من صحة المعطيات", 1],
    ]);
    const chapterOf = (m: { id: string }) => manifest.batches!.findIndex(b => b.moduleIds.includes(m.id));
    for (const m of manifest.modules) { const c = chapterOf(m); if (c >= 1) expect(m.title.startsWith(c + "."), m.title).toBe(true); }   // «1.3 الشرط WHERE» is in chapter 1
  });
  it("every sub-chapter has editors — the right one for its chapter — and each reads under its strict reader and has its renderer", async () => {
    const mods = await loadAll();
    const wanted: Record<string, string[]> = { intro: ["sql-editor", "xml-editor", "web-editor"], b1: ["sql-editor"], b2: ["xml-editor"], b3: ["web-editor"], b4: ["web-editor"], summary: ["sql-editor", "xml-editor", "web-editor"],
      b5: ["regex-tester", "sql-editor", "web-editor"] };
    let total = 0, tasks = 0;
    for (const m of mods) {
      const batch = manifest.batches!.find(b => b.moduleIds.includes(m.id))!;
      const editors = editorsOf(m);
      expect(editors.length, m.title).toBeGreaterThanOrEqual(3);
      for (const key of wanted[batch.id]) expect(editors.some(e => e.simulationType === key), m.title + " has a " + key).toBe(true);
      for (const e of editors) {
        expect(e.version === 1 && e.origin === "teacher-enrichment", e.id).toBe(true);
        expect(productionActivityRegistry.resolve(e as never)?.key, e.id).toBe(e.simulationType);
        const config = e.simulationType === "sql-editor" ? readSqlConfig(e.config) : e.simulationType === "xml-editor" ? readXmlConfig(e.config)
          : e.simulationType === "regex-tester" ? readRegexConfig(e.config) : readWebConfig(e.config);
        expect(config, e.id).not.toBeNull();
        total++;
        if (config!.mode === "task") tasks++;
      }
    }
    expect(total).toBeGreaterThanOrEqual(150);
    expect(tasks).toBeGreaterThanOrEqual(55);
  }, 30000);
  it("every sub-chapter ends with «أسئلة الفصل»: five numbered questions", async () => {
    for (const m of await loadAll()) {
      const last = m.lessons[m.lessons.length - 1];
      expect(last.title, m.id).toBe("أسئلة الفصل");
      const blocks = last.pages.flatMap(p => p.blocks);
      expect(blocks.filter(b => b.type === "heading" && /^سؤال \d+$/.test((b as { text: string }).text)).map(b => (b as { text: string }).text), m.id).toEqual(["سؤال 1", "سؤال 2", "سؤال 3", "سؤال 4", "سؤال 5"]);
      expect(blocks.filter(b => b.type === "practice").length, m.id).toBe(5);
    }
  }, 30000);
});

describe("883589w — what the server is given", () => {
  it("an editor block is served with its config and is not a server check; the questions' keys are not served", () => {
    let editors = 0;
    for (const m of manifest.modules) {
      const served = JSON.parse(readFileSync(root("api/src/data/learning-content/" + CID + "/" + m.id + ".json"), "utf8")) as ContentModule;
      for (const b of pagesOf([served]).flatMap(p => p.blocks) as unknown as (Editor & { serverCheck?: boolean; question?: Record<string, unknown> })[]) {
        if (b.type === "simulation") { editors++; expect(b.config, b.id).toBeTruthy(); expect(b.serverCheck, b.id).toBeUndefined(); }
        if (b.type === "practice") expect(JSON.stringify(b.question), b.id).not.toMatch(/"correct":true|"answer":|"pairs":|"assign":|"order":/);
      }
    }
    expect(editors).toBeGreaterThanOrEqual(150);
    const check = JSON.parse(readFileSync(root("api/src/data/learning-check/" + CID + ".json"), "utf8"));
    expect(JSON.stringify(check)).not.toMatch(/sql-editor|xml-editor|web-editor|regex-tester/);   // the editors are practice in the page: the server judges none of them
  });
});
