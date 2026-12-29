// DS4 — the pages of the course «مبنى المعطيات» a card may send the learner to: page id (without the course) → its unit and title. Derived
// from the course's own manifest, so a card never names a page that is not there.
import { readFileSync } from "node:fs";
const text = readFileSync(new URL("../../../src/learning/content/899271d/manifest.ts", import.meta.url), "utf8");
const manifest = JSON.parse(text.slice(text.indexOf("= {") + 2, text.lastIndexOf("};") + 1).replace('LEARNING_CONTENT_SCHEMA_VERSION', '0'));
export const UNITS = Object.fromEntries(manifest.modules.flatMap(m => m.lessons.flatMap(l => l.pages.map(p => [p.id.replace("899271d-", ""), "الوحدة " + Number(m.id.slice(-2)) + "، صفحة «" + p.title + "»"]))));
