# E9 • Synthetic school recovery rehearsal

Run from the repository root with project dependencies installed.

```sh
npm test -- api/tests/school-recovery-e9.test.js
```

Each case creates and discards a fresh in-memory container. No account, connection string, exports or real student records are needed. Both synthetic schools use identical display names. The classes have different managed teacher owners. The analytics boundary under test is class ownership. School labels alone provide no evidence of authorization.

| Exercise | Expected evidence |
| --- | --- |
| Archive A and reopen it | Active totals exclude A while archived. Its owner can still see historical 84. B sees only B (61), and requesting A gives 404 in both states. |
| Lose one A submission | A has one missing submission and no average. Recreating only the absent record from the snapshot restores 84. B retains the later 73 and the same version tag. |
| Undo a drill edit | Replace 42 with the original 84 only against the drill version. After a newer 92, stale update, duplicate creation and stale deletion all fail. The newest record survives. |

The fixture reports 409 for duplicate creation and 412 for stale writes and deletes. These are fixture expectations. The test calls storage primitives directly, without an HTTP endpoint or a production recovery service.

## Decision record for an isolated rehearsal

Record the reviewed commit, environment identifier, operator, reviewer, start/end UTC, selected synthetic snapshot version, observed counts and averages, conflict outcomes and rollback result. Keep payloads, credentials and personal identifiers out of the record.

1. Stop if the target is shared, production, contains real data or cannot be identified. For a separate owner-authorized storage exercise use [the backup and restore runbook](operations-backup-restore.md).
2. Capture both baselines. Use a disposable copy and scope recovery to the affected key. If the target changed, stop and reconcile versions with the reviewer. Never retry as an unconditional overwrite.
3. Compare both reports and the unaffected version tag. On mismatch stop the pilot, preserve sanitized evidence and discard the disposable copy. Only undo a drill edit if it still has the recorded drill tag.
4. Record pass or hold for this exercise separately from release approval. A green unit run cannot establish school administrator permissions, account provisioning, Azure retention, recovery time, cross-service consistency or readiness for a live pilot. Keep release on hold pending independent review and separate operational evidence.
