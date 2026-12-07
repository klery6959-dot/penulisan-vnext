# PENULISAN VNEXT — TECHNICAL SPECIFICATION v1.1

**Document type:** Product Requirements + System Architecture  
**Version:** 1.2  
**Status:** PROPOSED BASELINE — author review required before implementation approval  
**Date:** 7 December 2026  
**Repository:** klery6959-dot/penulisan-vnext  
**Production reference:** Supabase project penulisan (vzqofmpigybhabnvtyhp)  
**Legacy application:** Story Projek / Penulisan V23

## 1. Purpose

Penulisan VNext is a reliability-focused evolution of V23. Its purpose is not merely to add UI features. It must protect manuscript data, make large operations resumable, provide trustworthy recovery, improve AI context continuity, and expose a stable MCP contract so an AI agent can operate the writing library without fragile manual sequences.

V23 remains the behavioural and data-compatibility reference until the replacement passes acceptance tests. By explicit project decision dated 7 December 2026, the existing Supabase production project is the sole target database for VNext schema and backend changes. No Supabase Development Branch or separate paid development database is required. Production changes must follow the production-change control protocol in Section 14.

## 2. Product outcomes

1. Prevent silent loss, corruption, duplication, and accidental overwrites of manuscripts.
2. Make snapshots, manifests, exports, and restores independently verifiable.
3. Make imports and bulk operations resumable after timeout, reload, or interrupted sessions.
4. Provide per-item outcomes, idempotency, checkpoints, and useful error reports.
5. Preserve revision history and allow safe diff and restore.
6. Improve search, document relationships, navigation, and canon tracking.
7. Make MCP operations predictable, safe, versioned, observable, and efficient for AI agents.
8. Give AI a bounded project context and prevent unapproved canon changes.
9. Preserve V23 content, order, trash behaviour, Markdown semantics, offline behaviour, and mobile-first usability during migration.

## 3. Engineering principles

- Data first; manuscript integrity outranks UI convenience.
- Backward compatibility; do not discard V23 formats until migration is verified.
- No silent data loss; risky actions need preview, confirmation, audit, and recovery.
- Idempotent by design; retrying an operation must not duplicate completed work.
- Optimistic concurrency; stale writes must be rejected, not silently overwrite newer content.
- Least privilege; ownership must be checked at every API and database boundary.
- Observable operations; long-running work needs a job ID, progress, checkpoint, and item-level results.
- Evidence-based migration; compare counts, checksums, references, and order before and after.
- Human authority; AI may propose canon changes but cannot approve or lock them.
- Mobile first; core operations must remain usable on narrow screens.
- One-task-at-a-time delivery; each implementation task has one objective, a tangible output, tests, and a handoff report.

## 4. Scope

### 4.1 Core subsystems

1. Manuscript Core — projects, sections, chapters, notes, Markdown, ordering.
2. Project Intelligence — project state, statistics, snapshots, manifests.
3. Integrity Auditor — orphan, duplicate, checksum, count, ownership, and order checks.
4. Migration Manager — import, export, mapping, dry-run, verification, resume, rollback.
5. Background Job Manager — persistent jobs, checkpoints, retry, pause, cancel.
6. Batch Operations — multi-select and controlled bulk actions.
7. Revision History — immutable revisions, diff, restore-as-new-version.
8. Search & Relationships — full-text search, tags, backlinks, typed links.
9. Backup & Recovery — export, verify, restore preview, safe restore.
10. MCP Gateway — versioned tool API, consistent envelopes, scoped authorization.
11. AI Workspace — context packages, AI task records, canon protection.
12. VNext UI — dashboard, explorer, editor, backup center, audit center, job center.

### 4.2 Out of scope for initial delivery

- A destructive rewrite of V23 without feature parity and migration proof.
- Destructive production cutover without completed acceptance checks and explicit approval.
- Autonomous AI approval of canon changes.
- Real-time multi-user collaboration before conflict semantics are designed.
- Payments, social features, or unrelated product functionality.

## 5. Architecture

**Client:** modular HTML/CSS/JavaScript as a low-risk migration path from the current V23 PWA. Modules should be separated by domain and loaded through a stable application shell.  
**Backend:** Supabase Auth, PostgreSQL, Edge Functions, and Storage where object storage is justified.  
**Local persistence:** IndexedDB for offline cache and an outbox/queue. localStorage is limited to small preferences and non-authoritative UI state.  
**Hosting:** current Netlify site may host previews; production release is gated separately.  
**Agent integration:** MCP Gateway is the supported agent interface. Direct database administration is not an application workflow.  
**Testing:** unit, integration, RLS/authorization, migration, MCP contract, recovery drills, and mobile end-to-end tests.

Target flow:

Client UI → domain services → authenticated API/MCP gateway → PostgreSQL / Storage.

All write operations must validate input, user identity, ownership of parent resources, expected version, idempotency key, and operation scope. Destructive operations require a server-enforced confirmation flow.

## 6. Existing production baseline — revalidated 7 December 2026

Supabase project status: ACTIVE_HEALTHY; PostgreSQL 17.12; region ap-southeast-1.

| Table | Current row count |
|---|---:|
| projects | 15 |
| documents | 1,449 |
| sections | 307 |
| trash_items | 55 |
| mcp_tokens | 2 |
| mcp_log | 1,956 |
| project_audit_records | 0 |
| project_snapshots | 0 |
| project_snapshot_items | 0 |

Counts are a point-in-time observation and must be re-read before every migration or recovery operation.

All nine public tables observed during the current audit have RLS enabled. Core ownership checks and several write probes have passed, but the audit is not a complete security certification. Cross-owner coverage for every table and every operation remains required.

Production migrations currently include the original eight migrations plus:
- 20261207092127 — p0_index_project_audit_record_foreign_keys
- 20261207094953 — create_project_snapshots_v1
- 20261207100709 — create_capture_project_snapshot_v1_rpc

Snapshot schema and capture RPC exist in production. No real user snapshot has yet been captured. Snapshot restore, automated verification endpoint, and restore drill are not implemented.

## 7. Data model — proposed VNext additions

These are design targets, not authorization to apply DDL to production:

- document_revisions
- background_jobs
- background_job_items
- migration_runs
- migration_items
- backup_records
- backup_items
- document_relationships
- project_states
- project_tags
- document_tags
- ai_tasks
- operation_idempotency
- integrity_audits
- integrity_issues

Every exposed table must have RLS, explicit grants, ownership and parent-ownership checks, suitable indexes, constraints, and documented retention rules. Use composite foreign keys or controlled triggers where row ownership must match the parent resource. Never expose service-role credentials to the browser.

## 8. Subsystem requirements

### 8.1 Project Snapshot & Manifest

Capture project metadata, sections, documents, persisted ordering, versions, counts, capture time, and SHA-256 checksums. Manifest includes format version, schema version, item descriptors, counts, checksum algorithm, and canonicalization identifier. Completed snapshots are immutable. Verification recomputes payload hashes, counts, ordering, and manifest checksum. Snapshot export must be portable.

The current v1 capture RPC captures persisted database state only. Client-local queue state and V23 localStorage ordering are not included. The client must explicitly report pending local changes before capture.

### 8.2 Integrity Auditor

Checks include:
- orphan documents and sections;
- parent/child ownership mismatch;
- section/document project mismatch;
- duplicate IDs in imported payloads;
- duplicate content using a documented normalization rule;
- empty titles/content according to product policy;
- word-count mismatch;
- invalid, missing, or conflicting order values;
- broken relationship targets;
- trash payload shape and restore references;
- snapshot checksum and count mismatch.

Audit results include audit ID, scope, timestamp, status, summary, issue records, severity, evidence, proposed remediation, and resolution state. The auditor is read-only by default. Repairs require preview and explicit approval.

### 8.3 Migration & Import Manager

Flow: source selection → parse → preview → mapping → source fingerprint → checksum → duplicate detection → dry run → execution → verification → report.

Each item state: pending, processing, imported, skipped_duplicate, failed, verified, rolled_back. Each run records migration ID, owner, source fingerprint, destination, progress, checkpoint, attempts, idempotency key, item outcomes, and timestamps. Retry must skip verified items and must not create duplicates.

### 8.4 Background Job Manager

Persistent job states: queued, running, paused, retrying, completed, failed, cancelled. Jobs store type, owner, total, completed, failed, checkpoint, attempts, lease/heartbeat, idempotency key, error, and timestamps. Workers must be safe against duplicate execution. A job is completed only when its completion criteria are met.

### 8.5 Batch Operations

Support multi-select, bulk move, bulk tag, bulk export, bulk restore, and permitted bulk metadata edits. Each item has an independent result. Preview displays the exact scope and expected changes. Use bounded batches, transactions where possible, and compensating actions where a single transaction is impractical. Bulk deletion is disabled by default and requires explicit confirmation.

### 8.6 Revision History

Every content change creates an immutable revision with document ID, monotonically increasing version, full content snapshot or verifiable delta, content checksum, source/author, operation ID, and timestamp. Diff compares any two revisions. Restore creates a new revision; it never erases later history. Every update uses expected_version.

### 8.7 Search & Relationships

Search by title, content, project, section, tags, document type, status, and date. Relationships have source, target, relation type, owner, metadata, created_at, and optional lifecycle state. Support backlinks and outgoing links. Deleted targets must not silently leave misleading active links.

### 8.8 Backup & Recovery

Backups include project, sections, documents, order, metadata, relationships, and manifest. Verify-only mode must not write. Default restore destination is a new project. Restore over an existing project requires conflict preview and explicit confirmation. Restore is idempotent, resumable, and produces per-item outcomes. Trash and credentials are separate scopes; credentials are never exported.

### 8.9 MCP Gateway

Organize tools by domain: project, document, revision, snapshot, audit, migration, jobs, backup, search, relationships, and AI context. Every response uses a stable envelope with ok, data, error, and meta/request_id. Every write validates ownership, version, schema, and idempotency. Destructive confirmation must be enforced in the server handler for every transport, not merely advertised in tool annotations or prompt instructions.

### 8.10 AI Workspace & Canon Protection

AI context package contains project state, approved canon references, selected documents, relevant relationships, source provenance, unresolved decisions, spoiler boundary, and context version. AI task log stores task ID, input references, output reference, model/task metadata, status, and user decision. Canon statuses: PROPOSED, APPROVED, LOCKED, REVISED, DEPRECATED. AI may draft or suggest changes; only the author can approve or lock canon.

## 9. Requirements carried forward from the earlier improvement review

The following 18 requirements were accepted as proposals. Acceptance means they belong in the design review; it does not mean they are approved canon or approved implementation details.

### Core requirements
- CR-01 Research Coverage — show which sources and areas have or have not been researched.
- CR-02 Source Hierarchy — define source authority and conflict resolution.
- CR-03 Fact IDs — stable typed identifiers for sources, facts, characters, locations, events, organizations, powers, relationships, items, decisions, changes, and chapters.
- CR-04 Canon Change Management — track proposed, approved, revised, locked, and deprecated canon.
- CR-05 Dependency Tracking — show which facts, scenes, characters, and decisions depend on a changed fact.
- CR-06 Approval Transaction / Synchronization — synchronize canon changes only after explicit author approval.
- CR-07 POV Knowledge Boundaries — track what each point-of-view character knows, believes, or cannot know.
- CR-08 Timeline Precision — label time as EXACT, APPROXIMATE, RELATIVE, or UNKNOWN.
- CR-09 File Reliability — distinguish NOT STARTED, IN PROGRESS, and VERIFIED.
- CR-10 Command System — provide structured, discoverable commands for common authoring and maintenance tasks.
- CR-11 Applicability — label requirements/facts APPLICABLE, NOT APPLICABLE, or RESEARCH GAP.
- CR-12 PROJECT_STATE Context Recovery — preserve compact state needed to resume a project without re-reading the entire database.

### Additional requirements
- AF-01 Spoiler Boundary — context packages must respect the user's spoiler and knowledge boundaries.
- AF-02 Database Format — structured records must have a documented, versioned format.
- AF-03 Project Versioning — project-level versions and checkpoints must be traceable.
- AF-04 Unresolved Decisions — open questions and undecided canon must be explicit.
- AF-05 Fact Confidence — record confidence and evidence strength without disguising uncertainty.
- AF-06 Technical Acceptance Tests — each subsystem must have testable acceptance criteria.

## 10. MCP security findings to resolve before VNext release

The current production MCP Edge Function is version 6 and uses custom SHA-256 token lookup with server-side service-role access. The current implementation has these design defects:

1. Token may be supplied in query parameters. URLs can be retained in logs, diagnostics, and browser history. VNext must use Authorization Bearer or x-api-key headers only.
2. The native MCP tools/call handler invokes tool functions without checking the destructive flag. The direct POST path checks confirmation, but this does not protect the native MCP path. Server-side confirmation must be unified across transports.
3. Direct GET mode can invoke non-destructive write tools. GET must become read-only; all mutations must use POST.
4. CORS currently allows every origin. VNext must use a documented origin policy suitable for the intended clients.
5. Responses differ between JSON-RPC and direct mode. VNext must define one consistent error and metadata contract while preserving MCP protocol compatibility.
6. MCP logs do not constitute a complete operational trace. Add request IDs, duration, outcome, tool version, and safe redacted metadata. Never log tokens or manuscript content by default.
7. Rate limiting, token scopes, revocation, expiry, and replay/idempotency protections need explicit design and tests.
8. The server uses service-role access internally. Every tool must independently enforce user ownership and parent-resource ownership; service-role must never be treated as authorization.

Compatibility plan: support the existing token format only during a controlled transition, provide token rotation, migrate clients to header authentication, then disable query-token authentication. Do not revoke existing tokens until the new client path is verified.

## 11. V23 compatibility and migration

Preserve and test:
- project, section, document and trash semantics;
- Markdown content and rendering;
- section prefix conventions and section_id compatibility;
- persisted position and V23 local ordering;
- IndexedDB cache and pending outbox semantics;
- autosave, sync, offline, conflict resolution, and refresh behaviour;
- import/export formats and existing restore payload shapes;
- auth/session flow and mobile PWA installation;
- MCP tool behaviour and existing Penulisan plugin workflows.

Migration sequence:
A. discovery and requirements baseline;  
B. re-read production schema, migration history, row counts, policies, dependencies, and current application compatibility before each production change;  
C. prepare and review one version-controlled migration at a time, with explicit preconditions, expected effects, lock/runtime assessment, and rollback or forward-recovery notes;  
D. run static checks and safe SQL validation first; use transaction-wrapped rollback probes where supported, without leaving test data in production;  
E. apply one approved additive production migration at a time, then verify catalog state, RLS, constraints, indexes, RPC behaviour, and application compatibility;  
F. implement and test MCP/UI changes against the live production contract without exposing secrets or using production manuscript content as test fixtures;  
G. complete acceptance checks and recovery drills using explicitly designated test records/projects and reversible or rollback-contained probes;  
H. obtain explicit approval for any destructive, data-transforming, user-visible, or release/cutover operation; maintain a verified backup and rollback/forward-recovery window.

## 12. Acceptance criteria

- Import 100 documents preserves content, section, IDs/mapping, and order.
- Repeating the same import produces no duplicates.
- Interrupted jobs resume from a durable checkpoint.
- Item-level failures are visible and retryable.
- Batch operations preserve ownership and ordering.
- Revision diff is deterministic and restore creates a new version.
- Snapshot verification detects a changed payload or manifest.
- Export → restore to a new project preserves the supported data model.
- RLS blocks cross-user read and write for every exposed table and RPC.
- MCP rejects invalid, expired, revoked, wrong-scope, and unconfirmed destructive calls.
- MCP request/response contract is covered by automated tests.
- Context package respects source hierarchy, spoiler boundary, POV knowledge, and canon approval state.
- All critical flows pass mobile end-to-end tests.
- Production cutover requires a signed-off checklist and explicit user approval.

## 13. Current implementation gate

Completed or confirmed:
- V23 repository baseline and P0 branch exist.
- Production schema and migration history have been inspected.
- Snapshot header/item schema and capture RPC are deployed.
- V23 snapshot UI is present in main and the user has confirmed preview access, login, and reading existing database data.

Still unverified or not implemented:
- Runtime create-snapshot test and real snapshot verification.
- Restore preview and restore engine.
- Integrity Auditor UI and persisted audit issue model.
- Migration Manager, resumable jobs, batch operations.
- Revision history and diff.
- Advanced search and document relationships.
- MCP security corrections and vNext tool contract.
- AI context package and canon protection.
- End-to-end mobile acceptance.

## 14. Safety and release gates

- Do not make production changes merely because a design document exists; implementation tasks require an explicit scoped task authorization.
- Supabase Development Branch is not part of the required architecture or delivery plan. Apply approved database changes directly to the existing production project.
- Before each production change: capture a fresh baseline; inspect dependencies and active clients; review exact SQL/code; classify risk; define preconditions, expected effects, verification queries, and rollback or forward-recovery steps.
- Prefer additive, backward-compatible migrations. Apply one migration at a time and verify immediately before proceeding.
- Use transaction-wrapped probes that end in ROLLBACK when technically appropriate. Never leave synthetic test rows or test credentials in production.
- Do not use real manuscript text as test fixtures. Use structural metadata, empty/dedicated user-approved test projects, synthetic content, or rollback-contained probes.
- Destructive changes, bulk data transformations, auth/security setting changes, token revocations, and production cutover require a separate explicit author approval immediately before execution.
- Keep verified backups and a recovery path appropriate to the change. If rollback is unsafe, document a forward-repair plan before applying the migration.

**Status:** PROPOSED BASELINE. Requirements are captured; implementation approval is a separate decision.
