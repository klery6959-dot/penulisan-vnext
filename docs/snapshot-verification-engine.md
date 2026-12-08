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


## Follow-up: real project snapshot and document snapshots

- The owner created one persistent project snapshot in the Penulisan app.
- Production contains one project snapshot header and seven immutable items: one project, one section and five documents.
- The actual snapshot was checked through the owner-scoped MCP wrapper; verification returned \`valid: true\`, status \`verified\`, and all seven integrity checks passed.
- Individual document snapshots are implemented separately in \`public.document_snapshots\`; they preserve the complete Markdown document payload and project/section metadata.
- Document snapshot capture and verification were exercised together inside a transaction and deliberately rolled back. No test document snapshot was left in production.
- The app now exposes **Document Snapshot** from a document row's options and **Semua snapshot dokumen** from the main menu.
- The Penulisan MCP Edge Function is deployed as version 7 and exposes six snapshot tools: create/list/verify for project and individual document snapshots.
- MCP snapshot wrappers accept the owner identity only from the validated hashed MCP token; callers cannot supply another user's identity as a tool argument.
- A Netlify Deploy Preview passed for commit \`98cc6112ab66224c538cb227e0c3f64d4f0b8950\` (deploy \`6b175890993e5560fcc5f74b\`); a subsequent UI-only fix was pushed and its fresh preview is tracked in PR #3.
- Browser/runtime interaction is still unverified because the preview host is inaccessible from the current inspection environment. Static inline-JavaScript syntax checks passed.
