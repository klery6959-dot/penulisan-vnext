# Snapshot Verification Engine — v1

## Purpose

Provide an authenticated, read-only integrity check for an existing completed Project Snapshot. Verification never restores, rewrites, deletes, or mutates the source project or snapshot rows.

## Production RPC

- Function: `public.verify_project_snapshot_v1(uuid)`
- Input: `p_snapshot_id`
- Output: JSONB result with `valid`, `status`, item counts, individual checks, and issue counters.
- Execution: `SECURITY INVOKER`, `STABLE`, empty `search_path`.
- Authorization: requires `auth.uid()`; query is scoped to `project_snapshots.user_id = auth.uid()`. Execute is granted to `authenticated` only; PUBLIC, anon and service_role are revoked.
- No persistent verification log is written. The UI retains the most recent result in memory only.

## Checks

1. Recompute SHA-256 for every stored JSONB payload using the v1 canonicalization `pg-jsonb-text-v1`.
2. Recompute the manifest SHA-256.
3. Compare manifest item descriptors against the actual item rows.
4. Compare manifest header, snapshot identity, captured timestamp, schema/format versions and counts.
5. Confirm item counts match the snapshot header and exactly one project item exists.
6. Confirm per-type ordinals are contiguous from zero.
7. Validate project/section/document source IDs and parent relationships, including section membership.

A non-completed snapshot returns `valid: false` without attempting to certify it. Unknown or non-owned IDs raise a not-found error to avoid disclosing another user's snapshot.

## UI

The Project Snapshot sheet adds a **Sahkan integriti** action for completed snapshots. The action calls the read-only RPC and reports pass/fail; a failed result is explicitly not safe to use for restoration. Verification requires an authenticated online session.

## Production validation

- RPC exists in production under migration versions `20261208003613` and `20261208003746`.
- Function is not SECURITY DEFINER.
- Execute privilege is present for authenticated and absent for PUBLIC, anon and service_role.
- Transaction-scoped fixture test built a snapshot-shaped fixture from a project with sections and documents, verified the valid fixture, altered one document payload, and confirmed the altered payload was detected. The transaction was rolled back.
- Production snapshot and item row counts remain zero after the test.
- This is an integration test of verifier logic, not a persistent user snapshot acceptance test. A real persistent snapshot still needs to be created after the client flushes its pending sync queue, then verified through the UI.

## Scope limits

- Does not prove that client-side IndexedDB/localStorage queues were empty at capture time; the existing client sync gate remains responsible for that.
- Does not compare archived content to the current live project, because a snapshot is an immutable point-in-time capture and the live project may legitimately change later.
- Does not implement restore, rollback, audit history, or long-term verification result storage.

## Deployment validation gate

- Repository visibility was changed to public before this documentation update.
- A fresh Netlify Deploy Preview is required to determine whether the earlier contributor-verification block is resolved.
- Keep PR #3 unmerged until a fresh preview completes successfully and the deployed UI passes browser/runtime acceptance.
