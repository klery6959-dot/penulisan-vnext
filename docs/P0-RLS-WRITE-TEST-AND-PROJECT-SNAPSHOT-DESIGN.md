# P0 — RLS Write Test & Project Snapshot Design
**Tarikh:** 7 Disember 2026  
**Project:** Penulisan VNext  
**Target DB:** Supabase production `penulisan` (`vzqofmpigybhabnvtyhp`)  
**Status:** RLS write probes completed; Snapshot design v1 PROPOSED — schema not yet deployed.

## 1. RLS write-test scope and method

Tests ran against production using PostgreSQL transactions that were explicitly rolled back. The authenticated role and `request.jwt.claim.sub` were set to simulate the real owner and a non-owner. Temporary test rows were created only inside the transaction; the transaction was rolled back after collecting results. No lasting test rows were created.

### 1.1 Owner positive tests
Using the actual project owner identity:
- INSERT project — allowed.
- INSERT section under the test project — allowed.
- INSERT document under the test project/section — allowed.
- UPDATE document — allowed; 1 row affected.
- DELETE document — allowed; 1 row affected.
- DELETE section — allowed; 1 row affected.
- DELETE project — allowed; 1 row affected.

### 1.2 Non-owner negative tests
Using a different authenticated UUID:
- UPDATE another user's project — blocked by RLS; 0 rows affected.
- DELETE another user's document — blocked by RLS; 0 rows affected.
- INSERT a project while spoofing the real owner's `user_id` — blocked by RLS with SQLSTATE 42501.
- INSERT a document into another user's project while spoofing the owner's `user_id` — rejected by `documents_before_write()` with SQLSTATE P0001 and message `project_id bukan milik pengguna ini`.

### 1.3 Interpretation and remaining coverage
The core `projects`, `sections`, and `documents` ownership/write paths passed the tested owner and non-owner cases. The document trigger provides an additional parent-project ownership check beyond the row-level policy. These probes do not constitute exhaustive security certification: section cross-owner insert, project_audit_records write paths, trash_items write paths, MCP service-role authorization, and every UPDATE/DELETE spoofing permutation remain untested. No production policy or trigger was changed.

## 2. Project Snapshot — product definition

A Project Snapshot is an immutable, point-in-time capture of one active project and its live manuscript structure. It is intended for verification, history, restore, and comparison. It is not the same as the V23 Markdown export.

### 2.1 Captured entities
**Project record:** `id`, `user_id`, `name`, `created_at`, `updated_at`, `position`, `version`.

**Section records:** `id`, `user_id`, `project_id`, `name`, `position`, `created_at`, `updated_at`.

**Document records:** `id`, `user_id`, `project_id`, `section_id`, `title`, `content`, `created_at`, `updated_at`, `position`, `words`, `version`.

The snapshot preserves source UUIDs and ordering. It does not rewrite the source project or its documents.

### 2.2 Excluded from v1
- `trash_items` (trash recovery is a separate backup scope; do not silently merge it into a live-project snapshot).
- `mcp_tokens`, `mcp_log`, authentication secrets, and service-role credentials.
- Other projects belonging to the same user.
- Application cache/local IndexedDB state.

## 3. Proposed database model — not yet applied

### 3.1 `project_snapshots` (header)
Proposed fields:
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null`
- `source_project_id uuid not null` — deliberately no FK to `projects`, so a completed snapshot remains available if the live project is later deleted.
- `source_project_name text not null`
- `format_version integer not null default 1`
- `schema_version integer not null default 1`
- `status text not null` — `building`, `completed`, `failed`, `verified`
- `snapshot_type text not null default 'project'`
- `manifest jsonb not null default '{}'`
- `manifest_sha256 text`
- `project_version integer`
- `section_count integer not null default 0`
- `document_count integer not null default 0`
- `item_count integer not null default 0`
- `created_at timestamptz not null default now()`
- `completed_at timestamptz`
- `verified_at timestamptz`
- `error text`

Constraints: status allowlist; non-negative counts; unique `(id,user_id)`. Index `(user_id,source_project_id,created_at desc)`.

### 3.2 `project_snapshot_items` (immutable payload rows)
Proposed fields:
- `id uuid primary key default gen_random_uuid()`
- `snapshot_id uuid not null`
- `user_id uuid not null`
- `item_type text not null` — `project`, `section`, `document`
- `source_id uuid not null` — original source record ID, not a new manuscript ID
- `parent_source_id uuid` — source project ID for section/document; null for project item
- `ordinal integer not null` — deterministic ordering within item type
- `payload jsonb not null` — complete source record for that item
- `payload_sha256 text not null`
- `created_at timestamptz not null default now()`

Constraints:
- `(snapshot_id,user_id)` references `project_snapshots(id,user_id)` with ON DELETE CASCADE.
- unique `(snapshot_id,item_type,source_id)`.
- unique `(snapshot_id,item_type,ordinal)`.
- item_type allowlist and ordinal >= 0.
- indexes `(snapshot_id,item_type,ordinal)` and `(user_id,snapshot_id)`.

The item table has no FK to live `projects`, `sections`, or `documents`; this preserves historical snapshot payloads after source rows are deleted. The composite FK to the snapshot header prevents a child row from claiming a different user_id.

## 4. Manifest and checksum contract

Manifest v1 fields:
- `format`: `penulisan-project-snapshot`
- `format_version`: 1
- `schema_version`: 1
- `snapshot_id`
- `source_project`: source id, name, version and relevant timestamps
- `captured_at`
- `counts`: project=1, sections, documents, total_items
- `items`: sorted descriptors containing item_type, source_id, parent_source_id, ordinal and payload_sha256
- `checksum_algorithm`: `SHA-256`
- `canonicalization`: `pg-jsonb-text-v1` for database JSONB values

PostgreSQL `pgcrypto` version 1.3 is installed. The proposed database digest is `encode(digest(convert_to(payload::text,'UTF8'),'sha256'),'hex')`. Manifest checksum uses the same versioned JSONB-text representation. The canonicalization label must remain versioned: changing serialization rules later requires a new canonicalization identifier, not silent reuse of v1.

Verification recomputes every item checksum, checks item counts and uniqueness, rebuilds the manifest deterministically, then compares the manifest checksum. A valid checksum confirms byte-level consistency of the defined canonical representation; it does not prove the source content is factually correct.

## 5. Consistency and capture algorithm

1. Authenticate caller; derive `user_id` only from `auth.uid()`, never from client-supplied ownership.
2. Confirm caller owns the source project.
3. Begin a transaction at REPEATABLE READ isolation for the complete capture.
4. Read project, sections and documents under the same transaction snapshot.
5. Insert a header in `building` state.
6. Serialize the project, all sections, and all documents into item rows with stable order and SHA-256 checksums.
7. Construct deterministic manifest and item counts.
8. Verify counts, uniqueness, and per-item checksum before marking `completed`.
9. Commit atomically. On error, rollback all snapshot rows; do not leave a misleading completed record.

For the current scale (about 1,448 documents and 307 sections across 15 projects), v1 should capture one project per transaction. A future background/chunked implementation must preserve one consistent database snapshot across chunks or use a separately designed revision/freeze protocol; it must not mix different points in time.

## 6. RLS and immutability rules

- Enable RLS on both new tables.
- Header SELECT/INSERT/DELETE scoped to `user_id = auth.uid()`; INSERT must also confirm project ownership.
- Header UPDATE restricted to a controlled state transition while status is `building`; completed/verified snapshots are immutable.
- Item SELECT scoped to `user_id = auth.uid()` and the owning snapshot.
- Item INSERT only while the parent snapshot is `building` and parent user_id matches `auth.uid()`.
- No direct UPDATE of snapshot items.
- Item DELETE only through deletion of the owning snapshot or a controlled cleanup function; do not allow editing item payloads.
- Use a SECURITY INVOKER RPC by default. If SECURITY DEFINER is required for a controlled atomic capture, pin `search_path`, validate `auth.uid()` and parent ownership explicitly, revoke PUBLIC execution, and grant only to authenticated.

## 7. Restore contract

Restore v1 is not part of snapshot creation. It must be a separate preview → validate → execute flow:
- Preview target and source counts, ID collisions, section mappings, and existing project conflicts.
- Default restore destination: a new project, not overwrite the original.
- Preserve source IDs only when restoring into an empty namespace; otherwise create new IDs and maintain an explicit source-to-target ID map.
- Recompute words count and validate section/project references.
- Restore in one transaction or a resumable job with idempotency keys and per-item outcomes.
- Keep snapshot immutable after restore.

## 8. Rollout and next gate

- RLS write probes completed for tested core cases; no policies changed.
- Snapshot design v1 is documented only; no snapshot tables, functions, or policies have been created.
- Next implementation gate: review exact DDL and RLS policies, then apply additive migration creating the two tables, constraints, indexes, and policies. Implement capture RPC only after table-level RLS tests pass.
- Before first real snapshot, run a non-destructive dry-run count/size estimate and capture a test snapshot of a dedicated empty/test project owned by the user; verify checksums and export before treating the feature as production-ready.
