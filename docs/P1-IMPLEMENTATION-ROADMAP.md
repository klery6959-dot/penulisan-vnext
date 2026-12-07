# PENULISAN VNEXT — IMPLEMENTATION ROADMAP

**Version:** 1.0  
**Status:** PROPOSED  
**Delivery rule:** one task, one objective, one verified output, one handoff report

## Phase 0 — Design baseline and source reconciliation

- Reconcile the original improvement review, technical specification, current V23 source, current Supabase schema, and deployed MCP source.
- Keep proposal vs approved decisions explicit.
- Record current production counts and object versions.
- Update GitHub docs and create a draft PR for author review.
- No production app/database/Edge Function changes.

Exit: requirements traceability, MCP contract, data model, test plan, and implementation sequence are documented.

## Phase 1 — Production change-control foundation

- Supabase Development Branch and separate paid development database are not required; the existing production project is the approved database target.
- Re-read migration history, schema, RLS, policies, triggers, RPCs, indexes, row counts, and application dependencies before each change.
- Establish a dated baseline and a migration inventory in GitHub.
- Require one reviewed, version-controlled migration per task, with preconditions, expected effects, lock/runtime assessment, verification queries, and rollback or forward-recovery notes.
- Run static checks and safe transaction-wrapped probes that end in ROLLBACK where appropriate; do not leave test records or credentials behind.
- Use synthetic data or explicitly designated test records/projects; do not use private manuscript content as test fixtures.
- Configure CI for lint, static checks, SQL parsing/migration review, and automated tests where supported.
- Store secrets only in managed environment settings; never commit credentials.

Exit: production baseline recorded, first migration package reviewed, and the production verification/recovery checklist ready.

## Phase 2 — MCP security and contract

- Create versioned MCP v1 contract.
- Enforce auth headers; remove query-string token support after compatibility period.
- Make GET read-only.
- Enforce destructive confirmation in the shared execution pipeline for every transport.
- Add scopes, idempotency, request IDs, rate limits, and redacted logs.
- Add contract and authorization tests.

Exit: all MCP security acceptance tests pass in development.

## Phase 3 — Core data protection

- Snapshot verification endpoint and export.
- Integrity Auditor (read-only).
- Revision history and diff.
- Restore preview and restore-to-new-project.
- Recovery drill with checksums.

Exit: snapshot and restore are independently verified; no original project is overwritten by default.

## Phase 4 — Jobs and migration

- Durable background jobs and item records.
- Import preview, duplicate detection, idempotency, checkpoint and resume.
- Batch operations with per-item outcomes.
- Migration report and rollback/compensation strategy.

Exit: repeated and interrupted imports pass the 100-document rehearsal.

## Phase 5 — Authoring intelligence

- Advanced search and relationships.
- PROJECT_STATE context package.
- Source hierarchy, research coverage, Fact IDs, POV knowledge, timeline precision, confidence, applicability, unresolved decisions, spoiler boundaries.
- Canon proposal/approval workflow.

Exit: AI context can be rebuilt from versioned data and cannot silently approve canon.

## Phase 6 — VNext UI

- Dashboard and Manuscript Explorer.
- Modular editor with clear saved/saving/offline/conflict/failed states.
- Backup Center, Audit Center, Job Center.
- Agent operation panel and task history.
- Mobile QA and PWA update validation.

Exit: critical user journeys pass mobile end-to-end tests.

## Phase 7 — Release rehearsal and cutover

- Freeze release candidate.
- Full backup and manifest verification.
- Migration rehearsal against a sanitized copy.
- Compare source and target counts, checksums, references, and ordering.
- Test rollback and old-client compatibility.
- Obtain explicit author approval.
- Deploy gradually and monitor.
- Keep rollback window open.

Exit: user explicitly approves cutover after all acceptance gates pass.

## Current blockers

1. Supabase Development Branch is explicitly not required; approved VNext database changes target the existing production project under the production-change control protocol.
2. Current MCP security defects are documented but not fixed.
3. Snapshot create UI has not yet been confirmed by a real snapshot record; production snapshot tables currently contain zero rows.
4. Restore, revision history, migration jobs, and AI context are not implemented.
5. Existing production Edge Function is version 6; MCP changes require source review, compatibility checks, scoped authorization, and a verified recovery path before deployment.

## Task handoff format

Each task report must include:
- task ID and objective;
- files/migrations changed;
- exact branch/commit;
- tests run and results;
- known limitations;
- rollback path;
- next single task.
