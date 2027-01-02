// WEB1 — the ids a learner's saved work hangs on in «883589W»: page id → «block suffix:kind …», for stable-ids.test.ts.
//   node scripts/web-course/stable-ids.mjs > scripts/web-course/stable-ids.json   (used once, on the baseline; later only to ADD ids)
import { fileURLToPath } from "node:url";
import { buildCourse } from "../build-web-course.mjs";

const kindOf = b => b.type === "practice" ? b.question.kind : b.type === "simulation" ? b.simulationType + "/" + b.config.mode : b.type;
export function idRecord() {
  const out = {};
  for (const p of buildCourse().modules.flatMap(m => m.lessons.flatMap(l => l.pages))) out[p.id] = p.blocks.map(b => b.id.split("-").at(-1) + ":" + kindOf(b)).join(" ");
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) console.log(JSON.stringify(idRecord()).replaceAll('","', '",\n"'));
