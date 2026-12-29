// How the generators write content into a TypeScript module. The recorded steps of a trace are data, not text to review by type: a book
// holds megabytes of them, and as object literals they took the type checker over its 4 GB of memory. They are written as the text of
// one JSON.parse, one step per line; everything else stays a literal the checker reads against ContentModule.
const LRI = "\u2066", PDI = "\u2069";
const recorded = (key, v) => key === "steps" && Array.isArray(v) && v.length > 0 && v[0] !== null && typeof v[0] === "object" && "l" in v[0];
const literal = text => text.replace(/[\\`]|\$\{/g, x => "\\" + x);

/** JSON for a generated source file; the invisible isolates are written as escapes, so a reviewer sees them (`isolates: false` leaves them to the caller). */
export function sourceJson(value, indent, { isolates = true } = {}) {
  const steps = [];
  const text = JSON.stringify(value, (key, v) => (recorded(key, v) ? "__STEPS_" + (steps.push(v) - 1) + "__" : v), indent);
  const out = text.replace(/"__STEPS_(\d+)__"/g, (_, i) => "JSON.parse(`[\n" + steps[Number(i)].map(s => literal(JSON.stringify(s))).join(",\n") + "\n]`)");
  return isolates ? out.replaceAll(LRI, "\\u2066").replaceAll(PDI, "\\u2069") : out;
}
