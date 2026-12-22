import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

// Phase I1 — the per-request pseudonym map (api/src/lib/ai-pseudonyms.js): masking, collision-free codes, tolerant restoration.
// All names are synthetic.
const require = createRequire(import.meta.url);
const { createPseudonyms } = require("../src/lib/ai-pseudonyms.js");

const SARA = "سارة الأولى", LINA = "Lina Haddad", IMAN = "إيمان العلي", ALI = "علي", DANA = "Dana (K.) Saleh";
const STUDENTS = [{ key: "s1", name: SARA }, { key: "s2", name: LINA }, { key: "s3", name: IMAN }, { key: "s4", name: ALI }, { key: "s5", name: DANA }];
const CLASSES = [{ key: "c1", name: "عاشر 2" }, { key: "c2", name: "Grade 10 Blue" }, { key: "c3", name: "١٠٣" }];
const make = (over = {}) => createPseudonyms({ students: STUDENTS, classes: CLASSES, ...over });
// Seal a draft that mentions every registered entity once, in registration order, then the given free text.
const sealAll = (p, free = "") => p.seal([...STUDENTS.map(s => p.student(s.key, s.name)), ...CLASSES.map(c => p.cls(c.key, c.name))].join(" / ") + "\n" + p.text(free));

describe("I1-L1 codes: per request, deterministic, in the existing order", () => {
  it("each entity gets the next code in registration order, whatever order the draft uses; the same entity keeps its code", () => {
    const p = make();
    const draft = p.cls("c2", "Grade 10 Blue") + " " + p.student("s3", IMAN) + " " + p.student("s1", SARA) + " " + p.student("s3", IMAN);
    expect(p.seal(draft).text).toBe("«صف أ» «طالب ٢» «طالب ١» «طالب ٢»");
  });
  it("only entities that appear are numbered (an unused roster entry takes no number)", () => {
    const p = make();
    expect(p.seal(p.student("s4", ALI) + " " + p.cls("c3", "١٠٣")).text).toBe("«طالب ١» «صف أ»");
  });
  it("two requests build two independent maps", () => {
    const a = make(), b = createPseudonyms({ students: [{ key: "s3", name: IMAN }] });
    expect(a.seal(a.student("s1", SARA)).text).toBe("«طالب ١»");
    expect(b.seal(b.student("s3", IMAN)).text).toBe("«طالب ١»");
    expect(b.seal(b.student("s3", IMAN)).restore("«طالب ١»")).toBe(IMAN);
  });
  it("more classes than letters continue with a numbered round (أ٢ …), never reusing a code", () => {
    const classes = Array.from({ length: 30 }, (_, i) => ({ key: "k" + i, name: "صف رقم " + i }));
    const p = createPseudonyms({ classes });
    const sealed = p.seal(classes.map(c => p.cls(c.key, c.name)).join("\n"));
    const codes = sealed.text.split("\n");
    expect(new Set(codes).size).toBe(30);
    expect(codes.slice(0, 2)).toEqual(["«صف أ»", "«صف ب»"]);
    expect(codes[26]).toBe("«صف أ٢»");
    expect(sealed.restore("«صف أ٢» و«صف أ»")).toBe("صف رقم 26 وصف رقم 0");
  });
});

describe("I1-L2 masking the free text (titles, topics, reasons)", () => {
  const masked = free => sealAll(make(), free).text.split("\n")[1];
  it("every known name is replaced: Arabic, Latin (any case), glued preposition, diacritics, tatweel, alef form, spacing, digit family", () => {
    const out = masked("مراجعة لسَارة  الأولى وLINA HADDAD مع ايمان العلي وســارة الأولى في عاشر ٢ و grade 10 blue، وDana (K.) Saleh");
    for (const name of [SARA, "سَارة", "ســارة", "LINA", "Lina", "ايمان", IMAN, "عاشر", "grade 10", "Grade 10", "Dana"]) expect([name, out.includes(name)]).toEqual([name, false]);
    expect(out).toBe("مراجعة ل«طالب ١» و«طالب ٢» مع «طالب ٣» و«طالب ١» في «صف أ» و «صف ب»، و«طالب ٥»");
  });
  it("text() masks on its own, and seal() masks a name the draft holds unwrapped (two layers)", () => {
    const p = make();
    const t = p.text("مراجعة " + SARA + " مع Grade 10 Blue");
    expect(t).not.toContain(SARA); expect(t).not.toContain("Grade");
    expect(p.seal("نص خام " + SARA + " / " + LINA).text).toBe("نص خام «طالب ١» / «طالب ٢»");
  });
  it("a name inside a longer word is not a name (no false match in ordinary words)", () => {
    expect(masked("فعلية العلية تعليمي العلي")).toBe("فعلية العلية تعليمي العلي");
    expect(masked("قال علي: علي.")).toBe("قال «طالب ٤»: «طالب ٤».");
  });
  it("a name made only of digits is replaced in its own field but never searched (the figures stay intact)", () => {
    const p = make();
    const sealed = p.seal(p.cls("c3", "١٠٣") + " | " + p.text("عدد الطلاب: 103، والصف ١٠٣"));
    expect(sealed.text).toBe("«صف أ» | عدد الطلاب: 103، والصف ١٠٣");
  });
  it("the generic fallback «طالب» (a record without a name) is never searched in text", () => {
    const p = createPseudonyms({ students: [{ key: "x", name: "طالب" }] });
    expect(p.seal(p.student("x", "طالب") + " — " + p.text("أداء طالب واحد")).text).toBe("«طالب ١» — أداء طالب واحد");
  });
  it("the longest name wins when one name contains another", () => {
    const p = createPseudonyms({ students: [{ key: "a", name: "سارة" }, { key: "b", name: "سارة الأولى" }] });
    expect(p.seal(p.text("سارة الأولى ثم سارة")).text).toBe("«طالب ٢» ثم «طالب ١»");   // codes follow registration, not appearance
  });
  it("teacher text cannot forge an internal placeholder (private-use characters are dropped)", () => {
    const p = make();
    const sealed = p.seal(p.text("عنوان \uE000\uE100\uE100\uE001 x\uF8FF"));
    expect(sealed.text).toBe("عنوان  x");
    expect(sealed.text).not.toMatch(/[\uE000-\uF8FF]/);
  });
});

describe("I1-L3 collision guard — a code never equals text the teacher already wrote", () => {
  it("numbers and letters already used by code-like words in the outgoing text are skipped", () => {
    const p = make();
    const draft = p.text("مراجعة طالب 1 والطالب ٢ و«طالب 3» مع صف أ وصف ب") + "\n" + p.student("s1", SARA) + " " + p.cls("c1", "عاشر 2");
    const sealed = p.seal(draft);
    expect(sealed.text.split("\n")[1]).toBe("«طالب ٤» «صف ت»");
    // the teacher's own words come back as written, never as a student or a class
    expect(sealed.restore(sealed.text)).toBe("مراجعة طالب 1 والطالب ٢ و«طالب 3» مع صف أ وصف ب\n" + SARA + " عاشر 2");
  });
  it("a real name that looks like a code is masked first, so it neither leaks nor blocks a code", () => {
    const p = createPseudonyms({ classes: [{ key: "a", name: "الصف أ" }, { key: "b", name: "صف 1" }] });
    const sealed = p.seal("الصف " + p.cls("b", "صف 1") + " / " + p.cls("a", "الصف أ") + " / " + p.text("واجب الصف أ"));
    expect(sealed.text).toBe("الصف «صف ب» / «صف أ» / واجب «صف أ»");
    expect(sealed.restore(sealed.text)).toBe("الصف صف 1 / الصف أ / واجب الصف أ");
  });
});

describe("I1-L4 restoring the provider's answer", () => {
  const sealed = () => { const p = make(); return p.seal(p.student("s1", SARA) + p.student("s2", LINA) + p.cls("c1", "عاشر 2") + p.cls("c2", "Grade 10 Blue")); };
  it("tolerates Latin / Arabic / Persian digits, spacing and joiners inside «», and the alef forms of a class letter", () => {
    const r = sealed().restore;
    // Review Fix 2 (M3): a code is restored only in its bracketed form «طالب ١» / «صف أ»; the spacing inside «» may vary.
    for (const variant of ["«طالب ١»", "«طالب 1»", "«طالب١»", "« طالب ١ »", "«طالب ۱»", "«طالب\u200f ١»", "«طالب\u00A0١»", "«طالب ٠١»"])
      expect([variant, r(variant)]).toEqual([variant, SARA]);
    for (const variant of ["«صف أ»", "«صف ا»", "«صف إ»", "«صفأ»", "« صف  أ »"]) expect([variant, r(variant)]).toEqual([variant, "عاشر 2"]);
    expect(r("«صف ب»")).toBe("Grade 10 Blue");
  });
  it("only the bracketed code is replaced: a glued conjunction or preposition before «» is kept as written", () => {
    const r = sealed().restore;
    expect(r("ل«طالب ١»، و«طالب ٢»، ب«صف أ»، ف«صف ب»")).toBe("ل" + SARA + "، و" + LINA + "، بعاشر 2، فGrade 10 Blue");
  });
  it("unknown, partial or malformed codes are left exactly as written (no guessed name)", () => {
    const r = sealed().restore;
    for (const text of ["«طالب ٣»", "الطالب ١٠", "«طالب ١٢٣»", "طالبين ١", "الطلاب ١ و٢ و٣", "«صف ج»", "صف بشكل جيد", "الصف الأول", "صف أ٢", "x«طالب»"]) expect([text, r(text)]).toEqual([text, text]);
    expect(r("الطلاب ١ و«طالب ٢»")).toBe("الطلاب ١ و" + LINA);
  });
  it("two students with the same name keep two codes and both read as that name", () => {
    const p = createPseudonyms({ students: [{ key: "a", name: SARA }, { key: "b", name: SARA }] });
    const s = p.seal(p.student("a", SARA) + " " + p.student("b", SARA) + " " + p.text(SARA));
    expect(s.text).toBe("«طالب ١» «طالب ٢» «طالب ١»");
    expect(s.restore(s.text)).toBe([SARA, SARA, SARA].join(" "));
  });
  it("the map is not reachable from what is returned (only functions and the outgoing text)", () => {
    const p = make();
    const s = sealAll(p, "x");
    const visible = JSON.stringify([p, s, Object.keys(p), Object.keys(s)]);
    for (const { name } of [...STUDENTS, ...CLASSES]) expect([name, visible.includes(name)]).toEqual([name, false]);
    expect(Object.keys(s).sort()).toEqual(["restore", "text"]);
  });
});

// Review Fix 1 — restoration must never show a WRONG name (the owner decision): one pass, no code glued to a word, no bare
// student code, compound names, and the equivalences the record promises.
describe("I1-RF1 restoration never shows a wrong name", () => {
  it("N1: a restored student name that looks like a class code is never re-read («صفا خالد» stays «صفا خالد»)", () => {
    const p = createPseudonyms({ students: [{ key: "s", name: "صفا خالد" }], classes: [{ key: "c", name: "العاشر" }] });
    const s = p.seal(p.student("s", "صفا خالد") + " " + p.cls("c", "العاشر"));
    expect(s.text).toBe("«طالب ١» «صف أ»");
    expect(s.restore("«طالب ١» تحتاج مراجعة الجبر مع «صف أ».")).toBe("صفا خالد تحتاج مراجعة الجبر مع العاشر.");
  });
  it("N1 (reverse): a restored class name that looks like a student code is never re-read", () => {
    const p = createPseudonyms({ students: [{ key: "a", name: "سارة" }, { key: "b", name: "منى" }], classes: [{ key: "c", name: "الطالب ٢" }] });
    const s = p.seal(p.cls("c", "x") + p.student("a", "سارة") + p.student("b", "منى"));
    expect(s.restore("«صف أ» ثم «طالب ١» ثم «طالب ٢»")).toBe("الطالب ٢ ثم سارة ثم منى");
  });
  it("N2: a class code glued to the next letters is an ordinary word («صفر», «الصفر», «صفًا», «الصفا», «صفي», «صفك»), even with 26+ classes", () => {
    const classes = Array.from({ length: 30 }, (_, i) => ({ key: "k" + i, name: "صف رقم " + i }));
    const p = createPseudonyms({ classes });
    const s = p.seal(classes.map(c => p.cls(c.key, c.name)).join(" "));
    const text = "حصل بعض الطلاب على صفر وعلامة الصفر تتكرر؛ اجعل الطلاب صفًا واحدًا عند الصفا، صفي وصفك وصفأ.";
    expect(s.restore(text)).toBe(text);
    expect(s.restore("صف أ و«صف ر»")).toBe("صف أ وصف رقم 9");   // Review Fix 2: only inside «» is it a code
  });
  it("N3: a bare «طالب» + number is ordinary text and stays as written", () => {
    const p = createPseudonyms({ students: [1, 2, 3].map(n => ({ key: "s" + n, name: "اسم " + n })) });
    const s = p.seal(["s1", "s2", "s3"].map(k => p.student(k, "x")).join(" "));
    for (const text of ["خصّص لكل طالب 3 تمارين إضافية.", "أعطِ كل طالب ٢ مهمة.", "طالب 1 من كل 5 لم يسلّم.", "اختر طالب ١ وطالبة ٢.", "طالب ٣"]) expect([text, s.restore(text)]).toEqual([text, text]);
    expect(s.restore("«طالب ٣» والطالب ٢ ولطالب ١")).toBe("اسم 3 والطالب ٢ ولطالب ١");   // Review Fix 2: only inside «»
  });
  it("N4: compound names are found with and without the space after «عبد» / «أبو»", () => {
    const p = createPseudonyms({ students: [{ key: "a", name: "عبد الرحمن خالد" }, { key: "b", name: "عبدالله يوسف" }, { key: "c", name: "أبو بكر سالم" }] });
    const s = p.seal(p.text("مشروع عبدالرحمن خالد وتقرير عبد الله يوسف وعرض ابوبكر سالم"));
    expect(s.text).toBe("مشروع «طالب ١» وتقرير «طالب ٢» وعرض «طالب ٣»");
  });
  it("N5: ta marbuta / ha and alef maqsura / ya are the same letter when searching a name", () => {
    const p = createPseudonyms({ students: [{ key: "a", name: "سارة" }, { key: "b", name: "منى" }] });
    expect(p.seal(p.text("ساره ومني")).text).toBe("«طالب ١» و«طالب ٢»");
  });
  it("N5: a code is never read inside a longer word (start-of-word boundary)", () => {
    const p = createPseudonyms({ students: [{ key: "a", name: "سارة" }], classes: [{ key: "c", name: "العاشر" }] });
    const s = p.seal(p.student("a", "سارة") + p.cls("c", "العاشر"));
    for (const text of ["مطالب ١", "يصف أ", "تصف أ"]) expect([text, s.restore(text)]).toEqual([text, text]);
  });
  it("seal() drops a private-use character the draft holds outside a placeholder", () => {
    expect(createPseudonyms().seal("x\uE123y\uF8FF").text).toBe("xy");
  });
});

// Review Fix 2 — the re-review's findings: two names equal once the spaces are dropped (M1), a student or class code restored only
// in its bracketed form (M3), and the guards the reviewer's surviving mutants showed untested (M2).
describe("I1-RF2 every registered name is searched, and a code is restored only inside «»", () => {
  const NOOR_GLUED = "نورالدين خالد", NOOR_SPACED = "نور الدين خالد";
  it("M1: two names that differ only by a space are BOTH masked, whichever is registered first", () => {
    for (const order of [[NOOR_GLUED, NOOR_SPACED], [NOOR_SPACED, NOOR_GLUED]]) {
      const p = createPseudonyms({ students: order.map((name, i) => ({ key: "s" + i, name })) });
      const s = p.seal(p.text("مشروع مشترك مع " + NOOR_SPACED + " وتقرير " + NOOR_GLUED));
      for (const name of [NOOR_GLUED, NOOR_SPACED, "نور الدين", "نورالدين"]) expect([order[0], name, s.text.includes(name)]).toEqual([order[0], name, false]);
      // each spelling takes the code of the student who holds exactly that spelling, so the teacher reads it back unchanged
      expect(s.restore(s.text)).toBe("مشروع مشترك مع " + NOOR_SPACED + " وتقرير " + NOOR_GLUED);
    }
  });
  it("M1: a spelling that matches two different students only through the dropped spaces is masked and restored as its code", () => {
    const p = createPseudonyms({ students: [{ key: "a", name: NOOR_GLUED }, { key: "b", name: NOOR_SPACED }] });
    const s = p.seal(p.student("a", NOOR_GLUED) + " " + p.student("b", NOOR_SPACED) + " | " + p.text("مع نور الدينخالد"));
    expect(s.text).toBe("«طالب ١» «طالب ٢» | مع «طالب ٣»");
    expect(s.restore(s.text)).toBe(NOOR_GLUED + " " + NOOR_SPACED + " | مع «طالب ٣»");   // ambiguous: the code shows, never a guess
  });
  it("M1: the same name spelled the same way by two students still reads as that name", () => {
    const p = createPseudonyms({ students: [{ key: "a", name: NOOR_SPACED }, { key: "b", name: NOOR_SPACED }] });
    const s = p.seal(p.text("مع نورالدين خالد"));
    expect(s.text).toBe("مع «طالب ١»");
    expect(s.restore(s.text)).toBe("مع " + NOOR_SPACED);
  });
  it("M3: a student or class code outside «» is ordinary text and stays exactly as the provider wrote it", () => {
    const p = createPseudonyms({ students: [1, 2, 3].map(n => ({ key: "s" + n, name: "اسم " + n })), classes: [{ key: "a", name: "العاشر" }, { key: "b", name: "التاسع" }] });
    const s = p.seal(["s1", "s2", "s3"].map(k => p.student(k, "x")).join(" ") + " " + p.cls("a", "x") + " " + p.cls("b", "x"));
    for (const text of ["حاول الطالب 3 مرات.", "سلّم الطالب 1 من 3 واجبات.", "خصّص لطالب 3 أسئلة إضافية.", "الطالب ٢", "للطالب ١", "بطالب ٢", "والطالب ١",
      "طالب ١", "الصف ب", "صف أ", "بالصف أ", "صف ب يحتاج دعمًا", "«الطالب ٢»", "«لطالب ٢»", "«طالبٌ ١»", "«طالـب ١»", "«صـف أ»", "«الصف أ»"])
      expect([text, s.restore(text)]).toEqual([text, text]);
  });
  it("M3: inside «» the code is restored with any digit family and any spacing; what is outside «» is kept as written", () => {
    const p = createPseudonyms({ students: [1, 2, 3].map(n => ({ key: "s" + n, name: "اسم " + n })), classes: [{ key: "a", name: "العاشر" }, { key: "b", name: "التاسع" }] });
    const s = p.seal(["s1", "s2", "s3"].map(k => p.student(k, "x")).join(" ") + " " + p.cls("a", "x") + " " + p.cls("b", "x"));
    expect(s.restore("«طالب ٣» و«طالب 2» ول«طالب ۱» و« طالب\u00A03 » و«طالب١» في «صف ب» وب«صفأ» و«  صف أ »")).toBe("اسم 3 واسم 2 ولاسم 1 واسم 3 واسم 1 في التاسع وبالعاشر والعاشر");
  });
  it("one pass: a restored name that itself holds a bracketed code is never read again", () => {
    const p = createPseudonyms({ students: [{ key: "a", name: "سارة" }, { key: "b", name: "منى «صف أ»" }], classes: [{ key: "c", name: "مجموعة «طالب ٢»" }] });
    const s = p.seal(p.cls("c", "x") + p.student("a", "x") + p.student("b", "x"));
    expect(s.restore("«صف أ» ثم «طالب ١» ثم «طالب ٢»")).toBe("مجموعة «طالب ٢» ثم سارة ثم منى «صف أ»");
  });
  it("K9: a compound name stored glued after «أبو» is found spaced, and stored spaced is found glued", () => {
    for (const [stored, written] of [["أبوبكر سالم", "أبو بكر سالم"], ["أبو بكر سالم", "أبوبكر سالم"], ["عبدالله يوسف", "عبد الله يوسف"]]) {
      const p = createPseudonyms({ students: [{ key: "a", name: stored }] });
      expect([stored, p.seal(p.text("عرض " + written)).text]).toEqual([stored, "عرض «طالب ١»"]);
    }
  });
  it("K10: an invisible joiner between the words of a name does not let it through", () => {
    const p = createPseudonyms({ students: [{ key: "a", name: "سارة الأولى" }] });
    for (const gap of ["\u200c", "\u200f ", "\u2066", "\uFEFF", " \u200b"]) expect([gap.codePointAt(0), p.seal(p.text("مع سارة" + gap + "الأولى")).text]).toEqual([gap.codePointAt(0), "مع «طالب ١»"]);
  });
  it("K11: the collision read is broader than restoration — a teacher's «صفب» takes ب out of use and comes back as written", () => {
    const p = createPseudonyms({ classes: [{ key: "a", name: "العاشر" }, { key: "b", name: "التاسع" }] });
    const s = p.seal(p.text("مراجعة «صفب» و«طالب١»") + "\n" + p.cls("a", "x") + " " + p.cls("b", "x"));
    expect(s.text.split("\n")[1]).toBe("«صف أ» «صف ت»");
    expect(s.restore(s.text)).toBe("مراجعة «صفب» و«طالب١»\nالعاشر التاسع");
  });
  it("K14: a tatweel is not a separator in a class code («صفـر» stays a word, inside «» too)", () => {
    const classes = Array.from({ length: 30 }, (_, i) => ({ key: "k" + i, name: "صف رقم " + i }));
    const p = createPseudonyms({ classes });
    const s = p.seal(classes.map(c => p.cls(c.key, c.name)).join(" "));
    for (const text of ["صفـر", "«صفـر»", "«صف ـر»", "«صفـ ر»"]) expect([text, s.restore(text)]).toEqual([text, text]);
    expect(s.restore("«صف ر»")).toBe("صف رقم 9");
  });
});
