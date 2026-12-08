# AUTHORITATIVE PROJECT STATUS & DECISION REGISTER
**Record ID:** AP-SDR-2026-12-08-001  
**Status:** ACTIVE — AUTHORITATIVE WORKING REGISTER  
**Last verified:** 8 December 2026  
**Repository:** klery6959-dot/penulisan-vnext  
**Production Supabase:** penulisan (`vzqofmpigybhabnvtyhp`)  
**Production reference:** Story Projek / Penulisan V23

> This register supersedes stale or conflicting status statements in earlier P0/P1 notes. A design document is not proof of implementation. Only direct system evidence or a recorded successful operation can be marked DONE.

## 1. Executive status

Penulisan VNext is at **production foundation + partial Project Snapshot implementation**. It is not release-ready and has not replaced V23.

Verified:
- V23 archive received and inspected. SHA-256: `696220ae8b3fd4c0dd7229346f6fd7479291806815f239723deb24e91df2094b`.
- Repository: `klery6959-dot/penulisan-vnext`.
- PR #1 “Deploy V23 Project Snapshot frontend” is merged into `main` (4 commits, 9 files). Runtime/browser and Supabase/auth integration tests remain.
- PR #2 “P1 Design Baseline — Penulisan VNext” is open and draft (35 commits, 16 changed files). It is a design baseline, not release approval.
- Production Supabase has 11 applied migrations.
- Snapshot header/item tables and `capture_project_snapshot_v1` RPC exist.
- No full VNext cutover has occurred.

### Live production counts (8 Dec 2026)
| Object | Rows |
|---|---:|
| projects | 15 |
| documents | 1,449 |
| sections | 307 |
| trash_items | 56 |
| project_snapshots | 0 |
| project_snapshot_items | 0 |
| project_audit_records | 0 |

All nine currently listed public tables have RLS enabled. This is not exhaustive security certification.

### Applied migrations
1. `20261126093318 init_penulisan`
2. `20261128102954 add_manual_order_position`
3. `20261128112555 fasa_a1_sections_rebuild`
4. `20261128112608 fasa_a2_columns_triggers`
5. `20261128112907 fasa_b1_trash_items`
6. `20261129103542 fasa_d1_drop_deleted_at`
7. `20261129103740 fasa_d2_token_hash_and_log`
8. `20261202121158 create_project_audit_records`
9. `20261207092127 p0_index_project_audit_record_foreign_keys`
10. `20261207094953 create_project_snapshots_v1`
11. `20261207100709 create_capture_project_snapshot_v1_rpc`

## 2. Authoritative user decisions

- **D-001 — Preserve V23:** Keep stable V23 behaviour, manuscript data, autosave/sync, import/export, trash/restore, MCP compatibility, mobile/PWA behaviour and ordering semantics. No wholesale rewrite.
- **D-002 — No Supabase Development Branch:** User declined the recurring cost. Do not treat branch creation or cost approval as a blocker.
- **D-003 — Proceed with work:** User explicitly instructed work to continue rather than be deferred. Controlled production and V23 code work are authorized.
- **D-004 — One change at a time:** Inspect current state, check for equivalent objects, assess impact/recovery, preserve current implementation, apply one change, verify immediately. Never replay applied migrations.
- **D-005 — Destructive operations separately gated:** General instruction to proceed is not blanket permission to delete manuscripts, purge trash, overwrite projects, rotate tokens, change auth settings, or cut over production. These require specific informed confirmation and recovery plan.
- **D-006 — Termux MCP out of scope:** Separate Termux deployment is excluded unless user reopens it.

## 3. GitHub state

### PR #1 — merged
https://github.com/klery6959-dot/penulisan-vnext/pull/1

Includes V23 Snapshot UI, sync check, create/list snapshot, Netlify configuration and service-worker/cache updates. Browser runtime, auth/session, RPC integration, mobile and real snapshot verification remain.

### PR #2 — open draft
https://github.com/klery6959-dot/penulisan-vnext/pull/2

Contains technical specification, requirements traceability, data model/migration plan, MCP contract and roadmap. Its description still says the Development Branch is blocked and implementation must wait for an isolated environment. That is stale and conflicts with D-002/D-003. No PR reviews or review threads were found at the latest check.

## 4. Implementation register

| Component | Status | Evidence / gap |
|---|---|---|
| V23 baseline | DONE — archive verified | ZIP inspected; deeper behavioural tests remain. |
| Snapshot frontend | PARTIAL | PR #1 merged; live browser/auth/RPC/mobile acceptance remains. |
| Snapshot tables | DONE — deployed | Tables exist with RLS; no persistent records. |
| Snapshot capture RPC | DONE — deployed | RPC exists; prior test transactions were rolled back. |
| Snapshot verification | PARTIAL | Prior checksum probes were rolled back; persistent verification flow not complete. |
| Snapshot restore | NOT STARTED | No restore engine/RPC verified. |
| Integrity Auditor | NOT STARTED | No subsystem verified. |
| Migration Manager | NOT STARTED | No resumable migration engine verified. |
| Background Job Manager | NOT STARTED | No checkpoint/job worker verified. |
| Batch Operations | NOT STARTED | Existing import tools are not the specified resumable per-item subsystem. |
| Revision History | NOT STARTED | V23 optimistic version field is not revision history/diff/restore. |
| Search & Relationships | PARTIAL / LEGACY | Basic V23 search exists; advanced relationships/backlinks/tags not verified. |
| MCP VNext | NOT STARTED | Production MCP Edge Function remains version 6. |
| AI Workspace | NOT STARTED | No context package/task ledger/canon workflow verified. |
| Full VNext UI | NOT STARTED | Snapshot UI exists; other management centres do not. |
| Production cutover | NOT STARTED | V23 remains production reference. |

## 5. Snapshot production facts

Objects present:
- `public.project_snapshots`
- `public.project_snapshot_items`
- `public.capture_project_snapshot_v1(uuid)`

Both Snapshot tables currently contain zero rows. Previous successful capture/checksum probes were inside rolled-back transactions, so they are not persistent backups.

Production linter currently reports:
- Missing covering index for composite FK `project_snapshot_items(snapshot_id,user_id)`.
- Unused index on `project_snapshots` (expected while tables are empty; do not remove solely for being unused).
- Auth warning: Leaked Password Protection Disabled.

Capture RPC includes only database-synced state. V23 local IndexedDB queue and localStorage custom `ORD` order are not guaranteed to be included. The client must flush pending sync before capture.

## 6. V23 archive audit baseline

Archive: `story-projek-netlify-v23-klon.zip`  
SHA-256: `696220ae8b3fd4c0dd7229346f6fd7479291806815f239723deb24e91df2094b`

Files:
- `index.html` — 75,912 bytes
- `fx.js` — 8,774 bytes
- `sw.js` — 2,434 bytes
- `manifest.json` — 715 bytes
- three icon assets

Static findings:
- Supabase JS v2.45.4 via CDN.
- IndexedDB cache with localStorage fallback.
- Queued sync via `flush()`, `pull()`, conflict handling and optimistic version checks.
- Import/export, trash/restore, sections, local ordering and MCP bridge exist.
- Archived V23 bridge sends MCP key through query string `?key=`, risking URL/log exposure.
- Custom local order `ORD` is localStorage state and is not automatically represented in DB snapshots.

The uploaded ZIP is the audited source baseline. PR #1 merged a newer frontend into GitHub `main`; do not overwrite repository code with the ZIP without diffing first.

## 7. Production MCP status

Edge Function `mcp` is ACTIVE, version 6, `verify_jwt=false`, using server-side service-role access and custom token-hash authentication.

Code observations:
- CORS wildcard.
- Accepts key/token via query parameters as well as headers.
- Native JSON-RPC `tools/call` path does not enforce the same destructive confirmation gate as direct mode.
- Direct GET rejects tools marked destructive, but other write operations can still be reachable through GET.
- Requires a controlled security patch and regression tests. Preserve v6 source and existing tool contracts before deployment.

## 8. Migration source reconciliation

Eleven migrations are applied. The checked repository audit did not establish that all eleven original SQL files are present and reproducible; the earlier reconciliation note reports only two source SQL files located.

Do not recreate or replay unknown migrations. For each version: locate exact SQL and Git commit, compare against live catalog where possible, mark missing sources, then prepare forward-only corrections.

## 9. Risks / warnings

1. No independently verified full production backup/restore drill available in this audit.
2. No persistent Snapshot exists.
3. Snapshot items missing FK-covering index.
4. Leaked Password Protection is disabled.
5. MCP v6 has query-string token compatibility and inconsistent destructive confirmation.
6. V23 local order/cache may not be represented in database snapshots.
7. Nine applied migration SQL sources may be missing from checked repo baseline.
8. PR #2 Development Branch wording is stale.
9. PR #1 has not passed full runtime/auth/RPC/mobile acceptance.
10. No VNext release/cutover.

## 10. Immediate work queue

### W-001 — Register and docs alignment
- [x] Create authoritative register in Penulisan database.
- [x] Add this register to GitHub P1 design branch.
- [ ] Correct PR #2 description for D-002/D-003.
- [ ] Reconcile spec version/status labels.

### W-002 — Snapshot hardening
- [ ] Check exact indexes and migration source.
- [ ] Add missing FK-covering index via additive migration if confirmed absent.
- [ ] Verify live RLS and immutability policies.
- [ ] Implement verify flow that recomputes item and manifest hashes.
- [ ] Test capture/verify on dedicated test project; persistent user snapshot requires explicit target choice.
- [ ] Implement restore preview and restore-to-new-project before overwrite restore.

### W-003 — V23 integration
- [ ] Diff uploaded V23 ZIP against GitHub main after PR #1.
- [ ] Ensure Snapshot action flushes pending sync before capture.
- [ ] Handle offline, failure, duplicate requests and empty snapshot state.
- [ ] Address local ordering visibility/manifest.
- [ ] Run browser/mobile acceptance.

### W-004 — MCP security
- [ ] Preserve current v6 source and tool schema.
- [ ] Enforce destructive confirmation in native JSON-RPC and direct modes.
- [ ] Deprecate query-string tokens after compatibility window; prefer Authorization or x-api-key.
- [ ] Restrict GET to read-only tools.
- [ ] Evaluate CORS allowlist.
- [ ] Regression-test all existing tools before deployment.

### W-005 — Core subsystems
After Snapshot reliability: Integrity Auditor; Revision History; Migration Manager/jobs; Batch Operations; Search & Relationships; AI Workspace; full VNext UI.

## 11. Change-control log

Each production change must record: change ID/time, target, reason/impact, pre-change evidence, backup/recovery reference, exact migration/file/commit, execution result, post-change verification, rollback/forward-fix outcome and remaining risk. A change is not DONE until post-change verification is recorded.

## 12. Latest conclusion

As of 8 December 2026, VNext has a real production foundation and partial Snapshot implementation. PR #1 is merged; PR #2 is draft. Production has 11 migrations, 1,449 documents, 307 sections and 56 trash records. Snapshot schema/RPC exist but no persistent snapshots exist. MCP remains v6. Most major VNext subsystems are not implemented. No full backup/restore drill or release cutover is verified.

This register remains authoritative until replaced by a newer dated register supported by direct evidence.


---

## 14. Production change log — 8 December 2026

### CHG-001 — Covering index for Snapshot ownership FK
- **Target:** Supabase production `penulisan` (`vzqofmpigybhabnvtyhp`).
- **Reason:** Supabase linter reported an unindexed composite foreign key on `project_snapshot_items(snapshot_id,user_id)`.
- **Pre-change evidence:** Live `pg_indexes` showed no index whose leading columns were `(snapshot_id,user_id)`; existing index `(user_id,snapshot_id)` does not cover this FK lookup order. The FK is `FOREIGN KEY (snapshot_id,user_id) REFERENCES project_snapshots(id,user_id) ON DELETE CASCADE`.
- **Change:** Applied additive migration `20261208003102 — add_project_snapshot_items_owner_fk_index` creating `project_snapshot_items_snapshot_user_idx` on `(snapshot_id,user_id)`.
- **GitHub source:** `supabase/migrations/20261208003102_add_project_snapshot_items_owner_fk_index.sql` on `vnext/p1-design-baseline`.
- **Verification:** `pg_indexes` confirms the exact index exists; migration history confirms version `20261208003102`; Supabase issue scan no longer reports `unindexed_foreign_keys`.
- **Remaining linter notes:** The new index is currently marked unused because Snapshot item table is empty. The existing project snapshot index is also unused for the same reason. Do not remove either based only on this warning. `auth_leaked_password_protection` warning remains unchanged.
- **Data impact:** No manuscript rows changed. No tables or rows were deleted. Index is additive and can be removed with a forward corrective migration if ever proven unnecessary.
- **Status:** DONE — production catalog and migration history verified.

### Migration filename reconciliation
The migration tool assigned production version `20261208003102`. The GitHub migration file was corrected to use that exact version in its filename before this record was finalized. The temporary mismatched filename `20261208003000_...` was removed from the branch.


## 15. Register reconciliation — 8 December 2026
This section supersedes any earlier statement in this document that the Snapshot ownership FK remains unindexed.

- CHG-001 is complete: the missing composite FK index is now present in production.
- Applied migration version is `20261208003102` (`add_project_snapshot_items_owner_fk_index`).
- The current linter no longer reports `unindexed_foreign_keys`; it reports the new index as unused because the Snapshot item table has zero rows. The existing Snapshot header index is also unused. These are not missing-index errors.
- PR #2 description has been updated to remove the obsolete Development Branch blocker and now records the current user decisions.
- The authoritative register is stored in this Penulisan project and in the GitHub P1 branch.


## 16. Count correction after CHG-001 — 8 December 2026
This addendum supersedes the earlier count of 11 applied migrations in Sections 1 and 12. Following CHG-001, production now has **12 applied migrations**. The new migration is `20261208003102 — add_project_snapshot_items_owner_fk_index`. The current production row counts remain projects 15, documents 1,449, sections 307, trash_items 56, project_snapshots 0, and project_snapshot_items 0. No manuscript row counts changed as a result of CHG-001.



## 17. CHG-002 — Snapshot Verification Engine v1 — 8 December 2026

### Audit findings
- Production capture RPC `public.capture_project_snapshot_v1(uuid)` is SECURITY INVOKER, uses an empty search_path, and requires `auth.uid()`.
- Capture hashes each JSONB item and the manifest with SHA-256 using the declared `pg-jsonb-text-v1` canonicalization.
- The snapshot header update trigger supplies `completed_at` when status changes to `completed`.
- Snapshot tables had zero rows before implementation. RLS policies scope access to the owner; item inserts are limited to snapshots in `building` state.
- The uploaded V23 ZIP baseline contains no Snapshot Verification UI. GitHub main has Snapshot capture/list UI and a sync-queue gate, but no verification action.

### Production implementation
- Applied `20261208003613 — create_verify_project_snapshot_v1_rpc`.
- Applied `20261208003746 — harden_snapshot_verification_checks`.
- Added read-only `public.verify_project_snapshot_v1(uuid)`.
- Function is STABLE and SECURITY INVOKER (catalog verified `prosecdef=false`), with an empty search_path.
- Execute is granted to `authenticated` only; PUBLIC, `anon`, and `service_role` execution are revoked.
- Checks: per-item SHA-256, manifest SHA-256, manifest item/header consistency, captured timestamp, item counts, contiguous ordinals, and project/section/document relationships.
- The function does not write verification records or mutate snapshot/source rows.

### Production test evidence
- Unauthenticated invocation rejected.
- Unknown/non-owned snapshot invocation rejected.
- A transaction-scoped fixture from a project with 38 sections and 255 documents (294 snapshot items) passed verification.
- A document payload altered inside the same transaction was detected as a checksum mismatch.
- Fixture transaction rolled back. Production still has 0 snapshots and 0 snapshot items. No manuscript rows changed.

### GitHub implementation
- Draft PR #3: https://github.com/klery6959-dot/penulisan-vnext/pull/3
- Branch: `feat/snapshot-verification-engine`.
- Adds the verification RPC migrations, design note, and per-snapshot **Sahkan integriti** UI action.
- Backend migrations are applied in production. Frontend UI changes are in draft PR #3 and are not yet deployed.

### Remaining acceptance gate
- A persistent real-user snapshot round-trip is NOT yet complete.
- After PR review/merge and frontend deployment, create one intentional snapshot only after pending client sync is flushed, then verify it through the UI and record the persistent result.
- Verification does not include local IndexedDB/localStorage custom ordering, does not restore data, and does not independently certify pending client queue state.


#### CHG-002 end-to-end test addendum — 8 December 2026
A further transaction-scoped test invoked the actual production `capture_project_snapshot_v1` RPC followed by `verify_project_snapshot_v1`. The intact ephemeral snapshot returned `valid: true`, `status: verified`, with 294 items (1 project, 38 sections, 255 documents); all checks were true and all issue counters were zero. The test then altered one document payload in the same transaction. Verification returned `valid: false`, `status: integrity_failed`, with `payload_sha256: false` and exactly one payload hash mismatch; all other structure/count checks remained true. The transaction was rolled back. A post-test query confirmed production still contains 0 snapshot headers and 0 snapshot items.


#### Migration ledger update after CHG-002 — 8 December 2026
Production now has **14 applied migrations**. CHG-002 added `20261208003613 — create_verify_project_snapshot_v1_rpc` and `20261208003746 — harden_snapshot_verification_checks`. After the rollback-based end-to-end test, production still contains `project_snapshots = 0` and `project_snapshot_items = 0`; no manuscript rows were changed.


## 18. CHG-003 — PR #3 review and deployment gate — 8 December 2026

### Code review
- Reviewed PR #3 diff across `index.html`, two verification migrations, and the engine design note.
- UI adds a per-completed-snapshot verification action that calls the authenticated read-only RPC; it does not invoke restore or mutate snapshot/source data.
- Snapshot labels/results use escaped source values or static labels.
- Production RPC privilege state rechecked: SECURITY INVOKER, STABLE; authenticated execute=true, PUBLIC/anon/service_role execute=false.
- Production capture-to-verify test passed for 294 ephemeral items (1 project, 38 sections, 255 documents); a modified document payload was detected. Transaction rolled back; persistent snapshot tables remain empty.
- No blocking code defect identified in static review. GitHub review COMMENT posted (review id 6232220926). Browser/runtime acceptance remains outstanding because preview did not build.

### Netlify deployment blocker
- Netlify site: `assenik` (`https://assenik.netlify.app`).
- Current published deploy remains commit `3e8a996455f9b754ac290eeb8c1a0f7087196408`, state READY.
- PR #3 Deploy Preview `6b1751ba5b511abe710b1c9e` failed before build. Netlify error: `Build blocked: Unrecognized Git contributor. This plan allows only verified account members to push to private repos.`
- Deploy metadata confirms `strict_contributor_verification_failure=true`. This is an account/team authorization gate, not an application build diagnostic.
- Netlify connector has no available action to associate/verify a Git contributor or trigger a new deployment.
- PR #3 remains OPEN + DRAFT + UNMERGED. Its description records the blocker and prohibits merging until a fresh preview succeeds. A formal review comment records findings.

### Required external action
The Netlify team owner must resolve contributor authorization for GitHub identity `klery6959-dot` in Netlify team/site access settings. After that, a new commit on the PR branch must trigger a fresh Deploy Preview. Complete browser acceptance before merging and allowing the production deploy.
