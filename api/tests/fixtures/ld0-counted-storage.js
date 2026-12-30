"use strict";
// LD0 — the COUNTED, DELAYED storage seen by the real handlers (docs/enterprise-ld0-local-load-harness.md §3). It lives with the
// fixtures so that the DR1 storage-names guard (memory-container.js) still attributes each write to the api/src code that issued it.
//
// wrapContainer() returns a container with the same surface as the one platform-storage drives (getBlobClient().download() /
// getProperties() / deleteIfExists() / getBlobLeaseClient(), getBlockBlobClient().upload(), listBlobsFlat()), over either the
// in-memory fixture or a real Blob Storage container client. Nothing is mocked: every call reaches the underlying container. It adds:
//
//   1. COUNTING — every storage round trip is recorded by kind (download, properties, upload, list, delete, leaseAcquire,
//      leaseRelease, other) and outcome (ok, 404, 409, 412, leaseRefused, error), with bytes read / written, and attributed to the
//      request that issued it through AsyncLocalStorage (the harness runs each request inside `run(context, fn)`).
//   2. LATENCY (memory only) — a delay before every round trip, drawn uniformly in [minMs, maxMs] from the REQUEST's own seeded
//      stream (so a request's draws do not depend on what else runs), the MODEL of Blob Storage's per-call latency.
//   3. AN AZURE-LIKE LEASE (memory, lease "azure") — a held lease REFUSES a second holder at once with 409 LeaseAlreadyPresent, as
//      Blob Storage does, instead of the fixture's FIFO queue; the real withAssignmentLock then retries with its own back-off and
//      throws its busy error. A lease expires after its duration, like Azure's. Lease "fifo" keeps the fixture's queue (an ideal
//      queue, for comparison).
//
// A real Blob Storage container (target azure-blob, H1-5) gets counting only: its latency and its leases are real.
const { AsyncLocalStorage } = require("node:async_hooks");

const KINDS = Object.freeze(["download", "properties", "upload", "list", "delete", "leaseAcquire", "leaseRelease", "other"]);
const OUTCOMES = Object.freeze(["ok", "404", "409", "412", "leaseRefused", "error"]);
const LIST_PAGE = 5000;   // Azure bills a listing per page of at most 5 000 names

const als = new AsyncLocalStorage();
const sleep = ms => (ms > 0 ? new Promise(r => setTimeout(r, ms)) : Promise.resolve());

function outcomeOf(e) {
  const status = Number(e && (e.statusCode ?? (e.response && e.response.status)) || 0);
  const code = String(e && (e.code || (e.details && e.details.errorCode)) || "");
  if (code === "LeaseAlreadyPresent") return "leaseRefused";
  if (status === 404) return "404";
  if (status === 409) return "409";
  if (status === 412) return "412";
  return "error";
}

function bytesOfDownload(r) {
  if (!r) return 0;
  if (typeof r.contentLength === "number") return r.contentLength;
  if (Array.isArray(r.readableStreamBody)) return r.readableStreamBody.reduce((s, b) => s + (b ? b.length : 0), 0);
  return 0;
}

/**
 * @param {object} inner         the underlying container (memory fixture or ContainerClient)
 * @param {object} opts          { latency: { minMs, maxMs } | null, lease: "azure" | "fifo" | "real", onUnattributed?(rec) }
 */
function wrapContainer(inner, opts = {}) {
  const latency = opts.latency || null;
  const leaseMode = opts.lease || "real";
  const held = new Map();   // lock blob name → { owner, expiresAt } (Azure-like lease model)
  const unattributed = opts.onUnattributed || (() => {});

  function record(kind, outcome, bytes) {
    const ctx = als.getStore();
    const rec = { kind, outcome, bytes: bytes || 0 };
    if (ctx && typeof ctx.record === "function") ctx.record(rec); else unattributed(rec);
  }
  async function delay() {
    if (!latency) return;
    const ctx = als.getStore();
    if (!ctx || typeof ctx.rnd !== "function") return;   // setup and invariant reads are not delayed
    await sleep(latency.minMs + Math.floor(ctx.rnd() * (latency.maxMs - latency.minMs + 1)));
  }
  async function counted(kind, fn, bytesIn) {
    await delay();
    try {
      const r = await fn();
      record(kind, "ok", kind === "download" ? bytesOfDownload(r) : bytesIn);
      return r;
    } catch (e) {
      record(kind, outcomeOf(e), 0);
      throw e;
    }
  }

  function azureLikeLease(name) {
    const me = {};
    return {
      async acquireLease(duration) {
        await delay();
        const now = Date.now(), cur = held.get(name);
        if (cur && cur.owner !== me && cur.expiresAt > now) {
          record("leaseAcquire", "leaseRefused", 0);
          const e = new Error("LeaseAlreadyPresent"); e.statusCode = 409; e.code = "LeaseAlreadyPresent"; throw e;
        }
        const seconds = Number(duration) > 0 ? Number(duration) : 60;
        held.set(name, { owner: me, expiresAt: now + seconds * 1000 });
        record("leaseAcquire", "ok", 0);
        return { leaseId: "ld0-lease" };
      },
      async releaseLease() {
        await delay();
        const cur = held.get(name);
        if (cur && cur.owner === me) { held.delete(name); record("leaseRelease", "ok", 0); return {}; }
        record("leaseRelease", "409", 0);
        const e = new Error("LeaseIdMismatchWithLeaseOperation"); e.statusCode = 409; throw e;
      }
    };
  }

  function wrapLeaseClient(client) {
    return new Proxy(client, {
      get(target, prop) {
        const v = Reflect.get(target, prop);
        if (prop === "acquireLease") return (...a) => counted("leaseAcquire", () => v.apply(target, a));
        if (prop === "releaseLease") return (...a) => counted("leaseRelease", () => v.apply(target, a));
        return typeof v === "function" ? v.bind(target) : v;
      }
    });
  }

  function wrapBlobClient(name, client) {
    return new Proxy(client, {
      get(target, prop) {
        const v = Reflect.get(target, prop);
        if (typeof v !== "function") return v;
        if (prop === "download") return (...a) => counted("download", () => v.apply(target, a));
        if (prop === "getProperties") return (...a) => counted("properties", () => v.apply(target, a));
        if (prop === "deleteIfExists" || prop === "delete") return (...a) => counted("delete", () => v.apply(target, a));
        if (prop === "getBlobLeaseClient") {
          return (...a) => (leaseMode === "azure" ? azureLikeLease(name) : wrapLeaseClient(v.apply(target, a)));
        }
        if (prop === "upload") return (...a) => counted("upload", () => v.apply(target, a), Number(a[1]) || 0);
        if (prop === "exists") return (...a) => counted("properties", () => v.apply(target, a));
        if (prop === "getBlockBlobClient") return (...a) => wrapBlobClient(name, v.apply(target, a));
        return (...a) => { const r = v.apply(target, a); if (r && typeof r.then === "function") return counted("other", () => r); return r; };
      }
    });
  }

  function wrapListing(iterable) {
    return {
      [Symbol.asyncIterator]() {
        const it = iterable[Symbol.asyncIterator]();
        let seen = 0, started = false;
        return {
          async next() {
            if (!started || (seen > 0 && seen % LIST_PAGE === 0)) {
              started = true;
              await delay();
              try { const r = await it.next(); record("list", "ok", 0); if (!r.done) seen++; return r; }
              catch (e) { record("list", outcomeOf(e), 0); throw e; }
            }
            const r = await it.next();
            if (!r.done) seen++;
            return r;
          },
          return: it.return ? (...a) => it.return(...a) : undefined
        };
      },
      byPage(o) {
        const pages = iterable.byPage(o);
        return (async function* () {
          const it = pages[Symbol.asyncIterator]();
          for (;;) {
            await delay();
            let r;
            try { r = await it.next(); } catch (e) { record("list", outcomeOf(e), 0); throw e; }
            if (r.done) return;
            record("list", "ok", 0);
            yield r.value;
          }
        })();
      }
    };
  }

  const wrapped = {
    getBlobClient: name => wrapBlobClient(name, inner.getBlobClient(name)),
    getBlockBlobClient: name => wrapBlobClient(name, inner.getBlockBlobClient(name)),
    listBlobsFlat: o => wrapListing(inner.listBlobsFlat(o))
  };
  // The document caches key their entries by the container's URL when it has one (a real ContainerClient), else by the object.
  if (typeof inner.url === "string") Object.defineProperty(wrapped, "url", { value: inner.url, enumerable: false });
  if (typeof inner.containerName === "string") Object.defineProperty(wrapped, "containerName", { value: inner.containerName, enumerable: false });
  return wrapped;
}

/** Runs fn inside a request context (attribution + the request's latency stream). */
function runInContext(ctx, fn) { return als.run(ctx, fn); }

/** A fresh tally: counts[kind][outcome], bytes read / written. */
function emptyTally() {
  const t = { bytesRead: 0, bytesWritten: 0 };
  for (const k of KINDS) { t[k] = {}; for (const o of OUTCOMES) t[k][o] = 0; }
  return t;
}
function addRecord(tally, rec) {
  tally[rec.kind][rec.outcome] += 1;
  if (rec.outcome === "ok" && rec.kind === "download") tally.bytesRead += rec.bytes;
  if (rec.outcome === "ok" && rec.kind === "upload") tally.bytesWritten += rec.bytes;
}
function addTally(into, from) {
  for (const k of KINDS) for (const o of OUTCOMES) into[k][o] += from[k][o];
  into.bytesRead += from.bytesRead; into.bytesWritten += from.bytesWritten;
  return into;
}
/** Round trips by kind (every outcome counts: a 404 or a refused lease is still a billed round trip). */
function opsByKind(tally) {
  const out = {};
  for (const k of KINDS) out[k] = OUTCOMES.reduce((s, o) => s + tally[k][o], 0);
  out.total = KINDS.reduce((s, k) => s + out[k], 0);
  return out;
}

module.exports = { KINDS, OUTCOMES, LIST_PAGE, wrapContainer, runInContext, emptyTally, addRecord, addTally, opsByKind, outcomeOf };
