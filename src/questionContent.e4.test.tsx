import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QuestionTextBlock, promptText } from "./questionContent";

// The old single-paragraph snapshots now require two exact regions and the warning.
function splitMarkup(first: string, rest: string) {
  return `<div style="white-space:pre-wrap;overflow-wrap:anywhere"><p>${first}</p></div><div role="note" style="white-space:pre-wrap;overflow-wrap:anywhere;border-inline-start:3px solid currentColor;padding-inline-start:0.75em"><strong>لا يظهر للطالب في نص السؤال القديم</strong><p>${rest}</p></div>`;
}

describe("E4 question visibility in RTL views", () => {
  it("keeps a logical OR continuation and the following question", () => {
    const text = "if (vlan == 10\n|| vlan == 20)\nمتى يتحقق الشرط؟";
    expect(renderToStaticMarkup(<QuestionTextBlock text={text} />)).toBe(splitMarkup("if (vlan == 10", "|| vlan == 20)\nمتى يتحقق الشرط؟"));
  });

  it("preserves a Cisco filter in CRLF input", () => {
    const text = "show ip interface brief\r\n| include up\r\nما المنافذ المعروضة؟";
    expect(renderToStaticMarkup(<QuestionTextBlock text={text} />)).toBe(splitMarkup("show ip interface brief", "| include up\r\nما المنافذ المعروضة؟"));
  });

  it("keeps a single pipe-delimited example when there is no table body", () => {
    const text = "فسّر هذا السطر\n| VLAN | Port |\nثم اكتب الأمر";
    expect(renderToStaticMarkup(<QuestionTextBlock text={text} />)).toBe(splitMarkup("فسّر هذا السطر", "| VLAN | Port |\nثم اكتب الأمر"));
  });

  it("keeps the filter before a real table without repeating the table in prose", () => {
    const text = "show vlan brief\n| include 20\nأكمل الجدول\n| VLAN | الحالة |\n| 20 | active |";
    const html = renderToStaticMarkup(<QuestionTextBlock text={text} />);
    expect(html).toContain("<p>show vlan brief</p>");
    expect(html).toContain("<strong>لا يظهر للطالب في نص السؤال القديم</strong><p>| include 20\nأكمل الجدول</p>");
    expect(html.match(/active/g)).toHaveLength(1);
  });

  it("does not duplicate a leading table header as a paragraph", () => {
    const text = "| الأمر | الإجابة |\n| show vlan brief | |";
    expect(renderToStaticMarkup(<QuestionTextBlock text={text} />)).not.toContain("<p>");
  });

  it("isolates read-only column labels and values without reversing the columns", () => {
    const text = "تتبّع البرنامج\n| السطر | Output: |\n| Console.WriteLine(i); | النتيجة |";
    const html = renderToStaticMarkup(<QuestionTextBlock text={text} />);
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
      const html = renderToStaticMarkup(<QuestionTextBlock text={text} />);
      expect(html).toContain("<p>" + start + "</p>");
      expect(html).toContain("<strong>لا يظهر للطالب في نص السؤال القديم</strong><p>" + next + eol + end + "</p>");
      expect(html.match(/white-space:pre-wrap/g)).toBeTruthy();
    });

    it("keeps interleaved and trailing instructions once (" + JSON.stringify(eol) + ")", () => {
      const text = ["أكمل", "| س | ص |", "اقرأ", "| أ | ب |", "ثم اشرح"].join(eol);
      const html = renderToStaticMarkup(<QuestionTextBlock text={text} />);
      expect(html).toContain("لا يظهر للطالب");
      expect(html).toContain("<p>اقرأ" + eol + "ثم اشرح</p>");
      expect(html.match(/ثم اشرح/g)).toHaveLength(1);
      expect(html.match(/<table>/g)).toHaveLength(1);
    });

    it("keeps the visible instruction after indented rows (" + JSON.stringify(eol) + ")", () => {
      const text = ["أكمل", "  | س | ص |", "  | أ | ب |", "ثم اشرح"].join(eol);
      const html = renderToStaticMarkup(<QuestionTextBlock text={text} />);
      expect(promptText(text)).toBe(text);
      expect(html).toContain("ثم اشرح");
      expect(html).not.toContain("لا يظهر للطالب");
      expect(html.match(/<table>/g)).toHaveLength(1);
    });
  }

  it("does not flag a complete ordinary table as missing prose", () => {
    const text = "أكمل\n| س | ص |\n| أ | ب |";
    expect(renderToStaticMarkup(<QuestionTextBlock text={text} />)).not.toContain("لا يظهر للطالب");
  });
});
