// @vitest-environment happy-dom
// WL (docs/enterprise-883589-web-languages-plan.md) — the three learning editors through the REAL activity host:
//   • exact registry identity (family, key, version), each editor its own lazy chunk;
//   • a config the strict reader refuses → «غير متوفر حاليًا», never a guess;
//   • the result follows the text AT ONCE — no «run» button: SQL rows, the XML tree / table, the page preview and its notes;
//   • a mistake is said in Arabic with its line, and the last good result stays;
//   • an exercise's goals are ticked as they come true; the solution is not in the page before «أظهر الحل»;
//   • the preview frame is fully sandboxed; nothing typed ever leaves the page (the interaction events carry no text).
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, act } from "@testing-library/react";
import LearningActivityHost from "../activities/LearningActivityHost";
import { productionActivityRegistry, type LearningActivityEvent } from "../activities/engine";
import type { SimulationBlock } from "../content/types";

afterEach(() => { cleanup(); });

const block = (key: string, config: Record<string, unknown>, version = 1): SimulationBlock => ({
  id: "wl", type: "simulation", origin: "teacher-enrichment", simulationType: key, version, title: "تجربة",
  capabilities: { fullscreen: true, reset: true, interactive: true }, config, fallback: { text: "محرّر" },
});
const mount = async (b: SimulationBlock, onEvent?: (e: LearningActivityEvent) => void) => {
  const r = render(<LearningActivityHost block={b} courseId="883589w" emit={onEvent} />);
  await waitFor(() => { if (!r.container.querySelector(".weblab, .weblab-empty")) throw new Error("not yet"); });
  return r;
};
const type = async (c: HTMLElement, text: string) => { await act(async () => { fireEvent.change(c.querySelector("textarea.weblab-code-input")!, { target: { value: text } }); }); };
const grid = (c: HTMLElement, n = 0) => [...c.querySelectorAll(".weblab-grid")[n].querySelectorAll("tbody tr")].map(tr => [...tr.querySelectorAll("td")].slice(1).map(td => td.textContent));
const goalsMet = (c: HTMLElement) => [...c.querySelectorAll(".weblab-goal")].map(g => g.getAttribute("data-met") === "true");

describe("registry identity", () => {
  it.each(["sql-editor", "xml-editor", "web-editor"])("%s resolves by exact family, key and version", key => {
    expect(productionActivityRegistry.resolve(block(key, {}))?.key).toBe(key);
    expect(productionActivityRegistry.resolve(block(key, {}, 2))).toBeUndefined();
    expect(productionActivityRegistry.resolve({ ...block(key, {}), type: "animation", animationType: key } as never)).toBeUndefined();
  });
  it.each(["sql-editor", "xml-editor", "web-editor"])("%s says it is unavailable for a config it does not expect", async key => {
    const r = await mount(block(key, { mode: "example", surprise: true }));
    expect(r.container.querySelector(".weblab-empty")?.textContent).toBe("هذا النشاط التفاعلي غير متوفر حاليًا.");
    expect(r.container.querySelector("textarea")).toBeNull();
  });
});

describe("the SQL editor", () => {
  it("shows the result of the first text at once, and follows every change — no run button", async () => {
    const r = await mount(block("sql-editor", { mode: "example", starter: "SELECT bankCode, bankName FROM Banks WHERE bankCode < 12 ORDER BY bankCode" }));
    expect(grid(r.container)).toEqual([["10", "بنك لئومي"], ["11", "بنك ديسكونت"]]);
    expect(screen.queryByRole("button", { name: /تشغيل|نفّذ/ })).toBeNull();
    await type(r.container, "SELECT COUNT(*) AS n FROM cheque");
    expect(grid(r.container)).toEqual([["220"]]);
    expect([...r.container.querySelectorAll(".weblab-grid th")].map(th => th.textContent)).toEqual(["#", "n"]);
  });
  it("says a mistake in Arabic with its line, marks the line, and keeps the last good result dimmed", async () => {
    const r = await mount(block("sql-editor", { mode: "example", starter: "SELECT bankName FROM Banks WHERE bankCode = 10" }));
    await type(r.container, "SELECT bankName\nFROM Banks\nWHERE bankCod = 10");
    expect(r.container.querySelector(".weblab-error")?.textContent).toMatch(/^السطر 3: العمود «bankCod» غير موجود في الجدول Banks\. هل قصدت «bankCode»؟/);
    expect(r.container.querySelector('.weblab-code-gutter span[data-error="true"]')?.textContent).toBe("3");
    expect(r.container.querySelector(".weblab-output")?.getAttribute("data-stale")).toBe("true");
    expect(grid(r.container)).toEqual([["بنك لئومي"]]);
    await type(r.container, "SELECT bankName\nFROM Banks\nWHERE bankCode = 11");
    expect(r.container.querySelector(".weblab-error")).toBeNull();
    expect(grid(r.container)).toEqual([["بنك ديسكونت"]]);
  });
  it("a change shows what it did and the table after it; the same text never inserts twice", async () => {
    const r = await mount(block("sql-editor", { mode: "example", starter: "" }));
    const sql = "INSERT INTO Banks VALUES (31, N'بنك جديد', NULL);\nDELETE FROM cheque";
    await type(r.container, sql);
    const text = r.container.querySelector(".weblab-output")!.textContent!;
    expect(text).toContain("INSERT — أُضيف صف واحد في الجدول Banks");
    expect(text).toContain("DELETE بلا WHERE");
    expect(text).toContain("الجدول Banks بعد التنفيذ — 7 صفوف");
    expect(text).toContain("الجدول cheque بعد التنفيذ — لا صفوف");
    await type(r.container, sql + " ");
    expect(r.container.querySelector(".weblab-output")!.textContent).toContain("الجدول Banks بعد التنفيذ — 7 صفوف");   // a fresh database each time
  });
  it("lists the database's tables with their keys", async () => {
    const r = await mount(block("sql-editor", { mode: "example", starter: "" }));
    expect([...r.container.querySelectorAll(".weblab-schema-name")].map(n => n.textContent)).toEqual(["WorkKinds (9)", "Banks (6)", "Persons (10)", "business (30)", "cheque (220)"]);
    expect(r.container.querySelectorAll('.weblab-schema-cols li[data-key="pk"]').length).toBe(5);
    expect(r.container.querySelectorAll('.weblab-schema-cols li[data-key="fk"]').length).toBe(4);
    expect((await mount(block("sql-editor", { mode: "example", starter: "", schema: false }))).container.querySelector(".weblab-schema")).toBeNull();
  });
  it("ticks an exercise's goals as they come true, and keeps the solution out of the page until asked", async () => {
    const events: LearningActivityEvent[] = [];
    const solution = "SELECT PersonFirstName, PersonAge FROM Persons WHERE PersonAge > 40 ORDER BY PersonAge DESC";
    const r = await mount(block("sql-editor", {
      mode: "task", starter: "SELECT * FROM Persons", solution, hints: ["أي عمودين؟", "الترتيب التنازلي: DESC"],
      goals: [{ label: "الاسم والعمر لمن فوق الأربعين، من الأكبر", check: "result", expected: solution, ordered: true }, { label: "استعملت ORDER BY", check: "uses", feature: "orderBy" }],
    }), e => events.push(e));
    expect(goalsMet(r.container)).toEqual([false, false]);
    expect(r.container.textContent).not.toContain("PersonAge > 40");
    await type(r.container, "SELECT PersonFirstName, PersonAge FROM Persons WHERE PersonAge > 40 ORDER BY PersonAge");
    expect(goalsMet(r.container)).toEqual([false, true]);
    expect(r.container.querySelector(".weblab-done")?.textContent).toBe("");
    await type(r.container, "select personfirstname, personage from persons where personage > 40 order by personage desc");
    expect(goalsMet(r.container)).toEqual([true, true]);
    expect(r.container.querySelector(".weblab-done")?.textContent).toBe("أحسنت! أنجزت المهمة كلها.");
    fireEvent.click(screen.getByRole("button", { name: "تلميح" }));
    expect(r.container.querySelectorAll(".weblab-hint").length).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "تلميح آخر" }));
    expect(screen.queryByRole("button", { name: /تلميح/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "أظهر الحل" }));
    expect(r.container.querySelector(".weblab-solution-code")?.textContent).toBe(solution);
    await waitFor(() => { if (!events.some(e => e.type === "interaction" && e.name === "weblab-done")) throw new Error("no event"); });
    expect(JSON.stringify(events)).not.toMatch(/select|personage/i);   // what was typed never travels in an event
  });
  it("«حقن SQL»: the query is built from what is typed in the box, and shown", async () => {
    const r = await mount(block("sql-editor", { mode: "example", starter: "", inject: { label: "اسم المستخدم", template: "SELECT PersonFirstName FROM Persons WHERE PersonFirstName = N'{input}'", value: "أحمد" } }));
    expect(grid(r.container)).toEqual([["أحمد"]]);
    expect((r.container.querySelector("textarea") as HTMLTextAreaElement).readOnly).toBe(true);
    await act(async () => { fireEvent.change(r.container.querySelector("input.weblab-input")!, { target: { value: "x' OR 1 = 1 --" } }); });
    expect((r.container.querySelector("textarea") as HTMLTextAreaElement).value).toBe("SELECT PersonFirstName FROM Persons WHERE PersonFirstName = N'x' OR 1 = 1 --'");
    expect(grid(r.container).length).toBe(10);
  });
});

describe("the XML editor", () => {
  const doc = "<Banks>\n  <Bank code=\"10\"><Name>بنك لئومي</Name></Bank>\n  <Bank code=\"11\"><Name>بنك ديسكونت</Name></Bank>\n</Banks>";
  it("shows the tree at once, and the table of a list of records", async () => {
    const r = await mount(block("xml-editor", { mode: "example", starter: doc }));
    expect(r.container.querySelector(".weblab-ok")?.textContent).toContain("الوثيقة سليمة");
    expect([...r.container.querySelectorAll(".weblab-node-name")].map(n => n.textContent)).toEqual(["Banks", "Bank", "Name", "Bank", "Name"]);
    expect([...r.container.querySelectorAll(".weblab-node-attr")].map(n => n.textContent)).toEqual(['code="10"', 'code="11"']);
    fireEvent.click(screen.getByRole("button", { name: "جدول" }));
    expect([...r.container.querySelectorAll(".weblab-grid th")].map(th => th.textContent)).toEqual(["#", "code (خاصية)", "Name"]);
    expect(grid(r.container)).toEqual([["10", "بنك لئومي"], ["11", "بنك ديسكونت"]]);
  });
  it("says why a document is not well-formed, with the line; and the tree comes back when it is repaired", async () => {
    const r = await mount(block("xml-editor", { mode: "example", starter: doc }));
    await type(r.container, doc.replace("</Name></Bank>\n  <Bank code=\"11\">", "</name></Bank>\n  <Bank code=\"11\">"));
    expect(r.container.querySelector(".weblab-error")?.textContent).toMatch(/^السطر 2: <\/name> لا يطابق <Name>/);
    expect(r.container.querySelector(".weblab-tree")).toBeNull();
    expect(r.container.querySelector('.weblab-code-gutter span[data-error="true"]')?.textContent).toBe("2");
    await type(r.container, doc);
    expect(r.container.querySelector(".weblab-error")).toBeNull();
    expect(r.container.querySelector(".weblab-tree")).not.toBeNull();
  });
  it("ticks the goals", async () => {
    const r = await mount(block("xml-editor", { mode: "task", starter: "<Banks>\n</Banks>", solution: doc, goals: [{ label: "سليمة", check: "wellFormed" }, { label: "بنكان", check: "count", path: "Banks/Bank", min: 2 }] }));
    expect(goalsMet(r.container)).toEqual([true, false]);
    await type(r.container, doc);
    expect(goalsMet(r.container)).toEqual([true, true]);
  });
});

describe("the web editor", () => {
  const html = "<!DOCTYPE html>\n<html lang=\"ar\" dir=\"rtl\">\n<head>\n<title>صفحتي</title>\n<link rel=\"stylesheet\" href=\"style.css\">\n</head>\n<body>\n<h1>مرحبا</h1>\n</body>\n</html>";
  const frame = (c: HTMLElement) => c.querySelector("iframe.weblab-frame") as HTMLIFrameElement;
  it("draws the page in a fully sandboxed frame written from text, and redraws it on every change", async () => {
    const r = await mount(block("web-editor", { mode: "example", html, css: "h1 { color: red; }" }));
    const f = frame(r.container);
    expect(f.getAttribute("sandbox")).toBe("");
    expect(f.getAttribute("src")).toBeNull();
    expect(f.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(f.getAttribute("srcdoc")).toContain("<h1>مرحبا</h1>");
    expect(f.getAttribute("srcdoc")).toContain("<style>h1 { color: red; }</style>");
    expect(f.getAttribute("srcdoc")).toContain("default-src 'none'");
    await type(r.container, html.replace("مرحبا", "أهلًا<script>alert(1)</script>"));
    expect(frame(r.container).getAttribute("srcdoc")).toContain("<h1>أهلًا</h1>");
    expect(frame(r.container).getAttribute("srcdoc")).not.toContain("<script");
    expect(r.container.querySelector(".weblab-notes")?.textContent).toContain("<script> لا يعمل");
  });
  it("has a file for the CSS, and a phone-width preview", async () => {
    const r = await mount(block("web-editor", { mode: "example", html, css: "h1 { color: red; }" }));
    fireEvent.click(screen.getByRole("button", { name: "style.css" }));
    await type(r.container, "h1 { color: blue }\nh1 { colr: red; }");
    expect(frame(r.container).getAttribute("srcdoc")).toContain("color: blue");
    expect(r.container.querySelector(".weblab-notes")?.textContent).toContain("style.css — الخاصية «colr» غير معروفة");
    fireEvent.click(screen.getByRole("button", { name: "هاتف" }));
    expect(r.container.querySelector(".weblab-frame-wrap")?.getAttribute("data-width")).toBe("phone");
    const plain = await mount(block("web-editor", { mode: "example", html: "<p>نص</p>", fragment: true }));
    expect(plain.container.querySelectorAll(".weblab-tab-file").length).toBe(0);
    expect(plain.container.querySelector(".weblab-notes")).toBeNull();
  });
  it("names a beginner's mistake with its line, and ticks the goals", async () => {
    const r = await mount(block("web-editor", { mode: "task", html: "<h1>عنوان", fragment: true, solution: { html: "<h1>عنوان</h1>\n<p>فقرة</p>" },
      goals: [{ label: "عنوان h1", check: "element", selector: "h1" }, { label: "فقرة", check: "element", selector: "p" }, { label: "بلا أخطاء", check: "clean" }] }));
    expect(goalsMet(r.container)).toEqual([true, false, false]);
    expect(r.container.querySelector(".weblab-notes .weblab-error")?.textContent).toBe("السطر 1: الوسم <h1> (السطر 1) لم يُغلق. أضف </h1>.");
    await type(r.container, "<h1>عنوان</h1>\n<p>فقرة</p>");
    expect(goalsMet(r.container)).toEqual([true, true, true]);
    expect(r.container.querySelector(".weblab-notes")).toBeNull();
  });
});
