// CF1 (docs/enterprise-content-fixes-cf1.md §3, owner decision 2026-12-26 «في القارئ نفسه»): the direction of a choice text in the
// right-to-left reader — an answer option, an item to order or to classify, a left-hand term to match.
//
// The reader lays a choice out in an RTL box. A text with no Arabic of its own («Switch#», «-12», «int sum = 0;», «[0, 1]»,
// «2 + 3 + 4») then takes that direction, and the Unicode bidirectional algorithm moves its leading or trailing marks to the other
// end: «#Switch», «12-», «;int sum = 0». Each choice is therefore drawn in an isolate (<bdi>) whose direction comes from its own
// text:
//   • no Arabic letter at all → left to right (a command, a prompt, code, a number, an expression);
//   • Arabic in a C-like statement — it starts with a Latin letter and ends with «;» (`Console.WriteLine("أدخل عمرك:");`) → left to
//     right, so the code reads as code and its Arabic string as Arabic inside it;
//   • any other Arabic text → right to left, as before («PAN — شبكة شخصية», «ping و ipconfig», «IP الهدف»).
// A bare dir="auto" is not enough on either side: a text with no strong letter («-12», «2 + 3 + 4») falls back to the RTL parent,
// and an Arabic sentence that begins with a Latin term (220 choices in the books) would turn left to right. The isolate also keeps a
// choice from reordering the text around it. Presentation only: the text, its order in the DOM and what is read aloud are unchanged.
const ISOLATES = /[\u2066-\u2069]/g;
const RTL_LETTER = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
const CODE_STATEMENT = /^[A-Za-z_][\s\S]*;\s*$/;

/** The direction a choice text is drawn in (see the header), or undefined for an empty text. */
export function choiceTextDir(text: string): "ltr" | "rtl" | undefined {
  const t = String(text ?? "").replace(ISOLATES, "").trim();
  if (!t) return undefined;
  if (!RTL_LETTER.test(t)) return "ltr";
  return CODE_STATEMENT.test(t) ? "ltr" : "rtl";
}
