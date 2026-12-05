const storage = require("../platform-storage");
const { readScopeRoster } = require("./scope");
const { readLedger } = require("./ledger");

// TV — «تطوعي+»: the students of a RESOLVED scope with their ledgers. The roster comes only from the scope authority (lib/volunteer/scope.js
// readScopeRoster), so a list can never hold a student the scope does not hold; the ledgers are read a bounded number at a time.
// → [{ classId, name, gradeLevel, students: [{ userId, displayName, classId, gradeLevel, ledger }] }]
async function readRosterLedgers(container, scope, deps = {}, options = {}) {
  const classes = await readScopeRoster(container, scope, deps, options);
  const all = classes.flatMap(c => c.students);
  const ledgers = await storage.mapConcurrent(all, storage.getReadConcurrency(), s => readLedger(container, scope.center.centerId, s.userId, deps));
  const byId = new Map(all.map((s, i) => [s.userId, ledgers[i]]));
  return classes.map(c => ({ ...c, students: c.students.map(s => ({ ...s, ledger: byId.get(s.userId) })) }));
}

module.exports = { readRosterLedgers };
