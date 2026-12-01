// WL (docs/enterprise-883589-web-languages-plan.md §6) — the XML editor's parser: what it accepts, what it refuses and why (in
// Arabic, with the line), agreement with the platform's own XML parser on well-formedness, and the exercise goals.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { childElements, elementsAt, ownText, parseXml, xmlRecords, XML_LIMITS } from "./xmlParse";
import { readXmlConfig, runXmlExercise } from "./xmlExercise";

const PERSONS = `<?xml version="1.0" encoding="utf-8"?>
<Persons>
  <!-- شخصان -->
  <Person id="1">
    <FirstName>ماهر</FirstName>
    <Village>عرابة</Village>
  </Person>
  <Person id="2">
    <FirstName>لينا &amp; سارة</FirstName>
    <Village/>
  </Person>
</Persons>`;
const ok = (text: string) => { const r = parseXml(text); if (!r.ok) throw new Error(r.error.message); return r; };
const bad = (text: string) => { const r = parseXml(text); return r.ok ? { message: "", line: 0, column: 0 } : r.error; };

describe("parseXml — a well-formed document", () => {
  it("reads elements, attributes, text, comments, entities and the empty element", () => {
    const r = ok(PERSONS);
    expect(r.declaration).toBe(true);
    expect(r.root.name).toBe("Persons");
    const people = childElements(r.root);
    expect(people.map(p => p.attributes)).toEqual([[{ name: "id", value: "1" }], [{ name: "id", value: "2" }]]);
    expect(people.map(p => p.line)).toEqual([4, 8]);
    expect(ownText(childElements(people[1])[0])).toBe("لينا & سارة");
    expect(childElements(people[1])[1]).toMatchObject({ name: "Village", children: [] });
    expect(r.root.children.some(c => c.kind === "comment" && c.text.includes("شخصان"))).toBe(true);
    expect(r.elements).toBe(7);
  });
  it("reads the five entities, numeric references and CDATA", () => {
    expect(ownText(ok("<a>&lt;b&gt; &quot;x&quot; &apos;y&apos; &#65;&#x42;</a>").root)).toBe("<b> \"x\" 'y' AB");
    expect(ownText(ok("<a><![CDATA[1 < 2 & 3]]></a>").root)).toBe("1 < 2 & 3");
    expect(ok("<a b='1' c=\"2\"/>").root.attributes).toEqual([{ name: "b", value: "1" }, { name: "c", value: "2" }]);
    expect(ok("﻿<a/>").root.name).toBe("a");
    expect(ok("<شخص><الاسم>علي</الاسم></شخص>").root.name).toBe("شخص");
  });
  it("finds elements by path and reads a list of records as a table", () => {
    const root = ok(PERSONS).root;
    expect(elementsAt(root, "Persons/Person/FirstName").map(ownText)).toEqual(["ماهر", "لينا & سارة"]);
    expect(elementsAt(root, "Person/FirstName")).toEqual([]);
    expect(xmlRecords(root)).toEqual({ record: "Person", columns: ["@id", "FirstName", "Village"], rows: [["1", "ماهر", "عرابة"], ["2", "لينا & سارة", ""]] });
    expect(xmlRecords(ok("<a><b><c><d/></c></b></a>").root)).toBeNull();           // a field holding elements
    expect(xmlRecords(ok("<a><b>1</b><c>2</c></a>").root)).toBeNull();             // children of different names
    expect(xmlRecords(ok("<a>نص</a>").root)).toBeNull();
  });
});

describe("parseXml — what is not well-formed, and why", () => {
  const cases: [string, string, number?][] = [
    ["<a><b></a>", "الوسم المفتوح هو <b>"],
    ["<a>\n<b>\n</a>", "أغلق <b> أولًا", 3],
    ["<Name>x</name>", "يفرّق بين الأحرف الكبيرة والصغيرة"],
    ["<a>\n<b>x", "فُتح في السطر 2 ولم يُغلق", 2],
    ["<a/><b/>", "عنصر جذر واحد فقط"],
    ["<a></a>\nنص", "بعد إغلاق العنصر الجذر", 2],
    ["نص<a/>", "قبل العنصر الجذر"],
    ["", "فارغة"],
    ["<!-- only -->", "لا يوجد عنصر جذر"],
    ["<a b=1/>", "بين علامتَي اقتباس"],
    ["<a b/>", "تحتاج قيمة"],
    ["<a b=\"1\" b=\"2\"/>", "مكتوبة مرتين"],
    ["<a b=\"1/>", "لم تُغلق"],
    ["<a b=\"x<y\"/>", "&lt;"],
    ["<a>Tom & Jerry</a>", "&amp;"],
    ["<a>&nbsp;</a>", "غير معروف في XML"],
    ["<a>&#0;</a>", "ليس رمز حرف صحيحًا"],
    ["<1a/>", "لا يبدأ برقم"],
    ["< a/>", "لا مسافة بعد <"],
    ["<a><!-- x -- y --></a>", "شرطتان"],
    ["<a><!-- x </a>", "لم يُغلق بـ -->"],
    ["<a>]]></a>", "]]>"],
    ["</a>", "بلا وسم مفتوح"],
    ["<a", "ينقصه >"],
    ["<a><b</a>", "قبل بداية وسم جديد"],
    ["\n<?xml version=\"1.0\"?><a/>", "أول شيء في الوثيقة"],
    ["<?xml version=\"1.0\"?><a><?xml version=\"1.0\"?></a>", "مرة واحدة فقط"],
    ["<?xml?><a/>", "<?xml version"],
    ["<!DOCTYPE a [<!ENTITY x \"y\">]><a>&x;</a>", "<!DOCTYPE …> غير مدعوم"],
    ["<a><!ENTITY x></a>", "غير مدعوم"],
  ];
  it.each(cases)("%s → …%s…", (text, part, line) => {
    const e = bad(text);
    expect(e.message).toContain(part);
    if (line) expect(e.line).toBe(line);
  });
  it("keeps to its limits", () => {
    expect(bad("<a>" + "<b>".repeat(XML_LIMITS.depth + 1)).message).toContain("تداخل عميق");
    expect(bad("<a>" + "<b/>".repeat(XML_LIMITS.nodes + 1) + "</a>").message).toContain("أكبر من حدّ");
    expect(bad("<a>" + "x".repeat(XML_LIMITS.bytes) + "</a>").message).toContain("64KB");
  });
  it("never expands anything: an entity it does not know is refused, a DOCTYPE is refused", () => {
    expect(bad("<!DOCTYPE lolz [<!ENTITY lol \"lol\"><!ENTITY lol2 \"&lol;&lol;\">]><lolz>&lol2;</lolz>").message).toContain("DOCTYPE");
    expect(bad("<a>&xxe;</a>").message).toContain("غير معروف");
  });
});

describe("agreement with the browser's XML parser on well-formedness", () => {
  // happy-dom's DOMParser is not a validating XML parser, so the reference here is the list itself: documents every conforming
  // parser accepts, and documents every conforming parser refuses (XML 1.0 well-formedness constraints).
  const WELL = ["<a/>", "<a></a>", "<a b=\"1\"/>", "<a>text</a>", "<a><b/><b/></a>", "<?xml version=\"1.0\"?>\n<a/>", "<a>&amp;&lt;&gt;</a>", "<a><!-- c --></a>", "<!-- c --><a/><!-- d -->",
    "<a xmlns:x=\"u\"><x:b/></a>", "<a\n  b=\"1\"\n  c='2'\n/>", "<a>  </a>", "<a.b-c_d/>", "<?xml version=\"1.0\" encoding=\"utf-8\"?><a><?pi x?></a>"];
  const ILL = ["<a>", "<a></b>", "<a><b></a></b>", "<a b=\"1\" b=\"1\"/>", "<a b=1/>", "<a>&</a>", "<a/><a/>", "x<a/>", "<a/>x", "<a b=\"<\"/>", "<a><</a>", "<-a/>", "<a b=\"1\"c=\"2\"/>"];
  it.each(WELL)("accepts %s", t => { expect(parseXml(t).ok).toBe(true); });
  it.each(ILL)("refuses %s", t => { expect(parseXml(t).ok).toBe(false); });
});

describe("the XML exercise", () => {
  const config = readXmlConfig({
    mode: "task", starter: "<Persons>\n</Persons>", solution: PERSONS,
    goals: [
      { label: "الوثيقة سليمة", check: "wellFormed" }, { label: "السطر الأول", check: "declaration" }, { label: "الجذر Persons", check: "root", name: "Persons" },
      { label: "شخصان", check: "count", path: "Persons/Person", min: 2, max: 2 }, { label: "لكل شخص id", check: "attribute", path: "Persons/Person", name: "id" },
      { label: "اسم ماهر", check: "text", path: "Persons/Person/FirstName", value: "ماهر" }, { label: "جدول", check: "records", min: 2, columns: ["FirstName", "Village"] },
    ],
  })!;
  it("reads its config strictly", () => {
    expect(config).not.toBeNull();
    expect(readXmlConfig({ mode: "example", starter: "<a/>" })).toMatchObject({ mode: "example", goals: [], hints: [] });
    for (const broken of [null, {}, { mode: "task", starter: "<a/>" }, { mode: "task", starter: "<a/>", goals: [], solution: "<a/>" }, { mode: "example", starter: 5 },
      { mode: "example", starter: "<a/>", extra: 1 }, { mode: "task", starter: "", solution: "<a/>", goals: [{ label: "x", check: "eval" }] },
      { mode: "task", starter: "", solution: "<a/>", goals: [{ label: "", check: "wellFormed" }] }, { mode: "task", starter: "", solution: "<a/>", goals: [{ label: "x", check: "count", path: "a//b" }] },
      { mode: "example", starter: "<a/>", goals: [{ label: "x", check: "wellFormed" }] }, { mode: "quiz", starter: "<a/>" }, { mode: "example", starter: "<a/>", hints: ["a", "b", "c", "d", "e"] }]) {
      expect(readXmlConfig(broken), JSON.stringify(broken)).toBeNull();
    }
  });
  it("ticks each goal when it holds, and none while the document is broken", () => {
    expect(runXmlExercise(config, PERSONS)).toMatchObject({ goals: [true, true, true, true, true, true, true], done: true });
    expect(runXmlExercise(config, config.starter).goals).toEqual([true, false, true, false, false, false, false]);
    expect(runXmlExercise(config, PERSONS.replace("</Persons>", "")).goals).toEqual([false, false, false, false, false, false, false]);
    expect(runXmlExercise(config, PERSONS.replace(' id="2"', "")).goals[4]).toBe(false);
    expect(runXmlExercise({ goals: [] }, "<a/>").done).toBe(false);
  });
});

describe("no way out of the parser", () => {
  it("its sources use no eval, network, storage or DOM", () => {
    for (const f of ["xmlParse.ts", "xmlExercise.ts"]) {
      const src = readFileSync(fileURLToPath(new URL("./" + f, import.meta.url)), "utf8");
      expect(src, f).not.toMatch(/\beval\s*\(|new Function|\bfetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|indexedDB|\bdocument\.|\bwindow\.|DOMParser|import\s*\(/);
    }
  });
});
