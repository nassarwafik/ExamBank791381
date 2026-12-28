import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runInventory } from "./deleted-student-identity-inventory.mjs";

// PR-15 — the dry-run inventory script on SYNTHETIC data: it reads a local directory laid out like the storage container, prints counts
// only, changes no file, never reads a storage connection string, and refuses to run without a fixture directory.

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "deleted-student-identity-inventory.mjs");
const NAME = "سلمى اختبار", ID = "300000017";
const dirs = [];
afterEach(() => { while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true }); });

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "pr15-inventory-"));
  dirs.push(root);
  const put = (name, value) => { const p = join(root, ...name.split("/")); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, typeof value === "string" ? value : JSON.stringify(value)); };
  put("platform/users/s2.json", { userId: "s2", role: "student", displayName: "باقٍ", code: "300000025" });
  put("platform/submissions/a1/gone1.json", { assignmentId: "a1", studentId: "gone1", studentCode: ID, studentName: NAME, attempts: [{ score: 7 }] });
  put("platform/submissions/a1/s2.json", { assignmentId: "a1", studentId: "s2", studentCode: "300000025", studentName: "باقٍ", attempts: [] });
  put("platform/submissions/a2/gone1.json", "{broken");
  put("platform/feed/c1/a1_gone1.json", { studentId: "gone1", studentDisplayName: NAME, shareWithClass: true });
  put("platform/games/live-challenge-sessions/AAAAAA.json", { participants: [{ studentId: "gone1", displayName: NAME }] });
  return root;
}
const hashes = root => {
  const out = {};
  const walk = d => { for (const e of readdirSync(d)) { const p = join(d, e); if (statSync(p).isDirectory()) walk(p); else out[p] = createHash("sha256").update(readFileSync(p)).digest("hex"); } };
  walk(root);
  return out;
};

describe("PR-15 dry-run inventory script", () => {
  it("prints counts only and changes no file", async () => {
    const root = fixture();
    const before = hashes(root);
    const lines = [];
    expect(await runInventory(["--fixture", root], { log: l => lines.push(l) })).toBe(0);
    const report = JSON.parse(lines.join("\n"));
    expect(report).toMatchObject({
      dryRun: true, applied: false, users: 1, pendingRemovalRecords: 0,
      submissions: { ofDeletedStudents: 2, withIdentity: 1, alreadyRemoved: 0, unreadable: 1 },
      feedPosts: { ofDeletedStudents: 1, withIdentity: 1 },
      liveSessions: { scanned: 1, withDeletedStudentName: 1, entriesWithName: 1 },
      deletedStudentsWithLeftovers: 1
    });
    expect(lines.join("\n")).not.toMatch(/gone1|s2|300000|سلمى|باقٍ/);
    expect(hashes(root)).toEqual(before);
  });
  it("refuses without a fixture directory, and never reads a storage connection string", () => {
    const r = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8", env: { PATH: process.env.PATH, AZURE_STORAGE_CONNECTION_STRING: "UseDevelopmentStorage=true" } });
    expect(r.status).toBe(2);
    expect(r.stdout).toContain("--fixture");
    expect(readFileSync(SCRIPT, "utf8")).not.toMatch(/AZURE_STORAGE_CONNECTION_STRING|getContainer|BlobServiceClient|process\.env/);
  });
  it("runs as a command on a fixture", () => {
    const root = fixture();
    const r = spawnSync(process.execPath, [SCRIPT, "--fixture", root], { encoding: "utf8" });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).submissions.withIdentity).toBe(1);
  });
});
