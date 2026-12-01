// WL-B (docs/enterprise-883589-web-languages-plan.md §18) — the course generator's guard for code inside PLAIN strings (prompts,
// options, hints, goals, headings, table cells): the Reader draws them right to left, so code there must be kept left to right.
//   • plain() turns every `…` run into an isolate (U+2066 … U+2069) and refuses code left outside one, naming it;
//   • codeOutsideIsolates names exactly the runs a right-to-left line draws wrong, and leaves alone what it draws right.
import { describe, it, expect } from "vitest";

type Dsl = { plain: (md: string) => string; codeOutsideIsolates: (text: string) => string[]; LRI: string; PDI: string };
const { plain, codeOutsideIsolates, LRI, PDI } = Object.values(import.meta.glob("./dsl.mjs", { eager: true }))[0] as Dsl;

describe("plain()", () => {
  it("keeps every `…` run left to right with isolates, and drops the bold marks", () => {
    expect(plain("أضف `</Bank>` قبل **النهاية**")).toBe("أضف " + LRI + "</Bank>" + PDI + " قبل النهاية");
    expect(plain("`[0-9]{9}`")).toBe(LRI + "[0-9]{9}" + PDI);
    expect(LRI + PDI).toBe("⁦⁩");
  });
  it("refuses code left outside `…`, and names it", () => {
    expect(() => plain("أضف </Bank> قبل النهاية")).toThrow(/«<\/Bank>»/);
    expect(() => plain("محدّد الفئة: .paid")).toThrow(/«\.paid»/);
    expect(() => plain("[0-9]{9}")).toThrow(/«\[0-9\]\{9\}»/);
  });
});

describe("codeOutsideIsolates", () => {
  it("names what a right-to-left line draws wrong: brackets, quotes, a mark at an end, a lone bracket", () => {
    for (const [text, runs] of [
      ["اكتب </Bank>، ثم أغلق", ["</Bank>"]],
      ["الخيار [0-9]{9}", ["[0-9]{9}"]],
      ["المحدّد .paid يختار", [".paid"]],
      ["العدد يصير -5 هنا", ["-5"]],
      ["القاعدة @media للهاتف", ["@media"]],
      ["اكتب &amp; بدل الرمز", ["&amp;"]],
      ["الخاصية id=\"total\" في الوسم", ["id=\"total\""]],
      ["الدالّة COUNT(*) تعدّ", ["COUNT(*)"]],
      ["تبدأ بـ { وتنتهي بـ }.", ["{", "}"]],
      ["جرّب x' OR 1 = 1 -- هنا", ["x' OR 1 = 1 --"]],
    ] as const) expect(codeOutsideIsolates(text), text).toEqual(runs);
  });
  it("leaves alone what it draws right: words, files, properties with a value, dates, a word in brackets, the sentence's marks", () => {
    for (const text of ["لغة SQL و XML", "الملف style.css هنا", "الخاصية display: flex تصفّ", "التاريخ 2025-06-01", "الوسم (body) هنا",
      "اكتب SELECT: ثم الأعمدة.", "(مثل SELECT)", "العدد (3) هنا", "الشرط PersonFirstName = قيمة", "المبلغ 17% فقط", "علامة = بين"])
      expect(codeOutsideIsolates(text), text).toEqual([]);
  });
  it("looks only outside the isolates", () => {
    expect(codeOutsideIsolates("اكتب " + LRI + "</Bank>" + PDI + " قبل " + LRI + ".paid" + PDI)).toEqual([]);
    expect(codeOutsideIsolates("اكتب " + LRI + "</Bank>" + PDI + " و .paid")).toEqual([".paid"]);
  });
});
