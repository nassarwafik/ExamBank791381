// B3 — shared-device protection (docs/enterprise-shared-device-protection-b3.md). The exam's device copies (the D1 answer copy,
// answerJournal.ts, and the B2 strict-exit marker, strictExitMarker.ts) are stored under OPAQUE names: a SHA-256 digest of the
// student id and the assignment id, never the ids themselves, so the next person using the device does not read whose copy it is or
// for which assignment. The digest is computed here, synchronously (the page writes the copy on every edit and in `pagehide`, where an
// asynchronous digest cannot be awaited). It is a binding, not a secret: the server still decides everything, and the copy itself is
// readable in the browser storage (see the design record §4).
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be,
  0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa,
  0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85,
  0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
  0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f,
  0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);

/** SHA-256 of the UTF-8 bytes of `text`, as 64 lowercase hex digits (FIPS 180-4). */
export function sha256Hex(text: string): string {
  const data = new TextEncoder().encode(text);
  const blocks = Math.ceil((data.length + 9) / 64);
  const bytes = new Uint8Array(blocks * 64);
  bytes.set(data);
  bytes[data.length] = 0x80;
  const view = new DataView(bytes.buffer);
  view.setUint32(bytes.length - 8, Math.floor(data.length / 0x20000000));
  view.setUint32(bytes.length - 4, (data.length * 8) >>> 0);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < bytes.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], k = h[7];
    for (let i = 0; i < 64; i++) {
      const t1 = (k + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      k = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
  }
  return Array.from(h, x => x.toString(16).padStart(8, "0")).join("");
}

const memo = new Map<string, string>();
const digest = (text: string): string => {
  let v = memo.get(text);
  if (v === undefined) { v = sha256Hex(text).slice(0, 32); if (memo.size > 64) memo.clear(); memo.set(text, v); }
  return v;
};
/** The opaque name of ONE student's copies for ONE assignment ("" when either id is missing: nothing is kept then). */
export const copyBinding = (studentId: string, assignmentId: string): string =>
  studentId && assignmentId ? digest("tadris-device-copy|v2|" + studentId.length + ":" + studentId + "|" + assignmentId) : "";
/** The opaque owner of a copy (the student), so a sign-out finds that student's own copies without any id in the storage. */
export const copyOwner = (studentId: string): string => studentId ? digest("tadris-device-owner|v2|" + studentId) : "";

// ── Retention (§3 of the design record) ──
// A copy is useful only while its attempt may still accept it. The page records the attempt's last known end (`until`, on the device
// clock: the server's end translated with the server-anchored clock) and a copy is removed once that end is past by END_GRACE_MS (the
// D1 lifetime, 3 days, now counted from the attempt's end instead of the last edit, so a later due date or a teacher's extension
// within those days still finds it). A copy whose attempt has no known end (untimed, no due date) is kept for NO_END_BACKSTOP_MS
// after its last edit (owner decision O3, 2026-12-23: 30 days), unless it is sent, the server reports the attempt over, or its student
// signs out. The backstop never shortens the life of a copy whose end is known (until > 0): that one always lives to its end + 3 days.
// The strict-exit marker passes no backstop (Infinity): it holds no answer and no id, and it is what keeps an exited strict attempt
// from being continued (design record §5).
export const END_GRACE_MS = 3 * 24 * 60 * 60 * 1000;
export const NO_END_BACKSTOP_MS = 30 * 24 * 60 * 60 * 1000;
/** Whether a copy last written at `at` for an attempt whose last known end is `until` (0 = none known) may still be needed at `now`. */
export const mayStillBeNeeded = (at: number, until: number, now: number, noEndBackstopMs: number = NO_END_BACKSTOP_MS): boolean =>
  until > 0 ? now < Math.max(at, until) + END_GRACE_MS : now < at + noEndBackstopMs;
// The durable strict-exit marker's name prefix (strictExitMarker.ts, + the binding). The answer copy reads the marker of its own
// binding: a copy whose attempt still has a pending strict exit is kept as long as that marker (Review Fix 1, R11; §3 of the record).
export const STRICT_EXIT_DURABLE_PREFIX = "examBankStrictExit:v2:";
