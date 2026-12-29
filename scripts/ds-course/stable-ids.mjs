// DS0 — the ids a learner's saved work hangs on: page id → «block suffix:kind …», for stable-ids.test.ts.
import { fileURLToPath } from "node:url";

const kindOf = b => b.type === "practice" ? b.question.kind : b.simulationType ?? b.interactionType ?? b.guidedType ?? b.type;
export async function idRecord(courseId) {
  const { modules } = courseId === "899271d"
    ? (await import("../build-ds-course.mjs")).buildCourse()
    : await import("../build-bagrut-course.mjs").then(async m => m.buildCourse(await m.loadCourse(courseId)));
  const out = {};
  for (const p of modules.flatMap(m => m.lessons.flatMap(l => l.pages))) out[p.id] = p.blocks.map(b => b.id.split("-").at(-1) + ":" + kindOf(b)).join(" ");
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log(JSON.stringify({ "899271d": await idRecord("899271d"), "9899271": await idRecord("9899271") }, null, 0).replaceAll('","', '",\n"'));
}
