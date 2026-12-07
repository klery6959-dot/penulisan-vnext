# PENULISAN VNEXT — DATA MODEL AND MIGRATION PLAN

**Version:** 1.0  
**Status:** PROPOSED — no production DDL authorized by this document

## 1. Existing source tables

The current production schema contains projects, sections, documents, trash_items, mcp_tokens, mcp_log, project_audit_records, project_snapshots, and project_snapshot_items.

The existing data model is the source of truth during the migration. New tables must reference existing records carefully and must not rewrite or normalize manuscript content without an approved migration.

## 2. Proposed new tables

The following is a logical model. Exact DDL, constraints, indexes, grants, RLS policies, retention, and migration order must be reviewed against PostgreSQL 17 and current Supabase documentation before implementation.

### document_revisions
Purpose: immutable document content history.
Fields: id, user_id, project_id, document_id, document_version, content, title, content_sha256, source, operation_id, created_at.
Constraints: unique document_id + document_version; parent ownership enforced; immutable after insert.
Indexes: user/project/document + created_at descending.

### background_jobs
Purpose: durable job state and resumable execution.
Fields: id, user_id, job_type, status, total_items, completed_items, failed_items, checkpoint, attempts, lease_owner, lease_expires_at, heartbeat_at, idempotency_key, input_manifest, result_manifest, error_summary, created_at, updated_at, started_at, completed_at.
Constraints: allowlisted job types/status; unique idempotency key per user and job scope.

### background_job_items
Purpose: per-item state and retry.
Fields: id, job_id, user_id, item_key, item_type, source_id, target_id, status, attempts, checkpoint, result, error_code, error_message, updated_at.
Constraints: unique job_id + item_key; job owner must equal item owner.

### migration_runs
Purpose: import/export/migration lifecycle.
Fields: id, user_id, source_type, source_fingerprint, destination_project_id, status, preview_manifest, execution_manifest, idempotency_key, checkpoint, started_at, updated_at, completed_at.
Constraints: owner checks; stable source fingerprint; unique retry identity.

### migration_items
Purpose: item-level migration results.
Fields: id, migration_id, user_id, source_key, source_checksum, mapped_project_id, mapped_section_id, target_document_id, status, attempts, error, verified_at.
Constraints: unique migration_id + source_key.

### backup_records
Purpose: backup metadata and verification state.
Fields: id, user_id, scope_type, source_project_id, format_version, schema_version, status, manifest, manifest_sha256, item_count, byte_count, storage_path, created_at, verified_at, expires_at.
Constraints: immutable completed backup; storage ownership and retention policy.

### backup_items
Purpose: portable backup item payload and checksum.
Fields: id, backup_id, user_id, item_type, source_id, ordinal, payload, payload_sha256.
Constraints: unique backup_id + item_type + source_id; owner-bound parent foreign key.

### document_relationships
Purpose: typed document links and backlinks.
Fields: id, user_id, project_id, source_document_id, target_document_id, relation_type, metadata, status, created_at, updated_at.
Constraints: both endpoints must belong to the same owner and permitted project scope; no self-link unless relation type explicitly allows it.

### project_states
Purpose: compact PROJECT_STATE for context recovery.
Fields: id, user_id, project_id, state_version, summary, current_focus, canon_rules, unresolved_decisions, active_threads, spoiler_boundary, timeline_anchor, source_document_ids, checksum, updated_at.
Constraints: unique project_id + state_version; only author-approved state may be marked authoritative.

### project_tags / document_tags
Purpose: controlled categorization.
Fields: id, user_id, name, normalized_name, created_at; join table contains user_id, project/document ID, tag_id.
Constraints: unique normalized tag per user; ownership enforced.

### ai_tasks
Purpose: traceable AI work and proposals.
Fields: id, user_id, project_id, task_type, status, input_manifest, output_manifest, model_metadata, context_version, approval_state, created_at, completed_at.
Constraints: AI task cannot change approved canon directly; proposal and approval are separate records.

### operation_idempotency
Purpose: replay-safe mutation ledger.
Fields: id, user_id, idempotency_key, operation_type, request_hash, status, response, resource_ids, created_at, expires_at.
Constraints: unique user_id + idempotency_key; reject same key with different request hash.

### integrity_audits / integrity_issues
Purpose: auditable, read-only integrity checks.
Fields: audit ID, owner, scope, ruleset version, status, summary, issue type, severity, evidence, suggested action, resolution state, resolved_by, resolved_at.
Constraints: issue records belong to one audit and owner; repairs use separate explicit jobs.

## 3. Data integrity rules

- All user-owned records use explicit owner identity derived from authenticated context.
- Every child record must validate parent ownership; row-level user_id alone is insufficient.
- Use composite foreign keys where they express the ownership boundary cleanly.
- Use CHECK constraints for enums and bounded values.
- Add indexes for foreign keys, owner-scoped lists, status polling, and job lease queries.
- Avoid cascading deletes from live manuscript tables into immutable backup/revision data.
- Completed revisions and backups are immutable.
- Store content checksum using a documented canonicalization version.
- Do not store credentials, MCP tokens, or service-role secrets in backup payloads.
- Use JSONB only for genuinely versioned metadata/manifests; core relational identity stays relational.

## 4. Migration order

1. Re-read the production schema, migration history, RLS, dependencies, row counts, and application compatibility; record a dated production baseline.
2. Prepare and review each migration against the live production schema. Use static validation and rollback-contained SQL probes; no development branch/database is required.
3. Add operation_idempotency and background_jobs/job_items to production only after explicit task authorization and preflight checks.
3. Add document_revisions and revision triggers/service functions.
4. Add integrity_audits/issues and read-only audit RPC.
5. Add migration_runs/items and resumable import workflow.
6. Extend snapshot verification and backup records/items.
7. Add document relationships and tags.
8. Add project_states and ai_tasks.
9. Add MCP API v1 and UI after database contracts stabilize.

Each step must be additive where possible, migration-versioned, preflighted, testable, and have rollback or forward-recovery notes. Production is the target environment: apply one approved migration at a time, verify immediately, and stop on any unexpected result. Static review alone is never sufficient authorization.

## 5. Snapshot and restore constraints

The current snapshot v1 captures project, sections, and documents from one persisted database statement snapshot. It does not capture V23 local IndexedDB state, pending queue entries, local-only ordering, trash, or credentials.

Before snapshot capture, the UI must display pending local changes and require successful sync or an explicit cancellation. Verification must recompute payload hashes and manifest checksum. Restore defaults to a new project and uses an explicit source-to-target ID map when IDs cannot be preserved. Restore must be resumable and idempotent.

## 6. Data migration rehearsal

A rehearsal must:
- use sanitized fixture data, not live private manuscript text;
- include at least 100 documents, multiple sections, long Markdown content, empty sections, Unicode, tables, code fences, links, and ordering;
- run import twice to prove deduplication;
- interrupt and resume a job;
- verify item-level errors and retry;
- compare counts, content hashes, sections, order, and words;
- restore to a new project and compare the restored manifest;
- test owner and non-owner access for every new table and RPC.

## 7. Rollback

Rollback must not drop or overwrite source data. Prefer disabling the new feature, reverting app code, and retaining additive schema until a separately reviewed cleanup. Destructive schema rollback requires verified backup, dependency check, and explicit approval.
