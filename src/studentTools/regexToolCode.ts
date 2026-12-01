// WL-R (docs/enterprise-883589-web-languages-plan.md §18) — «محرّر Regex»: the helpers its panel uses (kept apart from the component).

/** At most this many values in each test list (each value is matched on every keystroke). */
export const REGEX_TOOL_VALUES_MAX = 15;

/** The pattern as C# code and as an HTML `pattern` (the browser checks the whole value: no ^ … $; an escaped \\$ stays). */
export function patternForCode(pattern: string): { csharp: string; html: string } {
  const html = pattern.replace(/^\^/, "").replace(/(?<!\\)\$$/, "");
  return {
    csharp: "Regex.IsMatch(value, @\"" + pattern.replace(/"/g, "\"\"") + "\")",
    html: "<input type=\"text\" pattern=\"" + html.replace(/&/g, "&amp;").replace(/"/g, "&quot;") + "\">",
  };
}
