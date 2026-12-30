// Phase H1-3 (docs/enterprise-h1-3-membership-index.md §6) — the owner's tool for the per-class member index and the per-teacher class
// index (api/src/lib/member-index.js). Owner session only; every POST needs a recent second-factor check (step-up):
//
//   GET  /api/owner-member-index           → { ok, maintenance, setting, lastRepair, settled, recheckNotBefore, quarantined, reads }
//                                            read only; `settled`: the last repair was complete and no re-check is owed (H1-4 needs it)
//                                            H1-4 `reads`: the MEMBER_INDEX_READS mode, whether the teacher reads may trust the index now
//                                            (and the reason when not), the last recorded unmaintained write, this instance's counters and
//                                            the stored shadow / fallback signal (counts and hashed keys only) — still read only
//   POST /api/owner-member-index/verify    → { ok, report }     the index against the full scan (every population); writes nothing
//   POST /api/owner-member-index/repair  { apply?, confirm?, reason? } → { ok, report }
//        a DRY RUN unless `apply` is exactly true AND `confirm` is "REPAIR_MEMBER_INDEX" AND a reason is given; applying is refused while
//        the server setting MEMBER_INDEX_MAINTENANCE is not "on" (an index nobody maintains would go stale at once). An applied repair
//        is RECORDED BEFORE it runs (P10-L, recordOwnerChange): a record that cannot be written is answered 503 AUDIT_UNAVAILABLE and
//        the repair never starts; a repair that fails after its record gets a «not applied» mark with the same operation id.
//
// H1-4 wires the seven teacher reads (api/src/lib/member-index-reads.js); switching MEMBER_INDEX_READS is the owner's action on the server
// setting, never a request. Nothing here runs by itself, and nothing here deletes a source document: the repair writes only under
// platform/member-index/.
const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const { recordOwnerAuditEventStrict, recordOwnerChange } = require("../lib/audit-log");
const { requireOwnerSession, stepUpDenial, NO_STORE } = require("../lib/identity/owner-session");
const memberIndex = require("../lib/member-index");
const memberIndexReads = require("../lib/member-index-reads");

const CONFIRM = "REPAIR_MEMBER_INDEX";
const MIN_REASON = 5, MAX_REASON = 500;
const reply = (status, body) => ({ status, headers: NO_STORE, jsonBody: body });
/** The verdict without the detail lists (ids are pointers, not names, but the counts are what the owner reads). */
const summary = r => ({ verdict: r.verdict, ok: r.ok, counts: r.counts, truthIssues: r.truthIssues.slice(0, 20) });

async function handler(request, deps = {}, obs = null) {
  const nowMs = deps.now ? deps.now() : Date.now();
  const ownerAudit = deps.recordOwnerAuditEvent || recordOwnerAuditEventStrict;
  const method = String(request.method || "GET").toUpperCase();
  const action = String(request.params?.action || "").toLowerCase();

  const auth = await requireOwnerSession(request, deps);
  if (!auth.ok) return auth.response;
  const { owner, session, container } = auth;
  const actor = "owner:" + owner.accountId;
  const libDeps = { ...(deps.memberIndex ? { memberIndex: deps.memberIndex } : {}), ...(deps.memberIndexReads ? { memberIndexReads: deps.memberIndexReads } : {}) };

  try {
    if (method === "GET" && !action) {
      const { state } = await memberIndex.readState(container);
      const last = state.lastRepair || null;
      const reads = await memberIndexReads.readsStatus(container, libDeps, state);
      return reply(200, { ok: true, maintenance: memberIndex.isMaintenanceEnabled(libDeps), setting: memberIndex.MAINTENANCE_SETTING, lastRepair: last, settled: !!last && last.settled === true, recheckNotBefore: last && Number(last.recheckNotBefore) > 0 ? new Date(last.recheckNotBefore).toISOString() : null, quarantined: Object.keys(state.quarantine || {}).sort(), reads });
    }
    if (method !== "POST" || !["verify", "repair"].includes(action)) return reply(404, { ok: false, code: "NOT_FOUND", error: "غير موجود." });
    const denial = stepUpDenial(session, nowMs);
    if (denial) return denial;
    let body = {};
    try { const b = await request.json(); body = b && typeof b === "object" ? b : {}; } catch { body = {}; }

    if (action === "verify") {
      const v = await memberIndex.verifyMemberIndex(container);
      return reply(200, { ok: true, report: { ok: v.ok, index: summary(v.index), reads: Object.fromEntries(Object.entries(v.reads).map(([k, r]) => [k, summary(r)])) } });
    }

    const apply = body.apply === true;
    if (apply) {
      if (body.confirm !== CONFIRM) return reply(400, { ok: false, code: "CONFIRM_REQUIRED", error: "اكتب عبارة التأكيد لتنفيذ الإصلاح." });
      const reason = String(body.reason || "").replace(/\s+/g, " ").trim();
      if (reason.length < MIN_REASON || reason.length > MAX_REASON) return reply(400, { ok: false, code: "REASON_REQUIRED", error: "اكتب سبب الإصلاح." });
      if (!memberIndex.isMaintenanceEnabled(libDeps)) return reply(409, { ok: false, code: "MAINTENANCE_OFF", error: "صيانة الفهرس غير مفعّلة على الخادم، فلا يُبنى فهرس لا يُحدَّث." });
      // P10-L: the strict record FIRST; the repair runs only once it is written (its counts are in the answer)
      return await recordOwnerChange(container, { actor, action: "owner.memberIndex.repaired", targetType: "member-index", targetId: "platform", targetLabel: "فهرس الأعضاء", details: { reason } }, async () => {
        const report = await memberIndex.repairMemberIndex(container, { apply: true, deps: libDeps });
        return reply(200, { ok: true, report });
      }, { write: ownerAudit });
    }
    return reply(200, { ok: true, report: await memberIndex.repairMemberIndex(container, { apply: false, deps: libDeps }) });
  } catch (e) {
    if (e instanceof memberIndex.MemberIndexError && e.code === "MAINTENANCE_OFF") return reply(409, { ok: false, code: "MAINTENANCE_OFF", error: "صيانة الفهرس غير مفعّلة على الخادم." });
    obs?.logError?.("owner.memberIndex.error", e, { action });
    return reply(503, { ok: false, code: "MEMBER_INDEX_UNAVAILABLE", error: "تعذر تنفيذ العملية على الفهرس حاليًا. حاول مرة أخرى." });
  }
}

app.http("ownerMemberIndex", { methods: ["GET", "POST"], authLevel: "anonymous", route: "owner-member-index/{action?}", handler: withObservability("owner-member-index", handler) });
module.exports = { handler, CONFIRM };
