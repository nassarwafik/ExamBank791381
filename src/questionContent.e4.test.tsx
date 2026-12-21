import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { promptText } from "./questionContent";
import QuestionTextBlock from "./QuestionTextBlock";

// RF4-963-1 — every case here is an ordinary legacy question (the student card draws its text table).
const OPEN = { type: "open", structuredTable: false };

// The old single-paragraph snapshots now require two exact regions and the warning.
// Review fix 5 (RF5-963-2): each paragraph carries unicode-bidi: plaintext, so every line takes its own direction; the text is unchanged.
function splitMarkup(first: string, rest: string) {
  return `<div style="white-space:pre-wrap;overflow-wrap:anywhere"><p style="unicode-bidi:plaintext">${first}</p></div><div role="note" style="white-space:pre-wrap;overflow-wrap:anywhere;border-inline-start:3px solid currentColor;padding-inline-start:0.75em"><strong>لا يظهر للطالب في نص السؤال القديم، وقد يُعرض له نص منسّق بدلًا منه</strong><p style="unicode-bidi:plaintext">${rest}</p></div>`;
}

describe("E4 question visibility in RTL views", () => {
  it("keeps a logical OR continuation and the following question", () => {
    const text = "if (vlan == 10\n|| vlan == 20)\nمتى يتحقق الشرط؟";
    expect(renderToStaticMarkup(<QuestionTextBlock text={text} question={OPEN} />)).toBe(splitMarkup("if (vlan == 10", "|| vlan == 20)\nمتى يتحقق الشرط؟"));
  });

  it("preserves a Cisco filter in CRLF input", () => {
    const text = "show ip interface brief\r\n| include up\r\nما المنافذ المعروضة؟";
    expect(renderToStaticMarkup(<QuestionTextBlock text={text} question={OPEN} />)).toBe(splitMarkup("show ip interface brief", "| include up\r\nما المنافذ المعروضة؟"));
  });

  it("keeps a single pipe-delimited example when there is no table body", () => {
    const text = "فسّر هذا السطر\n| VLAN | Port |\nثم اكتب الأمر";
    expect(renderToStaticMarkup(<QuestionTextBlock text={text} question={OPEN} />)).toBe(splitMarkup("فسّر هذا السطر", "| VLAN | Port |\nثم اكتب الأمر"));
  });

  it("keeps the filter before a real table without repeating the table in prose", () => {
    const text = "show vlan brief\n| include 20\nأكمل الجدول\n| VLAN | الحالة |\n| 20 | active |";
    const html = renderToStaticMarkup(<QuestionTextBlock text={text} question={OPEN} />);
    expect(html).toContain("<p style=\"unicode-bidi:plaintext\">show vlan brief</p>");
    expect(html).toContain("<strong>لا يظهر للطالب في نص السؤال القديم، وقد يُعرض له نص منسّق بدلًا منه</strong><p style=\"unicode-bidi:plaintext\">| include 20\nأكمل الجدول</p>");
    expect(html.match(/active/g)).toHaveLength(1);
  });

  it("shows a leading header line exactly as the student prompt shows it", () => {
    // The student card prints promptText(text) — here the raw header line — above the table. Review fix 2: the teacher sees the same.
    const text = "| الأمر | الإجابة |\n| show vlan brief | |";
    expect(promptText(text)).toBe("| الأمر | الإجابة |");
    const html = renderToStaticMarkup(<QuestionTextBlock text={text} question={OPEN} />);
    expect(html).toContain("<p style=\"unicode-bidi:plaintext\">| الأمر | الإجابة |</p>");
    expect(html).not.toContain("لا يظهر للطالب");
  });

  it("isolates read-only column labels and values without reversing the columns", () => {
    const text = "تتبّع البرنامج\n| السطر | Output: |\n| Console.WriteLine(i); | النتيجة |";
    const html = renderToStaticMarkup(<QuestionTextBlock text={text} question={OPEN} />);
    expect(html).toContain('<th scope="col"><bdi dir="auto">Output:</bdi></th>');
    expect(html).toContain('<td><bdi dir="auto">Console.WriteLine(i);</bdi></td><td><bdi dir="auto">النتيجة</bdi></td>');
    expect(html.match(/Console\.WriteLine/g)).toHaveLength(1);
  });
});

describe("E4 review — distinguish the legacy student prompt from extra teacher text", () => {
  for (const eol of ["\n", "\r\n"]) {
    it.each([
      ["if (a", "|| b)", "ما النتيجة؟"],
      ["show vlan brief", "| include 20", "أي شبكة؟"],
      ["فسّر", "| VLAN | Port |", "اكتب الأمر"],
    ])("flags the exact hidden continuation after %s (" + JSON.stringify(eol) + ")", (start, next, end) => {
      const text = [start, next, end].join(eol);
      expect(promptText(text)).toBe(start);
      const html = renderToStaticMarkup(<QuestionTextBlock text={text} question={OPEN} />);
      expect(html).toContain("<p style=\"unicode-bidi:plaintext\">" + start + "</p>");
      expect(html).toContain("<strong>لا يظهر للطالب في نص السؤال القديم، وقد يُعرض له نص منسّق بدلًا منه</strong><p style=\"unicode-bidi:plaintext\">" + next + eol + end + "</p>");
      expect(html.match(/white-space:pre-wrap/g)).toBeTruthy();
    });

    it("keeps interleaved and trailing instructions once (" + JSON.stringify(eol) + ")", () => {
      const text = ["أكمل", "| س | ص |", "اقرأ", "| أ | ب |", "ثم اشرح"].join(eol);
      const html = renderToStaticMarkup(<QuestionTextBlock text={text} question={OPEN} />);
      expect(html).toContain("لا يظهر للطالب");
      expect(html).toContain("<p style=\"unicode-bidi:plaintext\">اقرأ" + eol + "ثم اشرح</p>");
      expect(html.match(/ثم اشرح/g)).toHaveLength(1);
      expect(html.match(/<table>/g)).toHaveLength(1);
    });

    it("keeps the visible instruction after indented rows (" + JSON.stringify(eol) + ")", () => {
      const text = ["أكمل", "  | س | ص |", "  | أ | ب |", "ثم اشرح"].join(eol);
      const html = renderToStaticMarkup(<QuestionTextBlock text={text} question={OPEN} />);
      expect(promptText(text)).toBe(text);
      // The student prompt keeps the indented rows as text (promptText cuts only at a line that starts with «|»), so the teacher's
      // paragraph is the same text, rows included (review fix 2).
      expect(html).toContain("<p style=\"unicode-bidi:plaintext\">" + text + "</p>");
      expect(html).not.toContain("لا يظهر للطالب");
      expect(html.match(/<table>/g)).toHaveLength(1);
    });
  }

  it("does not repeat an indented table row in the note (" + "rows are classified after trimming" + ")", () => {
    for (const eol of ["\n", "\r\n"]) {
      const text = ["أكمل", "| س | ص |", "  | أ | ب |", "\t| ج | د |", "ثم اشرح"].join(eol);
      const html = renderToStaticMarkup(<QuestionTextBlock text={text} question={OPEN} />);
      expect(html).toContain("<strong>لا يظهر للطالب في نص السؤال القديم، وقد يُعرض له نص منسّق بدلًا منه</strong><p style=\"unicode-bidi:plaintext\">ثم اشرح</p>");
      expect(html.match(/ج/g)).toHaveLength(1);
    }
  });

  it("does not flag a complete ordinary table as missing prose", () => {
    const text = "أكمل\n| س | ص |\n| أ | ب |";
    expect(renderToStaticMarkup(<QuestionTextBlock text={text} question={OPEN} />)).not.toContain("لا يظهر للطالب");
  });
});

describe("E4 review fix 2 — the teacher's paragraph is exactly the student's legacy prompt", () => {
  const paragraph = (html: string) => {
    const m = html.match(/^<div style="white-space:pre-wrap;overflow-wrap:anywhere"><p style="unicode-bidi:plaintext">([\s\S]*?)<\/p><\/div>/);
    return m ? m[1] : "";
  };
  const decode = (s: string) => s.replace(/&quot;/g, "\"").replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  for (const eol of ["\n", "\r\n"]) {
    it.each([
      ["leading table", ["| س | ص |", "| أ | ب |"]],
      ["leading table then instruction", ["| س | ص |", "| أ | ب |", "ثم اشرح"]],
      ["indented rows", ["أكمل", "  | س | ص |", "  | أ | ب |", "ثم اشرح"]],
      ["tab-indented rows", ["أكمل", "\t| س | ص |", "\t| أ | ب |"]],
      ["indented header then flush row", ["أكمل", "  | س | ص |", "| أ | ب |", "ثم اشرح"]],
      ["Cisco filter", ["show vlan brief", "| include 20", "ثم اشرح"]],
      ["ordinary table", ["أكمل", "| س | ص |", "| أ | ب |"]],
      ["single line with pipes", ["echo a | grep a"]],
    ])("%s (" + JSON.stringify(eol) + ")", (_label, lines) => {
      const text = (lines as string[]).join(eol);
      expect(decode(paragraph(renderToStaticMarkup(<QuestionTextBlock text={text} question={OPEN} />)))).toBe(promptText(text));
    });
  }
});

describe("E4 review fix 2 — the note never claims the student cannot see lines a rich stem may show", () => {
  const text = "show vlan brief\n| include 20\nثم اشرح الناتج";
  it("names the possible rich stem in the one fixed note", () => {
    const html = renderToStaticMarkup(<QuestionTextBlock text={text} question={OPEN} />);
    expect(html).toContain("<strong>لا يظهر للطالب في نص السؤال القديم، وقد يُعرض له نص منسّق بدلًا منه</strong><p style=\"unicode-bidi:plaintext\">| include 20\nثم اشرح الناتج</p>");
    expect(html).not.toContain("<strong>لا يظهر للطالب في نص السؤال القديم</strong>");
  });
});
