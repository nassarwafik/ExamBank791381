// DS0 (docs/enterprise-ds-excellence.md) — a published id never moves. stable-ids.json records every page of the two data-structure books
// as they were published on the baseline (main 1e16c0bb): the page id and, in order, the id and the kind of each block. A learner's
// progress is stored under the page id and their answers under the block id, so every one of them must still exist, with the same kind
// and on the same page. What is added takes an id of its own (ADD / `num` in build-ds-course.mjs, `_own` in build-bagrut-course.mjs).
//   node scripts/ds-course/stable-ids.mjs   prints the record of the current content (used once, on the baseline).
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
// @ts-expect-error — plain ESM authoring tool, untyped on purpose.
import { idRecord } from "./stable-ids.mjs";

type Rec = Record<string, Record<string, string>>;
const published = JSON.parse(readFileSync(fileURLToPath(new URL("./stable-ids.json", import.meta.url)), "utf8")) as Rec;

describe("the published ids of the two data-structure books", () => {
  for (const cid of ["899271d", "9899271"]) {
    it(cid + " — every published page and block is still there, under its id and with its kind", async () => {
      const now = (await idRecord(cid)) as Record<string, string>;
      const lost: string[] = [];
      let moved = 0;
      expect(Object.keys(published[cid]).length).toBeGreaterThan(40);
      for (const [page, blocks] of Object.entries(published[cid])) {
        if (now[page] === undefined) { lost.push(page); continue; }
        const have = new Set(now[page].split(" "));
        for (const b of blocks.split(" ")) {
          if (have.has(b)) continue;
          // DS4: on a question page of the exam book the open worked program became the closed «الحل» window under the SAME id, and the
          // note / table that explained it moved inside. Neither ever held an answer of a learner. Nothing else may go.
          const [id, kind] = b.split(":");
          if (cid === "9899271" && kind === "code" && have.has(id + ":ds-solution")) { moved++; continue; }
          if (cid === "9899271" && ["callout", "table"].includes(kind) && blocks.split(" ").findIndex(x => x === b) >= blocks.split(" ").findLastIndex(x => x.endsWith(":practice"))) { moved++; continue; }
          lost.push(page + " " + b);
        }
      }
      expect(lost).toEqual([]);
      expect(moved).toBe(cid === "9899271" ? 67 : 0);
    }, 60000);
  }
});
