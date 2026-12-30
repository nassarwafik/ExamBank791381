// BNET1 (docs/enterprise-bnet1-verification.md) — what the scientific check of the exams must keep:
//   • every page says where it comes from: a page of one of the nine Bagrut exams, or the book's own practice exam — never one for the other;
//   • a practice exam is not a source of the assistant, and neither is a given of the exam repeated on a later page;
//   • no answer is attributed to the ministry: the book says «the ministry's / the official answer» only to say that none was found;
//   • a blank of the exam is seen in the question, not read as a bold mark, and the sentences found wrong in the check do not come back.
import { describe, it, expect } from "vitest";
import manifest from "./manifest";
import { loadBundledModuleContent } from "../bundledModules";
import type { ContentModule } from "../types";

const CID = "791381b", OWN = ["m10", "m11", "m12"].map(m => CID + "-" + m);
const load = () => Promise.all(manifest.modules.map(m => loadBundledModuleContent(CID, m.id)));
const pages = (m: ContentModule) => m.lessons.flatMap(l => l.pages);
const strings = (x: unknown): string[] => (typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(strings) : []);

describe("791381b — BNET1: the source of every page", () => {
  it("a page of a Bagrut exam names its exam; a page of a practice exam says the book wrote it, and never calls itself Bagrut", async () => {
    for (const m of await load()) for (const p of pages(m)) {
      if (OWN.includes(m.id)) {
        expect(p.source.exam, p.id).toBeUndefined();
        expect(p.source.sourceNote, p.id).toMatch(/^(سؤال تدريبي من إعداد الكتاب، (?:على نمط|قريب من): بجروت |امتحان تدريبي من إعداد الكتاب، وليس امتحان بجروت$)/);
        expect(p.blocks.every(b => b.origin === "teacher-enrichment"), p.id).toBe(true);
        expect(p.revision, p.id).toBe(true);
      } else {
        expect(p.source.exam, p.id).toBe("official");
        expect(p.source.sourceNote, p.id).toBe("امتحان " + m.title + "، نموذج 791381 (الترجمة إلى العربية)");
        expect(p.revision, p.id).toBeUndefined();
      }
    }
  });
  it("a given printed again on a later page is the exam's own, unchanged, and marked as an added revision block", async () => {
    let n = 0;
    for (const m of await load()) {
      if (OWN.includes(m.id)) continue;   // a drawing of the book's own questions (training.bnet5.test.ts)
      const bare = (b: object) => { const { id: _i, origin: _o, revision: _r, ...rest } = b as Record<string, unknown>; return JSON.stringify(rest); };
      const all = pages(m).flatMap(p => p.blocks), printed = new Set(all.filter(b => b.origin === "book").map(bare));
      for (const b of all.filter(x => /-g\d\d$/.test(x.id))) {
        n++;
        expect(b.origin, b.id).toBe("teacher-enrichment");
        expect(b.revision, b.id).toBe(true);
        expect(printed.has(bare(b)), b.id).toBe(true);
      }
    }
    expect(n).toBe(5);
  });
});

describe("791381b — BNET1: what the book may say", () => {
  it("attributes no answer to the ministry", async () => {
    for (const m of await load()) for (const p of pages(m)) for (const t of p.blocks.flatMap(strings)) {
      for (const s of t.split(/[\n.؛]/)) if (/(إجابة|جواب|حلّ?|مفتاح)[^،:]{0,25}(الوزارة|رسمي)/.test(s)) expect(s, p.id).toMatch(/لم (نجد|يُنشر|تُنشر)|لا (نعرف|يوجد)|ليس/);
    }
  });
  it("a prompt keeps its blanks, and the wrong sentences the check found are gone", async () => {
    const all = (await load()).flatMap(m => pages(m)).map(p => ({ id: p.id, text: strings(p.blocks.map(b => (b.type === "code" ? null : b))).join("\n").replace(/[\u064B-\u0652]/g, "") }));
    for (const p of all) {
      expect(p.text, p.id).not.toMatch(/__/);
      expect(p.text, p.id).not.toMatch(/(127\.0\.0\.1|loopback)[^.\n]{0,60}(يفحص|تفحص|يختبر|فحص) (بطاقة|كرت) الشبكة/);
      // a trunk tags every frame except those of the native VLAN: a page that says «every frame» names the exception
      if (/(كل|لكل) إطار[^.\n]{0,40}(علامة|tag)/.test(p.text)) expect(p.text, p.id).toMatch(/native VLAN/);
      expect(p.text, p.id).not.toMatch(/سؤال Cisco المشابه|الجواب المألوف/);
    }
  });
});
