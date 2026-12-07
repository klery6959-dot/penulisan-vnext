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

## Phase 1 — Isolated development foundation

- Obtain approval for the quoted Supabase development branch cost or choose an explicitly approved no-cost isolated test database.
- Create development branch/database.
- Verify migration history and schema parity.
- Add sanitized fixtures and test identities.
- Configure GitHub Actions for lint, static checks, migration checks, and tests.
- Create secrets only in managed environment settings; never commit credentials.

Exit: repeatable development environment and CI checks; production untouched.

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

1. No isolated Supabase development branch has been created. The previous quote was USD 0.01344/hour (about USD 9.81 for 30 continuous days); user previously declined this recurring cost. Do not create without renewed explicit cost approval.
2. Current MCP security defects are documented but not fixed.
3. Snapshot create UI has not yet been confirmed by a real snapshot record; production snapshot tables currently contain zero rows.
4. Restore, revision history, migration jobs, and AI context are not implemented.
5. Existing production Edge Function is version 6; a development replacement must be tested before deployment.

## Task handoff format

Each task report must include:
- task ID and objective;
- files/migrations changed;
- exact branch/commit;
- tests run and results;
- known limitations;
- rollback path;
- next single task.
