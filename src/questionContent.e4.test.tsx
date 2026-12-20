import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QuestionTextBlock, promptText } from "./questionContent";

describe("E4 question visibility in RTL views", () => {
  it("keeps a logical OR continuation and the following question", () => {
    const text = "if (vlan == 10\n|| vlan == 20)\nمتى يتحقق الشرط؟";
    expect(promptText(text)).toBe(text);
    expect(renderToStaticMarkup(<QuestionTextBlock text={text} />)).toContain(text);
  });

  it("preserves a Cisco filter in CRLF input", () => {
    const text = "show ip interface brief\r\n| include up\r\nما المنافذ المعروضة؟";
    expect(promptText(text)).toBe(text);
  });

  it("keeps a single pipe-delimited example when there is no table body", () => {
    const text = "فسّر هذا السطر\n| VLAN | Port |\nثم اكتب الأمر";
    expect(promptText(text)).toBe(text);
  });

  it("keeps the filter before a real table without repeating the table in prose", () => {
    const text = "show vlan brief\n| include 20\nأكمل الجدول\n| VLAN | الحالة |\n| 20 | active |";
    expect(promptText(text)).toBe("show vlan brief\n| include 20\nأكمل الجدول");
  });

  it("does not duplicate a leading table header as a paragraph", () => {
    const text = "| الأمر | الإجابة |\n| show vlan brief | |";
    expect(promptText(text)).toBe("");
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
