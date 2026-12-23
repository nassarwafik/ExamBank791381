// B4 Review Fix 1 (docs/enterprise-student-device-data-b4.md §4) — the project diagram drafts that an open editor has not written yet.
// The editor writes its draft 0.4 s after a change. Before the sign-out asks its question it writes them NOW (so a drawing made a
// moment before is asked about, not lost); its clean-up then DROPS any still pending, so no write of the student who signed out can
// land after it. No import: shared by the editor (lazy) and the shell's sign-out.

type Pending = { key: string; write: () => void; drop: () => void };
const pending = new Set<Pending>();

/** An editor holds its unwritten draft here until it writes or drops it; the returned function releases it. */
export function holdPendingDraft(p: Pending): () => void {
  pending.add(p);
  return () => { pending.delete(p); };
}
/** Writes now every unwritten draft whose name starts with `prefix`. */
export function flushPendingDrafts(prefix: string): void {
  for (const p of [...pending]) if (p.key.startsWith(prefix)) p.write();
}
/** Cancels, without writing, every unwritten draft whose name starts with `prefix`. */
export function dropPendingDrafts(prefix: string): void {
  for (const p of [...pending]) if (p.key.startsWith(prefix)) p.drop();
}
