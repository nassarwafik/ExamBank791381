import { describe, it, expect } from "vitest";
import { inspect } from "node:util";
import { BlobServiceClient } from "@azure/storage-blob";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { createDocCache, loadJsonDocs, loadJsonEntries, docCacheUsage } from "../src/lib/etag-doc-cache.js";

// Phase MC1 (PF-19) — the shared ETag-verified document cache is bounded in BYTES, and a rotation of the shared access signature
// carried in the storage URL releases the old slot instead of leaving it behind. A kept text costs the larger of its UTF-8 size
// and its size in memory (1 byte per character, 2 when any character is not Latin-1). PF-10 stays: a storage error fails the
// request and never serves, or keeps, an older copy. Synthetic data only.
const P = "platform/users/";
const ACCOUNT = "https://acct.blob.core.windows.net";
const sas = (sig, container = "bank") => ACCOUNT + "/" + container + "?sv=2022-11-02&ss=b&srt=sco&sp=rl&se=2027-01-01T00:00:00Z&sig=" + sig;
const at = (ctx, url) => ({ ...ctx.container, url });
const costOf = doc => { const t = JSON.stringify(doc); return Math.max(Buffer.byteLength(t, "utf8"), /[\u0100-\uffff]/.test(t) ? 2 * t.length : t.length); };
const arabic = (id, n) => ({ id, t: "س".repeat(n) });                 // «س»: one character, two UTF-8 bytes, two bytes in memory
const one = { readConcurrency: 1 };                                       // deterministic order where eviction order matters
const entriesOf = async (ctx, names) => {
  const out = [];
  for await (const b of ctx.container.listBlobsFlat({ prefix: P })) if (names.includes(b.name)) out.push({ name: b.name, etag: b.properties.etag });
  return names.map(n => out.find(e => e.name === n));
};
const usage0 = { evictions: 0 };

describe("MC1 byte bound", () => {
  it("what a kept text costs: the larger of its UTF-8 size and its size in memory (hand-computed sizes)", async () => {
    const cases = [
      [{ id: "s", t: "plain ascii" }, 28],                // 28 characters, all ASCII: 28 either way
      [{ id: "l", t: "café".repeat(5) }, 42],             // Latin-1 only: 37 bytes in memory, 42 in UTF-8
      [arabic("a", 40), 114],                             // 57 characters, two bytes each in memory (keys too): 114; UTF-8 97
      [{ id: "c", t: "汉".repeat(30) }, 107],             // 47 characters: 94 in memory, 107 in UTF-8 (three bytes each)
      [{ id: "e", t: "ok \u{1F600} \u00e9" }, 48],       // 24 code units: 48 in memory, 27 in UTF-8
    ];
    for (const [doc, size] of cases) {
      expect(costOf(doc)).toBe(size);
      const ctx = createMemoryContainer({ [P + "a.json"]: doc }), cache = createDocCache();
      await loadJsonDocs(at(ctx, sas("A")), P, cache);
      expect(docCacheUsage(cache)).toEqual({ slots: 1, entries: 1, bytes: size, storedBytes: size, ...usage0 });
    }
  });

  it("a document whose size in bytes exceeds maxBytes is not kept, even when its character count fits", async () => {
    const doc = arabic("a", 60);
    expect(JSON.stringify(doc).length).toBeLessThan(100);
    expect(costOf(doc)).toBeGreaterThan(100);
    const ctx = createMemoryContainer({ [P + "a.json"]: doc }), cache = createDocCache({ maxBytes: 100 });
    await loadJsonDocs(at(ctx, sas("A")), P, cache);
    const again = await loadJsonDocs(at(ctx, sas("A")), P, cache);
    expect(again.stats).toEqual({ listed: 1, cached: 0, downloaded: 1 });
    expect(again.docs).toEqual([doc]);
  });

  it("the boundary is exact in bytes: a document of exactly maxBytes is kept, one byte more is not", async () => {
    for (const doc of [arabic("a", 40), { id: "e", t: "ok \u{1F600} \u00e9" }, { id: "s", t: "plain ascii" }, { id: "l", t: "café".repeat(5) }, { id: "c", t: "汉".repeat(30) }]) {
      const size = costOf(doc);
      const fits = createDocCache({ maxBytes: size }), over = createDocCache({ maxBytes: size - 1 });
      const ctx = createMemoryContainer({ [P + "a.json"]: doc });
      for (const cache of [fits, over]) await loadJsonDocs(at(ctx, sas("A")), P, cache);
      const hit = await loadJsonDocs(at(ctx, sas("A")), P, fits);
      expect(hit.stats.cached).toBe(1);
      expect(hit.docs).toEqual([doc]);
      expect(docCacheUsage(fits)).toEqual({ slots: 1, entries: 1, bytes: size, storedBytes: size, ...usage0 });
      expect((await loadJsonDocs(at(ctx, sas("A")), P, over)).stats.cached).toBe(0);
      expect(docCacheUsage(over)).toMatchObject({ entries: 0, bytes: 0, storedBytes: 0 });
    }
  });

  it("eviction is least-recently-used by bytes: the untouched document leaves first, the total never exceeds maxBytes", async () => {
    const a = arabic("a", 50), b = arabic("b", 50), c = arabic("c", 50), size = costOf(a);
    expect(costOf(b)).toBe(size); expect(costOf(c)).toBe(size);
    const ctx = createMemoryContainer({ [P + "a.json"]: a, [P + "b.json"]: b, [P + "c.json"]: c });
    const cache = createDocCache({ maxBytes: 2 * size }), url = sas("A");
    await loadJsonEntries(at(ctx, url), await entriesOf(ctx, [P + "a.json", P + "b.json"]), cache, one);
    expect((await loadJsonEntries(at(ctx, url), await entriesOf(ctx, [P + "a.json"]), cache, one)).stats.cached).toBe(1);
    await loadJsonEntries(at(ctx, url), await entriesOf(ctx, [P + "c.json"]), cache, one);   // c in → b (least recent) out
    expect(docCacheUsage(cache)).toEqual({ slots: 1, entries: 2, bytes: 2 * size, storedBytes: 2 * size, evictions: 1 });
    const r = await loadJsonEntries(at(ctx, url), await entriesOf(ctx, [P + "a.json", P + "c.json"]), cache, one);
    expect(r.stats).toEqual({ listed: 2, cached: 2, downloaded: 0 });
    const rb = await loadJsonEntries(at(ctx, url), await entriesOf(ctx, [P + "b.json"]), cache, one);
    expect(rb.stats).toEqual({ listed: 1, cached: 0, downloaded: 1 });
    expect(rb.docs).toEqual([b]);
    expect(docCacheUsage(cache).bytes).toBeLessThanOrEqual(2 * size);
  });

  it("eviction subtracts the evicted document's own size (documents of different sizes)", async () => {
    const small = arabic("s", 10), large = arabic("l", 60), mid = arabic("m", 30), cap = costOf(small) + costOf(large);
    const ctx = createMemoryContainer({ [P + "s.json"]: small, [P + "l.json"]: large, [P + "m.json"]: mid });
    const cache = createDocCache({ maxBytes: cap }), url = sas("A");
    await loadJsonEntries(at(ctx, url), await entriesOf(ctx, [P + "l.json", P + "s.json"]), cache, one);
    await loadJsonEntries(at(ctx, url), await entriesOf(ctx, [P + "m.json"]), cache, one);   // m in → l out (least recent)
    expect(docCacheUsage(cache)).toEqual({ slots: 1, entries: 2, bytes: costOf(small) + costOf(mid), storedBytes: costOf(small) + costOf(mid), evictions: 1 });
    const r = await loadJsonEntries(at(ctx, url), await entriesOf(ctx, [P + "s.json", P + "m.json", P + "l.json"]), cache, one);
    expect(r.stats).toEqual({ listed: 3, cached: 2, downloaded: 1 });
  });

  it("a document larger than the whole bound is not kept and evicts nothing", async () => {
    const a = arabic("a", 30), b = arabic("b", 30), big = arabic("c", 100), cap = costOf(a) + costOf(b);
    expect(costOf(big)).toBeGreaterThan(cap);
    expect(JSON.stringify(big).length).toBeLessThanOrEqual(cap);                   // only its BYTES are over the bound
    const ctx = createMemoryContainer({ [P + "a.json"]: a, [P + "b.json"]: b, [P + "c.json"]: big });
    const cache = createDocCache({ maxBytes: cap }), url = sas("A");
    await loadJsonEntries(at(ctx, url), await entriesOf(ctx, [P + "a.json", P + "b.json"]), cache, one);
    await loadJsonEntries(at(ctx, url), await entriesOf(ctx, [P + "c.json"]), cache, one);
    expect(docCacheUsage(cache)).toEqual({ slots: 1, entries: 2, bytes: cap, storedBytes: cap, ...usage0 });
    const r = await loadJsonEntries(at(ctx, url), await entriesOf(ctx, [P + "a.json", P + "b.json", P + "c.json"]), cache, one);
    expect(r.stats).toEqual({ listed: 3, cached: 2, downloaded: 1 });
    expect(r.docs).toEqual([a, b, big]);
  });

  it("the byte count stays exact through hits, replacements, deletions, evictions, rotations and failures (a seeded random sequence)", async () => {
    let seed = 7;
    const rnd = n => { seed = (seed * 48271) % 2147483647; return seed % n; };   // Park–Miller: the product stays below 2^53
    const names = Array.from({ length: 8 }, (_, i) => P + "u" + i + ".json");
    const ctx = createMemoryContainer({}), cache = createDocCache({ maxBytes: 600, maxEntries: 5 });
    const real = (await import("../src/lib/platform-storage.js")).downloadJsonWithEtagOrNull;
    const seen = { hits: 0, evictions: 0, rotations: 0, failures: 0, nearBound: 0, nullTags: 0 };
    let sig = "A", lastEvictions = 0;
    for (let step = 0; step < 400; step++) {
      const name = names[rnd(names.length)], op = rnd(5);
      if (op === 0) await ctx.container.getBlobClient(name).deleteIfExists();
      else if (op < 4 || rnd(2) === 0) ctx.setJson(name, { id: name, t: ["س", "a", "\u{1F600}", "汉", "é"][rnd(5)].repeat(rnd(120)) });
      if (rnd(30) === 0) { sig = sig === "A" ? "B" : "A"; seen.rotations++; lastEvictions = 0; }
      const pick = names.filter(() => rnd(3) !== 0);
      const listed = [];
      for await (const b of ctx.container.listBlobsFlat({ prefix: P })) listed.push({ name: b.name, etag: b.properties.etag });
      const ask = pick.map(n => { const e = listed.find(x => x.name === n) || { name: n, etag: "gone-" + step }; if (rnd(12) === 0) { seen.nullTags++; return { name: n, etag: null }; } return e; });
      const failing = rnd(15) === 0 && ask.length ? ask[rnd(ask.length)].name : null;
      const deps = { readConcurrency: 1 + rnd(3), downloadJsonWithEtagOrNull: async (c, n) => { if (n === failing) throw new Error("storage unavailable"); return real(c, n); } };
      try { seen.hits += (await loadJsonEntries(at(ctx, sas(sig)), ask, cache, deps)).stats.cached; }
      catch (e) { expect(e.message).toBe("storage unavailable"); seen.failures++; }
      const u = docCacheUsage(cache);
      expect(u.bytes).toBe(u.storedBytes);
      expect(u.bytes).toBeLessThanOrEqual(600);
      expect(u.entries).toBeLessThanOrEqual(5);
      expect(u.slots).toBe(1);
      seen.evictions += u.evictions - lastEvictions; lastEvictions = u.evictions;
      if (u.bytes > 450) seen.nearBound++;
    }
    for (const k of Object.keys(seen)) expect(seen[k], k).toBeGreaterThan(0);   // the sequence really exercised every path
    for (const n of names) await ctx.container.getBlobClient(n).deleteIfExists();
    await loadJsonEntries(at(ctx, sas(sig)), names.map(n => ({ name: n, etag: "gone" })), cache);
    expect(docCacheUsage(cache)).toMatchObject({ slots: 1, entries: 0, bytes: 0, storedBytes: 0 });
  });
});

describe("MC1 rotation of the shared access signature", () => {
  const seed = () => ({ [P + "a.json"]: { id: "a", v: 1 }, [P + "b.json"]: { id: "b", v: 1 } });

  it("a new signature releases the old slot: no slot is left behind, and the old signature's copies are gone", async () => {
    const ctx = createMemoryContainer(seed()), cache = createDocCache();
    expect((await loadJsonDocs(at(ctx, sas("A")), P, cache)).stats.downloaded).toBe(2);
    expect((await loadJsonDocs(at(ctx, sas("A")), P, cache)).stats.cached).toBe(2);
    const rotated = await loadJsonDocs(at(ctx, sas("B")), P, cache);
    expect(rotated.stats).toEqual({ listed: 2, cached: 0, downloaded: 2 });       // never shared across two credentials
    expect(docCacheUsage(cache)).toMatchObject({ slots: 1, entries: 2 });
    const back = await loadJsonDocs(at(ctx, sas("A")), P, cache);                  // the old signature's slot was released
    expect(back.stats).toEqual({ listed: 2, cached: 0, downloaded: 2 });
    expect(docCacheUsage(cache)).toMatchObject({ slots: 1, entries: 2 });
  });

  it("many rotations keep one slot per container, with the SDK's own URL shape", async () => {
    const ctx = createMemoryContainer(seed()), cache = createDocCache();
    const sdkUrl = (sig, container = "bank") => BlobServiceClient.fromConnectionString("BlobEndpoint=" + ACCOUNT + "/;SharedAccessSignature=sv=2022-11-02&ss=b&srt=sco&sp=rl&se=2027-01-01T00:00:00Z&sig=" + sig).getContainerClient(container).url;
    expect(sdkUrl("S0")).toContain("sig=S0");
    for (let i = 0; i < 25; i++) {
      await loadJsonDocs(at(ctx, sdkUrl("S" + i)), P, cache);
      expect(docCacheUsage(cache)).toEqual({ slots: 1, entries: 2, bytes: docCacheUsage(cache).storedBytes, storedBytes: docCacheUsage(cache).storedBytes, ...usage0 });
    }
    const other = createMemoryContainer({ [P + "a.json"]: { id: "a", v: "other" } });
    await loadJsonDocs(at(other, sdkUrl("S24", "other")), P, cache);              // another container: its own slot
    expect(docCacheUsage(cache)).toMatchObject({ slots: 2, entries: 3 });
    expect((await loadJsonDocs(at(ctx, sdkUrl("S24")), P, cache)).stats.cached).toBe(2);   // untouched by the other container
    const keyed = BlobServiceClient.fromConnectionString("DefaultEndpointsProtocol=https;AccountName=acct;AccountKey=" + Buffer.from("k".repeat(64)).toString("base64") + ";EndpointSuffix=core.windows.net").getContainerClient("bank").url;
    expect((await loadJsonDocs(at(ctx, keyed), P, cache)).stats.downloaded).toBe(2); // account key after a signature: a rotation too
    expect(docCacheUsage(cache)).toMatchObject({ slots: 2, entries: 3 });
  });

  it("two containers never share a slot, with or without a signature (the key keeps the container)", async () => {
    const one = createMemoryContainer(seed()), two = createMemoryContainer({ [P + "a.json"]: { id: "a", v: "two" }, [P + "b.json"]: { id: "b", v: "two" } });
    const cache = createDocCache();
    await loadJsonDocs(at(one, sas("A", "bank")), P, cache);
    const r = await loadJsonDocs(at(two, sas("A", "bank2")), P, cache);
    expect(r.stats.cached).toBe(0);
    expect(r.docs.map(d => d.v)).toEqual(["two", "two"]);
    expect((await loadJsonDocs(at(one, sas("A", "bank")), P, cache)).stats.cached).toBe(2);
  });

  it("the signature itself is not kept in the cache", async () => {
    const ctx = createMemoryContainer(seed()), cache = createDocCache(), secret = "SyntheticSignatureValue0123456789";
    await loadJsonDocs(at(ctx, sas(secret)), P, cache);
    expect(inspect(cache, { depth: null, showHidden: true, maxArrayLength: null, maxStringLength: null })).not.toContain(secret);
  });
});

describe("MC1 error path — never an older copy (PF-10 stays)", () => {
  const failing = name => async (container, n) => { if (n === name) throw Object.assign(new Error("storage unavailable"), { statusCode: 503 }); return (await import("../src/lib/platform-storage.js")).downloadJsonWithEtagOrNull(container, n); };

  it("a failed download of a changed document fails the request, and the older copy is not kept", async () => {
    const ctx = createMemoryContainer({ [P + "a.json"]: { id: "a", v: 1 } }), cache = createDocCache(), url = sas("A");
    const [old] = await entriesOf(ctx, [P + "a.json"]);
    await loadJsonDocs(at(ctx, url), P, cache);
    ctx.setJson(P + "a.json", { id: "a", v: 2 });
    await expect(loadJsonDocs(at(ctx, url), P, cache, { downloadJsonWithEtagOrNull: failing(P + "a.json") })).rejects.toThrow("storage unavailable");
    expect(docCacheUsage(cache)).toMatchObject({ entries: 0, bytes: 0 });
    let downloads = 0;
    const counting = async (c, n) => { downloads++; return { value: { id: "a", v: "fresh" }, etag: "x-" + n }; };
    const r = await loadJsonEntries(at(ctx, url), [old], cache, { downloadJsonWithEtagOrNull: counting });
    expect(downloads).toBe(1);                                                      // the v1 copy is no longer anywhere
    expect(r.docs).toEqual([{ id: "a", v: "fresh" }]);
  });

  it("a listing entry without an ETag whose download fails: the request fails and the older copy is not kept", async () => {
    const ctx = createMemoryContainer({ [P + "a.json"]: { id: "a", v: 1 } }), cache = createDocCache(), url = sas("A");
    await loadJsonDocs(at(ctx, url), P, cache);
    expect(docCacheUsage(cache)).toMatchObject({ entries: 1 });
    await expect(loadJsonEntries(at(ctx, url), [{ name: P + "a.json", etag: null }], cache, { downloadJsonWithEtagOrNull: failing(P + "a.json") })).rejects.toThrow("storage unavailable");
    expect(docCacheUsage(cache)).toMatchObject({ entries: 0, bytes: 0, storedBytes: 0 });
  });

  it("a failed download right after a rotation fails the request and never answers from the old signature's copies", async () => {
    const ctx = createMemoryContainer({ [P + "a.json"]: { id: "a", v: 1 } }), cache = createDocCache();
    await loadJsonDocs(at(ctx, sas("A")), P, cache);
    await expect(loadJsonDocs(at(ctx, sas("B")), P, cache, { downloadJsonWithEtagOrNull: failing(P + "a.json") })).rejects.toThrow("storage unavailable");
    expect(docCacheUsage(cache)).toMatchObject({ slots: 1, entries: 0, bytes: 0 });
    expect((await loadJsonDocs(at(ctx, sas("A")), P, cache)).stats).toEqual({ listed: 1, cached: 0, downloaded: 1 });
  });

  it("a failed listing fails the request (no answer from the cache)", async () => {
    const ctx = createMemoryContainer({ [P + "a.json"]: { id: "a", v: 1 } }), cache = createDocCache(), url = sas("A");
    await loadJsonDocs(at(ctx, url), P, cache);
    const listEntries = async () => { throw new Error("listing failed"); };
    await expect(loadJsonDocs(at(ctx, url), P, cache, { listEntries })).rejects.toThrow("listing failed");
  });

  it("an unchanged document is still served from the cache while another one fails: the request fails as a whole", async () => {
    const ctx = createMemoryContainer({ [P + "a.json"]: { id: "a", v: 1 }, [P + "b.json"]: { id: "b", v: 1 } }), cache = createDocCache(), url = sas("A");
    await loadJsonDocs(at(ctx, url), P, cache);
    ctx.setJson(P + "b.json", { id: "b", v: 2 });
    await expect(loadJsonDocs(at(ctx, url), P, cache, { downloadJsonWithEtagOrNull: failing(P + "b.json") })).rejects.toThrow("storage unavailable");
    expect(docCacheUsage(cache)).toMatchObject({ entries: 1 });                    // a@v1 still matches its listing; b@v1 dropped
    const r = await loadJsonDocs(at(ctx, url), P, cache);
    expect(r.docs.map(d => [d.id, d.v])).toEqual([["a", 1], ["b", 2]]);
    expect(r.stats).toEqual({ listed: 2, cached: 1, downloaded: 1 });
  });
});
