// The BGR4 import school, shared by the import tests that need it whole (BGR42): three homeroom classes, an account for every identity
// number of the synthetic workbook but three, the layer's seed rules, and (optionally) DANA as a second coordinator with her own
// second factor. Synthetic data only.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";
import { ALIA, BASIL, CARMEL, DANA, platform, own, mfa, cohortWithCoordinator, activateSeedRules } from "./bagrut-platform.js";
import { readXlsxWorkbook } from "../../../src/reports/xlsxRead.ts";

const cjs = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
const { studentCodeHash } = cjs("../../src/lib/student-auth.js");
const { totpAt, base32Decode } = cjs("../../src/lib/identity/totp.js");

export const expected = JSON.parse(readFileSync(join(HERE, "bagrut", "expected.json"), "utf8"));
export const grid = await readXlsxWorkbook(readFileSync(join(HERE, "bagrut", "sample-class-workbook.xlsx")));
export const SHEETS = { "יב 01": "cA", "יב 02": "cB", "יב 03": "cC" };
export const NOBODY = "000000136", OUTSIDE = "000000135", MOVED = "000000113";
export const userIdOf = identity => "u" + identity.slice(-3);

/** → { p, cohortId, secrets: { [CARMEL], [DANA]? } } */
export async function importSchool({ second = true } = {}) {
  const p = platform();
  p.mem.setJson("platform/classes/cC.json", { schemaVersion: 1, classId: "cC", name: "يب 03 تجريبي", ownerId: BASIL, studentIds: [] });
  p.mem.setJson("platform/classes/cOut.json", { schemaVersion: 1, classId: "cOut", name: "صف خارج الطبقة", ownerId: ALIA, studentIds: [] });
  const byClass = { cA: [], cB: [], cC: [], cOut: [] };
  const seen = new Set();
  for (const s of expected.students) {
    if (seen.has(s.identity) || s.identity === NOBODY) continue;
    seen.add(s.identity);
    const classId = s.identity === OUTSIDE ? "cOut" : s.identity === MOVED ? "cA" : SHEETS[s.sheet];
    const userId = userIdOf(s.identity), ownerId = classId === "cA" || classId === "cOut" ? ALIA : BASIL;
    p.mem.setJson("platform/users/" + userId + ".json", { schemaVersion: 3, role: "student", userId, displayName: "حساب " + userId, classId, ownerId, identityNumber: s.identity, code: s.identity });
    p.mem.setJson("platform/auth/" + studentCodeHash(s.identity) + ".json", { userId });
    byClass[classId].push(userId);
  }
  for (const [classId, ids] of Object.entries(byClass)) p.mem.setJson("platform/classes/" + classId + ".json", { ...p.mem.getJson("platform/classes/" + classId + ".json"), studentIds: ids });
  const { cohortId, secret } = await cohortWithCoordinator(p);
  const secrets = { [CARMEL]: secret };
  await own(p, "add-homeroom", { cohortId, classId: "cC" });
  await activateSeedRules(p, cohortId);
  if (second) {
    const added = await own(p, "add-coordinator", { cohortId, accountId: DANA });
    const start = await mfa(p, DANA, "enrol-start", { enrolmentCode: added.jsonBody.enrolmentCode });
    secrets[DANA] = base32Decode(start.jsonBody.secret);
    expect((await mfa(p, DANA, "enrol-confirm", { code: totpAt(secrets[DANA], p.clock.t) })).status).toBe(200);
  }
  return { p, cohortId, secrets };
}
