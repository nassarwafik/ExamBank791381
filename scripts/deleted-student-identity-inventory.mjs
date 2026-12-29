#!/usr/bin/env node
// PR-15 — DRY-RUN inventory of the identity (identity number, name) that students deleted BEFORE PR-15 left in submissions, live game
// sessions and class feed events (docs/enterprise-pr15-deleted-student-data.md §6). It reads a LOCAL directory of JSON documents laid
// out like the storage container (<dir>/platform/submissions/<assignmentId>/<studentId>.json …) — synthetic test data or an export the
// owner made — and prints COUNTS ONLY (never a name, an identity number or an id). It writes nothing, it never connects to Azure (no
// connection string is read), and it has no «apply» mode: removing the identity from that existing data is a separate decision of the
// owner (AGENTS.md §10: no automatic storage migration, no deletion of old data without a plan and the owner's approval).
//
//   node scripts/deleted-student-identity-inventory.mjs --fixture <directory>
import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { inventoryDeletedStudentIdentity } = require("../api/src/lib/deleted-student-identity-inventory.js");

/** A read-only container over a directory: the two calls the inventory makes (list by prefix, download), nothing that writes. */
export function directoryContainer(root) {
  const base = resolve(root);
  const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : e.isFile() ? [relative(base, p).split(sep).join("/")] : [];
  });
  const names = walk(base).sort();
  const notFound = () => { const e = new Error("BlobNotFound"); e.statusCode = 404; e.code = "BlobNotFound"; return e; };
  return {
    listBlobsFlat({ prefix = "" } = {}) {
      return { async *[Symbol.asyncIterator]() { for (const name of names) if (name.startsWith(prefix)) yield { name }; } };
    },
    getBlobClient(name) {
      return {
        async download() {
          if (!names.includes(name)) throw notFound();
          return { readableStreamBody: [readFileSync(join(base, ...name.split("/")))] };
        }
      };
    }
  };
}

/** → exit code. `log` receives the report (counts) or a usage line. */
export async function runInventory(argv = process.argv.slice(2), { log = line => console.log(line) } = {}) {
  const at = argv.indexOf("--fixture");
  const dir = at >= 0 ? argv[at + 1] : "";
  if (!dir || !existsSync(dir) || !statSync(dir).isDirectory()) {
    log("usage: node scripts/deleted-student-identity-inventory.mjs --fixture <directory>   (dry run on a local copy; never connects to storage)");
    return 2;
  }
  const report = await inventoryDeletedStudentIdentity(directoryContainer(dir));
  log(JSON.stringify({ dryRun: true, applied: false, ...report }, null, 2));
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runInventory().then(code => { process.exitCode = code; }, e => { console.error("inventory failed: " + (e && e.name ? e.name : "error")); process.exitCode = 1; });
}
